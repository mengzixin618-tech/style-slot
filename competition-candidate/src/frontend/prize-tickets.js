import {dictKey,formatCurrency,isRtl,playerLanguage} from './i18n.js';

const names = {
  en: ['Product offer', 'Gold coupon', 'Silver coupon', 'Free shipping', 'Platform points'],
  zh: ['主件优惠购', '金券', '银券', '标准配送免邮券', '平台积分'],
  fr: ['Offre sur la pièce principale', 'Coupon or', 'Coupon argent', 'Livraison offerte', 'Points'],
  ja: ['メインアイテム特典', 'ゴールドクーポン', 'シルバークーポン', '通常配送無料', 'ポイント'],
  es: ['Oferta de prenda principal', 'Cupón de oro', 'Cupón de plata', 'Envío gratis', 'Puntos'],
  ar: ['عرض القطعة الرئيسية', 'القسيمة الذهبية', 'القسيمة الفضية', 'شحن مجاني', 'نقاط'],
};
const ids = ['T1_PRODUCT','T2_GOLD','T3_SILVER','T4_FREESHIP','T5_POINTS'];

export function prepareIssuedTicket(content,award,locale,item){
  const figure=content.querySelector('.reward-ticket');
  if(!figure){
    const row=content.querySelector('.coupon-row');
    if(!row)return;
    const slip=document.createElement('div');
    slip.className='reward-ticket issued-credit';
    slip.setAttribute('aria-hidden','true');
    const brand=document.createElement('small'), value=document.createElement('strong');
    brand.textContent='SHEEN STYLE';
    value.textContent=(row.querySelector('.coupon-value')||row.querySelector('.coupon-title')).textContent;
    slip.append(brand,value);
    row.prepend(slip);
    return;
  }
  if(award.prize_id==='T1_PRODUCT'&&item){
    figure.classList.remove('local-price');
    figure.classList.add('issued-product');
    const image=document.createElement('img');
    image.src=item.src;
    image.alt='';
    const caption=document.createElement('strong');
    caption.textContent=item.name;
    const price=document.createElement('b');
    price.textContent=formatCurrency(award.reward.value,award.reward.currency,locale);
    figure.replaceChildren(image,caption,price);
  }
}

// Only the seal travels from the tag. Award data stays in the receipt until it opens.
export function createPrizeSeal(id){
  const rank=ids.indexOf(id)+1;
  const seal=document.createElement('div');
  seal.className='reward-ticket prize-seal ticket-'+rank;
  seal.setAttribute('aria-hidden','true');
  for(let side=0;side<(rank===1?2:1);side++){
    const plate=document.createElement('div');
    plate.className='printing-plate';
    const die=document.createElement('i');
    die.textContent=['✦','I','II','III','IV','V'][rank];
    plate.append(die);
    seal.append(plate);
  }
  return seal;
}

export function launchPrize(card,ticket,id){
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  if(!ticket||motion.matches)return;
  const stage=card.closest('#pack-view'), bounds=stage.getBoundingClientRect(), tag=card.getBoundingClientRect();
  const x=tag.left+tag.width/2-bounds.left, y=tag.top+tag.height*.49-bounds.top;
  const targetX=bounds.width*.50,targetY=bounds.height*.36, direction=x<targetX?1:-1;
  const fx=document.createElement('div');
  fx.className='prize-emission';
  fx.dataset.prize=id||'';
  fx.setAttribute('aria-hidden','true');
  const light=document.createElement('div');
  light.className='prize-light';
  Object.assign(light.style,{left:x+'px',top:y+'px',height:tag.height+'px'});
  for(const angle of [12,52,96,138,183,219,264,319]){
    const ray=document.createElement('i');
    ray.style.setProperty('--ray',angle+'deg');
    light.append(ray);
  }
  for(let i=0;i<22;i++){
    const mote=document.createElement('b'), angle=i*2.39996;
    const reach=tag.height*(.28+(i%5)*.13);
    mote.style.setProperty('--dx',Math.cos(angle)*reach+'px');
    mote.style.setProperty('--dy',Math.sin(angle)*reach+'px');
    mote.style.setProperty('--lag',(i%4)*31+'ms');
    light.append(mote);
  }
  ticket.classList.add('launched-ticket');
  Object.assign(ticket.style,{left:targetX+'px',top:targetY+'px'});
  fx.append(light,ticket);stage.append(fx);
  const dx=x-targetX,dy=y-targetY;
  const pose=(x,y,tilt,turn,scale)=>'translate(-50%,-50%) translate('+x+'px,'+y+'px) perspective(650px) rotate('+tilt+'deg) rotateY('+turn+'deg) scale('+scale+')';
  const travel=ticket.animate([
    {transform:pose(dx,dy,-12*direction,-82*direction,.16),opacity:0,offset:0},
    {transform:pose(dx,dy,-12*direction,-82*direction,.16),opacity:0,offset:.13,easing:'ease-in'},
    {transform:pose(dx*.80,dy*.40,-24*direction,-44*direction,.60),opacity:1,offset:.36,easing:'cubic-bezier(.18,.55,.36,1)'},
    {transform:pose(dx*.16,-bounds.height*.093,8*direction,12*direction,1.1),opacity:1,offset:.66,easing:'ease-in-out'},
    {transform:pose(0,0,0,0,1),opacity:1,offset:.93},
    {transform:pose(0,0,0,0,1),opacity:1},
  ],{duration:1160,fill:'both'});
  function remove(){
    motion.removeEventListener('change',remove);
    window.removeEventListener('resize',remove);
    travel.cancel();fx.remove();
  }
  motion.addEventListener('change',remove,{once:true});
  window.addEventListener('resize',remove,{once:true});
  return {ready:travel.finished.catch(()=>{}),rect:()=>fx.isConnected?ticket.getBoundingClientRect():null,remove};
}

