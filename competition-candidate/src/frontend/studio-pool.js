import {$,element} from './client.js';

const slots={top:'上衣',bottom:'下装',shoes:'鞋履',dress:'连衣裙',socks:'袜子',acc:'配饰',accessories:'配饰'};
let products=[], looks={}, selected={}, metadata={}, visible=[];

function changed(){
  render();
  $('edit').dispatchEvent(new CustomEvent('input',{bubbles:true,detail:{group:'products'}}));
}
function option(value,text){const node=element('option',text);node.value=value;return node;}
export function initPool(catalog){
  products=catalog.products;looks=catalog.looks;
  $('pool-look').replaceChildren(...Object.keys(looks).map(k=>option(k,k+' · '+looks[k].map(id=>products.find(p=>p.id===id)?.name).join(' / '))));
  $('pool-filter-look').replaceChildren(option('','全部'),...Object.keys(looks).map(k=>option(k,k)));
}
export function fillPool(cfg){
  const pool=cfg.gameplay_rules?.product_pool;
  $('pool-panel').hidden=cfg.gameplay!=='style_slot';
  $('pool-enabled').checked=!!pool;
  selected=new Set(pool?.photo??products.map(p=>p.id));
  metadata=structuredClone(pool?.metadata||{});
  $('pool-json').value='';$('pool-file').value='';$('pool-message').textContent='';
  render();
}
export function previewSelection(cfg){
  const pool=cfg.gameplay_rules?.product_pool;
  const matches=Object.entries(looks).filter(([,ids])=>!pool||ids.every(id=>pool.photo.includes(id)));
  return {id:matches[0]?.[0],looks:matches.length};
}
export function getPool(){
  if(!$('pool-enabled').checked || $('pool-panel').hidden)return null;
  return {photo:[...selected].sort(),metadata:structuredClone(metadata)};
}
function render(){
  const enabled=$('pool-enabled').checked;
  $('pool-editor').hidden=!enabled;
  if(!enabled){
    $('pool-summary').textContent=`默认写实商品池 · ${products.length} 件 · ${Object.keys(looks).length} 套造型`;
    return;
  }
  const slotSelect=$('pool-slot'), lastSlot=slotSelect.value;
  const items=products;
  slotSelect.replaceChildren(option('','全部'),...[...new Set(items.map(p=>p.slot))].map(s=>option(s,slots[s]||s)));
  if([...slotSelect.options].some(o=>o.value===lastSlot))slotSelect.value=lastSlot;
  const term=$('pool-search').value.trim().toLowerCase(),market=$('pool-market').value.trim().toUpperCase(),season=$('pool-season').value.trim();
  const look=looks[$('pool-filter-look').value],tag=$('pool-tags').value.trim().toLowerCase();
  visible=items.map(p=>({...p,...metadata[p.id]})).filter(p=>{
    if(look&&!look.includes(p.id))return false;
    if(tag&&!(p.tags||[]).join(' ').toLowerCase().includes(tag))return false;
    if(slotSelect.value && p.slot!==slotSelect.value)return false;
    if(term && ![p.id,p.sku,p.name].join(' ').toLowerCase().includes(term))return false;
    if(market && !p.markets?.includes(market))return false;
    if(season && !p.season?.includes(season))return false;
    const stock=$('pool-stock').value;
    if(stock && stock!==(p.available===undefined?'unknown':p.available?'yes':'no'))return false;
    for(const [id,min] of [['pool-min',true],['pool-max',false]]){
      if($(id).value!=='' && (p.price_usd==null || (min?p.price_usd<$(id).valueAsNumber:p.price_usd>$(id).valueAsNumber)))return false;
    }
    return true;
  });
  const list=visible.map(p=>{
    const row=element('label',undefined,'pool-check'), checkbox=element('input');
    checkbox.type='checkbox';checkbox.checked=selected.has(p.id);checkbox.dataset.product=p.id;
    checkbox.onchange=()=>{if(checkbox.checked)selected.add(p.id);else selected.delete(p.id);updateSummary();$('edit').dispatchEvent(new Event('input',{bubbles:true}));};
    const caption=element('span',p.name);caption.append(element('small',[p.id,p.price_usd==null?'价格未标注':'USD '+p.price_usd,p.season,...(p.markets||[]),p.available===undefined?'':p.available?'可售':'停售'].filter(Boolean).join(' · ')));
    const photo=element('img',undefined,'pool-thumb');
    photo.src='./assets/ai-wardrobe/'+p.photo_key+'.webp';
    photo.loading='lazy';
    photo.width=44;
    photo.height=44;
    photo.alt='';
    caption.title=p.description||'';
    row.append(checkbox,photo,caption);return row;
  });
  $('pool-list').replaceChildren(...(list.length?list:[element('p','没有匹配商品；未标注的资料可通过导入补齐。')]));
  updateSummary();
}
function updateSummary(){
  const candidates=Object.entries(looks).map(([id,items])=>({id,missing:items.filter(k=>!selected.has(k))}));
  const matches=candidates.filter(l=>!l.missing.length).length;
  let caption='筛选匹配 '+visible.length+' 件 · 写实已选 '+selected.size+' 件 · 可用整套造型 '+matches+' 套';
  if(!matches && candidates.length){
    const nearest=candidates.reduce((a,b)=>a.missing.length<=b.missing.length?a:b);
    caption+='。最接近的 '+nearest.id+' 还缺 '+nearest.missing.map(id=>products.find(p=>p.id===id).name).join('、')+'。';
  }
  $('pool-summary').textContent=caption;
}
$('pool-panel').addEventListener('input',ev=>{ev.stopPropagation();if(['pool-slot','pool-search','pool-market','pool-season','pool-stock','pool-min','pool-max','pool-tags','pool-filter-look'].includes(ev.target.id))render();});
$('pool-enabled').onchange=changed;
for(const [id,add] of [['pool-all',true],['pool-none',false]]){
  $(id).onclick=()=>{const set=selected;for(const p of visible){if(add)set.add(p.id);else set.delete(p.id);}changed();};
}
$('pool-add-look').onclick=()=>{for(const id of looks[$('pool-look').value])selected.add(id);changed();};
$('pool-template').onclick=()=>{$('pool-json').value=JSON.stringify(getPool(),null,2);};
$('pool-file').onchange=async()=>{
  try{const f=$('pool-file').files[0];if(!f)return;if(f.size>120000)throw Error('清单文件过大。');$('pool-json').value=await f.text();$('pool-message').textContent='文件已读取，点击应用导入清单。';}
  catch(e){$('pool-message').textContent=e.message;}
};
$('pool-import').onclick=()=>{
  try{
    const p=JSON.parse($('pool-json').value);
    if(!p||Object.keys(p).some(k=>!['photo','metadata'].includes(k)))throw Error('清单字段无效。');
    if(!Array.isArray(p.photo)||p.photo.some(id=>!products.some(item=>item.id===id))||new Set(p.photo).size!==p.photo.length)throw Error('请提供有效且无重复编号的 photo 商品清单。');
    if(p.metadata!=null&&(typeof p.metadata!=='object'||Array.isArray(p.metadata)))throw Error('商品资料格式无效。');
    for(const [id,m] of Object.entries(p.metadata||{})){
      if(!products.some(item=>item.id===id)||!m||typeof m!=='object'||Array.isArray(m)||
        Object.keys(m).some(key=>!['markets','season','price_usd','available'].includes(key))){
        throw Error('未知商品或不支持的资料字段：'+id);
      }
      if(m.markets!==undefined&&(!Array.isArray(m.markets)||m.markets.length>100||
        m.markets.some(code=>typeof code!=='string'||!code.length||code.length>12))){
        throw Error(id+' 的市场须为站点代码列表。');
      }
      if(m.season!==undefined&&(typeof m.season!=='string'||m.season.length>40)){
        throw Error(id+' 的季节格式无效。');
      }
      if(m.price_usd!==undefined&&(!Number.isFinite(m.price_usd)||m.price_usd<0||m.price_usd>10000000)){
        throw Error(id+' 的美元价格无效。');
      }
      if(m.available!==undefined&&typeof m.available!=='boolean'){
        throw Error(id+' 的可售状态必须为 true 或 false。');
      }
    }
    selected=new Set(p.photo);metadata=p.metadata||{};changed();$('pool-message').textContent='已应用到草稿，校验通过后可发布。';
  }catch(e){$('pool-message').textContent=e.message;}
};
