// Run against the local preview with Playwright. Optional output saves one
// browser capture for each product, angle and body size.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const catalog = require('../assets/ai-wardrobe/catalog.json');
const manifest = require('../assets/ai-wardrobe/turntable-hd/index.json');

const angles = [90, 180, 270];
const bodySizes = ['small', 'medium', 'large'];
const base = process.env.STYLE_SLOT_DEMO_URL || 'http://127.0.0.1:5185';
const url = base + '/ai-fitting.html?practice=1&lang=zh&turntable=1';
const output = process.env.STYLE_SLOT_WARDROBE_RECORD_DIR;
const sweatshirtOutfit = ['top1','bottom7','shoes1','socks12','acc13'];
const ginghamLight = ['top8','bottom2','acc1','socks6','shoes0'];
const ginghamDark = ['top8','bottom7','acc1','socks6','shoes0'];
const balletWithSocks = ['shoes16','socks15'];
const outfits = [
  ['top8','top9','bottom14','acc15','acc8','shoes9','socks14'],
  ['dress2','top10','acc3','acc1','shoes6','socks0'],
  ['top5','bottom15','acc9','acc0','shoes7','socks7'],
  sweatshirtOutfit,
  ginghamLight, ginghamDark,
  ['top15','bottom7','shoes0'],
  balletWithSocks,
];

// The patterned sock stays visible through the opening of a low shoe. At
// ground level the heel and toe must be identical to the shoe worn barefoot.
const soleStrip = canvas => canvas.evaluate(element => {
  const crop = document.createElement('canvas');
  crop.width = element.width;
  crop.height = 54;
  crop.getContext('2d').drawImage(element,0,crop.height-element.height);
  return crop.toDataURL();
});

// Sample the black skirt and gray sleeve where the donor shorts and the
// foreground hair used to cover them. Project the probes just like the model.
async function checkSweatshirtCoverage(canvas, size, angle) {
  const probes = {
    90: [[458,750,'skirt']],
    180: [[375,753,'skirt'], [663,754,'skirt']],
    270: [[597,763,'skirt'], [426,384,'sleeve'], [509,770,'cuff']],
  };
  const results = await readProjectedSamples(canvas, size, angle, probes[angle]);
  for (const {textile,x,y,pixels} of results) {
    const matches = pixels.filter(([r,g,b,a]) => a>245 &&
      (textile==='skirt' ? Math.max(r,g,b)<80 : Math.min(r,g,b)>70 && Math.max(r,g,b)-Math.min(r,g,b)<23));
    assert(pixels.length>0 && matches.length/pixels.length>=.9,
      `${size} ${angle}° ${textile} coverage at (${x},${y}): ${matches.length}/${pixels.length}`);
  }
}

async function readProjectedSamples(canvas, size, angle, points) {
  return canvas.evaluate((element, {points, size, angle}) => {
    const {width, height} = element;
    const image = element.getContext('2d').getImageData(0,0,width,height).data;
    const source = document.createElement('canvas');
    const target = document.createElement('canvas');
    source.width = target.width = width;
    source.height = target.height = height;
    const markers = source.getContext('2d');
    const projected = target.getContext('2d', {willReadFrequently:true});
    const paint = createAvatarBodyProjector(width, height);
    return points.map(([x, y, textile]) => {
      markers.clearRect(0,0,width,height);
      markers.fillRect(x-2,y-2,5,5);
      paint(projected, source, size, angle);
      const mask = projected.getImageData(0,0,width,height).data;
      const pixels = [];
      for (let i=0; i<mask.length; i+=4) {
        if (mask[i+3]<235) continue;
        pixels.push(Array.from(image.subarray(i,i+4)));
      }
      return {textile,x,y,pixels};
    });
  }, {points,size,angle});
}

async function checkGingham(canvas, size, angle, baseline) {
  const probes = angle===90 ? [[597,554,'air'],[566,682,'cloth'],[577,644,'cloth']] :
    [[449,521,'cloth'],[465,646,'cloth'],[474,669,'cloth']];
  const result = await readProjectedSamples(canvas,size,angle,probes);
  for (const [index,{textile,x,y,pixels}] of result.entries()) {
    const label = `${size} ${angle}° ${textile} at (${x},${y})`;
    assert(pixels.length>0,label);
    if (textile==='air') {
      assert(pixels.every(pixel => pixel[3]<24),'Opaque studio fringe: '+label);
    } else {
      assert(pixels.every(pixel => pixel[3]>245),'Gap next to forearm: '+label);
      if (baseline) {
        const stable = pixels.filter((rgba,i) =>
          rgba.every((value,c) => Math.abs(value-baseline[index].pixels[i][c])<4));
        assert(stable.length>=.9*pixels.length,'Bottom visible through shirt: '+label);
      }
    }
  }
  return result;
}

