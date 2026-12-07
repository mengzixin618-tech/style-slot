import copy
import json
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

from backend.catalog import Catalog
from backend.engine import APIError, Engine


ROOT = Path(__file__).resolve().parent.parent


class PrizeEngineContractTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.db_path = Path(self.directory.name) / 'prizes.db'
        self.config = json.loads((ROOT / 'configs' / 'style_slot.json').read_text(encoding='utf-8'))
        self.config['limits']['per_user_draws'] = 1
        self.config['tiers'][0]['probability'] = 1
        for tier in self.config['tiers'][1:]:
            tier['probability'] = 0
        self.known_prize = self.config['tiers'][0]['prize_id']
        self.now = datetime(2026, 12, 5, 12, tzinfo=timezone.utc)
        self.engine = self.open_engine()
        self.addCleanup(lambda: self.engine.db.close())

    def open_engine(self):
        return Engine(self.db_path, self.config, Catalog(), clock=lambda: self.now)

    def invite(self, user, request='owner'):
        play = self.engine.draw(user, request, spin=True)
        return self.engine.share(user, play['play_id'])

    def test_share_waits_for_saved_friend_play_and_checker_uses_only_base(self):
        invitation = self.invite('owner')
        self.assertEqual(invitation['granted'], 0)
        self.assertEqual(invitation['remaining_chances'], 0)
        self.assertEqual(self.engine.state('owner')['bonus_chances'], 0)

        with self.assertRaises(APIError) as error:
            self.engine.draw('friend', 'request', spin=True, expected_version=2, invite_id=invitation['invite_id'])
        self.assertEqual(error.exception.status, 409)
        self.assertEqual(self.engine.state('owner')['bonus_chances'], 0)

        with ThreadPoolExecutor(max_workers=8) as pool:
            replies = list(pool.map(lambda _: self.engine.draw(
                'friend', 'request', spin=True, invite_id=invitation['invite_id']), range(20)))
        self.assertEqual(replies[0]['invite_bonus_granted'], 1)
        self.assertTrue(all(reply == replies[0] for reply in replies))
        self.assertEqual(self.engine.state('owner')['bonus_chances'], 1)
        self.assertEqual(self.engine.stats()['total_draws'], 2)

        with self.assertRaises(APIError) as error:
            self.engine.draw('owner')
        self.assertEqual(error.exception.status, 429)
        draw = self.engine.draw('owner', 'bonus', spin=True)
        self.assertEqual(draw['chance_type'], 'bonus')
        self.assertIsNone(draw['prize_id'])
        state = self.engine.state('owner')
        self.assertEqual((state['base_used_chances'], state['bonus_used_chances']), (1, 1))
        self.assertEqual(state['remaining_chances'], 0)

    def test_invitation_period_limit_and_distinct_friend_deduplication(self):
        first = self.invite('owner')
        with ThreadPoolExecutor(max_workers=4) as pool:
            replies = list(pool.map(lambda friend: self.engine.draw(
                friend, 'try', spin=True, invite_id=first['invite_id']), ['friend-a', 'friend-b']))
        self.assertEqual(sum(reply.get('invite_bonus_granted', 0) for reply in replies), 1)
        self.assertEqual(self.engine.state('owner')['bonus_chances'], 1)
        awarded_friend = next(friend for friend, reply in zip(('friend-a', 'friend-b'), replies)
                             if reply.get('invite_bonus_granted'))

        self.now += timedelta(days=1)
        fresh = self.invite('other-owner')
        used = self.engine.draw(awarded_friend, 'another-day', spin=True, invite_id=fresh['invite_id'])
        expired = self.engine.draw('friend-c', 'expired', spin=True, invite_id=first['invite_id'])
        self.assertNotIn('invite_bonus_granted', used)
        self.assertNotIn('invite_bonus_granted', expired)
        self.assertEqual(self.engine.state('other-owner')['bonus_chances'], 0)
        self.assertEqual(self.engine.state('owner')['remaining_chances'], 1)

    def test_base_increase_and_rollback_preserve_recorded_chance_use(self):
        invitation = self.invite('owner')
        self.engine.draw('friend', 'one', spin=True, invite_id=invitation['invite_id'])
        before = self.engine.draw('owner', 'bonus', spin=True)
        updated = copy.deepcopy(self.config)
        updated['limits']['per_user_draws'] = 2
        self.engine.publish(updated, expected_version=1, approver='operator', source='admin')

        official = self.engine.draw('owner')
        self.assertEqual(official, {'prize_id': None, 'remaining_chances': 0})
        self.engine.rollback(self.config['activity_id'], 1, expected_version=2, approver='reviewer')
        self.assertEqual(self.engine.draw('owner', 'bonus', spin=True), before)
        state = self.engine.state('owner')
        self.assertEqual((state['base_used_chances'], state['bonus_used_chances'], state['remaining_chances']), (2, 1, 0))
        latest, update, initial = self.engine.versions()['versions']
        self.assertEqual((latest['source'], latest['approver'], latest['restored_from']), ('rollback', 'reviewer', 1))
        self.assertEqual((update['source'], update['approver']), ('admin', 'operator'))
        self.assertEqual(initial['source'], 'initial')
        self.assertIn({'path': 'limits.per_user_draws', 'before': 2, 'after': 1}, latest['changes'])

    def test_simultaneous_publish_commits_one_version_and_rolls_back_coupon_details(self):
        updated = copy.deepcopy(self.config)
        updated.update(locales=['en-US'], default_locale='en-US')
        details = dict(currency='USD', node_confirmed=True, event_id='year_end', audience='all', coupons={
            tier['prize_id']: dict(kind='fixed', name='', scope='all', simulated=True, validity=dict(mode='hours', hours=24))
            for tier in updated['tiers'] if tier['reward']['type'] == 'coupon'
        })

        def publish(approver):
            try:
                return self.engine.publish(updated, expected_version=1, details=details, approver=approver)
            except APIError as error:
                return error

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(publish, ['operator-a', 'operator-b']))
        self.assertEqual(sum(isinstance(result, dict) for result in results), 1)
        self.assertEqual(next(result.status for result in results if isinstance(result, APIError)), 409)
        version = self.engine.versions()['versions'][0]
        self.assertIn(version['approver'], ['operator-a', 'operator-b'])
        self.assertTrue(any(change['path'].startswith('details.') for change in version['changes']))
        award = self.engine.draw('winner', 'request', spin=True)
        self.assertEqual(award['coupon_award']['validity']['hours'], 24)
        self.engine.rollback(self.config['activity_id'], 1, expected_version=2)
        self.assertEqual(self.engine.versions()['details'], {})
        self.assertEqual(self.engine.draw('winner', 'request', spin=True), award)
        self.assertEqual(self.engine.stats()['tiers'][0]['issued'], 1)

    def test_legacy_bonus_usage_migration_keeps_exact_remaining_quota(self):
        self.engine.draw('owner', 'one', spin=True)
        self.engine.db.execute('UPDATE counters SET draws=2, bonus=1, shared=1 WHERE uid=?', ('owner',))
        self.engine.db.execute('ALTER TABLE counters DROP COLUMN bonus_used')
        self.engine.db.close()
        self.engine = self.open_engine()
        state = self.engine.state('owner')
        self.assertEqual((state['base_used_chances'], state['bonus_used_chances'], state['remaining_chances']), (1, 1, 0))

    def test_exhausted_tier_does_not_fall_through_and_market_stock_isolated(self):
        updated = copy.deepcopy(self.config)
        updated['tiers'][0].update(stock_total=0, probability=0.5)
        updated['tiers'][1].update(stock_total=1, probability=0.5)
        self.engine.publish(updated, expected_version=1)
        self.engine.rng = SimpleNamespace(random=lambda: 0.25)
        self.assertIsNone(self.engine.draw('same-user')['prize_id'])
        self.assertEqual([tier['issued'] for tier in self.engine.stats()['tiers']], [0, 0, 0])

        gb = copy.deepcopy(self.config)
        gb.update(activity_id='gb-other', region='GB')
        gb['time_window'] = dict(start='2026-11-27T00:00:00+00:00', end='2026-12-31T23:59:59+00:00', timezone='Europe/London')
        for tier in gb['tiers']:
            if 'currency' in tier['reward']:
                tier['reward']['currency'] = 'GBP'
        self.engine.publish(gb, expected_version=0)
        self.assertEqual(self.engine.draw('same-user', aid=gb['activity_id'])['prize_id'], self.known_prize)
        self.assertEqual(self.engine.stats(gb['activity_id'])['tiers'][0]['issued'], 1)
        self.assertEqual(self.engine.stats(self.config['activity_id'])['tiers'][0]['issued'], 0)
