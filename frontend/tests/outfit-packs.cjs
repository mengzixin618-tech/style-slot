const {inspectTags,viewOutfitCard} = require('./inspect-tags.cjs');
// Run against frontend/serve.py --demo. Pass STYLE_SLOT_RECORD_DIR to record the desktop opening.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalog = require('../assets/ai-wardrobe/catalog.json');

const base = process.env.STYLE_SLOT_DEMO_URL || 'http://127.0.0.1:5174';
const scope = 'style-slot.ai-photo.v1.';
const journal = page => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '{"entries":[]}'), scope + 'journal');
const packFace = page => page.locator('#pack-view').getAttribute('data-face');

async function choose(page, id) {
  await page.locator('#characters [data-character="' + id + '"]').click();
  await page.locator('#confirm-character').click();
  assert.equal(await page.locator('#stage').getAttribute('data-character-id'), String(id));
}

async function waitForFace(page, expected) {
  await page.waitForFunction(face => document.querySelector('#pack-view').dataset.face === face, expected, { timeout: 1800 })
    .catch(async error => {
      const yaw = await page.locator('#pack-view').getAttribute('data-yaw');
      throw new Error('Expected ' + expected + ', got ' + await packFace(page) + ' at ' + yaw, { cause:error });
    });
  await page.waitForTimeout(240);
  const viewport=page.locator('#pack-view');
  assert.equal(await viewport.locator('canvas').count(),1);
  assert.equal(await viewport.locator('img').count(),0);
  assert(await viewport.locator('#pack-rotation').evaluate(canvas=>canvas.width>0 && canvas.height>0));
}

async function mouseSwipe(page, locator, distance) {
  const target = await locator.boundingBox();
  const y = target.y + target.height / 2;
  const x = target.x + target.width / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  if(typeof distance==='function')distance=await distance();
  await page.mouse.move(x + distance, y, { steps: 16 });
  await page.waitForTimeout(90);
  await page.mouse.up();
}

async function touchSwipe(page, client, selector, distance, vertical = 0) {
  const element = page.locator(selector);
  await element.scrollIntoViewIfNeeded();
  const target = await element.boundingBox();
  const y = Math.round(target.y + target.height / 2);
  const x = Math.round(target.x + target.width / 2);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  if(typeof distance==='function')distance=await distance();
  for (let i = 1; (distance || vertical) && i <= 12; i++) {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: Math.round(x + distance * i / 12), y: Math.round(y + vertical * i / 12) }],
    });
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function checkCard(page, model, heldId) {
  await inspectTags(page);
  await page.locator('#roast-dialog').waitFor();
  const stage = page.locator('#stage');
  const id = await stage.getAttribute('data-look-id');
  const look = catalog.looks.find(value => value.id === id);
  assert.equal(look.model, model);
  assert.equal(await stage.getAttribute('data-character-id'), String(model));
  await page.waitForFunction(id=>document.querySelector('#roast-photo').dataset.lookId===id,look.id);
  await page.waitForFunction(() => document.querySelector('#roast-photo').naturalWidth > 0);
  const expectedIds = look.items.map(key => catalog.products[key].id);
  assert.deepEqual(await page.locator('#roast-items li').evaluateAll(items => items.map(item => item.dataset.productId)), expectedIds);
  if (heldId) assert(expectedIds.includes(heldId));
  const roast = await page.locator('#roast-line').textContent();
  const tip = await page.locator('#roast-tip').textContent();
  assert(look.items.filter(key => roast.includes(catalog.products[key].name) && tip.includes(catalog.products[key].name)).length >= 2);
  const entry = (await journal(page)).entries[0];
  assert.equal(entry.lookId, look.id);
  assert.equal(entry.characterId, model);
  assert.equal(entry.copy.roast, roast);
  assert.equal(entry.copy.tip, tip);
  return look;
}

