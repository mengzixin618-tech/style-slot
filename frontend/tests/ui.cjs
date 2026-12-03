// Additional browser checks run with the isolated campaign server from merchandising.cjs.
const assert=require('node:assert/strict');
module.exports=async function checkUI({base,ctx,ops,player,api,adminHeaders,text}){
  const has=text;
  const admin=async query=>(await ctx.request.get(api+'/api/admin/activities'+query,{headers:adminHeaders})).json();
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

  await player.goto(base+'/demo.html?market=MX#game');
  await text(player,'#chance','2');
  await player.locator('#studio-entry').click();
  await player.waitForURL('**/demo.html?market=MX#studio');
  await player.fill('#limit','4');await player.click('#editor button[type=submit]');await player.click('#publish');
  await text(player,'#live-version','V2');
  await player.locator('.test-panel summary').click();
  await player.selectOption('#scenario','timeout');
  await text(player,'#studio-note','已设置');
  await player.click('#to-game');await text(player,'#chance','4');
  await player.click('#draw');await text(player,'#draw','重试');
  await player.click('#draw');await text(player,'#chance','3');
  await player.click('#angles button:nth-child(5)');
  await player.waitForFunction(()=>document.querySelector('#model').src.endsWith('-4.webp')&&document.querySelector('#model').naturalWidth>0);
  assert.equal(await player.locator('#angles button').count(),8);
  if(process.env.STYLE_SLOT_OFFLINE_HTML){
    const offline=await ctx.newPage();
    const network=[];
    offline.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
    await offline.goto(require('node:url').pathToFileURL(process.env.STYLE_SLOT_OFFLINE_HTML).href);
    await text(offline,'#intro','40');await offline.click('#next');await offline.click('#save');
    await offline.waitForFunction(()=>document.querySelector('#model').naturalWidth>0);
    assert(await offline.locator('#campaign').isHidden());assert.deepEqual(network,[]);
  }
};
