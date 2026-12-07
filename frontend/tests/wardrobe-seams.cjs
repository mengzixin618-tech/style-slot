const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalog=require('../assets/ai-wardrobe/catalog.json');
const base=process.env.STYLE_SLOT_DEMO_URL || 'http://127.0.0.1:5173';

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE || undefined});
  try {
    const page=await browser.newPage({viewport:{width:1420,height:980},reducedMotion:'reduce'});
    await page.goto(base+'/ai-fitting.html?practice=1&market=US&lang=zh');
    await page.click('#characters [data-character="2"]');
    await page.click('#confirm-character');
    await page.click('#wardrobe-tab');
    const previous=catalog.looks.find(look=>look.id==='look19');
    for(const key of previous.items)await page.click('#catalog [data-product-id="'+catalog.products[key].id+'"]');
    await page.waitForFunction(()=>JSON.parse(document.querySelector('#fitting-progress').dataset.items).length===5);
    await page.locator('#angles button').nth(5).click();
    const stage=page.locator('#stage');
    await stage.scrollIntoViewIfNeeded();
    const rect=await stage.boundingBox();
    const x=rect.x+rect.width*.6,y=rect.y+rect.height*.46;
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x-rect.width*22/360,y,{steps:8});await page.mouse.up();
    await page.waitForFunction(()=>+document.querySelector('#fitting-progress').dataset.yaw===225);
    const right=await page.locator('#fitting-progress').evaluate(c=>c.toDataURL());
    async function screenshot(name){
      if(!process.env.STYLE_SLOT_RECORD_DIR)return;
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:require('node:path').join(process.env.STYLE_SLOT_RECORD_DIR,name)});
    }
    await screenshot('noor-turntable-screen.png');

    // The complete outfit, including both arms, must exactly match its studio still.
    assert(await page.locator('#fitting-progress').evaluate(async canvas=>{
      const image=new Image();image.src='./assets/ai-wardrobe/look19-5.webp';await image.decode();
      const ref=document.createElement('canvas');ref.width=image.width;ref.height=image.height;
      ref.getContext('2d').drawImage(image,0,0);
      return canvas.toDataURL()===ref.toDataURL();
    }));

    const candidate=catalog.looks.filter(look=>look.model===2);
    const roll=(candidate.findIndex(look=>look.id==='look23')+.5)/candidate.length;
    await page.evaluate(value=>{Math.random=()=>value;},roll);
    await page.click('#pack-tab');
    await page.click('#shuffle');await page.locator('#reveal-tags').waitFor();
    for(const i of [0,1]){
      await page.locator('.pack-tag').nth(i).click();
      await page.waitForFunction(n=>Number(document.querySelector('#stage').dataset.fitted)===n,i+1);
    }
    const waist=await page.locator('#fitting-progress').evaluate(canvas=>{
      const items=JSON.parse(canvas.dataset.items);
      const source=document.createElement('canvas');source.width=270;source.height=520;
      const ctx=source.getContext('2d');const w=270*canvas.height/520;
      ctx.drawImage(canvas,(canvas.width-w)/2,0,w,canvas.height,0,0,270,520);
      const pixels=ctx.getImageData(134,222,7,31).data;
      const join=ctx.getImageData(135,191,6,18).data;
      const missing=Array.from(join).filter((v,i)=>i%4===3 && v<180).length;
      let fabric=0;
      for(let i=0;i<pixels.length;i+=4){
        const rgb=[pixels[i],pixels[i+1],pixels[i+2]];
        if(pixels[i+3]>220 && Math.min(...rgb)>165 && Math.max(...rgb)-Math.min(...rgb)<32)fabric++;
      }
      return {items,fabric,missing,total:pixels.length/4,photo:canvas.toDataURL()};
    });
    assert(waist.items.includes('top10') && waist.items.includes('bottom11'));
    assert(waist.fabric>waist.total*.90,'White pleats must reach the open jacket after the second tag');
    assert.equal(waist.missing,0,'No transparent hole between the undershirt and the waistband');
    await page.locator('.fitting-flight').waitFor({state:'detached'});
    await screenshot('noor-second-tag-screen.png');
    if(process.env.STYLE_SLOT_RECORD_DIR){
      const fs=require('node:fs/promises'),path=require('node:path');
      for(const [name,image] of [['noor-photo-225',right],['noor-second-tag',waist.photo]]){
        await fs.writeFile(path.join(process.env.STYLE_SLOT_RECORD_DIR,name+'.png'),Buffer.from(image.split(',')[1],'base64'));
      }
    }
    console.log('PASS Noor at the 225° photo, exact studio frame including sleeves, white waistband after two actual tag landings');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