async function checkPng(page) {
  const downloaded = page.waitForEvent('download');
  await page.locator('#roast-export').click();
  const download = await downloaded;
  const raw = await fs.readFile(await download.path());
  assert(raw.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
  assert(raw.readUInt32BE(16) === 780 && raw.readUInt32BE(20) > 1000);
}

async function closeCard(page) {
  await page.locator('#roast-dialog .close').click();
}

async function checkCollection(page, badges) {
  const state = await journal(page);
  await page.locator('#dexBtn').click();
  assert.equal(await page.locator('#dex-items [data-collected=true]').count(), new Set(state.collected).size);
  assert.equal(await page.locator('#dex-items .dex-tile').count(), Object.keys(catalog.products).length);
  await page.locator('#dex-dialog .close').click();
  await page.locator('#trophy-btn').click();
  assert.equal(await page.locator('#trophy-list [data-unlocked=true]').count(), badges);
  await page.locator('#trophy-dialog .close').click();
}

async function desktop(browser) {
  const recordDir = process.env.STYLE_SLOT_RECORD_DIR;
  const context = await browser.newContext({
    viewport: { width: 1200, height: 815 },
    ...(recordDir ? { recordVideo: { dir: recordDir, size: { width: 1200, height: 815 } } } : {}),
  });
  const page = await context.newPage();
  try {
    await page.goto(base + '/ai-fitting.html?practice=1&market=US&lang=zh');
    await choose(page, 0);
    await page.waitForFunction(() => document.querySelector('#chance').textContent.includes('2'));
    await waitForFace(page, 'front');
    await page.locator('#pack-right').click();
    await waitForFace(page, 'edge');
    await page.locator('#pack-right').click();
    await waitForFace(page, 'back');
    assert.equal((await page.locator('#bag-contents').textContent()).trim(), 'SHARE YOUR ATTITUDE');
    await page.waitForTimeout(420);
    await page.locator('#pack-view').press('Home');
    await waitForFace(page, 'front');
    await mouseSwipe(page,page.locator('#ribbon-grip'),async()=>
      1.08*Number(await page.locator('#pack-view').getAttribute('data-ribbon-threshold')));
    const first = await checkCard(page, 0);
    await page.waitForTimeout(850);
    if (recordDir) {
      const video = page.video();
      await page.close();
      await video.saveAs(path.join(recordDir, 'style-slot-ribbon-demo.webm'));
      await video.delete();
      return first;
    }
  } finally {
    await context.close();
  }
}

async function gestures(browser, mobile) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 375, height: 812 } : { width: 1200, height: 815 },
    ...(mobile ? { hasTouch: true, isMobile: true } : {}),
  });
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(base + '/ai-fitting.html?practice=1&market=US&lang=zh');
    await choose(page, 0);
    await page.waitForFunction(() => document.querySelector('#chance').textContent.includes('2'));
    const selectedPhoto = await page.locator('#stage').getAttribute('data-look-id');
    await page.waitForFunction(() => document.querySelector('#shuffle').getBoundingClientRect().bottom <= innerHeight);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await waitForFace(page, 'front');
    const input = mobile ? await context.newCDPSession(page) : null;
    if (mobile) {
      await touchSwipe(page, input, '#pack-rotation', 52);
      await page.waitForTimeout(300);
      assert(Number(await page.locator('#pack-view').getAttribute('data-yaw')) > 55);
      await page.locator('#pack-view').press('Home');
      await waitForFace(page, 'front');
      await touchSwipe(page, input, '#pack-rotation', 0, -115);
      await page.waitForFunction(() => window.scrollY > 20);
      assert.equal(await page.locator('#pack-view').getAttribute('data-yaw'), '0');
      await page.evaluate(()=>new Promise(resolve=>{
        let prior=scrollY,stable=0;
        function wait(){
          stable=scrollY===prior?stable+1:0;prior=scrollY;
          if(stable>=8)resolve();
          else requestAnimationFrame(wait);
        }
        requestAnimationFrame(wait);
      }));
      await page.evaluate(() => window.scrollTo(0, 0));
      await touchSwipe(page, input, '#pack-right', 0);
      await waitForFace(page, 'edge');
      await touchSwipe(page, input, '#pack-right', 0);
      await waitForFace(page, 'back');
    } else {
      await page.locator('#pack-view').press('ArrowRight');
      await waitForFace(page, 'edge');
      await page.locator('#pack-view').press('ArrowRight');
      await waitForFace(page, 'back');
    }
    await page.waitForTimeout(300);
    assert.equal((await journal(page)).entries.length, 0);
    assert.equal(await packFace(page), 'back');
    if (mobile) {
      for (let i = 0; i < 3; i++) {
        for (const face of ['edge', 'front', 'edge', 'back']) {
          await touchSwipe(page, input, '#pack-right', 0);
          await waitForFace(page, face);
        }
      }
    } else {
      for (let i = 0; i < 3; i++) {
        await mouseSwipe(page, page.locator('#pack-rotation'), 360 / 1.35);
        await page.waitForTimeout(290);
      }
      const yaw = Number(await page.locator('#pack-view').getAttribute('data-yaw'));
      assert(yaw > 1090, String(yaw));
    }
    assert.equal((await journal(page)).entries.length, 0);
    assert.equal(await page.locator('#stage').getAttribute('data-look-id'), selectedPhoto);
    assert.match(await page.locator('#chance').textContent(), /2/);
    await page.locator('#pack-view').press('Home');
    await waitForFace(page, 'front');
    const grip=page.locator('#ribbon-grip');
    const threshold=async(fraction)=> {
      const value=Number(await page.locator('#pack-view').getAttribute('data-ribbon-threshold'));
      assert(value>=23);
      return value*fraction;
    };
    if(mobile){
      const hitBox=await grip.boundingBox();
      assert(hitBox.width>=44&&hitBox.height>=44);
      await touchSwipe(page,input,'#ribbon-grip',()=>threshold(.54));
    }else await mouseSwipe(page,grip,()=>threshold(.54));
    await page.waitForFunction(()=>document.querySelector('#pack-view').dataset.ribbonMode==='tied');
    assert.equal((await journal(page)).entries.length,0);
    assert.equal(await page.locator('#pack-view').getAttribute('data-ribbon'),'0.000');
    if(mobile)await touchSwipe(page,input,'#ribbon-grip',()=>threshold(1.13));
    else{
      await page.locator('#pack-view').press('ArrowRight');
      await page.locator('#pack-view').press('ArrowRight');
      await page.locator('#shuffle').press('Enter');
      await page.evaluate(()=>document.querySelector('#shuffle').click());
    }
    await page.locator('#skip-pack').waitFor();
    await page.locator('#skip-pack').click();
    await checkCard(page, 0);
    assert.equal((await journal(page)).entries.length, 1);
    assert.match(await page.locator('#chance').textContent(), /1/);
    await checkPng(page);
    await closeCard(page);
    await checkCollection(page, 1);
    await page.reload();
    await page.locator('#shuffle:enabled').waitFor();
    assert.equal(await page.locator('#stage').getAttribute('data-character-id'), '0');
    assert.equal(await page.locator('#character-picker').isVisible(), false);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function runTwenty(browser) {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  try {
    await page.addInitScript(()=>{
      const key='style-slot.store-demo.US';
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({versions:[{version:1,title:'Test',dailyLimit:25,stock:30,probability:20}]}));
    });
    await page.addInitScript(key => localStorage.setItem(key, '{"look02":4}'), scope + 'saved');
    await page.goto(base + '/ai-fitting.html?practice=1&market=US&lang=zh');
    await choose(page, 0);
    await page.locator('#pack-right:enabled').waitFor();
    await page.locator('#pack-view').press('ArrowRight');
    assert.equal(await page.locator('#pack-view').getAttribute('data-yaw'), '90');
    await page.locator('#albumBtn').click();
    await page.locator('#savedList [data-look-id=look02]').click();
    assert.equal(await page.locator('#stage').getAttribute('data-character-id'), '1');
    const items=require('../../public/assets/items.json').items;
    const savedLook=catalog.looks.find(look=>look.id==='look02');
    const savedLayers=savedLook.items.flatMap(key=>[items[key].src,items[key].backSrc,items[key].groundSrc].filter(Boolean));
    const doll=page.locator('#paper-doll');
    const visibleLayers=await doll.locator('[data-slot][src]').evaluateAll(async layers=>{
      await Promise.all(layers.map(layer=>layer.decode()));
      return layers.map(layer=>layer.getAttribute('src')).sort();
    });
    assert.deepEqual(visibleLayers,savedLayers.sort());
    await page.locator('#back-to-character').click();
    assert.equal(await page.locator('#stage').getAttribute('data-character-id'), '0');
    let shoes = new Set();
    for (let n = 0; n < 20; n++) {
      await page.locator('#shuffle').click();
      const look = await checkCard(page, 0);
      shoes.add(look.items.find(key => catalog.products[key].slot === 'shoes'));
      await closeCard(page);
    }
    assert.equal((await journal(page)).entries.length, 20);
    assert(shoes.size >= 3);
    await checkCollection(page, 3);
    await page.click('#wardrobe-tab');
    for(const key of ['dress4','dress11']){
      const tile=page.locator('#catalog [data-product-id="' + catalog.products[key].id + '"]');
      if(await tile.getAttribute('aria-pressed')==='true')await tile.click();
      await tile.click();
      const dress=doll.locator('[data-slot="top"][src="'+items[key].src+'"]');
      await dress.waitFor({state:'visible'});
      await dress.evaluate(layer=>layer.decode());
      assert.equal(await doll.locator('[data-slot="bottom"][src]').count(),0);
      assert.equal((await journal(page)).entries.length,20);
    }
    await page.locator('#change-character').click();
    await page.selectOption('#tone', 'deep');
    assert.equal(await page.locator('#characters button').count(), 1);
    await choose(page, 1);
    await page.click('#albumBtn');
    await page.locator('#historyBtn').click();
    await page.locator('#history-list button').first().click();
    assert.equal(await page.locator('#stage').getAttribute('data-character-id'), '0');
    assert.equal(await page.evaluate(key => localStorage.getItem(key), scope + 'character'), '1');
    await closeCard(page);
    await page.reload();
    await page.locator('#shuffle:enabled').waitFor();
    assert.equal(await page.locator('#stage').getAttribute('data-character-id'), '1');
  } finally {
    await context.close();
  }
}

