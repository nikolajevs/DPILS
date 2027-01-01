// Coordinates in metres, north at the top. One grid square is one kilometre.
const winds = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
function bearing(dx, dz) {
  const deg = (Math.round(Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360;
  return winds[Math.round(deg / 45) % 8] + ' ' + String(deg).padStart(3, '0') + '°';
}
const distance = m => m < 1000 ? Math.round(m) + ' м' : (m / 1000).toFixed(1).replace('.', ',') + ' км';
function sector(x, z, hx, hy) {
  if (Math.abs(x) > hx || Math.abs(z) > hy) return '';
  const cell = (v, half) => Math.min(Math.floor((v + half) / 1000), Math.ceil(half / 500) - 1);
  return String.fromCharCode(65 + cell(x, hx)) + (1 + cell(z, hy));
}

// Keep the direction even when the target is past a corner of the mini-map.
function fitPoint(x, y, w, h, inset, ox, oy) {
  if (!(ox > inset && ox < w - inset && oy > inset && oy < h - inset)) { ox = w / 2; oy = h / 2; }
  const dx = x - ox, dy = y - oy;
  const k = Math.max(1, dx / (w - inset - ox), -dx / (ox - inset), dy / (h - inset - oy), -dy / (oy - inset));
  return { x: ox + dx / k, y: oy + dy / k, edge: k > 1, angle: Math.atan2(dy, dx) };
}

/* Where the mark is on the screen for the arrow of the fight (guide.js): the mark in the space of the camera (x right,
   y up, z towards the eye), f pixels per radian, from the middle of the screen. Ahead it is the picture of the mark
   itself. Behind the back there is no picture: the arrow goes down the side to turn to, and straight behind it stands
   under the crosshair. At the shoulder (z = 0) both give the same way, so that it never jumps while the player turns
   round, wherever he looks, up or down. */
function onScreen(x, y, z, f) {
  const r = Math.hypot(x, y, z) || 1, ahead = -z > r * 0.01, k = ahead ? f / -z : 1e5 / r;
  return { x: x * k, y: (ahead ? -y : z * (1 + 2 * Math.abs(y) / r) - y) * k, ahead };
}
// the digits stand still on the run: every metre only near the mark
const stride = m => distance(m < 100 ? m : m < 995 ? Math.round(m / 5) * 5 : m);

// Use a point on the actual road, even on a bend. A street split into several
// ways in the data gets one search result, on the longest of them.
function streetsOf(lines, names, hx, hy) {
  const streets = new Map();
  for (const { cls, name, pts } of lines) {
    if (cls > 5 || name < 0 || !names[name]) continue;
    const length = i => Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
    let len = 0;
    for (let i = 2; i < pts.length; i += 2) len += length(i);
    if (!len || streets.get(names[name])?.len >= len) continue;
    let rest = len / 2;
    for (let i = 2; i < pts.length; i += 2) {
      const step = length(i);
      if (step < rest) { rest -= step; continue; }
      const at = j => pts[j - 2] + (pts[j] - pts[j - 2]) * rest / step;
      const x = at(i), z = at(i + 1);
      if (Math.abs(x) <= hx && Math.abs(z) <= hy) streets.set(names[name], { name: names[name], x, z, len, kind: 'street' });
      break;
    }
  }
  return [...streets.values()];
}

const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zа-я0-9]+/g, ' ').trim();
function searchIndex(items) {
  return items.map(it => ({ ...it, key: fold(it.name), extra: fold(it.detail || '') }));
}
function findPlaces(index, query, kind, from) {
  const q = fold(query), hits = [];
  for (const it of index) {
    if (!q && (query.trim() || it.kind !== kind)) continue;
    const score = !q || it.key === q ? 0 : it.key.startsWith(q) ? 1 : it.key.includes(q) ? 2 : it.extra.includes(q) ? 3 : -1;
    if (score >= 0) hits.push({ it, score, d: Math.hypot(it.x - from.x, it.z - from.z) });
  }
  return hits.sort((a, b) => a.score - b.score || a.d - b.d);
}

export { bearing, distance, findPlaces, fitPoint, onScreen, searchIndex, sector, streetsOf, stride };
