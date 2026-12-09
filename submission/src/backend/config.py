import copy
import math
import re
from datetime import datetime
from zoneinfo import ZoneInfo

from ai_engine.reference_data import get_site_info


MAX_STOCK = 2**63 - 1  # SQLite stores and compares inventory counters as signed integers.
CURRENCY_CODE = re.compile(r'[A-Z]{3}')


def integer(value, minimum=0):
    return type(value) is int and value >= minimum


def finite_number(value):
    if type(value) not in (int, float):
        return False
    try:
        return math.isfinite(value)
    except OverflowError:
        return False


def validate(raw, full=False, *, allow_legacy_timezone=False):
    """Validate without coercing strings, booleans or fractional stock."""
    if not isinstance(raw, dict):
        raise ValueError('配置必须是对象')
    c = copy.deepcopy(raw)
    if c.get('effective') is False:
        raise ValueError('被标记为不可生效的草稿不能发布')
    if not isinstance(c.get('activity_id'), str) or not c['activity_id'].strip():
        raise ValueError('activity_id 必须是非空字符串')
    limits = c.get('limits', {})
    if not isinstance(limits, dict):
        raise ValueError('limits 必须是对象')
    draws = c.get('per_user_draws', limits.get('per_user_draws'))
    wins = c.get('per_user_wins', limits.get('per_user_wins'))
    if not integer(draws, 1) or (wins is not None and not integer(wins)):
        raise ValueError('参与次数必须是正整数；中奖上限必须是非负整数或 null')
    period = limits.get('reset_period', 'none')
    if period not in ('none', 'daily'):
        raise ValueError('reset_period 只能为 none 或 daily')
    if wins is not None and wins > draws and (not full or period == 'none'):
        raise ValueError('整场累计的中奖上限不能超过基础参与次数')
    c['limits'] = dict(limits, per_user_draws=draws, per_user_wins=wins, reset_period=period)
    tiers = c.get('tiers')
    if not isinstance(tiers, list) or not tiers:
        raise ValueError('tiers 必须是非空数组')
    ids, probabilities = set(), []
    for t in tiers:
        if not isinstance(t, dict):
            raise ValueError('档位必须是对象')
        pid, p, stock = t.get('prize_id'), t.get('probability'), t.get('stock_total')
        if not isinstance(pid, str) or not pid.strip() or pid in ids:
            raise ValueError('prize_id 必须非空且唯一')
        if type(p) not in (int, float) or not 0 <= p <= 1:
            raise ValueError('probability 必须为 0 到 1 的有限数值')
        if not integer(stock) or stock > MAX_STOCK:
            raise ValueError(f'stock_total 必须为 0 至 {MAX_STOCK} 的整数')
        ids.add(pid)
        probabilities.append(p)
    if math.fsum(probabilities) > 1 + 1e-12:
        raise ValueError('概率之和不能超过 1')
    try:
        tw = c.get('time_window')
        if not isinstance(tw, dict):
            raise ValueError()
        start, end = (datetime.fromisoformat(tw[k].replace('Z', '+00:00')) for k in ('start', 'end'))
        if start.utcoffset() is None or end.utcoffset() is None or start >= end:
            raise ValueError()
        timezone_name = tw.get('timezone')
        if timezone_name == '' and allow_legacy_timezone and period == 'none':
            timezone_name = None
        if timezone_name is not None:
            if not isinstance(timezone_name, str) or not timezone_name.strip():
                raise ValueError()
            zone = ZoneInfo(timezone_name)
            if any(d.utcoffset() != d.astimezone(zone).utcoffset() for d in (start, end)):
                raise ValueError('日期偏移与 IANA 时区不一致')
    except (KeyError, TypeError, AttributeError, ValueError, OverflowError) as exc:
        raise ValueError('时间窗口无效，需带时区偏移且开始早于结束') from exc
    if not timezone_name and (period == 'daily' or (full and not allow_legacy_timezone)):
        raise ValueError('请提供活动的 IANA timezone')
    rules = c.get('gameplay_rules', {})
    if not isinstance(rules, dict):
        raise ValueError('gameplay_rules 必须是对象')
    if 'onboarding' in rules and rules['onboarding'] != 'v1':
        raise ValueError('gameplay_rules.onboarding 必须是支持的引导版本 v1')
    if 'show_campaign_title' in rules and type(rules['show_campaign_title']) is not bool:
        raise ValueError('gameplay_rules.show_campaign_title 必须是布尔值')
    for k, low in {'group_size': 2, 'leader_bonus_draws': 0, 'share_bonus_draws': 0,
                   'checkin_days_required': 1, 'invite_required': 1}.items():
        if k in rules and not integer(rules[k], low):
            raise ValueError(f'gameplay_rules.{k} 必须是 >= {low} 的整数')
    if full:
        for k in ('gameplay', 'region', 'default_locale'):
            if not isinstance(c.get(k), str) or not c[k].strip():
                raise ValueError(f'{k} 必须是非空字符串')
        region = c['region'].strip().upper()
        site = get_site_info(region)
        if not re.fullmatch(r'[A-Z]{2}', region) and not (site and region in (site['region'], *site['aliases'])):
            raise ValueError('region 必须是站点资料中的代码或两位国家代码')
        locales = c.get('locales')
        if not isinstance(locales, list) or not locales or not all(isinstance(locale, str) and locale.strip() for locale in locales):
            raise ValueError('locales 必须是非空语言数组')
        if c['default_locale'] not in c['locales']:
            raise ValueError('default_locale 必须属于 locales')
        for t in tiers:
            r = t.get('reward', {})
            if not isinstance(r, dict) or r.get('type') not in ('coupon', 'product', 'points', 'free_shipping', 'gift'):
                raise ValueError('reward.type 无效')
            v = r.get('value')
            if not finite_number(v) or v < 0:
                raise ValueError('reward.value 无效')
            if r['type'] in ('coupon', 'product'):
                currency = r.get('currency')
                if not isinstance(currency, str) or not CURRENCY_CODE.fullmatch(currency):
                    raise ValueError('金额奖品需三位大写 ISO 币种代码')
                if site and currency != site['currency']:
                    raise ValueError(f'{t["prize_id"]} 的币种必须与目标市场 {site["currency"]} 一致')
                minimum = r.get('min_spend')
                if minimum is not None and (not finite_number(minimum) or minimum < 0):
                    raise ValueError(f'{t["prize_id"]} 的使用门槛必须为非负金额')
            elif r.get('currency') is not None:
                raise ValueError('免邮、积分和实物奖品不应设置币种')
            if r['type'] in ('free_shipping', 'gift') and v != 1:
                raise ValueError('free_shipping / gift 的 value 必须为 1')
    return c


def diff(before, after, path=''):
    if isinstance(before, dict) and isinstance(after, dict):
        out = []
        for key in sorted(before.keys() | after.keys()):
            p = f'{path}.{key}' if path else key
            out += diff(before.get(key), after.get(key), p)
        return out
    if isinstance(before, list) and isinstance(after, list) and len(before) == len(after):
        return [d for i, (a, b) in enumerate(zip(before, after)) for d in diff(a, b, f'{path}[{i}]')]
    return [] if before == after else [{'path': path, 'before': before, 'after': after}]
