const assert = require('node:assert/strict');
const {mkdirSync} = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {startStudioService,routeStudioApi,dismissAutomaticGuide} = require('./studio-service.cjs');

const generate = '给法国站做一个年末穿搭抽奖，页面用法语。每天每人两次。奖池放两档模拟券：满 50 欧减 5 欧，满 80 欧减 10 欧。第一档领取后 24 小时有效，第二档领取后 72 小时有效。';

async function waitText(page, selector, text){
  await page.waitForFunction(([selector,text])=>document.querySelector(selector)?.textContent.includes(text),[selector,text]);
}

async function submitPrompt(page,prompt){
  await page.fill('#prompt',prompt);
  await page.locator('#ai-form button[type=submit], #ai-form button:not([type])').last().click();
}

async function send(page,prompt){
  const reply=page.waitForResponse(response=>response.url().endsWith('/api/admin/studio/compose')&&
    response.request().postDataJSON()?.input_text===prompt);
  await submitPrompt(page,prompt);
  const response=await reply;
  assert(response.ok(),await response.text());
  await page.waitForFunction(()=>!document.querySelector('#workspace').inert);
  return response.json();
}

async function main(){
  const {base,api,token,close}=await startStudioService();
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE});
    const context=await browser.newContext({viewport:{width:1280,height:1000},reducedMotion:'reduce'});
    const errors=[];
    context.on('page',page=>{
      page.setDefaultTimeout(15000);
      page.on('pageerror',error=>errors.push(error.message));
    });
    await context.route('https://**',route=>route.abort());
    await routeStudioApi(context,base,api);
    await dismissAutomaticGuide(context);

    const ops=await context.newPage();
    const group=id=>ops.locator('#group-'+id).evaluate(group=>{group.open=true;});
    const field=name=>ops.locator((name==='min-spend'?'#selected-coupons':'#prize-inputs')+' [name="'+name+'"]');
    const values=name=>field(name).evaluateAll(inputs=>inputs.map(input=>input.value));
    const idle=()=>ops.waitForFunction(()=>!document.querySelector('#workspace').inert);
    const readConfig=async()=>JSON.parse(await ops.inputValue('#json'));
    await ops.goto(base+'/studio.html');
    await ops.fill('#token',token);
    await ops.click('#auth button');
    await waitText(ops,'#version','V1');
    const draft=await send(ops,generate);
    assert.equal(draft.status,'draft');
    assert.equal(draft.config.region,'FR');
    assert.equal(draft.config.default_locale,'fr-FR');
    assert.equal(draft.config.tiers.length,2);
    await group('rewards');
    await ops.locator('.discount-pool > summary').click();
    await ops.fill('#discount-anchor','80');
    await ops.fill('#discount-hours','24');
    await ops.click('#apply-discount-pool');
    await ops.locator('#confirm-discount-pool').click();
    await idle();
    assert.deepEqual(await values('prize-amount'),['80','40','24','8']);
    const preset='按本站消费基准 B=100 生成四档满减奖池，领取后 24 小时有效';
    await submitPrompt(ops,preset);
    const confirm=ops.locator('#confirm-discount-pool');
    await confirm.waitFor();
    assert.deepEqual(await values('prize-amount'),['80','40','24','8']);
    await ops.keyboard.press('Escape');
    await confirm.waitFor({state:'hidden'});
    await idle();
    assert.deepEqual(await values('prize-amount'),['80','40','24','8']);
    await submitPrompt(ops,preset);
    await confirm.click();
    await idle();
    assert.deepEqual(await values('prize-amount'),['100','50','30','10']);
    assert.deepEqual(await values('min-spend'),['400','250','200','100']);
    assert.deepEqual(await values('prize-currency'),['EUR','EUR','EUR','EUR']);
    assert.deepEqual(await values('probability'),['0.5','3','12','20']);
    assert.deepEqual(await values('stock'),['10','60','240','400']);
    await waitText(ops,'#prize-totals','35.5%');
    await waitText(ops,'#prize-totals','64.5%');
    await waitText(ops,'#prize-estimate','355');
    await waitText(ops,'#prize-estimate','EUR 7,600');

    const ambiguous=await send(ops,'法国年末活动的奖品翻倍');
    assert.equal(ambiguous.status,'clarification_required');
    assert.deepEqual(await values('prize-amount'),['100','50','30','10']);
    const edit=await send(ops,'第四档券改成领取后 48 小时有效');
    const [first,second,third,winningTier]=edit.config.tiers;
    const hours=tier=>edit.details.coupons[tier.prize_id].validity.hours;
    assert.deepEqual([first,second,third].map(hours),[24,24,24]);
    assert.equal(hours(winningTier),48);
    const beforeStock=await readConfig();
    await submitPrompt(ops,'英国站头奖再追加20张');
    await waitText(ops,'#ai-output .assistant-message:last-child','请先打开');
    assert.deepEqual(await readConfig(),beforeStock);
    await submitPrompt(ops,'头奖再追加20张');
    const stockReview=ops.locator('.review-changes button.primary');
    await stockReview.waitFor();
    assert.deepEqual(await readConfig(),beforeStock);
    await stockReview.click();
    await idle();
    beforeStock.tiers[0].stock_total+=20;
    assert.deepEqual(await readConfig(),beforeStock);
    await ops.click('#save-top');
    await waitText(ops,'#ops-status','草稿已保存');
    await ops.reload();
    await waitText(ops,'#ai-output','48 小时');
    await group('rewards');
    await group('coupons');
    assert.deepEqual(await values('stock'),['30','60','240','400']);
    assert.equal(await ops.locator('#selected-coupons [name=hours]').last().inputValue(),'48');

    await group('time');
    await ops.fill('[name=start]','2026-12-01T00:00');
    await ops.fill('[name=end]','2026-12-31T23:59');
    await group('publish');
    await field('probability').last().fill('100');
    await waitText(ops,'#prize-totals','115.5%');
    await ops.click('#validate-draft');
    await ops.locator('#ops-status.error, #ops-status[data-error]').waitFor();
    assert(!(await ops.locator('#preview-dialog').isVisible()));
    assert(await ops.locator('#publish').isDisabled());
    for(let i=0;i<3;i++)await field('probability').nth(i).fill('0');
    await field('stock').last().fill('1');
    await ops.click('#validate-draft');
    await waitText(ops,'#preview-validation','校验通过');
    assert.equal(await ops.locator('#preview-prizes .coupon-row').count(),4);
    await waitText(ops,'#preview-prizes','48');
    await ops.click('#publish');
    await waitText(ops,'#ops-status','已发布');
    const published=await readConfig();
    console.log('PASS: AI draft, four-tier EUR preset, scoped AI validity and stock edits, local draft recovery, validation and publish');

    await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:base});
    const player=await context.newPage();
    await player.addInitScript(()=>Object.defineProperty(navigator,'share',{value:undefined}));
    await player.goto(await ops.locator('#look-link').getAttribute('href'));
    await player.locator('#characters [data-character="0"]').click();
    await player.click('#confirm-character');
    await player.click('#prize-drawer summary');
    const offer=player.locator('#campaign-offers [data-prize="'+winningTier.prize_id+'"]');
    await offer.waitFor();
    assert.equal(await player.locator('html').getAttribute('lang'),'fr-FR');
    assert.equal(await player.locator('#campaign-offers .coupon-row').count(),4);
    assert.match(await offer.innerText(),/10\s*€.*100\s*€.*48/s);
    const spin=player.waitForResponse(response=>response.url().endsWith('/api/game/spin'));
    await player.click('#shuffle');
    const result=await (await spin).json();
    await player.click('#reveal-tags');
    await player.locator('#prize-dialog[open]').waitFor();
    const issued=result.coupon_award;
    assert.equal(issued.prize_id,winningTier.prize_id);
    assert.equal((Date.parse(issued.expires_at)-Date.parse(issued.issued_at))/3600000,48);
    const winningCard=player.locator('#prize-dialog [data-prize="'+winningTier.prize_id+'"]');
    await winningCard.waitFor();
    assert.match(await winningCard.innerText(),/10\s*€/);
    await player.locator('#prize-continue').click();
    await player.locator('#roast-dialog[open]').waitFor();
    assert.equal(await player.locator('#roast-dialog [data-prize]').count(),0);

    const invitationResponse=player.waitForResponse(response=>response.url().endsWith('/api/game/share'));
    await player.click('#roast-share');
    await player.click('#roast-copy-invite');
    const invitation=await (await invitationResponse).json();
    assert.equal(invitation.granted,0);
    assert.equal(invitation.remaining_chances,result.remaining_chances);
    await player.locator('#roast-share-status').waitFor();
    const shared=await player.evaluate(()=>navigator.clipboard.readText());
    const inviteUrl=new URL(shared.trim().split('\n').at(-1));
    assert.equal(inviteUrl.searchParams.get('invite'),invitation.invite_id);
    assert.equal(inviteUrl.searchParams.get('activity_id'),result.activity_id);
    const friendContext=await browser.newContext({reducedMotion:'reduce'});
    try{
      await routeStudioApi(friendContext,base,api);
      await dismissAutomaticGuide(friendContext);
      const friend=await friendContext.newPage();
      await friend.goto(inviteUrl.href);
      await friend.locator('#characters [data-character="0"]').click();
      await friend.click('#confirm-character');
      const friendSpin=friend.waitForResponse(response=>response.url().endsWith('/api/game/spin'));
      await friend.click('#shuffle');
      const response=await friendSpin;
      assert.equal(response.request().postDataJSON().invite_id,invitation.invite_id);
      assert.equal((await response.json()).invite_bonus_granted,1);
    }finally{
      await friendContext.unrouteAll({behavior:'wait'});
      await friendContext.close();
    }
    await player.reload();
    if(!await player.locator('#prize-drawer').evaluate(drawer=>drawer.open))await player.click('#prize-drawer > summary');
    await offer.waitFor();
    await waitText(player,'#chance',String(result.remaining_chances+1));
    console.log('PASS: shared OOTD link credits the inviter only after another browser completes a draw');
    assert.equal(await offer.getAttribute('data-availability'),'exhausted');
    await player.locator('#campaign-owned-title').click();
    const wallet=player.locator('#campaign-awards [data-prize="'+winningTier.prize_id+'"]');
    await wallet.waitFor();
    assert.equal(await player.locator('#campaign-awards .coupon-row').count(),1);
    await player.click('#shuffle');
    await player.click('#reveal-tags');
    await player.locator('#roast-dialog[open]').waitFor();
    assert.equal(await player.locator('#roast-dialog [data-prize]').count(),0);
    assert.equal((await player.locator('#roast-note').innerText()).trim(),edit.config.copy['fr-FR'].miss);
    console.log('PASS: localized player prize pool, 48-hour award, exhausted stock and retained coupon on reload, no-award card');

    await group('operation');
    await ops.selectOption('#intent','reuse');
    await ops.selectOption('#target-market','GB');
    await waitText(ops,'#preview','目标站点预览');
    const targetDraft=await readConfig();
    await submitPrompt(ops,'复制为英国站年末活动');
    await waitText(ops,'#ai-output .assistant-message:last-child','本币消费基准');
    assert.deepEqual(await readConfig(),targetDraft);
    await submitPrompt(ops,'复制为英国站年末活动。消费基准 B=80 EUR');
    await waitText(ops,'#ai-output .assistant-message:last-child','GBP');
    assert.deepEqual(await readConfig(),targetDraft);
    await submitPrompt(ops,'复制为英国站年末活动。消费基准 B=80 GBP');
    await confirm.waitFor();
    assert.deepEqual(await readConfig(),targetDraft);
    await confirm.click();
    await idle();
    const copied=await readConfig();
    assert.notEqual(copied.activity_id,published.activity_id);
    assert.equal(copied.region,'GB');
    assert.equal(copied.default_locale,'en-GB');
    assert.deepEqual(copied.limits,published.limits);
    assert.deepEqual(await values('prize-currency'),['GBP','GBP','GBP','GBP']);
    assert.deepEqual(await values('prize-amount'),['80','40','24','8']);
    assert.deepEqual(await values('min-spend'),['320','200','160','80']);
    assert.deepEqual(copied.tiers.map(tier=>[tier.probability,tier.stock_total]),
      published.tiers.map(tier=>[tier.probability,tier.stock_total]));
    assert.equal(await ops.locator('#selected-coupons [name=hours]').last().inputValue(),'48');
    const source=await context.request.get(api+'/api/admin/activities?activity_id='+published.activity_id,{
      headers:{'X-Admin-Token':token},
    });
    assert(source.ok());
    assert.deepEqual((await source.json()).config.tiers,published.tiers);
    await group('node');
    await ops.locator('[name=node-confirmed]').check();
    await group('time');
    await ops.fill('[name=start]','2026-12-01T00:00');
    await ops.fill('[name=end]','2026-12-31T23:59');
    await group('publish');
    await ops.click('#validate-draft');
    await waitText(ops,'#preview-validation','校验通过');
    await ops.click('#publish');
    await waitText(ops,'#ops-status','已发布');

    const mobile=await browser.newContext({
      viewport:{width:375,height:812},isMobile:true,hasTouch:true,reducedMotion:'reduce',
    });
    mobile.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
    try{
      await routeStudioApi(mobile,base,api);
      await dismissAutomaticGuide(mobile);
      const page=await mobile.newPage();
      await page.goto(await ops.locator('#look-link').getAttribute('href'));
      await page.locator('#characters [data-character="0"]').click();
      await page.click('#confirm-character');
      await page.click('#prize-drawer summary');
      const offers=page.locator('#campaign-offers');
      await offers.locator('.coupon-row').last().waitFor();
      assert.equal(await page.locator('html').getAttribute('lang'),'en-GB');
      assert.equal(await offers.locator('.coupon-row').count(),4);
      assert.match(await offers.locator('.coupon-row').last().innerText(),/£8.*£80.*48/s);
      assert.match(await offers.locator('.coupon-row').first().innerText(),/30/);
      assert.match(await offers.locator('.coupon-row').last().innerText(),/100%.*1/s);
      const mobileLayout=await page.evaluate(()=>{
        const nav=document.querySelector('.main-nav');
        const rect=nav.getBoundingClientRect();
        const style=getComputedStyle(nav);
        return {width:document.documentElement.scrollWidth,navFits:rect.left>=0&&rect.right<=innerWidth,
          navScrolls:style.overflowX==='auto'&&style.flexWrap==='nowrap'};
      });
      assert.equal(mobileLayout.width,375);
      assert(mobileLayout.navFits&&mobileLayout.navScrolls,'The single-row navigation scrolls within the phone viewport.');
      await page.locator('#shuffle:enabled').waitFor();
      const output=process.env.STYLE_SLOT_TEST_OUTPUT;
      if(output){
        mkdirSync(output,{recursive:true});
        await offers.evaluate(node=>{
          const header=document.querySelector('body > header').getBoundingClientRect().height;
          window.scrollBy(0,node.getBoundingClientRect().top-header-8);
        });
        await page.screenshot({path:path.join(output,'gb-player-prize-pool-375.png')});
      }
    }finally{
      await mobile.unrouteAll({behavior:'wait'});
      await mobile.close();
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: cross-market GBP copy preserves source activity, publishes separately, and shows localized prizes, odds and stock at 375px');
  }finally{
    try{
      for(const context of browser?.contexts()??[])await context.unrouteAll({behavior:'wait'});
      await browser?.close();
    }finally{close();}
  }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
