import {$,element} from './client.js';
import {accessoryGroups,accessoryProducts,fitAccessories} from './accessories.js';
import {itemAt,registerItems} from './wardrobe.js';
import {localize,markets,t} from './store-locale.js';
import {connectProductZoom} from './product-zoom.js';

const labels={top:'tops',bottom:'bottoms',shoes:'shoes',accessories:'accessories'};
export const slots=['top','bottom','shoes'];
export const featured=['C004','C002','C028'];
const itemOrder='C003 C004 C007 C008 C010 C011 C013 C014 C015 C017 C018 C002 C006 C012 C016 C025 C026 C027 C028 C029 C030 C033 C036 C031 C035 C039 C040 C041'.split(' ');
const localNames={
  fr:'Cardigan en maille avoine|Chemise en satin vert forêt|Doudoune courte bleu marine|Top à sequins caramel|Manteau long rose poudré|T-shirt épais vert forêt|Chemise Oxford bleu grisé|Sweat à capuche bleu marine|Blouson léger avoine|Chemise ample en lin rose|Polo en maille ivoire|Pantalon large taille haute bordeaux|Jupe longue plissée vert forêt|Pantalon cargo bleu marine|Jean droit caramel|Baskets épaisses gris clair|Escarpins pointus avoine|Chaussons duveteux roses|Bottines Chelsea rose poudré|Sandales tressées lavande|Baskets de course gris clair|Carré satiné vert forêt|Boucles à perles vert forêt|Grand cabas bordeaux|Montre en métal lavande|Legging de yoga taille haute gris clair|T-shirt de sport lavande à séchage rapide|Veste de protection solaire moutarde',
  es:'Cárdigan de punto avena|Camisa de satén verde bosque|Chaqueta acolchada corta azul marino|Top de lentejuelas caramelo|Abrigo largo rosa empolvado|Camiseta gruesa verde bosque|Camisa Oxford azul grisáceo|Sudadera con capucha azul marino|Bomber ligero avena|Camisa amplia de lino rosa|Polo tejido marfil|Pantalón ancho de tiro alto burdeos|Falda larga plisada verde bosque|Pantalón cargo azul marino|Jeans rectos caramelo|Tenis de suela gruesa gris claro|Zapatos de tacón bajo avena|Pantuflas afelpadas rosas|Botines Chelsea rosa empolvado|Sandalias trenzadas lavanda|Tenis de correr gris claro|Pañuelo satinado verde bosque|Aretes de perlas verde bosque|Bolso tote grande burdeos|Reloj metálico lavanda|Leggings de yoga gris claro de cintura alta|Camiseta deportiva lavanda de secado rápido|Chaqueta solar mostaza',
  ja:'オートミールのニットカーディガン|深緑のサテンシャツ|ネイビーのショートダウン|キャラメル色のスパンコールトップス|淡いピンクのロングコート|深緑の厚手Tシャツ|くすみブルーのオックスフォードシャツ|ネイビーのパーカー|オートミールのライトブルゾン|淡いピンクのリネンシャツ|アイボリーのニットポロ|ボルドーのハイウエストワイドパンツ|深緑のプリーツマキシスカート|ネイビーのカーゴジョガー|キャラメル色のストレートジーンズ|ライトグレーの厚底スニーカー|オートミールのポインテッドパンプス|ピンクのふわふわスリッパ|淡いピンクのチェルシーブーツ|ラベンダーの編みサンダル|ライトグレーのランニングシューズ|深緑のサテンスカーフ|深緑のパールイヤリング|ボルドーの大容量トートバッグ|ラベンダーのメタルウォッチ|ライトグレーのハイライズヨガレギンス|ラベンダーの速乾トレーニングTシャツ|マスタード色のUVジャケット',
  ar:'كارديغان محبوك بلون الشوفان|قميص ساتان أخضر داكن|سترة مبطنة قصيرة كحلية|توب ترتر بلون الكراميل|معطف طويل وردي فاتح|تي شيرت سميك أخضر داكن|قميص أكسفورد أزرق باهت|هودي كحلي|سترة خفيفة بلون الشوفان|قميص كتان واسع وردي|بولو محبوك عاجي|بنطال واسع بخصر عالٍ عنابي|تنورة طويلة بطيات خضراء داكنة|بنطال كارغو كحلي|جينز مستقيم بلون الكراميل|حذاء رياضي سميك رمادي فاتح|حذاء مدبب منخفض الكعب|خف وردي ناعم|بوت تشيلسي وردي فاتح|صندل مضفّر لافندر|حذاء جري رمادي فاتح|وشاح ساتان أخضر داكن|أقراط لؤلؤ أخضر داكن|حقيبة كبيرة عنابية|ساعة معدنية بلون اللافندر|بنطال يوغا رمادي فاتح بخصر مرتفع|قميص رياضي لافندر سريع الجفاف|سترة خردلية للوقاية من الشمس'
};
const translated=Object.fromEntries(Object.entries(localNames).map(([lang,line])=>[lang,line.split('|')]));
const colorWords={
  '芥末黄':['Mustard','Moutarde','Mostaza','マスタード','خردلي'],
  '燕麦色':['Oatmeal','Avoine','Avena','オートミール','شوفاني'],'墨绿':['Forest green','Vert forêt','Verde bosque','深緑','أخضر داكن'],
  '藏青':['Navy','Bleu marine','Azul marino','ネイビー','كحلي'],'焦糖':['Caramel','Caramel','Caramelo','キャラメル','كراميل'],
  '浅粉':['Blush','Rose poudré','Rosa empolvado','淡いピンク','وردي فاتح'],'雾霾蓝':['Dusty blue','Bleu grisé','Azul grisáceo','くすみブルー','أزرق باهت'],
  '象牙白':['Ivory','Ivoire','Marfil','アイボリー','عاجي'],'酒红':['Burgundy','Bordeaux','Burdeos','ボルドー','عنابي'],
  '浅灰':['Light grey','Gris clair','Gris claro','ライトグレー','رمادي فاتح'],'薰衣草紫':['Lavender','Lavande','Lavanda','ラベンダー','لافندر']
};
export function productName(item){
  if(localize.language.startsWith('zh'))return item.name_zh||item.name;
  return translated[localize.language]?.[itemOrder.indexOf(item.item_id||item.id)]||item.name_en||item.name;
}
const productColor=item=>localize.language.startsWith('zh')?item.color:
  colorWords[item.color]?.[['en','fr','es','ja','ar'].indexOf(localize.language)]||colorWords[item.color]?.[0]||item.color;