async function emptyAccessoryFinale(browser) {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  try {
    // Pick the last reel first, which is the empty accessory reel in this fixture.
    await page.addInitScript(() => { Math.random = () => .999; });
    await page.route('**/catalog.json', async route => {
      const response = await route.fetch();
      const fixture = await response.json();
      for (const look of fixture.looks.filter(item => item.model === 0)) {
        look.items = look.items.filter(key => !['socks', 'acc'].includes(fixture.products[key].slot));
      }
      await route.fulfill({ response, json: fixture });
    });
    await page.goto(base + '/ai-fitting.html?practice=1&market=US&lang=zh');
    await choose(page, 0);
    const next = page.locator('#reveal-tags');
    const tags = page.locator('.pack-tag');
    for (const manual of [true, false]) {
      await page.locator('#shuffle').click();
      await next.waitFor();
      assert.equal(await tags.nth(3).getAttribute('data-has-product'), 'false');
      if (manual) {
        await tags.nth(3).press('Enter');
        assert.equal(await page.locator('.pack-tag[data-hero=true]').count(), 1);
        assert.equal(await tags.nth(3).getAttribute('data-hero'), 'true');
        assert.equal(await tags.first().getAttribute('data-hero'), null);
        for (const index of [1, 2, 0]) await tags.nth(index).press('Enter');
      } else {
        await next.click();
      }
      await page.locator('#roast-dialog[open]').waitFor();
      await closeCard(page);
    }
  } finally {
    await context.close();
  }
}

