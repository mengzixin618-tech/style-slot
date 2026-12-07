const {inspectTags,viewOutfitCard} = require('./inspect-tags.cjs');
// Run against frontend/serve.py --demo. STYLE_SLOT_RECORD_DIR saves screenshots and a direct browser recording.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalog = require('../assets/ai-wardrobe/catalog.json');

const base = process.env.STYLE_SLOT_DEMO_URL || 'http://127.0.0.1:5174';
const output = process.env.STYLE_SLOT_RECORD_DIR;
const key = 'style-slot.ai-photo.v1.journal';
const favorites = 'style-slot.ai-photo.v1.saved';
const history = page => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '{}'), key);
const kit = [
  ['look01', 'shoes0'], ['look05', 'top9'], ['look09', 'acc4'],
  ['look13', 'socks0'], ['look25', 'top6'], ['look29', 'socks7'],
];

async function screenshot(locator, filename) {
  if (output) await locator.screenshot({path:path.join(output, filename)});
}

async function selectRole(page) {
  await page.addInitScript(()=>{
    const key='style-slot.store-demo.US';
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({versions:[{version:1,title:'Test',dailyLimit:20,stock:30,probability:20}]}));
  });
  await page.goto(base+'/ai-fitting.html?practice=1&market=US&lang=zh');
  await page.locator('#characters [data-character="0"]').click();
  await page.locator('#confirm-character').click();
  await page.locator('#pack-right:enabled').waitFor();
}

async function verifyRole(page) {
  assert.equal(await page.locator('#stage').getAttribute('data-character-id'), '0');
}

async function pressAt(page, selector, distance, slow=false) {
  const bounds = await page.locator(selector).boundingBox();
  const x = bounds.x+bounds.width/2, y = bounds.y+bounds.height/2;
  await page.mouse.move(x,y);await page.mouse.down();
  if (slow) {
    for(let step=1;step<=10;step++){
      await page.mouse.move(x+distance*step/10,y);
      await page.waitForTimeout(27);
    }
    await page.waitForTimeout(110);
  } else await page.mouse.move(x+distance,y,{steps:12});
  await page.mouse.up();
}

async function verifyFaces(browser) {
  const context=await browser.newContext({viewport:{width:1380,height:900},reducedMotion:'reduce'});
  try {
    const page=await context.newPage();
    await selectRole(page);
    const view=page.locator('#pack-view');
    await view.press('Home');
    await screenshot(view,'shopping-bag-front.png');
    await pressAt(page,'#pack-rotation',34);
    assert(Math.abs(Number(await view.getAttribute('data-yaw'))-45)<=1);
    await screenshot(view,'shopping-bag-45deg.png');
    await view.press('Home');await view.press('ArrowRight');
    assert.equal(await view.getAttribute('data-yaw'), '90');
    await screenshot(view,'shopping-bag-90deg.png');
    await view.press('ArrowRight');
    assert.equal(await view.getAttribute('data-face'), 'back');
    assert.equal((await page.locator('#bag-contents').textContent()).trim(),'SHARE YOUR ATTITUDE');
    assert.deepEqual(await history(page),{});
    await verifyRole(page);
  } finally {await context.close();}
}

