import copy
import json
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError

from backend.catalog import Catalog
from backend.config import validate
from backend.engine import Engine, APIError
from backend.server import make_server

ROOT = Path(__file__).resolve().parent.parent


class EngineTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.c = json.loads((ROOT/'configs/style_slot.json').read_text(encoding='utf-8'))
        self.now = datetime(2026,11,28,12,tzinfo=timezone.utc)
        self.e = Engine(Path(self.tmp.name)/'test.db', self.c, Catalog(), clock=lambda:self.now)

    def tearDown(self):
        self.e.db.close()
        self.tmp.cleanup()

    def update(self, c):
        return self.e.publish(c, self.e.versions()['version'], in_progress=True)

    def test_photo_draw_matches_published_images_and_shares_activity_limit(self):
        from backend.catalog import photo_catalog

        data = photo_catalog()
        first = self.e.draw('photo-user', 'photo-1', spin=True, presentation='ai-photo')
        look = next(x for x in data['looks'] if x['id'] == first['photo_look'])
        self.assertEqual([x['item_id'] for x in first['outfit_items']],
                         [data['products'][key]['id'] for key in look['items']])
        self.assertEqual(self.e.draw('photo-user', 'photo-1', spin=True, presentation='ai-photo'), first)
        self.assertEqual(self.e.play('photo-user', 'photo-1', locale='en')['photo_look'], look['id'])
        default = self.e.draw('photo-user', 'second', spin=True)
        self.assertIn(default['photo_look'], self.e.merchandise.looks)
        self.assertEqual(self.e.state('photo-user')['remaining_chances'], 0)

    def test_versioned_pool_validation_draws_and_rollback(self):
        inventory = self.e.merchandise
        look, photo = next(iter(inventory.looks.items()))
        cfg = copy.deepcopy(self.c)
        pool = dict(photo=photo, metadata={photo[0]: {'markets':[cfg['region']], 'available':True}})
        cfg['gameplay_rules']['product_pool'] = pool
        self.assertEqual(self.e.validate_draft(cfg), cfg)
        self.update(cfg)
        spin = self.e.draw('shop', 'new', spin=True, presentation='ai-photo')
        self.assertIn(spin['photo_look'], inventory.photo_looks(pool))
        self.assertEqual({p['item_id'] for p in spin['outfit_items']},set(photo))
        result = self.e.draw('shop','second',spin=True)
        self.assertEqual([p['item_id'] for p in result['outfit_items']],photo)
        for field,new in [('photo',photo[:-1]),('photo',photo+photo),('metadata',{photo[0]:{'available':False}})]:
            bad=copy.deepcopy(cfg);bad['gameplay_rules']['product_pool'][field]=new
            with self.assertRaises(ValueError):self.e.validate_draft(bad)
            with self.assertRaises(ValueError):self.update(bad)
        self.e.rollback(cfg['activity_id'],1,2)
        self.assertNotIn('product_pool',self.e.versions()['config']['gameplay_rules'])
        self.assertEqual(self.e.draw('shop','new',spin=True,presentation='ai-photo'),spin)
        self.assertEqual(self.e.stats()['total_draws'],2)

    def test_legacy_campaign_can_play_and_roll_back_with_original_quota(self):
        cfg = copy.deepcopy(self.c)
        aid = cfg['activity_id']
        look, ids = next(iter(self.e.merchandise.looks.items()))
        pool = {'photo':ids, 'metadata':{ids[0]:{'available':True}}}
        cfg['gameplay_rules']['product_pool'] = dict(pool, three_d=['C003'], metadata={**pool['metadata'],'C003':{'available':True}})
        raw = json.dumps(cfg)
        self.e.db.execute('UPDATE activities SET config=? WHERE id=?',(raw,aid))
        self.e.db.execute('UPDATE versions SET config=? WHERE activity=?',(raw,aid))
        self.assertEqual(self.e.versions(aid)['config']['gameplay_rules']['product_pool'],pool)
        first = self.e.draw('legacy-player','first',True)
        self.assertEqual(first['photo_look'],look)
        self.update(copy.deepcopy(self.c))
        self.e.rollback(aid,1,2)
        self.assertEqual(self.e.draw('legacy-player','first',True),first)
        self.assertEqual(self.e.state('legacy-player')['remaining_chances'],1)
        self.assertEqual(self.e.versions(aid)['config']['gameplay_rules']['product_pool'],pool)

    def test_marketing_events_are_scoped_deduplicated_and_separate_from_draws(self):
        aid=self.c['activity_id'];look,photo=next(iter(self.e.merchandise.looks.items()));item=photo[0]
        events=[{'id':kind,'kind':kind,'subject':item,'look_id':look} for kind in ('impression','detail','outbound')]
        events.append({'id':'saved','kind':'save_look','subject':look,'look_id':look})
        body=dict(activity_id=aid,version=1,session_id='anonymous-a',events=events)
        self.e.record_product_events(body);self.e.record_product_events(body)
        self.e.record_product_events(dict(body,session_id='anonymous-b',events=[dict(events[0],id='other')]))
        self.update(copy.deepcopy(self.c))
        self.e.record_product_events(dict(body,events=[dict(events[1],id='late')]))
        report=self.e.product_report(aid);row=next(p for p in report['products'] if p['subject']==item)
        self.assertEqual((row['impressions'],row['details'],row['seen_and_opened'],row['outbound'],report['look_saves']),(2,1,1,1,1))
        with self.assertRaises(ValueError):self.e.record_product_events(dict(body,events=[dict(events[0],subject='missing')]))
        other=copy.deepcopy(self.c);other['activity_id']='other_site';self.e.publish(other,0)
        self.assertFalse(any(p['details'] for p in self.e.product_report('other_site')['products']))
        self.assertEqual(self.e.stats(aid)['total_draws'],0)

    def test_same_user_concurrency_and_wins_cap(self):
        c = copy.deepcopy(self.c)
        c['tiers'][0]['probability'] = 1
        for t in c['tiers'][1:]: t['probability'] = 0
        self.update(c)
        def draw(_):
            try: return self.e.draw('one-user')
            except APIError as ex: return ex.status
        with ThreadPoolExecutor(max_workers=32) as pool:
            values = list(pool.map(draw, range(100)))
        ok = [x for x in values if isinstance(x,dict)]
        self.assertEqual(sorted(x['remaining_chances'] for x in ok), [0,1])
        self.assertEqual(sum(x['prize_id'] is not None for x in ok),1)
        self.assertEqual(values.count(429),98)
        self.assertEqual(self.e.stats()['total_draws'],2)

    def test_inventory_never_oversells_and_no_fallback(self):
        c = copy.deepcopy(self.c)
        c['tiers'][0].update(probability=1, stock_total=1)
        for t in c['tiers'][1:]: t['probability'] = 0
        self.update(c)
        with ThreadPoolExecutor(max_workers=32) as pool:
            out = list(pool.map(lambda i:self.e.draw(f'u{i}'), range(150)))
        self.assertEqual(sum(x['prize_id'] is not None for x in out),1)
        self.assertEqual(self.e.stats()['unique_users'],150)
        self.assertEqual(self.e.stats()['tiers'][1]['issued'],0)

    def test_spin_idempotency_recovers_after_restart_and_share(self):
        with ThreadPoolExecutor(max_workers=16) as pool:
            out = list(pool.map(lambda _:self.e.draw('u','request-1',True),range(30)))
        self.assertTrue(all(x == out[0] for x in out))
        self.assertEqual(self.e.stats()['total_draws'],1)
        self.assertEqual([x['item_id'] for x in out[0]['outfit_items']],self.e.merchandise.looks[out[0]['photo_look']])
        with ThreadPoolExecutor(max_workers=16) as pool:
            grants = list(pool.map(lambda _:self.e.share('u',out[0]['play_id']),range(30)))
        self.assertEqual(sum(x['granted'] for x in grants),1)
        db_path = Path(self.tmp.name)/'test.db'
        self.e.db.close()
        self.e = Engine(db_path,self.c,Catalog(),clock=lambda:self.now)
        self.assertEqual(self.e.draw('u','request-1',True),out[0])
        self.assertEqual(self.e.stats()['total_draws'],1)

    def test_hot_update_rollback_preserves_history_and_optimistic_version(self):
        for i in range(120): self.e.draw(f'u{i}')
        before = self.e.stats()
        c = copy.deepcopy(self.c); c['limits']['per_user_draws'] = 3
        c['tiers'][0]['stock_total'] += 30
        self.update(c)
        after = self.e.stats()
        self.assertEqual(before['total_draws'],after['total_draws'])
        self.assertEqual(before['unique_users'],after['unique_users'])
        self.assertEqual([t['issued'] for t in before['tiers']],[t['issued'] for t in after['tiers']])
        self.assertEqual(self.e.state('u0')['remaining_chances'],2)
        with self.assertRaises(APIError): self.e.publish(c,1)
        self.e.rollback(c['activity_id'],1,2)
        self.assertEqual(self.e.state('u0')['remaining_chances'],1)
        self.assertEqual(self.e.stats(),before)

    def test_daily_reset_uses_site_midnight_and_distinct_users_persist(self):
        self.now = datetime(2026,11,28,4,59,tzinfo=timezone.utc) # NY 23:59
        self.e.draw('u'); self.e.draw('u')
        with self.assertRaises(APIError): self.e.draw('u')
        self.now += timedelta(minutes=2)
        self.assertEqual(self.e.draw('u')['remaining_chances'],1)
        self.assertEqual(self.e.stats()['unique_users'],1)
        self.assertEqual(self.e.stats()['total_draws'],3)

    def test_wins_cap_survives_midnight_and_restart(self):
        config = copy.deepcopy(self.c)
        for i, tier in enumerate(config['tiers']):
            tier['probability'] = float(i == 0)
        self.update(config)
        self.now = datetime(2026, 11, 28, 4, 59, tzinfo=timezone.utc)
        first = self.e.draw('returning')
        self.assertIsNotNone(first['prize_id'])
        self.e.db.close()
        self.now += timedelta(minutes=2)
        self.e = Engine(Path(self.tmp.name)/'test.db', config, Catalog(), clock=lambda:self.now)
        next_day = self.e.draw('returning')
        self.assertEqual(next_day, {'prize_id': None, 'remaining_chances': 1})
        self.assertIsNotNone(self.e.draw('new-player')['prize_id'])

    def test_commentary_updates_only_existing_card_and_reuses_result(self):
        play = self.e.draw('player', 'r1', spin=True)
        stats = self.e.stats()
        def writer(items, **kwargs):
            self.assertEqual(items, play['outfit_items'])
            return dict(play['commentary_data'], source='ai', outfit_title='测试点评')
        updated = self.e.enrich_play('player', 'r1', play['activity_id'], writer)
        self.assertEqual(updated['commentary_data']['source'], 'ai')
        self.assertEqual(updated['play_id'], play['play_id'])
        self.assertEqual(updated['prize_id'], play['prize_id'])
        again = self.e.enrich_play('player', 'r1', play['activity_id'], lambda *_a, **_k: self.fail('duplicate call'))
        self.assertEqual(again, updated)
        self.assertEqual(self.e.stats(), stats)

    def test_invalid_configs_and_outside_window_do_not_mutate(self):
        for field,value in [('probability',float('nan')),('probability',True),('probability',1.5),('stock_total',1.5),('stock_total',True)]:
            c=copy.deepcopy(self.c);c['tiers'][0][field]=value
            with self.assertRaises(ValueError): validate(c)
        self.now = datetime(2027,1,2,tzinfo=timezone.utc)
        with self.assertRaises(APIError) as ctx: self.e.draw('u')
        self.assertEqual(ctx.exception.status,403)
        self.assertEqual(self.e.stats()['total_draws'],0)
        for uid in [None,0,True,'','x'*129]:
            with self.assertRaises(APIError): self.e.draw(uid)

    def test_rejected_publish_keeps_the_active_version_and_stats(self):
        self.e.draw('previous-player')
        before = self.e.versions()
        stats = self.e.stats()
        invalid_edits = (
            lambda cfg: cfg['gameplay_rules'].update(theme=123),
            lambda cfg: cfg['gameplay_rules'].update(theme='圣诞穿搭'),
            lambda cfg: cfg['gameplay_rules'].update(custom={'nested': [float('inf')]}),
            lambda cfg: cfg['tiers'][0]['reward'].update(currency='12A'),
            lambda cfg: cfg['tiers'][0]['reward'].update(currency='EUR'),
            lambda cfg: cfg['tiers'][0]['reward'].update(min_spend=-1),
            lambda cfg: cfg['tiers'][0].update(stock_total=2**63),
        )
        for edit in invalid_edits:
            candidate = copy.deepcopy(self.c)
            edit(candidate)
            with self.assertRaises(ValueError):
                self.e.publish(candidate, expected_version=1)
        self.assertEqual(self.e.versions(), before)
        self.assertEqual(self.e.stats(), stats)
        self.assertIn('photo_look', self.e.draw('next-player', 'r1', spin=True))

        france = copy.deepcopy(self.c)
        france['region'] = 'FR'
        for tier in france['tiers']:
            if 'currency' in tier['reward']:
                tier['reward']['currency'] = 'EUR'
        france['copy']['en']['title'] = 'Year-end sale'
        with self.assertRaisesRegex(ValueError, '法国站'):
            self.e.validate_draft(france)
        france['copy']['en']['title'] = 'Year-end Style Challenge'
        self.assertEqual(self.e.validate_draft(france)['region'], 'FR')

    def test_invalid_json_number_cannot_change_the_http_activity(self):
        candidate = copy.deepcopy(self.c)
        candidate['gameplay_rules']['extension'] = float('inf')
        raw = json.dumps({'config': candidate, 'expected_version': 1}).replace('Infinity', '1e309').encode()
        srv = make_server(self.e, port=0, admin_token='test-admin')
        thread = threading.Thread(target=srv.serve_forever, daemon=True)
        thread.start()
        try:
            base = f'http://127.0.0.1:{srv.server_port}'
            request = Request(base + '/api/admin/activities/publish', data=raw,
                              headers={'X-Admin-Token': 'test-admin', 'Content-Type': 'application/json'})
            with self.assertRaises(HTTPError) as raised:
                urlopen(request, timeout=5)
            with raised.exception as response:
                self.assertEqual(response.code, 400)
                self.assertEqual(json.load(response)['error'], 'bad_request')
            with urlopen(base + '/api/game/state?user_id=probe', timeout=5) as response:
                self.assertEqual(json.load(response)['config_version'], 1)
            self.assertEqual(len(self.e.versions()['versions']), 1)
        finally:
            srv.shutdown()
            srv.server_close()
            thread.join()

    def test_valid_publish_repairs_legacy_nonfinite_extension(self):
        malformed = copy.deepcopy(self.c)
        malformed['gameplay_rules']['extension'] = float('inf')
        self.e.db.execute('UPDATE activities SET config=? WHERE id=?',
                          (json.dumps(malformed), malformed['activity_id']))
        result = self.e.publish(self.c, expected_version=1)
        self.assertEqual(result['version'], 2)
        self.assertEqual(self.e.state('player')['config'], self.c)
        json.dumps(result, allow_nan=False)

    def test_catalog_metadata_stays_with_published_version(self):
        look, items = next(iter(self.e.merchandise.looks.items()))
        candidate = copy.deepcopy(self.c)
        candidate['gameplay_rules']['product_pool'] = {
            'photo': items, 'metadata': {items[0]: {'price_usd': 14.25, 'available': True}},
        }
        self.update(candidate)
        candidate['gameplay_rules']['product_pool']['metadata'][items[0]]['price_usd'] = 18.50
        self.update(candidate)
        historical = self.e.game_catalog(version=2)
        self.assertEqual(historical['version'], 2)
        self.assertEqual(historical['looks'][look], items)
        self.assertEqual(historical['products'][0]['price_usd'], 14.25)
        self.assertEqual(self.e.game_catalog()['products'][0]['price_usd'], 18.50)

    def test_failed_spin_rolls_back_and_reset_is_explicit(self):
        original = self.e.catalog.pick_photo
        self.e.catalog.pick_photo = lambda *_: (_ for _ in ()).throw(RuntimeError('asset unavailable'))
        with self.assertRaises(RuntimeError): self.e.draw('u','fail',True)
        self.assertEqual(self.e.stats()['total_draws'],0)
        self.e.catalog.pick_photo = original
        self.e.draw('u')
        minimal = {'activity_id':self.c['activity_id'],'per_user_draws':2,'per_user_wins':1,'tiers':self.c['tiers'],'time_window':self.c['time_window']}
        self.e.publish(minimal,reset=True)
        self.assertEqual(self.e.stats()['total_draws'],0)
        self.assertEqual(self.e.versions()['config']['limits']['reset_period'],'none')

    def test_http_auth_validation_and_cors(self):
        srv = make_server(self.e, port=0, reset_token='test-reset', admin_token='test-admin', origins=['http://localhost:5173'])
        thread = threading.Thread(target=srv.serve_forever,daemon=True);thread.start()
        base = f'http://127.0.0.1:{srv.server_port}'
        def req(path,data=None,headers=None):
            r = Request(base+path,data=data,headers=headers or {})
            try:
                with urlopen(r) as response: return response.status,json.load(response),response.headers
            except HTTPError as err:
                with err: return err.code,json.load(err),err.headers
        try:
            self.assertEqual(req('/api/draw',b'[]')[0],400)
            self.assertEqual(req('/api/draw',b'{')[0],400)
            self.assertEqual(req('/api/draw',b'{}')[0],400)
            self.assertEqual(req('/api/reset',b'{}')[0],401)
            self.assertEqual(req('/api/admin/activities')[0],401)
            status,body,headers=req('/health',headers={'Origin':'http://localhost:5173'})
            self.assertEqual(status,200)
            self.assertEqual(headers['Access-Control-Allow-Origin'],'http://localhost:5173')
            self.assertEqual(req('/api/admin/ai/generate',b'{"input_text":"hello"}',{'X-Admin-Token':'test-admin'})[0],503)
        finally:
            srv.shutdown();srv.server_close();thread.join()

    def test_cross_site_new_activity_isolates_users_and_inventory(self):
        self.e.draw('u','one',True)
        old=self.e.stats()
        c=copy.deepcopy(self.c)
        c.update(activity_id='gb_copy',region='GB')
        c['time_window']={'start':'2026-11-27T00:00:00+00:00','end':'2026-12-31T23:59:59+00:00','timezone':'Europe/London'}
        for t in c['tiers']:
            if 'currency' in t['reward']: t['reward']['currency']='GBP'
        self.e.publish(c,expected_version=0)
        self.assertEqual(self.e.stats()['total_draws'],0)
        self.assertEqual(self.e.state('u')['remaining_chances'],2)
        self.assertEqual(self.e.stats(self.c['activity_id']),old)
        self.assertEqual(self.e.play('u','one',self.c['activity_id'])['activity_id'],self.c['activity_id'])

    def test_share_old_day_and_unsafe_rollback_blocked(self):
        play=self.e.draw('u','one',True)
        self.now += timedelta(days=1)
        with self.assertRaises(APIError) as ex: self.e.share('u',play['play_id'])
        self.assertEqual(ex.exception.status,409)
        c=copy.deepcopy(self.c)
        c['tiers'][0]['probability']=1
        for t in c['tiers'][1:]: t['probability']=0
        c['tiers'][0]['stock_total']=200
        self.update(c)
        for i in range(101): self.e.draw(f'winner{i}')
        before=self.e.stats()
        with self.assertRaises(APIError): self.e.rollback(c['activity_id'],1,2)
        self.assertEqual(self.e.stats(),before)
        self.assertEqual(self.e.versions()['version'],2)

    def test_localized_replay_keeps_saved_ai_note_and_draw_count(self):
        original = self.e.draw('reader', 'look', spin=True, locale='fr')
        aid = original['activity_id']
        def french_note(items, **kwargs):
            return dict(original['commentary_data'], source='ai', locale=kwargs['locale'])
        saved = self.e.enrich_play('reader', 'look', aid, french_note, locale='fr-FR')
        self.assertEqual(self.e.play('reader', 'look', aid, locale='fr'), saved)
        def unexpected_call(*args, **kwargs):
            self.fail('Repeated model request for the same language')
        self.assertEqual(self.e.enrich_play('reader', 'look', aid, unexpected_call, locale='fr'), saved)
        translated = self.e.play('reader', 'look', aid, locale='de-DE')
        self.assertEqual(translated['play_id'], saved['play_id'])
        self.assertEqual(translated['commentary_data']['locale'], 'de-DE')
        self.assertEqual(self.e.play('reader', 'look', aid), saved)
        self.assertEqual(self.e.stats(aid)['total_draws'], 1)

    def test_multilocale_commentary_and_markets_http_endpoint(self):
        play_fr = self.e.draw('u-fr', 'req-fr', spin=True, locale='fr')
        self.assertEqual(play_fr['commentary_data']['locale'], 'fr')
        self.assertEqual(play_fr['commentary_data']['source'], 'preset')
        # Re-requesting commentary in another locale without AI returns localized preset commentary cleanly
        ar_view = self.e.enrich_play('u-fr', 'req-fr', play_fr['activity_id'], None, locale='ar')
        self.assertEqual(ar_view['commentary_data']['locale'], 'ar')
        # AI writer receives the requested locale kwarg
        seen = {}
        def ai_writer(items, event_theme='', timeout_s=3.0, locale='zh'):
            seen['locale'] = locale
            return dict(play_fr['commentary_data'], source='ai', locale=locale, outfit_title='Look FR')
        ai_fr = self.e.enrich_play('u-fr', 'req-fr', play_fr['activity_id'], ai_writer, locale='fr')
        self.assertEqual(seen['locale'], 'fr')
        self.assertEqual(ai_fr['commentary_data']['source'], 'ai')
        self.assertEqual(ai_fr['commentary_data']['outfit_title'], 'Look FR')

        srv = make_server(self.e, port=0, reset_token='test-reset', admin_token='test-admin', origins=['http://localhost:5173'])
        thread = threading.Thread(target=srv.serve_forever, daemon=True); thread.start()
        base = f'http://127.0.0.1:{srv.server_port}'
        try:
            with urlopen(Request(base + '/api/markets')) as resp:
                self.assertEqual(resp.status, 200)
                markets_body = json.load(resp)
            codes = {m['region'] for m in markets_body['markets']}
            self.assertEqual(len(codes), 35)
            self.assertTrue({'FR', 'US', 'CH', 'HK', 'TW', 'IL', 'VN', 'CL'}.issubset(codes))
            with urlopen(Request(base + '/api/markets/FR/events')) as resp:
                self.assertEqual(resp.status, 200)
                fr_body = json.load(resp)
            self.assertEqual(fr_body['market']['currency'], 'EUR')
            self.assertTrue(len(fr_body['events']) >= 1)
            with urlopen(Request(base + '/api/markets/IL/events')) as resp:
                self.assertEqual(resp.status, 200)
                il_body = json.load(resp)
            self.assertEqual(il_body['market']['currency'], 'ILS')
            self.assertTrue(il_body['market']['rtl'])
        finally:
            srv.shutdown(); srv.server_close(); thread.join()


if __name__ == '__main__': unittest.main()
