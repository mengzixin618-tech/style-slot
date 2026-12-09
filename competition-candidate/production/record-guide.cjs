// Run from the repository checkout. Use a separate staging folder for each asset revision.
// node competition-candidate/production/record-guide.cjs <staging> [desktop|mobile|all] [languages|all] [--resume]
// node competition-candidate/production/record-guide.cjs <staging> --fallbacks
// node competition-candidate/production/record-guide.cjs <staging> --publish
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const candidate = path.resolve(__dirname, '..');
const repository = path.dirname(candidate);
const frontend = path.join(candidate, 'src/frontend');
const original = path.join(repository, 'submission/src/frontend/assets/onboarding');
const destination = path.join(frontend, 'assets/onboarding');
const clips = ['1','2a','2b','3a','3b','4','5'];
const [folder, ...args] = process.argv.slice(2);
assert(folder, 'Supply a separate recording staging folder');
const staging = path.resolve(folder);
for (const protectedRoot of [destination, original]) {
  const relative = path.relative(protectedRoot, staging);
  assert(relative && (relative.startsWith('..' + path.sep) || path.isAbsolute(relative)),
    'Staging must be outside the original and published media folders');
}

async function recordFallbacks() {
  const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE,
    args:['--enable-webgl','--ignore-gpu-blocklist']});
  try {
    fs.mkdirSync(staging,{recursive:true});
    const page = await browser.newPage({viewport:{width:720,height:900}});
    await page.goto((process.env.CANDIDATE_URL || 'http://127.0.0.1:5281')+'/ai-fitting.html?practice=1&lang=en');
    await page.locator('#characters [data-character="0"]').click();
    await page.locator('#confirm-character').click();
    const scene = page.locator('#pack-view');
    await page.locator('#pack-rotation[data-renderer="three"][data-warmed="true"]').waitFor();
    await page.addStyleTag({content:'#pack-view{width:360px!important;height:246px!important;max-width:none!important;aspect-ratio:auto!important} #sweep-hint{visibility:hidden!important}'});
    await page.evaluate(async()=>{await document.fonts.ready;});
    for (const name of ['bag','tags']) {
      if (name==='tags') {
        await page.locator('#shuffle').click();
        await page.locator('#reveal-tags').waitFor();
        assert.equal(await scene.locator('.pack-tag').count(),4);
      }
      const png = await scene.screenshot();
      const result = spawnSync(process.env.FFMPEG || 'ffmpeg',['-loglevel','error','-y','-i','pipe:0',
        '-vf','scale=360:246','-frames:v','1','-c:v','libwebp','-quality','91',path.join(staging,name+'.webp')],
        {input:png,windowsHide:true});
      if(result.error) throw result.error;
      assert.equal(result.status,0,result.stderr.toString());
    }
  } finally {await browser.close();}
}

if (args.includes('--fallbacks')) {
  recordFallbacks().catch(error=>{console.error(error);process.exitCode=1;});
} else if (args.includes('--publish')) {
  const files = [];
  for (const device of ['desktop','mobile']) {
    for (const locale of fs.readdirSync(path.join(original,'v1',device))) {
      for (const clip of clips) {
        for (const ext of ['mp4','webp']) {
          const rel = path.join(device,locale,clip + '.' + ext);
          const reference = path.join(original,'v1',rel);
          const source = path.join(staging,rel);
          assert(fs.statSync(source).size > 0, source);
          if (ext === 'mp4') assert(!fs.readFileSync(source).equals(fs.readFileSync(reference)), 'Stale recording ' + rel);
          files.push([source, path.join(destination,'v1',rel)]);
        }
      }
    }
  }
  for (const name of ['bag.webp','tags.webp']) {
    const source = path.join(staging,name);
    const bytes = fs.readFileSync(source);
    assert(bytes.length && !bytes.equals(fs.readFileSync(path.join(original,name))), 'Stale fallback ' + name);
    files.push([source,path.join(destination,name)]);
  }
  // Preflight every source above before installing the first localized recording.
  for (const [source, target] of files) {
    fs.mkdirSync(path.dirname(target), {recursive:true});
    if (!fs.existsSync(target) || !fs.readFileSync(source).equals(fs.readFileSync(target))) {
      fs.copyFileSync(source, target + '.new');
      fs.renameSync(target + '.new', target);
    }
  }
  console.log('Installed', files.length, 'localized guide videos, posters and fallbacks');
} else {
  const [device='all', languages='all', ...extra] = args.filter(arg => arg !== '--resume');
  assert(!extra.length, 'Expected a device and language filter');
  const base = process.env.CANDIDATE_URL || 'http://127.0.0.1:5281';
  const result = spawnSync(process.execPath, [path.join(repository,'scripts/record_onboarding.cjs'),
    device, languages, clips.join(','), ...(args.includes('--resume') ? ['--resume'] : [])], {
    stdio:'inherit', windowsHide:true, env:{...process.env, STYLE_SLOT_DEMO_URL:base, STYLE_SLOT_PRIZE_URL:base,
      STYLE_SLOT_RECORD_FRONTEND:frontend, STYLE_SLOT_RECORD_OUTPUT:staging},
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
