import {formatCurrency, formatReward, isRtl, localeLabel, matchLocaleInList, playerLanguage, siteLanguageKey, supplementalLanguageKeys, t} from './i18n.js';
import {fittingText} from './fitting-language.js';
import {campaignText, expiryInstant, tierAvailability} from './coupon-view.js';

export const guideVersion = 'v1';
export const guideSeenVersion = 'v1.5step-v3';
const mediaRevision = '?v=product-names-1';
export const chapterClips = [['1'], ['2a', '2b'], ['3a', '3b'], ['4'], ['5']];
const fallbackPosters = [
  './assets/ai-wardrobe/base-model-cutout.webp', './assets/onboarding/bag.webp'+mediaRevision,
  './assets/onboarding/tags.webp'+mediaRevision, './assets/ai-wardrobe/base-model-cutout.webp',
  './assets/ai-wardrobe/look34-0.webp',
];
const navigation = {
  zh: {title:'新手引导',back:'上一步',next:'下一步',done:'开始游玩',play:'播放',pause:'暂停',replay:'重播',
    intro:{title:'开穿搭盲盒',action:'选角色，开包翻牌，收下你的穿搭点评卡。',chance:'本场有机会抽到',product:'{amount} 购指定单品'}},
  en: {title:'How to play',back:'Back',next:'Next',done:'Start playing',play:'Play',pause:'Pause',replay:'Replay',
    intro:{title:'Open a mystery outfit pack',action:'Pick a character. Open the pack and flip the tags to get your outfit review card.',chance:'Prizes you could win',product:'Item offer for {amount}'}},
};
const chapters = {
  zh: [
    ['选择试衣角色','选择喜欢的角色，然后点击「确认角色」。'],
    ['打开穿搭卡包','选一种方式打开卡包。','向右拉开丝带','直接点击「拉开丝带」'],
    ['翻开穿搭吊牌','逐张点击或滑动翻开吊牌，或点「{reveal}」一键翻开，有几率获得大奖！','逐张点击或滑动翻牌','点击「全部翻开」一次展开'],
    ['随时自由搭配','切换到「商品衣橱」，筛选单品、试穿或脱下，左右旋转模特可看不同角度。'],
    ['查看吐槽穿搭卡','查看本轮造型和搭配点评，收藏、下载或分享给好友。'],
  ],
  en: [
    ['Choose a fitting character','Pick a character, then tap “Confirm character”.'],
    ['Open your outfit pack','Choose either way to open your pack.','Pull the ribbon right to open','Tap “Pull the ribbon” directly'],
    ['Reveal your outfit tags','Flip tags one by one or tap “{reveal}” at once — chance to win a grand prize!','Flip tags one by one','Tap “Reveal all” at once'],
    ['Style your own outfit','Switch to Wardrobe to filter, try on or remove pieces. Rotate the model to see other angles.'],
    ['View your outfit card','Read the styling commentary, then save, download or share the card with friends.'],
  ],

};

const mediaCopy = {
  zh:['正在加载演示视频…','视频暂不可用。你可以继续查看图片和操作说明。','重试视频'],
  en:['Loading the demo video…','Video unavailable. You can continue with the image and instructions.','Retry video'],

};

export const recordingLanguages = ['zh', 'en', ...supplementalLanguageKeys];

export function recordingLanguage(locale) {
  const key = siteLanguageKey(locale);
  return recordingLanguages.includes(key) ? key : 'en';
}

function copy(locale) {
  const builtIn = recordingLanguage(locale)==='zh'?'zh':'en';
  return playerLanguage(locale)?.guide || {
    ...navigation[builtIn], steps:chapters[builtIn], mediaCopy:mediaCopy[builtIn],
  };
}

export function guideTitle(locale) {
  return recordingLanguage(locale)==='zh'?'新手指引':copy(locale).title;
}

export function guideAssetPrefix(locale, device, clip) {
  return './assets/onboarding/'+guideVersion+'/'+device+'/'+recordingLanguage(locale)+'/'+clip;
}

