import {$,element,query,request,title,rules,windowLabel,activityUrl,tierRows,rewardName,activityParam} from './client.js';
import {categories,initialOutfit,registerItems,itemAt} from './wardrobe.js';
import {paintCampaign} from './campaign-view.js';
import {cardFile,drawThumb,saveCard} from './illustration.js';
import {fitAccessories,hairName,wornNames} from './accessories.js';
import {bindFittingRoom} from './fitting-room.js';

if(location.hash==='#studio')location.replace('./studio.html'+location.search);
const uidKey='style-slot.player.v1';
let uid=localStorage.getItem(uidKey);
if(!uid){uid=crypto.randomUUID();localStorage.setItem(uidKey,uid);}
let aid=activityParam, state, last, pools, busy=false, loading=false;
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
const badges=[['初次出街','完成第一轮穿搭'],['通勤搭档','搭配含通勤或商务元素'],['派对主角','搭配含派对、亮片或质感元素'],['运动出街','搭配含运动、户外或透气元素'],['限定造型','参与指定商业大促主题'],['混搭大师','集齐前五格或完成五轮']];
const reels=categories.map(label=>{
  const cell=element('div',undefined,'reel'), name=element('b','…'), canvas=element('canvas');
  canvas.width=360;canvas.height=280;canvas.setAttribute('aria-hidden','true');
  cell.append(element('small',label),canvas,name);$('reels').append(cell);
  return {cell,canvas,name};
});
function reel(slot,id){
  reels[slot].name.textContent=itemAt(slot,id).name;
  drawThumb(reels[slot].canvas,slot,id);
}
function notify(message){$('notice').textContent=message;}
function limits(){
  const supported=state.config.gameplay==='style_slot';
  fitting.setDisabled(busy||!!pending()||!supported);
  $('spin').disabled=busy||!!pending()||!supported||state.status!=='active'||state.remaining_chances===0;
  $('recover').hidden=busy||!pending();
  $('share').disabled=busy||!!pending()||state.status!=='active';
}
function drawResult(){
  const show=last&&!pending();
  $('result').hidden=!show;
  const ids=show?slots.map(slot=>last.outfit_items.find(it=>it.slot_type===slot).item_id):
    (pools?pools.map(p=>p[0].item_id):initialOutfit);
  if(show)registerItems(last.outfit_items);
  const styling=show?fitAccessories(savedLooks().find(e=>e.id===last.request_id)?.accessories):preferredStyling();
  fitting.show(ids,styling);ids.forEach((id,i)=>reel(i,id));
  $('look-no').textContent=show?'LOOK '+String(last.collection.play_count).padStart(3,'0'):'预览造型';
  $('look-title').textContent=show?last.commentary_data.style_tag:'试穿搭配';
  $('look-small').textContent=show?last.commentary_data.rarity_label+' · 收藏造型':'试衣台';
  if(!show)return;
  const copy=last.commentary_data;
  $('enrich').hidden=copy.source==='ai';
  $('source').textContent=copy.label+' · '+copy.rarity_label;
  $('result-title').textContent=copy.outfit_title;
  $('comment').textContent=copy.commentary;
  $('award').textContent=last.prize_id?'本轮获得 '+rewardName(last.reward)+' · 已记入本轮作品':'本次未中奖，穿搭卡已收藏。';
}
function savedLooks(){
  return JSON.parse(localStorage.getItem(key('album'))||'[]');
}
function cardArguments(play,activity){
  registerItems(play.outfit_items);
  return [{activity,number:play.collection.play_count,day:play.created_at.slice(0,10),
    accessories:fitAccessories(savedLooks().find(e=>e.id===play.request_id)?.accessories),
    outfit:slots.map(slot=>play.outfit_items.find(it=>it.slot_type===slot).item_id)},
    {title:play.commentary_data.outfit_title,text:play.commentary_data.commentary,rarity:play.commentary_data.rarity_label}];
}
function renderAlbum(){
  const looks=savedLooks();
  $('album-list').replaceChildren();
  if(!looks.length){$('album-list').append(element('p','完成一轮后，作品会出现在这里。'));return;}
  for(const entry of looks){
    const row=element('div',undefined,'history-row');
    row.append(element('span','LOOK '+entry.number+' · '+entry.name+' · '+rewardName(entry.reward)));
    const button=element('button','保存作品','secondary');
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
  paintCampaign(cfg,{title:$('event-name'),subtitle:$('subtitle'),cta:$('spin'),remaining:$('left'),
    stage:document.querySelector('.look')},state.remaining_chances);
  $('rules-text').textContent=rules(cfg)+'。已用 '+state.used_chances+' 次，已获额外机会 '+state.bonus_chances+' 次。';
  $('window').textContent=windowLabel(cfg);
  tierRows($('tiers'),state.tiers);
  $('progress').textContent=state.collection.unlocked_badge_ids.length+' / 6';
  $('badges').replaceChildren(...badges.map(([name,why],i)=>{
    const on=state.collection.unlocked_badge_ids.includes(i+1);
    const badge=element('div',undefined,on?'badge unlocked':'badge');
    badge.append(element('small',on?'已收藏':'待解锁'),element('b',name),element('small',why));return badge;
  }));
  notify(pending()?'有一轮结果待确认，请先找回。':cfg.gameplay!=='style_slot'?'当前活动使用其他玩法，可在运营台查看配置。':
    state.status==='not_started'?'活动尚未开始。':state.status==='ended'?'活动已结束，可查看已有作品。':
    state.remaining_chances===0?'本期机会已用完，可以保存或分享穿搭卡。':'');
  drawResult();limits();renderAlbum();
  $('studio-link').href='./studio.html?'+new URLSearchParams({activity_id:aid});
}
function gamePath(action,params={}){return query('/api/game/'+action,{user_id:uid,activity_id:aid,...params});}
async function fetchState(){
  state=await request(gamePath('state'));
  if(!aid){
    aid=state.activity_id;
    history.replaceState(null,'',activityUrl(aid));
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
  album.unshift({id:play.request_id,number:play.collection.play_count,activity:title(state.config),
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
  limits();$('result').hidden=true;notify(recovery?'正在找回原记录…':'正在搭配…');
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
      const body={activity_id:aid,user_id:uid,request_id:id};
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
    render();if(recovery)notify('已确认本轮记录。');
  }catch(error){
    if([400,403,409,429].includes(error.status)){
      localStorage.removeItem(key('pending'));
      try{await fetchState();render();}catch{$('retry').hidden=false;}
    }else if(!pending()){
      render();$('retry').hidden=false;
    }
    notify(error.message+(pending()?' 请用原请求找回结果。':''));
  }finally{clearInterval(timer);reels.forEach(r=>r.cell.classList.remove('rolling'));busy=false;limits();}
}
$('spin').onclick=()=>run(false);$('recover').onclick=()=>run(true);$('retry').onclick=load;
$('enrich').onclick=async()=>{
  if(!last||busy)return;
  busy=true;limits();$('enrich').disabled=true;
  const previous=last;
  $('ai-note').textContent='正在为这套搭配写点评…';
  try{
    const updated=await request('/api/game/commentary',{user_id:uid,activity_id:aid,request_id:previous.request_id});
    if(updated.play_id!==previous.play_id)throw new Error('作品已变化，请刷新后查看。');
    record(updated);render();
    $('ai-note').textContent=updated.commentary_data.source==='ai'?'AI 点评已写入这张卡。':'实时点评暂不可用，已保留本套搭配的预设评语。';
  }catch(error){$('ai-note').textContent=error.message;}
  finally{busy=false;$('enrich').disabled=false;limits();}
};
$('save').onclick=()=>{
  if(!last)return;
  saveCard(...cardArguments(last,savedLooks().find(entry=>entry.id===last.request_id)?.activity||title(state.config)));
};
$('share').onclick=async()=>{
  if(!last||busy)return;
  busy=true;limits();
  const data=last.commentary_data, url=activityUrl(aid);
  try{
    const look=fitAccessories(savedLooks().find(entry=>entry.id===last.request_id)?.accessories);
    const text=data.outfit_title+' · '+data.share_caption+' '+[hairName(look),...wornNames(look)].join(' / ');
    if(navigator.share){
      const payload={title:data.outfit_title,text,url};
      if(navigator.canShare){
        const activity=savedLooks().find(entry=>entry.id===last.request_id)?.activity||title(state.config);
        const files=[cardFile(...cardArguments(last,activity))];
        if(navigator.canShare({files}))payload.files=files;
      }
      await navigator.share(payload);
    }
    else await navigator.clipboard.writeText(text+' '+url);
    const shared=await request('/api/game/share',{user_id:uid,activity_id:aid,play_id:last.play_id});
    $('share-note').textContent=(navigator.share?'分享已完成。':'分享文案和活动链接已复制。')+
      (shared.granted?'本次增加 '+shared.granted+' 次机会。':'本次无新增机会。');
    state.remaining_chances=shared.remaining_chances;await fetchState();render();
  }catch(error){$('share-note').textContent=error.name==='AbortError'?'已取消分享。':error.message;}
  finally{busy=false;limits();}
};
window.addEventListener('focus',load);
window.addEventListener('storage',e=>{if(['last','pending','album','styling'].some(k=>e.key===key(k)))load();});
setInterval(()=>{if(!document.hidden)load();},30000);
initialOutfit.forEach((id,i)=>reel(i,id));fitting.show(initialOutfit);
load();
