const assert = require('node:assert/strict');
const catalog = require('../assets/ai-wardrobe/catalog.json');
const fittingAssets = require('../../public/assets/items.json');

const SHARED_ASSETS = ['/assets/ai-wardrobe/base-model-cutout.webp', '/assets/front-hair.png'];
const FIXTURE_ITEMS = ['top1', 'top5', 'top9', 'bottom1', 'shoes1', 'socks0', 'dress4', 'acc3', 'acc13'];
const itemPath = key => '/assets/items/' + key + '.png';

module.exports = async function checkWardrobe(browser, base) {
  const page = await browser.newPage({ viewport: {width: 1180, height: 850}, reducedMotion: 'reduce' });
  const requests = [], errors = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  page.on('pageerror', error => errors.push(error.message));

  const board = page.locator('#paper-doll');
  const stage = page.locator('#stage');
  const tile = key => page.locator('#catalog [data-product-id="' + catalog.products[key].id + '"]');
  const wear = key => tile(key).click();
  const wornButton = key => page.getByRole('button', {name:'脱下 · ' + catalog.products[key].name, exact:true}).and(page.locator('#worn-list button'));
  const openWardrobe = async () => {
    const entry = page.locator('#free-styling');
    assert(await entry.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return rect.top >= document.querySelector('header').getBoundingClientRect().bottom && rect.bottom <= innerHeight;
    }));
    await entry.click();
    assert(await page.locator('#wardrobe').evaluate(el => el === document.activeElement));
  };
  const choose = async role => {
    await page.click('#characters [data-character="' + role + '"]');
    await page.click('#confirm-character');
    assert.equal(await stage.getAttribute('data-character-id'), String(role));
  };
  const layerSources = () => board.locator('img[data-slot][src]').evaluateAll(nodes =>
    Object.fromEntries(nodes.map(image => [image.dataset.slot, image.getAttribute('src')])));
  const assertOutfit = async (...keys) => {
    const expected = Object.fromEntries(keys.map(key =>
      [fittingAssets.items[key].slot, itemPath(key)]
    ));
    if (keys.includes('acc3')) expected['bag-back'] = itemPath('acc3-back');
    if (keys.includes('shoes1')) expected['shoe-ground'] = itemPath('shoes1-ground');
    assert.deepEqual(await layerSources(), expected);
  };
  const assertGeometry = () => board.evaluate(element => {
    const area = element.getBoundingClientRect();
    const stage = element.parentElement.getBoundingClientRect();
    return {
      contained: area.left >= stage.left && area.right <= stage.right &&
        area.top >= stage.top && area.bottom <= stage.bottom,
      correctAspect: Math.abs(area.width / area.height - 2 / 3) < .001,
      layers: [...element.querySelectorAll('img')].map(image => {
        const style = getComputedStyle(image);
        const box = image.getBoundingClientRect();
        return {
          z: Number(style.zIndex),
          aligned: style.position === 'absolute' && style.top === '0px' &&
            style.left === '0px' && style.objectFit === 'cover' &&
            area.width === box.width && area.height === box.height
        };
      }),
    };
  }).then(geometry => {
    assert(geometry.contained && geometry.correctAspect);
    assert.deepEqual(geometry.layers.map(layer => layer.z), [10, 15, 20, 20, 20, 30, 40, 50, 50, 50, 60]);
    assert(geometry.layers.every(layer => layer.aligned));
  });

  try {
    // Keep the test independent of generated clothing and provider credentials.
    const fixture = structuredClone(fittingAssets);
    for (const key of FIXTURE_ITEMS) fixture.items[key].src = itemPath(key);
    fixture.items.acc3.backSrc = itemPath('acc3-back');
    fixture.items.shoes1.groundSrc = itemPath('shoes1-ground');
    fixture.items.bottom15.src = null;
    const png = await page.evaluate(() => {
      const image = document.createElement('canvas');
      image.width = 1024;
      image.height = 1536;
      const context = image.getContext('2d');
      context.fillStyle = '#884267';
      context.fillRect(412, 512, 200, 200);
      return image.toDataURL('image/png').split(',')[1];
    });
    await page.route(base + '/assets/items.json', route => route.fulfill({json: fixture}));
    await page.route(base + '/assets/items/*.png', route => route.fulfill({
      contentType: 'image/png', body: Buffer.from(png, 'base64'),
    }));
    await page.goto(base + '/ai-fitting.html?practice=1&market=US&lang=zh');
    await page.locator('#characters [data-character]').first().waitFor();
    assert.equal(await page.locator('#characters [data-character]').count(), 4);
    await choose(0);
    await openWardrobe();
    assert.equal(await page.locator('#catalog .product').count(), Object.keys(catalog.products).length);
    await assertGeometry();
    assert.deepEqual(await board.evaluate(async element => {
      const fixed = [...element.querySelectorAll('img:not([data-slot])')];
      await Promise.all(fixed.map(image => image.decode()));
      const sizes = fixed.map(image => [image.naturalWidth, image.naturalHeight]);
      window.fixedLayers = fixed;
      window.sourceChanges = [];
      const observer = new MutationObserver(records => {
        window.sourceChanges.push(...records.map(record => record.target.dataset.slot || record.target.className));
      });
      observer.observe(element, {attributes: true, subtree: true, attributeFilter: ['src']});
      return {sources: fixed.map(image => image.getAttribute('src')), sizes};
    }), {sources: SHARED_ASSETS, sizes: [[1024, 1536], [1024, 1536]]});

    for (const key of ['top1', 'top9', 'bottom1', 'shoes1', 'socks0', 'acc3', 'acc13']) await wear(key);
    await assertOutfit('top1', 'top9', 'bottom1', 'shoes1', 'socks0', 'acc3', 'acc13');
    const bodyFrame = async size => {
      await page.locator('#avatar-body-size label').filter({has: page.locator('input[value="' + size + '"]')}).click();
      await page.waitForFunction(value => document.querySelector('#stage').dataset.bodySize === value, size);
      const frame = board.locator('canvas:visible');
      if (size === 'medium') {
        assert(await frame.count() === 0);
        return null;
      }
      await frame.waitFor();
      return frame.evaluate(el => el.toDataURL());
    };
    const small = await bodyFrame('small');
    const large = await bodyFrame('large');
    assert.notEqual(small, large);
    await bodyFrame('medium');
    await assertOutfit('top1', 'top9', 'bottom1', 'shoes1', 'socks0', 'acc3', 'acc13');
    await page.evaluate(() => { window.sourceChanges.length = 0; });
    await wear('top5');
    assert.deepEqual(await page.evaluate(() => window.sourceChanges), ['top']);
    await wear('bottom15');
    assert.match(await page.locator('#fitting-notice').innerText(), /试穿素材准备中/);
    await assertOutfit('top5', 'top9', 'bottom1', 'shoes1', 'socks0', 'acc3', 'acc13');

    await tile('dress4').locator('..').locator('.wardrobe-detail').click();
    await page.click('#try');
    assert.equal(await page.locator('#detail').evaluate(dialog => dialog.open), false);
    await assertOutfit('dress4', 'top9', 'shoes1', 'socks0', 'acc3', 'acc13');
    assert.match(await board.locator('[data-slot="top"]').evaluate(img=>img.style.clipPath), /^polygon\(/);
    await wornButton('top9').click();
    await assertOutfit('dress4', 'shoes1', 'socks0', 'acc3', 'acc13');
    assert.equal(await board.locator('[data-slot="top"]').evaluate(img=>img.style.clipPath), '');
    await wear('top9');
    await wear('bottom1');
    await assertOutfit('top9', 'bottom1', 'shoes1', 'socks0', 'acc3', 'acc13');

    await page.click('#change-character');
    await choose(1);
    await assertOutfit();
    assert.equal(await board.locator('[data-slot="top"]').evaluate(img=>img.style.clipPath), '');
    assert(await board.evaluate(element =>
      window.fixedLayers.every(image => image.isConnected && image.parentElement === element)));
    await page.click('#change-character');
    await choose(0);
    await assertOutfit('top9', 'bottom1', 'shoes1', 'socks0', 'acc3', 'acc13');
    const sourceChanges = await page.evaluate(() => window.sourceChanges);
    assert(!sourceChanges.includes('layer-base-model') && !sourceChanges.includes('layer-front-hair'));

    const legacyId = 'custom-0-top5-bottom1';
    await page.evaluate(id => {
      const scope = 'style-slot.ai-photo.v1.';
      const previous = {model: 0, items: ['top5', 'bottom1'], angle: 3, photoBase: 'look01'};
      localStorage.setItem(scope + 'dressing.0', JSON.stringify({...previous, lookId: id}));
      localStorage.setItem(scope + 'saved', JSON.stringify({[id]: previous}));
    }, legacyId);
    await page.reload();
    await board.locator('img[data-slot="top"][src]').waitFor();
    await assertOutfit('top5', 'bottom1');
    assert.equal(await stage.getAttribute('data-look-id'), legacyId);
    assert.equal(await page.locator('#save').getAttribute('aria-pressed'), 'true');
    await page.click('#albumBtn');
    await page.locator('#savedList button img[src^="data:image/"]').waitFor();
    await page.click('#savedList button');
    await assertOutfit('top5', 'bottom1');
    assert.equal(await page.locator('#save').getAttribute('aria-pressed'), 'true');

    await page.setViewportSize({width: 375, height: 812});
    await assertGeometry();
    await openWardrobe();
    assert(await tile('top5').locator('.take-off-badge').isVisible());
    await tile('top5').click();
    await assertOutfit('bottom1');
    assert.equal(await page.locator('#back-to-character').isVisible(), false);
    assert.equal(await tile('top5').getAttribute('aria-pressed'), 'false');
    assert.match(await page.locator('#outfit-status').innerText(), /已脱下/);
    await tile('bottom1').locator('..').locator('.wardrobe-detail').click();
    assert.equal(await page.locator('#try').innerText(), '脱下');
    await page.click('#try');
    await assertOutfit();
    await wear('socks0');
    await wear('shoes1');
    await wear('acc13');
    await wear('acc3');
    await wornButton('acc3').click();
    await assertOutfit('socks0', 'shoes1', 'acc13');
    await wornButton('shoes1').click();
    await assertOutfit('socks0', 'acc13');
    await wornButton('acc13').click();
    await wornButton('socks0').click();
    await assertOutfit();
    assert(await page.locator('#free-styling').evaluate(el => el === document.activeElement));
    assert(await page.locator('#worn-pieces').isHidden());
    await page.reload();
    await tile('top5').waitFor();
    await assertOutfit();
    assert.equal(await stage.getAttribute('data-look-id'), 'custom-0');
    await page.click('#albumBtn');
    await page.click('#savedList button');
    await assertOutfit('top5', 'bottom1');
    assert(!requests.some(path => /\/api\/game\/spin$/.test(path)));
    assert(!requests.some(path => /\/(?:look\d+-\d+\.webp|front-views\/|wearables\/)/.test(path)));
    assert.deepEqual(errors, []);
    console.log('PASS wardrobe entry, item removal, paired layers, saved looks, persistent base outfit and mobile alignment');
  } finally {
    await page.close();
  }
};
