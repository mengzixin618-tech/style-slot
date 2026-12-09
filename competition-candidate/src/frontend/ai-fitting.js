(async function startFittingRoom(){
  'use strict';
  const byId=id=>document.getElementById(id);
  const url=new URL(location.href), portable=Boolean(window.photoPack);
  const studioPreview=!portable && !url.searchParams.has('activity_id') && url.searchParams.get('studio_preview');
  const embeddedStudio=Boolean(studioPreview&&url.searchParams.get('embed_preview')==='1');
  const localPlayer=!portable&&['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  const prizePreview=localPlayer&&url.searchParams.get('prize_preview')==='1';
  const practice=url.searchParams.get('practice')==='1' && (!url.searchParams.has('activity_id')||
    url.searchParams.get('demo')==='1'&&url.searchParams.get('activity_id')==='demo-'+(url.searchParams.get('market')||'US'));
  const fiveTierPractice=practice&&url.searchParams.get('practice_ui')==='v11';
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
    getJson(base+'catalog.json',{cache:'no-cache'}),getJson('/assets/items.json',{cache:'no-store'}),
  ]);
  const imageFile=file=>portable?window.photoPack.files[file]:base+file;
  const assetSource=path=>portable?window.photoPack.files[path]:path;
  const fittingItems=fittingAssets.items;
  const mainBoard=byId('paper-doll');
  const wardrobe=createPaperDoll(mainBoard,fittingItems,assetSource);
  const turntableRoot='turntable-hd/';
  const turntableRevision='?v=footwear-fit-2';
  const pilotRequested=(practice||portable) && url.searchParams.get('turntable')==='1';
  let angleManifest, turntable, turntableError=false;
  if(!portable||pilotRequested){
    try{
      angleManifest=portable?window.photoPack.turntable:await getJson(base+turntableRoot+'index.json'+turntableRevision);
      turntable=await createAvatarTurntable(byId('stage'),angleManifest,name=>imageFile(turntableRoot+name)+(portable?'':turntableRevision),wardrobe);
    }catch(error){
      turntableError=true;
      console.warn('Could not load the multi-angle fitting preview',error);
    }
  }
  // The standalone fitting pilot owns a separate wardrobe. Campaigns keep their
  // published pool, character selection and awards while using the same renderer.
  const pilot=pilotRequested&&turntable?angleManifest:null;
  const strings={
    zh:{previous:'回看活动造型',note:'搭配点评',share:'分享活动造型',copied:'造型文案已复制',bonus:'额外次数',fitting:'试衣间',wardrobe:'商品衣橱',saved:'收藏',collection:'我的造型',spin:'随机试搭 ↻',save:'收藏造型',savedLook:'已收藏 ✓',card:'下载造型卡 ↓',source:'SHEEN 商品页 ↗',details:'商品详情',try:'穿上此件',all:'全部',top:'上衣与外套',bottom:'下装',shoes:'鞋履',socks:'袜子',acc:'包袋与帽饰',dress:'连衣裙',mix:'随机穿搭',dressMix:'连衣裙穿搭',intro:'件商品',sets:'套搭配',copy:'选择衣橱单品即可试穿。',zoom:'放大原图',reset:'还原大小',release:'取消保留',kept:'已保留',empty:'你收藏的造型会出现在这里。',savedCard:'造型卡已生成。',draw:'活动抽取',left:'剩余次数',win:'已获得活动奖励',miss:'本轮抽取完成',failed:'载入失败，请重试。',recover:'重试本轮抽取',offline:'活动连接失败，点击重连',remove:'移除收藏',unavailable:'试穿图片载入失败。',again:'重试',sku:'商品编号'},
    en:{previous:'Last campaign look',note:'Styling note',share:'Share campaign look',copied:'Look caption copied',bonus:'Bonus draws',fitting:'Fitting room',wardrobe:'Wardrobe',saved:'Saved',collection:'My looks',spin:'Shuffle look ↻',save:'Save look',savedLook:'Saved ✓',card:'Download look card ↓',source:'View on SHEEN ↗',details:'Item details',try:'Wear this piece',all:'All',top:'Tops & layers',bottom:'Bottoms',shoes:'Shoes',socks:'Socks',acc:'Bags & hats',dress:'Dresses',mix:'The separates edit',dressMix:'The dress edit',intro:'pieces',sets:'outfits',copy:'Choose a piece from the wardrobe to try it on.',zoom:'Zoom product photo',reset:'Reset zoom',release:'Release piece',kept:'Holding',empty:'Your saved looks will appear here.',savedCard:'Look card created.',draw:'Enter campaign draw',left:'Draws left',win:'Campaign reward awarded',miss:'Draw complete',failed:'Could not load. Try again.',recover:'Retry this draw',offline:'Reconnect to campaign',remove:'Remove saved look',unavailable:'A fitting image could not load.',again:'Retry',sku:'Product ID'}
  };
  Object.assign(strings.zh,{
    bagLoading:'正在载入购物袋…',bagFailed:'购物袋载入失败，可重新加载页面，或先去衣橱试穿。',workbench:'试衣工作台',wornDetails:'身上单品',pieceCount:'{count} 件',baseHint:'当前为素体基础装，可在衣橱试穿单品或开启卡包。',
    mySaved:'我的收藏',prizeDrawer:'查看活动奖池、中奖概率与规则',wornBadge:'已穿 · 点击脱下',packReady:'可抽',packWaiting:'待开启',
  });
  Object.assign(strings.en,{
    bagLoading:'Loading the shopping bag…',bagFailed:'The shopping bag could not load. Reload or try pieces from the wardrobe.',workbench:'Fitting workbench',wornDetails:'Worn pieces',pieceCount:'{count} pcs',baseHint:'Base outfit. Try a piece from the wardrobe or open an outfit pack.',
    mySaved:'Saved looks',prizeDrawer:'View prize pool, odds & rules',wornBadge:'Worn · Remove',packReady:'Ready',packWaiting:'Pending',
  });
  const ram=new Map();
  Object.assign(strings.zh,{
    freeStyling:'自由穿搭',stylingGuide:'去衣橱挑单品试穿，在模特下方点「脱下」。',wardrobeGuide:'点商品图试穿，再点同一件就能脱下。',
    currentlyWorn:'当前穿搭',takeOff:'脱下',undoRemoval:'撤回',removedItem:'已脱下{name}',
    livePreview:'实时试穿预览',clearOutfit:'一键全脱',clearedOutfit:'穿搭已清空。',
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
    sharedLook:'已交给系统分享',shareDownload:'造型卡已下载，可发给好友。',
    turntableEntry:'多角度试穿',turntableExit:'返回普通试穿',avatarDrag:'左右拖动模特',avatarLeft:'模特向左转',
    avatarFrontOnly:'这套搭配在当前体型下仅支持正面预览。',avatarAvailable:'可查看 {count} 个视角，左右拖动切换。',
    avatarRight:'模特向右转',avatarReset:'重置试穿',avatarUnavailable:'多角度试穿素材载入失败。',
    avatarPreview:'多角度试衣预览',pilotEmpty:'本轮保留原鞋',
    avatarBodySize:'体型',avatarBodySmall:'小体型',avatarBodyMedium:'中体型',avatarBodyLarge:'大体型',
    avatarBodyUnavailable:'体型切换失败，请重试。',
  });
  Object.assign(strings.en,{
    freeStyling:'Style your look',stylingGuide:'Try on pieces from the wardrobe. Use “Take off” below the model to remove one.',
    wardrobeGuide:'Select a piece to try it on. Select it again to take it off.',
    currentlyWorn:'Currently wearing',takeOff:'Take off',undoRemoval:'Undo',removedItem:'Removed {name}',
    livePreview:'Live fitting preview',clearOutfit:'Clear all',clearedOutfit:'Outfit cleared.',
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
    sharedLook:'Opened your system share options',shareDownload:'Look card downloaded. Send it to a friend.',
    turntableEntry:'Multi-angle try-on',turntableExit:'Back to standard fitting',avatarDrag:'Drag to turn',
    avatarFrontOnly:'This outfit has a front view at the selected body size.',avatarAvailable:'Drag to see {count} available views.',
    avatarLeft:'Turn model left',avatarRight:'Turn model right',avatarReset:'Reset fitting',
    avatarUnavailable:'The multi-angle preview could not load.',avatarPreview:'Multi-angle fitting preview',
    pilotEmpty:'Keep the current shoes',
    avatarBodySize:'Body size',avatarBodySmall:'Small',avatarBodyMedium:'Medium',avatarBodyLarge:'Large',
    avatarBodyUnavailable:'Could not change body size. Try again.',
  });
  Object.assign(strings.zh,{exitPreview:'返回活动',testDraw:'试抽一次',previewWin:'试抽中奖',winHeading:'恭喜中奖',
    packProgress:'今日已开包 {opened} 次 · 剩余基础 {base}、分享 {share}、助力 {invite}',
    inviteProgress:'下一次助力 {friends} / 3 · 今日获得 {bonus} / 2',carryBonus:'待结转 {count}',shareLook:'分享我的造型卡',inviteFriends:'邀请好友开包',
    myRewards:'我的奖包',pointsUnit:'积分',redeemed:'已模拟兑换',redeemOffer:'模拟兑换主件',
    copyInvite:'复制助力链接',inviteCopied:'已复制助力链接',socialHint:"可将链接发到 Instagram、WhatsApp 或 Facebook。好友首次开包后计入助力。",localLink:"本机地址仅供测试，请用公开活动网址在 Instagram、WhatsApp 或 Facebook 邀请好友。",
    previewChances:'不限次数 · 按奖池概率抽取',previewCount:'本页试抽 {draws} 次 · 中奖 {wins} 次'});
  Object.assign(strings.en,{exitPreview:'Return to campaign',testDraw:'Test draw',previewWin:'Test draw reward',winHeading:'You won!',
    packProgress:'Packs opened today: {opened} · Packs left: {base} base, {share} share, {invite} invite',
    inviteProgress:'Next invite bonus {friends} / 3 · Awarded today {bonus} / 2',carryBonus:'Carried forward {count}',shareLook:'Share my look card',inviteFriends:'Invite friends',
    myRewards:'My rewards',pointsUnit:'points',redeemed:'Demo offer redeemed',redeemOffer:'Redeem demo offer',
    copyInvite:'Copy invite link',inviteCopied:'Invite link copied',socialHint:"Share on Instagram, WhatsApp or Facebook. Friends count after opening their first pack.",localLink:"This is a local test address. Use the public campaign URL to invite friends on Instagram, WhatsApp or Facebook.",
    previewChances:'Unlimited draws at the published odds',previewCount:'This page: {draws} draws · {wins} wins'});
  function get(k){
    if(embeddedStudio)return ram.get(k)??null;
    try{return localStorage.getItem(k)??ram.get(k);}catch{return ram.get(k);}
  }
  function set(k,v){ram.set(k,v);if(embeddedStudio)return;try{localStorage.setItem(k,v);}catch{/* Storage may be disabled in local files. */}}
  const scope=pilot?'style-slot.ai-photo.v1.turntable.':'style-slot.ai-photo.v1.';
  const fittingScope=legacyWardrobe?scope+'sticker.':scope;
  const entryLocale=url.searchParams.get('lang');
  strings.en.lookbook='Lookbook';strings.zh.lookbook='造型手册';
  Object.assign(strings.zh,{pieceSaved:'已收藏单品',savePiece:'收藏单品',campaignStudio:'运营工作台',practiceSite:'本机练习 · {site}',language:'语言',close:'关闭',copyLinkBelow:'复制下方邀请链接'});
  Object.assign(strings.en,{pieceSaved:'Piece saved',savePiece:'Save piece',campaignStudio:'Campaign studio',practiceSite:'Local practice · {site}',language:'Language',close:'Close',copyLinkBelow:'Copy the invite link below'});
  Object.assign(strings.zh,{
    shareMore:"系统分享 / 保存图文",
    shareTo:"分享到社媒",
    boostLinkLabel:"好友助力链接",
    previewInviteHint:"预览示例链接；活动发布后将自动生成可计次的专属邀请码。",
    sharedInstagram:"造型卡已下载，文案和链接已复制。可粘贴到 Instagram 帖子或私信。",
    sharedWhatsapp:"文案和助力链接已复制。",
    sharedFacebook:"文案和助力链接已复制。",
    generateInvitePlaceholder:"点击复制按钮生成专属链接",
  });
  Object.assign(strings.en,{
    shareMore:"System share / save card",
    shareTo:"Share to",
    boostLinkLabel:"Friend boost link",
    previewInviteHint:"Preview example. A personal invite link that counts toward rewards is generated after publication.",
    sharedInstagram:"PNG downloaded and caption and link copied. Paste them into an Instagram post or message.",
    sharedWhatsapp:"Caption and boost link copied.",
    sharedFacebook:"Caption and boost link copied.",
    generateInvitePlaceholder:"Use Copy invite link to generate your link",
  });
  let requestedLocale=entryLocale;
  strings.en.practiceRewardNote='This practice reward is saved on this device only.';
  strings.zh.practiceRewardNote='本次试玩奖品仅保存在当前设备。';
  Object.assign(strings.en,{singleLanguage:'This activity is available in this language only.',draftPoolPending:'Complete the amounts, stock and odds in the studio to test the draw. You can preview each prize now.'});
  Object.assign(strings.zh,{drawCost:'消耗 1 次',freeRibbon:'免费试抽 · 不限次数',requestingRound:'正在请求本轮结果…',tagsReady:'吊牌已就绪，可以逐张或全部翻开。'});
  Object.assign(strings.en,{drawCost:'1 draw',freeRibbon:'Free try-on · Unlimited',requestingRound:'Requesting this round’s result…',tagsReady:'Tags are ready. Reveal them individually or all at once.'});
  Object.assign(strings.zh,{roundRecorded:'本轮结果已记录，最新款式需刷新同步。',syncRound:'刷新同步',roundAwards:'查看已获奖品'});
  Object.assign(strings.en,{roundRecorded:'Your result was recorded. Sync to load the latest outfit.',syncRound:'Sync outfit',roundAwards:'View awarded prizes'});
  Object.assign(strings.zh,{singleLanguage:'本活动仅提供这一种语言。',draftPoolPending:'请在运营台补齐金额、库存和中奖概率后试抽。现在可以预览各档奖品。'});
  Object.assign(strings.zh, {
    shareEarn:"分享造型卡 · +1 次抽奖",
    shareEarnHint:"今日首次分享造型卡可得 1 次抽奖。",
    shareEarned:"今日分享奖励已领取。",
    inviteDrawsEarned:"今日已获助力次数",
    invitePerFriend:"每位好友首次开包 +1 次",
    shareAwarded:"+1 次抽奖已到账 · 剩余 {total} 次",
    shareNeedsPlay:"先开一个活动卡包，即可领取首次分享奖励。",
    sharePreviewOnly:"这是试抽分享，正式抽奖次数保持原值。",
    previewShareBonus:"本页模拟分享奖励：+{count} 次",
    shareIncomplete:"分享未完成，次数保持原值。",
    shareRewardFailed:"分享奖励暂未确认，请重试。",
    shareInactive:"请在活动开放期间完成分享。",
    inviteLimit:"今日已达上限 · 后续助力可结转",
  });
  Object.assign(strings.en, {
    shareEarn:"Share look · +1 draw",
    shareEarnHint:"Share your look for the first time today to earn 1 draw.",
    shareEarned:"Today’s share bonus has been earned.",
    inviteDrawsEarned:"Invite draws earned today",
    invitePerFriend:"Each friend's first pack earns +1 draw",
    shareAwarded:"+1 draw added · {total} draws left",
    shareNeedsPlay:"Open a campaign pack to qualify for the share bonus.",
    sharePreviewOnly:"Preview shares leave live draws unchanged.",
    previewShareBonus:"Simulated share reward on this page: +{count}",
    shareIncomplete:"Share unfinished · Draw balance unchanged.",
    shareRewardFailed:"Could not confirm the share bonus. Try again.",
    shareInactive:"The share bonus is available while the campaign is open.",
    inviteLimit:"Today’s limit reached · Extra progress carries over",
  });
  let lang=entryLocale?(entryLocale.toLowerCase().startsWith('zh')?'zh':'en'):get(scope+'language')||'zh';
  let campaignLocale=entryLocale||lang;
  if(!strings[lang])lang='zh';
  let fittingLanguage;
  const tr=(key,values)=>{
    const text=fittingLanguage?.fittingText(campaignLocale,key)||strings[lang][key];
    return values?text.replace(/\{(\w+)\}/g,(match,name)=>values[name]??match):text;
  };
  const lookName=look=>fittingLanguage?.localizedLookTitle(campaignLocale,look.title)||look.title[lang];
  const itemName=p=>fittingLanguage?.localizedProduct(campaignLocale,productsById.get(p.id),p).name||
    (lang==='zh'?p.name:(p.short_en||p.en));
  function read(key,fallback){try{return JSON.parse(get(key)||'null')??fallback;}catch{return fallback;}}
  function readSaved(){return read(fittingScope+'saved',{});}
  const rotatingItems=new Set(pilot?.products);
  const fittingLooks=pilot?data.looks.filter(look=>look.items.every(key=>rotatingItems.has(key)))
    .map(look=>({...look,model:pilot.role})):data.looks;
  const looks=new Map(fittingLooks.map(look=>[look.id,look]));
  // Earlier saves named the three-piece demonstration directly.
  const pilotLook=pilot&&{id:'turntable-pilot',model:pilot.role,items:['top15','bottom7','acc4'],
    title:{zh:'八方向试穿',en:'Eight-angle fitting'}};
  if(pilotLook)looks.set(pilotLook.id,pilotLook);
  const characters=new Map(data.characters.map(character=>[character.id,character]));
  const productsById=new Map(Object.entries(data.products).map(([key,product])=>[product.id,key]));
  const roleName=id=>{
    const character=characters.get(id);
    return character?(fittingLanguage?.modelName(campaignLocale,character)||character.name[lang]):'';
  };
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
  let lastPlay=null,poolVersion,failedMode='';
  let viewLooks=pilot&&!fittingLooks.length?[pilotLook]:fittingLooks,viewKeys=pilot?pilot.products:Object.keys(data.products);
  let dexKeys=pilot?pilot.products:[...productsById.values()],dexFilter='all',dexRound=null;
  let current=rolePreview(selected)||rolePreview(data.characters[0].id),filter='all',activeItem='',busy=false;
  let lastRemoval=null;
  let wardrobeDetailTrigger=null;
  const stage=byId('stage');
  const wardrobeSection=byId('wardrobe'), mainWornList=byId('worn-list');
  const clearOutfitButton=byId('clear-outfit');
  function bindTabs(ids,onSelect){
    const tabs=ids.map(byId);
    function activate(tab){
      for(const item of tabs){
        const selected=item===tab;
        item.setAttribute('aria-selected',String(selected));
        item.tabIndex=selected?0:-1;
        byId(item.getAttribute('aria-controls')).hidden=!selected;
      }
      onSelect(tab);
    }
    for(const tab of tabs){
      tab.onclick=()=>activate(tab);
      tab.onkeydown=event=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
        event.preventDefault();
        const next=event.key==='Home'?tabs[0]:event.key==='End'?tabs.at(-1):tabs.find(other=>other!==tab);
        if(!next.disabled){next.focus();activate(next);}
      };
    }
    return activate;
  }
  const selectMode=bindTabs(['pack-tab','wardrobe-tab'],tab=>{
    if(tab.id==='pack-tab')requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
  });
  selectMode(byId(location.hash==='#wardrobe'?'wardrobe-tab':'pack-tab'));
  window.addEventListener('hashchange',()=>{
    if(!busy&&location.hash==='#wardrobe')selectMode(byId('wardrobe-tab'));
  });
  byId('prize-drawer').open=url.searchParams.get('prize_preview')==='1'||url.searchParams.has('studio_preview');
  const smallViewport=matchMedia('(max-width:860px)');
  const sizeDock=()=>{byId('worn-pieces').open=!smallViewport.matches;};
  sizeDock();
  smallViewport.addEventListener('change',sizeDock);
  const header=document.querySelector('header'), modeBar=document.querySelector('.mode-bar');
  const stickySizes=new ResizeObserver(entries=>{
    for(const {target} of entries){
      document.documentElement.style.setProperty(target===header?'--bar-height':'--mode-bar-height',target.offsetHeight+'px');
    }
  });
  stickySizes.observe(header);
  stickySizes.observe(modeBar);
  const avatarControls=byId('avatar-controls'), avatarReset=byId('avatar-reset');
  const turntableEntry=byId('turntable-entry');
  const bodySizeControl=byId('avatar-body-size');
  const bodySizeOptions=[...bodySizeControl.querySelectorAll('input')];
  const bodySizeKey='style-slot.ai-photo.v1.body-size';
  let bodySize='medium', bodySizeRequest=0;
  async function selectBodySize(size){
    const option=bodySizeOptions.find(input=>input.value===size) || bodySizeOptions.find(input=>input.defaultChecked);
    const request=++bodySizeRequest;
    const mainDoll=turntable||wardrobe;
    try{
      const rendered=await mainDoll.setBodySize(option.value);
      if(rendered===false)throw Error('Could not render body size');
      if(request!==bodySizeRequest)return;
      option.checked=true;
      bodySize=option.value;
      set(bodySizeKey,bodySize);
    }catch{
      if(request!==bodySizeRequest)return;
      bodySizeOptions.find(input=>input.value===bodySize).checked=true;
      void mainDoll.setBodySize(bodySize);
      fittingNotice(tr('avatarBodyUnavailable'));
    }
  }
  bodySizeControl.addEventListener('change',event=>{void selectBodySize(event.target.value);});
  const swipeCue=byId('avatar-swipe-cue'), dragCue=byId('avatar-drag-cue');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let stageVisible=false,cueSeen=false,cueTimer;
  function dismissTurntableCue(){
    cueSeen=true;
    if(dragCue.hidden||dragCue.classList.contains('is-leaving'))return;
    clearTimeout(cueTimer);
    if(dragCue.contains(document.activeElement))stage.focus({preventScroll:true});
    const hide=()=>{swipeCue.hidden=dragCue.hidden=true;};
    if(reducedMotion.matches){hide();return;}
    swipeCue.classList.add('is-leaving');
    dragCue.classList.add('is-leaving');
    byId('dismiss-avatar-cue').disabled=true;
    cueTimer=setTimeout(hide,180);
  }
  function updateTurntableGuide(){
    const available=stage.dataset.availableAngles;
    if(!turntable||!available)return;
    const count=available.split(' ').length;
    const message=count===1?tr('avatarFrontOnly'):count===angleManifest.angles.length?tr('avatarDrag'):
      tr('avatarAvailable').replace('{count}',count);
    const help=byId('avatar-drag-help');
    if(help.textContent!==message)help.textContent=message;
    byId('avatar-drag-caption').textContent=message;
    if(count<2){
      if(!dragCue.hidden)dismissTurntableCue();
      return;
    }
    if(cueSeen||selected===null||!stageVisible||document.querySelector('dialog[open]')||
       document.documentElement.hasAttribute('data-loading-language'))return;
    cueSeen=true;
    swipeCue.hidden=dragCue.hidden=false;
    cueTimer=setTimeout(dismissTurntableCue,6000);
  }
  stage.addEventListener('turntablecoveragechange',updateTurntableGuide);
  stage.addEventListener('turntableturn',dismissTurntableCue);
  byId('dismiss-avatar-cue').onclick=dismissTurntableCue;
  if(turntable){
    const stageObserver=new IntersectionObserver(([entry])=>{
      stageVisible=entry.intersectionRatio>=.5;
      updateTurntableGuide();
    },{threshold:.5});
    stageObserver.observe(stage);
    document.addEventListener('close',updateTurntableGuide,true);
  }
  function updateTurntableEntry(){
    avatarControls.hidden=!turntable;
    if(turntable){
      byId('avatar-turntable').setAttribute('aria-label',tr('avatarPreview'));
      stage.setAttribute('aria-describedby','avatar-drag-help');
      byId('avatar-drag-help').setAttribute('aria-live','polite');
      updateTurntableGuide();
    }
    if(!practice&&!portable)return;
    const destination=new URL(location.href);
    if(pilot)destination.searchParams.delete('turntable');
    else destination.searchParams.set('turntable','1');
    destination.searchParams.set('lang',campaignLocale);
    turntableEntry.href=destination.href;
    turntableEntry.textContent=tr(pilot?'turntableExit':'turntableEntry');
    turntableEntry.hidden=false;
    byId('turntable-picker-entry').href=destination.href;
    byId('turntable-picker-entry').hidden=Boolean(pilot);
    avatarReset.hidden=!pilot;
    byId('change-character').hidden=Boolean(pilot);
    byId('random-outfit').hidden=Boolean(pilot&&!fittingLooks.length);
  }
  avatarReset.onclick=()=>{
    if(busy||!pilot)return;
    const removing=current.items.length>0;
    if(removing)recordRemoval(null,avatarReset);
    const look=customLook(pilot.role);
    remember(look,null);
    display(look,null,false,removing);
  };
  function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;}
  function pressed(b,value){b.setAttribute('aria-pressed',String(value));return b;}
  function status(text='',tone='ready'){
    const message=byId('status');
    message.dataset.tone=text?tone:'';
    message.textContent=text;
    if(tone==='loading')byId('pack-view').dataset.pending='true';
    else delete byId('pack-view').dataset.pending;
  }
  const dialogOrigins=new WeakMap();
  function openDialog(dialog,trigger=document.activeElement){
    dialogOrigins.set(dialog,{trigger,previous:document.activeElement});
    dialog.showModal();
  }
  function restoreFocus(...targets){
    const target=targets.find(el=>el?.isConnected&&el!==document.body&&!el.matches(':disabled')&&
      el.getClientRects().length&&getComputedStyle(el).visibility==='visible');
    target?.focus();
  }
  for(const id of ['roast-dialog','prize-dialog','detail','album','dex-dialog','trophy-dialog']){
    byId(id).addEventListener('close',event=>{
      const dialog=event.currentTarget;
      requestAnimationFrame(()=>{
        const {trigger,previous}=dialogOrigins.get(dialog)||{};
        if(dialog.open||(document.querySelector('dialog[open]')&&!trigger?.closest('dialog[open]')))return;
        const active=document.activeElement;
        // Keep any focus that the action has already moved to another control.
        if(active!==document.body&&!dialog.contains(active)&&active!==trigger&&active!==previous&&
           !active.matches(':disabled')&&active.getClientRects().length)return;
        restoreFocus(trigger,byId('shuffle'),byId('pack-tab'));
      });
    });
  }
  let pack,bagFailed=false;
  async function loadShoppingBag(){
    const [bagModel,renderer]=await Promise.all([loadPackModel(window.photoPack?.bagModel),
      portable?null:import('./pack-renderer.js?v=pack-recovery').catch(error=>{
      console.warn('Could not load the Three.js bag module',error);
      return null;
    })]);
    pack=createOutfitPack({
      createRenderer:renderer?.createPackRenderer,
      bagModel,
      untie:openRibbon,
      free:openRibbon,
      campaign:()=>openRound(studioPreview||prizePreview?'preview':'campaign'),
    });
  }
  function fittingNotice(message=''){
    const notice=byId('fitting-notice');
    notice.textContent=message;notice.hidden=!message;
  }
  stage.addEventListener('turntableerror',()=>fittingNotice(tr('avatarUnavailable')));
  for(const layer of mainBoard.querySelectorAll('img')){
    layer.addEventListener('error',()=>fittingNotice(tr('unavailable')));
  }
  function piece(key){
    const item=data.products[key],b=button('',event=>detail(key,event.currentTarget)),im=new Image();
    b.dataset.productId=item.id;
    b.className='product';im.src=imageFile(key+'.webp');im.alt='';im.loading='lazy';
    const cat=document.createElement('span'),name=document.createElement('strong');
    cat.textContent=tr(item.slot);name.textContent=itemName(item);b.append(im,cat,name);return b;
  }
  function renderCatalog(){
    byId('wardrobe-count').textContent=tr('pieceCount',{count:viewKeys.length});
    byId('catalog').replaceChildren(...viewKeys.filter(k=>filter==='all'||data.products[k].slot===filter).map(key=>{
      const tile=document.createElement('div');
      tile.className='wardrobe-piece';
      const wear=piece(key);
      wear.onclick=event=>toggleWornItem(key,event.currentTarget);
      const badge=document.createElement('span');
      badge.className='take-off-badge';
      badge.setAttribute('aria-hidden','true');
      badge.textContent=tr('wornBadge');
      wear.append(badge);
      const details=button(tr('details'),event=>detail(key,event.currentTarget));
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
    for(const btn of mainWornList.querySelectorAll('button'))btn.disabled=locked;
    clearOutfitButton.disabled=locked||!current.items.length;
    byId('undo-removal').disabled=locked;
    byId('try').disabled=locked;
    byId('try').textContent=tr(current.items.includes(activeItem)?'takeOff':'try');
  }
  function renderWornItems(){
    byId('worn-count').textContent=tr('pieceCount',{count:current.items.length});
    mainWornList.replaceChildren(...current.items.map(key=>{
      const chip=document.createElement('div');
      chip.className='worn-chip';
      const inspect=piece(key);
      const remove=button('×',event=>toggleWornItem(key,event.currentTarget));
      remove.className='remove-piece';
      remove.setAttribute('aria-label',tr('takeOff')+' · '+itemName(data.products[key]));
      chip.append(inspect,remove);
      return chip;
    }));
    if(!current.items.length)mainWornList.textContent=tr('baseHint');
  }
  function syncSave(){
    const saved=readSaved();
    byId('count').textContent=Object.keys(saved).length;
    for(const id of ['save','roast-save']){
      byId(id).textContent=saved[current.id]!==undefined?tr('savedLook'):tr('save');
      pressed(byId(id),saved[current.id]!==undefined);
    }
  }
  function display(look,card=null,historical=false,keepRemovals=false){
    if(!keepRemovals)dismissRemoval();
    current=look;activeCard=card;viewingHistory=historical;
    const rendering=turntable?turntable.render(look.items):wardrobe.render(look.items);
    const photoButton=byId('worn-photo');
    if(!look.items.includes(photoButton.dataset.item)){
      photoButton.dataset.item=look.items.length===1?look.items[0]:'';
    }
    photoButton.hidden=!photoButton.dataset.item;
    let removalMessage='';
    if(lastRemoval){
      removalMessage=lastRemoval.key?tr('removedItem',{name:itemName(data.products[lastRemoval.key])}):tr('clearedOutfit');
    }
    byId('removal-message').textContent=removalMessage;
    byId('outfit-status').textContent=removalMessage;
    byId('outfit-status').classList.toggle('removal-announcement',Boolean(lastRemoval));
    stage.dataset.characterId=look.model;
    stage.dataset.lookId=look.id;
    const outfitNotice=look.items.some(key=>!wardrobe.hasAsset(key))?tr('outfitPending'):'';
    fittingNotice(turntableError?tr('avatarUnavailable'):outfitNotice);
    byId('character-name').textContent=historical
      ? tr('oldLook')+' · '+roleName(look.model)
      : selected===null?'':roleName(selected)+' · '+tr('locked');
    byId('back-to-character').hidden=!historical;
    byId('show-card').hidden=!card;
    byId('lookId').textContent=looks.has(look.id)?look.id.slice(4):'';
    const review=reviewFor(look,card);
    byId('lookTitle').textContent=review?.title||lookName(look);
    byId('review-summary').hidden=!card;
    byId('review-title').textContent=card?review.title:'';
    byId('review-line').textContent=card?review.roast:'';
    renderWornItems();syncSave();markWorn();renderPlayTools();
    return rendering;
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
    dismissRemoval();
    const keys=[...pools.values()].map(pool=>pool[Math.floor(Math.random()*pool.length)]);
    const feedback=byId('outfit-status');
    busy=true;
    feedback.textContent=tr('outfitLoading');
    updatePackActions();
    try{
      await Promise.all(keys.map(wardrobe.preload));
      const look=customLook(selected,keys);
      remember(look,null);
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
  byId('worn-photo').onclick=event=>detail(event.currentTarget.dataset.item,event.currentTarget);
  function updatePackActions(){
    byId('bag-loading').hidden=Boolean(pack);
    byId('bag-loading').textContent=tr(bagFailed?'bagFailed':'bagLoading');
    byId('pack-tab').disabled=byId('wardrobe-tab').disabled=busy;
    const disabled=busy||campaignLoading||selected===null;
    byId('lang').disabled=busy||campaignLoading;
    byId('change-character').disabled=busy||Boolean(pendingDraw());
    avatarReset.disabled=disabled;
    byId('random-outfit').disabled=disabled||!viewKeys.some(wardrobe.hasAsset);
    markWorn();
    renderPackBadge();
    if(canCampaign)renderChance();
    else{
      byId('shuffle').disabled=!pack||disabled;
      if(previewState)byId('draw').disabled=!pack||disabled||!previewState.ready;
      byId('shuffle').textContent=tr(previewState?.ready?'testDraw':'freeRibbon');
      pack?.setLocked(disabled);
    }
    renderRoundRecovery();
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
      const b=button(roleName(character.id),()=>{profileDraft=character.id;profileOptions();});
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
    if(!byId('character-picker').open){
      if(prizePreview)placePreviewTiers(true);
      byId('character-picker').showModal();
    }
  }
  for(const key of ['gender','shape','tone'])byId(key).onchange=()=>profileOptions();
  byId('character-picker').oncancel=event=>{if(selected===null)event.preventDefault();};
  byId('character-picker').addEventListener('close',()=>{
    if(prizePreview)placePreviewTiers(byId('character-picker').open);
  });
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
      const next=byId('preview-tier-field').hidden?byId('shuffle'):byId('preview-tier-field');
      next.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  };
  byId('back-to-character').onclick=()=>restoreSelected();
  function detail(key,wardrobeTrigger=null){
    if(!data.products[key])return;
    activeItem=key;
    wardrobeDetailTrigger=wardrobeTrigger;
    const p=data.products[key],dialog=byId('detail');
    byId('detail-status').textContent='';
    byId('itemTitle').textContent=itemName(p);byId('product').src=imageFile(key+'.webp');byId('product').alt=itemName(p);
    byId('product-description').textContent=fittingLanguage?.localizedProduct(campaignLocale,key,p).description||'';
    byId('source').removeAttribute('href');byId('source').hidden=true;byId('sku').textContent=p.sku?tr('sku')+' '+p.sku:p.id;
    document.querySelector('.photo').classList.remove('zoom');byId('zoom').textContent=tr('zoom');syncProductSave();
    byId('try').textContent=tr(current.items.includes(key)?'takeOff':'try');
    openDialog(dialog,wardrobeTrigger||document.activeElement);
  }
  byId('zoom').onclick=()=>{const on=document.querySelector('.photo').classList.toggle('zoom');byId('zoom').textContent=tr(on?'reset':'zoom');};
  function syncProductSave(){
    const saved=get(scope+'product.'+activeItem)==='1';
    byId('save-product').textContent=tr(saved?'pieceSaved':'savePiece');
    byId('save-product').setAttribute('aria-pressed',String(saved));
  }
  byId('save-product').onclick=()=>{
    const key=scope+'product.'+activeItem,adding=get(key)!=='1';
    set(key,adding?'1':'');
    syncProductSave();
  };
  function restoreWardrobePosition(top){
    // On mobile the outfit dock sits above the grid and can change height.
    const shift=catalogTop()-top;
    if(Math.abs(shift)>=1)window.scrollBy({top:shift,behavior:'instant'});
  }
  const catalogTop=()=>byId('catalog').getBoundingClientRect().top;
  const removalNotice=byId('removal-notice'), removalDuration=5000;
  let removalTimer,removalDeadline,removalRemaining,removalProgress,removalHovered=false;
  function dismissRemoval(restoreTrigger=true){
    if(!lastRemoval)return;
    const trigger=lastRemoval.trigger;
    const hadFocus=removalNotice.contains(document.activeElement);
    clearTimeout(removalTimer);removalTimer=null;
    removalProgress?.cancel();removalProgress=null;
    lastRemoval=null;
    removalNotice.hidden=true;
    removalHovered=false;
    const live=byId('outfit-status');
    live.textContent='';
    live.classList.remove('removal-announcement');
    if(restoreTrigger&&hadFocus){
      const target=trigger?.getClientRects().length&&!trigger.disabled?trigger:byId('worn-heading');
      target.focus({preventScroll:true});
    }
  }
  function syncRemovalCountdown(){
    if(!lastRemoval)return;
    if(removalHovered||removalNotice.contains(document.activeElement)){
      if(removalTimer!=null){
        removalRemaining=Math.max(0,removalDeadline-performance.now());
        clearTimeout(removalTimer);removalTimer=null;
      }
      removalProgress?.pause();
    }else if(removalTimer==null){
      removalDeadline=performance.now()+removalRemaining;
      removalTimer=setTimeout(dismissRemoval,removalRemaining);
      removalProgress?.play();
    }
  }
  removalNotice.onpointerenter=()=>{removalHovered=true;syncRemovalCountdown();};
  removalNotice.onpointerleave=()=>{removalHovered=false;syncRemovalCountdown();};
  removalNotice.addEventListener('focusin',syncRemovalCountdown);
  removalNotice.addEventListener('focusout',()=>queueMicrotask(syncRemovalCountdown));
  byId('dismiss-removal').onclick=()=>dismissRemoval();
  function recordRemoval(key,trigger){
    // A saved look can belong to a different character than the one being dressed.
    lastRemoval={key,trigger,look:current,card:activeCard,historical:viewingHistory,
      dressing:get(outfitKey(selected)),photo:byId('worn-photo').dataset.item};
    clearTimeout(removalTimer);removalTimer=null;
    removalProgress?.cancel();
    removalRemaining=removalDuration;
    removalNotice.hidden=false;
    removalHovered=removalNotice.matches(':hover');
    removalProgress=reducedMotion.matches?null:byId('removal-progress').animate(
      [{transform:'scaleX(1)'},{transform:'scaleX(0)'}],
      {duration:removalDuration,fill:'forwards'});
    syncRemovalCountdown();
  }
  byId('undo-removal').onclick=()=>{
    if(busy||selected===null||!lastRemoval)return;
    const previous=lastRemoval;
    dismissRemoval(false);
    const top=catalogTop();
    const browsingWardrobe=!wardrobeSection.hidden && (wardrobeSection.contains(previous.trigger)||top<0);
    set(outfitKey(selected),previous.dressing??'');
    byId('worn-photo').dataset.item=previous.photo||'';
    display(previous.look,previous.card,previous.historical);
    const fallback=previous.trigger?.getClientRects().length&&!previous.trigger.disabled?previous.trigger:byId('worn-heading');
    fallback.focus({preventScroll:true});
    byId('outfit-status').textContent=tr('outfitResult',{count:current.items.length});
    if(browsingWardrobe)restoreWardrobePosition(top);
  };
  function toggleWornItem(key,trigger){
    if(busy||!data.products[key])return;
    if(selected===null){byId('detail-status').textContent=tr('needCharacter');return;}
    const wornList=trigger?.closest('#worn-list');
    const inWardrobe=wardrobeSection.contains(trigger);
    const previousTop=inWardrobe?catalogTop():null;
    const index=current.items.indexOf(key);
    const removing=index!==-1;
    if(!removing&&!wardrobe.hasAsset(key)){
      const message=tr('assetPending')+' · '+itemName(data.products[key]);
      if(byId('detail').open)byId('detail-status').textContent=message;
      fittingNotice(message);
      if(inWardrobe){
        restoreWardrobePosition(previousTop);
      }
      return;
    }
    if(viewingHistory&&!removing)restoreSelected();
    const items=removing?current.items.filter(item=>item!==key):wardrobe.equip(current.items,key);
    const look=customLook(selected,items);
    if(removing)recordRemoval(key,trigger);
    else byId('worn-photo').dataset.item=key;
    remember(look,null);
    display(look,null,false,removing);
    if(byId('detail').open)byId('detail').close();
    if(byId('dex-dialog').open)byId('dex-dialog').close();
    if(wornList){
      const buttons=wornList.querySelectorAll('.remove-piece');
      (buttons[Math.min(index,buttons.length-1)]||byId('worn-heading')).focus({preventScroll:true});
    }else if(inWardrobe){
      trigger.focus({preventScroll:true});
    }
    if(inWardrobe)restoreWardrobePosition(previousTop);
  }
  byId('try').onclick=()=>toggleWornItem(activeItem,wardrobeDetailTrigger);
  clearOutfitButton.onclick=()=>{
    if(busy||selected===null||!current.items.length)return;
    recordRemoval(null,clearOutfitButton);
    const look=customLook(selected,[]);
    remember(look,null);
    display(look,null,false,true);
    byId('worn-heading').focus({preventScroll:true});
  };
  function toggleSave(){
    const saved=readSaved();
    if(saved[current.id]!==undefined)delete saved[current.id];
    else saved[current.id]={model:current.model,items:current.items,cardId:activeCard?.id};
    set(fittingScope+'saved',JSON.stringify(saved));syncSave();
  }
  byId('save').onclick=byId('roast-save').onclick=toggleSave;
  function historyButton(look,label,open){
    const b=button(label,open),preview=new Image();
    (turntable||wardrobe).portrait(preview,look).catch(()=>{});preview.alt='';b.prepend(preview);
    b.dataset.lookId=look.id;
    return b;
  }
  function renderSaved(){
    const entries=Object.entries(readSaved());
    byId('savedList').replaceChildren(...entries.flatMap(([id,value])=>{
      const l=looks.get(id)||(characters.has(value?.model)&&Array.isArray(value?.items)?customLook(value.model,value.items):null);
      if(!l)return [];
      const card=findCard(value?.cardId);
      return historyButton(l,reviewFor(l,card)?.title||lookName(l),()=>{
        display(l,card,true);byId('album').close();byId('main').scrollIntoView();
      });
    }));
    if(!byId('savedList').childElementCount)byId('savedList').textContent=tr('empty');
  }
  const selectCollection=bindTabs(['saved-tab','historyBtn'],tab=>{
    if(tab.id==='historyBtn')renderHistory();
    else renderSaved();
  });
  byId('albumBtn').onclick=()=>{
    if(busy)return;
    selectCollection(byId('saved-tab'));
    openDialog(byId('album'),byId('albumBtn'));
  };
  document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());

  function scenarioForLook(look){
    const pieces=look.items.map(key=>data.products[key]).filter(Boolean);
    const tags=new Set(pieces.flatMap(piece=>piece.tags||[]));
    const colors=new Set(pieces.map(piece=>piece.color).filter(Boolean));
    const hasWarmTopAndBreezyShoes=look.items.some(key=>['top1','top4','top6','top9','top10','top15','dress2','dress13'].includes(key))&&
      look.items.some(key=>['shoes0','shoes6','shoes15'].includes(key));
    const seed=Number(look.id.replace(/\D+/g,''))||0;
    if(hasWarmTopAndBreezyShoes)return seed%2===0?0:3;
    if(colors.size>=3||tags.has('撞色')||tags.has('运动')||tags.has('印花'))return seed%2===0?2:1;
    return [1,2,3][seed%3];
  }
  const COPY_VERSION=2;
  function localCopy(look){
    if(look===pilotLook){
      return lang==='zh'
        ? {title:lookName(look),roast:'手包最后到场，抢镜倒是一秒没耽误。',tip:'转到侧面和背面，看看裙摆和包带同框的灵动弧度。'}
        : {title:lookName(look),roast:'The bag showed up last and still stole the frame right on cue.',tip:'Turn to the side and back to see how the skirt and strap play off each other.'};
    }
    const main=data.products[look.items.find(key=>['top','dress'].includes(data.products[key].slot))||look.items[0]];
    const shoe=data.products[look.items.find(key=>data.products[key].slot==='shoes')||look.items[1]||look.items[0]];
    const accentKey=look.items.find(key=>['bottom','acc','socks'].includes(data.products[key].slot)&&data.products[key]!==main&&data.products[key]!==shoe);
    const accent=accentKey?data.products[accentKey]:null;
    const a=itemName(main),b=itemName(shoe),c=accent?itemName(accent):'';
    const index=scenarioForLook(look);
    const hasAccent=Boolean(c);
    const localized=fittingLanguage?.localizedReview(campaignLocale,a,b,c,index);
    if(localized)return {...localized,title:lookName(look)+' · '+localized.title};
    if(lang==='zh'){
      const bridge=hasAccent?`搭配「${c}」恰好稳稳接住了戏，`:'整体色调其实相当合拍，';
      return {
        title:look.title.zh+' · '+['各过各的季节','奇妙同框现场','谁也不让谁组','新衣都要出场'][index],
        roast:[
          `看着上半身的「${a}」已经在认真换季，再低头看看脚上的「${b}」还留在悠闲假日——全身上下像没对过剧本一样各演各的，看着真有点哭笑不得。`,
          `单看「${a}」和「${b}」明明都是衣柜里的好脾气单品，谁能想到有一天它俩会被抽进同一套里——第一眼看着愣了一下，第二眼忍不住笑出声。`,
          `这身最逗的地方在于每件单品都挺有主见：「${a}」想走自己的主场路线，「${b}」偏要跳出来抢个镜头，凑一块儿热闹得让人直乐。`,
          `这搭配像极了刚拆完新衣服时的我们——既舍不得放下刚看上的「${a}」，又非要同一天把喜欢的「${b}」一起穿出门，看着镜子自己都觉得好笑。`,
        ][index],
        tip:[
          `偏偏${bridge}让「${a}」和「${b}」同框一点不违和，反而穿出了不按套路出牌的自在灵气。`,
          `好在${bridge}仔细看一会儿，「${a}」配「${b}」居然越看越有种意料之外的顺眼。`,
          `妙就妙在${bridge}既留住了「${a}」原本的质感，又没辜负「${b}」这份鲜活劲儿。`,
          `没想到贪心一回还真搭成了：${bridge}让「${a}」和「${b}」凑在一起不仅不乱，还挺有个人风格。`,
        ][index],
      };
    }
    const enBridge=hasAccent?`adding the ${c} ties the whole vibe together so `:`the palette clicks right into place so `;
    return {
      title:look.title.en+' · '+['Two Weather Apps','Plot-Twist Pairing','Scene-Stealer Clash','Fresh-Haul Fever'][index],
      roast:[
        `Up top, the ${a} is already dressed for a crisp season shift, while the ${b} are still on carefree holiday time—like two halves of an outfit that never compared notes.`,
        `On their own, the ${a} and the ${b} are easy wardrobe favorites; pulling them into the exact same blind-box look is a plot twist that makes you blink once and grin twice.`,
        `Every piece here showed up with main-character energy: the ${a} wants to set the mood, the ${b} jump right in to steal the frame, and neither one is backing down.`,
        `This has peak fresh-unboxing energy—refusing to leave the ${a} on the hanger while insisting on debuting the ${b} on the exact same day, and laughing at yourself in the mirror.`,
      ][index],
      tip:[
        `Funny enough, ${enBridge}the ${a} and the ${b} pull off an off-script mix that looks effortlessly cool.`,
        `Give it a second look and ${enBridge}pairing the ${a} with the ${b} turns out to be unexpectedly easy on the eyes.`,
        `Best part is, ${enBridge}the ${a} keeps all its polish without dimming a single bit of the spark from the ${b}.`,
        `Being a little greedy actually paid off: ${enBridge}wearing the ${a} alongside the ${b} feels playful, cohesive, and totally your own.`,
      ][index],
    };
  }
  const reviewLanguage=locale=>localization?.siteLanguageKey(locale)||
    (/^zh-(?:tw|hk|mo|hant)(?:-|$)/i.test(locale||'')?'zh-hant':/^pt[-_]pt$/i.test(locale||'')?'pt-PT':locale?.toLowerCase().split('-')[0]);
  function olderReviewLanguage(copy){
    const content=[copy.title,copy.roast,copy.tip].filter(Boolean).join(' ');
    if(/[\u3040-\u30ff]/u.test(content))return 'ja';
    if(/\p{Script=Han}/u.test(content))return 'zh';
    if(/\p{Script=Arabic}/u.test(content))return 'ar';
    for(const locale of ['fr','es']){
      if(fittingLanguage?.localizedReview(locale,'','')?.title===copy.title)return locale;
    }
    if(/(?:Window Seat|Shoes First|Wardrobe Debate|Two Weather Apps|Plot-Twist Pairing|Scene-Stealer Clash|Fresh-Haul Fever)$/.test(copy.title))return 'en';
  }
  function reviewFor(look,card){
    if(!card)return null;
    if(card.copySource!=='ai'&&card.copyVersion!==COPY_VERSION)return localCopy(look);
    const saved=card.copy && Object.fromEntries(Object.entries(card.copy).map(([key,value])=>
      [key,localization?.displayBrand(value) ?? value]));
    if(!saved||(card.copyLanguage||olderReviewLanguage(saved))!==reviewLanguage(campaignLocale))return localCopy(look);
    const locale=localization?.siteLanguageKey(campaignLocale)||campaignLocale;
    if(card.copyLocale)return card.copyLocale===locale?saved:localCopy(look);
    if(!card.play?.outfit_items?.length||locale==='zh-hant'||locale==='pt-PT')return localCopy(look);
    for(const item of card.play.outfit_items){
      const product=data.products[item.photo_key||productsById.get(item.item_id)];
      if(!product)continue;
      for(const oldName of [item.name_zh,item.name_en].filter(Boolean)){
        for(const field of ['title','roast','tip']){
          if(saved[field])saved[field]=saved[field].replaceAll(oldName,()=>itemName(product));
        }
      }
    }
    return saved;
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
  const trophyToast=byId('trophy-toast'), trophyToastHost=trophyToast.parentElement;
  let trophyToastTimer;
  function showBadges(badges){
    if(!badges.length)return;
    const label=document.createElement('small');
    label.className='trophy-announcement-title';label.textContent=tr('badgeWon');
    byId('trophy-announcements').replaceChildren(label,...badges.map(trophy=>{
      const row=document.createElement('div');row.className='trophy-announcement';
      row.append(trophyMark(),trophyLabel(trophy));return row;
    }));
    if(byId('roast-dialog').open)byId('roast-dialog').querySelector('.roast-collection').append(trophyToast);
    trophyToast.hidden=false;
    clearTimeout(trophyToastTimer);
    trophyToastTimer=setTimeout(()=>{
      trophyToast.hidden=true;
      trophyToastHost.append(trophyToast);
    },matchMedia('(prefers-reduced-motion: reduce)').matches?600:1050);
  }

  function syncDexProgress(state=journal()){
    const collected=new Set(state.collected);
    const total=dexKeys.length,count=dexKeys.filter(key=>collected.has(data.products[key].id)).length;
    byId('dex-nav-progress').textContent=count+'/'+total;
    return {collected,count,total};
  }
  function dexTile(key,unlocked){
    const product=data.products[key];
    const tile=unlocked?button('',event=>detail(key,event.currentTarget)):document.createElement('div');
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
  function openDex(round=null,trigger=document.activeElement){
    dexFilter='all';dexRound=round;
    renderDex();
    openDialog(byId('dex-dialog'),trigger);
    byId('dex-dialog').scrollTop=0;
  }
  byId('dexBtn').onclick=()=>openDex(null,byId('dexBtn'));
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
    openDialog(byId('trophy-dialog'),byId('trophy-btn'));
  };
  async function waitForRewardBrowse(){
    let dialog;
    while((dialog=document.querySelector('#dex-dialog[open],#trophy-dialog[open],#detail[open]'))){
      await new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
    }
  }
  function renderHistory(){
    const entries=journal().entries.filter(entry=>looks.has(entry.lookId));
    byId('history-list').replaceChildren(...entries.map(entry=>{
      const look=looks.get(entry.lookId);
      return historyButton(look,reviewFor(look,entry).title,()=>{
        byId('album').close();display(look,entry,true);showCard(false,false,byId('albumBtn'));
      });
    }));
    if(!entries.length)byId('history-list').textContent=tr('noHistory');
  }
  let shareImage,shareBusy=false;
  function setShareDrawer(trigger,open){
    const drawer=byId(trigger.getAttribute('aria-controls'));
    const inner=drawer.firstElementChild;
    if(!open&&inner.contains(document.activeElement)&&!trigger.disabled)trigger.focus();
    trigger.setAttribute('aria-expanded',String(open));
    drawer.dataset.open=String(open);
    inner.inert=!open;
  }
  for(const id of ['roast-share','invite-friends']){
    const trigger=byId(id);
    trigger.onclick=()=>setShareDrawer(trigger,trigger.getAttribute('aria-expanded')!=='true');
  }
  byId('roast-dialog').addEventListener('close',()=>{
    if(!byId('roast-dialog').open)setShareDrawer(byId('roast-share'),false);
  });
  function showCard(premiere=false,portraitReady=false,trigger=document.activeElement){
    if(!activeCard)return;
    const look=looks.get(activeCard.lookId);
    const {title,roast,tip}=reviewFor(look,activeCard);
    if(!portraitReady)(turntable||wardrobe).portrait(byId('roast-photo'),look).catch(()=>{});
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
      viewNew.onclick=()=>{byId('roast-dialog').close();openDex(newIds,trigger);};
    }
    renderCardNote();
    renderSocialInvite(activeCard);
    const dialog=byId('roast-dialog');
    if(!dialog.open||shareImage?.card!==activeCard){
      setShareDrawer(byId('roast-share'),false);
      const card=activeCard, shareButton=byId('share-native'), instagram=byId('share-instagram'), feedback=byId('roast-share-status');
      feedback.hidden=true;
      const preview={card,locale:campaignLocale,blob:null};shareImage=preview;
      shareButton.disabled=instagram.disabled=true;
      renderCardPng(look,card).then(blob=>{preview.blob=blob;}).catch(()=>{}).finally(()=>{
        if(shareImage===preview)shareButton.disabled=instagram.disabled=shareBusy;
      });
      if(!dialog.open){
        openDialog(dialog,trigger);
        if(premiere===true)pack.presentCard(dialog);
      }
    }
  }
  byId('review-open').onclick=byId('show-card').onclick=event=>showCard(false,false,event.currentTarget);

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
      g.fillText('SHEEN STYLE  /  '+look.id.toUpperCase()+'  /  '+roleName(look.model),36,841);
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
      const blob=cardShareBlob(card)||await renderCardPng(look,card);
      downloadPng(blob,look.id+'-outfit.png');status(tr('savedCard'));
    }catch{status(tr('failed'));}
  }
  byId('card').onclick=byId('roast-export').onclick=exportCard;
  const canCampaign=!portable&&!pilot&&!studioPreview;
  let previewState=null;
  let campaignState=null,api,uid,aid,modeKey,campaignUI,couponsUI,localization,campaignLoading=canCampaign;
  let serverOffset=0;
  const market=url.searchParams.get('market')||'US';
  const isDemo=practice;
  const invite=url.searchParams.get('invite');
  let invitationUrl='', preparedShare=null;
  let legacyInviteUrl=null;
  const modernPool=()=>!isDemo&&campaignState?.config.gameplay_rules?.prize_system==='v1.1';
  function inviteForCard(card){
    return modernPool()&&campaignState.status==='active'&&
      (card?.play?.activity_id===aid||card?.previewActivity===aid)?invitationUrl:'';
  }
  function legacyInvite(card){
    return !isDemo&&!modernPool()&&card?.play&&card.play.activity_id===aid&&campaignState?.config.gameplay_rules?.share_bonus_draws;
  }
  const inviteNotice=message=>localPlayer?message+' '+tr('localLink'):message;
  const inviteLimit=()=>campaignState?.invite?.daily_limit??campaignState?.config.gameplay_rules.invite_bonus?.max_bonus_draws_per_day;
  function inviteFraction(invite){
    const number=new Intl.NumberFormat(campaignLocale).format;
    return number(invite.bonus_draws_issued_today)+'/'+number(inviteLimit());
  }
  function previewInviteUrl(){
    const link=new URL(portable?'http://127.0.0.1:5173/ai-fitting.html':location.href);
    link.search='';link.hash='';
    link.searchParams.set('activity_id',aid||previewState?.config?.activity_id||studioPreview||url.searchParams.get('activity_id')||'demo-'+market);
    link.searchParams.set('lang',campaignLocale);
    if(isDemo||!canCampaign&&!studioPreview){
      link.searchParams.set('demo','1');link.searchParams.set('practice','1');link.searchParams.set('market',market);
      if(fiveTierPractice)link.searchParams.set('practice_ui','v11');
    }
    return link.href;
  }
  async function generateLegacyInvite(card){
    const link=new URL(campaignUI.activityUrl(aid,campaignLocale));
    const result=await api('/api/game/share',{user_id:uid,activity_id:aid,play_id:card.play.play_id});
    if(result?.invite_id){
      link.searchParams.set('invite',result.invite_id);
      legacyInviteUrl={playId:card.play.play_id,url:link.href};
    }
    return link.href;
  }
  function renderSocialInvite(card){
    const field=byId('roast-invite-url'),progress=byId('roast-invite-progress');
    const invitation=inviteForCard(card),legacy=legacyInvite(card);
    const cached=legacy&&legacyInviteUrl?.playId===card.play.play_id?new URL(legacyInviteUrl.url):null;
    if(cached)cached.searchParams.set('lang',campaignLocale);
    field.value=invitation||(legacy?cached?.href||'':previewInviteUrl());
    field.placeholder=legacy?tr('generateInvitePlaceholder'):'';
    byId('roast-invite-hint').textContent=invitation||legacy?inviteNotice(tr('socialHint')):tr('previewInviteHint');
    progress.hidden=!(invitation&&campaignState?.invite);
    if(!progress.hidden)progress.textContent='\u2066'+inviteFraction(campaignState.invite)+'\u2069 · '+tr('inviteDrawsEarned');
    const shareReward=byId('roast-share-reward');
    const awarded=campaignState?.share_bonus_awarded_today;
    const eligible=modernPool()&&!prizePreview&&campaignState.status==='active'&&card?.play?.activity_id===aid&&
      typeof awarded==='boolean';
    shareReward.hidden=!prizePreview&&!eligible;
    shareReward.textContent=prizePreview?previewShareText():eligible?tr(awarded?'shareEarned':'shareEarnHint'):'';
    byId('roast-share-label').textContent=tr(eligible&&!awarded?'shareEarn':'shareLook');
  }
  for(const id of ['invite-link','roast-invite-url'])byId(id).onclick=event=>event.currentTarget.select();
  function startShare(play){
    if(prizePreview||!modernPool()||campaignState.status!=='active')return null;
    const id=play?.play_id??null;
    if(preparedShare?.id===id&&preparedShare.until>Date.now())return preparedShare;
    const task={id,until:Date.now()+540000};
    task.ready=api('/api/game/share/start',{activity_id:aid,user_id:uid,play_id:id})
      .catch(error=>{
        if(preparedShare===task)preparedShare=null;
        return {error:error.code||'share_failed'};
      });
    preparedShare=task;return task;
  }
  async function finishShare(claim){
    const result=await api('/api/game/share/claim',claim);
    set(modeKey+'.shareClaim','');
    campaignState=await api(campaignUI.query('/api/game/state',{user_id:uid,activity_id:aid})).catch(()=>({
      ...campaignState,remaining_chances:result.total_remaining,share_bonus_awarded_today:true,
      chances:{...campaignState.chances,...result},
    }));
    renderChance();return result;
  }
  function shareRewardText(added,total){
    return added?tr('shareAwarded',{total:new Intl.NumberFormat(campaignLocale).format(total)}):tr('shareEarned');
  }
  function previewShareText(){
    return tr('previewShareBonus',{count:new Intl.NumberFormat(campaignLocale).format(previewCounts.shareBonus)});
  }
  function renderPackShareReward(){
    const hint=byId('pack-share-reward');
    const awarded=campaignState.share_bonus_awarded_today;
    const eligible=campaignState.collection?.play_count>0||lastPlay?.activity_id===aid;
    hint.textContent=prizePreview?previewShareText():tr(awarded?'shareEarned':eligible?'shareEarnHint':'shareNeedsPlay');
  }
  async function rewardSharedLook(play,task){
    if(prizePreview){
      previewCounts.shareBonus=1;
      renderPackShareReward();
      if(byId('roast-dialog').open)renderSocialInvite(activeCard);
      return previewShareText()+' · '+tr('sharePreviewOnly');
    }
    if(studioPreview||!canCampaign)return tr('sharePreviewOnly');
    if(task){
      const completedTask=await task.ready;
      if(!completedTask.share_token){
        const code=completedTask.error;
        return tr(code==='share_play_required'||code==='play_not_found'?'shareNeedsPlay':
          code==='activity_not_open'?'shareInactive':'shareRewardFailed');
      }
      const claim={share_token:completedTask.share_token,request_id:crypto.randomUUID()};
      set(modeKey+'.shareClaim',JSON.stringify(claim));
      const result=await finishShare(claim);
      preparedShare=null;
      return shareRewardText(result.bonus_draws_awarded,campaignState.remaining_chances);
    }
    if(isDemo&&play?.activity_id===aid){
      const result=await api('/api/game/share',{user_id:uid,activity_id:aid,play_id:play.play_id});
      campaignState=fiveTierPractice?await api(campaignUI.query('/api/game/state',{activity_id:aid,user_id:uid})):
        {...campaignState,remaining_chances:result.remaining_chances};
      renderChance();
      return shareRewardText(result.granted,campaignState.remaining_chances);
    }
    if(modernPool()||isDemo)return tr(campaignState.status==='active'?'shareNeedsPlay':'shareInactive');
    return '';
  }
  async function copyPackInvite(){
    if(!invitationUrl)return;
    const shareLocale=campaignLocale;
    const field=byId('invite-link');
    field.focus();field.select();
    let message;
    try{
      await navigator.clipboard.writeText(invitationUrl);message=tr('inviteCopied');
    }catch{
      message=tr('copyLinkBelow');
    }
    if(shareLocale===campaignLocale)shareFeedback(byId('pack-social-status'),inviteNotice(message));
  }
  byId('pack-copy-invite').onclick=copyPackInvite;
  byId('share-ootd').onclick=event=>{
    const trigger=event.currentTarget;
    if(activeCard?.play?.activity_id===aid)showCard(false,false,trigger);
    else if(lastPlay)showPreviousPlay(trigger);
  };
  const pendingDraw=()=>{
    const value=modeKey&&get(modeKey+'.pending');
    if(!value)return null;
    try{return JSON.parse(value);}catch{return {request_id:value,character_id:null,held_item_id:null};}
  };
  function renderRoundRecovery(){
    const receipt=pendingDraw()?.confirmed;
    const actions=byId('round-recovery');
    actions.hidden=!receipt;
    const sync=byId('round-sync'), awards=byId('round-awards');
    sync.textContent=tr('syncRound');
    sync.disabled=!pack||busy||campaignLoading||selected===null;
    awards.textContent=tr('roundAwards');
    awards.hidden=byId('campaign-owned').hidden;
    if(receipt&&!busy&&!campaignLoading)status(tr('roundRecorded'),'error');
  }
  byId('round-sync').onclick=()=>openRound('campaign',false,true);
  byId('round-awards').onclick=()=>{
    const wallet=byId('campaign-owned');
    wallet.open=true;
    const title=byId('campaign-owned-title');
    title.scrollIntoView({block:'center'});
    title.focus({preventScroll:true});
  };
  function unlimitedTryOn(){
    return isDemo && campaignState?.remaining_chances===0 && !pendingDraw();
  }
  function openRibbon(){
    if(previewState?.ready)return openRound('preview');
    if(prizePreview)return openRound('preview');
    return openRound(!canCampaign||unlimitedTryOn()?'free':'campaign',isDemo);
  }
  let previewCounts={version:null,draws:0,wins:0,shareBonus:0};
  const previewTier=byId('preview-tier');
  let tierMenuRevision='';
  function placePreviewTiers(inDialog){
    const field=byId('preview-tier-field');
    if(field.hidden)return;
    const host=inDialog?byId('character-preview-tiers'):field;
    if(previewTier.parentElement!==host)host.prepend(previewTier);
  }
  previewTier.onchange=event=>{
    const value=event.target.value;
    const entry=new URL(location.href);
    if(value)entry.searchParams.set('preview_tier',value);
    else entry.searchParams.delete('preview_tier');
    history.replaceState(history.state,'',entry);
  };
  function renderPreviewTools(){
    const tools=byId('prize-preview-tools');
    const link=byId('prize-preview-link');
    if(previewState){
      tools.hidden=!previewState.ready;
      link.hidden=true;
      const count=byId('preview-count');count.hidden=false;
      count.textContent=tr('previewCount',previewCounts);
      return;
    }
    tools.hidden=!prizePreview||!modernPool();
    const field=byId('preview-tier-field');
    field.hidden=tools.hidden;
    if(tools.hidden)return;
    const path=new URL(location.href);
    path.searchParams.delete('preview_tier');
    path.searchParams.delete('prize_preview');
    link.href=path.href;link.textContent=tr('exitPreview');link.hidden=false;
    placePreviewTiers(byId('character-picker').open);
    byId('preview-tier-label').textContent=/^zh\b/i.test(campaignLocale)?'选择试抽奖档':
      /^en\b/i.test(campaignLocale)?'Select test prize':tr('previewWin');
    if(!field.contains(byId('draw')))field.append(byId('draw'));
    const revision=JSON.stringify([campaignState.config_version,campaignLocale]);
    if(tierMenuRevision!==revision){
      tierMenuRevision=revision;
      const choices=[];
      for(const tier of campaignState.tiers){
        const prize=couponsUI.ticket(tier,campaignLocale,false);
        if(!prize)continue;
        const rank=tier.prize_id.split('_')[0];
        let name=prize.name;
        if(rank==='T1' && /^en\b/i.test(campaignLocale))name='Prismatic product offer';
        if(rank==='T1' && /^zh\b/i.test(campaignLocale))name='彩金 · '+name;
        choices.push([tier.prize_id,rank+' · '+name]);
      }
      choices.push(['',tr('previewChances')]);
      const requested=new URL(location.href).searchParams.get('preview_tier');
      const selectedId=choices.some(([id])=>id===requested)?requested:'';
      byId('preview-tier-options').replaceChildren(...choices.map(([id,name])=>{
        const label=document.createElement('label'), radio=document.createElement('input');
        radio.type='radio';radio.name='preview-prize';radio.value=id;radio.checked=id===selectedId;
        label.append(radio,name);
        return label;
      }));
    }
    previewTier.disabled=busy;
    if(previewCounts.version!==campaignState.config_version)
      previewCounts={version:campaignState.config_version,draws:0,wins:0,shareBonus:0};
    const count=byId('preview-count');
    count.hidden=false;
    count.textContent=tr('previewCount').replace('{draws}',previewCounts.draws).replace('{wins}',previewCounts.wins);
  }
  function localizedAward(award){
    const product=data.products[productsById.get(award.catalog_item_id)];
    return product?{...award,product_name:itemName(product)}:award;
  }
  function awardContent(award,look,example=false){
    const content=document.createElement('div');
    couponsUI.paintAward(content,localizedAward(award),campaignLocale,Date.now()+serverOffset,
      {heading:false,defaultLocale:(previewState||campaignState).config.default_locale,preview:example});
    const key=productsById.get(award.catalog_item_id)||mainProductKey(look);
    if(!example||(award.prize_id==='T1_PRODUCT'&&key)){
      couponsUI.prepareIssuedTicket(content,award,campaignLocale,key&&{src:imageFile(key+'.webp'),name:itemName(data.products[key])});
    }
    if(isDemo){
      const terms=document.createElement('p');terms.textContent=tr('practiceRewardNote');content.append(terms);
    }
    return content;
  }
  function mainProductKey(look){
    return look?.items.find(key=>['top','dress'].includes(data.products[key].slot));
  }
  function showPrize(award,{preview=false,example=false,prepared,origin,trigger=document.activeElement}={}){
    const dialog=byId('prize-dialog'), content=prepared||awardContent(award,null,example);
    byId('prize-heading').textContent=example?couponsUI.campaignText(campaignLocale,'preview'):tr(preview?'previewWin':'winHeading');
    byId('prize-continue').textContent=tr(example?'close':'viewResult');
    const target=byId('prize-reveal');
    target.dir=content.dir;target.lang=content.lang;
    target.replaceChildren(...content.childNodes);
    couponsUI.updateCountdowns(target,campaignLocale,Date.now()+serverOffset);
    openDialog(dialog,trigger);
    if(!example)couponsUI.revealPrize(dialog,award,origin,pack.stamp);
  }
  function previewAward(tier,look){
    const config=(previewState||campaignState).config;
    const candidates=new Set(viewLooks.map(mainProductKey).filter(Boolean));
    const key=mainProductKey(look)||(!look&&candidates.size===1?[...candidates][0]:null);
    const mainItem=data.products[key];
    const award={...tier.terms,prize_id:tier.prize_id,reward:tier.reward,i18n:tier.i18n,
      simulated:true,pack_reward:config.gameplay_rules?.prize_system==='v1.1',timezone:config.time_window.timezone};
    if(tier.reward.type==='product'&&mainItem){
      award.catalog_item_id=mainItem.id;
      award.product_name=itemName(mainItem);
    }
    const hours=award.validity?.hours??(award.pack_reward?{coupon:168,free_shipping:168,points:720}[tier.reward.type]:null);
    if(award.validity?.mode==='fixed'){
      const end=couponsUI.expiryInstant(award.validity.at,award.timezone);
      if(Number.isFinite(end))award.expires_at=new Date(end).toISOString();
    }
    else if(hours)award.expires_at=new Date(Date.now()+serverOffset+hours*3600000).toISOString();
    return award;
  }
  async function drawPreviewPrize(look){
    if(previewState){
      const draw=Math.random();
      let cumulative=0;
      for(const tier of previewState.tiers){
        cumulative+=tier.probability;
        if(draw>=cumulative)continue;
        const validity=tier.terms?.validity;
        if(tier.stock_total<=0||previewState.config.gameplay_rules?.disabled_prizes?.includes(tier.prize_id)||
          (validity?.mode==='fixed'&&!(couponsUI.expiryInstant(validity.at,previewState.config.time_window.timezone)>Date.now())))return null;
        return previewAward(tier,look);
      }
      return null;
    }
    const fixedId=prizePreview&&previewTier.querySelector('input:checked')?.value;
    if(fixedId){
      const tier=campaignState.tiers.find(item=>item.prize_id===fixedId);
      if(!tier)throw Error(tr('failed'));
      return previewAward(tier,look);
    }
    const result=await api('/api/game/prize-preview',{activity_id:aid,expected_version:campaignState.config_version});
    if(result.prize_id===null)return null;
    const tier=campaignState.tiers.find(t=>t.prize_id===result.prize_id);
    if(!tier)throw Error(tr('failed'));
    return previewAward(tier,look);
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
      {header:true,demo:isDemo,illustrated:false,showRules:false});
  }
  function renderPackBadge(){
    const remaining=campaignState?.remaining_chances;
    byId('pack-badge').textContent=remaining!=null&&!prizePreview&&!unlimitedTryOn()?String(remaining):
      tr(selected===null||busy||campaignLoading?'packWaiting':'packReady');
  }
  function renderPackInvite(invite){
    const progress=byId('invite-progress');
    progress.hidden=prizePreview||campaignState.status!=='active';
    const carry=byId('pack-invite-carry');
    carry.hidden=progress.hidden||!invite.pending_bonus_draws;
    if(progress.hidden)return;
    const number=new Intl.NumberFormat(campaignLocale).format;
    const remaining=invite.bonus_draws_remaining_today;
    byId('invite-quota').textContent=inviteFraction(invite);
    byId('invite-quota-label').textContent=tr('inviteDrawsEarned');
    byId('invite-next').textContent=tr(remaining?'invitePerFriend':'inviteLimit');
    progress.querySelectorAll('.invite-segments span').forEach((segment,index)=>{
      segment.toggleAttribute('data-earned',index<invite.bonus_draws_issued_today);
    });
    if(!carry.hidden)carry.textContent=tr('carryBonus',{count:number(invite.pending_bonus_draws)});
  }
  function renderChance(){
    renderPackBadge();
    if(!canCampaign)return;
    byId('campaign').hidden=false;const pending=pendingDraw();
    byId('draw').textContent=tr(campaignState?(pending?'recover':'draw'):'offline');
    byId('draw').disabled=!pack||busy||campaignLoading||selected===null||Boolean(pending?.confirmed)||Boolean(campaignState&&!pending&&
      (campaignState.remaining_chances<1||campaignState.status!=='active'||campaignState.config.gameplay!=='style_slot'));
    if(campaignState){
      campaignUI.setUiLocale(campaignLocale);
      const cfg=campaignState.config;
      const copy=campaignUI.pickCampaignCopy(cfg,campaignLocale);
      let site=cfg.region;
      if(/^(?:[a-z]{2}|\d{3})$/i.test(site)&&Intl.DisplayNames){
        site=new Intl.DisplayNames([localization.intlTag(campaignLocale)],{type:'region'}).of(site);
      }
      byId('campaign-name').textContent=isDemo?tr('practiceSite',{site}):site;
      byId('campaign-rules').textContent=campaignUI.rules(cfg,campaignLocale,{practice:isDemo});
      renderRewardPreview();
      renderPreviewTools();
      if(fiveTierPractice)paintCampaignIdentity(cfg,campaignState.campaign_details?.visual);
      const showPackProgress=modernPool()||fiveTierPractice;
      byId('pack-progress').hidden=!showPackProgress;
      if(showPackProgress){
        const {invite,chances,used_chances:opened}=campaignState;
        const number=new Intl.NumberFormat(campaignLocale).format;
        byId('pack-wins').hidden=prizePreview;
        byId('pack-wins').textContent=tr('packProgress',{
          opened:number(opened),base:number(chances.base_remaining),share:number(chances.share_remaining),invite:number(chances.invite_remaining),
        });
        renderPackInvite(invite);
        byId('share-ootd').hidden=prizePreview;
        byId('share-ootd').textContent=tr('shareLook');
        byId('share-ootd').disabled=busy||!(activeCard?.play?.activity_id===aid||lastPlay);
        const inviteButton=byId('invite-friends');
        inviteButton.disabled=!invitationUrl||campaignState.status!=='active';
        if(inviteButton.disabled)setShareDrawer(inviteButton,false);
        byId('pack-practice-invite-hint').hidden=!fiveTierPractice;
        byId('invite-link').value=invitationUrl;
        renderPackShareReward();
        if(byId('roast-dialog').open)renderSocialInvite(activeCard);
      }
      if(prizePreview){
        byId('draw').textContent=tr('testDraw');
        byId('chance').textContent='';
        byId('draw').disabled=!pack||busy||campaignLoading||!modernPool()||selected===null;
        byId('shuffle').disabled=byId('draw').disabled;
        byId('shuffle').textContent=tr('testDraw');
        pack?.setLocked(byId('shuffle').disabled);
        byId('campaign-rules').hidden=true;
        return;
      }
      if(!isDemo){
        const text=key=>localization.t(campaignLocale,key);
        paintCampaignIdentity(cfg,campaignState.campaign_details?.visual);
        byId('draw').textContent=pending?text('recoverBtn'):(copy?.cta||text('defaultCta'));
        byId('chance').textContent=text('remainingPrefix')+new Intl.NumberFormat(campaignLocale).format(campaignState.remaining_chances)+text('remainingSuffix');
        byId('campaign').dir=localization.isRtl(campaignLocale)?'rtl':'ltr';
        const wallet=retainRoundAwards(campaignState,pending?.confirmed);
        const awards=wallet.reward_awards?.length?wallet.reward_awards:wallet.coupon_awards||[];
        byId('campaign-owned').hidden=!awards.length;
        byId('campaign-owned').dir=localization.isRtl(campaignLocale)?'rtl':'ltr';
        byId('campaign-owned').lang=campaignLocale;
        byId('campaign-owned-title').textContent=(modernPool()?tr('myRewards'):couponsUI.campaignText(campaignLocale,'awards'))+
          ' ('+new Intl.NumberFormat(campaignLocale).format(awards.length)+')'+(campaignState.points_balance?
            ' · '+campaignState.points_balance+' '+tr('pointsUnit'):'');
        const list=byId('campaign-awards');list.replaceChildren();
        for(const award of awards){
          const row=document.createElement('section');
          couponsUI.paintAward(row,localizedAward(award),campaignLocale,Date.now()+serverOffset,{heading:false,defaultLocale:cfg.default_locale});
          if(award.redemption_status){
            const button=document.createElement('button');
            button.disabled=award.redemption_status==='redeemed';
            button.textContent=tr(button.disabled?'redeemed':'redeemOffer');
            button.onclick=async()=>{
              button.disabled=true;
              try{
                const updated=await api('/api/game/rewards/redeem',{activity_id:aid,user_id:uid,play_id:award.play_id});
                Object.assign(award,updated);renderChance();
              }catch(error){button.disabled=false;status(error.message);}
            };
            row.append(button);
          }
          list.append(row);
        }
      }else if(!pending && copy?.cta)byId('draw').textContent=copy.cta;
    }
    const tryOn=unlimitedTryOn();
    byId('shuffle').disabled=!pack||(tryOn?(busy||campaignLoading||selected===null):byId('draw').disabled);
    const canSpend=campaignState?.status==='active'&&campaignState.remaining_chances>0&&campaignState.config.gameplay==='style_slot';
    byId('shuffle').textContent=tryOn?tr('freeRibbon'):!campaignState||pending
      ?byId('draw').textContent:tr('spin')+(canSpend?' · '+tr('drawCost'):'');
    pack?.setLocked(byId('shuffle').disabled);
    byId('campaign-rules').hidden=!campaignState;
    if(!campaignState||isDemo)byId('chance').textContent=campaignState
      ?tr('rewardDrawsLeft')+' '+campaignState.remaining_chances+(tryOn?' · '+tr('unlimitedPacks'):''):'';
  }
  function playAward(play){
    return play?.reward_award||play?.coupon_award||(play?.reward&&{
      reward:play.reward,prize_id:play.prize_id,simulated:isDemo,
      pack_reward:fiveTierPractice,
    });
  }
  function renderCardNote(){
    const target=byId('roast-note'),play=activeCard.play;
    let message='';
    if(couponsUI&&(activeCard.previewMiss||activeCard.previewAward===null||(play&&!playAward(play)))){
      const cfg=campaignState?.config;
      const usePublishedCopy=!cfg?.locales||cfg.locales.some(locale=>reviewLanguage(locale)===reviewLanguage(campaignLocale));
      message=/^zh(?:-|$)/i.test(campaignLocale)?localization.t(campaignLocale,'noWin'):couponsUI.missMessage(usePublishedCopy?cfg:null,campaignLocale);
    }else if(activeCard.practiceOnly)message=tr('practiceResult');
    target.hidden=!message;
    target.lang=campaignLocale;
    target.dir='auto';
    target.textContent=message;
  }
  async function applyPool(state){
    const pool=state.config?.gameplay_rules?.product_pool;
    if(poolVersion===state.config_version && poolVersion!==undefined)return;
    const locale=isDemo && requestedLocale ? requestedLocale : localization.resolveLocale(state.config,requestedLocale);
    await localization.loadPlayerLanguage(locale);
    if(state.config.gameplay_rules?.onboarding && !guideTools){
      try{guideTools=await import('./onboarding.js');}
      catch(error){console.warn('Guide unavailable',error);}
    }
    if(campaignState && campaignState!==state)return;
    poolVersion=state.config_version;
    campaignLocale=locale;
    lang=campaignLocale.toLowerCase().startsWith('zh')?'zh':'en';
    const allowed=pool?new Set(pool.photo):null;
    dexKeys=[...productsById.values()].filter(key=>!allowed||allowed.has(data.products[key].id));
    viewLooks=allowed?data.looks.filter(l=>l.items.every(k=>allowed.has(data.products[k].id))):data.looks;
    const covered=new Set(viewLooks.flatMap(l=>l.items));
    viewKeys=Object.keys(data.products).filter(k=>!allowed||covered.has(k));
    translate();
  }
  async function loadCampaign(){
    [campaignUI,couponsUI,localization,fittingLanguage]=await Promise.all([
      import('./client.js'),import('./coupon-view.js'),import('./i18n.js'),import('./fitting-language.js')]);
    const {request,query}=campaignUI;campaignUI.setUiLocale(campaignLocale);
    if(isDemo){
      const {createPreviewService,markets}=await import('./store-demo.js?v=pack-progress');
      if(!Object.hasOwn(markets,market))throw Error('该站点没有独立练习模板，请打开已发布活动。');
      api=createPreviewService(market,data,{fiveTier:fiveTierPractice});
    }
    else {
      api=request;
    }
    uid=get('style-slot.player.v1')||crypto.randomUUID();set('style-slot.player.v1',uid);aid=isDemo?'demo-'+market:(aid||url.searchParams.get('activity_id'));
    campaignState=await api(query('/api/game/state',{user_id:uid,activity_id:aid,market:aid?null:url.searchParams.get('market')}));
    if(campaignState.server_now)serverOffset=Date.parse(campaignState.server_now)-Date.now();
    aid=campaignState.activity_id;
    modeKey=scope+uid+'.'+aid+(fiveTierPractice?'.v11':'');
    invitationUrl='';
    const cached=read(modeKey+'.last',null);
    if(looks.has(cached?.photo_look))lastPlay=cached;
    if(pendingDraw())failedMode='campaign';
    await applyPool(campaignState);
    if(fiveTierPractice)invitationUrl=previewInviteUrl();
    if(modernPool()&&campaignState.status==='active'){
      if(!prizePreview&&invite)await api('/api/game/invite/accept',{activity_id:aid,friend_user_id:uid,invite_code:invite}).catch(error=>{
        if(!['already_played','already_bound','invalid_invite'].includes(error.code))throw error;
      });
      const link=await api('/api/game/invite/link',{activity_id:aid,user_id:uid});
      const destination=new URL(link.invite_url,location.href);
      destination.searchParams.set('lang',campaignLocale);
      invitationUrl=destination.href;
    }
    const claim=read(modeKey+'.shareClaim',null);
    if(!prizePreview&&modernPool()&&claim)await finishShare(claim).catch(error=>{
      if(['share_expired','share_not_found','activity_not_open'].includes(error.code))set(modeKey+'.shareClaim','');
    });
    if(!isDemo){
      updateStudioLink();
      const here=new URL(location.href);
      here.searchParams.set('activity_id',aid);
      if(here.searchParams.has('lang'))here.searchParams.set('lang',campaignLocale);
      if(here.href!==location.href)history.replaceState(null,'',here);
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
    if(!byId('share').hidden&&!prizePreview)startShare(play);
  }
  function showPreviousPlay(trigger){
    if(busy||!lastPlay)return;
    const look=looks.get(lastPlay.photo_look);
    const card=findCard(aid+':'+lastPlay.play_id)||{
      lookId:look.id,characterId:look.model,play:{activity_id:aid,...lastPlay},copy:localCopy(look),
      copyVersion:COPY_VERSION,copyLanguage:reviewLanguage(campaignLocale),
      copyLocale:localization?.siteLanguageKey(campaignLocale)||campaignLocale,
    };
    display(look,card,true);showCard(false,false,trigger);
  }
  byId('previous-play').onclick=event=>showPreviousPlay(event.currentTarget);
  byId('note').onclick=event=>showCard(false,false,event.currentTarget);
  function cardShareBlob(card){
    return shareImage?.card===card&&shareImage?.locale===campaignLocale?shareImage.blob:null;
  }
  async function shareLook(copyLinkOnly=false){
    const card=activeCard,play=card?.play;
    if(!card||shareBusy)return;
    const look=looks.get(card.lookId),copy=reviewFor(look,card);
    const caption=[copy.title,copy.roast,copy.tip].filter(Boolean).join('\n');
    const shareLocale=campaignLocale;
    const feedback=byId('roast-share-status');
    const report=message=>{
      if(shareLocale!==campaignLocale)return false;
      feedback.textContent=message;feedback.hidden=false;status(message);return true;
    };
    const buttons=[byId('share'),byId('share-native'),byId('roast-copy-invite')];
    shareBusy=true;buttons.forEach(button=>button.disabled=true);
    try{
      const name=look.id+'-outfit.png';
      const campaignPlay=play&&campaignState&&play.activity_id===aid;
      let shareUrl=inviteForCard(card);
      const shareTask=campaignPlay&&!copyLinkOnly?startShare(play):null;
      if(copyLinkOnly){
        shareUrl=legacyInvite(card)?await generateLegacyInvite(card):(shareUrl||previewInviteUrl());
        if(activeCard===card)renderSocialInvite(card);
      }
      if(copyLinkOnly&&!shareUrl)return;
      const blob=copyLinkOnly?null:(cardShareBlob(card)||await renderCardPng(look,card));
      const shareData=blob&&{title:copy.title,text:caption,files:[new File([blob],name,{type:'image/png'})]};
      let shared=false,copied=false;
      if(shareData&&navigator.share&&(!navigator.canShare||navigator.canShare(shareData))){
        try{
          await navigator.share(shareData);
          shared=true;
        }catch(error){if(error.name==='AbortError'){report(tr('shareIncomplete'));return;}}
      }
      let message=tr('sharedLook');
      if(!shared){
        try{
          if(navigator.clipboard){
            await navigator.clipboard.writeText(copyLinkOnly?shareUrl:caption);
            copied=true;
          }
        }catch{/* Keep the link accessible when clipboard access is unavailable. */}
        if(blob)downloadPng(blob,name);
        message=copyLinkOnly?inviteNotice(tr(copied?'inviteCopied':'copyLinkBelow')):(copied?tr('copied')+' · ':'')+tr('shareDownload');
        if(report(message)&&copyLinkOnly&&!copied){
          const link=document.createElement('a');
          link.href=shareUrl;link.textContent=shareUrl;
          feedback.append(' ',link);
        }
      }else{
        report(message);
      }
      if(!copyLinkOnly){
        const update=shared||copied?await rewardSharedLook(play,shareTask):tr('shareIncomplete');
        if(update)report(message+' · '+update);
      }
    }catch(e){if(e.name!=='AbortError')report(tr('shareRewardFailed'));}
    finally{shareBusy=false;buttons.forEach(button=>button.disabled=false);}
  }
  byId('share').onclick=byId('share-native').onclick=()=>shareLook();
  byId('roast-copy-invite').onclick=()=>shareLook(true);

  const socialPlatforms={instagram:'Instagram',whatsapp:'WhatsApp',facebook:'Facebook'};
  function socialDestination(network,caption,link){
    if(network==='instagram')return 'https://www.instagram.com/';
    if(network==='whatsapp')return 'https://wa.me/?'+new URLSearchParams({text:caption+'\n'+link});
    return 'https://www.facebook.com/sharer/sharer.php?'+new URLSearchParams({u:link,quote:caption});
  }
  function shareFeedback(output,message,destination,network,manualCaption){
    output.textContent=message;
    output.hidden=false;
    if(destination){
      const link=document.createElement('a');
      link.href=destination;link.target='_blank';link.rel='noopener noreferrer';
      link.textContent=socialPlatforms[network];
      output.append(' ',link);
    }
    if(manualCaption){
      const field=document.createElement('textarea');
      field.readOnly=true;field.value=manualCaption;field.dir='auto';field.rows=3;
      field.setAttribute('aria-label',tr('copyLinkBelow'));
      output.append(field);
      field.focus();field.select();
    }
  }
  async function shareOnSocial(network,panel){
    if(shareBusy)return;
    const fromPack=panel===byId('pack-social-panel');
    const play=fromPack?lastPlay:activeCard?.play;
    const card=fromPack?(play&&findCard(aid+':'+play.play_id)):activeCard;
    const look=looks.get(card?.lookId||play?.photo_look);
    const copy=look&&(reviewFor(look,card)||localCopy(look));
    const caption=[copy?.title,copy?.roast,copy?.tip,'#SHEENtrend'].filter(Boolean).join('\n');
    const shareLocale=campaignLocale;
    const output=byId(fromPack?'pack-social-status':'roast-share-status');
    const report=(...args)=>{
      if(shareLocale===campaignLocale)shareFeedback(output,...args);
    };
    const campaignPlay=play&&campaignState&&play.activity_id===aid;
    const shareTask=campaignPlay||fromPack?startShare(play):null;
    const legacy=legacyInvite(card);
    const buttons=[...panel.querySelectorAll('[data-social]')];
    if(!fromPack)buttons.push(byId('share-native'),byId('roast-copy-invite'));
    const filename=look?.id+'-outfit.png';
    const cached=cardShareBlob(card);
    let link=fromPack?invitationUrl:(inviteForCard(card)||previewInviteUrl());
    let destination='',pendingTab=null,shared=false,opened=false,copied=false,message='',manualCaption='';
    shareBusy=true;buttons.forEach(button=>button.disabled=true);
    try{
      if(network==='instagram'&&cached&&!legacy&&matchMedia('(pointer: coarse)').matches&&navigator.share){
        const data={text:caption+'\n'+link,files:[new File([cached],filename,{type:'image/png'})]};
        if(navigator.canShare?.(data)){
          try{await navigator.share(data);shared=true;}
          catch(error){if(error.name==='AbortError'){report(tr('shareIncomplete'));return;}}
        }
      }
      if(!shared){
        // Keep the tab handle to distinguish a successful handoff from a blocked pop-up.
        if(legacy){
          pendingTab=window.open('about:blank','_blank');
          link=await generateLegacyInvite(card);
          if(activeCard===card)renderSocialInvite(card);
        }
        destination=socialDestination(network,caption,link);
        const text=caption+'\n'+link;
        const clipboard=navigator.clipboard?.writeText(text).then(()=>true,()=>false);
        if(!legacy)pendingTab=window.open('about:blank','_blank');
        if(pendingTab&&!pendingTab.closed){
          pendingTab.opener=null;
          const anchor=pendingTab.document.createElement('a');
          anchor.href=destination;anchor.referrerPolicy='no-referrer';
          pendingTab.document.body.append(anchor);anchor.click();
          opened=true;
        }
        copied=Boolean(await clipboard);
        if(network==='instagram'&&look)downloadPng(cached||await renderCardPng(look,card),filename);
        const completed={instagram:look?'sharedInstagram':'copied',whatsapp:'sharedWhatsapp',facebook:'sharedFacebook'};
        message=copied?tr(completed[network]):tr(network==='instagram'&&look?'shareDownload':'copyLinkBelow');
        if(!copied)manualCaption=text;
      }else message=tr('sharedLook');
      report(message,destination,network,manualCaption);
      const update=shared||opened||copied?await rewardSharedLook(play,shareTask):tr('shareIncomplete');
      if(update)report(message+' · '+update,destination,network,manualCaption);
    }catch(error){
      if(pendingTab&&!opened)pendingTab.close();
      report([message,tr('shareRewardFailed')].filter(Boolean).join(' · '),destination,network,manualCaption);
    }finally{shareBusy=false;buttons.forEach(button=>button.disabled=false);}
  }
  for(const button of document.querySelectorAll('[data-social]')){
    button.onclick=()=>shareOnSocial(button.dataset.social,button.closest('#roast-social-panel,#pack-social-panel'));
  }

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

  function retainRoundAwards(state,result){
    if(!result)return state;
    const next={...state};
    for(const [list,award] of [['reward_awards',result.reward_award],['coupon_awards',result.coupon_award]]){
      if(award&&!state[list]?.some(item=>item.play_id===result.play_id)){
        next[list]=[award,...(state[list]||[])];
      }
    }
    return next;
  }

  function matchRoundLook(result,characterId,look,products){
    if(!Array.isArray(look?.items)||(result.character_id!=null&&result.character_id!==look.model)||
       (characterId!=null&&characterId!==look.model))return null;
    const items=result.outfit_items;
    return Array.isArray(items)&&items.length===look.items.length&&
      look.items.every((key,index)=>products[key]?.id!=null&&products[key].id===items[index]?.item_id)?look:null;
  }

  async function refreshRoundCatalog(pending,allowReload){
    const result=pending.confirmed;
    const [catalog,activity]=await Promise.allSettled([
      getJson(base+'catalog.json',{cache:'no-store',signal:AbortSignal.timeout(8000)}),
      api(campaignUI.query('/api/game/state',{user_id:uid,activity_id:aid})),
    ]);
    if(activity.status==='fulfilled'){
      campaignState=retainRoundAwards(activity.value,result);
      if(campaignState.server_now)serverOffset=Date.parse(campaignState.server_now)-Date.now();
      await applyPool(campaignState);
      renderChance();
    }
    if(catalog.status!=='fulfilled')return null;
    const fresh=Array.isArray(catalog.value.looks)&&catalog.value.looks.find(look=>look.id===result.photo_look);
    if(!matchRoundLook(result,pending.character_id,fresh,catalog.value.products||{}))return null;
    if(characters.has(fresh.model)&&matchRoundLook(result,pending.character_id,fresh,data.products)){
      looks.set(fresh.id,fresh);
      return fresh;
    }
    if(allowReload||!pending.catalogReloaded){
      const key=modeKey+'.pending';
      const saved=JSON.stringify({...pending,catalogReloaded:true,resumeOnLoad:true});
      set(key,saved);
      // Keep the in-memory receipt if this browser cannot carry it across navigation.
      try{if(localStorage.getItem(key)===saved)location.reload();}catch{}
    }
    return null;
  }

  function resumeRecordedRound(){
    const pending=pendingDraw();
    if(!pack||busy||campaignLoading||selected===null||!pending?.resumeOnLoad||document.querySelector('dialog[open]'))return;
    set(modeKey+'.pending',JSON.stringify({...pending,resumeOnLoad:false}));
    if(matchRoundLook(pending.confirmed,pending.character_id,looks.get(pending.confirmed.photo_look),data.products)){
      openRound('campaign');
    }
  }

  async function openRound(mode,allowPractice=false,syncRequested=false){
    if(!pack||busy||campaignLoading||selected===null)return;
    const pending=mode==='campaign'?pendingDraw():null;
    if(mode!=='campaign'&&pendingDraw()?.confirmed)return;
    const candidates=eligible();
    if(!pending&&(!canCampaign||campaignState||mode==='free')&&!candidates.length){
      pack.resetRibbon(true);status(tr('noMatch'),'error');return;
    }
    dismissRemoval();
    if(prizePreview&&mode==='preview'&&matchMedia('(max-width:760px)').matches){
      byId('pack-view').scrollIntoView({block:'center',behavior:'instant'});
    }
    const focused=document.activeElement;
    const fromButton=[byId('shuffle'),byId('draw'),byId('round-sync')].includes(focused);
    const roundTrigger=fromButton&&focused!==byId('round-sync')?focused:byId('shuffle');
    selectMode(byId('pack-tab'));
    if(fromButton)byId('pack-view').focus({preventScroll:true});
    busy=true;updatePackActions();
    status(tr(mode==='free'?'opening':'requestingRound'),'loading');
    const selectedForRound=selected;
    let table,flight;
    try{
      let look,play;
      if(mode==='campaign'){
        if(!campaignState){await loadCampaign();status();pack.resetRibbon(true);return;}
        const payload=pending||{request_id:crypto.randomUUID(),character_id:selectedForRound,held_item_id:null,
          expected_version:campaignState.config_version,...(!isDemo&&invite?{invite_id:invite}:{})};
        let result=payload.confirmed;
        if(!result){
          set(modeKey+'.pending',JSON.stringify(payload));
          result=await api('/api/game/spin',{
            ...payload,user_id:uid,activity_id:aid,locale:campaignLocale,presentation:'ai-photo',
          }).catch(error=>{
            // Another local tab may have used the last draw since the ribbon was enabled.
            if(!allowPractice||!isDemo||error.code!=='no_chances_left')throw error;
            if(pendingDraw()?.request_id===payload.request_id)set(modeKey+'.pending','');
            campaignState={...campaignState,remaining_chances:0};
            renderChance();
            return null;
          });
        }
        if(result){
          const receipt={...payload,confirmed:result};
          set(modeKey+'.pending',JSON.stringify(receipt));
          if(!payload.confirmed)campaignState={...campaignState,remaining_chances:result.remaining_chances};
          campaignState=retainRoundAwards(campaignState,result);
          renderChance();
          look=matchRoundLook(result,payload.character_id,looks.get(result.photo_look),data.products);
          if(!look&&!isDemo)look=await refreshRoundCatalog(receipt,syncRequested);
          if(!look){pack.resetRibbon(true);return;}
          play={activity_id:aid,play_id:result.play_id,request_id:result.request_id,prize_id:result.prize_id,
            photo_look:look.id,reward:result.reward,coupon_award:result.coupon_award,reward_award:result.reward_award};
          const snapshot=campaignState;
          api(campaignUI.query('/api/game/state',{user_id:uid,activity_id:aid})).then(next=>{
            if(campaignState!==snapshot)return;
            campaignState=retainRoundAwards(next,result);
            if(next.server_now)serverOffset=Date.parse(next.server_now)-Date.now();
            if(busy)renderChance();
            else updatePackActions();
          }).catch(()=>{});
        }
      }
      if(!play){
        if(!candidates.length){pack.resetRibbon(true);status(tr('noMatch'),'error');return;}
        look=drawFrom(candidates);
      }
      const preview=mode==='preview';
      const award=preview?await drawPreviewPrize(look):playAward(play);
      status(tr('opening'));
      const receipt=award&&awardContent(award,look);
      if(viewingHistory)restoreSelected();
      const copy=localCopy(look);
      const notesController=new AbortController();
      const commentary=play?campaignCopy(play,look,copy,notesController):Promise.resolve(copy);
      const record={
        id:play?play.activity_id+':'+play.play_id:crypto.randomUUID(),
        lookId:look.id,characterId:look.model,play,practiceOnly:isDemo&&!play,copy,copyVersion:COPY_VERSION,copyLanguage:reviewLanguage(campaignLocale),
        copyLocale:localization?.siteLanguageKey(campaignLocale)||campaignLocale,
        ...(preview?{previewActivity:aid,previewMiss:!award}:{}),
      };
      let saved=pilot?null:await addCard(record,look);
      const seen=pilot?new Set(journal().collected):null;
      const newProductIds=saved?saved.newProductIds:productIds(look).filter(id=>!seen.has(id));
      if(saved)remember(look,saved.record);
      syncDexProgress();
      // Decode together during the opening so the outfit can be applied as one change.
      const outfitReady=Promise.allSettled([...look.items.map(wardrobe.preload),turntable?.preload(look.items)]);
      let portraitReady;
      const animation=pack.animate(revealTiles(look,newProductIds),
        {skip:tr('skip'),all:tr('flipAll'),one:tr('flipOne'),ready:()=>status(tr('tagsReady'))},async()=>{
          status(tr('opening'));
          await outfitReady;
          await display(look,saved?.record||record,look.model!==selected);
          const photo=byId('roast-photo');
          portraitReady=(turntable||wardrobe).portrait(photo,look).then(()=>photo.decode()).then(()=>true,()=>false);
        },Boolean(play||preview),award?Object.assign(card=>{
          flight=(window.PackWinEffects?.launchWinningPrize||couponsUI.launchPrize)(card,couponsUI.createPrizeSeal(award.prize_id),award.prize_id);
        },{prizeId:award.prize_id}):null);
      if(play){
        lastPlay=play;
        set(modeKey+'.last',JSON.stringify(lastPlay));
        if(pendingDraw()?.request_id===play.request_id)set(modeKey+'.pending','');
        renderRoundRecovery();
      }
      table=await animation;
      if(award)status();
      if(!saved){
        saved=await addCard(record,look);
        remember(look,saved.record);
      }
      const finishedCopy=await commentary;
      if(finishedCopy!==copy){
        await serializedJournal(()=>{
          const state=journal(),entry=state.entries.find(item=>item.id===saved.record.id);
          if(entry){entry.copy=finishedCopy;entry.copySource='ai';entry.copyVersion=COPY_VERSION;persistJournal(state);}
        });
        saved.record.copy=finishedCopy;saved.record.copySource='ai';saved.record.copyVersion=COPY_VERSION;
        byId('lookTitle').textContent=byId('review-title').textContent=finishedCopy.title;
        byId('review-line').textContent=finishedCopy.roast;
      }
      failedMode='';
      syncDexProgress();
      if(!award)status(play?couponsUI.missMessage(campaignState.config,campaignLocale):'');
      await flight?.ready;
      await waitForRewardBrowse();
      if(preview){
        previewCounts.draws++;
        if(award)previewCounts.wins++;
        renderPreviewTools();
      }
      if(award){
        showPrize(award,{preview,prepared:receipt,origin:flight?.rect(),trigger:roundTrigger});
        flight?.remove();
        await new Promise(resolve=>byId('prize-dialog').addEventListener('close',resolve,{once:true}));
      }
      if(play?.reward){
        const copyPack=campaignUI.pickCampaignCopy(campaignState.config,campaignLocale);
        const win=copyPack?.win||(isDemo?tr('win'):couponsUI.campaignText(campaignLocale,'won'));
        status(win+' · '+campaignUI.rewardName(play.reward,campaignLocale));
      }
      showCard(Boolean(award)||!(play||preview),await portraitReady,roundTrigger);
      if(table.clearTable){
        byId('roast-dialog').addEventListener('close',table.clearTable,{once:true});
        table=null;
      }
      showBadges(saved.badges);
    }catch(error){
      if(mode==='preview'&&error.code==='version_conflict')await loadCampaign().catch(()=>{});
      if(mode==='campaign'&&!pendingDraw()?.confirmed&&error.status>=400&&error.status<500){
        if(modeKey)set(modeKey+'.pending','');
        await loadCampaign().catch(()=>{});
      }
      failedMode=mode;
      status(error.code==='no_matching_photo'?tr('noMatch'):error.message||tr('failed'),'error');
    }finally{
      flight?.remove();
      table?.clearTable?.();
      busy=false;updatePackActions();
      if(!document.querySelector('dialog[open]')&&
         [document.body,byId('pack-view'),byId('reveal-tags'),byId('pack-tab')].includes(document.activeElement)){
        restoreFocus(roundTrigger,byId('round-sync'),byId('pack-tab'));
      }
    }
  }
  function updateStudioLink(){
    if(embeddedStudio)return;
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
    const demo=isDemo&&!fiveTierPractice;
    byId('studio-entry').textContent=tr('campaignStudio');
    const entry=new URL(demo?'./demo.html#studio':'./studio.html',url);
    const activity=aid||url.searchParams.get('activity_id');
    if(demo){entry.searchParams.set('market',market);entry.searchParams.set('practice','1');}
    if(fiveTierPractice)entry.searchParams.set('market',market);
    else if(!demo && activity)entry.searchParams.set('activity_id',activity);
    if(studioPreview){
      entry.searchParams.set('market',market);
      entry.searchParams.set('resume_preview',studioPreview);
      const source=url.searchParams.get('source_activity');
      if(source)entry.searchParams.set('activity_id',source);
    }else if(activity&&url.searchParams.get('from')==='studio'){
      entry.searchParams.set('resume_preview',activity);
    }
    const back=byId('studio-return');
    if(back&&(studioPreview||url.searchParams.get('from')==='studio')){
      back.href=entry.href;back.hidden=false;
    }
    byId('studio-entry').href=entry.href;
    byId('studio-footer').hidden=false;
  }
  let guideTools,guide,guideSeenKey,waitingForGuide=false;
  function guideConfig(){
    const config=(previewState||campaignState)?.config;
    return guideTools && config?.gameplay_rules?.onboarding===guideTools.guideVersion ? config : null;
  }
  function paintCampaignIdentity(config,visual){
    const copy=campaignUI.pickCampaignCopy(config,campaignLocale)||{};
    const root=document.documentElement;
    root.dataset.campaignTheme='';
    for(const [name,key] of Object.entries({'--draft-primary':'primary','--line':'secondary','--wash':'background','--stage':'background','--ink':'text'})){
      const color=visual?.[key];
      if(/^#[0-9a-f]{6}$/i.test(color||''))root.style.setProperty(name,color);
      else root.style.removeProperty(name);
    }
    if(/^#[0-9a-f]{6}$/i.test(visual?.primary||'')){
      const channel=visual.primary.slice(1).match(/../g).map(value=>parseInt(value,16)/255)
        .map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4);
      const luminance=channel[0]*.2126+channel[1]*.7152+channel[2]*.0722;
      root.style.setProperty('--draft-cta-text',luminance>.179?'#000':'#fff');
    }else root.style.removeProperty('--draft-cta-text');
    const title=config.gameplay_rules?.show_campaign_title===true?copy.title?.trim():'';
    const headline=byId('draft-campaign-title'),description=byId('draft-campaign-subtitle');
    headline.textContent=title||'';
    description.textContent=title?copy.subtitle?.trim()||'':'';
    description.hidden=!description.textContent;
    byId('draft-campaign-copy').hidden=!title;
    return copy;
  }
  function paintStudioCampaign(){
    const {config,details,tiers,ready}=previewState;
    document.documentElement.dataset.studioPreview='';
    const copy=paintCampaignIdentity(config,details?.visual);
    const offers=byId('campaign-offers');
    offers.hidden=false;
    couponsUI.paintOffers(offers,config,tiers,campaignLocale,Date.now(),{preview:true,header:true,illustrated:false,
      onPreviewAward:(tier,trigger)=>showPrize(previewAward(tier),{preview:true,example:true,trigger})});
    byId('chance').textContent=ready?couponsUI.campaignText(campaignLocale,'preview'):tr('draftPoolPending');
    byId('campaign').hidden=false;
    byId('draw').hidden=false;
    byId('draw').textContent=copy.cta||tr('testDraw');
    byId('campaign-name').textContent=config.region;
    byId('campaign-rules').hidden=false;
    byId('campaign-rules').textContent=campaignUI.rules(config,campaignLocale);
    renderPreviewTools();
  }
  function languageChoices(){
    const cfg=(previewState||campaignState)?.config;
    return isDemo?[...new Set([campaignLocale,...(cfg?.locales||[]),'zh','en'])]
      :cfg?.locales?.length?cfg.locales:['zh','en'];
  }
  function seenGuideKey(cfg){
    return scope+'guide.'+cfg.region+'.'+cfg.activity_id+'.'+guideTools.guideSeenVersion;
  }
  function openGuide(firstVisit=false){
    const cfg=guideConfig();
    if(!cfg)return;
    waitingForGuide=firstVisit;
    guideSeenKey=seenGuideKey(cfg);
    guide??=guideTools.createGuide({onLocale:changeLanguage,onClose:()=>{
      if(!studioPreview)set(guideSeenKey,'seen');
      if(waitingForGuide&&selected===null)chooseCharacter();
      waitingForGuide=false;
      resumeRecordedRound();
    }});
    guide.open({locale:campaignLocale,locales:languageChoices()});
  }
  byId('guide-entry').onclick=()=>openGuide();
  function translate(){
    updateStudioLink();
    const live=Boolean((campaignState||previewState||pilot)&&localization);
    document.documentElement.lang=live?campaignLocale:lang==='zh'?'zh-CN':'en';
    document.documentElement.dir=live&&localization.isRtl(campaignLocale)?'rtl':'ltr';
    byId('pack-view').dataset.grandPrizeLabel=tr('grandPrizeLabel')||(lang==='zh'?'大奖':'GRAND PRIZE');
    document.querySelectorAll('[data-i]').forEach(el=>el.textContent=tr(el.dataset.i));
    document.querySelectorAll('dialog .close').forEach(el=>el.setAttribute('aria-label',tr('close')||'Close'));
    document.querySelectorAll('[data-label]').forEach(el=>el.setAttribute('aria-label',tr(el.dataset.label)));
    updateTurntableEntry();
    byId('lang').textContent=live?localization.localeLabel(campaignLocale):(lang==='zh'?'EN':'中文');
    byId('lang').setAttribute('aria-label',tr('language'));
    const help=byId('guide-entry');
    help.hidden=!guideConfig();
    if(!help.hidden){
      help.title=guideTools.guideTitle(campaignLocale);
      help.textContent=help.title;
      help.setAttribute('aria-label',help.title);
      guide?.update({locale:campaignLocale,locales:languageChoices()});
    }else guide?.close();
    byId('invite-link').setAttribute('aria-label',tr('boostLinkLabel'));
    if(byId('roast-dialog').open)renderSocialInvite(activeCard);
    if(live){
      document.title=localization.t(campaignLocale,'pageTitle');
      campaignUI?.setUiLocale(campaignLocale);
      byId('pack-tags').setAttribute('aria-label',tr('packContents'));
      if(couponsUI)byId('campaign-offers').setAttribute('aria-label',couponsUI.campaignText(campaignLocale,'offers'));
    }
    if(previewState)paintStudioCampaign();
    byId('intro').textContent=viewKeys.length+' '+tr('intro')+'  /  '+viewLooks.length+' '+tr('sets');
    byId('paper-doll').setAttribute('aria-label',tr('previewLabel'));
    display(current,activeCard,viewingHistory,true);renderCatalog();updatePackActions();
    if(byId('dex-dialog').open)renderDex();
    else syncDexProgress();
    if(byId('character-picker').open)profileOptions();
  }
  async function changeLanguage(locale){
    try{await localization?.loadPlayerLanguage(locale);}
    catch{status(tr('failed'));return false;}
    const cardFeedback=byId('roast-share-status');
    const statusMessage=byId('status').textContent;
    if(statusMessage&&statusMessage===cardFeedback.firstChild?.textContent)status();
    for(const output of [cardFeedback,byId('pack-social-status')]){
      output.hidden=true;output.replaceChildren();
    }
    campaignLocale=requestedLocale=locale;lang=locale.startsWith('zh')?'zh':'en';
    if(invitationUrl){
      const link=new URL(invitationUrl);link.searchParams.set('lang',locale);invitationUrl=link.href;
    }
    if(legacyInviteUrl){
      const link=new URL(legacyInviteUrl.url);link.searchParams.set('lang',locale);legacyInviteUrl.url=link.href;
    }
    if(!portable){const here=new URL(location.href);here.searchParams.set('lang',locale);history.replaceState(null,'',here);}
    set(scope+'language',lang);translate();return true;
  }
  const languageDialog=document.createElement('dialog');
  languageDialog.id='language-dialog';languageDialog.setAttribute('aria-labelledby','language-title');
  document.body.append(languageDialog);
  byId('lang').setAttribute('aria-haspopup','dialog');
  byId('lang').setAttribute('aria-controls','language-dialog');
  byId('lang').onclick=()=>{
    const list=languageChoices();
    const title=document.createElement('h2');title.id='language-title';title.textContent=tr('language');
    const choices=list.map(locale=>{
      const selected=locale===campaignLocale;
      const label=localization?.localeLabel(locale)||(locale==='zh'?'简体中文':'English');
      const choice=button(label+(selected?' ✓':''),async()=>{
        languageDialog.inert=true;
        try{if(!selected && !await changeLanguage(locale))return;}
        finally{languageDialog.inert=false;}
        languageDialog.close();
      });
      choice.lang=locale;choice.dir='auto';choice.dataset.locale=locale;
      choice.setAttribute('aria-pressed',String(selected));return choice;
    });
    const close=button('×',()=>languageDialog.close());close.setAttribute('aria-label',tr('close'));close.className='close';
    languageDialog.replaceChildren(title,close,...choices);
    if(list.length===1){
      const note=document.createElement('p');note.textContent=tr('singleLanguage');languageDialog.append(note);
    }
    languageDialog.showModal();
  };
  loadShoppingBag().catch(error=>{
    bagFailed=true;
    console.warn('Could not load the shopping bag',error);
  }).then(()=>{updatePackActions();resumeRecordedRound();});
  if(studioPreview){
    previewState=embeddedStudio?JSON.parse(sessionStorage.getItem('style-slot.player-embed.'+market)):read('style-slot.player-preview.'+market,null);
    if(previewState?.config?.activity_id!==studioPreview||previewState.config.region!==market)
      throw new Error('请回到运营工作台，重新打开这个站点的草稿预览。');
    const prizeConfig=await import('./prize-config.js');
    [localization,fittingLanguage,couponsUI,campaignUI]=await Promise.all([
      import('./i18n.js'),import('./fitting-language.js'),import('./coupon-view.js'),import('./client.js')]);
    previewState.tiers=previewState.config.tiers.map(tier=>({...tier,terms:previewState.coupons?.[tier.prize_id]}));
    previewState.ready=prizeConfig.inspectPrizeConfig(previewState.config,null).complete;
    await applyPool({config:previewState.config,config_version:1});
  }else if(pilot&&!portable){
    [localization,fittingLanguage]=await Promise.all([import('./i18n.js'),import('./fitting-language.js')]);
    const {markets}=await import('./game-api.js');
    campaignLocale=entryLocale||markets[market]?.locale||lang;
    await localization.loadPlayerLanguage(campaignLocale);
    lang=campaignLocale.startsWith('zh')?'zh':'en';
  }
  await selectBodySize(get(bodySizeKey));
  bodySizeControl.hidden=false;
  function finishEntry(){
    if(embeddedStudio){
      const initial=eligible().find(look=>look.model===selected)||viewLooks[0];
      selected=initial?.model??data.characters[0].id;
      display(initial||rolePreview(selected));
    }else restoreSelected();
    translate();
    document.documentElement.removeAttribute('data-loading-language');
    const cfg=guideConfig();
    if(cfg&&!embeddedStudio&&(studioPreview||!get(seenGuideKey(cfg))))openGuide(true);
    else if(selected===null)chooseCharacter();
    else{updateTurntableGuide();resumeRecordedRound();}
  }
  window.addEventListener('storage',event=>{
    if(event.key!==scope+'journal')return;
    if(byId('dex-dialog').open)renderDex();
    else syncDexProgress();
  });
  byId('historyBtn').disabled=canCampaign;
  if(canCampaign){
    loadCampaign().catch(e=>status(e.message||tr('failed'),'error')).finally(()=>{
      campaignLoading=false;byId('historyBtn').disabled=false;finishEntry();
    }).catch(showEntryFailure);
    const refresh=async()=>{
      if(!campaignState||document.hidden||busy)return;
      const previous=campaignState;
      try{
        const params=new URLSearchParams({user_id:uid,activity_id:aid});
        const next=await api('/api/game/state?'+params);
        if(previous===campaignState&&!busy){campaignState=next;if(next.server_now)serverOffset=Date.parse(next.server_now)-Date.now();await applyPool(next);renderChance();}
      }catch{/* Keep the last known activity available for retry. */}
    };
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    setInterval(refresh,30000);
    setInterval(()=>{
      if(!campaignState||isDemo||!couponsUI)return;
      const now=Date.now()+serverOffset;
      for(const id of ['campaign-offers','campaign-awards','prize-reveal'])couponsUI.updateCountdowns(byId(id),campaignLocale,now);
      if(couponsUI.drawStatus(campaignState.config,now)!==campaignState.status)refresh();
      else if([...byId('campaign-offers').querySelectorAll('[data-timer-label="expires"]')]
              .some(el=>Number(el.dataset.countdown)<=now)){
        renderChance();
      }
    },1000);
  }else finishEntry();
})().catch(showEntryFailure);

function showEntryFailure(error){
  document.documentElement.setAttribute('data-entry-error','');
  document.documentElement.removeAttribute('data-loading-language');
  const en=/^en/i.test(new URLSearchParams(location.search).get('lang')||'');
  document.getElementById('entry-message').textContent=en?'The fitting room could not load.':'试衣间载入失败，请重新加载。';
  console.error(error);
}
