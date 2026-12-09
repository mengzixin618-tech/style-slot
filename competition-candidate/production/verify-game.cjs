// Drives published activities on the candidate server through the public UI.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalog = require('../src/frontend/assets/ai-wardrobe/catalog.json');
const assets = require('../preview/asset-verification.json');
const config = require('../src/configs/style_slot_v11.json');
const base = process.env.CANDIDATE_URL || 'http://127.0.0.1:5281';
const api = process.env.CANDIDATE_API || 'http://127.0.0.1:8281';
const token = process.env.STYLE_SLOT_ADMIN_TOKEN;
const output = path.join(__dirname,'../preview/captures');
const samples = [{key:'socks0',look:'look13',winner:false},{key:'top5',look:'look03',winner:true}];
const photoReview = process.argv.includes('--photo-review');
const sha256 = bytes=>createHash('sha256').update(bytes).digest('hex');
const waitText = (page,selector,text) => page.waitForFunction(([s,t]) => document.querySelector(s)?.textContent.includes(t),[selector,text]);

async function main(){
  assert(token,'Set STYLE_SLOT_ADMIN_TOKEN to the candidate server token');
  await fs.mkdir(output,{recursive:true});
  const browser = await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const failures=[];
    const newContext=async()=>{
      const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:photoReview?2:1,
        reducedMotion:'reduce',acceptDownloads:true});
      context.on('page',page=>page.on('pageerror',error=>failures.push(error.message)));
      context.on('response',response=>{
        if(response.url().startsWith(base+'/assets/') && !response.ok() && response.status()!==304)
          failures.push(response.status()+' '+response.url());
      });
      return context;
    };
    const headers={'X-Admin-Token':token};
    const results=[];
    for(const {key,look:lookId,winner} of samples){
      const context=await newContext();
      const look=catalog.looks.find(item=>item.id===lookId), product=catalog.products[key];
      const cfg=structuredClone(config);
      cfg.activity_id='candidate_'+key+'_'+Date.now();
      cfg.gameplay_rules.product_pool={photo:look.items.map(key=>catalog.products[key].id),metadata:{}};
      cfg.tiers.forEach((tier,i)=>tier.probability=(winner&&i===0)?1:0);
      const publish=await context.request.post(api+'/api/admin/activities/publish',
        {headers,data:{config:cfg,expected_version:0}});
      assert(publish.ok(),await publish.text());
      const page=await context.newPage();
      page.setDefaultTimeout(14000);
      const entry=base+'/?'+new URLSearchParams({activity_id:cfg.activity_id});
      await page.addInitScript(id=>localStorage.setItem('style-slot.ai-photo.v1.guide.US.'+id+'.v1.5step-v3','seen'),cfg.activity_id);
      await page.goto(entry);
      await page.locator('#character-picker[open]').waitFor();
      await page.locator('#characters [data-character="'+look.model+'"]').click();
      await page.click('#confirm-character');
      await page.click('#wardrobe-tab');
      const stage=page.locator('#stage');
      const worn=keys=>page.waitForFunction(keys=>{
        const state=document.querySelector('#stage').dataset;
        return !state.pendingAngle&&state.worn.split(' ').filter(Boolean).sort().join(' ')===keys;
      },[...keys].sort().join(' '));
      const angle=deg=>page.waitForFunction(deg=>{
        const state=document.querySelector('#stage').dataset;
        return !state.pendingAngle&&+state.angle===deg;
      },deg);
      const rotateTo=async deg=>{
        const supported=(await stage.getAttribute('data-available-angles')).split(' ').map(Number);
        assert(supported.includes(deg),'Unsupported fitting angle '+deg);
        let i=supported.indexOf(Number(await stage.getAttribute('data-angle')));
        while(supported[i]!==deg){
          i=(i+1)%supported.length;
          await page.click('#avatar-right');
          await angle(supported[i]);
        }
      };
      const tile=page.locator('#catalog .product[data-product-id="'+product.id+'"]');
      await tile.locator('img').evaluate(img=>img.decode());
      await page.locator('#catalog .wardrobe-piece').filter({
        has:page.locator('.product[data-product-id="'+product.id+'"]'),
      }).locator('.wardrobe-detail').click();
      await waitText(page,'#itemTitle',product.en);
      await waitText(page,'#sku',product.id);
      await waitText(page,'#product-description',product.description_en);
      assert.equal(await page.locator('#detail a[href]').count(),0);
      const photo=assets.find(row=>row.key===key).main;
      const checkPhoto=async locator=>{
        const {url,size}=await locator.evaluate(async img=>{
          await img.decode();
          return {url:img.currentSrc,size:[img.naturalWidth,img.naturalHeight]};
        });
        assert(url.endsWith('/'+key+'.webp'));
        assert.deepEqual(size,photo.size);
        const response=await context.request.get(url);
        assert(response.ok(),await response.statusText());
        assert.equal(sha256(await response.body()),photo.sha256);
        return new URL(url).pathname;
      };
      const detailPhoto=await checkPhoto(page.locator('#product'));
      await page.locator('#detail').screenshot({path:path.join(output,key+'-details.png')});
      await page.locator('#detail .close').click();
      if(await page.locator('#clear-outfit').isEnabled()){
        await page.click('#clear-outfit');
        if(await page.locator('#confirm-clear').isVisible())await page.click('#confirm-clear');
      }
      await worn([]);
      await angle(0);
      const snapshot=async()=>{
        const model=stage.locator('#paper-doll');
        await model.evaluate(async el=>Promise.all([...el.querySelectorAll('img[src]')].map(img=>img.decode())));
        return model.screenshot({animations:'disabled',style:'#avatar-swipe-cue,#avatar-drag-cue,#removal-notice{visibility:hidden !important}'});
      };
      const before=await snapshot();
      await tile.click();
      await worn([key]);
      assert(!before.equals(await snapshot()),key+' missing on model');
      await tile.click();
      await worn([]);
      const after=await snapshot();
      if(!before.equals(after)){
        await fs.writeFile(path.join(output,key+'-bare-before.png'),before);
        await fs.writeFile(path.join(output,key+'-bare-after.png'),after);
      }
      assert(before.equals(after),key+' has a residual on the front model');
      await tile.click();await worn([key]);
      await page.click('#avatar-right');await angle(90);
      await tile.click();await worn([]);await angle(90);
      const empty=await page.locator('#avatar-turntable').evaluate(c=>c.toDataURL('image/png'));
      await tile.click();await worn([key]);await angle(90);
      assert.notEqual(await page.locator('#avatar-turntable').evaluate(c=>c.toDataURL('image/png')),empty);
      await tile.click();await worn([]);await angle(90);
      assert.equal(await page.locator('#avatar-turntable').evaluate(c=>c.toDataURL('image/png')),empty);
      await rotateTo(0);

      await page.click('#pack-tab');
      await page.locator('#shuffle:enabled').waitFor();
      const [spinResponse]=await Promise.all([
        page.waitForResponse(r=>r.url().includes('/api/game/spin')),
        page.click('#shuffle'),
      ]).catch(async error=>{
        await page.screenshot({path:path.join(output,key+'-debug.png')});
        console.error(await page.locator('#pack-view').evaluate(node=>({status:node.dataset,body:node.innerText.slice(0,700)})));
        throw error;
      });
      assert(spinResponse.ok(),await spinResponse.text());
      const play=await spinResponse.json();
      assert.equal(play.photo_look,lookId);
      await page.locator('#reveal-tags').waitFor();
      const tags=page.locator('#pack-tags .pack-tag');
      assert.equal(await tags.count(),4);
      const piece=tags.locator('[data-product-key="'+key+'"]');
      assert((await piece.textContent()).includes(product.en));
      const tagPhoto=await checkPhoto(piece.locator('img'));
      const sampleTag=tags.filter({has:page.locator('[data-product-key="'+key+'"]')});
      const choices=await tags.all();
      const sampleIndex=await sampleTag.evaluate(tag=>[...tag.parentElement.querySelectorAll('.pack-tag')].indexOf(tag));
      assert(sampleIndex>=0);
      await sampleTag.click();
      await sampleTag.locator('.tag-content:not([aria-hidden=true])').waitFor();
      await sampleTag.screenshot({path:path.join(output,key+'-tag.png'),animations:'disabled'});
      for(const index of choices.keys()){
        if(index===sampleIndex)continue;
        await choices[index].click();
      }
      if(winner){
        assert.equal(play.reward_award.catalog_item_id,product.id);
        assert.equal(play.reward_award.product_name,product.en);
        const prize=page.locator('#prize-dialog[open]');
        const picture=prize.locator('.ticket-1 img');
        await picture.evaluate(img=>img.decode());
        assert((await picture.getAttribute('src')).endsWith('/'+key+'.webp'));
        assert((await prize.textContent()).includes(product.en));
        await prize.screenshot({path:path.join(output,'top5-first-prize.png')});
        await prize.locator('#prize-continue').click();
      }
      const card=page.locator('#roast-dialog[open]');
      await card.waitFor();
      const [download]=await Promise.all([page.waitForEvent('download'),page.click('#roast-export')]);
      await download.saveAs(path.join(output,key+'-outfit.png'));
      await page.click('#roast-save');
      await page.waitForFunction(()=>document.querySelector('#roast-save').textContent.includes('✓'));
      await page.click('#roast-share');
      await page.locator('#share-native:enabled').waitFor();
      await card.screenshot({path:path.join(output,key+'-share.png')});
      await card.locator('.close').click();
      await stage.scrollIntoViewIfNeeded();
      for(const [deg,label] of [[0,'front'],[90,'left'],[180,'back'],[270,'right']]){
        await rotateTo(deg);
        await stage.screenshot({path:path.join(output,key+'-'+label+'.png'),animations:'disabled'});
      }
      if(winner&&!photoReview){
        for(const id of ['look34','look38']){
          const data=await page.evaluate(async look=>{
            const items=await fetch('/assets/items.json').then(response=>response.json());
            const cloned=document.querySelector('#stage').cloneNode(true);
            cloned.hidden=true;
            document.body.append(cloned);
            const board=cloned.querySelector('#paper-doll');
            const render=createPaperDoll(board,items.items,src=>src);
            const portrait=await render.snapshot(look,'medium');
            cloned.remove();
            return portrait.toDataURL('image/webp',.94).split(',')[1];
          },catalog.looks.find(look=>look.id===id));
          await fs.writeFile(path.join(__dirname,'../src/frontend/assets/ai-wardrobe',id+'-0.webp'),Buffer.from(data,'base64'));
        }
      }
      results.push({key,id:product.id,entry,look:play.photo_look,reward:play.reward_award||null,
        mainPhoto:{detail:detailPhoto,tag:tagPhoto,size:photo.size,sha256:photo.sha256},
        tested:['details','try-on','remove (front and side pixel match)','90°, 180°, 270° rotation',
          'ribbon open','four tags','save','share drawer','PNG export']});
      await context.close();
      console.log('PASS player '+key);
    }

    const context=await newContext();
    const ops=await context.newPage();
    await ops.goto(base+'/studio.html');
    await ops.fill('#token',token);
    await ops.click('#auth button');
    await waitText(ops,'#version','V1');
    await ops.locator('#group-products').evaluate(e=>e.open=true);
    await ops.check('#pool-enabled');
    await ops.locator('#pool-editor details summary').click();
    for(const {key} of samples){
      const product=catalog.products[key];
      await ops.fill('#pool-search',product.id);
      const row=ops.locator('#pool-list .pool-check').filter({hasText:product.name});
      assert.equal(await row.count(),1);
      await row.screenshot({path:path.join(output,key+'-ops.png')});
    }
    const response=await context.request.get(api+'/api/admin/products',{headers});
    assert(response.ok(),await response.text());
    const backend=await response.json();
    assert.equal(backend.products.length,47);
    assert(backend.products.every(({id,name})=>Object.values(catalog.products).some(p=>p.id===id&&p.name===name)));
    assert.deepEqual(failures,[]);
    await fs.writeFile(path.join(output,'../browser-verification.json'),JSON.stringify({samples:results,operatorProducts:backend.products.length,
      missingAssets:[],pageErrors:[]},null,2)+'\n');
    console.log('PASS studio products and absence of page and asset errors');
  }finally{
    await browser.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
