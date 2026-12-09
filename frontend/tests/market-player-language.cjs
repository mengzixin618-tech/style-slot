const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {startStudioService,routeStudioApi,dismissAutomaticGuide}=require('./studio-service.cjs');

const navigation={
  fr:'Cabine',en:'Fitting room',ar:'غرفة القياس',es:'Probador',ja:'試着室',zh:'试衣间','zh-hant':'試衣間',
  de:'Umkleidekabine',pt:'Provador',it:'Camerino',id:'Ruang pas',ko:'피팅룸',nl:'Paskamer',pl:'Przymierzalnia',
  sv:'Provrum',th:'ห้องลองเสื้อ',he:'חדר מדידה',ms:'Bilik persalinan',vi:'Phòng thử đồ',hi:'फिटिंग रूम',fil:'Silid-sukatan',
};

async function checkLanguage(page,locale){
  const language=locale.startsWith('zh-Hant')?'zh-hant':locale.split('-')[0];
  try{
    await page.waitForFunction(loc=>!document.documentElement.hasAttribute('data-loading-language') &&
      document.documentElement.lang===loc && document.documentElement.dir &&
      document.querySelector('#lang').textContent.startsWith(loc.toUpperCase()+' ·'),locale,{timeout:15000});
  }catch(error){
    const state=await page.evaluate(()=>({lang:document.documentElement.lang,
      button:document.querySelector('#lang')?.textContent,status:document.querySelector('#status')?.textContent}));
    throw Error('Expected '+locale+' at '+page.url()+'; rendered '+JSON.stringify(state),{cause:error});
  }
  const result=await page.evaluate(()=>({
    nav:document.querySelector('nav').getAttribute('aria-label'),
    picker:document.querySelector('[data-i=chooseCharacter]').textContent,
    wardrobe:document.querySelector('#wardrobe-tab [data-i]').textContent,
    wardrobeHeading:document.querySelector('#wardrobe-heading').textContent,
    dir:document.documentElement.dir,
  }));
  assert.equal(result.nav,navigation[language],locale+' navigation');
  assert.equal(result.dir,['ar','he'].includes(language)?'rtl':'ltr',locale+' direction');
  assert(result.picker && result.wardrobe);
  if(language==='zh-hant'){
    assert.equal(result.wardrobeHeading,'商品衣櫥');
    assert.equal(result.picker,'選擇試衣角色');
  }else if(!['en','zh'].includes(language)){
    assert(!['Choose a fitting character','选择试衣角色'].includes(result.picker),locale+' character picker');
    assert.equal(result.wardrobe,result.wardrobeHeading,locale+' wardrobe');
  }
}

async function checkInviteLanguage(page,locale){
  await page.waitForFunction(expected=>{
    const input=document.querySelector('#invite-link');
    return input.value&&new URL(input.value).searchParams.get('lang')===expected;
  },locale);
  assert.equal(await page.locator('#invite-link').getAttribute('dir'),'ltr');
  const key=locale==='pt-PT'?locale:locale.startsWith('zh-Hant')?'zh-hant':locale.split('-')[0];
  if(['en','zh'].includes(key))return;
  const {ui}=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/locales',key+'.json'),'utf8'));
  assert.equal(await page.locator('#invite-quota-label').textContent(),ui.inviteDrawsEarned,locale+' invite quota');
  assert.equal(await page.locator('#invite-next').textContent(),ui.invitePerFriend,locale+' invite rule');
  assert.equal(await page.locator('#pack-copy-invite').textContent(),ui.copyInvite,locale+' copy invite');
}

