"""Grounded studio drafts. Amounts and dates come from explicit input or labeled templates."""
import calendar
import copy
import re
import uuid
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from .market_knowledge import market, overview, search, NODES, FR_WORDS, RESTRICTED_THEME
from .pack_template import apply_pack_template, pack_site, requested as pack_requested
from .reference_data import mentioned_regions
from .market_copy import template as market_copy_template

SIMULATED = {
    'FR': [(50,5),(65,8)], 'US': [(40,5),(75,10)], 'MX': [(500,50),(800,100)],
    'JP': [(5000,500),(8000,1000)], 'SG': [(50,5),(80,10)], 'AU': [(60,6),(100,12)],
    'AE': [(100,10),(200,20)], 'CN': [(100,10),(200,20)],
}
REGION_NAMES={'GB':'英国','HK':'香港','TW':'台湾','EUROPE':'欧洲其他国家','GULF':'海湾','CN':'中国'}
COPY = {
    'fr': ('Looks de fin d’année','Composez une tenue et découvrez les bons mis en jeu.',
           'Participer au tirage','Tenues de la rentrée','Dressing de saison','Looks de novembre','Looks de la Saint-Valentin'),
    'en': ('Year-end outfits','Put together a look and see which rewards are in the draw.',
           'Enter the draw','Back-to-school looks','A new-season wardrobe','November outfits','Date-night outfits'),
    'es': ('Estilos de fin de año','Combina un look y consulta los cupones del sorteo.',
           'Participar en el sorteo','Estilo de regreso a clases','Armario de temporada','Estilos de noviembre','Looks para San Valentín'),
    'ja': ('年末のコーデ','コーデを楽しみ、抽選でもらえるクーポンを確認しましょう。',
           '抽選に参加','新生活のコーデ','季節のワードローブ','11月のコーデ','バレンタインのコーデ'),
    'ar': ('إطلالات نهاية العام','نسّق إطلالتك وتعرّف على القسائم المتاحة في السحب.',
           'المشاركة في السحب','إطلالات العودة إلى الدراسة','خزانة الموسم','إطلالات نوفمبر','إطلالات الأمسية'),
    'zh': ('年末穿搭','搭配一套造型，查看本场可获得的优惠券。','参加抽奖','返校穿搭','换季衣橱','十一月穿搭','情人节穿搭'),
}
OUTCOME_COPY = {
    'fr': ('Vous avez obtenu un bon.','Aucun bon cette fois.','Vérifiez les conditions des bons avant de participer.'),
    'en': ('You received a reward.','No reward this time.','Check the reward terms before entering the draw.'),
    'es': ('Recibiste un cupón.','Esta vez no ganaste un cupón.','Consulta las condiciones de los cupones antes de participar.'),
    'ja': ('クーポンを獲得しました。','今回は当たりませんでした。','参加前にクーポンの条件をご確認ください。'),
    'ar': ('حصلت على قسيمة.','لم تحصل على قسيمة هذه المرة.','راجع شروط القسائم قبل المشاركة.'),
    'zh': ('已获得本轮权益。','本轮未中奖。','参加抽奖前可查看各奖档的使用条件。'),
}
PALETTES = {'year_end':('极简银白','#313039','#d6d1d9','#f7f5f8','#201e23'),
            'summer':('夏日清透','#224a49','#bae2dc','#eaf8f5','#182c2b'),
            'valentine':('柔和暖色','#722d4b','#ecd1dc','#fff5f7','#3d2030')}
NUM=r'(\d+(?:\.\d+)?)'
MONEY=r'(?:[A-Z]{3}|欧元?|EUR|美元|USD|澳元|AUD|日元|JPY|墨西哥比索|MXN|新币|SGD|AED|迪拉姆|人民币|CNY|元|¥|￥|€|\$)?'
COUPON=re.compile(fr'满\s*{NUM}\s*({MONEY})\s*减\s*{NUM}\s*({MONEY})',re.I)
HOURS=re.compile(r'(?:领取后\s*)?(\d+)\s*小时')
ORDINALS={'一':0,'二':1,'两':1,'三':2,'四':3,'五':4}
LOCAL_TIME=r'(\d{4})[-年](\d{1,2})[-月](\d{1,2})(?:日)?[T\s]+(\d{1,2}):(\d{2})'


