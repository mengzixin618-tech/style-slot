const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {startStudioService,routeStudioApi}=require('./studio-service.cjs');
const {viewOutfitCard}=require('./inspect-tags.cjs');
const fs=require('node:fs');
const path=require('node:path');

const shareLocales=['zh','en','zh-hant','fr','es','de','ar','he','ja','ko','pt','pt-PT','it','nl','pl','sv','id','ms','th','hi','fil','vi'];
const shareKeys=['shareTo','boostLinkLabel','copyInvite','inviteCopied','socialHint','localLink',
  'previewInviteHint','sharedInstagram','sharedWhatsapp','sharedFacebook','generateInvitePlaceholder','inviteFriends','shareMore',
  'shareEarn','shareEarnHint','shareEarned','inviteDrawsLeft','invitePerFriend','inviteLimit',
  'shareAwarded','shareNeedsPlay','sharePreviewOnly','shareIncomplete','shareRewardFailed','shareInactive'];
const sampledLocales=['fr-FR','ja-JP','ar-SA','de-DE','pt-BR','pt-PT','zh-Hant-TW','ko-KR'];
function checkShareLocales(){
  const root=path.join(__dirname,'..');
  const found=new Map();
  const source=fs.readFileSync(path.join(root,'ai-fitting.js'),'utf8');
  for(const locale of shareLocales){
    const ui=['zh','en'].includes(locale)?Object.fromEntries(shareKeys.map(key=>{
      const blocks=[...source.matchAll(new RegExp('Object.assign\\(strings\\.'+locale+',\\s*\\{([\\s\\S]*?)\\}\\);','g'))];
      const match=blocks.map(block=>block[1].match(new RegExp('\\b'+key+':(?:"([^"]+)"|\'([^\']+)\')'))).find(Boolean);
      return [key,match?.[1]||match?.[2]];
    })):JSON.parse(fs.readFileSync(path.join(root,'assets/locales',locale+'.json'),'utf8')).ui;
    for(const key of shareKeys)assert(ui[key]?.trim(),locale+' missing '+key);
    for(const key of ['socialHint','localLink'])assert.match(ui[key],/WhatsApp/,locale+' '+key);
    found.set(locale,ui);
  }
  for(const locale of shareLocales.filter(locale=>!['zh','en'].includes(locale))){
    for(const key of shareKeys)for(const fallback of ['zh','en']){
      assert.notEqual(found.get(locale)[key],found.get(fallback)[key],locale+' '+key+' fell back to '+fallback);
    }
  }
  console.log('PASS all 22 social dictionaries');
  return found;
}

async function drawerState(page,id,open){
  const drawer=page.locator('#'+id),toggle=page.locator('[aria-controls='+id+']');
  assert.equal(await toggle.getAttribute('aria-expanded'),String(open));
  assert.equal(await drawer.getAttribute('data-open'),String(open));
  assert.equal(await drawer.locator('.share-drawer-inner').evaluate(el=>el.inert),!open);
  await page.waitForFunction(([id,open])=>{
    const height=document.getElementById(id).getBoundingClientRect().height;
    return open?height>0:height===0;
  },[id,open]);
}

async function addFixtureLocales(context,api,id){
  // Use the real campaign and invite endpoints while expanding this fixture's language menu.
  await context.route(url=>url.pathname==='/api/game/state'&&url.searchParams.get('activity_id')===id,async route=>{
    const url=new URL(route.request().url());
    const response=await route.fetch({url:new URL(url.pathname+url.search,api).href});
    if(!response.ok())return route.fulfill({response});
    const state=await response.json();
    state.config.locales.push(...sampledLocales);
    for(const locale of sampledLocales)state.config.copy[locale]=state.config.copy[state.config.default_locale];
    return route.fulfill({response,json:state});
  });
}

