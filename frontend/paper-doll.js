function createPaperDoll(board, items, assetSource) {
  const layers = [...board.querySelectorAll('img')];
  const slots = new Map(layers.filter(layer => layer.dataset.slot).map(layer => [layer.dataset.slot, layer]));
  const images = new Map();
  const portraits = new WeakMap();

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

  function render(worn) {
    const {sources, underlayClip} = outfit(worn);
    slots.get('top').style.clipPath = underlayClip
      ? 'polygon(' + underlayClip.map(([x, y]) => (100*x/1024) + '% ' + (100*y/1536) + '%').join(',') + ')'
      : '';
    for (const [slot, layer] of slots) {
      const path = sources.get(slot);
      const src = (path && assetSource(path)) || null;
      if (src === layer.getAttribute('src')) continue;
      if (src) layer.setAttribute('src', src);
      else layer.removeAttribute('src');
    }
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

  async function snapshot(look) {
    const {sources, underlayClip} = outfit(look.items);
    const decoded = await Promise.all(layers.map(layer => {
      if (!layer.dataset.slot) return image(layer.src);
      const path = sources.get(layer.dataset.slot);
      const src = path && assetSource(path);
      return src ? image(src).catch(() => null) : null;
    }));
    const canvas = document.createElement('canvas');
    canvas.width = decoded[0].naturalWidth;
    canvas.height = decoded[0].naturalHeight;
    const context = canvas.getContext('2d');
    context.fillStyle = getComputedStyle(board.parentElement).backgroundColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (const [index, layer] of decoded.entries()) {
      if (layer?.naturalWidth !== canvas.width || layer.naturalHeight !== canvas.height) continue;
      context.save();
      if (underlayClip && layers[index].dataset.slot === 'top') {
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
    hasAsset: key => Boolean(items[key]?.src && assetSource(items[key].src)),
    stagePoint: key => {
      const {left, top, width, height} = board.getBoundingClientRect();
      const item = items[key];
      const y = {socks: .89, shoes: .94, bottom: .53, top: .39, outerwear: .39, bag: item?.backSrc ? .45 : .62, hat: .09};
      const x = item?.slot === 'bag' ? (item.backSrc ? .75 : .69) : .5;
      return [left + width * x, top + height * (y[item?.slot] ?? .5)];
    },
  };
}