async function recordOpening(browser) {
  const viewport={width:1260,height:850};
  const context=await browser.newContext({
    viewport,
    ...(output?{recordVideo:{dir:output,size:viewport}}:{}),
  });
  try {
    const page=await context.newPage();
    await selectRole(page);
    await page.evaluate(()=>{
      const marker=document.createElement('div');
      marker.setAttribute('aria-hidden','true');
      Object.assign(marker.style,{
        position:'fixed',left:'0',top:'0',width:'19px',height:'19px',borderRadius:'50%',
        border:'2px solid white',boxShadow:'0 0 0 1px #171717,0 2px 9px #0006',
        background:'#17171745',zIndex:'10',pointerEvents:'none',translate:'-50% -50%',display:'none',
      });
      document.body.append(marker);
      for(const type of ['pointermove','pointerdown','pointerup']){
        document.addEventListener(type,event=>{
          marker.style.display='block';
          marker.style.left=event.clientX+'px';marker.style.top=event.clientY+'px';
          if(type!=='pointermove')marker.style.background=type==='pointerdown'?'#181818cc':'#17171745';
        },true);
      }
    });
    const view=page.locator('#pack-view');
    await view.press('Home');await page.waitForTimeout(290);
    await pressAt(page,'#pack-rotation',90/1.35,true);
    await page.waitForFunction(()=>Math.abs(Number(document.querySelector('#pack-view').dataset.yaw)-90)<=2);
    await page.waitForTimeout(500);
    await page.locator('#pack-left').click();
    await page.waitForFunction(()=>document.querySelector('#pack-view').dataset.yaw==='0');
    await page.waitForTimeout(260);
    const grip=page.locator('#ribbon-grip');
    async function pull(fraction,steps){
      const bounds=await grip.boundingBox();
      const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
      assert(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id==='ribbon-grip',[x,y]));
      await page.mouse.move(x,y);
      await page.mouse.down();
      const threshold=Number(await view.getAttribute('data-ribbon-threshold'));
      assert(threshold>=23);
      for(let step=1;step<=steps;step++){
        await page.mouse.move(x+threshold*fraction*step/steps,y-7*fraction*step/steps);
        await page.waitForTimeout(36);
      }
      const tip=await grip.boundingBox();
      const eased=fraction<1?fraction+.32*fraction*(1-fraction):fraction;
      assert(Math.abs(tip.x+tip.width/2-(x+threshold*eased))<13);
      const progress=Number(await view.getAttribute('data-ribbon'));
      assert(Math.abs(progress-eased)<.04);
      const opening=Number(await view.getAttribute('data-opening'));
      assert.equal(opening,0);
      assert.deepEqual(await history(page),{});
      await page.waitForTimeout(200);
      await page.mouse.up();
    }
    await pull(.52,18);
    await page.waitForFunction(()=>document.querySelector('#pack-view').dataset.ribbonMode==='tied');
    assert.equal(await view.getAttribute('data-ribbon'),'0.000');
    assert.deepEqual(await history(page),{});
    await page.waitForTimeout(450);
    await pull(1.07,24);
    await page.waitForFunction(()=>document.querySelector('#pack-view').dataset.state==='inspect');
    const saved=await history(page);
    const first=saved.entries[0];
    assert.equal(first.characterId,0);
    assert(first.newProductIds.length>=4);
    assert.equal(await page.locator('.tag-stamp').count(),first.newProductIds.length);
    await page.waitForFunction(()=>{
      const stamps=[...document.querySelectorAll('.tag-stamp')];
      return stamps.length>=4&&stamps.every(stamp=>getComputedStyle(stamp).visibility==='visible');
    },{},{timeout:2300});
    await inspectTags(page);
    await page.waitForFunction(()=>!document.querySelector('#trophy-toast').hidden);
    assert.match(await page.locator('#trophy-announcements').innerText(),/第一套造型.*完成首次开包/s);
    await viewOutfitCard(page);
    await verifyRole(page);
    await page.waitForFunction(id=>document.querySelector('#roast-photo').dataset.lookId===id,first.lookId);
    assert.equal(await page.locator('#roast-collected').textContent(),'查看本次收录 · '+first.newProductIds.length);
    await page.waitForTimeout(950);
    await page.locator('#roast-collected').click();
    assert.deepEqual(await page.locator('#dex-items [data-product-id]').evaluateAll(items=>items.map(item=>item.dataset.productId)),
      first.newProductIds);
    if(output){
      const video=page.video();
      await page.close();
      await video.saveAs(path.join(output,'shopping-bag-ribbon.webm'));
      await video.delete();
    }
  } finally {await context.close();}
}

async function collect(page, round) {
  const [lookId]=round;
  const candidates=catalog.looks.filter(look=>look.model===0);
  const roll=(candidates.findIndex(look=>look.id===lookId)+.5)/candidates.length;
  await page.evaluate(value=>{Math.random=()=>value;},roll);
  await page.locator('#shuffle').click();
  await inspectTags(page);
  await page.locator('#roast-dialog').waitFor();
  await verifyRole(page);
  assert.equal(await page.locator('#stage').getAttribute('data-look-id'),lookId);
  await page.waitForFunction(id=>document.querySelector('#roast-photo').dataset.lookId===id,lookId);
}

async function checkReload(page, amount, unlocked) {
  await page.reload();
  await page.locator('#pack-right:enabled').waitFor();
  await verifyRole(page);
  assert.equal(await page.locator('#dex-nav-progress').textContent(),amount+'/'+Object.keys(catalog.products).length);
  await page.locator('#trophy-btn').click();
  assert.equal(await page.locator('#trophy-list [data-unlocked=true]').count(),unlocked);
  await page.locator('#trophy-dialog .close').click();
}

