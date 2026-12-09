// Exercise the candidate's published wardrobe at every supported body size and angle.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const catalog=require('../src/frontend/assets/ai-wardrobe/catalog.json');
const atlas=require('../src/frontend/assets/ai-wardrobe/turntable-hd/index.json');
const verification=require('../preview/asset-verification.json');
const settings=require('../src/configs/style_slot_v11.json');
const base=process.env.CANDIDATE_URL||'http://127.0.0.1:5281';
const out=process.env.CANDIDATE_CAPTURE_DIR||path.join(__dirname,'../preview/material-browser');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const peers={
  socks0:'shoes9',socks3:'shoes9',socks6:'shoes9',socks7:'shoes9',socks10:'shoes9',
  socks12:'shoes9',socks14:'shoes9',socks15:'shoes9',
  bottom15:'top5',top1:'bottom7',top4:'bottom2',top6:'top15',top8:'bottom2',top9:'top5',
  top10:'bottom15',top15:'bottom7',top16:'bottom15',
  dress4:'top15',shoes1:'socks0',acc3:'top5',acc4:'top5',acc9:'top5',acc15:'top5'
};

async function verifyItem(page,key,entry,served,baselineOnly){
  const stage=page.locator('#stage'), model=page.locator('#paper-doll');
  const record=verification.find(entry=>entry.key===key);
  if(!baselineOnly)assert(record.main.studio_master,'Missing studio product master');
  const name=catalog.products[key];
  const tile=id=>page.locator('#catalog .product[data-product-id="'+catalog.products[id].id+'"]');
  const ready=async(keys,angle=null)=>{
    const wanted=[...keys].sort().join(' ');
    await page.waitForFunction(({wanted,angle})=>{
      const data=document.querySelector('#stage').dataset;
      return !data.pendingAngle && (angle===null||+data.angle===angle) &&
        data.worn.split(' ').filter(Boolean).sort().join(' ')===wanted;
    },{wanted,angle});
  };
  const available=async()=>(await stage.getAttribute('data-available-angles')).split(' ').map(Number);
  const rotate=async(keys,target)=>{
    const angles=await available();
    assert(angles.includes(target),key+': unavailable angle '+target);
    let i=angles.indexOf(+(await stage.getAttribute('data-angle')));
    assert(i>=0);
    while(angles[i]!==target){
      i=(i+1)%angles.length;
      await page.click('#avatar-right');
      await ready(keys,angles[i]);
    }
  };
  const snapshots=new Map();
  const rendered=async angle=>{
    if(angle!==0){
      const data=await page.locator('#avatar-turntable').evaluate(canvas=>canvas.toDataURL('image/png'));
      return Buffer.from(data.split(',')[1],'base64');
    }
    const data=await model.evaluate(async el=>{
      const projected=el.querySelector('canvas:not([hidden])');
      if(projected)return projected.toDataURL('image/png');
      const img=[...el.querySelectorAll('img[src]')];
      await Promise.all(img.map(layer=>layer.decode()));
      const canvas=document.createElement('canvas');
      canvas.width=1024;
      canvas.height=1536;
      const paint=canvas.getContext('2d');
      for(const layer of img){
        paint.save();
        if(layer.dataset.slot==='shoe-ground')paint.globalCompositeOperation='destination-out';
        if(layer.style.clipPath){
          const points=[...layer.style.clipPath.matchAll(/([0-9.]+)%\s+([0-9.]+)%/g)];
          paint.beginPath();
          for(const [,x,y] of points)paint.lineTo(Number(x)*10.24,Number(y)*15.36);
          paint.closePath();
          paint.clip();
        }
        paint.drawImage(layer,0,0);
        paint.restore();
      }
      return canvas.toDataURL('image/png');
    });
    return Buffer.from(data.split(',')[1],'base64');
  };
  const screenshotOptions={animations:'disabled',
    style:'#avatar-drag-cue,#avatar-swipe-cue,#removal-notice{visibility:hidden!important}'};
  const capture=async(angle,bytes)=>angle!==0?bytes:model.screenshot(screenshotOptions);
  if(await page.locator('#clear-outfit').isEnabled())await page.click('#clear-outfit');
  await ready([]);
  const detail=page.locator('.wardrobe-piece').filter({has:page.locator('.product[data-product-id="'+name.id+'"]')}).locator('.wardrobe-detail');
  await detail.click();
  await page.waitForFunction(product=>document.querySelector('#itemTitle')?.textContent.includes(product),name.en);
  const photo=await page.locator('#product').evaluate(async img=>{
    await img.decode();
    return {url:img.currentSrc,size:[img.naturalWidth,img.naturalHeight]};
  });
  assert.deepEqual(photo.size,record.main.size);
  assert.equal(await page.locator('#detail a[href]').count(),0);
  const productSha256=await served.get(photo.url);
  assert.equal(productSha256,record.main.sha256);
  await page.locator('#detail .close').click();
  const companion=peers[key];
  const baseline=companion?[companion]:[];
  const worn=[...baseline,key];
  const tests=[];
  for(const size of ['medium','small','large']){
    await page.locator('#avatar-body-size label').filter({has:page.locator('input[value="'+size+'"]')}).click();
    await page.waitForFunction(size=>document.querySelector('#stage').dataset.bodySize===size,size);
    const targetAngles=[0,...atlas.reviewed[size][key]];
    for(const angle of targetAngles){
      await rotate([],angle);
      const before=await rendered(angle);
      await tile(key).click();await ready([key],angle);
      const on=await rendered(angle);
      assert(!on.equals(before),key+' '+size+' '+angle+' missing');
      await tile(key).click();await ready([],angle);
      const after=await rendered(angle);
      assert(before.equals(after),key+' '+size+' '+angle+' removal changed retained pixels');
      await tile(key).click();await ready([key],angle);
      const again=await rendered(angle);
      assert(on.equals(again),key+' '+size+' '+angle+' re-wear changed pixels');
      if(size==='medium'){
        await fs.writeFile(path.join(out,key+'-'+angle+'.png'),await capture(angle,on));
        await fs.writeFile(path.join(out,key+'-'+angle+'-native.png'),on);
        await stage.screenshot({...screenshotOptions,path:path.join(out,key+'-'+angle+'-game.png')});
      }
      await tile(key).click();await ready([],angle);
      tests.push({size,angle,rendered:true,removed:true,reworn:true});
    }
  }
  if(companion){
    await rotate([],0);
    await page.locator('#avatar-body-size label:has(input[value="medium"])').click();
    await page.waitForFunction(()=>document.querySelector('#stage').dataset.bodySize==='medium');
    await tile(companion).click();await ready(baseline,0);
    const companionOnly=await rendered(0);
    await tile(key).click();await ready(worn,0);
    for(const angle of [0,90,180,270]){
      if(!(await available()).includes(angle))continue;
      await rotate(worn,angle);
      await fs.writeFile(path.join(out,key+'-paired-'+angle+'.png'),await capture(angle,await rendered(angle)));
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({...screenshotOptions,path:path.join(out,key+'-paired-'+angle+'-game.png')});
    }
    await rotate(worn,0);
    await tile(key).click();await ready(baseline,0);
    assert(companionOnly.equals(await rendered(0)),key+': companion altered after removal');
    await tile(companion).click();await ready([],0);
  }
  const observed=await page.evaluate(()=>performance.getEntriesByType('resource').map(entry=>entry.name));
  const checked=[];
  const layerHashes={};
  for(const layer of record.layers){
    const url=observed.find(url=>new URL(url).pathname.endsWith('/'+path.basename(layer.file)));
    if(!url)continue;
    if(snapshots.has(url))continue;
    snapshots.set(url,true);
    const actual=await served.get(url);
    assert.equal(actual,layer.sha256);
    checked.push(layer.file);
    layerHashes[layer.file]=actual;
  }
  assert(checked.length>=new Set(tests.map(test=>test.angle)).size,key+': insufficient actual asset coverage');
  await fs.writeFile(path.join(out,key+'.json'),JSON.stringify({key,entry,product:photo,
    filesActuallyLoaded:checked,layerHashes,productSha256,tests,pairedWith:companion||null,
    unopened:atlas.angles.filter(angle=>!tests.some(test=>test.angle===angle))},null,2)+'\n');
  console.log(key+' PASS '+tests.length+' views, '+checked.length+' actual loaded layer hashes');
}

