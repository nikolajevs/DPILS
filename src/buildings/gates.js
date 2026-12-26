import { KIT, h12 } from './kit.js';
import { STATE } from '../core/state.js';
import { PB, hb, pick, rnd, sh } from '../core/util.js';

/* ---------- the gates of the garages, the doors and windows of the sheds ----------
   After the street photographs of the garage yards of Daugavpils: double gates of steel plate or profiled sheet, blue,
   white, brown, red or green, each owner his own; hinges on a frame of angle steel, a wicket in one leaf, the number of
   the box in paint, a concrete lintel, a ramp of concrete down to the yard, the vent pipe of the box over the roof.
   The facade shader draws a flat gate or door in the same place (rows 7, 8 and 11 of the atlas, src/render/facade-atlas.mjs):
   the pieces stand a few centimetres before it. The pen stands at the start of the wall: its bays go to −s (kit.js).
   K: what is seen from afar; N: the small parts, near the eye only. */
const GATES = PB(['#4f6f8f', '#3f5d7c', '#7f3a2d', '#6b4b34', '#56704f', '#3f5a48', '#8a9094', '#c9ccca', '#5b6468', '#8f5a3a', '#a9b4b8', '#46525c']);
const DOORS = PB(['#8a6a4c', '#6f4a35', '#5f6f58', '#7d858a', '#59453a', '#94826a', '#4f5f70']);
const IRON = hb('#35332f'), CONC = hb('#b3b0a8'), PALE = hb('#e4e2da'), INK = hb('#26282a'), FRAMES = PB(['#d9d4c8', '#8f7a5e', '#cfd3d0', '#6f8296']);
const G0 = 0.133, G1 = 0.867, GT = 0.852;   // the gate in its bay, and its top in the storey (cell(c, 11) of the atlas)
// the pictures of one gate are 2.6 m wide, of a shed door a third of theirs
const KINDS = [KIT.plate, KIT.ribbed, KIT.plate, KIT.ribbed, KIT.planks, KIT.old, KIT.section];

/* The front of a garage: cnt bays bw wide, each a box of its own. yb the foot of the facade, fh its storey, h the top of
   the wall; flat: a flat roof, whose edge overhangs the gates. The pen stands on the face of the plinth, the wall is W behind
   it (sink: facadeSink, buildings.js): the gates come down to the ground before the plinth, as high as that is on a slope */