async function inspectSize(browser, size) {
  const page = await browser.newPage({ viewport: { width: 1220, height: 960 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const stage = page.locator('#stage');
  const canvas = page.locator('#avatar-turntable');
  const next = page.locator('#avatar-right');
  const reset = page.locator('#avatar-reset');
  const currentAngle = () => stage.getAttribute('data-angle').then(Number);
  const waitForAngle = angle => page.waitForFunction(value => {
    const s = document.querySelector('#stage');
    return s.dataset.angle === String(value) && !s.dataset.pendingAngle;
  }, angle);
  const equip = key => page.locator('#catalog .product[data-product-id="' + catalog.products[key].id + '"]').click();
  const waitForOutfit = keys => page.waitForFunction(value => {
    const s = document.querySelector('#stage');
    return s.dataset.worn.split(' ').sort().join(' ') === value && !s.dataset.pendingAngle;
  }, [...keys].sort().join(' '));

  try {
    await page.goto(url);
    await page.click('#wardrobe-tab');
    await reset.waitFor();
    await page.locator('#avatar-body-size label').filter({ has: page.locator('input[value="' + size + '"]') }).click();
    await page.waitForFunction(value => document.querySelector('#stage').dataset.bodySize === value, size);
    const directory = output && path.resolve(output, size);
    if (directory) await fs.mkdir(directory, { recursive: true });
    const capture = async (key, angle) => {
      if (!directory) return;
      const image = await canvas.evaluate(element => element.toDataURL('image/webp', .94));
      await fs.writeFile(path.join(directory, key + '-' + angle + '.webp'), Buffer.from(image.split(',')[1], 'base64'));
    };
    let captures = 0, frontViews = 0;
    const bareSoles = new Map();
    for (const key of Object.keys(catalog.products)) {
      for (const angle of angles) assert(manifest.reviewed[size][key]?.includes(angle), size + ' ' + key + ' lacks ' + angle);
      await reset.click();
      await equip(key);
      await waitForOutfit([key]);
      const supported = (await stage.getAttribute('data-available-angles')).split(' ').map(Number);
      for (const angle of angles) assert(supported.includes(angle), size + ' ' + key + ' unavailable at ' + angle);
      const start = await currentAngle();
      for (let step = 1; step <= supported.length; step++) {
        await next.click();
        const angle = supported[(supported.indexOf(start) + step) % supported.length];
        await waitForAngle(angle);
        if (angle === 0) {
          const front = page.locator('#paper-doll');
          assert(await front.isVisible());
          if (directory) await stage.screenshot({ path: path.join(directory, key + '-0.png') });
          frontViews++;
        }
        if (!angles.includes(angle)) continue;
        assert(await canvas.isVisible());
        if (key==='shoes16') bareSoles.set(angle,await soleStrip(canvas));
        assert.equal(await stage.getAttribute('data-worn'), key);
        assert.equal(await stage.getAttribute('data-body-size'), size);
        if ((key==='bottom14' && angle===270) || (key==='shoes0' && angle===180)) {
          const points = key==='bottom14' ? [[434,629,'hip'],[432,1029,'calf']] : [[542,1493,'heel']];
          for (const {pixels,textile} of await readProjectedSamples(canvas,size,angle,points)) {
            const clear = pixels.filter(pixel => pixel[3]<60);
            assert(pixels.length && clear.length>=.8*pixels.length,`Studio residue at ${size} ${textile}`);
          }
        }
        await capture(key, angle);
        captures++;
      }
    }
    const lightSamples = new Map();
    for (const [index, keys] of outfits.entries()) {
      await reset.click();
      for (const key of keys) await equip(key);
      await waitForOutfit(keys);
      const supported = [0,...angles];
      assert.equal(await stage.getAttribute('data-available-angles'), supported.join(' '));
      const start = supported.indexOf(await currentAngle());
      for (let step = 1; step <= supported.length; step++) {
        const angle = supported[(start + step) % supported.length];
        await next.click();
        await waitForAngle(angle);
        if (angle !== 0) {
          if (keys===balletWithSocks)
            assert.equal(await soleStrip(canvas),bareSoles.get(angle),`${size} ${angle}° sock beyond the red flat`);
          if (keys === sweatshirtOutfit) await checkSweatshirtCoverage(canvas, size, angle);
          if (angle!==180 && keys===ginghamLight) lightSamples.set(angle,await checkGingham(canvas,size,angle));
          if (angle!==180 && keys===ginghamDark) await checkGingham(canvas,size,angle,lightSamples.get(angle));
          await capture('outfit-' + (index+1), angle);
        }
      }
    }
    assert.deepEqual(errors, []);
    assert.equal(captures, Object.keys(catalog.products).length * angles.length);
    assert.equal(frontViews, Object.keys(catalog.products).length);
    console.log('PASS ' + size + ' ' + (frontViews + captures) + ' product-angle views and ' + outfits.length + ' layered outfits');
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_BROWSER_EXECUTABLE });
  try {
    await Promise.all(bodySizes.map(size => inspectSize(browser, size)));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
