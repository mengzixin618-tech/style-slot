import {ticket,usageText} from './prize-tickets.js';
export {ticket};
export {createPrizeSeal,prepareIssuedTicket,launchPrize,revealPrize} from './prize-tickets.js';
import {element,pickCampaignCopy,rewardName,title,rules} from './client.js';
import {formatCurrency,formatDateTime,formatRewardTitle,isRtl,pickLocalized,playerLanguage,t} from './i18n.js';

const labels={
  zh:['抽奖奖品','模拟权益','领取后 {n} 小时有效','当地截止 {at}','有效期待确认','适用全场','适用指定商品','已发完','券已过期','暂不可获得','距开始','距抽奖结束','活动已结束','已领优惠券','距失效','本轮未中奖','活动尚未开始','本轮权益','{n} 小时 {m} 分 {s} 秒','暂无可发奖品','活动预告','打开穿搭袋','连接活动'],
  en:['Prizes in this draw','Simulated reward','Valid for {n} hours after claim','Local expiry: {at}','Validity to be confirmed','All eligible items','Selected items','Out of stock','Expired','Unavailable','Starts in','Draw closes in','Draw closed','Your coupons','Expires in','No prize this time','Draw has not started','Reward earned','{n}h {m}m {s}s','No prizes available to issue','Draw preview','Open the outfit bag','Connect to the draw'],
  fr:['Bons à gagner','Bon de démonstration','Valable {n} h après obtention','Expire le {at} (heure locale)','Validité à confirmer','Sur tous les articles éligibles','Sur une sélection d’articles','Stock épuisé','Bon expiré','Indisponible','Début dans','Fin du tirage dans','Tirage terminé','Vos bons obtenus','Expire dans','Aucun bon gagné cette fois','Le tirage n’a pas encore commencé','Bon obtenu','{n} h {m} min {s} s','Il ne reste aucun bon à attribuer','Aperçu du tirage','Ouvrir le sac de tenues','Se connecter au tirage'],
  es:['Cupones del sorteo','Cupón de demostración','Válido durante {n} h después de recibirlo','Vence el {at} (hora local)','Validez pendiente','En todos los artículos elegibles','En artículos seleccionados','Agotado','Cupón vencido','No disponible','Comienza en','El sorteo termina en','Sorteo terminado','Tus cupones','Vence en','Esta vez no ganaste un cupón','El sorteo aún no comienza','Cupón ganado','{n} h {m} min {s} s','No quedan cupones para entregar','Vista previa del sorteo','Abrir la bolsa de looks','Conectar al sorteo'],
  ja:['抽選でもらえる特典','デモ特典','獲得後 {n} 時間有効','現地時間 {at} まで有効','有効期限未定','対象商品すべて','一部の対象商品のみ','在庫終了','期限切れ','対象外','開始まで','抽選終了まで','抽選終了','獲得したクーポン','有効期限まで','今回はクーポンが当たりませんでした','抽選はまだ始まっていません','獲得した特典','{n}時間 {m}分 {s}秒','配布できる特典はありません','抽選プレビュー','コーデバッグを開ける','抽選に接続'],
  ar:['القسائم المتاحة في السحب','مكافأة تجريبية','صالحة لمدة {n} ساعة بعد الاستلام','تنتهي في {at} بالتوقيت المحلي','الصلاحية قيد التأكيد','على جميع المنتجات المؤهلة','على منتجات محددة','نفدت الكمية','انتهت الصلاحية','غير متاحة','يبدأ خلال','ينتهي السحب خلال','انتهى السحب','قسائمك','تنتهي خلال','لم تفز بقسيمة هذه المرة','لم يبدأ السحب بعد','المكافأة المكتسبة','{n} ساعة {m} دقيقة {s} ثانية','لا توجد مكافآت متاحة للتوزيع','معاينة السحب','افتح حقيبة الأزياء','اتصل بالسحب'],
};
const keys=['offers','simulated','hours','fixed','unknown','all','selected','exhausted','expired','unavailable',
  'opens','closes','ended','awards','expires','miss','notStarted','won','duration','empty','preview','bag','connect'];
