import copy
import http.client
import json
import socket
import threading
import unittest
from datetime import datetime, timezone
from pathlib import Path

from backend.catalog import Catalog
from backend.engine import Engine
from backend.server import make_server


ROOT = Path(__file__).resolve().parents[1]


class PrizeHTTPContractTest(unittest.TestCase):
    def setUp(self):
        config = json.loads((ROOT / 'configs/style_slot.json').read_text(encoding='utf-8'))
        config['limits']['per_user_draws'] = 1
        for tier in config['tiers']:
            tier['probability'] = 0
        self.aid = config['activity_id']
        self.engine = Engine(':memory:', config, Catalog(), clock=lambda: datetime(2026, 12, 5, 12, tzinfo=timezone.utc))
        self.server = make_server(self.engine, port=0, admin_token='ops-test', reset_token='reset-test')
        thread = threading.Thread(target=self.server.serve_forever, kwargs={'poll_interval': 0.01}, daemon=True)
        thread.start()
        self.addCleanup(self.engine.db.close)
        self.addCleanup(self.server.server_close)
        self.addCleanup(thread.join)
        self.addCleanup(self.server.shutdown)

    def request(self, path, body=None, headers=None):
        conn = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=3)
        try:
            if body is None:
                conn.request('GET', path, headers=headers or {})
            else:
                data = body if isinstance(body, bytes) else json.dumps(body).encode()
                conn.request('POST', path, body=data, headers=headers or {})
            response = conn.getresponse()
            return response.status, json.loads(response.read())
        finally:
            conn.close()

    def test_invalid_request_bodies_leave_draw_statistics_unchanged(self):
        for body, headers in [
            (b'{"user_id":"a","user_id":"b"}', {}),
            (b'{"user_id":"a","extra":1e400}', {}),
            (b'{"user_id":"a"}', {'Content-Length': '+15'}),
        ]:
            with self.subTest(body=body, headers=headers):
                status, result = self.request('/api/draw', body, headers)
                self.assertEqual((status, result['error']), (400, 'bad_request'))
        # A valid JSON prefix within a prematurely terminated HTTP body must not be executed.
        conn = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=3)
        try:
            body = b'{"user_id":"a"}'
            conn.request('POST', '/api/draw', body=body, headers={'Content-Length': str(len(body) + 1)})
            conn.sock.shutdown(socket.SHUT_WR)
            response = conn.getresponse()
            self.assertEqual((response.status, json.loads(response.read())['error']), (400, 'bad_request'))
        finally:
            conn.close()
        self.assertEqual(self.request('/api/stats')[1]['total_draws'], 0)
        self.assertEqual(self.request('/api/draw', {'user_id': 'a'}), (200, {'prize_id': None, 'remaining_chances': 0}))

    def test_authenticated_publish_and_rollback_expose_audit_history(self):
        admin = {'X-Admin-Token': 'ops-test'}
        endpoint = '/api/admin/activities'
        self.assertEqual(self.request(endpoint)[0], 401)
        status, original = self.request(endpoint, headers=admin)
        self.assertEqual(status, 200)
        config = copy.deepcopy(original['config'])
        config['tiers'][0]['stock_total'] += 20
        self.assertEqual(self.request(endpoint+'/validate', {'config': config, 'details': []}, admin)[0], 400)
        self.assertEqual(self.request(endpoint+'/publish', {'config': config, 'expected_version': 1, 'details': False}, admin)[0], 400)
        status, result = self.request(endpoint+'/publish', {'config': config, 'expected_version': 1}, admin)
        self.assertEqual((status, result['version']), (200, 2))
        self.assertEqual(result['changes'], [{'path': 'tiers[0].stock_total', 'before': 100, 'after': 120}])
        status, history = self.request(endpoint, headers=admin)
        entry = history['versions'][0]
        self.assertEqual((status, entry['source'], entry['approver'], entry['changes']), (200, 'publish', 'admin', result['changes']))
        self.assertTrue(entry['created'])
        status, result = self.request(endpoint+'/rollback', {'activity_id': self.aid, 'version': 1, 'expected_version': 2}, admin)
        self.assertEqual((status, result['version']), (200, 3))
        entry = self.request(endpoint, headers=admin)[1]['versions'][0]
        self.assertEqual((entry['source'], entry['approver'], entry['restored_from']), ('rollback', 'admin', 1))

    def test_friend_spin_updates_bonus_without_extending_official_quota(self):
        def spin(user, key, **extras):
            return self.request('/api/game/spin', {'user_id': user, 'request_id': key, 'activity_id': self.aid, **extras})

        status, own_play = spin('owner', 'first')
        self.assertEqual((status, own_play['chance_type'], own_play['remaining_chances']), (200, 'base', 0))
        status, invitation = self.request('/api/game/share', {'user_id': 'owner', 'activity_id': self.aid, 'play_id': own_play['play_id']})
        self.assertEqual((status, invitation['granted'], invitation['remaining_chances']), (200, 0, 0))
        status, friend_play = spin('friend', 'first', invite_id=invitation['invite_id'])
        self.assertEqual((status, friend_play['invite_bonus_granted']), (200, 1))
        self.assertEqual(spin('friend', 'first', invite_id=invitation['invite_id']), (200, friend_play))
        self.assertEqual(self.request('/api/draw', {'user_id': 'owner'})[0], 429)
        status, bonus_play = spin('owner', 'bonus')
        self.assertEqual((status, bonus_play['chance_type'], bonus_play['remaining_chances']), (200, 'bonus', 0))
        state = self.request('/api/game/state?user_id=owner&activity_id='+self.aid)[1]
        self.assertEqual((state['base_used_chances'], state['bonus_used_chances']), (1, 1))
        self.assertEqual(self.request('/api/stats')[1]['total_draws'], 3)


if __name__ == '__main__':
    unittest.main()
