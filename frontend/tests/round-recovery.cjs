const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {startStudioService,routeStudioApi,dismissAutomaticGuide}=require('./studio-service.cjs');

async function run(){
  const service=await startStudioService();
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE});
    const headers={'X-Admin-Token':service.token};
    const admin=await browser.newContext();
    const config=(await (await admin.request.get(service.api+'/api/admin/activities',{headers})).json()).config;
    config.activity_id='round_recovery_test';
    config.tiers.forEach((tier,index)=>{tier.probability=index===1?1:0;});
    const published=await admin.request.post(service.api+'/api/admin/activities/publish',{
      headers,data:{config,expected_version:0},
    });
    assert(published.ok(),await published.text());
    await admin.close();

    for(const scenario of ['unknown look','different item order']){
      const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
      try{
        await routeStudioApi(context,service.base,service.api);
        await dismissAutomaticGuide(context);
        const page=await context.newPage();
        const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        let calls=0, refreshes=0, stateReads=0, original, received, readyCatalog=false;
        await page.route('**/assets/ai-wardrobe/catalog.json',async route=>{
          if(received)refreshes++;
          if(!readyCatalog)return route.continue();
          const response=await route.fetch(), catalog=await response.json();
          const look=catalog.looks.find(entry=>entry.id===original.photo_look);
          if(scenario==='unknown look')catalog.looks.push({...look,id:received.photo_look});
          else look.items.reverse();
          await route.fulfill({response,json:catalog});
        });
        page.on('request',request=>{if(new URL(request.url()).pathname==='/api/game/state')stateReads++;});
        await page.route('**/api/game/spin',async route=>{
          if(route.request().method()!=='POST')return route.fallback();
          calls++;
          const response=await route.fetch({url:service.api+'/api/game/spin'});
          assert(response.ok(),await response.text());
          original=await response.json();
          assert(original.coupon_award||original.reward_award);
          received=scenario==='unknown look'?{...original,photo_look:original.photo_look+'-next'}:
            {...original,outfit_items:[...original.outfit_items].reverse()};
          await route.fulfill({response,json:received,headers:{...response.headers(),'access-control-allow-origin':service.base}});
        });
        await page.goto(service.base+'/ai-fitting.html?activity_id='+config.activity_id);
        await page.locator('#characters [data-character="0"]').click();
        await page.click('#confirm-character');
        await page.click('#shuffle');
        await page.locator('#status[data-tone=error]').filter({hasText:'Your result was recorded'}).waitFor();
        assert.equal(calls,1);
        assert.equal(refreshes,1);
        assert(stateReads>=2);
        assert.match(await page.locator('#chance').innerText(),/1/);
        const getReceipt=()=>page.evaluate(()=>Object.entries(localStorage)
          .filter(([key,value])=>key.endsWith('.pending')&&value).map(([,value])=>JSON.parse(value))[0]);
        const receipt=await getReceipt();
        assert.equal(receipt.request_id,original.request_id);
        assert.deepEqual(receipt.confirmed,received);
        assert(await page.locator('#shuffle').isDisabled());
        await page.click('#round-awards');
        await page.locator('#campaign-awards [data-prize="'+original.prize_id+'"]').waitFor();

        await page.reload();
        await page.locator('#round-sync:enabled').waitFor();
        assert.equal((await getReceipt()).confirmed.play_id,original.play_id);
        assert.equal(calls,1);
        readyCatalog=true;
        await page.click('#round-sync');
        await page.click('#reveal-tags');
        await page.locator('#prize-dialog[open]').waitFor();
        await page.click('#prize-continue');
        await page.locator('#roast-dialog[open]').waitFor();
        assert.equal(calls,1);
        assert.equal(await getReceipt(),undefined);
        const user=await page.evaluate(()=>localStorage.getItem('style-slot.player.v1'));
        const state=await (await context.request.get(service.api+'/api/game/state?'+
          new URLSearchParams({user_id:user,activity_id:config.activity_id}))).json();
        assert.equal(state.used_chances,1);
        assert.deepEqual(errors,[]);
        console.log('PASS',scenario,'refreshes the catalogue, retains the award and records one debit across reload and recovery');
      }finally{await context.close();}
    }
  }finally{
    await browser?.close();
    service.close();
  }
}

run().catch(error=>{console.error(error);process.exitCode=1;});
