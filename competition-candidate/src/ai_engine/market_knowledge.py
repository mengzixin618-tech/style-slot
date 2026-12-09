"""Structured findings from the supplied study and scoped official sources."""
import json
import re
from functools import lru_cache
from pathlib import Path

from .pack_template import pack_site
from .reference_data import STANDARD_SITES

DEMO_MARKETS = ('FR', 'US', 'MX', 'JP', 'SG', 'AU')
GULF = {
    'SA': ('沙特阿拉伯', 'SAR', 'Asia/Riyadh'), 'AE': ('阿联酋', 'AED', 'Asia/Dubai'),
    'BH': ('巴林', 'BHD', 'Asia/Bahrain'), 'KW': ('科威特', 'KWD', 'Asia/Kuwait'),
    'OM': ('阿曼', 'OMR', 'Asia/Muscat'), 'QA': ('卡塔尔', 'QAR', 'Asia/Qatar'),
}
LANGUAGES = {
    'CA': ['en-CA', 'fr-CA'], 'CH': ['de-CH', 'fr-CH', 'it-CH'], 'HK': ['zh-Hant-HK', 'en-HK'],
    'TW': ['zh-Hant-TW'], 'IL': ['he-IL', 'ar-IL'], 'MA': ['fr-MA', 'ar-MA'],
    'MY': ['ms-MY', 'en-MY'], 'PH': ['en-PH', 'fil-PH'], 'FR': ['fr-FR', 'en-GB'],
    'US': ['en-US', 'es-US'], 'MX': ['es-MX'], 'JP': ['ja-JP'], 'SG': ['en-SG'], 'AU': ['en-AU'],
}
MARKET_RULES = {'FR': ['L1','L2','L3'], 'CA': ['L4','L12'], 'AU': ['L5'], 'JP': ['L6'],
                'GB': ['L7'], 'SG': ['L8'], 'SA': ['L9'], 'PH': ['L10'], 'BR': ['L11']}
SPECIAL = {'MX': ['E1','E9'], 'FR': ['E2'], 'JP': ['E3','H3'], 'CL': ['E4','E5'],
           'ID': ['E6'], 'KR': ['E7','H5'], 'VN': ['E8','H6'], 'AU': ['E10'], 'GB': ['H2'],
           'TH': ['H4'], 'IL': ['H7'], 'MA': ['H8'], 'SE': ['H9']}
FR_PRICE = 'https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/annonces-de-reduction-de-prix-ce-que-vous-devez-savoir'
FR_BF = 'https://www.economie.gouv.fr/dgccrf/actualites-dgccrf/black-friday-attention-aux-bonnes-affaires-financees-credit'
NODES = [
    ('year_end', '年末穿搭', r'年末|mellandagsrea|fin d.année|year.end|年末年始', '每年 12 月 31 日，建议在 12 月内排期'),
    ('black_friday', '黑五', r'黑五|black friday|11月购物季|BFCM', '11 月第四个星期四的次日'),
    ('cyber_monday', '网一', r'网一|Cyber Monday', '黑五后的星期一'),
    ('double_11', '双11', r'双\s*11|11\.11', '每年 11 月 11 日'),
    ('double_12', '双12', r'双\s*12|12\.12', '每年 12 月 12 日'),
    ('school', '返校季', r'返校|rentrée', None), ('season', '换季衣橱', r'换季', None),
    ('mid_year', '年中活动', r'年中|EOFY|财年末', '常见于 6 月前后'),
    ('member', '会员日', r'会员日', None), ('anniversary', '周年庆', r'周年庆', None),
    ('boxing', 'Boxing Day', r'Boxing Day|节礼日', '每年 12 月 26 日'),
    ('new_life', '新生活穿搭', r'新生活|初卖', None),
    ('buen_fin', 'Buen Fin', r'Buen Fin', None), ('hot_sale', 'HOT SALE', r'HOT SALE', None),
    ('cyberday', 'CyberDay', r'CyberDay', None), ('harbolnas', 'Harbolnas', r'Harbolnas', '每年 12 月 12 日'),
    ('festa', 'K-Sale Festa', r'K-Sale Festa', None),
    ('online_friday', 'Online Friday', r'Online Friday', None),
    ('soldes', 'Soldes', r'soldes', None), ('saldi', 'Saldi', r'saldi', None),
    ('rebajas', 'Rebajas', r'rebajas', None), ('consumer_day', '消费者日', r'消费者日', None),
    ('summer', '夏日出游', r'夏日出游|夏季|热带', None),
]
EVENT_ALIASES = {'black_friday_2026':'black_friday', 'boxing_2026':'boxing'}
CALENDAR_RULES = {key:(label,window) for key,label,_,window in NODES if key in (
    'year_end','black_friday','cyber_monday','double_11','double_12','boxing','harbolnas')}