async function cabinet(browser) {
  const context=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try{
    const page=await context.newPage();
    await selectRole(page);
    assert(await page.locator('#trophy-btn').isVisible());
    assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    await page.locator('#trophy-btn').tap();
    assert.deepEqual(await page.locator('.trophy-progress b').allTextContents(),['0/1','0/3','0/10']);
    await page.locator('#trophy-dialog .close').click();
    for(const round of kit.slice(0,2)){
      await collect(page,round);await page.locator('#roast-dialog .close').click();
    }
    await checkReload(page,10,2);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.locator('#trophy-btn').tap();
    assert.deepEqual(await page.locator('.trophy-progress b').allTextContents(),['1/1','2/3','10/10']);
    await screenshot(page,'trophy-cabinet-mobile.png');
  }finally{await context.close();}
}

async function collection(browser) {
  const context=await browser.newContext({viewport:{width:1400,height:950},reducedMotion:'reduce'});
  try{
    const page=await context.newPage();
    await selectRole(page);
    for(const round of kit){
      await collect(page,round);await page.locator('#roast-dialog .close').click();
    }
    const before=await history(page);
    assert.equal(before.collected.length,22);
    assert.equal(new Set(before.collected).size,22);
    await page.locator('#dexBtn').click();
    assert.equal(await page.locator('#dex-items .dex-tile').count(),Object.keys(catalog.products).length);
    assert.equal(await page.locator('#dex-items [data-collected=true]').count(),22);
    assert.equal(await page.locator('#dex-items [data-collected=false] .dex-silhouette').count(),Object.keys(catalog.products).length-22);
    await page.locator('#dex-items [data-collected=true] img').first().waitFor();
    await screenshot(page.locator('#dex-dialog'),'outfit-collection-22-of-44.png');
    for(const [index, slot] of ['top','bottom','dress','shoes','socks','acc'].entries()){
      await page.locator('#dex-filters button').nth(index+1).click();
      assert.equal(await page.locator('#dex-items .dex-tile').count(),Object.values(catalog.products).filter(item=>item.slot===slot).length);
    }
    await page.locator('#dex-filters button').first().click();
    await page.locator('#dex-items [data-collected=true]').first().click();
    await page.locator('#detail #product').waitFor();
    assert(await page.locator('#source').getAttribute('href').then(href=>href.includes('shein.com/')));
    await page.locator('#detail .close').click();
    await page.locator('#dex-dialog .close').click();
    await collect(page,kit[0]);
    assert.equal(await page.locator('#roast-duplicates').textContent(),'已全部收录');
    assert.equal(await page.locator('#roast-collected').isVisible(),false);
    assert.equal(await page.locator('#trophy-toast').isVisible(),false);
    let state=await history(page);
    assert.deepEqual(state.collected,before.collected);
    assert.deepEqual(state.entries[0].newProductIds,[]);
    await page.locator('#roast-dialog .close').click();
    await checkReload(page,22,3);

    await page.evaluate(({state,key,favorites})=>{
      state.entries.forEach(entry=>delete entry.newProductIds);
      state.badges=['first','shoes'];
      localStorage.setItem(key,JSON.stringify(state));
      localStorage.setItem(favorites,JSON.stringify({look09:4}));
    },{state,key,favorites});
    await checkReload(page,22,3);
    assert.equal(await page.locator('#trophy-toast').isVisible(),false);
    await page.locator('#albumBtn').click();
    assert.equal(await page.locator('#savedList [data-look-id=look09]').count(),1);
    await page.locator('#album .close').click();
    await page.click('#albumBtn');
    await page.locator('#historyBtn').click();
    await page.locator('#history-list [data-look-id=look05]').click();
    assert.match(await page.locator('#roast-collected').textContent(),/查看本次收录/);
    assert.equal((await history(page)).collected.length,22);
  }finally{await context.close();}
}

async function main(){
  if(output)await fs.mkdir(output,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE||undefined});
  try{
    await verifyFaces(browser);
    await recordOpening(browser);
    console.log('PASS shopping bag 0°/45°/90°, readable back, half-pull return, full untie, tags, first trophy and same-character card');
    await cabinet(browser);
    console.log('PASS 375px mobile cabinet, 0/1 · 0/3 · 0/10 to 1/1 · 2/3 · 10/10, refresh retained');
    await collection(browser);
    console.log('PASS all catalog slots, six filters, 22 real finds, detail, repeat dedupe, legacy cabinet/history/favorites');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
