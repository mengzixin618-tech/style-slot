"""Studio campaign details kept outside the official draw configuration."""
import copy
import math
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def datetime_at(value, zone):
    if not isinstance(value, str) or 'T' not in value:
        raise ValueError('请补填活动或优惠券的当地日期和时间。')
    try:
        when = datetime.fromisoformat(value.replace('Z', '+00:00'))
        tz = ZoneInfo(zone)
    except (ValueError, TypeError, ZoneInfoNotFoundError) as exc:
        raise ValueError('日期时间或 IANA 时区无效。') from exc
    if when.utcoffset() is not None:
        if when.astimezone(tz).utcoffset() != when.utcoffset():
            raise ValueError('时间的 UTC 偏移与活动时区不一致。')
        return when
    first, last = when.replace(tzinfo=tz,fold=0), when.replace(tzinfo=tz,fold=1)
    if first.utcoffset() != last.utcoffset():
        raise ValueError('该当地时间位于夏令时边界，请选择其他时间或明确填写正确的 UTC 偏移。')
    return first


def normalize_schedule(raw):
    config=copy.deepcopy(raw)
    window=config.get('time_window',{})
    for field in ('start','end'):
        zone=window.get('timezone')
        if zone:
            window[field]=datetime_at(window.get(field),zone).isoformat()
    return config


def validate_details(raw, config):
    from ai_engine.market_knowledge import market, FR_WORDS, RESTRICTED_THEME
    if not isinstance(raw,dict):
        raise ValueError('活动扩展配置必须为对象。')
    region=config['region']
    profile=market(region)
    if not profile or not profile['configurable']:
        raise ValueError('请指定具体国家站点。')
    if raw.get('currency')!=profile['currency']:
        raise ValueError('券币种必须与目标市场一致。')
    if any(locale not in profile['locales'] for locale in config['locales']):
        raise ValueError('请选择此市场支持的语言。')
    copy_fields=[value for pack in config.get('copy',{}).values() if isinstance(pack,dict)
                 for value in pack.values() if isinstance(value,str)]
    language_text=' '.join([str(config.get('gameplay_rules',{}).get('theme','')),*copy_fields])
    if RESTRICTED_THEME.search(language_text):
        raise ValueError('比赛内容限制：请选择年末穿搭或换季衣橱等商业主题。')
    event_id=raw.get('event_id')
    if event_id and event_id not in ('year_end','season','summer','valentine') and not any(
            node['event_id']==event_id and node.get('event_type')!='culture' for node in profile['events']):
        raise ValueError('请选择当前市场的商业节点，或填写独立商业主题。')
    if raw.get('audience','all')!='all':
        raise ValueError('当前未接入 CRM 人群包，不能发布定向投放。')
    if raw.get('node_confirmed') is not True:
        raise ValueError('请确认所选节点及其比赛适用性。')
    if region=='FR' and (FR_WORDS.search(language_text) or 'soldes' in language_text.casefold()
                         or 'soldes' in str(event_id)):
        raise ValueError('法国站：promotion / sale 受项目内部规范限制。Soldes 需提供当地适用条件及排期证明。')
    coupons=raw.get('coupons')
    if not isinstance(coupons,dict):
        raise ValueError('请补齐券条款。')
    result={}
    zone=config['time_window']['timezone']
    for tier in config['tiers']:
        pid,reward=tier['prize_id'],tier['reward']
        if reward['type']!='coupon':
            continue
        row=coupons.get(pid)
        if not isinstance(row,dict):
            raise ValueError(f'{pid} 缺券条款。')
        kind=row.get('kind')
        limit=reward.get('min_spend')
        if (kind not in ('fixed','percent') or reward['currency']!=raw['currency']
                or reward['value']<=0 or kind=='percent' and reward['value']>100
                or type(limit) not in (int,float) or not math.isfinite(limit) or limit<0):
            raise ValueError(f'{pid} 面额、币种或门槛无效。')
        if kind!='fixed':
            raise ValueError('当前协议仅支持固定金额券。')
        if row.get('simulated') is not True:
            raise ValueError(f'{pid} 暂无已接入的真实券资格与库存，请确认模拟权益或保留草稿。')
        name=row.get('name','')
        if not isinstance(name,str) or len(name)>120 or RESTRICTED_THEME.search(name):
            raise ValueError(f'{pid} 券名无效或包含受限主题。')
        if region=='FR' and (FR_WORDS.search(name) or 'soldes' in name.casefold()):
            raise ValueError('法国券名需遵守运营用词规范。')
        validity = row.get('validity',{})
        if validity.get('mode')=='hours':
            hours=validity.get('hours')
            if type(hours) is not int or not 1<=hours<=8760:
                raise ValueError(f'{pid} 请填写领取后有效小时数（1 至 8760）。')
            validity={'mode':'hours','hours':hours}
        elif validity.get('mode')=='fixed':
            at=datetime_at(validity.get('at'),zone)
            if at<=datetime.fromisoformat(config['time_window']['start']):
                raise ValueError(f'{pid} 的失效时间须晚于活动开始。')
            validity={'mode':'fixed','at':at.isoformat()}
        else:
            raise ValueError(f'{pid} 请明确优惠券有效期。')
        if row.get('scope') not in ('all','selected'):
            raise ValueError(f'{pid} 请明确券的使用范围。')
        result[pid]=dict(kind=kind,name=name.strip(),scope=row['scope'],validity=validity,
                         simulated=row.get('simulated') is True)
    if set(result)!=set(coupons):
        raise ValueError('优惠券条款须与奖池券编号一致。')
    visual=raw.get('visual',{})
    if not isinstance(visual,dict):
        raise ValueError('视觉配置无效。')
    return dict(currency=raw['currency'],event_id=event_id or None,coupons=result,node_confirmed=True,
                audience='all',target_note=str(raw.get('target_note') or '')[:300],
                culture_intent=raw.get('culture_intent'),node_date=raw.get('node_date'),visual=visual)


def expired(terms, now):
    rule=(terms or {}).get('validity',{})
    return rule.get('mode')=='fixed' and now>=datetime.fromisoformat(rule['at'])


def award_for(prize, details, now, zone):
    terms=details.get('coupons',{}).get(prize['prize_id'])
    if not terms:
        if prize['reward']['type']!='coupon':
            return None
        return dict(prize_id=prize['prize_id'],reward=prize['reward'],issued_at=now.isoformat(),
                    timezone=zone,i18n=prize.get('i18n',{}))
    rule=terms['validity']
    expires=(now+timedelta(hours=rule['hours'])).isoformat() if rule['mode']=='hours' else rule['at']
    award=dict(terms,reward=prize['reward'],prize_id=prize['prize_id'],issued_at=now.isoformat(),
               expires_at=expires,timezone=zone)
    if prize.get('i18n'):
        award['i18n']=prize['i18n']
    return award
