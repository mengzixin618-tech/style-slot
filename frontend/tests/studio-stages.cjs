// Capture the real gameplay timeline in an isolated practice session.
const assert=require('node:assert/strict');
const {viewOutfitCard}=require('./inspect-tags.cjs');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const catalog=require('../assets/ai-wardrobe/catalog.json');
const base=process.env.STYLE_SLOT_DEMO_URL||'http://127.0.0.1:5173';
const offline=process.env.STYLE_SLOT_OFFLINE_FILE;
const entry=offline?require('node:url').pathToFileURL(path.resolve(offline)).href:base+'/ai-fitting.html?practice=1&market=US&lang=zh';
const output=process.env.STYLE_SLOT_RECORD_DIR||path.resolve('studio-shots');
(async()=>{
  await fs.mkdir(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE||undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const errors=[];
    async function room(id){
      const page=await browser.newPage({viewport:{width:1500,height:980},deviceScaleFactor:1});
      page.setDefaultTimeout(22000);
      page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
      page.on('console',m=>{if(m.type()==='error'&&/shader error|WebGLProgram/.test(m.text()))errors.push(m.text());});
      await page.goto(entry);
      await page.locator('#characters [data-character="'+id+'"]').click();
      await page.locator('#confirm-character').click();
      await page.waitForFunction(()=>document.querySelector('#fitting-progress').dataset.items);
      return page;
    }
    const packPage=await room(2),pack=packPage.locator('#pack-view');
    const shot=(locator,name)=>locator.screenshot({path:path.join(output,name+'.png'),timeout:20000});
    const renderer=await pack.locator('#pack-rotation').getAttribute('data-renderer');
    if(offline)assert(['webgl','canvas'].includes(renderer));else assert.equal(renderer,'three');
    await shot(pack,'01-idle');
    await packPage.evaluate(renderer=>{
      gsap.globalTimeline.timeScale(.58);
      function check(){
        const view=document.querySelector('#pack-view'),tag=view.querySelector('.pack-tag');
        if(view.dataset.state==='emerging' && tag){
          const track=gsap.getTweensOf(tag)[0]?.parent;
          if(track && track.time()>=.51 && (renderer!=='three'||document.querySelector('#pack-rotation').dataset.bloom==='active')){
            const opening=track.parent;opening.pause();window.captureFlight=opening;window.flightStart=track.startTime();view.dataset.captured='burst';return;
          }
        }
        requestAnimationFrame(check);
      }
      requestAnimationFrame(check);
    },renderer);
    await packPage.click('#shuffle');
    await packPage.waitForFunction(()=>document.querySelector('#pack-view').dataset.captured==='burst',{},{timeout:25000});
    assert.deepEqual(await pack.locator('.pack-tag').evaluateAll(tags=>tags.map(t=>t.dataset.stock)),['ivory','ivory','ivory','charcoal']);
    await shot(pack,'02-burst');
    const releaseFrames=[];
    for(const offset of [.85,1.23,1.58,1.90]){
      const sample=await packPage.evaluate(async offset=>{
        window.captureFlight.time(window.flightStart+offset,false);
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        const view=document.querySelector('#pack-view');
        return {mouthY:parseFloat(view.style.getPropertyValue('--mouth-y')),
          bagAlpha:Number(getComputedStyle(view.querySelector('.pack-scene')).opacity),
          cards:[...view.querySelectorAll('.pack-tag')].filter(el=>Number(getComputedStyle(el).opacity)>.95).length};
      },offset);
      releaseFrames.push(sample);
      if(offset===1.58)await shot(pack,'02-grounded-fade');
    }
    assert(releaseFrames.every(f=>Math.abs(f.mouthY-releaseFrames[0].mouthY)<1 && f.cards===4),JSON.stringify(releaseFrames));
    assert(releaseFrames[0].bagAlpha===1 && releaseFrames[1].bagAlpha===1 &&
      releaseFrames[2].bagAlpha>.2 && releaseFrames[2].bagAlpha<.8 && releaseFrames[3].bagAlpha<.1,JSON.stringify(releaseFrames));
    await packPage.evaluate(()=>{window.captureFlight.play();gsap.globalTimeline.timeScale(1);});
    await packPage.locator('#reveal-tags').waitFor();
    assert.equal(await pack.locator('.tag-cord i').count(),8);
    await shot(pack,'03-hover');
    await pack.locator('.pack-tag').first().click();
    await pack.locator('.pack-tag[data-face-up]').first().waitFor();
    await packPage.waitForTimeout(540);
    assert.equal(await pack.locator('.tag-rear-leaf').first().evaluate(e=>getComputedStyle(e).opacity),'1');
    await shot(pack,'04-first-fold');
    await packPage.close();
    for(const role of catalog.characters){
      const page=await room(role.id),stage=page.locator('#stage');
      assert.equal(await stage.locator('#fitting-progress').getAttribute('data-source'),'front-photo');
      await shot(stage,'base-'+role.name.en);
      const look=catalog.looks.find(l=>l.model===role.id && (role.id===1 ? l.id==='look30' : role.id!==2 || l.id==='look19'));
      await page.click('#wardrobe-tab');
      for(const key of look.items)await page.locator('#catalog [data-product-id="'+catalog.products[key].id+'"]').click();
      await page.waitForFunction(items=>items.every(k=>JSON.parse(document.querySelector('#fitting-progress').dataset.items).includes(k)),look.items);
      await stage.scrollIntoViewIfNeeded();
      async function angle(n){await page.waitForFunction(n=>Math.abs(Number(document.querySelector('#fitting-progress').dataset.yaw)-n)<.8,n);}
      for(const n of [0,135,180,225,270,315]){
        await page.locator('#angles button').nth(n/45).click();await angle(n);
        const frame=stage.locator('#fitting-progress');
        assert.equal(await frame.getAttribute('data-source'),'studio-photo');
        assert.equal(await frame.getAttribute('data-frame'),String(n));
        assert.ok((await stage.locator('#viewLabel').textContent()).endsWith(n+'°'));
        await stage.evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top-document.querySelector('header').getBoundingClientRect().height-10));
        const identical=await frame.evaluate(async(c,file)=>{
          const img=new Image();img.src=window.photoPack?.files[file]||'./assets/ai-wardrobe/'+file;await img.decode();
          const ref=document.createElement('canvas');ref.width=c.width;ref.height=c.height;
          ref.getContext('2d').drawImage(img,0,0);
          return c.toDataURL()===ref.toDataURL();
        },look.id+'-'+n/45+'.webp');
        assert(identical,role.name.en+' wrong image at '+n);
        await shot(stage,'photo-'+role.name.en+'-'+n);
      }
      // Drag across the 247.5° boundary and back. Label, selected button and actual image must agree.
      await page.locator('#angles button').nth(5).click();await angle(225);
      const r=await stage.boundingBox(),x=r.x+r.width*.6,y=r.y+r.height*.43;
      await page.mouse.move(x,y);await page.mouse.down();
      for(const [distance,result] of [[21,225],[25,270],[20,225],[0,225]]){
        await page.mouse.move(x-r.width*distance/360,y,{steps:4});await angle(result);
        assert.equal(await page.locator('#angles [aria-pressed=true]').textContent(),result+'°');
      }
      await page.mouse.up();await page.waitForTimeout(180);await angle(225);
      const product=Object.keys(catalog.products).find(k=>k.startsWith('top')&&!look.items.includes(k));
      await page.locator('#catalog [data-product-id="'+catalog.products[product].id+'"]').click();
      await page.waitForFunction(k=>{
        const c=document.querySelector('#fitting-progress');
        return c.dataset.source==='front-photo' && JSON.parse(c.dataset.items).includes(k);
      },product);
      assert.equal(await stage.locator('#fitting-progress').getAttribute('data-frame'),'0');
      assert(await page.locator('#angles button').nth(7).isDisabled());
      await shot(stage,'custom-'+role.name.en+'-front');
      if(role.id===1 && !offline){
        const past=catalog.looks.find(l=>l.id==='look26');
        for(const k of past.items)await page.locator('#catalog [data-product-id="'+catalog.products[k].id+'"]').click();
        await page.locator('#angles button').nth(7).click();await angle(315);
        const rolls=catalog.looks.filter(l=>l.model===role.id);
        await page.evaluate(n=>{Math.random=()=>n;},(rolls.findIndex(l=>l.id==='look30')+.5)/rolls.length);
        await page.click('#pack-tab');
        await page.click('#shuffle');await page.locator('#reveal-tags').waitFor();
        const cards=page.locator('.pack-tag');
        for(const [i,k] of ['top10','bottom12','shoes15'].entries()){
          assert.equal(await cards.nth(i).locator('[data-product-key]').getAttribute('data-product-key'),k);
          await cards.nth(i).click();
          await page.waitForFunction(n=>Number(document.querySelector('#stage').dataset.fitted)===n,i+1);
        }
        assert(await page.locator('#angles button').nth(7).isDisabled());
        await stage.press('ArrowLeft');await angle(0);
        await shot(stage,'Maya-third-tag-front');
        await cards.nth(3).click();await viewOutfitCard(page);
        await page.locator('#roast-dialog .close').click();
        await page.locator('#angles button').nth(7).click();await angle(315);
        assert.equal(await stage.locator('canvas').getAttribute('data-photo-file'),'look30-7.webp');
        await shot(stage,'Maya-after-pack-315');
      }
      await page.close();
      console.log(role.name.en,'four original studio angles and a reversed boundary crossing');
    }
    assert.deepEqual(errors,[]);console.log('PASS',renderer,'opening, grounded fade, four hanging tags, folded leaf and four photo galleries.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

