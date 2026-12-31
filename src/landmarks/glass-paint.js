import { LITE } from '../render/device.js';
import { POST } from '../render/renderer.js';
import { hb } from '../core/util.js';

/* ---------- the glass in the pictures of the landmarks ----------
   A pane in them had its reflection painted: a pale band over a dark one, the same in every pane at every hour. It stood for
   the sky while the glass mirrored nothing; now it mirrors the street and the clouds (glassLights, src/render/mirror.js), and the bands lay
   under that like stripes on a curtain. So the picture keeps the colour of the glass alone: dark, for behind it is a room, and a
   little lighter at the foot, where the day falls on the floor. The coated glass of the malls and the offices is a tinted mirror: its
   colour is that of what it mirrors, its metal says how much (COATED, the ORM of such a pane).
   On a phone, and without the HDR frame, the bands stay: there the glass has the sky alone. */
const TRUE_GLASS = POST && !LITE, COATED = TRUE_GLASS ? 'rgb(0,26,214)' : 'rgb(0,34,140)';
// the fill of a pane from y to y + h (points of the canvas g); c: its three painted bands, from above; mid: where the second and the third lie
function glassFill(g, y, h, c, mid = [0.45, 0.55], coated = false) {
  const q = g.createLinearGradient(0, y, 0, y + h);
  if (!TRUE_GLASS) { q.addColorStop(0, c[0]); q.addColorStop(mid[0], c[1]); q.addColorStop(mid[1], c[2]); q.addColorStop(1, c[0]); return q; }
  const [a, b, d] = c.map(hb), body = a.map((v, i) => 0.45 * v + 0.35 * b[i] + 0.2 * d[i]), at = f => `rgb(${body.map(v => Math.min(255, Math.round(v * f))).join()})`;
  q.addColorStop(0, at(coated ? 1.04 : 0.6)); q.addColorStop(0.6, at(coated ? 1.04 : 0.64)); q.addColorStop(1, at(coated ? 1.12 : 0.86)); return q;
}

export { COATED, glassFill };
