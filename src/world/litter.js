import * as THREE from 'three';
import { POST, U, camera, renderer, scene, sun } from '../render/renderer.js';
import { LITE } from '../render/device.js';
import { STATE } from '../core/state.js';
import { TTILE } from '../core/env.js';
import { area2, hash, pip } from '../core/util.js';
import { rgNear, rgPaved } from '../landmarks/rigas-street.mjs';
import { parkingPaved } from '../landmarks/parking.js';
import { AREAS, BGRID, BLD, inBuilding, onCarriage, wetTree } from './data.js';
import { roadHeightAt, shadeGround, shadeKind } from './road-surface.js';
import { walkH } from './walkgrid.js';
import { tileKey, treeTiles } from './trees.js';
import { TREE_SIZE } from './tree-models.js';
import { FALLING, LAWN_ONLY, LIT_U, cone, dust, leaf, litterMaterials, stone, twig, weed } from './litter-models.js';

/* ---------- what lies on the ground ----------
   The ground of the city was swept clean: asphalt, paving, a lawn, and nothing on them. Now there lies what does under
   every tree and along every kerb: fallen leaves of the tree they fell from (it is the middle of August here), twigs, cones
   under the pines and the spruces, pebbles, weeds in the cracks at the foot of the walls and the kerbs, rosettes of plantain
   in the lawns; and from the crowns now and then a leaf comes down.
   None of it is stored or loaded. The ground is cut into cells of CELL metres, and what lies in one is thrown by dice that
   start from the numbers of the cell (fill), so it is the same each time one comes there, and for everyone. A cell is filled when
   the eye comes near, a few in a frame (BUDGET), by what the city knows: the trees and how wide their crowns are, where the
   raised pavements end, the walls of the houses, the carriageways, where wheels sweep all of it aside, the water.
   Five shapes (src/world/litter-models.js), one draw each and one more for its shadow. How far they go: SHAPES, and never farther than
   where they are still a pixel and a half wide. Only a picture: nothing is met, nothing is heard, no bot looks for it.
   Not on a phone and on built-in graphics (LITE); by the slider «Трава» of the settings (GFX.grass) it goes with the grass. */
const ON = POST && !LITE;
const CELL = 4, BUDGET = 0.6, KEEP = 1400, TAU = Math.PI * 2;   // metres; ms a frame; cells remembered
const SHAPES = [   // how far they are laid out (the share of the reach), the most of each
  { make: leaf, far: 1, cap: 9000 }, { make: twig, far: 0.5, cap: 900 }, { make: stone, far: 0.4, cap: 3000 }, { make: weed, far: 1, cap: 2600 }, { make: cone, far: 0.6, cap: 700 }, { make: dust, far: 1, cap: 1200, flat: true }];   // flat: only a tint of the ground, no body
const LEAF = 0, TWIG = 1, STONE = 2, WEED = 3, CONE = 4, DUST = 5, EACH = 8;   // numbers of a thing: x, y, z, size, turn, seed, curl, sort
const LEAFY = [0, 5, 4.4, 0, 1.2];   // leaves to a square metre at the trunk, by the kind of the tree (src/world/tree-models.js)
const STAT = { cells: 0, items: 0, tris: 0, fill: 0, pack: 0, worst: 0, rush: false };   // for the tools: window.__city.litter; rush: every cell at once

