import {dictKey, isRtl, localeLabel, playerLanguage} from './i18n.js';
import {fittingText} from './fitting-language.js';

export const guideVersion = 'v1';
export const guideSeenVersion = 'v1.5step-v3';
const chapterClips = [['1'], ['2a', '2b'], ['3a', '3b'], ['4'], ['5']];
const fallbackPosters = [
  './assets/ai-wardrobe/base-model-cutout.webp', './assets/onboarding/bag.webp',
  './assets/onboarding/tags.webp', './assets/ai-wardrobe/base-model-cutout.webp',
  './assets/ai-wardrobe/look34-0.webp',
];
const navigation = {
  zh: {title:'新手引导',back:'上一步',next:'下一步',done:'开始游玩',play:'播放',pause:'暂停',replay:'重播'},
  en: {title:'How to play',back:'Back',next:'Next',done:'Start playing',play:'Play',pause:'Pause',replay:'Replay'},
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
  fr: [
    ['Choisir un mannequin','Choisissez un mannequin, puis confirmez votre choix.'],
    ['Ouvrir le pack de tenues','Deux façons d’ouvrir votre pack.','Tirer le ruban vers la droite','Toucher directement le bouton d’ouverture'],
    ['Retourner les étiquettes','Retournez les étiquettes une à une ou touchez « {reveal} » pour les retourner d’un coup. Vous pourriez remporter le gros lot !','Retourner les étiquettes une à une','Toucher « Tout retourner »'],
    ['Composer sa propre tenue','Dans la garde-robe, filtrez, essayez ou retirez des articles et faites pivoter le mannequin.'],
    ['Voir la carte de la tenue','Lisez le commentaire, puis enregistrez, téléchargez ou partagez la carte avec vos amis.'],
  ],
  es: [
    ['Elegir un modelo','Elige un modelo y confirma tu selección.'],
    ['Abrir el paquete de conjuntos','Hay dos formas de abrir tu paquete.','Tira de la cinta hacia la derecha','Toca directamente el botón de apertura'],
    ['Revelar las etiquetas','Voltea las etiquetas una a una o toca «{reveal}» para voltearlas de golpe. ¡Podrías ganar el gran premio!','Voltea las etiquetas una a una','Toca «Voltear todo» de una vez'],
    ['Crear tu propio conjunto','En el armario puedes filtrar, probarte o quitarte prendas y girar el modelo para ver otros ángulos.'],
    ['Ver la tarjeta del conjunto','Lee el comentario y guarda, descarga o comparte la tarjeta con tus amigos.'],
  ],
  ja: [
    ['試着モデルを選ぶ','好きなモデルを選び、選択を確定します。'],
    ['コーデパックを開ける','2つの方法から選べます。','リボンを右に引いて開ける','開封ボタンを直接タップする'],
    ['コーデのタグをめくる','タグを1枚ずつめくるか、「{reveal}」をタップして一度にめくろう。豪華賞品が当たるチャンス！','タグを1枚ずつめくる','「すべてめくる」をタップ'],
    ['自由にコーディネートする','クローゼットでアイテムを絞り込み、着脱できます。モデルを回転させて別の角度も確認できます。'],
    ['コーデカードを見る','コーデのコメントを読み、カードを保存、ダウンロード、または友だちに共有できます。'],
  ],
  ar: [
    ['اختيار عارضة أزياء','اختر عارضة أزياء تحبها، ثم أكّد اختيارك.'],
    ['فتح حزمة الإطلالات','اختر إحدى الطريقتين لفتح الحزمة.','اسحب الشريط إلى اليمين','اضغط مباشرةً على زر الفتح'],
    ['كشف بطاقات الإطلالة','اقلب البطاقات واحدةً تلو الأخرى أو اضغط على «{reveal}» لقلبها دفعةً واحدة. لديك فرصة للفوز بالجائزة الكبرى!','اقلب البطاقات واحدةً تلو الأخرى','اضغط على «اكشف الكل» مرةً واحدة'],
    ['تنسيق إطلالتك الخاصة','انتقل إلى خزانة الملابس لتصفية القطع وتجربتها أو خلعها. أدر العارضة لعرض الإطلالة من زوايا أخرى.'],
    ['عرض بطاقة الإطلالة','اقرأ تعليق التنسيق، ثم احفظ البطاقة أو نزّلها أو شاركها مع أصدقائك.'],
  ],
};