async function mayaFittingAcrossRounds(browser) {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  try {
    await page.route('**/ai-wardrobe/catalog.json', route => route.fulfill({json:{...catalog,
      looks:catalog.looks.filter(look=>look.model!==1||['look06','look26'].includes(look.id)),
    }}));
    await page.addInitScript(()=>{
      const plays=[1,2].map(i=>({request_id:'used-'+i,play_id:'used-'+i,created_at:new Date().toISOString()}));
      localStorage.setItem('style-slot.store-demo.US',JSON.stringify({plays}));
    });
    await page.goto(base+'/ai-fitting.html?practice=1&market=US&lang=zh');
    await choose(page,1);
    await page.evaluate(()=>{Math.random=()=>0;});
    const items=require('../../public/assets/items.json').items;
    const worn=page.locator('#paper-doll [data-slot][src]');
    async function assertLayers(keys){
      const expected=keys.flatMap(key=>[items[key].src,items[key].backSrc,items[key].groundSrc].filter(Boolean)).sort();
      const actual=await worn.evaluateAll(async layers=>{
        await Promise.all(layers.map(layer=>layer.decode()));
        return layers.map(layer=>layer.getAttribute('src')).sort();
      });
      assert.deepEqual(actual,expected);
    }
    async function openPack(previousItems){
      await page.locator('#shuffle').click();
      await page.locator('#reveal-tags').waitFor();
      await assertLayers(previousItems);
    }
    await openPack([]);
    await page.locator('#reveal-tags').click();
    await viewOutfitCard(page);
    const first=catalog.looks.find(look=>look.id==='look06');
    await assertLayers(first.items);
    await closeCard(page);
    await page.evaluate(()=>{
      const stage=document.querySelector('#stage');
      window.fittingChanges=[];
      window.fittingFlights=[];
      new MutationObserver(changes=>{
        for(const change of changes){
          if(change.target===stage&&change.type==='attributes'){
            window.fittingChanges.push({
              look:stage.dataset.lookId,
              facesUp:document.querySelectorAll('.pack-tag[data-face-up=true]').length,
            });
          }
          for(const node of change.addedNodes){
            if(node instanceof Element && (node.matches('.fitting-flight')||node.querySelector('.fitting-flight'))){
              window.fittingFlights.push(true);
            }
          }
        }
      }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-look-id']});
    });
    await openPack(first.items);
    const cards=page.locator('#pack-tags .pack-tag');
    for(const [index,key] of ['top5','bottom11','shoes13'].entries()){
      assert.equal(await cards.nth(index).locator('[data-product-key]').getAttribute('data-product-key'),key);
      await cards.nth(index).click();
      assert.equal(await cards.nth(index).getAttribute('data-face-up'),'true');
      await assertLayers(first.items);
      assert(await page.locator('#roast-dialog').isHidden());
    }
    await cards.nth(3).click();
    await viewOutfitCard(page);
    await page.waitForFunction(()=>document.querySelector('#roast-photo').dataset.lookId==='look26');
    const last=catalog.looks.find(look=>look.id==='look26');
    await assertLayers(last.items);
    assert.deepEqual(await page.evaluate(()=>window.fittingChanges),[{look:last.id,facesUp:4}]);
    assert.deepEqual(await page.evaluate(()=>window.fittingFlights),[]);
    assert.deepEqual((await journal(page)).entries.map(card=>card.lookId),['look26','look06']);
  }finally{await context.close();}
}

async function practiceQuota(browser, market, staleQuota=false) {
  const context=await browser.newContext({reducedMotion:'reduce',viewport:{width:1280,height:880}});
  const page=await context.newPage();
  const key='style-slot.store-demo.'+market;
  try{
    await page.addInitScript(({key,staleQuota})=>{
      if(localStorage.getItem(key))return;
      const plays=Array.from({length:staleQuota?1:2},(_,i)=>({
        request_id:'used-'+i,play_id:'used-'+i,created_at:new Date().toISOString(),prize_id:i===0?'DEMO':null,
      }));
      localStorage.setItem(key,JSON.stringify({plays}));
    },{key,staleQuota});
    await page.goto(base+'/ai-fitting.html?practice=1&view=photo&lang=zh&market='+market);
    await choose(page,0);
    const chance=page.locator('#chance');
    await chance.filter({hasText:staleQuota?'抽奖剩余次数 1':'可无限开袋试穿'}).waitFor();
    if(staleQuota){
      // The last reward draw completes in another tab just before the player opens the ribbon.
      await page.evaluate(key=>{
        const data=JSON.parse(localStorage.getItem(key));
        data.plays.push({request_id:'other',play_id:'other',created_at:new Date().toISOString()});
        localStorage.setItem(key,JSON.stringify(data));
      },key);
    }else assert(await page.locator('#draw').isDisabled());
    const ledger=()=>page.evaluate(key=>localStorage.getItem(key),key);
    const before=await ledger();
    for(let round=1;round<=(staleQuota?1:2);round++){
      if(round===1){
        const grip=page.locator('#ribbon-grip');
        await grip.scrollIntoViewIfNeeded();
        await mouseSwipe(page,grip,async()=>Number(await page.locator('#pack-view').getAttribute('data-ribbon-threshold'))*1.3);
      }else{
        await page.reload();
        await page.getByRole('button',{name:'免费试抽 · 不限次数'}).click();
      }
      await page.locator('#reveal-tags').click();
      await page.locator('#roast-dialog[open]').waitFor();
      assert.match(await page.locator('#roast-note').innerText(),/自由试穿/);
      const {entries}=await journal(page);
      assert.equal(entries.length,round);
      assert.equal(entries[0].practiceOnly,true);
      assert(!entries[0].play);
      assert.equal(await ledger(),before);
      assert.match(await chance.innerText(),/抽奖剩余次数 0/);
      await closeCard(page);
      await page.locator('#shuffle:enabled').waitFor();
      assert(await page.locator('#draw').isDisabled());
    }
    // A published link always keeps its own limit, even when someone appends practice=1.
    if(!staleQuota){
      const fixture=await page.evaluate(async market=>{
        const {createPreviewService}=await import('/store-demo.js');
        return createPreviewService(market)('/api/game/state');
      },market);
      fixture.activity_id=fixture.config.activity_id='quota-check';
      await page.route('**/api/game/state?**',route=>route.fulfill({json:fixture}));
      await page.goto(base+'/ai-fitting.html?activity_id=quota-check&practice=1&view=photo&lang=zh');
      await chance.filter({hasText:'0'}).waitFor();
      assert(await page.locator('#shuffle').isDisabled());
      assert(await page.locator('#draw').isDisabled());
    }
  }finally{await context.close();}
}

async function keyboardHandoff(browser){
  for(const [width,height,lang='en',market='US'] of [[1440,900],[390,844],[320,568],[667,375],[320,568,'ar','AE']]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:width<800,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
    try{
      await page.goto(base+'/ai-fitting.html?practice=1&lang='+lang+'&market='+market);
      await choose(page,0);
      assert.equal(await page.locator('html').getAttribute('dir'),lang==='ar'?'rtl':'ltr');
      await page.locator('#shuffle').press('Enter');
      await page.locator('#reveal-tags').waitFor();
      const state=await page.evaluate(()=>{
        const tags=[...document.querySelectorAll('.pack-tag')];
        const button=document.querySelector('#reveal-tags').getBoundingClientRect();
        const stickyBottom=document.querySelector('.mode-bar').getBoundingClientRect().bottom;
        return {
          focus:document.activeElement===tags[0],
          hits:tags.map(tag=>{
            const {x,y,width,height}=tag.getBoundingClientRect();
            return document.elementFromPoint(x+width/2,y+height/2)?.closest('.pack-tag')===tag;
          }),
          buttonVisible:button.top>=stickyBottom&&button.bottom<=innerHeight,
          overflow:document.documentElement.scrollWidth>innerWidth,
          compact:innerWidth>860||document.querySelector('header').offsetHeight+
            document.querySelector('.mode-bar').offsetHeight<=125,
        };
      });
      assert.deepEqual(state,{focus:true,hits:[true,true,true,true],buttonVisible:true,overflow:false,compact:true},width+'×'+height);
      await page.locator('#reveal-tags').click();
      await page.locator('#prize-dialog[open],#roast-dialog[open]').waitFor();
      if(await page.locator('#prize-dialog[open]').count())await page.locator('#prize-continue').click();
      await page.locator('#roast-dialog[open]').waitFor();
      await page.keyboard.press('Escape');
      await page.waitForFunction(()=>document.activeElement.id==='shuffle');
      await page.locator('#wardrobe-tab').click();
      await page.locator('#catalog .product[aria-pressed=true]').first().click();
      const removal=await page.evaluate(()=>{
        const notice=document.querySelector('#removal-notice');
        const live=document.querySelector('#outfit-status');
        return {
          fixed:getComputedStyle(notice).position==='fixed',
          bottom:Math.round(innerHeight-notice.getBoundingClientRect().bottom),
          desktopInset:innerWidth<861||Math.round(notice.getBoundingClientRect().left)===20,
          rotationBelowStage:document.querySelector('#avatar-controls').getBoundingClientRect().top>=
            document.querySelector('#stage').getBoundingClientRect().bottom-1,
          announced:live.textContent===document.querySelector('#removal-message').textContent&&
            live.getAttribute('aria-live')==='polite'&&getComputedStyle(live).display!=='none',
          duplicates:notice.querySelectorAll('[role=status],[aria-live]').length,
        };
      });
      assert.deepEqual(removal,{fixed:true,bottom:width>=861?20:14,desktopInset:true,rotationBelowStage:true,
        announced:true,duplicates:0},width+'×'+height);
      await page.locator('#undo-removal').click();
      await page.locator('#removal-notice').waitFor({state:'hidden'});
      assert.deepEqual(errors,[]);
    }finally{await page.close();}
  }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_BROWSER_EXECUTABLE || undefined });
  try {
    await keyboardHandoff(browser);
    console.log('PASS four viewports and Arabic RTL: keyboard reveal, tag hit targets, dialog return focus and undo');
    await practiceQuota(browser,'US');
    await practiceQuota(browser,'FR',true);
    console.log('PASS zero reward draws: practice drag, button, reload and stale quota, with unchanged reward ledger and published limits');
    if (process.env.STYLE_SLOT_RECORD_DIR) await desktop(browser);
    await mayaFittingAcrossRounds(browser);
    console.log('PASS second pack, Maya: keeps the previous look until the final flip, then changes the whole outfit once');
    await gestures(browser, false);
    console.log('PASS desktop: faces, three turns, half-pull return, keyboard opening, duplicate input, skip, collection, reload, PNG');
    await gestures(browser, true);
    console.log('PASS mobile 375×812: horizontal touch, faces, half-pull return, repeated rotation, full untie, skip, collection, reload, PNG');
    await runTwenty(browser);
    console.log('PASS 20 fixed-character rolls, matching portraits/items/copy, badges, direct dress changes, history, legacy favorites');
    await emptyAccessoryFinale(browser);
    console.log('PASS empty accessory reel, out-of-order keyboard reveal, and reveal-all finale');
  } finally {
    await browser.close();
  }
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = {mayaFittingAcrossRounds};
