import {displayBrand,dictKey,errorMessage,formatReward,formatRules,formatWindow,pickLocalized,playerLanguage,t} from './i18n.js';

// 本地分端口开发与生产同源部署共用此客户端。
const local = ['localhost','127.0.0.1'].includes(location.hostname);
let apiPort = 8000;
if (local) {
  try {
    const response = await fetch('./assets/service-port.json', {cache:'no-store'});
    if (response.ok) apiPort = (await response.json()).port || apiPort;
  } catch { /* Demo and static deployments use their existing fallback. */ }
}
const base = local ? location.protocol+'//'+location.hostname+':'+apiPort : '';
let adminToken='';
let uiLocale='zh';
export function authorize(token){adminToken=token.trim();}
export function setUiLocale(loc){uiLocale=loc||'zh';}
export function getUiLocale(){return uiLocale;}
export const $ = id => document.getElementById(id);
export function element(tag,text,cls){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=displayBrand(text);
  if(cls)node.className=cls;
  return node;
}
export function query(path,params){
  const search=new URLSearchParams();
  for(const [key,value] of Object.entries(params))if(value!==null && value!==undefined && value!=='')search.set(key,value);
  return path+'?'+search;
}
export async function request(path,body,{keepalive=false,signal}={}){
  const admin=path.startsWith('/api/admin/');
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),path.includes('/ai/')?120000:12000);
  const requestSignal=signal?AbortSignal.any([controller.signal,signal]):controller.signal;
  const errLocale=admin?'zh':uiLocale;
  try{
    const headers={};
    if(body!==undefined)headers['Content-Type']='application/json';
    if(admin && adminToken)headers['X-Admin-Token']=adminToken;
    const response=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,
      body:JSON.stringify(body),signal:requestSignal,cache:'no-store',keepalive});
    const result=await response.json();
    if(!response.ok){
      throw Object.assign(new Error(errorMessage(result.error,result.message,errLocale)),{status:response.status,code:result.error});
    }
    return result;
  }catch(error){
    if(error.status)throw error;
    throw new Error(t(errLocale,error.name==='AbortError'?'err_timeout':'err_network'));
  }finally{clearTimeout(timer);}
}
export const activityParam=new URLSearchParams(location.search).get('activity_id')||'';
export const langParam=new URLSearchParams(location.search).get('lang')||'';
export function activityUrl(id,lang){
  const url=new URL('./ai-fitting.html',location.href);
  url.searchParams.set('activity_id',id);
  if(lang)url.searchParams.set('lang',lang);
  return url.href;
}
export function pickCampaignCopy(config,locale){
  const stored=pickLocalized(config.copy,locale,config.default_locale);
  const entry=stored && Object.fromEntries(Object.entries(stored).map(([key,value])=>[key,displayBrand(value)]));
  const localized=playerLanguage(locale)?.campaign;
  if(!entry || !localized)return entry;
  // Older drafts saved the fallback template under the destination language.
  const traditional=dictKey(locale)==='zh-hant';
  const signature=traditional
    ? ['搭配一套造型，查看本场可获得的优惠券。','参加抽奖','已获得本轮权益。','本轮未中奖。','参加抽奖前可查看各奖档的使用条件。']
    : ['Put together a look and see which rewards are in the draw.','Enter the draw','You received a reward.','No reward this time.','Check the reward terms before entering the draw.'];
  const fields=['subtitle','cta','win','miss','rules'];
  if(!fields.slice(0,4).every((field,i)=>entry[field]===signature[i]))return entry;
  const titles=traditional
    ? ['年末穿搭','返校穿搭','换季衣橱','十一月穿搭','情人节穿搭','双12穿搭','周年穿搭']
    : ['Year-end outfits','Back-to-school looks','A new-season wardrobe','November outfits','Date-night outfits','12.12 Outfit Edit','Anniversary Outfit Edit'];
  const titleKey=['year_end','school','season','black_friday','valentine','double_12','anniversary'][titles.indexOf(entry.title)];
  const copy={...entry};
  if(titleKey)copy.title=localized[titleKey];
  fields.forEach((field,i)=>{if(entry[field]===signature[i])copy[field]=localized[field];});
  return copy;
}
export function title(config,locale){
  const loc=locale||config.default_locale||'zh';
  const entry=pickCampaignCopy(config,loc);
  return entry?.title||displayBrand(config.gameplay_rules?.theme)||config.activity_id;
}
export function rewardName(r,locale='zh',tierI18n){
  return formatReward(r,locale,tierI18n);
}
export const percent = n => Number((n*100).toFixed(6))+'%';
export function rules(cfg,locale='zh',options){
  return formatRules(cfg,locale,options);
}
export function tierRows(container,tiers,locale='zh'){
  container.replaceChildren();
  for(const item of tiers){
    const row=element('div',undefined,'prize');
    const stock=item.stock_remaining===undefined
      ? t(locale,'stockTotal',{total:item.stock_total})
      : item.stock_remaining===0
        ? t(locale,'stockSoldOut')
        : t(locale,'stockLeft',{left:item.stock_remaining,total:item.stock_total});
    row.append(element('b',rewardName(item.reward,locale,item.i18n)),element('span',percent(item.probability)+' · '+stock));
    container.append(row);
  }
}
export function windowLabel(cfg,locale='zh'){
  return formatWindow(cfg,locale);
}