const imageUrl=item=>new URL(`./assets/products/${item.item_id}.webp`,import.meta.url).href;
const accessoryView={ear:'ear',neck:'neck',socks:'feet',bag:'full',wrist:'hand',hair:'face',eyes:'face'};
const profiles={mei:'Mei',aisha:'Aisha',kenji:'Kenji'};
let data;
export async function loadCatalog(){
  if(!data)data=fetch('./assets/catalog.json').then(r=>{if(!r.ok)throw Error('Missing catalog');return r.json();}).catch(error=>{data=null;throw error;});
  const catalog=await data;
  slots.forEach(slot=>registerItems(catalog[slot]));
  return catalog;
}
function setParameter(key,value){
  const url=new URL(location.href);
  if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);
  history.replaceState(null,'',url);
}
const addOption=(node,value,label)=>{const o=new Option(label,value);node.add(o);};

export function connectStore({demo,onLanguage,onMarket,onStyle,onTry}){
  const zoomPhoto=connectProductZoom();
  const canvas=$('model'),stage=$('stage-status'),poster=$('stage-poster');
  const renderedCards=new Map();
  let catalog,filter='all',limit=5,opened,orientation=0,zoom=1,view='full',drag,raf;
  let ids=featured,look=fitAccessories({ear:'pearl'}),model='mei',currentItems=[];
  let renderer,setup,revision=0;
  let disabled=false,assetsReady=false;
  function needRenderer(){
    if(!setup)setup=import('./fashion-3d.js').then(({createFashionStudio})=>createFashionStudio(canvas))
      .catch(error=>{setup=null;throw error;});
    return setup;
  }
  function draw(){
    if(!renderer||!assetsReady)return;
    const box=canvas.getBoundingClientRect(),dpr=Math.min(2,Math.max(devicePixelRatio||1,1.5),
      1920/Math.max(1,box.width,box.height));
    renderer.render(box.width*dpr,box.height*dpr,view,orientation,zoom);
    canvas.setAttribute('aria-valuenow',String(Math.round((orientation%360+360)%360)%360));
  }
  function schedule(){
    if(raf)return;
    raf=requestAnimationFrame(()=>{raf=0;draw();});
  }
  async function renderModel(){
    const version=++revision;
    canvas.setAttribute('aria-busy','true');
    stage.textContent=t('loading3d');stage.hidden=false;
    try{
      renderer=await needRenderer();
      await renderer.setLook(ids.map((id,i)=>itemAt(i,id)),look,model);
      if(version!==revision)return;
      stage.hidden=true;assetsReady=true;poster.hidden=true;
      canvas.setAttribute('aria-busy','false');draw();
    }catch(error){
      if(version!==revision)return;
      console.warn('3D viewer:',error?.message);
      assetsReady=false;
      canvas.setAttribute('aria-busy','false');
      stage.textContent=t('webglFailed');stage.hidden=false;canvas.removeAttribute('data-rendered');poster.hidden=false;
    }
  }
  function focus(next){
    const angles={face:-12,feet:26,hand:40,ear:45};
    view=next;zoom=1;orientation=angles[next]||0;
    const activeButton={ear:'face',neck:'fabric'}[view]||view;
    for(const button of $('view-tools').querySelectorAll('[data-view]'))button.setAttribute('aria-pressed',String(button.dataset.view===activeButton));
    schedule();
  }
  function scale(factor){zoom=Math.max(.76,Math.min(2.25,zoom*factor));schedule();}
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,orientation};canvas.setPointerCapture(e.pointerId);canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerId===drag?.id){orientation=drag.orientation+(e.clientX-drag.x)*1.14;schedule();}
  });
  for(const edge of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(edge,()=>{
    drag=null;canvas.classList.remove('dragging');
  });
  canvas.addEventListener('keydown',e=>{
    if(e.key==='Home'){focus('full');e.preventDefault();}
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){orientation+=(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?45:15);schedule();e.preventDefault();}
    if(e.key==='+'||e.key==='-'){scale(e.key==='+'?1.15:1/1.15);e.preventDefault();}
  });
  canvas.addEventListener('wheel',e=>{if(e.ctrlKey){e.preventDefault();scale(e.deltaY<0?1.12:1/1.12);}},{passive:false});
  canvas.setAttribute('role','slider');canvas.setAttribute('aria-valuemin','0');canvas.setAttribute('aria-valuemax','359');
  new ResizeObserver(schedule).observe(canvas);
  $('view-tools').onclick=e=>{const value=e.target.closest('[data-view]')?.dataset.view;if(value)focus(value);};
  $('reset-look').onclick=()=>focus('full');
  $('zoom-in').onclick=()=>scale(1.17);$('zoom-out').onclick=()=>scale(1/1.17);
  const initialView=new URLSearchParams(location.search).get('view');
  if(['face','hand','fabric','feet','ear'].includes(initialView))focus(initialView);

  function styleSettings(){
    const accessories=accessoryGroups.map(({key,choices})=>{
      const field=element('fieldset'),legend=element('legend',t(key));field.append(legend);
      for(const [value] of choices){
        const label=value==='none'?'noSelection':value==='bun'?'original':value==='wave'?'chestnut':value;
        const b=element('button',t(label));b.type='button';b.dataset.group=key;b.dataset.item=value;b.disabled=disabled;
        b.setAttribute('aria-pressed',String(look[key]===value));
        b.onclick=()=>{onStyle({...look,[key]:value},model);focus(accessoryView[key]);};
        field.append(b);
      }
      return field;
    });
    $('accessories').replaceChildren(...accessories);
    $('models').replaceChildren(...Object.entries(profiles).map(([id,name])=>{
      const button=element('button',undefined,'model-choice');button.dataset.model=id;button.type='button';button.disabled=disabled;
      button.setAttribute('aria-pressed',String(model===id));
      const img=element('img');img.src='./assets/looks/'+id+'.webp';img.alt='';
      button.append(img,element('span',name));button.onclick=()=>onStyle(look,id);
      return button;
    }));
  }
  $('language').onchange=()=>{localize.explicit=$('language').value;setParameter('lang',localize.explicit);onLanguage();};
  for(const [id,market] of Object.entries(markets))addOption($('market'),id,market.label);
  $('market-control').hidden=!demo;$('market-chip').hidden=demo;$('preview-mode').hidden=!demo;
  $('market').onchange=()=>{setParameter('market',$('market').value);onMarket($('market').value);};
  if(demo){$('studio-link').hidden=true;$('home-link').href='./index.html?demo=1';}

  function makeCard(item){
    const button=element('button',undefined,'piece'),img=element('img',undefined,'piece-photo');
    const cat=element('span',undefined,'piece-category'),name=element('span',undefined,'piece-name'),price=element('bdi',undefined,'piece-price');
    img.alt='';button.type='button';button.append(img,cat,name,price);
    const update=product=>{
      img.src=imageUrl(product);cat.textContent=t(labels[product.slot_type]);name.textContent=productName(product);
      price.textContent=localize.amount(product.price_usd,product.currency);
      button.onclick=()=>openProduct(product);button.dataset.sku=product.item_id;button.title=name.textContent;
    };
    update(item);return {button,update};
  }
  function renderCards(items){
    currentItems=items;
    items.forEach((item,i)=>{
      const chosen=renderedCards.get(i)||makeCard(item);
      chosen.update(item);renderedCards.set(i,chosen);
    });
    $('reels').replaceChildren(...Array.from(renderedCards.values()).map(c=>c.button));
  }
  function renderShop(){
    const categories=['all',...Object.keys(labels),'saved'];
    $('shop-filters').replaceChildren(...categories.map(key=>{
      const b=element('button',t(labels[key]||'all'));b.type='button';b.setAttribute('aria-pressed',String(filter===key));
      b.onclick=()=>selectFilter(key);return b;
    }));
    if(!catalog)return;
    const front=['C040','C039','C031','C003','C026'];
    const allItems=Object.values(catalog).flat();
    const saved=filter==='saved'?new Set(JSON.parse(localStorage.getItem('style-slot.saved-products')||'[]')):null;
    const all=filter==='all'?allItems.sort((a,b)=>(front.includes(a.item_id)?front.indexOf(a.item_id):99)-(front.includes(b.item_id)?front.indexOf(b.item_id):99)):
      saved?allItems.filter(item=>saved.has(item.item_id)):catalog[filter];
    const empty={en:'Save a product from its details to keep it here.',zh:'在商品详情收藏单品后，它会出现在这里。',fr:'Ajoutez un produit aux favoris depuis sa fiche.',ja:'商品詳細から保存したアイテムが表示されます。',es:'Guarda un producto desde su ficha para verlo aquí.',ar:'احفظ منتجًا من صفحة تفاصيله ليظهر هنا.'};
    $('shop-grid').replaceChildren(...(all.length?all.slice(0,limit).map(item=>makeCard(item).button):[element('p',empty[localize.language]||empty.en,'product-meta')]));
    $('more-products').hidden=all.length<=limit;
  }
  function selectFilter(key){filter=key;limit=5;renderShop();}
  $('more-products').onclick=()=>{limit+=10;renderShop();};
  for(const a of document.querySelectorAll('[data-category-link]'))a.onclick=()=>selectFilter(a.dataset.categoryLink);
  $('close-product').onclick=()=>$('product-dialog').close();
  $('product-dialog').onclick=e=>{if(e.target===$('product-dialog'))$('product-dialog').close();};
  function openProduct(item){
    opened=item;
    const picture=$('product-image');picture.src=imageUrl(item);picture.alt=productName(item);
    const large=new URL('./assets/products/detail/'+item.item_id+'.webp',import.meta.url).href;
    picture.srcset=imageUrl(item)+' 560w, '+large+' 1568w';picture.sizes='(max-width:440px) 90vw, 400px';
    zoomPhoto(large,productName(item));
    const title=element('h3',productName(item)),type=element('small',t(labels[item.slot_type]),'product-meta');
    const price=element('bdi',localize.amount(item.price_usd,item.currency),'piece-price');
    const row=(label,value)=>{const div=element('div',undefined,'product-body-row');div.append(element('span',label),element('bdi',value));return div;};
    $('product-body').replaceChildren(type,title,price,row(t('sku'),item.item_id),row(t('color'),productColor(item)),element('p',t('displayAsset'),'product-meta'));
    $('try-product').disabled=disabled;
    const list=JSON.parse(localStorage.getItem('style-slot.saved-products')||'[]');
    $('save-product').textContent=t(list.includes(item.item_id)?'savedItem':'saveProduct');
    if(!$('product-dialog').open)$('product-dialog').showModal();
  }
  $('try-product').onclick=()=>{
    if(!opened||disabled)return;
    $('product-dialog').close();
    if(accessoryProducts[opened.item_id]){
      const [type,value]=accessoryProducts[opened.item_id];onStyle({...look,[type]:value},model);focus(accessoryView[type]);
    }else{
      onTry(opened.item_id,opened.slot_type);focus({top:'fabric',bottom:'bottom',shoes:'feet'}[opened.slot_type]);
    }
    if(matchMedia('(max-width: 740px)').matches)$('fitting').scrollIntoView({block:'start'});
  };
  $('save-product').onclick=()=>{
    if(!opened)return;
    const before=JSON.parse(localStorage.getItem('style-slot.saved-products')||'[]');
    const saved=new Set(before);
    if(saved.has(opened.item_id))saved.delete(opened.item_id);else saved.add(opened.item_id);
    localStorage.setItem('style-slot.saved-products',JSON.stringify([...saved]));
    $('save-product').textContent=t(saved.has(opened.item_id)?'savedItem':'saveProduct');
    if(filter==='saved')renderShop();
  };
  return {
    catalog(value){catalog=value;renderShop();},
    setLanguage(){
      localize.apply();
      const selector=$('language');
      selector.replaceChildren();
      for(const [id,label] of localize.options)addOption(selector,id,label);
      selector.value=localize.selection;$('market').value=localize.region;$('market-chip').textContent=localize.region;
      $('model').setAttribute('aria-label',t('fitting'));styleSettings();renderShop();
      if(currentItems.length)renderCards(currentItems);
      if(opened&&$('product-dialog').open)openProduct(opened);
    },
    show(items,appearance,profile){
      const nextIds=items.map(item=>item.item_id);
      const nextLook=fitAccessories(appearance),nextModel=Object.hasOwn(profiles,profile)?profile:'mei';
      const changed=JSON.stringify([ids,look,model])!==JSON.stringify([nextIds,nextLook,nextModel]);
      ids=nextIds;look=nextLook;model=nextModel;renderCards(items);
      if(changed||!assetsReady){styleSettings();renderModel();}
    },
    setDisabled(value){
      if(value===disabled)return;
      disabled=value;
      for(const b of document.querySelectorAll('#models button,#accessories button,#try-product'))b.disabled=value;
    }
  };
}
