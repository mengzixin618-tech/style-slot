(async function startFittingRoom(){
  'use strict';
  const byId=id=>document.getElementById(id);
  const url=new URL(location.href), portable=Boolean(window.photoPack);
  const practice=url.searchParams.get('practice')==='1' && !url.searchParams.has('activity_id');
  // Older preview links have their own saved outfits and character.
  const legacyWardrobe=url.searchParams.get('style')==='sticker';
  if(!portable && !practice && url.searchParams.get('demo')==='1' &&
     ['localhost','127.0.0.1'].includes(url.hostname) && +url.port>=5174 && +url.port<=5183){
    url.port='5173';url.searchParams.delete('demo');location.replace(url.href);return;
  }
  const base='./assets/ai-wardrobe/';
  async function getJson(path,options){
    const response=await fetch(path,options);
    if(!response.ok)throw Error('Could not load '+path);
    return response.json();
  }
  const [data,fittingAssets]=portable?[window.photoPack.catalog,window.photoPack.fittingAssets]:await Promise.all([
    getJson(base+'catalog.json'),getJson('/assets/items.json',{cache:'no-store'}),
  ]);
  const imageFile=file=>portable?window.photoPack.files[file]:base+file;
  const assetSource=path=>portable?window.photoPack.files[path]:path;
  const turntableRoot='turntable-pilot/';
  const pilotRequested=(practice||portable) && url.searchParams.get('turntable')==='1';
  let pilot, turntable, turntableError=false;
  if(pilotRequested){
    try{
      const manifest=portable?window.photoPack.turntable:getJson(base+turntableRoot+'index.json');
      pilot=await manifest;
      turntable=await createAvatarTurntable(byId('stage'),pilot,name=>imageFile(turntableRoot+name));
    }catch(error){
      pilot=undefined;
      turntableError=true;
      console.warn('Could not load the eight-angle fitting preview',error);
    }
  }
  const fittingItems=fittingAssets.items;
  const wardrobe=createPaperDoll(byId('paper-doll'),fittingItems,assetSource);
  const strings={
    zh:{previous:'回看活动造型',note:'搭配点评',share:'分享活动造型',copied:'造型文案已复制',bonus:'额外次数',fitting:'试衣间',wardrobe:'商品衣橱',saved:'收藏',collection:'我的造型',spin:'随机试搭 ↻',save:'收藏造型',savedLook:'已收藏 ✓',card:'下载造型卡 ↓',source:'SHEIN 商品页 ↗',details:'商品详情',try:'穿上此件',all:'全部',top:'上衣与外套',bottom:'下装',shoes:'鞋履',socks:'袜子',acc:'包袋与帽饰',dress:'连衣裙',mix:'随机穿搭',dressMix:'连衣裙穿搭',intro:'件商品',sets:'套搭配',copy:'选择衣橱单品即可试穿。',zoom:'放大原图',reset:'还原大小',release:'取消保留',kept:'已保留',empty:'你收藏的造型会出现在这里。',savedCard:'造型卡已生成。',draw:'活动抽取',left:'剩余次数',win:'已获得活动奖励',miss:'本轮抽取完成',failed:'载入失败，请重试。',recover:'重试本轮抽取',offline:'活动连接失败，点击重连',remove:'移除收藏',unavailable:'试穿图片载入失败。',again:'重试',sku:'商品编号'},
    en:{previous:'Last campaign look',note:'Styling note',share:'Share campaign look',copied:'Look caption copied',bonus:'Bonus draws',fitting:'Fitting room',wardrobe:'Shop the wardrobe',saved:'Saved',collection:'Saved looks',spin:'Shuffle look ↻',save:'Save look',savedLook:'Saved ✓',card:'Download look card ↓',source:'View on SHEIN ↗',details:'Item details',try:'Wear this piece',all:'All',top:'Tops & layers',bottom:'Bottoms',shoes:'Shoes',socks:'Socks',acc:'Bags & hats',dress:'Dresses',mix:'The separates edit',dressMix:'The dress edit',intro:'pieces',sets:'outfits',copy:'Choose a piece from the wardrobe to try it on.',zoom:'Zoom product photo',reset:'Reset zoom',release:'Release piece',kept:'Holding',empty:'Your saved looks will appear here.',savedCard:'Look card created.',draw:'Enter campaign draw',left:'Draws left',win:'Campaign reward awarded',miss:'Draw complete',failed:'Could not load. Try again.',recover:'Retry this draw',offline:'Reconnect to campaign',remove:'Remove saved look',unavailable:'A fitting image could not load.',again:'Retry',sku:'Product ID'}
  };
  const ram=new Map();
  Object.assign(strings.zh,{
    freeStyling:'自由穿搭',stylingGuide:'去衣橱挑单品试穿，在模特下方点「脱下」。',wardrobeGuide:'点商品图试穿，再点同一件就能脱下。',
    currentlyWorn:'身上单品',takeOff:'脱下',removedItem:'已脱下{name}',
    previewLabel:'试衣预览',assetPending:'试穿素材准备中',outfitPending:'这套搭配包含尚未生成试穿素材的单品。',
    randomOutfit:'随机换装',outfitLoading:'正在准备搭配…',outfitResult:'已试穿 {count} 件',productPhoto:'查看商品原图',
    practiceRibbon:'拉开丝带 · 自由试穿',rewardDrawsLeft:'抽奖剩余次数',unlimitedPacks:'可无限开袋试穿',practiceResult:'自由试穿完成，本轮只记录穿搭。',
    spin:'拉开丝带',chooseCharacter:'选择试衣角色',changeCharacter:'更换角色',confirmCharacter:'确认角色',
    pickerHelp:'角色决定开包搭配池，所有搭配均在同一素体上预览。',gender:'性别',shape:'体型',tone:'肤色',
    female:'女性',slim:'偏纤细',curvy:'曲线型',regular:'中等体型',light:'浅肤色',medium:'中等肤色',deep:'深肤色',
    packTitle:'穿搭卡包',packContents:'本包内容',packTop:'上衣',packBottom:'下装',packAccessory:'随机配件',
    packDress:'连衣裙占上下装两格',packHelp:'拖袋身旋转 · 向右拉带尾',skip:'跳过开袋动画',flipAll:'一键翻开',flipOne:'翻开',sweepHint:'按住，从左向右滑动翻开吊牌',viewResult:'查看吐槽穿搭卡',
    turnLeft:'向左转卡包',turnRight:'向右转卡包',dex:'穿搭图鉴',history:'开包记录',roastCard:'吐槽穿搭卡',
    backToCharacter:'返回当前角色',oldLook:'回看',locked:'已锁定',dexCount:'已收录',firstLook:'第一套造型',
    shoeBadge:'鞋柜开张',tenBadge:'十件衣橱',badgeLocked:'待解锁',badgeWon:'奖杯解锁',badgeUnlocked:'已解锁',
    trophyRoom:'奖杯柜',firstGoal:'完成首次开包',shoeGoal:'累计收录 3 款不同的鞋履',tenGoal:'累计收录 10 件不同商品',
    newPiece:'新收录',uncollected:'待收录',viewNew:'查看本次收录',allCollected:'已全部收录',
    dexTop:'上衣',dexBottom:'下装',dexDress:'连衣裙',dexShoes:'鞋履',dexSocks:'袜子',dexAcc:'配件',
    noHistory:'开过的穿搭卡会保存在这里。',noMatch:'这个角色在当前商品池里没有匹配造型。可选择其他角色。',
    needCharacter:'请先选择角色。',opening:'正在准备本轮造型…',pairedDress:'与上衣同一件',
    noAccessory:'本轮无配件',retryFree:'重试拆包',packMute:'静音',shareFriend:'分享给好友',
    sharedLook:'已交给系统分享',shareDownload:'造型卡已下载，可发给好友。',fittedItem:'已试穿',
    turntableEntry:'八方向试穿',turntableExit:'返回普通试穿',avatarDrag:'左右拖动模特',avatarLeft:'模特向左转',
    avatarRight:'模特向右转',avatarReset:'重置试穿',avatarUnavailable:'八方向试穿素材载入失败。',
    avatarPreview:'八方向试衣预览',pilotEmpty:'本轮保留原鞋',
  });
  Object.assign(strings.en,{
    freeStyling:'Style your look',stylingGuide:'Try on pieces from the wardrobe. Use “Take off” below the model to remove one.',
    wardrobeGuide:'Select a piece to try it on. Select it again to take it off.',
    currentlyWorn:'Currently wearing',takeOff:'Take off',removedItem:'Removed {name}',
    previewLabel:'Fitting preview',assetPending:'Try-on image pending',outfitPending:'Some pieces in this look are still awaiting try-on images.',
    randomOutfit:'Random outfit',outfitLoading:'Preparing outfit…',outfitResult:'Trying on {count} pieces',productPhoto:'View product photo',
    practiceRibbon:'Pull ribbon · free try-on',rewardDrawsLeft:'Reward draws left',unlimitedPacks:'Unlimited try-on packs',practiceResult:'Free try-on complete. Your outfit has been saved.',
    spin:'Pull the ribbon',chooseCharacter:'Choose a fitting character',changeCharacter:'Change character',confirmCharacter:'Confirm character',
    pickerHelp:'Your character determines the pack selection. Every outfit uses the same fitting model.',gender:'Gender',shape:'Body shape',tone:'Skin tone',
    female:'Woman',slim:'Slim',curvy:'Curvy',regular:'Medium build',light:'Light skin',medium:'Medium skin',deep:'Deep skin',
    packTitle:'Outfit pack',packContents:'Inside this pack',packTop:'Top',packBottom:'Bottom',packAccessory:'Surprise accessory',
    packDress:'A dress fills both clothing slots',packHelp:'Drag bag to turn · pull ribbon right',skip:'Skip opening',flipAll:'Reveal all',flipOne:'Reveal',sweepHint:'Press and swipe right to reveal the tags',viewResult:'View outfit card',
    turnLeft:'Rotate pack left',turnRight:'Rotate pack right',dex:'Outfit collection',history:'Pack history',roastCard:'Outfit roast card',
    backToCharacter:'Return to current character',oldLook:'History',locked:'Locked',dexCount:'Collected',firstLook:'First outfit',
    shoeBadge:'Shoe shelf',tenBadge:'Ten-piece wardrobe',badgeLocked:'Locked',badgeWon:'Trophy unlocked',badgeUnlocked:'Unlocked',
    trophyRoom:'Trophy cabinet',firstGoal:'Open your first outfit pack',shoeGoal:'Collect 3 different shoes',tenGoal:'Collect 10 different products',
    newPiece:'New find',uncollected:'Uncollected',viewNew:'View this pack’s finds',allCollected:'All items already collected',
    dexTop:'Tops',dexBottom:'Bottoms',dexDress:'Dresses',dexShoes:'Shoes',dexSocks:'Socks',dexAcc:'Accessories',
    noHistory:'Your opened outfit cards will appear here.',noMatch:'This character has no matching outfit in the current pool. Choose another character.',
    needCharacter:'Choose a character first.',opening:'Preparing this outfit…',pairedDress:'Same dress as the top slot',
    noAccessory:'No accessory this round',retryFree:'Retry opening pack',packMute:'Mute',shareFriend:'Share with friends',
    sharedLook:'Opened your system share options',shareDownload:'Look card downloaded. Send it to a friend.',fittedItem:'Trying on',
    turntableEntry:'Eight-angle try-on',turntableExit:'Back to standard fitting',avatarDrag:'Drag to turn',
    avatarLeft:'Turn model left',avatarRight:'Turn model right',avatarReset:'Reset fitting',
    avatarUnavailable:'The eight-angle preview could not load.',avatarPreview:'Eight-angle fitting preview',
    pilotEmpty:'Keep the current shoes',
  });
  function get(k){try{return localStorage.getItem(k)??ram.get(k);}catch{return ram.get(k);}}
  function set(k,v){ram.set(k,v);try{localStorage.setItem(k,v);}catch{/* Storage may be disabled in local files. */}}
  const scope=pilot?'style-slot.ai-photo.v1.turntable.':'style-slot.ai-photo.v1.';
  const fittingScope=legacyWardrobe?scope+'sticker.':scope;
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
  function readSaved(){return read(fittingScope+'saved',{});}
  const looks=new Map(data.looks.map(look=>[look.id,look]));
  const pilotLook=pilot&&{id:'turntable-pilot',model:pilot.role,items:pilot.products,
    title:{zh:'八方向试穿',en:'Eight-angle fitting'}};
  if(pilotLook)looks.set(pilotLook.id,pilotLook);
  const characters=new Map(data.characters.map(character=>[character.id,character]));
  const productsById=new Map(Object.entries(data.products).map(([key,product])=>[product.id,key]));
  const roleName=id=>characters.get(id)?.name[lang]||'';
  const basicTitle={zh:'基础装',en:'Base outfit',fr:'Tenue de base',es:'Conjunto básico',ja:'ベースコーデ',ar:'الإطلالة الأساسية'};
  const customTitle={zh:'自选穿搭',en:'Your outfit',fr:'Votre tenue',es:'Tu conjunto',ja:'マイコーデ',ar:'إطلالتك'};
  const savedSlotOrder=['dress','top','bottom','socks','shoes','hat','bag'];
  const savedSlot=key=>data.products[key].slot==='acc'?fittingItems[key].slot:data.products[key].slot;
  function customLook(role,items=[]){
    // Random looks may pair a dress with trousers. Preserve the selected slots on save and restore.
    const worn=items.filter(key=>Object.hasOwn(data.products,key)).reduce((chosen,key)=>wardrobe.equip(chosen,key,true),[]);
    worn.sort((a,b)=>savedSlotOrder.indexOf(savedSlot(a))-savedSlotOrder.indexOf(savedSlot(b))||a.localeCompare(b));
    return {id:['custom',role,...worn].join('-'),model:role,items:worn,title:worn.length?customTitle:basicTitle};
  }
  const rolePreview=id=>characters.has(id)?customLook(id):null;
  const outfitKey=role=>fittingScope+'dressing.'+role;
  function remember(look,card){
    set(outfitKey(look.model),JSON.stringify({lookId:look.id,items:look.items,cardId:card?.id}));
  }
  function journal(){return read(scope+'journal',{entries:[],collected:[],badges:[]});}
  const persistJournal=state=>set(scope+'journal',JSON.stringify(state));
  const serializedJournal=fn=>navigator.locks?navigator.locks.request(scope+'journal',fn):Promise.resolve(fn());
  const findCard=id=>journal().entries.find(entry=>entry.id===id)||null;
  let selected=pilot?.role??read(fittingScope+'character',null);
  if(legacyWardrobe&&selected===null)selected=read(scope+'character',null);
  if(!characters.has(selected))selected=null;
  let viewingHistory=false,activeCard=null,profileDraft=selected;
  let lastPlay=null,metrics=null,poolVersion,detailLook=null,failedMode='';
  let viewLooks=pilot?[pilotLook]:data.looks,viewKeys=pilot?pilot.products:Object.keys(data.products);
  let dexKeys=pilot?pilot.products:[...productsById.values()],dexFilter='all',dexRound=null;
  let current=rolePreview(selected)||rolePreview(data.characters[0].id),filter='all',activeItem='',busy=false;
  const stage=byId('stage');
  const avatarControls=byId('avatar-controls'), avatarReset=byId('avatar-reset');
  const turntableEntry=byId('turntable-entry');
  function updateTurntableEntry(){
    if(!practice&&!portable)return;
    const destination=new URL(location.href);
    if(pilot)destination.searchParams.delete('turntable');
    else destination.searchParams.set('turntable','1');
    destination.searchParams.set('lang',lang);
    turntableEntry.href=destination.href;
    turntableEntry.textContent=tr(pilot?'turntableExit':'turntableEntry');
    turntableEntry.hidden=false;
    byId('turntable-picker-entry').href=destination.href;
    byId('turntable-picker-entry').hidden=Boolean(pilot);
    avatarControls.hidden=avatarReset.hidden=!pilot;
    byId('change-character').hidden=Boolean(pilot);
    byId('random-outfit').hidden=Boolean(pilot);
    byId('avatar-turntable').setAttribute('aria-label',tr('avatarPreview'));
    if(pilot)stage.setAttribute('aria-describedby','avatar-drag-help');
  }
  avatarReset.onclick=()=>{
    if(busy||!pilot)return;
    const look=customLook(pilot.role);
    remember(look,null);
    display(look);
  };
  function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;}
  function pressed(b,value){b.setAttribute('aria-pressed',String(value));return b;}
  function status(text=''){byId('status').textContent=text;}
  const [bagModel,renderer]=await Promise.all([loadPackModel(window.photoPack?.bagModel),
    portable?null:import('./pack-renderer.js?v=fan-2').catch(error=>{
    console.warn('Could not load the Three.js bag module',error);
    return null;
  })]);
  const pack=createOutfitPack({
    createRenderer:renderer?.createPackRenderer,
    bagModel,
    untie:openRibbon,
    free:openRibbon,
    campaign:()=>openRound('campaign'),
  });
  function fittingNotice(message=''){
    const notice=byId('fitting-notice');
    notice.textContent=message;notice.hidden=!message;
  }
  for(const layer of byId('paper-doll').querySelectorAll('img')){
    layer.addEventListener('error',()=>fittingNotice(tr('unavailable')));
  }
  function piece(key,lookId=null){
    const item=data.products[key],b=button('',()=>detail(key,lookId)),im=new Image();
    b.dataset.productId=item.id;if(typeof lookId==='string')b.dataset.lookId=lookId;
    b.className='product';im.src=imageFile(key+'.webp');im.alt='';im.loading='lazy';
    const cat=document.createElement('span'),name=document.createElement('strong');
    cat.textContent=tr(item.slot);name.textContent=itemName(item);b.append(im,cat,name);return b;
  }
  function renderCatalog(){
    byId('catalog').replaceChildren(...viewKeys.filter(k=>filter==='all'||data.products[k].slot===filter).map(key=>{
      const tile=document.createElement('div');
      tile.className='wardrobe-piece';
      const wear=piece(key);
      wear.onclick=()=>toggleWornItem(key);
      const badge=document.createElement('span');
      badge.className='take-off-badge';
      badge.setAttribute('aria-hidden','true');
      badge.textContent=tr('takeOff');
      wear.append(badge);
      const details=button(tr('details'),()=>detail(key,null));
      details.className='wardrobe-detail';
      tile.append(wear,details);
      return tile;
    }));
    markWorn();
    const categories=['all','top','bottom','dress','shoes','socks','acc'];
    byId('filters').replaceChildren(...categories.map(k=>pressed(button(tr(k),()=>{filter=k;renderCatalog();}),filter===k)));
  }
  function markWorn(){
    const locked=busy||selected===null;
    for(const tile of byId('catalog').querySelectorAll('.product')){
      const key=productsById.get(tile.dataset.productId);
      const worn=current.items.includes(key);
      pressed(tile,worn);
      tile.setAttribute('aria-label',tr(worn?'takeOff':'try')+' · '+itemName(data.products[key]));
      tile.disabled=locked;
    }
    for(const btn of byId('worn-list').children)btn.disabled=locked;
    byId('try').disabled=locked;
    byId('try').textContent=tr(current.items.includes(activeItem)?'takeOff':'try');
  }
  function renderWornItems(){
    byId('worn-pieces').hidden=!current.items.length;
    byId('worn-list').replaceChildren(...current.items.map(key=>{
      const name=itemName(data.products[key]);
      const chip=button(name,()=>toggleWornItem(key,true));
      const action=document.createElement('span');
      action.textContent=tr('takeOff');
      chip.append(action);
      chip.setAttribute('aria-label',tr('takeOff')+' · '+name);
      return chip;
    }));
  }
  function syncSave(){
    const saved=readSaved();
    byId('count').textContent=Object.keys(saved).length;
    for(const id of ['save','roast-save']){
      byId(id).textContent=saved[current.id]!==undefined?tr('savedLook'):tr('save');
      pressed(byId(id),saved[current.id]!==undefined);
    }
  }
  function display(look,card=null,historical=false){
    current=look;activeCard=card;viewingHistory=historical;
    if(turntable)turntable.render(look.items);
    else wardrobe.render(look.items);
    const photoButton=byId('worn-photo');
    if(!look.items.includes(photoButton.dataset.item)){
      photoButton.dataset.item=look.items.length===1?look.items[0]:'';
    }
    photoButton.hidden=!photoButton.dataset.item;
    byId('outfit-status').textContent='';
    stage.dataset.characterId=look.model;
    stage.dataset.lookId=look.id;
    fittingNotice(turntableError?tr('avatarUnavailable'):
      look.items.some(key=>!wardrobe.hasAsset(key))?tr('outfitPending'):'');
    byId('character-name').textContent=historical
      ? tr('oldLook')+' · '+roleName(look.model)
      : selected===null?'':roleName(selected)+' · '+tr('locked');
    byId('back-to-character').hidden=!historical;
    byId('show-card').hidden=!card;
    byId('lookId').textContent=looks.has(look.id)?look.id.slice(4):'';
    byId('lookTitle').textContent=reviewFor(look,card)?.title||lookName(look);
    byId('items').replaceChildren(...look.items.map(k=>piece(k,look.id)));byId('lookCopy').textContent=tr('copy');
    renderWornItems();syncSave();markWorn();renderPlayTools();
  }
  function restoreSelected(){
    if(selected===null)return;
    const saved=read(outfitKey(selected),null)||(legacyWardrobe?read(scope+'dressing.'+selected,null):null);
    if(!saved&&!legacyWardrobe){
      const previous=journal().entries.find(entry=>entry.characterId===selected&&looks.has(entry.lookId));
      if(previous){const look=looks.get(previous.lookId);remember(look,previous);display(look,previous);return;}
    }
    const known=looks.get(saved?.lookId);
    const look=known?.model===selected?known:customLook(selected,Array.isArray(saved?.items)?saved.items:[]);
    display(look,findCard(saved?.cardId));
  }
  function eligible(characterId=selected){
    return viewLooks.filter(look=>look.model===characterId);
  }
  function drawFrom(pool){
    const rest=pool.filter(look=>look.id!==current.id);
    let candidates=rest.length?rest:pool;
    // Draw a silhouette, then narrow the preset pool by each selected piece.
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
  async function handleRandomOutfit(){
    if(busy||campaignLoading||selected===null)return;
    const pools=new Map();
    for(const key of viewKeys.filter(wardrobe.hasAsset)){
      const slot=fittingItems[key].slot;
      if(!pools.has(slot))pools.set(slot,[]);
      pools.get(slot).push(key);
    }
    if(!pools.size)return;
    const keys=[...pools.values()].map(pool=>pool[Math.floor(Math.random()*pool.length)]);
    const feedback=byId('outfit-status');
    busy=true;
    feedback.textContent=tr('outfitLoading');
    updatePackActions();
    try{
      await Promise.all(keys.map(wardrobe.preload));
      const look=customLook(selected,keys);
      remember(look,null);
      stage.scrollIntoView({block:'nearest'});
      display(look);
      feedback.textContent=tr('outfitResult').replace('{count}',String(look.items.length));
    }catch{
      feedback.textContent=tr('unavailable');
    }finally{
      busy=false;
      updatePackActions();
    }
  }
  byId('random-outfit').onclick=handleRandomOutfit;
  byId('worn-photo').onclick=()=>detail(byId('worn-photo').dataset.item,current.id);
  function updatePackActions(){
    const disabled=busy||campaignLoading||selected===null;
    byId('change-character').disabled=busy||Boolean(pendingDraw());
    avatarReset.disabled=disabled;
    byId('random-outfit').disabled=disabled||!viewKeys.some(wardrobe.hasAsset);
    markWorn();
    if(canCampaign)renderChance();
    else{
      byId('shuffle').disabled=disabled;
      byId('shuffle').textContent=tr(failedMode==='free'?'retryFree':'spin');
      pack.setLocked(disabled);
    }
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
      const b=button(character.name[lang],()=>{profileDraft=character.id;profileOptions();});
      const attributes=document.createElement('small');
      attributes.textContent=[tr(character.shape),tr(character.tone)].join(' · ');
      b.dataset.character=character.id;
      b.append(attributes);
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
    const firstPick=selected===null;
    selected=profileDraft;
    set(fittingScope+'character',JSON.stringify(selected));
    failedMode='';
    restoreSelected();
    byId('character-picker').close();
    status(eligible().length?'':tr('noMatch'));
    updatePackActions();
    if(firstPick&&matchMedia('(max-width:760px)').matches&&(!location.hash||location.hash==='#main'||location.hash==='#pack-view')){
      byId('shuffle').scrollIntoView({block:'nearest',behavior:'instant'});
    }
  };
  byId('back-to-character').onclick=()=>restoreSelected();
  function detail(key,lookId){
    if(!data.products[key])return;activeItem=key;detailLook=lookId;const p=data.products[key],dialog=byId('detail');
    metrics?.track('detail',p.id,lookId);byId('detail-status').textContent='';
    byId('itemTitle').textContent=itemName(p);byId('product').src=imageFile(key+'.webp');byId('product').alt=itemName(p);
    byId('product-description').textContent=fittingLanguage?.localizedProduct(campaignLocale,key,p).description||'';
    byId('source').href=p.url;byId('sku').textContent=p.sku?tr('sku')+' '+p.sku:p.id;
    document.querySelector('.photo').classList.remove('zoom');byId('zoom').textContent=tr('zoom');syncProductSave();
    byId('try').textContent=tr(current.items.includes(key)?'takeOff':'try');
    dialog.showModal();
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
  function toggleWornItem(key,fromWornList=false){
    if(busy||!data.products[key])return;
    if(selected===null){byId('detail-status').textContent=tr('needCharacter');return;}
    const index=current.items.indexOf(key);
    const removing=index!==-1;
    if(!removing&&!wardrobe.hasAsset(key)){
      const message=tr('assetPending')+' · '+itemName(data.products[key]);
      if(byId('detail').open)byId('detail-status').textContent=message;
      else {fittingNotice(message);stage.scrollIntoView({block:'nearest'});}
      return;
    }
    if(viewingHistory&&!removing)restoreSelected();
    const items=removing?current.items.filter(item=>item!==key):wardrobe.equip(current.items,key);
    const look=customLook(selected,items);
    if(!removing)byId('worn-photo').dataset.item=key;
    remember(look,null);
    display(look);
    if(byId('detail').open)byId('detail').close();
    if(byId('dex-dialog').open)byId('dex-dialog').close();
    if(removing)byId('outfit-status').textContent=tr('removedItem').replace('{name}',itemName(data.products[key]));
    const entry=byId('free-styling');
    if(fromWornList){
      const buttons=byId('worn-list').children;
      (buttons[Math.min(index,buttons.length-1)]||entry).focus();
    }else{
      entry.focus({preventScroll:true});
      byId('fitting-panel').scrollIntoView({block:'start'});
    }
  }
  byId('try').onclick=()=>toggleWornItem(activeItem);
  function toggleSave(){
    const saved=readSaved();
    if(saved[current.id]!==undefined)delete saved[current.id];
    else {saved[current.id]={model:current.model,items:current.items,cardId:activeCard?.id};metrics?.track('save_look',current.id,current.id);}
    set(fittingScope+'saved',JSON.stringify(saved));syncSave();
  }
  byId('save').onclick=byId('roast-save').onclick=toggleSave;
  function historyButton(look,label,open){
    const b=button(label,open),preview=new Image();
    (turntable||wardrobe).portrait(preview,look).catch(()=>{});preview.alt='';b.prepend(preview);
    b.dataset.lookId=look.id;
    return b;
  }
  byId('albumBtn').onclick=()=>{if(busy)return;const entries=Object.entries(readSaved());
    byId('savedList').replaceChildren(...entries.flatMap(([id,value])=>{
      const l=looks.get(id)||(characters.has(value?.model)&&Array.isArray(value?.items)?customLook(value.model,value.items):null);
      if(!l)return [];
      const card=findCard(value?.cardId);
      return historyButton(l,reviewFor(l,card)?.title||lookName(l),()=>{
        display(l,card,true);byId('album').close();byId('main').scrollIntoView();
      });
    }));
    if(!byId('savedList').childElementCount)byId('savedList').textContent=tr('empty');byId('album').showModal();
  };
  document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());

  function localCopy(look){
    if(look===pilotLook){
      return lang==='zh'
        ? {title:lookName(look),roast:'手包最后到场，出镜倒很准时。',tip:'转到侧面和背面，看看裙摆和包带如何落在身上。'}
        : {title:lookName(look),roast:'The bag arrived last and still made the shot.',tip:'Turn to the side and back to see how the skirt and bag hang.'};
    }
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
    const parent=toast.parentElement;
    if(byId('roast-dialog').open)byId('roast-dialog').append(toast);
    toast.hidden=false;
    return new Promise(resolve=>setTimeout(()=>{toast.hidden=true;parent.append(toast);resolve();},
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
      return historyButton(look,reviewFor(look,entry).title,()=>{
        byId('history-dialog').close();display(look,entry,true);showCard();
      });
    }));
    if(!entries.length)byId('history-list').textContent=tr('noHistory');
    byId('history-dialog').showModal();
  };
  let shareImage,shareBusy=false;
  function showCard(premiere=false){
    if(!activeCard)return;
    const look=looks.get(activeCard.lookId);
    const {title,roast,tip}=reviewFor(look,activeCard);
    (turntable||wardrobe).portrait(byId('roast-photo'),look).catch(()=>{});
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
      const card=activeCard, shareButton=byId('roast-share'), feedback=byId('roast-share-status');
      feedback.hidden=true;
      const preview={card,blob:null};shareImage=preview;
      shareButton.disabled=true;
      renderCardPng(look,card).then(blob=>{preview.blob=blob;}).catch(()=>{}).finally(()=>{
        if(shareImage===preview)shareButton.disabled=shareBusy;
      });
      dialog.showModal();
      if(premiere===true)pack.presentCard(dialog);
    }
  }
  byId('show-card').onclick=showCard;

  async function renderCardPng(look,card){
      const copy=reviewFor(look,card);
      const im=await (turntable?turntable.snapshot(look.items):wardrobe.snapshot(look));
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
      g.fillText('SHEIN STYLE  /  '+look.id.toUpperCase()+'  /  '+roleName(look.model),36,841);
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
      return blob;
  }
  function downloadPng(blob,name){
    const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  async function exportCard(){
    try{
      const look=current,card=activeCard;
      const blob=(shareImage?.card===card && shareImage.blob)||await renderCardPng(look,card);
      downloadPng(blob,look.id+'-outfit.png');status(tr('savedCard'));
    }catch{status(tr('failed'));}
  }
  byId('card').onclick=byId('roast-export').onclick=exportCard;
  const canCampaign=!portable&&!pilot;
  let campaignState=null,api,uid,aid,modeKey,campaignUI,couponsUI,localization,campaignLoading=canCampaign;
  let serverOffset=0;
  const market=url.searchParams.get('market')||'US';
  const isDemo=practice;
  const pendingDraw=()=>{
    const value=modeKey&&get(modeKey+'.pending');
    if(!value)return null;
    try{return JSON.parse(value);}catch{return {request_id:value,character_id:null,held_item_id:null};}
  };
  function unlimitedTryOn(){
    return isDemo && campaignState?.remaining_chances===0 && !pendingDraw();
  }
  function openRibbon(){
    return openRound(!canCampaign||unlimitedTryOn()?'free':'campaign',isDemo);
  }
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
      byId('campaign-name').textContent=(isDemo?(lang==='zh'?'本机练习 · ':'Local practice · '):'')+campaignUI.title(cfg,campaignLocale);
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
    const tryOn=unlimitedTryOn();
    byId('shuffle').disabled=tryOn?(busy||campaignLoading||selected===null):byId('draw').disabled;
    byId('shuffle').textContent=tryOn?tr('practiceRibbon'):tr('spin');
    pack.setLocked(byId('shuffle').disabled);
    byId('campaign-rules').hidden=!campaignState;
    if(!campaignState||isDemo)byId('chance').textContent=campaignState
      ?tr('rewardDrawsLeft')+' '+campaignState.remaining_chances+(tryOn?' · '+tr('unlimitedPacks'):''):'';
  }
  function renderCouponResult(){
    const target=byId('roast-award'),play=activeCard?.play;
    if(activeCard?.practiceOnly){
      target.hidden=false;target.textContent=tr('practiceResult');return;
    }
    target.hidden=!play||!couponsUI;
    if(target.hidden)return;
    if(play.coupon_award)couponsUI.paintAward(target,play.coupon_award,campaignLocale,Date.now()+serverOffset);
    else if(play.reward)target.textContent=campaignUI.rewardName(play.reward,campaignLocale);
    else target.textContent=campaignUI.pickCampaignCopy(campaignState?.config||{},campaignLocale)?.miss||couponsUI.campaignText(campaignLocale,'miss');
  }
  function applyPool(state){
    const pool=state.config?.gameplay_rules?.product_pool;
    if(poolVersion===state.config_version && poolVersion!==undefined)return;
    poolVersion=state.config_version;
    if(!isDemo){
      campaignLocale=state.config.locales.includes(requestedLocale)?requestedLocale:state.config.default_locale;
      if(requestedLocale==='zh'){
        campaignLocale=state.config.locales.find(locale=>reviewLanguage(locale)==='zh')||'zh';
      }
      lang=campaignLocale.toLowerCase().startsWith('zh')?'zh':'en';
    }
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
    if(isDemo){
      const {createPreviewService,markets}=await import('./store-demo.js');
      if(!Object.hasOwn(markets,market))throw Error('该站点没有独立练习模板，请打开已发布活动。');
      api=createPreviewService(market,data);
    }
    else {
      api=request;
      [localization,fittingLanguage]=await Promise.all([import('./i18n.js'),import('./fitting-language.js')]);
      if(!metrics)metrics=(await import('./product-metrics.js')).createMetrics();
    }
    uid=get('style-slot.player.v1')||crypto.randomUUID();set('style-slot.player.v1',uid);aid=isDemo?'demo-'+market:(aid||url.searchParams.get('activity_id'));
    campaignState=await api(query('/api/game/state',{user_id:uid,activity_id:aid,market:aid?null:url.searchParams.get('market')}));
    if(campaignState.server_now)serverOffset=Date.parse(campaignState.server_now)-Date.now();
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
    display(look,card,true);showCard();
  };
  byId('note').onclick=showCard;
  async function shareLook(){
    const card=activeCard,play=card?.play;
    if(!card||shareBusy)return;
    const look=looks.get(card.lookId),copy=reviewFor(look,card);
    const caption=[copy.title,copy.roast,copy.tip].filter(Boolean).join('\n');
    const feedback=byId('roast-share-status');
    const report=message=>{
      feedback.textContent=message;feedback.hidden=false;status(message);
    };
    const buttons=[byId('share'),byId('roast-share')];
    shareBusy=true;buttons.forEach(button=>button.disabled=true);
    try{
      const name=look.id+'-outfit.png',blob=shareImage?.card===card?shareImage.blob:null;
      const files=blob?[new File([blob],name,{type:'image/png'})]:null;
      let message;
      if(navigator.share&&files&&navigator.canShare?.({files})){
        await navigator.share({title:copy.title,text:caption,files});message=tr('sharedLook');
      }else if(navigator.share&&!blob){
        await navigator.share({title:copy.title,text:caption});message=tr('sharedLook');
      }else{
        let copied=false;
        try{if(navigator.clipboard){await navigator.clipboard.writeText(caption);copied=true;}}catch{/* PNG sharing still works. */}
        downloadPng(blob||await renderCardPng(look,card),name);
        message=(copied?tr('copied')+' · ':'')+tr('shareDownload');
      }
      report(message);
      if(play&&campaignState&&play.activity_id===aid){
        const result=await api('/api/game/share',{user_id:uid,activity_id:aid,play_id:play.play_id});
        campaignState={...campaignState,remaining_chances:result.remaining_chances};renderChance();
        if(result.granted)report(message+' · '+tr('bonus')+' +'+result.granted);
      }
    }catch(e){if(e.name!=='AbortError')report(e.message||tr('failed'));}
    finally{shareBusy=false;buttons.forEach(button=>button.disabled=false);}
  }
  byId('share').onclick=byId('roast-share').onclick=shareLook;

  function revealTiles(look,newProductIds){
    const slots=Object.fromEntries(look.items.map(key=>[data.products[key].slot,key]));
    const fresh=new Set(newProductIds);
    function productTile(key,suffix='',stamp=true){
      if(!key)return {name:tr('noAccessory')};
      const item=data.products[key];
      return {key,name:itemName(item)+(suffix?' · '+suffix:''),photo:imageFile(key+'.webp'),
        description:fittingLanguage?.localizedProduct(campaignLocale,key,item).description,
        stamp:stamp&&fresh.has(item.id)?tr('newPiece'):''};
    }
    return [
      {label:tr('packTop'),products:[productTile(slots.dress||slots.top)]},
      {label:tr('packBottom'),products:[productTile(slots.dress||slots.bottom,slots.dress&&tr('pairedDress'),!slots.dress)]},
      {label:tr('shoes'),products:[look===pilotLook?{name:tr('pilotEmpty')}:productTile(slots.shoes)]},
      {label:tr('packAccessory'),products:slots.acc&&slots.socks
        ? [productTile(slots.acc),productTile(slots.socks)] : [productTile(slots.acc||slots.socks)]},
    ];
  }

  function prepareFitting(look){
    const label=byId('fitting-item');
    const previous=[current,activeCard,viewingHistory];
    let worn=pilot?[...current.items]:[];
    const fitted=new Set();
    let queue=Promise.resolve(),complete=false;
    if(!pilot)display(customLook(look.model));
    label.hidden=true;
    stage.dataset.fitted='0';

    async function animateItem(item,frames,duration,easing){
      const first=frames[0],last=frames.at(-1);
      let animation;
      try{animation=item.animate?.(frames,{duration,easing,fill:'both'});}
      catch{/* The CSS transition handles unavailable motion effects. */}
      if(animation){
        await animation.finished.catch(()=>{});
        Object.assign(item.style,{transform:last.transform,opacity:last.opacity});
        animation.cancel();
        return;
      }
      Object.assign(item.style,{transform:first.transform,opacity:first.opacity});
      item.getBoundingClientRect();
      item.style.transition=`transform ${duration}ms ${easing}, opacity ${duration}ms ${easing}`;
      Object.assign(item.style,{transform:last.transform,opacity:last.opacity});
      await new Promise(resolve=>setTimeout(resolve,duration));
      item.style.transition='';
    }

    function flyToTurntable(sprite, key, origin, stacked){
      const [ax,ay]=origin;
      const beginning=performance.now();
      return new Promise(resolve=>{
        function step(now){
          const progress=Math.min(1,(now-beginning)/770);
          const [x,y]=turntable.stagePoint(key);
          const path=progress*progress*(3-2*progress);
          const arc=4*path*(1-path)*(stacked?28:Math.min(106,Math.abs(x-ax)*.23+30));
          const size=.43*(1-path)+.14*path+.80*Math.sin(Math.PI*path);
          const opacity=Math.min(1,(1-progress)/.14);
          sprite.style.transform=`translate3d(${ax+(x-ax)*path}px,${ay+(y-ay)*path-arc}px,0) rotate(${-8*Math.sin(Math.PI*path)}deg) scale(${size})`;
          sprite.style.opacity=opacity;
          stage.dataset.flightAngle=stage.dataset.angle;
          stage.dataset.flightTarget=[x,y].join(',');
          if(progress<1&&!complete)requestAnimationFrame(step);
          else resolve();
        }
        requestAnimationFrame(step);
      });
    }

    async function land(product,card,chime){
      if(!wardrobe.hasAsset(product.key))return;
      const nextWorn=wardrobe.equip(worn,product.key,true);
      const ready=turntable?true:wardrobe.preload(product.key).catch(()=>null);
      const piece=card.querySelector(`[data-product-key="${CSS.escape(product.key)}"] img`)||card;
      if(turntable){
        const target=turntable.stagePoint(product.key)[1];
        const minimum=document.querySelector('header').getBoundingClientRect().bottom+54;
        if(target<minimum)window.scrollBy({top:target-minimum,behavior:'instant'});
      }
      const to=stage.getBoundingClientRect(),from=piece.getBoundingClientRect();
      const [x,y]=(turntable||wardrobe).stagePoint(product.key);
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      const sprite=new Image();sprite.src=product.photo;sprite.alt=product.name;sprite.className='fitting-flight';
      sprite.dataset.productKey=product.key;
      sprite.setAttribute('aria-hidden','true');
      const ax=from.left+from.width/2,ay=from.top+from.height/2;
      const stacked=to.bottom<from.top;
      const lift=stacked ? ay+(y-ay)*.56 : Math.max(62,Math.min(ay,y)-Math.min(76,Math.abs(ax-x)*.19+30));
      const start={transform:`translate3d(${ax}px,${ay}px,0) scale(${reduced ? .76 : .45})`,opacity:1};
      const end={transform:`translate3d(${x}px,${y}px,0) scale(.12)`,opacity:0};
      document.body.append(sprite);
      stage.dataset.inFlight='true';
      try{
        if(turntable&&!reduced){
          Object.assign(sprite.style,start);
          await flyToTurntable(sprite,product.key,[ax,ay],stacked);
        }else await animateItem(sprite,reduced?[start,end]:[
          start,
          {transform:`translate3d(${ax+(x-ax)*.14}px,${ay+(lift-ay)*.42}px,0) rotate(-6deg) scale(.96)`,offset:.21},
          {transform:`translate3d(${ax+(x-ax)*.55}px,${lift}px,0) rotate(-4deg) scale(1.06)`,offset:.55},
          end,
        ],reduced?430:770,'ease-in-out');
        sprite.remove();
        if(!await ready||complete)return;
        worn=nextWorn;
        display(customLook(look.model,worn));
        fitted.add(product.key);stage.dataset.fitted=String(fitted.size);
        label.textContent=tr('fittedItem')+' · '+product.name;label.hidden=false;
        chime();
        if(!reduced){
          const [landX,landY]=(turntable||wardrobe).stagePoint(product.key);
          const flare=document.createElement('i');flare.className='fitting-impact';flare.setAttribute('aria-hidden','true');
          flare.style.left=landX-30+'px';flare.style.top=landY-30+'px';document.body.append(flare);
          animateItem(flare,[{transform:'scale(.32)',opacity:1},{transform:'scale(1.85)',opacity:0}],
            260,'ease-out').finally(()=>flare.remove());
        }
      }finally{
        sprite.remove();
        delete stage.dataset.inFlight;
        delete stage.dataset.flightAngle;
        delete stage.dataset.flightTarget;
      }
    }
    return {
      reveal(tile,card,chime){
        queue=queue.catch(()=>{}).then(async()=>{
          for(const product of tile.products)if(!complete&&product.key&&!fitted.has(product.key))await land(product,card,chime);
        });
        return queue;
      },
      clear(committed=false){
        if(complete)return;
        complete=true;label.hidden=true;
        delete stage.dataset.inFlight;
        delete stage.dataset.fitted;
        if(!committed)display(...previous);
      },
    };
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

  async function openRound(mode,allowPractice=false){
    if(busy||campaignLoading||selected===null)return;
    const pending=mode==='campaign'?pendingDraw():null;
    const candidates=eligible();
    if(!pending&&(!canCampaign||campaignState||mode==='free')&&!candidates.length){
      pack.resetRibbon(true);status(tr('noMatch'));return;
    }
    busy=true;updatePackActions();status(tr('opening'));
    const selectedForRound=selected;
    let fitting;
    try{
      let look,play;
      if(mode==='campaign'){
        if(!campaignState){await loadCampaign();status();pack.resetRibbon(true);return;}
        const payload=pending||{request_id:crypto.randomUUID(),character_id:selectedForRound,held_item_id:null,expected_version:campaignState.config_version};
        set(modeKey+'.pending',JSON.stringify(payload));
        const result=await api('/api/game/spin',{
          ...payload,user_id:uid,activity_id:aid,locale:campaignLocale,presentation:'ai-photo',
        }).catch(error=>{
          // Another local tab may have used the last draw since the ribbon was enabled.
          if(!allowPractice||!isDemo||error.code!=='no_chances_left')throw error;
          if(pendingDraw()?.request_id===payload.request_id)set(modeKey+'.pending','');
          campaignState={...campaignState,remaining_chances:0};
          renderChance();
          return null;
        });
        if(result){
          look=looks.get(result.photo_look);
          const resultIds=result.outfit_items?.map(item=>item.item_id);
          if(!look||(result.character_id!=null&&result.character_id!==look.model)||
            (payload.character_id!=null&&look.model!==payload.character_id)||
            JSON.stringify(resultIds)!==JSON.stringify(look.items.map(key=>data.products[key].id)))throw Error(tr('failed'));
          play={activity_id:aid,play_id:result.play_id,request_id:result.request_id,
            photo_look:look.id,reward:result.reward,coupon_award:result.coupon_award};
          campaignState={...campaignState,remaining_chances:result.remaining_chances,
            coupon_awards:result.coupon_award?[result.coupon_award,...(campaignState.coupon_awards||[])
              .filter(award=>award.play_id!==result.play_id || !award.play_id)]:campaignState.coupon_awards};
          renderChance();
          const snapshot=campaignState;
          api(campaignUI.query('/api/game/state',{user_id:uid,activity_id:aid})).then(next=>{
            if(campaignState!==snapshot)return;
            campaignState=next;
            if(next.server_now)serverOffset=Date.parse(next.server_now)-Date.now();
            if(busy)renderChance();
            else updatePackActions();
          }).catch(()=>{});
        }
      }
      if(!play){
        if(!candidates.length){pack.resetRibbon(true);status(tr('noMatch'));return;}
        look=drawFrom(candidates);
      }
      if(viewingHistory)restoreSelected();
      const copy=localCopy(look);
      const notesController=new AbortController();
      const commentary=play?campaignCopy(play,look,copy,notesController):Promise.resolve(copy);
      const record={
        id:play?play.activity_id+':'+play.play_id:crypto.randomUUID(),
        lookId:look.id,characterId:look.model,play,practiceOnly:isDemo&&!play,copy,copyLanguage:reviewLanguage(campaignLocale),
      };
      let saved=pilot?null:await addCard(record,look);
      const seen=pilot?new Set(journal().collected):null;
      const newProductIds=saved?saved.newProductIds:productIds(look).filter(id=>!seen.has(id));
      if(saved)remember(look,saved.record);
      syncDexProgress();
      fitting=prepareFitting(look);
      const animation=pack.animate(revealTiles(look,newProductIds),{skip:tr('skip'),all:tr('flipAll'),one:tr('flipOne')},fitting.reveal);
      if(play){
        lastPlay=play;
        set(modeKey+'.last',JSON.stringify(lastPlay));set(modeKey+'.pending','');
      }
      if(await animation)notesController.abort();
      if(!saved){
        saved=await addCard(record,look);
        remember(look,saved.record);
      }
      const finishedCopy=await commentary;
      if(finishedCopy!==copy){
        await serializedJournal(()=>{
          const state=journal(),entry=state.entries.find(item=>item.id===saved.record.id);
          if(entry){entry.copy=finishedCopy;persistJournal(state);}
        });
        saved.record.copy=finishedCopy;
      }
      failedMode='';
      fitting.clear(true);
      display(look,saved.record,look.model!==selected);
      syncDexProgress();
      stage.classList.remove('revealed');void stage.offsetWidth;stage.classList.add('revealed');
      const copyPack=play&&campaignUI.pickCampaignCopy(campaignState.config,campaignLocale);
      status(play?.reward?(copyPack?.win||(!isDemo?couponsUI.campaignText(campaignLocale,'won'):tr('win')))+' · '+campaignUI.rewardName(play.reward,campaignLocale):
        play?(copyPack?.miss||(!isDemo?couponsUI.campaignText(campaignLocale,'miss'):tr('miss'))):'');
      await waitForRewardBrowse();
      showCard(true);
      await showBadges(saved.badges);
    }catch(error){
      if(mode==='campaign'&&error.status>=400&&error.status<500){
        if(modeKey)set(modeKey+'.pending','');
        await loadCampaign().catch(()=>{});
      }
      failedMode=mode;
      status(error.code==='no_matching_photo'?tr('noMatch'):error.message||tr('failed'));
    }finally{
      fitting?.clear();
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
      let game=byId('published-game');
      if(!game){game=document.createElement('a');game.id='published-game';byId('campaign').after(game);}
      const liveUrl=new URL('http://127.0.0.1:5173/ai-fitting.html');
      for(const key of ['activity_id','market','lang'])if(url.searchParams.has(key))liveUrl.searchParams.set(key,url.searchParams.get(key));
      game.href=liveUrl.href;game.textContent=lang==='zh'?'离线试衣 · 进入已发布活动抽奖 ↗':'Offline fitting · Open the published draw ↗';
      return;
    }
    const demo=isDemo;
    byId('studio-entry').textContent=lang==='zh'?'运营工作台':'Campaign studio';
    const entry=new URL(demo?'./demo.html#studio':'./studio.html',url);
    const activity=aid||url.searchParams.get('activity_id');
    if(demo){entry.searchParams.set('market',market);entry.searchParams.set('practice','1');}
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
    updateTurntableEntry();
    byId('lang').textContent=live?localization.localeLabel(campaignLocale):(lang==='zh'?'EN':'中文');
    if(live){
      document.title=localization.t(campaignLocale,'pageTitle');
      campaignUI.setUiLocale(campaignLocale);
      byId('pack-tags').setAttribute('aria-label',tr('packContents'));
      byId('campaign-offers').setAttribute('aria-label',couponsUI.campaignText(campaignLocale,'offers'));
    }
    byId('intro').textContent=viewKeys.length+' '+tr('intro')+'  /  '+viewLooks.length+' '+tr('sets');
    byId('paper-doll').setAttribute('aria-label',tr('previewLabel'));
    display(current,activeCard,viewingHistory);renderCatalog();updatePackActions();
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