CALENDAR_RULES.update(valentine=('情人节','每年 2 月 14 日'), christmas=('圣诞','每年 12 月 25 日'))
RESTRICTED_THEME = re.compile(r'圣诞|耶诞|no[eë]l|christmas|复活节|easter|斋月|ramadan|\beid\b|开斋|春节|农历新年|国庆|hanukkah|黄金周', re.I)
FR_WORDS = re.compile(r'\b(?:promotions?|sales?)\b', re.I)


@lru_cache(maxsize=1)
def study():
    return json.loads(Path(__file__).with_name('market_research.json').read_text(encoding='utf-8'))


def event(event_id, name, source, window=None, **extra):
    return {'event_id': event_id, 'event_name_zh': name, 'source': source,
            'review_status': 'typical_window' if window else 'needs_review', 'window': window, **extra}


@lru_cache(maxsize=1)
def overview():
    research = study()['markets']
    profiles = {}
    for code in sorted((STANDARD_SITES.keys() | GULF.keys()) - {'MENA'}):
        existing = STANDARD_SITES.get(code, {})
        original = 'GULF' if code in GULF else code
        row = research.get(original, {})
        name, currency, zone = GULF[code] if code in GULF else (
            row.get('name') or existing['name_zh'].removesuffix('站'),existing['currency'],existing['default_timezone'])
        locales = LANGUAGES.get(code) or ([f'ar-{code}', f'en-{code}'] if code in GULF else
                  [f'{loc}-{code}' if '-' not in loc else loc for loc in existing['locales']])
        data = {'region': code, 'site_name': name, 'configurable': True, 'demo': code in DEMO_MARKETS,
                'research_id': original if row else None, 'sources': row.get('sites', []),
                'default_locale': locales[0], 'locales': locales, 'currency': currency,
                'default_timezone': zone, 'source': row.get('source', '仓库站点配置 reference_data.py'),
                'culture': row.get('culture', '待补当地节日与用词资料。'),
                'notes': row.get('nodes', '仓库已有站点配置，研究附件未单列。'),
                'rtl': locales[0].startswith(('ar-', 'he-'))}
        if code in GULF:
            data['notes'] += (' 沙特规则参考 L9，范围仍需核对。' if code=='SA' else
                              ' 海湾共享来源，本站许可证、抽奖和价格条件需单独核验。')
        if code in ('US','CA','MX','AU','ID','NZ'):
            data['notes'] += ' 默认时区仅是活动排期城市，覆盖多时区时需确认。'
        data['events'] = [event(key,label,data['source'],window,source_url=data['sources'][0] if data['sources'] else None)
                          for key,label,pattern,window in NODES if re.search(pattern,data['notes'],re.I)]
        if code in DEMO_MARKETS:
            choice = {'MX':'anniversary','SG':'double_12','AU':'summer','JP':'year_end','US':'black_friday','FR':'year_end'}[code]
            if not any(item['event_id']==choice for item in data['events']):
                label=next(label for key,label,_,_ in NODES if key==choice)
                data['events'].insert(0,event(choice,label,'市场研究 表12', '通常在 12 月' if code in ('SG','AU','JP','FR') else None))
            data['events'].sort(key=lambda item:item['event_id']!=choice)
        profiles[code] = data
    fr=profiles['FR']
    fr['events'].extend([
        event('soldes_summer_2026','法国夏季 Soldes（多数地区及线上）','法国经济部 · 2026 年延期公告',
              year=2026,review_status='verified_date',start_date='2026-06-24',end_date='2026-07-28',
              source_url='https://www.economie.gouv.fr/particuliers/mes-droits-conso/bien-consommer/les-dates-des-soldes-dete-en-2026'),
        event('black_friday_2026','法国黑五节点','法国 DGCCRF',year=2026,review_status='verified_date',
              start_date='2026-11-27',end_date='2026-11-27',source_url=FR_BF),
        event('christmas','圣诞','法国 Service Public 2026 假日；PRD V1.1 表6',
              year=2026,review_status='verified_date',start_date='2026-12-25',end_date='2026-12-25',
              event_type='culture',source_url='https://www.service-public.gouv.fr/particuliers/actualites/A18558'),
        event('winter_soldes','冬季 Soldes','法国 Service Public · Soldes', '通常在 1 月',
              source_url='https://www.service-public.gouv.fr/particuliers/vosdroits/F24037'),
        event('valentine','情人节','PRD V1.1 表6','通常在 2 月 14 日',event_type='culture'),
    ])
    for code, agency, url in [
        ('US','美国 OPM 2026 假日表','https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/'),
        ('SG','新加坡人力部 2026 假日表','https://www.mom.gov.sg/newsroom/press-releases/2025/0616-public-holidays-for-2026'),
        ('AU','澳大利亚 Fair Work 2026 假日表','https://www.fairwork.gov.au/employment-conditions/public-holidays/2026-public-holidays'),
    ]:
        profiles[code]['events'].append(event('christmas','圣诞',agency,year=2026,review_status='verified_date',
            start_date='2026-12-25',end_date='2026-12-25',event_type='culture',source_url=url))
    profiles['AU']['events'].append(event('boxing_2026','Boxing Day（新南威尔士）','澳大利亚 Fair Work',
        year=2026,review_status='verified_date',start_date='2026-12-26',end_date='2026-12-26',
        source_url='https://www.fairwork.gov.au/employment-conditions/public-holidays/2026-public-holidays'))
    for code, archived, canonical in [('FR','black_friday_2026','black_friday'), ('AU','boxing_2026','boxing')]:
        events = profiles[code]['events']
        historical = next(row for row in events if row['event_id']==archived)
        if not any(row['event_id']==canonical for row in events):
            label, window = CALENDAR_RULES[canonical]
            events.append(event(canonical,label,historical['source'],window,source_url=historical['source_url']))
    profiles['CN'] = dict(region='CN',site_name='中国大陆',configurable=True,local_test=True,demo=False,
                          research_id=None,sources=[],default_locale='zh-CN',locales=['zh-CN','en-GB'],
                          currency='CNY',default_timezone='Asia/Shanghai',rtl=False,source='项目本机测试配置',
                          culture='本机演示采用中性的穿搭主题。',
                          notes='独立中文测试环境，使用人民币格式及模拟券。',
                          events=[event('year_end','年末穿搭','项目本机测试配置','通常在 12 月')])
    profiles['EUROPE'] = dict(region='EUROPE',site_name=research['EUROPE']['name'],configurable=False,demo=False,
                              research_id='EUROPE',sources=research['EUROPE']['sites'],source=research['EUROPE']['source'],
                              notes=research['EUROPE']['nodes'],culture=research['EUROPE']['culture'],locales=[],events=[])
    profiles['GULF'] = dict(region='GULF',site_name=research['GULF']['name'],configurable=False,demo=False,
                            research_id='GULF',sources=research['GULF']['sites'],source=research['GULF']['source'],
                            notes=research['GULF']['nodes'],culture=research['GULF']['culture'],locales=['ar','en'],
                            members=list(GULF),events=[])
    for profile in profiles.values():
        profile['five_tier_supported'] = profile['configurable'] and bool(pack_site(profile['region']))
    return {'markets':list(profiles.values()),'research':list(research),
            'configurable':[code for code,m in profiles.items() if m['configurable'] and not m.get('local_test')],
            'demo':list(DEMO_MARKETS)}


