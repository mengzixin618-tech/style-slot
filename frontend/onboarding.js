import {dictKey, isRtl, localeLabel, playerLanguage} from './i18n.js';
import {fittingText} from './fitting-language.js';

export const guideVersion = 'v1';
const recordingLanguages = new Set('zh en zh-hant fr es de ar he ja ko pt pt-PT it nl pl sv id ms vi th hi fil'.split(' '));
const baseCopy = {
  "zh": {
    "title": "新手引导",
    "back": "上一步",
    "next": "下一步",
    "done": "开始游玩",
    "play": "播放",
    "pause": "暂停",
    "replay": "重播",
    "steps": [
      "选一个喜欢的角色，再点「{confirm}」。",
      "点「{ribbon}」，打开穿搭卡包。",
      "点「{reveal}」，看看模特穿上这套搭配的效果。",
      "点「{save}」。以后可以在「{collection}」找到它。"
    ]
  },
  "en": {
    "title": "How to play",
    "back": "Back",
    "next": "Next",
    "done": "Start playing",
    "play": "Play",
    "pause": "Pause",
    "replay": "Replay",
    "steps": [
      "Choose a character, then tap “{confirm}”.",
      "Tap “{ribbon}” to open your outfit pack.",
      "Tap “{reveal}” to try on the outfit.",
      "Tap “{save}”. Find it again in “{collection}”."
    ]
  }
};
const stepTitles = ['chooseCharacter', 'packTitle', 'flipAll', 'save'];
const targets = {confirm:'confirmCharacter', ribbon:'spin', reveal:'flipAll', save:'save', collection:'collection'};
const posterFallbacks = ['./assets/ai-wardrobe/base-model-cutout.webp','./assets/onboarding/bag.webp','./assets/onboarding/tags.webp','./assets/ai-wardrobe/look34-0.webp'];

export function recordingLanguage(locale) {
  const key = /^pt[-_]pt$/i.test(locale) ? 'pt-PT' : dictKey(locale);
  return recordingLanguages.has(key) ? key : null;
}
function copy(locale) {
  return playerLanguage(locale)?.guide || baseCopy[dictKey(locale)] || baseCopy.en;
}
export function guideTitle(locale) { return copy(locale).title; }

