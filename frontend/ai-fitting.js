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
    zh:{previous:'回看活动造型',note:'搭配点评',share:'分享活动造型',copied:'造型文案已复制',bonus:'额外次数',edition:'#SHEINtrend Room',fitting:'试衣间',wardrobe:'商品衣橱',saved:'收藏',collection:'我的造型',drag:'左右拖动查看',spin:'随机试搭 ↻',save:'收藏造型',savedLook:'已收藏 ✓',card:'下载造型卡 ↓',source:'SHEIN 商品页 ↗',try:'保留此件，随机搭配',all:'全部',top:'上衣与外套',bottom:'下装',shoes:'鞋履',socks:'袜子',acc:'包袋与帽饰',dress:'连衣裙',full:'全身',torso:'上身',legs:'下装',feet:'鞋袜',mix:'随机穿搭',dressMix:'连衣裙穿搭',intro:'件商品',sets:'套写实搭配',copy:'点单品查看 SHEIN 原图，或保留这件再搭一套。图中其他造型配件仅作示意。',zoom:'放大原图',reset:'还原大小',release:'取消保留',kept:'已保留',empty:'你收藏的造型会出现在这里。',savedCard:'造型卡已生成。',draw:'活动抽取',left:'剩余次数',win:'已获得活动奖励',miss:'本轮抽取完成',failed:'载入失败，请重试。',recover:'重试本轮抽取',offline:'活动连接失败，点击重连',remove:'移除收藏',unavailable:'图片载入失败，点击重试',again:'重试',sku:'商品编号',photo:'AI 试穿',views:['正面','左前','左侧','左后','背面','右后','右侧','右前']},
    en:{previous:'Last campaign look',note:'Styling note',share:'Share campaign look',copied:'Look caption copied',bonus:'Bonus draws',edition:'#SHEINtrend Room',fitting:'Fitting room',wardrobe:'Shop the wardrobe',saved:'Saved',collection:'Saved looks',drag:'Drag to rotate',spin:'Shuffle look ↻',save:'Save look',savedLook:'Saved ✓',card:'Download look card ↓',source:'View on SHEIN ↗',try:'Hold this piece & shuffle',all:'All',top:'Tops & layers',bottom:'Bottoms',shoes:'Shoes',socks:'Socks',acc:'Bags & hats',dress:'Dresses',full:'Full look',torso:'Top',legs:'Bottom',feet:'Footwear',mix:'The separates edit',dressMix:'The dress edit',intro:'pieces',sets:'photo looks',copy:'Select a piece to see its original photo or hold it for another look. Additional styling is illustrative.',zoom:'Zoom product photo',reset:'Reset zoom',release:'Release piece',kept:'Holding',empty:'Your saved looks will appear here.',savedCard:'Look card created.',draw:'Enter campaign draw',left:'Draws left',win:'Campaign reward awarded',miss:'Draw complete',failed:'Could not load. Try again.',recover:'Retry this draw',offline:'Reconnect to campaign',remove:'Remove saved look',unavailable:'Photo failed to load. Retry',again:'Retry',sku:'Product ID',photo:'AI try-on',views:['Front','Front left','Left','Back left','Back','Back right','Right','Front right']}
  };
  const ram=new Map();
  function get(k){try{return localStorage.getItem(k)??ram.get(k);}catch{return ram.get(k);}}
  function set(k,v){ram.set(k,v);try{localStorage.setItem(k,v);}catch{/* Storage may be disabled in local files. */}}
  const scope='style-slot.ai-photo.v1.';
  const entryLocale=url.searchParams.get('lang');
  let lang=entryLocale?(entryLocale.toLowerCase().startsWith('zh')?'zh':'en'):get(scope+'language')||'zh';
  let campaignLocale=entryLocale||lang;
  if(!strings[lang])lang='zh';
  const tr=key=>strings[lang][key];
  const itemName=p=>lang==='zh'?p.name:(p.short_en||p.en);
  function readSaved(){try{return JSON.parse(get(scope+'saved')||'{}')||{};}catch{return {};}}
  let lastPlay=null,metrics=null,poolVersion,detailLook=null;
  let viewLooks=data.looks,viewKeys=Object.keys(data.products);
  let current=data.looks.find(l=>l.id===get(scope+'look'))||data.looks.find(l=>l.id==='look08')||data.looks[0],angle=0,crop='full',held='',filter='all',activeItem='',busy=false,spinToken=0;
  const viewCount=8;
  const crops={full:[1,50],torso:[2.35,25],legs:[2.25,55],feet:[3.25,94]};
  function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;}
  function pressed(b,value){b.setAttribute('aria-pressed',String(value));return b;}
  function status(text=''){byId('status').textContent=text;}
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
    b.disabled=!viewKeys.includes(key);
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
    byId('count').textContent=viewLooks.filter(l=>saved[l.id]!==undefined).length;
    byId('save').textContent=saved[current.id]!==undefined?tr('savedLook'):tr('save');
    pressed(byId('save'),saved[current.id]!==undefined);
  }
  function display(look,index=0){
    current=look;set(scope+'look',look.id);showAngle(index);setCrop(crop);
    byId('lookId').textContent=look.id.slice(4);
    byId('lookTitle').textContent=look.title[lang];
    byId('items').replaceChildren(...look.items.map(k=>piece(k,look.id)));byId('lookCopy').textContent=tr('copy');
    byId('unlock').hidden=!held;
    byId('unlock').textContent=held?tr('release')+' · '+itemName(data.products[held]):'';
    syncSave();renderPlayTools();
    for(let j=0;j<viewCount;j++){const im=new Image();im.src=frameFile(look,j);}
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
      const key=random([...keys]);candidates=candidates.filter(l=>l.items.includes(key));
    }
    return random(candidates);
  }
  async function animateLook(look){
    const token=++spinToken;busy=true;byId('shuffle').disabled=true;byId('main').classList.add('rolling');
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    try{
      if(!reduce && viewLooks.some(l=>l.id===look.id)){
        const reels=look.items.map(key=>viewKeys.filter(k=>data.products[k].slot===data.products[key].slot));
        for(let n=0;n<=reels.length;n++){
          if(token!==spinToken)return;
          const keys=reels.map((pool,i)=>i<n?look.items[i]:pool[Math.floor(Math.random()*pool.length)]);
          byId('items').replaceChildren(...keys.map(k=>piece(k)));
          await new Promise(r=>setTimeout(r,65+n*17));
        }
      }
      if(token===spinToken)display(look);
    }finally{if(token===spinToken){busy=false;byId('shuffle').disabled=false;byId('main').classList.remove('rolling');}}
  }
  function shuffle(){if(busy||loadingDraw)return;status();const pool=held?viewLooks.filter(l=>l.items.includes(held)):viewLooks;if(!pool.length)return;return animateLook(drawFrom(pool));}
  function detail(key,lookId){
    if(busy||!viewKeys.includes(key))return;activeItem=key;detailLook=lookId;const p=data.products[key],dialog=byId('detail');
    metrics?.track('detail',p.id,lookId);byId('try').disabled=!viewKeys.includes(key);
    byId('itemTitle').textContent=itemName(p);byId('product').src=imageFile(key+'.webp');byId('product').alt=itemName(p);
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
  byId('try').onclick=()=>{held=activeItem;byId('detail').close();shuffle();byId('main').scrollIntoView();};
  byId('unlock').onclick=()=>{held='';display(current,angle);};byId('shuffle').onclick=shuffle;
  byId('save').onclick=()=>{const saved=readSaved();if(saved[current.id]!==undefined)delete saved[current.id];else {saved[current.id]=angle;metrics?.track('save_look',current.id,current.id);}set(scope+'saved',JSON.stringify(saved));syncSave();};
  byId('albumBtn').onclick=()=>{const saved=readSaved(),entries=viewLooks.filter(l=>saved[l.id]!==undefined);
    byId('savedList').replaceChildren(...entries.map(l=>{const index=Number(saved[l.id])||0,b=button(l.id.toUpperCase(),()=>{held='';display(l,index);byId('album').close();byId('main').scrollIntoView();});const im=new Image();im.src=frameFile(l,index);im.alt='';b.prepend(im);return b;}));
    if(!entries.length)byId('savedList').textContent=tr('empty');byId('album').showModal();
  };
  document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  const stage=byId('stage');let drag=null;
  stage.onpointerdown=e=>{if(e.target.closest('button')||!e.isPrimary||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,start:angle};stage.setPointerCapture(e.pointerId);};
  stage.onpointermove=e=>{if(drag?.id!==e.pointerId)return;const next=drag.start+Math.round((drag.x-e.clientX)/Math.max(28,stage.clientWidth/8));if((next%8+8)%8!==angle)showAngle(next);};
  stage.onlostpointercapture=stage.onpointercancel=stage.onpointerup=()=>{drag=null;};
  stage.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;e.preventDefault();showAngle(e.key==='Home'?0:angle+(e.key==='ArrowRight'?1:-1));};
  byId('prev').onclick=()=>showAngle(angle-1);byId('next').onclick=()=>showAngle(angle+1);
  function currentNote(){
    return lastPlay?.photo_look===current.id && lastPlay.noteLocale===campaignLocale ? lastPlay.note : null;
  }
  byId('card').onclick=async()=>{try{
    const im=new Image();im.src=frameFile(current,angle);const title=current.id,heading=tr('photo')+' · '+tr('views')[angle],rows=current.items.map(k=>itemName(data.products[k]));
    const note=currentNote();
    await im.decode();const c=document.createElement('canvas');c.width=780;c.height=note?.share_caption?1260:1200;const g=c.getContext('2d');
    g.fillStyle='#f3f2ed';g.fillRect(0,0,c.width,c.height);const scale=Math.min(780/im.width,930/im.height);
    g.drawImage(im,(780-im.width*scale)/2,0,im.width*scale,im.height*scale);g.fillStyle='#202420';g.font='bold 30px Arial';g.fillText('SHEIN STYLE   /   '+title.toUpperCase(),26,978);
    g.font='19px sans-serif';g.fillText(heading,26,1009);rows.forEach((s,i)=>g.fillText(s,26,1044+i*27,728));
    if(note?.share_caption)g.fillText(note.share_caption,26,1220,728);
    const a=document.createElement('a');a.download=title+'-'+angle*45+'.png';a.href=c.toDataURL('image/png');a.click();status(tr('savedCard'));
  }catch{status(tr('failed'));}};
  const canCampaign=!portable;
  let campaignState=null,api,uid,aid,modeKey,loadingDraw=false,campaignUI;
  const market=url.searchParams.get('market')||'US';
  function renderChance(){
    if(!canCampaign)return;
    byId('campaign').hidden=false;const pending=get(modeKey+'.pending');
    byId('draw').textContent=tr(campaignState?(pending?'recover':'draw'):'offline');
    byId('draw').disabled=loadingDraw||(campaignState&&!pending&&(campaignState.remaining_chances<1||campaignState.status!=='active'||campaignState.config.gameplay!=='style_slot'));
    if(campaignState){
      campaignUI.setUiLocale(campaignLocale);
      const cfg=campaignState.config;
      const copy=campaignUI.pickCampaignCopy(cfg,campaignLocale);
      byId('campaign-name').textContent=campaignUI.title(cfg,campaignLocale);
      byId('campaign-rules').textContent=campaignUI.rules(cfg,campaignLocale);
      if(!pending && copy?.cta)byId('draw').textContent=copy.cta;
    }
    byId('campaign-rules').hidden=!campaignState;
    byId('chance').textContent=campaignState?tr('left')+' '+campaignState.remaining_chances:'';
  }
  function applyPool(state){
    const pool=state.config?.gameplay_rules?.product_pool;
    if(poolVersion===state.config_version && poolVersion!==undefined)return;
    poolVersion=state.config_version;
    const allowed=pool?new Set(pool.photo):null;
    viewLooks=allowed?data.looks.filter(l=>l.items.every(k=>allowed.has(data.products[k].id))):data.looks;
    const covered=new Set(viewLooks.flatMap(l=>l.items));
    viewKeys=Object.keys(data.products).filter(k=>!allowed||covered.has(k));
    if(!viewLooks.length)throw Error(tr('failed'));
    if(byId('album').open)byId('album').close();
    if(!viewLooks.some(l=>l.id===current.id))current=viewLooks[0];
    if(!viewKeys.includes(held))held='';
    if(byId('detail').open&&!viewKeys.includes(activeItem))byId('detail').close();
    metrics?.context(state.activity_id,state.config_version,viewKeys.map(k=>data.products[k].id),viewLooks.map(l=>l.id));
    translate();byId('shuffle').disabled=false;
  }
  async function loadCampaign(){
    campaignUI=await import('./client.js');
    const {request,query}=campaignUI;campaignUI.setUiLocale(campaignLocale);const demo=url.searchParams.get('demo')==='1';
    if(demo){const {createPreviewService,markets}=await import('./store-demo.js?v=shein-style');const m=Object.hasOwn(markets,market)?market:'US';api=createPreviewService(m,data);}
    else {api=request;if(!metrics)metrics=(await import('./product-metrics.js')).createMetrics();}
    uid=get('style-slot.player.v1')||crypto.randomUUID();set('style-slot.player.v1',uid);aid=demo?'demo-'+market:(aid||url.searchParams.get('activity_id'));
    campaignState=await api(query('/api/game/state',{user_id:uid,activity_id:aid}));
    aid=campaignState.activity_id;applyPool(campaignState);
    if(!demo){
      updateStudioLink();
      if(!new URL(location.href).searchParams.has('activity_id')){
        const here=new URL(location.href);here.searchParams.set('activity_id',aid);history.replaceState(null,'',here);
      }
    }
    modeKey=scope+uid+'.'+aid;
    try{const cached=JSON.parse(get(modeKey+'.last')||'null');if(cached&&data.looks.some(l=>l.id===cached.photo_look))lastPlay=cached;}catch{/* Earlier previews may lack a result. */}
    renderChance();renderPlayTools();
  }
  function renderPlayTools(){
    byId('play-tools').hidden=!lastPlay;
    if(!lastPlay)return;
    byId('previous-play').textContent=tr('previous');
    byId('previous-play').hidden=current.id===lastPlay.photo_look;
    byId('note').textContent=tr('note');byId('share').textContent=tr('share');
    byId('note').hidden=byId('share').hidden=current.id!==lastPlay.photo_look;
  }
  byId('previous-play').onclick=()=>{if(busy)return;held='';display(data.looks.find(l=>l.id===lastPlay.photo_look));status(lastPlay.reward?campaignUI.rewardName(lastPlay.reward,campaignLocale):'');};
  byId('note').onclick=async()=>{
    const play=lastPlay, requestedLocale=campaignLocale;byId('note').disabled=true;
    try{
      const record=await api('/api/game/commentary',{user_id:uid,activity_id:aid,request_id:play.request_id,locale:campaignLocale});
      if(lastPlay?.play_id===play.play_id && campaignLocale===requestedLocale){
        lastPlay.note=record.commentary_data;lastPlay.noteLocale=requestedLocale;
        set(modeKey+'.last',JSON.stringify(lastPlay));
        if(current.id===play.photo_look)status(lastPlay.note?.commentary||current.items.map(k=>itemName(data.products[k])).join(' · '));
      }
    }catch(e){status(e.message);}finally{byId('note').disabled=false;}
  };
  byId('share').onclick=async()=>{
    const play=lastPlay;const caption=currentNote()?.share_caption||'SHEIN STYLE / '+current.title[lang]+' — '+current.items.map(k=>itemName(data.products[k])).join(' · ');
    byId('share').disabled=true;
    try{
      if(navigator.share)await navigator.share({text:caption});
      else await navigator.clipboard.writeText(caption);
      const result=await api('/api/game/share',{user_id:uid,activity_id:aid,play_id:play.play_id});
      campaignState={...campaignState,remaining_chances:result.remaining_chances};renderChance();status(tr('bonus')+' +'+result.granted);
    }catch(e){if(e.name!=='AbortError')status(e.message);}finally{byId('share').disabled=false;}
  };
  byId('draw').onclick=async()=>{
    if(loadingDraw||busy)return;loadingDraw=true;renderChance();
    try{
      if(!campaignState){await loadCampaign();return;}
      const id=get(modeKey+'.pending')||crypto.randomUUID();set(modeKey+'.pending',id);
      const result=await api('/api/game/spin',{request_id:id,user_id:uid,activity_id:aid,locale:campaignLocale,presentation:'ai-photo'});
      const look=data.looks.find(l=>l.id===result.photo_look);
      if(!look)throw Error(tr('failed'));
      lastPlay={request_id:id,play_id:result.play_id,photo_look:look.id,reward:result.reward,note:result.commentary_data,noteLocale:campaignLocale};set(modeKey+'.last',JSON.stringify(lastPlay));
      set(modeKey+'.pending','');
      if(!viewLooks.some(l=>l.id===look.id) && result.config_version!==poolVersion){try{await loadCampaign();}catch{/* The committed play remains available locally. */}}
      campaignState={...campaignState,remaining_chances:result.remaining_chances};held='';await animateLook(look);status(result.reward?tr('win')+' · '+campaignUI.rewardName(result.reward,campaignLocale):tr('miss'));
    }catch(e){if(e.status>=400&&e.status<500){set(modeKey+'.pending','');await loadCampaign().catch(()=>{});}status(e.message||tr('failed'));}
    finally{loadingDraw=false;renderChance();}
  };
  function updateStudioLink(){
    if(portable)return;
    const demo=url.searchParams.get('demo')==='1';
    byId('studio-entry').textContent=lang==='zh'?(demo?'本机模拟工作台':'运营工作台'):(demo?'Local practice studio':'Campaign studio');
    const entry=new URL(demo?'./demo.html#studio':'./studio.html',url);
    const activity=aid||url.searchParams.get('activity_id');
    if(demo)entry.searchParams.set('market',market);
    if(!demo && activity)entry.searchParams.set('activity_id',activity);
    byId('studio-entry').href=entry.href;
    byId('studio-footer').hidden=false;
  }
  function translate(){
    updateStudioLink();
    document.documentElement.lang=lang==='zh'?'zh-CN':'en';document.querySelectorAll('[data-i]').forEach(el=>el.textContent=tr(el.dataset.i));
    byId('lang').textContent=lang==='zh'?'EN':'中文';
    byId('intro').textContent=viewKeys.length+' '+tr('intro')+'  /  '+viewLooks.length+' '+tr('sets');
    byId('crops').replaceChildren(...Object.keys(crops).map(k=>{const b=button(tr(k),()=>setCrop(k));b.dataset.crop=k;return b;}));
    byId('angles').replaceChildren(...tr('views').map((s,i)=>{const b=button(i*45+'°',()=>showAngle(i));b.title=s;b.setAttribute('aria-label',s);return b;}));
    display(current,angle);renderCatalog();renderChance();
  }
  byId('lang').onclick=()=>{lang=lang==='zh'?'en':'zh';campaignLocale=lang;
    if(!portable){const here=new URL(location.href);here.searchParams.set('lang',lang);history.replaceState(null,'',here);}
    set(scope+'language',lang);translate();};
  if(!canCampaign||url.searchParams.get('demo')==='1'){translate();byId('shuffle').disabled=false;}
  if(canCampaign){
    loadCampaign().catch(e=>{renderChance();status(e.message||tr('failed'));});
    const refresh=async()=>{
      if(!campaignState||document.hidden||loadingDraw||busy)return;
      const previous=campaignState;
      try{
        const params=new URLSearchParams({user_id:uid,activity_id:aid});
        const next=await api('/api/game/state?'+params);
        if(previous===campaignState&&!loadingDraw&&!busy){campaignState=next;applyPool(next);renderChance();}
      }catch{/* Keep the last known activity available for retry. */}
    };
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    setInterval(refresh,30000);
  }
})().catch(e=>{document.getElementById('status').textContent='试衣间载入失败，请重新打开页面。 '+e.message;});
