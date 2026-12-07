const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalog = require('../assets/ai-wardrobe/catalog.json');

const base = process.env.STYLE_SLOT_DEMO_URL || 'http://127.0.0.1:5173';
const url = base + '/ai-fitting.html?practice=1&market=US&lang=zh';
const look = catalog.looks.find(look => look.model === 0);
const frames = Array.from({ length: 8 }, (_, i) => 'test-angle-' + i * 45 + '.webp');

async function selectCharacter(page, role) {
  await page.locator('#characters [data-character="' + role + '"]').click();
  await page.locator('#confirm-character').click();
  await page.locator('#fitting-progress[data-character-id="' + role + '"]').waitFor();
}

async function wear(page, keys) {
  await page.click('#wardrobe-tab');
  for (const key of keys) {
    await page.locator('#catalog [data-product-id="' + catalog.products[key].id + '"]').click();
  }
  await page.waitForFunction(keys => {
    const canvas = document.getElementById('fitting-progress');
    return canvas.dataset.items && keys.every(key => JSON.parse(canvas.dataset.items).includes(key));
  }, keys);
}

async function view(page) {
  return page.locator('#fitting-progress').evaluate(canvas => {
    const { x, width, height } = canvas.getBoundingClientRect();
    if (!canvas.getContext('2d')) throw Error('The fitting viewer must use Canvas 2D');
    return { frame: Number(canvas.dataset.frame), image: canvas.toDataURL(), x, width, height };
  });
}

async function dragStart(page) {
  const stage = page.locator('#stage');
  await stage.scrollIntoViewIfNeeded();
  const box = await stage.boundingBox();
  return { x: box.x + box.width * .65, y: box.y + box.height * .3, width: box.width };
}

async function assertFrontOnly(page) {
  const stage = page.locator('#stage');
  assert.deepEqual(await page.locator('#angles button').evaluateAll(buttons => buttons.map(b => b.disabled)),
    [false, true, true, true, true, true, true, true]);
  assert(await stage.locator('#prev').isDisabled());
  assert(await stage.locator('#next').isDisabled());
  const before = await view(page);
  await stage.press('ArrowLeft');
  await stage.press('ArrowRight');
  await stage.press('Home');
  await page.locator('#angles button').nth(7).evaluate(button => button.click());
  assert.deepEqual(await view(page), before);
  assert.equal(before.frame, 0);
  return before;
}

function assertNoDeformation(during, before) {
  assert.equal(during.frame, 0);
  assert.equal(during.image, before.image);
  assert.equal(during.width, before.width);
  assert.equal(during.height, before.height);
  assert(Math.abs(during.x - before.x) <= 5.1, 'Front-only feedback must stay within 5px');
}

async function checkFrontMouse(page) {
  const from = await dragStart(page);
  const before = await assertFrontOnly(page);
  for (const direction of [-1, 1]) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + direction * from.width * .27, from.y, { steps: 8 });
    assertNoDeformation(await view(page), before);
    if (await page.locator('#stage').getAttribute('data-turntable') === 'front-only') {
      assert.equal(await page.locator('#angle-help').textContent(), '该搭配暂无多视角预览');
    }
    await page.mouse.up();
    await page.waitForFunction(x => Math.abs(
      document.getElementById('fitting-progress').getBoundingClientRect().x - x) < .05, before.x);
    assert.deepEqual(await view(page), before);
  }
}

