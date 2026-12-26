import * as THREE from 'three';
import { wallTopSet } from '../buildings/roofs.js';
import { due, pause } from '../core/pause.js';
import { hb, rnd } from '../core/util.js';
import { READ, mkCanvas, toTex } from '../render/textures.js';
import { COL } from '../world/data.js';
import { HEDGE_TAG } from '../world/climb-tags.mjs';
import { SegGrid } from '../core/seg-grid.mjs';
import { toLocal } from '../../server/vehicles.mjs';
import { shadowsChanged } from '../render/sun-cascades.js';
import { POLE_DOWN } from '../world/data.js';
import { inBox } from '../world/fence-break.mjs';
import { terrainH } from '../world/terrain.js';
import { LMB } from './core.js';
import { lmStd } from './index.js';
import { PIECE, lazyLod, lmSpeck } from './lazy-tiles.js';

/* ---------- the hedges of the city ----------
   From OpenStreetMap through tools/city-fences.js: YARDS.hedges [kind, height, points, width], every barrier=hedge in
   the square of the city, those of the parks and of the fortress too, the look of the street photos
   (tools/hedge-photos.js):
   - clip: clipped, flat-topped, the edges of the top rounded (privet, hawthorn, spiraea along the alleys of the parks);
   - free: a row of shrubs grown free, lumpy, its top rising and falling, a lighter green (lilac, mock orange);
   - conifer: a row of junipers or thujas, dark blue-green, a rounded point to each plant;
   - bush: round clipped shrubs side by side, each its own ball.
   A ring of the section every STEP metres along the line, the section bent round the corners (mitred, no ring in the
   fold of a corner), its width and height wandering by the kind's noise and each vertex a little off the surface, so
   the outline is leafy; a rounded end where the hedge stops (at an opening for a path, at its end). One leaf texture,
   painted here (leaves in layers over the dark inside, a normal map from them), tinted by the vertex colours: the
   green of the kind, darker down to the foot, patches along the line. The shader lifts every vertex by the ground
   under it (src/world/terrain.js): the hedge follows the slope.
   The body meets both faces and the ends up to the top and vaults a hedge up to 1.9 m (src/game/player.js); a car goes
   through it, slowed by the branches, and leaves it pressed down where it went (hedgeUnder, pressHedge below). Bullets pass (leaves stop none), a grenade is caught by the leaves (src/world/fence-shots.mjs nade):
   the bots see through it by the optical depth of server/foliage.mjs
   and walk round it (src/buildings/houses.mjs yardObstacles). Tiles of TILE metres, built near the eye only
   (src/landmarks/lazy-tiles.js, hedgesLod from updateLod in src/render/post.js); the walk is set up at the load. */
const TILE = 400, STEP = 0.3, TEXM = 0.8;   // metres: a tile, between the rings, one repeat of the leaf texture
// HEDGE_TAG (src/world/climb-tags.mjs): the COL tag of the hedges, which the body climbs over however tall
const FACE_R = 0.08;   // the radius of the walls of the faces, FACE_R inside the leaves

// the section of a clipped hedge: [across in half widths (− the left), up in heights], from the foot on the left over
// the top
const SECT = [[-0.9, -0.12], [-1, 0.1], [-1.01, 0.5], [-1, 0.86], [-0.93, 0.96], [-0.62, 1], [0, 1.01], [0.62, 1], [0.93, 0.96], [1, 0.86], [1.01, 0.5], [1, 0.1], [0.9, -0.12]];
// the greens of the kinds
const GREENS = { clip: ['#4b7530', '#43692b', '#557d35', '#3e6528'], free: ['#6b9a3c', '#74a043', '#5f8e37', '#7ba646', '#668f3a'], conifer: ['#2d5232', '#335a36', '#294b30'], bush: ['#527f33', '#4a7630', '#5a8638'] };
/* a clipped hedge: how its width and height wander along the line ([share, over metres] of smooth noise), how far a
   vertex strays off the surface (m), the rings past an end ([out in widths, width, height] shares) */
const CLIP = { w: [[0.035, 1.6], [0.012, 0.35]], h: [[0.025, 2.3], [0.012, 0.45]], jit: 0.018, end: [[0.07, 0.9, 0.985], [0.13, 0.58, 0.93]] };
/* the plants of a row (free, conifer, bush): spacing along the line, radius and height as shares of the half width and
   the height (each plant its own between the two), how far one strays off the line (widths); the bumps of its outline,
   big and small ([count, share, spread in radians] each), how far a vertex strays (radii), the height (share) they bulge
   from; the vertices round a ring, the shade at the foot, a green of its own to each plant (else one to the row), the
   sprays of leaves standing out of it ([cards a square metre of its surface, size from, to in metres]); the shape: its
   radius at the share t of its height */