async function main(){
  const arguments_=process.argv.slice(2);
  const baselineOnly=arguments_.includes('--baseline');
  const keys=arguments_.filter(key=>key!=='--baseline');
  assert(keys.length);
  assert(!baselineOnly||process.env.CANDIDATE_CAPTURE_DIR,'Set a separate baseline capture directory');
  const files=new Set(verification.filter(row=>keys.includes(row.key))
    .flatMap(row=>[row.main,...row.layers].map(asset=>path.basename(asset.file))));
  await fs.mkdir(out,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:1410,height:1000},reducedMotion:'reduce'});
    const served=new Map();
    page.setDefaultTimeout(10000);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{
      const url=response.url();
      if(!url.startsWith(base+'/assets/'))return;
      if(response.status()>=400)errors.push(url);
      if(response.ok()&&files.has(path.basename(new URL(url).pathname))){
        served.set(url,response.body().then(digest,()=>null));
      }
    });
    const entry=base+'/?activity_id='+settings.activity_id;
    await page.addInitScript(id=>localStorage.setItem('style-slot.ai-photo.v1.guide.US.'+id+'.v1.5step-v3','seen'),settings.activity_id);
    await page.goto(entry);
    await page.locator('#characters [data-character="0"]').click();
    await page.click('#confirm-character');
    await page.click('#wardrobe-tab');
    for(const key of keys)await verifyItem(page,key,entry,served,baselineOnly);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
