import {$,element,query,request,activityUrl,activityParam} from './client.js';
import {registerItems} from './wardrobe.js';
import {fitAccessories} from './accessories.js';
import {connectStore,featured,loadCatalog,productName,slots} from './storefront.js';
import {localize,markets,t} from './store-locale.js';
import {createPreviewService} from './store-demo.js';
import {makeLookCard,downloadCard} from './store-card.js';

if(location.hash==='#studio')location.replace('./studio.html'+location.search);
const search=new URLSearchParams(location.search),demo=search.get('demo')==='1';
let market=Object.hasOwn(markets,search.get('market'))?search.get('market'):'US';
const uidKey='style-slot.player.v1';
let uid=localStorage.getItem(uidKey);
if(!uid){uid=crypto.randomUUID();localStorage.setItem(uidKey,uid);}
let aid=demo?'demo-'+market:activityParam,state,last,catalog,liveCatalog=false,busy=false,loading=false;
let selection=null,marketRevision=0;
const marketLooks={US:featured,FR:['C010','C002','C028'],JP:['C003','C006','C026'],
  MX:['C008','C002','C029'],AU:['C017','C016','C029'],AE:['C013','C006','C026']};
const key=type=>'style-slot.live.'+type+'.'+uid+'.'+aid;
const pending=()=>localStorage.getItem(key('pending'));
let api=demo?createPreviewService(market):request;
const gamePath=(action,params={})=>query('/api/game/'+action,{user_id:uid,activity_id:aid,...params});
const notify=text=>{$('notice').textContent=text;};
const read=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback;}catch{return fallback;}};
const looks=()=>read(key('album'),[]);
const entryFor=play=>looks().find(e=>e.id===play?.request_id);
function choice(){
  const entry=entryFor(last),stored=read(key('styling'),{});
  return {look:fitAccessories(entry?.accessories||stored),
    model:entry?.model||localStorage.getItem(key('model'))||'mei'};
}
function saveFittingSelection(){
  if(!last||!selection)return;
  const album=looks(),entry=album.find(e=>e.id===last.request_id);
  if(entry){entry.styledItems=selection.map(item=>item.item_id);localStorage.setItem(key('album'),JSON.stringify(album));}
}