const PLANT = {
  free: { gap: [0.42, 0.72], r: [0.75, 1.15], h: [0.62, 1.12], off: 0.14, bumps: [[5, 0.08, 0.18, 0.6], [12, 0.04, 0.1, 0.3]], jit: 0.06, mid: 0.5,
    around: 16, foot: 0.62, own: true, sprays: [2.6, 0.3, 0.5],
    shape: t => t < 0.55 ? 0.74 + 0.26 * Math.sin(Math.PI / 2 * Math.max(0, t) / 0.55) : Math.sqrt(Math.max(0, 1 - ((t - 0.55) / 0.45) ** 2)) },
  conifer: { gap: [0.6, 0.75], r: [0.85, 1.05], h: [0.85, 1.08], off: 0.04, bumps: [[3, 0.03, 0.06, 0.5]], jit: 0.03, mid: 0.4, around: 12, foot: 0.52,
    shape: t => t < 0.2 ? 0.78 + 1.1 * Math.max(0, t) : Math.pow((1 - t) / 0.8, 0.72) },
  bush: { gap: [1.02, 1.08], r: [0.92, 1.08], h: [0.9, 1.1], off: 0.02, bumps: [[2, 0.02, 0.04, 0.6]], jit: 0.015, mid: 0.5, around: 12, foot: 0.55,
    shape: t => Math.sqrt(Math.max(0, 1 - Math.pow(2 * Math.max(0, t) - 1, 2))) * 0.96 + 0.04 }
};
const LEVELS = [-0.06, 0.06, 0.2, 0.36, 0.52, 0.67, 0.8, 0.91, 0.975];   // the rings of a plant (shares of its height)

// smooth noise in [−1, 1] over s (period 1), and the wandering of a kind's spec
const noise = (seed, s) => { const i = Math.floor(s), f = s - i, u = f * f * (3 - 2 * f); return (rnd(seed, i) * (1 - u) + rnd(seed, i + 1) * u) * 2 - 1; };
const wander = (spec, seed, s) => { let a = 0; for (let k = 0; k < spec.length; k++) a += spec[k][0] * noise(seed * 7 + k, s / spec[k][1]); return a; };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---- the leaves: a seamless tile of almond-shaped leaves in layers over the dark inside, the front ones lighter and
   fuller, each with its shade on what is behind it and the light on its upper half; pale greens the vertex colours
   tint. The normal map takes the brightness for the height: the front leaves stand out of the gaps. */
function leafCanvas() {
  const N = 512, cv = mkCanvas(N, N), g = cv.getContext('2d', READ);
  g.fillStyle = '#28331f'; g.fillRect(0, 0, N, N);
  const LAYERS = [[800, 0.42, 26], [1100, 0.58, 28], [1200, 0.74, 29], [1000, 0.9, 30], [520, 1.06, 29]];
  const leaf = (L, W) => { g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(0, -W, L / 2, 0); g.quadraticCurveTo(0, W, -L / 2, 0); g.fill(); };
  let k = 0;
  for (const [count, light, len] of LAYERS) for (let i = 0; i < count; i++, k++) {
    const x = rnd(k, 1) * N, y = rnd(k, 2) * N, a = rnd(k, 3) * Math.PI * 2, L = len * (0.72 + 0.56 * rnd(k, 4)), W = L * (0.42 + 0.16 * rnd(k, 5));
    const v = light * (0.84 + 0.32 * rnd(k, 6)), warm = rnd(k, 7);
    const col = m => `rgb(${Math.min(255, Math.round((150 + 34 * warm) * v * m))},${Math.min(255, Math.round(178 * v * m))},${Math.min(255, Math.round((120 - 26 * warm) * v * m))})`;
    for (const ox of [0, -N, N]) for (const oy of [0, -N, N]) {
      const cx = x + ox, cy = y + oy; if (cx < -L || cx > N + L || cy < -L || cy > N + L) continue;
      g.save(); g.translate(cx, cy); g.rotate(a);
      g.fillStyle = col(0.55); g.translate(1.5, 2); leaf(L * 1.04, W * 1.1); g.translate(-1.5, -2);   // its shade on the leaves behind
      g.fillStyle = col(1); leaf(L, W);
      g.fillStyle = col(1.16); g.translate(-L * 0.06, -W * 0.12); leaf(L * 0.62, W * 0.42);   // the light on the upper half
      g.restore();
    }
  }
  return cv;
}
/* the sprays of leaves standing out of a free shrub (plant()): two cells side by side, each a round cluster of leaves on
   nothing, the back ones darker, of the colours of leafCanvas; the see-through texels get the mean colour of the
   leaves, so the mip levels grow no dark fringes */
