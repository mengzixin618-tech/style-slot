// Run with Node 20+ and Playwright installed. The temporary service uses an in-memory database.
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {spawn} = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');

async function main(){
  const token=randomUUID();
  const service=spawn(process.env.PYTHON || 'python',['-B','serve.py'],{
    cwd:path.join(__dirname,'..'),windowsHide:true,
    env:{...process.env,STYLE_SLOT_PREVIEW_DB:':memory:',STYLE_SLOT_ADMIN_TOKEN:token,DEEPSEEK_API_KEY:''}
  });
  let browser;
  const errors=[],failedModules=[];
  try{
    await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('Local startup timed out')),12000);
      service.stdout.on('data',d=>{if(d.toString().includes('Game:')){clearTimeout(timeout);resolve();}});
      service.stderr.on('data',d=>process.stderr.write(d));
      service.on('error',reject);service.on('exit',code=>{clearTimeout(timeout);reject(Error('Local server exited: '+code));});
    });
    browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE||undefined,
      args:process.env.STYLE_SLOT_SOFTWARE_GL?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
    const ctx=await browser.newContext({viewport:{width:375,height:812},reducedMotion:'reduce',permissions:['clipboard-write','clipboard-read']});
    const page=await ctx.newPage(), ops=await ctx.newPage();
    await ctx.addInitScript(()=>Object.defineProperty(navigator,'share',{value:undefined,configurable:true}));
    for(const p of [page,ops]){
      p.setDefaultTimeout(15000);
      p.on('pageerror',e=>errors.push(e.message));
      p.on('requestfailed',req=>{
        if(req.resourceType()==='script')failedModules.push([new URL(req.url()).pathname,req.failure()?.errorText]);
      });
    }
    const has=(p,sel,v)=>p.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[sel,v],{timeout:15000});
    const base='http://127.0.0.1:5173';
    const open=async(p,endpoint)=>{const url=new URL(endpoint,base);url.searchParams.set('lang','zh');await p.goto(url.href);};
    await open(page,'/');
    // The sample config has a campaign window; use the real publish endpoint to run the suite any day.
    const admin=async(endpoint,body)=>{
      const res=await ctx.request.fetch('http://127.0.0.1:8000/api/admin/activities'+endpoint,{
        method:body?'POST':'GET',headers:{'X-Admin-Token':token},data:body
      });
      assert(res.ok(),await res.text());return res.json();
    };
    const orig=await admin('');
    const cfg=structuredClone(orig.config);
    cfg.time_window={timezone:'UTC',start:'2000-01-01T00:00:00+00:00',end:'2099-01-01T00:00:00+00:00'};
    cfg.activity_id='frontend_test';cfg.tiers.forEach((t,i)=>{t.probability=i===0?1:0;});
    await admin('/publish',{config:cfg,expected_version:0});
    await open(page,'/?activity_id=frontend_test');await has(page,'#left','2');
    assert.equal(await page.locator('#tiers .prize').count(),3);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const choice=(group,item)=>page.locator(`#accessories [data-group="${group}"][data-item="${item}"]`);
    const active=async(group,item)=>assert.equal(await choice(group,item).getAttribute('aria-pressed'),'true');
    const pngFrom=async(button)=>{
      const [download]=await Promise.all([page.waitForEvent('download'),button.click()]);
      const bytes=await fs.readFile(await download.path());
      assert.equal(bytes.readUInt32BE(16),1440);assert.equal(bytes.readUInt32BE(20),2200);
      return bytes;
    };
    const art=()=>page.locator('#model').evaluate(c=>c.toDataURL());
    const stage=page.locator('#model');
    await stage.locator('xpath=..').locator('[data-rendered=true]').waitFor();
    const waitAngle=n=>page.waitForFunction(value=>Number(document.querySelector('#model').getAttribute('aria-valuenow'))===value,n);
    const front=await art();
    await stage.focus();await stage.press('Shift+ArrowRight');await stage.press('Shift+ArrowRight');await waitAngle(90);
    const profile=await art();assert.notEqual(profile,front);
    await stage.press('Shift+ArrowRight');await stage.press('Shift+ArrowRight');await waitAngle(180);
    const rear=await art();assert.notEqual(rear,front);assert.notEqual(rear,profile);
    for(let i=0;i<4;i++)await stage.press('Shift+ArrowRight');
    await waitAngle(0);assert.equal(await art(),front,'One complete turn restores the front');
    await stage.scrollIntoViewIfNeeded();
    const bounds=await stage.boundingBox(),x=bounds.x+bounds.width*.25,y=bounds.y+bounds.height*.48;
    const dx=90/1.14;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y,{steps:4});await page.mouse.up();
    await page.waitForFunction(()=>Math.abs(Number(document.querySelector('#model').getAttribute('aria-valuenow'))-90)<=2);
    await page.click('[data-view="fabric"]');await choice('ear','drop').click();
    await page.getByRole('button',{name:'回到正面'}).click();await waitAngle(0);
    // Exercise a real browser touch sequence on the same mobile viewport.
    await stage.scrollIntoViewIfNeeded();const touchBox=await stage.boundingBox(),ty=touchBox.y+touchBox.height*.45;
    const cdp=await ctx.newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    for(const [type,offset] of [['touchStart',0],['touchMove',dx/2],['touchMove',dx],['touchEnd',dx]]){
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:touchBox.x+touchBox.width*.25+offset,y:ty}]});
    }
    await page.waitForFunction(()=>Math.abs(Number(document.querySelector('#model').getAttribute('aria-valuenow'))-90)<=2);
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp.detach();
    await page.getByRole('button',{name:'回到正面'}).click();await waitAngle(0);
    await page.click('[data-view="face"]');
    for(const [group,first,second] of [['ear','hoop','drop'],['neck','silk','scarf'],['eyes','wire','amber'],['hair','bun','wave']]){
      await choice(group,first).click();await page.waitForTimeout(110);const before=await art();
      await choice(group,second).click();
      await page.waitForFunction(old=>document.querySelector('#model').toDataURL()!==old,before);
    }
    await choice('neck','none').click();await page.waitForTimeout(110);const noTie=await art();
    await choice('neck','tie').click();await page.waitForFunction(old=>document.querySelector('#model').toDataURL()!==old,noTie);
    await has(page,'#left','2');assert.equal((await admin('/stats?activity_id=frontend_test')).total_draws,0);
    // First spin wins, and retry after a lost response must return exactly the originally committed play.
    await page.route('**/api/game/spin',async route=>{await route.fetch();await route.abort('failed');},{times:1});
    await page.click('#spin');await page.locator('#recover').waitFor();
    await page.reload();await page.click('#recover');await has(page,'#award','50');await has(page,'#left','1');
    const first=await page.locator('#comment').innerText();
    await active('ear','drop');await active('neck','tie');await active('hair','wave');
    await page.click('#enrich');await has(page,'#ai-note','保留');await has(page,'#left','1');
    await page.reload();await has(page,'#comment',first);
    await page.locator('#album summary').click();
    assert.equal(await page.locator('#album-list button').count(),1);
    const imageBefore=await pngFrom(page.locator('#save'));
    await choice('eyes','none').click();await choice('neck','silk').click();await choice('hair','bun').click();
    const firstCard=await pngFrom(page.locator('#save'));assert(!firstCard.equals(imageBefore));
    await page.reload();await has(page,'#comment',first);await active('eyes','none');await active('neck','silk');await active('hair','bun');
    if(!(await page.locator('#album').evaluate(el=>el.open)))await page.locator('#album summary').click();
    assert(firstCard.equals(await pngFrom(page.locator('#album-list button'))));
    // Verify the native-share file bytes; cancellation leaves rewards available for the clipboard case.
    await page.evaluate(()=>{
      Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
      Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{
        const bytes=await data.files[0].arrayBuffer();
        window.sharedDigest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join(',');
        throw new DOMException('Cancelled','AbortError');
      }});
    });
    await page.click('#share');await page.waitForFunction(()=>window.sharedDigest);
    assert.equal(await page.evaluate(()=>window.sharedDigest),Array.from(require('node:crypto').createHash('sha256').update(firstCard).digest()).join(','));
    await page.evaluate(()=>Object.defineProperty(navigator,'share',{value:undefined,configurable:true}));
    await page.click('#share');await has(page,'#share-note','分享已就绪');await has(page,'#left','2');
    await page.click('#share');await has(page,'#share-note','分享已就绪');
    assert(await page.locator('.badge.unlocked').count()>0);
    await open(ops,'/studio.html?activity_id=frontend_test');
    await ops.fill('#token','wrong');await ops.click('#auth button');await has(ops,'#ops-status','管理令牌无效');
    await ops.fill('#token',token);await ops.click('#auth button');await has(ops,'#version','V1');
    await ops.fill('#limit','3');await ops.click('#edit button.primary');await has(ops,'#diff','2 → 3');
    assert((await ops.locator('.mini-game .wide').innerText()).includes(cfg.copy.en.cta));
    await has(ops,'#market-info','USD');assert(await ops.locator('#market-info .event-chip').count()>0);
    assert.equal(await ops.locator('.mini-game b').first().innerText(),'3');
    assert.equal((await admin('?activity_id=frontend_test')).config.limits.per_user_draws,2);
    await ops.click('#publish');await has(ops,'#ops-status','已发布 V2');
    await page.reload();await has(page,'#left','3');await has(page,'#comment',first);
    await ops.locator('.history-row button').last().click();await ops.click('#rollback');await has(ops,'#ops-status','回滚成功');
    await page.reload();await has(page,'#left','2');await page.click('#spin');await has(page,'#award','未中奖');
    await choice('ear','none').click();await choice('neck','scarf').click();
    if(!(await page.locator('#album').evaluate(el=>el.open)))await page.locator('#album summary').click();
    assert(firstCard.equals(await pngFrom(page.locator('#album-list button').last())));
    await page.click('#spin');await has(page,'#left','0');assert(await page.locator('#spin').isDisabled());
    assert.equal((await admin('/stats?activity_id=frontend_test')).total_draws,3);
    await ops.locator('#prize-inputs fieldset').nth(1).locator('input').first().fill('20');await ops.click('#edit button.primary');
    await has(ops,'#ops-status','概率');assert(await ops.locator('#publish').isDisabled());
    await ops.click('#reload');await has(ops,'#ops-status','重新载入');
    await ops.fill('#limit','4');await ops.click('#edit button.primary');await has(ops,'#diff','2 → 4');
    const remote=await admin('?activity_id=frontend_test');await admin('/publish',{expected_version:remote.version,config:remote.config});
    await ops.click('#publish');await has(ops,'#ops-status','重新载入');
    await ops.click('#reload');await has(ops,'#ops-status','重新载入线上');
    await ops.selectOption('#intent','generate');await ops.fill('#prompt','美国站穿搭活动');
    await ops.click('#ai-form button');await has(ops,'#ops-status','DEEPSEEK_API_KEY');
    // Provider response fixtures exercise presentation only. Validation and publishing still use the real backend.
    async function aiReply(body,intent){
      await ops.selectOption('#intent',intent);
      await ops.route('**/api/admin/ai/*',r=>r.fulfill({json:body}),{times:1});
      await ops.fill('#prompt','运营测试需求');await ops.click('#ai-form button');
    }
    await aiReply({status:'clarification_required',questions:['请选择一个站点'],config:null},'generate');
    await has(ops,'#ai-output','请选择一个站点');assert(await ops.locator('#publish').isDisabled());
    await aiReply({status:'blocked',issues:[{path:'tiers',message:'概率超限'}],config:null},'generate');
    await has(ops,'#ai-output','概率超限');assert(await ops.locator('#publish').isDisabled());
    for(const [kind,status] of [['modify','modified'],['generate','generated'],['reuse','reused']]){
      const active=await admin('?activity_id='+await ops.inputValue('#activity-id'));
      const candidate=structuredClone(active.config);candidate.limits.per_user_draws+=1;
      if(kind!=='modify')candidate.activity_id='test_'+kind;
      if(kind==='reuse')candidate.region='GB';
      candidate.assumptions=[{path:'limits.per_user_draws',value:3,reason:'示例补全说明'}];
      await aiReply({status,config:candidate,summary:'示例活动摘要'},kind);await has(ops,'#preview','示例补全说明');
      await ops.click('#publish');await has(ops,'#ops-status','已发布');
      assert.equal(await ops.inputValue('#activity-id'),candidate.activity_id);
    }
    for(const [id,start,end,message] of [['past','2000','2001','已结束'],['future','2090','2091','尚未开始']]){
      const c=structuredClone(cfg);c.activity_id=id;c.time_window.start=start+'-01-01T00:00:00+00:00';c.time_window.end=end+'-01-01T00:00:00+00:00';
      await admin('/publish',{expected_version:0,config:c});await open(page,'/?activity_id='+id);await has(page,'#notice',message);assert(await page.locator('#spin').isDisabled());
    }
    // Verify campaign languages, localized saved rounds, and Arabic RTL in the 3D storefront.
    const frCfg=structuredClone(cfg);
    frCfg.activity_id='fr_i18n_test';frCfg.region='FR';frCfg.locales=['fr','en','de'];frCfg.default_locale='fr';
    frCfg.copy={fr:{title:'Grande Promo FR',subtitle:'Tentez votre chance !',cta:'Lancer mon look'},en:{title:'FR Mega Sale',subtitle:'Spin to win!',cta:'Spin Now'}};
    frCfg.tiers.forEach(t=>{if(t.reward.currency)t.reward.currency='EUR';});
    await admin('/publish',{expected_version:0,config:frCfg});
    await page.goto(base+'/?activity_id=fr_i18n_test');await has(page,'#spin','Lancer mon look');
    assert.equal(await page.evaluate(()=>document.documentElement.lang),'fr-FR');
    assert.equal(await page.evaluate(()=>document.documentElement.dir),'ltr');
    const spinResponse=page.waitForResponse(res=>res.url().endsWith('/api/game/spin'));
    await page.click('#spin');
    const round=await (await spinResponse).json();
    assert.equal(round.commentary_data.locale,'fr');
    await has(page,'#comment',round.commentary_data.commentary);
    await page.selectOption('#language','de');
    await has(page,'#source','Stilhinweis');
    await has(page,'#left','1');
    const aiNote=page.waitForResponse(res=>res.url().endsWith('/api/game/commentary'));
    await page.click('#enrich');
    const response=await aiNote;
    assert.equal(response.request().postDataJSON().locale,'de-DE');
    await has(page,'#comment',(await response.json()).commentary_data.commentary);
    assert.equal((await admin('/stats?activity_id=fr_i18n_test')).total_draws,1);
    await page.selectOption('#language','en');await has(page,'#spin','Spin Now');
    assert.equal(await page.evaluate(()=>document.documentElement.lang),'en-US');

    await page.goto(base+'/?activity_id=fr_i18n_test');await has(page,'#spin','Spin Now');
    assert.equal(await page.locator('#language').inputValue(),'en');

    // Carry the published French activity, selected language and quota across editions.
    await page.selectOption('#language','fr');
    await page.click('#photo-edition');
    await has(page,'#campaign-name','Grande Promo FR');
    await has(page,'#draw','Lancer mon look');
    await has(page,'#chance','1');
    const photoResponse=page.waitForResponse(res=>res.url().endsWith('/api/game/spin'));
    await page.click('#draw');
    const photo=await (await photoResponse).json();
    assert(photo.photo_look && photo.outfit_items.some(i=>i.slot_type==='socks'));
    await has(page,'#chance','0');
    assert.equal(new URL(await page.locator('#three').getAttribute('href')).searchParams.get('activity_id'),frCfg.activity_id);
    await page.click('#three');
    await has(page,'#left','0');
    assert.equal((await admin('/stats?activity_id=fr_i18n_test')).total_draws,2);

    const arCfg=structuredClone(cfg);
    arCfg.activity_id='sa_rtl_test';arCfg.region='SA';arCfg.locales=['ar','en'];arCfg.default_locale='ar';
    arCfg.copy={ar:{title:'عروض الموسم الكبرى',subtitle:'جرّب حظك الآن!',cta:'نسّق إطلالتي'},en:{title:'Season Mega Sale',subtitle:'Try your luck!',cta:'Spin Now'}};
    arCfg.tiers.forEach(t=>{if(t.reward.currency)t.reward.currency='SAR';});
    await admin('/publish',{expected_version:0,config:arCfg});
    await page.goto(base+'/?activity_id=sa_rtl_test');await has(page,'#spin','نسّق إطلالتي');
    assert.equal(await page.evaluate(()=>document.documentElement.dir),'rtl');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await open(page,'/index.html?demo=1');await choice('hair','wave').click();await choice('neck','scarf').click();
    await page.locator('#model[data-rendered=true]').waitFor();await stage.press('ArrowRight');await waitAngle(15);
    await page.click('#spin');await has(page,'#left','1');await active('hair','wave');await active('neck','scarf');
    await choice('ear','drop').click();await page.reload();await has(page,'#left','1');await active('ear','drop');
    await pngFrom(page.locator('#save'));
    await page.locator('#market').selectOption('FR');
    await page.locator('#language').selectOption('fr');
    await has(page,'#shop-title','sélection');
    const photoTarget=new URL(await page.locator('#photo-edition').getAttribute('href'));
    assert.equal(photoTarget.searchParams.get('market'),'FR');
    assert(photoTarget.searchParams.get('lang').startsWith('fr'));
    assert.equal(await page.locator('html').getAttribute('lang'),'fr-FR');
    await page.locator('#shop-grid [data-sku=C003]').click();
    await has(page,'#product-body','USD');
    await page.locator('#open-photo').click();
    await page.waitForFunction(()=>document.querySelector('#large-photo').naturalWidth>=1500);
    await page.locator('#photo-more').click();
    assert.equal(await page.locator('#photo-scale').innerText(),'150%');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#product-dialog').evaluate(d=>d.open),true);
    await page.locator('#try-product').click();
    assert.equal(await page.locator('#reels [data-sku=C003]').count(),1);
    await page.locator('#shop-grid [data-sku=C031]').click();
    await page.locator('#try-product').click();
    await active('bag','tote');
    await choice('wrist','watch').click();
    await choice('socks','varsity').click();
    await active('socks','varsity');
    await page.reload();await active('socks','varsity');
    await active('bag','tote');await active('wrist','watch');
    await page.locator('#language').selectOption('ar');
    assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
    await page.setViewportSize({width:1280,height:900});await open(page,'/?activity_id=frontend_test');await has(page,'#left','1');
    const catalogCheck=await page.evaluate(async()=>{
      const {drawThumb,drawFigure}=await import('/illustration.js');
      const {createOutfitBuilder}=await import('/outfit-model.js');
      const {renderTurntable}=await import('/turntable-renderer.js');
      const {fitAccessories}=await import('/accessories.js');
      const {registerItems}=await import('/wardrobe.js');
      const {slots}=await (await fetch('http://127.0.0.1:8000/api/game/catalog')).json();
      const c=document.createElement('canvas');c.width=160;c.height=240;
      let count=0;
      for(const [i,slot] of ['top','bottom','shoes'].entries()){
        registerItems(slots[slot]);for(const it of slots[slot]){drawThumb(c,i,it.item_id);count++;}
      }
      for(const t of slots.top)for(const b of slots.bottom)for(const s of slots.shoes)drawFigure(c,[t.item_id,b.item_id,s.item_id]);
      const build=createOutfitBuilder(),groups=[slots.top,slots.bottom,slots.shoes];
      for(const [slot,items] of groups.entries())for(const item of items){
        const ids=groups.map(pool=>pool[0].item_id);ids[slot]=item.item_id;
        const model=build(ids,fitAccessories());
        for(const angle of [0,90,180,270])renderTurntable(c,model,'full',angle);
      }
      return count;
    });
    assert.equal(catalogCheck,24);
    const photographed = await page.evaluate(async () => {
      const {createFashionStudio} = await import('/fashion-3d.js');
      const {loadCatalog, featured} = await import('/storefront.js');
      const {itemAt} = await import('/wardrobe.js');
      const {fitAccessories} = await import('/accessories.js');
      const catalog = await loadCatalog();
      const studio = createFashionStudio(document.createElement('canvas'));
      const look = fitAccessories({ear:'drop', neck:'silk', eyes:'wire'});
      const poses = [];
      for (const profile of ['mei','aisha','kenji']) {
        const items = featured.map((id, slot) => itemAt(slot, id));
        for (const [slot, key] of ['top','bottom','shoes'].entries()) {
          for (const sku of catalog[key]) {
            const change = [...items];
            change[slot] = itemAt(slot, sku.item_id);
            await studio.setLook(change, look, profile);
          }
        }
        await studio.setLook(items, look, profile);
        poses.push(studio.render(128,160,'hand',40,1,false).toDataURL());
      }
      return new Set(poses).size;
    });
    assert.equal(photographed,3,'The Blender wardrobes load and the three posed hands render independently');
    assert.deepEqual(errors,[]);console.log('PASS: player, recovery, prizes, sharing, collection, PNG, 375px, studio, validation, conflicts, AI UI, rollback, time windows, standalone demo.');
  }catch(error){
    if(errors.length||failedModules.length)console.error('Browser diagnostics:',errors,failedModules.slice(-12));
    throw error;
  }finally{if(browser)await browser.close();service.kill();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
