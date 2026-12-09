// Runs against an isolated activity and in-memory database.
const assert = require('node:assert/strict');
const {mkdirSync,readFileSync,statSync} = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {startStudioService, routeStudioApi} = require('./studio-service.cjs');
const assets=path.join(__dirname,'../assets/onboarding/v1');

async function run() {
  const service = await startStudioService();
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE});
    const desktop = await browser.newContext({viewport:{width:1440,height:900}, reducedMotion:'reduce'});
    await routeStudioApi(desktop,service.base,service.api);
    const admin = {headers:{'X-Admin-Token':service.token}};
    const config = (await (await desktop.request.get(service.api+'/api/admin/activities',admin)).json()).config;
    assert.equal(config.gameplay_rules.onboarding,'v1');
    Object.assign(config,{activity_id:'guide_fr_test',region:'FR',locales:['fr-FR','en','ar','zh','ja-JP'],default_locale:'fr-FR'});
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
    const expectedKeys=['zh','en','zh-hant','fr','es','de','ar','he','ja','ko','pt','pt-PT','it','nl','pl','sv','id','ms','vi','th','hi','fil'];
    assert.deepEqual(mediaKeys.sort(),expectedKeys.sort());
    assert.equal(await ops.evaluate(async()=> (await import('/onboarding.js')).recordingLanguage('pt_PT')),'pt-PT');
    for(const key of expectedKeys.filter(key=>!['en','zh'].includes(key))){
      const {guide:copy,ui}=JSON.parse(readFileSync(path.join(__dirname,'../assets/locales',key+'.json'),'utf8'));
      assert.deepEqual(copy.steps.map(step=>step.length),[2,4,4,2,2],key);
      assert.equal(copy.mediaCopy.length,3,key);
      assert.match(copy.steps[2][1],/\{reveal\}/,key);
      const text=['title','back','next','done','play','pause','replay'].map(field=>copy[field]);
      text.push(...copy.steps.flat(),...copy.mediaCopy,...['drawCost','freeRibbon','roundRecorded','syncRound','close','undoRemoval','winHeading','viewResult','grandPrizeLabel'].map(field=>ui[field]));
      assert(text.every(value=>typeof value==='string'&&value.trim()&&!/\?{2,}/.test(value)),key);
    }
    for(const device of ['desktop','mobile'])for(const key of expectedKeys){
      for(const clip of ['1','2a','2b','3a','3b','4','5'])for(const ext of ['mp4','webp']){
        assert(statSync(path.join(assets,device,key,clip+'.'+ext)).size>0);
      }
    }
    const group = name=>ops.locator('#group-'+name).evaluate(d=>{d.open=true;});
    await group('language');
    assert.equal(await ops.isChecked('#guide-enabled'),true);
    const baseUrl=service.base+'/ai-fitting.html?activity_id='+config.activity_id;
    const player=await desktop.newPage();observe(player);
    const previousSeen='style-slot.ai-photo.v1.guide.FR.'+config.activity_id+'.v1';
    await player.addInitScript(key=>{
      localStorage.setItem(key,'seen');
      localStorage.setItem(key+'.5step','seen');
      localStorage.setItem(key+'.5step-v2','seen');
    },previousSeen);
    const shot=async(page,name)=>{
      if(!process.env.STYLE_SLOT_GUIDE_OUTPUT)return;
      mkdirSync(process.env.STYLE_SLOT_GUIDE_OUTPUT,{recursive:true});
      await page.screenshot({path:path.join(process.env.STYLE_SLOT_GUIDE_OUTPUT,name+'.png')});
    };
    const guide=p=>p.locator('dialog.onboarding[open]');
    const atStep=(p,i)=>p.waitForFunction(i=>document.querySelector('.guide-steps [aria-current=step]')?.textContent===String(i),i);
    const ready=p=>p.waitForFunction(()=>{
      const videos=[...document.querySelectorAll('.onboarding[open] video')];
      return videos.length&&videos.every(video=>video.readyState>=2);
    });
    const centeredEntry=async(page,title)=>{
      const button=page.locator('#guide-entry');
      assert.equal(await button.innerText(),title);
      const geometry=await button.evaluate(el=>{
        const range=document.createRange();range.selectNodeContents(el);
        const text=range.getBoundingClientRect(),box=el.getBoundingClientRect();
        const mid=(rect,axis,size)=>rect[axis]+rect[size]/2;
        return {x:Math.abs(mid(text,'x','width')-mid(box,'x','width')),
          y:Math.abs(mid(text,'y','height')-mid(box,'y','height')),
          overflow:document.documentElement.scrollWidth>innerWidth,
          sticky:document.querySelector('header').offsetHeight+document.querySelector('.mode-bar').offsetHeight,
          width:innerWidth};
      });
      assert(geometry.x<=1.5&&geometry.y<=1.5,JSON.stringify(geometry));
      assert(!geometry.overflow&&(geometry.width>760||geometry.sticky<=125),JSON.stringify(geometry));
    };
    const split=async(page,device,locale,step,fit=false)=>{
      await ready(page);
      const metrics=await guide(page).evaluate((dialog,{device,locale,step})=>{
        const tiles=[...dialog.querySelectorAll('.guide-clip')];
        const media=dialog.querySelector('.guide-media');
        const clips=tiles.map(tile=>tile.dataset.clip);
        const urls=tiles.map(tile=>tile.querySelector('.guide-poster').getAttribute('src'));
        const ratios=tiles.map(tile=>{
          const video=tile.querySelector('video');
          const bounds=tile.querySelector('.guide-clip-frame').getBoundingClientRect();
          return Math.abs(bounds.width/bounds.height-video.videoWidth/video.videoHeight)<.02;
        });
        return {layout:media.dataset.layout,device:media.dataset.device,clips,ratios,
          urls:urls.every((url,i)=>url.endsWith('/'+device+'/'+locale+'/'+step+['a','b'][i]+'.webp')),
          scroll:dialog.scrollHeight-dialog.clientHeight,
          overflow:dialog.scrollWidth>dialog.clientWidth+1};
      },{device,locale,step});
      assert.equal(metrics.layout,'split');assert.equal(metrics.device,device);
      assert.deepEqual(metrics.clips,[step+'a',step+'b']);
      assert(metrics.urls&&metrics.ratios.every(Boolean)&&!metrics.overflow);
      if(fit)assert(metrics.scroll<=1,'Split clips should fit vertically: '+JSON.stringify(metrics));
    };
    const publish=async()=>{
      await group('publish');
      await ops.click('#validate-draft');
      await ops.waitForSelector('#preview-dialog[open]');
      await ops.click('#publish');
      await ops.waitForFunction(()=>!document.querySelector('#workspace').inert&&document.querySelector('#ops-status').textContent.includes('已发布'));
    };
    await player.goto(baseUrl);
    await ready(player);
    assert.equal(await guide(player).locator('.guide-steps button').count(),5);
    await ops.click('#save-top');
    await ops.waitForFunction(()=>!document.querySelector('#workspace').inert);
    await ops.uncheck('#guide-enabled');
    await group('publish');await ops.click('#restore-draft');await group('language');
    assert(await ops.isChecked('#guide-enabled'));
    await ops.click('#guide-preview');await ready(ops);
    assert.equal(await guide(ops).getAttribute('lang'),'fr-FR');
    assert.match(await guide(ops).locator('.guide-poster').getAttribute('src'),/\/desktop\/fr\/1\.webp$/);
    await ops.click('.guide-next');
    await ops.selectOption('.guide-locales','ja-JP');
    await ops.waitForSelector('.onboarding[lang="ja-JP"]');await atStep(ops,2);
    await split(ops,'desktop','ja',2);
    assert.match(await guide(ops).locator('.guide-heading').innerText(),/コーデパック/);
    await ops.selectOption('.guide-locales','ar');
    await ops.waitForSelector('.onboarding[dir=rtl]');
    await atStep(ops,2);await split(ops,'desktop','ar',2);
    await shot(ops,'运营端-阿拉伯语预览');
    await ops.click('.guide-close');
    const draftUrl=await ops.locator('#full-preview').getAttribute('href');
    await player.goto(draftUrl);await ready(player);assert.equal(await guide(player).getAttribute('lang'),'ar');
    const state=async()=>(await desktop.request.get(service.api+'/api/game/state?activity_id='+config.activity_id+'&user_id=qa')).json();
    const enabled=await state();
    assert.equal(enabled.config.gameplay_rules.onboarding,'v1');
    assert.deepEqual(enabled.config.locales,config.locales);
    await player.goto(baseUrl);await ready(player);
    assert.equal(await guide(player).getAttribute('lang'),'fr-FR');
    assert.equal(await guide(player).locator('.guide-steps button').count(),5);
    assert.equal(await player.locator('.onboarding video').evaluate(v=>v.paused),true);
    await player.click('.guide-next');await split(player,'desktop','fr',2,true);
    assert.deepEqual(await player.locator('.onboarding video').evaluateAll(videos=>videos.map(v=>v.paused)),[true,true]);
    await player.click('.guide-motion');
    await player.waitForFunction(()=>[...document.querySelectorAll('.onboarding video')].every(video=>video.currentTime>.25));
    assert(await player.locator('.onboarding video').evaluateAll(([a,b])=>Math.abs(a.currentTime-b.currentTime)<.20));
    await player.click('.guide-motion');
    assert.deepEqual(await player.locator('.onboarding video').evaluateAll(videos=>videos.map(v=>v.paused)),[true,true]);
    await shot(player,'桌面-法语开包');
    await player.keyboard.press('ArrowRight');await atStep(player,3);
    assert.match(await guide(player).locator('.guide-instruction').innerText(),/gros lot/);
    await player.selectOption('.guide-locales','en');await player.waitForSelector('.onboarding[lang=en]');await ready(player);
    assert.equal(await player.getAttribute('html','lang'),'en');await atStep(player,3);
    assert.match(await guide(player).locator('.guide-instruction').innerText(),/chance to win a grand prize/);
    assert.deepEqual(await guide(player).locator('.guide-clip-title span:last-child').allTextContents(),[
      'Flip tags one by one','Tap “Reveal all” at once',
    ]);
    await centeredEntry(player,'How to play');
    await split(player,'desktop','en',3,true);
    const mobileRequests=[];
    player.on('request',req=>{if(req.url().includes('/v1/mobile/en/')&&req.url().endsWith('.mp4'))mobileRequests.push(req.url());});
    await player.setViewportSize({width:390,height:844});
    await guide(player).locator('.guide-media[data-device=mobile]').waitFor();
    await split(player,'mobile','en',3);
    assert(mobileRequests.some(url=>url.endsWith('/3a.mp4'))&&mobileRequests.some(url=>url.endsWith('/3b.mp4')));
    await player.setViewportSize({width:1280,height:800});
    await guide(player).locator('.guide-media[data-device=desktop]').waitFor();
    await split(player,'desktop','en',3,true);
    await player.click('.guide-next');await atStep(player,4);await ready(player);
    assert.match(await guide(player).locator('.guide-instruction').innerText(),/Wardrobe/);
    await player.click('.guide-next');await atStep(player,5);await ready(player);
    assert.match(await guide(player).locator('.guide-instruction').innerText(),/save, download or share/);
    await player.keyboard.press('Escape');await player.waitForSelector('#character-picker[open]');
    assert.equal(await player.evaluate(key=>localStorage.getItem(key+'.5step-v3'),previousSeen),'seen');
    await player.click('[data-character="0"]');await player.click('#confirm-character');
    await player.click('#lang');await player.click('#language-dialog [data-locale="fr-FR"]');
    await player.click('#guide-entry');await ready(player);assert.equal(await guide(player).getAttribute('lang'),'fr-FR');
    await player.click('.guide-close');await player.reload();await player.waitForSelector('#guide-entry');
    assert.equal(await guide(player).count(),0);

    const mobile=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
    await routeStudioApi(mobile,service.base,service.api);
    const phone=await mobile.newPage();observe(phone);
    await phone.goto(baseUrl+'&lang=zh');await ready(phone);
    await centeredEntry(phone,'新手指引');
    await phone.waitForFunction(()=>document.querySelector('.onboarding video').currentTime>.15);
    const cdp=await mobile.newCDPSession(phone);
    const swipe=async direction=>{
      const box=await phone.locator('.guide-clip-frame').first().boundingBox();
      const x=box.x+box.width*(direction<0?.8:.2),y=box.y+box.height*.45;
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      for(let dx=12;dx<=96;dx+=12){
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*direction,y}]});
      }
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    await swipe(-1);
    await atStep(phone,2);await split(phone,'mobile','zh',2);
    await phone.evaluate(()=>{
      const videos=[...document.querySelectorAll('.onboarding video')];
      let endedAt;
      for(const video of videos){
        video.addEventListener('ended',()=>{
          if(videos.every(item=>item.ended))endedAt=performance.now();
        },{once:true});
        video.addEventListener('playing',()=>{
          if(endedAt&&window.guideLoopWait==null)window.guideLoopWait=performance.now()-endedAt;
        });
        video.currentTime=video.duration-.18;
      }
    });
    await phone.waitForFunction(()=>window.guideLoopWait!=null);
    const wait=await phone.evaluate(()=>window.guideLoopWait);
    assert(wait>=1150&&wait<=1700,'Unexpected loop duration: '+wait);
    await phone.evaluate(()=>{
      for(const video of document.querySelectorAll('.onboarding video'))video.currentTime=video.duration-.18;
    });
    await phone.waitForFunction(()=>[...document.querySelectorAll('.onboarding video')].every(video=>video.ended));
    await phone.tap('.guide-motion');
    await phone.waitForFunction(()=>[...document.querySelectorAll('.onboarding video')].every(video=>video.paused));
    await phone.waitForTimeout(1300);
    assert.deepEqual(await phone.locator('.onboarding video').evaluateAll(videos=>videos.map(v=>v.paused)),[true,true]);
    await phone.tap('.guide-motion');await phone.waitForFunction(()=>!document.querySelector('.onboarding video').paused);
    await shot(phone,'手机-中文开包');
    await phone.selectOption('.guide-locales','ar');await phone.waitForSelector('.onboarding[dir=rtl]');await atStep(phone,2);
    await split(phone,'mobile','ar',2,true);await shot(phone,'手机-阿拉伯语引导');
    for(const size of [{width:320,height:568},{width:390,height:844}]){
      await phone.setViewportSize(size);
      assert(await phone.evaluate(()=>{const d=document.querySelector('.onboarding'),r=d.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&d.scrollWidth<=d.clientWidth+1;}));
      await centeredEntry(phone,'طريقة اللعب');
    }
    await phone.route('**/assets/onboarding/v1/mobile/ar/3a.mp4',r=>r.fulfill({status:404,body:''}));
    await swipe(1);await atStep(phone,3);
    const failed=phone.locator('.guide-clip[data-clip="3a"][data-state=failed]');
    await failed.waitFor();
    assert(await failed.locator('.guide-poster').isVisible());
    await phone.locator('.guide-clip[data-clip="3b"][data-state=ready]').waitFor();
    assert(await phone.locator('.guide-motion').isEnabled());
    assert.equal(await guide(phone).getAttribute('lang'),'ar');
    await failed.locator('.guide-fallback').waitFor();
    await phone.unroute('**/assets/onboarding/v1/mobile/ar/3a.mp4');
    await failed.locator('.guide-retry').tap();await split(phone,'mobile','ar',3);

    const stalled=[];
    const slowChapter='**/assets/onboarding/v1/mobile/ar/4.mp4';
    await phone.route(slowChapter,route=>{stalled.push(route);});
    const loading=phone.locator('.guide-clip[data-state=loading]');
    await phone.tap('.guide-next');await atStep(phone,4);await loading.waitFor();
    assert.match(await phone.locator('.guide-loading').innerText(),/الفيديو/);
    await phone.tap('.guide-back');await atStep(phone,3);await ready(phone);
    await phone.tap('.guide-next');await atStep(phone,4);await loading.waitFor();
    await phone.locator('.guide-clip[data-state=failed]').waitFor({timeout:15000});
    await phone.locator('.guide-fallback').waitFor();
    assert(await phone.locator('.guide-poster').isVisible());
    assert.equal(await guide(phone).getAttribute('dir'),'rtl');
    await phone.unroute(slowChapter);
    await Promise.all(stalled.map(route=>route.abort().catch(()=>{})));
    await phone.tap('.guide-retry');await ready(phone);
    await phone.tap('.guide-next');await atStep(phone,5);await ready(phone);
    await phone.tap('.guide-next');await phone.waitForSelector('#character-picker[open]');
    const unplayed=(await (await desktop.request.get(service.api+'/api/game/state?activity_id='+config.activity_id+'&user_id='+await phone.evaluate(()=>localStorage.getItem('style-slot.player.v1')))).json());
    assert.equal(unplayed.used_chances,0);

    await group('language');await ops.uncheck('#guide-enabled');await publish();
    await phone.reload();await phone.waitForSelector('#character-picker[open]');
    assert(await phone.isHidden('#guide-entry'));assert.equal(await guide(phone).count(),0);
    const disabled=await state();assert.equal(disabled.config.gameplay_rules.onboarding,undefined);
    await group('language');await ops.check('#guide-enabled');await publish();
    assert.equal((await state()).config.gameplay_rules.onboarding,'v1');
    await phone.evaluate(key=>localStorage.removeItem(key+'.5step-v3'),previousSeen);
    await phone.reload();await ready(phone);assert.equal(await guide(phone).locator('.guide-steps button').count(),5);

    const prompts=[
      ['法国','法语','FR','fr',1280,/Choisir/],
      ['日本','日语','JP','ja',390,/モデル/],
      ['沙特','阿拉伯语','SA','ar',390,/عارضة/],
    ];
    for(const [market,language,region,key,width,heading] of prompts){
      await ops.setViewportSize({width,height:900});
      await group('operation');
      await ops.selectOption('#intent','generate');
      await ops.fill('#prompt','给'+market+'站做一个年末穿搭活动，页面用'+language+'。');
      const [response]=await Promise.all([
        ops.waitForResponse(reply=>reply.url().endsWith('/api/admin/studio/compose')),
        ops.click('#ai-form button[type=submit], #ai-form button:not([type])'),
      ]);
      assert(response.ok(),await response.text());
      const {config:composed}=await response.json();
      assert.equal(composed.region,region);
      assert.equal(composed.gameplay_rules.onboarding,'v1');
      const locale=composed.default_locale;
      assert.equal(locale.split('-')[0],key);
      await ops.waitForFunction(locale=>!document.querySelector('#workspace').inert&&document.querySelector('#config-preview-locale').value===locale,locale);
      await group('language');
      assert(await ops.isChecked('#guide-enabled'));
      const device=width<760?'mobile':'desktop';
      await Promise.all([
        ops.waitForRequest(request=>request.method()==='GET'&&request.url().endsWith('/v1/'+device+'/'+key+'/1.mp4')),
        ops.click('#guide-preview'),
      ]);
      assert.equal(await guide(ops).getAttribute('lang'),locale);
      assert.equal(await guide(ops).getAttribute('dir'),key==='ar'?'rtl':'ltr');
      assert.match(await guide(ops).locator('.guide-heading').innerText(),heading);
      await ops.click('.guide-close');
    }
    assert.deepEqual(errors,[]);
    console.log(`PASS five guide steps, seen-key upgrade, centered navigation, split loop (${Math.round(wait)} ms) and pause, studio publish, breakpoints, RTL, reduced motion, timeout and independent retries`);
  } finally {await browser?.close();service.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