function sprayTex() {
  const S = 256, cv = mkCanvas(S * 2, S), g = cv.getContext('2d', READ);
  const leaf = (L, W) => { g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(0, -W, L / 2, 0); g.quadraticCurveTo(0, W, -L / 2, 0); g.fill(); };
  for (let c = 0; c < 2; c++) {
    g.save(); g.beginPath(); g.rect(c * S, 0, S, S); g.clip();
    for (let k = 0, N = 120; k < N; k++) {
      const q = c * 1000 + k, a = rnd(q, 1) * Math.PI * 2, d = Math.pow(rnd(q, 2), 0.7) * S * 0.4, x = c * S + S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
      const L = 30 + 22 * rnd(q, 3), W = L * (0.42 + 0.16 * rnd(q, 4)), v = (0.5 + 0.6 * k / N) * (0.86 + 0.28 * rnd(q, 5)), warm = rnd(q, 6);
      const col = m => `rgb(${Math.min(255, Math.round((150 + 34 * warm) * v * m))},${Math.min(255, Math.round(178 * v * m))},${Math.min(255, Math.round((120 - 26 * warm) * v * m))})`;
      g.save(); g.translate(x, y); g.rotate(a + (rnd(q, 7) - 0.5) * 1.2);   // a leaf points out of the cluster
      g.fillStyle = col(1); leaf(L, W);
      g.fillStyle = col(1.16); g.translate(-L * 0.06, -W * 0.12); leaf(L * 0.62, W * 0.42);
      g.restore();
    }
    g.restore();
  }
  const id = g.getImageData(0, 0, S * 2, S), d = id.data; let r = 0, gg = 0, b = 0, n = 0;
  for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; n++; }
  r /= n || 1; gg /= n || 1; b /= n || 1;
  for (let k = 0; k < d.length; k += 4) if (d[k + 3] < 8) { d[k] = r; d[k + 1] = gg; d[k + 2] = b; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), S * 2, S, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
function normalCanvas(cv, strength) {
  const N = cv.width, src = cv.getContext('2d').getImageData(0, 0, N, N).data, out = mkCanvas(N, N), o = out.getContext('2d'), img = o.createImageData(N, N), d = img.data;
  const H = new Float32Array(N * N); for (let i = 0; i < N * N; i++) H[i] = (src[4 * i] * 0.3 + src[4 * i + 1] * 0.59 + src[4 * i + 2] * 0.11) / 255;
  const h = (x, y) => H[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = 4 * (y * N + x);
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (0.5 / l + 0.5) * 255; d[i + 3] = 255;
  }
  o.putImageData(img, 0, 0); return out;
}

/* ---- the line of a hedge ---- */
// the points of a run, doubles dropped; closed when it ends where it starts
function line(pts) {
  const P = [];
  for (let i = 0; i + 1 < pts.length; i += 2) { const l = P[P.length - 1]; if (!l || Math.hypot(pts[i] - l[0], pts[i + 1] - l[1]) > 0.02) P.push([pts[i], pts[i + 1]]); }
  const closed = P.length > 3 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 0.05;
  if (closed) P.pop();
  return { P, closed };
}
/* the rings along a line [x, z, s, tx, tz, miter, index]: one at every corner on its bisector, widened by the miter,
   the others every STEP metres on the straight between, none in the fold of a corner (within half · tan of half the
   turn of it), where they would cross the ring of the corner. A closed line ends with its first ring again. */