function dice(i, j) {
  let a = Math.imul(i, 73856093) ^ Math.imul(j, 19349663);
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// how the wind has gathered it: 0 … 1 in lumps of s metres
function lump(x, z, s) {
  x /= s; z /= s; const i = Math.floor(x), j = Math.floor(z), w = v => v * v * (3 - 2 * v), u = w(x - i), v = w(z - j), h = (a, b) => hash((i + a) * 7919 ^ (j + b) * 104729);
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
}
const step = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

/* ---------- the trees, by cells of 12 m ---------- */
const TC = 12;
function treesOf(t) {
  if (t.byLitter?.n === t.list.length) return t.byLitter.m;
  const m = new Map(), l = t.list;
  for (let i = 0; i < l.length; i += 6) {
    const k = Math.floor(l[i] / TC) * 65536 + Math.floor(l[i + 1] / TC), S = TREE_SIZE[l[i + 2]]; let a = m.get(k); if (!a) m.set(k, a = []);
    a.push({ x: l[i], z: l[i + 1], kind: l[i + 2], R: S[1] * l[i + 3], H: S[0] * l[i + 5], v: l[i + 4], sort: l[i + 2] === 1 ? ((l[i + 4] * 7) % 1 < 0.6 ? 0 : 2) : 1 });   // the broad ones: limes and maples
  }
  t.byLitter = { n: l.length, m }; return m;
}
function treesIn(x0, z0, x1, z1) {
  const out = [];
  for (let i = Math.floor(x0 / TTILE); i <= Math.floor(x1 / TTILE); i++) for (let j = Math.floor(z0 / TTILE); j <= Math.floor(z1 / TTILE); j++) {
    const t = treeTiles.get(tileKey(i, j)); if (!t) continue; const m = treesOf(t);
    for (let a = Math.floor(Math.max(x0, t.x0) / TC); a <= Math.floor(Math.min(x1, t.x0 + TTILE) / TC); a++) for (let b = Math.floor(Math.max(z0, t.z0) / TC); b <= Math.floor(Math.min(z1, t.z0 + TTILE) / TC); b++) for (const e of m.get(a * 65536 + b) || []) if (e.x >= x0 && e.x <= x1 && e.z >= z0 && e.z <= z1) out.push(e);
  }
  return out;
}

/* ---------- a cell ---------- */
// what lies under a point: 2 a raised pavement, 1 asphalt, a car park, 3 a paved floor without kerbs (Rīgas iela, a square), 0 anything else
let squares = null;
function groundOf(x0, z0) {   // → that question for the cell at x0, z0 and a metre round it
  const x1 = x0 + CELL + 1, z1 = z0 + CELL + 1, S = (squares ||= AREAS.filter(a => a.cls === 12)).filter(a => a.bb[0] < x1 && a.bb[2] > x0 - 1 && a.bb[1] < z1 && a.bb[3] > z0 - 1), rg = rgNear(x0 - 1, z0 - 1, x1, z1);
  return (x, z) => (walkH(x, z) > 0.06 ? 2 : rg && rgPaved(x, z) ? 3 : roadHeightAt(x, z) !== null || parkingPaved(x, z) === true ? 1 : S.some(a => pip(x, z, a.rings[0])) ? 3 : 0);
}
const turned = new WeakMap(), side = b => { let s = turned.get(b); if (!s) turned.set(b, s = area2(b.ring) > 0 ? 1 : -1); return s; };   // which way round the outline of a house goes
function fill(i, j) {
  const x0 = i * CELL, z0 = j * CELL, die = dice(i, j), L = SHAPES.map(() => []), T = treesIn(x0 - 14, z0 - 14, x0 + CELL + 14, z0 + CELL + 14);
  let sort = 0;   // of the last leafy(): whose leaves they are
  const leafy = (x, z) => {
    let a = 0, best = 0;
    for (const t of T) { const e = ((x - t.x) ** 2 + (z - t.z) ** 2) / (t.R * t.R); if (e > 12 || !LEAFY[t.kind]) continue; const w = LEAFY[t.kind] * (Math.exp(-1.2 * e) + 0.18 * Math.exp(-0.22 * e)); a += w; if (w > best) { best = w; sort = t.sort; } }
    return a;
  };
  // up: how high over the drawn ground, in whole centimetres (the strip round a house, below): the shader finds that ground in the map of the grass
  const put = (k, x, z, size, curl, what, ok, up = 0) => {
    if (inBuilding(x, z) || wetTree(x, z)) return;
    const y = shadeGround(x, z, null); if (ok && !ok(shadeKind, x, z)) return;
    L[k].push(x, y + up / 100, z, size, die() * TAU, die() * 0.999 + up, curl, what);
  };
  const fallen = (x, z, curl, ok, up) => put(LEAF, x, z, (sort === 0 ? 0.06 + 0.035 * die() : sort === 1 ? 0.036 + 0.024 * die() : 0.08 + 0.055 * die()), curl, sort, ok, up);
  const lay = (x, z, ox, oz, size, much, ok, up = 0) => { if (inBuilding(x + ox * 0.05, z + oz * 0.05) || wetTree(x, z)) return; const y = shadeGround(x + ox * 0.1, z + oz * 0.1, null); if (!ok || ok(shadeKind)) L[DUST].push(x, y + 0.004 + up / 100, z, size, Math.atan2(-ox, oz), die() * 0.999 + up, 0, much); };   // sand, out from the foot of a stone or a wall: ox, oz
  const swept = (kind, x, z) => kind !== 1 || die() < 0.3 || !onCarriage(x, z, -0.7);   // the wheels blow them off the carriageway

  // under the crowns, in drifts
  const DARTS = 104, drift = (x, z) => 0.16 + 1.5 * step(0.36, 0.8, lump(x, z, 1.9));
  if (T.length) for (let n = 0; n < DARTS; n++) {
    const x = x0 + die() * CELL, z = z0 + die() * CELL, a = leafy(x, z), q = die(), c = die(); if (a && q * DARTS / (CELL * CELL) < a * drift(x, z)) fallen(x, z, c * 1.7 - 0.7, swept);
  }
  for (let n = 0; n < 12; n++) { const x = x0 + die() * CELL, z = z0 + die() * CELL; sort = die() < 0.5 ? 0 : 1; if (die() < step(0.4, 0.8, lump(x, z, 4.1))) fallen(x, z, die(), swept); }   // the wind took some farther
  for (let n = 0; n < 4; n++) {
    const x = x0 + die() * CELL, z = z0 + die() * CELL; let near = 9, needles = null;
    for (const t of T) { const e = Math.hypot(x - t.x, z - t.z) / t.R; if (e < near) near = e; if (e < 1.15 && (t.kind === 0 || t.kind === 3)) needles = t; }
    if (near < 1.25 && die() < 0.35) put(TWIG, x, z, 0.1 + 0.32 * die() ** 2, 0, 0, swept);
    if (needles && die() < 0.6) put(CONE, x + die() - 0.5, z + die() - 0.5, needles.kind ? 0.055 : 0.05, 0, needles.kind ? 1 : 0);
  }
  for (let n = 0; n < 5; n++) { const x = x0 + die() * CELL, z = z0 + die() * CELL; if (die() < 0.15 + 0.85 * step(0.4, 0.8, lump(x, z, 3.1))) put(STONE, x, z, 0.007 + 0.022 * die() ** 3, 0, 0, swept); }
  for (let n = 0; n < 9; n++) { const x = x0 + die() * CELL, z = z0 + die() * CELL; if (die() < 0.6 * step(0.45, 0.85, lump(x, z, 5.3))) put(WEED, x, z, 0.09 + 0.09 * die(), 0, LAWN_ONLY, kind => !kind); }

  /* The gutter: the edge of the asphalt and that of a raised pavement (groundOf), found on a lattice of a metre and then to a few
     centimetres. Leaves, grit and sand gather there on the lower side, grass comes up in the joint */
  const N = CELL + 1, kinds = new Uint8Array(N * N), kindAt = groundOf(x0, z0); let one = true;
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const k = kinds[a * N + b] = kindAt(x0 + a, z0 + b); if (k !== kinds[0]) one = false; }
  const LOW = [[-1, 1, 0, -1], [1, -1, 1, -1], [0, 1, -1, 3], [-1, -1, 3, -1]];   // of two neighbours the one that lies lower; −1: no kerb between them
  const gutter = (x, z, kind) => {   // kind: what lies on the lower side
    let gx = 0, gz = 0; for (let k = 0; k < 8; k++) { const c = Math.cos(k * TAU / 8), s = Math.sin(k * TAU / 8); if (kindAt(x + c * 0.35, z + s * 0.35) === kind) { gx += c; gz += s; } }
    const l = Math.hypot(gx, gz); if (l < 1) return; gx /= l; gz /= l;
    if (kind === 1 && kindAt(x - gx * 0.25, z - gz * 0.25) === 0 && kindAt(x - gx, z - gz) & 1) return;   // a gap between the asphalt and the paving that meets it: no kerb there
    const foot = kind ? 0.02 : 0.17, at = (out, along) => [x + gx * out - gz * along, z + gz * out + gx * along], a = leafy(x, z), d = 0.3 + 1.4 * lump(x, z, 2.3), low = k => k < 2;   // past the edge of a slab stands the kerb stone, 0.16 m wide
    if (!kind && a < 0.3) return;   // the edge of a pavement by a lawn: leaves alone, under trees
    if (!a) sort = die() < 0.5 ? 0 : 1;
    for (let n = Math.min(16, Math.floor((2.6 * a + 2) * d + die())); n > 0; n--) { const [px, pz] = at(foot + 0.03 + 0.4 * die() ** 2.2, die() - 0.5); fallen(px, pz, 0.2 + 0.8 * die(), low); }
    if (!kind) return;
    for (let n = Math.floor(8 * d * die()); n > 0; n--) { const [px, pz] = at(foot + 0.01 + 0.45 * die() ** 2, die() - 0.5); put(STONE, px, pz, 0.008 + 0.02 * die() ** 3, 0, 0, low); }
    for (let n = 0; n < 3; n++) if (die() < 0.85 * step(0.38, 0.68, lump(x, z, 6.7))) put(WEED, ...at(foot, die() - 0.5), 0.05 + 0.12 * die() ** 1.5, 0, die() < 0.75 ? 0 : 1);
    lay(...at(foot, 0), gx, gz, 1 + 0.6 * die(), 0.4 + 0.6 * d * die(), low);
  };
  if (!one) for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) for (const [da, db] of [[1, 0], [0, 1]]) {
    if (a + da >= N || b + db >= N) continue; const k0 = kinds[a * N + b], k1 = kinds[(a + da) * N + b + db]; if (k0 === k1) continue;
    const kind = LOW[k0][k1]; if (kind < 0) continue; let s = 0, e = 1; for (let k = 0; k < 6; k++) { const m = (s + e) / 2; if ((kindAt(x0 + a + da * m, z0 + b + db * m) === kind) === (k0 === kind)) s = m; else e = m; }
    gutter(x0 + a + da * (k0 === kind ? s : e), z0 + b + db * (k0 === kind ? s : e), kind);
  }

  /* The foot of the walls: weeds in the joint, leaves the wind has left there. apron: the strip of concrete round a house, 8.5 cm over
     the ground at the wall and 4.5 at its edge (src/buildings/plinths.js) */
  for (const id of BGRID.get((Math.floor(x0 / 60) + 2000) * 4096 + Math.floor(z0 / 60) + 2000) || []) {
    const b = BLD[id], bb = b.bb; if (b.base > 0 || bb[0] > x0 + CELL || bb[2] < x0 || bb[1] > z0 + CELL || bb[3] < z0) continue;
    const r = b.ring, n = r.length >> 1, w = side(b), o = b.apron || 0;
    for (let k = 0; k < n; k++) {
      const q = (k + 1) % n, ax = r[2 * k], az = r[2 * k + 1]; let dx = r[2 * q] - ax, dz = r[2 * q + 1] - az; const l = Math.hypot(dx, dz); if (l < 0.6) continue; dx /= l; dz /= l;
      const mid = (x0 + CELL / 2 - ax) * dx + (z0 + CELL / 2 - az) * dz;
      for (let s = Math.max(0.5, Math.floor(mid) - 2.5); s < Math.min(l, mid + 3.5); s++) {
        const px = ax + dx * s, pz = az + dz * s; if (px < x0 || px >= x0 + CELL || pz < z0 || pz >= z0 + CELL) continue;
        const out = (d, along) => [px + dz * w * d + dx * along, pz - dx * w * d + dz * along], a = leafy(px, pz), d = lump(px, pz, 2.3);
        const strip = o > 0 && !walkH(...out(o + 0.25, 0)) && !walkH(...out(o + 0.5, 0)) && !onCarriage(...out(1.1 * o, 0)) && !inBuilding(...out(1.1 * o, 0)), up = e => (strip && e < o ? Math.round(8.5 - 4 * e / o) : 0);
        if (!a) sort = die() < 0.5 ? 0 : 1;
        for (let c = Math.min(8, Math.floor((1.3 * a + 0.5) * (0.2 + 1.4 * d) + die())); c > 0; c--) { const e = 0.06 + o * die() * 0.85 + 0.32 * die() ** 2; fallen(...out(e, die() - 0.5), 0.2 + 0.8 * die(), null, up(e)); }
        for (let c = 0; c < 2; c++) if (die() < 0.8 * step(0.42, 0.7, lump(px, pz, 4.9))) put(WEED, ...out(0.03, die() - 0.5), 0.06 + 0.18 * die() ** 1.5, 0, Math.floor(die() * 3), kind => kind !== 2 || die() < 0.55, up(0));   // the pavements are weeded
        lay(...out(0.01, 0), dz * w, -dx * w, 0.9 + 0.5 * die(), 0.2 + 0.6 * d * die(), null, up(0));
      }
    }
  }
  return L.map(a => Float64Array.from(a));
}

