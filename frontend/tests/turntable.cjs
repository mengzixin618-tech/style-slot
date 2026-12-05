const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.STYLE_SLOT_DEMO_URL || 'http://127.0.0.1:5173';
const out = process.env.STYLE_SLOT_RECORD_DIR;

async function save(name, uri) {
  if(out) await fs.writeFile(path.join(out,name+'.png'),Buffer.from(uri.split(',')[1],'base64'));
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE || undefined});
  try{
    let page=await browser.newPage({viewport:{width:1320,height:900}, reducedMotion:'reduce'});
    await page.goto(base+'/ai-fitting.html?practice=1&market=US&lang=zh');
    await page.waitForFunction(()=>typeof createWearableView==='function');
    const audit=await page.evaluate(async()=>{
      const root='./assets/ai-wardrobe/';
      const [catalog,index]=await Promise.all(['catalog.json','front-views/index.json'].map(
        f=>fetch(root+f).then(r=>r.json())));
      const view=createWearableView(index,file=>root+file,catalog.looks);
      const angles=[0,45,90,135,180,225,270,315];
      const sheets=[],details=[],reference=[];
      let samples=0;
      function board(w,h){
        const c=document.createElement('canvas');c.width=w;c.height=h;
        const ctx=c.getContext('2d');ctx.fillStyle='#edeae5';ctx.fillRect(0,0,w,h);
        return [c,ctx];
      }
      for(const character of catalog.characters){
        const looks=catalog.looks.filter(l=>l.model===character.id);
        const [sheet,ctx]=board(angles.length*83,looks.length*153);
        for(const [row,look] of looks.entries())for(const [col,angle] of angles.entries()){
          if(col===0)await view.preload(look);
          const c=await view.snapshot(look,angle/45);
          if(c.dataset.source!=='studio-photo')throw Error('Lost original photo '+look.id);
          const img=new Image();img.src=root+look.id+'-'+col+'.webp';await img.decode();
          const ref=document.createElement('canvas');ref.width=c.width;ref.height=c.height;
          const context=ref.getContext('2d');context.drawImage(img,0,0,c.width,c.height);
          const expected=context.getImageData(0,0,c.width,c.height).data;
          const actual=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          if(!actual.every((v,i)=>v===expected[i]))throw Error('Wrong photo at '+look.id+' '+angle);
          ctx.drawImage(c,col*83,row*153,79,145);
          ctx.fillStyle='#383b3b';ctx.font='10px sans-serif';
          ctx.fillText(look.id+' '+angle,col*83+1,row*153+151);
          if(look.id==='look03' && angle===135)reference.push(c.toDataURL());
          samples++;
        }
        sheets.push(sheet.toDataURL());
        const look=catalog.looks.find(l=>l.model===character.id);
        const [d,dc]=board(4*210,404);
        await view.preload(look);
        for(const [i,angle] of [0,91,133,247].entries()){
          const c=await view.snapshot(look,angle/45);dc.drawImage(c,i*210,0,210,404);
        }
        details.push(d.toDataURL());
      }
      const look=catalog.looks[0];
      const absent=look.id+'-7.webp';
      const limited=createWearableView(index,file=>file===absent?'data:image/webp;base64,AA==':root+file,catalog.looks);
      const fallback=await limited.snapshot(look,7);
      if(fallback.dataset.frame!=='0' || fallback.dataset.photoFile!==look.id+'-0.webp' ||
         limited.turntable(look)!=='front-only')throw Error('Missing frame did not fall back to front');
      return {sheets,details,reference,samples};
    });
    for(let i=0;i<4;i++){await save('turntable-all-'+i,audit.sheets[i]);await save('turntable-detail-'+i,audit.details[i]);}
    await save('turntable-noor-133',audit.reference[0]);
    assert.equal(audit.samples,320);
    console.log('PASS all 320 photographs and missing-angle fallback');
    const catalog=require('../assets/ai-wardrobe/catalog.json');
    for(let role=0;role<4;role++){
      if(role){
        await page.close(); page=await browser.newPage({viewport:{width:1320,height:900}});
        await page.goto(base+'/ai-fitting.html?practice=1&market=US&lang=zh');
      }
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.click('#characters [data-character="'+role+'"]');await page.click('#confirm-character');
      await page.evaluate(()=>{Math.random=()=>.03;});
      await page.click('#shuffle');await page.locator('#reveal-tags').waitFor();
      const tagFrames=[];
      for(let i=0;i<4;i++){
        await page.locator('.pack-tag').nth(i).click();
        const keys=await page.locator('.pack-tag').nth(i).locator('[data-product-key]').evaluateAll(els=>els.map(e=>e.dataset.productKey));
        await page.waitForFunction(({role,keys})=>{
          const c=document.querySelector('#fitting-progress');
          return c.dataset.characterId===String(role) && keys.every(k=>JSON.parse(c.dataset.items).includes(k));
        },{role,keys});
        tagFrames.push(await page.locator('#fitting-progress').evaluate(c=>{
          if(document.querySelector('.fitting-flight'))throw Error('Retail photo still visible on the fitted model');
          // A transparent gap between a new top and the previous trousers can
          // leave the figure joined only by its hands. Check the torso itself.
          const w=c.width,h=c.height,p=c.getContext('2d').getImageData(0,0,w,h).data;
          for(let y=Math.ceil(h*.37);y<h*.50;y++){
            let count=0;
            for(let x=Math.ceil(w*.40);x<w*.60;x++)if(p[4*(y*w+x)+3]>140)count++;
            if(count<18)throw Error('Open waist at row '+y+' after '+c.dataset.items);
          }
          return c.toDataURL();
        }));
        if(i===1){
          const current=await page.locator('#fitting-progress').getAttribute('data-items');
          await page.locator('#stage').scrollIntoViewIfNeeded();
          const box=await page.locator('#stage').boundingBox(),x=box.x+box.width*.7,y=box.y+box.height*.42;
          await page.mouse.move(x,y);await page.mouse.down();
          await page.mouse.move(x-box.width*133/360,y,{steps:24});await page.waitForTimeout(150);await page.mouse.up();
          await page.waitForFunction(()=>+document.querySelector('#fitting-progress').dataset.yaw===0);
          assert.equal(await page.locator('#fitting-progress').getAttribute('data-items'),current);
        }
        if(i===2){
          assert.equal(await page.locator('#fitting-progress').getAttribute('data-yaw'),'0');
          assert(await page.locator('#angles button').nth(3).isDisabled());
          await page.locator('#angles button').first().click();
          await page.waitForFunction(()=>+document.querySelector('#fitting-progress').dataset.yaw===0);
        }
      }
      const board=await page.evaluate(async frames=>{
        const c=document.createElement('canvas');c.width=800;c.height=386;
        const ctx=c.getContext('2d');ctx.fillStyle='#edeae5';ctx.fillRect(0,0,c.width,c.height);
        for(const [i,src] of frames.entries()){const img=new Image();img.src=src;await img.decode();ctx.drawImage(img,200*i,0,200,386);}
        return c.toDataURL();
      },tagFrames);
      await save('turntable-landings-'+role,board);
      const close=page.locator('#roast-dialog .close');
      await close.waitFor({timeout:12000});await close.click();
      const stage=page.locator('#stage');await stage.scrollIntoViewIfNeeded();
      const rect=await stage.boundingBox(),x=rect.x+rect.width*.75,y=rect.y+rect.height*.4;
      await page.mouse.move(x,y);await page.mouse.down();

      const nearby=new Map();
      for(const angle of [89,131,132,133,134,135,164,192,164,135,134,133,132,131,89,0]){
        await page.mouse.move(x-rect.width*angle/360,y);
        await page.waitForFunction(a=>Math.abs(+document.querySelector('#fitting-progress').dataset.yaw-a)<1,Math.round(angle/45)*45);
        if(angle>=131 && angle<=135) {
          const picture=await page.locator('#fitting-progress').evaluate(c=>c.toDataURL());
          if(nearby.has(135))assert.equal(picture,nearby.get(135),'Sub-frame dragging must preserve the same photograph');
          nearby.set(135,picture);
        }
      }
      await page.waitForTimeout(150);await page.mouse.up();
      await page.locator('#angles button').nth(7).click();
      await page.waitForFunction(()=>+document.querySelector('#fitting-progress').dataset.yaw===315);
      await page.mouse.move(x,y);await page.mouse.down();
      for(const [offset,angle] of [[20,315],[25,0],[68,45],[44,0],[20,315]]){
        await page.mouse.move(x-rect.width*offset/360,y);
        await page.waitForFunction(a=>{
          const yaw=Number(document.querySelector('#fitting-progress').dataset.yaw);
          return Math.min(Math.abs(yaw-a),360-Math.abs(yaw-a))<.9;
        },angle);
      }
      await page.mouse.up();
      assert.equal(await stage.getAttribute('data-character-id'),String(role));
      console.log(catalog.characters[role].name.en,'four tag landings + slow reversible drag');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
