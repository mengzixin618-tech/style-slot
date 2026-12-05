import {$,element,request,query,title,rules,activityUrl,authorize,activityParam} from './client.js';
import {paintCampaign} from './campaign-view.js';
import {isRtl,localeLabel,t} from './i18n.js';

import {initPool,fillPool,getPool,showMetrics,previewSelection} from './studio-pool.js';
import {paintOffers} from './coupon-view.js';
import {fittingText,localizedProduct} from './fitting-language.js';
import {fillMarketOverview,marketDetail,nodeTime,sourceList} from './studio-market.js';
import {renderCampaignFields,readCampaignFields,renderPrizes,readPrizes,renderCopy,readCopy,patchGameplay,
  draftSummary,renderCandidates,status} from './studio-fields.js';

let live, working, checked, rollbackVersion, jsonDirty=false, busy=false;
let details=null,draft=null,provenance={},marketResearch=new Map(),liveStats={};
let previewCatalog, marketPreviewVersion=0, chat=[], previewLocale, targetBaseline=false;
const draftKey='style-slot.operations-draft.v1';
const groupNames={operation:'操作方式',audience:'市场与人群',node:'活动节点',time:'活动时间',language:'语言',gameplay:'玩法',
  limits:'参与限制',special:'特殊玩法规则',rewards:'奖池与奖励',coupons:'券匹配与有效期',copy:'活动文案',
  theme:'视觉主题',products:'穿搭商品池',publish:'发布与版本'};
