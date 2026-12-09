const assert = require('node:assert/strict');
const {viewOutfitCard} = require('./inspect-tags.cjs');
const {mkdirSync} = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {startStudioService,routeStudioApi,dismissAutomaticGuide} = require('./studio-service.cjs');

const output = path.resolve(process.env.STYLE_SLOT_TEST_OUTPUT || 'output/ops-acceptance');
const fullPrompt = '给法国站做一个年末穿搭抽奖，页面用法语。奖池放两档模拟券：满 50 欧减 5 欧，满 80 欧减 10 欧。第一档领取后 24 小时有效，第二档领取后 72 小时有效。用户抽之前就要能看到这两种券。';

async function testTarget(){
  const {STYLE_SLOT_TEST_URL,STYLE_SLOT_TEST_API,STYLE_SLOT_ADMIN_TOKEN}=process.env;
  if(!STYLE_SLOT_TEST_URL&&!STYLE_SLOT_TEST_API)return startStudioService();
  const token=STYLE_SLOT_ADMIN_TOKEN?.trim();
  assert(token,'Set STYLE_SLOT_ADMIN_TOKEN for the configured test service.');
  return {base:STYLE_SLOT_TEST_URL||'http://127.0.0.1:5173',api:STYLE_SLOT_TEST_API||'http://127.0.0.1:8000',token};
}

