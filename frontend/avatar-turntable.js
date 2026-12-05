async function createAvatarTurntable(stage, manifest, assetSource) {
  const canvas = stage.querySelector('#avatar-turntable');
  const previous = document.getElementById('avatar-left');
  const next = document.getElementById('avatar-right');
  const readout = document.getElementById('avatar-angle');
  const {size: [width, height], angles, columns, atlases, landmarks} = manifest;
  const layers = await Promise.all(atlases.map(async layer => {
    const image = new Image();
    image.src = assetSource(layer.src);
    await image.decode();
    if (image.width !== width * columns || image.height !== height * Math.ceil(angles.length / columns)) {
      throw new Error('Invalid turntable atlas: ' + layer.src);
    }
    return {...layer, image};
  }));

  let index = 0, worn = new Set(), gesture;
  const wrap = value => (value % angles.length + angles.length) % angles.length;
  const context = canvas.getContext('2d');
  canvas.width = width;
  canvas.height = height;
  canvas.hidden = false;
  stage.dataset.turntable = 'true';
  stage.tabIndex = 0;

  function paint(ctx, frame, items) {
    const sx = frame % columns * width, sy = Math.floor(frame / columns) * height;
    ctx.clearRect(0, 0, width, height);
    for (const {image, when, unless} of layers) {
      if ((when && !items.has(when)) || (unless && items.has(unless))) continue;
      ctx.drawImage(image, sx, sy, width, height, 0, 0, width, height);
    }
  }

  function turn(frame) {
    index = wrap(frame);
    paint(context, index, worn);
    stage.dataset.angle = angles[index];
    readout.value = angles[index] + '°';
  }

  previous.onclick = () => turn(index - 1);
  next.onclick = () => turn(index + 1);
  stage.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    turn(index + (event.key === 'ArrowRight' ? 1 : -1));
  });
  stage.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    gesture = {pointer: event.pointerId, x: event.clientX, start: index};
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    if (gesture?.pointer !== event.pointerId) return;
    const step = Math.max(14, stage.clientWidth / angles.length);
    const frame = wrap(gesture.start + Math.round((gesture.x - event.clientX) / step));
    if (frame !== index) turn(frame);
  });
  stage.addEventListener('lostpointercapture', () => { gesture = undefined; });
  turn(0);

  function snapshot(items) {
    const copy = document.createElement('canvas');
    copy.width = width;
    copy.height = height;
    const ctx = copy.getContext('2d');
    paint(ctx, index, new Set(items));
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#e6e3de';
    ctx.fillRect(0, 0, width, height);
    return copy;
  }

  return {
    render(items) {
      worn = new Set(items);
      stage.dataset.worn = items.join(' ');
      paint(context, index, worn);
    },
    stagePoint(key) {
      const [x, y] = landmarks[key][index];
      const rect = canvas.getBoundingClientRect();
      return [rect.left + x * rect.width / width, rect.top + y * rect.height / height];
    },
    snapshot,
    async portrait(image, look) {
      const copy = snapshot(look.items);
      image.src = copy.toDataURL('image/webp', .94);
      image.dataset.lookId = look.id;
    },
  };
}
