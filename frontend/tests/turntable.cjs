const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalog = require('../assets/ai-wardrobe/catalog.json');
const turntable = require('../assets/ai-wardrobe/turntable-hd/index.json');

const base = process.env.STYLE_SLOT_DEMO_URL || 'http://127.0.0.1:5317';
const url = base + '/ai-fitting.html?practice=1&lang=zh&turntable=1';
const frontSource = '/assets/ai-wardrobe/base-model-cutout.webp';
const bodySizes = ['small', 'medium', 'large'];
const pilotItems = ['top15', 'bottom7', 'acc4'];
const angleDirectory = '/assets/ai-wardrobe/turntable-hd/';

function reviewedAngles(size, items) {
  return turntable.angles.filter(angle => angle === 0 ||
    items.every(key => turntable.reviewed[size][key]?.includes(angle)));
}

function frameFiles(angle, items) {
  const index = turntable.angles.indexOf(angle);
  return turntable.layers.filter(({ when, unless, requires }) =>
    (!when || items.includes(when)) && (!unless || !items.includes(unless)) &&
    (!requires || requires.every(key => items.includes(key))))
    .map(layer => layer.frames[index]).filter(Boolean);
}

function checkPublishedReviews() {
  assert.deepEqual(turntable.products.slice().sort(), Object.keys(catalog.products).sort());
  for (const size of bodySizes) {
    assert(turntable.reviewed?.[size], size + ' is missing its published review list');
    assert.deepEqual(reviewedAngles(size, pilotItems), turntable.angles,
      'the pilot outfit should finish an entire rotation at ' + size);
    for (const [key, angles] of Object.entries(turntable.reviewed[size])) {
      assert(catalog.products[key], 'unknown reviewed product ' + key);
      for (const angle of angles) {
        assert(turntable.angles.includes(angle), 'unexpected reviewed angle ' + angle);
        if (angle === 0) continue;
        const index = turntable.angles.indexOf(angle);
        const files = turntable.layers.filter(layer => layer.when === key).map(layer => layer.frames[index]).filter(Boolean);
        assert(files.length, size + ' ' + key + ' has approval without a ' + angle + '° layer');
        for (const file of files) {
          assert(existsSync(path.resolve(__dirname, '../assets/ai-wardrobe/turntable-hd', file)),
            'approved asset does not exist: ' + file);
        }
      }
    }
  }
}

async function bodyMetrics(source) {
  return source.evaluate(async element => {
    if (element instanceof HTMLImageElement) await element.decode();
    const sample = document.createElement('canvas');
    sample.width = 256;
    sample.height = 384;
    const ctx = sample.getContext('2d', {willReadFrequently: true});
    ctx.drawImage(element, 0, 0, sample.width, sample.height);
    const {width, height} = sample;
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const alpha = (x, y) => pixels[(y * width + x) * 4 + 3];
    const rowWidths = Array.from({length: height}, (_, y) => {
      let covered = 0;
      for (let x = 0; x < width; x++) if (alpha(x, y) >= 150) covered++;
      return covered;
    });
    const top = rowWidths.findIndex(covered => covered >= 2);
    const bottom = rowWidths.findLastIndex(covered => covered >= 2);
    const visibleHeight = bottom - top + 1;
    const midsection = rowWidths.slice(top + Math.round(visibleHeight * .35), top + Math.round(visibleHeight * .5));
    const bounds = element.getBoundingClientRect();
    const stage = document.querySelector('#stage').getBoundingClientRect();
    return {
      coveredHeight: visibleHeight * bounds.height / height,
      torsoWidth: midsection.reduce((sum, value) => sum + value, 0) * bounds.width / midsection.length / width,
      ground: bounds.top - stage.top + bottom * bounds.height / height,
      edgeAlpha: [alpha(8, 8), alpha(width - 9, 8), alpha(8, height / 2), alpha(width - 9, height / 2)],
    };
  });
}

function assertSizeOrder(small, medium, large) {
  assert(small.coveredHeight + 4 < medium.coveredHeight, 'Small must be visibly shorter');
  assert(medium.coveredHeight + 4 < large.coveredHeight, 'Large must be visibly taller');
  assert(small.torsoWidth + 1 < medium.torsoWidth, 'Small must have a narrower torso');
  assert(medium.torsoWidth + 1 < large.torsoWidth, 'Large must have a wider torso');
  assert(Math.max(small.ground, medium.ground, large.ground) - Math.min(small.ground, medium.ground, large.ground) < 4,
    'All bodies should keep their feet on the same baseline');
  for (const {edgeAlpha} of [small, medium, large]) {
    assert.deepEqual(edgeAlpha, [0, 0, 0, 0], 'The studio backdrop should not be baked into the avatar');
  }
}

