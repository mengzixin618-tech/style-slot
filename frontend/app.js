import * as api from './game-api.js';
import {wardrobe,categories,initialOutfit,itemAt} from './wardrobe.js';
import {drawThumb,saveCard} from './illustration.js';
import {bindFittingRoom} from './fitting-room.js';

const el = id => document.getElementById(id);
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
const pendingKey = 'style-slot.pending.v1';
const fields = {title:'title-field',dailyLimit:'limit',probability:'prob',stock:'stock'};
const labels = {title:'活动名称',dailyLimit:'每日次数',probability:'中奖概率（%）',stock:'总库存'};
let current, draft, baseVersion, shownPlay;
let spinning=false;
const pending = () => sessionStorage.getItem(pendingKey);
const setText = (id,text) => {el(id).textContent=text;};
const fitting=bindFittingRoom(look=>{
  current.styling=look;
  if(shownPlay)shownPlay.accessories=look;
  try{api.setStyling(look,shownPlay?.play_id);}
  catch{setText('notice','本机未能保存试戴选择。');}
});
const thumbs = wardrobe.map((pool,i) => {
  const cell=document.createElement('div');cell.className='reel';
  const category=document.createElement('small');category.textContent=categories[i];
  const picture=document.createElement('canvas');picture.width=360;picture.height=280;
  picture.setAttribute('aria-hidden','true');
  const name=document.createElement('b');
  cell.append(category,picture,name);el('reels').append(cell);
  return {cell,picture,name};
});
function reel(i,id){
  drawThumb(thumbs[i].picture,i,id);
  thumbs[i].name.textContent=itemAt(i,id).name;
}
function renderGame(){
  shownPlay=current.last;
  const outfit=shownPlay?.outfit ?? initialOutfit;
  outfit.forEach((id,i)=>reel(i,id));
  fitting.show(outfit,shownPlay?shownPlay.accessories:current.styling);
  fitting.setDisabled(spinning||!!pending());
  const cfg=current.config;
  setText('event-name',cfg.title);
  setText('left',current.remaining);
  setText('rules-text','每天可玩 '+cfg.dailyLimit+' 次（纽约时间零点更新），完成一轮可抽一次。');
  setText('odds',cfg.probability+'% · 余 '+(cfg.stock-current.issued)+' / '+cfg.stock+' 份');
  setText('look-no',shownPlay?'LOOK '+String(shownPlay.number).padStart(3,'0'):'预览造型');
  setText('look-small',shownPlay?shownPlay.activity:'穿搭预览');
  setText('look-title',shownPlay?api.caption(shownPlay).title:'街头蓝调');
  el('result').hidden=!shownPlay;
  if(shownPlay){
    setText('comment',api.caption(shownPlay).text);
    setText('award',shownPlay.prize_id?'抽奖结果 · 获得模拟 5 美元券，已记入本轮记录。':'抽奖结果 · 本次未中奖，你的穿搭卡已保存。');
  }
  el('spin').disabled=spinning || !!pending() || current.remaining===0;
  el('recover').hidden=!pending() || spinning;
  setText('notice',pending()?'正在确认本轮结果。':current.remaining===0?'今日次数已用完，纽约时间零点后再来。':'');
}
async function refreshGame(){
  current=await api.getActivity();renderGame();
}
async function spin(){
  if(spinning || pending())return;
  spinning=true;fitting.setDisabled(true);el('spin').disabled=true;el('result').hidden=true;
  const id=crypto.randomUUID();
  sessionStorage.setItem(pendingKey,id);
  setText('notice','滚轮转动中…');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let active=[true,true,true], tick=0;
  thumbs.forEach(t=>t.cell.classList.add('rolling'));
  const timer=reduced?null:setInterval(()=>{
    active.forEach((on,i)=>{if(on)reel(i,wardrobe[i][(tick+i)%wardrobe[i].length].id);});tick++;
  },100);
  try{
    const play=await api.startPlay(id);
    for(let i=0;i<3;i++){
      if(!reduced)await wait(115);
      active[i]=false;thumbs[i].cell.classList.remove('rolling');reel(i,play.outfit[i]);
    }
    sessionStorage.removeItem(pendingKey);
  }catch(error){
    setText('notice',error.message);el('recover').hidden=false;
  }finally{
    clearInterval(timer);thumbs.forEach(t=>t.cell.classList.remove('rolling'));
    spinning=false;
    if(!pending())await refreshGame();
    else el('spin').disabled=true;
  }
}
async function recover(){
  const id=pending();if(!id)return;
  el('recover').disabled=true;
  try{
    const play=await api.getPlay(id);
    sessionStorage.removeItem(pendingKey);
    await refreshGame();
    setText('notice',play?'已找回本轮记录。':'本机没有该轮记录，请查看剩余次数后重新参与。');
  }catch(error){setText('notice',error.message);}
  finally{el('recover').disabled=false;}
}
function fillEditor(cfg){
  for(const [key,id] of Object.entries(fields))el(id).value=cfg[key];
}
function resetPreview(message='编辑后点击“预览修改”，核对差异再发布。'){
  draft=null;el('publish').disabled=true;setText('preview',message);
}
function preview(){
  const data={title:el('title-field').value.trim(),dailyLimit:el('limit').valueAsNumber,
    probability:el('prob').valueAsNumber,stock:el('stock').valueAsNumber};
  try{
    api.validate(data,current.issued);
    const diff=Object.keys(fields).filter(key=>data[key]!==current.config[key]);
    if(!diff.length){resetPreview('草稿与当前版本相同。');return;}
    el('preview').replaceChildren();
    const summary=document.createElement('p');
    summary.textContent=data.title+' · 每日 '+data.dailyLimit+' 次 · 5 美元券 '+data.probability+'%，共 '+data.stock+' 份';
    el('preview').append(summary);
    const list=document.createElement('ul');
    for(const key of diff){
      const li=document.createElement('li');
      li.textContent=labels[key]+'：'+current.config[key]+' → '+data[key];list.append(li);
    }
    el('preview').append(list);draft=data;baseVersion=current.config.version;el('publish').disabled=false;
  }catch(error){resetPreview(error.message);}
}
function renderStudio(){
  fillEditor(current.config);resetPreview();setText('studio-note','');
  setText('live-version','当前生效 · V'+current.config.version+' · 本机玩家今日已用 '+current.used+' 次');
  el('scenario').value=current.scenario;
  const history=el('history');history.replaceChildren();
  for(const cfg of [...current.versions].reverse()){
    const row=document.createElement('div');row.className='history-row';
    const summary=document.createElement('span');summary.textContent='V'+cfg.version+' · '+cfg.title+' · 每日 '+cfg.dailyLimit+' 次';
    row.append(summary);
    if(cfg.version!==current.config.version){
      const button=document.createElement('button');button.className='secondary';button.textContent='预览回滚';
      button.addEventListener('click',()=>{fillEditor(cfg);preview();});row.append(button);
    }
    history.append(row);
  }
}
async function navigate(){
  const studio=location.hash==='#studio';
  el('game').hidden=studio;el('studio').hidden=!studio;
  el('nav-game').setAttribute('aria-current',studio?'false':'page');
  el('nav-studio').setAttribute('aria-current',studio?'page':'false');
  current=await api.getActivity();
  if(studio)renderStudio();
  else if(!spinning){
    renderGame();if(pending()){el('result').hidden=true;setText('notice','上次参与的状态待确认，请查询本轮结果。');}
  }
}
el('spin').addEventListener('click',spin);
el('recover').addEventListener('click',recover);
el('save').addEventListener('click',()=>{if(shownPlay)saveCard(shownPlay,api.caption(shownPlay));});
el('editor').addEventListener('input',()=>resetPreview());
el('editor').addEventListener('submit',event=>{event.preventDefault();preview();});
el('parse').addEventListener('click',()=>{
  const match=el('prompt').value.trim().match(/^(?:请)?(?:把|将)?(?:每日|每天)(?:免费|基础)?(?:参与)?次数(?:改为|改成|调整为|设为)\s*(\d+)\s*次[。！]?$/);
  if(!match){resetPreview('请使用“把每日次数改为 3 次”，或直接编辑表单。');return;}
  el('limit').value=match[1];preview();
});
el('publish').addEventListener('click',async()=>{
  if(!draft)return;
  el('publish').disabled=true;
  try{
    await api.publish(draft,baseVersion);current=await api.getActivity();renderStudio();
    setText('studio-note','已发布 V'+current.config.version+'。回到游戏即可查看。');
  }catch(error){
    current=await api.getActivity();
    setText('live-version','当前生效 · V'+current.config.version);
    resetPreview(error.message);
  }
});
el('scenario').addEventListener('change',async()=>{
  await api.setScenario(el('scenario').value);setText('studio-note','已设置下一轮模拟场景。');
});
window.addEventListener('hashchange',navigate);
window.addEventListener('storage',event=>{
  if(event.key?.startsWith('style-slot.mock.') && !spinning && !pending() && location.hash!=='#studio')refreshGame();
});
window.addEventListener('focus',()=>{if(!spinning && !pending() && location.hash!=='#studio')refreshGame();});
// 挂着页面跨越站点午夜时也刷新当天次数。
setInterval(()=>{if(!document.hidden && !spinning && !pending() && location.hash!=='#studio')refreshGame();},30000);
navigate().catch(()=>setText('notice','无法读取本机数据，请允许浏览器使用本地存储后刷新。'));