/* ---------- the sets ---------- */
let SETS = null; const CELLS = new Map(), O = new THREE.Vector3(), WANT = [], at = { i: NaN, j: NaN, R: 0 };
const key = (i, j) => (i + 4096) * 8192 + j + 4096;
function build() {
  const [mat, shade] = litterMaterials();
  SETS = SHAPES.map(({ make, cap, flat }, k) => {
    const g = make(), A = ['iA', 'iB'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }); g.instanceCount = 0;
    const gs = flat ? g : new THREE.InstancedBufferGeometry(); if (!flat) { Object.assign(gs.attributes, g.attributes); gs.setIndex(g.index); gs.instanceCount = 0; }   // the same shapes, only the near ones
    const [m, s] = [mat, shade].map((x, q) => { if (flat && !q) return null; const o = new THREE.Mesh(q ? gs : g, x); o.name = q ? 'litter-shade' : 'litter ' + k; o.frustumCulled = false; o.receiveShadow = !q; o.userData.moves = o.userData.noProbe = true; o.visible = false; if (q) o.renderOrder = 1; scene.add(o); return o; });
    return { g, gs, A, m, s, n: 0, cap, tris: g.index.count / 3 };
  });
}
/* The leaves in the air: two of each leafy tree within AIR metres, over and over (PLACE, src/world/litter-models.js) */
const AIR = 42, SHADE = 17;   // SHADE: how far a shadow is drawn (the shader ends it at 14), and as far as a cell is across
function falling(put, x, z) {
  for (const t of treesIn(x - AIR, z - AIR, x + AIR, z + AIR)) {
    if (!LEAFY[t.kind] || t.kind === 4 || t.H < 4) continue; const y = shadeGround(t.x, t.z, null);
    for (let n = 0; n < 2; n++) { const s = hash(Math.round(t.x * 31) ^ Math.round(t.z * 17) * 7919 ^ n * 104729); put(t.x, y, t.z, t.H * 0.9, s, (s * 97) % 1, t.R * 0.85, FALLING + t.sort); }
  }
}
function pack() {
  const t0 = performance.now(); STAT.items = STAT.tris = 0;
  SETS.forEach((S, k) => {
    const a = S.A[0].array, b = S.A[1].array, far = (at.R * SHAPES[k].far + CELL) ** 2; let n = 0, close = 0;
    const put = (x, y, z, size, turn, seed, curl, sort) => { if (n >= S.cap) return; const o = 4 * n++; a[o] = x - O.x; a[o + 1] = y - O.y; a[o + 2] = z - O.z; a[o + 3] = size; b[o] = turn; b[o + 1] = seed; b[o + 2] = curl; b[o + 3] = sort; };
    if (k === LEAF) falling(put, O.x, O.z);
    for (const [i, j, d] of WANT) { if (d > far) break; if (d < SHADE * SHADE) close = -1; else if (close < 0) close = n; const c = CELLS.get(key(i, j)); if (!c) continue; const l = c[k]; for (let o = 0; o < l.length; o += EACH) put(l[o], l[o + 1], l[o + 2], l[o + 3], l[o + 4], l[o + 5], l[o + 6], l[o + 7]); }
    if (close < 0) close = n; if (S.m) S.gs.instanceCount = close; S.n = S.g.instanceCount = n; for (const e of S.A) { e.clearUpdateRanges(); e.addUpdateRange(0, n * 4); e.needsUpdate = n > 0; }
    STAT.items += n; STAT.tris += (n + (S.m ? close : 0)) * S.tris;
  });
  STAT.pack = +(performance.now() - t0).toFixed(2);
}
let frame = 0, open = [], dirty = false;
const eyeOver = p => p.y - shadeGround(p.x, p.z, p.y);   // how high the eye is over what it stands on
// Each frame, after grassFrame (its map says where the lawns are). R: how far the grass goes, m
function litterFrame(R) {
  if (!ON) return;
  if (!SETS) build();
  const p = camera.position, reach = R * 0.85; frame++;
  const i = Math.floor(p.x / CELL), j = Math.floor(p.z / CELL);
  if (i !== at.i || j !== at.j || reach !== at.R) {
    Object.assign(at, { i, j, R: reach }); WANT.length = 0; const n = Math.ceil(reach / CELL);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const d = (a * CELL) ** 2 + (b * CELL) ** 2; if (d <= (reach + CELL) ** 2) WANT.push([i + a, j + b, d]); }
    WANT.sort((a, b) => a[2] - b[2]); O.set((i + 0.5) * CELL, p.y, (j + 0.5) * CELL); open = WANT.filter(([a, b]) => !CELLS.has(key(a, b))).reverse(); dirty = true;
    if (CELLS.size > KEEP) for (const k of CELLS.keys()) { if (CELLS.size <= KEEP * 0.7) break; if (Math.max(Math.abs(Math.floor(k / 8192) - 4096 - i), Math.abs(k % 8192 - 4096 - j)) > n) CELLS.delete(k); }
  }
  const near = reach > 0 && eyeOver(p) < 16;
  if (near && open.length) {
    const t0 = performance.now(), most = STAT.rush ? 1e9 : STATE.warmView ? 12 : BUDGET;
    do { const [a, b] = open.pop(); CELLS.set(key(a, b), fill(a, b)); } while (open.length && performance.now() - t0 < most);
    STAT.fill = +(performance.now() - t0).toFixed(2); STAT.worst = Math.max(STAT.worst, STAT.fill); STAT.cells = CELLS.size; dirty = true;
  }
  if (near && dirty && (!open.length || STAT.rush || frame % 8 === 0)) { dirty = false; pack(); }
  LIT_U.uLit.value.set(p.x - O.x, p.y - O.y, p.z - O.z, reach); LIT_U.uLitPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / renderer.domElement.height;
  const sh = sun.shadow, lit = renderer.shadowMap.enabled && sh.map?.depthTexture ? THREE.MathUtils.smoothstep(sun.intensity / Math.PI, 0.35, 1.5) : 0, u = SETS[0].s.material.uniforms;
  if (lit) { u.tSun.value = sh.map.depthTexture; u.uSunAt.value.copy(sh.getMatrix(0)); const to = U.sunDir.value; u.uTo.value.set(to.x, Math.max(to.y, 0.22), to.z).normalize(); } u.uDark.value = lit;
  for (const S of SETS) { const on = near && S.n > 0; if (S.m) S.m.visible = on; S.s.visible = on && (!S.m || lit > 0); }
}
// at the end of the load: the meshes, for the warm-up of the shaders (src/main.js)
function buildLitter() { if (ON && !SETS) build(); }

export { STAT as LITTER, buildLitter, litterFrame };
