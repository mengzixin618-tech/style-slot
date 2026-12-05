import {$,element} from './client.js';
import {candidateLine} from './coupon-view.js';
import {nodeTime} from './studio-market.js';

const gameplay={style_slot:'穿搭开袋（有玩家入口）',wheel:'幸运转盘',scratch:'刮刮卡',checkin:'连续签到',group_buy:'拼团开奖',
  quiz:'测试导购',mystery_box:'惊喜盲盒',calendar:'倒数日历',assist:'好友助力'};
const rewardTypes={coupon:'固定金额券',free_shipping:'免邮',points:'积分',gift:'实物小礼品',product:'指定商品优惠购'};
const special={style_slot:{share_bonus_draws:['分享加次',1]},checkin:{checkin_days_required:['连续签到天数',3]},
  group_buy:{group_size:['成团人数',3],leader_bonus_draws:['团长额外次数',1]},assist:{invite_required:['助力人数',2]}};
export const status={specified:'运营明确指定',default:'站点或模板默认',suggested:'建议，待确认',missing:'缺少依据，待补',na:'当前玩法不适用'};
const topics={operation:'操作方式',market:'市场',audience:'投放人群',node:'活动节点',time:'活动时间',language:'语言',
  gameplay:'玩法',limits:'参与限制',special:'特殊规则',rewards:'奖励与奖池',coupons:'券匹配与使用条件',
  copy:'活动文案',theme:'视觉主题',products:'穿搭商品池',publish:'发布与版本'};

function select(options,value){
  const control=element('select');
  for(const [key,label] of Object.entries(options))control.append(new Option(label,key));
  control.value=value??Object.keys(options)[0];return control;
}
function field(label,name,value,type='text',options=null){
  const wrap=element('label',label);
  const control=options?select(options,value):element('input');
  if(!options){
    control.type=type;control.value=value??'';
    if(type==='number')control.step='any';
  }
  control.name=name;wrap.append(control);
  return wrap;
}
function heading(label){return element('h3',label);}
function group(...nodes){const row=element('div',undefined,'fields');row.append(...nodes);return row;}
function input(container,name){return container.querySelector('[name="'+name+'"]');}
function numeric(control){return control.value.trim()===''?null:control.valueAsNumber;}
function localInput(value,zone){
  if(!value)return '';
  if(!/(?:Z|[+-]\d{2}:\d{2})$/.test(value)||!zone)return value.slice(0,16);
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return '';
  try{return date.toLocaleString('sv-SE',{timeZone:zone}).replace(' ','T').slice(0,16);}
  catch{return value.slice(0,16);}
}
export function patchGameplay(config,name,previous){
  if(name!==previous){
    const known=Object.values(special).flatMap(Object.keys);
    for(const key of known)delete config.gameplay_rules[key];
    for(const [key,[,initial]] of Object.entries(special[name]||{}))config.gameplay_rules[key]=initial;
  }
  config.gameplay=name;
}

