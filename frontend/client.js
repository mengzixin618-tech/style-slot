// 本地分端口开发与生产同源部署共用此客户端。
const local = ['localhost','127.0.0.1'].includes(location.hostname);
const base = local ? location.protocol+'//'+location.hostname+':8000' : '';
let adminToken='';
export function authorize(token){adminToken=token.trim();}
export const $ = id => document.getElementById(id);
export function element(tag,text,cls){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
export function query(path,params){
  const search=new URLSearchParams();
  for(const [key,value] of Object.entries(params))if(value!==null && value!==undefined && value!=='')search.set(key,value);
  return path+'?'+search;
}
export async function request(path,body){
  const admin=path.startsWith('/api/admin/');
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),path.includes('/ai/')?120000:12000);
  try{
    const headers={};
    if(body!==undefined)headers['Content-Type']='application/json';
    if(admin && adminToken)headers['X-Admin-Token']=adminToken;
    const response=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,
      body:JSON.stringify(body),signal:controller.signal,cache:'no-store'});
    const result=await response.json();
    if(!response.ok){
      const hints={unauthorized:'管理令牌无效，请重新连接。',version_conflict:'活动已被更新，请重新载入当前版本。',unsafe_inventory_update:'该修改会影响已发奖品，请核对库存与奖励。',no_chances_left:'本期参与机会已用完。',activity_not_open:'当前不在活动时间内。',play_not_in_current_period:'这张作品卡已超过分享加次周期。',activity_not_found:'活动编号不存在。'};
      throw Object.assign(new Error(hints[result.error]||result.message||result.error),{status:response.status,code:result.error});
    }
    return result;
  }catch(error){
    if(error.status)throw error;
    throw new Error(error.name==='AbortError'?'请求超时，请重新确认服务状态。':'连接服务失败，请检查后端是否启动及浏览器的网络连接。');
  }finally{clearTimeout(timer);}
}
export const activityParam=new URLSearchParams(location.search).get('activity_id')||'';
export function activityUrl(id){
  const url=new URL('./index.html',location.href);url.searchParams.set('activity_id',id);return url.href;
}
export function title(config){
  return config.copy?.[config.default_locale]?.title||config.gameplay_rules?.theme||config.activity_id;
}
export function rewardName(r){
  if(!r)return '本轮未中奖';
  const price=[r.value,r.currency].filter(v=>v!=null).join(' ');
  switch(r.type){
    case 'coupon':return price+' 优惠券'+(r.min_spend!=null?'（满 '+r.min_spend+' '+r.currency+' 可用）':'');
    case 'product':return '指定商品 · 到手价 '+price;
    case 'points':return r.value+' 积分';
    case 'free_shipping':return '免邮券';
    case 'gift':return '活动礼品';
    default:return r.type;
  }
}
export const percent = n => Number((n*100).toFixed(6))+'%';
export function rules(cfg){
  const {per_user_draws,per_user_wins,reset_period}=cfg.limits;
  const period=reset_period==='daily'?'每日':'整场';
  const bonus=cfg.gameplay_rules?.share_bonus_draws||0;
  return [period+'基础机会 '+per_user_draws+' 次',bonus?period+'首次分享可加 '+bonus+' 次':'',
    per_user_wins==null?'不限中奖次数':'整场最多中奖 '+per_user_wins+' 次',
    reset_period==='daily'?'按 '+cfg.time_window.timezone+' 当地零点更新次数':''].filter(Boolean).join(' · ');
}
export function tierRows(container,tiers){
  container.replaceChildren();
  for(const t of tiers){
    const row=element('div',undefined,'prize');
    const stock=t.stock_remaining===undefined?'共 '+t.stock_total+' 份':t.stock_remaining===0?'已抢光':'剩 '+t.stock_remaining+' / '+t.stock_total;
    row.append(element('b',rewardName(t.reward)),element('span',percent(t.probability)+' · '+stock));container.append(row);
  }
}
export function windowLabel(cfg){
  const tw=cfg.time_window;
  return tw.start.replace('T',' ')+' 至 '+tw.end.replace('T',' ')+' · '+tw.timezone;
}