export function revealPrize(dialog,award,origin,stamp){
  const figure=dialog.querySelector('.reward-ticket');
  const rank=ids.indexOf(award.prize_id)+1;
  if(!figure||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  dialog.dataset.engraving=String(rank);
  const rect=figure.getBoundingClientRect();
  const sheet=createPrizeSeal(award.prize_id);
  sheet.classList.add('printing-sheet');
  const plates=[...sheet.children];
  Object.assign(sheet.style,{left:rect.x+'px',top:rect.y+'px',width:rect.width+'px',height:rect.height+'px'});
  dialog.append(sheet);
  sheet.setAttribute('popover','manual');
  sheet.showPopover?.();
  const shine=document.createElement('div');
  shine.className='printing-glint';
  sheet.append(shine);
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const duration=[780,1240,1080,870,680,610][rank];
  const x=origin?Math.min(innerWidth,Math.max(0,origin.left+origin.width/2))-rect.x-rect.width/2:0;
  const y=origin?Math.min(innerHeight,Math.max(0,origin.top+origin.height/2))-rect.y-rect.height/2:35;
  const tracks=[];
  const move=(node,frames,timing)=>tracks.push(node.animate(frames,{fill:'both',...timing}));
  move(sheet,[
    {transform:'translate('+x+'px,'+y+'px) scale('+(origin?origin.width/rect.width:.85)+')',opacity:1},
    {transform:'translate(0,-3px) rotate(1deg) scale(1.02)',opacity:1,offset:.82},
    {transform:'none',opacity:1},
  ],{duration:duration*.48,easing:'cubic-bezier(.18,.75,.22,1)'});
  plates.forEach((plate,i)=>{
    if(rank===1){
      move(plate,[{transform:'none'},{transform:'perspective(500px) rotateY('+(i?86:-86)+'deg)',opacity:0}],
        {delay:duration*.48,duration:duration*.48,easing:'cubic-bezier(.55,.02,.19,1)'});
    }else{
      move(plate,[{clipPath:'polygon(-60% 0,100% 0,100% 100%,-95% 100%)'},
        {clipPath:'polygon(141% 0,142% 0,142% 100%,106% 100%)'}],
        {delay:duration*.48,duration:duration*.51,easing:'ease-in-out'});
    }
  });
  move(shine,[{transform:'translateX(-100%)',opacity:0},{opacity:.92,offset:.36},
    {transform:'translateX(100%)',opacity:0}],{delay:duration*.47,duration:duration*.53,easing:'ease-in-out'});
  // The fixed receipt appears under the fully opaque die only after it has landed.
  const openAt=duration*.48;
  const beat=setTimeout(()=>{
    if(dialog.open){dialog.dataset.unsealing='true';stamp(rank);}
  },openAt);
  const finish=()=>{
    clearTimeout(beat);
    dialog.removeEventListener('close',finish);
    window.removeEventListener('resize',finish);
    tracks.forEach(track=>track.cancel());
    sheet.remove();
    delete dialog.dataset.unsealing;
    motion.removeEventListener('change',finish);
    delete dialog.dataset.engraving;
  };
  motion.addEventListener('change',finish,{once:true});
  dialog.addEventListener('close',finish,{once:true});
  window.addEventListener('resize',finish,{once:true});
  Promise.all(tracks.map(track=>track.finished)).then(finish,()=>{});
}
const art = ['product-offer.jpg','gold-blank.webp','silver-blank.webp'];
const tierNameKeys=['productName','gold','silver','shipping','pointsName'];
const extraCouponNames = {
  'zh-hant':['金券','銀券'], de:['Gold-Gutschein','Silber-Gutschein'], it:['Buono oro','Buono argento'],
  nl:['Gouden bon','Zilveren bon'], pl:['Złoty kupon','Srebrny kupon'], sv:['Guldkupong','Silverkupong'],
  ko:['골드 쿠폰','실버 쿠폰'], th:['คูปองทอง','คูปองเงิน'], id:['Kupon emas','Kupon perak'],
  ms:['Kupon emas','Kupon perak'], vi:['Phiếu vàng','Phiếu bạc'], pt:['Cupom ouro','Cupom prata'],
  he:['קופון זהב','קופון כסף'],
};
const minimumSpend={en:'Min. {min}',zh:'满 {min} 可用',ja:'{min}以上で利用可',fr:'Dès {min}',es:'Desde {min}',ar:'بحد أدنى {min}'};
export function ticket(tier, locale, illustrated=true) {
  const rank=ids.indexOf(tier.prize_id);
  if(rank<0)return null;
  const lang=locale.toLowerCase().split('-')[0];
  const reward=tier.reward;
  const local=playerLanguage(locale)?.rewards;
  const name=local?.[tierNameKeys[rank]] || extraCouponNames[dictKey(locale)]?.[rank-1] || (names[lang]||names.en)[rank];
  if(!illustrated)return {name};
  const figure=document.createElement('div');
  figure.className='reward-ticket ticket-'+(rank+1);
  figure.lang=locale;
  const label=(cls,text)=>{
    const node=document.createElement('span');node.className=cls;node.textContent=text;figure.append(node);
    node.dir=isRtl(locale)?'rtl':'ltr';
  };
  if(rank<3){
    const img=document.createElement('img');
    img.src='./assets/prizes/'+art[rank];img.alt='';img.draggable=false;
    figure.append(img);
  }
  if(rank===0){
    figure.classList.add('local-price');
    label('ticket-head', name);
    label('ticket-amount',Number.isFinite(reward.value)?formatCurrency(reward.value,reward.currency,locale):'—');
  }else if(rank===1||rank===2){
    const money=value=>Number.isFinite(value)&&reward.currency?formatCurrency(value,reward.currency,locale):'—';
    label('ticket-name',name);
    label('ticket-amount',money(reward.value));
    if(Number.isFinite(reward.min_spend)&&reward.min_spend>0){
      label('ticket-minimum',(local?.minimum||minimumSpend[lang]||minimumSpend.en).replace('{min}',money(reward.min_spend)));
    }
  }else if(rank>=3){
    label('ticket-head',name);
    label('ticket-amount',rank===3?(local?.free||{zh:'免邮',fr:'Offerte',ja:'送料無料',es:'Gratis',ar:'مجاني'}[lang]||'Free'):String(reward.value));
  }
  figure.setAttribute('aria-hidden','true');
  return {figure,name};
}

const localizedUsage={
    fr:{coupon:'Un seul bon par commande sur ce site, à usage unique et non cumulable.',free_shipping:'Une livraison standard sur ce site sous 7 jours. Hors express et taxes.',points:'Points de démonstration valables 30 jours, sans valeur monétaire.',product:'Un achat simulé du haut ou de la robe de ce pack.'},
    es:{coupon:'Un cupón por pedido en este sitio. De un solo uso y no acumulable.',free_shipping:'Un envío estándar en este sitio durante 7 días. Excluye envío urgente e impuestos.',points:'Puntos de prueba válidos durante 30 días, sin valor monetario.',product:'Una compra simulada de la prenda superior o el vestido de este paquete.'},
    ja:{coupon:'当サイトで1注文につき1枚、1回限り。他のクーポンとの併用はできません。',free_shipping:'当サイトの通常配送1回分。受け取りから7日間有効。速達料金・税金は対象外です。',points:'このイベントで使える模擬ポイントです。30日間有効で、換金はできません。',product:'このパックのトップスまたはワンピースを1回だけ模擬購入できます。'},
    ar:{coupon:'قسيمة واحدة لكل طلب على هذا الموقع، تستخدم مرة واحدة ولا تجمع مع قسائم أخرى.',free_shipping:'شحنة عادية واحدة على هذا الموقع خلال 7 أيام. لا تشمل الشحن السريع أو الضرائب.',points:'نقاط تجريبية صالحة لمدة 30 يومًا ولا تستبدل بنقود.',product:'شراء تجريبي واحد للقطعة العلوية أو الفستان من هذه الحزمة.'},
};
export function usageText(kind,locale){
  const usageKey={coupon:'couponUse',free_shipping:'shippingUse',points:'pointsUse',product:'productUse'}[kind];
  const local=playerLanguage(locale)?.rewards?.[usageKey];
  if(local)return local;
  const translated=localizedUsage[locale.toLowerCase().split('-')[0]]?.[kind];
  if(translated)return translated;
  const zh=locale.toLowerCase().startsWith('zh');
  const terms={
    coupon:zh?'本站单笔限用一张，仅可使用一次，不与其他优惠券叠加。':'One use on this site. One coupon per order. Cannot be combined with other coupons.',
    free_shipping:zh?'本站一次标准配送，领取后 7 天有效。加急配送和税费另计。':'One standard delivery on this site within 7 days. Express shipping and taxes excluded.',
    points:zh?'积分保留 30 天，仅供本活动模拟使用，不可提现。':'Demo points valid for 30 days. No cash value.',
    product:zh?'仅限本包上衣或连衣裙，可模拟兑换一次。':'One simulated purchase of the top or dress in this pack.',
  };
  return terms[kind];
}