def extract_local_time(text, prefix):
    match=re.search(prefix+r'\s*'+LOCAL_TIME,text)
    if not match:
        return None
    try:
        return datetime(*(int(value) for value in match.groups())).isoformat(timespec='minutes')
    except ValueError:
        # Preserve the value so field-level validation can report the invalid date.
        y,m,d,h,minute=(int(value) for value in match.groups())
        return f'{y:04d}-{m:02d}-{d:02d}T{h:02d}:{minute:02d}'


def localized_copy(profile,node):
    entries={}
    for locale in profile['locales']:
        lang=locale.split('-')[0]
        local=market_copy_template(locale)
        if local:
            headings={k:getattr(local,k) for k in ('school','season','black_friday','valentine','double_12','anniversary')}
            entries[locale]=dict(title=headings.get(node,local.year_end),subtitle=local.subtitle,cta=local.cta,
                                 win=local.win,miss=local.miss,rules=local.rules)
            continue
        title,subtitle,cta,school,season,november,valentine=COPY.get(lang,COPY['en'])
        headings={'school':school,'season':season,'black_friday':november,'valentine':valentine}
        title=headings.get(node,title)
        if profile['region']=='AU' and node in ('year_end','summer'):
            title='Summer Outfit Edit'
        elif node=='double_12':
            title={'en':'12.12 Outfit Edit','ja':'12.12 コーデ特集','fr':'Looks du 12.12','zh':'双12穿搭',
                   'es':'Estilos del 12.12','ar':'إطلالات 12.12'}.get(lang,title)
        elif node=='anniversary':
            title={'en':'Anniversary Outfit Edit','es':'Estilos de aniversario','fr':'Looks anniversaire','zh':'周年穿搭',
                   'ja':'アニバーサリーコーデ','ar':'إطلالات الذكرى السنوية'}.get(lang,title)
        win,miss,rules=OUTCOME_COPY.get(lang,OUTCOME_COPY['en'])
        entries[locale]={'title':title,'subtitle':subtitle,'cta':cta,'win':win,'miss':miss,'rules':rules}
    return entries


def identify(text, *, exclude=None):
    for profile in sorted(overview()['markets'],key=lambda m:-len(m['site_name'])):
        code=profile['region']
        if code == exclude:
            continue
        name=REGION_NAMES.get(code,profile['site_name'])
        if name in text or re.search(rf'(?<![A-Za-z]){code}(?![A-Za-z])',text):
            return code
    return None


def candidates(profile,node=None):
    currency=profile['currency']
    pairs=SIMULATED.get(profile['region'],[])
    if node in ('summer','double_12','member','valentine','boxing_2026') and len(pairs)>1:
        pairs=list(reversed(pairs))
    if profile['region']=='FR':
        pairs=[*pairs,(80,10)]
    return [{'id':f'{profile["region"]}-sim-{value}', 'currency':currency,'min_spend':minimum,'value':value,
             'hours':24 if i==0 else 72,'scope':'all','source':'本站演示券模板 · 模拟权益',
             'available':True,'reason':'币种与目标站点匹配，须确认模拟库存及概率'}
            for i,(minimum,value) in enumerate(pairs)]


def upcoming(profile,now):
    today=now.astimezone(ZoneInfo(profile['default_timezone'])).date()
    nodes=[*profile['events']]
    if profile['region'] in ('US','MX','JP','SG','AU'):
        nodes.append(dict(event_id='valentine',event_name_zh='情人节',window='通常在 2 月 14 日',
                          review_status='typical_window',source='PRD V1.1 表6；独立约会场景建议',
                          source_url='https://www.timeanddate.com/holidays/fun/valentines-day',event_type='culture'))
    ordered=[]
    for item in nodes:
        key=item['event_id']
        if item.get('start_date'):
            start,end=date.fromisoformat(item['start_date']),date.fromisoformat(item['end_date'])
            if end<today:
                continue
        else:
            month=re.search(r'(\d+)\s*月',item.get('window') or '')
            if not month:
                continue
            month=int(month.group(1))
            day=14 if key=='valentine' else 25 if key=='christmas' else 1
            start=date(today.year,month,day)
            end=start if day>1 else date(today.year,month,calendar.monthrange(today.year,month)[1])
            if end<today:
                start=start.replace(year=today.year+1)
                end=date(today.year+1,month,day if day>1 else calendar.monthrange(today.year+1,month)[1])
        fit='比赛可用的商业节点' if item.get('event_type')!='culture' else '文化背景，须确认中性主题'
        if key=='christmas':
            fit='宗教节点，仅作背景'
        elif key=='valentine':
            fit='保留情人节需求，比赛建议原创约会场景，待审核'
        elif 'soldes' in key:
            fit='条件性节点，须核对当地规则'
        reason={
            'year_end':'可用年末聚会、周末出游等场景组织服饰品类。',
            'valentine':'可围绕两人晚餐或周末约会搭配配件与鞋履。',
            'christmas':'当地假日可帮助规划流量与发券排期，比赛展示适合选用年末穿搭主题。',
            'winter_soldes':'与冬季衣橱需求重合，使用 Soldes 前需明确法规适用条件。',
            'summer':'当地处在暖季，适合轻薄面料、裙装与凉鞋。',
            'double_12':'购物节点适合短期选搭和门槛券组合。',
        }.get(key,'结合本站商业日历，可用不同品类组合写实穿搭。')
        ordered.append((max(start,today),start,dict(item,reason=reason,competition=fit)))
    return today, [item for _,_,item in sorted(ordered,key=lambda result:result[:2])[:3]]


