// The product sheet keeps its thumbnail. Fetch the full render on inspection.
export function connectProductZoom() {
  const el = id => document.getElementById(id);
  const dialog = el('photo-dialog'), frame = el('photo-viewport'), image = el('large-photo');
  const fingers = new Map();
  let source, title, zoom = 1;
  function fit(next = zoom, clientX, clientY) {
    if (!dialog.open || !image.naturalWidth || !frame.clientWidth) return;
    const rect = frame.getBoundingClientRect(), old = image.getBoundingClientRect();
    const x = clientX ?? rect.left + frame.clientWidth / 2;
    const y = clientY ?? rect.top + frame.clientHeight / 2;
    const u = old.width ? (x - old.left) / old.width : .5;
    const v = old.height ? (y - old.top) / old.height : .5;
    zoom = Math.max(1, Math.min(4, next));
    const ratio = Math.min(frame.clientWidth / image.naturalWidth, frame.clientHeight / image.naturalHeight);
    image.style.width = Math.round(image.naturalWidth * ratio * zoom) + 'px';
    const now = image.getBoundingClientRect();
    frame.scrollBy(now.left + now.width * u - x, now.top + now.height * v - y);
    frame.dataset.zoomed = String(zoom > 1);
    el('photo-scale').value = Math.round(zoom * 100) + '%';
    el('photo-less').disabled = zoom <= 1;
    el('photo-more').disabled = zoom >= 4;
  }
  el('open-photo').onclick = () => {
    zoom = 1;
    el('photo-name').textContent = image.alt = title;
    image.style.width = '';
    dialog.showModal();
    if (image.src === source && image.complete) fit(1);
    else image.src = source;
    frame.focus();
  };
  image.onload = () => fit(1);
  el('close-photo').onclick = () => dialog.close();
  dialog.onclose = () => fingers.clear();
  el('photo-more').onclick = () => fit(zoom * 1.5);
  el('photo-less').onclick = () => fit(zoom / 1.5);
  new ResizeObserver(() => fit()).observe(frame);
  frame.addEventListener('wheel', e => {
    e.preventDefault();
    fit(zoom * Math.exp(-Math.sign(e.deltaY) * .15), e.clientX, e.clientY);
  }, {passive:false});
  frame.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    frame.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,[e.clientX,e.clientY]);
  });
  frame.addEventListener('pointermove', e => {
    const prev = fingers.get(e.pointerId);
    if (!prev) return;
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const d0 = Math.hypot(prev[0]-other[0],prev[1]-other[1]);
      const d1 = Math.hypot(e.clientX-other[0],e.clientY-other[1]);
      if (d0 > 1) fit(zoom*d1/d0,(other[0]+e.clientX)/2,(other[1]+e.clientY)/2);
    } else frame.scrollBy(prev[0]-e.clientX,prev[1]-e.clientY);
    fingers.set(e.pointerId,[e.clientX,e.clientY]);
  });
  frame.addEventListener('lostpointercapture', e => fingers.delete(e.pointerId));
  return (url, name) => { source = url; title = name; };
}