function stations(P, closed, half) {
  const n = P.length, m = closed ? n : n - 1; if (m < 1) return null;
  const G = [];
  for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); G.push({ a, b, L, tx: (b[0] - a[0]) / L, tz: (b[1] - a[1]) / L }); }
  const corner = k => {
    const q = G[k], p = k ? G[k - 1] : closed ? G[m - 1] : null;
    if (!p) return { tx: q.tx, tz: q.tz, mi: 1, fold: 0 };
    const bx = p.tx + q.tx, bz = p.tz + q.tz, bl = Math.hypot(bx, bz), c = Math.max(-0.9, Math.min(1, p.tx * q.tx + p.tz * q.tz));
    return { tx: bl > 1e-6 ? bx / bl : q.tx, tz: bl > 1e-6 ? bz / bl : q.tz, mi: Math.min(1.8, 1 / Math.sqrt((1 + c) / 2)), fold: half * Math.sqrt(Math.max(0, (1 - c) / (1 + c))) };
  };
  const C = G.map((g, k) => corner(k)), out = [];
  let s = 0;
  for (let k = 0; k < m; k++) {
    const g = G[k], c0 = C[k], c1 = k + 1 < m ? C[k + 1] : closed ? C[0] : { fold: 0 };
    out.push([g.a[0], g.a[1], s, c0.tx, c0.tz, c0.mi, out.length]);
    const u0 = Math.min(c0.fold, g.L * 0.45), u1 = g.L - Math.min(c1.fold, g.L * 0.45), j = Math.max(1, Math.round((u1 - u0) / STEP));
    for (let i = 0; i <= j; i++) { const u = u0 + (u1 - u0) * i / j; if (u > 0.06 && u < g.L - 0.06) out.push([g.a[0] + g.tx * u, g.a[1] + g.tz * u, s + u, g.tx, g.tz, 1, out.length]); }
    s += g.L;
  }
  const g = G[m - 1];
  if (closed) { const f = out[0]; out.push([f[0], f[1], s, f[3], f[4], f[5], 0]); }
  else out.push([g.b[0], g.b[1], s, g.tx, g.tz, 1, out.length]);
  return { st: out, L: s };
}
// the point of the line at the length s along it, and the way it runs there
function pointAt(P, closed, s) {
  const n = P.length, m = closed ? n : n - 1;
  for (let k = 0; k < m; k++) {
    const a = P[k], b = P[(k + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= L || k === m - 1) { const t = Math.max(0, Math.min(1, s / (L || 1))); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / (L || 1), (b[1] - a[1]) / (L || 1)]; }
    s -= L;
  }
  return [P[0][0], P[0][1], 1, 0];
}
// a line moved d to its left (−tz, tx), mitred at the corners
function offsetLine(P, closed, d) {
  const n = P.length, out = [];
  const dir = (i, j) => { const a = P[i], b = P[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  for (let i = 0; i < n; i++) {
    const pa = i > 0 ? dir(i - 1, i) : closed ? dir(n - 1, 0) : null, pb = i < n - 1 ? dir(i, i + 1) : closed ? dir(n - 1, 0) : null;
    let mx, mz, sc = 1;
    if (pa && pb) {
      const ax = -pa[1], az = pa[0], bx = -pb[1], bz = pb[0], l = Math.hypot(ax + bx, az + bz) || 1;
      mx = (ax + bx) / l; mz = (az + bz) / l; sc = Math.min(1.8, 1 / Math.max(0.3, mx * bx + mz * bz));
    } else { const p = pa || pb; mx = -p[1]; mz = p[0]; }
    out.push([P[i][0] + mx * d * sc, P[i][1] + mz * d * sc]);
  }
  if (closed) out.push(out[0]);
  return out;
}

/* ---- the walk: both faces FACE_R inside the leaves, and across the ends, each piece up to 1.5 m long with its own top
   (the ground under it and the height: a long hedge on a slope stops the body at its top everywhere) ---- */
function wall(ax, az, bx, bz, top) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 1.5));
  for (let j = 0; j < n; j++) {
    const x0 = ax + (bx - ax) * j / n, z0 = az + (bz - az) * j / n, x1 = ax + (bx - ax) * (j + 1) / n, z1 = az + (bz - az) * (j + 1) / n, k = COL.s.length / 6;
    COL.add(x0, z0, x1, z1, FACE_R, HEDGE_TAG);
    wallTopSet(k, k + 1, Math.max(terrainH(x0, z0), terrainH(x1, z1)) + top);
  }
}
function walk(e) {
  const [kind, h, pts, w] = E[e], { P, closed } = line(pts); if (P.length < 2) return;
  for (let i = 0; i + 1 < P.length + (closed ? 1 : 0); i++) ROWS.add(...P[i], ...P[(i + 1) % P.length], w / 2, h);
  const off = Math.max(0.05, w / 2 - FACE_R), top = h * (kind === 'free' ? 1.12 : 1.03), sides = [offsetLine(P, closed, off), offsetLine(P, closed, -off)];
  for (const q of sides) for (let i = 0; i + 1 < q.length; i++) wall(q[i][0], q[i][1], q[i + 1][0], q[i + 1][1], top);
  if (!closed) for (const i of [0, P.length - 1]) wall(sides[0][i][0], sides[0][i][1], sides[1][i][0], sides[1][i][1], top);
}

/* ---- a car in a hedge ---- */
const ROWS = new SegGrid(8);   // the middle lines: half the width for the radius, the height for the tag
/* how high a hedge the car c (its box B: bodyBox) stands in, metres; 0: in none. y: how high the car is over the ground */
function hedgeUnder(c, B, y = 0) {
  let top = 0; const s = ROWS.s;
  ROWS.near(c.x, c.z, 3.5, id => { const o = id * 6; if (s[o + 5] > Math.max(top, y + 0.2) && inBox(c, B, s[o], s[o + 1], s[o + 2], s[o + 3], s[o + 4])) top = s[o + 5]; });
  return top;
}
const BENT = new Map();   // the geometry of a tile → its heights as they grew
const TRODDEN = [];       // the walls of the faces out of the walk
/* the hedge under the car pressed down to PRESS of its height: the leaves drawn there, and the walk is open there too.
   It stays so till raiseHedges (a new round), or till its tile is drawn anew */
