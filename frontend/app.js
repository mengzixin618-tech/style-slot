import * as api from './game-api.js';
const el=id=>document.getElementById(id);
const game=new URL('./ai-fitting.html',location.href);
game.search=location.search;game.searchParams.set('demo','1');
if(location.hash==='#studio')game.searchParams.delete('lang');
if(location.hash!=='#studio')location.replace(game.href);
el('nav-game').href=el('to-game').href=game.href;
const fields = {title:'title-field',dailyLimit:'limit',probability:'prob',stock:'stock'};
const labels = {title:'活动名称',dailyLimit:'每日次数',probability:'中奖概率（%）',stock:'总库存'};
let current, draft, baseVersion;
const setText = (id,text) => {el(id).textContent=text;};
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
    summary.textContent=data.title+' · 每日 '+data.dailyLimit+' 次 · 模拟券 '+data.probability+'%，共 '+data.stock+' 份';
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

function refresh(){current=api.getActivity();renderStudio();}
window.addEventListener('storage',event=>{if(event.key===api.stateKey(api.market))refresh();});
refresh();
