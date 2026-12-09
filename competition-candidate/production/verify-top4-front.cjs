// Verify and photograph the current front layer in the actual published wardrobe.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const catalog=require('../src/frontend/assets/ai-wardrobe/catalog.json');
const verification=require('../preview/asset-verification.json').find(row=>row.key==='top4');
const cfg=require('../src/configs/style_slot_v11.json');
const base=process.env.CANDIDATE_URL||'http://127.0.0.1:5281';
const folder=path.resolve(__dirname,'../preview/captures');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

async function run(){
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
    page.setDefaultTimeout(14000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{
      if(response.url().startsWith(base+'/assets/')&&response.status()>=400)errors.push(response.url());
    });
    const entry=base+'/?activity_id='+cfg.activity_id;
    await page.addInitScript(id=>localStorage.setItem('style-slot.ai-photo.v1.guide.US.'+id+'.v1.5step-v3','seen'),cfg.activity_id);
    await page.goto(entry);
    await page.locator('#characters [data-character="0"]').click();
    await page.click('#confirm-character');
    await page.click('#wardrobe-tab');
    const stage=page.locator('#stage');
    const outfit=page.locator('#paper-doll');
    const tile=key=>page.locator('#catalog .product[data-product-id="'+catalog.products[key].id+'"]');
    const waitForClothes=keys=>page.waitForFunction(keys=>{
      const state=document.querySelector('#stage').dataset;
      return state.angle==='0'&&!state.pendingAngle&&state.worn.split(' ').filter(Boolean).sort().join(' ')===keys;
    },[...keys].sort().join(' '));
    if(await page.locator('#clear-outfit').isEnabled())await page.click('#clear-outfit');
    await waitForClothes([]);
    await tile('bottom2').click();
    await waitForClothes(['bottom2']);
    const pixels=async(crop=false)=>Buffer.from((await outfit.evaluate(async(el,crop)=>{
      const projected=el.querySelector('canvas:not([hidden])');
      const canvas=document.createElement('canvas');
      canvas.width=1024;
      canvas.height=1536;
      const context=canvas.getContext('2d');
      if(projected)context.drawImage(projected,0,0);
      else{
        const layers=[...el.querySelectorAll('img[src]')];
        await Promise.all(layers.map(image=>image.decode()));
        for(const image of layers)context.drawImage(image,0,0);
      }
      if(!crop)return canvas.toDataURL('image/png').split(',')[1];
      const cut=document.createElement('canvas');
      cut.width=520;
      cut.height=626;
      const paint=cut.getContext('2d');
      paint.fillStyle=getComputedStyle(document.querySelector('#stage')).backgroundColor;
      paint.fillRect(0,0,520,626);
      paint.drawImage(canvas,252,183,520,626,0,0,520,626);
      return cut.toDataURL('image/png').split(',')[1];
    },crop)),'base64');
    const selectSize=async size=>{
      await page.locator('#avatar-body-size label:has(input[value="'+size+'"])').click();
      await page.waitForFunction(size=>document.querySelector('#stage').dataset.bodySize===size,size);
    };
    const tests=[];
    for(const size of ['medium','small','large']){
      await selectSize(size);
      const before=await pixels();
      await tile('top4').click();await waitForClothes(['bottom2','top4']);
      const dressed=await pixels();
      assert(!dressed.equals(before));
      await tile('top4').click();await waitForClothes(['bottom2']);
      assert((await pixels()).equals(before),size+' clothing remains after removal');
      await tile('top4').click();await waitForClothes(['bottom2','top4']);
      assert((await pixels()).equals(dressed),size+' re-wear differs');
      await tile('top4').click();await waitForClothes(['bottom2']);
      tests.push({size,angle:0,removed:true,reworn:true});
    }
    await selectSize('medium');
    await tile('top4').click();await waitForClothes(['bottom2','top4']);
    const shirt=outfit.locator('[data-slot="outerwear"]');
    const layer=verification.layers.find(item=>item.angle===0);
    const actual=await shirt.evaluate(async img=>{
      await img.decode();
      return {resource:img.currentSrc,size:[img.naturalWidth,img.naturalHeight]};
    });
    assert.deepEqual(actual.size,[1024,1536]);
    assert.equal(sha(await (await page.request.get(actual.resource)).body()),layer.sha256);
    await page.locator('#filters button').filter({hasText:/Tops/}).click();
    await stage.scrollIntoViewIfNeeded();
    const dismiss=page.locator('#dismiss-avatar-cue');
    if(await dismiss.isVisible())await dismiss.click();
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:path.join(folder,'top4-front-game-full.png'),animations:'disabled'});
    await fs.writeFile(path.join(folder,'top4-front-game-native.png'),await pixels(true));
    assert.deepEqual(errors,[]);
    await fs.writeFile(path.join(folder,'../top4-front-detail-browser.json'),JSON.stringify({
      entry, tests, actual, sha256:layer.sha256,nativeCrop:[252,183,520,626], errors,
    },null,2)+'\n');
    console.log('PASS top4 front layer, three body sizes, native crop and player screenshot');
  }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
