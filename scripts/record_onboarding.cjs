// Run the standalone frontend on port 5174 before recording.
// Optional environment: PLAYWRIGHT_MODULE, PLAYWRIGHT_BROWSER_EXECUTABLE,
// FFMPEG (a full build with libx264 and libwebp), STYLE_SLOT_DEMO_URL,
// STYLE_SLOT_PRIZE_URL (full frontend with a backend on port 8000).
// Positional filters: device (desktop|mobile|all), comma-separated language keys or all, comma-separated clips.
// --check-layout exercises the selected clips without writing video or poster files.
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

const localPlaywright = path.join(os.tmpdir(), 'style-slot-playwright/node_modules/playwright');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || (fs.existsSync(localPlaywright) ? localPlaywright : 'playwright'));
const chrome = path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe');
const executablePath = process.env.PLAYWRIGHT_BROWSER_EXECUTABLE || (fs.existsSync(chrome) ? chrome : undefined);
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const base = process.env.STYLE_SLOT_DEMO_URL || 'http://127.0.0.1:5174';
const prizeBase = process.env.STYLE_SLOT_PRIZE_URL || 'http://127.0.0.1:5173';
const frontend = path.resolve(process.env.STYLE_SLOT_RECORD_FRONTEND || path.join(__dirname,'../frontend'));
const output = path.resolve(process.env.STYLE_SLOT_RECORD_OUTPUT || path.join(frontend,'assets/onboarding/v1'));
const wardrobe = require(path.join(frontend,'assets/ai-wardrobe/catalog.json'));
const clips = ['1','2a','2b','3a','3b','4','5'];
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function encode(args) {
  const result = spawnSync(ffmpeg, ['-hide_banner','-loglevel','error','-y', ...args], {encoding:'utf8',windowsHide:true});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error(result.stderr);
}

