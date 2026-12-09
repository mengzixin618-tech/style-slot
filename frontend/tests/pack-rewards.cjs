const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {startStudioService,routeStudioApi,dismissAutomaticGuide}=require('./studio-service.cjs');

async function main(){
  const liveModel = process.argv.includes('--live');
  const svc=await startStudioService({liveModel});
  const {base,api,token}=svc;
  let browser, context;
  try{
    browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,headless:true});
    context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});
    const errors=[];
    context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    await routeStudioApi(context,base,api);
    await dismissAutomaticGuide(context);
    await context.route('https://**',route=>route.abort());
    const ops=await context.newPage();
    const show=id=>ops.locator('#group-'+id).evaluate(e=>e.open=true);
    const waitText=(p,s,t)=>p.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[s,t]);
    await ops.goto(base+'/studio.html');
    await ops.fill('#token',token);await ops.click('#auth button');
    await waitText(ops,'#version','V1');await show('rewards');
    await ops.click('#new-pack-pool');
    await ops.locator('.review-changes button.primary').click();
    await ops.waitForFunction(()=>!document.querySelector('#workspace').inert);
    assert.equal(await ops.locator('#prize-inputs tbody tr').count(),5);
    await waitText(ops,'#prize-estimate','11,000');
    await waitText(ops,'#prize-estimate','13,200');
    await show('time');await ops.fill('[name=start]','2026-12-01T00:00');await ops.fill('[name=end]','2026-12-31T23:59');
    await show('node');await ops.locator('[name=node-confirmed]').check();
    await show('publish');await ops.click('#validate-draft');
    await waitText(ops,'#preview-validation','校验通过');
    await ops.click('#publish');await waitText(ops,'#ops-status','已发布');
    const url=await ops.locator('#look-link').getAttribute('href');
    if(liveModel){
      const prompt='只把第三档银券的库存追加 30 份，其他不变。';
      await show('operation');await ops.selectOption('#intent','modify');
      const response=ops.waitForResponse(r=>r.url().endsWith('/api/admin/studio/compose') &&
        r.request().postDataJSON()?.input_text===prompt);
      await ops.fill('#prompt',prompt);
      await ops.locator('#ai-form button[type=submit], #ai-form button:not([type])').last().click();
      const reply=await response;
      const draft=await reply.json();
      assert.equal(draft.model.status,'used',draft.model.label);
      const expected=structuredClone(reply.request().postDataJSON().config);
      expected.tiers[2].stock_total+=30;
      assert.deepEqual(draft.config,expected);
      if(draft.review_required)await ops.locator('.review-changes button.primary').click();
      await ops.waitForFunction(()=>!document.querySelector('#workspace').inert);
      await show('publish');await ops.click('#validate-draft');
      await waitText(ops,'#preview-validation','校验通过');
      const published=ops.waitForResponse(r=>r.url().endsWith('/api/admin/activities/publish'));
      await ops.click('#publish');
      assert((await published).ok());
      await ops.waitForFunction(()=>!document.querySelector('#workspace').inert);
      const state=await context.request.get(api+'/api/game/state?'+new URLSearchParams({
        activity_id:expected.activity_id,user_id:'verify-scoped-stock',
      }));
      assert.deepEqual((await state.json()).tiers.map(t=>t.stock_total),expected.tiers.map(t=>t.stock_total));
    }
    const player=await context.newPage();await player.setViewportSize({width:375,height:850});
    await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:base});
    await player.addInitScript(()=>Object.defineProperty(navigator,'share',{
      value:()=>Promise.reject(new DOMException('cancel','AbortError')),configurable:true,
    }));
    const chinesePlayerUrl=new URL(url);
    chinesePlayerUrl.searchParams.set('lang','zh');
    await player.goto(chinesePlayerUrl.href);
    await player.locator('#characters [data-character="0"]').click();await player.click('#confirm-character');
    const openPool=async()=>{
      if(!await player.locator('#prize-drawer').evaluate(drawer=>drawer.open))await player.click('#prize-drawer > summary');
    };
    await openPool();
    const pool=player.locator('#campaign-offers');
    await pool.locator('[data-prize]').first().waitFor();
    await waitText(player,'#pack-wins','Packs opened today: 0');
    await waitText(player,'#invite-quota','0/3');
    assert.equal(await player.locator('.invite-segments [data-earned]').count(),0);
    assert.equal(await player.locator('#prize-preview-link').isVisible(),false);
    assert.equal(await pool.locator('[data-prize]').count(),5);
    assert.equal(await pool.locator('.reward-ticket').count(),0);
    assert.match(await pool.locator('[data-prize=T2_GOLD]').innerText(),/\$50[\s\S]+199/);
    assert.match(await pool.locator('[data-prize=T3_SILVER]').innerText(),/\$10[\s\S]+49/);
    const output=process.env.PRIZE_SCREENSHOTS;
    if(output){fs.mkdirSync(output,{recursive:true});await pool.screenshot({path:path.join(output,'five-prizes-mobile.png'),style:'body > header { visibility:hidden !important }'});}
    await show('rewards');
    const rates=ops.locator('#prize-inputs [name=probability]');
    for(let i=1;i<5;i++)await rates.nth(i).fill('0');
    await rates.first().fill('100');
    await show('publish');await ops.click('#validate-draft');
    await waitText(ops,'#preview-validation','校验通过');
    await ops.click('#publish');await waitText(ops,'#ops-status','已发布');
    await player.reload();await openPool();await pool.locator('[data-prize]').first().waitFor();
    const stage=player.locator('#stage');
    await player.locator('#avatar-body-size label:has(input[value="large"])').click();
    await player.waitForFunction(()=>document.querySelector('#stage').dataset.bodySize==='large');
    for(const angle of [45,90]){
      await player.click('#avatar-right');
      await player.waitForFunction(value=>+document.querySelector('#stage').dataset.angle===value,angle);
    }
    const wornBefore=await stage.getAttribute('data-worn');
    const spin=player.waitForResponse(r=>r.url().endsWith('/api/game/spin'));
    await player.click('#shuffle');const play=await (await spin).json();
    assert.equal(play.reward_award.catalog_item_id,play.outfit.main_item_id);
    await player.locator('#reveal-tags').waitFor();
    const cards=player.locator('.pack-tag');
    const drawn=await cards.locator('[data-product-key]').evaluateAll(parts=>parts.map(el=>el.dataset.productKey));
    for(const index of [0,1,2]){
      await cards.nth(index).click();
      await cards.nth(index).locator('.tag-content:not([aria-hidden=true])').waitFor();
      assert.equal(await stage.getAttribute('data-worn'),wornBefore);
      assert.equal(await stage.getAttribute('data-angle'),'90');
      assert(await player.locator('#prize-dialog').isHidden());
    }
    await cards.nth(3).click();
    const modal=player.locator('#prize-dialog[open]');
    await modal.locator('.ticket-1 img').evaluate(img=>img.decode());
    assert.deepEqual((await stage.getAttribute('data-worn')).split(' ').sort(),[...new Set(drawn)].sort());
    const angles=(await stage.getAttribute('data-available-angles')).split(' ');
    assert.equal(await stage.getAttribute('data-angle'),angles.includes('90')?'90':'0');
    assert.equal(await stage.getAttribute('data-body-size'),'large');
    assert.equal(await player.locator('#roast-dialog[open]').count(),0);
    if(output)await player.screenshot({path:path.join(output,'product-win-mobile.png')});
    await modal.locator('#prize-continue').click();
    await player.locator('#roast-dialog[open]').waitFor();
    assert.equal(await player.locator('#roast-dialog [data-prize]').count(),0);
    assert(await player.locator('#roast-note').isHidden());
    const user=await player.evaluate(()=>localStorage.getItem('style-slot.player.v1'));
    const state=async()=>context.request.get(api+'/api/game/state?'+new URLSearchParams({user_id:user,activity_id:play.activity_id})).then(r=>r.json());
    const settled=await state();
    assert.deepEqual(settled.reward_awards.map(award=>award.play_id),[play.play_id]);
    assert.equal(settled.tiers.find(t=>t.prize_id===play.prize_id).issued,1);
    assert.match(await player.locator('#roast-share-label').innerText(),/\+1/);
    console.log('PASS: published player rotates in large size, equips only after the fourth card, awards one prize');
    await player.click('#roast-share');
    await player.click('#roast-copy-invite');
    await player.waitForFunction(()=>!document.querySelector('#roast-copy-invite').disabled);
    assert.equal((await state()).share_bonus_awarded_today,false);
    await player.click('#share-native');await player.waitForFunction(()=>!document.querySelector('#share-native').disabled);
    assert.equal((await state()).chances.share_remaining,0);
    await player.evaluate(()=>Object.defineProperty(navigator,'share',{value:undefined,configurable:true}));
    const claim=player.waitForResponse(r=>r.url().endsWith('/api/game/share/claim'));
    await player.click('#share-native');assert.equal((await (await claim).json()).bonus_draws_awarded,1);
    await player.waitForFunction(()=>!document.querySelector('#share-native').disabled);
    assert.match(await player.locator('#roast-share-reward').innerText(),/已领取|has been earned/);
    assert.match(await player.locator('#roast-share-status').innerText(),/\+1[^·]+·/);
    assert.doesNotMatch(await player.locator('#roast-share-label').innerText(),/\+1/);
    await player.evaluate(()=>{
      Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
      Object.defineProperty(navigator,'share',{value:async data=>{
        const image=data.files[0];
        const hash=await crypto.subtle.digest('SHA-256',await image.arrayBuffer());
        window.testShared={url:data.url,text:data.text,file:image.type,hash:Array.from(new Uint8Array(hash))};
      },configurable:true});
    });
    const again=player.waitForResponse(r=>r.url().endsWith('/api/game/share/claim'));
    await player.click('#share-native');assert.equal((await (await again).json()).bonus_draws_awarded,0);
    assert.doesNotMatch(await player.evaluate(()=>navigator.clipboard.readText()),/https?:\/\//);
    const native=await player.evaluate(()=>window.testShared);
    assert.equal(native.url,undefined);assert(native.text);assert.equal(native.file,'image/png');
    const readyDownload=player.waitForEvent('download');
    await player.click('#roast-export');
    const png=fs.readFileSync(await (await readyDownload).path());
    assert.deepEqual([...require('node:crypto').createHash('sha256').update(png).digest()],native.hash);
    await player.click('#roast-copy-invite');
    await player.waitForFunction(()=>!document.querySelector('#roast-copy-invite').disabled);
    const link=new URL((await player.evaluate(()=>navigator.clipboard.readText())).split('\n').at(-1));
    assert.equal(link.searchParams.get('activity_id'),play.activity_id);assert(link.searchParams.get('invite'));
    for(let count=0;count<3;count++){
      const friend=await browser.newContext({reducedMotion:'reduce'});await routeStudioApi(friend,base,api);
      await dismissAutomaticGuide(friend);
      try{
        const p=await friend.newPage();await p.goto(link.href);
        await p.locator('#characters [data-character="0"]').click();await p.click('#confirm-character');
        const beforeOpen=await state();
        assert.equal(beforeOpen.invite.valid_friends,count);assert.equal(beforeOpen.chances.invite_remaining,count);
        const opening=p.waitForResponse(r=>r.url().endsWith('/api/game/spin'));await p.click('#shuffle');
        assert((await opening).ok());
        const after=await state();
        assert.equal(after.invite.valid_friends,count+1);
        assert.equal(after.chances.invite_remaining,count+1);
        await p.locator('#reveal-tags').waitFor();
        await player.reload();
        await waitText(player,'#invite-quota',String(count+1)+'/3');
        await waitText(player,'#pack-wins','Packs opened today: 1');
        assert.equal(await player.locator('.invite-segments > span').count(),3);
        assert.equal(await player.locator('.invite-segments [data-earned]').count(),count+1);
        if(count<2){
          assert.match(await player.locator('#invite-next').innerText(),/\+1/);
          assert.doesNotMatch(await player.locator('#invite-next').innerText(),/\d\/\d/);
        }
      }finally{
        await friend.unrouteAll({behavior:'wait'});
        await friend.close();
      }
    }
    assert.equal((await state()).chances.invite_remaining,3);
    for(const width of [375,1280]){
      await player.setViewportSize({width,height:850});
      const dimensions=await player.evaluate(()=>{
        const boxes=['#share-ootd','#invite-progress','#invite-friends'].map(id=>document.querySelector(id).getBoundingClientRect());
        return {tops:boxes.map(box=>box.top),bottoms:boxes.map(box=>box.bottom),heights:boxes.map(box=>box.height),
          fits:boxes.every(box=>box.width>0&&box.left>=0&&box.right<=innerWidth)};
      });
      const aligned=values=>Math.max(...values)-Math.min(...values)<=1;
      const first=width===375?1:0;
      assert(dimensions.fits&&aligned(dimensions.tops.slice(first))&&aligned(dimensions.bottoms.slice(first)),JSON.stringify(dimensions));
      assert(dimensions.heights.every(height=>height>=44),JSON.stringify(dimensions));
    }
    await player.setViewportSize({width:375,height:850});
    await player.click('#campaign-owned summary');
    const redeem=player.waitForResponse(r=>r.url().endsWith('/api/game/rewards/redeem'));
    await player.locator('#campaign-awards button').click();
    assert.equal((await (await redeem).json()).redemption_status,'redeemed');
    await player.reload();await player.click('#campaign-owned summary');
    assert(await player.locator('#campaign-awards button').isDisabled());
    const admin={'X-Admin-Token':token};
    const reused=await context.request.post(api+'/api/admin/studio/compose',{headers:admin,data:{
      intent:'reuse',market:'JP',input_text:'复制到日本站',config:(await state()).config,
    }});
    assert(reused.ok());const jp=await reused.json();
    assert.equal(jp.config.tiers[1].reward.value,null);
    await show('operation');await ops.selectOption('#intent','generate');
    await ops.selectOption('#target-market','JP');
    await waitText(ops,'#preview','请补充 JP 站的 JPY');
    assert.equal(await ops.locator('#prize-inputs tbody tr').count(),5);
    await waitText(ops,'#market-setup-status','待补 10 项');
    await ops.selectOption('#intent','modify');
    const jpId=JSON.parse(await ops.inputValue('#json')).activity_id;
    await show('rewards');
    const productPrice=ops.locator('#prize-inputs [data-prize=T1_PRODUCT] [name=prize-amount]');
    await productPrice.fill('123');
    await ops.click('#save-top');await waitText(ops,'#ops-status','草稿已保存');
    await ops.reload();await waitText(ops,'#market-setup-title','JP 站奖池 · JPY');
    assert.equal(await ops.inputValue('#intent'),'modify');
    await show('rewards');
    await ops.selectOption('#target-market','AE');
    await waitText(ops,'#market-setup-title','AE 站奖池 · AED');
    const ae=JSON.parse(await ops.inputValue('#json'));
    assert.equal(ae.region,'AE');assert.notEqual(ae.activity_id,jpId);
    assert.equal(ae.default_locale,'ar-AE');assert.equal(ae.time_window.timezone,'Asia/Dubai');
    assert.equal(await productPrice.inputValue(),'');
    assert.match(await ops.locator('#ai-output').innerText(),/AED/);
    assert.doesNotMatch(await ops.locator('#ai-output').innerText(),/JPY|Asia\/Tokyo/);
    assert.match(await ops.locator('#connection').innerText(),/^AE ·/);
    assert.match(await ops.locator('#workspace-activity option:checked').innerText(),/^AE ·/);
    await waitText(ops,'#market-setup-status','待补 10 项');
    await productPrice.fill('8');
    let releaseRequest,markRequested;
    const pending=new Promise(resolve=>{releaseRequest=resolve;});
    const started=new Promise(resolve=>{markRequested=resolve;});
    const routePattern='**/api/admin/studio/compose';
    const slowResponse=async route=>{
      if(route.request().postDataJSON().market!=='DE')return route.fallback();
      markRequested();await pending;await route.fulfill({status:503,body:'{}'});
    };
    await ops.route(routePattern,slowResponse);
    await ops.selectOption('#target-market','DE');await started;
    await ops.selectOption('#target-market','FR');await waitText(ops,'#market-setup-title','FR 站奖池 · EUR');
    const lateResponse=ops.waitForResponse(r=>r.url().endsWith('/api/admin/studio/compose')&&r.status()===503);
    releaseRequest();await lateResponse;await ops.unroute(routePattern,slowResponse);
    assert.equal(await ops.inputValue('#target-market'),'FR');
    assert.equal(await productPrice.inputValue(),'');
    await ops.selectOption('#target-market','AE');await waitText(ops,'#market-setup-title','AE 站奖池 · AED');
    assert.equal(await productPrice.inputValue(),'8');
    assert.match(await ops.locator('#target-market option[value="MY"]').innerText(),/五档奖池待官方收录/);
    assert.doesNotMatch(await ops.locator('#target-market option[value="JP"]').innerText(),/待官方收录/);
    await ops.selectOption('#target-market','MY');await waitText(ops,'#ops-status','马来西亚（MY）');
    assert.match(await ops.locator('#ops-status').innerText(),/当前仍在编辑 AE 站/);
    assert.equal(await ops.inputValue('#target-market'),'AE');
    assert.equal(await productPrice.inputValue(),'8');
    await ops.selectOption('#target-market','CH');await waitText(ops,'#ops-status','瑞士（CH）');
    assert.equal(await ops.inputValue('#target-market'),'AE');
    assert.equal(await productPrice.inputValue(),'8');
    await ops.selectOption('#target-market','JP');await waitText(ops,'#market-setup-title','JP 站奖池 · JPY');
    assert.equal(JSON.parse(await ops.inputValue('#json')).activity_id,jpId);
    assert.equal(await productPrice.inputValue(),'123');
    await waitText(ops,'#market-setup-status','待补 9 项');
    await productPrice.fill('124');
    await waitText(ops,'#workspace-player','预览日本站草稿');
    await ops.click('#workspace-player');
    await ops.locator('#studio-return').waitFor();
    assert.equal(new URL(ops.url()).searchParams.get('studio_preview'),jpId);
    assert.equal(await ops.locator('html').getAttribute('lang'),'ja-JP');
    if(await ops.locator('#character-picker').evaluate(el=>el.open)){
      await ops.locator('#characters [data-character="0"]').click();await ops.click('#confirm-character');
    }
    await ops.click('#campaign-offers [data-prize=T2_GOLD] button');
    await ops.locator('#prize-dialog[open]').waitFor();
    await ops.click('#prize-dialog .close');
    await ops.click('#studio-return');
    await waitText(ops,'#ops-status','已返回 JP 站');
    assert.equal(await ops.inputValue('#target-market'),'JP');
    assert.equal(JSON.parse(await ops.inputValue('#json')).activity_id,jpId);
    await show('rewards');
    assert.equal(await productPrice.inputValue(),'124');
    await ops.selectOption('#target-market','AE');await waitText(ops,'#market-setup-title','AE 站奖池 · AED');
    assert.equal(await productPrice.inputValue(),'8');
    await ops.selectOption('#target-market','JP');await waitText(ops,'#market-setup-title','JP 站奖池 · JPY');
    assert.equal(await productPrice.inputValue(),'124');
    await productPrice.fill('');
    await ops.click('#market-setup-next');
    assert(await ops.locator('[data-prize=T1_PRODUCT] [name=prize-amount]').evaluate(input=>input===document.activeElement));
    await show('publish');await ops.click('#validate-draft');
    assert(await ops.locator('#publish').isDisabled());
    await show('rewards');await show('coupons');
    const jpStock=[25,80,240,650,1300];
    for(const [i,stock] of jpStock.entries()){
      const row=ops.locator('#prize-inputs tbody tr').nth(i);
      assert.equal(await row.locator('[name=stock]').inputValue(),'');
      await row.locator('[name=stock]').fill(String(stock));
      await row.locator('[name=probability]').fill('0');
      if(i<3){
        assert.equal(await row.locator('[name=prize-currency]').inputValue(),'JPY');
        assert(await row.locator('[name=prize-currency]').evaluate(input=>input.readOnly));
        await row.locator('[name=prize-amount]').fill(['100','5000','1000'][i]);
      }
      if(i===1||i===2)await ops.locator('#selected-coupons [data-index="'+i+'"] [name=min-spend]').fill(i===1?'19900':'4900');
    }
    await waitText(ops,'#market-setup-status','本站价格和库存已填齐');
    await show('time');await ops.fill('[name=start]','2026-12-01T00:00');await ops.fill('[name=end]','2026-12-31T23:59');
    await show('node');await ops.locator('[name=node-confirmed]').check();
    await show('publish');await ops.click('#validate-draft');await waitText(ops,'#preview-validation','校验通过');
    const jpPublication=ops.waitForResponse(r=>r.url().endsWith('/api/admin/activities/publish'));
    await ops.click('#publish');const publication=await jpPublication;assert(publication.ok(),await publication.text());
    jp.config=publication.request().postDataJSON().config;
    jp.details=publication.request().postDataJSON().details;
    await ops.waitForFunction(()=>!document.querySelector('#workspace').inert);
    const [product,gold,silver]=jp.config.tiers;
    assert.equal(product.reward.value,100);
    assert.deepEqual(jp.config.tiers.map(t=>t.stock_total),jpStock);
    await show('operation');await ops.selectOption('#intent','generate');
    await ops.selectOption('#target-market','US');await waitText(ops,'#preview','已带入 US 站的 USD');
    await ops.selectOption('#target-market','JP');await waitText(ops,'#preview','已带入 JP 站的 JPY');
    const switched=JSON.parse(await ops.inputValue('#json'));
    assert.deepEqual(switched.tiers,jp.config.tiers);
    assert.equal(switched.default_locale,'ja-JP');
    const jpUrl=new URL(url);jpUrl.searchParams.set('activity_id',jp.config.activity_id);
    jpUrl.searchParams.set('lang','zh');
    await player.goto(jpUrl.href);
    await openPool();
    await pool.locator('[data-prize=T1_PRODUCT]').waitFor();
    assert.equal(await player.locator('html').getAttribute('lang'),'ja-JP');
    assert.equal(new URL(player.url()).searchParams.get('lang'),'ja-JP');
    assert.match(await player.locator('#invite-friends').innerText(),/招待/);
    assert.equal(await pool.locator('[data-prize=T1_PRODUCT] .coupon-stock').innerText().then(s=>s.includes('25')),true);
    assert.equal((await state()).tiers[0].issued,4);
    const miss=player.waitForResponse(r=>r.url().endsWith('/api/game/spin'));
    await player.click('#shuffle');
    assert.equal((await (await miss).json()).draw.is_win,false);
    await player.click('#reveal-tags');
    await player.locator('#roast-dialog[open]').waitFor();
    assert.equal(await modal.count(),0);
    assert(await player.locator('#roast-note').evaluate(note=>!note.closest('.roast-surface')&&note.nextElementSibling.matches('.buttons')&&!note.hidden));
    await player.locator('#roast-dialog .close').click();
    const finalDraw=await context.request.post(api+'/api/game/spin',{data:{
      activity_id:jp.config.activity_id,user_id:user,request_id:'use-last-test-chance',
    }});
    assert.equal((await finalDraw.json()).remaining_chances,0);
    await player.reload();
    await openPool();
    await pool.locator('[data-prize]').first().waitFor();
    assert(await player.locator('#draw').isDisabled());
    assert.equal(await player.locator('#prize-preview-link').isVisible(),false);
    const testUrl=new URL(player.url());testUrl.searchParams.set('prize_preview','1');
    await player.goto(testUrl.href);
    await player.locator('#preview-count').waitFor();
    assert.equal(await player.locator('#prize-preview-link').isVisible(),true);
    const stats=async()=>context.request.get(api+'/api/admin/activities/stats?activity_id='+jp.config.activity_id,{headers:admin}).then(r=>r.json());
    const before=await stats();
    let spinRequests=0;
    player.on('request',r=>{if(r.url().endsWith('/api/game/spin'))spinRequests++;});
    const roast=player.locator('#roast-dialog[open]');
    async function cardContents(){
      await roast.waitFor();
      await roast.locator('#roast-photo[data-look-id][src]').evaluate(img=>img.decode());
      const line=await roast.locator('#roast-line').innerText();
      const items=await roast.locator('#roast-items li').allTextContents();
      assert(line.trim()&&items.length>0);
      return {line,items};
    }
    await player.click('#shuffle');await player.click('#reveal-tags');
    await cardContents();
    assert.equal(await modal.count(),0);
    assert.equal(await roast.locator('[data-prize]').count(),0);
    assert.match(await roast.locator('#roast-note').innerText(),/当た|当選|クーポン/);
    assert.match(await player.locator('#preview-count').innerText(),/1\D+0/);
    const box=await roast.boundingBox();
    assert(box.x>=0&&box.x+box.width<=376);
    await roast.locator('.close').click();
    assert.deepEqual(await stats(),before);
    // The live pool above always misses. Choosing a tier only guarantees the local rehearsal.
    for(const id of ['T1_PRODUCT','T2_GOLD']){
      const choice=player.locator('#preview-tier input[value="'+id+'"]');
      await choice.click();
      assert(await choice.isChecked());
      await player.click('#shuffle');
      assert(await choice.isDisabled());
      await player.click('#reveal-tags');
      await modal.locator('#prize-reveal [data-prize="'+id+'"]').waitFor();
      await modal.locator('#prize-continue').click();
      await roast.locator('.close').click();
      assert(await choice.isChecked());
    }
    assert.match(await player.locator('#preview-count').innerText(),/3\D+2/);
    assert.equal(spinRequests,0);
    assert.deepEqual(await stats(),before);
    await player.locator('#preview-tier input[value=""]').click();
    silver.probability=1;
    const silverPool=await context.request.post(api+'/api/admin/activities/publish',{headers:admin,
      data:{config:jp.config,details:jp.details,expected_version:1}});
    assert(silverPool.ok(),await silverPool.text());
    await player.reload();await player.locator('#preview-count').waitFor();
    await player.setViewportSize({width:1280,height:820});
    await player.click('#shuffle');await player.locator('#reveal-tags').waitFor();
    await player.emulateMedia({reducedMotion:'no-preference'});
    for(const i of [3,1,2]){
      await cards.nth(i).click();
      await cards.nth(i).locator('.tag-content:not([aria-hidden=true])').waitFor();
      assert.equal(await player.locator('.prize-emission').count(),0);
    }
    await cards.first().click();
    const emission=player.locator('.prize-emission[data-prize=T3_SILVER]');
    await emission.waitFor();
    assert.equal(await modal.count(),0);
    assert.equal(await emission.locator('.launched-ticket').textContent(),'III');
    assert.equal(await emission.locator('.ticket-amount,.ticket-minimum,img').count(),0);
    const light=await emission.locator('.prize-light').boundingBox(),last=await cards.first().boundingBox();
    assert(Math.abs(light.x-last.x-last.width/2)<last.width*.15);
    await emission.waitFor({state:'detached'});
    await modal.locator('.printing-sheet').waitFor({state:'detached'});
    await player.emulateMedia({reducedMotion:'reduce'});
    await modal.locator('.ticket-3').waitFor();
    assert.equal(await modal.locator('#prize-heading').innerText(),'お試し抽選の賞品');
    assert.match(await modal.locator('.ticket-amount').innerText(),/^[￥¥]1,000$/);
    assert.match(await modal.locator('.ticket-minimum').innerText(),/^[￥¥]4,900以上で利用可$/);
    assert.equal(await roast.count(),0);
    if(output)await player.screenshot({path:path.join(output,'silver-win-desktop.png')});
    await modal.locator('#prize-continue').click();
    const winningCard=await cardContents();
    await roast.locator('#roast-share').click();
    await roast.locator('#roast-copy-invite').click();
    await waitText(player,'#roast-share-status','招待リンクをコピーしました');
    const previewLink=new URL(await player.evaluate(()=>navigator.clipboard.readText()));
    assert.equal(previewLink.searchParams.get('activity_id'),jp.config.activity_id);
    assert.equal(previewLink.searchParams.get('lang'),'ja-JP');
    assert(previewLink.searchParams.get('invite'));assert(!previewLink.searchParams.has('prize_preview'));
    const previewFriend=await browser.newContext();
    try{
      await routeStudioApi(previewFriend,base,api);
      const visit=await previewFriend.newPage();const binding=visit.waitForResponse(r=>r.url().endsWith('/api/game/invite/accept'));
      await visit.goto(previewLink.href);assert.equal((await (await binding).json()).status,'pending_first_pack_open');
      await visit.locator('#invite-friends:enabled').waitFor({state:'attached'});
    }finally{
      await previewFriend.unrouteAll({behavior:'wait'});await previewFriend.close();
    }
    assert.equal(await roast.locator('[data-prize], .reward-ticket').count(),0);
    assert(await roast.locator('#roast-note').isHidden());
    if(output)await roast.screenshot({path:path.join(output,'silver-outfit-card.png')});
    assert.match(await player.locator('#preview-count').innerText(),/1\D+1/);
    await roast.locator('.close').click();
    await player.reload();await player.locator('#preview-count').waitFor();
    await player.click('#albumBtn');await player.click('#historyBtn');
    await player.locator('#history-list button').first().click({timeout:10000}).catch(async error=>{
      const history=await player.locator('#history-list').textContent();
      throw new Error('Preview history: '+history+'; browser errors: '+errors.join(', '),{cause:error});
    });
    assert.deepEqual(await cardContents(),winningCard);
    assert.equal(await roast.locator('[data-prize], .reward-ticket').count(),0);
    assert.equal(await modal.count(),0);
    assert.deepEqual(await stats(),before);
    assert.equal(spinRequests,0);
    await roast.locator('.close').click();
    gold.probability=1;silver.probability=0;
    const goldPool=await context.request.post(api+'/api/admin/activities/publish',{headers:admin,
      data:{config:jp.config,details:jp.details,expected_version:2}});
    assert(goldPool.ok(),await goldPool.text());
    await player.setViewportSize({width:375,height:812});
    jpUrl.searchParams.delete('lang');jpUrl.searchParams.set('prize_preview','1');
    await player.goto(jpUrl.href);await player.locator('#preview-count').waitFor();
    await player.locator('html[lang="ja-JP"]:not([data-loading-language])').waitFor({state:'attached'});
    assert.equal(await player.locator('html').getAttribute('lang'),'ja-JP');
    await player.click('#shuffle');await player.click('#reveal-tags');
    await modal.locator('.ticket-2').waitFor();
    assert.match(await modal.locator('.ticket-amount').innerText(),/^[￥¥]5,000$/);
    assert.match(await modal.locator('.ticket-minimum').innerText(),/^[￥¥]19,900以上で利用可$/);
    if(output)await modal.screenshot({path:path.join(output,'jp-gold-win-mobile.png')});
    assert.deepEqual(errors,[]);
    console.log('PASS: live win and miss, preview after quota exhaustion, prize then roast on win, direct roast on miss, saved card, mobile/desktop dialogs, independent inventory, share and redemption');
  }finally{
    try{
      await context?.unrouteAll({behavior:'wait'});
    }finally{
      try{await browser?.close();}finally{svc.close();}
    }
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