function garageFront(K, N, { id, x1, z1, nx, nz, sink, cnt, bw, yb, fh, h, flat }) {
  x1 += nx * sink; z1 += nz * sink; K.on(x1, z1, nx, nz); N.on(x1, z1, nx, nz);
  const W = -sink, L = cnt * bw, first = 1 + Math.floor(rnd(id, 520) * 140), own = pick(GATES, id, 521), alike = rnd(id, 522) * 0.6;
  if (flat) {   // the slab of the roof out over the gates, the felt turned down over its edge
    const o = 0.32, c = hb('#6f6d69');
    K.use(KIT.conc, CONC).box(-L, 0, W, o, h - 0.13, h - 0.02, 'FLRD', [2, 1], rnd(id, 523), 0.3);
    K.plain(c, 0.95).box(-L, 0, W, o + 0.02, h - 0.04, h + 0.035, 'FLRTD');
  }
  for (let k = 0; k < cnt; k++) {
    const r = q => rnd(id * 23 + k, 530 + q), kind = KINDS[Math.floor(r(0) * KINDS.length * 0.999)], c = kind === KIT.section ? (r(1) < 0.6 ? PALE : GATES[3]) : r(1) < alike ? own : GATES[Math.floor(r(2) * GATES.length)];
    const s0 = -(k + G1) * bw, s1 = -(k + G0) * bw, y0 = 0.04, y1 = yb + GT * fh, flip = r(3) < 0.5;
    K.use(kind, c).front(s0, s1, y0, y1, 0.035, flip ? 0.997 : 0.003, flip ? 0.003 : 0.997, 0.003, 0.997);
    if (N.off) continue;
    // the frame of angle steel, the lintel over it
    const fc = r(4) < 0.5 ? sh(c, 0.72) : IRON;
    N.plain(fc, 0.6, 0.25);
    N.box(s0 - 0.05, s0 + 0.012, W, 0.06, y0, y1 + 0.05, 'FLR'); N.box(s1 - 0.012, s1 + 0.05, W, 0.06, y0, y1 + 0.05, 'FLR'); N.box(s0, s1, W, 0.06, y1 - 0.012, y1 + 0.05, 'FTD');
    if (y1 + 0.27 < h - (flat ? 0.12 : 0)) N.use(KIT.conc, CONC).box(s0 - 0.2, s1 + 0.2, W, W + 0.045, y1 + 0.05, y1 + 0.24, 'FLRTD', [2, 1], r(5), 0.4);
    // hinges, the strip over the joint of the leaves, the bolt and its lock under a hood
    if (kind !== KIT.section) {
      N.plain(sh(fc, 0.8), 0.55, 0.4);
      for (const y of [0.2, 0.52, 0.86]) for (const s of [s0 + 0.004, s1 - 0.004]) N.pipe(s, 0.072, y0 + (y1 - y0) * y - 0.07, y0 + (y1 - y0) * y + 0.07, 0.02, 0.02, 6, true);
      const m = (s0 + s1) / 2, yl = y0 + 0.98;
      N.plain(sh(c, 0.82), 0.55, 0.2).box(m - 0.03, m + 0.03, 0.035, 0.05, y0, y1 - 0.02, 'FLR');
      N.plain(sh(c, 0.9), 0.5, 0.25).box(m - 0.02, m + 0.15, 0.05, 0.095, yl, yl + 0.12, 'FLRTD');
      N.plain(IRON, 0.5, 0.5).box(m - 0.13, m - 0.105, 0.05, 0.1, yl - 0.08, yl + 0.14, 'FLRTD');
    }
    // the number of the box: on the leaf, lower under the eaves of a pitched roof or a strap of the boards, or over the gate where neither the frame nor the eaves cover it
    const white = lum(c) < 120, dg = 0.2 + 0.06 * r(6);
    if (r(7) < 0.8) { const over = flat && r(8) < 0.4 && y1 + 0.42 < h; digits(N, over ? INK : white ? PALE : INK, String(first + k), over ? (s0 + s1) / 2 : s0 + (s1 - s0) * 0.27, over ? W + 0.05 : 0.04, over ? y1 + 0.08 : y0 + (y1 - y0) * (flat && kind !== KIT.old && kind !== KIT.planks ? 0.72 : 0.56), over ? 0.16 : dg, r(9)); }
    ramp(N, s0, s1, 0.8 + 0.4 * r(10), r(11));
    if (flat && r(12) < 0.72) vent(N, (s0 + s1) / 2 + (r(13) - 0.5) * 1.4, -1.2 - 2.6 * r(14), h, 0.45 + 0.55 * r(15), r(16));
  }
}
const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];

/* Poured before the gate, d metres out: it lies on the ground wherever the slope has that along the row (the gate itself
   reaches down to it, as the foot of the wall does). The ground as it is drawn sags up to 0.35 m under its height
   (src/world/ground.js), so the ramp goes on down, steeper, to 0.4 m: it never hangs over the grass */
function ramp(N, s0, s1, d, u) {
  const gbc = STATE.GBC, a = s0 - 0.04, b = s1 + 0.04, w = (s1 - s0) / 2, foot = -0.4;
  STATE.GBC = null;   // heights over the ground at each corner, not over the floor of the garage
  N.use(KIT.conc, CONC);
  let p = [0, 0.16, 0], v = 0;   // out, up, and how much wider than the gate on either side
  for (const q of [[d, -0.02, 0.08], [d + 0.7, foot, 0.12]]) {
    const l = Math.hypot(q[0] - p[0], p[1] - q[1]);
    N.quad([a - q[2], q[0], q[1]], [b + q[2], q[0], q[1]], [b + p[2], p[0], p[1]], [a - p[2], p[0], p[1]], [0, (p[1] - q[1]) / l, (q[0] - p[0]) / l], [u, u + w, v, v + l]);
    N.quad([a - p[2], p[0], foot], [a - q[2], q[0], foot], [a - q[2], q[0], q[1]], [a - p[2], p[0], p[1]], [-1, 0, 0], [u, u + 0.2, 0, 0.2]);
    N.quad([b + q[2], q[0], foot], [b + p[2], p[0], foot], [b + p[2], p[0], p[1]], [b + q[2], q[0], q[1]], [1, 0, 0], [u, u + 0.2, 0, 0.2]);
    p = q; v += l;
  }
  STATE.GBC = gbc;
}
// the vent of a box through its roof, a tin hat on it
function vent(N, s, d, h, up, k) {
  const c = k < 0.4 ? hb('#a7a6a0') : k < 0.75 ? hb('#5d4a40') : hb('#8d9396');
  N.plain(c, 0.7, 0.1).pipe(s, d, h - 0.05, h + up, 0.055, 0.055, 7); N.plain(sh(c, 0.85), 0.6, 0.2).pipe(s, d, h + up + 0.05, h + up + 0.14, 0.12, 0.01, 7);
  for (const e of [-1, 1]) N.box(s + e * 0.045 - 0.005, s + e * 0.045 + 0.005, d - 0.008, d + 0.008, h + up - 0.02, h + up + 0.07, 'FBLR');
}