async function test(browser, mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 375, height: 812 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  const errors = [];
  const retired = [];
  const requestedFrames = [];
  const guards = Object.keys(catalog.products).filter(key => !pilotItems.includes(key)).map(key => ({
    key,
    missingAngle: turntable.angles.find(angle => angle && !reviewedAngles('small', [key]).includes(angle)),
  })).filter(candidate => candidate.missingAngle);
  const guarded = guards.find(({key}) => reviewedAngles('medium', [key]).length > 1) || guards[0];
  assert(guarded, 'the wardrobe needs a test item with an unreviewed side');
  const excludedGuard = 'reviewed/unapproved-guard.webp';
  const guardFrames = turntable.angles.map(angle => angle === guarded.missingAngle ? excludedGuard : null);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith(angleDirectory)) requestedFrames.push(pathname.slice(angleDirectory.length));
    if (/\/(?:turntable-pilot|avatar-layers|wearables|photo-masks|front-views)\/|\/look\d{2}-[1-7]\.webp/.test(request.url())) {
      retired.push(request.url());
    }
  });
  // Use the built-in pilot look so pack timing and angled fitting are both testable.
  await page.route('**/catalog.json', route => route.fulfill({json:{...catalog,looks:[]}}));
  await page.route(request => request.pathname === angleDirectory + 'index.json', route => route.fulfill({json:{
    ...turntable, layers:[...turntable.layers, {when:guarded.key, frames:guardFrames}],
  }}));
  await page.addInitScript(directory => {
    window.turntableDraws = [];
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...rect) {
      if (image instanceof HTMLImageElement && image.currentSrc) {
        const { pathname } = new URL(image.currentSrc);
        if (pathname.startsWith(directory)) window.turntableDraws.push(pathname.slice(directory.length));
      }
      return drawImage.call(this, image, ...rect);
    };
  }, angleDirectory);
  try {
    await page.goto(url);
    const stage = page.locator('#stage');
    const front = page.locator('#paper-doll');
    const canvas = page.locator('#avatar-turntable');
    const next = page.locator('#avatar-right');
    const expectAngle = angle => page.waitForFunction(deg => +document.querySelector('#stage').dataset.angle === deg, angle);
    const availableAngles = async () => (await stage.getAttribute('data-available-angles')).split(/\s+/).map(Number);
    const selectBodySize = async size => {
      const selector = 'input[value="' + size + '"]';
      const group = page.locator('#avatar-body-size');
      const label = group.locator('label').filter({has: page.locator(selector)});
      if (mobile) await label.tap();
      else await label.click();
      await page.waitForFunction(tier => document.querySelector('#stage').dataset.bodySize === tier, size);
      assert(await group.locator(selector).isChecked());
    };

    await expectAngle(0);
    await front.waitFor({state:'visible'});
    assert(await canvas.isHidden());
    const baseLayer = front.locator('.layer-base-model');
    assert.equal(await baseLayer.getAttribute('src'), frontSource);
    await page.waitForFunction(() => document.querySelector('#stage').dataset.bodySize === 'medium');
    const mediumFront = await bodyMetrics(baseLayer);
    const shapedFront = front.locator('canvas:visible');
    await selectBodySize('small');
    const smallFront = await bodyMetrics(shapedFront);
    await selectBodySize('large');
    const largeFront = await bodyMetrics(shapedFront);
    assertSizeOrder(smallFront, mediumFront, largeFront);
    await selectBodySize('medium');
    const wardrobeKeys = Object.keys(catalog.products);
    await page.waitForFunction(count => document.querySelectorAll('#catalog .product').length === count, wardrobeKeys.length);
    assert.equal(await page.locator('#catalog .product').count(), wardrobeKeys.length);
    const hashes = new Set();
    for (let angle = 45; angle < 360; angle += 45) {
      await next.click();
      await expectAngle(angle);
      assert(await front.isHidden());
      assert(await canvas.isVisible());
      const size = await canvas.evaluate(el => [el.width, el.height]);
      assert.deepEqual(size, [1024, 1536]);
      hashes.add(await canvas.evaluate(el => el.toDataURL('image/webp')));
    }
    assert.equal(hashes.size, 7, 'Each angle has a distinct photographic frame');
    await next.click();
    await expectAngle(0);
    await next.click();
    await next.click();
    await expectAngle(90);
    const mediumSide = await bodyMetrics(canvas);
    await selectBodySize('small');
    const smallSide = await bodyMetrics(canvas);
    await selectBodySize('large');
    const largeSide = await bodyMetrics(canvas);
    assertSizeOrder(smallSide, mediumSide, largeSide);
    assert(largeSide.torsoWidth >= mediumSide.torsoWidth * 1.32,
      'Large must add chest, waist and hip depth in profile');
    await expectAngle(90);

    await page.locator('#shuffle').click();
    await page.locator('#reveal-tags').waitFor();
    const cards = page.locator('.pack-tag');
    const drawn = await cards.locator('[data-product-key]').evaluateAll(pieces =>
      pieces.map(piece => piece.dataset.productKey));
    assert.deepEqual(drawn.slice().sort(), pilotItems.slice().sort());
    const before = await canvas.evaluate(el => el.toDataURL());
    await page.evaluate(() => {
      const stage = document.querySelector('#stage');
      window.turntableDraws.length = 0;
      window.fittingChanges = [];
      window.fittingFlights = [];
      new MutationObserver(changes => {
        for (const change of changes) {
          if (change.target === stage && change.type === 'attributes') {
            window.fittingChanges.push({
              items: stage.dataset.worn,
              facesUp: document.querySelectorAll('.pack-tag[data-face-up=true]').length,
            });
          }
          for (const node of change.addedNodes) {
            if (node instanceof Element && (node.matches('.fitting-flight') || node.querySelector('.fitting-flight'))) {
              window.fittingFlights.push(true);
            }
          }
        }
      }).observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ['data-worn']});
    });
    if (mobile) {
      await page.locator('#reveal-tags').tap();
    } else {
      for (const index of [0, 1, 3]) {
        await cards.nth(index).click();
        await cards.nth(index).locator('.tag-content:not([aria-hidden=true])').waitFor();
        assert.equal(await stage.getAttribute('data-worn'), '');
        assert.equal(await canvas.evaluate(el => el.toDataURL()), before);
        assert(await page.locator('#roast-dialog').isHidden());
      }
      await cards.nth(2).click();
    }
    await page.locator('#roast-dialog[open]').waitFor();
    const equipped = await stage.getAttribute('data-worn');
    assert.deepEqual(equipped.split(' ').sort(), [...new Set(drawn)].sort());
    assert.notEqual(await canvas.evaluate(el => el.toDataURL()), before);
    await expectAngle(90);
    const approvedDraws = frameFiles(90, pilotItems);
    const painted = await page.evaluate(() => [...new Set(window.turntableDraws)]);
    assert.deepEqual(painted.sort(), approvedDraws.sort(), 'only the exact 90° pilot layers should be used');
    assert.deepEqual(await page.evaluate(() => window.fittingChanges), [{items: equipped, facesUp: 4}]);
    assert.deepEqual(await page.evaluate(() => window.fittingFlights), []);
    await page.locator('#roast-dialog .close').click();

    for (const angle of [135, 180, 225, 270, 315, 0]) {
      await next.click();
      await expectAngle(angle);
      assert.equal(await stage.getAttribute('data-worn'), equipped);
      assert.equal(await stage.getAttribute('data-body-size'), 'large');
    }

    await selectBodySize('small');
    assert.equal(await stage.getAttribute('data-worn'), equipped);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#stage').dataset.bodySize === 'small');
    await page.waitForFunction(items => document.querySelector('#stage').dataset.worn === items, equipped);
    assert(await page.locator('#avatar-body-size input[value="small"]').isChecked());

    for (let index = 1; index <= turntable.angles.indexOf(guarded.missingAngle); index++) {
      await next.click();
      await expectAngle(turntable.angles[index]);
    }
    await page.click('#wardrobe-tab');
    const tag = page.locator('#catalog [data-product-id="' + catalog.products[guarded.key].id + '"]');
    await tag.click();
    await expectAngle(0);
    const newItems = (await stage.getAttribute('data-worn')).split(' ');
    assert(newItems.includes(guarded.key));
    const reviewed = reviewedAngles('small', newItems);
    assert.deepEqual(await availableAngles(), reviewed);
    assert(await front.isVisible());
    if (reviewed.length === 1) {
      assert(await next.isDisabled());
      assert(await page.locator('#avatar-left').isDisabled());
      await stage.press('ArrowRight');
      await expectAngle(0);
      assert.equal(await stage.getAttribute('data-pending-angle'), null);
    } else {
      await next.click();
      await expectAngle(reviewed[1]);
      assert(await canvas.isVisible());
    }
    const approved = new Set(reviewed.flatMap(angle => frameFiles(angle, newItems)));
    const excluded = [excludedGuard, ...turntable.layers.filter(layer => layer.when === guarded.key)
      .flatMap(layer => layer.frames).filter(file => file && !approved.has(file))];
    assert(excluded.every(file => !requestedFrames.includes(file)), 'unreviewed assets must never be requested');
    const after = await page.evaluate(() => window.turntableDraws);
    assert(excluded.every(file => !after.includes(file)), 'unreviewed assets must never be painted');
    const mediumReviewed = reviewedAngles('medium', newItems);
    if (!mediumReviewed.includes(guarded.missingAngle)) {
      await selectBodySize('medium');
      assert.deepEqual(await availableAngles(), mediumReviewed, 'approval belongs to the selected body size');
    }

    if (!mobile && turntable.reviewed.small.dress4?.includes(90)) {
      await page.locator('#avatar-reset').click();
      const equip = key => page.locator('#catalog .product[data-product-id="' + catalog.products[key].id + '"]').click();
      await equip('dress4');
      await equip('top15');
      await page.waitForFunction(() => document.querySelector('#stage').dataset.worn.split(' ').sort().join(' ') === 'dress4 top15');
      const pairAngles = await availableAngles();
      const currentAngle = Number(await stage.getAttribute('data-angle'));
      for (let step = pairAngles.indexOf(currentAngle); step > 0; step--) {
        await page.locator('#avatar-left').click();
        await expectAngle(pairAngles[step-1]);
      }
      await page.evaluate(() => { window.turntableDraws.length = 0; });
      await next.click();
      await expectAngle(90);
      const pairedLayers = await page.evaluate(() => window.turntableDraws);
      assert(pairedLayers.includes('reviewed/dress4-under-top15-090.webp'));
      assert(!pairedLayers.includes('reviewed/dress4-090.webp'));
    }

    assert.deepEqual(retired, []);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function testInvalidFrame(browser) {
  const page = await browser.newPage();
  const file = frameFiles(turntable.angles[1], [])[0];
  try {
    await page.route(request => request.pathname.endsWith(angleDirectory + file), route => route.fulfill({
      contentType:'image/png',
      body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5GQAAAAASUVORK5CYII=', 'base64'),
    }));
    await page.goto(url);
    const stage = page.locator('#stage');
    await stage.locator('#paper-doll').waitFor();
    await page.locator('#avatar-right').click();
    await page.locator('#fitting-notice').waitFor();
    assert.equal(await stage.getAttribute('data-angle'), '0');
    assert.equal(await stage.getAttribute('data-pending-angle'), null);
    assert(await stage.locator('#avatar-turntable').isHidden());
  } finally {
    await page.close();
  }
}

