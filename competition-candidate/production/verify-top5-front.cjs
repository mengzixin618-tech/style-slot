// Capture the same formally published fitting stage before, during and after wear.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalog = require('../src/frontend/assets/ai-wardrobe/catalog.json');
const verification = require('../preview/browser-verification.json');
const out = path.join(__dirname,'../preview/captures');

async function run(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:3,reducedMotion:'reduce'});
    const entry=new URL(verification.samples.find(sample=>sample.key==='top5').entry);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{
      if(response.url().startsWith(entry.origin+'/assets/') && response.status()>=400)
        errors.push(response.status()+' '+response.url());
    });
    await page.addInitScript(id=>localStorage.setItem('style-slot.ai-photo.v1.guide.US.'+id+'.v1.5step-v3','seen'),
      entry.searchParams.get('activity_id'));
    await page.goto(entry.href);
    await page.locator('#character-picker[open]').waitFor();
    await page.locator('#characters [data-character="2"]').click();
    await page.click('#confirm-character');
    await page.click('#wardrobe-tab');
    const product=key=>page.locator('#catalog .product[data-product-id="'+catalog.products[key].id+'"]');
    const worn=keys=>page.waitForFunction(keys=>{
      const data=document.querySelector('#stage').dataset;
      return data.angle==='0' && data.bodySize==='medium' && !data.pendingAngle &&
        data.worn.split(' ').filter(Boolean).sort().join(' ')===keys;
    },[...keys].sort().join(' '));
    if(await page.locator('#clear-outfit').isEnabled())await page.click('#clear-outfit');
    await worn([]);
    await product('bottom15').click();
    await worn(['bottom15']);
    const model=page.locator('#paper-doll');
    const stage=page.locator('#stage');
    await stage.scrollIntoViewIfNeeded();
    const dismissCue=page.locator('#dismiss-avatar-cue');
    if(await dismissCue.isVisible())await dismissCue.click();
    const box=await model.boundingBox();
    const scale=box.width/1024;
    const region={x:Math.round(box.x+231*scale),y:Math.round(box.y+4*scale),
      width:Math.round(562*scale),height:Math.round(988*scale)};
    const screenshot=async file=>{
      await stage.scrollIntoViewIfNeeded();
      await model.evaluate(el=>Promise.all([...el.querySelectorAll('img[src]')].map(img=>img.decode())));
      return page.screenshot({path:file&&path.join(out,file),clip:region,animations:'disabled'});
    };
    const untouched=await model.locator('.layer-base-model,.layer-front-hair,[data-slot=bottom]')
      .evaluateAll(images=>images.map(img=>img.getAttribute('src')));
    const bare=await screenshot();
    await product('top5').click();
    await worn(['top5','bottom15']);
    const garment=model.locator('[data-slot=top]');
    assert.equal(await garment.getAttribute('src'),'/assets/items/top5-studio-front.png');
    assert.deepEqual(await garment.evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight];}),[1024,1536]);
    const wearing=await screenshot('top5-studio-front-worn.png');
    assert(!bare.equals(wearing),'The new shirt was not composited on the front stage');
    await product('top5').click();
    await worn(['bottom15']);
    assert.equal(await garment.getAttribute('src'),null);
    assert.deepEqual(await model.locator('.layer-base-model,.layer-front-hair,[data-slot=bottom]')
      .evaluateAll(images=>images.map(img=>img.getAttribute('src'))),untouched);
    const removed=await screenshot('top5-studio-front-removed.png');
    assert(bare.equals(removed),'Removing top5 must restore the exact before image');
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(out,'../top5-front-browser.json'),JSON.stringify({
      entry:entry.href,angle:0,role:2,bottom:'bottom15',
      alphaCanvas:[1024,1536],layer:'/assets/items/top5-studio-front.png',
      unchangedBaseHairBottom:true,beforeAndAfterScreenshotsMatch:true,playerErrors:errors,
    },null,2)+'\n');
    console.log('PASS front wear, studio layer decode, exact restoration on removal');
  }finally{
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
