const {inspectTags} = require('./inspect-tags.cjs');
// Run from the repository with Playwright.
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
    await player.click('#shuffle');await inspectTags(player);await player.locator('#roast-dialog .close').click();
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
    await player.click('#draw');await inspectTags(player);await text(player,'#chance','1');await text(player,'#roast-title','午后碰面');
    await player.locator('#roast-dialog .close').click();
    const card=player.locator('#items [data-product-id]').first();
    const id=await card.getAttribute('data-product-id');await card.scrollIntoViewIfNeeded();
    await player.waitForTimeout(320);await card.click();await player.click('#source');await player.locator('#detail .close').click();
    await player.click('#save');
    const statsUrl=api+'/api/admin/activities/products/report?activity_id='+aid;
    let metric;
    for(let attempt=0;attempt<25;attempt++){
      const report=await (await ctx.request.get(statsUrl,{headers:adminHeaders})).json();
      metric=report.products.find(p=>p.subject===id);
      if(metric?.outbound && metric.details && metric.impressions && report.look_saves===1)break;
      await new Promise(resolve=>setTimeout(resolve,150));
    }
    assert(metric?.outbound&&metric.details&&metric.impressions,'Photo exposure, detail and outbound should be visible');
    await ops.locator('#history-section > summary').click();
    await ops.click('#refresh-metrics');await text(ops,'#metrics-summary','收藏 1 次');
    await player.goto(base+'/index.html?lang=zh&activity_id='+aid);await text(player,'#chance','1');
    assert(player.url().includes('/ai-fitting.html'));
    assert.deepEqual(new Set(await player.locator('#catalog [data-product-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.productId))),new Set(photo));
    await player.locator('#catalog [data-product-id="'+id+'"]').click();await player.click('#save-product');await player.locator('#detail .close').click();
    await player.route(commentaryRoute, route=>route.abort('timedout'), {times:1});
    await player.click('#draw');await inspectTags(player);await text(player,'#chance','0');await text(player,'#roast-line',items.products.find(item=>item.id===photo[0]).name);
    await player.locator('#roast-dialog .close').click();
    await ops.click('#refresh-metrics');await text(ops,'#ops-status','已刷新');
    const row=ops.locator('#metrics-table tr').filter({hasText:id});
    assert.equal(await row.locator('td').last().innerText(),'1');
    assert(await ops.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await ops.locator('.history-row button').last().click();await ops.click('#rollback');await text(ops,'#ops-status','回滚成功');
    assert.equal(await ops.locator('#pool-enabled').isChecked(),false);
    await player.goto(base+'/ai-fitting.html?live=1&activity_id='+aid);await text(player,'#intro','40');await text(player,'#chance','0');
    const totals=await (await ctx.request.get(api+'/api/admin/activities/stats?activity_id='+aid,{headers:adminHeaders})).json();
    assert.equal(totals.total_draws,2);await require('./ui.cjs')({base,ctx,ops,player,api,adminHeaders,text});assert.deepEqual(errors,[]);
    console.log('PASS: pool import, filtering, invalid pool, preview, publish, photo player and studio, visible impressions, details, outbound, saves, session report, rollback, unchanged draw quotas and 375px layout');
  }finally{try{await browser?.close();}finally{svc.kill();}}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
