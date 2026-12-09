import {$,element} from './client.js';
import {candidateLine} from './coupon-view.js';
import {nodeTime} from './studio-market.js';

const rewardTypes={coupon:'固定金额券',free_shipping:'免邮',points:'积分',gift:'实物小礼品',product:'指定商品优惠购'};
const initialCouponTerms=new WeakMap();
export const status={specified:'运营明确指定',default:'站点或模板默认',suggested:'建议，待确认',missing:'缺少依据，待补',na:'当前玩法不适用'};
const topics={operation:'操作方式',market:'市场',audience:'投放人群',node:'活动节点',time:'活动时间',language:'语言',
  limits:'参与限制',special:'分享与好友助力',rewards:'奖励与奖池',coupons:'券匹配与使用条件',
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
export function renderCampaignFields(config,details,profile,draft,onNode){
  const c=config, d=details||{currency:profile?.currency}, tw=c.time_window;
  const historicalNodes={black_friday_2026:'black_friday',boxing_2026:'boxing'};
  const selected=historicalNodes[d.event_id]||d.event_id;
  const events=[...new Map([...(profile?.events||[]),...(draft?.recommendations||[])]
    .filter(event=>!Object.hasOwn(historicalNodes,event.event_id))
    .map(event=>[event.event_id,event])).values()];
  const nodes=Object.fromEntries(events.map(event=>[event.event_id,event.event_name_zh]));
  if(d.culture_intent){nodes.year_end??='年末穿搭';nodes.season??='换季衣橱';}
  if(selected&&!nodes[selected])nodes[selected]=({valentine:'情人节',summer:'夏日出游',season:'换季衣橱',year_end:'年末穿搭'})[selected]||selected;
  const nodeField=field('活动节点','event-id',selected,'',{ '':'待补充',...nodes});
  const nodeSelect=nodeField.querySelector('select');
  nodeSelect.onchange=()=>onNode(nodeSelect.value);
  const confirmation=element('label',' 已确认节点与比赛适用性');
  const check=element('input');check.type='checkbox';check.name='node-confirmed';check.checked=Boolean(d.node_confirmed);
  confirmation.prepend(check);
  const audience=field('投放范围','audience',d.audience||'all','',{all:'本站全部用户',segment:'指定人群（仅存草稿）'});
  const target=field('目标用户与使用场景（运营备注）','target-note',d.target_note);
  const audienceHelp=element('p','当前可发布到本站全部用户。指定人群可记入草稿，接入会员分组后才能发布。','muted');
  audienceHelp.id='audience-help';
  audience.querySelector('select').setAttribute('aria-describedby',audienceHelp.id);
  const crm=element('details',undefined,'audience-crm');
  crm.append(element('summary','什么是 CRM 人群包？'),
    element('p','CRM 是客户关系管理系统。人群包是按会员条件筛出的一组用户，例如近 30 天未下单的会员。','muted'),
    element('p','接入需要提供会员分组和可验证的会员 ID。运营选定分组后，活动服务在参与和抽奖时核验资格。上方的运营备注只用于描述目标人群。','muted'));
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
  rules.append(field('分享加次','share_bonus_draws',c.gameplay_rules?.share_bonus_draws??(details?1:0),'number'));
  if(c.gameplay_rules?.prize_system==='v1.1'){
    input(rules,'share_bonus_draws').readOnly=true;
    rules.append(element('p','每天首次成功分享加 1 次。每位受邀好友首次开包加 1 次，每天最多获得 3 次助力，剩余助力结转。','muted'));
  }
  else rules.append(element('p','好友完成邀请链接中的首次抽取后，可按当前活动配置增加机会。','muted'));
  const eventDetails=element('details');eventDetails.append(element('summary','查看本站节点与出处'));
  for(const event of events){
    const line=element('p',event.event_name_zh+' · '+nodeTime(event)+' · '+(event.competition||(event.event_type==='culture'?'比赛需复核，供文化参考':'商业节点，适用规则见来源'))+' · '+(event.reason||'所选市场的研究日历节点')+' · '+event.source);
    if(event.source_url){const link=element('a','查看来源 ↗');link.href=event.source_url;link.target='_blank';link.rel='noopener noreferrer';line.append(' ',link);}
    eventDetails.append(line);
  }
  $('fields-audience').replaceChildren(element('p',[c.region,d.currency].filter(Boolean).join(' · '),'market-meta'),
    group(audience,target),audienceHelp,crm);
  $('fields-node').replaceChildren(group(nodeField,field('节点日期（与排期分开）','node-date',d.node_date,'date')),confirmation,meta,eventDetails);
  $('fields-time').replaceChildren(group(timeField,endField,field('活动时区','timezone',tw.timezone)),schedule);
  $('fields-limits').replaceChildren(field(c.gameplay_rules?.prize_system==='v1.1'?'每人每日中奖上限':'每人最多中奖次数（留空不限）','win-limit',c.limits.per_user_wins,'number'));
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
  const shareBonus=numeric(input(box,'share_bonus_draws'));
  if(details || shareBonus || 'share_bonus_draws' in config.gameplay_rules)config.gameplay_rules.share_bonus_draws=shareBonus;
  if(!details)return null;
  return {...details,event_id:value('event-id')||null,node_date:value('node-date')||null,
    node_confirmed:input(box,'node-confirmed').checked,audience:value('audience'),target_note:value('target-note'),
    visual:{style:value('style'),primary:value('primary'),secondary:value('secondary'),background:value('background'),
      text:value('text-color'),decoration:value('decoration')}};
}

export function renderPrizes(config,details,marketCurrency,remove){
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
    initialCouponTerms.set(row,term);
    const removeButton=element('button','删除');removeButton.type='button';removeButton.onclick=()=>remove(index);
    removeButton.setAttribute('aria-label','删除第 '+(index+1)+' 档');
    const controls=element('div');controls.append(removeButton);
    if(config.gameplay_rules?.prize_system==='v1.1'){
      removeButton.hidden=true;
      const toggle=field('启用','prize-enabled','','checkbox');
      toggle.querySelector('input').checked=!config.gameplay_rules.disabled_prizes?.includes(tier.prize_id);
      controls.append(toggle);
    }
    const issued=element('small','—','prize-issued');
    const name=tier.i18n?.[config.default_locale]?.name||term.name||'';
    row.dataset.initialName=name;
    for(const value of [element('strong','T'+(index+1)),field('奖品名称','prize-name',name),
      field('奖励类型','reward-type',reward.type,'',rewardTypes),field('面额或数量','prize-amount',reward.value,'number'),
      field('币种','prize-currency',reward.currency||marketCurrency),field('库存','stock',tier.stock_total,'number'),
      field('概率','probability',tier.probability==null?null:Number((tier.probability*100).toFixed(8)),'number'),issued,controls]){
      row.insertCell().append(value);
    }
    const coupon=element('fieldset',undefined,'coupon-fields');
    coupon.dataset.index=index;
    coupon.append(element('legend','第 '+(index+1)+' 档 · '+tier.prize_id),
      field('使用门槛','min-spend',reward.min_spend,'number'));
    const terms=group(
      field('适用范围','scope',term.scope||'all','',{all:'全部适用商品',selected:'指定商品'}),
      field('有效期类型','validity-type',rule.mode||'hours','',{hours:'领取后 N 小时',fixed:'当地固定截止'}),
      field('有效小时数','hours',rule.hours,'number'),field('当地截止时间','fixed',localInput(rule.at,config.time_window.timezone),'datetime-local'));
    const simulation=element('label',' 模拟权益');
    const checkbox=element('input');checkbox.type='checkbox';checkbox.name='simulated';checkbox.checked=Boolean(term.simulated);
    simulation.prepend(checkbox);terms.hidden=!details;simulation.hidden=!details;coupon.append(terms,simulation);
    selected.append(coupon);
    const toggle=()=>{
      const type=input(row,'reward-type').value;
      input(row,'prize-amount').disabled=['free_shipping','gift'].includes(type);
      input(row,'prize-currency').disabled=!['coupon','product'].includes(type);
      input(row,'prize-currency').readOnly=config.gameplay_rules?.prize_system==='v1.1';
      coupon.hidden=type!=='coupon';
      const mode=input(coupon,'validity-type').value;
      input(coupon,'hours').closest('label').hidden=mode!=='hours';
      input(coupon,'fixed').closest('label').hidden=mode!=='fixed';
    };
    toggle();
    input(row,'reward-type').onchange=toggle;
    input(coupon,'validity-type').onchange=toggle;
  }
  if(!details)selected.append(element('p','为所选站点初始化活动后可配置券的领取和失效规则。','muted'));
  box.replaceChildren(...(config.tiers.length?[table]:[element('p','奖池为空，可新增奖档或按本站消费基准生成。','muted')]));
}