const PRESS = 0.3;
function pressHedge(c, B, S) {
  COL.near(c.x, c.z, 3.2, id => { const o = id * 6, s = COL.s; if (s[o + 5] === HEDGE_TAG && inBox(c, B, s[o], s[o + 1], s[o + 2], s[o + 3], 0)) { s[o + 5] = POLE_DOWN; TRODDEN.push(id); } });
  let any = false;
  for (const t of LIST) {
    if (!t.m || c.x < t.x0 - 60 || c.x > t.x0 + TILE + 60 || c.z < t.z0 - 60 || c.z > t.z0 + TILE + 60) continue;   // a tile holds a hedge by its middle
    for (const m of t.m.children) {
      const A = m.geometry.attributes.position, P = A.array; let k0 = Infinity, k1 = -1, was = BENT.get(m.geometry);
      for (let k = 0; k < P.length; k += 3) {
        if (Math.abs(P[k] - c.x) > 3.2 || Math.abs(P[k + 2] - c.z) > 3.2) continue;
        const [lx, lz] = toLocal(c, P[k], P[k + 2]); if (lx > S.x1 || lx < S.x0 || Math.abs(lz - B.off) > B.hw + 0.08) continue;
        if (!was) { was = new Float32Array(P.length / 3); for (let i = 0; i < was.length; i++) was[i] = P[3 * i + 1]; BENT.set(m.geometry, was); m.geometry.addEventListener('dispose', () => BENT.delete(m.geometry)); }
        const y = was[k / 3] * PRESS; if (P[k + 1] <= y + 0.01) continue;
        P[k + 1] = y; k0 = Math.min(k0, k); k1 = k;
      }
      if (k1 >= 0) { A.addUpdateRange(k0, k1 + 3 - k0); A.needsUpdate = any = true; }
    }
  }
  if (any) shadowsChanged(0);
  return any;
}
function raiseHedges() {
  for (const [g, was] of BENT) { const A = g.attributes.position; for (let i = 0; i < was.length; i++) A.array[3 * i + 1] = was[i]; A.addUpdateRange(0, A.array.length); A.needsUpdate = true; }
  BENT.clear(); for (const id of TRODDEN) COL.s[id * 6 + 5] = HEDGE_TAG; TRODDEN.length = 0;
}

/* ---- the drawing ---- */
const E = [];   // [kind, height, points, width, palette (its own without one), y of the foot (0)]
let buildTile = null;
const TILES = new Map(), LIST = [];
const tileOf = (x, z) => {
  const i = Math.floor(x / TILE), j = Math.floor(z / TILE), k = (i + 2000) * 4096 + j + 2000;
  let t = TILES.get(k); if (!t) { TILES.set(k, t = { x0: i * TILE, z0: j * TILE, s: TILE, recs: [], m: null }); LIST.push(t); }
  return t;
};
/* a shrub of its own at (x, z), w metres across and h high, drawn with the hedges and as far (the plants by the houses
   the landmarks set by hand); y: its foot over the ground. The body walks through it. */
function shrub(x, z, w, h, { kind = 'free', green, y = 0 } = {}) {
  E.push([kind, h, [x, z, x + 0.1, z], w, green, y]); tileOf(x, z).recs.push(E.length - 1);
}
/* a low hedge of its own along pts (flat x, z), w metres wide and h high, drawn as those of OSM; the body steps through it */
function hedge(pts, w, h, { kind = 'clip', green, y = 0 } = {}) {
  E.push([kind, h, pts, w, green, y]); tileOf(pts[0], pts[1]).recs.push(E.length - 1);
}
function hedgesLod(x, z, h, r) { if (buildTile) lazyLod(LIST, x, z, h, r, buildTile); }