def market(code):
    return next((m for m in overview()['markets'] if m['region']==code),None)


def knowledge(code):
    profile=market(code)
    if not profile:
        return []
    languages=profile['locales']
    def item(key, kind, text, source, review='documented', url=None, **extra):
        return dict(id=f'{code}:{key}',market=code,languages=languages,type=kind,text=text,source=source,
                    review_status=review,url=url,**extra)
    rows=[
        item('study','market',profile['notes'],profile['source'],'research_window',
             profile['sources'][0] if profile['sources'] else None),
        item('culture','culture',profile['culture'],profile['source'],'background'),
        item('contest','competition','比赛模式仅使用商业或中性生活场景。宗教、民族、政治节点只保留作文化背景，可改为年末穿搭或换季衣橱。',
             '市场研究 表11；O4 内容边界','competition_only'),
        item('setup','product','市场与语言可分别选定。时间、币种、价格、库存和商品编号从结构化配置读取。推荐穿搭开包与选品预览。',
             'PRD V1.1 §4、§5、§8；表4、8、14'),
    ]
    for node in profile['events']:
        kind=node.get('event_type','commercial')
        rows.append(item(node['event_id'],kind,node['event_name_zh'],node['source'],node['review_status'],
                         node.get('source_url'),**{k:node[k] for k in ('year','window','start_date','end_date') if k in node}))
    if code=='FR':
        rows.extend([
            item('wording','internal','法国营销文案按用户提供的内部规范拦截 promotion 和 sale。渠道、变体及例外待业务确认。',
                 '市场研究 §9、§14 · 用户提供的内部规范','business_unconfirmed'),
            item('soldes-law','law','Soldes 适用法定期间和商品条件。核对市场、渠道、适用日期以及商品已摆售并付款至少一个月等条件。',
                 '法国《商法典》L310-3 条', 'official_rule','https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000024026851/'),
            item('price-law','law','法国 DGCCRF 指出，适用的商品降价公告应按此前 30 天最低价提供价格参考。具体券机制、例外和上线适用性须另核。',
                 '法国 DGCCRF · 降价公告','official_rule',FR_PRICE),
        ])
    for ref in [*SPECIAL.get(code,[]),*MARKET_RULES.get(code,[])]:
        source=study()['sources'].get(ref)
        if source:
            notes=next((row for row in study()['regulatory_notes'].values() if ref in row[0]),[])
            if code=='FR' and ref in ('L1','L2'):
                continue
            rows.append(item(ref,'law' if ref.startswith('L') else 'source',
                             ' '.join(notes) if notes else source['title'],source['title'],'needs_local_review',source['url']))
    rows.append(item('local-review','law','真实促销、抽奖、券核销或许可的适用范围需按当地销售主体和活动机制审核。当前资料不构成发布许可。',
                     '市场研究 §14；PRD V1.1 §12','needs_local_review'))
    return rows


def search(code=None, locale=None, node=None, year=None, kind=None, query=''):
    rows=[entry for m in ([market(code)] if code else overview()['markets']) if m for entry in knowledge(m['region'])]
    needle=(node or '').casefold()
    words=[*re.findall(r'[a-z]{3,}|\d{4}',query.lower()),*re.findall(r'[\u4e00-\u9fff]{2}',query)]
    selected=[r for r in rows if (not locale or any(l.casefold()==locale.casefold() for l in r['languages']))
              and (not year or 'year' not in r or str(r['year'])==str(year)) and (not kind or r['type']==kind)
              and (not needle or needle in (r['id']+' '+r['text']).casefold())]
    return sorted(selected,key=lambda r:-sum(word in (r['id']+' '+r['text']).casefold() for word in words))
