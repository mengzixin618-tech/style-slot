import copy
import json
import unittest
from pathlib import Path

from backend.config import MAX_STOCK, validate
from backend.coupons import datetime_at, normalize_schedule, validate_details


ROOT = Path(__file__).resolve().parents[1]


class PrizeConfigContractTest(unittest.TestCase):
    def setUp(self):
        self.config = json.loads((ROOT / 'configs/style_slot.json').read_text(encoding='utf-8'))

    def test_minimal_checker_configuration_keeps_optional_reward_fields(self):
        minimum = dict(activity_id='checker', per_user_draws=1, per_user_wins=1,
                       tiers=[dict(prize_id='one', probability=1, stock_total=4)],
                       time_window=dict(start='2026-12-03T00:00:00Z', end='2026-12-04T00:00:00Z'))
        self.assertEqual(validate(minimum)['tiers'], minimum['tiers'])
        self.assertNotIn('limits', minimum)
        with self.assertRaisesRegex(ValueError, 'timezone'):
            validate(minimum, full=True)

    def test_daily_config_can_set_a_whole_event_win_cap_above_the_daily_draw_limit(self):
        self.config['limits'].update(per_user_draws=2, per_user_wins=5)
        self.assertEqual(validate(self.config, full=True)['limits']['per_user_wins'], 5)
        with self.assertRaisesRegex(ValueError, '中奖上限'):
            validate(self.config)
        self.config['limits']['reset_period'] = 'none'
        with self.assertRaisesRegex(ValueError, '中奖上限'):
            validate(self.config, full=True)

    def test_current_full_configs_require_timezone_but_stored_legacy_can_be_restored(self):
        self.config['limits']['reset_period'] = 'none'
        del self.config['time_window']['timezone']
        with self.assertRaisesRegex(ValueError, 'timezone'):
            validate(self.config, full=True)
        self.assertEqual(validate(self.config, full=True, allow_legacy_timezone=True), self.config)
        self.config['limits']['reset_period'] = 'daily'
        with self.assertRaisesRegex(ValueError, 'timezone'):
            validate(self.config, full=True, allow_legacy_timezone=True)

    def test_reward_currency_matches_known_market(self):
        for market, currency in [('US', 'USD'), ('UK', 'GBP'), ('KSA', 'SAR'), ('MENA', 'USD'), ('SG', 'SGD')]:
            with self.subTest(market=market):
                config = copy.deepcopy(self.config)
                config['region'] = market
                for tier in config['tiers'][:2]:
                    tier['reward']['currency'] = currency
                self.assertEqual(validate(config, full=True), config)
                config['tiers'][0]['reward'].update(type='product', currency='EUR')
                with self.assertRaisesRegex(ValueError, f'目标市场 {currency}'):
                    validate(config, full=True)
        for invalid in ['U1D', 'ÜSD', 'usd', 'USD\n']:
            with self.subTest(currency=invalid):
                self.config['tiers'][0]['reward']['currency'] = invalid
                with self.assertRaisesRegex(ValueError, 'ISO 币种'):
                    validate(self.config, full=True)
        self.config['tiers'][0]['reward']['currency'] = 'USD'
        self.config['tiers'][2]['reward']['currency'] = 'USD'
        with self.assertRaisesRegex(ValueError, '不应设置币种'):
            validate(self.config, full=True)
        self.config['region'] = 'US,GB'
        with self.assertRaisesRegex(ValueError, 'region'):
            validate(self.config, full=True)

    def test_prize_numbers_fail_as_validation_errors_before_storage(self):
        self.config['tiers'][0]['stock_total'] = MAX_STOCK
        self.assertEqual(validate(self.config)['tiers'][0]['stock_total'], MAX_STOCK)
        for field, value in [('stock_total', MAX_STOCK + 1), ('stock_total', True), ('stock_total', 0.5),
                             ('probability', 10**400), ('probability', float('nan')), ('probability', True)]:
            with self.subTest(field=field, value=value):
                config = copy.deepcopy(self.config)
                config['tiers'][0][field] = value
                with self.assertRaisesRegex(ValueError, field):
                    validate(config)
        for field in ['value', 'min_spend']:
            for value in [10**400, float('inf'), float('nan'), '10', True, -0.01]:
                with self.subTest(field=field, value=value):
                    config = copy.deepcopy(self.config)
                    config['tiers'][0]['reward'][field] = value
                    with self.assertRaises(ValueError):
                        validate(config, full=True)

    def test_prize_ids_unique_and_combined_probability_bounded(self):
        duplicate = copy.deepcopy(self.config)
        duplicate['tiers'][1]['prize_id'] = duplicate['tiers'][0]['prize_id']
        with self.assertRaisesRegex(ValueError, '唯一'):
            validate(duplicate)
        overfull = copy.deepcopy(self.config)
        overfull['tiers'][0]['probability'] = 0.7
        with self.assertRaisesRegex(ValueError, '概率之和'):
            validate(overfull)

    def test_invalid_configuration_shapes_report_value_errors(self):
        for malformed in [None, [], {'time_window': None}, {'time_window': []}, {'time_window': 42}]:
            with self.subTest(config=malformed), self.assertRaises(ValueError):
                normalize_schedule(malformed)
        for invalid in [None, '', 'Invalid/Zone', False, []]:
            with self.subTest(timezone=invalid):
                self.config['time_window']['timezone'] = invalid
                with self.assertRaises(ValueError):
                    validate(self.config, full=True)
        self.config['time_window']['timezone'] = 'America/New_York'
        self.config['copy'] = []
        with self.assertRaisesRegex(ValueError, '活动文案'):
            validate_details(self.details(), self.config)

    def test_fixed_amount_coupon_terms_require_market_currency_and_a_validity_object(self):
        details = self.details()
        self.assertEqual(validate_details(details, self.config), details | {'culture_intent': None, 'node_date': None})
        prize_id = self.config['tiers'][0]['prize_id']
        for validity in [None, [], 'hours', {'mode': 'hours', 'hours': True}, {'mode': 'hours', 'hours': 8761},
                         {'mode': 'fixed', 'at': '2026-11-26T09:00'}]:
            with self.subTest(validity=validity):
                bad = copy.deepcopy(details)
                bad['coupons'][prize_id]['validity'] = validity
                with self.assertRaisesRegex(ValueError, prize_id):
                    validate_details(bad, self.config)
        percent = copy.deepcopy(details)
        percent['coupons'][prize_id]['kind'] = 'percent'
        with self.assertRaisesRegex(ValueError, '固定金额券'):
            validate_details(percent, self.config)

    def test_mena_is_an_independent_usd_campaign_and_accepts_official_locale_defaults(self):
        details = self.details()
        self.config.update(region='MENA', locales=['ar', 'en'], default_locale='ar', copy={})
        self.config['time_window'] = dict(start='2026-12-01T00:00', end='2026-12-05T00:00', timezone='Asia/Riyadh')
        config = validate(normalize_schedule(self.config), full=True)
        self.assertTrue(config['time_window']['start'].endswith('+03:00'))
        self.assertEqual(validate_details(details, config)['currency'], 'USD')
        details['currency'] = 'SAR'
        with self.assertRaisesRegex(ValueError, '币种'):
            validate_details(details, config)

    def test_dst_gap_and_fold_require_an_unambiguous_valid_offset(self):
        zone = 'America/New_York'
        for ambiguous in ['2026-03-08T02:30', '2026-11-01T01:30']:
            with self.subTest(date=ambiguous), self.assertRaisesRegex(ValueError, '夏令时边界'):
                datetime_at(ambiguous, zone)
        with self.assertRaisesRegex(ValueError, '偏移'):
            datetime_at('2026-03-08T02:30-05:00', zone)
        self.assertEqual(datetime_at('2026-11-01T01:30-0400', zone).isoformat(), '2026-11-01T01:30:00-04:00')
        self.assertEqual(datetime_at('2026-11-01T01:30-0500', zone).isoformat(), '2026-11-01T01:30:00-05:00')

    def details(self):
        self.config.update(locales=['en-US'], default_locale='en-US')
        rule = dict(kind='fixed', name='', scope='all', simulated=True, validity=dict(mode='hours', hours=24))
        coupons = {tier['prize_id']: copy.deepcopy(rule) for tier in self.config['tiers'][:2]}
        return dict(currency='USD', event_id='year_end', node_confirmed=True, audience='all', target_note='',
                    coupons=coupons, visual={})


if __name__ == '__main__':
    unittest.main()