export function readPrizes(config,details){
  const entries=[...$('prize-inputs').querySelectorAll('tbody tr')];
  const coupons={};
  config.tiers=entries.map((row,index)=>{
    const old=config.tiers[index],value=name=>input(row,name).value;
    const type=value('reward-type');
    const reward={...old.reward,type,value:['free_shipping','gift'].includes(type)?1:numeric(input(row,'prize-amount'))};
    if(['coupon','product'].includes(type))reward.currency=value('prize-currency').trim().toUpperCase();
    else delete reward.currency;
    if(type!=='coupon')delete reward.min_spend;
    const name=value('prize-name').trim(),nameEdited=name!==row.dataset.initialName;
    if(type==='coupon'){
      const coupon=$('selected-coupons').querySelector('[data-index="'+index+'"]');
      reward.min_spend=numeric(input(coupon,'min-spend'));
      if(details){
        const get=name=>input(coupon,name).value;
        const prior=initialCouponTerms.get(row);
        const mode=get('validity-type'),oldAt=prior.validity?.at;
        const at=get('fixed')===localInput(oldAt,config.time_window.timezone)?oldAt:get('fixed');
        coupons[old.prize_id]={...prior,kind:'fixed',name:nameEdited?name:prior.name||'',scope:get('scope'),
          simulated:input(coupon,'simulated').checked,
          validity:mode==='fixed'?{mode,at}:{mode,hours:numeric(input(coupon,'hours'))}};
      }else if(reward.min_spend===null)delete reward.min_spend;
    }
    const probability=numeric(input(row,'probability'));
    const unchanged=old.probability!=null && Number((old.probability*100).toFixed(8))===probability;
    const tier={...old,reward,probability:unchanged?old.probability:probability===null?null:probability/100,stock_total:numeric(input(row,'stock'))};
    if(nameEdited){
      const localized={...tier.i18n?.[config.default_locale]};
      if(name)localized.name=name;
      else delete localized.name;
      tier.i18n={...tier.i18n};
      if(Object.keys(localized).length)tier.i18n[config.default_locale]=localized;
      else delete tier.i18n[config.default_locale];
      if(!Object.keys(tier.i18n).length)delete tier.i18n;
    }
    return tier;
  });
  if(config.gameplay_rules?.prize_system==='v1.1'){
    const disabled=entries.filter(row=>!input(row,'prize-enabled').checked).map(row=>row.dataset.prize);
    if(disabled.length)config.gameplay_rules.disabled_prizes=disabled;
    else delete config.gameplay_rules.disabled_prizes;
  }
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
    for(const [index,tier] of (locale===config.default_locale?[]:config.tiers.entries())){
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
      else if(tier.i18n?.[locale]){
        delete tier.i18n[locale].name;
        if(!Object.keys(tier.i18n[locale]).length)delete tier.i18n[locale];
        if(!Object.keys(tier.i18n).length)delete tier.i18n;
      }
    }
  }
}