// the normals of a section scaled to half across and h up: [across, up] of each vertex, and the length along it
function sectionOf(S, half, h) {
  const N = S.map((p, v) => {
    const a = S[Math.max(0, v - 1)], b = S[Math.min(S.length - 1, v + 1)], dd = (b[0] - a[0]) * half, dy = (b[1] - a[1]) * h, l = Math.hypot(dd, dy) || 1;
    return [-dy / l, dd / l];
  });
  const V = [0]; for (let v = 1; v < S.length; v++) V.push(V[v - 1] + Math.hypot((S[v][0] - S[v - 1][0]) * half, (S[v][1] - S[v - 1][1]) * h));
  return { N, V };
}
// a triangle facing the way its vertex normals do
function tri(T, a, b, c) {
  const p = T.p, n = T.n;
  const ux = p[3 * b] - p[3 * a], uy = p[3 * b + 1] - p[3 * a + 1], uz = p[3 * b + 2] - p[3 * a + 2], vx = p[3 * c] - p[3 * a], vy = p[3 * c + 1] - p[3 * a + 1], vz = p[3 * c + 2] - p[3 * a + 2];
  const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
  const sx = n[3 * a] + n[3 * b] + n[3 * c], sy = n[3 * a + 1] + n[3 * b + 1] + n[3 * c + 1], sz = n[3 * a + 2] + n[3 * b + 2] + n[3 * c + 2];
  if (fx * sx + fy * sy + fz * sz >= 0) T.i.push(a, b, c); else T.i.push(a, c, b);
}
function vert(T, x, y, z, nx, ny, nz, u, v, c) {
  const k = T.p.length / 3, l = Math.hypot(nx, ny, nz) || 1;
  T.p.push(x, y, z); T.n.push(nx / l, ny / l, nz / l); T.t.push(u, v); T.c.push(c[0], c[1], c[2]); T.l.push(0);
  return k;
}
// the rings R (each [x, z, s, tx, tz, across, up, top lift, index, out along]) of one hedge or one ball, joined, the
// ends capped; gives way every SOME rings (buildTile below)
const SOME = 24;
function* skin(T, e, R, S, half, h, green, caps) {
  const K = CLIP, { N, V } = sectionOf(S, half, h), nv = S.length, base = [];
  for (const [x, z, s, tx, tz, ws, hs, lift, si, along] of R) {
    const lx = -tz, lz = tx, k0 = T.p.length / 3;
    const patch = 0.9 + 0.1 * noise(e * 9 + 4, Math.max(0, s) / 0.9) + 0.06 * noise(e * 9 + 5, Math.max(0, s) / 0.27);
    for (let v = 0; v < nv; v++) {
      const [pd, py] = S[v], up = Math.max(0, Math.min(1, py * 3)), j = 1 + K.jit / Math.max(0.3, half) * (rnd(e * 131 + v, si) * 2 - 1) * up;
      const d = pd * half * ws * j, y = py * h * hs * (py > 0 ? 1 + (K.jit / h) * (rnd(e * 137 + v, si) * 2 - 1) * up : 1) + (v === nv >> 1 ? lift : 0);
      const shade = (0.5 + 0.5 * smooth(-0.05, 0.55, py)) * (py >= 0.95 ? 1.07 : 1) * patch * (0.97 + 0.06 * rnd(e * 139 + v, si));
      const nd = N[v][0], ny = N[v][1], c = [green[0] * shade, green[1] * shade, green[2] * shade];
      vert(T, x + lx * d, y, z + lz * d, lx * nd + tx * along, ny, lz * nd + tz * along, s / TEXM, V[v] / TEXM, c);
    }
    if (base.push(k0) % SOME === 0) yield;
  }
  for (let r = 0; r + 1 < base.length; r++) {
    for (let v = 0; v + 1 < nv; v++) { const a = base[r] + v, b = base[r] + v + 1, c = base[r + 1] + v + 1, d = base[r + 1] + v; tri(T, a, b, d); tri(T, b, c, d); }
    if (r % SOME === SOME - 1) yield;
  }
  if (caps) for (const [r, sg] of [[0, -1], [base.length - 1, 1]]) {   // a fan over the last ring, from its middle
    const k0 = base[r], [, , s, tx, tz] = R[r];
    let cx = 0, cy = 0, cz = 0; for (let v = 0; v < nv; v++) { cx += T.p[3 * (k0 + v)]; cy += T.p[3 * (k0 + v) + 1]; cz += T.p[3 * (k0 + v) + 2]; }
    const c = [T.c[3 * (k0 + (nv >> 1))], T.c[3 * (k0 + (nv >> 1)) + 1], T.c[3 * (k0 + (nv >> 1)) + 2]];
    const m = vert(T, cx / nv + tx * sg * 0.03, cy / nv, cz / nv + tz * sg * 0.03, tx * sg, 0.3, tz * sg, s / TEXM + 0.2, 0.5, c);
    for (let v = 0; v + 1 < nv; v++) tri(T, m, k0 + v, k0 + v + 1);
  }
}
/* one plant of a row: a lathe of LEVELS rings round its stem at (x, z), radius r and height H, shaped by the kind,
   bulging in a few bumps (the shrub's own masses) and every vertex a little off them; darker down to the foot, the
   bumps lighter. The normals from the grid itself. */
