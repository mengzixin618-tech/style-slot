"""Local, source-preserving search for the Studio knowledge base."""
from collections import Counter
from functools import lru_cache
import math
from pathlib import Path
import re
import xml.etree.ElementTree as ET
from zipfile import ZipFile

from .market_knowledge import GULF, MARKET_RULES, SPECIAL, search, study


KNOWLEDGE_DIR = Path(__file__).resolve().parents[1] / 'docs' / 'knowledge'
MARKET_TITLE = '市场研究'
WORD = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
ALIASES = (
    ('t1','一等奖','1元购','主件'), ('t2','二等奖','金券','gold coupon'),
    ('t3','三等奖','银券','silver coupon'), ('t4','四等奖','免邮'), ('t5','五等奖','积分'),
    ('助力','邀请','有效好友'), ('黑五','black friday','bfcm'), ('网一','cyber monday'),
    ('每日','每天'), ('上限','最多','几次','多少次'),
    ('开包次数','总开包','参与次数'), ('中奖次数','中奖上限','最多中奖','最多能中奖','每日中奖'),
    ('库存耗尽','库存用完','没库存','缺货','顺延'), ('local','当地货币','本币','到手价'),
    ('面值','面额','优惠金额'), ('消费门槛','最低消费','满减门槛','门槛'),
    ('节日','商业节点','购物节','本地活动'), ('财年末','eofy'),
)
MARKET_QUERY = re.compile(r'本地(?:节日|活动|商业|购物|文化|节点|市场)|节日|市场节点|商业节点|商业活动|购物季|促销节点|文化|法(?:规|律)|合规|公告|EOFY',re.I)
DATE_QUERY = re.compile(r'日期|哪(?:一)?[天日]|几[月号日]|何时|什么时候|开始时间|窗口')
AMOUNT_QUERY = re.compile(r'面额|面值|门槛|最低消费|金额|到手价|购买价|多少钱|价格|[券奖]\s*(?:是|有)?多少')
TIER_PRICE = re.compile(r'金券|银券|\bT[123]\b|一等奖|二等奖|三等奖|1\s*元购',re.I)
UNVERIFIED_EVENT = re.compile(r'K[ -]?Sale Festa|韩国购物节|Buen Fin|Saldi|Soldes|HOT SALE|CyberDay|Online Friday',re.I)
UNRESEARCHED = re.compile(
    r'冰岛|挪威|土耳其|丹麦|芬兰|俄罗斯|乌克兰|比利时|奥地利|爱尔兰|阿根廷|印度(?!尼西亚)|'
    r'捷克|匈牙利|罗马尼亚|希腊|秘鲁|哥伦比亚|埃及|肯尼亚|尼日利亚|巴基斯坦|斯里兰卡|孟加拉|尼泊尔|柬埔寨|'
    r'(?i:\b(?:iceland|norway|turkey|türkiye|denmark|finland|russia|ukraine|belgium|austria|ireland|argentina|india)\b)'
)


def _words(text):
    for term in re.findall(r'[\u3400-\u9fff]+|[a-z]+[0-9]*|\d+(?:\.\d+)*',text.casefold()):
        if re.match(r'[\u3400-\u9fff]',term):
            yield from (term[i:i+2] for i in range(len(term)-1))
        else:
            yield term


def _query_words(text):
    text = text.casefold()
    tokens = dict.fromkeys(_words(text),1.0)
    for aliases in ALIASES:
        if any(alias in text for alias in aliases):
            for token in _words(' '.join(aliases)):
                tokens.setdefault(token,.45)
    return tokens


def _entry(identifier,title,section,text,kind='product',market=None,url=None,review_status='documented',**extra):
    return dict(id=identifier,doc_title=title,section=section,source=f'{title} · {section}' if section else title,
                text=text,type=kind,market=market,url=url,review_status=review_status,**extra)


def _docx_blocks(path):
    with ZipFile(path) as archive:
        root=ET.fromstring(archive.read('word/document.xml'))
    def text(node):
        return ''.join(part.text or '' for part in node.iter(WORD+'t')).strip()
    for item in root.find(WORD+'body'):
        if item.tag==WORD+'p':
            style=item.find(f'{WORD}pPr/{WORD}pStyle')
            yield text(item),style is not None and style.get(WORD+'val','').startswith('Heading')
        elif item.tag==WORD+'tbl':
            rows=[' | '.join(' / '.join(filter(None,(text(p) for p in cell.findall(WORD+'p'))))
                             for cell in row.findall(WORD+'tc')) for row in item.findall(WORD+'tr')]
            yield '\n'.join(rows),False


