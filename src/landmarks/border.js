import * as THREE from 'three';
import { topSet, wallSegment } from '../buildings/roofs.js';
import { GB } from '../core/geometry.js';
import { due, pause } from '../core/pause.js';
import { hb, rnd } from '../core/util.js';
import { std } from '../render/materials.js';
import { U, scene } from '../render/renderer.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { TX } from '../transit/transit.js';
import { WALL_TAG } from '../world/climb-tags.mjs';
import { M_MARK, inBuilding, onRoad, wetTree } from '../world/data.js';
import { addLight } from '../world/lamp-light.js';
import { TERR, subTris, terrainH, waterLevel } from '../world/terrain.js';
import { LM_TREES } from './core.js';
import { record } from './fuel.js';
import { K, level } from './fuel-mesh.js';
import { inParking } from './parking.js';
import { CARS } from './border-cars.js';
import { BPen, DRAW, M, TOWER, flood, gateLeaf } from './border-kit.js';
import { BK, borderMaterial } from './border-material.js';
import { FENCE_H, PATHS, POSTS, borderWorld, fencePieces, floats, forest, outward } from './border-plan.mjs';
import { borderSigns } from './border-signs.js';
import { PIECE, SPECK, lazyLod, speck } from './lazy-tiles.js';
import { SG } from './fuel-signs.js';
import { ADD } from '../render/add-blend.js';

/* ---------- the quarantine round the city: the posts, the fence, the floats on the water ----------
   What stands where, the line and the wood: border-plan.mjs. Here it is made solid for the page at the load, all of it, and
   drawn near the eye only (borderLod: a tile for every post, tiles of FENCE metres of the fence). The things: border-kit.js,
   the vehicles: border-cars.js, their surfaces: border-material.js, the signs: border-signs.js.
   What moves is made at the load and shown near: the booms before a bus, the gates of the live tracks before a train, the
   sentries, their searchlights (borderTick). The drones behind the line come from the server (server/border.mjs); whom the
   nearest sentry and his searchlight look at is said by src/game/border.js (watch). All of it is invented. */
const THINGS = { ...DRAW, ...CARS };
const SOFT = new Set(['mast', 'flag', 'leg', 'board', 'hog', 'tent', 'light', 'foot', 'arrow']);   // nobody stands on top of these
const STUFF = { bags: 'soil', berm: 'soil', crate: 'wood', hut: 'wood', logs: 'wood', leg: 'wood', board: 'metal', mast: 'metal', flag: 'metal', foot: 'metal', booth: 'metal', wc: 'metal', gen: 'metal', light: 'metal', arrow: 'metal', barrels: 'metal', hog: 'metal', fire: 'metal', truck: 'metal', apc: 'metal', jeep: 'metal', van: 'metal', bus: 'metal', wreck: 'metal', cont: 'metal' };   // what a bullet throws out of them (src/game/impacts.js), else concrete
const GATES = new Set(['gate', 'rgate']);   // one sees and shoots through them, and climbs over
const FENCE = 120;
let MAT = null, WIRE = null, MOVES = null;
const POST_TILES = [], FENCE_TILES = [];

const pen = (B, o) => new BPen(B, o.cx, o.cz, o.ax, o.az);
const cityOf = o => (o.az * o.p.U[0] - o.ax * o.p.U[1] >= 0 ? 1 : -1);   // which side of its v looks to the city
const meshOf = (B, name) => { const m = B.take(MAT); if (m) { m.name = name; m.castShadow = m.receiveShadow = true; m.userData.noProbe = true; } return m; };
function* post(t) {
  const { W } = t, { p } = W; let B = new GB(true);
  for (const o of W.things) { level(o.base, () => THINGS[o.k]?.(pen(B, o), o)); if (B.v > PIECE) { yield meshOf(B, 'quarantine post'); B = new GB(true); } else yield; }
  if (W.tower) { const T = W.tower; level(T.foot, () => TOWER[T.t](new BPen(B, T.x, T.z, ...p.U), T, p.no)); yield; }
  for (const b of W.booms) level(b.y - p.boom.y - 0.06, () => {   // the machine of a boom and the fork its arm rests in
    const q = new BPen(B, ...b.b, ...p.U); q.crate(-0.2, 0.2, -0.17, 0.17, 0, 1.12, 0.05, M.yellow); q.box(-0.206, 0.206, -0.1, 0.1, 0.25, 0.75, M.dark, 'lr'); q.box(-0.26, 0.26, -0.23, 0.23, 0, 0.05, M.pale, 'fblrt'); q.lathe(0, 0, [[0.05, 1.12], [0.05, 1.26], [0, 1.28]], K('#ffb52e', BK.blue, b.s > 0 ? 1 : 0), 8);
    const r = new BPen(B, ...b.a, ...p.U); r.rod([0, 0, 0], [0, 0, 0.86], 0.03, M.zinc, 7); for (const g of [-1, 1]) r.rod([0, 0, 0.86], [g * 0.09, 0, 1.0], 0.018, M.zinc, 5);
  });
  { const m = meshOf(B, 'quarantine post'); if (m) yield m; }
}

