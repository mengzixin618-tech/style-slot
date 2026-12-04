const {inspectTags} = require('./inspect-tags.cjs');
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
  const target = await page.locator(selector).boundingBox();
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
  const src = await page.locator('#roast-photo').getAttribute('src');
  assert(src.endsWith(look.id + '-0.webp'));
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
    await page.goto(base + '/?lang=zh');
    await choose(page, 0);
    await page.waitForFunction(() => document.querySelector('#chance').textContent.includes('2'));
    await waitForFace(page, 'front');
    await page.locator('#pack-right').click();
    await waitForFace(page, 'edge');
    await page.locator('#pack-right').click();
    await waitForFace(page, 'back');
    assert.equal(await page.locator('#bag-contents li').count(), 4);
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
    await page.goto(base + '/?lang=zh');
    await choose(page, 0);
    await page.waitForFunction(() => document.querySelector('#chance').textContent.includes('2'));
    const selectedPhoto = await page.locator('#model').getAttribute('src');
    assert(await page.evaluate(() => document.querySelector('#shuffle').getBoundingClientRect().bottom <= innerHeight));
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
    assert.equal(await page.locator('#model').getAttribute('src'), selectedPhoto);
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
    assert.match(await page.locator('#chance').textContent(), /2/);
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
    await page.addInitScript(key => localStorage.setItem(key, '{"look02":4}'), scope + 'saved');
    await page.goto(base + '/?lang=zh');
    await choose(page, 0);
    await page.locator('#pack-right:enabled').waitFor();
    await page.locator('#pack-view').press('ArrowRight');
    assert.equal(await page.locator('#pack-view').getAttribute('data-yaw'), '90');
    await page.locator('#albumBtn').click();
    await page.locator('#savedList [data-look-id=look02]').click();
    assert.equal(await page.locator('#stage').getAttribute('data-character-id'), '1');
    assert.match(await page.locator('#model').getAttribute('src'), /look02-4\.webp$/);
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
    await page.locator('#catalog [data-product-id="' + catalog.products.dress4.id + '"]').click();
    await page.locator('#try').click();
    assert.match(await page.locator('#detail-status').textContent(), /没有匹配/);
    assert.equal((await journal(page)).entries.length, 20);
    await page.locator('#detail .close').click();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('#catalog [data-product-id="' + catalog.products.dress11.id + '"]').click();
    await page.locator('#try').click();
    await page.locator('.tag-content').first().waitFor({state: 'attached'});
    assert.match(await page.locator('.tag-content strong').nth(0).textContent(), /灰紫色露肩针织裙/);
    assert.match(await page.locator('.tag-content strong').nth(1).textContent(), /同一件/);
    await page.locator('#skip-pack').click();
    const dress = await checkCard(page, 0, catalog.products.dress11.id);
    assert(dress.items.includes('dress11'));
    await closeCard(page);
    await page.locator('#angles button').nth(4).click();
    assert.match(await page.locator('#model').getAttribute('src'), new RegExp(dress.id + '-4\\.webp$'));
    await page.locator('#change-character').click();
    await page.selectOption('#tone', 'deep');
    assert.equal(await page.locator('#characters button').count(), 1);
    await choose(page, 1);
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
    await page.goto(base + '/?lang=zh');
    await choose(page, 0);
    const next = page.locator('#reveal-tags');
    const tags = page.locator('.pack-tag');
    for (const manual of [true, false]) {
      await page.locator('#shuffle').click();
      await next.waitFor();
      assert.equal(await tags.nth(3).getAttribute('data-has-product'), 'false');
      if (manual) {
        for (const index of [3, 1, 2, 0]) await tags.nth(index).press('Enter');
      } else {
        await next.click();
      }
      assert.equal(await page.locator('.pack-tag[data-hero=true]').count(), 1);
      assert.equal(await tags.nth(manual ? 0 : 2).getAttribute('data-hero'), 'true');
      assert.equal(await tags.nth(3).getAttribute('data-hero'), null);
      await next.click();
      await page.locator('#roast-dialog[open]').waitFor();
      await closeCard(page);
    }
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_BROWSER_EXECUTABLE || undefined });
  try {
    if (process.env.STYLE_SLOT_RECORD_DIR) await desktop(browser);
    await gestures(browser, false);
    console.log('PASS desktop: faces, three turns, half-pull return, keyboard opening, duplicate input, skip, collection, reload, PNG');
    await gestures(browser, true);
    console.log('PASS mobile 375×812: horizontal touch, faces, half-pull return, repeated rotation, full untie, skip, collection, reload, PNG');
    await runTwenty(browser);
    console.log('PASS 20 fixed-character rolls, exact photo/items/copy, badges, no match, dress slots, history, legacy favorites');
    await emptyAccessoryFinale(browser);
    console.log('PASS empty accessory reel, out-of-order keyboard reveal, and reveal-all finale');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