def motif(text):
    if re.search(r'情人节|valentine',text,re.I):
        return 'valentine'
    if RESTRICTED_THEME.search(text):
        return 'christmas' if re.search(r'圣诞|no[eë]l|christmas',text,re.I) else 'restricted'
    return next((key for key,_,pattern,_ in NODES if re.search(pattern,text,re.I)),None)


def suggested_schedule(profile,node,now):
    today=now.astimezone(ZoneInfo(profile['default_timezone'])).date()
    item=next((event for event in profile['events'] if event['event_id']==node),None)
    if item and item.get('start_date'):
        start=max(date.fromisoformat(item['start_date']),today+timedelta(days=1))
    else:
        month=re.search(r'(\d+)\s*月',(item or {}).get('window') or '')
        start=today+timedelta(days=1)
        if month and int(month[1])!=today.month:
            number=int(month[1])
            start=date(today.year+(number<today.month),number,1)
    return {'start':start.isoformat()+'T09:00','end':(start+timedelta(days=6)).isoformat()+'T21:00'}


TIER_NUMBER = re.compile(r'第\s*(\d+|[一二三四五两])\s*档')
STOCK_EDIT = re.compile(
    r'库存\s*(?:(?P<increment>(?:再\s*)?(?:追加|增加|补充|加上))|改为|改成|设为|为)?'
    r'\s*(?P<amount>\d{1,3}(?:,\d{3})+|\d+)(?![\d.%％]|,\d)\s*(?:份|张|件)?'
)

def ordinal(text):
    match=TIER_NUMBER.search(text)
    if not match:
        return None
    return int(match[1])-1 if match[1].isdigit() else ORDINALS[match[1]]


def draft_tiers(profile,node):
    options=candidates(profile,node)[:2]
    tiers=[];terms={}
    for i in range(max(2,len(options))):
        choice=options[i] if i<len(options) else {}
        pid=f'COUPON_{i+1}'
        tiers.append(dict(prize_id=pid,probability=(.2,.1)[i] if choice else None,
                          stock_total=(30,15)[i] if choice else None,
                          reward=dict(type='coupon',value=choice.get('value'),currency=profile['currency'],
                                      min_spend=choice.get('min_spend'))))
        terms[pid]=dict(kind='fixed',name='',scope='all',simulated=bool(choice),
                        validity={'mode':'hours','hours':choice.get('hours')})
    return tiers,terms


def group_suggestions(config,details,flags,node_label):
    window=config['time_window']
    pending=not window.get('start') or not window.get('end')
    limits=config['limits']
    entries=[
        ('operation','新建或调整活动','保留现有版本记录','操作选择','operation'),
        ('audience','本站全部用户' if details['audience']=='all' else '指定人群待接入',
         '沿用站点投放范围，定向投放需 CRM','站点模板','audience'),
        ('node',node_label,'商业主题适合写实穿搭，可对照当地节日背景','当地市场日历与比赛规则','node'),
        ('time',window['timezone']+(' · 排期待确认' if pending else ' · 已填写排期'),
         '按活动当地时区启停，节日日期独立记录','站点时区与排期建议','time'),
        ('language',config['default_locale']+' · '+ ' / '.join(config['locales']),
         '玩家使用活动默认语言，也可单独切换预览','站点语言配置','language'),
        ('limits',str(limits['per_user_draws'])+' 次／'+('日' if limits['reset_period']=='daily' else '整场'),
         '按配置周期恢复次数，中奖上限独立设置','运营输入或玩法模板','limits'),
        ('special','分享与好友助力','好友通过邀请链接首次开包后计入助力','穿搭活动规则','special'),
        ('rewards',str(len(config['tiers']))+' 个奖档','逐档设库存和概率，未中奖概率自动计算','活动奖池字段与本站模板','rewards'),
        ('coupons',str(len(details.get('coupons',{})))+' 张已选券，可换档','按本站币种匹配，模拟库存与概率待确认','本站模拟权益模板','coupons'),
        ('copy','逐语言编辑标题、规则和结果','结构化规则引用实际次数和权益','站点语言与节点文案模板','copy'),
        ('theme',details.get('visual',{}).get('style','极简银白'),'颜色与主题可在玩家预览中核对','节点视觉模板','theme'),
        ('products','写实商品池','可按品类、市场、造型或标签限定商品','项目写实商品目录','products'),
        ('publish','保存草稿，校验后发布','由运营核对预览并确认','现有发布与版本接口','publish'),
    ]
    states={'default':'站点或模板默认','specified':'运营明确指定','suggested':'建议，待确认',
            'missing':'缺少依据，待补','na':'当前玩法不适用'}
    return [dict(group=key,value=value,reason=reason,source=source,state=states.get(flags.get(flag),'站点或模板默认'))
            for key,value,reason,source,flag in entries]