function plant(T, F, seed, x, z, r, H, kind, green, y0 = 0) {
  const K = PLANT[kind], AROUND = K.around, bumps = [];
  for (let b = 0, q = 0; b < K.bumps.length; b++) {   // directions on the upper part of the plant and its sides
    const [nb, a0, a1, spread] = K.bumps[b];
    for (let k = 0; k < nb; k++, q++) {
      const a = rnd(seed, 20 + q) * Math.PI * 2, el = 0.15 + rnd(seed, 60 + q) * 1.2;
      bumps.push([Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el), a0 + (a1 - a0) * rnd(seed, 100 + q), spread * spread]);
    }
  }
  const NL = LEVELS.length, G = [], tone = 0.92 + 0.16 * rnd(seed, 7);
  for (let j = 0; j <= NL; j++) for (let i = 0; i <= AROUND; i++) {
    const t = j < NL ? LEVELS[j] : 1, a = (i % AROUND) / AROUND * Math.PI * 2, f = j < NL ? K.shape(t) : 0;
    // the direction of the vertex from the middle of the plant, for the bumps
    const pol = Math.PI * (1 - Math.max(0, Math.min(1, t))), ux = Math.cos(a) * Math.sin(pol), uy = Math.cos(pol), uz = Math.sin(a) * Math.sin(pol);
    let rho = 1;
    for (const [bx, by, bz, A, s2] of bumps) { const ang = Math.acos(Math.max(-1, Math.min(1, ux * bx + uy * by + uz * bz))); rho += A * Math.exp(-(ang * ang) / s2); }
    // the point of the lathe moved out of the middle of the plant (mid of its height) by the bumps and the jitter
    const g = rho + (t > 0 && j < NL ? K.jit * (rnd(seed * 31 + j, i % AROUND) * 2 - 1) : 0), rr = r * f * g, y = y0 + K.mid * H + (t * H - K.mid * H) * g;
    const shade = (K.foot + (1 - K.foot) * smooth(-0.05, 0.6, t)) * (0.9 + 0.9 * (rho - 1)) * tone * (0.96 + 0.08 * rnd(seed * 37 + j, i % AROUND));
    G.push([x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, (i / AROUND) * Math.PI * 2 * r / TEXM, t * H / TEXM, shade]);
  }
  const W = AROUND + 1, at = (j, i) => G[j * W + i], k0 = T.p.length / 3, NG = [];
  for (let j = 0; j <= NL; j++) for (let i = 0; i <= AROUND; i++) {
    const P = at(j, i), L = at(j, (i + AROUND - 1) % AROUND), R = at(j, (i + 1) % AROUND), D = at(Math.max(0, j - 1), i), U = at(Math.min(NL, j + 1), i);
    let nx, ny, nz;
    if (j === NL) { nx = 0; ny = 1; nz = 0; }
    else {   // round (R − L) × up (U − D), turned outwards
      const ax = R[0] - L[0], ay = R[1] - L[1], az = R[2] - L[2], bx = U[0] - D[0], by = U[1] - D[1], bz = U[2] - D[2];
      nx = ay * bz - az * by; ny = az * bx - ax * bz; nz = ax * by - ay * bx;
      if (nx * (P[0] - x) + nz * (P[2] - z) < 0) { nx = -nx; ny = -ny; nz = -nz; }
    }
    vert(T, P[0], P[1], P[2], nx, ny, nz, P[3], P[4], [green[0] * P[5], green[1] * P[5], green[2] * P[5]]);
    const l = Math.hypot(nx, ny, nz) || 1; NG.push([nx / l, ny / l, nz / l]);
  }
  for (let j = 0; j < NL; j++) for (let i = 0; i < AROUND; i++) {
    const a = k0 + j * W + i, b = a + 1, c = a + W + 1, d = a + W;
    if (j === NL - 1) { tri(T, a, b, d); continue; }   // up to the top of the plant: one point
    tri(T, a, b, d); tri(T, b, c, d);
  }
  if (!F || !K.sprays) return;
  /* the sprays standing out of it (F, the leaves on nothing of sprayTex): a card across the surface at a point of its
     upper part, its foot in the leaves, the rest out, turned round the normal at random and leaning a little; the
     normal of the card is that of the surface, so it is lit as the plant there; both faces (two windings) */
  const [dens, s0, s1] = K.sprays, n = Math.min(48, Math.round(dens * 2 * Math.PI * r * H));
  for (let q = 0; q < n; q++) {
    const sd = seed * 131 + q, j = 2 + Math.floor(rnd(sd, 1) * (NL - 3)), i = Math.floor(rnd(sd, 2) * AROUND), fu = rnd(sd, 3), fv = rnd(sd, 4);
    const mix = (A, k) => (A[j * W + i][k] * (1 - fu) + A[j * W + i + 1][k] * fu) * (1 - fv) + (A[(j + 1) * W + i][k] * (1 - fu) + A[(j + 1) * W + i + 1][k] * fu) * fv;
    const px = mix(G, 0), py = mix(G, 1), pz = mix(G, 2), sh = mix(G, 5) * 1.06;
    let nx = mix(NG, 0), ny = mix(NG, 1), nz = mix(NG, 2); const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    // a tangent (across the normal, level), turned round the normal by phi: the card's side; its up: the normal leaning
    let tx = -nz, tz = nx; const tl = Math.hypot(tx, tz); if (tl < 0.2) { const a = rnd(sd, 5) * Math.PI * 2; tx = Math.cos(a); tz = Math.sin(a); } else { tx /= tl; tz /= tl; }
    const bx = ny * tz, by = nz * tx - nx * tz, bz = -ny * tx, phi = rnd(sd, 6) * Math.PI, c = Math.cos(phi), si = Math.sin(phi);
    const vx = tx * c + bx * si, vy = by * si, vz = tz * c + bz * si;
    const wx = vy * nz - vz * ny, wy = vz * nx - vx * nz, wz = vx * ny - vy * nx, lean = (rnd(sd, 7) * 2 - 1) * 0.5, cl = Math.cos(lean), sl = Math.sin(lean);
    const ux = nx * cl + wx * sl, uy = ny * cl + wy * sl, uz = nz * cl + wz * sl, S = s0 + (s1 - s0) * rnd(sd, 8), u0 = rnd(sd, 9) < 0.5 ? 0 : 0.5;
    const col = [green[0] * sh, green[1] * sh, green[2] * sh], k = F.p.length / 3;
    for (const [e, f, uu, vv] of [[-0.5, -0.4, u0, 1], [0.5, -0.4, u0 + 0.5, 1], [0.5, 0.6, u0 + 0.5, 0], [-0.5, 0.6, u0, 0]])
      vert(F, px + (vx * e + ux * f) * S, py + (vy * e + uy * f) * S, pz + (vz * e + uz * f) * S, nx, ny, nz, uu, vv, col);
    F.i.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 2, k + 1, k, k + 3, k + 2);
  }
}
// the plants of a row along the line: each its own size, a little off the line, so close they grow together (free,
// conifer) or a hair apart (bush)
function* plants(T, F, e, P, closed, L, kind, h, w, green, greens, y0) {
  const K = PLANT[kind];
  for (let s = 0, k = 0; s < L; k++) {
    const seed = e * 997 + k, r = w / 2 * (K.r[0] + (K.r[1] - K.r[0]) * rnd(seed, 1)), H = h * (K.h[0] + (K.h[1] - K.h[0]) * rnd(seed, 2));
    const step = w * (K.gap[0] + (K.gap[1] - K.gap[0]) * rnd(seed, 3)), sc = Math.min(L - r * 0.6, Math.max(r * 0.6, s + (k ? step / 2 : r * 0.6)));
    const [x, z, tx, tz] = pointAt(P, closed, sc), o = (rnd(seed, 4) * 2 - 1) * K.off * w;
    const g = K.own ? hb(greens[Math.floor(rnd(seed, 5) * greens.length)]) : null;
    plant(T, F, seed, x - tz * o, z + tx * o, r, H, kind, g ? [g[0] / 255, g[1] / 255, g[2] / 255] : green, y0); yield SEAM;
    s = sc + step / 2; if (L < r * 1.3) break;   // a short run: one plant
  }
}
// one hedge into T (the body) and F (its sprays), a little at a time; SEAM: what is in them so far may go into a mesh
const SEAM = 1;
function* drawHedge(T, F, e) {
  const [kind, h, pts, w, pal, y0] = E[e], half = w / 2, { P, closed } = line(pts); if (P.length < 2) return;
  const greens = GREENS[pal || kind] || GREENS.clip, g = hb(greens[Math.floor(rnd(e, 9) * greens.length)]), green = [g[0] / 255, g[1] / 255, g[2] / 255];
  const at = stations(P, closed, half); if (!at) return;
  if (PLANT[kind]) { yield* plants(T, F, e, P, closed, at.L, kind, h, w, green, greens, y0); return; }
  // a clipped hedge: the rings of its section along the line, a rounded end at each end of an open one
  const K = CLIP, R = [];
  const ring = (x, z, s, tx, tz, mi, si, wsc = 1, hsc = 1, along = 0) => {
    const q = Math.max(0, s);
    R.push([x, z, s, tx, tz, (1 + wander(K.w, e * 3 + 1, q)) * wsc * mi, (1 + wander(K.h, e * 3 + 2, q)) * hsc, 0, si, along]);
  };
  const st = at.st, last = st.length - 1;
  if (!closed) { const [x, z, , tx, tz] = st[0]; for (let k = K.end.length - 1; k >= 0; k--) { const [o, ws, hs] = K.end[k]; ring(x - tx * o * w, z - tz * o * w, -o * w, tx, tz, 1, 9000 + k, ws, hs, -(1 - ws)); } }
  for (const [x, z, s, tx, tz, mi, si] of st) ring(x, z, s, tx, tz, mi, si);
  if (!closed) { const [x, z, s, tx, tz] = st[last]; for (let k = 0; k < K.end.length; k++) { const [o, ws, hs] = K.end[k]; ring(x + tx * o * w, z + tz * o * w, s + o * w, tx, tz, 1, 9100 + k, ws, hs, 1 - ws); } }
  yield* skin(T, e, R, SECT, half, h, green, !closed); yield SEAM;
}