async function main(){
  const {base,api,token,close}=await testTarget();
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,headless:true});
    mkdirSync(output,{recursive:true});
    const context = await browser.newContext({viewport:{width:1440,height:1024},reducedMotion:'reduce'});
    await routeStudioApi(context,base,api);
    await dismissAutomaticGuide(context);
    const admin={headers:{'X-Admin-Token':token}};
    const adminUrl=api+'/api/admin/activities';
    const anonymous=await context.request.get(adminUrl);
    assert.equal(anonymous.status(),401,'The test service must reject requests without its admin token.');
    const authorized=await context.request.get(adminUrl,admin);
    assert.equal(authorized.status(),200,'The test admin token did not authenticate at '+api+'.');
    const initialVersion=(await authorized.json()).version;
    assert(Number.isInteger(initialVersion),'The authenticated service must return the active version.');
    const post=async (route,data,privileged=false)=>{
      const response=await context.request.post(api+route,{data,...(privileged?admin:{})});
      assert(response.ok(),await response.text());
      return response.json();
    };
    const errors=[];
    context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
    const ops=await context.newPage();
    ops.setDefaultTimeout(12000);
    const waitText=(page,id,part)=>page.waitForFunction(([selector,text])=>document.querySelector(selector)?.textContent.includes(text),[id,part]);
    const submit=async input=>{
      await ops.fill('#prompt',input);
      const result=ops.waitForResponse(res=>res.url().includes('/api/admin/studio/compose')&&res.request().postDataJSON()?.input_text===input);
      await ops.locator('#ai-form button[type=submit], #ai-form button:not([type])').last().click();
      const response=await result;
      assert(response.ok(),await response.text());
      await ops.waitForFunction(()=>!document.querySelector('#workspace').inert);
      return response.json();
    };
    const connect=async()=>{
      await ops.goto(base+'/studio.html');
      if(await ops.locator('#token').isVisible()){
        await ops.fill('#token',token);
        const [response]=await Promise.all([
          ops.waitForResponse(res=>new URL(res.url()).pathname==='/api/admin/activities'),
          ops.click('#auth button[type=submit], #auth button:not([type])'),
        ]);
        assert.equal(response.status(),200,'Studio browser requests did not authenticate with the test service.');
      }
      await waitText(ops,'#version','当前生效 V'+initialVersion+' · ');
      await ops.locator('#group-operation').evaluate(el=>{el.open=true;});
    };
    await connect();
    assert.equal(await ops.locator('[name=gameplay], #group-gameplay, [data-locate=gameplay]').count(),0);
    console.log('PASS: unauthenticated API returns 401 and the test token authenticates both API and Studio');
    await waitText(ops,'#market-list','法国');
    const researchResponse=await context.request.get(api+'/api/admin/market-research',admin);
    assert.equal(researchResponse.status(),200);
    const research=await researchResponse.json();
    for(const scope of ['research','configurable','demo']){
      assert.equal(await ops.locator('#market-counts [data-scope="'+scope+'"] strong').textContent(),String(research[scope].length));
    }
    const prd='Style_Slot_奖池系统_PRD_V1.1_开发执行版.docx';
    await waitText(ops,'#knowledge-documents',prd);
    await ops.locator('#knowledge-form').evaluate(form=>{
      for(let node=form.parentElement;node;node=node.parentElement){
        if(node instanceof HTMLDetailsElement)node.open=true;
      }
    });
    await ops.fill('#knowledge-form [name=q]','每日中奖次数');
    await ops.click('#search-knowledge');
    await waitText(ops,'#knowledge-results',prd+' · §2.4 每日中奖次数');
    await ops.selectOption('#target-market','FR');
    await waitText(ops,'#preview','目标站点预览');
    assert.equal(await ops.inputValue('#preview-lang'),'fr-FR');
    let nearby;
    if(!process.env.STYLE_SLOT_DRAFT_ONLY){
      await ops.selectOption('#intent','ask');
      const evidence=await submit('法国年末活动要注意什么，能不能用 promotion 或 soldes？');
      assert(evidence.sources.some(row=>row.type==='internal'));
      assert(evidence.sources.some(row=>row.type==='law'&&row.url?.includes('legifrance')));
      await ops.selectOption('#intent','generate');
      nearby=await submit('最近想做个活动');
      assert(nearby.recommendations.length>0&&nearby.recommendations.length<=3);
      assert(nearby.recommendations.every(event=>event.source&&event.reason&&event.competition));
      assert.equal(nearby.details.node_confirmed,false);
      if(nearby.recommendations.some(event=>event.event_id==='valentine')&&nearby.details.event_id!=='valentine'){
        const response=ops.waitForResponse(res=>res.url().includes('/api/admin/studio/compose')&&res.request().postDataJSON()?.intent==='node');
        await ops.selectOption('[name=event-id]','valentine');
        const node=await (await response).json();
        assert.equal(node.details.event_id,'valentine');
        assert.notDeepEqual(node.config.copy,nearby.config.copy);
        await ops.waitForFunction(()=>!document.querySelector('#workspace').inert);
      }
      await ops.selectOption('#intent','generate');
      const long=await submit(fullPrompt);
      assert.equal(long.config.default_locale,'fr-FR');
      assert.deepEqual(Object.values(long.details.coupons).map(x=>x.validity.hours),[24,72]);
      assert(long.config.tiers.every(tier=>tier.stock_total===null&&tier.probability===null));
      const narrow=await submit('只把第二档改为 48 小时');
      assert.deepEqual(narrow.config.tiers,long.config.tiers);
      assert.deepEqual(Object.values(narrow.details.coupons).map(x=>x.validity.hours),[24,48]);
      const calendar=await submit('黑五的建议排期是错的吧');
      assert.equal(calendar.status,'answered');
      assert.equal(calendar.config,undefined);
      assert.equal(calendar.node_date,calendar.calendar_facts.black_friday.next_date);
      await waitText(ops,'#ops-status','AI 运营助手已回复。');
      await ops.locator('#ai-output .assistant-message').last().getByRole('button',{name:'采用建议排期'}).click();
      await waitText(ops,'#ops-status','已采用建议排期');
      assert.equal(await ops.locator('[name=start]').inputValue(),calendar.schedule.start);
      assert.equal(await ops.locator('[name=end]').inputValue(),calendar.schedule.end);
      assert.equal(await ops.locator('[name=node-date]').inputValue(),calendar.node_date);
      assert.equal(await ops.locator('[name=event-id] option[value=black_friday_2026]').count(),0);
      await ops.selectOption('#intent','generate');
    }
    const short=await submit('我想做年末穿搭活动，带好友助力');
    assert.equal(short.config.region,'FR');
    assert.equal(short.config.default_locale,'fr-FR');
    assert.deepEqual(short.config.locales,['fr-FR','en-GB']);
    assert.equal(short.details.audience,'all');
    assert.equal(short.details.event_id,'year_end');
    assert.equal(short.config.gameplay,'style_slot');
    assert.equal(short.config.limits.per_user_draws,1);
    assert.equal(short.config.time_window.timezone,'Europe/Paris');
    assert.equal(short.config.time_window.start,'');
    assert.equal(short.config.time_window.end,'');
    assert(short.schedule.start&&short.schedule.end);
    assert.equal(short.config.tiers.length,2);
    await waitText(ops,'#group-time summary','排期待确认');
    await waitText(ops,'#group-node summary','运营明确指定');
    await waitText(ops,'#pool-summary','默认写实商品池');
    await waitText(ops,'#fields-time','建议排期，待确认');
    for(const key of ['rewards','coupons'])await ops.locator('#group-'+key).evaluate(el=>{el.open=true;});
    const fieldValues=async name=>ops.locator('[name='+name+']').evaluateAll(fields=>fields.map(field=>field.value));
    assert.deepEqual(await fieldValues('prize-amount'),['5','8']);
    assert.deepEqual(await fieldValues('min-spend'),['50','65']);
    assert.deepEqual(await fieldValues('stock'),['30','15']);
    assert.deepEqual(await fieldValues('probability'),['20','10']);
    assert.deepEqual(await fieldValues('hours'),['24','72']);
    await ops.locator('#draft-section').screenshot({path:path.join(output,'fr-first-draft.png')});
    await ops.locator('#prize-inputs').screenshot({path:path.join(output,'fr-first-draft-coupons.png')});
    const beforeChat=await ops.inputValue('#json');
    for(const intent of ['generate','modify']){
      await ops.selectOption('#intent',intent);
      const chat=await submit('咕咕咕');
      assert.equal(chat.status,'answered');
      assert.equal(chat.chat_only,true);
      assert.equal(chat.config,undefined);
      assert.equal(chat.sources,undefined);
      assert.equal(await ops.inputValue('#intent'),intent);
      assert.equal(await ops.inputValue('#json'),beforeChat);
    }
    const modified=await submit('每天每人两次，第二档改成满 80 欧减 10 欧，领取后 48 小时过期');
    assert.equal(modified.config.limits.per_user_draws,2);
    assert.deepEqual(modified.config.tiers[0],short.config.tiers[0]);
    assert.deepEqual(modified.config.tiers[1].reward,{type:'coupon',value:10,currency:'EUR',min_spend:80});
    assert.deepEqual(Object.values(modified.details.coupons).map(x=>x.validity.hours),[24,48]);
    await waitText(ops,'#preview','48');
    if(process.env.STYLE_SLOT_DRAFT_ONLY){
      await ops.fill('#prize-inputs [data-index="0"] [name=stock]','31');
      assert.equal(await ops.locator('#prize-inputs [data-index="0"] [name=stock]').inputValue(),'31');
      assert.equal(await ops.locator('#prize-inputs [data-index="1"] [name=stock]').inputValue(),'15');
      assert.deepEqual(errors,[]);
      console.log(JSON.stringify({studio:ops.url(),activity:short.config.activity_id,
        region:short.config.region,language:short.config.default_locale,schedule:short.schedule,output}));
      return;
    }
    const query=await submit('法国年末活动的奖品翻倍');
    assert.equal(query.status,'clarification_required');
    assert.equal(await ops.inputValue('#limit'),'2');
    await ops.click('#save-top');
    await waitText(ops,'#ops-status','草稿已保存');
    await ops.reload();
    await waitText(ops,'#ai-output','48 小时');
    assert.equal(await ops.locator('[name=hours]').nth(1).inputValue(),'48');
    assert.equal(await ops.inputValue('#intent'),'modify');
    assert.equal(await ops.inputValue('#default-locale'),'fr-FR');
    await ops.locator('#group-language').evaluate(el=>{el.open=true;});
    await ops.selectOption('#default-locale','en-GB');
    assert.equal(await ops.inputValue('#preview-lang'),'en-GB');
    await waitText(ops,'#preview','Reveal all');
    await ops.selectOption('#default-locale','fr-FR');
    await waitText(ops,'#preview','Tout retourner');
    const state=await context.request.get(api+'/api/game/state?user_id=studio-acceptance-clock');
    assert.equal(state.status(),200);
    const now=Date.parse((await state.json()).server_now);
    assert(Number.isFinite(now),'The test service must provide its clock.');
    const paris=date=>new Date(date).toLocaleString('sv-SE',{timeZone:'Europe/Paris'}).replace(' ','T').slice(0,16);
    await ops.locator('#group-time').evaluate(el=>{el.open=true;});
    await ops.fill('[name=start]',paris(now-86400000));
    await ops.fill('[name=end]',paris(now+86400000*21));
    await ops.locator('#group-publish').evaluate(el=>{el.open=true;});
    await ops.click('#validate-draft');
    await waitText(ops,'#ops-status','校验通过');
    await ops.click('#close-preview');
    await ops.locator('#group-rewards').evaluate(el=>{el.open=true;});
    await ops.locator('#draft-section').screenshot({path:path.join(output,'fr-config-draft.png')});
    await ops.locator('#prize-inputs').screenshot({path:path.join(output,'fr-admin-coupons.png')});
    await ops.click('#open-preview');
    await ops.click('#publish');
    await waitText(ops,'#ops-status','已发布');
    console.log('PASS: French prize draft, localized preview, validation and Studio publication');
    const playerUrl=await ops.locator('#look-link').getAttribute('href');
    const player=await context.newPage();
    await player.goto(playerUrl);
    await waitText(player,'#campaign-offers','48');
    assert.equal(await player.locator('html').getAttribute('lang'),'fr-FR');
    const offers=player.locator('#campaign-offers .coupon-row');
    assert.equal(await offers.count(),2);
    const choose = async page=>{
      await page.locator('#characters [data-character="0"]').click();
      await page.locator('#confirm-character').click();
    };
    await choose(player);
    await player.click('#prize-drawer summary');
    assert.match(await offers.nth(0).innerText(),/5\s*€.*50\s*€/s);
    assert.match(await offers.nth(1).innerText(),/10\s*€.*80\s*€/s);
    assert.match(await offers.nth(0).innerText(),/24/);
    assert.match(await offers.nth(1).innerText(),/48/);
    await player.locator('.pack-panel').screenshot({path:path.join(output,'fr-player-coupons.png')});
    await player.locator('#shuffle').click();
    await waitText(player,'#reveal-tags','Tout retourner');
    const tags=player.locator('#pack-tags .pack-tag');
    assert.equal(await tags.count(),4);
    await tags.first().click();
    assert.equal(await player.locator('#pack-tags .pack-tag[data-flipped]').count(),1);
    assert((await tags.first().locator('.tag-description').allTextContents()).some(value=>/tenue|style|touche|Haut|Robes/i.test(value)));
    await player.locator('#reveal-tags').click();
    await viewOutfitCard(player);
    assert.equal(await player.locator('#stage').getAttribute('data-character-id'),'0');
    await player.locator('#roast-dialog .close').click();
    await player.locator('#dexBtn').click();
    await player.locator('#dex-dialog').waitFor();
    await player.locator('#dex-dialog .close').click();
    await player.locator('#trophy-btn').click();
    await waitText(player,'#trophy-list','Premier look');
    const mobiles=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    await routeStudioApi(mobiles,base,api);
    await dismissAutomaticGuide(mobiles);
    const mobile=await mobiles.newPage();
    await mobile.goto(playerUrl);
    await waitText(mobile,'#campaign-offers','48');
    await choose(mobile);
    await mobile.click('#prize-drawer summary');
    await mobile.locator('#campaign-offers').screenshot({path:path.join(output,'fr-player-mobile.png')});
    await mobiles.close();

    const compose='/api/admin/studio/compose', publish='/api/admin/activities/publish';
    const published=new URL(playerUrl).searchParams.get('activity_id');
    const original=await (await context.request.get(api+'/api/admin/activities?activity_id='+published,admin)).json();
    for(const window of [
      {id:'future',start:now+3600000,end:now+7200000,copy:'Début dans'},
      {id:'ended',start:now-7200000,end:now-3600000,copy:'Tirage terminé'},
    ]){
      const config=structuredClone(original.config);
      config.activity_id+='_'+window.id;
      config.time_window.start=paris(window.start);
      config.time_window.end=paris(window.end);
      await post(publish,{config,details:original.details,expected_version:0},true);
      const unavailable=new URL(playerUrl);
      unavailable.searchParams.set('activity_id',config.activity_id);
      await player.goto(unavailable.href);
      await waitText(player,'#campaign-offers .campaign-countdown',window.copy);
      assert(await player.locator('#draw').isDisabled());
      assert(await player.locator('#shuffle').isDisabled());
    }
    console.log('PASS: localized future countdown and ended window both disable the draw and ribbon');
    const english=structuredClone(original.config);
    english.activity_id+='_en';
    english.default_locale='en-GB';
    await post(publish,{config:english,details:original.details,expected_version:0},true);
    const englishUrl=new URL(playerUrl);
    englishUrl.searchParams.set('activity_id',english.activity_id);
    await player.goto(englishUrl.href);
    await waitText(player,'#pack-help','pull ribbon right');
    assert.equal(await player.locator('html').getAttribute('lang'),'en-GB');
    for(const index of [0,1]){
      const config=structuredClone(original.config);
      config.activity_id+='_award_'+(index+1);
      config.tiers.forEach((tier,i)=>Object.assign(tier,{probability:Number(i===index),stock_total:1}));
      await post(publish,{config,details:original.details,expected_version:0},true);
      const request={activity_id:config.activity_id,user_id:'test-forced-'+index,locale:'fr-FR',request_id:'one',character_id:0};
      const draw=await post('/api/game/spin',request);
      const award=draw.coupon_award;
      assert.equal(award.prize_id,config.tiers[index].prize_id);
      assert.equal(award.reward.value,index?10:5);
      assert.equal(award.reward.min_spend,index?80:50);
      assert.equal((Date.parse(award.expires_at)-Date.parse(award.issued_at))/3600000,index?48:24);
      assert.deepEqual(await post('/api/game/spin',request),draw);
      assert.equal((await post('/api/game/spin',{...request,user_id:'test-exhausted-'+index})).prize_id,null);
    }

    const demonstrations=[];
    for(const [market,locale,currency] of [['US','en-US','USD'],['MX','es-MX','MXN'],['JP','ja-JP','JPY'],
      ['SG','en-SG','SGD'],['AU','en-AU','AUD'],['AE','ar-AE','AED']]){
      const draft=await post(compose,{market,intent:'reuse',config:original.config,input_text:''},true);
      assert.equal(draft.config.gameplay,'style_slot');
      assert.equal(draft.config.default_locale,locale);
      assert(draft.config.tiers.every(row=>row.reward.currency===currency));
      if(market==='AU')assert.equal(draft.details.event_id,'summer');
      const formatLocal=timestamp=>new Date(timestamp).toLocaleString('sv-SE',{timeZone:draft.config.time_window.timezone}).replace(' ','T').slice(0,16);
      draft.config.time_window.start=formatLocal(now-86400000);
      draft.config.time_window.end=formatLocal(now+86400000*21);
      draft.details.node_confirmed=true;
      await post(publish,{config:draft.config,details:draft.details,expected_version:0},true);
      const showcase=new URL(playerUrl);showcase.searchParams.set('activity_id',draft.config.activity_id);
      await player.goto(showcase.href);
      await player.waitForFunction(()=>document.querySelectorAll('#campaign-offers .coupon-row').length===2);
      assert.equal(await player.locator('html').getAttribute('lang'),locale);
      assert.equal(await player.locator('html').getAttribute('dir'),market==='AE'?'rtl':'ltr');
      demonstrations.push({market,player:showcase.href});
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({studio:ops.url(),activity:published,player:playerUrl,output,node:nearby.details.event_id,demonstrations}));
  }finally{
    try{await browser?.close();}finally{close?.();}
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