def retain_manual(config, details, before, prior, fields):
    fields=set(fields)
    for flag,key in [('language','locales'),('language','default_locale'),
                     ('time','time_window'),('limits','limits'),('copy','copy'),('rewards','tiers'),('coupons','tiers')]:
        if flag in fields and key in before:
            config[key]=copy.deepcopy(before[key])
    for flag,key in [('coupons','coupons'),('rewards','coupons'),('theme','visual'),
                     ('audience','audience'),('audience','target_note')]:
        if flag in fields and key in prior:
            details[key]=copy.deepcopy(prior[key])
    for flag,key in [('products','product_pool'),('special','share_bonus_draws'),('language','onboarding')]:
        if flag in fields:
            config['gameplay_rules'].pop(key,None)
            if key in before.get('gameplay_rules',{}):
                config['gameplay_rules'][key]=copy.deepcopy(before['gameplay_rules'][key])


def source_flags(operation,node,explicit_market):
    return dict(operation='specified',market='specified' if explicit_market else 'default',audience='default',
                node='specified' if node else 'suggested',time='suggested',language='default',
                limits='default',special='default',rewards='suggested',coupons='suggested',copy='suggested',
                theme='suggested',products='default',publish='missing')


def direct_edit(text):
    remaining=TIER_NUMBER.sub('',text)
    for pattern in (COUPON,HOURS,
                    r'(?:每人每天|每天每人|每人每日|每人)\s*(?:\d+|[一二两三四五])\s*次',
                    STOCK_EDIT,
                    r'概率\s*(?:改为|改成|设为|为)?\s*\d+(?:\.\d+)?\s*[%％]'):
        remaining=re.sub(pattern,'',remaining)
    return not re.sub(r'只把|改成|改为|领取后|有效期|有效|过期|券|[，。、,\s]','',remaining)


def clarify(message):
    return {'status':'clarification_required','questions':[message]}


def compose(body, now=None, market_template=None):
    result=_compose(body,now,market_template)
    if (body.get('intent')=='modify' and body.get('input_text','').strip() and result.get('config')==body.get('config') and
            (result.get('details') or {})==(body.get('details') or {}) and result.get('config')):
        return clarify('没有可应用的字段变化。请写明要修改的配置项和目标值。')
    return result


