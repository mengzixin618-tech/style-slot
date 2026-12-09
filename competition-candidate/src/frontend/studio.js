import {$,element,request,query,title,rules,activityUrl,authorize,activityParam} from './client.js';
import {paintCampaign} from './campaign-view.js';
import {displayBrand,isRtl,loadPlayerLanguage,localeLabel,t} from './i18n.js';

import {chapterClips, createGuide, guideAssetPrefix, guideVersion, recordingLanguage} from './onboarding.js';
import {initPool,fillPool,getPool,previewSelection} from './studio-pool.js?v=campaign-audit';
import {paintOffers} from './coupon-view.js';
import {fittingText,localizedProduct} from './fitting-language.js';
import {fillMarketOverview,marketDetail,marketOptionLabel,nodeTime,sourceList} from './studio-market.js?v=studio-practice';
import {renderCampaignFields,readCampaignFields,renderPrizes,readPrizes,renderCopy,readCopy,
  draftSummary,renderCandidates,status} from './studio-fields.js?v=invite-three';
import {applySimulatedPrizeDefaults,createDiscountPrizePool,describePrizeChanges,estimatePrizePool,hasDiscountPrizePool,
  inspectPrizeConfig,readDiscountPoolRequest,readPrizeStockAdjustment} from './prize-config.js';

let live, working, checked, rollbackVersion, jsonDirty=false, busy=false;
let details=null,draft=null,provenance={},marketResearch=new Map(),liveStats={};
let previewCatalog, marketPreviewVersion=0, chat=[], previewLocale, targetBaseline=false;
const draftKey='style-slot.operations-draft.v1';
const returnKey='style-slot.studio-player-return';
const marketDrafts=new Map();
const groupNames={operation:'操作方式',audience:'市场与人群',node:'活动节点',time:'活动时间',language:'语言',
  limits:'参与限制',special:'分享与好友助力',rewards:'奖池与奖励',coupons:'券匹配与有效期',copy:'活动文案',
  theme:'视觉主题',products:'穿搭商品池',publish:'发布与版本'};