def _plain_blocks(path):
    for line in path.read_text(encoding='utf-8-sig').splitlines():
        match=re.match(r'^#{1,6}\s+(.+)',line)
        numbered=path.suffix.lower()=='.txt' and re.match(r'^\d+(?:\.\d+)*[.、]?\s+\D',line)
        yield (match[1] if match else line).strip(),bool(match or numbered)


def _doc_entries(path):
    section='正文'
    blocks=[]
    entries=[]
    content=_docx_blocks(path) if path.suffix.lower()=='.docx' else _plain_blocks(path)
    for value,heading in content:
        if not value:
            continue
        if heading and blocks:
            entries.append((section,'\n'.join(blocks)))
            blocks=[]
        if heading:
            section='§'+value if value[0].isdigit() else value
        else:
            blocks.append(value)
    if blocks:
        entries.append((section,'\n'.join(blocks)))
    return [_entry(f'doc:{path.name}:{index}',path.name,heading,body) for index,(heading,body) in enumerate(entries,1)]


def _market_entries():
    research=study()
    for region,row in research['markets'].items():
        title=row['source']
        name=row['name']
        url=next(iter(row['sites']),None)
        for field,kind,label in (('nodes','commercial','商业节点'),('culture','culture','文化背景')):
            yield _entry(f'research:{region}:{field}',title,f'{name} · {label}',row[field],kind,region,url,'research_window')
    for region,refs in SPECIAL.items():
        for ref in refs:
            row=research['sources'].get(ref)
            if row:
                yield _entry(f'research:{region}:{ref}',MARKET_TITLE,row['title'],row['title'],'source',region,row['url'],'needs_review')
    background=research['sources']['H1']
    yield _entry('research:global:H1',MARKET_TITLE,background['title'],background['title'],
                 'source',url=background['url'],review_status='background')
    regulations={ref:(group,' '.join(notes)) for group,notes in research['regulatory_notes'].items()
                 for ref in re.findall(r'\[(L\d+)\]',' '.join(notes))}
    for region,refs in MARKET_RULES.items():
        for ref in refs:
            row=research['sources'].get(ref)
            if not row:
                continue
            group,notes=regulations.get(ref,(research['markets'].get(region,{}).get('name',region),row['title']))
            yield _entry(f'research:{region}:{ref}',MARKET_TITLE,f'{group} · {row["title"]}',
                         notes,'law',region,row['url'],'needs_local_review')


def _files():
    paths=sorted(path for path in KNOWLEDGE_DIR.iterdir()
                 if path.is_file() and not path.name.startswith('~$') and path.suffix.lower() in ('.docx','.md','.txt')) if KNOWLEDGE_DIR.is_dir() else []
    return tuple((path,path.stat().st_mtime_ns,path.stat().st_size) for path in paths)


@lru_cache(maxsize=2)
def _index(files):
    rows=[*_market_entries()]
    for path,_,_ in files:
        rows.extend(_doc_entries(path))
    terms=[Counter(_words(row['section']+' '+row['text'])) for row in rows]
    heading=[set(_words(row['section'])) for row in rows]
    frequency=Counter(word for counts in terms for word in counts)
    average=sum(sum(counts.values()) for counts in terms)/max(len(terms),1)
    return rows,terms,heading,frequency,max(average,1)


def documents():
    return [path.name for path,_,_ in _files()]+['market_research.json']


def _rank(query,market=None,kind=None):
    rows,terms,headings,frequency,average=_index(_files())
    words=_query_words(query)
    region='GULF' if market in GULF else market
    ranked=[]
    for row,counts,heading in zip(rows,terms,headings):
        if market and row['market'] not in (None,market,region) or kind and row['type']!=kind:
            continue
        if not words:
            ranked.append(dict(row,score=0))
            continue
        length=sum(counts.values())
        score=0
        for word,weight in words.items():
            count=counts[word]
            if not count:
                continue
            freq=frequency[word]
            idf=math.log1p((len(rows)-freq+.5)/(freq+.5))
            score+=weight*idf*(count*2.2/(count+1.2*(.25+.75*length/average))+.75*(word in heading))
        if score>=3:
            # Prefer named source chapters to the recap when otherwise closely matched.
            boost=1.2 if row['market'] else 1.08 if row['section'].startswith('§') else 1
            ranked.append(dict(row,score=round(score*boost,3)))
    return sorted(ranked,key=lambda row:-row['score'])


