const {inspectTags} = require('./inspect-tags.cjs');
// Additional browser checks run with the isolated campaign server from merchandising.cjs.
const assert=require('node:assert/strict');
module.exports=async function checkUI({base,ctx,player,text}){
  await player.goto(base+'/demo.html?market=MX&practice=1#game');
  await text(player,'#chance','2');
  await player.goto(base+'/demo.html?market=MX&practice=1#studio');
  await player.fill('#limit','4');await player.click('#editor button[type=submit]');await player.click('#publish');
  await text(player,'#live-version','V2');
  await player.locator('.test-panel summary').click();
  await player.selectOption('#scenario','timeout');
  await text(player,'#studio-note','已设置');
  await player.click('#to-game');await text(player,'#chance','4');
  const offers=player.locator('#campaign-offers');
  await player.click('#prize-drawer summary');
  assert(await offers.isVisible());
  assert.equal(await offers.locator('.coupon-demo').count(),1);
  assert.equal(await offers.locator('.coupon-row').count(),1);
  assert.match(await offers.locator('.coupon-stock').innerText(),/20/);
  await player.click('#shuffle');
  await player.locator('#status[data-tone="error"]').waitFor();
  assert(await player.locator('#shuffle').isEnabled());
  await player.click('#shuffle');
  await player.locator('#reveal-tags').waitFor();
  assert(await offers.isVisible());
  const cards=player.locator('#pack-tags .pack-tag');
  assert.equal(await cards.count(),4);
  await player.click('#dexBtn');
  await player.locator('#dex-dialog').waitFor();
  await player.locator('#dex-items button.dex-tile').first().click();
  assert(await player.locator('#try').isDisabled());
  await player.locator('#detail .close').click();
  await player.locator('#dex-dialog .close').click();
  await player.click('#trophy-btn');
  assert.equal(await player.locator('#trophy-list [data-trophy-id=first]').getAttribute('data-unlocked'),'true');
  await player.locator('#trophy-dialog .close').click();
  assert.equal(await player.locator('#pack-tags .pack-tag[data-flipped]').count(),0);
  await inspectTags(player);await text(player,'#chance','3');
  await player.locator('#roast-dialog .close').click();
  const baseLayer=player.locator('#paper-doll .layer-base-model');
  await baseLayer.evaluate(image=>image.decode());
  assert.equal(await baseLayer.getAttribute('src'),'/assets/ai-wardrobe/base-model-cutout.webp');
  assert.equal(await player.locator('#stage canvas:visible').count(),0);
  if(process.env.STYLE_SLOT_OFFLINE_HTML){
    const offline=await ctx.newPage();
    const network=[];
    offline.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
    await offline.goto(require('node:url').pathToFileURL(process.env.STYLE_SLOT_OFFLINE_HTML).href);
    await text(offline,'#intro','40');await offline.click('#characters [data-character="0"]');await offline.click('#confirm-character');
    await offline.click('#save');
    assert.equal(await offline.locator('#stage').getAttribute('data-character-id'),'0');
    const sources=await offline.locator('#paper-doll img:not([data-slot])').evaluateAll(async images=>{
      await Promise.all(images.map(image=>image.decode()));
      return images.map(image=>image.src.split(';',1)[0]);
    });
    assert.deepEqual(sources,['data:image/webp','data:image/png']);
    assert(await offline.locator('#campaign').isHidden());assert.deepEqual(network,[]);
  }
};
