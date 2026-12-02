import {$,element,query,request,title,rules,windowLabel,activityUrl,tierRows,rewardName,activityParam,langParam,setUiLocale} from './client.js';
import {categoryLabels,initialOutfit,registerItems,itemName} from './wardrobe.js';
import {paintCampaign} from './campaign-view.js';
import {cardFile,drawThumb,saveCard} from './illustration.js';
import {fitAccessories,hairName,wornNames} from './accessories.js';
import {bindFittingRoom} from './fitting-room.js';
import {applyDocumentLocale,dictFor,localeLabel,pickLocalized,primaryLang,resolveLocale,t} from './i18n.js';

if(location.hash==='#studio')location.replace('./studio.html'+location.search);
const uidKey='style-slot.player.v1';
let uid=localStorage.getItem(uidKey);
if(!uid){uid=crypto.randomUUID();localStorage.setItem(uidKey,uid);}
let aid=activityParam, state, last, pools, busy=false, loading=false;
let activeLocale=langParam||'en';
let explicitLangParam=langParam;
const key=type=>'style-slot.live.'+type+'.'+uid+'.'+aid;
const pending=()=>localStorage.getItem(key('pending'));
const slots=['top','bottom','shoes'];
function preferredStyling(){
  try{return fitAccessories(JSON.parse(localStorage.getItem(key('styling'))));}
  catch{return fitAccessories();}
}
const fitting=bindFittingRoom(styling=>{
  localStorage.setItem(key('styling'),JSON.stringify(styling));
  if(!last)return;
  const album=savedLooks(),entry=album.find(e=>e.id===last.request_id);
  if(entry){entry.accessories=styling;localStorage.setItem(key('album'),JSON.stringify(album));}
});
const reels=categoryLabels(activeLocale).map(label=>{
  const cell=element('div',undefined,'reel'), cat=element('small',label), name=element('b','…'), canvas=element('canvas');
  canvas.width=360;canvas.height=280;canvas.setAttribute('aria-hidden','true');
  cell.append(cat,canvas,name);$('reels').append(cell);
  return {cell,cat,canvas,name};
});
function reel(slot,id){
  reels[slot].name.textContent=itemName(slot,id,activeLocale);
  drawThumb(reels[slot].canvas,slot,id);
}
function notify(message){$('notice').textContent=message;}
function applyStaticLocale(loc){
  applyDocumentLocale(loc);
  setUiLocale(loc);
  document.title=t(loc,'pageTitle');
  $('nav-game').textContent=t(loc,'navGame');
  $('studio-link').textContent=t(loc,'navStudio');
  $('lang-select').setAttribute('aria-label',t(loc,'langLabel'));
  $('styling-heading').textContent=t(loc,'stylingHeading');
  $('styling-desc').textContent=t(loc,'stylingDesc');
  $('machine-heading').textContent=t(loc,'machineHeading');
  $('counter-prefix').textContent=t(loc,'remainingPrefix');
  $('counter-suffix').textContent=t(loc,'remainingSuffix');
  $('recover').textContent=t(loc,'recoverBtn');
  $('retry').textContent=t(loc,'retryBtn');
  $('enrich').textContent=t(loc,'enrichBtn');
  $('save').textContent=t(loc,'saveBtn');
  $('share').textContent=t(loc,'shareBtn');
  $('rules-summary').textContent=t(loc,'rulesSummary');
  $('rules-disclaimer').textContent=t(loc,'rulesDisclaimer');
  $('collection-heading').textContent=t(loc,'collectionHeading');
  $('album-summary').textContent=t(loc,'albumSummary');
  $('album-desc').textContent=t(loc,'albumDesc');
  $('demo-link').textContent=t(loc,'demoLink');
  const cats=categoryLabels(loc);
  reels.forEach((r,i)=>{r.cat.textContent=cats[i];});
  fitting.setLocale(loc);
}
function syncLangSelector(cfg){
  const select=$('lang-select');
  const locales=Array.isArray(cfg.locales)&&cfg.locales.length?cfg.locales:[cfg.default_locale||'en'];
  select.replaceChildren(...locales.map(code=>{
    const opt=element('option',localeLabel(code));
    opt.value=code;
    return opt;
  }));
  select.value=activeLocale;
  select.hidden=false;
  select.disabled=locales.length<=1;
}
function limits(){
  const supported=state.config.gameplay==='style_slot';
  fitting.setDisabled(busy||!!pending()||!supported);
  $('spin').disabled=busy||!!pending()||!supported||state.status!=='active'||state.remaining_chances===0;
  $('recover').hidden=busy||!pending();
  $('share').disabled=busy||!!pending()||state.status!=='active';
}
function tierI18nFor(prizeId){
  return state?.tiers?.find(item=>item.prize_id===prizeId)?.i18n;
}
function drawResult(){
  const show=last&&!pending();
  $('result').hidden=!show;
  const ids=show?slots.map(slot=>last.outfit_items.find(it=>it.slot_type===slot).item_id):
    (pools?pools.map(p=>p[0].item_id):initialOutfit);
  if(show)registerItems(last.outfit_items);
  const styling=show?fitAccessories(savedLooks().find(e=>e.id===last.request_id)?.accessories):preferredStyling();
  fitting.show(ids,styling,activeLocale);ids.forEach((id,i)=>reel(i,id));
  $('look-no').textContent=show?'LOOK '+String(last.collection.play_count).padStart(3,'0'):t(activeLocale,'lookPreview');
  $('look-title').textContent=show?last.commentary_data.style_tag:t(activeLocale,'lookTryOn');
  $('look-small').textContent=show?t(activeLocale,'lookCollect',{rarity:last.commentary_data.rarity_label}):t(activeLocale,'lookStage');
  if(!show)return;
  const copy=last.commentary_data;
  $('enrich').hidden=copy.source==='ai' && (!copy.locale || primaryLang(copy.locale)===primaryLang(activeLocale));
  $('source').textContent=copy.label+' · '+copy.rarity_label;
  $('result-title').textContent=copy.outfit_title;
  $('comment').textContent=copy.commentary;
  const noPrizeEntry=pickLocalized(state?.config?.no_prize?.i18n,activeLocale,state?.config?.default_locale);
  $('award').textContent=last.prize_id
    ? t(activeLocale,'awardWin',{reward:rewardName(last.reward,activeLocale,tierI18nFor(last.prize_id))})
    : (noPrizeEntry?.text||t(activeLocale,'awardMiss'));
}
function savedLooks(){
  return JSON.parse(localStorage.getItem(key('album'))||'[]');
}
function cardArguments(play,activity){
  registerItems(play.outfit_items);
  return [{activity,number:play.collection.play_count,day:play.created_at.slice(0,10),locale:activeLocale,
    accessories:fitAccessories(savedLooks().find(e=>e.id===play.request_id)?.accessories),
    outfit:slots.map(slot=>play.outfit_items.find(it=>it.slot_type===slot).item_id)},
    {title:play.commentary_data.outfit_title,text:play.commentary_data.commentary,rarity:play.commentary_data.rarity_label,locale:activeLocale}];
}
function renderAlbum(){
  const looks=savedLooks();
  $('album-list').replaceChildren();
  if(!looks.length){$('album-list').append(element('p',t(activeLocale,'albumEmpty')));return;}
  for(const entry of looks){
    const row=element('div',undefined,'history-row');
    row.append(element('span','LOOK '+entry.number+' · '+entry.name+' · '+rewardName(entry.reward,activeLocale)));
    const button=element('button',t(activeLocale,'albumSaveBtn'),'secondary');
    button.onclick=async()=>{
      button.disabled=true;
      try{saveCard(...cardArguments(await request(gamePath('play',{request_id:entry.id})),entry.activity));}
      catch(error){notify(error.message);}
      finally{button.disabled=false;}
    };
    row.append(button);$('album-list').append(row);
  }
}
function render(){
  const cfg=state.config;
  const preferred=explicitLangParam||localStorage.getItem(key('lang'))||'';
  activeLocale=resolveLocale(cfg,preferred);
  applyStaticLocale(activeLocale);
  syncLangSelector(cfg);
  paintCampaign(cfg,{title:$('event-name'),subtitle:$('subtitle'),cta:$('spin'),remaining:$('left'),
    stage:document.querySelector('.look')},state.remaining_chances,activeLocale);
  $('rules-text').textContent=t(activeLocale,'rulesUsage',{
    rules:rules(cfg,activeLocale),used:state.used_chances,bonus:state.bonus_chances
  });
  $('window').textContent=windowLabel(cfg,activeLocale);
  tierRows($('tiers'),state.tiers,activeLocale);
  $('progress').textContent=state.collection.unlocked_badge_ids.length+' / 6';
  const badgeDefs=dictFor(activeLocale).badges;
  $('badges').replaceChildren(...badgeDefs.map(([name,why],i)=>{
    const on=state.collection.unlocked_badge_ids.includes(i+1);
    const badge=element('div',undefined,on?'badge unlocked':'badge');
    badge.append(element('small',t(activeLocale,on?'badgeUnlocked':'badgeLocked')),element('b',name),element('small',why));return badge;
  }));
  notify(pending()?t(activeLocale,'confirmPending'):cfg.gameplay!=='style_slot'?t(activeLocale,'otherGameplay'):
    state.status==='not_started'?t(activeLocale,'statusNotStarted'):state.status==='ended'?t(activeLocale,'statusEnded'):
    state.remaining_chances===0?t(activeLocale,'statusExhausted'):'');
  drawResult();limits();renderAlbum();
  $('studio-link').href='./studio.html?'+new URLSearchParams({activity_id:aid});
}
function gamePath(action,params={}){return query('/api/game/'+action,{user_id:uid,activity_id:aid,...params});}
async function fetchState(){
  state=await request(gamePath('state'));
  if(!aid){
    aid=state.activity_id;
    history.replaceState(null,'',activityUrl(aid,explicitLangParam||undefined));
  }
}
async function load(){
  if(loading||busy)return;
  loading=true;$('retry').hidden=true;
  try{
    await fetchState();
    if(!pools){
      const {slots:catalog}=await request('/api/game/catalog');
      pools=slots.map(k=>catalog[k]);pools.forEach(registerItems);
    }
    const stored=localStorage.getItem(key('last'));
    if(stored && stored!==last?.request_id && !pending()){
      try{last=await request(gamePath('play',{request_id:stored}));}
      catch(error){if(error.status!==404)throw error;last=null;localStorage.removeItem(key('last'));}
    }
    render();
  }catch(error){notify(error.message);$('spin').disabled=true;$('retry').hidden=false;$('recover').hidden=!pending();}
  finally{loading=false;}
}
function record(play){
  last=play;
  const saved=savedLooks(),previous=saved.find(entry=>entry.id===play.request_id);
  const accessories=previous?fitAccessories(previous.accessories):preferredStyling();
  const album=saved.filter(entry=>entry.id!==play.request_id);
  album.unshift({id:play.request_id,number:play.collection.play_count,activity:title(state.config,activeLocale),
    name:play.commentary_data.outfit_title,reward:play.reward,accessories});
  localStorage.setItem(key('album'),JSON.stringify(album.slice(0,50)));
  localStorage.setItem(key('last'),play.request_id);
  localStorage.removeItem(key('pending'));
  $('share-note').textContent='';
  $('ai-note').textContent='';
}
async function run(recovery){
  if(busy||loading||!state)return;
  busy=true;
  const id=pending()||crypto.randomUUID();
  localStorage.setItem(key('pending'),id);
  limits();$('result').hidden=true;notify(t(activeLocale,recovery?'recovering':'spinning'));
  let timer;
  try{
    let play;
    if(recovery){
      try{play=await request(gamePath('play',{request_id:id}));}
      catch(error){if(error.status!==404)throw error;}
    }
    if(!recovery && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      let tick=0;
      reels.forEach(r=>r.cell.classList.add('rolling'));
      timer=setInterval(()=>{pools.forEach((items,i)=>reel(i,items[(tick+i)%items.length].item_id));tick++;},100);
    }
    if(!play){
      const body={activity_id:aid,user_id:uid,request_id:id,locale:activeLocale};
      [play]=await Promise.all([request('/api/game/spin',body),new Promise(resolve=>setTimeout(resolve,timer?520:0))]);
    }
    clearInterval(timer);
    registerItems(play.outfit_items);
    for(const [i,slot] of slots.entries()){
      reels[i].cell.classList.remove('rolling');
      reel(i,play.outfit_items.find(it=>it.slot_type===slot).item_id);
      if(timer)await new Promise(resolve=>setTimeout(resolve,85));
    }
    record(play);
    state.remaining_chances=play.remaining_chances;
    state.collection=play.collection;
    await fetchState();
    render();if(recovery)notify(t(activeLocale,'confirmedRecord'));
  }catch(error){
    if([400,403,409,429].includes(error.status)){
      localStorage.removeItem(key('pending'));
      try{await fetchState();render();}catch{$('retry').hidden=false;}
    }else if(!pending()){
      render();$('retry').hidden=false;
    }
    notify(error.message+(pending()?t(activeLocale,'appendRecoverHint'):''));
  }finally{clearInterval(timer);reels.forEach(r=>r.cell.classList.remove('rolling'));busy=false;limits();}
}
$('lang-select').addEventListener('change',async()=>{
  if(!state)return;
  const chosen=$('lang-select').value;
  explicitLangParam='';
  localStorage.setItem(key('lang'),chosen);
  activeLocale=resolveLocale(state.config,chosen);
  history.replaceState(null,'',activityUrl(aid,activeLocale));
  render();
  if(last && !busy && primaryLang(last.commentary_data?.locale||'zh')!==primaryLang(activeLocale)){
    try{
      const updated=await request('/api/game/commentary',{
        user_id:uid,activity_id:aid,request_id:last.request_id,locale:activeLocale
      });
      if(updated.play_id===last.play_id){last=updated;drawResult();}
    }catch{}
  }
});
$('spin').onclick=()=>run(false);$('recover').onclick=()=>run(true);$('retry').onclick=load;
$('enrich').onclick=async()=>{
  if(!last||busy)return;
  busy=true;limits();$('enrich').disabled=true;
  const previous=last;
  $('ai-note').textContent=t(activeLocale,'enriching');
  try{
    const updated=await request('/api/game/commentary',{user_id:uid,activity_id:aid,request_id:previous.request_id,locale:activeLocale});
    if(updated.play_id!==previous.play_id)throw new Error(t(activeLocale,'playChanged'));
    record(updated);render();
    $('ai-note').textContent=t(activeLocale,updated.commentary_data.source==='ai'?'aiWritten':'aiFallback');
  }catch(error){$('ai-note').textContent=error.message;}
  finally{busy=false;$('enrich').disabled=false;limits();}
};
$('save').onclick=()=>{
  if(!last)return;
  saveCard(...cardArguments(last,savedLooks().find(entry=>entry.id===last.request_id)?.activity||title(state.config,activeLocale)));
};
$('share').onclick=async()=>{
  if(!last||busy)return;
  busy=true;limits();
  const data=last.commentary_data, url=activityUrl(aid,activeLocale);
  try{
    const look=fitAccessories(savedLooks().find(entry=>entry.id===last.request_id)?.accessories);
    const text=data.outfit_title+' · '+data.share_caption+' '+[hairName(look,activeLocale),...wornNames(look,activeLocale)].join(' / ');
    if(navigator.share){
      const payload={title:data.outfit_title,text,url};
      if(navigator.canShare){
        const activity=savedLooks().find(entry=>entry.id===last.request_id)?.activity||title(state.config,activeLocale);
        const files=[cardFile(...cardArguments(last,activity))];
        if(navigator.canShare({files}))payload.files=files;
      }
      await navigator.share(payload);
    }
    else await navigator.clipboard.writeText(text+' '+url);
    const shared=await request('/api/game/share',{user_id:uid,activity_id:aid,play_id:last.play_id});
    $('share-note').textContent=t(activeLocale,navigator.share?'sharedDone':'copiedDone')+
      (shared.granted?t(activeLocale,'shareBonusAdded',{n:shared.granted}):t(activeLocale,'shareBonusNone'));
    state.remaining_chances=shared.remaining_chances;await fetchState();render();
  }catch(error){$('share-note').textContent=error.name==='AbortError'?t(activeLocale,'shareCanceled'):error.message;}
  finally{busy=false;limits();}
};
window.addEventListener('focus',load);
window.addEventListener('storage',e=>{if(['last','pending','album','styling','lang'].some(k=>e.key===key(k)))load();});
setInterval(()=>{if(!document.hidden)load();},30000);
applyStaticLocale(activeLocale);
initialOutfit.forEach((id,i)=>reel(i,id));fitting.show(initialOutfit,undefined,activeLocale);
load();