const store=connectStore({demo,onLanguage:()=>{chooseLanguage();render();},onMarket:changeMarket,
  onStyle(look,model){
    const album=looks(),entry=album.find(e=>e.id===last?.request_id);
    localStorage.setItem(key('styling'),JSON.stringify(look));localStorage.setItem(key('model'),model);
    if(entry){entry.accessories=look;entry.model=model;localStorage.setItem(key('album'),JSON.stringify(album));}
    renderLook();
  },
  onTry(id,slot){
    const item=catalog?.[slot]?.find(p=>p.item_id===id);
    if(!item)return;
    selection=outfit().map(p=>p.slot_type===slot?item:p);
    saveFittingSelection();
    renderLook();renderLimits();
  }
});
function chooseLanguage(){
  localize.chooseMarket(state?.config.region||market,(state?.config.default_locale||'').toLowerCase().split('-')[0]);
  store.setLanguage();
}
function changeMarket(next){
  if(!demo||busy||next===market)return;
  marketRevision++;loading=false;
  market=next;aid='demo-'+market;state=null;last=null;selection=null;
  api=createPreviewService(market);chooseLanguage();load();
}
function campaignCopy(){
  const cfg=state?.config;
  return cfg?.copy?.[localize.language]||cfg?.copy?.[localize.locale]||{};
}
function campaignTitle(){
  const copy=campaignCopy(),fallback={en:'The Look Edit',zh:'精选穿搭活动',fr:'La sélection de fin d’année',ja:'スタイル特集',ar:'تشكيلة الأزياء',es:'Selección de estilo'};
  return copy.title||(localize.language==='zh'?state?.config?.gameplay_rules?.theme:null)||fallback[localize.language];
}
function commentFor(play){
  const note=play?.commentary_data;
  const localized=localize.language==='zh'&&note?.outfit_title;
  return {title:localized?note.outfit_title:t('localizedLook'),comment:localized?note.commentary:t('localizedText'),style:localized?note.style_tag:t('currentLook')};
}
function money(reward){
  if(!reward)return '';
  if(reward.value!=null&&reward.currency){
    const amount=localize.amount(reward.value,reward.currency);
    const min={en:'min. spend',zh:'满',fr:'min. d’achat',es:'compra mínima',ja:'最低購入額',ar:'الحد الأدنى للشراء'};
    return reward.min_spend==null?amount:amount+' · '+min[localize.language]+' '+localize.amount(reward.min_spend,reward.currency);
  }
  const terms={
    coupon:{en:'Coupon',zh:'优惠券',fr:'Coupon',es:'Cupón',ja:'クーポン',ar:'قسيمة'},
    free_shipping:{en:'Free shipping',zh:'免邮券',fr:'Livraison offerte',es:'Envío gratis',ja:'送料無料',ar:'شحن مجاني'},
    points:{en:'points',zh:'积分',fr:'points',es:'puntos',ja:'ポイント',ar:'نقاط'},
    gift:{en:'Gift',zh:'活动礼品',fr:'Cadeau',es:'Regalo',ja:'ギフト',ar:'هدية'}
  };
  return [reward.type==='points'?reward.value:null,terms[reward.type]?.[localize.language]||reward.type].filter(x=>x!=null).join(' ');
}
function ordered(items){return slots.map(slot=>items.find(item=>item.slot_type===slot));}
function restoredItems(ids){return ids?.map((id,i)=>catalog?.[slots[i]].find(item=>item.item_id===id)).filter(Boolean);}
function outfit(){
  if(selection)return selection;
  if(last&&!pending())return ordered(last.outfit_items);
  const display=marketLooks[state?.config.region||market]||featured;
  return slots.map((slot,i)=>catalog?.[slot].find(p=>p.item_id===display[i])||catalog?.[slot][0]).filter(Boolean);
}
function renderLook(){
  const picks=outfit();
  if(picks.length===3){
    registerItems(picks);
    const {look,model}=choice();store.show(picks,look,model);
  }
  const show=last&&!pending();
  $('look-no').textContent=show&&!selection?'LOOK '+String(last.collection.play_count).padStart(3,'0'):t('fitting');
  const note=commentFor(last);
  $('look-title').textContent=show&&!selection?note.style:t('currentLook');
  $('result').hidden=!show;
  if(show){
    const copy=last.commentary_data;
    $('source').textContent=copy.rarity_label||'';
    $('result-title').textContent=note.title;
    $('comment').textContent=note.comment;
    $('award').textContent=last.prize_id?t('won')+' '+money(last.reward):t('lost');
    $('enrich').hidden=demo||copy.source==='ai';
  }
}
function dateLabel(value,timezone){
  const date=new Date(value);
  return Number.isNaN(date.valueOf())?'':new Intl.DateTimeFormat(localize.locale||localize.language,{dateStyle:'medium',timeStyle:'short',timeZone:timezone}).format(date);
}
function renderRules(){
  if(!state)return;
  const {config:cfg,tiers}=state,{timezone,start,end}=cfg.time_window;
  const fmt=new Intl.NumberFormat(localize.locale||localize.language,{style:'percent',maximumFractionDigits:5});
  $('rules-text').textContent=[state.remaining_chances+' '+t('chances'),state.bonus_chances?t('shareBonus')+' '+state.bonus_chances:''].filter(Boolean).join(' · ');
  $('window').textContent=[dateLabel(start,timezone),dateLabel(end,timezone),timezone].join(' – ');
  $('tiers').replaceChildren(...tiers.map(tier=>{
    const row=element('div',undefined,'prize');
    row.append(element('b',money(tier.reward)),element('bdi',fmt.format(tier.probability)+' · '+(tier.stock_remaining??tier.stock_total)));
    return row;
  }));
  $('progress').textContent=state.collection.unlocked_badge_ids.length+' / 6';
  const phrases={
    en:['First look','Office edit','Party edit','Sport edit','Limited event','Stylist'],
    zh:['初次出街','通勤搭档','派对主角','运动出街','限定造型','混搭大师'],
    fr:['Première tenue','Style bureau','Style soirée','Style sport','Événement limité','Styliste'],
    es:['Primer conjunto','Estilo oficina','Estilo fiesta','Estilo deportivo','Evento limitado','Estilista'],
    ja:['初コーデ','通勤コーデ','パーティー','スポーツ','限定イベント','スタイリスト'],
    ar:['الإطلالة الأولى','إطلالة العمل','إطلالة الحفلة','إطلالة رياضية','فعالية محدودة','منسق أزياء']
  };
  $('badges').replaceChildren(...phrases[localize.language].map((name,i)=>element('div',name,state.collection.unlocked_badge_ids.includes(i+1)?'badge unlocked':'badge')));
}
function renderLimits(){
  store.setDisabled(busy||!!pending()||!catalog);
  const supported=state?.config?.gameplay==='style_slot';
  $('spin').disabled=busy||!!pending()||!supported||state.status!=='active'||!state.remaining_chances;
  $('recover').hidden=busy||!pending();
  $('share').disabled=busy||!!pending()||state?.status!=='active';
}
function argsFor(play,picks,settings){
  const entry=entryFor(play),restored=restoredItems(entry?.styledItems),original=ordered(play.outfit_items);
  const edited=picks?.some((p,i)=>p.item_id!==original[i].item_id)||restored?.length===3;
  const notes=edited?{title:t('localizedLook'),comment:t('localizedText')}:commentFor(play);
  const items=picks||(restored?.length===3?restored:original);
  registerItems(items);
  return {items,look:settings?.look||entry?.accessories,model:settings?.model||entry?.model,
    title:notes.title,comment:notes.comment,number:play.collection.play_count,date:play.created_at.slice(0,10)};
}
function renderAlbum(){
  const entries=looks();
  $('album-list').replaceChildren();
  if(!entries.length){$('album-list').append(element('p',t('noAlbum')));return;}
  for(const previous of entries){
    const row=element('div',undefined,'history-row');
    row.append(element('span','LOOK '+previous.number+' · '+(localize.language==='zh'&&previous.name?previous.name:t('lookTitle'))));
    const button=element('button',t('savePng'),'secondary');
    button.onclick=async()=>{
      button.disabled=true;
      try{const play=await api(gamePath('play',{request_id:previous.id}));downloadCard(await makeLookCard(argsFor(play)));}
      catch{notify(t('webglFailed'));}finally{button.disabled=false;}
    };
    row.append(button);$('album-list').append(row);
  }
}
function render(){
  if(!state){renderLook();renderLimits();return;}
  const copy=campaignCopy();
  $('event-name').textContent=campaignTitle();
  $('subtitle').textContent=copy.subtitle||t('shopCaption');
  $('spin').querySelector('span').textContent=copy.cta||t('spin');
  $('left').textContent=new Intl.NumberFormat(localize.locale||localize.language).format(state.remaining_chances);
  $('studio-link').href='./studio.html?'+new URLSearchParams({activity_id:aid});
  renderLook();renderRules();renderAlbum();renderLimits();
  const status=pending()?'pending':state.config.gameplay!=='style_slot'?'unsupported':
    state.status==='not_started'?'early':state.status==='ended'?'ended':state.remaining_chances===0?'exhausted':null;
  notify(status?t(status):'');
}
async function fetchState(){
  const latest=await api(gamePath('state'));
  if(!aid){
    aid=latest.activity_id;
    const url=new URL(location.href);url.searchParams.set('activity_id',aid);history.replaceState(null,'',url);
  }
  state=latest;
}
async function load(){
  if(loading||busy)return;
  const revision=marketRevision;
  loading=true;$('retry').hidden=true;
  try{
    if(!catalog){catalog=await loadCatalog();store.catalog(catalog);}
    if(revision!==marketRevision)return;
    // Show the curated rails and 3D preview even while the activity is reconnecting.
    chooseLanguage();renderLook();
    const snapshot=await api(gamePath('state'));
    if(revision!==marketRevision)return;
    if(!aid){
      aid=snapshot.activity_id;
      const url=new URL(location.href);url.searchParams.set('activity_id',aid);history.replaceState(null,'',url);
    }
    state=snapshot;
    if(!demo&&!liveCatalog){
      const {slots:serverCatalog}=await api('/api/game/catalog');
      catalog={...catalog,...serverCatalog};
      slots.forEach(slot=>registerItems(catalog[slot]));
      store.catalog(catalog);liveCatalog=true;
    }
    const stored=localStorage.getItem(key('last'));
    if(stored&&stored!==last?.request_id&&!pending()){
      try{
        const play=await api(gamePath('play',{request_id:stored}));
        if(revision===marketRevision){
          last=play;
          const restored=restoredItems(entryFor(last)?.styledItems);
          selection=restored?.length===3?restored:null;
        }
      }
      catch(error){if(error.status!==404)throw error;if(revision===marketRevision){last=null;localStorage.removeItem(key('last'));}}
    }
    if(revision!==marketRevision)return;
    chooseLanguage();render();
  }catch(error){
    if(revision===marketRevision){notify(localize.language==='zh'?error.message:t('offline'));$('spin').disabled=true;$('retry').hidden=false;$('recover').hidden=!pending();}
  }finally{if(revision===marketRevision)loading=false;}
}
function record(play){
  const previous=entryFor(play),current=choice();
  const entry={id:play.request_id,number:play.collection.play_count,name:play.commentary_data.outfit_title,
    accessories:previous?.accessories||current.look,model:previous?.model||current.model};
  localStorage.setItem(key('album'),JSON.stringify([entry,...looks().filter(e=>e.id!==play.request_id)].slice(0,50)));
  localStorage.setItem(key('last'),play.request_id);localStorage.removeItem(key('pending'));
  last=play;selection=null;
  $('share-note').textContent='';$('ai-note').textContent='';
}
async function run(recovery){
  if(busy||loading||!state)return;
  busy=true;$('market').disabled=true;
  const id=pending()||crypto.randomUUID();
  localStorage.setItem(key('pending'),id);
  renderLimits();$('result').hidden=true;notify(t(recovery?'pending':'busy'));
  $('reels').classList.add('shuffling');
  try{
    let play;
    if(recovery){
      try{play=await api(gamePath('play',{request_id:id}));}catch(error){if(error.status!==404)throw error;}
    }
    if(!play)play=await api('/api/game/spin',{activity_id:aid,user_id:uid,request_id:id});
    record(play);
    state.remaining_chances=play.remaining_chances;state.collection=play.collection;
    await fetchState();render();
    if(recovery)notify(t('recovered'));
  }catch(error){
    if([400,403,409,429].includes(error.status)){
      localStorage.removeItem(key('pending'));
      try{await fetchState();render();}catch{$('retry').hidden=false;}
    }
    notify(pending()?t('pending'):localize.language==='zh'&&error.message?t(error.message):t('offline'));
  }finally{busy=false;$('market').disabled=false;$('reels').classList.remove('shuffling');renderLimits();}
}
$('spin').onclick=()=>run(false);$('recover').onclick=()=>run(true);$('retry').onclick=load;
$('enrich').onclick=async()=>{
  if(!last||busy)return;
  busy=true;$('market').disabled=true;renderLimits();$('enrich').disabled=true;$('ai-note').textContent=t('busy');
  try{
    const updated=await api('/api/game/commentary',{user_id:uid,activity_id:aid,request_id:last.request_id});
    if(updated.play_id!==last.play_id)throw Error(t('offline'));
    last=updated;renderLook();$('ai-note').textContent=updated.commentary_data.source==='ai'?'':t('aiFallback');
  }catch(error){$('ai-note').textContent=localize.language==='zh'?error.message:t('aiFallback');}
  finally{busy=false;$('market').disabled=false;$('enrich').disabled=false;renderLimits();}
};
$('save').onclick=async()=>{
  if(!last)return;
  $('save').disabled=true;
  try{downloadCard(await makeLookCard(argsFor(last,outfit(),choice())));}catch{notify(t('webglFailed'));}
  finally{$('save').disabled=false;}
};
$('share').onclick=async()=>{
  if(!last||busy)return;
  busy=true;$('market').disabled=true;renderLimits();
  const notes=commentFor(last);
  const url=demo?location.href:activityUrl(aid);
  try{
    const payload={title:notes.title,text:notes.comment,url};
    if(navigator.share){
      const probe=new File([''], 'look.png',{type:'image/png'});
      if(navigator.canShare?.({files:[probe]})){
        const file=await makeLookCard(argsFor(last,outfit(),choice())).catch(()=>null);
        if(file&&navigator.canShare({files:[file]}))payload.files=[file];
      }
      await navigator.share(payload);
    }
    else await navigator.clipboard.writeText(notes.title+' · '+outfit().map(productName).join(' / ')+' '+url);
    const shared=await api('/api/game/share',{user_id:uid,activity_id:aid,play_id:last.play_id});
    $('share-note').textContent=t('shareDone')+(shared.granted?' '+t('shareBonus')+' '+shared.granted+'.':'');
    state.remaining_chances=shared.remaining_chances;await fetchState();render();
  }catch(error){if(error.name!=='AbortError')$('share-note').textContent=localize.language==='zh'?error.message:t('offline');}
  finally{busy=false;$('market').disabled=false;renderLimits();}
};
window.addEventListener('focus',load);
window.addEventListener('storage',e=>{if(['last','pending','album','styling','model'].some(type=>e.key===key(type)))load();});
setInterval(()=>{if(!document.hidden)load();},30000);
chooseLanguage();load();
