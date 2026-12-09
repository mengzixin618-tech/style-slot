const assert=require('node:assert/strict');
const http=require('node:http');
const {once}=require('node:events');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {startStudioService,routeStudioApi}=require('./studio-service.cjs');

const prompt='给法国站做一个年末穿搭抽奖，页面用法语。奖池放两档模拟券：满50欧减5欧，满80欧减10欧。第一档领取后24小时有效，第二档领取后72小时有效。';
const edit='只把第二档改为 48 小时';
const fixtureSummary='法国年末穿搭，两档模拟券对应不同消费门槛。';
const scheduleQuestion='黑五的建议排期是错的吧';
const scheduleFollowup='那黑五是多少';
const answerSummary='法国站下一次黑五是 2027-11-26，本轮建议按巴黎时间安排。';

async function startFixture(){
  let calls=0;
  const questions=[];
  const server=http.createServer(async (request,response)=>{
    response.setHeader('Content-Type','application/json');
    if(request.method!=='POST'||request.url!=='/chat/completions'||request.headers.authorization!=='Bearer studio-fixture'){
      response.writeHead(401).end('{}');
      return;
    }
    const chunks=[];
    for await(const chunk of request)chunks.push(chunk);
    const body=JSON.parse(Buffer.concat(chunks));
    const incoming=JSON.parse(body.messages.at(-1).content);
    calls++;
    if(incoming.input===edit){
      response.writeHead(503).end(JSON.stringify({error:{message:'fixture provider unavailable'}}));
      return;
    }
    if([scheduleQuestion,scheduleFollowup].includes(incoming.input)){
      questions.push(incoming);
      response.end(JSON.stringify({choices:[{message:{content:JSON.stringify({summary:answerSummary})}}]}));
      return;
    }
    const result={
      summary:fixtureSummary,
      copy:{'fr-FR':{title:'L’atelier de fin d’année'}},
      tiers:[{reward:{value:9999}}],
    };
    response.end(JSON.stringify({model:'studio-fixture',choices:[{message:{content:JSON.stringify(result)}}]}));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {url:'http://127.0.0.1:'+server.address().port,calls:()=>calls,questions,close:()=>server.close()};
}

async function main(){
  const live=process.argv.includes('--live');
  const fixture=live?null:await startFixture();
  let service,browser;
  try{
    service=await startStudioService({liveModel:live,fixtureModelUrl:fixture?.url});
    const {base,api,token}=service;
    browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE});
    const context=await browser.newContext({reducedMotion:'reduce'});
    await routeStudioApi(context,base,api);
    const stateResponse=await context.request.get(api+'/api/admin/studio/status',{headers:{'X-Admin-Token':token}});
    assert.equal(stateResponse.status(),200);
    assert.equal((await stateResponse.json()).status,'ready','The Studio model is not configured.');
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(base+'/studio.html');
    await page.fill('#token',token);
    await page.click('#auth button');
    await page.waitForFunction(()=>document.querySelector('#version').textContent.includes('V1'));

    async function send(input){
      const reply=page.waitForResponse(response=>response.url().endsWith('/api/admin/studio/compose')&&
        response.request().postDataJSON()?.input_text===input);
      await page.fill('#prompt',input);
      await page.locator('#ai-form button[type=submit], #ai-form button:not([type])').last().click();
      const response=await reply;
      assert(response.ok());
      await page.waitForFunction(()=>!document.querySelector('#workspace').inert);
      return response.json();
    }
    const generated=await send(prompt);
    assert.equal(generated.model.status,'used',generated.model.label);
    assert.equal(generated.config.region,'FR');
    assert.equal(generated.config.default_locale,'fr-FR');
    assert.deepEqual(generated.config.tiers.map(tier=>tier.reward.value),[5,10]);
    assert.deepEqual(generated.config.tiers.map(tier=>tier.reward.currency),['EUR','EUR']);
    assert.equal(await page.locator('#model-state').getAttribute('data-state'),'used');
    if(fixture){
      assert.equal(generated.model_summary,fixtureSummary);
      await page.getByText(fixtureSummary,{exact:true}).waitFor();
    }
    const modified=await send(edit);
    assert.equal(modified.model.status,fixture?'failed':'used',modified.model.label);
    assert.deepEqual(modified.config.tiers,generated.config.tiers);
    assert.deepEqual(Object.values(modified.details.coupons).map(coupon=>coupon.validity.hours),[24,48]);
    assert.equal(await page.locator('#model-state').getAttribute('data-state'),fixture?'failed':'used');
    if(fixture){
      const first=await send(scheduleQuestion);
      assert.equal(first.status,'answered');
      assert.equal(first.model_summary,answerSummary);
      const reply=page.locator('#ai-output .assistant-message').last();
      assert.equal(await reply.locator(':scope > p').first().textContent(),answerSummary);
      const second=await send(scheduleFollowup);
      assert.equal(second.model_summary,answerSummary);
      assert.equal(fixture.questions[1].calendar_facts.black_friday.next_date,'2027-11-26');
      assert.deepEqual(fixture.questions[1].history.slice(-2),[
        {role:'user',content:scheduleQuestion},{role:'assistant',content:answerSummary},
      ]);
    }

    for(const group of ['time','rewards','publish']){
      await page.locator('#group-'+group).evaluate(section=>{section.open=true;});
    }
    await page.fill('[name=start]','2026-12-01T00:00');
    await page.fill('[name=end]','2026-12-31T23:59');
    for(const [index,stock,probability] of [[0,'30','20'],[1,'15','10']]){
      const tier=page.locator('#prize-inputs [data-index="'+index+'"]');
      await tier.locator('[name=stock]').fill(stock);
      await tier.locator('[name=probability]').fill(probability);
    }
    await page.click('#validate-draft');
    await page.waitForFunction(()=>document.querySelector('#preview-validation').textContent.includes('校验通过'));
    await page.click('#publish');
    await page.waitForFunction(()=>document.querySelector('#ops-status').textContent.includes('已发布'));
    const playerUrl=new URL(await page.locator('#workspace-player').getAttribute('href'),base);
    const activity=playerUrl.searchParams.get('activity_id');
    assert.equal(activity,modified.config.activity_id);
    const playerResponse=await context.request.get(api+'/api/game/state?'+new URLSearchParams({
      user_id:'live-studio-acceptance',activity_id:activity,
    }));
    assert.equal(playerResponse.status(),200);
    const playerState=await playerResponse.json();
    assert.equal(playerState.config.region,'FR');
    assert.deepEqual(playerState.tiers.map(tier=>[tier.reward.value,tier.reward.currency,tier.terms.validity.hours]),[
      [5,'EUR',24],[10,'EUR',48],
    ]);
    if(fixture)assert.equal(fixture.calls(),4);
    assert.deepEqual(errors,[]);
    console.log(live
      ? 'PASS: Studio used the configured model, made the targeted edit, and published the validated draft'
      : 'PASS: Studio used the loopback HTTP provider, recovered from failure, and published the validated draft');
  }finally{
    try{await browser?.close();}finally{
      service?.close();
      fixture?.close();
    }
  }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
