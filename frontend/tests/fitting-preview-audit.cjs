const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.STYLE_SLOT_DEMO_URL || 'http://127.0.0.1:5173';

(async () => {
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE || undefined});
  try {
    const page = await browser.newPage();
    await page.goto(base + '/ai-fitting.html?practice=1&market=US');
    await page.waitForFunction(() => typeof createWearableView === 'function');
    const results = await page.evaluate(async () => {
      const root = './assets/ai-wardrobe/';
      const [catalog, index] = await Promise.all(['catalog.json','front-views/index.json'].map(
        file => fetch(root+file).then(response => response.json())));
      const keys = Object.keys(catalog.products);
      const view = createWearableView(index,file => root+file,catalog.looks);
      const failures = [];
      let samples = 0;
      function pixels(canvas) {
        return canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      }
      function difference(a,b) {
        let changed = 0;
        for(let i=0;i<a.length;i+=4) {
          if(Math.abs(a[i+3]-b[i+3])>15 || (a[i+3]>100 &&
              Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>28)) changed++;
        }
        return changed;
      }
      for(const role of catalog.characters) {
        await view.preload({model:role.id,items:[]});
        const model=role.id;
        const basePixels=pixels(await view.snapshot({model,items:[]},0));
        for(const key of keys) {
          const selection={model,items:[key]};
          if(!index.slots[key] || !(index.positions[key] || index.positions[model+'-'+key])) { failures.push('missing '+key);continue; }
          const front=pixels(await view.snapshot(selection,0));
          const side=await view.snapshot(selection,7);
          if(side.dataset.frame!=='0' || difference(front,pixels(side)))failures.push('invalid fallback for '+key+' on '+model);
          if(difference(basePixels,front)<120)failures.push('no visible change for '+key+' on '+model);
          samples++;
        }
        await view.preload({model,items:['acc3','top4','bottom1']});
        const a=await view.snapshot({model,items:['acc3','top4','bottom1']},2.5);
        const b=await view.snapshot({model,items:['bottom1','acc3','top4']},2.5);
        if(difference(pixels(a),pixels(b))) failures.push('order depended on gesture '+model);
      }
      return {models:catalog.characters.length,products:keys.length,samples,failures};
    });
    assert.deepEqual(results.failures,[]);
    console.log('PASS wearable images',JSON.stringify(results));
  } finally { await browser.close(); }
})().catch(error=>{ console.error(error);process.exitCode=1; });