export function renderCampaignFields(config,details,profile,draft,onNode,onGame){
  const c=config, d=details||{currency:profile?.currency}, tw=c.time_window;
  const events=[...new Map([...(draft?.recommendations||[]),...(profile?.events||[])].map(e=>[e.event_id,e])).values()];
  const nodes=Object.fromEntries(events.map(event=>[event.event_id,event.event_name_zh]));
  if(d.culture_intent){nodes.year_end??='年末穿搭';nodes.season??='换季衣橱';}
  if(d.event_id&&!nodes[d.event_id])nodes[d.event_id]=({valentine:'情人节',summer:'夏日出游',season:'换季衣橱',year_end:'年末穿搭'})[d.event_id]||d.event_id;
  const nodeField=field('活动节点','event-id',d.event_id,'',{ '':'待补充',...nodes});
  const nodeSelect=nodeField.querySelector('select');
  nodeSelect.onchange=()=>onNode(nodeSelect.value);
  const confirmation=element('label',' 已确认节点与比赛适用性');
  const check=element('input');check.type='checkbox';check.name='node-confirmed';check.checked=Boolean(d.node_confirmed);
  confirmation.prepend(check);
  const gameField=field('玩法','gameplay',c.gameplay,'',gameplay);
  gameField.querySelector('select').onchange=event=>onGame(event.target.value);
  const audience=field('投放范围','audience',d.audience||'all','',{all:'本站全部用户',segment:'指定人群（未接入 CRM）'});
  const target=field('目标用户与使用场景','target-note',d.target_note);
  const visuals=d.visual||{};
  const timeField=field('开始日期与当地时间','start',localInput(tw.start,tw.timezone),'datetime-local');
  const endField=field('停止抽奖日期与当地时间','end',localInput(tw.end,tw.timezone),'datetime-local');
  const suggestion=draft?.schedule;
  if(suggestion){
    timeField.querySelector('input').placeholder=suggestion.start;
    endField.querySelector('input').placeholder=suggestion.end;
  }
  const schedule=element('p',suggestion?'建议排期，待确认 · '+suggestion.start+' → '+suggestion.end:'当地活动排期与节点日期分开维护。','muted');
  if(suggestion){
    const apply=element('button','采用建议排期');apply.type='button';apply.id='apply-schedule';apply.onclick=()=>{
      input($('edit'),'start').value=suggestion.start;input($('edit'),'end').value=suggestion.end;
      input($('edit'),'start').dispatchEvent(new Event('input',{bubbles:true}));
    };
    schedule.append(' ',apply);
  }
  const original=events.find(event=>event.event_id===d.culture_intent)?.event_name_zh||d.culture_intent;
  const meta=element('p',original?'运营原始节点：'+original:'可在市场资料中查阅文化背景与来源。','muted');
  const rules=element('div',undefined,'special-rules');
  for(const [key,[label,initial]] of Object.entries(special[c.gameplay]||{})){
    const fallback=details?initial:key==='share_bonus_draws'?0:initial;
    rules.append(field(label,key,c.gameplay_rules?.[key]??fallback,'number'));
  }
  if(!rules.children.length)rules.textContent='当前玩法不适用。';
  if(c.gameplay!=='style_slot')rules.append(element('p','评测配置可保存。此玩法暂无玩家入口。','muted'));
  else rules.append(element('p','成团、连续签到及好友助力规则对穿搭开袋不适用。','muted'));
  const eventDetails=element('details');eventDetails.append(element('summary','查看本站节点与出处'));
  for(const event of events){
    const line=element('p',event.event_name_zh+' · '+nodeTime(event)+' · '+(event.competition||(event.event_type==='culture'?'比赛需复核，供文化参考':'商业节点，适用规则见来源'))+' · '+(event.reason||'所选市场的研究日历节点')+' · '+event.source);
    if(event.source_url){const link=element('a','查看来源 ↗');link.href=event.source_url;link.target='_blank';link.rel='noopener noreferrer';line.append(' ',link);}
    eventDetails.append(line);
  }
  $('fields-audience').replaceChildren(element('p',[c.region,d.currency,'CRM 人群包未接入'].filter(Boolean).join(' · '),'market-meta'),group(audience,target));
  $('fields-node').replaceChildren(group(nodeField,field('节点日期（与排期分开）','node-date',d.node_date,'date')),confirmation,meta,eventDetails);
  $('fields-time').replaceChildren(group(timeField,endField,field('活动时区','timezone',tw.timezone)),schedule);
  $('fields-gameplay').replaceChildren(gameField,element('p',draft?.gameplay_recommendation||'只有穿搭开袋已接入玩家页。','muted'));
  $('fields-limits').replaceChildren(field('每人最多中奖次数（留空不限）','win-limit',c.limits.per_user_wins,'number'));
  $('fields-special').replaceChildren(rules);
  const styles={'极简银白':'极简银白','夏日清透':'夏日清透','柔和暖色':'柔和暖色','高对比黑白':'高对比黑白'};
  if(visuals.style)styles[visuals.style]=visuals.style;
  $('fields-theme').replaceChildren(group(field('风格','style',visuals.style,'',styles),field('主色','primary',visuals.primary||'#313039','color'),
      field('辅助色','secondary',visuals.secondary||'#d6d1d9','color'),
      field('背景色','background',visuals.background||'#f7f5f8','color'),
      field('文字色','text-color',visuals.text||'#201e23','color'),field('装饰元素','decoration',visuals.decoration))
  );
}

