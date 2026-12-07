import copy
import json
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import Mock

from ai_engine.market_knowledge import market, overview, search
from ai_engine.operations import compose, upcoming
from ai_engine.studio_assistant import assist
from ai_engine.llm_client import LLMProviderError
from backend.catalog import Catalog
from backend.engine import APIError, Engine

ROOT = Path(__file__).resolve().parents[1]
PROMPT = ('给法国站做一个年末穿搭抽奖，页面用法语。奖池放两档模拟券：满 50 欧减 5 欧，满 80 欧减 10 欧。'
          '第一档领取后 24 小时有效，第二档领取后 72 小时有效。用户抽之前就要能看到这两种券。')


class OperationsTest(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 4, 22, 59, tzinfo=timezone.utc)
        default = json.loads((ROOT / 'configs/style_slot.json').read_text(encoding='utf-8'))
        self.engine = Engine(':memory:', default, Catalog(), clock=lambda: self.now)
        self.addCleanup(self.engine.db.close)

    def test_studio_keeps_friend_assistance_inside_outfit_activities(self):
        draft=compose({'market':'US','input_text':'年末穿搭开袋，好友助力'},self.now)
        copied=compose({**draft,'intent':'reuse','market':'JP','input_text':'复制到日本站，好友助力'},self.now)
        edited=compose({**copied,'intent':'modify','input_text':'穿搭玩法带好友助力，每人每天两次'},self.now)
        for result in (draft,copied,edited):
            self.assertEqual(result['config']['gameplay'],'style_slot')
            self.assertEqual(result['config']['gameplay_rules']['share_bonus_draws'],1)
        self.assertEqual(copied['config']['region'],'JP')
        self.assertEqual(edited['config']['limits']['per_user_draws'],2)
        self.assertEqual(edited['config']['tiers'],copied['config']['tiers'])

    def test_studio_excludes_legacy_game_from_activity_choices(self):
        _,config=self.engine.active()
        legacy={**config,'activity_id':'old_wheel','gameplay':'wheel','gameplay_rules':{}}
        self.engine.publish(legacy,expected_version=0)
        self.assertIn('old_wheel',[row['id'] for row in self.engine.list_activities()])
        self.assertEqual([row['id'] for row in self.engine.list_activities('style_slot')],[config['activity_id']])
        for intent in ('modify','reuse','node'):
            result=compose({'intent':intent,'config':legacy,'market':'US','input_text':'每人每天两次'},self.now)
            self.assertEqual(result['status'],'clarification_required')
            self.assertNotIn('config',result)

    def french_draft(self):
        initial = compose({'input_text': PROMPT, 'market': 'FR'}, self.now)
        modified = compose({**initial, 'input_text': '只把第二档改为 48 小时', 'intent': 'modify',
                            'market': 'FR'}, self.now)
        self.assertEqual(initial['config']['tiers'], modified['config']['tiers'])
        self.assertEqual([row['validity']['hours'] for row in modified['details']['coupons'].values()], [24, 48])
        config, details = modified['config'], modified['details']
        config['time_window'].update(start='2026-12-04T09:00', end='2026-12-06T21:00')
        for row, probability in zip(config['tiers'], (.3, .5)):
            row.update(stock_total=1, probability=probability)
        return config, details

    def test_source_and_copy_with_market_local_day(self):
        index = overview()
        self.assertEqual(tuple(len(index[key]) for key in ('research','configurable','demo')), (32,38,6))
        self.assertEqual(len(market('EUROPE')['sources']), 2)
        self.assertFalse(market('GULF')['configurable'])
        self.assertEqual(market('KW')['currency'],'KWD')
        self.assertTrue(search('FR', locale='fr-FR', year=2026, kind='law'))
        self.assertEqual(upcoming(market('JP'), self.now)[0].isoformat(),'2026-12-05')
        neutral = compose({'market':'FR', 'input_text':'最近想做个活动'}, self.now)
        self.assertLessEqual(len(neutral['recommendations']),3)
        self.assertFalse(neutral['details']['node_confirmed'])
        self.assertTrue(all(row['source'] and row['reason'] for row in neutral['recommendations']))
        copy_to_au = compose({'market':'AU','intent':'reuse','config':neutral['config']},self.now)
        self.assertEqual(copy_to_au['details']['event_id'],'summer')
        self.assertEqual(copy_to_au['config']['default_locale'],'en-AU')
        self.assertEqual(copy_to_au['config']['time_window']['timezone'],'Australia/Sydney')
        self.assertEqual({row['reward']['currency'] for row in copy_to_au['config']['tiers']},{'AUD'})
        self.assertNotEqual(copy_to_au['config']['activity_id'], neutral['config']['activity_id'])
        for region, locale, currency in [('US','en-US','USD'),('MX','es-MX','MXN'),('JP','ja-JP','JPY'),('SG','en-SG','SGD')]:
            draft = compose({'market':region,'input_text':'做个年末穿搭抽奖'}, self.now)
            self.assertEqual(draft['config']['default_locale'],locale)
            self.assertEqual(draft['details']['currency'],currency)

    def test_china_local_activity_uses_simplified_chinese_and_simulated_cny(self):
        draft=compose({'input_text':'给中国站做年末穿搭测试'},self.now)
        config,details=draft['config'],draft['details']
        self.assertEqual(config['region'],'CN')
        self.assertEqual(config['default_locale'],'zh-CN')
        self.assertEqual(config['time_window']['timezone'],'Asia/Shanghai')
        self.assertEqual([row['reward']['currency'] for row in config['tiers']],['CNY','CNY'])
        self.assertTrue(all(row['simulated'] for row in details['coupons'].values()))
        config['time_window'].update(start='2026-12-04T09:00',end='2026-12-06T21:00')
        self.engine.publish(config,0,details=details)
        state=self.engine.state('cn-test',config['activity_id'])
        self.assertEqual(state['status'],'active')
        self.assertEqual(state['config']['copy']['zh-CN']['cta'],'参加抽奖')

    def test_published_pool_and_targeted_edits_across_markets(self):
        for region in overview()['configurable']:
            with self.subTest(region=region):
                draft=compose({'market':region,'input_text':'年末穿搭，使用模拟券：满50减5，满80减10'},self.now)
                config,terms=draft['config'],draft['details']
                config['time_window'].update(start='2026-12-01T00:00',end='2026-12-10T00:00')
                for tier in config['tiers']:
                    tier.update(probability=0,stock_total=2)
                    terms['coupons'][tier['prize_id']]['validity']={'mode':'hours','hours':24}
                aid=config['activity_id']
                self.engine.publish(config,0,details=terms)
                update=compose({**draft,'market':region,'intent':'modify',
                    'input_text':'第一档库存改为5张，第二档概率改为100%，领取后48小时有效'},self.now)
                expected=copy.deepcopy(config)
                expected['tiers'][0]['stock_total']=5
                expected['tiers'][1]['probability']=1
                self.assertEqual(update['config'],expected)
                expected_terms=copy.deepcopy(terms)
                expected_terms['coupons'][expected['tiers'][1]['prize_id']]['validity']['hours']=48
                self.assertEqual(update['details'],expected_terms)
                self.engine.publish(update['config'],1,details=update['details'])
                state=self.engine.state('player',market=region.lower())
                self.assertEqual((state['activity_id'],state['config_version']),(aid,2))
                with self.assertRaises(APIError):
                    self.engine.draw('player','stale',True,aid,expected_version=1)
                play=self.engine.draw('player','first',True,aid,character_id=0,expected_version=2)
                self.assertEqual(play['prize_id'],expected['tiers'][1]['prize_id'])
                self.assertEqual(play['coupon_award']['reward']['currency'],market(region)['currency'])
                self.assertEqual(play,self.engine.draw('player','first',True,aid,expected_version=1))
                final=self.engine.state('player',aid)
                self.assertEqual([t['stock_remaining'] for t in final['tiers']],[5,1])
                self.assertEqual(final['coupon_awards'],[play['coupon_award']])
        with self.assertRaises(APIError):
            self.engine.state('player',market='unknown')

    def test_ambiguous_reward_edits_keep_entire_draft(self):
        draft=compose({'market':'JP','input_text':'年末穿搭'},self.now)
        original=copy.deepcopy(draft)
        for command in ('库存改为500张','第0档库存改为5张','第一档库存改为10，第三档概率改为20%',
                        '不要把第二档改为满50减5','第二档改成满50欧减5欧','你好'):
            reply=compose({**draft,'market':'JP','intent':'modify','input_text':command},self.now)
            self.assertNotIn('config',reply,command)
            self.assertEqual(original,draft)
        reply=compose({**draft,'intent':'modify','market':'JP',
            'input_text':'第二档库存改为10张，并帮我设计新背景'},self.now)
        self.assertTrue(reply['review_required'])

    def test_exact_awards_inventory_idempotency_midnight(self):
        cfg, details = self.french_draft()
        self.engine.publish(cfg, 0, details=details)
        self.engine.rng = Mock()
        self.engine.rng.random.side_effect = [.1, .4, .4, .9]
        aid = cfg['activity_id']
        initial = self.engine.state('fr-first', aid)
        self.assertEqual(initial['status'],'active')
        self.assertEqual([row['terms']['validity']['hours'] for row in initial['tiers']],[24,48])
        first = self.engine.draw('fr-first','one',True,aid,'fr-FR',character_id=0)
        second = self.engine.draw('fr-second','two',True,aid,'fr-FR',character_id=0)
        for play, amount, minimum, hours in [(first,5,50,24),(second,10,80,48)]:
            self.assertEqual(play['character_id'],0)
            award = play['coupon_award']
            self.assertEqual((award['reward']['value'],award['reward']['min_spend']),(amount,minimum))
            self.assertEqual(datetime.fromisoformat(award['expires_at'])-datetime.fromisoformat(award['issued_at']),
                             timedelta(hours=hours))
        self.assertEqual(self.engine.draw('fr-second','two',True,aid),second)
        exhausted = self.engine.draw('fr-third','three',True,aid)
        self.assertIsNone(exhausted['prize_id'])
        self.assertEqual([row['availability'] for row in self.engine.state('fr-third',aid)['tiers']],
                         ['exhausted','exhausted'])
        self.now += timedelta(minutes=2)
        refreshed = self.engine.state('fr-second',aid)
        self.assertEqual(refreshed['remaining_chances'],1)
        self.assertEqual(refreshed['coupon_awards'],[second['coupon_award']])
        self.assertIsNone(self.engine.draw('fr-second','four',True,aid)['prize_id'])
        self.now += timedelta(days=3)
        self.assertEqual(self.engine.state('fr-second',aid)['status'],'ended')
        self.assertEqual(self.engine.draw('fr-second','two',True,aid),second)
        with self.assertRaises(APIError):
            self.engine.draw('fr-second','new',True,aid)

    def test_fixed_expiry_and_market_fields(self):
        cfg, details = self.french_draft()
        details['coupons']['COUPON_1']['validity'] = {'mode':'fixed','at':'2026-12-05T00:02'}
        invalid = copy.deepcopy(cfg)
        invalid['tiers'][0]['reward']['currency']='USD'
        with self.assertRaisesRegex(ValueError,'币种'):
            self.engine.validate_campaign(invalid,details)
        invalid = copy.deepcopy(cfg)
        invalid['copy']['fr-FR']['title']='Grande promotion'
        with self.assertRaisesRegex(ValueError,'内部规范'):
            self.engine.validate_campaign(invalid,details)
        self.engine.publish(cfg,0,details=details)
        self.engine.rng = Mock()
        self.engine.rng.random.return_value=.1
        aid=cfg['activity_id']
        win=self.engine.draw('first','win',True,aid)
        self.assertEqual(win['coupon_award']['expires_at'],'2026-12-05T00:02:00+01:00')
        self.now += timedelta(minutes=3)
        self.assertEqual(self.engine.state('second',aid)['tiers'][0]['availability'],'expired')
        self.assertIsNone(self.engine.draw('second','miss',True,aid)['prize_id'])

    def test_studio_model_status_and_grounded_copy(self):
        body={'market':'FR','intent':'generate','input_text':'我想做法国市场圣诞节活动'}
        draft=compose(body,self.now)
        self.assertEqual(draft['details']['event_id'],'year_end')
        self.assertFalse(draft['details']['node_confirmed'])
        self.assertNotIn('gameplay',{item['group'] for item in draft['suggestions']})
        client=Mock(is_configured=False)
        self.assertEqual(assist(copy.deepcopy(draft),body,client)['model']['status'],'unconfigured')
        client.chat_json.assert_not_called()
        client.configure_mock(is_configured=True,model='local-test')
        client.chat_json.side_effect=LLMProviderError('timeout')
        failed=assist(copy.deepcopy(draft),body,client)
        self.assertEqual(failed['model']['status'],'failed')
        self.assertEqual(failed['config'],draft['config'])
        client.chat_json.side_effect=None
        client.chat_json.return_value=({'summary':'可以采用中性穿搭主题。',
                                        'copy':{'fr-FR':{'title':'Noël chic'}}},[])
        used=assist(copy.deepcopy(draft),body,client)
        self.assertEqual(used['model']['status'],'used')
        self.assertEqual(used['config'],draft['config'])
        self.assertIn('sources',client.chat_json.call_args.args[1])
