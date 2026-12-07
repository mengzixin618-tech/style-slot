const assert = require('node:assert/strict');

async function viewOutfitCard(page) {
  await page.locator('#prize-dialog[open], #roast-dialog[open]').waitFor();
  const prize = page.locator('#prize-dialog[open]');
  let prizeId = null;
  if (await prize.isVisible()) {
    prizeId = await prize.locator('[data-prize]').getAttribute('data-prize');
    await prize.locator('#prize-continue').click();
  }
  await page.locator('#roast-dialog[open]').waitFor();
  assert.equal(await page.locator('#roast-dialog [data-prize]').count(), 0);
  return prizeId;
}

async function inspectTags(page) {
  const action = page.locator('#reveal-tags');
  await action.waitFor();
  const cards = page.locator('#pack-tags .pack-tag');
  assert.equal(await cards.count(), 4);
  assert.deepEqual(await cards.locator('.tag-cover').allTextContents(), Array(4).fill('SHEIN'));
  assert.equal(await page.locator('.pack-tag[data-flipped]').count(), 0);
  const first=cards.first();
  await first.scrollIntoViewIfNeeded();
  const rect=await first.boundingBox();
  const midX=rect.x+rect.width/2, midY=rect.y+rect.height/2;
  await page.mouse.move(midX,midY);
  await page.mouse.down();
  const hint=page.locator('#sweep-hint');
  assert(await hint.isVisible());
  for(let i=0;i<4;i++){
    const box=await cards.nth(i).boundingBox();
    await page.mouse.move(box.x+box.width*.72,midY,{steps:3});
    if(i<3)assert.equal(await page.locator('.pack-tag[data-flipped]').count(),i+1);
  }
  await page.mouse.up();
  assert(await hint.isHidden());
  return viewOutfitCard(page);
}
module.exports = {inspectTags,viewOutfitCard};