export function readCampaignFields(config,details){
  const box=$('edit'),value=name=>input(box,name).value;
  const original=config.time_window,zone=value('timezone');
  const time=key=>value(key)===localInput(original[key],original.timezone)&&zone===original.timezone?original[key]:value(key);
  config.time_window={start:time('start'),end:time('end'),timezone:zone};
  config.limits.per_user_wins=numeric(input(box,'win-limit'));
  config.gameplay_rules??={};
  patchGameplay(config,value('gameplay'),config.gameplay);
  for(const [key] of Object.entries(special[config.gameplay]||{})){
    const control=input(box,key);
    if(!control)continue;
    const value=numeric(control);
    if(details || value || key in config.gameplay_rules)config.gameplay_rules[key]=value;
  }
  if(!details)return null;
  return {...details,event_id:value('event-id')||null,node_date:value('node-date')||null,
    node_confirmed:input(box,'node-confirmed').checked,audience:value('audience'),target_note:value('target-note'),
    visual:{style:value('style'),primary:value('primary'),secondary:value('secondary'),background:value('background'),
      text:value('text-color'),decoration:value('decoration')}};
}

export function renderPrizes(config,details,remove){
  const box=$('prize-inputs'), selected=$('selected-coupons');
  const table=element('table',undefined,'reward-table');
  const head=table.createTHead().insertRow();
  for(const title of ['档位','名称','奖励类型','面额／数量','币种','库存','概率 %','已发／剩余','操作']){
    const column=element('th',title);column.scope='col';head.append(column);
  }
  const rows=table.createTBody();
  selected.replaceChildren();
  for(const [index,tier] of config.tiers.entries()){
    const reward=tier.reward||{},term=details?.coupons?.[tier.prize_id]||{},rule=term.validity||{};
    const row=rows.insertRow();row.dataset.index=index;row.dataset.prize=tier.prize_id;
    const removeButton=element('button','删除');removeButton.type='button';removeButton.onclick=()=>remove(index);
    const issued=element('small','—','prize-issued');
    for(const value of [element('strong',String(index+1)),field('奖品名称','prize-name',term.name||tier.i18n?.[config.default_locale]?.name),
      field('奖励类型','reward-type',reward.type,'',rewardTypes),field('面额或数量','prize-amount',reward.value,'number'),
      field('币种','prize-currency',reward.currency||details?.currency),field('库存','stock',tier.stock_total,'number'),
      field('概率','probability',tier.probability==null?null:Number((tier.probability*100).toFixed(8)),'number'),issued,removeButton]){
      row.insertCell().append(value);
    }
    const coupon=element('fieldset',undefined,'coupon-fields');
    coupon.dataset.index=index;
    coupon.append(element('legend','第 '+(index+1)+' 档 · '+tier.prize_id),
      group(field('使用门槛','min-spend',reward.min_spend??0,'number'),
      field('适用范围','scope',term.scope||'all','',{all:'全部适用商品',selected:'指定商品'}),
      field('有效期类型','validity-type',rule.mode||'hours','',{hours:'领取后 N 小时',fixed:'当地固定截止'}),
      field('有效小时数','hours',rule.hours,'number'),field('当地截止时间','fixed',rule.at?.slice(0,16),'datetime-local')));
    const simulation=element('label',' 模拟权益');
    const checkbox=element('input');checkbox.type='checkbox';checkbox.name='simulated';checkbox.checked=Boolean(term.simulated);
    simulation.prepend(checkbox);coupon.append(simulation);
    selected.append(coupon);
    const toggle=()=>{
      const type=input(row,'reward-type').value;
      input(row,'prize-amount').disabled=['free_shipping','gift'].includes(type);
      input(row,'prize-currency').disabled=!['coupon','product'].includes(type);
      coupon.hidden=!details||type!=='coupon';
      const mode=input(coupon,'validity-type').value;
      input(coupon,'hours').closest('label').hidden=mode!=='hours';
      input(coupon,'fixed').closest('label').hidden=mode!=='fixed';
    };
    toggle();
    input(row,'reward-type').onchange=toggle;
    input(coupon,'validity-type').onchange=toggle;
  }
  if(!details)selected.append(element('p','为所选站点初始化活动后可配置券的领取和失效规则。','muted'));
  box.replaceChildren(table);
}

