import * as THREE from 'three';
import { bodyBox } from '../../server/vehicles.mjs';
import { scene } from '../render/renderer.js';
import { shadowsChanged } from '../render/sun-cascades.js';
import { COL, POLE_DOWN, inBuilding } from './data.js';
import { FENCE_KINDS, bayEnergy, bayKey, pieces, pose, range, strikeBay } from './fence-break.mjs';
import { pageFences } from './fence-index.js';

/* ---------- the fences a car goes through ----------
   Every fence is a segment of COL a bay, from post to post (src/landmarks/fences.js, industry.js); a gate, a segment a leaf.
   Both files note here what each is made of (addBay) and, when they draw a tile, which triangles are its infill and which
   its post (bayMarks). src/game/vehicles.js carCollide asks hitFence what a car does to a bay it meets: src/world/
   fence-break.mjs says when it gives way. A broken bay leaves the walk (its tag in COL is POLE_DOWN), its triangles are
   folded away in the tile, its pieces are put into one mesh of the same material (Heap) and fly. A post falls
   once the bays on both sides of it are down. The gap is told to the server ('fence', server/fences.mjs), which opens it for
   the bullets of the game and tells the others; it says too when a fence stands again (mendBay, mendFences). */
const KIND = new Map(), TYPES = new Map();   // COL id → { kind, mat, e: kJ, joined }; the few there are, shared
const TOOK = new Map();     // COL id → { e: the energy it has already taken (kJ), at }: the next knock needs less
const DOWN = new Map();     // COL id → { tag, cut: what was folded away, slots: its pieces }
const POSTS = new Map();    // the bay that begins at a fallen post → what was folded away
const LIVE = new Map();     // the geometry of a tile → its marks, five numbers a bay: its COL id, the indices of its infill (from, to), of the post it begins at

/* the bay id (its COL segment) is of this kind. solid: between masonry piers or on a plinth, it does not break; gate: a leaf;
   joined: the post it begins at is shared with the bay id − 1 */
function addBay(id, kind, { solid = false, gate = false, joined = false } = {}) {
  const e = bayEnergy(kind, solid, gate); if (!e) return;
  const k = kind + gate + joined; let T = TYPES.get(k); if (!T) TYPES.set(k, T = { kind, mat: FENCE_KINDS[kind].mat, e, joined });
  KIND.set(id, T);
}
const breakable = id => KIND.has(id);
const kindOf = id => KIND.get(id)?.kind;   // what its infill is; undefined: a car does not break it

// a mesh of a tile is built: where its bays lie in it. Those already broken are folded away at once
function bayMarks(mesh, marks) {
  if (!mesh || !marks.length) return;
  mesh.userData.edited = true;   // its arrays stay on the page (src/landmarks/lazy-tiles.js)
  const g = mesh.geometry, M = Int32Array.from(marks); LIVE.set(g, M); g.addEventListener('dispose', () => LIVE.delete(g));
  if (DOWN.size) for (let o = 0; o < M.length; o += 5) {
    const b = DOWN.get(M[o]); if (b) b.cut = fold(g, M[o + 1], M[o + 2]);
    if (POSTS.has(M[o])) POSTS.set(M[o], fold(g, M[o + 3], M[o + 4]));
  }
}
function fold(g, i0, i1) {
  const ix = g.index, was = ix.array.slice(i0, i1); ix.array.fill(0, i0, i1); ix.addUpdateRange(i0, i1 - i0); ix.needsUpdate = true;
  return { g, i0, was };
}
function unfold(f) { if (!f || !LIVE.has(f.g)) return; const ix = f.g.index; ix.array.set(f.was, f.i0); ix.addUpdateRange(f.i0, f.was.length); ix.needsUpdate = true; }
// the drawn bay: [the mesh's geometry, the place of its marks], or null: its tile is not built
function drawn(id) { for (const [g, M] of LIVE) for (let o = 0; o < M.length; o += 5) if (M[o] === id) return [g, M, o]; return null; }