const initialMarket=new URLSearchParams(location.search).get('market')?.toUpperCase();
const manual=new Set();
const model=state=>{if(state?.label){$('model-state').textContent=state.label;$('model-state').dataset.state=state.status;}};
function openGroup(key){
  const group=$('group-'+key);
  if(!group)return;
  group.open=true;group.scrollIntoView({block:'start',behavior:'instant'});
  group.querySelector('summary').focus({preventScroll:true});
}
for(const [key,name] of Object.entries(groupNames)){
  const link=element('button',name);link.type='button';link.onclick=()=>openGroup(key);$('group-nav').append(link);
}
$('close-preview').onclick=()=>$('preview-dialog').close();
$('open-preview').onclick=()=>{
  showPreview(readFormSafely(),previewLocale);
  $('preview-validation').textContent=checked?'已校验，可确认发布。':'当前为草稿预览。发布前需在「发布与版本」完成校验。';
  if(!$('preview-dialog').open)$('preview-dialog').showModal();
};
let marketsByCode=new Map();
const adminPath='/api/admin/activities';
$('activity-id').value=activityParam;
function playerLinks(id){
  $('game-link').href=id?activityUrl(id):'./index.html';
  const photo=new URL('./ai-fitting.html?live=1',location.href);
  if(id)photo.searchParams.set('activity_id',id);
  $('look-link').href=photo.href;
}
playerLinks(activityParam);
$('switch-activity').onclick=()=>{
  const open=$('auth').classList.toggle('expanded');
  $('switch-activity').setAttribute('aria-expanded',String(open));
  if(open)$('activity-id').focus();
};
function note(text,error=false){
  $('ops-status').textContent=text;
  $('ops-status').toggleAttribute('data-error',error);
}
function invalidate(){
  checked=null;$('publish').disabled=true;
  $('publish').textContent='确认发布';
  $('preview').replaceChildren(element('p','请校验草稿并核对预览。'));
  $('diff').replaceChildren();
  $('preview-validation').textContent='';
}
function clearRollback(){rollbackVersion=null;$('rollback-box').hidden=true;}
function encode(){return JSON.stringify(working,null,2);}
function parseLocalesInput(raw){
  const list=String(raw||'').split(/[,，;\s]+/).map(s=>s.trim()).filter(Boolean);
  return [...new Set(list)];
}
function syncDefaultLocaleSelect(locales,current){
  const sel=$('default-locale');
  const list=locales.length?locales:['en'];
  sel.replaceChildren(...list.map(loc=>{
    const opt=element('option',localeLabel(loc));
    opt.value=loc;
    return opt;
  }));
  sel.value=list.includes(current)?current:list[0];
  const preview=$('config-preview-locale');
  preview.replaceChildren(...[...sel.options].map(option=>option.cloneNode(true)));
  preview.value=list.includes(previewLocale)?previewLocale:sel.value;
}
function renderMarketInfo(region){
  const box=$('market-info');
  const code=String(region||'').toUpperCase();
  const info=marketResearch.get(code)||marketsByCode.get(code);
  if(!info){box.hidden=true;box.replaceChildren();return;}
  box.hidden=false;
  box.replaceChildren();
  const header=element('div',`市场画像：${info.region}（${info.site_name}）· 币种 ${info.currency} · 默认时区 ${info.default_timezone} · 默认语言 ${info.default_locale}${info.rtl?' · RTL':''}`);
  box.append(header);
  if(Array.isArray(info.events)&&info.events.length){
    const chips=element('div',undefined,'event-chips');
    for(const ev of info.events){
      const label=ev.event_name_zh||ev.name_zh||ev.event_name;
      chips.append(element('span',`${label}（${marketResearch.has(code)?nodeTime(ev):'查阅市场资料确认排期'}）`,'event-chip'));
    }
    box.append(chips);
  }
}
function fill(cfg){
  working=structuredClone(cfg);invalidate();jsonDirty=false;fillPool(cfg);
  const locales=Array.isArray(cfg.locales)&&cfg.locales.length?cfg.locales:[cfg.default_locale||'en'];
  const defLoc=cfg.default_locale||locales[0];
  $('title-field').value=title(cfg,defLoc);$('period').value=cfg.limits.reset_period;
  $('limit').value=cfg.limits.per_user_draws;
  $('locales').value=locales.join(', ');
  const choices=new Set([...(marketResearch.get(cfg.region)?.locales||[]),...locales]);
  $('supported-languages').replaceChildren(...[...choices].map(code=>new Option(localeLabel(code),code,false,locales.includes(code))));
  syncDefaultLocaleSelect(locales,defLoc);
  renderMarketInfo(cfg.region);
  renderCampaignFields(cfg,details,marketResearch.get(cfg.region),draft,changeNode,changeGame);
  renderPrizes(cfg,details,index=>{
    const next=readForm();
    const [removed]=next.tiers.splice(index,1);
    if(details)delete details.coupons[removed.prize_id];
    provenance.rewards='specified';manual.add('rewards');fill(next);
  });
  renderCopy(cfg);
  renderCandidates(details?draft?.candidates||[]:null,defLoc,chooseCandidate,cfg,details);
  $('apply-stock-template').hidden=!details;
  $('json').value=encode();
  $('rule-summary').textContent=rules(cfg,'zh');
  updateDraftPreview();
}
function readForm(){
  const cfg=structuredClone(working);
  const pool=getPool();
  if(pool){cfg.gameplay_rules??={};cfg.gameplay_rules.product_pool=pool;}
  else if(cfg.gameplay_rules)delete cfg.gameplay_rules.product_pool;
  const locales=parseLocalesInput($('locales').value);
  if(!locales.length)throw new Error('请至少填写一个支持语言代码（如 en 或 fr, en）。');
  const prevDefault=cfg.default_locale;
  cfg.locales=locales;
  const chosenDefault=$('default-locale').value;
  cfg.default_locale=locales.includes(chosenDefault)?chosenDefault:locales[0];
  if(cfg.theme && typeof cfg.theme==='object'){
    cfg.theme.rtl=isRtl(cfg.default_locale);
  }
  const name=$('title-field').value.trim();
  if(!name)throw new Error('请填写活动标题。');
  cfg.limits.per_user_draws=$('limit').valueAsNumber;cfg.limits.reset_period=$('period').value;
  const nextDetails=readCampaignFields(cfg,details);
  readPrizes(cfg,nextDetails);
  readCopy(cfg);
  if(cfg.default_locale===prevDefault && name!==title(working,prevDefault) &&
      name!==title(cfg,cfg.default_locale) && title(cfg,cfg.default_locale)===title(working,prevDefault)){
    cfg.copy[cfg.default_locale]??={};cfg.copy[cfg.default_locale].title=name;
  }
  if(cfg.gameplay!=='style_slot')delete cfg.gameplay_rules.product_pool;
  details=nextDetails;
  return cfg;
}
function diff(before,after,path=''){
  if(before===after)return [];
  if(before && after && typeof before==='object' && typeof after==='object' && Array.isArray(before)===Array.isArray(after)){
    return [...new Set([...Object.keys(before),...Object.keys(after)])].flatMap(k=>diff(before[k],after[k],Array.isArray(after)?path+'['+k+']':path?path+'.'+k:k));
  }
  return [{path,before,after}];
}
const repr=v=>v&&Array.isArray(v.photo)?('写实商品 '+v.photo.length+' 件'):v===undefined?'未设置':typeof v==='string'?v:JSON.stringify(v);
function differences(changes,box=$('diff')){
  box.replaceChildren();
  if(!changes.length){box.append(element('p','配置与当前版本相同。'));return;}
  const details=element('details');details.open=box.id==='diff';details.append(element('summary','字段变化（'+changes.length+'）'));
  for(const d of changes){
    const line=element('div',undefined,'change');
    line.append(element('code',d.path),element('span',repr(d.before)+' → '+repr(d.after)));details.append(line);
  }
  box.append(details);
}
function showPreview(cfg,previewLocale,terms=details){
  const locales=Array.isArray(cfg.locales)&&cfg.locales.length?cfg.locales:[cfg.default_locale||'en'];
  const loc=previewLocale && locales.includes(previewLocale)?previewLocale:(cfg.default_locale||locales[0]);
  const box=$('preview');box.replaceChildren();
  const card=element('article',undefined,'mini-game');
  const langBar=element('div',undefined,'preview-lang-bar');
  langBar.append(element('small','玩家预览 · 新玩家首轮'+(isRtl(loc)?' · RTL':'')));
  const langSelect=element('select');
  langSelect.id='preview-lang';
  langSelect.setAttribute('aria-label','预览语言');
  for(const code of locales){
    const opt=element('option',localeLabel(code));opt.value=code;langSelect.append(opt);
  }
  langSelect.value=loc;
  langSelect.onchange=()=>{previewLocale=langSelect.value;$('config-preview-locale').value=previewLocale;showPreview(cfg,previewLocale,terms);};
  langBar.append(langSelect);
  card.append(langBar);
  const heading=element('h3'), subtitle=element('p'), stage=element('div',undefined,'look draft-stage');
  const cta=element('button',undefined,'primary wide'), remaining=element('b');
  cta.type='button';cta.disabled=true;
  const counter=element('p');
  counter.append(document.createTextNode(t(loc,'remainingPrefix')),remaining,document.createTextNode(t(loc,'remainingSuffix')));
  paintCampaign(cfg,{title:heading,subtitle,stage,cta,remaining,container:card},cfg.limits.per_user_draws,loc);
  const visual=terms?.visual;
  if(visual){
    card.style.background=visual.background;card.style.color=visual.text;card.style.borderColor=visual.secondary;
    cta.style.background=visual.primary;
  }
  card.append(heading,subtitle);
  if(cfg.gameplay==='style_slot'){
    const selection=previewSelection(cfg);
    if(selection.id){
      const model=element('img');
      model.alt='活动商品池中的写实造型';
      model.src='./assets/ai-wardrobe/'+selection.id+'-0.webp';
      stage.append(model);
    }
    card.append(stage);
    if(terms){
      const controls=element('div',undefined,'preview-controls');
      const english=loc.toLowerCase().startsWith('en');
      controls.append(element('strong',fittingText(loc,'packHelp')|| (english?'Drag bag to turn · pull ribbon right':'拖袋身旋转 · 向右拉带尾')),
        element('span',fittingText(loc,'sweepHint')||(english?'Press and swipe right to reveal the tags':'按住，从左向右滑动翻开吊牌')),
        element('span',fittingText(loc,'flipAll')||(english?'Reveal all':'一键翻开')));
      const look=previewCatalog?.looks.find(item=>item.id===selection.id);
      if(look)for(const key of look.items){
        const product=localizedProduct(loc,key,previewCatalog.products[key]);
        controls.append(element('small',[product.name,product.description].filter(Boolean).join(' · ')));
      }
      card.append(controls);
    }
  }
  card.append(element('small',cfg.region+' · '+cfg.gameplay+' · '+loc+' ('+locales.join('/')+')'),element('p',rules(cfg,loc)));
  const pool=element('div');pool.id='preview-prizes';
  paintOffers(pool,cfg,cfg.tiers.map(tier=>({...tier,terms:terms?.coupons[tier.prize_id]})),loc,Date.now(),{preview:true});
  card.append(pool);
  if(cfg.gameplay==='style_slot')card.append(counter,cta);
  box.append(card);
  if(cfg.gameplay_rules?.product_pool){const p=cfg.gameplay_rules.product_pool;box.append(element('p','本次选品：写实商品 '+p.photo.length+' 件 · 可抽整套 '+previewSelection(cfg).looks+' 套。'));}
  if(cfg.assumptions?.length){
    const list=element('ul');for(const a of cfg.assumptions)list.append(element('li',a.path+' · '+repr(a.value)+' · '+a.reason));
    box.append(element('h3','系统补全项'),list);
  }
}
function aiMessage(result,changes=[]){
  model(result.model);
  const box=element('article',undefined,'chat-message assistant-message');
  box.append(element('strong','运营助手'));
  if(result.summary)box.append(element('p',result.summary));
  if(result.model_summary)box.append(element('p',result.model_summary,'model-suggestion'));
  for(const q of result.questions||[])box.append(element('p',q,'assistant-note'));
  if(result.config){
    const list=element('details',undefined,'suggestion-list');list.open=true;
    list.append(element('summary','逐项建议 · 点击定位配置'));
    const cards=element('div',undefined,'suggestion-grid');
    for(const [key,name] of Object.entries(groupNames)){
      const button=element('button',name);button.type='button';button.dataset.locate=key;button.onclick=()=>openGroup(key);
      const recommendation=result.suggestions?.find(item=>item.group===key);
      button.append(element('small',recommendation?.value||status[result.provenance?.[key]||'default']));
      if(recommendation)button.title=[recommendation.reason,recommendation.source,recommendation.state].join(' · ');
      cards.append(button);
    }
    list.append(cards);box.append(list);
    const reasons=element('details');reasons.append(element('summary','建议理由、出处与待确认项'));
    for(const item of result.suggestions||[])reasons.append(element('p',groupNames[item.group]+' · '+[item.value,item.reason,item.source,item.state].join(' · ')));
    box.append(reasons);
  }
  if(result.recommendations?.length){
    const section=element('details');
    section.append(element('summary','按当地时间排序的近期节点'+(result.local_today?' · '+result.local_today:'')));
    for(const event of result.recommendations){
      const line=element('p',event.event_name_zh+' · '+nodeTime(event)+' · '+event.competition+' · '+event.reason+' · '+event.source);
      if(event.source_url){const link=element('a',' 来源 ↗');link.href=event.source_url;link.target='_blank';link.rel='noopener noreferrer';line.append(link);}
      if(result.config){const button=element('button','选用此节点');button.type='button';button.onclick=()=>{openGroup('node');changeNode(event.event_id);};line.append(' ',button);}
      section.append(line);
    }
    box.append(section);
  }
  if(result.sources?.length){const sources=element('details');sources.append(element('summary','采用依据（'+result.sources.length+' 条）'));sourceList(sources,result.sources);box.append(sources);}
  if(Array.isArray(result.recommended_events)&&result.recommended_events.length){
    const evText=result.recommended_events.map(e=>`${e.event_name_zh||e.name_zh||e.event_name} (${e.start_date}~${e.end_date})`).join(' / ');
    box.append(element('p','站点商业营销参考节点：'+evText,'muted'));
  }
  for(const issue of result.issues||[])box.append(element('p',(issue.path?issue.path+' · ':'')+issue.message));
  if(changes.length){const delta=element('div',undefined,'chat-diff');differences(changes,delta);box.append(delta);}
  $('ai-output').append(box);
  return box;
}
async function preview(fromJson=false){
  invalidate();
  let cfg=fromJson||jsonDirty?JSON.parse($('json').value):readForm();
  const validated=await request(adminPath+'/validate',{config:cfg,details});cfg=validated.config;
  details=validated.details||null;fill(cfg);
  const fresh=cfg.activity_id!==live.activity_id;
  const changes=[...diff(live.config,cfg),...diff(live.details||{},details||{},'details')];
  showPreview(cfg);differences(changes);
  $('preview-validation').textContent=changes.length?'校验通过，可确认发布。':'当前版本与草稿一致。';
  if(!changes.length)return;
  checked={config:structuredClone(cfg),details:details&&structuredClone(details),expected_version:fresh?0:live.version,in_progress:!fresh};
  $('publish').disabled=false;
  $('publish').textContent=fresh?'确认发布新活动':'确认发布新版本';
}
async function load(id){
  const params={activity_id:id};
  const activity=await request(query(adminPath,params));
  const scope={activity_id:activity.activity_id};
  const [stats,catalogData,report]=await Promise.all([request(query(adminPath+'/stats',scope)),request('/api/admin/products'),request(query(adminPath+'/products/report',scope))]);
  initPool(catalogData);showMetrics(report);
  if(!marketsByCode.size){
    try{
      const m=await request('/api/markets');
      for(const item of m.markets||[])marketsByCode.set(String(item.region).toUpperCase(),item);
    }catch{}
  }
  if(!marketResearch.size){
    try{marketResearch=fillMarketOverview(await request('/api/admin/market-research'),profile=>{
      if(profile.configurable){$('target-market').value=profile.region;previewTargetMarket(profile.region);}
      marketDetail(profile).catch(error=>note(error.message,true));
    });}catch(error){note(error.message,true);}
  }
  if(!previewCatalog)previewCatalog=await fetch('./assets/ai-wardrobe/catalog.json').then(response=>response.json()).catch(()=>null);
  live=activity;liveStats=stats;details=Object.keys(live.details||{}).length?live.details:null;draft=null;provenance={};clearRollback();
  targetBaseline=false;manual.clear();chat=[];previewLocale=undefined;
  $('workspace').hidden=false;
  $('auth').classList.remove('expanded');$('switch-activity').setAttribute('aria-expanded','false');
  $('activity-id').value=live.activity_id;playerLinks(live.activity_id);
  $('workspace-player').href=activityUrl(live.activity_id);$('workspace-player').hidden=false;
  const activities=await request(adminPath+'/list').then(x=>x.activities).catch(()=>[]);
  const options=activities.map(row=>new Option(row.region+' · '+row.id+' · V'+row.version,row.id));
  $('workspace-activity').replaceChildren(...(options.length?options:[new Option(live.activity_id,live.activity_id)]));
  $('workspace-activity').value=live.activity_id;
  $('activity-list').replaceChildren(...options.map(option=>option.cloneNode(true)));
  model(await request('/api/admin/studio/status').catch(()=>({status:'unknown',label:'等待助手状态'})));
  if(details){
    const lookup=await request('/api/admin/studio/compose',{intent:'modify',market:live.config.region,
      input_text:'',config:live.config,details}).catch(()=>null);
    if(lookup?.candidates)draft={candidates:lookup.candidates,recommendations:lookup.recommendations,
      gameplay_recommendation:lookup.gameplay_recommendation};
  }
  $('published-link').replaceChildren();
  $('connection').textContent=live.config.region+' · '+live.activity_id+' · '+(live.config.locales||[live.config.default_locale]).join('/');
  $('version').textContent='当前生效 V'+live.version+' · '+title(live.config);
  $('stat-draws').textContent=stats.total_draws.toLocaleString('zh-CN');
  $('stat-users').textContent=stats.unique_users.toLocaleString('zh-CN');
  $('stat-issued').textContent=stats.tiers.reduce((n,t)=>n+t.issued,0).toLocaleString('zh-CN');
  $('history').replaceChildren();
  for(const v of live.versions){
    const row=element('div',undefined,'history-row');row.append(element('span','V'+v.version+' · '+new Date(v.created).toLocaleString('zh-CN')));
    if(v.version===live.version)row.append(element('small','生效中'));
    else{
      const b=element('button','选择回滚','secondary');b.type='button';b.onclick=()=>{
        rollbackVersion=v.version;$('rollback-box').hidden=false;
        $('rollback-text').textContent='将 V'+live.version+' 的配置恢复为 V'+v.version+'，参与和发奖记录保留。';
      };row.append(b);
    }
    $('history').append(row);
  }
  fill(live.config);$('ai-output').replaceChildren(element('p','先选择市场，再告诉我你想做什么活动。','chat-welcome'));
}
async function action(fn){
  if(busy)return;
  const trigger=document.activeElement, source=trigger?.closest('form');
  let focusTarget;
  busy=true;$('workspace').inert=true;$('auth').inert=true;note('处理中…');
  try{
    const message=await fn();note(message||'');
    if(source?.id==='edit' && $('preview-dialog').open)focusTarget=$('preview-heading');
    else if(source?.id==='ai-form')focusTarget=$('prompt');
    else if(['publish','rollback'].includes(trigger?.id)||source?.id==='auth')focusTarget=$('ops-status');
  }
  catch(e){
    if(e.status===401){sessionStorage.removeItem('style-slot.studio-token');$('workspace').hidden=true;authorize('');$('connection').textContent='正式活动 · 需要管理令牌';playerLinks(activityParam);}
    if(e.status===409){invalidate();clearRollback();}
    note(e.message,true);focusTarget=$('ops-status');
  }finally{
    busy=false;$('workspace').inert=false;$('auth').inert=false;
    if(focusTarget){focusTarget.tabIndex=-1;focusTarget.focus();}
  }
}
$('auth').onsubmit=e=>{e.preventDefault();action(async()=>{
  $('workspace').hidden=true;$('connection').textContent='正式活动 · 需要管理令牌';
  playerLinks(activityParam);authorize($('token').value);
  await load($('activity-id').value.trim());
  sessionStorage.setItem('style-slot.studio-token',$('token').value.trim());
  if(initialMarket&&marketResearch.has(initialMarket)&&initialMarket!==live.config.region){
    $('target-market').value=initialMarket;await previewTargetMarket(initialMarket);
  }
  return '已连接，可编辑当前活动或生成新活动。';
});};
$('workspace-activity').onchange=event=>action(async()=>{
  await load(event.target.value);$('intent').value='modify';$('intent').onchange();
  return '已打开所选活动。';
});
$('refresh-metrics').onclick=()=>action(async()=>{showMetrics(await request(query(adminPath+'/products/report',{activity_id:live.activity_id})));return '商品数据已刷新。';});
$('reload').onclick=()=>action(async()=>{await load(live.activity_id);return '已重新载入线上配置。';});
$('edit').oninput=e=>{
  if(e.target===$('config-preview-locale')){
    previewLocale=e.target.value;showPreview(readFormSafely(),previewLocale);return;
  }
  if(e.target.closest('#candidate-details,#knowledge-form,#market-section')||
      ['intent','source-activity'].includes(e.target.id))return;
  invalidate();clearRollback();
  if(e.target===$('supported-languages')){
    const locales=[...e.target.selectedOptions].map(option=>option.value);
    if(!locales.length){e.target.options[0].selected=true;locales.push(e.target.options[0].value);}
    const previous=readFormSafely();$('locales').value=locales.join(', ');
    previous.locales=locales;
    previous.default_locale=locales.includes(previous.default_locale)?previous.default_locale:locales[0];
    fill(previous);manual.add('language');provenance.language='specified';return;
  }
  if(e.target===$('default-locale')){
    const snapshot=structuredClone(working);
    readCopy(snapshot);
    working.copy=snapshot.copy;
    working.default_locale=e.target.value;
    $('title-field').value=title(snapshot,e.target.value);
    previewLocale=e.target.value;
  }
  if(e.target===$('json'))jsonDirty=true;
  else{
    if(jsonDirty){note('表单已更新，JSON 已同步为表单内容。');jsonDirty=false;}
    const selected=readFormSafely();
    const name=e.target.name;
    const topic=e.detail?.group||(e.target.closest('#prize-inputs')?'rewards':e.target.closest('.coupon-fields')?'coupons':
      ['start','end','timezone'].includes(name)?'time':e.target.closest('#copy-fields')||e.target.id==='title-field'?'copy':
      ['style','primary','secondary','background','text-color','decoration'].includes(name)?'theme':
      ['audience','target-note'].includes(name)?'audience':e.target.closest('#pool-panel')?'products':
      ['supported-languages','default-locale'].includes(e.target.id)?'language':e.target.id==='limit'||e.target.id==='period'||name==='win-limit'?'limits':
      name==='node-confirmed'||name==='node-date'?'node':e.target.closest('[data-group]')?.dataset.group||'products');
    manual.add(topic);
    provenance[topic]='specified';
    $('json').value=JSON.stringify(selected,null,2);$('rule-summary').textContent=rules(selected,'zh');
    updateDraftPreview(selected,e.target.id==='default-locale'?selected.default_locale:null);
  }
};
function readFormSafely(){try{return readForm();}catch{return working;}}
function updateDraftPreview(config=working,locale=null){
  draftSummary(config,details,provenance,config.activity_id===live?.activity_id?liveStats:{});
  if(details)showPreview(config,locale||previewLocale);
}
async function previewTargetMarket(region){
  const version=++marketPreviewVersion;
  if(!region)return;
  try{
    const result=await request('/api/admin/studio/compose',{intent:'generate',market:region,input_text:''});
    if(result.config&&version===marketPreviewVersion&&$('target-market').value===region){
      if($('intent').value==='generate'&&!manual.size){
        const keepChat=chat;
        details=result.details;draft=result;provenance={...result.provenance,market:'specified'};
        targetBaseline=true;previewLocale=result.config.default_locale;
        fill(result.config);chat=keepChat;
      }
      showPreview(result.config,result.config.default_locale,result.details);
      $('preview').prepend(element('p','目标站点预览 · 可提交运营需求生成独立草稿。','muted'));
    }
  }catch(error){note(error.message,true);}
}
$('target-market').onchange=event=>previewTargetMarket(event.target.value);
function saveDraft(config=readFormSafely()){
  localStorage.setItem(draftKey,JSON.stringify({config,details,draft,provenance,chat,manual:[...manual],previewLocale,baseActivity:live?.activity_id}));
}
function restoreDraft(){
  const raw=localStorage.getItem(draftKey);
  if(!raw)throw new Error('浏览器中还没有保存的草稿。');
  const saved=JSON.parse(raw);details=saved.details;draft=saved.draft;provenance=saved.provenance;
  chat=saved.chat||[];manual.clear();for(const key of saved.manual||[])manual.add(key);
  previewLocale=saved.previewLocale;targetBaseline=false;
  $('target-market').value=saved.config.region;fill(saved.config);
  $('intent').value='modify';$('intent').onchange();
  if(saved.config.activity_id!==live.activity_id){
    $('version').textContent='当前草稿 · '+title(saved.config)+' · '+saved.config.region+' · 尚未发布';
    $('workspace-player').hidden=true;
  }
  $('ai-output').replaceChildren();
  for(const turn of chat){if(turn.role==='user')userMessage(turn.content);else aiMessage(turn.result,turn.changes);}
  if(!chat.length&&draft)aiMessage(draft);
}
$('save-draft').onclick=()=>action(async()=>{saveDraft();return '草稿已保存到此浏览器。';});
$('save-top').onclick=$('save-draft').onclick;
$('restore-draft').onclick=()=>action(async()=>{restoreDraft();return '已恢复保存的草稿。';});
function newPrize(value={}){
  const config=readFormSafely(),pid='REWARD_'+crypto.randomUUID().slice(0,8);
  config.tiers.push({prize_id:pid,stock_total:null,probability:null,
    reward:{type:'coupon',currency:value.currency||details?.currency||'USD',value:value.value??null,min_spend:value.min_spend??null}});
  if(details)details.coupons[pid]={kind:'fixed',name:'',scope:'all',simulated:Boolean(value.currency),
    validity:{mode:'hours',hours:value.hours??null}, ...(value.id?{candidate_id:value.id}:{})};
  provenance.rewards='specified';manual.add('rewards');fill(config);
}
$('add-prize').onclick=()=>newPrize();
function chooseCandidate(entry,index,enabled=true){
  const config=readForm();
  if(index==null){if(enabled)newPrize(entry);return;}
  const tier=config.tiers[index];
  if(!enabled){
    config.tiers.splice(index,1);delete details.coupons[tier.prize_id];
  }else{
    tier.reward={type:'coupon',currency:entry.currency,value:entry.value,min_spend:entry.min_spend};
    details.coupons[tier.prize_id]={kind:'fixed',name:'',scope:entry.scope||'all',simulated:true,
      validity:{mode:'hours',hours:entry.hours},candidate_id:entry.id};
  }
  for(const key of ['coupons','rewards']){provenance[key]='specified';manual.add(key);}
  fill(config);saveDraft(config);
}
$('apply-stock-template').onclick=()=>{
  const cfg=readFormSafely();
  cfg.tiers.forEach((tier,index)=>{
    if(details?.coupons[tier.prize_id]?.simulated){
      tier.stock_total??=index===0?30:15;
      tier.probability??=.3/cfg.tiers.length;
    }
  });
  provenance.rewards='specified';fill(cfg);saveDraft();
};
function changeGame(name){
  const previous=working.gameplay;
  const cfg=readFormSafely();if(cfg.gameplay!==name)patchGameplay(cfg,name,previous);
  provenance.gameplay='specified';manual.add('gameplay');fill(cfg);
}
function applyComposer(result,before,prior){
  marketPreviewVersion++;
  const changes=result.config&&before && result.config.activity_id===before.activity_id?
    [...diff(before,result.config),...diff(prior||{},result.details||{},'details')]:[];
  aiMessage(result,changes);
  chat.push({role:'assistant',result,changes});
  if(!result.config)return;
  const chosenMarket=$('target-market').value;
  details=result.details;draft=result;provenance={...result.provenance};
  if(chosenMarket===result.config.region)provenance.market='specified';
  $('target-market').value=result.config.region;
  targetBaseline=false;previewLocale=result.config.default_locale;
  fill(result.config);showPreview(result.config,previewLocale);
  if(result.config.activity_id!==live.activity_id){
    $('version').textContent='当前草稿 · '+title(result.config)+' · '+result.config.region+' · 尚未发布';
    $('workspace-player').hidden=true;
  }
  saveDraft(result.config);
}
async function reviewChanges(before,prior,result){
  const dialog=document.createElement('dialog'), changes=element('div');
  differences([...diff(before,result.config),...diff(prior||{},result.details||{},'details')],changes);
  const fields=changes.querySelector('details');if(fields)fields.open=true;
  const keep=element('button','保留原草稿'),apply=element('button','应用这些修改');
  dialog.append(element('h2','核对本轮修改'),changes,keep,apply);document.body.append(dialog);
  keep.onclick=()=>dialog.close('cancel');apply.onclick=()=>dialog.close('apply');
  const closed=new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
  dialog.showModal();await closed;const accepted=dialog.returnValue==='apply';dialog.remove();return accepted;
}
function changeNode(node){
  if(!node)return;
  if(!details){$('target-market').value=working.region;previewTargetMarket(working.region);return;}
  action(async()=>{
    const cfg=readFormSafely();
    const prior=structuredClone(details);
    const reply=await request('/api/admin/studio/compose',{input_text:'',intent:'node',market:cfg.region,node,
      config:cfg,details,provenance,history:conversation()});
    applyComposer(reply,cfg,prior);
    return '节点、推荐排期、模拟券匹配和文案已同步。';
  });
}
$('edit').onsubmit=e=>{e.preventDefault();action(async()=>{await preview();if(!$('preview-dialog').open)$('preview-dialog').showModal();return '校验通过，可核对预览。';});};
$('apply-json').onclick=()=>action(async()=>{await preview(true);if(!$('preview-dialog').open)$('preview-dialog').showModal();return '完整配置已校验并同步到表单。';});
$('intent').onchange=()=>{$('source-field').hidden=!['reuse','modify'].includes($('intent').value);};
function userMessage(text){
  $('ai-output').querySelector('.chat-welcome')?.remove();
  const line=element('article',undefined,'chat-message user-message');
  line.append(element('strong','运营'),element('p',text));$('ai-output').append(line);
}
function conversation(){return chat.slice(-8).map(turn=>({role:turn.role,
  content:turn.content||turn.result?.summary||turn.result?.questions?.join(' ')||''}));}