export function readPrizes(config,details){
  const entries=[...$('prize-inputs').querySelectorAll('tbody tr')];
  const coupons={};
  config.tiers=entries.map((row,index)=>{
    const old=config.tiers[index],value=name=>input(row,name).value;
    const type=value('reward-type');
    const reward={...old.reward,type,value:['free_shipping','gift'].includes(type)?1:numeric(input(row,'prize-amount'))};
    if(['coupon','product'].includes(type))reward.currency=value('prize-currency').toUpperCase();
    else delete reward.currency;
    if(type!=='coupon')delete reward.min_spend;
    if(type==='coupon'&&details){
      const coupon=$('selected-coupons').querySelector('[data-index="'+index+'"]');
      const get=name=>input(coupon,name).value;
      reward.min_spend=numeric(input(coupon,'min-spend'));
      const mode=get('validity-type'),oldAt=details.coupons[old.prize_id]?.validity?.at;
      const at=get('fixed')===oldAt?.slice(0,16)?oldAt:get('fixed');
      coupons[old.prize_id]={...details.coupons[old.prize_id],kind:'fixed',name:value('prize-name'),scope:get('scope'),
        simulated:input(coupon,'simulated').checked,
        validity:mode==='fixed'?{mode,at}:{mode,hours:numeric(input(coupon,'hours'))}};
    }
    const probability=numeric(input(row,'probability'));
    const unchanged=old.probability!=null && Number((old.probability*100).toFixed(8))===probability;
    const tier={...old,reward,probability:unchanged?old.probability:probability===null?null:probability/100,stock_total:numeric(input(row,'stock'))};
    if(type!=='coupon'&&value('prize-name').trim()&&value('prize-name').trim()!==old.i18n?.[config.default_locale]?.name){
      tier.i18n={...tier.i18n,[config.default_locale]:{name:value('prize-name').trim()}};
    }
    return tier;
  });
  if(details)details.coupons=coupons;
}

export function renderCopy(config){
  const box=$('copy-fields');
  box.hidden=false;
  box.replaceChildren(heading('逐语言文案'),...config.locales.map(locale=>{
    const copy=config.copy?.[locale]||{};
    const panel=element('details');panel.dataset.locale=locale;panel.open=locale===config.default_locale;
    panel.append(element('summary',locale),group(field('活动名称','name',copy.name),field('标题','title',copy.title),field('副标题','subtitle',copy.subtitle),
      field('按钮','cta',copy.cta),field('附加规则说明','rules',copy.rules),
      field('中奖提示','win',copy.win),field('未中奖提示','miss',copy.miss)));
    for(const [index,tier] of config.tiers.entries()){
      const name=field('第 '+(index+1)+' 档奖品名','localized-reward',tier.i18n?.[locale]?.name);
      name.querySelector('input').dataset.prize=tier.prize_id;panel.append(name);
    }
    return panel;
  }));
}

export function readCopy(config){
  const box=$('copy-fields');
  if(box.hidden)return;
  config.copy??={};
  for(const panel of box.querySelectorAll('[data-locale]')){
    const locale=panel.dataset.locale;
    const copy={...config.copy[locale]};
    for(const node of panel.querySelectorAll('input:not([data-prize])')){
      if(node.value.trim())copy[node.name]=node.value.trim();
      else delete copy[node.name];
    }
    if(Object.keys(copy).length)config.copy[locale]=copy;
    else delete config.copy[locale];
    for(const control of panel.querySelectorAll('input[data-prize]')){
      const tier=config.tiers.find(row=>row.prize_id===control.dataset.prize);
      if(!tier)continue;
      if(control.value.trim()){tier.i18n??={};tier.i18n[locale]={...tier.i18n[locale],name:control.value.trim()};}
    }
  }
}