const pending={
  zh:['活动排期待确认','券金额或门槛待确认'],
  en:['Activity dates to be confirmed','Coupon amount or minimum to be confirmed'],
  fr:['Dates du tirage à confirmer','Montant ou minimum du bon à confirmer'],
  es:['Fechas del sorteo por confirmar','Importe o mínimo por confirmar'],
  ja:['抽選日程は確認待ち','金額または最低購入額は確認待ち'],
  ar:['موعد السحب قيد التأكيد','قيمة القسيمة أو الحد الأدنى قيد التأكيد'],
};
export function campaignText(locale,key,values={}){
  const local=playerLanguage(locale)?.rewards?.[key];
  if(local)return local.replace(/\{(\w+)\}/g,(_,name)=>values[name]??'');
  const likely=locale?.toLowerCase().split('-')[0];
  if(key==='pendingWindow'||key==='pendingValue')return (pending[likely]||pending.en)[key==='pendingWindow'?0:1];
  const index=keys.indexOf(key);
  return ((labels[likely]||labels.en)[index]||key).replace(/\{(\w+)\}/g,(_,name)=>values[name]??'');
}
const number=(value,locale)=>new Intl.NumberFormat(locale).format(value);
function money(value,currency,locale){
  const formatted=formatCurrency(value,currency,locale);
  return '\u2068'+formatted+'\u2069';
}
function duration(ms,locale){
  const seconds=Math.max(0,Math.ceil(ms/1000));
  return campaignText(locale,'duration',{n:number(Math.floor(seconds/3600),locale),
    m:number(Math.floor(seconds/60)%60,locale),s:number(seconds%60,locale)});
}

export function missMessage(cfg,locale){
  const fallback=cfg?.default_locale;
  return (cfg && pickCampaignCopy(cfg,locale)?.miss) ||
    pickLocalized(cfg?.no_prize?.i18n,locale,fallback)?.text ||
    t(locale,'awardMiss');
}

export function drawStatus(cfg,now){
  return now<Date.parse(cfg.time_window.start)?'not_started':now>=Date.parse(cfg.time_window.end)?'ended':'active';
}

function displayDate(at,zone,locale){
  // A draft datetime-local value already expresses the time on the target market's clock.
  return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(at)
    ? formatDateTime(at,zone,locale)
    : formatDateTime(at+'Z','UTC',locale);
}

// Draft forms can contain a market-local wall time. Published expiries carry an offset.
export function expiryInstant(at,zone){
  if(!at)return NaN;
  if(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(at))return Date.parse(at);
  const wall=Date.parse(at+'Z');
  if(!Number.isFinite(wall)||!zone)return NaN;
  let clock;
  try{
    clock=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  }catch{return NaN;}
  let epoch=wall;
  for(let i=0;i<3;i++){
    const p=Object.fromEntries(clock.formatToParts(epoch).map(part=>[part.type,part.value]));
    const delta=wall-Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second,new Date(epoch).getUTCMilliseconds());
    if(!delta)return epoch;
    epoch+=delta;
  }
  return NaN;
}

function timeLine(prefix,at){
  const timestamp=Date.parse(at);
  if(!Number.isFinite(timestamp))return null;
  const line=element('p');
  line.dataset.countdown=String(timestamp);
  line.dataset.timerLabel=prefix;
  return line;
}

export function updateCountdowns(container,locale,now){
  for(const node of container.querySelectorAll('[data-countdown]')){
    const ms=Number(node.dataset.countdown)-now;
    const expired=ms<=0&&node.dataset.timerLabel==='expires';
    node.textContent=expired?campaignText(locale,'expired'):
      campaignText(locale,node.dataset.timerLabel)+' '+duration(ms,locale);
    if(expired){
      const award=node.closest('.coupon-row[data-issued]');
      if(award)award.dataset.availability='expired';
    }
  }
}

