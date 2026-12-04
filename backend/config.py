import json
import math
import re
from datetime import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from ai_engine.reference_data import get_site_info
from ai_engine.validator import FORBIDDEN_CONTENT_TERMS


CURRENCY_CODE = re.compile(r'[A-Z]{3}')
MAX_SQLITE_INTEGER = 2**63 - 1
EVENT_TERMS = re.compile('|'.join(rf'(?<!\w){re.escape(term)}(?!\w)' if term.isascii() else re.escape(term)
                                  for term in FORBIDDEN_CONTENT_TERMS), re.IGNORECASE)
FR_MARKETING_TERMS = re.compile(r'\b(?:promotions?|sales?)\b', re.IGNORECASE)


def json_text(value):
    try:
        text = json.dumps(value, ensure_ascii=False, allow_nan=False)
        text.encode('utf-8')
        return text
    except (ValueError, TypeError, UnicodeError, RecursionError) as exc:
        raise ValueError('需要可编码为 UTF-8 的 JSON，数值必须有限') from exc


def visible_text(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for item in value.values():
            yield from visible_text(item)
    elif isinstance(value, list):
        for item in value:
            yield from visible_text(item)


def validate_visible_copy(config, rules):
    theme = rules.get('theme', '')
    for field, value in [('gameplay_rules.theme', theme), ('copy', config.get('copy')),
                         ('no_prize.i18n', config.get('no_prize')),
                         *[(f'tiers[{i}].i18n', tier.get('i18n')) for i, tier in enumerate(config['tiers'])]]:
        for content in visible_text(value):
            if EVENT_TERMS.search(content):
                raise ValueError(f'{field} 含赛题禁止的节庆或品牌用语，请采用中立商业主题')
            if config['region'] == 'FR' and FR_MARKETING_TERMS.search(content):
                raise ValueError(f'{field} 含法国站项目内部营销用语限制，请更换表述')


def integer(value, minimum=0):
    return type(value) is int and minimum <= value <= MAX_SQLITE_INTEGER


def finite_number(value):
    return type(value) is int or (type(value) is float and math.isfinite(value))


def validate(raw, full=False):
    """Validate without coercing strings, booleans or fractional stock."""
    if not isinstance(raw, dict):
        raise ValueError('配置必须是对象')
    c = json.loads(json_text(raw))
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
        if not finite_number(p) or not 0 <= p <= 1:
            raise ValueError('probability 必须为 0 到 1 的有限数值')
        if not integer(stock):
            raise ValueError('stock_total 必须为 SQLite 支持的非负整数')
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
    except (KeyError, TypeError, AttributeError, ValueError, ZoneInfoNotFoundError, OverflowError) as exc:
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
        if 'theme' in rules and not isinstance(rules['theme'], str):
            raise ValueError('gameplay_rules.theme 必须是字符串')
        for k in ('gameplay', 'region', 'default_locale'):
            if not isinstance(c.get(k), str) or not c[k].strip():
                raise ValueError(f'{k} 必须是非空字符串')
        if not isinstance(c.get('locales'), list) or not c['locales'] or not all(isinstance(x, str) and x for x in c['locales']):
            raise ValueError('locales 必须是非空语言数组')
        if c['default_locale'] not in c['locales']:
            raise ValueError('default_locale 必须属于 locales')
        site = get_site_info(c['region'])
        validate_visible_copy(c, rules)
        for t in tiers:
            r = t.get('reward', {})
            if not isinstance(r, dict) or r.get('type') not in ('coupon', 'product', 'points', 'free_shipping', 'gift'):
                raise ValueError('reward.type 无效')
            v = r.get('value')
            if not finite_number(v) or v < 0:
                raise ValueError('reward.value 无效')
            currency = r.get('currency')
            if r['type'] in ('coupon', 'product'):
                if not isinstance(currency, str) or not CURRENCY_CODE.fullmatch(currency):
                    raise ValueError('金额奖品需 3 位大写字母的 ISO 币种代码')
                if site and currency != site['currency']:
                    raise ValueError(f"{c['region']} 站点的金额奖品必须使用 {site['currency']}")
            elif currency is not None:
                raise ValueError('非金额奖品不可设置 currency')
            if 'min_spend' in r and (not finite_number(r['min_spend']) or r['min_spend'] < 0 or not currency):
                raise ValueError('reward.min_spend 必须为同币种的非负数')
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
