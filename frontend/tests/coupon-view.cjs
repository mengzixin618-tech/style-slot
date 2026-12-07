const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');

async function main(){
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE||undefined});
  try{
    const page=await browser.newPage({timezoneId:'Asia/Shanghai'});
    const origin='https://coupon-view.test';
    await page.route(origin+'/**',async route=>{
      const file=new URL(route.request().url()).pathname.slice(1);
      if(['client.js','coupon-view.js','prize-tickets.js','i18n.js'].includes(file)){
        await route.fulfill({path:path.join(__dirname,'..',file),contentType:'text/javascript'});
      }else{
        await route.fulfill({contentType:'text/html',body:'<!doctype html><main></main>'});
      }
    });
    await page.goto(origin);
    const localEnd=await page.evaluate(async()=>{
      const {expiryInstant}=await import('/coupon-view.js');
      return ['Asia/Dubai','America/New_York'].map(zone=>new Date(expiryInstant('2026-12-10T18:00',zone)).toISOString());
    });
    assert.deepEqual(localEnd,['2026-12-10T14:00:00.000Z','2026-12-10T23:00:00.000Z']);
    const result=await page.evaluate(async()=>{
      const {paintOffers,paintAward,missMessage,updateCountdowns}=await import('/coupon-view.js');
      const target=document.querySelector('main');
      const now=Date.parse('2026-12-05T12:00:00Z');
      const cfg={
        default_locale:'fr-FR',time_window:{
          start:'2026-12-05T12:00:00+01:00',end:'2026-12-05T18:00:00+01:00',timezone:'Europe/Paris',
        },
      };
      const reward={type:'coupon',value:5,currency:'EUR',min_spend:30};
      const terms={simulated:true,scope:'selected',validity:{mode:'fixed',at:'2026-12-05T13:00:00+01:00'}};
      paintOffers(target,cfg,[
        {prize_id:'T1',reward,terms,probability:.005,stock_total:10,stock_remaining:10,availability:'available'},
        {prize_id:'T2',reward,probability:.1,stock_total:10,stock_remaining:0},
        {prize_id:'T3',reward,probability:0,stock_total:10,stock_remaining:10},
      ],'fr-FR',now);
      const rows=[...target.querySelectorAll('.coupon-row')].map(row=>[row.dataset.availability,row.textContent]);
      const emptyPool=Boolean(target.querySelector('.coupon-empty'));
      const staleExpiryTimers=target.querySelectorAll('.coupon-row [data-countdown]').length;

      const draft={...cfg,time_window:{...cfg.time_window,start:'2026-12-05T12:00',end:'2026-12-05T18:00'}};
      paintOffers(target,draft,[{prize_id:'T1',reward:{...reward,min_spend:null},terms,stock_total:10,probability:null}],
        'fr-FR',now,{preview:true});
      const preview=target.textContent;
      const draftCountdown=target.querySelector('.campaign-countdown')?.textContent;

      const award={prize_id:'T1',reward,timezone:'Europe/Paris',...terms,expires_at:'2026-12-05T13:00:02+01:00'};
      paintAward(target,award,'fr-FR',now);
      const win=target.textContent;
      updateCountdowns(target,'fr-FR',now+2000);
      const expired=target.querySelector('[data-prize]').dataset.availability;
      const awardCountdowns=target.querySelectorAll('[data-countdown]').length;
      paintAward(target,{prize_id:'OLD',reward:{type:'coupon',value:5,currency:'USD'}},'en',now);
      const legacy=target.textContent;
      paintAward(target,{prize_id:'OLD',name:'Members: USD 50 on orders of 199 USD',
        reward:{type:'coupon',value:50,min_spend:199,currency:'USD'}},'en-US',now);
      const legacyTitle=target.querySelector('.coupon-title').textContent;
      paintAward(target,{prize_id:'GIFT',reward:{type:'gift',value:1}},'en',now);
      const gift=target.querySelector('[data-prize]').textContent;
      paintAward(target,{prize_id:'KWD',reward:{type:'coupon',value:1.125,currency:'KWD',min_spend:3.125}},'en',now);
      const precise=target.querySelector('[data-prize]').textContent;
      const miss=missMessage({...cfg,no_prize:{i18n:{'fr-FR':{text:'Le look reste enregistré.'}}}},'fr-FR');
      const {formatCurrency}=await import('/i18n.js');
      for(const [locale,currency,expected] of [
        ['en-US','USD','$50'],['es-US','USD','$50'],['zh','USD','$50'],
        ['en-CA','CAD','$50'],['fr-CA','CAD','50 $'],['en-AU','AUD','$50'],
        ['es-MX','MXN','$50'],['en-SG','SGD','$50'],['zh-Hant-TW','TWD','$50'],
        ['en-GB','GBP','£50'],['fr-FR','EUR','50 €'],['en-GB','EUR','€50'],
        ['pt-BR','BRL','R$ 50'],['en-AE','AED','د.إ. 50'],['de-CH','CHF','Fr. 50'],
      ]){
        const actual=formatCurrency(50,currency,locale).replace(/\s+/g,' ');
        if(actual!==expected)throw Error(locale+' '+currency+': '+actual+' (expected '+expected+')');
      }
      paintAward(target,{prize_id:'T1_PRODUCT',pack_reward:true,reward:{type:'product',value:1,currency:'USD'}},'en',now);
      const productPrice=target.querySelector('.ticket-amount')?.textContent;
      const marketTickets=[];
      for(const id of ['T2_GOLD','T3_SILVER']){
        for(const [locale,currency,value,min_spend] of [['en','USD',50,199],['ja-JP','JPY',1000,4900],['fr-FR','EUR',12,65],['ar-AE','AED',30,149]]){
          paintAward(target,{prize_id:id,pack_reward:true,reward:{type:'coupon',value,min_spend,currency}},locale,now);
          const figure=target.querySelector('.reward-ticket');
          const label=figure.querySelector('.ticket-name');
          marketTickets.push({id,art:figure.querySelector('img').src,name:label.textContent,dir:label.dir,
            amount:figure.querySelector('.ticket-amount').textContent,minimum:figure.querySelector('.ticket-minimum').textContent,
            description:target.querySelector('.coupon-value').textContent});
        }
      }
      return {rows,emptyPool,staleExpiryTimers,preview,draftCountdown,win,expired,awardCountdowns,legacy,legacyTitle,gift,precise,miss,marketTickets,productPrice};
    });
    for(const id of ['T2_GOLD','T3_SILVER']){
      const cards=result.marketTickets.filter(t=>t.id===id);
      assert.equal(new Set(cards.map(t=>t.art)).size,1);
      assert.deepEqual(cards.map(t=>t.name),id==='T2_GOLD'
        ?['Gold coupon','ゴールドクーポン','Coupon or','القسيمة الذهبية']
        :['Silver coupon','シルバークーポン','Coupon argent','القسيمة الفضية']);
      assert.deepEqual(cards.map(t=>t.dir),['ltr','ltr','ltr','rtl']);
      assert.equal(cards[0].amount,'$50');assert.equal(cards[0].minimum,'Min. $199');
      assert.equal(cards[0].description,'$50 Coupon (min. spend $199)');
      assert.match(cards[1].amount,/[￥¥]1,000/);assert.match(cards[1].minimum,/[￥¥]4,900以上で利用可/);
      assert.match(cards[2].amount,/12\s*€/);assert.match(cards[2].minimum,/65\s*€/);
      assert.match(cards[3].minimum,/بحد أدنى/);
    }
    assert.deepEqual(result.rows.map(([state])=>state),['expired','exhausted','unavailable']);
    assert.match(result.rows[0][1],/5\s*€.*30\s*€.*0,5\s*%/s);
    assert(result.emptyPool);
    assert.equal(result.staleExpiryTimers,0);
    assert.match(result.preview,/12:00.*18:00.*Montant ou minimum du bon à confirmer/s);
    assert.equal(result.draftCountdown,undefined);
    assert.match(result.win,/5\s*€.*30\s*€.*Bon de démonstration.*sur une sélection d’articles.*13:00/is);
    assert.equal(result.expired,'expired');
    assert.equal(result.awardCountdowns,1);
    assert.match(result.legacy,/^Reward earned\$5 Coupon/);
    assert.equal(result.legacyTitle,'Members: $50 on orders of $199');
    assert.equal(result.productPrice,'$1');
    assert.match(result.gift,/gift/i);
    assert.match(result.precise,/1\.125.*3\.125/);
    assert.equal(result.miss,'Le look reste enregistré.');
    console.log('PASS: localized prize pool, draft target time, coupon terms and expiry, legacy and generic rewards, miss copy');
  }finally{
    await browser.close();
  }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