export function draftSummary(config,details,flags={},stats={}){
  const probabilities=config.tiers.map(tier=>tier.probability);
  const sum=probabilities.reduce((n,p)=>n+(p||0),0);
  $('prize-totals').textContent=probabilities.some(p=>p==null)?'待补概率 · 已知 '+Math.round(sum*10000)/100+'%':
    '总中奖概率 '+Math.round(sum*10000)/100+'% · 未中奖概率 '+Math.round((1-sum)*10000)/100+'%';
  $('prize-totals').toggleAttribute('data-error',sum>1+1e-12);
  const issued=new Map((stats.tiers||[]).map(tier=>[tier.prize_id,tier.issued]));
  for(const row of $('prize-inputs').querySelectorAll('tbody tr')){
    const tier=config.tiers[Number(row.dataset.index)];
    const used=issued.get(tier?.prize_id);
    row.querySelector('.prize-issued').textContent=used==null?'':`已发 ${used} · 剩余 ${Math.max(0,(tier.stock_total||0)-used)}`;
  }
  const box=$('draft-provenance');
  if(!details){box.replaceChildren();return;}
  const table=element('details');table.append(element('summary','配置来源及待确认项'));
  const items=element('dl',undefined,'provenance-grid');
  const nodeLabel=details.event_id?input($('edit'),'event-id')?.selectedOptions[0]?.textContent:'待选';
  const values={operation:config.activity_id,market:config.region+' / '+details.currency,
    audience:details.audience==='all'?'本站全部用户':'指定人群，当前无法执行',node:nodeLabel||'待选',
    time:(config.time_window.start&&config.time_window.end?'已录入活动起止':'排期待确认')+' · '+config.time_window.timezone,
    language:config.default_locale+' 默认 · '+config.locales.join(' / '),gameplay:gameplay[config.gameplay],limits:config.limits.per_user_draws+' 次 / '+(config.limits.reset_period==='daily'?'每天':'整场'),
    special:Object.keys(special[config.gameplay]||{}).length?'已应用玩法参数':'不适用',
    rewards:config.tiers.length+' 档',coupons:Object.keys(details.coupons).length+' 档',copy:config.locales.join(' / '),
    theme:details.visual?.style||'待补',products:config.gameplay==='style_slot'?$('pool-summary').textContent:'不适用',publish:'预览校验后可发布'};
  for(const [field,label] of Object.entries(topics)){
    const summary=document.querySelector('[data-summary="'+field+'"]');
    const labelStatus=field==='node'&&!details.node_confirmed?'待确认':status[flags[field]||'default'];
    if(summary)summary.textContent=[values[field],labelStatus].filter(Boolean).join(' · ');
    const row=element('div');row.append(element('dt',label),element('dd',String(values[field]??'')),
      element('small',status[flags[field]||'default']));items.append(row);
  }
  table.append(items);box.replaceChildren(table);
}

export function renderCandidates(entries,locale,choose,config,details){
  const box=$('candidate-list');
  const filters=['candidate-kind','candidate-value','candidate-minimum'].map($);
  const render=()=>{
    const [kind,min,max]=filters.map(field=>field.value);
    const visible=(entries||[]).filter(entry=>(!kind||kind==='fixed')&&(!min||entry.value>=Number(min))&&(!max||entry.min_spend<=Number(max)));
    box.replaceChildren(...visible.map(entry=>{
      const row=element('div',undefined,'candidate');
      const matched=config?.tiers.findIndex(tier=>{
        const terms=details?.coupons[tier.prize_id];
        return terms?.simulated && (terms.candidate_id===entry.id ||
          (tier.reward.value===entry.value&&tier.reward.min_spend===entry.min_spend&&tier.reward.currency===entry.currency));
      });
      const label=element('label',candidateLine(entry,locale));
      const checkbox=element('input');checkbox.type='checkbox';checkbox.checked=matched>=0;checkbox.disabled=!entry.available;
      checkbox.onchange=()=>choose(entry,matched>=0?matched:null,checkbox.checked);
      label.prepend(checkbox);
      const replace=element('select');replace.setAttribute('aria-label','用此券替换指定奖档');
      replace.append(new Option('替换现有奖档…',''));
      for(const [index,tier] of (config?.tiers||[]).entries()){
        if(tier.reward.type==='coupon')replace.append(new Option('替换第 '+(index+1)+' 档',String(index)));
      }
      replace.disabled=!entry.available||replace.options.length<2;
      replace.onchange=()=>{if(replace.value!=='')choose(entry,Number(replace.value));};
      row.append(label,element('p','固定金额券 · '+entry.source+' · '+entry.reason),replace);
      return row;
    }));
    if(!visible.length)box.append(element('p',entries?.length?'没有符合筛选条件的券。':'本站暂无可验证的券库或模拟模板。','muted'));
  };
  for(const control of filters)control.oninput=render;
  render();
}
