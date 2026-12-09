import {markets,readState,stateKey,photoCandidates,day as localDay} from './game-api.js';
export {markets};
const demoError=(code,status)=>Object.assign(new Error(code),{code,status});
const credits={coupon:5};

function practiceTiers(currency){
  return [
    ['T1_PRODUCT',{type:'product',value:1,currency},1],
    ['T2_GOLD',{type:'coupon',value:credits.coupon*2,min_spend:credits.coupon*10,currency},5],
    ['T3_SILVER',{type:'coupon',value:credits.coupon,min_spend:credits.coupon*4,currency},30],
    ['T4_FREESHIP',{type:'free_shipping',value:1},50],
    ['T5_POINTS',{type:'points',value:100},100],
  ].map(([prize_id,reward,weight])=>({prize_id,reward,weight,terms:{simulated:true}}));
}

export function createPreviewService(market, photoCatalog,{fiveTier=false}={}){
  const key=stateKey(market)+(fiveTier?'.v11':''),details=markets[market];
  const zone=details.timezone;
  const cfg={activity_id:'demo-'+market,region:market,default_locale:details.locale,locales:[details.locale],gameplay:'style_slot',
    time_window:{start:'2000-01-01T00:00:00Z',end:'2099-12-31T23:59:59Z',timezone:zone},
    limits:{per_user_draws:2,per_user_wins:fiveTier?2:1,reset_period:'daily'},gameplay_rules:{
      share_bonus_draws:1,...(fiveTier?{prize_system:'v1.1',onboarding:'v1',invite_required:1,invite_bonus:{max_bonus_draws_per_day:3}}:{})}};
  const tiers=fiveTier?practiceTiers(details.currency):[
    {prize_id:'DEMO',reward:{type:'coupon',value:credits.coupon,currency:details.currency},weight:1,simulated:true},
  ];
  const totalWeight=tiers.reduce((sum,tier)=>sum+tier.weight,0);
  function current(data){
    const today=localDay(Date.now(),zone);
    const plays=data.plays.filter(p=>localDay(p.created_at,zone)===today);
    const bonus=data.shared.includes(today)?1:0;
    const collection={play_count:data.plays.length,unlocked_badge_ids:data.plays.length?[1]:[]};
    const settings=data.versions.at(-1);
    const config={...cfg,limits:{...cfg.limits,per_user_draws:settings.dailyLimit},gameplay_rules:{...cfg.gameplay_rules,theme:settings.title}};
    const remaining=Math.max(0,settings.dailyLimit+bonus-plays.length);
    const practiceProgress=fiveTier?{
      invite:{daily_limit:3,bonus_draws_issued_today:0,bonus_draws_remaining_today:3,pending_bonus_draws:0},
      chances:{base_remaining:Math.max(0,settings.dailyLimit-plays.length),share_remaining:Math.min(bonus,remaining),invite_remaining:0},
      share_bonus_awarded_today:Boolean(bonus),
    }:{};
    return {activity_id:cfg.activity_id,config_version:settings.version,config,used_chances:plays.length,bonus_chances:bonus,
      remaining_chances:remaining,status:'active',collection,...practiceProgress,
      tiers:tiers.map(({weight,...tier})=>({...tier,stock_total:settings.stock,
        stock_remaining:Math.max(0,settings.stock-data.plays.filter(p=>fiveTier?p.prize_id===tier.prize_id:p.prize_id).length),
        probability:settings.probability/100*weight/totalWeight}))};
  }
  async function route(path,body,data){
    const url=new URL(path,location.href),action=url.pathname.split('/').at(-1),status=current(data);
    const playId=body?.request_id||url.searchParams.get('request_id');
    const played=data.plays.find(p=>p.request_id===playId);
    if(action==='state')return status;
    if(action==='play'||action==='commentary'){if(!played)throw demoError('play_not_found',404);return played;}
    if(action==='spin'){
      if(played)return played;
      if(!status.remaining_chances)throw demoError('no_chances_left',409);
      const {character_id,held_item_id}=body||{};
      if(character_id!=null&&!photoCatalog.characters.some(character=>character.id===character_id))throw demoError('invalid_character',400);
      if(held_item_id!=null&&!Object.values(photoCatalog.products).some(item=>item.id===held_item_id))throw demoError('invalid_held_item',400);
      const candidates=photoCandidates(photoCatalog,character_id,held_item_id);
      if(!candidates.length)throw demoError('no_matching_photo',409);
      const photoLook=candidates[Math.floor(Math.random()*candidates.length)];
      const outfit_items=photoLook.items.map(key=>{
        const item=photoCatalog.products[key];
        return {item_id:item.id,slot_type:item.slot,name_zh:item.name,name_en:item.short_en,sku:item.sku,color:item.color,tags:item.tags,photo_key:key};
      });
      const scenario=data.scenario;
      const today=localDay(Date.now(),zone);
      const todaysWins=data.plays.filter(p=>p.prize_id&&localDay(p.created_at,zone)===today).length;
      let tier;
      if(todaysWins<status.config.limits.per_user_wins&&scenario!=='miss'){
        let roll=Math.random();
        tier=scenario==='win'?status.tiers.find(prize=>prize.stock_remaining>0):
          status.tiers.find(prize=>(roll-=prize.probability)<0);
        if(!tier?.stock_remaining)tier=null;
      }
      const play={play_id:playId,request_id:playId,outfit_items,created_at:new Date().toISOString(),
        prize_id:tier?.prize_id||null,reward:tier?.reward||null,collection:{play_count:data.plays.length+1,unlocked_badge_ids:[1]},
        remaining_chances:status.remaining_chances-1,
        commentary_data:{source:'preset',rarity_label:'',label:'',outfit_title:'',style_tag:'',commentary:'',share_caption:''}};
      play.photo_look=photoLook.id;
      play.character_id=photoLook.model;
      data.scenario='normal';
      data.plays.push(play);localStorage.setItem(key,JSON.stringify(data));
      if(scenario==='timeout')throw demoError('request_timeout',503);
      return play;
    }
    if(action==='share'){
      const today=localDay(Date.now(),zone);
      const play=data.plays.find(p=>p.play_id===body.play_id);
      if(!play||localDay(play.created_at,zone)!==today)throw demoError('play_not_in_current_period',409);
      const granted=data.shared.includes(today)?0:1;
      if(granted){data.shared.push(today);localStorage.setItem(key,JSON.stringify(data));}
      return {granted,remaining_chances:current(data).remaining_chances};
    }
    throw demoError('not_found',404);
  }
  return (path,body)=>{
    const call=()=>route(path,body,readState(market,key));
    return navigator.locks&&body?navigator.locks.request(key,call):call();
  };
}
