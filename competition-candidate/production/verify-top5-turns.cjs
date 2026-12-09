// Verify the rendered pixels and the loaded garment in the published fitting room.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalog = require('../src/frontend/assets/ai-wardrobe/catalog.json');
const front = require('../preview/top5-front-browser.json');
const assets = require('../preview/asset-verification.json').find(row => row.key === 'top5');
const output = path.join(__dirname, '../preview');

async function run() {
  const browser = await chromium.launch({headless:true, executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,
    args:['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport:{width:1440, height:1000}, reducedMotion:'reduce'});
    const errors = [], results = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.url().includes('/assets/') && response.status() >= 400) errors.push(response.url());
    });
    await page.addInitScript(id => localStorage.setItem('style-slot.ai-photo.v1.guide.US.' + id + '.v1.5step-v3','seen'),
      new URL(front.entry).searchParams.get('activity_id'));
    await page.goto(front.entry);
    await page.click('#characters [data-character="2"]');
    await page.click('#confirm-character');
    await page.click('#wardrobe-tab');
    if (await page.locator('#clear-outfit').isEnabled()) {
      await page.click('#clear-outfit');
      if (await page.locator('#confirm-clear').isVisible()) await page.click('#confirm-clear');
    }
    const tile = key => page.locator('#catalog .product[data-product-id="' + catalog.products[key].id + '"]');
    const stage = page.locator('#stage');
    const canvas = page.locator('#avatar-turntable');
    const ready = (angle, keys) => page.waitForFunction(({angle, keys}) => {
      const state = document.querySelector('#stage').dataset;
      return !state.pendingAngle && Number(state.angle) === angle &&
        state.worn.split(' ').filter(Boolean).sort().join(' ') === keys;
    }, {angle, keys:[...keys].sort().join(' ')});
    const pixels = () => canvas.evaluate(el => el.toDataURL('image/png').split(',')[1]);
    await ready(0, []);
    await tile('bottom15').click();
    await ready(0, ['bottom15']);
    const outfit = ['bottom15', 'top5'];
    await tile('top5').click();
    await ready(0, outfit);
    assert.equal(await stage.getAttribute('data-available-angles'), '0 90 180 270');
    async function verifyView(bodySize, angle, label) {
      await page.click('#avatar-right');
      await ready(angle, outfit);
      const wearing = await pixels();
      const layer = assets.layers.find(record => record.angle === angle);
      const resource = await page.evaluate(file => performance.getEntriesByType('resource')
        .find(entry => new URL(entry.name).pathname.endsWith(file))?.name, '/' + path.basename(layer.file));
      assert.ok(resource, 'The player did not request ' + layer.file);
      const response = await page.request.get(resource);
      assert.ok(response.ok());
      assert.equal(createHash('sha256').update(await response.body()).digest('hex'), layer.sha256);
      await tile('top5').click();
      await ready(angle, ['bottom15']);
      const removed = await pixels();
      assert.notEqual(wearing, removed, 'The top must change the rendered frame');
      await tile('top5').click();
      await ready(angle, outfit);
      assert.equal(await pixels(), wearing, 'Rewear must reproduce the dressed frame');
      await tile('top5').click();
      await ready(angle, ['bottom15']);
      assert.equal(await pixels(), removed, 'Removal must reproduce the undressed frame');
      await tile('top5').click();
      await ready(angle, outfit);
      const result = {bodySize, angle, layer:layer.file, sha256:layer.sha256, rewearPixelMatch:true, removePixelMatch:true};
      if (bodySize === 'medium') {
        result.frame = 'captures/top5-studio-' + label + '-worn.png';
        await fs.writeFile(path.join(output, result.frame), Buffer.from(wearing, 'base64'));
      }
      results.push(result);
    }
    for (const size of ['medium','small','large']) {
      await page.locator('#avatar-body-size label').filter({has:page.locator('input[value="' + size + '"]')}).click();
      await page.waitForFunction(size => document.querySelector('#stage').dataset.bodySize === size, size);
      for (const [angle, label] of [[90,'left'], [180,'back'], [270,'right']]) await verifyView(size, angle, label);
      await page.click('#avatar-right');
      await ready(0, outfit);
    }
    assert.deepEqual(errors, []);
    await fs.writeFile(path.join(output, 'top5-turns-browser.json'), JSON.stringify({
      entry:front.entry, role:2, outfit, results,
      returnedToFront:true, errors,
    }, null, 2) + '\n');
    console.log('PASS all three turntable frames, layer hashes, removal, rewear and return to front');
  } finally {
    await browser.close();
  }
}
run().catch(error => {console.error(error); process.exitCode = 1;});