/* A number painted by hand: the strokes of each digit on a grid 3 wide and 5 high */
const STROKES = {
  0: [[0, 1, 0, 4, 1, 5, 2, 5, 3, 4, 3, 1, 2, 0, 1, 0, 0, 1]], 1: [[0.6, 3.9, 1.7, 5, 1.7, 0]], 2: [[0, 4, 1, 5, 2, 5, 3, 4, 3, 3.2, 0, 0, 3, 0]],
  3: [[0, 4.3, 0.9, 5, 2, 5, 2.9, 4.1, 2.9, 3.4, 2, 2.7, 1.1, 2.7], [2, 2.7, 3, 1.9, 3, 0.9, 2, 0, 0.9, 0, 0, 0.7]], 4: [[2.3, 0, 2.3, 5, 0, 1.6, 3, 1.6]],
  5: [[2.9, 5, 0.3, 5, 0.2, 2.8, 1.8, 3, 3, 2, 3, 1, 2, 0, 0.8, 0, 0, 0.7]], 6: [[2.7, 4.6, 1.8, 5, 1, 4.8, 0, 3.4, 0, 1, 1, 0, 2, 0, 3, 1, 3, 2, 2, 2.9, 1, 2.9, 0, 2]],
  7: [[0, 5, 3, 5, 1.1, 0]], 8: [[1, 2.7, 0.1, 3.5, 0.1, 4.3, 1, 5, 2, 5, 2.9, 4.3, 2.9, 3.5, 2, 2.7, 1, 2.7, 0, 1.8, 0, 0.8, 1, 0, 2, 0, 3, 0.8, 3, 1.8, 2, 2.7]],
  9: [[0.3, 0.4, 1.2, 0, 2, 0.2, 3, 1.6, 3, 4, 2, 5, 1, 5, 0, 4, 0, 3, 1, 2.1, 2, 2.1, 3, 3]]
};
function digits(N, c, text, s, d, y, h, k) {
  const g = h / 5, w = h * 0.13, adv = g * 4.3; let x = s - (text.length * adv - g * 1.3) / 2;
  N.plain(c, 0.85);
  for (const ch of text) {
    for (const p of STROKES[ch] || []) for (let i = 0; i + 3 < p.length; i += 2) {
      const a = [x + p[i] * g, y + p[i + 1] * g], b = [x + p[i + 2] * g, y + p[i + 3] * g], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ex = dx / l * w * 0.35, ey = dy / l * w * 0.35, ox = -dy / l * w / 2, oy = dx / l * w / 2;
      N.quad([a[0] - ex - ox, d, a[1] - ey - oy], [b[0] + ex - ox, d, b[1] + ey - oy], [b[0] + ex + ox, d, b[1] + ey + oy], [a[0] - ex + ox, d, a[1] - ey + oy], [0, 1, 0]);
    }
    x += adv * (0.96 + 0.1 * k);
  }
}

/* The front of a shed (board: of boards, row 8 of the atlas; else of blocks, row 7): the door in its first bay, a window
   in some of the others — where the facade shader has them (sd: the seed of its facade, 0…1) */
