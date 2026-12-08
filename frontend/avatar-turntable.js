async function createAvatarTurntable(stage, manifest, assetSource, front) {
  const canvas = stage.querySelector('#avatar-turntable');
  const previous = document.getElementById('avatar-left');
  const next = document.getElementById('avatar-right');
  const readout = document.getElementById('avatar-angle');
  const {size: [width, height], angles, layers, reviewed = {}, innerHems = {}, sockHems = {}} = manifest;
  const exactFront = manifest.front === 'paper-doll' && front;
  if (!layers.length || layers.some(layer => layer.frames.length !== angles.length ||
      layer.rects && layer.rects.length !== angles.length)) {
    throw new Error('Incomplete turntable layers');
  }

  const context = canvas.getContext('2d');
  const source = document.createElement('canvas');
  source.width = width;
  source.height = height;
  const sourceContext = source.getContext('2d');
  const paintBody = createAvatarBodyProjector(width, height);
  const decoded = new Map(), loading = new Map(), portraits = new WeakMap();
  const budget = 96 * 1024 * 1024;
  const wrap = (value, length) => (value % length + length) % length;
  const base = layers.find(({slot, when, unless, requires}) =>
    (!slot || slot === 'base') && !when && !unless && !requires?.length);
  let index = 0, requested = 0, revision = 0, gesture, memory = 0, warmNeighbors;
  let worn = new Set(), requestedItems = worn, drawing = Promise.resolve(true);
  let size = 'medium', requestedSize = size;
  const full = [0, 0, width, height];
  canvas.width = width;
  canvas.height = height;
  canvas.style.aspectRatio = width + ' / ' + height;
  canvas.style.width = 'min(100cqw, ' + 100 * width / height + 'cqh)';
  canvas.style.height = 'auto';

  function shows(layer, frame, items) {
    const {when, unless, requires, frames} = layer;
    return frames[frame] && (!when || items.has(when)) && (!unless || !items.has(unless)) &&
      (!requires || requires.every(key => items.has(key)));
  }

  function availableFrames(items, profile) {
    const approved = reviewed[profile];
    const keys = [...items];
    return angles.flatMap((angle, frame) => {
      if (exactFront && frame === 0) return [frame];
      if (!base?.frames[frame]) return [];
      const available = keys.every(key => Array.isArray(approved?.[key]) && approved[key].includes(angle) &&
        layers.some(layer => layer.when === key && layer.slot !== 'shoe-ground' && shows(layer, frame, items)));
      return available ? [frame] : [];
    });
  }

  function visibleLayers(frame, items) {
    if (exactFront && frame === 0) return [];
    const hemAt = hems => [...items].map(key => hems[key]?.[angles[frame]]).find(Number.isInteger);
    const innerHem = hemAt(innerHems);
    const sockHem = hemAt(sockHems);
    return layers.filter(layer => shows(layer, frame, items))
      .map(({frames, rects, slot, requires}) => ({
        file: frames[frame], rect: rects?.[frame] || full,
        erase: slot === 'shoe-ground',
        clipTop: slot === 'socks' ? sockHem : slot === 'top' && !requires ? innerHem : undefined,
      }));
  }

  function getCached(file) {
    const cached = decoded.get(file);
    if (!cached) return undefined;
    decoded.delete(file);
    decoded.set(file, cached);
    return cached.image;
  }

  function loadImage({file, rect}) {
    const cached = getCached(file);
    if (cached) return Promise.resolve(cached);
    if (loading.has(file)) return loading.get(file);
    const [x, y, w, h] = rect;
    if (x < 0 || y < 0 || w < 1 || h < 1 || x + w > width || y + h > height) {
      return Promise.reject(new Error('Invalid turntable bounds: ' + file));
    }
    const image = new Image();
    image.decoding = 'async';
    image.src = assetSource(file);
    const task = image.decode().then(() => {
      if (image.naturalWidth !== w || image.naturalHeight !== h) {
        throw new Error('Invalid turntable frame size: ' + file);
      }
      const bytes = w * h * 4;
      decoded.set(file, {image, bytes});
      memory += bytes;
      while (memory > budget && decoded.size > 1) {
        const [name, oldest] = decoded.entries().next().value;
        decoded.delete(name);
        memory -= oldest.bytes;
      }
      return image;
    }).finally(() => loading.delete(file));
    loading.set(file, task);
    return task;
  }

  const preloadFrame = (frame, items) => Promise.all(visibleLayers(frame, items).map(loadImage));

  function paint(ctx, specs, images, profile, frame) {
    sourceContext.clearRect(0, 0, width, height);
    specs.forEach(({rect: [x, y, w, h], clipTop, erase}, i) => {
      const overlap = Math.max(0, (clipTop ?? y) - y);
      if (overlap < h) {
        if (erase) sourceContext.globalCompositeOperation = 'destination-out';
        sourceContext.drawImage(images[i], 0, overlap, w, h - overlap, x, y + overlap, w, h - overlap);
        if (erase) sourceContext.globalCompositeOperation = 'source-over';
      }
    });
    paintBody(ctx, source, profile, angles[frame]);
  }

  function present(frame, items, specs, images, profile, available) {
    index = frame;
    worn = items;
    size = profile;
    const showFront = Boolean(exactFront && index === 0);
    if (!showFront) paint(context, specs, images, size, frame);
    canvas.hidden = showFront;
    stage.dataset.bodySize = size;
    stage.dataset.angle = angles[index];
    const nextWorn = [...items].join(' ');
    if (stage.dataset.worn !== nextWorn) stage.dataset.worn = nextWorn;
    readout.value = angles[index] + '°';
    delete stage.dataset.pendingAngle;
    const degrees = available.map(candidate => angles[candidate]).join(' ');
    previous.disabled = next.disabled = available.length < 2;
    if (stage.dataset.availableAngles !== degrees) {
      stage.dataset.availableAngles = degrees;
      stage.dispatchEvent(new Event('turntablecoveragechange'));
    }
    if (available.length < 2) return;
    const position = available.indexOf(frame);
    const neighbors = new Set([-1, 1].map(offset => available[wrap(position + offset, available.length)]));
    warmNeighbors = setTimeout(() => {
      for (const neighbor of neighbors) preloadFrame(neighbor, items).catch(() => {});
    }, 140);
  }

  function refresh() {
    clearTimeout(warmNeighbors);
    const ticket = ++revision;
    const items = requestedItems, profile = requestedSize;
    const available = availableFrames(items, profile);
    if (!available.includes(requested)) requested = 0;
    const frame = requested;
    const specs = visibleLayers(frame, items);
    const images = specs.map(({file}) => getCached(file));
    const frontDrawing = exactFront && frame === 0 ? front.render([...items], profile) : null;
    if (frontDrawing ? profile === 'medium' : images.every(Boolean)) {
      present(frame, items, specs, images, profile, available);
      drawing = Promise.resolve(true);
      return drawing;
    }
    function fail(error) {
      if (ticket !== revision) return drawing;
      if (error) stage.dispatchEvent(new CustomEvent('turntableerror', {detail: error}));
      if (exactFront && frame !== 0) {
        requested = 0;
        return refresh();
      }
      requested = index;
      requestedItems = worn;
      requestedSize = size;
      delete stage.dataset.pendingAngle;
      return false;
    }
    stage.dataset.pendingAngle = angles[frame];
    drawing = (frontDrawing || Promise.all(specs.map(loadImage))).then(ready => {
      if (ticket !== revision) return drawing;
      if (ready === false) return fail();
      present(frame, items, specs, frontDrawing ? [] : ready, profile, available);
      return true;
    }, fail);
    return drawing;
  }

  function turn(frame) {
    if (!availableFrames(requestedItems, requestedSize).includes(frame)) return;
    const changed = requested !== frame;
    requested = frame;
    if (changed) stage.dispatchEvent(new Event('turntableturn'));
    if (requested !== index || requestedItems !== worn || stage.dataset.pendingAngle) void refresh();
  }

  function turnBy(offset) {
    const available = availableFrames(requestedItems, requestedSize);
    if (available.length < 2) return;
    const start = Math.max(0, available.indexOf(requested));
    turn(available[wrap(start + offset, available.length)]);
  }

  previous.onclick = () => turnBy(-1);
  next.onclick = () => turnBy(1);
  stage.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    turnBy(event.key === 'ArrowRight' ? 1 : -1);
  });
  stage.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const available = availableFrames(requestedItems, requestedSize);
    if (available.length < 2) return;
    gesture = {pointer: event.pointerId, x: event.clientX, available, start: available.indexOf(requested)};
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    if (gesture?.pointer !== event.pointerId) return;
    const step = Math.max(14, stage.clientWidth / angles.length);
    const offset = Math.round((gesture.x - event.clientX) / step);
    const frame = gesture.available[wrap(gesture.start + offset, gesture.available.length)];
    if (frame !== requested) turn(frame);
  });
  stage.addEventListener('lostpointercapture', () => { gesture = undefined; });
  window.addEventListener('pagehide', () => clearTimeout(warmNeighbors));

  stage.dataset.turntable = 'true';
  stage.tabIndex = 0;
  await refresh();

  async function snapshot(items) {
    const keys = new Set(items);
    const profile = size;
    const frame = availableFrames(keys, profile).includes(index) ? index : 0;
    if (exactFront && frame === 0) return front.snapshot({items}, profile);
    const specs = visibleLayers(frame, keys);
    let images;
    try {
      images = await Promise.all(specs.map(loadImage));
    } catch (error) {
      if (exactFront) return front.snapshot({items}, profile);
      throw error;
    }
    const copy = document.createElement('canvas');
    copy.width = width;
    copy.height = height;
    const ctx = copy.getContext('2d');
    paint(ctx, specs, images, profile, frame);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = getComputedStyle(stage).backgroundColor;
    ctx.fillRect(0, 0, width, height);
    return copy;
  }

  return {
    preload(items) {
      const keys = new Set(items);
      const frame = availableFrames(keys, requestedSize).includes(requested) ? requested : 0;
      return preloadFrame(frame, keys);
    },
    setBodySize(value) {
      const nextSize = normalizeAvatarBodySize(value);
      if (requestedSize === nextSize) return drawing;
      requestedSize = nextSize;
      return refresh();
    },
    render(items) {
      requestedItems = new Set(items);
      return refresh();
    },
    snapshot,
    async portrait(image, look) {
      const token = Symbol();
      portraits.set(image, token);
      const copy = await snapshot(look.items);
      if (portraits.get(image) === token) {
        image.src = copy.toDataURL('image/webp', .94);
        image.dataset.lookId = look.id;
      }
    },
  };
}
