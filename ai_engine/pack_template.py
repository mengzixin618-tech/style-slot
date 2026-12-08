"""Build the five-tier draft from the target market's own price sheet."""
import copy
import csv
from functools import lru_cache
import json
import re
from pathlib import Path

from .reference_data import get_site_info


@lru_cache(maxsize=1)
def _sites():
    with (Path(__file__).resolve().parents[1]/'configs/sites.csv').open(encoding='utf-8-sig', newline='') as f:
        return {row['region']:row for row in csv.DictReader(f)}


def pack_site(region):
    known = get_site_info(region)
    site = _sites().get(known['region']) if known else None
    return site if site and site.get('currency') and site.get('default_timezone') else None


def requested(text):
    return bool(re.search(r'(?:五|5)\s*档.{0,10}(?:奖池|奖品|奖励)|(?:奖池|奖品).{0,8}(?:五|5)\s*档|\bv1\.1\b|five[- ]tier', text, re.I))


def apply_pack_template(config, market_template=None):
    site = pack_site(config['region'])
    if not site:
        raise ValueError('请先选择有站点资料的市场。')
    seed = json.loads((Path(__file__).resolve().parents[1] / 'configs/style_slot_v11.json').read_text(encoding='utf-8'))
    # Keep onboarding opt-in when generating a new prize-pool draft.
    seed['gameplay_rules'].pop('onboarding', None)
    cfg = config
    cfg.update(gameplay='style_slot', limits=seed['limits'])
    cfg['time_window']['timezone'] = site['default_timezone']
    cfg['gameplay_rules'] = {**seed['gameplay_rules'], **{k:v for k,v in cfg.get('gameplay_rules', {}).items()
                             if k in ('product_pool', 'theme', 'onboarding')}}
    if market_template and (market_template.get('region') != site['region'] or any(
            t['reward'].get('currency') != site['currency'] for t in market_template['tiers']
            if t['reward']['type'] in ('product','coupon'))):
        market_template = None
    if market_template and 'product_pool' in market_template.get('gameplay_rules',{}):
        cfg['gameplay_rules']['product_pool']=copy.deepcopy(market_template['gameplay_rules']['product_pool'])
    known = market_template is not None or site['region'] == seed['region']
    tiers = copy.deepcopy(market_template['tiers']) if market_template else seed['tiers']
    terms = {}
    for tier in tiers:
        if not known:
            tier['stock_total'] = None
        reward = tier['reward']
        if reward['type'] in ('product', 'coupon'):
            reward['currency'] = site['currency']
            if not known:
                reward['value'] = None
                if reward['type'] == 'coupon':
                    reward['min_spend'] = None
        if reward['type'] == 'coupon':
            terms[tier['prize_id']] = dict(kind='fixed', name='', scope='all', simulated=True,
                                          validity=dict(mode='hours', hours=168))
    cfg['tiers'] = tiers
    for pack in cfg.get('copy', {}).values():
        pack.pop('rules', None)
    return terms, known
