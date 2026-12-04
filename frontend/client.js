import {errorMessage,formatReward,formatRules,formatWindow,pickLocalized,t} from './i18n.js';

// 本地分端口开发与生产同源部署共用此客户端。
const local = ['localhost','127.0.0.1'].includes(location.hostname);
const base = local ? location.protocol+'//'+location.hostname+':8000' : '';
let adminToken='';
let uiLocale='zh';
export function authorize(token){adminToken=token.trim();}
export function setUiLocale(loc){uiLocale=loc||'zh';}
export function getUiLocale(){return uiLocale;}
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
  return pickLocalized(config.copy,locale,config.default_locale);
}
export function title(config,locale){
  const loc=locale||config.default_locale||'zh';
  const entry=pickCampaignCopy(config,loc);
  return entry?.title||config.gameplay_rules?.theme||config.activity_id;
}
export function rewardName(r,locale='zh',tierI18n){
  return formatReward(r,locale,tierI18n);
}
export const percent = n => Number((n*100).toFixed(6))+'%';
export function rules(cfg,locale='zh'){
  return formatRules(cfg,locale);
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