async function recording(page, client, crop, size, destination, label, action) {
  await page.evaluate(()=>{window.recordMotion=[];});
  const frames=[];
  let firstFrame;
  const started=new Promise(resolve=>{firstFrame=resolve;});
  function frame(event) {
    void client.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
    frames.push({image:event.data,time:event.metadata.timestamp});
    firstFrame();
  }
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'style-slot-frames-'));
  try {
    client.on('Page.screencastFrame',frame);
    await client.send('Page.startScreencast',{format:'jpeg',quality:88,everyNthFrame:1});
    let endedAt;
    try {
      await Promise.race([started,page.waitForTimeout(5000).then(()=>assert(frames.length,'Capture did not start'))]);
      await pause(550);
      await action();
      endedAt=(performance.timeOrigin+performance.now())/1000;
    } finally {
      await client.send('Page.stopScreencast');
      client.off('Page.screencastFrame',frame);
    }
    assert(frames.length>=6, 'Too few captured frames');
    const duration=endedAt-frames[0].time;
    const {ranges,diagnostics}=await page.evaluate(()=>({ranges:window.recordMotion,diagnostics:window.captureDiagnostics}));
    const intervals=frames.slice(1).flatMap((entry,i)=>{
      const before=frames[i].time;
      const gap=Math.max(0,...ranges.map(([from,to])=>Math.min(to,entry.time)-Math.max(from,before)));
      return gap>0?[{gap,at:before-frames[0].time}]:[];
    });
    assert(intervals.length>0,'No motion captured');
    const fps=intervals.length/intervals.reduce((total,frame)=>total+frame.gap,0);
    const maxGap=1000*Math.max(...intervals.map(frame=>frame.gap));
    const relative=items=>items.map(([time,value])=>[+(time-frames[0].time).toFixed(3),value]);
    const metrics={...label,fps:+fps.toFixed(2),maxGapMs:+maxGap.toFixed(1),seconds:+duration.toFixed(2),events:relative(diagnostics.events)};
    console.log(JSON.stringify(metrics));
    const stalls=intervals.filter(frame=>frame.gap>.09);
    if(stalls.length){
      console.log(JSON.stringify({paintGaps:relative(diagnostics.paintGaps),longTasks:relative(diagnostics.longTasks)}));
    }
    assert(fps>=29 && !stalls.length,'Capture missed the 30 fps quality target: '+JSON.stringify(stalls));
    const lines=['ffconcat version 1.0'];
    const fileName=i=>'frame-'+i+'.jpg';
    for(const [i,entry] of frames.entries()){
      fs.writeFileSync(path.join(temp,fileName(i)),Buffer.from(entry.image,'base64'));
      lines.push("file '"+fileName(i)+"'");
      lines.push('option framerate 1000');
      const interval=i+1<frames.length?frames[i+1].time-entry.time:Math.max(.04,endedAt-entry.time);
      lines.push('duration '+Math.max(.001,interval).toFixed(6));
    }
    lines.push("file '"+fileName(frames.length-1)+"'");
    lines.push('option framerate 1000');
    const manifest=path.join(temp,'frames.txt');
    fs.writeFileSync(manifest,lines.join('\n')+'\n');
    const [w,h]=size;
    const fit='scale='+w+':'+h+':force_original_aspect_ratio=decrease:force_divisible_by=2:in_range=full:out_range=limited,pad='+w+':'+h+':(ow-iw)/2:(oh-ih)/2:color=white';
    const filter=[crop?'crop='+crop.join(':'):'crop=iw-16:ih-16:0:0',fit,'setsar=1','fps=30'].join(',');
    const movie=path.join(temp,'clip.mp4'), poster=path.join(temp,'poster.webp');
    encode(['-f','concat','-safe','0','-i',manifest,'-vf',filter,'-an',
      '-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p','-color_range','tv','-movflags','+faststart',movie]);
    encode(['-i',movie,'-frames:v','1','-c:v','libwebp','-quality','85',poster]);
    assert(fs.statSync(movie).size>0&&fs.statSync(poster).size>0);
    fs.mkdirSync(path.dirname(destination),{recursive:true});
    fs.copyFileSync(movie,destination+'.mp4');
    fs.copyFileSync(poster,destination+'.webp');
    console.log(JSON.stringify({...metrics,size,mp4Bytes:fs.statSync(movie).size,webpBytes:fs.statSync(poster).size}));
  } finally {
    for(const file of fs.readdirSync(temp))fs.unlinkSync(path.join(temp,file));
    fs.rmdirSync(temp);
  }
}

