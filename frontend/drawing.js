// Shared coordinates keep the fabric, skin, jewellery and product thumbnails in register.
const paths = new Map();
export function path(d) {
  if (!paths.has(d)) paths.set(d, new Path2D(d));
  return paths.get(d);
}
export function shape(c, d, fill, stroke = null, width = 0.55) {
  const p = path(d);
  if (fill) { c.fillStyle = fill; c.fill(p); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(p); }
}
export function line(c, d, ink, width = 0.55) { shape(c, d, null, ink, width); }
export function oval(c, x, y, rx, ry, color, angle = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  c.fillStyle = color; c.fill();
}
export function gradient(c, x, y, endX, endY, stops) {
  const g = c.createLinearGradient(x, y, endX, endY);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}
export function tint(hex, amount) {
  const channels = [1, 3, 5].map(offset => {
    const n = parseInt(hex.slice(offset, offset + 2), 16);
    return Math.round(amount < 0 ? n * (1 + amount) : n + (255 - n) * amount);
  });
  return 'rgb(' + channels.join(',') + ')';
}
export function metal(c, x, y, w = 6) {
  return gradient(c, x, y, x + w, y + w / 2, [[0,'#85522d'],[.23,'#e8bd70'],[.45,'#fff2c2'],[.65,'#b98143'],[1,'#efd291']]);
}