async function checkFrontTouch(page) {
  const from = await dragStart(page);
  const before = await assertFrontOnly(page);
  const cdp = await page.context().newCDPSession(page);
  async function gesture(end, direction) {
    const dispatch = (type, touchPoints = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await dispatch('touchStart', [{ x: from.x, y: from.y }]);
    for (let i = 1; i <= 6; i++) {
      await dispatch('touchMove', [{ x: from.x + direction * from.width * .04 * i, y: from.y }]);
    }
    assertNoDeformation(await view(page), before);
    await dispatch(end);
    await page.waitForFunction(x => Math.abs(
      document.getElementById('fitting-progress').getBoundingClientRect().x - x) < .05, before.x);
    assert.deepEqual(await view(page), before);
  }
  try {
    await gesture('touchCancel', -1);
    await gesture('touchEnd', 1);
  } finally {
    await cdp.detach();
  }
}

async function setUpSeries(page, options = {}) {
  let releaseSide = () => {};
  const lastFrame = options.holdSide ? new Promise(resolve => { releaseSide = resolve; }) : Promise.resolve();
  await page.route(/\/catalog\.json(?:\?.*)?$/, route => route.fulfill({ json: {
    ...catalog,
    looks: catalog.looks.map(entry => entry.id === look.id ? {
      ...entry, frames, isFrontOnly: !!options.frontOnly,
    } : entry),
  } }));
  for (const [i, file] of frames.entries()) {
    await page.route('**/' + file + '*', async route => {
      if (i === 7) {
        await lastFrame;
        if (options.dropSide) {
          await route.fulfill({ contentType: 'image/webp', body: 'corrupt WebP' });
          return;
        }
      }
      await route.fulfill({ path: require.resolve('../assets/ai-wardrobe/' + look.id + '-' + i + '.webp') });
    });
  }
  return releaseSide;
}

async function assertFrame(page, degrees) {
  const file = frames[degrees / 45];
  const canvas = page.locator('#fitting-progress[data-photo-file="' + file + '"][data-frame="' + degrees + '"]');
  await canvas.waitFor();
  assert(await canvas.evaluate(async (canvas, original) => {
    const image = new Image();
    image.src = './assets/ai-wardrobe/' + original;
    await image.decode();
    const reference = document.createElement('canvas');
    reference.width = image.naturalWidth;
    reference.height = image.naturalHeight;
    reference.getContext('2d').drawImage(image, 0, 0);
    return canvas.toDataURL() === reference.toDataURL();
  }, look.id + '-' + degrees / 45 + '.webp'), 'Wrong photograph at ' + degrees + '°');
}

async function checkSeries(page) {
  await page.locator('#angles button').nth(7).click();
  await assertFrame(page, 315);
  const from = await dragStart(page);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (const [offset, degrees] of [[.125, 0], [.25, 45], [.125, 0], [0, 315]]) {
    await page.mouse.move(from.x - offset * from.width, from.y, { steps: 5 });
    await assertFrame(page, degrees);
  }
  await page.mouse.up();
  await page.locator('#change-character').click();
  await selectCharacter(page, 1);
  await checkFrontMouse(page);
}

async function isolated(browser, options, check) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', ...options });
  page.setDefaultTimeout(10000);
  const errors = [];
  const sideRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/(?:look\d+-[1-7]|test-angle-(?:45|90|135|180|225|270|315))\.webp$/.test(new URL(request.url()).pathname)) {
      sideRequests.push(request.url());
    }
  });
  try {
    await check(page, sideRequests);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_BROWSER_EXECUTABLE || undefined });
  try {
    await isolated(browser, {}, async (page, sideRequests) => {
      const releaseSide = await setUpSeries(page, { holdSide: true });
      try {
        await page.goto(url);
        await selectCharacter(page, 0);
        await wear(page, [look.items[0]]);
        await checkFrontMouse(page);
        assert.deepEqual(sideRequests, []);
        await wear(page, look.items);
        await assertFrame(page, 0);
        assert.equal(await page.locator('#stage').getAttribute('data-turntable'), 'loading');
        await checkFrontMouse(page);
      } finally {
        releaseSide();
      }
      await checkSeries(page);
    });
    await isolated(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
      async (page, sideRequests) => {
        await page.goto(url);
        await selectCharacter(page, 0);
        await wear(page, [look.items[0]]);
        await checkFrontTouch(page);
        assert.deepEqual(sideRequests, []);
      });
    for (const options of [{ frontOnly: true }, { dropSide: true }]) {
      await isolated(browser, {}, async (page, sideRequests) => {
        await setUpSeries(page, options);
        await page.goto(url);
        await selectCharacter(page, 0);
        await wear(page, look.items);
        await assertFrame(page, 0);
        if (options.dropSide) {
          await page.waitForFunction(() => document.querySelector('#stage').dataset.turntable !== 'loading');
          assert(sideRequests.some(url => url.includes('test-angle-315.webp')), 'The broken side frame must be exercised');
        }
        const before = sideRequests.length;
        await checkFrontMouse(page);
        assert.equal(sideRequests.length, options.frontOnly ? 0 : before);
      });
    }
    console.log('PASS 2D frame input: mouse, touch cancellation, keyboard, character changes, wraparound and corrupt-frame fallback');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