async function record(browser, device, lang, locale, clip, checkLayout) {
  const mobile=device==='mobile';
  const grandPrize=clip==='3a'||clip==='3b';
  const viewport=mobile?{width:390,height:844}:{width:1280,height:800};
  const context=await browser.newContext({viewport,locale,hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1});
  const page=await context.newPage();
  page.setDefaultTimeout(8500);
  const client=await context.newCDPSession(page);
  const ui=selector=>page.locator(selector);
  const errors=[];
  let winHeading;
  page.on('pageerror',error=>errors.push(error.message));
  const mark=(x,y,pressed=false,duration=0)=>page.evaluate(async({x,y,pressed,duration})=>{
    const pointer=document.querySelector('#record-cursor');
    const from=pointer.position||{x,y};
    pointer.dataset.pressed=String(pressed);
    const place=(left,top)=>{pointer.style.transform='translate('+left+'px,'+top+'px)';};
    if(duration){
      const start=performance.now();
      const clock=()=> (performance.timeOrigin+performance.now())/1000;
      const motionStart=clock();
      await new Promise(resolve=>{
        function frame(now){
          const progress=Math.min(1,(now-start)/duration);
          const mix=progress*progress*(3-2*progress);
          place(from.x+(x-from.x)*mix,from.y+(y-from.y)*mix);
          if(progress<1)requestAnimationFrame(frame);else resolve();
        }
        requestAnimationFrame(frame);
      });
      window.recordMotion.push([motionStart,clock()]);
    }else place(x,y);
    pointer.position={x,y};
  },{x,y,pressed,duration});
  async function point(locator, scroll=true){
    if(scroll)await locator.scrollIntoViewIfNeeded();
    const box=await locator.boundingBox();
    assert(box,'Missing control '+locator);
    return [Math.round(box.x+box.width/2),Math.round(box.y+box.height/2)];
  }
  async function click(locator,{hover=250,visualOnly=false,move=260,settle=.23}={}){
    const [x,y]=await point(locator);
    await mark(x,y,false,move);
    if(!mobile)await page.mouse.move(x,y);
    await pause(hover);
    const pressedAt=Date.now()/1000;
    await mark(x,y,true);
    await pause(160);
    if(!visualOnly){
      if(mobile)await locator.tap();
      else await locator.click();
    }
    await mark(x,y);
    if(move!==0)await page.evaluate(({pressedAt,settle})=>window.recordMotion.push([pressedAt,Date.now()/1000+settle]),{pressedAt,settle});
  }
  const fast={hover:0,move:0};
  async function character(teaching=false){
    await click(ui('#characters [data-character="0"]'),teaching?undefined:fast);
    if(teaching)await pause(350);
    await click(ui('#confirm-character'),teaching?{settle:.5}:fast);
    await ui('#shuffle:enabled').waitFor();
    if(!teaching)await ui('#character-picker').waitFor({state:'hidden'});
  }
  async function alignPack() {
    if(!mobile)return;
    await ui('#pack-view').evaluate(element=>{
      const sticky=document.querySelector('header').offsetHeight+document.querySelector('.mode-bar').offsetHeight;
      scrollBy(0,element.getBoundingClientRect().top-sticky-12);
    });
  }
  async function openByButton(teaching=false){
    await click(ui('#shuffle'),teaching?undefined:fast);
    await ui('#reveal-tags').waitFor();
  }
  async function pull(){
    // Home faces the ribbon forward. The touch release uses the same gesture as the player.
    const grip=ui('#ribbon-grip');
    const [x,y]=await point(grip,false);
    const sendTouch=(type,points)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    await mark(x,y);
    await pause(250);
    await mark(x,y,true);
    if(mobile)await sendTouch('touchStart',[{x,y}]);
    else{await page.mouse.move(x,y);await page.mouse.down();}
    const threshold=Number(await ui('#pack-view').getAttribute('data-ribbon-threshold'));
    assert(threshold>0,'The ribbon tail did not capture the gesture');
    const pulledAt=Date.now()/1000;
    const start=performance.now();
    const steps=20, duration=670;
    for(let i=1;i<=steps;i++){
      const remaining=start+i*(duration/steps)-performance.now();
      if(remaining>0)await pause(remaining);
      const next=Math.min(viewport.width-3,Math.round(x+threshold*1.18*i/steps));
      await mark(next,y,true);
      if(mobile)await sendTouch('touchMove',[{x:next,y}]);else await page.mouse.move(next,y);
    }
    if(mobile)await sendTouch('touchEnd',[]);else await page.mouse.up();
    await page.evaluate(start=>{
      const end=Date.now()/1000;
      window.recordMotion.push([start,end]);
      window.captureDiagnostics.events.push([start,'ribbon pull start'],[end,'ribbon pull end']);
    },pulledAt);
    await mark(Math.min(viewport.width-3,Math.round(x+threshold*1.18)),y);
    await ui('#reveal-tags').waitFor();
  }
  async function openCard(){
    await click(ui('#reveal-tags'),fast);
    await ui('#roast-dialog[open]').waitFor();
  }
  async function showGrandPrize(){
    await ui('.prize-emission[data-prize="T1_PRODUCT"] .launched-ticket').waitFor();
    assert.equal(await ui('.pack-tag[data-flipped="true"]').count(),4);
    await ui('#prize-dialog[open] [data-prize="T1_PRODUCT"] .reward-ticket').waitFor();
    await ui('#prize-dialog[open]:not([data-engraving]) #prize-continue').waitFor();
    assert.equal(await ui('#prize-heading').textContent(),winHeading);
    assert(await ui('#prize-continue').textContent(),'Missing localized prize action');
  }
  try {
    if(grandPrize){
      // Add the recording language to this session only. Keep the service and the award effects live.
      await context.route('**/api/game/state?*',async route=>{
        if(new URL(route.request().url()).searchParams.get('activity_id')!=='us_style_slot_v11')return route.continue();
        const response=await route.fetch();
        if(!response.ok())return route.fulfill({response});
        const state=await response.json();
        state.config.locales=[...new Set([...state.config.locales,locale])];
        await route.fulfill({response,json:state});
      });
      // A preview run plays the real T1 effects without consuming an activity draw.
      await page.goto(prizeBase+'/ai-fitting.html?activity_id=us_style_slot_v11&prize_preview=1&preview_tier=T1_PRODUCT&lang='+encodeURIComponent(locale));
      await page.addStyleTag({content:'#preview-tier-field,#character-preview-tiers,#prize-drawer { display:none !important }'});
      const guide=ui('dialog.onboarding');
      await Promise.race([guide.waitFor(),ui('#character-picker[open]').waitFor()]);
      if(await guide.isVisible())await guide.locator('.guide-close').click();
      await ui('input[name="preview-prize"][value="T1_PRODUCT"]:checked').waitFor({state:'attached'});
    }else await page.goto(base+'/ai-fitting.html?practice=1&lang='+encodeURIComponent(locale));
    await ui('#characters [data-character="0"]').waitFor();
    const layout=await page.evaluate(async()=>{
      const {recordingLanguage}=await import('/onboarding.js');
      const root=document.documentElement;
      return {language:root.lang,assetLanguage:recordingLanguage(root.lang),direction:root.dir,
        packDirection:getComputedStyle(document.querySelector('#pack-view')).direction};
    });
    assert.equal(layout.assetLanguage,lang,'Player resolved a different recording language');
    assert.equal(layout.direction,['ar','he'].includes(lang)?'rtl':'ltr');
    assert.equal(layout.packDirection,'ltr');
    if(grandPrize){
      winHeading=await page.evaluate(async lang=>{
        const {fittingText}=await import('/fitting-language.js');
        return fittingText(document.documentElement.lang,'winHeading')||{zh:'恭喜中奖',en:'You won!'}[lang];
      },lang);
      assert(winHeading,'Missing localized prize heading for '+locale);
    }
    // Make the standalone demo take the same no-prize path for each language.
    if(!grandPrize)await page.evaluate(async()=>{
      const {setScenario}=await import('/game-api.js');
      await setScenario('miss');
    });
    await page.evaluate(({grandPrize,winHeading})=>{
      window.recordMotion=[];
      const stage=document.querySelector('#pack-view');
      const now=()=> (performance.timeOrigin+performance.now())/1000;
      const diagnostics=window.captureDiagnostics={events:[],paintGaps:[],longTasks:[]};
      document.querySelector('#confirm-character').addEventListener('click',()=>diagnostics.events.push([now(),'confirm character']));
      if(grandPrize){
        new MutationObserver(records=>{
          for(const {target} of records){
            if(target.matches('.pack-tag[data-flipped="true"]'))diagnostics.events.push([now(),'tag flipped']);
          }
        }).observe(stage,{subtree:true,attributes:true,attributeFilter:['data-flipped']});
        const dialog=document.querySelector('#prize-dialog');
        new MutationObserver(()=>{
          if(!dialog.open)return;
          // Use the player-facing title in the tutorial while the draw stays in preview mode.
          dialog.querySelector('#prize-heading').textContent=winHeading;
          diagnostics.events.push([now(),'prize dialog']);
        }).observe(dialog,{attributes:true,attributeFilter:['open']});
      }
      const heartbeat=document.createElement('div');
      heartbeat.id='record-heartbeat';
      new PerformanceObserver(list=>{
        for(const entry of list.getEntries())diagnostics.longTasks.push([(performance.timeOrigin+entry.startTime)/1000,Math.round(entry.duration)]);
      }).observe({type:'longtask'});
      let prior,previousMarker;
      function paint(time){
        if(prior&&time-prior>70)diagnostics.paintGaps.push([(performance.timeOrigin+prior)/1000,Math.round(time-prior)]);
        prior=time;
        const marker=Math.floor(time/25)%2;
        if(marker!==previousMarker)heartbeat.style.background=marker?'#fff':'#000';
        previousMarker=marker;
        requestAnimationFrame(paint);
      }
      requestAnimationFrame(paint);
      let opening,flight;
      new MutationObserver(()=>{
        if(stage.dataset.state==='turning'&&opening===undefined){opening=now();diagnostics.events.push([opening,'turning']);}
        if(stage.dataset.state==='inspect'&&opening!==undefined){
          window.recordMotion.push([opening,now()]);
          diagnostics.events.push([now(),'inspect']);
          opening=undefined;
        }
        if(stage.querySelector('.prize-emission')&&flight===undefined){
          flight=now();
          diagnostics.events.push([flight,'prize flight']);
        }
        else if(flight!==undefined&&!stage.querySelector('.prize-emission')){
          window.recordMotion.push([flight,now()]);
          flight=undefined;
        }
      }).observe(stage,{childList:true,attributes:true,attributeFilter:['data-state'],subtree:true});
      const pointer=document.createElement('div');
      pointer.id='record-cursor';
      pointer.setAttribute('aria-hidden','true');
      pointer.style.cssText='position:fixed;top:0;left:0;width:22px;height:26px;pointer-events:none;z-index:2147483647;transform:translate(-40px,-40px)';
      pointer.innerHTML='<i></i><svg viewBox="0 0 22 26" width="22" height="26"><path d="M2 2 2 21l5-4 4 7 4-2-4-7 7-1Z" fill="#111111" stroke="#FFFFFF" stroke-width="1.8" stroke-linejoin="round"/></svg>';
      const style=document.createElement('style');
      style.textContent=`
        #record-cursor svg{position:relative;transform-origin:2px 2px;filter:drop-shadow(0 2px 4px rgba(0,0,0,.32))}
        #record-cursor[data-pressed=true] svg{transform:scale(.88)}
        #record-cursor i{position:absolute;top:-7px;left:-7px;width:18px;height:18px;opacity:0;border-radius:50%;border:1px solid #fff;box-shadow:0 0 0 1px #0006}
        #record-cursor[data-pressed=true] i{animation:record-press 160ms ease-out both}
        @keyframes record-press{0%{opacity:.9;transform:scale(.65)}100%{opacity:0;transform:scale(1.7)}}
        #record-heartbeat{position:fixed;right:0;bottom:0;width:16px;height:16px;pointer-events:none;z-index:2147483647}
      `;
      document.head.append(style);
      // An overlay in the active modal remains above its native backdrop.
      document.body.append(heartbeat);
      function place(){(document.querySelector('dialog[open]')||document.body).append(pointer);}
      new MutationObserver(place).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
      place();
    },{grandPrize,winHeading});
    if(clip!=='1')await character();
    const compact=/^[23]/.test(clip);
    if(compact)await alignPack();
    await ui('#pack-rotation[data-renderer="three"][data-warmed="true"]').waitFor();
    const renderer=await ui('#pack-rotation').evaluate(canvas=>{
      const gl=canvas.getContext('webgl2');
      const info=gl?.getExtension('WEBGL_debug_renderer_info');
      return info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    });
    assert(renderer&&!/swiftshader|llvmpipe|basic render|software/i.test(renderer),'Hardware WebGL is required: '+renderer);
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll('#stage img[src]')].map(image=>image.decode()));
      // Let the decoded fitting background and warmed bag reach the compositor.
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    if(clip.startsWith('2')||grandPrize){
      // Exercise the moving bag, Bloom and tag materials in this context before recording.
      await openByButton();
      if(grandPrize){
        await click(ui('#reveal-tags'),fast);
        await ui('#prize-dialog[open] #prize-continue').click();
        await ui('#roast-dialog[open]').waitFor();
      }else await openCard();
      await ui('#roast-dialog .close').click();
      await ui('#pack-view[data-state="idle"]').waitFor();
      await ui('#shuffle:enabled').waitFor();
    }
    if(compact){
      await alignPack();
      if(clip==='2a'){
        await ui('#pack-view').press('Home');
        await page.waitForFunction(()=>document.querySelector('#pack-view').dataset.face==='front');
        await ui('#pack-view').blur();
      }
      if(clip[0]==='3'){await openByButton();await alignPack();}
    }
    if(clip==='4'&&mobile){
      // Decode the first wardrobe images before capture to keep filtering responsive.
      await ui('#wardrobe-tab').tap();
      await ui('#filters button').nth(1).tap();
      await ui('#catalog .product').first().scrollIntoViewIfNeeded();
      await page.evaluate(async()=>{
        const images=Array.from(document.querySelectorAll('#catalog img')).slice(0,12);
        for(const image of images)image.loading='eager';
        await Promise.allSettled(images.map(image=>image.decode()));
      });
      await ui('#filters button').first().tap();
      await ui('#pack-tab').tap();
      await alignPack();
    }
    if(clip==='5'){
      await alignPack();
      await openByButton();
      await openCard();
      await pause(380);
    }

    const box=compact?await ui('#pack-view').boundingBox():null;
    const crop=box&&(mobile||!grandPrize)?(mobile?[390,350,0,Math.min(viewport.height-350,Math.max(0,Math.round(box.y)+(clip==='3a'?0:38)))]:
      [704,440,Math.min(576,Math.max(0,Math.round(box.x)-12)),Math.max(0,Math.round(box.y)-14)]):null;
    if(crop&&grandPrize){
      // Keep the result dialog in the same crop as the tags throughout the transition.
      const [width,height,left,top]=crop;
      const scale=.73;
      const maxHeight=Math.floor((height-20)/scale);
      await page.addStyleTag({content:`body > #prize-dialog{inset:auto;top:${top+height/2}px;left:${left+width/2}px;margin:0;translate:-50% -50%;scale:${scale};max-height:${maxHeight}px}`});
    }
    const size=mobile?(compact?[390,350]:[360,630]):[800,500];
    const actions={
      '1':()=>character(true),
      '2a':pull,
      '2b':()=>openByButton(true),
      '3a':async()=>{
        const tags=ui('.pack-tag');
        for(let i=0;i<4;i++){await click(tags.nth(i),{settle:.54});if(i<3)await pause(350);}
        await showGrandPrize();
      },
      '3b':async()=>{
        await click(ui('#reveal-tags'),{settle:.86});
        await showGrandPrize();
      },
      '4':async()=>{
        await click(ui('#wardrobe-tab'));
        await ui('#catalog .product').first().waitFor();
        await pause(550);
        await click(ui('#filters button').nth(1));
        await pause(550);
        const product=ui('#catalog [data-product-id="'+wardrobe.products.top5.id+'"]');
        await click(product);
        await ui('#stage[data-look-id*="top5"]').waitFor();
        if(mobile)await ui('#stage').evaluate(element=>element.scrollIntoView({block:'center'}));
        await pause(900);
        await click(ui('#avatar-right'));
        await page.waitForFunction(()=>document.querySelector('#stage').dataset.angle!=='0');
        await pause(900);
        await click(product);
        if(mobile)await ui('#stage').evaluate(element=>element.scrollIntoView({block:'center'}));
        await pause(900);
      },
      '5':async()=>{
        for(const [selector,hold] of [['#roast-save',650],['#roast-export',650],['#roast-share',1000]]){
          await click(ui(selector),{visualOnly:true});
          await pause(hold);
        }
      },
    };
    const destination=path.join(output,device,lang,clip);
    const startControl={
      '1':'#characters [data-character="0"]','2a':'#ribbon-grip','2b':'#shuffle',
      '3a':'.pack-tag','3b':'#reveal-tags','4':'#wardrobe-tab','5':'#roast-save',
    };
    const [x,y]=await point(ui(startControl[clip]).first(),false);
    const offset=['2b','3b','4','5'].includes(clip)?(layout.direction==='rtl'?28:-28):0;
    await mark(x+offset,y+(offset?14:0));
    if(checkLayout){
      const [width,height,left,top]=crop||[viewport.width-16,viewport.height-16,0,0];
      const inside=([px,py])=>px>=left&&px<left+width&&py>=top&&py<top+height;
      assert(inside([x,y]),'Opening control is outside the recording');
      if(grandPrize){
        const tags=await ui('.pack-tag').all();
        assert.equal(tags.length,4);
        for(const tag of tags)assert(inside(await point(tag,false)),'Tag is outside the recording');
      }
      await actions[clip]();
      if(clip==='2a'){
        const cursor=await ui('#record-cursor').evaluate(node=>node.position);
        assert(cursor.x>x&&inside([cursor.x,cursor.y]),'Ribbon endpoint must remain within the recording');
      }
      assert.deepEqual(errors,[]);
      const prizeText=grandPrize?await ui('#prize-dialog').innerText():undefined;
      console.log(JSON.stringify({device,lang,locale,clip,renderer,...layout,crop,openingControl:[x,y],prizeText}));
      return;
    }
    await recording(page,client,crop,size,destination,{device,lang,clip,renderer},async()=>{
      await actions[clip]();
      if(clip!=='4'&&clip!=='5')await pause(1000);
    });
    assert.deepEqual(errors,[]);
  } finally {await context.close();}
}