// The studio and the fitting room share one player. Each chapter is a separate
// recording, so pausing at the end never exposes the next chapter's first frame.
export function createGuide({onClose, onLocale, onMediaStatus, fallbackNotice}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'onboarding';
  dialog.setAttribute('aria-labelledby','guide-heading');
  dialog.innerHTML = `<div class="guide-shell">
    <div class="guide-bar"><strong class="guide-name"></strong><select class="guide-locales"></select><button type="button" class="guide-close">×</button></div>
    <div class="guide-body"><div class="guide-copy"><nav class="guide-steps"></nav><div aria-live="polite"><h2 id="guide-heading"></h2><p class="guide-instruction"></p></div></div>
    <div class="guide-media"><img class="guide-poster" alt=""><video muted playsinline preload="none" hidden></video></div></div>
    <p class="guide-fallback" role="status" hidden></p>
    <div class="guide-actions"><button type="button" class="guide-back"></button><button type="button" class="guide-motion"></button><button type="button" class="guide-next"></button></div>
  </div>`;
  document.body.append(dialog);
  const get = selector => dialog.querySelector(selector);
  const video = get('video'), poster = get('img'), select = get('select');
  const prev = get('.guide-back'), next = get('.guide-next'), motion = get('.guide-motion');
  const progress = get('.guide-steps'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let options, step = 0, revision = 0, controller, objectUrl, failed = false, gesture;
  const buttons = stepTitles.map((_,i) => {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = String(i+1);
    button.onclick = () => showStep(i);
    progress.append(button);
    return button;
  });
  function clearMedia() {
    revision++;
    controller?.abort();
    video.onerror = null;
    video.onloadeddata = null;
    video.pause();
    if (video.hasAttribute('src')) {
      video.removeAttribute('src');
      video.load();
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    video.hidden = true;
    poster.hidden = false;
  }
  function controls() {
    if (!options) return;
    const strings = copy(options.locale);
    motion.hidden = failed;
    motion.disabled = !failed && video.readyState < 2;
    motion.textContent = video.ended ? strings.replay : video.paused ? strings.play : strings.pause;
    prev.disabled = step === 0;
    prev.textContent = strings.back;
    next.textContent = step === 3 ? strings.done : strings.next;
  }
  function render() {
    const {locale, locales} = options, strings = copy(locale);
    const label = key => fittingText(locale,key) || fittingText('en',key);
    dialog.lang = locale; dialog.dir = isRtl(locale) ? 'rtl' : 'ltr';
    get('.guide-name').textContent = strings.title;
    select.replaceChildren(...locales.map(code => new Option(localeLabel(code),code)));
    select.value = locale; select.hidden = locales.length < 2;
    select.setAttribute('aria-label',label('language'));
    get('.guide-close').setAttribute('aria-label',label('close'));
    progress.setAttribute('aria-label',strings.title);
    buttons.forEach((b,i) => {
      b.setAttribute('aria-label',(i+1)+' / 4 · '+label(stepTitles[i]));
      if (i === step) b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
    });
    get('h2').textContent = label(stepTitles[step]);
    const instruction = strings.steps[step].replace(/\{(\w+)\}/g,(_,key)=>label(targets[key]));
    get('.guide-instruction').textContent = instruction;
    video.setAttribute('aria-label',instruction);
    controls();
  }
  async function loadMedia() {
    clearMedia();
    const id = revision;
    const key = recordingLanguage(options.locale);
    const prefix = './assets/onboarding/'+guideVersion+'/'+key+'/'+(step+1);
    poster.onerror = () => {poster.onerror = null; poster.src = posterFallbacks[step];};
    poster.src = key ? prefix+'.webp' : posterFallbacks[step];
    failed = !key;
    const notice = get('.guide-fallback');
    notice.textContent = fallbackNotice || '';
    notice.hidden = !failed || !fallbackNotice;
    controls();
    if (!key) return;
    controller = new AbortController();
    const fallback = () => {
      if (id !== revision) return;
      failed = true;
      video.hidden = true;
      poster.hidden = false;
      notice.hidden = !fallbackNotice;
      onMediaStatus?.(options.locale,step,false);
      controls();
    };
    try {
      // Small self-contained chapters also seek and replay on hosts without byte ranges.
      const response = await fetch(prefix+'.mp4',{signal:controller.signal});
      if (!response.ok) throw Error('Missing chapter');
      const clip = await response.blob();
      if (id !== revision) return;
      objectUrl = URL.createObjectURL(clip);
      video.onerror = fallback;
      video.onloadeddata = () => {
        if (id !== revision) return;
        video.hidden = false;
        onMediaStatus?.(options.locale,step,true);
        controls();
        if (!reduced.matches) video.play().catch(controls);
      };
      video.src = objectUrl;
      video.load();
    } catch { fallback(); }
  }
  function showStep(i) {
    if (i < 0 || i >= buttons.length) return;
    step = i;
    render();
    loadMedia();
  }
  video.onplaying = () => {
    if (video.paused || video.currentSrc !== objectUrl) return;
    poster.hidden = true;
    video.hidden = false;
    controls();
  };
  video.onpause = video.onended = controls;
  motion.onclick = () => {
    if (!video.paused) return video.pause();
    if (video.ended) video.currentTime = 0;
    video.play().catch(controls);
  };
  prev.onclick = () => showStep(step-1);
  next.onclick = () => step === 3 ? dialog.close() : showStep(step+1);
  get('.guide-close').onclick = () => dialog.close();
  select.onchange = async () => {
    const current = select.value;
    select.disabled = true;
    try { await onLocale(current); }
    finally { select.value = options.locale; select.disabled = false; }
  };
  const direction = () => dialog.dir === 'rtl' ? -1 : 1;
  const media = get('.guide-media');
  media.onpointerdown = e => {gesture = [e.clientX,e.clientY]; media.setPointerCapture(e.pointerId);};
  media.onpointercancel = () => {gesture = null;};
  media.onpointerup = e => {
    if (!gesture) return;
    const dx = e.clientX-gesture[0], dy = e.clientY-gesture[1];
    gesture = null;
    if (Math.abs(dx)>42 && Math.abs(dx)>1.5*Math.abs(dy)) showStep(step-Math.sign(dx)*direction());
  };
  // Touch browsers can suppress the emulated click immediately following a swipe.
  // Activate a stationary button tap on release; mouse and keyboard use native clicks.
  let press;
  dialog.addEventListener('touchstart', event => {
    const button = event.target.closest('button');
    const touch = event.touches[0];
    press = button && event.touches.length === 1 ? {button,x:touch.clientX,y:touch.clientY} : null;
  },{passive:true});
  dialog.addEventListener('touchcancel', () => {press = null;});
  dialog.addEventListener('touchend', event => {
    const tap = press;
    press = null;
    if (!tap || tap.button.disabled || event.touches.length) return;
    const touch = event.changedTouches[0];
    if (Math.hypot(touch.clientX-tap.x, touch.clientY-tap.y)>10) return;
    if (!tap.button.contains(document.elementFromPoint(touch.clientX,touch.clientY))) return;
    event.preventDefault();
    tap.button.click();
  },{passive:false});
  dialog.onkeydown = e => {
    if(e.target===select || !['ArrowRight','ArrowLeft'].includes(e.key)) return;
    e.preventDefault();
    showStep(step + (e.key==='ArrowRight'?1:-1)*direction());
  };
  dialog.onclose = () => {clearMedia(); onClose?.();};
  return {
    open(settings) {
      options = settings;
      if (!dialog.open) dialog.showModal();
      showStep(0);
    },
    update(settings) {
      if (!dialog.open) return;
      const changed = options.locale !== settings.locale;
      options = settings; render();
      if (changed) loadMedia();
    },
    close() {if (dialog.open) dialog.close();},
  };
}