export function tierAvailability(tier,now,preview){
  const validity=tier.terms?.validity;
  if(!preview&&validity?.mode==='fixed'&&Date.parse(validity.at)<=now)return 'expired';
  if(tier.availability)return tier.availability;
  if((tier.stock_remaining??tier.stock_total)===0)return 'exhausted';
  return tier.probability===0?'unavailable':'available';
}

function couponRow(tier,cfg,locale,{preview=false,award=false,illustrated=true}={}){
  const {reward,terms}=tier;
  const row=element('article',undefined,'coupon-row');
  if(tier.prize_id!=null)row.dataset.prize=tier.prize_id;
  if(award)row.dataset.issued='';
  row.dataset.availability=tier.availability||'available';
  const isCoupon=reward.type==='coupon';
  const valueReady=isCoupon?(Number.isFinite(reward.value)&&(!preview||!terms||Number.isFinite(reward.min_spend)))
    :reward.type!=='product'||Number.isFinite(reward.value);
  const formatted=valueReady?rewardName(reward,locale):campaignText(locale,'pendingValue');
  const custom=formatRewardTitle(pickLocalized(tier.i18n,locale,cfg.default_locale)?.name||terms?.name,reward,locale);
  const art=(cfg.gameplay_rules?.prize_system==='v1.1'||terms?.pack_reward)?ticket(tier,locale,illustrated):null;
  if(art?.figure)row.append(art.figure);
  const heading=element('strong',custom||art?.name||formatted,'coupon-title');
  heading.dir='auto';
  row.append(heading);
  if(art){
    row.append(element('p',formatted,'coupon-value'),element('p',usageText(reward.type,locale)));
    if(terms?.product_name)row.append(element('p',terms.product_name));
    if(!award && !terms?.simulated)row.append(element('small',campaignText(locale,'simulated'),'coupon-demo'));
    if(award && !isCoupon && terms?.expires_at){
      row.append(element('p',campaignText(locale,'fixed',{at:displayDate(terms.expires_at,cfg.time_window.timezone,locale)})));
      const clock=timeLine('expires',terms.expires_at);if(clock)row.append(clock);
    }
  }
  if(!art&&custom&&isCoupon&&custom!==formatted)row.append(element('p',formatted,'coupon-value'));
  if(terms?.simulated||tier.simulated)row.append(element('small',campaignText(locale,'simulated'),'coupon-demo'));
  if(isCoupon){
    if(terms?.scope)row.append(element('p',campaignText(locale,terms.scope)));
    const rule=terms?.validity;
    if(award&&terms?.expires_at){
      row.append(element('p',campaignText(locale,'fixed',{at:displayDate(terms.expires_at,cfg.time_window.timezone,locale)})));
      const clock=timeLine('expires',terms.expires_at);
      if(clock)row.append(clock);
    }else if(rule?.mode==='hours'&&Number.isFinite(rule.hours)){
      row.append(element('p',campaignText(locale,'hours',{n:number(rule.hours,locale)})));
    }else if(rule?.mode==='fixed'&&rule.at){
      row.append(element('p',campaignText(locale,'fixed',{at:displayDate(rule.at,cfg.time_window.timezone,locale)})));
      if(!preview&&tier.availability!=='expired'){
        const clock=timeLine('expires',rule.at);
        if(clock)row.append(clock);
      }
    }else if(art)row.append(element('p',campaignText(locale,'hours',{n:168})));
    else if(terms?.simulated!==true&&!tier.simulated)row.append(element('p',campaignText(locale,'unknown')));
  }
  if(!award){
    const metrics=[];
    if(cfg.compliance?.show_probabilities!==false&&Number.isFinite(tier.probability)){
      const chance=new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:4}).format(tier.probability);
      metrics.push('\u2068'+chance+'\u2069');
    }
    if(Number.isFinite(tier.stock_total)){
      const total=number(tier.stock_total,locale);
      metrics.push(Number.isFinite(tier.stock_remaining)
        ?t(locale,'stockLeft',{left:number(tier.stock_remaining,locale),total})
        :t(locale,'stockTotal',{total}));
    }
    if(metrics.length)row.append(element('small',metrics.join(' · '),'coupon-stock'));
    if(tier.availability!=='available')row.append(element('small',campaignText(locale,tier.availability),'coupon-status'));
  }
  return row;
}