async function main(){
  const dictionaries=checkShareLocales();
  const service=await startStudioService();
  const {base,api,token}=service;
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE});
    const headers={'X-Admin-Token':token};
    const client=await browser.newContext();
    const post=async(path,data)=>{
      const result=await client.request.post(api+path,{data,headers});
      assert(result.ok(),await result.text());
      return result.json();
    };
    const {config,details}=await post('/api/admin/studio/compose',{
      intent:'generate',market:'US',prize_system:'v1.1',input_text:'年末穿搭',
    });
    config.time_window={start:'2026-12-01T00:00',end:'2026-12-31T23:59',timezone:'America/New_York'};
    delete config.gameplay_rules.onboarding;
    details.node_confirmed=true;
    await post('/api/admin/activities/publish',{config,details,expected_version:0});
    await client.close();
    const id=config.activity_id;
    const cases=[
      {name:'live',params:{activity_id:id,lang:'en-US'},viewport:{width:1280,height:820}},
      {name:'preview',params:{activity_id:id,lang:'en-US',prize_preview:'1'},viewport:{width:390,height:844},mobile:true},
      {name:'studio',params:{studio_preview:id,market:'US',lang:'en-US'},viewport:{width:390,height:844},mobile:true},
      {name:'practice',params:{demo:'1',practice:'1',market:'US',lang:'ar-SA'},viewport:{width:390,height:844},mobile:true},
    ];
    for(const {name,params,viewport,mobile} of cases){
      const context=await browser.newContext({viewport,isMobile:!!mobile,hasTouch:!!mobile,reducedMotion:'reduce',acceptDownloads:true});
      await routeStudioApi(context,base,api);
      if(name==='live')await addFixtureLocales(context,api,id);
      await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:base});
      await context.addInitScript(() => {
        window.openedSocial=[];
        window.open=(...args)=>{window.openedSocial.push(args);return null;};
        Object.defineProperty(navigator,'share',{value:undefined,configurable:true});
      });
      if(name==='studio')await context.addInitScript(({config,coupons})=>{
        localStorage.setItem('style-slot.player-preview.US',JSON.stringify({config,coupons}));
      },{config,coupons:details.coupons});
      const page=await context.newPage();
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(base+'/ai-fitting.html?'+new URLSearchParams(params));
      await page.locator('#characters [data-character="0"]').click();
      await page.click('#confirm-character');
      if(name==='live'||name==='preview'){
        await drawerState(page,'pack-social-drawer',false);
        if(name==='live')await page.emulateMedia({reducedMotion:'no-preference'});
        await page.click('#invite-friends');
        await drawerState(page,'pack-social-drawer',true);
        if(name==='live'){
          const drawer=page.locator('#pack-social-drawer');
          assert.equal(await drawer.evaluate(el=>getComputedStyle(el).transitionDuration),'0.34s');
          await drawer.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(animation=>animation.finished)));
        }
        await page.locator('#pack-social-panel #invite-link').waitFor();
        assert(new URL(await page.locator('#invite-link').inputValue()).searchParams.has('invite'));
        for(const platform of ['instagram','whatsapp','facebook'])
          assert(await page.locator('#pack-share-'+platform).isVisible());
        assert(await page.locator('#pack-copy-invite').isVisible());
        if(name==='live'){
          assert.equal(await page.locator('#invite-quota').innerText(),'3/3');
          await page.click('#pack-share-whatsapp');
          await page.waitForFunction(()=>document.querySelector('#pack-social-status').textContent.includes('Open a campaign pack'));
          await page.evaluate(()=>{window.openedSocial.length=0;});
        }
        await page.click('#invite-friends');
        await drawerState(page,'pack-social-drawer',false);
        if(name==='live'){
          assert.equal(await page.locator('#pack-social-drawer').evaluate(el=>getComputedStyle(el).transitionDuration),'0.24s');
          await page.emulateMedia({reducedMotion:'reduce'});
        }
      }
      await page.click('#shuffle');
      await page.click('#reveal-tags');
      await viewOutfitCard(page);
      const dialog=page.locator('#roast-dialog');
      assert.equal(await dialog.locator('#roast-share-reward').isVisible(),name==='live');
      await drawerState(page,'roast-social-drawer',false);
      await dialog.locator('#roast-share').click();
      await drawerState(page,'roast-social-drawer',true);
      assert.equal(await page.evaluate(()=>window.openedSocial.length),0);
      await dialog.locator('#roast-share').click();
      await drawerState(page,'roast-social-drawer',false);
      await dialog.locator('#roast-share').click();
      const field=dialog.locator('#roast-invite-url');
      const url=new URL(await field.inputValue());
      assert.equal(await field.getAttribute('dir'),'ltr');
      assert.equal(url.searchParams.get('activity_id'),name==='practice'?'demo-US':id);
      assert.equal(url.searchParams.get('lang'),params.lang);
      assert.equal(url.searchParams.has('invite'),name==='live'||name==='preview');
      assert(!url.searchParams.has('prize_preview'));
      if(name==='practice')assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
      assert(await dialog.locator('#roast-copy-invite').isVisible());
      assert(await dialog.locator('#roast-social-panel').evaluate(panel=>{
        const boxes=[...panel.querySelectorAll('button,input')].map(el=>el.getBoundingClientRect());
        const outer=panel.getBoundingClientRect();
        return panel.scrollWidth<=panel.clientWidth+1&&boxes.every((rect,i)=>rect.width>0&&
          rect.left>=outer.left&&rect.right<=outer.right&&boxes.slice(i+1).every(other=>
            rect.right<=other.left||other.right<=rect.left||rect.bottom<=other.top||other.bottom<=rect.top));
      }),name+' social controls must fit without overlapping');
      const clipboard=()=>page.evaluate(()=>navigator.clipboard.readText());
      if(name==='studio'||name==='practice'){
        await dialog.locator('#roast-copy-invite').click();
        await page.waitForFunction(()=>!document.querySelector('#roast-copy-invite').disabled);
        assert.equal(await clipboard(),url.href);
      }
      for(const [platform,count] of [['whatsapp',1],['facebook',2]]){
        const button=dialog.locator('#share-'+platform);
        assert(await button.isVisible());
        const claim=name==='live'?page.waitForResponse(res=>res.url().endsWith('/api/game/share/claim')):null;
        await button.click();
        await page.waitForFunction(n=>window.openedSocial.length===n,count);
        await page.locator('#share-'+platform+':enabled').waitFor();
        if(claim){
          assert.equal((await (await claim).json()).bonus_draws_awarded,count===1?1:0);
          assert.match(await dialog.locator('#roast-share-status').innerText(),count===1?/\+1 draw added/:/bonus has been earned/);
        }else if(name==='preview'||name==='studio'){
          assert.match(await dialog.locator('#roast-share-status').innerText(),/Preview shares/);
        }
        const [href,target,features]=await page.evaluate(()=>window.openedSocial.at(-1));
        assert.equal(target,'_blank');
        assert.equal(features,'noopener,noreferrer');
        const destination=new URL(href);
        if(platform==='whatsapp'){
          assert.equal(destination.hostname,'wa.me');
          assert(destination.searchParams.get('text').endsWith('\n'+url.href));
        }else{
          assert.equal(destination.hostname,'www.facebook.com');
          assert.equal(destination.pathname,'/sharer/sharer.php');
          assert.equal(destination.searchParams.get('u'),url.href);
          assert.match(destination.searchParams.get('quote'),/#SHEINtrend/);
        }
        assert((await clipboard()).endsWith('\n'+url.href));
      }
      const download=page.waitForEvent('download');
      await dialog.locator('#share-instagram').click();
      assert.match((await download).suggestedFilename(),/-outfit\.png$/);
      await page.locator('#share-instagram:enabled').waitFor();
      assert.deepEqual(await page.evaluate(()=>window.openedSocial.at(-1)),
        ['https://www.instagram.com/','_blank','noopener,noreferrer']);
      assert.match(await clipboard(),/#SHEINtrend/);
      assert((await clipboard()).endsWith('\n'+url.href));
      if(name==='preview'){
        await page.evaluate(()=>{
          Object.defineProperty(navigator,'canShare',{value:data=>data.files[0]?.type==='image/png',configurable:true});
          Object.defineProperty(navigator,'share',{value:data=>{
            window.nativeSocial={text:data.text,file:data.files[0].name};
            return Promise.resolve();
          },configurable:true});
        });
        await dialog.locator('#share-instagram').click();
        await page.waitForFunction(()=>window.nativeSocial?.text);
        const native=await page.evaluate(()=>window.nativeSocial);
        assert.match(native.file,/-outfit\.png$/);
        assert(native.text.endsWith('\n'+url.href));
        assert.equal(await page.evaluate(()=>window.openedSocial.length),3);
      }
      if(name==='live'){
        await dialog.locator('#roast-copy-invite').click();
        await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Invite link copied'));
        await dialog.locator('.close').click();
        await drawerState(page,'roast-social-drawer',false);
        await page.click('#invite-friends');
        await page.click('#pack-copy-invite');
        await page.waitForFunction(()=>document.querySelector('#pack-social-status').textContent.includes('Invite link copied'));
        assert.equal(await clipboard(),url.href);
        assert(await page.locator('#invite-link').evaluate(input=>
          input.selectionStart===0&&input.selectionEnd===input.value.length));
        await page.click('#pack-share-whatsapp');
        await page.waitForFunction(()=>window.openedSocial.length===4);
        const href=await page.evaluate(()=>window.openedSocial.at(-1)[0]);
        assert(new URL(href).searchParams.get('text').endsWith('\n'+url.href));
        for(const locale of sampledLocales){
          await page.click('#lang');
          await page.locator('#language-dialog [data-locale="'+locale+'"]').click();
          await page.waitForFunction(locale=>document.documentElement.lang===locale,locale);
          assert.equal(await page.locator('#status').textContent(),'');
          assert.equal(await page.locator('#pack-social-status').textContent(),'');
          const current=new URL(await page.locator('#invite-link').inputValue());
          assert.equal(current.searchParams.get('lang'),locale);
          assert.equal(current.searchParams.get('invite'),url.searchParams.get('invite'));
          await page.click('#share-ootd');
          await drawerState(page,'roast-social-drawer',false);
          await dialog.locator('#roast-share').click();
          assert.equal(await field.inputValue(),current.href);
          const key=locale==='pt-PT'?locale:locale.startsWith('zh-Hant')?'zh-hant':locale.split('-')[0];
          assert.equal(await dialog.locator('#roast-share-status').textContent(),'');
          assert.equal(await dialog.locator('[data-i=shareMore]').innerText(),dictionaries.get(key).shareMore);
          assert.equal(await page.locator('#invite-quota-label').textContent(),dictionaries.get(key).inviteDrawsLeft);
          assert.equal(await page.locator('#invite-next').textContent(),dictionaries.get(key).invitePerFriend);
          assert.equal(await dialog.locator('#roast-social-title').innerText(),dictionaries.get(key).shareTo);
          const caption=await dialog.locator('#roast-line').innerText();
          await dialog.locator('#share-whatsapp').click();
          await page.locator('#share-whatsapp:enabled').waitFor();
          assert((await dialog.locator('#roast-share-status').textContent()).includes(dictionaries.get(key).sharedWhatsapp));
          const sent=await page.evaluate(()=>window.openedSocial.at(-1)[0]);
          assert(new URL(sent).searchParams.get('text').includes(caption));
          assert(new URL(sent).searchParams.get('text').endsWith('\n'+current.href));
          const friend=await browser.newContext({reducedMotion:'reduce'});
          await routeStudioApi(friend,base,api);
          await addFixtureLocales(friend,api,id);
          try{
            const landing=await friend.newPage();
            await landing.goto(current.href);
            await landing.waitForFunction(locale=>!document.documentElement.hasAttribute('data-loading-language')&&
              document.documentElement.lang===locale,locale);
            assert.equal(await landing.locator('html').getAttribute('dir'),locale==='ar-SA'?'rtl':'ltr');
          }finally{
            await friend.unrouteAll({behavior:'ignoreErrors'});
            await friend.close();
          }
          await dialog.locator('.close').click();
        }
        console.log('PASS locale switching, captions and friend landings for 8 locales');
      }
      assert.deepEqual(errors,[]);
      await context.unrouteAll({behavior:'ignoreErrors'});
      await context.close();
      console.log('PASS',name,'social links, PNG, clipboard and layout');
    }
  }finally{
    if(browser)await Promise.all(browser.contexts().map(context=>context.unrouteAll({behavior:'ignoreErrors'})));
    await browser?.close();
    service.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