/* the pieces of one material: SLOTS places of SV vertices and SI indices, the oldest given to the next */
const SLOTS = 40, SV = 240, SI = 390, HEAPS = new Map();   // the material → its heap
const ATTR = [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['aLit', 1]];
class Heap {
  constructor(from) {
    const g = this.g = new THREE.BufferGeometry(); for (const [n, s] of ATTR) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(SLOTS * SV * s), s).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(SLOTS * SI), 1).setUsage(THREE.DynamicDrawUsage));
    const m = this.m = new THREE.Mesh(g, from.material); m.name = 'broken fences'; m.frustumCulled = false; m.castShadow = from.castShadow; m.receiveShadow = true;
    m.matrixAutoUpdate = false; m.userData.moves = m.userData.noProbe = true; scene.add(m); this.next = 0; this.slots = new Array(SLOTS).fill(null);
  }
  // a place for a new thing, the pieces of which follow (put)
  open() { const i = this.next; this.next = (i + 1) % SLOTS; this.drop(i); return (this.slots[i] = { heap: this, i, nv: 0, ni: 0, parts: [], t: 0 }); }
  drop(i) { if (!this.slots[i]) return; this.slots[i] = null; MOVING.forEach(s => { if (s.heap === this && s.i === i) MOVING.delete(s); }); const ix = this.g.index; ix.array.fill(0, i * SI, (i + 1) * SI); ix.addUpdateRange(i * SI, SI); ix.needsUpdate = true; }
}
const MOVING = new Set();   // the slots with pieces still in the air
/* a piece into the slot s. V: its vertices, eleven numbers each: along the fence, up and towards the push from its pivot; the
   same of the normal; uv; colour. T: its triangles; p: how it goes (fence-break.mjs pieces); (x, z): its pivot */
function put(s, V, T, p, x, z, tx, tz, dx, dz) {
  const n = V.length / 11, g = s.heap.g; if (s.nv + n > SV || s.ni + T.length > SI) return;
  const v0 = s.i * SV + s.nv, uv = g.attributes.uv, col = g.attributes.color;
  for (let k = 0; k < n; k++) { uv.setXY(v0 + k, V[11 * k + 6], V[11 * k + 7]); col.setXYZ(v0 + k, V[11 * k + 8], V[11 * k + 9], V[11 * k + 10]); }
  const ix = g.index; for (let k = 0; k < T.length; k++) ix.array[s.i * SI + s.ni + k] = v0 + T[k];
  s.parts.push({ V, n, v0, p, x, z, tx, tz, dx, dz }); s.nv += n; s.ni += T.length;
}
function sent(s) {   // the slot is filled: its lasting part to the video card
  const g = s.heap.g, a = s.i * SV; for (const [n, k] of ATTR.slice(2, 4)) { const A = g.attributes[n]; A.addUpdateRange(a * k, SV * k); A.needsUpdate = true; }
  g.index.addUpdateRange(s.i * SI, SI); g.index.needsUpdate = true; MOVING.add(s); place(s);
}
const O = { th: 0, yaw: 0, s: 0, l: 0, y: 0 };
// the pieces of a slot where they are now → whether all lie still
function place(s) {
  const P = s.heap.g.attributes.position, N = s.heap.g.attributes.normal; let still = true;
  for (const { V, n, v0, p, x, z, tx, tz, dx, dz } of s.parts) {
    if (!pose(p, s.t, O)) still = false;
    const c = Math.cos(O.th), q = Math.sin(O.th), cy = Math.cos(O.yaw), sy = Math.sin(O.yaw);
    for (let k = 0, i = 0; k < n; k++, i += 11) for (const [A, j, at] of [[P, i, 1], [N, i + 3, 0]]) {
      const a = V[j], h = V[j + 1], d = V[j + 2], u = h * c - d * q, f = h * q + d * c, a2 = a * cy + f * sy + at * O.l, d2 = f * cy - a * sy + at * O.s;
      A.setXYZ(v0 + k, at * x + tx * a2 + dx * d2, u + at * O.y, at * z + tz * a2 + dz * d2);
    }
  }
  for (const A of [P, N]) { A.addUpdateRange(s.i * SV * 3, s.nv * 3); A.needsUpdate = true; }
  return still;
}