def retrieve(query,market=None,limit=5,calendar_grounded=False):
    """Return matching passages and any explicit gap in coverage."""
    indexed_market='GULF' if market in GULF else market
    market_question=bool(MARKET_QUERY.search(query) or UNVERIFIED_EVENT.search(query))
    scoped_codes=study()['markets']
    missing='';coverage='grounded'
    ranked=_rank(query,market)
    if UNRESEARCHED.search(query) or market_question and indexed_market and indexed_market not in scoped_codes:
        missing='当前知识库尚未收录该站的市场研究。请补充目标国家、官方商业日历或当地活动公告。'
        ranked=[]
    elif market_question and not indexed_market:
        missing='请指定目标国家或地区，以便核对当地节点和法规。'
        ranked=[]
    elif market!='US' and TIER_PRICE.search(query) and AMOUNT_QUERY.search(query):
        missing=('当前知识库没有该站经运营确认的奖品金额或消费门槛。请补充该站本币奖品价格表和对应活动版本。'
                 if market else '请先指定目标市场，并补充该站已核验的本币奖品价格表和对应活动版本。')
        ranked=[row for row in _rank('市场配置字段 市场配置示例 目标市场价格模板',market,'product')
                if re.match(r'§4\.[23]\b',row['section'])]
        coverage='partial_needs_supplement'
    elif (DATE_QUERY.search(query) and not calendar_grounded and
          (UNVERIFIED_EVENT.search(query) or re.search(r'[1-9]\d{3}\s*年',query))):
        missing='资料只确认了该节点，尚未核验所问年度的具体日期。请补充该年度及地区的主办方或主管部门公告。'
        ranked=[row for row in ranked if row['market'] and row['type'] in ('commercial','source')]
        coverage='partial_needs_supplement'
    elif (market_question or UNVERIFIED_EVENT.search(query)) and indexed_market in scoped_codes and not calendar_grounded:
        related=[row for row in ranked if row['market']]
        if not related and re.search(r'哪些|有什么|有哪些|节日|活动节点',query):
            related=[row for row in _rank('',market) if row['market'] in (market,indexed_market) and
                     row['type'] in ('commercial','culture')]
        if related:
            ranked=related
    if not ranked and not calendar_grounded:
        coverage='missing'
        missing=missing or '当前知识库未找到足以回答的资料。请补充相关 PRD、已核验配置或官方公告。'
    return {'rag_hits':ranked[:limit],'rag_coverage':coverage,'missing_notice':missing}


def answer_passages(hits):
    if not hits:
        return []
    matches=[row for row in hits if row['type']!='source']
    if not matches:
        return []
    first=matches[0]
    if first['market']:
        sections=[row for row in matches if row['market']==first['market'] and row['type'] in ('commercial','culture')]
        return [(row,row['text']) for row in (sections or [first])[:2]]
    selected=[first]
    if len(matches)>1:
        second=matches[1]
        if second['type']==first['type'] and second['score']>=first['score']*.8:
            selected.append(second)
    excerpts=[]
    for row in selected:
        text=row['text']
        if len(text)>400:
            boundary=max(text.rfind('\n',0,400),text.rfind('。',0,400)+1)
            text=text[:boundary] if boundary>0 else text[:400]+'…'
        excerpts.append((row,text))
    return excerpts


def search_entries(market=None,locale=None,node=None,year=None,kind=None,query=''):
    """Keep the structured filters while allowing PRD and research text search."""
    exact=search(market,locale,node,year,kind,query)
    if not query.strip() and (locale or node or year or kind or market):
        return exact
    rows=_rank(query,market,kind)
    if locale or year or node:
        rows=[]
    if query.strip():
        tokens=_query_words(query)
        exact=[row for row in exact if tokens.keys() & set(_words(row['id']+' '+row['text']))]
    return [*rows[:30],*exact]
