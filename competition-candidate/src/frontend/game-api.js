import {displayBrand} from './i18n.js';

export const markets={
  US:{label:'United States',lang:'en',locale:'en-US',currency:'USD',timezone:'America/New_York'},
  FR:{label:'France',lang:'fr',locale:'fr-FR',currency:'EUR',timezone:'Europe/Paris'},
  JP:{label:'日本',lang:'ja',locale:'ja-JP',currency:'JPY',timezone:'Asia/Tokyo'},
  MX:{label:'México',lang:'es',locale:'es-MX',currency:'MXN',timezone:'America/Mexico_City'},
  AU:{label:'Australia',lang:'en',locale:'en-AU',currency:'AUD',timezone:'Australia/Sydney'},
  SG:{label:'Singapore',lang:'en',locale:'en-SG',currency:'SGD',timezone:'Asia/Singapore'},
  AE:{label:'الإمارات',lang:'ar',locale:'ar-AE',currency:'AED',timezone:'Asia/Dubai'}
};
export const market=Object.hasOwn(markets,new URL(location.href).searchParams.get('market'))?new URL(location.href).searchParams.get('market'):'US';
const defaults={title:'SHEEN STYLE',dailyLimit:2,probability:20,stock:30,version:1};
export const stateKey=region=>'style-slot.store-demo.'+region;
export function photoCandidates(catalog, characterId, heldItemId){
  return catalog.looks.filter(look=>(characterId==null||look.model===characterId)
    &&(heldItemId==null||look.items.some(key=>catalog.products[key].id===heldItemId)));
}
export function readState(region,key=stateKey(region)){
  const data=JSON.parse(localStorage.getItem(key)||'{}');
  if(!data.versions?.length){
    const legacy=region==='US'&&key===stateKey(region)?JSON.parse(localStorage.getItem('style-slot.mock.v1')||'{}'):{};
    data.versions=legacy.versions?.length?legacy.versions:[defaults];
  }
  data.versions=data.versions.map(version=>({...version,title:/^style slot$/i.test(version.title)?defaults.title:displayBrand(version.title)}));
  return {plays:[],shared:[],scenario:'normal',...data};
}
export const day=(time,zone)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,dateStyle:'short'}).format(new Date(time));
function totals(data){
  const zone=markets[market].timezone, today=day(Date.now(),zone);
  return {issued:data.plays.filter(p=>p.prize_id).length,used:data.plays.filter(p=>day(p.created_at,zone)===today).length};
}
function latest(data){return data.versions.at(-1);}
function mutate(fn){
  const key=stateKey(market);
  const run=()=>{const state=readState(market);fn(state);localStorage.setItem(key,JSON.stringify(state));};
  return navigator.locks?navigator.locks.request(key,run):Promise.resolve().then(run);
}
export function getActivity(){
  const data=readState(market);
  return {config:latest(data),versions:data.versions,scenario:data.scenario,...totals(data)};
}
export function validate(config, issued=0) {
  if (!config.title.trim() || config.title.length>32) throw new Error('活动名称需填写 1–32 个字符。');
  if (!Number.isInteger(config.dailyLimit) || config.dailyLimit<1 || config.dailyLimit>99) throw new Error('每日次数需为 1–99 的整数。');
  if (!Number.isFinite(config.probability) || config.probability<0 || config.probability>100) throw new Error('中奖概率需在 0% 到 100% 之间。');
  if (!Number.isInteger(config.stock) || config.stock < issued || config.stock<0) throw new Error('库存应为非负整数，且不能少于已发数量。');
}
export function publish(config, baseVersion) {
  return mutate(state => {
    if (latest(state).version !== baseVersion) throw new Error('其他页面已发布新版本，请重新预览。');
    validate(config,totals(state).issued);
    state.versions.push({...config, version:baseVersion+1});
  });
}
export function setScenario(name) {
  return mutate(state => {state.scenario=name;});
}