/* Sets up the walk of every hedge and the tiles that draw them. */
async function lmHedges() {
  const Y = window.YARDS; if (!Y?.hedges?.length) return;
  for (const r of Y.hedges) {
    if (due()) await pause();
    const e = E.push(r) - 1, p = r[2], k = (p.length >> 2) << 1; walk(e); tileOf(p[k], p[k + 1]).recs.push(e);
  }
  const map = toTex(leafCanvas(), true, true), normalMap = toTex(normalCanvas(map.image, 3.2), false, true);
  const mat = lmStd({ map, normalMap, normalScale: new THREE.Vector2(0.9, 0.9), vertexColors: true, roughness: 0.88, metalness: 0 }, 'hedges');
  const spr = lmStd({ map: sprayTex(), vertexColors: true, alphaTest: 0.5, roughness: 0.85, metalness: 0 }, 'hedge-sprays');
  lmSpeck(mat, true); lmSpeck(spr, true);   // a car treads them down
  buildTile = function* (t) {   // (lazy-tiles.js)
    const T = new LMB(), F = new LMB(), take = (b, m) => { const o = b.take(m); if (o) { o.name = 'hedges'; o.userData.edited = true; } return o; };
    for (const e of t.recs) for (const seam of drawHedge(T, F, e)) {
      yield; if (seam !== SEAM) continue;
      if (T.size > PIECE) yield take(T, mat);
      if (F.size > PIECE) yield take(F, spr);
    }
    yield take(T, mat); yield take(F, spr);
  };
}

export { hedge, HEDGE_TAG, hedgeUnder, hedgesLod, lmHedges, pressHedge, raiseHedges, shrub };