/* ---- the fence and the floats ---- */
/* The boards of the plates come from the picture of the signs, the wire from one of its own: under CHAIN a mesh of
   diamonds, over it the coils of razor wire; a metre across is 170 px */
const CHAIN = 0.75;
function paintWire() {
  const cv = mkCanvas(512, 512), g = cv.getContext('2d'), h = 512 * CHAIN, d = 512 / 24; g.lineCap = 'round';
  g.save(); g.beginPath(); g.rect(0, 512 - h, 512, h); g.clip(); for (const [c, w, o] of [['#7d8486', 2.5, 0.8], ['#bcc1c1', 1.7, 0]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let k = -24; k < 48; k++) { g.moveTo(k * d + o, 512 + o); g.lineTo(k * d + h + o, 512 - h + o); g.moveTo(k * d + o, 512 - h + o); g.lineTo(k * d + h + o, 512 + o); } g.stroke(); } g.restore();
  g.save(); g.beginPath(); g.rect(0, 0, 512, 512 - h - 2); g.clip(); const m = (512 - h) / 2;
  for (let k = -1; k < 9; k++) for (const [c, w, o] of [['#5f6668', 4.0, 1], [k % 2 ? '#a4aaab' : '#c1c5c4', 2.6, 0]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(k * 64 + 32 + o, m + o, 50, m - 5, 0.12, 0, 7); g.stroke(); }
  g.fillStyle = '#cdd1d0'; for (let k = 0; k < 112; k++) { const a = rnd(k, 41) * 6.28, x = (k % 8) * 64 + 32 + 50 * Math.cos(a), y = m + (m - 5) * Math.sin(a); g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(-8, 0); g.lineTo(0, -3.4); g.lineTo(8, 0); g.lineTo(0, 3.4); g.fill(); g.restore(); } g.restore(); return cv;
}
const quads = () => ({ p: [], n: [], uv: [], i: [] });
function quad(Q, pts, n, uv) { const k = Q.p.length / 3; for (const [x, y, z] of pts) { Q.p.push(x, y, z); Q.n.push(...n); } Q.uv.push(...uv); Q.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
const made = Q => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Q.uv, 2)); g.setIndex(Q.i); return g; };
// a coil of razor wire along a line, its foot at the height y: leaves crossed, r: how high they stand
function coils(Q, a, b, y, r, L, n) {
  const w = L / 3; for (const q of [-1, 1]) { const P = (p, s) => [p[0] + n[0] * 0.36 * r * q * s, y + r * (1 + s), p[1] + n[2] * 0.36 * r * q * s]; quad(Q, [P(a, -1), P(b, -1), P(b, 1), P(a, 1)], [n[0] * q, 0.3, n[2] * q], [0, CHAIN + 0.004, w, CHAIN + 0.004, w, 1, 0, 1]); }
}
function* fence(t) {
  const Q = quads(), B = new GB(true); let k = 0;
  for (const { p: [ax, az, bx, bz], no } of t.list) {
    const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, out = outward(ax, az), g = -uz * out[0] + ux * out[1] >= 0 ? 1 : -1, n = [-uz * g, 0, ux * g];   // n: out of the city
    const a = [ax, az], b = [bx, bz], q = new BPen(B, ax, az, ux, uz, n[0], n[2]), h = FENCE_H;
    quad(Q, [[ax, 0.03, az], [bx, 0.03, bz], [bx, h, bz], [ax, h, az]], n, [0, 0, L / 3, 0, L / 3, CHAIN - 0.004, 0, CHAIN - 0.004]); coils(Q, a, b, h - 0.06, 0.25, L, n);
    const o = 0.95, A = [ax + n[0] * o, az + n[2] * o], C = [bx + n[0] * o, bz + n[2] * o]; coils(Q, A, C, -0.02, 0.36, L, n);   // one more on the ground behind it
    const end = new BPen(B, bx, bz, ux, uz, n[0], n[2]); for (const e of [q, ...(t.ends.has(no) ? [end] : [])]) { e.rod([0, 0.05, -0.3], [0, 0.05, h], 0.036, M.zinc, 7); e.rod([0, 0.05, h], [0, 0.32, h + 0.42], 0.024, M.zinc, 5); e.rod([0, 0.05, h], [0, -0.22, h + 0.42], 0.024, M.zinc, 5); e.lathe(0, 0.05, [[0.16, 0], [0.14, 0.07], [0, 0.08]], M.pale, 7); }
    // the rails from post to post, over the ground at both of them
    for (const [y, r] of [[h - 0.03, 0.022], [0.12, 0.008], [h * 0.5, 0.006]]) q.rod([0, 0.03, y], [L, 0.03, y], r, M.zinc, r > 0.02 ? 6 : 3); for (const [v, y] of [[0.32, h + 0.42], [-0.22, h + 0.42]]) q.rod([0, v, y], [L, v, y], 0.005, M.zinc, 3);
    const f = t.path.get(no); if (f || no % 7 === 3 && L > 1.6) { const s = L / 2, name = f ? 'shut' : 'plate' + (1 + Math.floor(3 * rnd(no, 6))), w = f ? 0.62 : 0.4, y0 = f ? 0.95 : 1.12, y1 = y0 + 2 * w / SG['b_' + name].a; q.box(s - w, s + w, -0.03, -0.018, y0, y1, M.zinc, 'fb'); q.mark(name, s, y0, y1, -0.024, -1); for (const e of [-w * 0.8, w * 0.8]) q.box(s + e - 0.012, s + e + 0.012, -0.05, -0.02, y0 + 0.03, y0 + 0.06, M.dark, 'f'); }
    if (f) for (const [s, e] of [[0.2, 1], [L - 0.2, 0]]) { q.log([s, -0.1, e ? 0.3 : 0.35], [L - s, -0.12, e ? 1.9 : 1.8], 0.05, M.post, 6); }
    if (++k % 6 === 0) { if (B.v > PIECE) yield meshOf(B, 'quarantine fence'); else yield; }
  }
  for (const [x, z, nx, nz] of t.lamps) { const q = new BPen(B, x, z, nx, nz); q.crate(-0.2, 0.2, -0.2, 0.2, 0, 0.2, 0.03, M.pale); q.lathe(0, 0, [[0.085, 0.2], [0.05, 7.2], [0, 7.25]], M.zinc, 8); q.rod([0, 0, 7.05], [-1.1, 0, 7.3], 0.028, M.zinc, 6); flood(q, -1.1, 0, 7.2, -1, 0, 0.24); q.box(-0.12, 0.12, -0.14, -0.06, 1.2, 1.55, M.zinc, 'flrtd'); yield; }
  for (const L of t.floats) { afloat(B, L); if (B.v > PIECE) yield meshOf(B, 'quarantine floats'); else yield; }
  { const m = meshOf(B, 'quarantine fence'); if (m) yield m; }
  if (Q.i.length) { const m = new THREE.Mesh(made(Q), WIRE); m.name = 'quarantine wire'; m.receiveShadow = true; m.castShadow = false; m.userData.noProbe = true; yield m; }
}
// the boom of floats on the water between two points, every tenth a buoy with a beacon and a plate, now and then a boat
function afloat(B, { a, b, no, boat }) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, y = waterLevel(...a) - 0.1, q = new BPen(B, ...a, ux, uz), k = K('#c4561a', BK.paint, 0.3);
  level(y, () => {
    q.rod([0.25, 0, 0.06], [L - 0.25, 0, 0.06], 0.17, k, 10, true); for (const s of [0.25, L - 0.25]) q.rod([s - 0.03, 0, 0.06], [s + 0.03, 0, 0.06], 0.19, M.black, 10, true); q.rod([-0.25, 0, 0.1], [0.25, 0, 0.1], 0.018, M.rust, 5); q.rod([0.25, 0, 0.42], [L - 0.25, 0, 0.42], 0.006, M.zinc, 3); for (const s of [0.5, L / 2, L - 0.5]) q.rod([s, 0, 0.2], [s, 0, 0.44], 0.012, M.zinc, 4);
    if (no % 10 === 5) { q.lathe(0, 0, [[0.62, -0.3], [0.62, 0.22], [0.5, 0.32], [0.16, 0.4], [0.1, 1.9], [0.1, 2.05], [0, 2.05]], M.yellow, 14); for (const g of [-1, 1]) { q.box(-0.44, 0.44, g * 0.12 - 0.012, g * 0.12 + 0.012, 1.02, 1.68, M.zinc, 'fblrt'); q.mark('plate' + (1 + no % 3), 0, 1.03, 1.67, g * 0.126, g); } q.lathe(0, 0, [[0.09, 2.05], [0.09, 2.22], [0, 2.26]], K('#ffb52e', BK.blue, no % 20 > 9 ? 1 : 0), 10); }
    if (boat) patrol(q.at(L / 2, 0));
  });
}
// a boat of the guard moored at the boom: a hull of sheet, a cabin of glass, a machine gun on the bow
function patrol(q) {
  const c = q.at(0, 2.6), grey = K('#59646a', BK.paint, 0.35), L = 3.5, N = 8, half = s => 1.12 * Math.sqrt(Math.max(0, 1 - Math.max(0, (-s - 0.2) / (L - 0.2)) ** 2.4)), S = i => -L + 2 * L * i / N;
  for (let i = 0; i < N; i++) for (const g of [-1, 1]) { const [s0, s1] = [S(i), S(i + 1)], h0 = half(s0), h1 = half(s1), y = s => 0.72 + 0.32 * Math.max(0, -s / L) ** 2; c.face([[s0, g * h0 * 0.8, -0.35], [s1, g * h1 * 0.8, -0.35], [s1, g * h1, y(s1)], [s0, g * h0, y(s0)]], [-(h1 - h0) / (s1 - s0) * 0.9, g, -0.1], grey, [[s0, 0], [s1, 0], [s1, 1], [s0, 1]]); c.face([[s0, 0, y(s0) - 0.14], [s1, 0, y(s1) - 0.14], [s1, g * h1, y(s1) - 0.14], [s0, g * h0, y(s0) - 0.14]], [0, 0, 1], M.dark, [[s0, 0], [s1, 0], [s1, h1], [s0, h0]]); c.rod([s0, g * h0, y(s0)], [s1, g * h1, y(s1)], 0.11, M.rubber, 7); }
  c.face([[L, -0.9, -0.35], [L, 0.9, -0.35], [L, 1.12, 0.72], [L, -1.12, 0.72]], [1, 0, 0], grey, [[0, 0], [1.8, 0], [2, 1], [0, 1]]); c.box(-0.6, 1.4, -0.78, 0.78, 0.55, 1.25, grey, 'fblr'); c.hull([[-0.9, 1.25], [-0.45, 2.0], [1.4, 2.0], [1.4, 1.25]], () => 0.74, M.glass); c.crate(-0.62, 1.55, -0.88, 0.88, 2.0, 2.1, 0.04, grey); c.rod([1.2, 0, 2.1], [1.2, 0, 3.4], 0.03, M.zinc, 6); c.rod([1.2, -0.45, 2.9], [1.2, 0.45, 2.9], 0.02, M.zinc, 5); c.lathe(0.2, 0, [[0.11, 2.1], [0.11, 2.26], [0, 2.32]], K('#1d4fff', BK.blue, 0), 10);
  c.crate(L - 0.1, L + 0.45, -0.32, 0.32, 0.35, 1.25, 0.08, M.black); DRAW.mg(c.at(-1.9, 0), { h: 1.75 }); for (const g of [-1, 1]) { c.mark('police', 0.4, 0.75, 1.05, g * 0.786, g, { tint: '#e6e3da' }); c.rod([g > 0 ? 2.4 : -1.6, -1.05, 0.7], [g > 0 ? 2.0 : -1.4, -2.5, 0.3], 0.018, M.cream, 4); }
}