def _compose(body, now=None, market_template=None):
    now=now or datetime.now(timezone.utc)
    text=body.get('input_text','').strip()
    intent=body.get('intent','generate')
    before=body.get('config')
    if intent in ('reuse','modify','node') and isinstance(before,dict) and before.get('gameplay')!='style_slot':
        return clarify('运营台仅支持穿搭开袋，请选择穿搭活动。')
    if text and intent in ('generate','reuse') and re.fullmatch(r'(?:嗯+|好(?:的|了)?|可以|收到|谢谢|继续|确认|OK)[！!。\s]*',text,re.I):
        return clarify('请说明要创建或调整的活动内容。当前配置已保留。')
    if intent=='generate' and isinstance(before,dict) and re.match(r'(?:只(?:改|把)|把第|修改第|调整第|第.{1,3}档.*改)',text):
        return clarify('当前操作为新建活动，请切换到修改活动后指定要调整的字段。')
    if intent=='modify':
        if not isinstance(before,dict):
            return clarify('请先选择要修改的活动。')
        text=re.sub(r'[，,。\s]*(?:其余|其他)(?:字段|配置)?(?:都)?(?:保持)?不变[。！!\s]*$','',text)
        if before.get('gameplay_rules', {}).get('prize_system') == 'v1.1':
            # Normalize the names printed on the five tickets to their tier numbers.
            for rank, label in enumerate(('主件', '金券', '银券', '免邮', '积分'), start=1):
                named = re.compile(r'(?:(第\s*(?:\d+|[一二三四五两])\s*档)\s*)?' + label + r'(?=的?库存)')
                for match in named.finditer(text):
                    if match[1] and ordinal(match[1]) != rank - 1:
                        return clarify('档位编号和奖品名称不一致，请核对要修改的奖档。')
                text = named.sub(f'第{rank}档', text)
        if re.search(r'不要|别改|保持不变|不要动|是否|会不会|[?？]',text):
            return clarify('请单独说明需要改动的字段和目标值；当前草稿已保留。')
        references=list(TIER_NUMBER.finditer(text))
        if len(references)>1:
            # Apply all clauses to temporary copies. A bad target aborts the whole edit.
            starts=[0,*[ref.start() for ref in references[1:]],len(text)]
            draft=dict(body)
            review=False
            for start,end in zip(starts,starts[1:]):
                clause=text[start:end].rstrip('，,、。和；; ')
                reply=_compose({**draft,'input_text':clause},now)
                if not reply.get('config'):
                    return reply
                if not any((COUPON.search(clause), HOURS.search(clause),
                            re.search(r'库存|概率|截止|失效时间',clause))):
                    return clarify('请分别写明每个奖档需要修改的字段和目标值。')
                draft.update(config=reply['config'],details=reply['details'],provenance=reply['provenance'])
                review |= reply.get('review_required',False)
            reply['review_required']=review
            return reply
        idx=ordinal(text)
        if idx is not None and not 0<=idx<len(before['tiers']):
            return clarify('找不到指定奖档，请核对左侧奖池中的档位。')
        if idx is None and (COUPON.search(text) or re.search(r'库存|概率|券面额|券有效期|领取后',text)):
            return clarify('请指定要修改的奖档、字段和目标值。')

    prior=body.get('details') or {}
    flags=copy.deepcopy(body.get('provenance') or {})
    # The source and destination can both appear in a copy request.
    source_region = (before or {}).get('region') if intent == 'reuse' else None
    markets=mentioned_regions(text)
    destinations=[region for region in markets if region!=source_region]
    if intent!='ask' and len(destinations)>1:
        return clarify('每个活动只对应一个站点。请先选择一个目标站点，再为其他站点分别创建活动。')
    explicit=destinations[0] if destinations else identify(text, exclude=source_region)
    code=explicit or body.get('market') or (before or {}).get('region')
    profile=market(code)
    if not profile or not profile['configurable']:
        return {'status':'clarification_required','questions':['请先选择一个具体国家站点；聚合入口需要细分。']}
    today,nodes=upcoming(profile,now)
    hits=search(code, query=text)
    canonical=motif(text)
    if intent=='ask':
        law=any(word in text.lower() for word in ('注意','法规','合规','soldes','sale','promotion','许可','降价'))
        kinds={'internal','law','competition'} if law else {'market','commercial','culture','source'}
        matched=[item for item in hits if item['type'] in kinds][:8]
        return {'status':'answered','summary':f'{profile["site_name"]} · 当地 {today.isoformat()}，以下是适用的资料与核验状态。',
                'sources':matched,'recommendations':nodes}
    questions=[];issues=[]
    if re.search(r'奖品翻倍|奖励翻倍|券翻倍',text):
        return {'status':'clarification_required','questions':['请确认翻倍的是指定奖档的面额、库存还是概率。当前草稿已保留。']}
    if '%' in text and re.search(r'折扣券|打折|%\s*off',text,re.I):
        return {'status':'clarification_required','questions':['当前券协议为固定金额券，请给出面额或选择其他官方奖励类型。']}
    node=body.get('node') or canonical
    changing_node=intent=='node'
    editing=intent in ('modify','node') and isinstance(before,dict)
    if editing and code!=before.get('region'):
        return {'status':'clarification_required','questions':['跨市场请使用复制活动，以重新匹配币种和规则。']}
    unsupported=set()
    if node in ('christmas','restricted') or node and 'soldes' in node:
        blocked_node=node
        unsupported.add(blocked_node)
        questions.append('已识别 '+('圣诞或当地文化主题' if blocked_node in ('christmas','restricted') else 'Soldes')+
                         '。比赛内容或适用依据需要复核，请确认改为「年末穿搭」或「换季衣橱」。')
        node='year_end'
    selected=node or ('summer' if intent=='reuse' and code=='AU' else
                      prior.get('event_id') if editing else (nodes[0]['event_id'] if nodes else 'year_end'))
    if selected in ('christmas','restricted') or 'soldes' in str(selected):
        questions.append('此节点需复核。已建议使用年末穿搭，确认前不可发布。')
        selected='year_end'
        unsupported.add('candidate')
    available={event['event_id'] for event in profile['events']}
    if selected not in available|{'year_end','season','valentine','summer'}:
        questions.append('当地资料未覆盖这个节点的具体排期，请补充来源。')
        selected=None
        unsupported.add('unknown')
    if editing:
        config=copy.deepcopy(before);details=copy.deepcopy(prior)
        if not details:
            details={'currency':profile['currency'],'audience':'all','target_note':'','coupons':{}}
        if changing_node or (canonical and re.search(r'(?:改|换|切换|选择).{0,6}(?:节点|主题)|(?:节点|主题).{0,6}(?:改|换|设)',text)):
            details.update(event_id=selected,node_confirmed=True,culture_intent=None)
            if flags.get('time') in ('default','suggested','missing'):
                config['time_window'].update(start='',end='');flags['time']='suggested'
            if flags.get('copy') in ('default','suggested','missing'):
                config['copy']=localized_copy(profile,selected);flags['copy']='suggested'
            flags['node']='specified'
            if config.get('gameplay_rules', {}).get('prize_system') != 'v1.1' and flags.get('rewards') in ('suggested','default') and flags.get('coupons')!='specified':
                config['tiers'],details['coupons']=draft_tiers(profile,selected)
    else:
        tiers,terms=draft_tiers(profile,selected)
        config=dict(schema_version='1.3',activity_id=f'{code.lower()}_{selected or "draft"}_{uuid.uuid4().hex[:7]}',
                    source_prompt=text,region=code,locales=profile['locales'],default_locale=profile['default_locale'],
                    gameplay='style_slot',time_window=dict(start='',end='',timezone=profile['default_timezone']),
                    limits=copy.deepcopy((before or {}).get('limits',{})) if intent=='reuse' else {},
                    tiers=tiers,gameplay_rules={'share_bonus_draws':1},
                    copy=localized_copy(profile,selected),compliance={'show_probabilities':True},assumptions=[])
        if intent=='reuse' and 'onboarding' in (before or {}).get('gameplay_rules',{}):
            config['gameplay_rules']['onboarding']=before['gameplay_rules']['onboarding']
        config['limits']={'per_user_draws':1,'per_user_wins':1,'reset_period':'daily',**config['limits']}
        details=dict(currency=profile['currency'],coupons=terms,event_id=selected,node_confirmed=bool(node and not unsupported),
                     culture_intent='情人节' if selected=='valentine' else ','.join(sorted(unsupported)) or None,
                     audience='all',target_note='')
        flags=source_flags(intent,canonical,explicit)
        manual=body.get('manual_fields')
        if (intent=='generate' and body.get('baseline') and isinstance(before,dict)
                and before.get('region')==code and before.get('gameplay_rules',{}).get('prize_system')=='v1.1'
                and not COUPON.search(text) and not re.search(r'[一二三四1-4]\s*档(?:奖池|券|奖励|模拟券)',text)):
            # Continue the selected site's draft, including any local prices the operator entered.
            for key in ('tiers','limits','gameplay_rules'):
                config[key]=copy.deepcopy(before[key])
            details['coupons']=copy.deepcopy(prior.get('coupons',{}))
        if intent=='generate' and body.get('baseline') and isinstance(before,dict) and before.get('gameplay')=='style_slot' and before.get('region')==code and isinstance(manual,list):
            fields=[key for key in manual if isinstance(key,str)]
            retain_manual(config,details,before,prior,fields)
            for field in fields:
                if field in flags:flags[field]='specified'
    if re.search(r'只给|仅限|仅面向|只面向',text):
        details['audience']='segment';details['target_note']=text
        questions.append('尚未接入 CRM 人群包，无法执行限定投放。请保留草稿，或明确改为本站全部用户。')
        flags['audience']='specified'
    elif '本站全部用户' in text or '全站用户' in text:
        details['audience']='all';flags['audience']='specified'
    if '法语' in text and 'fr-FR' in profile['locales']:
        config['default_locale']='fr-FR';flags['language']='specified'
    elif '英语' in text:
        english=next((loc for loc in profile['locales'] if loc.startswith('en-')),None)
        if english:
            config['default_locale']=english;flags['language']='specified'
    draws=re.search(r'(?:每人每天|每天每人|每人每日|每人)\s*([1-9]\d*|[一二两三四五])\s*次',text)
    if draws:
        n=draws[1]
        config['limits']['per_user_draws']=int(n) if n.isdigit() else ORDINALS[n]+1
        if re.search(r'每天|每日',text):config['limits']['reset_period']='daily'
        flags['limits']='specified'
    wins=re.search(r'(?:最多中奖|最多中|中奖上限)\s*(\d+)\s*次',text)
    if wins:
        config['limits']['per_user_wins']=int(wins[1]);flags['limits']='specified'
    if '不限中奖' in text or '中奖次数不限' in text:
        config['limits']['per_user_wins']=None;flags['limits']='specified'
    if re.search(r'整场累计|整场共|整场每人',text):
        config['limits']['reset_period']='none';flags['limits']='specified'
    for field,prefix in [('start',r'(?:活动从|活动开始(?:时间)?[：:]?|开始抽奖[：:]?)'),
                         ('end',r'(?:活动到|活动结束(?:时间)?[：:]?|停止抽奖[：:]?)')]:
        entered=extract_local_time(text,prefix)
        if entered:
            config['time_window'][field]=entered;flags['time']='specified'
    specified=list(COUPON.finditer(text))
    indexes=ordinal(text)
    hours=list(HOURS.finditer(text))
    if specified:
        if editing and len(specified)>1:
            return clarify('请给每张券标明对应奖档。')
        if not editing:
            config['tiers']=[]
            details['coupons']={}
        for offset,match in enumerate(specified):
            idx=(indexes if editing and indexes is not None else 0)+offset
            if editing and idx>=len(config['tiers']):
                issues.append({'path':f'tiers[{idx}]','message':'该奖档不存在。'});continue
            minimum,unit,amount,unit2=match.groups()
            codes={'€':'EUR','欧':'EUR','欧元':'EUR','美元':'USD','澳元':'AUD','日元':'JPY',
                   '墨西哥比索':'MXN','新币':'SGD','迪拉姆':'AED','人民币':'CNY','元':'CNY','¥':profile['currency'] if profile['currency'] in ('JPY','CNY') else 'CNY','￥':profile['currency'] if profile['currency'] in ('JPY','CNY') else 'CNY',
                   '$':profile['currency']}
            currencies={codes.get(u,u.upper()) for u in (unit,unit2) if u}
            currency=next(iter(currencies),profile['currency'])
            if editing and currencies and currencies!={profile['currency']}:
                return clarify('券币种与目标站点冲突，请确认金额和币种。')
            if currencies and currencies!={profile['currency']}:
                issues.append({'path':f'tiers[{idx}].reward.currency','message':'运营原话的券币种与目标市场冲突。'})
            number=lambda value:float(value) if '.' in value else int(value)
            tier=config['tiers'][idx] if editing else {
                'prize_id':f'COUPON_{idx+1}','probability':None,'stock_total':None}
            if editing and tier['reward']['type']!='coupon':
                return clarify('该奖档当前不是优惠券，请先明确是否更换奖励类型。')
            tier['reward']=dict(type='coupon',value=number(amount),min_spend=number(minimum),currency=currency)
            if not editing:config['tiers'].append(tier)
            terms=details['coupons'].setdefault(tier['prize_id'],dict(kind='fixed',name='',scope='all',
                simulated='模拟' in text,validity={'mode':'hours','hours':None}))
            if hours and (len(specified)==1 or offset<len(hours)):
                terms['validity']={'mode':'hours','hours':int(hours[min(offset,len(hours)-1)][1])}
        flags['rewards']='specified';flags['coupons']='specified'
    elif hours and indexes is not None and editing:
        if indexes>=len(config['tiers']) or config['tiers'][indexes]['prize_id'] not in details['coupons']:
            issues.append({'path':f'tiers[{indexes}]','message':'该奖档没有可编辑的券。'})
        else:
            pid=config['tiers'][indexes]['prize_id']
            details['coupons'][pid]['validity']={'mode':'hours','hours':int(hours[0][1])}
            flags['coupons']='specified'
    if indexes is not None and editing and indexes<len(config['tiers']):
        tier=config['tiers'][indexes]
        inventory=STOCK_EDIT.search(text)
        rate=re.search(r'概率(?:改为|改成|设为|为)?\s*(\d+(?:\.\d+)?)\s*[%％]',text)
        expiry=extract_local_time(text,r'(?:固定截止(?:到|为)?|失效时间(?:改为|为)?)[：:]?')
        if inventory:
            amount = int(inventory['amount'].replace(',', ''))
            if inventory['increment']:
                if type(tier.get('stock_total')) is not int:
                    return clarify('该档尚无库存总数，请先填写总库存。')
                amount += tier['stock_total']
            tier['stock_total'] = amount
            flags['rewards']='specified'
        if rate:
            tier['probability']=float(rate[1])/100;flags['rewards']='specified'
        if expiry and tier['prize_id'] in details['coupons']:
            details['coupons'][tier['prize_id']]['validity']={'mode':'fixed','at':expiry}
            flags['coupons']='specified'
    source_pack = (before or {}).get('gameplay_rules', {}).get('prize_system') == 'v1.1'
    if not editing and (pack_requested(text) or body.get('prize_system') == 'v1.1' or (intent == 'reuse' and source_pack)):
        site=pack_site(code)
        if not site:
            return {**clarify(f"{profile['site_name']}（{code}）的五档奖池尚未开放。请先在官方站点表 sites.csv 中补齐该站的币种和默认时区。"),
                    'reason':'missing_prize_site'}
        details['currency']=site['currency']
        approved = market_template(code) if market_template else None
        details['coupons'], known = apply_pack_template(config, approved)
        flags.update(limits='specified', special='specified', rewards='suggested', coupons='suggested' if known else 'missing')
    if not editing and config.get('gameplay_rules',{}).get('prize_system')=='v1.1' and any(
            tier['reward'].get('value') is None or (tier['reward']['type']=='coupon' and tier['reward'].get('min_spend') is None)
            for tier in config['tiers']):
        questions.append(f"请补充 {code} 站的 {details['currency']} 主件到手价、金银券面额和各自最低消费，并填写当地五档库存。")
    schedule=suggested_schedule(profile,selected,now)
    if not config['time_window'].get('start') or not config['time_window'].get('end'):
        questions.append('活动起止尚待确认，可采用建议排期或手动填写。')
    if any(tier['stock_total'] is None or tier['probability'] is None for tier in config['tiers']):
        questions.append('奖档仍缺库存或概率，请逐档补填或确认本站模拟模板。')
        if not specified:flags['rewards']='missing'
    if not details.get('node_confirmed'):
        questions.append('节点是待确认候选，可在表单改选。')
    palette,primary,secondary,background,text_color=PALETTES.get(selected,PALETTES['year_end'])
    if (not editing or changing_node) and flags.get('theme')!='specified':
        details['visual']=dict(style=palette,primary=primary,secondary=secondary,background=background,
                               text=text_color,decoration='细边框')
    if unsupported and (not editing or changing_node or flags.get('node')=='specified' and '节点' in text):
        details['node_confirmed']=False
        details['culture_intent']=canonical or body.get('node')
    if selected=='valentine' and (not editing or changing_node):
        details['node_confirmed']=False if not changing_node else details['node_confirmed']
        details['culture_intent']='情人节'
    selected_sources=[item for item in hits if item['type'] in ('internal','competition','law','product') or
                      item['id'].endswith(':'+str(selected)) or item['id'].endswith(':'+str(canonical))]
    if changing_node or not editing:
        selected_event=next((entry for entry in profile['events'] if entry['event_id']==selected),{})
        details['node_date']=selected_event.get('start_date')
    node_label=next((entry['event_name_zh'] for entry in profile['events'] if entry['event_id']==selected),selected or '待选节点')
    if editing and issues:
        return clarify('；'.join(issue['message'] for issue in issues))
    if intent=='modify' and not prior and details=={'currency':profile['currency'],'audience':'all','target_note':'','coupons':{}}:
        # A legacy campaign without extended coupon terms remains valid as-is.
        returned_details=body.get('details')
    else:
        returned_details=details
    return dict(status='draft',review_required=intent=='modify' and not direct_edit(text),config=config,details=returned_details,provenance=flags,sources=selected_sources[:12],
                recommendations=nodes,candidates=candidates(profile,selected),schedule=schedule,questions=questions,issues=issues,
                summary=f'为{profile["site_name"]}准备了「{node_label}」穿搭开袋草稿，默认 {config["default_locale"]}。',
                suggestions=group_suggestions(config,details,flags,node_label),
                requested_node=canonical,local_today=today.isoformat())
