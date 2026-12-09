import json
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

from ai_engine import adapter
from ai_engine.operations import compose
from backend.catalog import Catalog, photo_catalog
from backend.engine import APIError, Engine


class PackRewardsTest(unittest.TestCase):
    def setUp(self):
        self.cfg = json.loads((Path(__file__).resolve().parents[1]/'configs/style_slot_v11.json').read_text('utf-8'))
        self.aid = self.cfg['activity_id']
        self.now = datetime(2026, 12, 6, 4, 59, tzinfo=timezone.utc)
        self.engine = Engine(':memory:', self.cfg, Catalog(), clock=lambda: self.now)
        self.addCleanup(self.engine.db.close)
        self.engine.rng = SimpleNamespace(random=lambda: 0)

    def play(self, uid, request='first', **opts):
        return self.engine.draw(uid, request, spin=True, **opts)

    def share(self, uid, play):
        task = self.engine.share_start(self.aid, uid, play['play_id'])
        return self.engine.share_claim(task['share_token'], 'claim')

    def test_preview_uses_published_odds_without_recording_draws(self):
        before = self.engine.stats(self.aid)
        version = self.engine.active(self.aid)[0]['version']
        counts = Counter()
        for step in range(1000):
            self.engine.rng.random = lambda: (step + 0.5) / 1000
            counts[self.engine.preview_prize(self.aid, version)['prize_id']] += 1
        self.assertEqual(counts, {None: 814, 'T1_PRODUCT': 1, 'T2_GOLD': 5, 'T3_SILVER': 30,
                                 'T4_FREESHIP': 50, 'T5_POINTS': 100})
        self.assertEqual(self.engine.stats(self.aid), before)
        with self.assertRaises(APIError) as error:
            self.engine.preview_prize(self.aid, version + 1)
        self.assertEqual(error.exception.status, 409)
        self.engine.rng.random = lambda: 0
        self.engine.db.execute('UPDATE stock SET issued=? WHERE activity=? AND prize=?',
                               (self.cfg['tiers'][0]['stock_total'], self.aid, 'T1_PRODUCT'))
        self.assertIsNone(self.engine.preview_prize(self.aid, version)['prize_id'])

    def test_allowances_daily_wins_rollover_and_first_friend_binding(self):
        first = self.play('owner')
        self.assertFalse(self.engine.state('owner')['share_bonus_awarded_today'])
        self.assertEqual(self.share('owner', first)['bonus_draws_awarded'], 1)
        code = self.engine.invite_link(self.aid, 'owner')['invite_code']
        other = self.engine.invite_link(self.aid, 'other')['invite_code']
        with self.assertRaises(APIError):
            self.engine.invite_accept(self.aid, 'owner', code)
        for i in range(4):
            uid = 'friend'+str(i)
            self.engine.invite_accept(self.aid, uid, code)
            with self.assertRaises(APIError):
                self.engine.invite_accept(self.aid, uid, other)
            self.assertEqual(self.engine.state('owner')['invite']['valid_friends'], i)
            self.play(uid)
            self.play(uid)
            invite = self.engine.state('owner')['invite']
            self.assertEqual(invite['bonus_draws_issued_today'], min(i+1,3))
        self.assertEqual(self.engine.state('owner')['chances'], dict(base_remaining=1, share_remaining=1,
                         invite_remaining=3, total_remaining=5, daily_max=6))
        for i, source in enumerate(['base', 'share', 'invite', 'invite', 'invite']):
            result = self.play('owner', str(i))
            self.assertEqual(result['chance_type'], source)
            self.assertEqual(result['draw']['is_win'], i==0)
            self.assertTrue(result['outfit']['main_item_id'])
            self.assertEqual(result['daily_wins_used'], 2)
        with self.assertRaises(APIError) as error:
            self.play('owner', 'six')
        self.assertEqual(error.exception.status, 429)
        self.assertTrue(self.engine.state('owner')['share_bonus_awarded_today'])
        self.assertEqual(self.engine.state('owner')['invite']['pending_bonus_draws'], 1)
        self.now += timedelta(minutes=1)
        next_day = self.engine.state('owner')
        self.assertFalse(next_day['share_bonus_awarded_today'])
        self.assertEqual(next_day['chances']['total_remaining'], 3)
        self.assertEqual(next_day['invite']['pending_bonus_draws'], 0)
        self.assertEqual(next_day['wins']['used'], 0)
        self.assertTrue(self.play('owner', 'tomorrow')['draw']['is_win'])
        self.assertEqual(self.engine.state('owner')['chances']['invite_remaining'], 1)

    def test_published_legacy_invites_upgrade_without_crediting_paid_friends_again(self):
        cfg = deepcopy(self.cfg)
        cfg['gameplay_rules']['invite_required'] = 3
        cfg['gameplay_rules']['invite_bonus']['max_bonus_draws_per_day'] = 2
        with tempfile.TemporaryDirectory() as directory:
            database = Path(directory) / 'existing.sqlite3'
            with sqlite3.connect(database) as db:
                db.executescript('''CREATE TABLE pack_days(activity TEXT, uid TEXT, period TEXT, invites INTEGER DEFAULT 0,
                    share_used INTEGER DEFAULT 0, PRIMARY KEY(activity,uid,period));''')
                db.execute("INSERT INTO pack_days VALUES(?, 'owner', '2026-12-05', 1, 0)", (self.aid,))
            db.close()
            engine = Engine(database, cfg, Catalog(), clock=lambda: self.now)
            try:
                with engine.transaction():
                    engine.db.execute('UPDATE activities SET config=? WHERE id=?', (json.dumps(cfg), self.aid))
                    engine.pack.add_bonus(self.aid, 'owner', '2026-12-05', 1)
                    engine.db.executemany("INSERT INTO pack_friends VALUES(?,?, 'owner', ?)",
                                          [(self.aid, f'friend{i}', f'play{i}') for i in range(4)])
                state = engine.state('owner')
                self.assertEqual(state['config']['gameplay_rules']['invite_required'], 1)
                self.assertEqual(state['invite']['daily_limit'], 3)
                self.assertEqual(state['invite']['bonus_draws_issued_today'], 2)
                self.assertEqual(state['chances']['invite_remaining'], 2)
                self.assertEqual(engine.state('owner')['chances']['invite_remaining'], 2)
            finally:
                engine.db.close()

    def test_invite_panel_share_looks_up_the_last_play_when_the_browser_has_no_copy(self):
        with self.assertRaises(APIError) as error:
            self.engine.share_start(self.aid, 'owner')
        self.assertEqual(error.exception.body['error'], 'share_play_required')
        self.play('owner')
        task = self.engine.share_start(self.aid, 'owner')
        self.assertEqual(self.engine.share_claim(task['share_token'], 'panel-share')['bonus_draws_awarded'], 1)
        self.assertTrue(self.engine.state('owner')['share_bonus_awarded_today'])

    def test_share_expiry_duplicates_and_late_invites(self):
        own = self.play('owner')
        token = self.engine.share_start(self.aid, 'owner', own['play_id'])['share_token']
        self.assertEqual(self.engine.state('owner')['chances']['share_remaining'], 0)
        with self.assertRaises(APIError):
            self.engine.share_start(self.aid, 'other', own['play_id'])
        self.now += timedelta(minutes=11)
        with self.assertRaises(APIError):
            self.engine.share_claim(token,'late')
        tokens=[self.engine.share_start(self.aid,'owner',own['play_id'])['share_token'] for _ in range(10)]
        with ThreadPoolExecutor(8) as pool:
            grants=list(pool.map(lambda t:self.engine.share_claim(t,t),tokens))
        self.assertEqual(sum(g['bonus_draws_awarded'] for g in grants),1)
        self.assertEqual(self.engine.share_claim(tokens[0],tokens[0]),grants[0])
        self.play('late')
        code=self.engine.invite_link(self.aid,'owner')['invite_code']
        with self.assertRaises(APIError):
            self.engine.invite_accept(self.aid,'late',code)
        self.assertEqual(self.engine.state('owner')['invite']['valid_friends'],0)

    def test_currency_prices_template_and_independent_market_inventory(self):
        response=compose(dict(intent='reuse',market='JP',input_text='复制到日本站',config=self.cfg),self.now)
        draft=response['config']
        self.assertEqual(draft['region'],'JP')
        self.assertIsNone(draft['tiers'][0]['reward']['value'])
        self.assertTrue(all(tier['stock_total'] is None for tier in draft['tiers']))
        self.assertEqual((draft['default_locale'],draft['time_window']['timezone']),('ja-JP','Asia/Tokyo'))
        for tier in draft['tiers'][:3]:
            self.assertEqual(tier['reward']['currency'],'JPY')
            self.assertIsNone(tier['reward']['value'])
            self.assertIsNone(tier['reward'].get('min_spend'))
        self.assertTrue(any('JPY' in q for q in response['questions']))
        draft['time_window'].update(start='2026-12-01T00:00:00+09:00',end='2026-12-31T00:00:00+09:00')
        with self.assertRaises(ValueError):
            self.engine.publish(draft,expected_version=0)
        for i,(amount,minimum) in enumerate([(100,None),(5000,19900),(1000,4900)]):
            r=draft['tiers'][i]['reward'];r['value']=amount
            if minimum:r['min_spend']=minimum
        for tier,stock in zip(draft['tiers'],[17,75,240,650,1300]):
            tier['stock_total']=stock
        draft['tiers'][1].update(probability=.08, stock_total=75)
        draft['tiers'][2].update(probability=.19, stock_total=240)
        self.engine.publish(draft,expected_version=0)
        result=self.play('owner',aid=draft['activity_id'])
        self.assertEqual((result['reward_award']['currency'],result['reward_award']['local_purchase_price']),('JPY',100))
        self.assertEqual(self.engine.stats(self.aid)['tiers'][0]['issued'],0)
        reused=compose(dict(intent='reuse',market='JP',input_text='复制到日本站',config=self.cfg),self.now,self.engine.market_pack_template)
        self.assertEqual(reused['config']['tiers'],draft['tiers'])
        switched=compose(dict(intent='generate',market='JP',input_text='',prize_system='v1.1'),self.now,self.engine.market_pack_template)
        self.assertEqual(switched['config']['tiers'],draft['tiers'])
        self.assertEqual(switched['config']['default_locale'],'ja-JP')
        self.assertEqual(self.engine.active(self.aid)[1]['tiers'], self.cfg['tiers'])
        self.assertNotEqual(reused['config']['activity_id'],draft['activity_id'])

    def test_studio_appends_only_the_named_tier_stock(self):
        expected = deepcopy(self.cfg)
        expected['tiers'][2]['stock_total'] += 30
        for command in ('只把第三档银券的库存追加 30 份，其他不变。', '银券库存再增加30张'):
            result = compose(dict(intent='modify', config=self.cfg, input_text=command), self.now)
            self.assertEqual(result['config'], expected)
        for command in ('第二档银券库存追加30份', '第三档库存增加30%'):
            result = compose(dict(intent='modify', config=self.cfg, input_text=command), self.now)
            self.assertNotIn('config', result)
        self.assertEqual(self.cfg['tiers'][2]['stock_total'], 720)

    def test_ai_reads_target_inventory_before_requesting_copy(self):
        target = deepcopy(self.cfg)
        target['region']='JP'
        target['tiers'][0]['stock_total'] = 17
        for tier in target['tiers'][:3]:
            tier['reward']['currency'] = 'JPY'
        target['tiers'][0]['reward']['value'] = 100
        lookup = Mock(return_value=target)
        def response(**kwargs):
            payload = kwargs['user_prompt'].partition('【已发布的目标站五档模板】\n')[2]
            context, _ = json.JSONDecoder().raw_decode(payload)
            self.assertEqual(context['region'], 'JP')
            self.assertEqual(context['tiers'], target['tiers'])
            return {'mode':'reused', 'target_region':'JP', 'locales_patch':['ja']}, []
        ids = set()
        for _ in range(2):
            result = adapter.modify({'base_config':self.cfg,'input_text':'把美国站奖池复制到日本站，使用日语。'},
                                    llm_client=SimpleNamespace(chat_json=response), market_template=lookup)
            self.assertEqual(result['config']['tiers'], target['tiers'])
            ids.add(result['config']['activity_id'])
        self.assertEqual(len(ids), 2)
        self.assertEqual(lookup.call_count, 2)

    def test_pack_copy_requires_one_target_and_uses_official_site_rows(self):
        import csv
        from ai_engine.pack_template import apply_pack_template
        with (Path(__file__).resolve().parents[1]/'configs/sites.csv').open(encoding='utf-8-sig') as source:
            for site in csv.DictReader(source):
                draft={'region':site['region'],'time_window':{}}
                _,known=apply_pack_template(draft)
                self.assertEqual(draft['time_window']['timezone'],site['default_timezone'])
                self.assertTrue(all(t['reward']['currency']==site['currency'] for t in draft['tiers'][:3]))
                self.assertEqual(known,site['region']=='US')
        for intent,text in [('generate','日本和法国站做五档奖池'),('reuse','US 站奖池复制到 JP 和 FR')]:
            result=compose(dict(intent=intent,market='JP',input_text=text,config=self.cfg),self.now)
            self.assertEqual(result['status'],'clarification_required')
            self.assertNotIn('config',result)
        for template in [self.cfg,{**self.cfg,'region':'JP'}]:
            draft={'region':'JP','time_window':{}}
            _,known=apply_pack_template(draft,template)
            self.assertFalse(known)
            self.assertIsNone(draft['tiers'][1]['reward']['value'])
            self.assertIsNone(draft['tiers'][1]['stock_total'])

    def test_each_award_snapshot_main_item_and_redemption(self):
        for i,r in enumerate([0,.002,.01,.06,.15,.9]):
            self.engine.rng=SimpleNamespace(random=lambda:r)
            result=self.play(str(i))
            if i==5:
                self.assertIsNone(result['prize_id'])
                self.assertTrue(result['outfit_items'])
                continue
            award=result['reward_award']
            self.assertEqual(self.engine.state(str(i))['reward_awards'],[award])
            self.assertTrue(award['simulated'])
            if i:
                self.assertEqual((datetime.fromisoformat(award['expires_at'])-self.now).days,30 if i==4 else 7)
        self.engine.rng=SimpleNamespace(random=lambda:0)
        for slot in ['top','dress']:
            item=next(i for i in photo_catalog()['products'].values() if i['slot']==slot)
            play=self.play(slot,held_item_id=item['id'])
            award=play['reward_award']
            self.assertEqual(award['catalog_item_id'],item['id'])
            self.assertEqual(award['catalog_item_id'],play['outfit']['main_item_id'])
            with self.assertRaises(APIError):
                self.engine.redeem_product(self.aid,'other',play['play_id'])
            receipt=self.engine.redeem_product(self.aid,slot,play['play_id'])
            self.assertEqual(receipt['redemption_status'],'redeemed')
            self.assertEqual(receipt,self.engine.redeem_product(self.aid,slot,play['play_id']))

    def test_concurrent_last_stock_spin_retry_and_checker_base_limit(self):
        cfg=deepcopy(self.cfg);cfg['tiers'][0]['stock_total']=1
        self.engine.publish(cfg,expected_version=1)
        with ThreadPoolExecutor(16) as pool:
            results=list(pool.map(lambda i:self.play('u'+str(i%30)),range(90)))
        self.assertEqual(len({r['play_id'] for r in results}),30)
        self.assertEqual(len({r['play_id'] for r in results if r['prize_id']}),1)
        self.assertEqual(self.engine.stats()['total_draws'],30)
        self.assertEqual(self.engine.stats()['tiers'][0]['issued'],1)
        self.share('u0',results[0])
        self.engine.draw('u0')
        with self.assertRaises(APIError):
            self.engine.draw('u0')
        self.assertEqual(self.play('u0','extra')['chance_type'],'share')

    def test_points_expire_and_disabled_tier_keeps_its_probability(self):
        from ai_engine.validator import validate_config, contains_prize_promise
        self.assertTrue(validate_config(self.cfg)['passed'])
        self.assertFalse(contains_prize_promise('Silver coupon')[0])
        self.assertTrue(contains_prize_promise('试穿LV新品')[0])
        self.engine.rng=SimpleNamespace(random=lambda:.15)
        self.play('points')
        self.assertEqual(self.engine.state('points')['points_balance'],100)
        updated=deepcopy(self.cfg)
        updated['gameplay_rules']['disabled_prizes']=['T5_POINTS']
        self.engine.publish(updated,expected_version=1)
        self.assertFalse(self.play('another')['draw']['is_win'])
        self.assertEqual(self.engine.state('points')['tiers'][4]['availability'],'unavailable')
        self.assertEqual(self.engine.stats()['tiers'][4]['issued'],1)
        self.now+=timedelta(days=30)
        self.assertEqual(self.engine.state('points')['points_balance'],0)

    def test_publication_checks(self):
        for edit in [lambda c:c['tiers'].pop(),lambda c:c['tiers'][1]['reward'].update(min_spend=50),
                     lambda c:c['limits'].update(per_user_wins=1),lambda c:c['limits'].update(per_user_draws=4),
                     lambda c:c['gameplay_rules'].update(share_bonus_draws=2),
                     lambda c:c['gameplay_rules']['invite_bonus'].update(max_bonus_draws_per_day=2),
                     lambda c:c['gameplay_rules'].update(product_pool={'photo':[]}),
                     lambda c:c['tiers'][0]['reward'].update(currency='EUR')]:
            cfg=deepcopy(self.cfg);edit(cfg)
            with self.assertRaises(ValueError):
                self.engine.publish(cfg,expected_version=1)