export function createGuide({onClose, onLocale, onMediaStatus, fallbackNotice}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'onboarding';
  dialog.setAttribute('aria-label', navigation.en.title);
  dialog.innerHTML = `<div class="guide-shell">
    <div class="guide-bar"><strong class="guide-name"></strong><select class="guide-locales"></select><button type="button" class="guide-close">×</button></div>
    <div class="guide-body">
      <div class="guide-copy"><nav class="guide-steps"></nav><div aria-live="polite"><h2 class="guide-heading"></h2><p class="guide-instruction"></p><div class="guide-prizes" hidden><strong></strong><ul></ul></div></div></div>
      <div class="guide-media"></div>
    </div>
    <div class="guide-actions"><button type="button" class="guide-back"></button><button type="button" class="guide-motion"></button><button type="button" class="guide-next"></button></div>
  </div>`;
  document.body.append(dialog);
  const get = selector => dialog.querySelector(selector);
  const select = get('.guide-locales'), progress = get('.guide-steps'), media = get('.guide-media');
  const prev = get('.guide-back'), next = get('.guide-next'), motion = get('.guide-motion');
  const narrow = matchMedia('(max-width: 760px)'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const device = () => narrow.matches ? 'mobile' : 'desktop';
  const chapterCopy = () => copy(options.locale).steps;
  let options, step = 0, gesture, tiles = [], wantsPlayback = false, loopTimer;

  const buttons = chapterClips.map((_,i) => {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = String(i+1);
    button.onclick = () => showStep(i);
    progress.append(button);
    return button;
  });

  function updateControls() {
    const strings = copy(options.locale);
    const ready = tiles.filter(tile => tile.state === 'ready');
    const running = ready.some(({video}) => !video.paused && !video.ended);
    motion.hidden = tiles.length > 0 && tiles.every(tile => tile.state === 'failed');
    motion.disabled = !ready.length || tiles.some(tile => tile.state === 'loading');
    motion.textContent = running || loopTimer ? strings.pause : ready.length && ready.every(({video}) => video.ended) ? strings.replay : strings.play;
    prev.disabled = step === 0;
    prev.textContent = strings.back;
    next.textContent = step === chapterClips.length - 1 ? strings.done : strings.next;
  }

  function setPlayback(playing) {
    clearTimeout(loopTimer);
    loopTimer = null;
    wantsPlayback = playing;
    const ready = tiles.filter(tile => tile.state === 'ready');
    if (playing && ready.length && ready.every(({video}) => video.ended)) {
      for (const {video} of ready) video.currentTime = 0;
    }
    for (const {video} of ready) {
      if (playing && !video.ended) void video.play().catch(updateControls);
      if (!playing) video.pause();
    }
    updateControls();
  }

  function finishPlayback() {
    const ready = tiles.filter(tile => tile.state === 'ready');
    if (wantsPlayback && !reduced.matches && !loopTimer && ready.length && ready.every(({video}) => video.ended)) {
      loopTimer = setTimeout(() => setPlayback(true),1200);
    }
    updateControls();
  }

  function setState(tile, state) {
    tile.state = tile.node.dataset.state = state;
    const [pending, unavailable, retryLabel] = copy(options.locale).mediaCopy;
    tile.loading.textContent = state === 'loading' ? pending : '';
    tile.recovery.hidden = state !== 'failed';
    tile.recovery.querySelector('.guide-fallback').textContent = state === 'failed' ? fallbackNotice || unavailable : '';
    tile.retry.textContent = retryLabel;
    updateControls();
    if (state === 'loading' || tiles.some(clip => clip.state === 'loading')) return;
    onMediaStatus?.(options.locale, step, tiles.every(clip => clip.state === 'ready'),device());
    setPlayback(wantsPlayback);
  }

  function clearTile(tile) {
    const {video} = tile;
    clearTimeout(tile.timer);
    tile.request?.abort();
    tile.request = null;
    video.onerror = video.onloadeddata = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (tile.url) URL.revokeObjectURL(tile.url);
    tile.url = null;
    video.hidden = true;
    tile.poster.hidden = false;
  }

  async function loadTile(tile) {
    clearTile(tile);
    const request = tile.request = new AbortController();
    const prefix = guideAssetPrefix(options.locale,device(),tile.clip);
    const {video,poster} = tile;
    poster.onerror = () => {poster.onerror = null; poster.src = fallbackPosters[step];};
    poster.src = prefix+'.webp'+mediaRevision;
    if (step === 0) video.poster = poster.src;
    setState(tile,'loading');
    const fallback = () => {
      if (tile.request !== request) return;
      clearTile(tile);
      setState(tile,'failed');
    };
    tile.timer = setTimeout(fallback,10000);
    try {
      const response = await fetch(prefix+'.mp4'+mediaRevision,{signal:request.signal});
      if (!response.ok) throw Error('Missing clip');
      const blob = await response.blob();
      if (tile.request !== request) return;
      video.onerror = fallback;
      video.onloadeddata = () => {
        if (tile.request !== request) return;
        clearTimeout(tile.timer);
        video.onloadeddata = null;
        video.hidden = false;
        setState(tile,'ready');
      };
      tile.url = URL.createObjectURL(blob);
      video.src = tile.url;
      video.load();
    } catch { fallback(); }
  }

  function makeTile(clip, i) {
    const node = document.createElement('section');
    node.className = 'guide-clip';
    node.dataset.clip = clip;
    node.dataset.state = 'loading';
    node.innerHTML = `<h3 class="guide-clip-title"><span aria-hidden="true"></span><span></span></h3>
      <div class="guide-clip-frame"><img class="guide-poster" alt=""><video muted playsinline preload="none" hidden></video><p class="guide-loading" role="status"></p></div>
      <div class="guide-recovery" hidden><p class="guide-fallback" role="status"></p><button type="button" class="guide-retry"></button></div>`;
    const title = node.querySelector('h3');
    title.hidden = step !== 0 && chapterClips[step].length === 1;
    title.firstElementChild.textContent = String(i+1).padStart(2,'0');
    title.lastElementChild.textContent = step === 0 ? chapterCopy()[0][0] : chapterCopy()[step][i+2] || '';
    const video = node.querySelector('video'), poster = node.querySelector('img');
    const recovery = node.querySelector('.guide-recovery'), retry = node.querySelector('.guide-retry');
    const tile = {clip,node,video,poster,recovery,retry,loading:node.querySelector('.guide-loading'),state:'loading'};
    video.setAttribute('aria-label', title.lastElementChild.textContent || chapterCopy()[step][0]);
    video.onplaying = () => {
      if (video.paused) return;
      if (step === 0 && video.requestVideoFrameCallback) {
        video.requestVideoFrameCallback(() => { if (!video.paused) poster.hidden = true; });
      } else poster.hidden = true;
      updateControls();
    };
    video.onpause = updateControls;
    video.onended = finishPlayback;
    retry.onclick = () => {
      if (document.activeElement === retry) next.focus({preventScroll:true});
      const resume = wantsPlayback;
      setPlayback(false);
      for (const peer of tiles) if (peer.state === 'ready') peer.video.currentTime = 0;
      wantsPlayback = resume;
      void loadTile(tile);
    };
    return tile;
  }

  function clearMedia() {
    clearTimeout(loopTimer);
    loopTimer = null;
    const previous = tiles;
    tiles = [];
    for (const tile of previous) {
      tile.poster.onerror = null;
      clearTile(tile);
    }
    media.replaceChildren();
  }

  function loadMedia(play = !reduced.matches) {
    clearMedia();
    wantsPlayback = play;
    media.dataset.device = device();
    media.dataset.layout = chapterClips[step].length === 2 ? 'split' : 'single';
    tiles = chapterClips[step].map(makeTile);
    media.replaceChildren(...tiles.map(tile => tile.node));
    for (const tile of tiles) void loadTile(tile);
  }

  function renderPrizes(intro) {
    const {locale, pool, preview} = options;
    const box = get('.guide-prizes');
    box.hidden = step !== 0 || !pool;
    if (box.hidden) return;
    const {config, tiers, status} = pool;
    const now = Date.parse(pool.server_now) || Date.now();
    const labels = new Set();
    for (const tier of tiers || []) {
      const reward = tier.reward;
      if (!reward || !(tier.probability > 0) || !((tier.stock_remaining ?? tier.stock_total) > 0) ||
          config.gameplay_rules?.disabled_prizes?.includes(tier.prize_id) || tierAvailability(tier,now,preview) !== 'available') continue;
      const validity = tier.terms?.validity;
      if (preview && validity?.mode === 'fixed' && !(expiryInstant(validity.at,config.time_window.timezone) > now)) continue;
      const localized = matchLocaleInList(locale,Object.keys(tier.i18n || {}));
      let name;
      if (reward.type === 'product' || reward.type === 'coupon') {
        if (!Number.isFinite(reward.value) || !reward.currency) continue;
        const amount = formatCurrency(reward.value,reward.currency,locale);
        name = reward.type === 'product' ? intro.product.replace('{amount}',amount) : t(locale,'coupon',{amount});
      } else if (reward.type === 'gift' && localized) {
        name = formatReward(reward,locale,{[locale]:tier.i18n[localized]});
      } else name = formatReward(reward,locale);
      labels.add(name);
    }
    const stateMessage = status === 'ended' ? 'ended' : status === 'not_started' ? 'notStarted' : !labels.size ? 'empty' : null;
    box.querySelector('strong').textContent = stateMessage ? campaignText(locale,stateMessage) : intro.chance;
    const list = box.querySelector('ul');
    list.hidden = Boolean(stateMessage);
    list.replaceChildren(...Array.from(labels,name => {
      const item = document.createElement('li');
      item.textContent = name;
      return item;
    }));
  }

  function render() {
    const {locale, locales} = options, strings = copy(locale);
    const label = key => fittingText(locale,key) || fittingText('en',key);
    dialog.lang = locale; dialog.dir = isRtl(locale) ? 'rtl' : 'ltr';
    dialog.setAttribute('aria-label',guideTitle(locale));
    get('.guide-name').textContent = guideTitle(locale);
    select.replaceChildren(...locales.map(code => new Option(localeLabel(code),code)));
    select.value = locale; select.hidden = locales.length < 2;
    select.setAttribute('aria-label',label('language'));
    get('.guide-close').setAttribute('aria-label',label('close'));
    progress.setAttribute('aria-label',strings.title);
    buttons.forEach((button,i) => {
      button.setAttribute('aria-label', (i+1)+' / '+buttons.length+' · '+chapterCopy()[i][0]);
      if (i === step) button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    });
    const [heading,instructions] = chapterCopy()[step];
    dialog.classList.toggle('guide-first',step === 0);
    get('.guide-heading').textContent = step === 0 ? strings.intro.title : heading;
    get('.guide-instruction').textContent = step === 0 ? strings.intro.action : instructions.replace('{reveal}',label('flipAll'));
    renderPrizes(strings.intro);
    updateControls();
  }

  function showStep(i) {
    if (i < 0 || i >= buttons.length) return;
    step = i;
    render();
    loadMedia();
    dialog.scrollTop = 0;
  }

  motion.onclick = () => setPlayback(!loopTimer && !tiles.some(({video}) => !video.paused && !video.ended));
  prev.onclick = () => showStep(step-1);
  next.onclick = () => step === buttons.length-1 ? dialog.close() : showStep(step+1);
  get('.guide-close').onclick = () => dialog.close();
  select.onchange = async () => {
    const current = select.value;
    clearMedia();
    updateControls();
    select.disabled = true;
    try { await onLocale?.(current); }
    finally {
      select.value = options.locale;
      select.disabled = false;
      if (dialog.open && !tiles.length) loadMedia(wantsPlayback);
    }
  };

  const direction = () => dialog.dir === 'rtl' ? -1 : 1;
  media.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0 || e.target.closest('button')) return;
    gesture = [e.clientX,e.clientY];
    media.setPointerCapture(e.pointerId);
  };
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
  const resize = () => { if (dialog.open) loadMedia(wantsPlayback); };
  const motionPreference = () => { if (dialog.open && reduced.matches) setPlayback(false); };
  dialog.onclose = () => {
    narrow.removeEventListener('change',resize);
    reduced.removeEventListener('change',motionPreference);
    clearMedia();
    onClose?.();
  };
  return {
    open(settings) {
      options = settings;
      showStep(0);
      if (!dialog.open) {
        dialog.showModal();
        narrow.addEventListener('change',resize);
        reduced.addEventListener('change',motionPreference);
      }
    },
    update(settings) {
      if (!dialog.open) return;
      const changed = options.locale !== settings.locale;
      options = settings; render();
      if (changed) loadMedia(wantsPlayback);
    },
    close() {if (dialog.open) dialog.close();},
  };
}