/* the geometry of the indices [i0, i1) of g: { v: from, n: how many vertices, T: the triangles from 0 } — a bay and a post
   are drawn each in one go, so their vertices follow one another */
function partOf(g, i0, i1) {
  const ix = g.index.array; let a = Infinity, b = -1; for (let i = i0; i < i1; i++) { if (ix[i] < a) a = ix[i]; if (ix[i] > b) b = ix[i]; }
  return b < 0 ? null : { v: a, n: b - a + 1, T: Array.from(ix.subarray(i0, i1), i => i - a) };
}
// the vertices from a to b of g about the pivot (x, y, z) in the frame of the fence (put); low: nothing under it (the foot of a post, let into the ground)
function local(g, a, b, x, y, z, tx, tz, dx, dz, low = -Infinity) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, C = g.attributes.color.array, V = [];
  for (let k = a; k < b; k++) {
    const px = P[3 * k] - x, pz = P[3 * k + 2] - z, nx = N[3 * k], nz = N[3 * k + 2];
    V.push(px * tx + pz * tz, Math.max(low, P[3 * k + 1] - y), px * dx + pz * dz, nx * tx + nz * tz, N[3 * k + 1], nx * dx + nz * dz, U[2 * k], U[2 * k + 1], C[3 * k], C[3 * k + 1], C[3 * k + 2]);
  }
  return V;
}
// held back before a house that stands in its way
function holdBack(p, x, z, dx, dz, h) {
  const far = range(p) + h; for (let s = 0.5; s <= far; s += 0.5) if (inBuilding(x + dx * s, z + dz * s)) { const k = Math.max(0, s - 0.5 - h) / Math.max(0.1, far - h); p.v *= k; if (p.fly) { p.slide *= k; p.side *= 0.3; } return; }
}
const heapOf = g => { let mesh = null; scene.traverse(o => { if (o.geometry === g) mesh = o; }); if (!mesh) return null; let H = HEAPS.get(mesh.material); if (!H) HEAPS.set(mesh.material, H = new Heap(mesh)); return H; };

