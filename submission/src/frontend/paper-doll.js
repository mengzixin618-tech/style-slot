function createPaperDoll(board, items, assetSource) {
  const layers = [...board.querySelectorAll('img')];
  const slots = new Map(layers.filter(layer => layer.dataset.slot).map(layer => [layer.dataset.slot, layer]));
  const images = new Map();
  const portraits = new WeakMap();
  const stage = board.parentElement;
  const projected = document.createElement('canvas');
  const source = document.createElement('canvas');
  source.width = projected.width = 1024;
  source.height = projected.height = 1536;
  projected.hidden = true;
  projected.setAttribute('aria-hidden', 'true');
  board.append(projected);
  const sourceContext = source.getContext('2d');
  const paintBody = createAvatarBodyProjector(source.width, source.height);
  board.style.setProperty('--avatar-neutral-scale', avatarNeutralScale);
  board.style.transformOrigin = `50% ${avatarGroundRatio * 100}%`;
  let wornItems = [], size = 'medium', revision = 0, drawing = Promise.resolve(true);

  function equip(worn, key, layeredDress = false) {
    const slot = items[key]?.slot;
    if (!slot) return worn;
    return [...worn.filter(other => {
      const previous = items[other];
      if (!previous || previous.slot === slot) return false;
      if (layeredDress) return true;
      if (items[key].kind === 'dress') return previous.slot !== 'bottom';
      return slot !== 'bottom' || previous.kind !== 'dress';
    }), key];
  }

  function outfit(worn) {
    const sources = new Map();
    let underlayClip = null;
    for (const key of worn) {
      const item = items[key];
      if (!item) continue;
      sources.set(item.slot, item.src);
      if (item.slot === 'outerwear') underlayClip = item.underlayClip;
      if (item.groundSrc) sources.set('shoe-ground', item.groundSrc);
      if (item.backSrc) sources.set('bag-back', item.backSrc);
    }
    return {sources, underlayClip};
  }

  function render(worn, nextSize = size) {
    const ticket = ++revision;
    wornItems = [...worn];
    size = normalizeAvatarBodySize(nextSize);
    const requestedSize = size;
    const specs = outfit(worn);
    const {sources, underlayClip} = specs;
    const shoeGround = sources.get('shoe-ground');
    const shoeMask = shoeGround && assetSource(shoeGround);
    if (shoeMask) {
      board.style.setProperty('--shoe-ground-mask', 'url(' + JSON.stringify(shoeMask) + ')');
      board.dataset.shoeMask = '';
    } else {
      board.style.removeProperty('--shoe-ground-mask');
      delete board.dataset.shoeMask;
    }
    slots.get('top').style.clipPath = underlayClip
      ? 'polygon(' + underlayClip.map(([x, y]) => (100*x/1024) + '% ' + (100*y/1536) + '%').join(',') + ')'
      : '';
    for (const [slot, layer] of slots) {
      const path = sources.get(slot);
      const src = (slot === 'shoe-ground' ? shoeMask : path && assetSource(path)) || null;
      if (src === layer.getAttribute('src')) continue;
      if (src) layer.setAttribute('src', src);
      else layer.removeAttribute('src');
    }
    function present() {
      board.dataset.bodySize = requestedSize;
      projected.hidden = requestedSize === 'medium';
      if (!stage.hasAttribute('data-turntable')) stage.dataset.bodySize = requestedSize;
      return true;
    }
    if (requestedSize === 'medium') {
      drawing = Promise.resolve(present());
    } else {
      drawing = decode(specs).then(decoded => {
        if (ticket !== revision) return drawing;
        paint(projected.getContext('2d'), decoded, underlayClip, requestedSize);
        return present();
      }, error => {
        if (ticket !== revision) return drawing;
        size = board.dataset.bodySize || 'medium';
        stage.dispatchEvent(new CustomEvent('turntableerror', {detail: error}));
        return false;
      });
    }
    return drawing;
  }

  function image(src) {
    if (!images.has(src)) {
      const img = new Image();
      img.src = src;
      images.set(src, img.decode().then(() => img).catch(error => {
        images.delete(src);
        throw error;
      }));
    }
    return images.get(src);
  }

  const preload = key => {
    const path = items[key]?.src;
    const src = path && assetSource(path);
    if (!src) return Promise.resolve(null);
    const companion = items[key].backSrc || items[key].groundSrc;
    return companion ? Promise.all([image(src), image(assetSource(companion))]) : image(src);
  };

  function decode({sources}) {
    return Promise.all(layers.map(layer => {
      if (!layer.dataset.slot) return image(layer.src);
      const path = sources.get(layer.dataset.slot);
      const src = path && assetSource(path);
      return src ? image(src).catch(() => null) : null;
    }));
  }

  function paint(target, decoded, underlayClip, profile) {
    const context = sourceContext;
    context.clearRect(0, 0, source.width, source.height);
    for (const [index, layer] of decoded.entries()) {
      if (layer?.naturalWidth !== source.width || layer.naturalHeight !== source.height) continue;
      context.save();
      const {slot} = layers[index].dataset;
      if (slot === 'shoe-ground') {
        context.globalCompositeOperation = 'destination-out';
      } else if (underlayClip && slot === 'top') {
        context.beginPath();
        for (const [i, [x, y]] of underlayClip.entries()) {
          if (i === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.closePath();
        context.clip();
      }
      context.drawImage(layer, 0, 0);
      context.restore();
    }
    paintBody(target, source, profile);
  }

  async function snapshot(look, profile = size) {
    const specs = outfit(look.items);
    const decoded = await decode(specs);
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const context = canvas.getContext('2d');
    paint(context, decoded, specs.underlayClip, profile);
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = getComputedStyle(stage).backgroundColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas;
  }

  async function portrait(img, look) {
    const request = {};
    portraits.set(img, request);
    if (img.dataset.lookId !== look.id) {
      img.removeAttribute('src');
      delete img.dataset.lookId;
    }
    const canvas = await snapshot(look);
    if (portraits.get(img) === request) {
      img.src = canvas.toDataURL('image/webp', .94);
      img.dataset.lookId = look.id;
    }
  }

  return {
    equip, render, preload, snapshot, portrait,
    setBodySize: profile => render(wornItems, profile),
    hasAsset: key => Boolean(items[key]?.src && assetSource(items[key].src)),
  };
}
