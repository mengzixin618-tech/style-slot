import {$,element,query,request} from './client.js';

export const evidenceStatus={
  verified_date:'已核验的具体日期',calculated_date:'按日历规则计算',typical_window:'常见窗口',needs_review:'待核验',background:'文化背景',
  official_rule:'官方来源',research_window:'研究资料',business_unconfirmed:'内部规范，待业务确认',
  needs_local_review:'待当地核验',competition_only:'比赛范围',documented:'需求依据',
};
export function nodeTime(event){
  if(!event.start_date)return event.window||'日期待核验';
  const window=event.start_date+(event.end_date===event.start_date?'':' 至 '+event.end_date);
  return event.node_date&&event.end_date!==event.start_date?event.node_date+'（排期 '+window+'）':window;
}
export function sourceList(container,entries=[]){
  const list=element('ul',undefined,'evidence-list');
  for(const entry of entries){
    const li=element('li');
    li.append(element('strong',evidenceStatus[entry.review_status]||entry.review_status),
      element('span',entry.text||entry.event_name_zh),
      element('small',[entry.market,entry.source,entry.window,entry.start_date,entry.year].filter(Boolean).join(' · ')));
    if(entry.url||entry.source_url){
      const link=element('a','查看来源 ↗');
      link.href=entry.url||entry.source_url;link.target='_blank';link.rel='noopener noreferrer';
      li.append(link);
    }
    list.append(li);
  }
  container.append(list);
}

export function marketOptionLabel(profile){
  const suffix=profile.five_tier_supported===false?'（五档奖池待官方收录）':'';
  return profile.site_name+' · '+profile.region+(profile.local_test?' · 本机测试':'')+suffix;
}

export function fillMarketOverview(data,onSelect){
  const profiles=new Map(data.markets.map(profile=>[profile.region,profile]));
  const documentList=$('knowledge-documents');
  const showDocuments=(documents=[])=>documentList.replaceChildren(...documents.map(name=>element('li',name)));
  showDocuments(data.documents);
  const buttons=$('market-counts'), results=$('market-count-list');
  const render=(key='all')=>{
    const value=$('market-filter').value.trim().toLowerCase();
    const groups={all:data.markets,research:data.research.map(code=>profiles.get(code)),
      configurable:data.configurable.map(code=>profiles.get(code)),demo:data.demo.map(code=>profiles.get(code))};
    $('market-list').replaceChildren(...groups[key].filter(m=>
      [m.region,m.site_name,m.currency,...m.locales].join(' ').toLowerCase().includes(value)
    ).map(profile=>{
      const button=element('button',profile.site_name+' '+profile.region+(profile.local_test?' · 本机测试':profile.demo?' · 试玩':''));
      button.type='button';button.dataset.market=profile.region;
      button.onclick=()=>onSelect(profile);
      return button;
    }));
  };
  buttons.replaceChildren(...[['research','研究覆盖'],['configurable','可配置站点'],['demo','试玩开放']].map(([key,title])=>{
    const button=element('button');button.type='button';button.dataset.scope=key;
    button.append(element('strong',String(data[key].length)),element('span',title));
    button.onclick=()=>{
      $('market-scope').value=key;render(key);
      results.hidden=false;
      results.textContent=data[key].map(code=>profiles.get(code).site_name).join('、');
    };return button;
  }));
  $('market-filter').oninput=$('market-scope').onchange=()=>render($('market-scope').value);
  const target=$('target-market');
  const available=[...data.configurable,...data.markets.filter(profile=>profile.local_test).map(profile=>profile.region)];
  target.replaceChildren(new Option('跟随指令或当前活动',''),...available.map(code=>{
    const row=profiles.get(code);
    return new Option(marketOptionLabel(row),code);
  }));
  $('search-knowledge').onclick=async ()=>{
    const params=Object.fromEntries([...$('knowledge-form').querySelectorAll('[name]')].map(field=>[field.name,field.value]));
    params.market=params.market.toUpperCase();
    const box=$('knowledge-results');
    try{
      const result=await request(query('/api/admin/market-knowledge',params));
      showDocuments(result.documents);
      box.replaceChildren(element('p',result.entries.length+' 条资料'));
      sourceList(box,result.entries.slice(0,60));
    }catch(error){box.textContent=error.message;}
  };
  render();
  return profiles;
}

export async function marketDetail(profile){
  const box=$('research-detail');
  box.replaceChildren(element('h3',profile.site_name+' · '+profile.region),
    element('p',profile.configurable?
      [profile.default_locale,profile.locales.join(' / '),profile.currency,profile.default_timezone].join(' · '):
      '研究聚合入口，配置活动时请指定具体国家。'+(profile.members?' '+profile.members.join(' / '):'')),
    element('p',profile.notes),element('p',profile.culture));
  if(profile.demo){
    const play=element('a','打开'+profile.site_name+'站试玩 ↗','market-practice-link');
    play.href=query('./ai-fitting.html',{practice:1,practice_ui:'v11',market:profile.region,lang:profile.default_locale});
    play.target='_blank';play.rel='noopener noreferrer';
    box.append(play,element('p','本机模拟五档奖池与五步引导。试玩奖品和次数保存在当前浏览器。','muted'));
  }
  if(profile.sources.length){
    const sources=element('div',undefined,'market-source-links');
    sources.append(element('span','市场资料来源'));
    for(const [i,href] of profile.sources.entries()){
      const host=new URL(href).hostname;
      const label=/(^|\.)shein\./i.test(host)?'站点来源 '+(i+1):host;
      const a=element('a',label+' ↗');
      a.href=href;a.target='_blank';a.rel='noopener noreferrer';sources.append(a);
    }
    box.append(sources);
  }
  const evidence=element('details');evidence.open=true;evidence.append(element('summary','全年节点与注意事项'));
  const list=element('ul');
  for(const event of profile.events){
    const row=element('li',event.event_name_zh+' · '+nodeTime(event)+' · '+evidenceStatus[event.review_status]+' · '+event.source);
    if(event.source_url){
      const link=element('a',' 来源 ↗');link.href=event.source_url;link.target='_blank';link.rel='noopener noreferrer';row.append(link);
    }
    list.append(row);
  }
  evidence.append(list);box.append(evidence);
  const sources=await request(query('/api/admin/market-knowledge',{market:profile.region}));
  if(box.contains(evidence))sourceList(evidence,sources.entries.filter(item=>['internal','law','competition','source','product'].includes(item.type)));
}