/* the bay id thrown towards (dx, dz) by a car going on at v, struck `at` metres along from its middle: its pieces from its drawn triangles */
function scatter(id, dx, dz, v, at) {
  const w = drawn(id); if (!w) return null;
  const [g, M, o] = w, part = partOf(g, M[o + 1], M[o + 2]), H = part && heapOf(g); if (!H) return null;
  const T = KIND.get(id), P = g.attributes.position.array, U = g.attributes.uv.array, C = g.attributes.color.array, a = part.v;   // its first four vertices: the infill, round from its foot at the start of the bay
  const X = (k, j) => P[3 * (a + k) + j], W = Math.hypot(X(1, 0) - X(0, 0), X(1, 2) - X(0, 2)); if (W < 0.05) return null;
  const tx = (X(1, 0) - X(0, 0)) / W, tz = (X(1, 2) - X(0, 2)) / W, foot = Math.max(0, X(0, 1)), h = X(3, 1) - foot;   // (cast concrete is drawn from under the ground)
  let q = dx * tz - dz * tx; if (Math.abs(q) < 0.5) { q = Math.random() - 0.5; v *= 0.4; }   // pushed along the line of the fence: it falls to one side
  dx = Math.sign(q) * tz; dz = -Math.sign(q) * tx;
  const s = H.open(), list = pieces(T.kind, W, h, v, at), whole = list.length === 1, nq = [0, 0, 1], nrm = Math.sign((g.attributes.normal.array[3 * a] * dx + g.attributes.normal.array[3 * a + 2] * dz) || 1);
  for (const p of list) {
    const um = (p.u0 + p.u1) / 2, y = p.fly ? foot + (p.v0 + p.v1) / 2 * h : foot, x = X(0, 0) + tx * W * um, z = X(0, 2) + tz * W * um;
    holdBack(p, x, z, dx, dz, h);
    if (whole) { put(s, local(g, a, a + part.n, x, y, z, tx, tz, dx, dz), part.T, p, x, z, tx, tz, dx, dz); break; }
    const V = []; for (const [u, t] of [[p.u0, p.v0], [p.u1, p.v0], [p.u1, p.v1], [p.u0, p.v1]])
      V.push((u - um) * W, foot + t * h - y, 0, nq[0], nq[1], nq[2] * nrm, U[2 * a] + (U[2 * a + 2] - U[2 * a]) * u, U[2 * a + 1] + (U[2 * a + 7] - U[2 * a + 1]) * t, C[3 * a], C[3 * a + 1], C[3 * a + 2]);
    put(s, V, [0, 1, 2, 0, 2, 3], p, x, z, tx, tz, dx, dz);
  }
  if (!whole && part.n > 4) {   // the rails and the frame go down together
    const p = pieces('rail', W, h, v, at)[0], x = X(0, 0) + tx * W / 2, z = X(0, 2) + tz * W / 2; holdBack(p, x, z, dx, dz, h); p.lift += 0.03;
    put(s, local(g, a + 4, a + part.n, x, foot, z, tx, tz, dx, dz), part.T.filter((_, k) => part.T[k - k % 3] > 3).map(k => k - 4), p, x, z, tx, tz, dx, dz);
  }
  sent(s); return { s, tx, tz, dx, dz };
}
// the post at the start of the bay id, both its bays down
function fellPost(id, dx, dz, v, show) {
  if (POSTS.has(id)) return; const w = drawn(id); let f = null;
  if (w) {
    const [g, M, o] = w, part = M[o + 4] > M[o + 3] && partOf(g, M[o + 3], M[o + 4]), H = show && part && heapOf(g);
    if (H) {
      const s = COL.s, x = s[id * 6], z = s[id * 6 + 1], l = Math.hypot(dx, dz) || 1, p = pieces('rail', 1, 1.6, v, 0)[0]; dx /= l; dz /= l; p.lift += 0.05; holdBack(p, x, z, dx, dz, 1.6);
      const q = H.open(); put(q, local(g, part.v, part.v + part.n, x, 0, z, -dz, dx, dx, dz, 0), part.T, p, x, z, -dz, dx, dx, dz); sent(q);
    }
    if (part) f = fold(g, M[o + 3], M[o + 4]);
  }
  POSTS.set(id, f);
}

// the bay id is down. show: its pieces fly; else it is just gone (broken before this page came)
function fell(id, dx, dz, v, at, show) {
  if (DOWN.has(id) || !KIND.has(id)) return;
  const s = COL.s, o = id * 6, got = show ? scatter(id, dx, dz, v, at) : null, w = drawn(id);
  DOWN.set(id, { tag: s[o + 5], cut: w ? fold(w[0], w[1][w[2] + 1], w[1][w[2] + 2]) : null, slot: got && got.s }); s[o + 5] = POLE_DOWN; TOOK.delete(id);
  const T = KIND.get(id), [fx, fz] = got ? [got.dx, got.dz] : [dx, dz];
  if (T.joined && DOWN.has(id - 1)) fellPost(id, fx, fz, v, show);
  if (KIND.get(id + 1)?.joined && DOWN.has(id + 1)) fellPost(id + 1, fx, fz, v, show);
  shadowsChanged(0);
}
const nameOf = id => { const s = COL.s, o = id * 6; return bayKey(s[o], s[o + 1], s[o + 2], s[o + 3]); };
// the bays of that name (two fences may stand on one line)
function named(key) { const [x, z] = key.split(',').map(v => v / 10), out = []; COL.near(x, z, 0.4, id => { if (KIND.has(id) && !out.includes(id) && nameOf(id) === key) out.push(id); }); return out; }
/* the bay of that name goes down: by this page's car, by another's ('fence' of the server), or before the page came (show: false).
   Returns { x, z, mat } of one that stood till now, or null */
