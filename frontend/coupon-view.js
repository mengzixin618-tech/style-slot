import {element,rewardName,title,rules} from './client.js';
import {formatCurrency,formatDateTime,isRtl,pickLocalized,t} from './i18n.js';

const labels={
  zh:['抽奖前可见的权益','模拟权益','领取后 {n} 小时有效','当地截止 {at}','有效期待确认','适用全场','适用指定商品','已发完','券已过期','暂不可获得','距开始','距抽奖结束','活动已结束','已领优惠券','距失效','本轮未抽中优惠券','活动尚未开始','本轮权益','{n} 小时 {m} 分 {s} 秒','没有剩余可发权益','活动预告','打开穿搭袋','连接活动'],
  en:['Rewards in this draw','Simulated reward','Valid for {n} hours after claim','Local expiry: {at}','Validity to be confirmed','All eligible items','Selected items','Out of stock','Expired','Unavailable','Starts in','Draw closes in','Draw closed','Your coupons','Expires in','No coupon this time','Draw has not started','Reward earned','{n}h {m}m {s}s','There are no rewards left to issue','Draw preview','Open the outfit bag','Connect to the draw'],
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

export function drawStatus(cfg,now){
  return now<Date.parse(cfg.time_window.start)?'not_started':now>=Date.parse(cfg.time_window.end)?'ended':'active';
}

function timeLine(locale,prefix,at){
  const line=element('p');
  line.dataset.countdown=String(Date.parse(at));
  line.dataset.timerLabel=prefix;
  return line;
}

export function updateCountdowns(container,locale,now){
  for(const node of container.querySelectorAll('[data-countdown]')){
    const ms=Number(node.dataset.countdown)-now;
    node.textContent=ms<=0 && node.dataset.timerLabel==='expires'?campaignText(locale,'expired'):
      campaignText(locale,node.dataset.timerLabel)+' '+duration(ms,locale);
  }
}

function couponRow(tier,cfg,locale,now,award=false){
  const {reward,terms}=tier;
  const row=element('article',undefined,'coupon-row');
  row.dataset.prize=tier.prize_id;
  const valueReady=reward.type!=='coupon'||(Number.isFinite(reward.value)&&(!terms||Number.isFinite(reward.min_spend)));
  const formatted=valueReady?rewardName(reward,locale,tier.i18n):campaignText(locale,'pendingValue');
  const custom=pickLocalized(tier.i18n,locale,cfg.default_locale)?.name||terms?.name;
  const heading=element('strong',custom||formatted);
  row.append(heading);
  if(custom && reward.type==='coupon' && valueReady)row.append(element('p',rewardName(reward,locale)));
  if(terms?.simulated||tier.simulated)row.append(element('small',campaignText(locale,'simulated'),'coupon-demo'));
  if(terms){
    if(terms.scope)row.append(element('p',campaignText(locale,terms.scope)));
    const rule=terms.validity;
    if(rule?.mode==='hours'&&Number.isFinite(rule.hours)){
      row.append(element('p',campaignText(locale,'hours',{n:number(rule.hours,locale)})));
    }else if(rule?.at){
      row.append(element('p',campaignText(locale,'fixed',{at:formatDateTime(rule.at,cfg.time_window.timezone,locale)})));
      if(!award)row.append(timeLine(locale,'expires',rule.at));
    }else row.append(element('p',campaignText(locale,'unknown')));
  }else if(reward.type==='coupon'&&!tier.simulated){
    row.append(element('p',campaignText(locale,'unknown')));
  }
  if(!award){
    const available=tier.availability || (tier.stock_remaining===0?'exhausted':'available');
    if(available!=='available')row.append(element('small',campaignText(locale,available),'coupon-status'));
    const stock=tier.stock_remaining??tier.stock_total;
    if(Number.isFinite(tier.probability)&&Number.isFinite(stock)){
      const chance=new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:4}).format(tier.probability);
      row.append(element('small','\u2068'+chance+'\u2069 · '+t(locale,'stockLeft',{left:number(stock,locale),total:number(tier.stock_total,locale)}),'coupon-stock'));
    }
  }
  return row;
}

export function paintOffers(container,cfg,tiers,locale,now,{preview=false,header=false,demo=false}={}){
  container.dir=isRtl(locale)?'rtl':'ltr';
  container.lang=locale;
  container.classList.add('campaign-offers');
  const state=drawStatus(cfg,now);
  const window=cfg.time_window;
  const dateLabel=window.start&&window.end?t(locale,'windowRange',{start:formatDateTime(window.start,window.timezone,locale),
    end:formatDateTime(window.end,window.timezone,locale),tz:'\u2068'+window.timezone+'\u2069'}):campaignText(locale,'pendingWindow');
  const group=element('div',undefined,'coupon-grid');
  if(header)container.replaceChildren(element('h3',title(cfg,locale)),element('p',pickLocalized(cfg.copy,locale,cfg.default_locale)?.subtitle||t(locale,'defaultSubtitle')));
  else container.replaceChildren();
  if(!demo)container.append(element('p',dateLabel,'campaign-window'));
  if(!demo&&state==='ended')container.append(element('p',campaignText(locale,'ended'),'campaign-countdown'));
  else if(!demo&&Number.isFinite(Date.parse(window[state==='not_started'?'start':'end']))){
    const clock=timeLine(locale,state==='not_started'?'opens':'closes',window[state==='not_started'?'start':'end']);
    clock.className='campaign-countdown';container.append(clock);
  }
  container.append(element('h4',campaignText(locale,'offers')),group);
  for(const tier of tiers){
    if(!tier.reward)continue;
    const row={...tier};
    if(row.terms?.validity?.mode==='fixed'&&Date.parse(row.terms.validity.at)<=now)row.availability='expired';
    group.append(couponRow(row,cfg,locale,now));
  }
  if(!preview&&tiers.length&&tiers.every(tier=>['expired','exhausted','unavailable'].includes(tier.availability))){
    container.append(element('p',campaignText(locale,'empty')));
  }
  const copy=pickLocalized(cfg.copy,locale,cfg.default_locale);
  if(copy?.rules)container.append(element('p',copy.rules,'coupon-rules'));
  if(header)container.append(element('p',rules(cfg,locale),'coupon-rules'));
  updateCountdowns(container,locale,now);
}

export function paintAward(container,award,locale,now,{heading=true}={}){
  container.replaceChildren();
  container.dir=isRtl(locale)?'rtl':'ltr';
  if(!award){
    container.append(element('p',campaignText(locale,'miss')));
    return;
  }
  if(heading)container.append(element('h4',campaignText(locale,'won')));
  const cfg={time_window:{timezone:award.timezone}};
  const row=couponRow({reward:award.reward,prize_id:award.prize_id,terms:award,i18n:award.i18n},cfg,locale,now,true);
  if(award.expires_at)row.append(element('p',campaignText(locale,'fixed',{at:formatDateTime(award.expires_at,award.timezone,locale)})),
    timeLine(locale,'expires',award.expires_at));
  container.append(row);
  updateCountdowns(container,locale,now);
}

export function candidateLine(row,locale){
  return money(row.value,row.currency,locale)+' · '+money(row.min_spend,row.currency,locale)+' · '+campaignText(locale,'hours',{n:row.hours});
}
