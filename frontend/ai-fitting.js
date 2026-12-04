(async function startFittingRoom(){
  'use strict';
  const byId=id=>document.getElementById(id);
  const url=new URL(location.href), portable=Boolean(window.photoPack);
  const base='./assets/ai-wardrobe/';
  const data=portable?window.photoPack.catalog:await fetch(base+'catalog.json').then(res=>{
    if(!res.ok)throw Error('Catalog unavailable');return res.json();
  });
  const imageFile=file=>portable?window.photoPack.files[file]:base+file;
  const frameFile=(look,index)=>imageFile(look.id+'-'+index+'.webp');
  const strings={
    zh:{previous:'回看活动造型',note:'搭配点评',share:'分享活动造型',copied:'造型文案已复制',bonus:'额外次数',fitting:'试衣间',wardrobe:'商品衣橱',saved:'收藏',collection:'我的造型',drag:'左右拖动查看',spin:'随机试搭 ↻',save:'收藏造型',savedLook:'已收藏 ✓',card:'下载造型卡 ↓',source:'SHEIN 商品页 ↗',try:'保留此件，随机搭配',all:'全部',top:'上衣与外套',bottom:'下装',shoes:'鞋履',socks:'袜子',acc:'包袋与帽饰',dress:'连衣裙',full:'全身',torso:'上身',legs:'下装',feet:'鞋袜',mix:'随机穿搭',dressMix:'连衣裙穿搭',intro:'件商品',sets:'套写实搭配',copy:'点单品查看 SHEIN 原图，或保留这件再搭一套。图中其他造型配件仅作示意。',zoom:'放大原图',reset:'还原大小',release:'取消保留',kept:'已保留',empty:'你收藏的造型会出现在这里。',savedCard:'造型卡已生成。',draw:'活动抽取',left:'剩余次数',win:'已获得活动奖励',miss:'本轮抽取完成',failed:'载入失败，请重试。',recover:'重试本轮抽取',offline:'活动连接失败，点击重连',remove:'移除收藏',unavailable:'图片载入失败，点击重试',again:'重试',sku:'商品编号',photo:'AI 试穿',views:['正面','左前','左侧','左后','背面','右后','右侧','右前']},
    en:{previous:'Last campaign look',note:'Styling note',share:'Share campaign look',copied:'Look caption copied',bonus:'Bonus draws',fitting:'Fitting room',wardrobe:'Shop the wardrobe',saved:'Saved',collection:'Saved looks',drag:'Drag to rotate',spin:'Shuffle look ↻',save:'Save look',savedLook:'Saved ✓',card:'Download look card ↓',source:'View on SHEIN ↗',try:'Hold this piece & shuffle',all:'All',top:'Tops & layers',bottom:'Bottoms',shoes:'Shoes',socks:'Socks',acc:'Bags & hats',dress:'Dresses',full:'Full look',torso:'Top',legs:'Bottom',feet:'Footwear',mix:'The separates edit',dressMix:'The dress edit',intro:'pieces',sets:'photo looks',copy:'Select a piece to see its original photo or hold it for another look. Additional styling is illustrative.',zoom:'Zoom product photo',reset:'Reset zoom',release:'Release piece',kept:'Holding',empty:'Your saved looks will appear here.',savedCard:'Look card created.',draw:'Enter campaign draw',left:'Draws left',win:'Campaign reward awarded',miss:'Draw complete',failed:'Could not load. Try again.',recover:'Retry this draw',offline:'Reconnect to campaign',remove:'Remove saved look',unavailable:'Photo failed to load. Retry',again:'Retry',sku:'Product ID',photo:'AI try-on',views:['Front','Front left','Left','Back left','Back','Back right','Right','Front right']}
  };
  const ram=new Map();
  Object.assign(strings.zh,{
    spin:'拉开丝带',chooseCharacter:'选择试衣角色',changeCharacter:'更换角色',confirmCharacter:'确认角色',
    pickerHelp:'确认后，每次开包都会使用同一个角色。',gender:'性别',shape:'体型',tone:'肤色',
    female:'女性',slim:'偏纤细',curvy:'曲线型',regular:'中等体型',light:'浅肤色',medium:'中等肤色',deep:'深肤色',
    packTitle:'穿搭卡包',packContents:'本包内容',packTop:'上衣',packBottom:'下装',packAccessory:'随机配件',
    packDress:'连衣裙占上下装两格',packHelp:'拖袋身旋转 · 向右拉带尾',skip:'跳过开袋动画',flipAll:'一键翻开',flipOne:'翻开',sweepHint:'按住，从左向右滑动翻开吊牌',viewResult:'查看吐槽穿搭卡',
    turnLeft:'向左转卡包',turnRight:'向右转卡包',dex:'穿搭图鉴',history:'开包记录',roastCard:'吐槽穿搭卡',
    backToCharacter:'返回当前角色',oldLook:'回看',locked:'已锁定',dexCount:'已收录',firstLook:'第一套造型',
    shoeBadge:'鞋柜开张',tenBadge:'十件衣橱',badgeLocked:'待解锁',badgeWon:'奖杯解锁',badgeUnlocked:'已解锁',
    trophyRoom:'奖杯柜',firstGoal:'完成首次开包',shoeGoal:'累计收录 3 款不同的鞋履',tenGoal:'累计收录 10 件不同商品',
    newPiece:'新收录',uncollected:'待收录',viewNew:'查看本次收录',allCollected:'已全部收录',
    dexTop:'上衣',dexBottom:'下装',dexDress:'连衣裙',dexShoes:'鞋履',dexSocks:'袜子',dexAcc:'配件',
    noHistory:'开过的穿搭卡会保存在这里。',noMatch:'这个角色在当前商品池里没有匹配造型。可取消保留或更换角色。',
    needCharacter:'请先选择角色。',opening:'正在准备本轮造型…',pairedDress:'与上衣同一件',
    noAccessory:'本轮无配件',retryFree:'重试拆包',packMute:'静音',
  });
  Object.assign(strings.en,{
    spin:'Pull the ribbon',chooseCharacter:'Choose a fitting character',changeCharacter:'Change character',confirmCharacter:'Confirm character',
    pickerHelp:'Every pack will use the character you confirm.',gender:'Gender',shape:'Body shape',tone:'Skin tone',
    female:'Woman',slim:'Slim',curvy:'Curvy',regular:'Medium build',light:'Light skin',medium:'Medium skin',deep:'Deep skin',
    packTitle:'Outfit pack',packContents:'Inside this pack',packTop:'Top',packBottom:'Bottom',packAccessory:'Surprise accessory',
    packDress:'A dress fills both clothing slots',packHelp:'Drag bag to turn · pull ribbon right',skip:'Skip opening',flipAll:'Reveal all',flipOne:'Reveal',sweepHint:'Press and swipe right to reveal the tags',viewResult:'View outfit card',
    turnLeft:'Rotate pack left',turnRight:'Rotate pack right',dex:'Outfit collection',history:'Pack history',roastCard:'Outfit roast card',
    backToCharacter:'Return to current character',oldLook:'History',locked:'Locked',dexCount:'Collected',firstLook:'First outfit',
    shoeBadge:'Shoe shelf',tenBadge:'Ten-piece wardrobe',badgeLocked:'Locked',badgeWon:'Trophy unlocked',badgeUnlocked:'Unlocked',
    trophyRoom:'Trophy cabinet',firstGoal:'Open your first outfit pack',shoeGoal:'Collect 3 different shoes',tenGoal:'Collect 10 different products',
    newPiece:'New find',uncollected:'Uncollected',viewNew:'View this pack’s finds',allCollected:'All items already collected',
    dexTop:'Tops',dexBottom:'Bottoms',dexDress:'Dresses',dexShoes:'Shoes',dexSocks:'Socks',dexAcc:'Accessories',
    noHistory:'Your opened outfit cards will appear here.',noMatch:'This character has no matching photo in the current pool. Release the piece or change characters.',
    needCharacter:'Choose a character first.',opening:'Preparing this outfit…',pairedDress:'Same dress as the top slot',
    noAccessory:'No accessory this round',retryFree:'Retry opening pack',packMute:'Mute',
  });
  function get(k){try{return localStorage.getItem(k)??ram.get(k);}catch{return ram.get(k);}}
  function set(k,v){ram.set(k,v);try{localStorage.setItem(k,v);}catch{/* Storage may be disabled in local files. */}}
  const scope='style-slot.ai-photo.v1.';
  const entryLocale=url.searchParams.get('lang');
  let requestedLocale=entryLocale;
  let lang=entryLocale?(entryLocale.toLowerCase().startsWith('zh')?'zh':'en'):get(scope+'language')||'zh';
  let campaignLocale=entryLocale||lang;
  if(!strings[lang])lang='zh';
  let fittingLanguage;
  const tr=key=>fittingLanguage?.fittingText(campaignLocale,key)||strings[lang][key];
  const lookName=look=>fittingLanguage?.localizedLookTitle(campaignLocale,look.title)||look.title[lang];
  const itemName=p=>fittingLanguage?.localizedProduct(campaignLocale,productsById.get(p.id),p).name||
    (lang==='zh'?p.name:(p.short_en||p.en));
  function read(key,fallback){try{return JSON.parse(get(key)||'null')??fallback;}catch{return fallback;}}
  function readSaved(){return read(scope+'saved',{});}
  const looks=new Map(data.looks.map(look=>[look.id,look]));
  const characters=new Map(data.characters.map(character=>[character.id,character]));
  const productsById=new Map(Object.entries(data.products).map(([key,product])=>[product.id,key]));
  const roleName=id=>characters.get(id)?.name[lang]||'';
  const forCharacter=id=>data.looks.filter(look=>look.model===id);
  const rolePreview=id=>looks.get(characters.get(id)?.preview)||forCharacter(id)[0];
  function journal(){return read(scope+'journal',{entries:[],collected:[],badges:[]});}
  const persistJournal=state=>set(scope+'journal',JSON.stringify(state));
  const serializedJournal=fn=>navigator.locks?navigator.locks.request(scope+'journal',fn):Promise.resolve(fn());
  const findCard=id=>journal().entries.find(entry=>entry.id===id)||null;
  let selected=read(scope+'character',null);
  if(!characters.has(selected))selected=null;
  let viewingHistory=false,activeCard=null,profileDraft=selected;
  let lastPlay=null,metrics=null,poolVersion,detailLook=null,failedMode='';
  let viewLooks=data.looks,viewKeys=Object.keys(data.products);
  let dexKeys=[...productsById.values()],dexFilter='all',dexRound=null;
  let current=rolePreview(selected)||rolePreview(data.characters[0].id),angle=0,crop='full',held='',filter='all',activeItem='',busy=false;
  const viewCount=8;
  const crops={full:[1,50],torso:[2.35,25],legs:[2.25,55],feet:[3.25,94]};
  function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;}
  function pressed(b,value){b.setAttribute('aria-pressed',String(value));return b;}
  function status(text=''){byId('status').textContent=text;}
  const renderer=portable?null:await import('./pack-renderer.js').catch(error=>{
    console.warn('Could not load the Three.js bag module',error);
    return null;
  });
  const pack=createOutfitPack({
    createRenderer:renderer?.createPackRenderer,
    untie:()=>openRound(failedMode||'free'),
    free:()=>openRound('free'),
    campaign:()=>openRound('campaign'),
  });
  function showAngle(value){
    angle=(value%viewCount+viewCount)%viewCount;
    byId('model').src=frameFile(current,angle);
    byId('model').alt=tr('photo')+' · '+tr('views')[angle];
    byId('viewLabel').textContent=tr('views')[angle]+' · '+45*angle+'°';
    for(const [i,b] of Array.from(byId('angles').children).entries())pressed(b,i===angle);
  }
  function setCrop(key){
    crop=key;const [scale,y]=crops[key];
    byId('model').style.transform='scale('+scale+')';byId('model').style.transformOrigin='50% '+y+'%';
    for(const b of byId('crops').children)pressed(b,b.dataset.crop===crop);
  }
  function piece(key,lookId=null){
    const item=data.products[key],b=button('',()=>detail(key,lookId)),im=new Image();
    b.dataset.productId=item.id;if(typeof lookId==='string')b.dataset.lookId=lookId;
    b.className='product';im.src=imageFile(key+'.webp');im.alt='';im.loading='lazy';
    const cat=document.createElement('span'),name=document.createElement('strong');
    cat.textContent=tr(item.slot);name.textContent=itemName(item);b.append(im,cat,name);return b;
  }
  function renderCatalog(){
    byId('catalog').replaceChildren(...viewKeys.filter(k=>filter==='all'||data.products[k].slot===filter).map(piece));
    const categories=['all','top','bottom','dress','shoes','socks','acc'];
    byId('filters').replaceChildren(...categories.map(k=>pressed(button(tr(k),()=>{filter=k;renderCatalog();}),filter===k)));
  }
  function syncSave(){
    const saved=readSaved();
    byId('count').textContent=data.looks.filter(l=>saved[l.id]!==undefined).length;
    for(const id of ['save','roast-save']){
      byId(id).textContent=saved[current.id]!==undefined?tr('savedLook'):tr('save');
      pressed(byId(id),saved[current.id]!==undefined);
    }
  }
  function display(look,index=0,card=null,historical=false){
    current=look;activeCard=card;viewingHistory=historical;showAngle(index);setCrop(crop);
    byId('stage').dataset.characterId=look.model;
    byId('stage').dataset.lookId=look.id;
    byId('character-name').textContent=historical
      ? tr('oldLook')+' · '+roleName(look.model)
      : selected===null?'':roleName(selected)+' · '+tr('locked');
    byId('back-to-character').hidden=!historical;
    byId('show-card').hidden=!card;
    byId('lookId').textContent=look.id.slice(4);
    byId('lookTitle').textContent=reviewFor(look,card)?.title||lookName(look);
    byId('items').replaceChildren(...look.items.map(k=>piece(k,look.id)));byId('lookCopy').textContent=tr('copy');
    byId('unlock').hidden=!held;
    byId('unlock').textContent=held?tr('release')+' · '+itemName(data.products[held]):'';
    syncSave();renderPlayTools();
    for(let j=0;j<viewCount;j++){const im=new Image();im.src=frameFile(look,j);}
  }
  function restoreSelected(profilePreview=false){
    if(selected===null)return;
    const entries=journal().entries;
    const card=profilePreview?null:entries.find(entry=>entry.characterId===selected && looks.has(entry.lookId));
    display(card?looks.get(card.lookId):rolePreview(selected),0,card);
  }
  function eligible(characterId=selected,heldKey=held){
    return viewLooks.filter(look=>look.model===characterId && (!heldKey||look.items.includes(heldKey)));
  }
  function drawFrom(pool){
    const rest=pool.filter(look=>look.id!==current.id);
    let candidates=rest.length?rest:pool;
    // Draw a silhouette, then each reel from items with a matching photo.
    const random=list=>list[Math.floor(Math.random()*list.length)];
    const onePiece=random(candidates).items.some(k=>data.products[k].slot==='dress');
    candidates=candidates.filter(l=>l.items.some(k=>data.products[k].slot==='dress')===onePiece);
    const reels=onePiece?['dress','shoes','socks','acc']:['top','bottom','shoes','socks','acc'];
    while(candidates.length>1 && reels.length){
      const which=Math.floor(Math.random()*reels.length),slot=reels.splice(which,1)[0];
      const keys=new Set(candidates.flatMap(l=>l.items.filter(k=>data.products[k].slot===slot)));
      if(!keys.size)continue;
      const key=random([...keys]);candidates=candidates.filter(l=>l.items.includes(key));
    }
    return random(candidates);
  }
  function updatePackActions(){
    const disabled=busy||campaignLoading||selected===null;
    byId('change-character').disabled=busy||Boolean(pendingDraw());
    byId('try').disabled=busy;
    byId('shuffle').disabled=disabled;
    byId('shuffle').textContent=tr(failedMode==='free'?'retryFree':'spin');
    pack.setLocked(disabled);
    renderChance();
  }
  function profileOptions(reset=false){
    const keys=['gender','shape','tone'];
    const values=Object.fromEntries(keys.map(key=>[key,reset?'':byId(key).value]));
    for(const key of keys){
      const select=byId(key);
      const available=[...new Set(data.characters.filter(c=>keys.every(other=>
        other===key||!values[other]||c[other]===values[other])).map(c=>c[key]))];
      const choices=key==='gender'&&available.length===1?available:['',...available];
      select.replaceChildren(...choices.map(choice=>new Option(tr(choice||'all'),choice)));
      select.value=choices.includes(values[key])?values[key]:choices[0];
      select.disabled=choices.length===1;
    }
    const matching=data.characters.filter(c=>keys.every(key=>!byId(key).value||c[key]===byId(key).value));
    if(!matching.some(c=>c.id===profileDraft))profileDraft=matching.length===1?matching[0].id:null;
    byId('characters').replaceChildren(...matching.map(character=>{
      const preview=new Image();
      const b=button(character.name[lang],()=>{profileDraft=character.id;profileOptions();});
      const attributes=document.createElement('small');
      preview.src=frameFile(rolePreview(character.id),0);
      preview.alt=character.name[lang];
      attributes.textContent=[tr(character.shape),tr(character.tone)].join(' · ');
      b.dataset.character=character.id;
      b.prepend(preview);b.append(attributes);
      return pressed(b,character.id===profileDraft);
    }));
    byId('confirm-character').disabled=profileDraft===null;
  }
  function chooseCharacter(){
    if(busy||pendingDraw())return;
    profileDraft=selected;
    byId('cancel-character').hidden=selected===null;
    profileOptions(true);
    if(!byId('character-picker').open)byId('character-picker').showModal();
  }
  for(const key of ['gender','shape','tone'])byId(key).onchange=()=>profileOptions();
  byId('character-picker').oncancel=event=>{if(selected===null)event.preventDefault();};
  byId('cancel-character').onclick=()=>byId('character-picker').close();
  byId('change-character').onclick=chooseCharacter;
  byId('confirm-character').onclick=()=>{
    if(!characters.has(profileDraft))return;
    selected=profileDraft;
    set(scope+'character',JSON.stringify(selected));
    held='';failedMode='';
    restoreSelected();
    byId('character-picker').close();
    status(eligible().length?'':tr('noMatch'));
    updatePackActions();
  };
  byId('back-to-character').onclick=()=>restoreSelected();
  function detail(key,lookId){
    if(!data.products[key])return;activeItem=key;detailLook=lookId;const p=data.products[key],dialog=byId('detail');
    metrics?.track('detail',p.id,lookId);byId('detail-status').textContent='';
    byId('itemTitle').textContent=itemName(p);byId('product').src=imageFile(key+'.webp');byId('product').alt=itemName(p);
    byId('product-description').textContent=fittingLanguage?.localizedProduct(campaignLocale,key,p).description||'';
    byId('source').href=p.url;byId('sku').textContent=tr('sku')+' '+p.sku;
    document.querySelector('.photo').classList.remove('zoom');byId('zoom').textContent=tr('zoom');syncProductSave();dialog.showModal();
  }
  byId('zoom').onclick=()=>{const on=document.querySelector('.photo').classList.toggle('zoom');byId('zoom').textContent=tr(on?'reset':'zoom');};
  function syncProductSave(){
    const saved=get(scope+'product.'+activeItem)==='1';
    byId('save-product').textContent=lang==='zh'?(saved?'已收藏单品':'收藏单品'):(saved?'Piece saved':'Save piece');
    byId('save-product').setAttribute('aria-pressed',String(saved));
  }
  byId('save-product').onclick=()=>{
    const key=scope+'product.'+activeItem,adding=get(key)!=='1';
    set(key,adding?'1':'');
    if(adding)metrics?.track('save_product',data.products[activeItem].id,detailLook);
    syncProductSave();
  };
  byId('source').onclick=()=>{if(activeItem)metrics?.track('outbound',data.products[activeItem].id,detailLook);};
  byId('try').onclick=()=>{
    if(busy)return;
    if(selected===null||!eligible(selected,activeItem).length){
      byId('detail-status').textContent=tr(selected===null?'needCharacter':'noMatch');return;
    }
    held=activeItem;byId('detail').close();
    if(byId('dex-dialog').open)byId('dex-dialog').close();
    byId('pack-view').scrollIntoView({block:'nearest'});
    openRound('free');
  };
  byId('unlock').onclick=()=>{held='';display(current,angle,activeCard,viewingHistory);status();};
  function toggleSave(){
    const saved=readSaved();
    if(saved[current.id]!==undefined)delete saved[current.id];
    else {saved[current.id]={angle,cardId:activeCard?.id};metrics?.track('save_look',current.id,current.id);}
    set(scope+'saved',JSON.stringify(saved));syncSave();
  }
  byId('save').onclick=byId('roast-save').onclick=toggleSave;
  function historyButton(look,index,label,open){
    const b=button(label,open),preview=new Image();
    preview.src=frameFile(look,index);preview.alt='';b.prepend(preview);
    b.dataset.lookId=look.id;
    return b;
  }
  byId('albumBtn').onclick=()=>{if(busy)return;const saved=readSaved(),entries=data.looks.filter(l=>saved[l.id]!==undefined);
    byId('savedList').replaceChildren(...entries.map(l=>{
      const value=saved[l.id];
      const index=typeof value==='number'?value:(value?.angle??0);
      const card=findCard(value?.cardId);
      return historyButton(l,index,reviewFor(l,card)?.title||lookName(l),()=>{
        display(l,index,card,true);byId('album').close();byId('main').scrollIntoView();
      });
    }));
    if(!entries.length)byId('savedList').textContent=tr('empty');byId('album').showModal();
  };
  document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  const stage=byId('stage');let drag=null;
  stage.onpointerdown=e=>{if(e.target.closest('button')||!e.isPrimary||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,start:angle};stage.setPointerCapture(e.pointerId);};
  stage.onpointermove=e=>{if(drag?.id!==e.pointerId)return;const next=drag.start+Math.round((drag.x-e.clientX)/Math.max(28,stage.clientWidth/8));if((next%8+8)%8!==angle)showAngle(next);};
  stage.onlostpointercapture=stage.onpointercancel=stage.onpointerup=()=>{drag=null;};
  stage.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;e.preventDefault();showAngle(e.key==='Home'?0:angle+(e.key==='ArrowRight'?1:-1));};
  byId('prev').onclick=()=>showAngle(angle-1);byId('next').onclick=()=>showAngle(angle+1);

  function localCopy(look){
    const main=data.products[look.items.find(key=>['top','dress'].includes(data.products[key].slot))];
    const shoe=data.products[look.items.find(key=>data.products[key].slot==='shoes')];
    const accent=data.products[look.items.find(key=>['bottom','acc'].includes(data.products[key].slot))]||shoe;
    const a=itemName(main),b=itemName(shoe),c=itemName(accent);
    const localized=fittingLanguage?.localizedReview(campaignLocale,a,b);
    if(localized)return {...localized,title:lookName(look)+' · '+localized.title};
    const index=Number(look.id.slice(4))%3;
    if(lang==='zh'){
      return {
        title:look.title.zh+' · '+['临时出街组','鞋先出发','衣橱对台戏'][index],
        roast:[
          `「${a}」刚说要低调，「${b}」已经替整套订了靠窗位。`,
          `「${a}」还在选场合，「${b}」已经把周末行程排满了。`,
          `「${a}」像写好了穿搭提案，「${b}」负责在最后一页盖章。`,
        ][index],
        tip:`用${shoe.color}色「${b}」呼应${main.color}色「${a}」的明暗，${accent!==shoe?`「${c}」保留${accent.color}色过渡，`:''}出街时选低饱和的其他配件更容易让这两件做主角。`,
      };
    }
    return {
      title:look.title.en+' / '+['Window Seat','Shoes First','Wardrobe Debate'][index],
      roast:[
        `The ${a} said “keep it quiet”; the ${b} already booked the window seat.`,
        `The ${a} is still picking a venue; the ${b} filled the whole weekend.`,
        `The ${a} wrote the brief, and the ${b} came to sign off on it.`,
      ][index],
      tip:`Give the ${a} and ${b} room to play off one another; ${accent!==shoe?`let the ${c} bridge the two pieces and `:''}keep any extra accessories in muted tones for a daytime look.`,
    };
  }
  const reviewLanguage=locale=>locale?.toLowerCase().split('-')[0];
  function olderReviewLanguage(copy){
    const content=[copy.title,copy.roast,copy.tip].filter(Boolean).join(' ');
    if(/[\u3040-\u30ff]/u.test(content))return 'ja';
    if(/\p{Script=Han}/u.test(content))return 'zh';
    if(/\p{Script=Arabic}/u.test(content))return 'ar';
    for(const locale of ['fr','es']){
      if(fittingLanguage?.localizedReview(locale,'','')?.title===copy.title)return locale;
    }
    if(/(?:Window Seat|Shoes First|Wardrobe Debate)$/.test(copy.title))return 'en';
  }
  function reviewFor(look,card){
    if(!card)return null;
    const saved=card.copy;
    if(saved&&(card.copyLanguage||olderReviewLanguage(saved))===reviewLanguage(campaignLocale))return saved;
    return localCopy(look);
  }

  const dexCategories={top:'dexTop',bottom:'dexBottom',dress:'dexDress',shoes:'dexShoes',socks:'dexSocks',acc:'dexAcc'};
  const trophies=[
    {id:'first',name:'firstLook',goal:'firstGoal',target:1,progress:state=>Math.min(state.entries.length,1)},
    {id:'shoes',name:'shoeBadge',goal:'shoeGoal',target:3,progress:(_,ids)=>
      [...ids].filter(id=>data.products[productsById.get(id)]?.slot==='shoes').length},
    {id:'ten',name:'tenBadge',goal:'tenGoal',target:10,progress:(_,ids)=>ids.size},
  ];
  function trophyProgress(state){
    const ids=new Set(state.collected);
    return trophies.map(trophy=>{
      const count=trophy.progress(state,ids);
      return {...trophy,count,earned:count>=trophy.target||state.badges.includes(trophy.id)};
    });
  }
  const productIds=look=>look.items.map(key=>data.products[key].id);
  function addCard(record,look){
    return serializedJournal(()=>{
      const state=journal();
      const existing=state.entries.find(entry=>entry.id===record.id);
      if(existing)return {record:existing,badges:[],newProductIds:[]};
      const before=new Set(trophyProgress(state).filter(trophy=>trophy.earned).map(trophy=>trophy.id));
      const collected=new Set(state.collected);
      const newProductIds=[...new Set(productIds(look))].filter(id=>!collected.has(id));
      record.newProductIds=newProductIds;
      for(const id of newProductIds)collected.add(id);
      state.collected=[...collected];
      state.entries.unshift(record);
      const progress=trophyProgress(state).filter(trophy=>trophy.earned);
      const badges=progress.filter(trophy=>!before.has(trophy.id));
      state.badges=[...new Set([...state.badges,...progress.map(trophy=>trophy.id)])];
      persistJournal(state);
      return {record,badges,newProductIds};
    });
  }

  function roundProductIds(card){
    if(card.newProductIds)return card.newProductIds;
    const seen=new Set();
    for(const entry of [...journal().entries].reverse()){
      const look=looks.get(entry.lookId);
      if(!look)continue;
      const ids=productIds(look);
      if(entry.id===card.id)return [...new Set(ids)].filter(id=>!seen.has(id));
      for(const id of ids)seen.add(id);
    }
    return null;
  }

  function trophyLabel(trophy){
    const label=document.createElement('div'),name=document.createElement('strong'),goal=document.createElement('span');
    label.className='trophy-label';
    name.textContent=tr(trophy.name);goal.textContent=tr(trophy.goal);
    label.append(name,goal);
    return label;
  }
  function trophyMark(){
    return byId('trophy-mark').content.cloneNode(true);
  }
  function showBadges(badges){
    if(!badges.length)return Promise.resolve();
    const toast=byId('trophy-toast'),label=document.createElement('small');
    label.className='trophy-announcement-title';label.textContent=tr('badgeWon');
    byId('trophy-announcements').replaceChildren(label,...badges.map(trophy=>{
      const row=document.createElement('div');row.className='trophy-announcement';
      row.append(trophyMark(),trophyLabel(trophy));return row;
    }));
    toast.hidden=false;
    return new Promise(resolve=>setTimeout(()=>{toast.hidden=true;resolve();},
      matchMedia('(prefers-reduced-motion: reduce)').matches?600:1050));
  }

  function syncDexProgress(state=journal()){
    const collected=new Set(state.collected);
    const total=dexKeys.length,count=dexKeys.filter(key=>collected.has(data.products[key].id)).length;
    byId('dex-nav-progress').textContent=count+'/'+total;
    return {collected,count,total};
  }
  function dexTile(key,unlocked){
    const product=data.products[key];
    const tile=unlocked?button('',()=>detail(key)):document.createElement('div');
    const visual=document.createElement('span'),caption=document.createElement('span'),category=document.createElement('span');
    tile.className='dex-tile';tile.dataset.productId=product.id;tile.dataset.collected=String(unlocked);
    visual.className='dex-visual';caption.className='dex-caption';category.className='dex-category';
    category.textContent=tr(dexCategories[product.slot]);
    if(unlocked){
      const image=new Image(),name=document.createElement('strong');
      image.src=imageFile(key+'.webp');image.alt='';image.loading='lazy';
      name.textContent=itemName(product);visual.append(image);caption.append(category,name);
    }else{
      const glyph=document.createElement('i'),status=document.createElement('small');
      glyph.className='dex-silhouette';glyph.dataset.slot=product.slot;glyph.setAttribute('aria-hidden','true');
      status.textContent=tr('uncollected');visual.append(glyph);caption.append(category,status);
    }
    tile.append(visual,caption);return tile;
  }
  function renderDex(){
    const state=journal();
    const {collected,count,total}=syncDexProgress(state);
    const filters=byId('dex-filters');
    byId('dex-progress').textContent=dexRound===null
      ? tr('dexCount')+' '+count+' / '+total
      : tr('newPiece')+' '+dexRound.length;
    filters.setAttribute('aria-label',tr('dex'));
    const keys=dexRound===null?dexKeys:dexRound.map(id=>productsById.get(id)).filter(Boolean);
    filters.replaceChildren(...(dexRound===null
      ? ['all',...Object.keys(dexCategories)].map(slot=>pressed(button(tr(dexCategories[slot]||'all'),()=>{
        dexFilter=slot;renderDex();filters.querySelector('[aria-pressed=true]')?.focus();
      }),slot===dexFilter))
      : [button(tr('all'),()=>{dexRound=null;dexFilter='all';renderDex();})]));
    byId('dex-items').replaceChildren(...keys
      .filter(key=>dexFilter==='all'||data.products[key].slot===dexFilter)
      .map(key=>dexTile(key,collected.has(data.products[key].id))));
  }
  function openDex(round=null){
    dexFilter='all';dexRound=round;
    renderDex();
    byId('dex-dialog').showModal();
    byId('dex-dialog').scrollTop=0;
  }
  byId('dexBtn').onclick=()=>openDex();
  byId('trophy-btn').onclick=()=>{
    byId('trophy-list').replaceChildren(...trophyProgress(journal()).map(trophy=>{
      const card=document.createElement('article'),visual=document.createElement('div'),state=document.createElement('span');
      const goal=document.createElement('div'),amount=document.createElement('b'),bar=document.createElement('progress');
      card.className='trophy-card';card.dataset.trophyId=trophy.id;card.dataset.unlocked=String(trophy.earned);
      visual.className='trophy-display';visual.append(trophyMark());
      state.className='trophy-state';state.textContent=tr(trophy.earned?'badgeUnlocked':'badgeLocked');
      goal.className='trophy-progress';amount.textContent=trophy.count+'/'+trophy.target;
      bar.max=trophy.target;bar.value=Math.min(trophy.count,trophy.target);bar.setAttribute('aria-label',tr(trophy.goal));
      goal.append(bar,amount);card.append(visual,state,trophyLabel(trophy),goal);return card;
    }));
    byId('trophy-dialog').showModal();
  };
  async function waitForRewardBrowse(){
    let dialog;
    while((dialog=document.querySelector('#dex-dialog[open],#trophy-dialog[open],#detail[open]'))){
      await new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
    }
  }
  byId('historyBtn').onclick=()=>{
    if(busy)return;
    const entries=journal().entries.filter(entry=>looks.has(entry.lookId));
    byId('history-list').replaceChildren(...entries.map(entry=>{
      const look=looks.get(entry.lookId);
      return historyButton(look,0,reviewFor(look,entry).title,()=>{
        byId('history-dialog').close();display(look,0,entry,true);showCard();
      });
    }));
    if(!entries.length)byId('history-list').textContent=tr('noHistory');
    byId('history-dialog').showModal();
  };
  function showCard(premiere=false){
    if(!activeCard)return;
    const look=looks.get(activeCard.lookId);
    const {title,roast,tip}=reviewFor(look,activeCard);
    byId('roast-photo').src=frameFile(look,0);
    byId('roast-photo').alt=roleName(activeCard.characterId)+' · '+title;
    byId('roast-character').textContent=roleName(activeCard.characterId);
    byId('roast-title').textContent=title;
    byId('roast-line').textContent=roast;
    byId('roast-tip').textContent=tip;
    byId('roast-items').replaceChildren(...look.items.map(key=>{
      const item=document.createElement('li');
      item.textContent=itemName(data.products[key]);item.dataset.productId=data.products[key].id;return item;
    }));
    const newIds=roundProductIds(activeCard);
    const viewNew=byId('roast-collected');
    viewNew.hidden=!newIds?.length;
    byId('roast-duplicates').hidden=newIds?.length!==0;
    if(newIds?.length){
      viewNew.textContent=tr('viewNew')+' · '+newIds.length;
      viewNew.onclick=()=>{byId('roast-dialog').close();openDex(newIds);};
    }
    renderCouponResult();
    const dialog=byId('roast-dialog');
    if(!dialog.open){
      dialog.showModal();
      if(premiere===true)pack.presentCard(dialog);
    }
  }
  byId('show-card').onclick=showCard;

  async function exportCard(index){
    try{
      const look=current,copy=reviewFor(look,activeCard);
      const im=new Image();im.src=frameFile(look,index);await im.decode();
      const c=document.createElement('canvas');c.width=780;
      const g=c.getContext('2d'),width=708;
      function wrap(value,font){
        g.font=font;
        let line='';const lines=[];
        for(const character of value){
          if(line&&g.measureText(line+character).width>width){lines.push(line);line='';}
          line+=character;
        }
        if(line)lines.push(line);
        return lines;
      }
      const title=wrap(copy?.title||lookName(look),'bold 32px sans-serif');
      const rows=look.items.flatMap(key=>wrap(itemName(data.products[key]),'21px sans-serif'));
      const notes=[copy?.roast,copy?.tip].filter(Boolean).map(text=>wrap(text,'21px sans-serif'));
      c.height=939+title.length*40+rows.length*29+notes.flat().length*29+notes.length*12;
      g.fillStyle='#f4f4f4';g.fillRect(0,0,c.width,c.height);
      const scale=Math.min(c.width/im.width,810/im.height);
      g.drawImage(im,(c.width-im.width*scale)/2,0,im.width*scale,im.height*scale);
      g.fillStyle='#171717';g.font='bold 17px sans-serif';
      g.fillText('SHEIN STYLE  /  '+look.id.toUpperCase()+'  /  '+roleName(look.model)+'  /  '+tr('views')[index],36,841);
      let y=885;
      function write(lines,font,lineHeight){
        g.font=font;
        for(const line of lines){g.fillText(line,36,y,width);y+=lineHeight;}
      }
      write(title,'bold 32px sans-serif',40);
      write(rows,'21px sans-serif',29);
      for(const lines of notes){y+=12;write(lines,'21px sans-serif',29);}
      const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
      if(!blob)throw Error(tr('failed'));
      const a=document.createElement('a');a.download=look.id+'-'+index*45+'.png';a.href=URL.createObjectURL(blob);
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);status(tr('savedCard'));
    }catch{status(tr('failed'));}
  }
  byId('card').onclick=()=>exportCard(angle);
  byId('roast-export').onclick=()=>exportCard(0);
  const canCampaign=!portable;
  let campaignState=null,api,uid,aid,modeKey,campaignUI,couponsUI,localization,campaignLoading=canCampaign;
  let serverOffset=0;
  const market=url.searchParams.get('market')||'US';
  const isDemo=url.searchParams.get('demo')==='1';
  const pendingDraw=()=>{
    const value=modeKey&&get(modeKey+'.pending');
    if(!value)return null;
    try{return JSON.parse(value);}catch{return {request_id:value,character_id:null,held_item_id:null};}
  };
  function renderRewardPreview(){
    const offers=byId('campaign-offers');
    const visual=campaignState.campaign_details?.visual;
    offers.hidden=false;
    offers.style.background=visual?.background||'';
    offers.style.color=visual?.text||'';
    offers.style.borderColor=visual?.secondary||'';
    offers.setAttribute('aria-label',couponsUI.campaignText(campaignLocale,'offers'));
    couponsUI.paintOffers(offers,campaignState.config,campaignState.tiers,campaignLocale,Date.now()+serverOffset,
      {header:true,demo:isDemo});
  }
  function renderChance(){
    if(!canCampaign)return;
    byId('campaign').hidden=false;const pending=pendingDraw();
    byId('draw').textContent=tr(campaignState?(pending?'recover':'draw'):'offline');
    byId('draw').disabled=busy||campaignLoading||selected===null||Boolean(campaignState&&!pending&&
      (campaignState.remaining_chances<1||campaignState.status!=='active'||campaignState.config.gameplay!=='style_slot'));
    if(campaignState){
      campaignUI.setUiLocale(campaignLocale);
      const cfg=campaignState.config;
      const copy=campaignUI.pickCampaignCopy(cfg,campaignLocale);
      byId('campaign-name').textContent=campaignUI.title(cfg,campaignLocale);
      byId('campaign-rules').textContent=campaignUI.rules(cfg,campaignLocale);
      renderRewardPreview();
      if(!isDemo){
        const text=key=>localization.t(campaignLocale,key);
        byId('draw').textContent=pending?text('recoverBtn'):(copy?.cta||text('defaultCta'));
        byId('chance').textContent=text('remainingPrefix')+new Intl.NumberFormat(campaignLocale).format(campaignState.remaining_chances)+text('remainingSuffix');
        const visual=campaignState.campaign_details?.visual;
        if(visual){
          byId('draw').style.backgroundColor=visual.primary;
          byId('draw').style.color='#fff';
        }
        byId('campaign').dir=localization.isRtl(campaignLocale)?'rtl':'ltr';
        byId('campaign-owned').hidden=!campaignState.coupon_awards?.length;
        byId('campaign-owned-title').textContent=couponsUI.campaignText(campaignLocale,'awards');
        const list=byId('campaign-awards');list.replaceChildren();
        for(const award of campaignState.coupon_awards||[]){
          const row=document.createElement('section');
          couponsUI.paintAward(row,award,campaignLocale,Date.now()+serverOffset,{heading:false});
          list.append(row);
        }
      }else if(!pending && copy?.cta)byId('draw').textContent=copy.cta;
    }
    byId('campaign-rules').hidden=!campaignState;
    if(!campaignState||isDemo)byId('chance').textContent=campaignState?tr('left')+' '+campaignState.remaining_chances:'';
  }
  function renderCouponResult(){
    const target=byId('roast-award'),play=activeCard?.play;
    target.hidden=!play||isDemo||!couponsUI;
    if(target.hidden)return;
    if(play.coupon_award)couponsUI.paintAward(target,play.coupon_award,campaignLocale,Date.now()+serverOffset);
    else if(play.reward)target.textContent=campaignUI.rewardName(play.reward,campaignLocale);
    else target.textContent=campaignUI.pickCampaignCopy(campaignState?.config||{},campaignLocale)?.miss||couponsUI.campaignText(campaignLocale,'miss');
  }
  function applyPool(state){
    const pool=state.config?.gameplay_rules?.product_pool;
    if(poolVersion===state.config_version && poolVersion!==undefined)return;
    poolVersion=state.config_version;
    const allowed=pool?new Set(pool.photo):null;
    dexKeys=[...productsById.values()].filter(key=>!allowed||allowed.has(data.products[key].id));
    viewLooks=allowed?data.looks.filter(l=>l.items.every(k=>allowed.has(data.products[k].id))):data.looks;
    const covered=new Set(viewLooks.flatMap(l=>l.items));
    viewKeys=Object.keys(data.products).filter(k=>!allowed||covered.has(k));
    metrics?.context(state.activity_id,state.config_version,viewKeys.map(k=>data.products[k].id),viewLooks.map(l=>l.id));
    translate();
  }
  async function loadCampaign(){
    [campaignUI,couponsUI]=await Promise.all([import('./client.js'),import('./coupon-view.js')]);
    const {request,query}=campaignUI;campaignUI.setUiLocale(campaignLocale);
    if(isDemo){const {createPreviewService,markets}=await import('./store-demo.js');const m=Object.hasOwn(markets,market)?market:'US';api=createPreviewService(m,data);}
    else {
      api=request;
      [localization,fittingLanguage]=await Promise.all([import('./i18n.js'),import('./fitting-language.js')]);
      if(!metrics)metrics=(await import('./product-metrics.js')).createMetrics();
    }
    uid=get('style-slot.player.v1')||crypto.randomUUID();set('style-slot.player.v1',uid);aid=isDemo?'demo-'+market:(aid||url.searchParams.get('activity_id'));
    campaignState=await api(query('/api/game/state',{user_id:uid,activity_id:aid}));
    if(!isDemo){
      campaignLocale=campaignState.config.locales.includes(requestedLocale)?requestedLocale:campaignState.config.default_locale;
      if(requestedLocale==='zh'){
        campaignLocale=campaignState.config.locales.find(locale=>reviewLanguage(locale)==='zh')||'zh';
      }
      lang=campaignLocale.toLowerCase().startsWith('zh')?'zh':'en';
      serverOffset=Date.parse(campaignState.server_now)-Date.now();
    }
    aid=campaignState.activity_id;
    modeKey=scope+uid+'.'+aid;
    const cached=read(modeKey+'.last',null);
    if(looks.has(cached?.photo_look))lastPlay=cached;
    if(pendingDraw())failedMode='campaign';
    applyPool(campaignState);
    if(!isDemo){
      updateStudioLink();
      if(!new URL(location.href).searchParams.has('activity_id')){
        const here=new URL(location.href);here.searchParams.set('activity_id',aid);history.replaceState(null,'',here);
      }
    }
    updatePackActions();renderPlayTools();
  }
  function renderPlayTools(){
    const play=activeCard?.play;
    byId('play-tools').hidden=!lastPlay&&!play;
    byId('previous-play').textContent=tr('previous');
    byId('previous-play').hidden=!lastPlay||lastPlay.play_id===play?.play_id;
    byId('note').textContent=tr('note');byId('share').textContent=tr('share');
    byId('note').hidden=!activeCard;
    byId('share').hidden=!play||!campaignState||play.activity_id!==aid;
  }
  byId('previous-play').onclick=()=>{
    if(busy||!lastPlay)return;
    const look=looks.get(lastPlay.photo_look);
    const card=findCard(aid+':'+lastPlay.play_id)||{
      lookId:look.id,characterId:look.model,play:{activity_id:aid,...lastPlay},copy:localCopy(look),
      copyLanguage:reviewLanguage(campaignLocale),
    };
    display(look,0,card,true);showCard();
  };
  byId('note').onclick=showCard;
  byId('share').onclick=async()=>{
    const card=activeCard,play=card?.play;
    if(!play||busy)return;
    const copy=reviewFor(looks.get(card.lookId),card);
    const caption=copy.title+' · '+copy.roast;
    byId('share').disabled=true;
    try{
      if(navigator.share)await navigator.share({text:caption});
      else await navigator.clipboard.writeText(caption);
      const result=await api('/api/game/share',{user_id:uid,activity_id:aid,play_id:play.play_id});
      campaignState={...campaignState,remaining_chances:result.remaining_chances};renderChance();status(tr('bonus')+' +'+result.granted);
    }catch(e){if(e.name!=='AbortError')status(e.message);}finally{byId('share').disabled=false;}
  };

  function revealTiles(look,newProductIds){
    const slots=Object.fromEntries(look.items.map(key=>[data.products[key].slot,key]));
    const fresh=new Set(newProductIds);
    function productTile(key,suffix='',stamp=true){
      if(!key)return {name:tr('noAccessory')};
      const item=data.products[key];
      return {name:itemName(item)+(suffix?' · '+suffix:''),photo:imageFile(key+'.webp'),
        description:fittingLanguage?.localizedProduct(campaignLocale,key,item).description,
        stamp:stamp&&fresh.has(item.id)?tr('newPiece'):''};
    }
    return [
      {label:tr('packTop'),products:[productTile(slots.dress||slots.top)]},
      {label:tr('packBottom'),products:[productTile(slots.dress||slots.bottom,slots.dress&&tr('pairedDress'),!slots.dress)]},
      {label:tr('shoes'),products:[productTile(slots.shoes)]},
      {label:tr('packAccessory'),products:slots.acc&&slots.socks
        ? [productTile(slots.acc),productTile(slots.socks)] : [productTile(slots.acc||slots.socks)]},
    ];
  }

  async function campaignCopy(play,look,fallback,controller){
    if(isDemo)return fallback;
    const timeout=setTimeout(()=>controller.abort(),1500);
    try{
      const enriched=await api('/api/game/commentary',{
        user_id:uid,activity_id:play.activity_id,request_id:play.request_id,locale:campaignLocale,
      },{signal:controller.signal});
      const note=enriched.commentary_data;
      const names=look.items.map(key=>itemName(data.products[key]));
      const text=[note?.roast,note?.styling_tip].join(' ');
      if(enriched.play_id===play.play_id&&note?.source==='ai'&&note.outfit_title&&note.roast&&note.styling_tip&&
        names.filter(name=>text.toLowerCase().includes(name.toLowerCase())).length>=2){
        return {title:note.outfit_title,roast:note.roast,tip:note.styling_tip};
      }
    }catch{/* Offline and timed-out comments use the same result's local copy. */}
    finally{clearTimeout(timeout);}
    return fallback;
  }

  async function openRound(mode){
    if(busy||campaignLoading||selected===null)return;
    const pending=mode==='campaign'?pendingDraw():null;
    const candidates=eligible();
    if(!pending&&(!canCampaign||campaignState||mode==='free')&&!candidates.length){
      pack.resetRibbon(true);status(tr('noMatch'));return;
    }
    busy=true;updatePackActions();status(tr('opening'));
    const selectedForRound=selected;
    try{
      let look,play;
      if(mode==='campaign'){
        if(!campaignState){await loadCampaign();status();return;}
        const lockedItem=held?data.products[held].id:null;
        const payload={request_id:crypto.randomUUID(),character_id:selectedForRound,held_item_id:lockedItem,...pending};
        set(modeKey+'.pending',JSON.stringify(payload));
        const result=await api('/api/game/spin',{
          ...payload,user_id:uid,activity_id:aid,locale:campaignLocale,presentation:'ai-photo',
        });
        look=looks.get(result.photo_look);
        const resultIds=result.outfit_items?.map(item=>item.item_id);
        if(!look||(result.character_id!=null&&result.character_id!==look.model)||
          (payload.character_id!=null&&look.model!==payload.character_id)||
          JSON.stringify(resultIds)!==JSON.stringify(look.items.map(key=>data.products[key].id)))throw Error(tr('failed'));
        play={activity_id:aid,play_id:result.play_id,request_id:result.request_id,
          photo_look:look.id,reward:result.reward,coupon_award:result.coupon_award};
        campaignState={...campaignState,remaining_chances:result.remaining_chances,
          coupon_awards:result.coupon_award?[result.coupon_award,...(campaignState.coupon_awards||[])
            .filter(award=>award.issued_at!==result.coupon_award.issued_at)]:campaignState.coupon_awards};
        const snapshot=campaignState;
        api(campaignUI.query('/api/game/state',{user_id:uid,activity_id:aid})).then(next=>{
          if(campaignState!==snapshot)return;
          campaignState=next;
          if(next.server_now)serverOffset=Date.parse(next.server_now)-Date.now();
          if(busy)renderRewardPreview();
          else updatePackActions();
        }).catch(()=>{});
      }else{
        look=drawFrom(candidates);
      }
      if(viewingHistory)restoreSelected();
      const copy=localCopy(look);
      const notesController=new AbortController();
      const commentary=play?campaignCopy(play,look,copy,notesController):Promise.resolve(copy);
      const record={
        id:play?play.activity_id+':'+play.play_id:crypto.randomUUID(),
        lookId:look.id,characterId:look.model,play,copy,copyLanguage:reviewLanguage(campaignLocale),
      };
      const saved=await addCard(record,look);
      syncDexProgress();
      const animation=pack.animate(revealTiles(look,saved.newProductIds),{skip:tr('skip'),all:tr('flipAll'),one:tr('flipOne'),result:tr('viewResult')});
      if(play){
        lastPlay=play;
        set(modeKey+'.last',JSON.stringify(lastPlay));set(modeKey+'.pending','');
      }
      if(await animation)notesController.abort();
      const finishedCopy=await commentary;
      if(finishedCopy!==copy){
        await serializedJournal(()=>{
          const state=journal(),entry=state.entries.find(item=>item.id===saved.record.id);
          if(entry){entry.copy=finishedCopy;persistJournal(state);}
        });
        saved.record.copy=finishedCopy;
      }
      failedMode='';
      if(play)held='';
      display(look,0,saved.record,look.model!==selected);
      syncDexProgress();
      stage.classList.remove('revealed');void stage.offsetWidth;stage.classList.add('revealed');
      const copyPack=play&&campaignUI.pickCampaignCopy(campaignState.config,campaignLocale);
      status(play?.reward?(copyPack?.win||(!isDemo?couponsUI.campaignText(campaignLocale,'won'):tr('win')))+' · '+campaignUI.rewardName(play.reward,campaignLocale):
        play?(copyPack?.miss||(!isDemo?couponsUI.campaignText(campaignLocale,'miss'):tr('miss'))):'');
      await waitForRewardBrowse();
      await showBadges(saved.badges);
      await waitForRewardBrowse();
      showCard(true);
    }catch(error){
      if(mode==='campaign'&&error.status>=400&&error.status<500){
        set(modeKey+'.pending','');
        await loadCampaign().catch(()=>{});
      }
      failedMode=mode;
      status(error.code==='no_matching_photo'?tr('noMatch'):error.message||tr('failed'));
    }finally{
      busy=false;updatePackActions();
    }
  }
  function updateStudioLink(){
    if(portable){
      const entry=byId('studio-entry'),note=byId('studio-service-note');
      entry.href='http://127.0.0.1:5173/studio.html';
      entry.textContent=lang==='zh'?'打开服务版运营工作台 ↗':'Open campaign studio ↗';
      note.textContent=lang==='zh'?'当前文件供离线试玩，活动配置与发布需启动本地服务。':'This file runs offline. Campaign configuration and publishing require the local service.';
      note.hidden=false;byId('studio-footer').hidden=false;
      return;
    }
    const demo=url.searchParams.get('demo')==='1';
    byId('studio-entry').textContent=lang==='zh'?'运营工作台':'Campaign studio';
    const entry=new URL(demo?'./demo.html#studio':'./studio.html',url);
    const activity=aid||url.searchParams.get('activity_id');
    if(demo)entry.searchParams.set('market',market);
    if(!demo && activity)entry.searchParams.set('activity_id',activity);
    byId('studio-entry').href=entry.href;
    byId('studio-footer').hidden=false;
  }
  function translate(){
    updateStudioLink();
    const live=Boolean(campaignState&&!isDemo&&localization);
    document.documentElement.lang=live?campaignLocale:lang==='zh'?'zh-CN':'en';
    document.documentElement.dir=live&&localization.isRtl(campaignLocale)?'rtl':'ltr';
    document.querySelectorAll('[data-i]').forEach(el=>el.textContent=tr(el.dataset.i));
    document.querySelectorAll('dialog .close').forEach(el=>el.setAttribute('aria-label',tr('close')||'Close'));
    document.querySelectorAll('[data-label]').forEach(el=>el.setAttribute('aria-label',tr(el.dataset.label)));
    byId('lang').textContent=live?localization.localeLabel(campaignLocale):(lang==='zh'?'EN':'中文');
    if(live){
      document.title=localization.t(campaignLocale,'pageTitle');
      campaignUI.setUiLocale(campaignLocale);
      byId('pack-tags').setAttribute('aria-label',tr('packContents'));
      byId('campaign-offers').setAttribute('aria-label',couponsUI.campaignText(campaignLocale,'offers'));
    }
    byId('intro').textContent=viewKeys.length+' '+tr('intro')+'  /  '+viewLooks.length+' '+tr('sets');
    byId('crops').replaceChildren(...Object.keys(crops).map(k=>{const b=button(tr(k),()=>setCrop(k));b.dataset.crop=k;return b;}));
    byId('angles').replaceChildren(...tr('views').map((s,i)=>{const b=button(i*45+'°',()=>showAngle(i));b.title=s;b.setAttribute('aria-label',s);return b;}));
    display(current,angle,activeCard,viewingHistory);renderCatalog();updatePackActions();
    if(byId('dex-dialog').open)renderDex();
    else syncDexProgress();
    if(byId('character-picker').open)profileOptions();
  }
  byId('lang').onclick=()=>{if(busy)return;
    if(campaignState&&!isDemo){
      const list=campaignState.config.locales;
      campaignLocale=list[(list.indexOf(campaignLocale)+1)%list.length];requestedLocale=campaignLocale;
      lang=campaignLocale.startsWith('zh')?'zh':'en';
    }else{lang=lang==='zh'?'en':'zh';campaignLocale=lang;}
    if(!portable){const here=new URL(location.href);here.searchParams.set('lang',campaignLocale);history.replaceState(null,'',here);}
    set(scope+'language',lang);translate();};
  restoreSelected();
  translate();
  window.addEventListener('storage',event=>{
    if(event.key!==scope+'journal')return;
    if(byId('dex-dialog').open)renderDex();
    else syncDexProgress();
  });
  if(selected===null)chooseCharacter();
  if(canCampaign){
    loadCampaign().catch(e=>status(e.message||tr('failed'))).finally(()=>{
      campaignLoading=false;updatePackActions();
    });
    const refresh=async()=>{
      if(!campaignState||document.hidden||busy)return;
      const previous=campaignState;
      try{
        const params=new URLSearchParams({user_id:uid,activity_id:aid});
        const next=await api('/api/game/state?'+params);
        if(previous===campaignState&&!busy){campaignState=next;if(next.server_now)serverOffset=Date.parse(next.server_now)-Date.now();applyPool(next);renderChance();}
      }catch{/* Keep the last known activity available for retry. */}
    };
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    setInterval(refresh,30000);
    setInterval(()=>{
      if(!campaignState||isDemo||!couponsUI)return;
      const now=Date.now()+serverOffset;
      for(const id of ['campaign-offers','campaign-awards','roast-award'])couponsUI.updateCountdowns(byId(id),campaignLocale,now);
      if(couponsUI.drawStatus(campaignState.config,now)!==campaignState.status)refresh();
      else if([...byId('campaign-offers').querySelectorAll('[data-timer-label="expires"]')]
              .some(el=>Number(el.dataset.countdown)<=now&&el.closest('.coupon-row')&&!el.closest('.coupon-row').querySelector('.coupon-status'))){
        renderChance();
      }
    },1000);
  }
})().catch(e=>{document.getElementById('status').textContent='试衣间载入失败，请重新打开页面。 '+e.message;});
