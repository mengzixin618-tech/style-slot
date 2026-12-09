const {inspectTags} = require('./inspect-tags.cjs');
// Run from the repository with Playwright.
const {dismissAutomaticGuide}=require('./studio-service.cjs');
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {randomUUID} = require('node:crypto');
const {once} = require('node:events');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const serve = `
import json, os, threading
from datetime import datetime, timezone
from functools import partial
from pathlib import Path
from frontend.serve import FrontHandler, FrontServer
from backend.catalog import Catalog
from backend.engine import Engine
from backend.server import make_server
class TestFront(FrontServer):
    def handle_error(self, request, address):
        import sys
        if not isinstance(sys.exc_info()[1], ConnectionError): super().handle_error(request,address)
front = TestFront(('127.0.0.1',0), partial(FrontHandler,directory='frontend'))
config = json.loads(Path('configs/style_slot.json').read_text(encoding='utf-8'))
config['locales'].append('zh')
config['copy']['zh']=dict(config['copy']['en'])
engine = Engine(':memory:',config,Catalog(),clock=lambda:datetime(2026,11,28,12,tzinfo=timezone.utc))
base = 'http://127.0.0.1:'+str(front.server_port)
api = make_server(engine,port=0,admin_token=os.environ['STUDIO_TEST_TOKEN'],origins=[base])
threading.Thread(target=api.serve_forever,daemon=True).start()
print(json.dumps([base,'http://127.0.0.1:'+str(api.server_port)]),flush=True)
front.serve_forever()`;