async function run(){
  const service=await startStudioService();
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,headless:true});
    const context=await browser.newContext({viewport:{width:1180,height:850},reducedMotion:'reduce'});
    await routeStudioApi(context,service.base,service.api);
    await dismissAutomaticGuide(context);
    await context.route('https://**',r=>r.abort());
    const headers={'X-Admin-Token':service.token};
    const request=async(method,route,data)=>{
      const res=await context.request[method](service.api+route,{headers,data});
      assert(res.ok(),await res.text());return res.json();
    };
    const {markets}=await request('get','/api/admin/market-research');
    const requested=process.env.CHECK_MARKETS?.split(',');
    const sites=markets.filter(m=>m.configurable&&(!requested||requested.includes(m.region)));
    const priceSites=new Set(fs.readFileSync(path.join(__dirname,'../../configs/sites.csv'),'utf8').trim()
      .split(/\r?\n/).slice(1).map(line=>line.split(',')[0]));
    const seed=(await request('get','/api/admin/activities')).activity_id;
    const prizeMarkets=new Set(['US','FR','JP','AE','MX','AU','SG']);
    const ids=new Map();
    for(const site of sites){
      const fiveTiers=priceSites.has(site.region);
      const {config,details}=await request('post','/api/admin/studio/compose',{
        intent:'generate',market:site.region,input_text:fiveTiers?'创建五档奖池':'',
      });
      assert.equal(config.default_locale,site.default_locale);
      Object.assign(config.time_window,{start:'2026-12-01T00:00',end:'2026-12-31T23:59'});
      details.node_confirmed=true;details.audience='all';
      for(const tier of config.tiers){
        tier.probability??=.1;tier.stock_total??=30;
        // In the isolated test database, exercise an actual win in each established market.
        if(prizeMarkets.has(site.region))tier.probability=Number(tier.prize_id==='T2_GOLD');
        tier.reward.value??=tier.prize_id==='T2_GOLD'?10:5;
        if(tier.reward.type==='coupon'){
          tier.reward.min_spend??=tier.prize_id==='T2_GOLD'?100:50;
          details.coupons[tier.prize_id].validity={mode:'hours',hours:168};
          details.coupons[tier.prize_id].simulated=true;
        }
      }
      const result=await request('post','/api/admin/activities/publish',{config,details,expected_version:0});
      ids.set(site.region,result.activity_id);
    }
    const studio=await context.newPage(),player=await context.newPage();
    await studio.route('**/studio.html*',async route=>{
      const response=await route.fetch();
      const previousMarkup=(await response.text()).replace(/<p><a id="full-preview"[^>]*>[^<]*<\/a><\/p>/,'');
      await route.fulfill({response,body:previousMarkup});
    });
    await studio.goto(service.base+'/studio.html?activity_id='+seed);
    await studio.fill('#token',service.token);await studio.click('#auth button');
    await studio.locator('#workspace:not([hidden]) #target-market option[value=FR]').waitFor({state:'attached'});
    await studio.waitForFunction(()=>!document.querySelector('#workspace').inert);
    const gameErrors=[];
    player.on('pageerror',e=>gameErrors.push(e.message));
    await player.addInitScript(()=>localStorage.setItem('style-slot.ai-photo.v1.language','zh'));
    const failures=[];
    let secondary=0;
    // Start in France to exercise the reported US -> FR change, then reuse the same browser.
    sites.sort((a,b)=>Number(b.region==='FR')-Number(a.region==='FR'));
    for(const site of sites){
      const {region,default_locale:locale}=site;
      try{
        await studio.selectOption('#target-market',region);
        await studio.waitForFunction(r=>document.querySelector('#connection').textContent.startsWith(r+' · ') &&
          !document.querySelector('.workspace-toolbar').inert,region);
        await studio.click('#open-preview');
        const preview=studio.locator('#full-preview');
        const href=new URL(await preview.getAttribute('href'));
        assert.equal(href.searchParams.get('market'),region);assert(href.searchParams.has('studio_preview'));
        const previewLocale=await studio.locator('#default-locale').inputValue();
        assert.equal(href.searchParams.get('lang'),previewLocale);
        const link=await studio.locator('#game-link').getAttribute('href');
        if(region!== 'US')assert.equal(link,href.href);
        await player.goto(href.href);await checkLanguage(player,previewLocale);
        await studio.click('#close-preview');
      }catch(error){
        failures.push(region+' draft '+error.message);
        if(await studio.locator('#preview-dialog').evaluate(el=>el.open))await studio.click('#close-preview');
      }
    }
    for(const site of sites){
      const {region,default_locale:locale}=site;
      try{
        const id=ids.get(region);
        await studio.selectOption('#workspace-activity',id);
        await studio.waitForFunction(id=>document.querySelector('#connection').textContent.includes(id)&&!document.querySelector('#workspace').inert,id);
        const href=await studio.locator('#workspace-player').getAttribute('href');
        assert.equal(new URL(href).searchParams.get('activity_id'),id);
        if(region==='AE'){
          await studio.click('#open-preview');
          await player.goto(await studio.locator('#full-preview').getAttribute('href'));
          await checkLanguage(player,locale);
          if(await player.locator('#character-picker').evaluate(el=>el.open)){
            await player.locator('#characters [data-character="0"]').click();await player.click('#confirm-character');
          }
          const before=await request('get','/api/admin/activities/stats?activity_id='+id);
          await player.click('#campaign-offers [data-prize=T3_SILVER] button');
          await player.locator('#prize-dialog[open] .ticket-3').waitFor();
          await player.click('#prize-continue');
          await player.click('#shuffle');await player.click('#reveal-tags');
          await player.locator('#prize-dialog[open] .ticket-2').waitFor();
          await player.click('#prize-continue');await player.locator('#roast-dialog[open]').waitFor();
          assert.deepEqual(await request('get','/api/admin/activities/stats?activity_id='+id),before);
          await studio.click('#close-preview');
        }
        await player.goto(href);await checkLanguage(player,locale);
        assert(await player.locator('#draft-campaign-copy').isHidden(),region+' automatic heading');
        const drawStyle=await player.locator('#shuffle').evaluate(el=>{
          const style=getComputedStyle(el);
          return {label:el.textContent.trim(),background:style.backgroundColor,text:style.color};
        });
        assert(drawStyle.label&&drawStyle.text!==drawStyle.background,region+' draw label and contrast');
        assert.equal(await player.locator('#campaign-offers').getAttribute('lang'),locale);
        if(priceSites.has(region)){
          assert.equal(await player.locator('#campaign-offers [data-prize]').count(),5);
          await checkInviteLanguage(player,locale);
        }
        assert.equal(await player.locator('#campaign-name').isVisible(),true);
        if(await player.locator('#character-picker').evaluate(el=>el.open)){
          await player.locator('#characters [data-character="0"]').click();await player.click('#confirm-character');
        }
        if(region==='AE'){
          const [model,bag,left,right]=await Promise.all(['#stage','#pack-view','#avatar-left','#avatar-right'].map(s=>player.locator(s).boundingBox()));
          assert(model.x<bag.x && left.x<right.x,'AE model, bag and left/right controls');
          assert.equal(await player.locator('#campaign-offers').getAttribute('dir'),'rtl');
        }
        if(region==='FR'&&process.env.MARKET_SCREENSHOT){
          fs.mkdirSync(path.dirname(process.env.MARKET_SCREENSHOT),{recursive:true});
          await player.screenshot({path:process.env.MARKET_SCREENSHOT});
        }
        await player.click('#wardrobe-tab');
        const firstItem=player.locator('#catalog .wardrobe-piece').first();
        const itemName=await firstItem.locator('strong').textContent();
        await firstItem.locator('.wardrobe-detail').click();
        assert.equal(await player.locator('#itemTitle').textContent(),itemName);
        assert((await player.locator('#product-description').textContent()).trim(),region+' item description');
        if(!locale.startsWith('en')){
          const english=await player.evaluate(async id=>{
            const catalogue=await (await fetch('./assets/ai-wardrobe/catalog.json')).json();
            const item=Object.values(catalogue.products).find(p=>String(p.id)===id);
            return [item.en,item.short_en];
          },await firstItem.locator('[data-product-id]').getAttribute('data-product-id'));
          assert(!english.includes(itemName),region+' item name still in English: '+itemName);
        }
        await player.locator('#detail .close').click();
        if(region==='FR'){
          const stale=new URL(href);stale.searchParams.set('lang','zh');
          await player.goto(stale.href);await checkLanguage(player,locale);
          await player.waitForFunction(()=>new URL(location.href).searchParams.get('lang')==='fr-FR');
        }
        if(region==='DE'){
          const legacy=await player.evaluate(async()=>{
            const {pickCampaignCopy}=await import('./client.js');
            const previous={title:'November outfits',subtitle:'Put together a look and see which rewards are in the draw.',
              cta:'Enter the draw',win:'You received a reward.',miss:'No reward this time.'};
            const cfg={default_locale:'de-DE',copy:{'de-DE':previous}};
            const repaired=pickCampaignCopy(cfg,'de-DE');
            previous.title='Unser Winterfest';previous.cta='Jetzt mitmachen';
            return [repaired.title,repaired.cta,pickCampaignCopy(cfg,'de-DE').cta,previous.title];
          });
          assert.deepEqual(legacy,['November-Looks','An der Verlosung teilnehmen','Jetzt mitmachen','Unser Winterfest']);
        }
        for(const loc of site.locales.slice(1)){
          await player.click('#lang');await player.locator('#language-dialog [data-locale="'+loc+'"]').click();
          await checkLanguage(player,loc);secondary++;
          if(priceSites.has(region))await checkInviteLanguage(player,loc);
        }
        if(site.locales.length===1){
          await player.click('#lang');
          assert.equal(await player.locator('#language-dialog [data-locale]').count(),1);
          assert((await player.locator('#language-dialog p').innerText()).trim());
          await player.locator('#language-dialog .close').click();
        }
        if(prizeMarkets.has(region)){
          await player.emulateMedia({reducedMotion:'no-preference'});
          await player.goto(href);await checkLanguage(player,locale);
          await player.click('#prize-drawer summary');
          await player.click('#shuffle');await player.click('#reveal-tags');
          const modal=player.locator('#prize-dialog[open]');
          const impression=modal.locator('.printing-sheet.ticket-2');
          assert.equal(await impression.textContent(),'II');
          await impression.waitFor({state:'detached'});
          const receipt=modal.locator('#prize-reveal .ticket-2');
          await player.locator('#prize-dialog[open]:not([data-engraving])').waitFor();
          await receipt.waitFor();
          const gold=await player.locator('#campaign-offers [data-prize=T2_GOLD] .coupon-value').innerText();
          const amount=await receipt.locator('.ticket-amount').innerText();
          assert(gold.includes(amount),region+' award amount matches the published offers');
          if(['US','MX','SG','AU'].includes(region))assert.match(amount,/^\$\d/);
          assert((await modal.locator('.coupon-row p').count())>=2);
          assert.equal(await modal.locator('#prize-reveal').getAttribute('lang'),locale);
          if(process.env.REWARD_EVIDENCE){
            fs.mkdirSync(process.env.REWARD_EVIDENCE,{recursive:true});
            await player.screenshot({path:path.join(process.env.REWARD_EVIDENCE,region+'-win.png')});
          }
          await modal.locator('#prize-continue').click();await player.locator('#roast-dialog[open]').waitFor();
          await player.emulateMedia({reducedMotion:'reduce'});
        }
      }catch(error){failures.push(region+' published '+error.message);}
    }
    for(const [region,locale] of Object.entries({FR:'fr-FR',US:'en-US',MX:'es-MX',JP:'ja-JP',SG:'en-SG',AU:'en-AU',AE:'ar-AE'})){
      try{
        await player.goto(service.base+'/ai-fitting.html?practice=1&market='+region);await checkLanguage(player,locale);
        if(await player.locator('#character-picker').evaluate(el=>el.open)){
          await player.locator('#characters [data-character="0"]').click();await player.click('#confirm-character');
        }
        await player.evaluate(async region=>{
          const {readState,stateKey}=await import('./game-api.js');
          const state=readState(region);
          state.plays.push({prize_id:'DEMO',created_at:'2020-01-01T00:00:00Z',request_id:'past-day'});
          state.scenario='win';localStorage.setItem(stateKey(region),JSON.stringify(state));
        },region);
        await player.click('#shuffle');await player.click('#reveal-tags');
        const modal=player.locator('#prize-dialog[open]');
        await modal.locator('#prize-reveal > p').waitFor();
        assert((await modal.locator('#prize-reveal > p').innerText()).trim());
        assert.equal(await modal.locator('#prize-reveal').getAttribute('lang'),locale);
        await modal.locator('#prize-continue').click();await player.locator('#roast-dialog[open]').waitFor();
      }
      catch(error){failures.push(region+' practice '+error.message);}
    }
    assert.deepEqual(gameErrors,[]);assert.deepEqual(failures,[]);
    console.log('PASS',sites.length,'market drafts and published games,',sites.filter(s=>priceSites.has(s.region)).length,
      'five-tier markets,',secondary,'alternate languages, 7 practice markets');
  }finally{try{await browser?.close();}finally{service.close();}}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