const initialMarket=new URLSearchParams(location.search).get('market')?.toUpperCase();
const manual=new Set();
const opsNumber=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:4}).format;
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
const previewDialog=$('preview-dialog'),previewFrame=$('preview-frame');
const previewDevices={desktop:{width:1280,height:820},mobile:{width:390,height:844}};
let previewDevice=matchMedia('(max-width:760px)').matches?'mobile':'desktop';
function sizePreviewFrame(){
  if(!previewDialog.open||!previewFrame)return;
  const viewport=$('preview-viewport'),shell=$('preview-frame-shell');
  const {width,height}=previewDevices[previewDevice];
  const style=getComputedStyle(viewport);
  const available=viewport.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  const scale=Math.min(1,Math.max(1,available)/width);
  shell.dataset.device=previewDevice;
  shell.style.width=width*scale+'px';
  shell.style.height=height*scale+'px';
  previewFrame.style.width=width+'px';
  previewFrame.style.height=height+'px';
  previewFrame.style.transform='scale('+scale+')';
}
function loadPreviewFrame(refresh=false){
  if(!previewFrame||!previewDialog.open)return;
  const url=new URL($('full-preview').href);
  url.searchParams.set('embed_preview','1');
  if(refresh||previewFrame.src!==url.href)previewFrame.src=url.href;
}
function choosePreviewDevice(device){
  previewDevice=device;
  for(const key of Object.keys(previewDevices))$('preview-device-'+key)?.setAttribute('aria-pressed',String(key===device));
  sizePreviewFrame();
}
for(const key of Object.keys(previewDevices)){
  const button=$('preview-device-'+key);
  if(button)button.onclick=()=>choosePreviewDevice(key);
}
choosePreviewDevice(previewDevice);
if(previewFrame)new ResizeObserver(sizePreviewFrame).observe($('preview-viewport'));
previewDialog.addEventListener('close',()=>{if(!previewDialog.open)previewFrame?.removeAttribute('src');});
function openPreviewDialog(){
  if(!previewDialog.open)previewDialog.showModal();
  sizePreviewFrame();
  loadPreviewFrame();
}
$('close-preview').onclick=()=>previewDialog.close();
$('open-preview').onclick=()=>{
  showPreview(readFormSafely(),previewLocale);
  $('preview-validation').textContent=checked?'已校验，可确认发布。':'当前为草稿预览。发布前需在「发布与版本」完成校验。';
  openPreviewDialog();
};
let marketsByCode=new Map();
function siteCurrency(config,terms=details){
  if(config.gameplay_rules?.prize_system==='v1.1')return terms?.currency||config.tiers?.[0]?.reward?.currency;
  return marketsByCode.get(config.region)?.currency||marketResearch.get(config.region)?.currency||terms?.currency;
}
function matchesMarket(region,name){
  const code=name.toUpperCase();
  const site=marketResearch.get(region)?.site_name||marketsByCode.get(region)?.site_name;
  return code===region||(code==='UK'&&region==='GB')||(code==='KSA'&&region==='SA')||Boolean(site?.startsWith(name));
}
function mentionedMarkets(text){
  const profiles=new Map([...marketsByCode,...marketResearch]);
  const matches=new Set();
  const names=[...profiles.values()].map(profile=>[profile.region,profile.site_name?.replace(/站$/,'')])
    .filter(([,name])=>name).sort((a,b)=>b[1].length-a[1].length);
  for(const [region,name] of names){
    if(text.includes(name)){matches.add(region);text=text.replaceAll(name,' ');}
  }
  for(const code of text.match(/\b[A-Z]{2,4}\b/g)||[]){
    if(profiles.has(code))matches.add(code);
  }
  return matches;
}
function inspectPrizes(config,terms){
  return inspectPrizeConfig(config,terms,{marketCurrency:siteCurrency(config,terms),liveConfig:live?.config,
    issuedByPrize:new Map((liveStats.tiers||[]).map(row=>[row.prize_id,row.issued]))});
}
const adminPath='/api/admin/activities';
// A tab kept open across an update may still contain the previous preview dialog.
if(!$('full-preview')){
  const paragraph=element('p'),link=element('a','打开当前草稿的完整试衣间 ↗');
  link.id='full-preview';link.target='_blank';link.rel='noopener';paragraph.append(link);
  (document.querySelector('.preview-toolbar-actions')||$('preview').parentElement).append(paragraph);
}
$('activity-id').value=activityParam;
function playerLinks(id){
  $('game-link').textContent='正式玩家页 ↗';
  $('game-link').href=id?activityUrl(id):'./index.html';
  const photo=new URL('./ai-fitting.html?live=1',location.href);
  if(id)photo.searchParams.set('activity_id',id);
  if($('look-link'))$('look-link').href=photo.href;
}
function draftPlayerUrl(cfg,locale,terms,embedded=false){
  const link=new URL('./ai-fitting.html',location.href);
  link.searchParams.set('studio_preview',cfg.activity_id);
  if(live)link.searchParams.set('source_activity',live.activity_id);
  link.searchParams.set('market',cfg.region);
  link.searchParams.set('lang',locale);
  // Only player-facing fields travel to the local preview. Keep one snapshot per market.
  const {activity_id,region,gameplay,default_locale,locales,time_window,tiers,copy,limits,gameplay_rules,no_prize}=cfg;
  if(embedded)link.searchParams.set('embed_preview','1');
  const storage=embedded?sessionStorage:localStorage;
  storage.setItem((embedded?'style-slot.player-embed.':'style-slot.player-preview.')+region,JSON.stringify({
    config:{activity_id,region,gameplay,default_locale,locales,time_window,tiers,copy,limits,gameplay_rules,no_prize},
    coupons:terms?.coupons||{},
    details:{visual:terms?.visual,currency:terms?.currency,event_id:terms?.event_id},
  }));
  return link.href;
}
playerLinks(activityParam);
for(const id of ['workspace-player','game-link','look-link','full-preview']){
  $(id)?.addEventListener('click',event=>{
    if(!live||!working)return;
    if(busy||$('workspace-player').inert){event.preventDefault();return;}
    try{
      const config=readForm();
      const saved={...snapshotDraft(config),baseVersion:live.version,intent:$('intent').value,source:$('source-activity').value,
        otherMarkets:[...marketDrafts].filter(([region])=>region!==config.region)};
      const link=event.currentTarget;
      const target=new URL(link.href);
      if(target.searchParams.has('studio_preview'))link.href=draftPlayerUrl(config,target.searchParams.get('lang')||config.default_locale,details);
      sessionStorage.setItem(returnKey,JSON.stringify(saved));
      history.replaceState({previewId:config.activity_id,region:config.region,baseActivity:live.activity_id},'');
    }catch(error){
      event.preventDefault();note('暂时无法打开玩家页。'+error.message,true);
    }
  });
}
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
  ++previewRender;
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
function requireOutfitActivity(config){
  if(config?.gameplay!=='style_slot')throw new Error('运营台仅支持穿搭开袋，请选择穿搭活动。');
}
function showActivityContext(config){
  const published=config.activity_id===live.activity_id;
  const select=$('workspace-activity');
  select.querySelector('[data-draft]')?.remove();
  if(!published){
    const option=new Option(config.region+' · 当前草稿（尚未发布）','');
    option.disabled=true;option.dataset.draft='';select.prepend(option);
  }
  select.value=published?live.activity_id:'';
  $('connection').textContent=[config.region,config.activity_id,config.default_locale].join(' · ');
  $('version').textContent=published?'当前生效 V'+live.version+' · '+title(live.config):
    '当前草稿 · '+title(config)+' · '+config.region+' · 尚未发布';
  $('history-section').hidden=!published;
  const livePlayer=$('published-player');
  livePlayer.href=activityUrl(live.activity_id);
  livePlayer.textContent='打开已连接的正式活动 · '+live.config.region+' ↗';
  livePlayer.hidden=published;
  const target=published?new URL(activityUrl(config.activity_id)):new URL(draftPlayerUrl(config,config.default_locale,details));
  if(published)target.searchParams.set('from','studio');
  for(const id of ['workspace-player','game-link','look-link']){
    const link=$(id);
    if(link){link.href=target.href;link.hidden=false;}
  }
  $('game-link').textContent=published?'正式玩家页 ↗':'草稿预览 ↗';
  const site=marketResearch.get(config.region)?.site_name||marketsByCode.get(config.region)?.site_name||config.region;
  const siteName=site.replace(/站$/,'')+'站';
  $('workspace-player').textContent=published?'进入'+siteName+'正式活动':'预览'+siteName+'草稿';
}
function fill(cfg){
  if(working?.region!==cfg.region){$('discount-anchor').value='';$('discount-hours').value='';}
  working=structuredClone(cfg);invalidate();jsonDirty=false;fillPool(cfg);
  $('target-market').value=cfg.region;showActivityContext(cfg);
  const locales=Array.isArray(cfg.locales)&&cfg.locales.length?cfg.locales:[cfg.default_locale||'en'];
  const defLoc=cfg.default_locale||locales[0];
  $('title-field').value=title(cfg,defLoc);$('period').value=cfg.limits.reset_period;
  $('limit').value=cfg.limits.per_user_draws;
  $('guide-enabled').checked=cfg.gameplay_rules?.onboarding===guideVersion;
  $('show-campaign-title').checked=cfg.gameplay_rules?.show_campaign_title===true;
  $('locales').value=locales.join(', ');
  const choices=new Set([...(marketResearch.get(cfg.region)?.locales||[]),...locales]);
  $('supported-languages').replaceChildren(...[...choices].map(code=>new Option(localeLabel(code),code,false,locales.includes(code))));
  syncDefaultLocaleSelect(locales,defLoc);
  renderMarketInfo(cfg.region);
  renderCampaignFields(cfg,details,marketResearch.get(cfg.region),draft,changeNode);
  $('discount-currency').textContent=siteCurrency(cfg)||'币种待确认';
  renderPrizes(cfg,details,siteCurrency(cfg),index=>action(async()=>{
    const next=readForm();
    const [removed]=next.tiers.splice(index,1);
    if(details?.coupons?.[removed.prize_id]){delete details.coupons[removed.prize_id];markManual('coupons');}
    markManual('rewards');fill(next);
  }));
  renderCopy(cfg);
  renderCandidates(details?draft?.candidates||[]:null,defLoc,(...args)=>action(async()=>{chooseCandidate(...args);}),cfg,details);
  $('apply-stock-template').hidden=!details||cfg.gameplay_rules?.prize_system==='v1.1';
  $('json').value=encode();
  $('rule-summary').textContent=rules(cfg,'zh');
  updateDraftPreview();
}
function readForm(defaultLocale=$('default-locale').value){
  const cfg=structuredClone(working);
  if($('guide-enabled').checked){
    cfg.gameplay_rules??={};
    cfg.gameplay_rules.onboarding=guideVersion;
  }else if(cfg.gameplay_rules)delete cfg.gameplay_rules.onboarding;
  if($('show-campaign-title').checked){
    cfg.gameplay_rules??={};
    cfg.gameplay_rules.show_campaign_title=true;
  }else if(cfg.gameplay_rules)delete cfg.gameplay_rules.show_campaign_title;
  const pool=getPool();
  if(pool){cfg.gameplay_rules??={};cfg.gameplay_rules.product_pool=pool;}
  else if(cfg.gameplay_rules)delete cfg.gameplay_rules.product_pool;
  const locales=parseLocalesInput($('locales').value);
  if(!locales.length)throw new Error('请至少填写一个支持语言代码（如 en 或 fr, en）。');
  const prevDefault=cfg.default_locale;
  cfg.locales=locales;
  cfg.default_locale=locales.includes(defaultLocale)?defaultLocale:locales[0];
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
let previewRender=0, studioGuide, coverageRender=0, coverageLocales=[];
const guideDevice=matchMedia('(max-width: 760px)');
const playbackFailures=new Map(), coverageChecks=new Map();
function showGuideCoverage(locales){
  coverageLocales=locales;
  const request=++coverageRender;
  const device=guideDevice.matches?'mobile':'desktop';
  $('guide-coverage').textContent=locales.map(code=>localeLabel(code)+' · 检查录屏').join(' ／ ');
  Promise.all(locales.map(async code=>{
    const key=device+'-'+recordingLanguage(code);
    if(!coverageChecks.has(key)){
      coverageChecks.set(key,Promise.all(chapterClips.map(async clips=>{
        const assets=await Promise.all(clips.flatMap(clip=>['.mp4','.webp'].map(ext=>
          fetch(guideAssetPrefix(code,device,clip)+ext,{method:'HEAD'}).then(response=>response.ok,()=>false))));
        return assets.every(Boolean);
      })));
    }
    const checks=await coverageChecks.get(key), failures=playbackFailures.get(key);
    const missing=checks.flatMap((available,index)=>!available||failures?.has(index+1)?[index+1]:[]);
    const status=missing.length?'第 '+missing.join('、')+' 步使用图文补充':'五步录屏';
    return localeLabel(code)+' · '+status;
  })).then(results=>{
    if(request===coverageRender)$('guide-coverage').textContent=results.join(' ／ ');
  });
}
guideDevice.addEventListener('change',()=>showGuideCoverage(coverageLocales));
function guidePreviewSettings(config,locale,terms){
  const tiers=(config.tiers||[]).map(tier=>({...tier,terms:terms?.coupons?.[tier.prize_id]}));
  return {locale,locales:config.locales,pool:{config,tiers},preview:true};
}
$('guide-preview').onclick=()=>action(async()=>{
  const cfg=readFormSafely();
  const locale=$('config-preview-locale').value || cfg.default_locale;
  await loadPlayerLanguage(locale);
  studioGuide??=createGuide({onMediaStatus:(code,step,ready,device)=>{
    const key=device+'-'+recordingLanguage(code);
    const steps=playbackFailures.get(key)||new Set();
    if(ready)steps.delete(step+1);else steps.add(step+1);
    playbackFailures.set(key,steps);
    showGuideCoverage(coverageLocales);
  },onLocale:async code=>{
    try{
      await loadPlayerLanguage(code);
      previewLocale=code;
      $('config-preview-locale').value=code;
      const current=readFormSafely();
      showPreview(current,code,details);
      studioGuide.update(guidePreviewSettings(current,code,details));
    }catch(error){note(error.message,true);}
  }});
  studioGuide.open(guidePreviewSettings(cfg,locale,details));
});
function showPreview(cfg,selectedLocale,terms=details){
  const render=++previewRender;
  const locales=Array.isArray(cfg.locales)&&cfg.locales.length?cfg.locales:[cfg.default_locale||'en'];
  const loc=selectedLocale && locales.includes(selectedLocale)?selectedLocale:(cfg.default_locale||locales[0]);
  const selector=$('preview-lang');
  if(selector&&!$('preview').contains(selector))setPreviewLanguages(selector,cfg,loc,locales,terms);
  showGuideCoverage(locales);
  const draftHref=draftPlayerUrl(cfg,loc,terms);
  $('full-preview').href=draftHref;
  const key='style-slot.player-embed.'+cfg.region;
  const previous=sessionStorage.getItem(key);
  draftPlayerUrl(cfg,loc,terms,true);
  loadPreviewFrame(previous!==sessionStorage.getItem(key));
  if(live && cfg.activity_id!==live.activity_id){
    for(const id of ['workspace-player','game-link','look-link']){
      const link=$(id);if(link)link.href=draftHref;
    }
  }
  loadPlayerLanguage(loc).then(()=>{
    if(render!==previewRender)return;
    paintDraftPreview(cfg,loc,locales,terms);
    studioGuide?.update(guidePreviewSettings(cfg,loc,terms));
  }).catch(error=>{if(render===previewRender)note(error.message,true);});
}
function setPreviewLanguages(control,cfg,loc,locales,terms){
  control.replaceChildren(...locales.map(code=>new Option(localeLabel(code),code)));
  control.value=loc;
  control.onchange=()=>{previewLocale=control.value;$('config-preview-locale').value=previewLocale;showPreview(cfg,previewLocale,terms);};
}
function paintDraftPreview(cfg,loc,locales,terms){
  const box=$('preview'),marketNote=box.querySelector('[data-market-note]');
  box.replaceChildren();
  if(marketNote?.dataset.marketNote===cfg.region)box.append(marketNote);
  const card=element('article',undefined,'mini-game');
  card.lang=loc;
  if(!$('preview-lang')){
    const langSelect=element('select');
    langSelect.id='preview-lang';
    langSelect.setAttribute('aria-label','预览语言');
    setPreviewLanguages(langSelect,cfg,loc,locales,terms);
    card.append(langSelect);
  }
  const heading=element('h3'), subtitle=element('p'), stage=element('div');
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
  card.append(element('small',cfg.region+' · 穿搭开袋 · '+loc+' ('+locales.join('/')+')'),element('p',rules(cfg,loc)));
  const pool=element('div');pool.id='preview-prizes';
  paintOffers(pool,cfg,cfg.tiers.map(tier=>({...tier,terms:terms?.coupons?.[tier.prize_id]})),loc,Date.now(),{preview:true});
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
  const answered=result.status==='answered';
  const reply=answered?(result.model_summary||result.summary):result.summary;
  if(reply)box.append(element('p',reply));
  if(!answered&&result.model_summary)box.append(element('p',result.model_summary,'model-suggestion'));
  if(answered&&result.schedule){
    const apply=element('button','采用建议排期');
    const activityId=working?.activity_id;
    apply.type='button';
    apply.onclick=()=>action(async()=>{
      if(working.activity_id!==activityId||result.market&&working.region!==result.market)
        throw new Error('请在对应活动的草稿中采用此排期。');
      const fields=$('edit');
      const field=name=>fields.querySelector('[name="'+name+'"]');
      field('start').value=result.schedule.start;
      field('end').value=result.schedule.end;
      if(result.timezone)field('timezone').value=result.timezone;
      if(result.node_date){
        details??={};
        field('node-date').value=result.node_date;
        if([...field('event-id').options].some(option=>option.value===result.requested_node)){
          if(field('event-id').value!==result.requested_node)field('node-confirmed').checked=false;
          field('event-id').value=result.requested_node;
        }
        markManual('node');
      }
      field('start').dispatchEvent(new Event('input',{bubbles:true}));
      const config=readForm();
      draft={...draft,schedule:result.schedule};
      renderCampaignFields(config,details,marketResearch.get(config.region),draft,changeNode);
      saveDraft(config);
      return '已采用建议排期。';
    });
    box.append(apply);
  }
  for(const q of result.questions||[])box.append(element('p',q,'assistant-note'));
  if(result.config){
    const list=element('details',undefined,'suggestion-list');list.open=true;
    list.append(element('summary','逐项建议 · 点击定位配置'));
    const cards=element('div',undefined,'suggestion-grid');
    for(const [key,name] of Object.entries(groupNames)){
      const button=element('button',name);button.type='button';button.dataset.locate=key;button.onclick=()=>openGroup(key);
      const recommendation=result.suggestions?.find(item=>item.group===key);
      button.append(element('small',recommendation?.value||status[result.provenance?.[key]||'default']));
      if(recommendation)button.title=displayBrand([recommendation.reason,recommendation.source,recommendation.state].join(' · '));
      cards.append(button);
    }
    list.append(cards);box.append(list);
    const reasons=element('details');reasons.append(element('summary','建议理由、出处与待确认项'));
    for(const item of result.suggestions||[]){
      if(groupNames[item.group])reasons.append(element('p',groupNames[item.group]+' · '+[item.value,item.reason,item.source,item.state].join(' · ')));
    }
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
  requireOutfitActivity(cfg);
  const prizeCheck=inspectPrizes(cfg,details);
  if(prizeCheck.issues.length){
    if(!fromJson&&!jsonDirty){updateDraftPreview(cfg);$('group-rewards').open=true;}
    throw new Error(prizeCheck.issues[0].message);
  }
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
  ++marketPreviewVersion;setMarketLoading(false);
  const activities=await request(query(adminPath+'/list',{gameplay:'style_slot'})).then(x=>x.activities);
  let activity=await request(query(adminPath,{activity_id:id}));
  if(!id&&activity.config.gameplay!=='style_slot'&&activities.length){
    activity=await request(query(adminPath,{activity_id:activities[0].id}));
  }
  requireOutfitActivity(activity.config);
  const scope={activity_id:activity.activity_id};
  const [stats,catalogData]=await Promise.all([request(query(adminPath+'/stats',scope)),request('/api/admin/products')]);
  initPool(catalogData);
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
  marketDrafts.clear();
  live=activity;liveStats=stats;details=Object.keys(live.details||{}).length?live.details:null;draft=null;provenance={};clearRollback();
  targetBaseline=false;manual.clear();chat=[];previewLocale=undefined;
  $('workspace').hidden=false;
  $('auth').classList.remove('expanded');$('switch-activity').setAttribute('aria-expanded','false');
  $('activity-id').value=live.activity_id;playerLinks(live.activity_id);
  $('workspace-player').href=activityUrl(live.activity_id);$('workspace-player').hidden=false;
  const options=activities.map(row=>new Option(row.region+' · '+row.id+' · V'+row.version,row.id));
  $('workspace-activity').replaceChildren(...(options.length?options:[new Option(live.activity_id,live.activity_id)]));
  $('workspace-activity').value=live.activity_id;
  $('activity-list').replaceChildren(...options.map(option=>option.cloneNode(true)));
  model(await request('/api/admin/studio/status').catch(()=>({status:'unknown',label:'等待助手状态'})));
  if(details){
    const lookup=await request('/api/admin/studio/compose',{intent:'modify',market:live.config.region,
      input_text:'',config:live.config,details}).catch(()=>null);
    if(lookup?.candidates)draft={candidates:lookup.candidates,recommendations:lookup.recommendations};
  }
  $('published-link').replaceChildren();
  $('stat-draws').textContent=stats.total_draws.toLocaleString('zh-CN');
  $('stat-users').textContent=stats.unique_users.toLocaleString('zh-CN');
  $('stat-issued').textContent=stats.tiers.reduce((n,t)=>n+t.issued,0).toLocaleString('zh-CN');
  $('history').replaceChildren();
  for(const v of live.versions){
    const row=element('div',undefined,'history-row');
    const action=v.source==='rollback'?'回滚至 V'+v.restored_from:v.source==='publish'?'发布':'';
    const approver=v.approver==='admin'?'管理员令牌确认':'';
    row.append(element('span',['V'+v.version,new Date(v.created).toLocaleString('zh-CN'),action,approver].filter(Boolean).join(' · ')));
    if(v.version===live.version)row.append(element('small','生效中'));
    else{
      const b=element('button','选择回滚','secondary');b.type='button';b.onclick=()=>{
        rollbackVersion=v.version;$('rollback-box').hidden=false;
        $('rollback-text').textContent='将 V'+live.version+' 的配置恢复为 V'+v.version+'，参与和发奖记录保留。';
      };row.append(b);
    }
    if(v.changes?.length){
      const changes=element('div',undefined,'history-changes');
      differences(v.changes,changes);
      row.append(changes);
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
  const resumed=resumePlayerDraft();
  if(resumed)return resumed;
  if(initialMarket&&marketResearch.has(initialMarket)&&initialMarket!==live.config.region){
    $('target-market').value=initialMarket;await previewTargetMarket(initialMarket);
  }
  return '已连接，可编辑当前活动或生成新活动。';
});};
$('workspace-activity').onchange=event=>action(async()=>{
  await load(event.target.value);$('intent').value='modify';$('intent').onchange();
  return '已打开所选活动。';
});
$('reload').onclick=()=>action(async()=>{await load(live.activity_id);return '已重新载入线上配置。';});
$('edit').oninput=e=>{
  if(e.target===$('config-preview-locale')){
    previewLocale=e.target.value;showPreview(readFormSafely(),previewLocale);return;
  }
  if(e.target.closest('#candidate-details,#knowledge-form,#market-section')||
      ['intent','source-activity','discount-anchor','discount-hours'].includes(e.target.id))return;
  invalidate();clearRollback();
  if(e.target===$('supported-languages')){
    const locales=[...e.target.selectedOptions].map(option=>option.value);
    if(!locales.length){e.target.options[0].selected=true;locales.push(e.target.options[0].value);}
    const previous=readFormSafely();$('locales').value=locales.join(', ');
    previous.locales=locales;
    previous.default_locale=locales.includes(previous.default_locale)?previous.default_locale:locales[0];
    markManual('language');fill(previous);return;
  }
  if(e.target===$('default-locale')){
    const snapshot=readFormSafely(working.default_locale);
    snapshot.default_locale=e.target.value;
    if(snapshot.theme&&typeof snapshot.theme==='object')snapshot.theme.rtl=isRtl(snapshot.default_locale);
    previewLocale=snapshot.default_locale;
    markManual('language');fill(snapshot);return;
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
    markManual(topic);
    if(name==='reward-type')markManual('coupons');
    $('json').value=JSON.stringify(selected,null,2);$('rule-summary').textContent=rules(selected,'zh');
    updateDraftPreview(selected,e.target.id==='default-locale'?selected.default_locale:null);
  }
};
function readFormSafely(defaultLocale){try{return readForm(defaultLocale);}catch{return structuredClone(working);}}
function markManual(...groups){
  for(const key of groups){manual.add(key);provenance[key]='specified';}
}
function updateMarketSetup(config){
  const panel=$('market-setup');
  panel.hidden=true;
  if(config.gameplay_rules?.prize_system!=='v1.1')return;
  const names=['主件','金券','银券','免邮券','积分'];
  const missing=[];
  for(const [i,tier] of config.tiers.entries()){
    const {reward}=tier;
    const row='#prize-inputs tr[data-index="'+i+'"]';
    if(['product','coupon'].includes(reward.type)&&!(reward.value>0))
      missing.push([names[i]+(i===0?'到手价':'面额'),row+' [name=prize-amount]']);
    if(reward.type==='coupon'&&!(reward.min_spend>reward.value))
      missing.push([names[i]+'最低消费','#selected-coupons [data-index="'+i+'"] [name=min-spend]']);
    if(!Number.isSafeInteger(tier.stock_total)||tier.stock_total<0)
      missing.push([names[i]+'库存',row+' [name=stock]']);
  }
  if(!missing.length&&!draft?.questions?.some(q=>q.includes('主件到手价')))return;
  panel.hidden=false;
  $('market-setup-title').textContent=config.region+' 站奖池 · '+siteCurrency(config);
  $('market-setup-status').textContent=missing.length?'请填写本站确认的价格和库存。待补 '+missing.length+' 项：'+missing.map(([label])=>label).join('、')+'。':'本站价格和库存已填齐，可核对活动时间与节点，然后校验草稿。';
  const next=$('market-setup-next');
  next.textContent=missing.length?'填写'+missing[0][0]:'核对活动时间';
  next.onclick=()=>{
    if(!missing.length){openGroup('time');return;}
    const input=document.querySelector(missing[0][1]);
    input.closest('details.config-group').open=true;
    input.focus();input.scrollIntoView({block:'center'});
  };
}
function updateDraftPreview(config=working,locale=null){
  updateMarketSetup(config);
  draftSummary(config,details,provenance,config.activity_id===live?.activity_id?liveStats:{},inspectPrizes(config,details));
  const packPool=config.gameplay_rules?.prize_system==='v1.1';
  const draws=draft?.estimateDraws??(packPool?20000:1000);
  const estimate=estimatePrizePool(config,draws);
  const amount=Object.entries(estimate.expectedFaceValue).map(([currency,value])=>currency+' '+opsNumber(value));
  $('prize-estimate').textContent=estimate.complete?
    ['每 '+opsNumber(draws)+' 次抽奖预计中奖 '+opsNumber(estimate.expectedWins)+' 次',
      amount.length?'预计券面额 '+amount.join(' / '):'', '按配置概率估算'].filter(Boolean).join(' · '):'';
  if(packPool){
    const coupons=config.tiers.filter(t=>t.reward.type==='coupon'&&!config.gameplay_rules.disabled_prizes?.includes(t.prize_id));
    const ready=coupons.every(t=>Number.isFinite(t.reward.value)&&Number.isFinite(t.probability)&&Number.isSafeInteger(t.stock_total));
    const nominal=coupons.reduce((n,t)=>n+Math.min(draws*t.probability,t.stock_total)*t.reward.value,0);
    const exposure=coupons.reduce((n,t)=>n+t.stock_total*t.reward.value,0);
    const stock=config.tiers.map(t=>t.prize_id+' '+opsNumber(t.stock_total)).join(' / ');
    $('prize-estimate').textContent=ready?'按 '+opsNumber(draws)+' 次开包，预计券面额 '+siteCurrency(config)+' '+opsNumber(nominal)+
      '，满库存券面额 '+siteCurrency(config)+' '+opsNumber(exposure)+'。各档库存 '+stock+
      '。实际补贴取决于核销率、商品和配送成本。':'补齐当地价格和库存后可估算成本。';
  }
  if(details||packPool)showPreview(config,locale||previewLocale);
}
function setMarketLoading(loading){
  for(const el of [$('edit'),$('ai-form'),$('ai-output'),$('market-setup'),$('game-link'),$('look-link'),$('workspace-player'),document.querySelector('.workspace-toolbar')]){
    if(el)el.inert=loading;
  }
}
function snapshotDraft(config){
  return {config,details,draft,provenance,chat,manual:[...manual],previewLocale,targetBaseline,
    jsonText:jsonDirty?$('json').value:null,prompt:$('prompt').value,
    discountAnchor:$('discount-anchor').value,discountHours:$('discount-hours').value,baseActivity:live?.activity_id};
}
function displayDraft(saved){
  requireOutfitActivity(saved.config);
  details=saved.details;draft=saved.draft;provenance=saved.provenance||{};
  chat=saved.chat||[];manual.clear();for(const key of saved.manual||[])manual.add(key);
  previewLocale=saved.previewLocale||saved.config.default_locale;targetBaseline=Boolean(saved.targetBaseline);
  fill(saved.config);
  $('prompt').value=saved.prompt||'';
  $('discount-anchor').value=saved.discountAnchor||'';$('discount-hours').value=saved.discountHours||'';
  if(saved.jsonText!=null){$('json').value=saved.jsonText;jsonDirty=true;}
  $('ai-output').replaceChildren();
  for(const turn of chat){if(turn.role==='user')userMessage(turn.content);else aiMessage(turn.result,turn.changes);}
  if(!chat.length&&draft?.config)aiMessage(draft).classList.add('market-suggestion');
  else if(!chat.length)$('ai-output').append(element('p','当前编辑 '+saved.config.region+' 站，可填写活动需求。','chat-welcome'));
}
async function previewTargetMarket(region){
  const version=++marketPreviewVersion;
  if(!region){setMarketLoading(false);note('当前编辑 '+working.region+' 站，可在需求中指定目标站点。');return;}
  const previousRegion=working.region;
  if(region===previousRegion&&details){
    setMarketLoading(false);note('当前编辑 '+region+' 站 · '+siteCurrency(working));return;
  }
  setMarketLoading(true);note('正在载入 '+region+' 站配置…');
  try{
    const source=snapshotDraft(readForm());
    if(region!==previousRegion)marketDrafts.set(previousRegion,structuredClone(source));
    const reuse=$('intent').value==='reuse';
    const sourceId=$('source-activity').value.trim()||source.config.activity_id;
    let saved=marketDrafts.get(region);
    if(!saved){
      const payload={intent:'generate',market:region,input_text:'',prize_system:source.config.gameplay_rules?.prize_system};
      if(reuse){
        const original=sourceId===source.config.activity_id?source:await copySource(sourceId);
        Object.assign(payload,{intent:'reuse',config:original.config,details:original.details});
      }
      const result=await request('/api/admin/studio/compose',payload);
      if(result.reason==='missing_prize_site'||result.questions?.includes('官方站点表尚未提供该市场的币种或时区，请选择表内的具体站点。')){
        const profile=marketResearch.get(region);
        if(profile){
          profile.five_tier_supported=false;
          const option=Array.from($('target-market').options).find(item=>item.value===region);
          if(option)option.textContent=marketOptionLabel(profile);
        }
        throw new Error((profile?.site_name||region)+'（'+region+'）的五档奖池尚未开放。官方站点表 sites.csv 需要收录该站的币种和默认时区。当前仍在编辑 '+previousRegion+' 站。');
      }
      if(result.config?.region!==region)throw new Error(result.questions?.join(' ')||'未能载入 '+region+' 站配置。');
      saved={config:result.config,details:result.details,draft:result,provenance:{...result.provenance,market:'specified'},targetBaseline:true};
    }
    if(version!==marketPreviewVersion)return;
    clearRollback();displayDraft(structuredClone(saved));
    $('source-activity').value=reuse?sourceId:'';
    $('published-link').replaceChildren();
    const priceNote=manual.size?'已恢复本站此前填写的配置。':working.gameplay_rules?.prize_system==='v1.1'?
      (draft?.questions?.find(q=>q.includes('主件到手价'))||'已带入 '+region+' 站的 '+siteCurrency(working)+' 金银券面额和最低消费。'):'可提交运营需求生成独立草稿。';
    const summary=element('p','目标站点预览 · '+priceNote,'muted');summary.dataset.marketNote=region;
    $('preview').prepend(summary);
    note('当前编辑 '+region+' 站 · '+siteCurrency(working)+' · '+working.default_locale+' · '+working.time_window.timezone);
  }catch(error){
    if(version===marketPreviewVersion){$('target-market').value=previousRegion;note(error.message,true);}
  }finally{if(version===marketPreviewVersion)setMarketLoading(false);}
}
$('target-market').onchange=event=>previewTargetMarket(event.target.value);
function saveDraft(config=readFormSafely()){
  localStorage.setItem(draftKey,JSON.stringify(snapshotDraft(config)));
}
function restoreDraft(){
  const raw=localStorage.getItem(draftKey);
  if(!raw)throw new Error('浏览器中还没有保存的草稿。');
  displayDraft(JSON.parse(raw));
  $('source-activity').value='';
  $('intent').value='modify';$('intent').onchange();
}
function resumePlayerDraft(){
  const url=new URL(location.href);
  const explicit=url.searchParams.get('resume_preview');
  const id=explicit||history.state?.previewId;
  if(!id)return;
  const saved=JSON.parse(sessionStorage.getItem(returnKey)||'null');
  if(saved?.config.activity_id!==id||saved.baseActivity!==live.activity_id||saved.baseVersion!==live.version||
    saved.config.region!==(explicit?(initialMarket||live.config.region):history.state.region))return;
  marketDrafts.set(live.config.region,snapshotDraft(live.config));
  for(const [region,other] of saved.otherMarkets||[])marketDrafts.set(region,other);
  displayDraft(saved);
  $('source-activity').value=saved.source;
  $('intent').value=saved.intent;$('intent').onchange();
  url.searchParams.delete('resume_preview');
  url.searchParams.set('market',saved.config.region);
  url.searchParams.set('activity_id',saved.baseActivity);
  history.replaceState(null,'',url);
  return '已返回 '+saved.config.region+' 站，继续编辑刚才的配置。';
}
$('save-draft').onclick=()=>action(async()=>{saveDraft();return '草稿已保存到此浏览器。';});
$('save-top').onclick=$('save-draft').onclick;
$('restore-draft').onclick=()=>action(async()=>{restoreDraft();return '已恢复保存的草稿。';});
function newPrize(value={}){
  const config=readForm(),pid='REWARD_'+crypto.randomUUID().slice(0,8);
  config.tiers.push({prize_id:pid,stock_total:null,probability:null,
    reward:{type:'coupon',currency:value.currency||siteCurrency(config)||'',value:value.value??null,min_spend:value.min_spend??null}});
  if(details)details.coupons[pid]={kind:'fixed',name:'',scope:value.scope||'all',simulated:Boolean(value.id),
    validity:{mode:'hours',hours:value.hours??null}, ...(value.id?{candidate_id:value.id}:{})};
  markManual('rewards');if(details)markManual('coupons');fill(config);
  return config;
}
$('add-prize').onclick=()=>action(async()=>{newPrize();});
function chooseCandidate(entry,index,enabled=true){
  if(index==null){if(enabled)saveDraft(newPrize(entry));return;}
  const config=readForm();
  const tier=config.tiers[index];
  if(!enabled){
    config.tiers.splice(index,1);delete details.coupons[tier.prize_id];
  }else{
    tier.reward={type:'coupon',currency:entry.currency,value:entry.value,min_spend:entry.min_spend};
    details.coupons[tier.prize_id]={kind:'fixed',name:'',scope:entry.scope||'all',simulated:true,
      validity:{mode:'hours',hours:entry.hours},candidate_id:entry.id};
  }
  markManual('coupons','rewards');
  fill(config);saveDraft(config);
}
$('new-pack-pool').onclick=()=>action(async()=>{
  const config=readForm(),region=$('target-market').value||config.region;
  const result=await request('/api/admin/studio/compose',{intent:'generate',market:region,input_text:'创建五档穿搭奖池 V1.1'});
  if(!result.config)throw new Error(result.questions?.join(' ')||'请确认站点。');
  if(!await reviewChanges(config,details,result))return '已保留原草稿。';
  applyComposer(result,config,details);markManual('rewards','limits','special');
  return result.questions?.join(' ')||'五档奖池已载入。';
});
$('apply-stock-template').onclick=()=>action(async()=>{
  const {config,filled}=applySimulatedPrizeDefaults(readForm(),details);
  if(!filled)return '当前没有可补入的模拟库存或概率。';
  markManual('rewards');fill(config);saveDraft(config);
  return '已补入 '+filled+' 个模拟奖池字段。';
});
function discountProposal(config,terms,options){
  const currency=siteCurrency(config,terms);
  if(!currency)throw new Error('请先选择有币种资料的站点。');
  if(options.currency&&options.currency!==currency)throw new Error('消费基准须使用 '+config.region+' 站的 '+currency+'。');
  const {tiers,coupons}=createDiscountPrizePool({currency,baseAmount:options.baseAmount,hours:options.hours,draws:options.draws??1000});
  const gameplay_rules={...config.gameplay_rules};
  if(gameplay_rules.prize_system==='v1.1'){
    for(const field of ['prize_system','invite_required','invite_bonus','disabled_prizes'])delete gameplay_rules[field];
  }
  return {config:{...config,tiers,gameplay_rules},details:{audience:'all',event_id:null,node_confirmed:false,...terms,currency,coupons}};
}
$('apply-discount-pool').onclick=()=>action(async()=>{
  const config=readForm();
  const prior=details&&structuredClone(details);
  const baseAmount=$('discount-anchor').valueAsNumber;
  if(!Number.isFinite(baseAmount)||baseAmount<=0)throw new Error('请填写大于 0 的本站消费基准 B。');
  const result=discountProposal(config,prior,{baseAmount,hours:$('discount-hours').value===''?null:$('discount-hours').valueAsNumber});
  if(!await reviewChanges(config,prior,result,true))return '已保留原奖池。';
  details=result.details;markManual('rewards','coupons');fill(result.config);saveDraft(result.config);
  return '已将四档固定金额模拟券应用到草稿。';
});
function applyComposer(result,before,prior){
  marketPreviewVersion++;
  if(result.config&&working.region!==result.config.region){
    const previous=snapshotDraft(readFormSafely());
    const userTurn=chat.at(-1)?.role==='user'?chat.at(-1):null;
    previous.chat=userTurn?chat.slice(0,-1):chat;
    marketDrafts.set(working.region,structuredClone(previous));
    chat=userTurn?[userTurn]:[];manual.clear();$('ai-output').replaceChildren();
    if(userTurn)userMessage(userTurn.content);
  }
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
  saveDraft(result.config);
}
async function reviewChanges(before,prior,result,discount=false){
  const dialog=element('dialog',undefined,'review-changes'), changes=element('div');
  dialog.setAttribute('aria-labelledby','review-change-title');
  differences([...diff(before,result.config),...diff(prior||{},result.details||{},'details')],changes);
  const fields=changes.querySelector('details');if(fields)fields.open=true;
  const keep=element('button','保留原草稿'),apply=element('button',discount?'应用四档券到草稿':'应用这些修改','primary');
  if(discount)apply.id='confirm-discount-pool';
  const title=element('h2',discount?'核对四档满减券':'核对本轮修改');
  title.id='review-change-title';
  dialog.append(title);
  const prizeChanges=describePrizeChanges(before,result.config,prior,result.details);
  if(prizeChanges.changed){
    const list=element('ul',undefined,'review-prizes');
    const label=prize=>!prize?'—':[
      'T'+prize.index,
      prize.value==null?'面额待补':([prize.currency,opsNumber(prize.value)].filter(Boolean).join(' ')),
      prize.minSpend==null?'':'门槛 '+opsNumber(prize.minSpend),
      prize.probability==null?'概率待补':opsNumber(prize.probability*100)+'%',
      prize.stock==null?'库存待补':'库存 '+opsNumber(prize.stock),
      prize.terms?.validity?.hours?'领取后 '+prize.terms.validity.hours+' 小时':'',
    ].filter(Boolean).join(' · ');
    for(const row of prizeChanges.rows)list.append(element('li',label(row.before)+' → '+label(row.after)));
    if(discount)dialog.append(element('p',result.config.region+' · '+result.details.currency+' · 将用以下四档模拟券替换草稿奖池。'));
    dialog.append(list);
  }
  if(discount && fields)fields.open=false;
  const actions=element('div',undefined,'pool-tools');actions.append(keep,apply);
  dialog.append(changes,actions);document.body.append(dialog);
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
$('edit').onsubmit=e=>{e.preventDefault();action(async()=>{await preview();openPreviewDialog();return '校验通过，可核对预览。';});};
$('apply-json').onclick=()=>action(async()=>{await preview(true);openPreviewDialog();return '完整配置已校验并同步到表单。';});
$('intent').onchange=()=>{$('source-field').hidden=!['reuse','modify'].includes($('intent').value);};
function userMessage(text){
  $('ai-output').querySelector('.market-suggestion')?.remove();
  $('ai-output').querySelector('.chat-welcome')?.remove();
  const line=element('article',undefined,'chat-message user-message');
  line.append(element('strong','运营'),element('p',text));$('ai-output').append(line);
}
function conversation(turns=chat){return turns.slice(-8).map(turn=>({role:turn.role,
  content:turn.content||turn.result?.model_summary||turn.result?.summary||turn.result?.questions?.join(' ')||''}));}
function prizeClarification(message){return {status:'clarification_required',questions:[message]};}
function adjustPrizeStock(payload,adjustment){
  const {config,details:terms}=payload;
  if(adjustment.market&&!matchesMarket(config.region,adjustment.market)){
    return prizeClarification('请先打开 '+adjustment.market+' 站的活动，然后再追加库存。');
  }
  const tier=config.tiers[adjustment.index];
  if(!tier)return prizeClarification('找不到指定奖档，请核对奖池后再追加库存。');
  if(!Number.isSafeInteger(tier.stock_total))return prizeClarification('此档尚未填写总库存，请先填写库存总数。');
  const total=tier.stock_total+adjustment.amount;
  if(!Number.isSafeInteger(adjustment.amount)||adjustment.amount<=0||!Number.isSafeInteger(total)){
    return prizeClarification('请提供有效的正整数追加数量。');
  }
  const next=structuredClone(config);
  next.tiers[adjustment.index].stock_total=total;
  return {...draft,status:'draft',config:next,details:terms,provenance:{...payload.provenance,rewards:'specified'},
    review_required:true,discount:false,prizeEdit:true,questions:[],issues:[],
    summary:'第 '+(adjustment.index+1)+' 档追加 '+opsNumber(adjustment.amount)+' 份，总库存由 '+opsNumber(tier.stock_total)+' 改为 '+opsNumber(total)+'。'};
}
async function composeDraft(payload){
  const adjustment=payload.intent==='modify'&&readPrizeStockAdjustment(payload.input_text);
  if(adjustment)return adjustPrizeStock(payload,adjustment);
  const copyingDiscount=payload.intent==='reuse'&&hasDiscountPrizePool(payload.config);
  const options=payload.intent==='ask'?null:readDiscountPoolRequest((copyingDiscount?'使用四档满减券模板。':'')+payload.input_text);
  if(copyingDiscount&&!options)return prizeClarification('请说明目标站点和目标站点的本币消费基准 B。');
  if(!options)return request('/api/admin/studio/compose',payload);
  if(payload.intent==='generate'&&mentionedMarkets(options.activityText).size>1){
    return prizeClarification('请先指定一个目标站点及其本币消费基准，按站点分别生成独立草稿。');
  }
  if(!options.baseAmount)return prizeClarification('请提供目标站点的本币消费基准 B，例如 B=100。');
  const onlyMarket=options.activityText.match(/^(?:(?:请\s*)?(?:给|为|在)\s*)?([A-Za-z]+|[\p{Script=Han}]{2,12})(?:站|市场)$/u)?.[1];
  const sameMarket=!options.activityText||(onlyMarket&&matchesMarket(payload.config.region,onlyMarket));
  const result=payload.intent==='modify'&&sameMarket?
    {...draft,status:'draft',config:payload.config,details:payload.details,provenance:payload.provenance,
      summary:'',questions:[],issues:[]}:
    await request('/api/admin/studio/compose',{...payload,input_text:options.activityText});
  if(!result.config)return result;
  let proposed;
  try{proposed=discountProposal(result.config,result.details,options);}
  catch(error){return prizeClarification(error.message);}
  if(copyingDiscount){
    for(const tier of proposed.config.tiers){
      const source=payload.config.tiers.find(row=>row.prize_id===tier.prize_id);
      const terms=payload.details?.coupons?.[tier.prize_id];
      const nextTerms=proposed.details.coupons[tier.prize_id];
      tier.stock_total=source.stock_total;tier.probability=source.probability;
      if(terms?.scope)nextTerms.scope=terms.scope;
      if(options.hours==null&&terms?.validity?.mode==='hours')nextTerms.validity.hours=terms.validity.hours;
    }
  }
  const summary='已按 '+proposed.config.region+' 站的 '+proposed.details.currency+' '+opsNumber(options.baseAmount)+' 消费基准计算四档固定金额模拟券。';
  return {...result,...proposed,summary:[result.summary,summary].filter(Boolean).join(' '),review_required:true,discount:true,
    estimateDraws:options.draws??1000,
    questions:[...(result.questions||[]),...(Object.values(proposed.details.coupons).some(terms=>terms.validity.hours==null)?
      ['可在券匹配与有效期中补填领取后有效小时数。']:[])],
    provenance:{...result.provenance,rewards:'specified',coupons:'specified'},
    suggestions:result.suggestions?.map(item=>item.group==='rewards'?{...item,value:'4 档固定金额模拟券'}:item)};
}
async function copySource(id){
  const cached=[...marketDrafts.values()].find(entry=>entry.config.activity_id===id);
  return cached||request(query(adminPath,{activity_id:id}));
}
$('ai-form').onsubmit=e=>{e.preventDefault();action(async()=>{
  const input=$('prompt').value.trim(),intent=$('intent').value;
  if(!input)throw new Error('请填写需求。');
  userMessage(input);chat.push({role:'user',content:input});
  $('prompt').value='';
  const target=$('target-market').value;
  let config=readForm(),prior=details&&structuredClone(details);
  const source=$('source-activity').value.trim();
  if(['reuse','modify'].includes(intent)&&source&&source!==config.activity_id){
    const previous=intent==='reuse'?await copySource(source):await request(query(adminPath,{activity_id:source}));
    config=previous.config;prior=previous.details;
    requireOutfitActivity(config);
    if(intent==='modify'){await load(source);userMessage(input);chat.push({role:'user',content:input});}
  }
  const result=await composeDraft({input_text:input,intent,market:(intent==='modify'&&source?config.region:target)||config.region,
    config,details:prior,provenance,manual_fields:[...manual],baseline:targetBaseline,history:conversation(chat.slice(0,-1))});
  if(result.config && result.review_required && !await reviewChanges(config,prior,result,result.discount)){
    const kept={status:'answered',summary:'已保留原草稿。'};
    aiMessage(kept);chat.push({role:'assistant',result:kept,changes:[]});return kept.summary;
  }
  if(result.discount)markManual('rewards','coupons');
  if(result.prizeEdit)markManual('rewards');
  applyComposer(result,config,prior);
  if(result.config&&details&&intent!=='ask'){$('intent').value='modify';$('intent').onchange();$('source-activity').value='';}
  $('ai-output').scrollTop=$('ai-output').scrollHeight;
  return result.status==='answered'?'AI 运营助手已回复。':'请核对识别结果、来源与待确认字段。';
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
for(const id of ['reload','rollback','cancel'])$(id).type='button';
const savedToken=sessionStorage.getItem('style-slot.studio-token');
if(savedToken){
  $('token').value=savedToken;
  authorize(savedToken);
  action(async()=>{
    await load(history.state?.baseActivity||activityParam);
    const resumed=resumePlayerDraft();
    if(resumed)return resumed;
    const saved=JSON.parse(localStorage.getItem(draftKey)||'null');
    if(saved&&(!initialMarket||saved.config.region===initialMarket)&&(!activityParam||saved.baseActivity===activityParam||saved.config.activity_id===activityParam))restoreDraft();
    else if(initialMarket&&marketResearch.has(initialMarket)&&initialMarket!==live.config.region){
      $('target-market').value=initialMarket;await previewTargetMarket(initialMarket);
    }
    return '';
  });
}
