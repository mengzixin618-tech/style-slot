// Runs against an isolated activity and in-memory database.
const assert = require('node:assert/strict');
const {mkdirSync,statSync} = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {startStudioService, routeStudioApi} = require('./studio-service.cjs');

async function run() {
  const service = await startStudioService();
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE});
    const desktop = await browser.newContext({viewport:{width:1440,height:900}, reducedMotion:'reduce'});
    await routeStudioApi(desktop,service.base,service.api);
    const admin = {headers:{'X-Admin-Token':service.token}};
    const config = (await (await desktop.request.get(service.api+'/api/admin/activities',admin)).json()).config;
    Object.assign(config,{activity_id:'guide_fr_test',region:'FR',locales:['fr-FR','en','ar','zh'],default_locale:'fr-FR'});
    config.time_window={start:'2026-12-01T00:00:00+01:00',end:'2026-12-31T23:59:00+01:00',timezone:'Europe/Paris'};
    for(const tier of config.tiers) if(tier.reward.currency) tier.reward.currency='EUR';
    config.copy['fr-FR']={...config.copy.en,title:'Atelier de style',cta:'Jouer'};
    const invalid = structuredClone(config);
    invalid.gameplay_rules.onboarding='unavailable-version';
    const rejected=await desktop.request.post(service.api+'/api/admin/activities/validate',{...admin,data:{config:invalid}});
    assert.equal(rejected.ok(),false);
    const seed = await desktop.request.post(service.api+'/api/admin/activities/publish',{...admin,data:{config,expected_version:0}});
    assert(seed.ok(),await seed.text());
    const ops = await desktop.newPage();
    const errors=[];
    const observe=page=>{page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));};
    observe(ops);
    await ops.goto(service.base+'/studio.html?activity_id='+config.activity_id);
    await ops.fill('#token',service.token);
    await ops.click('#auth button');
    await ops.waitForFunction(()=>!document.querySelector('#workspace').hidden && !document.querySelector('#workspace').inert);
    assert.equal(await ops.inputValue('#target-market'),'FR');
    const research=await (await desktop.request.get(service.api+'/api/admin/market-research',admin)).json();
    const locales=research.markets.filter(m=>m.configurable).flatMap(m=>m.locales);
    const mediaKeys=await ops.evaluate(async locales=>{
      const {recordingLanguage}=await import('/onboarding.js');
      return [...new Set(locales.map(recordingLanguage))];
    },locales);
    for(const key of mediaKeys){
      assert(key,'Every configurable market has a localized guide');
      for(let i=1;i<=4;i++)for(const ext of ['mp4','webp']){
        assert(statSync(path.join(__dirname,'../assets/onboarding/v1',key,i+'.'+ext)).size>0);
      }
    }
    const group = name=>ops.locator('#group-'+name).evaluate(d=>{d.open=true;});
    await group('language');
    assert.equal(await ops.isChecked('#guide-enabled'),false);
    const baseUrl=service.base+'/ai-fitting.html?activity_id='+config.activity_id;
    const player=await desktop.newPage();observe(player);
    await player.goto(baseUrl);
    await player.waitForSelector('#character-picker[open]');
    assert(await player.isHidden('#guide-entry'));

    const shot=async(page,name)=>{
      if(!process.env.STYLE_SLOT_GUIDE_OUTPUT)return;
      mkdirSync(process.env.STYLE_SLOT_GUIDE_OUTPUT,{recursive:true});
      await page.screenshot({path:path.join(process.env.STYLE_SLOT_GUIDE_OUTPUT,name+'.png')});
    };
    const guide=p=>p.locator('dialog.onboarding[open]');
    const atStep=(p,i)=>p.waitForFunction(i=>document.querySelector('.guide-steps [aria-current=step]')?.textContent===String(i),i);
    const ready=p=>p.waitForFunction(()=>document.querySelector('.onboarding[open] video')?.readyState>=2);
    const publish=async()=>{
      await group('publish');
      await ops.click('#validate-draft');
      await ops.waitForSelector('#preview-dialog[open]');
      await ops.click('#publish');
      await ops.waitForFunction(()=>!document.querySelector('#workspace').inert&&document.querySelector('#ops-status').textContent.includes('已发布'));
    };
    await ops.check('#guide-enabled');
    await ops.click('#save-top');
    await ops.waitForFunction(()=>!document.querySelector('#workspace').inert);
    await ops.uncheck('#guide-enabled');
    await group('publish');await ops.click('#restore-draft');await group('language');
    assert(await ops.isChecked('#guide-enabled'));
    await ops.click('#guide-preview');await ready(ops);
    assert.equal(await guide(ops).getAttribute('lang'),'fr-FR');
    await ops.click('.guide-next');
    await ops.selectOption('.guide-locales','ar');
    await ops.waitForSelector('.onboarding[dir=rtl]');
    await atStep(ops,2);await ready(ops);
    await shot(ops,'运营端-阿拉伯语预览');
    await ops.click('.guide-close');
    const draftUrl=await ops.locator('#full-preview').getAttribute('href');
    await player.goto(draftUrl);await ready(player);assert.equal(await guide(player).getAttribute('lang'),'ar');
    await publish();
    const state=async()=>(await desktop.request.get(service.api+'/api/game/state?activity_id='+config.activity_id+'&user_id=qa')).json();
    const enabled=await state();
    assert.equal(enabled.config.gameplay_rules.onboarding,'v1');
    assert.deepEqual(enabled.config.locales,config.locales);
    await player.goto(baseUrl);await ready(player);
    assert.equal(await guide(player).getAttribute('lang'),'fr-FR');
    assert.equal(await player.locator('.onboarding video').evaluate(v=>v.paused),true);
    await player.click('.guide-next');await ready(player);
    await player.click('.guide-motion');
    await player.waitForFunction(()=>document.querySelector('.onboarding video').currentTime>.25);
    await shot(player,'桌面-法语开包');
    await player.keyboard.press('ArrowRight');await atStep(player,3);
    await player.selectOption('.guide-locales','en');await player.waitForSelector('.onboarding[lang=en]');await ready(player);
    assert.equal(await player.getAttribute('html','lang'),'en');await atStep(player,3);
    await player.keyboard.press('Escape');await player.waitForSelector('#character-picker[open]');
    await player.click('[data-character="0"]');await player.click('#confirm-character');
    await player.click('#lang');await player.click('#language-dialog [data-locale="fr-FR"]');
    await player.click('#guide-entry');await ready(player);assert.equal(await guide(player).getAttribute('lang'),'fr-FR');
    await player.click('.guide-close');await player.reload();await player.waitForSelector('#guide-entry');
    assert.equal(await guide(player).count(),0);

    const mobile=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
    await routeStudioApi(mobile,service.base,service.api);
    const phone=await mobile.newPage();observe(phone);
    await phone.goto(baseUrl+'&lang=zh');await ready(phone);
    await phone.waitForFunction(()=>document.querySelector('.onboarding video').currentTime>.15);
    const cdp=await mobile.newCDPSession(phone);
    const swipe=async direction=>{
      const box=await phone.locator('.guide-media').boundingBox();
      const x=box.x+box.width*(direction<0?.8:.2),y=box.y+box.height*.45;
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      for(let dx=12;dx<=96;dx+=12){
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*direction,y}]});
      }
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    await swipe(-1);
    await atStep(phone,2);await ready(phone);
    await phone.waitForFunction(()=>document.querySelector('.onboarding video').ended);
    assert.equal(await phone.textContent('.guide-motion'),'重播');
    await phone.tap('.guide-motion');await phone.waitForFunction(()=>!document.querySelector('.onboarding video').paused);
    await shot(phone,'手机-中文开包');
    await phone.selectOption('.guide-locales','ar');await phone.waitForSelector('.onboarding[dir=rtl]');await atStep(phone,2);
    await ready(phone);await shot(phone,'手机-阿拉伯语引导');
    for(const size of [{width:320,height:568},{width:390,height:844}]){
      await phone.setViewportSize(size);
      assert(await phone.evaluate(()=>{const d=document.querySelector('.onboarding'),r=d.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&d.scrollWidth<=d.clientWidth+1;}));
    }
    await phone.route('**/assets/onboarding/v1/ar/3.mp4',r=>r.fulfill({status:404,body:''}));
    await swipe(1);await atStep(phone,3);
    await phone.waitForFunction(()=>document.querySelector('.guide-motion').hidden && !document.querySelector('.guide-poster').hidden);
    assert.equal(await guide(phone).getAttribute('lang'),'ar');
    await phone.tap('.guide-next');await atStep(phone,4);await ready(phone);
    await phone.tap('.guide-next');await phone.waitForSelector('#character-picker[open]');
    const unplayed=(await (await desktop.request.get(service.api+'/api/game/state?activity_id='+config.activity_id+'&user_id='+await phone.evaluate(()=>localStorage.getItem('style-slot.player.v1')))).json());
    assert.equal(unplayed.used_chances,0);

    await group('language');await ops.uncheck('#guide-enabled');await publish();
    await phone.reload();await phone.waitForSelector('#character-picker[open]');
    assert(await phone.isHidden('#guide-entry'));assert.equal(await guide(phone).count(),0);
    const disabled=await state();assert.equal(disabled.config.gameplay_rules.onboarding,undefined);
    const rollback=await desktop.request.post(service.api+'/api/admin/activities/rollback',{...admin,
      data:{activity_id:config.activity_id,version:enabled.config_version,expected_version:disabled.config_version}});
    assert(rollback.ok(),await rollback.text());
    assert.equal((await state()).config.gameplay_rules.onboarding,'v1');
    assert.deepEqual(errors,[]);
    console.log('PASS studio draft, locale preview, publish/disable, desktop, touch, RTL, reduced motion, replay and missing media');
  } finally {await browser?.close();service.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