async function main(){
  const {recordingLanguages}=await import(pathToFileURL(path.join(frontend,'onboarding.js')).href);
  const {intlTag}=await import(pathToFileURL(path.join(frontend,'i18n.js')).href);
  const args=process.argv.slice(2),checkLayout=args.includes('--check-layout');
  const resume=args.includes('--resume');
  if(resume)assert(process.env.STYLE_SLOT_RECORD_OUTPUT,'Use a dedicated staging directory for --resume');
  const [device='all',languageFilter='all',clipFilter,...extra]=args.filter(arg=>!['--check-layout','--resume'].includes(arg));
  const chapters=clipFilter?[...new Set(clipFilter.split(','))]:clips;
  const languages=languageFilter==='all'?recordingLanguages:[...new Set(languageFilter.split(',').map(key=>key.trim()))];
  assert(!extra.length&&['desktop','mobile','all'].includes(device)&&languages.every(key=>recordingLanguages.includes(key))&&chapters.every(clip=>clips.includes(clip)),
    'Usage: node scripts/record_onboarding.cjs [desktop|mobile|all] [lang[,lang...]|all] [clip[,clip...]] [--check-layout] [--resume]');
  const browser=await chromium.launch({executablePath,
    args:['--enable-webgl','--ignore-gpu-blocklist',...(process.platform==='win32'?['--use-gl=angle','--use-angle=d3d11']:[])],
    ignoreDefaultArgs:['--disable-gpu-compositing'],
  });
  const failed=[];
  try {
    for(const format of device==='all'?['desktop','mobile']:[device]){
      for(const lang of languages){
        const locale=intlTag(lang);
        for(const chapter of chapters){
          const prefix=path.join(output,format,lang,chapter);
          if(resume&&!checkLayout&&['.mp4','.webp'].every(ext=>fs.existsSync(prefix+ext)&&fs.statSync(prefix+ext).size>0))continue;
          for(let attempt=1;attempt<=2;attempt++){
            try {await record(browser,format,lang,locale,chapter,checkLayout);break;}
            catch(error){
              console.error(format,lang,chapter,'attempt',attempt,error.message);
              if(attempt===2)failed.push(`${format}/${lang}/${chapter}`);
            }
          }
        }
      }
    }
  } finally {await browser.close();}
  assert(!failed.length,'Could not record: '+failed.join(', '));
}

main().catch(error=>{console.error(error);process.exitCode=1;});
