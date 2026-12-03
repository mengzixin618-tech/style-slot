// Regenerate the shop artwork from the same GLB files and cameras as the game.
// Start the demo, then run this script with Playwright available to Node.
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('playwright');

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_BROWSER_EXECUTABLE || undefined,
    args: process.env.STYLE_SLOT_SOFTWARE_GL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []
  });
  try {
    const page = await browser.newPage({viewport: {width: 1200, height: 900}});
    const url = process.env.STYLE_SLOT_PREVIEW_URL || 'http://127.0.0.1:5174/';
    await page.goto(new URL('index.html?demo=1&lang=zh', url).href);
    await page.waitForSelector('#model[data-rendered="true"]', {timeout: 90000});
    const assets = path.resolve(__dirname, '../frontend/assets');
    await fs.mkdir(path.join(assets,'products/detail'),{recursive:true});
    await page.exposeFunction('saveStill', async (file, data) => {
      await fs.writeFile(path.join(assets, file + '.webp'), Buffer.from(data.split(',')[1], 'base64'));
    });
    await page.evaluate(async () => {
      const {createFashionStudio, createProductStudio} = await import('/fashion-3d.js');
      const {loadCatalog, featured} = await import('/storefront.js');
      const {itemAt} = await import('/wardrobe.js');
      const {fitAccessories,accessoryProducts} = await import('/accessories.js');
      const catalog = await loadCatalog();
      const outfit = featured.map((id, i) => itemAt(i, id));
      const studio = createProductStudio(document.createElement('canvas'));
      const thumb = document.createElement('canvas');
      thumb.width=560; thumb.height=660;
      const painter=thumb.getContext('2d');
      painter.imageSmoothingQuality='high';
      for (const [slot, name] of ['top', 'bottom', 'shoes', 'accessories'].entries()) {
        for (const product of catalog[name]) {
          const items = [...outfit];
          if (slot < 3) items[slot] = itemAt(slot, product.item_id);
          const accessory=accessoryProducts[product.item_id];
          const angle = ({C031:1.03,C035:.83})[product.item_id] ?? (slot === 2 ? .56 : slot === 3 ? .10 : .19);
          const photo=await studio.draw(items,slot,fitAccessories(),1568,1848,angle,accessory);
          await window.saveStill('products/detail/'+product.item_id,photo);
          const bitmap=await createImageBitmap(await (await fetch(photo)).blob());
          painter.drawImage(bitmap,0,0,thumb.width,thumb.height);
          bitmap.close();
          await window.saveStill('products/'+product.item_id,thumb.toDataURL('image/webp',.93));
        }
      }
      const figure = createFashionStudio(document.createElement('canvas'));
      for (const id of ['kenji', 'aisha', 'mei']) {
        await figure.setLook(outfit, fitAccessories(), id);
        await window.saveStill('looks/' + id, figure.render(256, 300, 'face', -9, 1, false).toDataURL('image/webp', .92));
      }
      await window.saveStill('looks/editorial', figure.render(1000, 920, 'full', 0, 1, false).toDataURL('image/webp', .93));
    });
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
