import copy
import math
from datetime import datetime
from zoneinfo import ZoneInfo


def integer(value, minimum=0):
    return type(value) is int and value >= minimum


def validate(raw, full=False):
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
    if wins is not None and wins > draws:
        raise ValueError('中奖上限不能超过基础参与次数')
    period = limits.get('reset_period', 'none')
    if period not in ('none', 'daily'):
        raise ValueError('reset_period 只能为 none 或 daily')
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
        if type(p) not in (int, float) or not math.isfinite(p) or not 0 <= p <= 1:
            raise ValueError('probability 必须为 0 到 1 的有限数值')
        if not integer(stock):
            raise ValueError('stock_total 必须为非负整数')
        ids.add(pid)
        probabilities.append(p)
    if math.fsum(probabilities) > 1 + 1e-12:
        raise ValueError('概率之和不能超过 1')
    try:
        tw = c['time_window']
        start, end = (datetime.fromisoformat(tw[k].replace('Z', '+00:00')) for k in ('start', 'end'))
        if start.utcoffset() is None or end.utcoffset() is None or start >= end:
            raise ValueError()
        if tw.get('timezone'):
            zone = ZoneInfo(tw['timezone'])
            if any(d.utcoffset() != d.astimezone(zone).utcoffset() for d in (start, end)):
                raise ValueError('日期偏移与 IANA 时区不一致')
    except (KeyError, TypeError, AttributeError, ValueError) as exc:
        raise ValueError('时间窗口无效，需带时区偏移且开始早于结束') from exc
    if period == 'daily' and not tw.get('timezone'):
        raise ValueError('daily 必须提供 IANA timezone')
    rules = c.get('gameplay_rules', {})
    if not isinstance(rules, dict):
        raise ValueError('gameplay_rules 必须是对象')
    for k, low in {'group_size': 2, 'leader_bonus_draws': 0, 'share_bonus_draws': 0,
                   'checkin_days_required': 1, 'invite_required': 1}.items():
        if k in rules and not integer(rules[k], low):
            raise ValueError(f'gameplay_rules.{k} 必须是 >= {low} 的整数')
    if full:
        for k in ('gameplay', 'region', 'default_locale'):
            if not isinstance(c.get(k), str) or not c[k].strip():
                raise ValueError(f'{k} 必须是非空字符串')
        if not isinstance(c.get('locales'), list) or not c['locales'] or not all(isinstance(x, str) and x for x in c['locales']):
            raise ValueError('locales 必须是非空语言数组')
        if c['default_locale'] not in c['locales']:
            raise ValueError('default_locale 必须属于 locales')
        for t in tiers:
            r = t.get('reward', {})
            if not isinstance(r, dict) or r.get('type') not in ('coupon', 'product', 'points', 'free_shipping', 'gift'):
                raise ValueError('reward.type 无效')
            v = r.get('value')
            if type(v) not in (int, float) or not math.isfinite(v) or v < 0:
                raise ValueError('reward.value 无效')
            if r['type'] in ('coupon', 'product') and (not isinstance(r.get('currency'), str) or len(r['currency']) != 3 or not r['currency'].isupper()):
                raise ValueError('金额奖品需 ISO 币种')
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