// the line on the asphalt before every boom: red between two white ones
function paint() {
  if (!TERR.on) return; const B = new GB(false);
  for (const p of POSTS) if (p.boom) for (const [u0, u1, c] of [[-0.32, 0.32, '#a8231c'], [-0.5, -0.38, '#e8e6e0'], [0.38, 0.5, '#e8e6e0']]) {
    const e = p.e, { flat, tris } = subTris([[u0, -e], [u1, -e], [u1, e], [u0, e]].flatMap(q => p.at(...q)), [0, 1, 2, 0, 2, 3], 0.02), v = B.v; B.ensure(flat.length / 2);
    for (let i = 0; i < flat.length; i += 2) B.vert(flat[i], 0, flat[i + 1], 0, 1, 0, hb(c)); for (let i = 0; i < tris.length; i += 3) B.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]);
  }
  const m = B.mesh(M_MARK); if (m) { m.name = 'quarantine line'; m.renderOrder = -32.4; m.receiveShadow = true; scene.add(m); }
}

/* ---- what moves: the booms, the gates of the live tracks, the sentries, the searchlights ---- */
const LIVE = { posts: [], beams: [], at: null };
const SHOWN = 520;   // metres: how far one sees them
const own = (fn, name) => { const B = new GB(true); fn(new BPen(B, 0, 0, 1, 0)); const m = B.mesh(MOVES); m.name = name; m.castShadow = m.receiveShadow = m.userData.moves = true; m.frustumCulled = false; m.userData.noProbe = true; scene.remove(m); return m; };
const twin = (m, x, y, z) => { const t = new THREE.Mesh(m.geometry, m.material); t.name = m.name; Object.assign(t.userData, m.userData); t.castShadow = t.receiveShadow = true; t.frustumCulled = false; t.rotation.order = 'YZX'; t.position.set(x, y - terrainH(x, z), z); t.visible = false; scene.add(t); return t; };
// the sentry at the breastwork, he looks along +s: the pilot of the drones of the quarantine — a helmet, a vest with pouches,
// goggles on the eyes, the remote control in his hands, a radio with a whip on his back
function sentry(q) {
  const coat = K('#5c6442', BK.camo, 0), vest = K('#4a4a38', BK.cloth), skin = K('#b98d6e', BK.paint, 0), gun = M.black;
  for (const g of [-1, 1]) { q.rod([-0.12, g * 0.12, 0], [-0.06, g * 0.11, 0.86], 0.075, coat, 8, false, 0.095); q.crate(-0.2, 0.09, g * 0.12 - 0.055, g * 0.12 + 0.055, 0, 0.11, 0.03, M.black); q.box(0.0, 0.055, g * 0.12 - 0.06, g * 0.12 + 0.06, 0.42, 0.54, M.drab, 'fbrt'); }
  q.bar(-0.2, 0.1, [[0.17, 0.8], [0.2, 0.9], [0.18, 1.02], [0.225, 1.32], [0.17, 1.43], [0.08, 1.46]], 0, coat); q.bar(-0.225, 0.135, [[0.17, 0.93], [0.185, 1.0], [0.185, 1.3], [0.1, 1.38]], 0, vest); for (const v of [-0.13, 0, 0.13]) q.crate(0.13, 0.19, v - 0.055, v + 0.055, 0.96, 1.14, 0.02, M.drab); q.crate(-0.33, -0.22, -0.14, 0.14, 0.98, 1.34, 0.04, vest);
  q.rod([0.0, 0, 1.42], [0.04, 0, 1.5], 0.055, skin, 8); q.lathe(0.05, 0, [[0, 1.47], [0.07, 1.49], [0.092, 1.58], [0.095, 1.68], [0.06, 1.75]], skin, 10); q.lathe(0.035, 0, [[0.125, 1.63], [0.135, 1.66], [0.125, 1.74], [0.085, 1.8], [0, 1.825]], coat, 12);
  // the goggles with their two stubs, the arms, the remote with its sticks and aerials, the radio
  q.crate(0.085, 0.2, -0.088, 0.088, 1.585, 1.69, 0.02, gun); q.box(0.2, 0.203, -0.07, 0.07, 1.605, 1.67, M.glass); q.lathe(0.04, 0, [[0.108, 1.615], [0.112, 1.62], [0.112, 1.655], [0.108, 1.66]], M.drab, 12); for (const g of [-1, 1]) { q.rod([0.14, g * 0.075, 1.68], [0.13, g * 0.1, 1.77], 0.006, gun, 4); q.rod([0.13, g * 0.1, 1.77], [0.128, g * 0.104, 1.785], 0.013, gun, 6, true); }
  for (const g of [-1, 1]) { const e = [0.1, g * 0.33, 1.13], h = [0.32, g * 0.13, 1.22]; q.rod([-0.03, g * 0.24, 1.34], e, 0.062, coat, 8, true); q.rod(e, h, 0.05, coat, 8, true); q.crate(h[0] - 0.04, h[0] + 0.05, h[1] - 0.035, h[1] + 0.035, h[2] - 0.03, h[2] + 0.05, 0.015, M.drab); }
  q.crate(0.3, 0.42, -0.11, 0.11, 1.195, 1.255, 0.015, gun); for (const g of [-1, 1]) { q.rod([0.345, g * 0.055, 1.25], [0.34, g * 0.055, 1.295], 0.007, M.zinc, 5, true); q.rod([0.42, g * 0.07, 1.25], [0.5, g * 0.1, 1.4], 0.008, gun, 5, true); } q.box(0.37, 0.415, -0.04, 0.04, 1.255, 1.259, M.glass);
  q.crate(-0.42, -0.33, -0.1, 0.1, 1.02, 1.3, 0.02, M.drab); q.rod([-0.38, 0.07, 1.3], [-0.42, 0.09, 2.35], 0.006, gun, 5, true);
}
function moving(W) {
  const arms = new Map(), leaves = new Map();
  const man = own(sentry, 'sentry'), head = own(q => { q.rod([-0.28, 0, 0], [0.26, 0, 0], 0.27, M.dark, 14, true); q.rod([0.26, 0, 0], [0.33, 0, 0], 0.3, M.drab, 14, false); q.face(Array.from({ length: 14 }, (_, i) => { const a = i * Math.PI / 7; return [0.27, 0.26 * Math.cos(a), 0.26 * Math.sin(a)]; }), [1, 0, 0], K('#fff4dc', BK.lamp, 1), Array.from({ length: 14 }, () => [0, 0])); for (const g of [-1, 1]) q.box(-0.04, 0.04, g * 0.3 - 0.02, g * 0.3 + 0.02, -0.32, 0.05, M.drab); }, 'searchlight');
  for (const w of W.posts) {
    const { p, tower: T } = w, L = { w, p, x: p.O[0], z: p.O[1], booms: [], man: null, head: null, leaf: null, on: false, all: [] }; if (!T && !w.booms.length) continue;
    for (const b of w.booms) {   // an arm in its own frame: along +s from its hinge, a rag of a sign and lamps on it
      const k = b.len.toFixed(2); if (!arms.has(k)) arms.set(k, own(q => { q.box(0.1, b.len, -0.035, 0.035, -0.06, 0.06, M.arm, 'fblrtd'); q.box(-0.62, 0.12, -0.09, 0.09, -0.15, 0.15, M.dark, 'fblrtd'); q.box(-0.6, -0.3, -0.13, 0.13, -0.19, 0.19, M.drab, 'fblrtd'); for (const s of [0.35, 0.65, 0.95]) q.box(b.len * s - 0.04, b.len * s + 0.04, -0.03, 0.03, 0.06, 0.13, K('#ff3a20', BK.lamp, 0.35), 'fblrt'); for (let i = 1; i < 6; i++) q.rod([b.len * i / 6, 0, -0.06], [b.len * i / 6 + 0.05, 0, -0.5], 0.008, M.zinc, 4); q.rod([b.len / 6, 0, -0.5], [b.len * 5 / 6 + 0.05, 0, -0.5], 0.008, M.zinc, 4); }, 'boom'));
      const m = twin(arms.get(k), b.b[0], b.y - 0.06, b.b[1]); m.rotation.y = Math.atan2(b.s * p.V[1], -b.s * p.V[0]); L.booms.push({ m, s: b.s, open: 0 }); L.all.push(m);
    }
    if (T) {
      const mx = T.x - p.U[0] * (T.half - 0.62), mz = T.z - p.U[1] * (T.half - 0.62); L.man = twin(man, mx, T.foot + T.wall - 1.16, mz); L.man.rotation.y = Math.atan2(p.U[1], -p.U[0]);
      L.head = twin(head, T.x, T.foot + T.roof + 1.05, T.z); L.y = T.foot + T.roof + 1.05; L.all.push(L.man, L.head);
    }
    if (p.kind === 'live') { const o = w.things.find(q => q.k === 'rgate'), k = o.a.toFixed(2); if (!leaves.has(k)) leaves.set(k, own(q => gateLeaf(q, -o.a, o.a, o.h), 'rail gate')); const m = twin(leaves.get(k), o.cx, o.base, o.cz); m.rotation.y = Math.atan2(-o.az, o.ax); L.leaf = { m, o, open: 0, x: m.position.x, z: m.position.z }; L.all.push(m); }
    LIVE.posts.push(L);
  }
  // light added to what is behind it: soft where the cone turns its side to the eye. Two of them serve the nearest towers.
  // The clamp: with multisampling vUv.y goes past 1 at the rim of the cone, pow() of a negative number is NaN on a video card, and one
  // such point in the picture of the wet street (src/render/street-mirror.js) lay on the road as a black patch of blocks
  const glow = frag => new THREE.ShaderMaterial({ uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, ...ADD, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying float vN; void main() { vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = dot(normalize(normalMatrix * normal), normalize(p.xyz)); gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float k; varying vec2 vUv; varying float vN; void main() { ${frag} gl_FragColor = vec4(vec3(1.0, 0.95, 0.82) * a * k, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const cone = new THREE.CylinderGeometry(1, 0.03, 1, 32, 1, true); cone.translate(0, 0.5, 0); cone.rotateZ(-Math.PI / 2);   // from the lamp along +x
  const disc = new THREE.PlaneGeometry(1, 1); disc.rotateX(-Math.PI / 2); const beamMat = glow('float a = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.8) * 0.12 * smoothstep(0.0, 0.7, abs(vN));'), spotMat = glow('float r = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r * r), 1.5) * 0.24;');
  for (let i = 0; i < 2; i++) { const beam = new THREE.Mesh(cone, beamMat), spot = new THREE.Mesh(disc, spotMat); beam.rotation.order = 'YZX'; for (const m of [beam, spot]) { m.renderOrder = 30; m.userData.moves = true; m.visible = m.frustumCulled = false; scene.add(m); } LIVE.beams.push({ beam, spot }); }
}
/* Whom the nearest sentry looks at: [x, y, z], or null — then the searchlights go to and fro over their roads */
const watch = p => { LIVE.at = p; };
const turn = (a, b, k) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
const ease = o => o * o * (3 - 2 * o);
function borderTick(dt, eye) {
  if (!LIVE.posts.length) return; const k = 1 - Math.exp(-dt * 3), dark = THREE.MathUtils.smoothstep(U.night.value, 0.88, 1), t = U.time.value; let near = []; for (const L of LIVE.posts) {
    const d = Math.hypot(eye.x - L.x, eye.z - L.z), on = d < SHOWN; if (on !== L.on) { L.on = on; for (const m of L.all) m.visible = on; } if (on) { L.d = d; near.push(L); }
  }
  near.sort((a, b) => a.d - b.d); let n = 0;
  for (const L of near) {
    const { p } = L;
    // a bus of the timetable before the line: its arm rises; a train: the gate slides off
    if (L.booms.length) for (const b of L.booms) {
      let open = 0; for (const o of TX.solid) { if (Math.abs(o.x - L.x) > 40 || Math.abs(o.z - L.z) > 40) continue; const [u, v] = p.uv(o.x, o.z); if (u > -26 && u < 26 && Math.abs(v) < p.e + 1 && v * b.s > 0) { open = 1; break; } }
      b.open += Math.sign(open - b.open) * Math.min(Math.abs(open - b.open), dt / 1.6); b.m.rotation.z = ease(b.open) * 1.42;
    }
    if (L.leaf) {
      const g = L.leaf; let open = 0; for (const o of TX.solid) { if (Math.abs(o.x - L.x) > 170 || Math.abs(o.z - L.z) > 170) continue; const [u, v] = p.uv(o.x, o.z); if (Math.abs(v) < 26 && Math.abs(u) < 160) { open = 1; break; } }
      g.open += Math.sign(open - g.open) * Math.min(Math.abs(open - g.open), dt / 6); const s = ease(g.open) * (2 * g.o.a - 0.4); g.m.position.x = g.x + g.o.ax * s; g.m.position.z = g.z + g.o.az * s;
    }
    if (!L.man) continue; const T = L.w.tower, at = L === near[0] ? LIVE.at : null, rest = p.at(-34 + 22 * Math.sin(t * 0.21 + p.no), 16 * Math.sin(t * 0.34 + p.no)), q = at || [rest[0], terrainH(...rest), rest[1]], dx = q[0] - T.x, dz = q[2] - T.z, yaw = Math.atan2(-dz, dx);
    L.man.rotation.y = turn(L.man.rotation.y, at ? yaw : Math.atan2(p.U[1], -p.U[0]) + 0.5 * Math.sin(t * 0.17 + p.no), k);
    const D = Math.hypot(dx, dz), pitch = Math.atan2(q[1] - L.y, D), far = Math.hypot(D, q[1] - L.y); L.head.rotation.y = turn(L.head.rotation.y, yaw, k); L.head.rotation.z += (pitch - L.head.rotation.z) * k;
    if (dark < 0.01 || n >= LIVE.beams.length) continue;   // U.night is 0.8 with the sun still up (the evening gold): no beam till it has set
    const { beam, spot } = LIVE.beams[n++], r = 0.05 * far + 0.6, a = L.head.rotation.y, sx = T.x + Math.cos(a) * D, sz = T.z - Math.sin(a) * D; beam.visible = spot.visible = true; beam.position.set(T.x, L.y, T.z); beam.rotation.y = a; beam.rotation.z = L.head.rotation.z; beam.scale.set(far, r, r); beam.material.uniforms.k.value = spot.material.uniforms.k.value = dark;
    spot.position.set(sx, terrainH(sx, sz) + 0.12, sz); spot.rotation.y = a; spot.scale.set(2 * r * far / Math.max(4, L.y - q[1]) * 0.8, 1, 2 * r);
  }
  for (; n < LIVE.beams.length; n++) LIVE.beams[n].beam.visible = LIVE.beams[n].spot.visible = false;
}

/* The light of what shines by night, over the level the thing stands on: a mast and a tower of lamps throw it like a lamp of
   the street (its arm the way the lamps look), the rest is small */
const GLOWS = {
  mast: (o, at) => { const g = -Math.sign(o.v) || 1, d = Math.atan2(g * o.p.V[1], g * o.p.V[0]); for (const s of [-0.6, 0.6]) at(s, g * 0.3, o.h - 0.35, 0, d); }, light: (o, at) => at(-0.2, 0, o.h - 0.25, 0, Math.atan2(-o.az, -o.ax)), booth: (o, at) => at(0, -o.b - 0.2, 2.3, 2), board: (o, at) => { if (o.a > 1.4) at(0, o.city * 0.95, o.h + 0.12, 2); }, fire: (o, at) => at(0, 0, 1.3, 2), arch: (o, at) => { for (const v of [-0.5, 0.5]) at(-0.5, v * o.b, o.h - 0.7, 2); }, hut: (o, at) => at(-o.a - 0.3, 0, 2.0, 2),
};

async function lmBorder() {
  const ground = TERR.on ? terrainH : () => 0, W = borderWorld(ground), sign = borderSigns(); MAT = borderMaterial(sign); MOVES = borderMaterial(sign, true); MOVES.side = THREE.DoubleSide;
  WIRE = std({ map: toTex(paintWire(), true, true), alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.2 }, 'bd-wire');
  // solid from the load on, wherever the eye is
  for (const o of W.solids) {
    record({ ring: Float32Array.from(o.ring), bb: o.bb, kind: 1, top: o.ht, y: o.y, base: 0, prop: true, stuff: STUFF[o.k] });
    const e = Math.max(0.005, o.ha - o.hb); wallSegment(o.cx - o.ux * e, o.cz - o.uz * e, o.cx + o.ux * e, o.cz + o.uz * e, o.hb, o.y); if (!SOFT.has(o.k)) topSet(o.ring, o.y);
  }
  for (const q of W.plates) { record({ ...q, ring: Float32Array.from(q.ring), kind: 12 }); topSet(Float32Array.from(q.ring), q.y, q.y0); }
  for (const w of W.posts) {
    for (const b of w.booms) wallSegment(...b.a, ...b.b, 0.06, b.y, -Infinity, WALL_TAG);   // the arm of a boom, a low wall: people climb over it or go round, a car stops
    const bb = [Infinity, Infinity, -Infinity, -Infinity]; for (const o of w.things) {
      o.city = cityOf(o); if (GATES.has(o.k)) wallSegment(o.cx - o.ux * o.ha, o.cz - o.uz * o.ha, o.cx + o.ux * o.ha, o.cz + o.uz * o.ha, 0.05, o.y, -Infinity, WALL_TAG);
      bb[0] = Math.min(bb[0], o.bb[0]); bb[1] = Math.min(bb[1], o.bb[1]); bb[2] = Math.max(bb[2], o.bb[2]); bb[3] = Math.max(bb[3], o.bb[3]);
      const f = GLOWS[o.k]; if (f && Math.abs(o.u) < 60) { const q = new BPen(null, o.cx, o.cz, o.ax, o.az); level(o.base, () => f(o, (s, v, y, kind, dir) => addLight(...q.p(s, v, y), kind, dir))); }
    }
    POST_TILES.push({ x0: bb[0], z0: bb[1], s: Math.max(bb[2] - bb[0], bb[3] - bb[1]), W: w });
  }
  await fences(); paint(); moving(W);
  const clear = (x, z, r) => onRoad(x, z, r) || wetTree(x, z) || inParking(x, z) || inBuilding(x, z) || inBuilding(x + 2, z) || inBuilding(x - 2, z) || inBuilding(x, z + 2) || inBuilding(x, z - 2);
  LM_TREES.push(...forest(clear));
  { const D = new GB(true); new BPen(D, 0, 0, 1, 0).face(SPECK.map(([x, y, z]) => [x, z, y]), [0, 0, 1], K('#888888', BK.paint, 0.5)); speck(D.mesh(MAT)); } speck(new THREE.Mesh(made({ p: SPECK.flat(), n: SPECK.flatMap(() => [0, 1, 0]), uv: [0, 0, 1, 0, 1, 1, 0, 1], i: [0, 1, 2, 0, 2, 3] }), WIRE));
}
// the fence by tiles; who walks into it climbs over, a car does not pass
async function fences() {
  const tiles = new Map(), tile = (x, z) => { const i = Math.floor(x / FENCE), j = Math.floor(z / FENCE), k = i * 1000 + j; let t = tiles.get(k); if (!t) tiles.set(k, t = { x0: i * FENCE, z0: j * FENCE, s: FENCE, list: [], ends: new Set(), path: new Map(), lamps: [], floats: [] }); return t; };
  const P = fencePieces(); let run = 40;
  for (let no = 0; no < P.length; no++) {
    if (due()) await pause(); const p = P[no], [ax, az, bx, bz] = p, mx = (ax + bx) / 2, mz = (az + bz) / 2, t = tile(mx, mz), L = Math.hypot(bx - ax, bz - az), q = P[no + 1]; t.list.push({ p, no }); if (!q || Math.hypot(q[0] - bx, q[1] - bz) > 0.01 || tile((q[0] + q[2]) / 2, (q[1] + q[3]) / 2) !== t) t.ends.add(no);
    wallSegment(ax, az, bx, bz, 0.03, Math.max(terrainH(ax, az), terrainH(bx, bz)) + FENCE_H, -Infinity, WALL_TAG);
    const f = PATHS.find(q => Math.hypot(q[0] - mx, q[1] - mz) < L / 2 + 0.05); if (f) t.path.set(no, true);
    run += L; if (run > 105 && !f && !POSTS.some(q => Math.hypot(q.O[0] - mx, q.O[1] - mz) < 34)) { const [ox, oz] = outward(mx, mz), x = mx + ox * 1.7, z = mz + oz * 1.7; if (inBuilding(x, z) || onRoad(x, z, 1)) continue; run = 0; t.lamps.push([x, z, ox, oz]); wallSegment(x, z, x + 0.01, z, 0.1, terrainH(x, z) + 7); addLight(x - ox * 1.2, 7.0, z - oz * 1.2, 0, Math.atan2(-oz, -ox)); }
  }
  floats().forEach(L => { for (let i = 1; i < L.length; i++) tile((L[i - 1][0] + L[i][0]) / 2, (L[i - 1][1] + L[i][1]) / 2).floats.push({ a: L[i - 1], b: L[i], no: i, boat: L.length > 40 && i % 130 === Math.min(64, L.length >> 1) }); });
  FENCE_TILES.push(...tiles.values());
}
/* From updateLod (src/render/post.js); det: how far the small things of the city are drawn */
function borderLod(x, z, y, det) { if (!POST_TILES.length) return; lazyLod(POST_TILES, x, z, y, Math.min(560, det), post, { reach: 12 }); lazyLod(FENCE_TILES, x, z, y, Math.min(400, 0.7 * det), fence, { reach: 4 }); }

export { borderLod, borderTick, lmBorder, watch };
