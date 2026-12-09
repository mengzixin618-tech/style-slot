// Verify the localized clips through the candidate's player, without changing its activity configuration.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const pack = path.resolve(__dirname,'..');
const base = process.env.CANDIDATE_URL || 'http://127.0.0.1:5281';
const media = path.join(pack,'src/frontend/assets/onboarding/v1');
const previous = path.resolve(pack,'../submission/src/frontend/assets/onboarding/v1');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function assertNewEncoding(relative, posterHash) {
  const file=path.join(media,relative+'.mp4');
  const result=spawnSync(process.env.FFMPEG || 'ffmpeg',['-hide_banner','-i',file,'-frames:v','1','-c:v','libwebp',
    '-quality','85','-f','webp','pipe:1'],{windowsHide:true});
  if(result.error) throw result.error;
  assert.equal(result.status,0,'Could not decode '+relative);
  const info=result.stderr.toString();
  assert.match(info,/Video: h264[^\n]*yuv420p[^\n]*, 30 fps,/);
  assert.doesNotMatch(info,/Stream #0:[^\n]*Audio:/);
  assert.equal(hash(result.stdout),posterHash,'Poster differs from the encoded first frame '+relative);
}

async function main() {
  const frontend = path.join(pack,'src/frontend');
  const {recordingLanguages,chapterClips} = await import(pathToFileURL(path.join(frontend,'onboarding.js')).href);
  const {intlTag} = await import(pathToFileURL(path.join(frontend,'i18n.js')).href);
  const config = require('../src/configs/style_slot_v11.json');
  const locales = recordingLanguages.map(intlTag);
  const errors = [], verified = [];
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    for (const device of ['desktop','mobile']) {
      const mobile = device === 'mobile';
      const page = await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:800},
        isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
      page.setDefaultTimeout(10000);
      page.on('pageerror', error => errors.push(error.message));
      const served = new Map();
      page.on('response', response => {
        const url = new URL(response.url());
        if (!url.pathname.startsWith('/assets/onboarding/')) return;
        if (!response.ok()) errors.push(response.status()+' '+url.pathname);
        else served.set(url.pathname,response.body().then(hash,()=>null));
      });
      // Expose all supported languages to this browser session; never republish the activity.
      await page.route('**/api/game/state?*', async route => {
        const response = await route.fetch();
        if (!response.ok()) return route.fulfill({response});
        const state = await response.json();
        state.config.locales = [...new Set([...state.config.locales,...locales])];
        return route.fulfill({response,json:state});
      });
      await page.goto(base+'/?activity_id='+encodeURIComponent(config.activity_id));
      const dialog = page.locator('dialog.onboarding[open]');
      await dialog.waitFor();
      for (const [i,language] of recordingLanguages.entries()) {
        const locale = locales[i];
        await dialog.locator('.guide-locales').selectOption(locale);
        await page.waitForFunction(locale=>document.querySelector('dialog.onboarding[open]')?.lang===locale,locale);
        for (const [step,clips] of chapterClips.entries()) {
          await dialog.locator('.guide-steps button').nth(step).click();
          await page.waitForFunction(({clips,device,language})=>{
            const tiles = [...document.querySelectorAll('dialog.onboarding[open] .guide-clip')];
            return tiles.length===clips.length && tiles.every((tile,i)=>
              tile.dataset.clip===clips[i] && tile.dataset.state==='ready' && tile.querySelector('img').currentSrc &&
              new URL(tile.querySelector('img').currentSrc).pathname.endsWith('/'+device+'/'+language+'/'+clips[i]+'.webp'));
          },{clips,device,language}).catch(async error=>{
            const tiles=await dialog.locator('.guide-clip').evaluateAll(nodes=>nodes.map(tile=>({
              clip:tile.dataset.clip,state:tile.dataset.state,poster:tile.querySelector('img').currentSrc,
              error:tile.querySelector('video').error?.code,
            })));
            throw new Error(device+'/'+language+' step '+(step+1)+' '+JSON.stringify(tiles),{cause:error});
          });
          await dialog.locator('.guide-motion').click();
          await page.waitForFunction(()=>[...document.querySelectorAll('dialog.onboarding[open] video')]
            .every(v=>!v.paused && v.currentTime>.05 && !v.error));
          const videos = await dialog.locator('video').evaluateAll(items=>items.map(v=>{
            const metadata={size:[v.videoWidth,v.videoHeight],seconds:v.duration};
            v.currentTime=Math.max(0,v.duration-.12);
            return metadata;
          }));
          await page.waitForFunction(()=>[...document.querySelectorAll('dialog.onboarding[open] video')].every(v=>v.ended && !v.error));
          for (const [j,clip] of clips.entries()) {
            const relative = device+'/'+language+'/'+clip;
            const expected = mobile ? (/^[23]/.test(clip)?[390,350]:[360,630]) : [800,500];
            assert.deepEqual(videos[j].size,expected,relative);
            const hashes = {};
            for (const ext of ['mp4','webp']) {
              const asset = relative+'.'+ext;
              hashes[ext] = hash(await fs.readFile(path.join(media,asset)));
              assert.equal(await served.get('/assets/onboarding/v1/'+asset), hashes[ext], 'Missing or stale response '+asset);
              const old = hash(await fs.readFile(path.join(previous,asset)));
              if (ext==='mp4') assert.notEqual(hashes[ext],old,'Old recording '+asset);
            }
            assertNewEncoding(relative,hashes.webp);
            verified.push({device,language,clip,...videos[j],...hashes});
          }
        }
      }
      await page.close();
    }
    assert.deepEqual(errors,[]);
    const report = {entry:base+'/?activity_id='+config.activity_id,devices:2,languages:recordingLanguages.length,
      baseline:'submission/src/frontend/assets/onboarding/v1',clipsPlayed:verified.length,
      reused:0,rerecorded:verified.length,errors,verified};
    await fs.writeFile(path.join(pack,'preview/onboarding-playback-verification.json'),JSON.stringify(report,null,2)+'\n');
    console.log('PASS',report.clipsPlayed,'localized player videos and their matching posters');
  } finally { await browser.close(); }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