const mediaCopy = {
  zh:['正在加载演示视频…','视频暂不可用。你可以继续查看图片和操作说明。','重试视频'],
  en:['Loading the demo video…','Video unavailable. You can continue with the image and instructions.','Retry video'],
  fr:['Chargement de la vidéo…','Vidéo indisponible. Continuez avec l’image et les instructions.','Réessayer la vidéo'],
  es:['Cargando el vídeo…','Vídeo no disponible. Puedes continuar con la imagen y las instrucciones.','Reintentar vídeo'],
  ja:['デモ動画を読み込み中…','動画を再生できません。画像と手順を確認して続けられます。','動画を再試行'],
  ar:['جارٍ تحميل الفيديو التوضيحي…','الفيديو غير متاح. يمكنك المتابعة باستخدام الصورة والتعليمات.','إعادة تحميل الفيديو'],
};

export function recordingLanguage(locale) {
  return dictKey(locale).startsWith('zh') ? 'zh' : 'en';
}

function copy(locale) {
  const key = dictKey(locale);
  return playerLanguage(locale)?.guide || navigation[key] || navigation[recordingLanguage(locale)];
}

export function guideTitle(locale) {
  return dictKey(locale)==='zh'?'新手指引':copy(locale).title;
}

export function createGuide({onClose, onLocale, onMediaStatus, fallbackNotice}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'onboarding';
  dialog.setAttribute('aria-label', navigation.en.title);
  dialog.innerHTML = `<div class="guide-shell">
    <div class="guide-bar"><strong class="guide-name"></strong><select class="guide-locales"></select><button type="button" class="guide-close">×</button></div>
    <div class="guide-body">
      <div class="guide-copy"><nav class="guide-steps"></nav><div aria-live="polite"><h2 class="guide-heading"></h2><p class="guide-instruction"></p></div></div>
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
  const languageKey = () => dictKey(options.locale);
  const chapterCopy = () => chapters[languageKey()] || chapters[recordingLanguage(options.locale)];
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
    const [pending, unavailable, retryLabel] = mediaCopy[languageKey()] || mediaCopy[recordingLanguage(options.locale)];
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
    const prefix = './assets/onboarding/'+guideVersion+'/'+device()+'/'+recordingLanguage(options.locale)+'/'+tile.clip;
    const {video,poster} = tile;
    poster.onerror = () => {poster.onerror = null; poster.src = fallbackPosters[step];};
    poster.src = prefix+'.webp';
    setState(tile,'loading');
    const fallback = () => {
      if (tile.request !== request) return;
      clearTile(tile);
      setState(tile,'failed');
    };
    tile.timer = setTimeout(fallback,10000);
    try {
      const response = await fetch(prefix+'.mp4',{signal:request.signal});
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
    title.hidden = chapterClips[step].length === 1;
    title.firstElementChild.textContent = String(i+1).padStart(2,'0');
    title.lastElementChild.textContent = chapterCopy()[step][i+2] || '';
    const video = node.querySelector('video'), poster = node.querySelector('img');
    const recovery = node.querySelector('.guide-recovery'), retry = node.querySelector('.guide-retry');
    const tile = {clip,node,video,poster,recovery,retry,loading:node.querySelector('.guide-loading'),state:'loading'};
    video.setAttribute('aria-label', title.lastElementChild.textContent || chapterCopy()[step][0]);
    video.onplaying = () => {
      if (video.paused) return;
      poster.hidden = true;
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
    get('.guide-heading').textContent = heading;
    get('.guide-instruction').textContent = instructions.replace('{reveal}',label('flipAll'));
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