export function paintOffers(container,cfg,tiers,locale,now,{preview=false,header=false,demo=false,illustrated=true,showRules=true,onPreviewAward}={}){
  container.dir=isRtl(locale)?'rtl':'ltr';
  container.lang=locale;
  container.classList.add('campaign-offers');
  const window=cfg.time_window;
  const group=element('div',undefined,'coupon-grid');
  const copy=pickCampaignCopy(cfg,locale);
  if(header)container.replaceChildren(element('h3',title(cfg,locale)),element('p',copy?.subtitle||t(locale,'defaultSubtitle')));
  else container.replaceChildren();
  if(!demo){
    const dateLabel=window.start&&window.end?t(locale,'windowRange',{start:displayDate(window.start,window.timezone,locale),
      end:displayDate(window.end,window.timezone,locale),tz:'\u2068'+window.timezone+'\u2069'}):campaignText(locale,'pendingWindow');
    container.append(element('p',dateLabel,'campaign-window'));
  }
  if(!demo&&!preview){
    const state=drawStatus(cfg,now);
    if(state==='ended')container.append(element('p',campaignText(locale,'ended'),'campaign-countdown'));
    else{
      const opening=state==='not_started';
      const clock=timeLine(opening?'opens':'closes',opening?window.start:window.end);
      if(clock){clock.className='campaign-countdown';container.append(clock);}
    }
  }
  container.append(element('h4',campaignText(locale,'offers')),group);
  let hasAvailable=false;
  for(const tier of tiers.filter(tier=>tier.reward)){
    const disabled=cfg.gameplay_rules?.prize_system==='v1.1'&&cfg.gameplay_rules.disabled_prizes?.includes(tier.prize_id);
    const availability=disabled?'unavailable':tierAvailability(tier,now,preview);
    hasAvailable ||= availability==='available';
    const row=couponRow({...tier,probability:disabled?0:tier.probability,availability},cfg,locale,{preview,illustrated});
    if(preview&&onPreviewAward){
      const view=element('button',campaignText(locale,'preview'));view.type='button';
      view.setAttribute('aria-haspopup','dialog');view.onclick=event=>onPreviewAward(tier,event.currentTarget);row.append(view);
    }
    group.append(row);
  }
  if(!preview&&!hasAvailable)container.append(element('p',campaignText(locale,'empty'),'coupon-empty'));
  if(copy?.rules)container.append(element('p',copy.rules,'coupon-rules'));
  if(header&&showRules)container.append(element('p',rules(cfg,locale,{practice:demo}),'coupon-rules'));
  updateCountdowns(container,locale,now);
}

export function paintAward(container,award,locale,now,{heading=true,defaultLocale,preview=false}={}){
  container.replaceChildren();
  container.dir=isRtl(locale)?'rtl':'ltr';
  container.lang=locale;
  if(!award){
    container.append(element('p',missMessage(null,locale)));
    return;
  }
  if(heading)container.append(element('h4',campaignText(locale,'won')));
  const cfg={default_locale:defaultLocale,time_window:{timezone:award.timezone}};
  const row=couponRow({reward:award.reward,prize_id:award.prize_id,terms:award,i18n:award.i18n},cfg,locale,{award:true,preview});
  container.append(row);
  updateCountdowns(container,locale,now);
}

export function candidateLine(row,locale){
  return money(row.value,row.currency,locale)+' · '+money(row.min_spend,row.currency,locale)+' · '+campaignText(locale,'hours',{n:row.hours});
}