export function draftSummary(config,details,flags,stats,check){
  const percent=new Intl.NumberFormat('zh-CN',{style:'percent',maximumFractionDigits:6});
  const tooHigh=check.probability>1+1e-12;
  const totals=$('prize-totals');
  totals.textContent=tooHigh?'总中奖概率 '+percent.format(check.probability)+' · 超过 100%':
    check.noPrizeProbability==null?'已填写的中奖概率 '+percent.format(check.probability)+' · 待补全或修正':
      '总中奖概率 '+percent.format(check.probability)+' · 未中奖概率 '+percent.format(check.noPrizeProbability);
  totals.toggleAttribute('data-error',tooHigh);
  const issues=$('prize-issues');
  issues.replaceChildren(...check.issues.map(({path,message})=>{
    const issue=element('li',message);
    if(path.startsWith('details.coupons.')){
      const index=config.tiers.findIndex(tier=>{
        const prefix='details.coupons.'+tier.prize_id;
        return path===prefix||path.startsWith(prefix+'.');
      });
      if(index>=0)issue.textContent='第 '+(Number(index)+1)+' 档 · '+message;
      const link=element('button','查看券条款');link.type='button';link.onclick=()=>{
        const group=$('group-coupons');group.open=true;group.scrollIntoView({block:'start'});
        group.querySelector('summary').focus({preventScroll:true});
      };
      issue.append(' ',link);
    }
    return issue;
  }));
  issues.hidden=!check.issues.length;
  const issued=new Map((stats.tiers||[]).map(tier=>[tier.prize_id,tier.issued]));
  for(const row of $('prize-inputs').querySelectorAll('tbody tr')){
    const tier=config.tiers[Number(row.dataset.index)];
    const used=issued.get(tier?.prize_id);
    row.querySelector('.prize-issued').textContent=used==null?'':`已发 ${used} · ${tier.stock_total==null?'总库存待补':'剩余 '+Math.max(0,tier.stock_total-used)}`;
  }
  const box=$('draft-provenance');
  if(!details){box.replaceChildren();return;}
  const table=element('details');table.append(element('summary','配置来源及待确认项'));
  const items=element('dl',undefined,'provenance-grid');
  const nodeLabel=details.event_id?input($('edit'),'event-id')?.selectedOptions[0]?.textContent:'待选';
  const values={operation:config.activity_id,market:config.region+' / '+details.currency,
    audience:details.audience==='all'?'本站全部用户':'指定人群，当前无法执行',node:nodeLabel||'待选',
    time:(config.time_window.start&&config.time_window.end?'已录入活动起止':'排期待确认')+' · '+config.time_window.timezone,
    language:config.default_locale+' 默认 · '+config.locales.join(' / ')+(config.gameplay_rules?.onboarding?' · 分页引导已开启':''),
    limits:config.limits.per_user_draws+' 次 / '+(config.limits.reset_period==='daily'?'每天':'整场'),
    special:'分享加次 '+(config.gameplay_rules?.share_bonus_draws??0)+' 次',
    rewards:config.tiers.length+' 档'+(check.issues.length?' · '+check.issues.length+' 项待核对':''),coupons:Object.keys(details.coupons||{}).length+' 档',copy:config.locales.join(' / '),
    theme:details.visual?.style||'待补',products:$('pool-summary').textContent,publish:'预览校验后可发布'};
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
