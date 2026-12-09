"""Five-tier pack rewards and their market-specific admission rules."""
from datetime import timedelta

from ai_engine.pack_template import pack_site
from .pack_ledger import INVITE_DAILY_LIMIT


TIER_TYPES = {
    'T1_PRODUCT': 'product', 'T2_GOLD': 'coupon', 'T3_SILVER': 'coupon',
    'T4_FREESHIP': 'free_shipping', 'T5_POINTS': 'points',
}


def five_tier(config):
    return config.get('gameplay_rules', {}).get('prize_system') == 'v1.1'


def upgrade_invite_rules(config):
    if five_tier(config):
        rules = config['gameplay_rules']
        bonus = rules.get('invite_bonus')
        if rules.get('invite_required') == 3 and isinstance(bonus, dict) and bonus.get('max_bonus_draws_per_day') == 2:
            rules['invite_required'] = 1
            bonus['max_bonus_draws_per_day'] = INVITE_DAILY_LIMIT
    return config


def validate_pool(config):
    rules = config['gameplay_rules']
    if config['gameplay'] != 'style_slot' or config['limits'] != {
            'per_user_draws': 2, 'per_user_wins': 2, 'reset_period': 'daily'}:
        raise ValueError('五档奖池须使用穿搭开包、每日两次基础机会和每日两次中奖上限。')
    bonus = rules.get('invite_bonus')
    if (rules.get('share_bonus_draws') != 1 or rules.get('invite_required') != 1
            or not isinstance(bonus, dict) or type(bonus.get('bonus_draws')) is not int
            or bonus.get('bonus_draws') != 1 or bonus.get('max_bonus_draws_per_day') != INVITE_DAILY_LIMIT
            or bonus.get('carry_over') is not True or bonus.get('count_after') != 'friend_first_pack_open'):
        raise ValueError('每天首次分享加一次，每位受邀好友首次开包加一次，每日最多三次助力，多余助力结转。')
    disabled = rules.get('disabled_prizes', [])
    if not isinstance(disabled, list) or not all(isinstance(pid,str) and pid in TIER_TYPES for pid in disabled) or len(set(disabled)) != len(disabled):
        raise ValueError('停发名单须使用有效且不重复的五档奖品编号。')
    site = pack_site(config['region'])
    if not site or config['time_window']['timezone'] != site['default_timezone']:
        raise ValueError('五档奖池须使用站点资料中的货币和时区。')
    if [t['prize_id'] for t in config['tiers']] != list(TIER_TYPES):
        raise ValueError('请保留完整的 T1 商品、T2 金券、T3 银券、T4 免邮和 T5 积分。')
    for tier in config['tiers']:
        pid, reward = tier['prize_id'], tier['reward']
        if reward['type'] in ('product','coupon') and reward.get('currency') != site['currency']:
            raise ValueError(f'{pid} 须使用站点币种 {site["currency"]}。')
        if reward['type'] != TIER_TYPES[pid] or not isinstance(reward.get('value'), (int,float)) or reward['value'] <= 0:
            raise ValueError(f'{pid} 奖品类型或面额无效。')
        if reward['type'] == 'coupon' and (not isinstance(reward.get('min_spend'), (int,float))
                                          or reward['min_spend'] <= reward['value']):
            raise ValueError(f'{pid} 最低消费必须高于优惠金额。')
        if reward['type'] == 'points' and reward['value'] != 100:
            raise ValueError('T5 奖品为 100 积分。')


def issuance(play_id, tier, items, config, now, coupon):
    reward = tier['reward']
    kind = reward['type']
    award = dict(coupon or {}, play_id=play_id, prize_id=tier['prize_id'], reward=reward,
                 simulated=True, pack_reward=True, reward_status='issued', region=config['region'],
                 issued_at=now.isoformat(), timezone=config['time_window']['timezone'])
    if kind in ('coupon', 'free_shipping', 'points') and not award.get('expires_at'):
        days = 30 if kind == 'points' else 7
        award.update(validity={'mode': 'hours', 'hours': days * 24}, expires_at=(now+timedelta(days=days)).isoformat())
    if kind == 'product':
        main = next(i for i in items if i['slot_type'] in ('dress', 'top'))
        metadata = config['gameplay_rules'].get('product_pool', {}).get('metadata', {})
        price = metadata.get(main['item_id'], {}).get('price_usd')
        award.update(catalog_item_id=main['item_id'], product_name=main.get('name_en') or main['name_zh'],
                     local_purchase_price=reward['value'], currency=reward['currency'],
                     original_price=price, original_currency='USD' if price is not None else None,
                     redemption_status='eligible')
    return award
