// 本地模拟数据适配层。页面只调用此模块；真实接口接入点见 README。
import {wardrobe, itemAt} from './wardrobe.js';

const KEY = 'style-slot.mock.v1';
const stylingKey = 'style-slot.mock.styling.';
function readStyling(id='preview') {
  try{return JSON.parse(localStorage.getItem(stylingKey+id));}catch{return null;}
}
function withStyling(play){
  return play?{...play,accessories:readStyling(play.play_id)??play.accessories}:null;
}
const ZONE = 'America/New_York';
const defaults = {title:'黑五穿搭实验室', dailyLimit:2, probability:20, stock:50};
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const day = () => new Intl.DateTimeFormat('en-CA',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function read() {
  const raw = localStorage.getItem(KEY);
  return raw ? JSON.parse(raw) : {versions:[{...defaults,version:1}], plays:[], scenario:'normal'};
}
function latest(state) { return state.versions[state.versions.length-1]; }
function mutate(action) {
  function run() {
    const state = read();
    const result = action(state);
    localStorage.setItem(KEY, JSON.stringify(state));
    return result;
  }
  return navigator.locks ? navigator.locks.request(KEY,run) : Promise.resolve().then(run);
}
function totals(state) {
  const used = state.plays.filter(play => play.day === day()).length;
  const issued = state.plays.filter(play => play.prize_id !== null).length;
  return {used, issued, remaining:Math.max(0, latest(state).dailyLimit-used)};
}
export async function getActivity() {
  const state = read();
  return {config:latest(state), ...totals(state), last:withStyling(state.plays.at(-1)),styling:readStyling(),
    versions:state.versions, scenario:state.scenario};
}
export async function getPlay(id) {
  return withStyling(read().plays.find(play => play.play_id === id));
}
export function setStyling(look,playId){
  const value=JSON.stringify(look);
  if(playId)localStorage.setItem(stylingKey+playId,value);
  localStorage.setItem(stylingKey+'preview',value);
}
export async function startPlay(requestId) {
  await pause(450);
  const result = await mutate(state => {
    const existing = state.plays.find(play => play.play_id === requestId);
    if (existing) return {play:existing};
    const cfg = latest(state);
    const {remaining,issued} = totals(state);
    if (!remaining) throw new Error('今日次数已用完，纽约时间零点后再来。');
    const outfit = wardrobe.map(pool => pool[Math.floor(Math.random()*pool.length)].id);
    const scenario = state.scenario;
    const wins = scenario === 'win' || (scenario !== 'miss' && Math.random()*100 < cfg.probability);
    const play = {play_id:requestId, day:day(), outfit, activity:cfg.title,accessories:readStyling(),
      number:state.plays.length+1, version:cfg.version,
      prize_id:wins && issued < cfg.stock ? 'DEMO_COUPON_5' : null};
    state.plays.push(play);
    state.scenario = 'normal';
    return {play, lost:scenario === 'timeout'};
  });
  if (result.lost) throw new Error('模拟响应超时，请查询本轮结果。');
  return result.play;
}
export function caption(play) {
  const [top,bottom,shoe] = play.outfit.map((id,i) => itemAt(i,id));
  return {title:top.style === shoe.style ? top.style+'同频' : top.style+'混搭日',
    text:top.name+'定下主色，'+bottom.name+'接住轮廓，最后用'+shoe.name+'收尾。'};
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