$('ai-form').onsubmit=e=>{e.preventDefault();action(async()=>{
  const input=$('prompt').value.trim(),intent=$('intent').value;
  if(!input)throw new Error('请填写需求。');
  userMessage(input);chat.push({role:'user',content:input});
  $('prompt').value='';
  const target=$('target-market').value;
  let config=readForm(),prior=details&&structuredClone(details);
  const source=$('source-activity').value.trim();
  if(['reuse','modify'].includes(intent)&&source&&source!==config.activity_id){
    const previous=await request(query(adminPath,{activity_id:source}));config=previous.config;prior=previous.details;
    if(intent==='modify'){await load(source);userMessage(input);chat.push({role:'user',content:input});}
  }
  const result=await request('/api/admin/studio/compose',{input_text:input,intent,market:(intent==='modify'&&source?config.region:target)||config.region,
    config,details:prior,provenance,manual_fields:[...manual],baseline:targetBaseline,history:conversation()});
  if(result.config && result.review_required && !await reviewChanges(config,prior,result)){
    const kept={status:'answered',summary:'已保留原草稿。'};
    aiMessage(kept);chat.push({role:'assistant',result:kept,changes:[]});return kept.summary;
  }
  applyComposer(result,config,prior);
  if(result.config&&details&&intent!=='ask'){$('intent').value='modify';$('intent').onchange();$('source-activity').value='';}
  $('ai-output').scrollTop=$('ai-output').scrollHeight;
  return intent==='ask'?'检索结果已更新。':'请核对识别结果、来源与待确认字段。';
});};
$('publish').onclick=()=>action(async()=>{
  if(!checked)throw new Error('请先校验草稿。');
  const r=await request(adminPath+'/publish',checked);
  const saved=JSON.parse(localStorage.getItem(draftKey)||'null');
  if(saved?.config.activity_id===r.activity_id)localStorage.removeItem(draftKey);
  await load(r.activity_id);
  $('preview-dialog').close();
  const link=element('a','打开已发布活动');link.href=activityUrl(r.activity_id);$('published-link').replaceChildren(link);
  return '已发布 V'+r.version+'。';
});
$('cancel').onclick=clearRollback;
$('rollback').onclick=()=>action(async()=>{
  if(!rollbackVersion)return;
  const r=await request(adminPath+'/rollback',{activity_id:live.activity_id,version:rollbackVersion,expected_version:live.version});
  await load(live.activity_id);return '回滚成功，当前生效 V'+r.version+'。';
});
for(const id of ['reload','refresh-metrics','rollback','cancel'])$(id).type='button';
const savedToken=sessionStorage.getItem('style-slot.studio-token');
if(savedToken){
  $('token').value=savedToken;
  authorize(savedToken);
  action(async()=>{
    await load(activityParam);
    const saved=JSON.parse(localStorage.getItem(draftKey)||'null');
    if(saved&&(!activityParam||saved.baseActivity===activityParam||saved.config.activity_id===activityParam))restoreDraft();
    return '';
  });
}