async function main(){
  const token=randomUUID();
  const svc=spawn(process.env.PYTHON||'python',['-B','-u','-c',serve],{cwd:path.resolve(__dirname,'../..'),windowsHide:true,
    env:{...process.env,STUDIO_TEST_TOKEN:token},stdio:['ignore','pipe','inherit']});
  let browser;
  try{
    const [chunk]=await Promise.race([once(svc.stdout,'data'),once(svc,'exit').then(([n])=>{throw Error('Service exited '+n);})]);
    const [base,api]=JSON.parse(chunk.toString());
    browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE||undefined,
      args:[]});
    const ctx=await browser.newContext({viewport:{width:375,height:812},reducedMotion:'reduce'});
    await dismissAutomaticGuide(ctx);
    await require('./wardrobe.cjs')(browser,base);
    const errors=[];
    ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    await ctx.route('http://127.0.0.1:8000/**',async route=>{
      const url=new URL(route.request().url());
      await route.fulfill({response:await route.fetch({url:api+url.pathname+url.search})});
    });
    await ctx.route('https://**',route=>route.fulfill({contentType:'text/html',body:'test destination'}));
    const ops=await ctx.newPage(), player=await ctx.newPage();ops.setDefaultTimeout(12000);player.setDefaultTimeout(12000);
    const text=(p,id,expected)=>p.waitForFunction(([id,expected])=>document.querySelector(id)?.textContent.includes(expected),[id,expected]);
    const adminHeaders={'X-Admin-Token':token};
    const items=await (await ctx.request.get(api+'/api/admin/products',{headers:adminHeaders})).json();
    const photo=items.looks.look01;
    assert(items.products.every(p=>p.edition==='photo'));
    const pool={photo,metadata:{[photo[0]]:{markets:['US'],season:'春夏',available:true,price_usd:18}}};
    await ops.goto(base+'/studio.html');await ops.fill('#token',token);await ops.click('#auth button');await text(ops,'#version','V1');
    await ops.click('#group-products > summary');await ops.check('#pool-enabled');await ops.locator('#pool-editor details summary').click();
    await ops.click('#group-publish > summary');
    async function apply(value){await ops.fill('#pool-json',JSON.stringify(value));await ops.click('#pool-import');await ops.click('#validate-draft');}
    await apply({...pool,photo:[]});await text(ops,'#ops-status','完整造型');assert(await ops.locator('#publish').isDisabled());
    await apply(pool);await ops.waitForFunction(()=>!document.querySelector('#workspace').inert);assert((await ops.locator('#preview').textContent()).includes('可抽整套'),await ops.locator('#ops-status').innerText());
    await ops.click('#close-preview');await ops.fill('#pool-market','US');assert.equal(await ops.locator('#pool-list input').count(),1);
    await ops.click('#open-preview');
    await ops.click('#publish');await text(ops,'#version','V2');
    const aid=await ops.inputValue('#activity-id');
    await player.goto(base+'/ai-fitting.html?live=1&lang=zh&activity_id='+aid);
    await text(player,'#intro','1 套').catch(async error=>{
      throw new Error('商品池未反映到玩家页 · '+await player.locator('#intro').textContent()+' · '+await player.locator('#status').textContent()+' · '+errors.join(', '),{cause:error});
    });
    await player.click('#characters [data-character="0"]');await player.click('#confirm-character');
    assert.equal(await player.locator('#catalog [data-product-id]').count(),photo.length);
    const commentaryRoute = '**/api/game/commentary';
    await player.route(commentaryRoute, async route => {
      const response = await route.fetch({url:api+'/api/game/commentary'});
      const played = await response.json();
      const [top, bottom] = played.outfit_items.map(item=>item.name_zh);
      played.commentary_data = {
        source:'ai',outfit_title:'午后碰面',roast:`${top}开会，${bottom}来旁听。`,
        styling_tip:`让${top}的针织质感搭配${bottom}的深色，适合周末散步。`,
      };
      await route.fulfill({response,json:played});
    }, {times:1});
    await player.click('#shuffle');await inspectTags(player);await text(player,'#chance','1');await text(player,'#roast-title','午后碰面');
    await player.locator('#roast-dialog .close').click();
    if(!await player.locator('#worn-pieces').evaluate(pieces=>pieces.open))await player.click('#worn-pieces > summary');
    const card=player.locator('#worn-list [data-product-id]').first();
    const id=await card.getAttribute('data-product-id');await card.scrollIntoViewIfNeeded();
    await card.click();await player.click('#source');await player.locator('#detail .close').click();
    await player.click('#save');
    await ops.locator('#history-section > summary').click();
    assert.equal(await ops.getByRole('heading',{name:'商品营销表现'}).count(),0);
    assert.equal(await ops.getByRole('button',{name:'刷新商品数据'}).count(),0);
    const publishedVersion=ops.locator('.history-row').first();
    assert.match(await publishedVersion.innerText(),/V2.*发布.*管理员令牌确认/s);
    await publishedVersion.locator('.history-changes summary').click();
    assert.match(await publishedVersion.locator('.history-changes').innerText(),/gameplay_rules\.product_pool/);
    await player.goto(base+'/index.html?lang=zh&activity_id='+aid);await text(player,'#chance','1');
    assert(player.url().includes('/ai-fitting.html'));
    assert.deepEqual(new Set(await player.locator('#catalog [data-product-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.productId))),new Set(photo));
    await player.click('#wardrobe-tab');
    await player.locator('#catalog .wardrobe-piece').filter({has:player.locator('[data-product-id="'+id+'"]')}).locator('.wardrobe-detail').click();await player.click('#save-product');await player.locator('#detail .close').click();
    await player.click('#pack-tab');
    await player.route(commentaryRoute, route=>route.abort('timedout'), {times:1});
    await player.click('#shuffle');await inspectTags(player);await text(player,'#chance','0');await text(player,'#roast-line',items.products.find(item=>item.id===photo[0]).name);
    await player.locator('#roast-dialog .close').click();
    await ops.click('#reload');await text(ops,'#stat-draws','2');
    assert.equal(await ops.locator('#stat-users').innerText(),'1');
    assert(await ops.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await ops.locator('.history-row button').last().click();await ops.click('#rollback');await text(ops,'#ops-status','回滚成功');
    assert.equal(await ops.locator('#pool-enabled').isChecked(),false);
    const restoredVersion=ops.locator('.history-row').first();
    assert.match(await restoredVersion.innerText(),/V3.*回滚至 V1.*管理员令牌确认/s);
    await restoredVersion.locator('.history-changes summary').click();
    assert.match(await restoredVersion.locator('.history-changes').innerText(),/gameplay_rules\.product_pool/);
    await player.goto(base+'/ai-fitting.html?live=1&activity_id='+aid);
    await player.waitForFunction(total=>{
      const count=document.querySelector('#intro')?.textContent.match(/\/\s*(\d+)/)?.[1];
      return Number(count)===total;
    },Object.keys(items.looks).length);
    await text(player,'#chance','0');
    const totals=await (await ctx.request.get(api+'/api/admin/activities/stats?activity_id='+aid,{headers:adminHeaders})).json();
    assert.equal(totals.total_draws,2);await require('./ui.cjs')({base,ctx,ops,player,api,adminHeaders,text});assert.deepEqual(errors,[]);
    await ops.locator('#group-operation').evaluate(group=>{group.open=true;});
    await ops.selectOption('#intent','modify');
    const source=await ops.inputValue('#activity-id');
    await ops.fill('#source-activity',source);
    const originalStock=await ops.locator('#prize-inputs input[name=stock]').first().inputValue();
    const say=async input=>{await ops.fill('#prompt',input);await ops.locator('#ai-form button[type=submit], #ai-form button:not([type])').last().click();};
    await say('第一档库存改为18张，顺便给我一些视觉建议');
    const review=ops.getByRole('dialog').filter({hasText:'核对本轮修改'});
    await review.waitFor();assert.equal(await ops.locator('#prize-inputs input[name=stock]').first().inputValue(),originalStock);
    await review.getByRole('button',{name:'保留原草稿'}).click();
    await text(ops,'#ops-status','已保留原草稿');
    assert.equal(await ops.locator('#prize-inputs input[name=stock]').first().inputValue(),originalStock);
    await say('好的');
    await text(ops,'#ai-output','没有可应用的字段变化');
    assert.equal(await ops.locator('#prize-inputs input[name=stock]').first().inputValue(),originalStock);
    const post=async(path,data)=>{
      const res=await ctx.request.post(api+path,{headers:adminHeaders,data});
      const result=await res.json();assert(res.ok(),JSON.stringify(result));return result;
    };
    const generated=await post('/api/admin/studio/compose',{market:'JP',input_text:'年末穿搭，模拟券满500减50，满800减100'});
    const edit=await post('/api/admin/studio/compose',{...generated,intent:'modify',market:'JP',
      input_text:'第一档库存改为5张，概率设为0%，领取后24小时有效，第二档库存改为2张，概率设为100%，领取后48小时有效'});
    edit.config.time_window.start='2026-11-27T00:00';
    edit.config.time_window.end='2026-12-01T00:00';
    await post('/api/admin/activities/publish',{config:edit.config,details:edit.details,expected_version:0});
    await player.goto(base+'/ai-fitting.html?demo=1&market=JP');
    await player.waitForFunction(id=>new URL(location.href).searchParams.get('activity_id')===id,edit.config.activity_id);
    assert.equal(await player.locator('#campaign-offers .coupon-row').count(),2);
    const grip=player.locator('#ribbon-grip');await grip.scrollIntoViewIfNeeded();
    const rect=await grip.boundingBox(), x=rect.x+rect.width/2,y=rect.y+rect.height/2;
    await player.mouse.move(x,y);await player.mouse.down();
    const threshold=Number(await player.locator('#pack-view').getAttribute('data-ribbon-threshold'));
    assert(threshold>0);await player.mouse.move(x+threshold+7,y,{steps:10});await player.mouse.up();
    assert.equal(await inspectTags(player),'COUPON_2');
    await player.reload();
    await player.locator('#campaign-owned-title').click();
    await player.locator('#campaign-awards [data-prize="COUPON_2"]').waitFor();
    const stock=await (await ctx.request.get(api+'/api/admin/activities/stats?activity_id='+edit.config.activity_id,{headers:adminHeaders})).json();
    assert.deepEqual(stock.tiers.map(t=>t.issued),[0,1]);assert.equal(stock.total_draws,1);
    await player.evaluate(()=>localStorage.setItem('style-slot.player.v1',crypto.randomUUID()));
    for(const tier of edit.config.tiers)tier.probability=0;
    await post('/api/admin/activities/publish',{config:edit.config,details:edit.details,expected_version:1});
    await player.goto(base+'/ai-fitting.html?lang=zh&activity_id='+edit.config.activity_id);
    await player.locator('#shuffle:enabled').waitFor();
    const user=await player.evaluate(()=>localStorage.getItem('style-slot.player.v1'));
    const stateUrl=api+'/api/game/state?'+new URLSearchParams({user_id:user,activity_id:edit.config.activity_id});
    const before=await (await ctx.request.get(stateUrl)).json();
    await player.click('#shuffle');await inspectTags(player);
    assert.equal(await player.locator('#roast-dialog [data-prize]').count(),0);
    assert((await player.locator('#roast-note').innerText()).trim().length>0);
    await player.reload();
    const after=await (await ctx.request.get(stateUrl)).json();
    assert.equal(after.remaining_chances,before.remaining_chances-1);
    assert.deepEqual(after.tiers.map(t=>t.stock_remaining),before.tiers.map(t=>t.stock_remaining));
    assert.deepEqual(after.coupon_awards.map(a=>a.play_id),before.coupon_awards.map(a=>a.play_id));
    console.log('PASS zero-percent draw on card, one chance used, unchanged inventory after refresh');
    console.log('PASS: published JP market link, two AI-edited prize tiers, ribbon draw, coupon owned after reload');
    console.log('PASS: pool import, filtering, preview, publish, product details and saves, activity totals, version history, rollback, draw quotas and mobile layout');
  }finally{try{await browser?.close();}finally{svc.kill();}}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