function breakBay(key, dx = 0, dz = 1, v = 0, at = 0, show = true) {
  let got = null; key = String(key);
  for (const id of named(key)) if (!DOWN.has(id)) { fell(id, dx, dz, v, at, show); got = { mat: KIND.get(id).mat }; }
  if (!got) return null;
  const [x, z] = key.split(',').map(q => q / 10); pageFences().cut?.(x, z); return { x, z, ...got };
}
function mendBay(key) {
  for (const id of named(String(key))) {
    const b = DOWN.get(id); if (!b) continue; DOWN.delete(id); COL.s[id * 6 + 5] = b.tag; unfold(b.cut);
    if (b.slot && b.slot.heap.slots[b.slot.i] === b.slot) b.slot.heap.drop(b.slot.i);
    for (const p of [id, id + 1]) if (POSTS.has(p)) { unfold(POSTS.get(p)); POSTS.delete(p); }
  }
  const [x, z] = String(key).split(',').map(q => q / 10); pageFences().mend?.(x, z); shadowsChanged(0);
}
// all of them stand again: a new round, another game
function mendFences() {
  if (!DOWN.size) return; for (const id of [...DOWN.keys()]) mendBay(nameOf(id));
  for (const H of HEAPS.values()) for (let i = 0; i < SLOTS; i++) H.drop(i);
  pageFences().mendAll?.(); TOOK.clear();
}

/* the car c at the bay id: null — it does not reach it, or the fence holds (then it is a wall to the car, vehicles.js); else it
   has gone through: strikeBay's { k, e, v, px, pz, dx, dz } with its name (key), mat and at — how far from its middle it was struck */
function hitFence(id, c, B = bodyBox(c)) {
  const T = KIND.get(id); if (!T || DOWN.has(id)) return null;
  const s = COL.s, o = id * 6, x0 = s[o], z0 = s[o + 1], x1 = s[o + 2], z1 = s[o + 3], was = TOOK.get(id);
  const open = [!T.joined || DOWN.has(id - 1), !KIND.get(id + 1)?.joined || DOWN.has(id + 1)];
  const hit = strikeBay(c, B, x0, z0, x1, z1, s[o + 4], T.e - (was ? was.e : 0), open); if (!hit) return null;
  if (!hit.torn) { const now = performance.now(); if (hit.k > 1.2 && now - (was?.at || 0) > 300) TOOK.set(id, { e: Math.min(0.85 * T.e, (was?.e || 0) + 0.6 * hit.e), at: now }); return null; }
  const L = Math.hypot(x1 - x0, z1 - z0), at = ((hit.px - x0) * (x1 - x0) + (hit.pz - z0) * (z1 - z0)) / L - L / 2, key = nameOf(id);
  breakBay(key, hit.dx, hit.dz, hit.v, at); return { ...hit, key, mat: T.mat, at };
}
// each frame: the pieces fly and come to rest
let shade = 0;
function tickFences(dt) {
  if (!MOVING.size) return;
  for (const s of MOVING) { s.t += Math.min(0.1, dt); if (place(s)) MOVING.delete(s); }
  shade += dt; if (shade > 0.15 || !MOVING.size) { shade = 0; shadowsChanged(0); }
}

export { addBay, bayMarks, breakBay, breakable, hitFence, kindOf, mendBay, mendFences, tickFences };