async function testOffline(browser, exportPath) {
  const page = await browser.newPage();
  const network = [];
  page.on('request', request => { if (/^https?:/.test(request.url())) network.push(request.url()); });
  try {
    const offline = pathToFileURL(path.resolve(exportPath));
    offline.searchParams.set('turntable', '1');
    await page.goto(offline.href);
    const angle = deg => page.waitForFunction(value => Number(document.querySelector('#stage').dataset.angle) === value, deg);
    await angle(0);
    await page.click('#wardrobe-tab');
    for (const key of pilotItems) {
      await page.locator('#catalog [data-product-id="' + catalog.products[key].id + '"]').click();
    }
    await page.waitForFunction(items => {
      const worn = document.querySelector('#stage').dataset.worn.split(' ');
      return items.every(key => worn.includes(key));
    }, pilotItems);
    await page.locator('#avatar-right').click();
    await angle(turntable.angles[1]);
    assert(await page.locator('#avatar-turntable').isVisible());
    assert.deepEqual(network, []);
  } finally {
    await page.close();
  }
}

(async () => {
  checkPublishedReviews();
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_BROWSER_EXECUTABLE || undefined,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    await test(browser, false);
    await test(browser, true);
    await testInvalidFrame(browser);
    if (process.env.STYLE_SLOT_OFFLINE_HTML) await testOffline(browser, process.env.STYLE_SLOT_OFFLINE_HTML);
    console.log('PASS exact reviewed layers, unavailable-angle fallback, body sizes, whole-pack reveal, desktop and touch');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
