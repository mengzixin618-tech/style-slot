import {$,element,request,query,title,rules,tierRows,windowLabel,rewardName,activityUrl,authorize,activityParam} from './client.js';
import {paintCampaign} from './campaign-view.js';
import {isRtl,localeLabel,t} from './i18n.js';

import {initPool,fillPool,getPool,showMetrics,previewSelection} from './studio-pool.js';

let live, working, checked, rollbackVersion, jsonDirty=false, busy=false, blocked=false;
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
}
function renderMarketInfo(region){
  const box=$('market-info');
  const info=marketsByCode.get(String(region||'').toUpperCase());
  if(!info){box.hidden=true;box.replaceChildren();return;}
  box.hidden=false;
  box.replaceChildren();
  const header=element('div',`市场画像：${info.region}（${info.site_name}）· 币种 ${info.currency} · 默认时区 ${info.default_timezone} · 默认语言 ${info.default_locale}${info.rtl?' · RTL':''}`);
  box.append(header);
  if(Array.isArray(info.events)&&info.events.length){
    const chips=element('div',undefined,'event-chips');
    for(const ev of info.events){
      const label=ev.event_name_zh||ev.name_zh||ev.event_name;
      chips.append(element('span',`${label}（${ev.start_date.slice(5)}~${ev.end_date.slice(5)}）`,'event-chip'));
    }
    box.append(chips);
  }
}
function field(labelText,type,value,step,min,max){
  const label=element('label',labelText), input=element('input');
  Object.assign(input,{type,value,step,min,required:true});if(max!=null)input.max=max;
  label.append(input);return label;
}
function fill(cfg){
  working=structuredClone(cfg);invalidate();jsonDirty=false;fillPool(cfg);
  const locales=Array.isArray(cfg.locales)&&cfg.locales.length?cfg.locales:[cfg.default_locale||'en'];
  const defLoc=cfg.default_locale||locales[0];
  $('title-field').value=title(cfg,defLoc);$('period').value=cfg.limits.reset_period;
  $('limit').value=cfg.limits.per_user_draws;
  $('locales').value=locales.join(', ');
  syncDefaultLocaleSelect(locales,defLoc);
  renderMarketInfo(cfg.region);
  $('prize-inputs').replaceChildren(...cfg.tiers.map((t,i)=>{
    const group=element('fieldset'), legend=element('legend',rewardName(t.reward,'zh'));
    const row=element('div',undefined,'fields');
    row.append(field('概率（%）','number',Number((100*t.probability).toFixed(8)),'any',0,100),field('库存','number',t.stock_total,1,0));
    group.dataset.index=i;group.append(legend,row);return group;
  }));
  $('json').value=encode();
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
  if(name!==title(cfg,prevDefault) || cfg.default_locale!==prevDefault){
    cfg.copy??={};cfg.copy[cfg.default_locale]??={};
    if(name!==title(cfg,cfg.default_locale))cfg.copy[cfg.default_locale].title=name;
  }
  cfg.limits.per_user_draws=$('limit').valueAsNumber;cfg.limits.reset_period=$('period').value;
  for(const group of $('prize-inputs').children){
    const [p,stock]=group.querySelectorAll('input');
    const t=cfg.tiers[Number(group.dataset.index)];t.probability=p.valueAsNumber/100;t.stock_total=stock.valueAsNumber;
  }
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
function differences(changes){
  const box=$('diff');box.replaceChildren();
  if(!changes.length){box.append(element('p','配置与当前版本相同。'));return;}
  const details=element('details');details.open=true;details.append(element('summary','字段变化（'+changes.length+'）'));
  for(const d of changes){
    const line=element('div',undefined,'change');
    line.append(element('code',d.path),element('span',repr(d.before)+' → '+repr(d.after)));details.append(line);
  }
  box.append(details);
}
function showPreview(cfg,previewLocale){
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
  langSelect.onchange=()=>showPreview(cfg,langSelect.value);
  langBar.append(langSelect);
  card.append(langBar);
  const heading=element('h3'), subtitle=element('p'), stage=element('div',undefined,'look draft-stage');
  const cta=element('button',undefined,'primary wide'), remaining=element('b');
  cta.type='button';cta.disabled=true;
  const counter=element('p');
  counter.append(document.createTextNode(t(loc,'remainingPrefix')),remaining,document.createTextNode(t(loc,'remainingSuffix')));
  paintCampaign(cfg,{title:heading,subtitle,stage,cta,remaining,container:card},cfg.limits.per_user_draws,loc);
  card.append(heading,subtitle);
  if(cfg.gameplay==='style_slot'){
    const selection=previewSelection(cfg);
    if(selection.id){
      const model=element('img');
      model.alt='活动商品池中的写实造型';
      model.src='./assets/ai-wardrobe/'+selection.id+'-0.webp';
      stage.append(model);
    }
    card.append(stage,counter,cta);
  }
  card.append(element('small',cfg.region+' · '+cfg.gameplay+' · '+loc+' ('+locales.join('/')+')'),
    element('p',rules(cfg,loc)),element('small',windowLabel(cfg,loc)));
  const pool=element('div');tierRows(pool,cfg.tiers,loc);card.append(pool);box.append(card);
  if(cfg.gameplay_rules?.product_pool){const p=cfg.gameplay_rules.product_pool;box.append(element('p','本次选品：写实商品 '+p.photo.length+' 件 · 可抽整套 '+previewSelection(cfg).looks+' 套。'));}
  if(cfg.assumptions?.length){
    const list=element('ul');for(const a of cfg.assumptions)list.append(element('li',a.path+' · '+repr(a.value)+' · '+a.reason));
    box.append(element('h3','系统补全项'),list);
  }
}
function aiMessage(result){
  const box=$('ai-output');box.replaceChildren();
  if(result.summary)box.append(element('p',result.summary));
  if(Array.isArray(result.recommended_events)&&result.recommended_events.length){
    const evText=result.recommended_events.map(e=>`${e.event_name_zh||e.name_zh||e.event_name} (${e.start_date}~${e.end_date})`).join(' / ');
    box.append(element('p','站点商业营销参考节点：'+evText,'muted'));
  }
  for(const issue of result.issues||[])box.append(element('p',(issue.path?issue.path+' · ':'')+issue.message));
  for(const q of result.questions||[])box.append(element('p',q));
}
async function preview(fromJson=false){
  invalidate();
  if(blocked)throw new Error('请补充或修正运营需求后重新生成。');
  let cfg=fromJson||jsonDirty?JSON.parse($('json').value):readForm();
  const validated=await request(adminPath+'/validate',{config:cfg});cfg=validated.config;
  fill(cfg);
  const fresh=cfg.activity_id!==live.activity_id;
  const changes=diff(live.config,cfg);
  showPreview(cfg);differences(changes);
  if(!changes.length)return;
  checked={config:structuredClone(cfg),expected_version:fresh?0:live.version,in_progress:!fresh};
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
  live=activity;blocked=false;clearRollback();
  $('workspace').hidden=false;
  $('auth').classList.remove('expanded');$('switch-activity').setAttribute('aria-expanded','false');
  $('activity-id').value=live.activity_id;playerLinks(live.activity_id);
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
      const b=element('button','选择回滚','secondary');b.onclick=()=>{
        rollbackVersion=v.version;$('rollback-box').hidden=false;
        $('rollback-text').textContent='将 V'+live.version+' 的配置恢复为 V'+v.version+'，参与和发奖记录保留。';
      };row.append(b);
    }
    $('history').append(row);
  }
  fill(live.config);$('ai-output').replaceChildren();
}
async function action(fn){
  if(busy)return;
  const trigger=document.activeElement, source=trigger?.closest('form');
  let focusTarget;
  busy=true;$('workspace').inert=true;$('auth').inert=true;note('处理中…');
  try{
    const message=await fn();note(message||'');
    if((source?.id==='edit'||source?.id==='ai-form') && $('preview').querySelector('.mini-game'))focusTarget=$('preview-heading');
    else if(source?.id==='ai-form')focusTarget=$('ai-output').hasChildNodes()?$('ai-output'):$('ops-status');
    else if(['publish','rollback'].includes(trigger?.id)||source?.id==='auth')focusTarget=$('ops-status');
  }
  catch(e){
    if(e.status===401){$('workspace').hidden=true;authorize('');$('connection').textContent='正式活动 · 需要管理令牌';playerLinks(activityParam);}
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
  await load($('activity-id').value.trim());return '已连接，可编辑当前活动或生成新活动。';
});};
$('refresh-metrics').onclick=()=>action(async()=>{showMetrics(await request(query(adminPath+'/products/report',{activity_id:live.activity_id})));return '商品数据已刷新。';});
$('reload').onclick=()=>action(async()=>{await load(live.activity_id);return '已重新载入线上配置。';});
$('edit').oninput=e=>{
  blocked=false;
  invalidate();clearRollback();
  if(e.target===$('locales')){
    syncDefaultLocaleSelect(parseLocalesInput($('locales').value),$('default-locale').value);
  }
  if(e.target===$('json'))jsonDirty=true;
  else{
    if(jsonDirty){note('表单已更新，JSON 已同步为表单内容。');jsonDirty=false;}
    $('json').value=JSON.stringify(readFormSafely(),null,2);
  }
};
function readFormSafely(){try{return readForm();}catch{return working;}}
$('edit').onsubmit=e=>{e.preventDefault();action(async()=>{await preview();return '校验通过，可核对预览。';});};
$('apply-json').onclick=()=>action(async()=>{await preview(true);return '完整配置已校验并同步到表单。';});
$('prompt').oninput=$('intent').onchange=()=>{invalidate();$('ai-output').replaceChildren();};
$('ai-form').onsubmit=e=>{e.preventDefault();action(async()=>{
  invalidate();clearRollback();blocked=true;$('ai-output').replaceChildren();
  const input=$('prompt').value.trim(),intent=$('intent').value;
  if(!input)throw new Error('请填写需求。');
  const method=intent==='generate'?'generate':'modify';
  const body={input_text:input};
  if(method==='modify'){body.base_config=live.config;body.in_progress=intent==='modify';}
  const r=await request('/api/admin/ai/'+method,body);aiMessage(r);
  if(r.status==='clarification_required')return 'AI 需要更多信息，请在原需求中补充答案并重新生成。';
  if(!['generated','modified','reused'].includes(r.status)||!r.config)return '草稿已拦截，请根据原因调整需求。';
  if(intent!=='modify' && r.config.activity_id===live.activity_id)throw new Error('新活动需要独立编号，请调整需求后重试。');
  blocked=false;fill(r.config);await preview();return 'AI 草稿已校验，请查看补全项与变更。';
});};
$('publish').onclick=()=>action(async()=>{
  if(!checked)throw new Error('请先校验草稿。');
  const r=await request(adminPath+'/publish',checked);
  await load(r.activity_id);
  const link=element('a','打开已发布活动');link.href=activityUrl(r.activity_id);$('published-link').replaceChildren(link);
  return '已发布 V'+r.version+'。';
});
$('cancel').onclick=clearRollback;
$('rollback').onclick=()=>action(async()=>{
  if(!rollbackVersion)return;
  const r=await request(adminPath+'/rollback',{activity_id:live.activity_id,version:rollbackVersion,expected_version:live.version});
  await load(live.activity_id);return '回滚成功，当前生效 V'+r.version+'。';
});
