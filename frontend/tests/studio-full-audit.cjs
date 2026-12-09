const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {startStudioService,routeStudioApi}=require('./studio-service.cjs');
const catalog=require('../assets/ai-wardrobe/catalog.json');

const groups=['operation','audience','node','time','language','limits','special','rewards',
  'coupons','copy','theme','products','publish'];
const title='Studio audit wardrobe';
const subtitle='Build a new look from the selected wardrobe.';
const cta='Open the audit pack';
const prd='Style_Slot_奖池系统_PRD_V1.1_开发执行版.docx';
const waitText=(page,selector,text)=>page.waitForFunction(([selector,text])=>
  document.querySelector(selector)?.textContent.includes(text),[selector,text]);
const waitStudio=page=>page.waitForFunction(()=>!document.querySelector('#workspace').hidden&&
  !document.querySelector('#workspace').inert);

async function run(){
  const service=await startStudioService();
  const {base,api,token}=service;
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE});
    const context=await browser.newContext({viewport:{width:1440,height:1024},reducedMotion:'reduce'});
    await routeStudioApi(context,base,api);
    const errors=[];
    context.on('page',page=>{
      page.on('pageerror',error=>errors.push(error.message));
      page.on('console',entry=>{
        if(entry.type()==='error')errors.push(entry.text()+' · '+entry.location().url);
      });
    });
    const admin={headers:{'X-Admin-Token':token}};
    const baseline=(await (await context.request.get(api+'/api/admin/activities',admin)).json()).activity_id;
    const ops=await context.newPage();
    ops.setDefaultTimeout(12000);
    const group=key=>ops.locator('#group-nav button').nth(groups.indexOf(key)).click();
    const snapshot=async()=>JSON.parse(await ops.inputValue('#json'));
    const count=()=>ops.locator('#prize-inputs tbody tr').count();
    const save=async id=>{await ops.click(id);await waitText(ops,'#ops-status','草稿已保存');};
    const validate=async id=>{
      const response=ops.waitForResponse(r=>r.url().endsWith('/api/admin/activities/validate'));
      await ops.click(id);
      const result=await response;
      assert(result.ok(),await result.text());
      await waitText(ops,'#preview-validation','校验通过');
    };
    const publish=async()=>{
      const response=ops.waitForResponse(r=>r.url().endsWith('/api/admin/activities/publish'));
      await ops.click('#publish');
      const result=await response;
      assert(result.ok(),await result.text());
      await waitText(ops,'#ops-status','已发布');
      return result.json();
    };
    await ops.goto(base+'/studio.html');
    await ops.fill('#activity-id',baseline);
    await ops.fill('#token',token);
    await ops.click('#auth button');
    await waitStudio(ops);
    assert.equal(await ops.inputValue('#workspace-activity'),baseline);
    assert.equal(new URL(await ops.locator('#workspace-player').getAttribute('href')).searchParams.get('activity_id'),baseline);
    await ops.click('#switch-activity');
    assert(await ops.locator('#activity-id').isVisible());
    await ops.click('#auth button');
    await waitStudio(ops);

    assert.equal(await ops.locator('#group-nav button').count(),groups.length);
    for(const key of groups){
      await group(key);
      assert(await ops.locator('#group-'+key).evaluate(node=>node.open),key);
      assert.equal(await ops.locator(':focus').evaluate(node=>node.parentElement.id),'group-'+key);
    }
    await group('operation');
    await ops.selectOption('#intent','ask');
    await ops.selectOption('#intent','generate');
    await ops.selectOption('#target-market','FR');
    await ops.waitForFunction(()=>document.querySelector('#config-preview-locale').value==='fr-FR');
    await waitStudio(ops);
    await waitText(ops,'#workspace-player','预览法国站草稿');
    await ops.locator('#published-player').waitFor();
    const official=new URL(await ops.locator('#published-player').getAttribute('href'));
    assert.equal(official.searchParams.get('activity_id'),baseline);
    assert(!official.searchParams.has('practice')&&!official.searchParams.has('studio_preview'));
    await group('audience');
    await ops.selectOption('[name=audience]','segment');
    await waitText(ops,'#audience-help','指定人群可记入草稿');
    await ops.getByText('什么是 CRM 人群包？',{exact:true}).click();
    await waitText(ops,'.audience-crm','可验证的会员 ID');
    await ops.selectOption('[name=audience]','all');
    await ops.locator('#market-section > summary').click();
    await ops.click('#market-counts [data-scope=research]');
    await waitText(ops,'#market-count-list','法国');
    await ops.fill('#market-filter','France');
    await ops.fill('#market-filter','法国');
    await ops.click('#market-list [data-market=FR]');
    await waitText(ops,'#research-detail','法国');
    await waitStudio(ops);
    await ops.click('#market-counts [data-scope=demo]');
    await ops.fill('#market-filter','');
    const practiceMarkets=await ops.locator('#market-list [data-market]').evaluateAll(rows=>rows.map(row=>row.dataset.market));
    assert.equal(practiceMarkets.length,6);
    for(const region of practiceMarkets){
      await ops.click('#market-list [data-market="'+region+'"]');
      const button=ops.locator('.market-practice-link');
      const destination=new URL(await button.getAttribute('href'),base);
      assert.equal(destination.searchParams.get('practice'),'1');
      assert.equal(destination.searchParams.get('practice_ui'),'v11');
      assert.equal(destination.searchParams.get('market'),region);
      if(region==='MX'){
        const source=await ops.locator('.market-source-links a').first().getAttribute('href');
        assert.equal(new URL(source).hostname,'www.shein.com.mx');
      }
      const [practice]=await Promise.all([context.waitForEvent('page'),button.click()]);
      const guide=practice.locator('.onboarding[open]');
      await guide.waitFor();
      const locale=destination.searchParams.get('lang');
      assert.equal(await guide.getAttribute('lang'),locale);
      assert.equal(await guide.locator('.guide-steps button').count(),5);
      assert.match(await guide.locator('.guide-poster').getAttribute('src'),new RegExp('/desktop/'+locale.split('-')[0]+'/1\\.webp$'));
      assert.equal(await practice.locator('#campaign-offers .coupon-row').count(),5);
      await practice.click('.guide-close');
      await practice.locator('#invite-progress').waitFor();
      if(region==='MX'){
        await practice.reload();
        await practice.locator('#character-picker[open]').waitFor();
        assert.equal(await guide.count(),0);
        await practice.click('#characters [data-character="0"]');
        await practice.click('#confirm-character');
        await practice.click('#invite-friends');
        const invite=new URL(await practice.locator('#invite-link').inputValue());
        assert.equal(invite.searchParams.get('practice_ui'),'v11');
        assert(!invite.searchParams.has('invite'));
        await practice.click('#invite-friends');
        await practice.evaluate(()=>{
          const key='style-slot.store-demo.MX.v11';
          const state=JSON.parse(localStorage.getItem(key)||'{}');
          localStorage.setItem(key,JSON.stringify({...state,scenario:'win'}));
        });
        await practice.click('#shuffle');
        await practice.click('#reveal-tags');
        await practice.locator('#prize-dialog[open] .ticket-1').waitFor();
      }
      await practice.close();
      await waitStudio(ops);
    }
    console.log('PASS six Studio practice markets open their localized five-step guide and five-tier fitting room');
    await ops.getByText('检索知识库',{exact:true}).click();
    await waitText(ops,'#knowledge-documents',prd);
    await waitText(ops,'#knowledge-add-help','docs/knowledge/');
    await ops.fill('#knowledge-form [name=q]','每日中奖次数');
    await ops.click('#search-knowledge');
    await waitText(ops,'#knowledge-results',prd+' · §2.4');
    await ops.selectOption('#target-market','US');
    await ops.waitForFunction(()=>document.querySelector('#target-market').value==='US'&&
      !document.querySelector('#workspace').inert);

    await group('rewards');
    await ops.click('#new-pack-pool');
    await ops.locator('.review-changes button.primary').click();
    await waitStudio(ops);
    assert.equal(await count(),5);
    assert.equal((await snapshot()).gameplay_rules.prize_system,'v1.1');
    await group('language');
    assert(await ops.isChecked('#guide-enabled'));
    await group('special');
    assert(await ops.locator('[name=share_bonus_draws]').evaluate(node=>node.readOnly));
    await group('rewards');
    await ops.locator('.discount-pool > summary').click();
    await ops.fill('#discount-anchor','100');
    await ops.fill('#discount-hours','48');
    await ops.click('#apply-discount-pool');
    await ops.locator('.review-changes button.primary').click();
    await waitStudio(ops);
    assert.equal(await count(),4);
    assert.equal((await snapshot()).gameplay_rules.prize_system,undefined);
    await ops.click('#add-prize');
    await waitStudio(ops);
    assert.equal(await count(),5);
    await ops.getByRole('button',{name:/删除第/}).last().click();
    await waitStudio(ops);
    assert.equal(await count(),4);
    await ops.locator('#prize-inputs [name=stock]').first().fill('');
    await ops.click('#apply-stock-template');
    await waitText(ops,'#ops-status','已补入');
    assert((await snapshot()).tiers[0].stock_total>0);

    await group('node');
    await ops.selectOption('[name=event-id]','year_end');
    await waitText(ops,'#ops-status','推荐排期');
    await ops.fill('[name=node-date]','2026-12-31');
    await ops.check('[name=node-confirmed]');
    await group('time');
    await ops.click('#apply-schedule');
    assert.equal(await ops.inputValue('[name=start]'),'2026-12-06T09:00');
    await ops.fill('[name=start]','2026-12-01T00:00');
    await ops.fill('[name=end]','2026-12-31T23:59');
    await group('language');
    const locales=await ops.locator('#supported-languages option').evaluateAll(options=>options.map(option=>option.value));
    const en=locales.find(locale=>locale.startsWith('en'));
    const es=locales.find(locale=>locale.startsWith('es'));
    assert(en&&es);
    await ops.selectOption('#supported-languages',[en,es]);
    await ops.selectOption('#default-locale',es);
    await ops.selectOption('#default-locale',en);
    assert(await ops.isChecked('#guide-enabled'));
    await ops.click('#guide-preview');
    await ops.locator('.onboarding[open]').waitFor();
    assert.equal(await ops.locator('.guide-steps button').count(),5);
    await ops.click('.guide-next');
    assert.equal(await ops.locator('.guide-steps [aria-current=step]').innerText(),'2');
    await ops.click('.guide-close');
    await waitText(ops,'#guide-coverage','五步录屏');
    assert(!((await ops.locator('#guide-coverage').innerText()).includes('图文补充')));
    await group('limits');
    await ops.fill('#limit','3');
    await ops.fill('[name=win-limit]','2');
    await ops.selectOption('#period','none');
    await ops.selectOption('#period','daily');
    await group('special');
    await ops.fill('[name=share_bonus_draws]','2');

    await group('coupons');
    const candidates=ops.locator('#candidate-list .candidate');
    assert(await candidates.count()>0);
    await ops.selectOption('#candidate-kind','fixed');
    await ops.fill('#candidate-value','99999');
    await waitText(ops,'#candidate-list','没有符合');
    await ops.fill('#candidate-value','');
    await ops.fill('#candidate-minimum','999');
    const addable=candidates.filter({has:ops.locator('input:not(:checked):enabled')});
    await addable.first().locator('input').click();
    await waitStudio(ops);
    assert.equal(await count(),5);
    await ops.getByRole('button',{name:/删除第/}).last().click();
    await waitStudio(ops);
    await candidates.first().locator('select').selectOption('0');
    await waitStudio(ops);
    assert.equal(await count(),4);
    const coupon=ops.locator('#selected-coupons [data-index="0"]');
    await coupon.locator('[name=validity-type]').selectOption('fixed');
    await coupon.locator('[name=fixed]').fill('2026-12-20T20:00');

    await group('copy');
    const english=ops.locator('#copy-fields [data-locale="'+en+'"]');
    assert.equal(await ops.locator('#show-campaign-title').isChecked(),false);
    await english.locator('[name=title]').fill(title);
    await english.locator('[name=subtitle]').fill(subtitle);
    await english.locator('[name=cta]').fill(cta);
    const spanish=ops.locator('#copy-fields [data-locale="'+es+'"]');
    await spanish.locator('summary').click();
    await spanish.locator('[name=title]').fill('Armario de prueba');
    await ops.check('#show-campaign-title');
    await group('theme');
    await ops.selectOption('[name=style]','夏日清透');
    const colors={'primary':'#314861','secondary':'#94a6b8','background':'#f0f5fb','text-color':'#18293b'};
    for(const [name,color] of Object.entries(colors))await ops.fill('[name='+name+']',color);
    await ops.fill('[name=decoration]','Audit');

    await group('products');
    await ops.check('#pool-enabled');
    await ops.selectOption('#pool-slot','top');
    await ops.fill('#pool-search','NO-SUCH-PRODUCT');
    await waitText(ops,'#pool-list','没有匹配商品');
    await ops.fill('#pool-search','');
    await ops.selectOption('#pool-slot','');
    await ops.click('#pool-none');
    await waitText(ops,'#pool-summary','已选 0 件');
    const look=await ops.locator('#pool-look').inputValue();
    await ops.selectOption('#pool-filter-look',look);
    await ops.click('#pool-all');
    const selected=ops.locator('#pool-list [data-product]:checked');
    assert(await selected.count()>=3);
    await ops.click('#pool-none');
    await ops.click('#pool-add-look');
    await ops.getByText('导入选品清单与商品资料',{exact:true}).click();
    await ops.click('#pool-template');
    const pool=JSON.parse(await ops.inputValue('#pool-json'));
    assert(pool.photo.length>=3);
    const product=Object.values(catalog.products).find(item=>pool.photo.includes(item.id)&&item.tags?.length);
    assert(product);
    await ops.fill('#pool-json',JSON.stringify({...pool,metadata:{[product.id]:{price_usd:'invalid'}}}));
    await ops.click('#pool-import');
    await waitText(ops,'#pool-message','美元价格无效');
    pool.metadata[product.id]={markets:['US'],season:'春夏',available:true,price_usd:18};
    await ops.locator('#pool-file').setInputFiles({name:'pool.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pool))});
    await waitText(ops,'#pool-message','文件已读取');
    await ops.click('#pool-import');
    await waitText(ops,'#pool-message','已应用');
    for(const [id,value] of Object.entries({'pool-market':'US','pool-season':'春夏','pool-tags':product.tags[0],'pool-min':'17','pool-max':'19'})){
      await ops.fill('#'+id,value);
    }
    await ops.selectOption('#pool-stock','yes');
    assert.equal(await selected.count(),1);

    await save('#save-top');
    await english.locator('[name=subtitle]').fill('Unsaved edit');
    await group('publish');
    await ops.click('#restore-draft');
    await waitText(ops,'#ops-status','已恢复');
    assert.equal(await english.locator('[name=subtitle]').inputValue(),subtitle);
    await save('#save-draft');
    await ops.click('#open-preview');
    const frame=ops.frameLocator('#preview-frame');
    await frame.locator('#draft-campaign-title').filter({hasText:title}).waitFor();
    assert.equal(await frame.locator('#draft-campaign-subtitle').innerText(),subtitle);
    assert.equal(await frame.locator('#draw').innerText(),cta);
    assert.equal(await frame.locator('html').evaluate(node=>node.style.getPropertyValue('--draft-primary')),colors.primary);
    await ops.click('#preview-device-desktop');
    assert.equal(await frame.locator('html').evaluate(()=>innerWidth),1280);
    await ops.click('#preview-device-mobile');
    assert.equal(await frame.locator('html').evaluate(()=>innerWidth),390);
    await ops.selectOption('#preview-lang',es);
    await frame.locator('#draft-campaign-title').filter({hasText:'Armario de prueba'}).waitFor();
    assert.equal(await frame.locator('html').getAttribute('lang'),es);
    const [fullPreview]=await Promise.all([context.waitForEvent('page'),ops.click('#full-preview')]);
    await waitText(fullPreview,'#draft-campaign-title','Armario de prueba');
    assert(!new URL(fullPreview.url()).searchParams.has('embed_preview'));
    await fullPreview.close();
    await ops.click('#close-preview');

    await ops.getByText('完整配置 JSON',{exact:true}).click();
    const cfg=await snapshot();
    cfg.source_prompt='Applied from Studio audit JSON';
    await ops.fill('#json',JSON.stringify(cfg));
    await validate('#apply-json');
    await frame.locator('#pack-view').waitFor();
    const first=await publish();
    await ops.selectOption('#workspace-activity',baseline);
    await waitStudio(ops);
    await ops.selectOption('#workspace-activity',first.activity_id);
    await waitStudio(ops);
    const liveUrl=await ops.locator('#workspace-player').getAttribute('href');
    assert.equal(new URL(liveUrl).searchParams.get('activity_id'),first.activity_id);
    const [player]=await Promise.all([
      context.waitForEvent('page'),
      ops.locator('#workspace-player').click({modifiers:['Control']}),
    ]);
    await player.locator('.onboarding[open]').waitFor();
    assert.equal(new URL(player.url()).searchParams.get('activity_id'),first.activity_id);
    assert.equal(await player.locator('.guide-steps button').count(),5);
    await player.click('.guide-close');
    if(await player.locator('#character-picker[open]').count()){
      await player.click('#characters [data-character="0"]');
      await player.click('#confirm-character');
    }
    assert.equal(await player.locator('html').getAttribute('lang'),en);
    assert.equal(await player.locator('#draft-campaign-title').innerText(),title);
    assert.equal(await player.locator('#draft-campaign-subtitle').innerText(),subtitle);
    assert.equal(await player.locator('#draw').innerText(),cta);
    await waitText(player,'#chance','3');
    assert.equal(await player.locator('#draw').evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(49, 72, 97)');
    assert.equal(await player.locator('#campaign-offers .coupon-row').count(),4);
    const fixed=player.locator('#campaign-offers [data-prize="'+cfg.tiers[0].prize_id+'"] [data-timer-label=expires]');
    assert(await fixed.count()>0);
    const state=await (await context.request.get(api+'/api/game/state?'+new URLSearchParams({
      activity_id:first.activity_id,user_id:'studio-audit-user',
    }))).json();
    assert.equal(state.remaining_chances,3);
    assert.equal(state.config.gameplay_rules.share_bonus_draws,2);
    assert.equal(state.config.gameplay_rules.show_campaign_title,true);
    assert.equal(state.config.source_prompt,cfg.source_prompt);
    assert.deepEqual(state.config.gameplay_rules.product_pool,pool);
    assert.deepEqual(state.campaign_details.visual,{style:'夏日清透',primary:colors.primary,secondary:colors.secondary,
      background:colors.background,text:colors['text-color'],decoration:'Audit'});
    assert.match(await player.locator('#intro').textContent(),new RegExp('^'+pool.photo.length+' '));
    assert.equal(state.tiers[0].terms.validity.at,'2026-12-20T20:00:00-05:00');
    await player.click('#lang');
    await player.locator('#language-dialog [data-locale="'+es+'"]').click();
    await waitText(player,'#draft-campaign-title','Armario de prueba');

    await group('copy');
    await english.locator('[name=title]').fill('Studio audit version two');
    await ops.uncheck('#show-campaign-title');
    await group('publish');
    await validate('#validate-draft');
    await frame.locator('#pack-view').waitFor();
    await publish();
    await player.goto(liveUrl);
    await player.locator('#campaign-offers:not([hidden]) .coupon-row').first().waitFor({state:'attached'});
    assert(await player.locator('#draft-campaign-copy').isHidden());
    await group('publish');
    await ops.locator('#history-section > summary').click();
    await ops.click('#reload');
    await waitText(ops,'#ops-status','已重新载入');
    assert.equal(await english.locator('[name=title]').inputValue(),'Studio audit version two');
    assert.equal(await ops.locator('#show-campaign-title').isChecked(),false);
    await ops.getByRole('button',{name:'选择回滚'}).click();
    await ops.click('#cancel');
    assert(await ops.locator('#rollback-box').isHidden());
    await ops.getByRole('button',{name:'选择回滚'}).click();
    await ops.click('#rollback');
    await waitText(ops,'#ops-status','回滚成功');
    assert.equal(await english.locator('[name=title]').inputValue(),title);
    assert.equal(await ops.locator('#show-campaign-title').isChecked(),true);
    await player.goto(liveUrl);
    await waitText(player,'#draft-campaign-title',title);
    assert.deepEqual(errors,[]);
    console.log('PASS 13 Studio groups, real desktop/mobile preview, draft and JSON, publish/reload/rollback and live player configuration');
  }finally{
    await browser?.close();
    service.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