function shedFront(K, N, { id, x1, z1, nx, nz, cnt, bw, yb, fh, sd, board, tint }) {
  K.on(x1, z1, nx, nz); N.on(x1, z1, nx, nz);
  const [d0, d1, dt] = board ? [0.352, 0.648, 0.862] : [0.383, 0.625, 0.762], r = q => rnd(id, 560 + q);
  for (let k = 0; k < cnt; k++) {
    if (k === 0) {
      const w = (d1 - d0) * bw, m = -(d0 + d1) / 2 * bw, s0 = m - Math.max(0.8, w) / 2, s1 = m + Math.max(0.8, w) / 2, y0 = yb > 0.12 ? yb - 0.02 : 0.05, y1 = yb + dt * fh, third = Math.floor(r(0) * 3), c = board && r(1) < 0.6 ? sh(tint, 0.88) : pick(DOORS, id, 561), flip = r(2) < 0.5;
      const u0 = (third + 0.008) / 3, u1 = (third + 0.992) / 3;
      K.use(KIT.sdoor, c).front(s0, s1, y0, y1, 0.04, flip ? u1 : u0, flip ? u0 : u1, 0.004, 0.996);
      if (N.off) continue;
      const fc = board ? sh(tint, 0.8) : pick(FRAMES, id, 562);
      N.plain(fc, 0.8); N.box(s0 - 0.085, s0, 0, 0.055, y0, y1 + 0.09, 'FLRT'); N.box(s1, s1 + 0.085, 0, 0.055, y0, y1 + 0.09, 'FLRT'); N.box(s0, s1, 0, 0.055, y1, y1 + 0.09, 'FTD');
      if (!board) N.use(KIT.conc, CONC).box(s0 - 0.2, s1 + 0.2, 0, 0.05, y1 + 0.09, y1 + 0.24, 'FLRTD', [2, 1], r(3), 0.2);
      const hs = flip ? 1 : -1, hx = hs < 0 ? s0 : s1;   // strap hinges, the padlock on its hasp at the other side
      N.plain(IRON, 0.6, 0.45); for (const y of [0.16, 0.82]) N.box(Math.min(hx, hx - hs * 0.42), Math.max(hx, hx - hs * 0.42), 0.04, 0.05, y0 + (y1 - y0) * y - 0.02, y0 + (y1 - y0) * y + 0.02, 'FLRTD');
      const lx = hs < 0 ? s1 : s0; N.box(lx - 0.07, lx + 0.07, 0.04, 0.062, y0 + 0.98, y0 + 1.02, 'FLRTD'); N.plain(hb('#8d8a7f'), 0.4, 0.7).box(lx - 0.028, lx + 0.028, 0.055, 0.085, y0 + 0.9, y0 + 0.97, 'FLRTD');
      N.use(KIT.conc, CONC).box(s0 - 0.12, s1 + 0.12, 0, 0.42, 0, Math.max(0.07, yb - 0.04), 'FLRT', [2, 1], r(4), 0.1);   // a step before it
      continue;
    }
    if (h12(k + sd * 97, sd * 97) >= 0.35) continue;
    const m = -(k + 0.5) * bw, [w, b, t] = board ? [0.266 * bw, 0.5, 0.797] : [0.25 * bw, 0.545, 0.76], s0 = m - w / 2, s1 = m + w / 2, y0 = yb + b * fh, y1 = yb + t * fh, shut = r(10 + k) < 0.3, u = shut ? 0.5 : 0;
    K.use(KIT.box, shut ? sh(tint, 0.95) : WHITE, 60).front(s0, s1, y0, y1, 0.03, u + 0.006, u + 0.494, 0.506, 0.994);
    if (N.off) continue;
    const fc = pick(FRAMES, id, 563), e = 0.07;
    N.plain(fc, 0.75); N.box(s0 - e, s0, 0, 0.05, y0 - e, y1 + e, 'FLRTD'); N.box(s1, s1 + e, 0, 0.05, y0 - e, y1 + e, 'FLRTD'); N.box(s0, s1, 0, 0.05, y1, y1 + e, 'FTD'); N.box(s0 - e - 0.03, s1 + e + 0.03, 0, 0.09, y0 - e, y0 - e + 0.03, 'FLRTD');
  }
}
const WHITE = hb('#ffffff');

// the boards nailed up the corners of a shed of boards
function cornerBoards(N, ring, tint, y0, y1) {
  const n = ring.length >> 1, c = sh(tint, 0.86), w = 0.11, t = 0.025;
  for (let i = 0; i < n; i++) {
    const p = (i + n - 1) % n, j = (i + 1) % n, x = ring[2 * i], z = ring[2 * i + 1];
    const ax = ring[2 * j] - x, az = ring[2 * j + 1] - z, al = Math.hypot(ax, az), bx = ring[2 * p] - x, bz = ring[2 * p + 1] - z, bl = Math.hypot(bx, bz);
    if (al < 0.6 || bl < 0.6 || ax * bz - az * bx <= 0.3 * al * bl) continue;   // an outer corner, near enough square
    // the wall i runs from this corner, the wall p to it; the pen's s goes against the ring (kit.js)
    N.plain(c, 0.85); N.on(x, z, az / al, -ax / al); N.box(-w, t, 0, t, y0, y1, 'FL');
    N.on(x, z, -bz / bl, bx / bl); N.box(-t, w, 0, t, y0, y1, 'FR');
  }
}

export { cornerBoards, garageFront, shedFront };
