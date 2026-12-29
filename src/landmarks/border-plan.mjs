/* ---------- the edge of the map: the city is closed, a line of quarantine all round it ----------
   Shared by the page (src/landmarks/border.js, src/game/border.js), the game server (server/world.mjs, server/border.mjs)
   and the shader of the fog (src/render/edge-fog.mjs). Nothing of it stands there in reality.

   The line runs 26–110 m inside the edge of the map: a wire fence, on the water a boom of floats. Where a road leaves the
   city stands a post, no two neighbours alike; the kinds and what stands at each: border-posts.mjs, the line and the
   places of the posts: border-line.mjs, which tools/border-line.mjs works out from the houses and the streets.

   The frame of a post: u along its road out of the city, v to the right of who drives out, metres from the middle of the
   road on the line. Up to the line anybody may go; behind it a warning comes first, then a marksman shoots
   (server/border.mjs). The buses of the timetable drive on through the manned posts: both lanes stay open for them between
   the blocks, the booms rise before them (src/landmarks/border.js boomTick). */
import { bboxOf, rect } from '../buildings/warehouses.mjs';
import { LINE, PATHS, SITES, WET } from './border-line.mjs';
import { LIGHT, OPEN, layout } from './border-posts.mjs';

const EDGE = 3500;

// ---- the line: each side of the map is a graph, x over z in the east and the west, z over x in the north and the south
const CELL = 32, S0 = -3456;
const SIDE = [['E', 1, 1], ['S', 0, 1], ['W', 1, -1], ['N', 0, -1]].map(([S, z, g]) => {   // z: it runs along z; g: which way out of the city is
  const p = LINE[S], first = new Uint16Array(Math.ceil(-2 * S0 / CELL) + 1); let i = 1;
  for (let k = 0; k < first.length; k++) { while (i < p.length - 1 && p[i][0] < S0 + k * CELL) i++; first[k] = i; }
  return { S, z, g, p, first, wet: WET[S] };
});
const INNER = Math.min(...SIDE.flatMap(o => o.p.map(q => Math.abs(q[1])))) - 3;   // nearer to the middle there is nothing of it
// how far (m) a point lies outside one side; s along it, c across
function outside(o, s, c) {
  const p = o.p; let i = o.first[Math.max(0, Math.min(o.first.length - 1, Math.floor((s - S0) / CELL)))]; while (i < p.length - 1 && p[i][0] < s) i++;
  const [a, b] = p[i - 1], [d, e] = p[i], k = (e - b) / (d - a), t = Math.max(a, Math.min(d, s));
  return o.g * (c - b - k * (t - a)) / Math.sqrt(1 + k * k);
}
// how far (m) behind the line a point lies: over 0 outside, under 0 inside; −Infinity in the city
function beyond(x, z) {
  if (Math.abs(x) < INNER && Math.abs(z) < INNER) return -Infinity;
  let m = -Infinity; for (const o of SIDE) m = Math.max(m, o.z ? outside(o, z, x) : outside(o, x, z));
  return m;
}
// the way out of the city at a point near its edge: along x or along z
const outward = (x, z) => (Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z)]);
// the whole line as one ring [x, z], from the north-east corner on
const RING = [...SIDE[0].p.map(([s, c]) => [c, s]), ...SIDE[1].p.slice().reverse().map(([s, c]) => [s, c]), ...SIDE[2].p.slice().reverse().map(([s, c]) => [c, s]), ...SIDE[3].p.map(([s, c]) => [s, c])];
// the nearest point of it: the way back
function back(x, z) {
  let best = RING[0], bd = Infinity;
  for (let i = 0; i < RING.length; i++) {
    const [ax, az] = RING[i], [bx, bz] = RING[(i + 1) % RING.length], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0, px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < bd) { bd = d; best = [px, pz]; }
  }
  return { p: best, d: bd };
}

// ---- the posts: { no, kind, O, U, V, at(u, v) → [x, z], uv(x, z) → [u, v] } and the layout of its kind (border-posts.mjs)
const POSTS = SITES.map(([kind, x, z, ux, uz, e, flip, drop, street], no) => {
  const vx = -uz, vz = ux;
  return { no, street, O: [x, z], U: [ux, uz], V: [vx, vz], flip: !!flip, ...layout(kind, e, !!flip, drop), at: (u, v) => [x + ux * u + vx * v, z + uz * u + vz * v], uv: (px, pz) => [(px - x) * ux + (pz - z) * uz, (px - x) * vx + (pz - z) * vz] };
});
// WALKWAY: the footpath beside 18. novembra iela goes on through the fence, [v, half the gap]
const WALKWAY = [-14.4, 1.3], MAIN = POSTS.find(p => p.kind === 'main');
// what the fence leaves to a post, [v from, v to] on the line: the way with its blocks, and what stands across it there
const ACROSS = new Set(['cont', 'bus', 'berm', 'twall', 'stack', 'gate', 'rgate', 'wreck']);
function gaps(p) {
  const l = p.things.filter(o => ACROSS.has(o.k) && Math.abs(o.u) < 2.2).map(o => { const w = Math.abs(Math.sin(o.turn)) * o.a + Math.abs(Math.cos(o.turn)) * o.b; return [o.v - w, o.v + w]; });
  if (p.boom) { const w = Math.max(p.e, p.e / 2 + 1.8) + 2.6; l.push([-w, w]); } if (p === MAIN) l.push([WALKWAY[0] - WALKWAY[1], 0]);
  l.sort((a, b) => a[0] - b[0]); const out = []; for (const [a, b] of l) { const q = out[out.length - 1]; if (q && a < q[1] + 0.35) q[1] = Math.max(q[1], b); else out.push([a, b]); } return out;
}

/* The wire fence: pieces [x, z, x, z] of no more than STEP metres, without the gaps of the posts and the water; floats: the
   stretches of the line on water, each its points [x, z] every STEP metres */
const FENCE_H = 2.1, STEP = 3;
function cut(o, a, b, holes) {   // the pieces of a straight stretch of a side, a and b [s, c], without the holes [t0, t1] of it
  const free = []; let t = 0; for (const [p, q] of holes.sort((x, y) => x[0] - y[0])) { if (p > t) free.push([t, Math.min(p, 1)]); t = Math.max(t, q); } if (t < 1) free.push([t, 1]);
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), P = k => { const s = a[0] + (b[0] - a[0]) * k, c = a[1] + (b[1] - a[1]) * k; return o.z ? [c, s] : [s, c]; };
  return free.filter(([p, q]) => (q - p) * L > 0.3).flatMap(([p, q]) => { const n = Math.max(1, Math.ceil((q - p) * L / STEP)); return Array.from({ length: n }, (_, i) => [...P(p + (q - p) * i / n), ...P(p + (q - p) * (i + 1) / n)]); });
}
const stretches = o => o.p.slice(1).map((b, i) => [o.p[i], b]);
function fencePieces() {
  const out = [];
  for (const o of SIDE) for (const [a, b] of stretches(o)) {
    const holes = o.wet.map(([p, q]) => [(p - a[0]) / (b[0] - a[0]), (q - a[0]) / (b[0] - a[0])]).filter(([p, q]) => q > 0 && p < 1), A = o.z ? [a[1], a[0]] : a, B = o.z ? [b[1], b[0]] : b;
    for (const p of POSTS) { const [ua, va] = p.uv(...A), [ub, vb] = p.uv(...B); if (Math.abs(ua) > 0.06 || Math.abs(ub) > 0.06 || Math.max(Math.abs(va), Math.abs(vb)) > 60) continue; for (const [v0, v1] of gaps(p)) { const t = [(v0 - va) / (vb - va), (v1 - va) / (vb - va)].sort((x, y) => x - y); if (t[1] > 0 && t[0] < 1) holes.push(t); } }
    out.push(...cut(o, a, b, holes));
  }
  return out;
}
const floats = () => SIDE.flatMap(o => o.wet.map(([p, q]) => { const n = Math.ceil((q - p) / STEP), out = []; for (let i = 0; i <= n; i++) { const s = p + (q - p) * i / n, [[a, b], [d, e]] = stretches(o).find(([, w]) => s <= w[0]) || stretches(o).at(-1), c = b + (e - b) * (s - a) / (d - a); out.push(o.z ? [c, s] : [s, c]); } return out; }));

/* The wood on both sides, from a little before the line to well behind the edge: [x, z, kind (0 pine, 1 broadleaf, 2 birch,
   3 spruce, 4 shrub), height, radius of the crown], as LM_TREES has them (src/landmarks/core.js). Thick behind the fence,
   where one sees it, thinner farther out, in the fog. blocked(x, z, r): a road, a track, a house or water within r */
const rand = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const FAR = 3552, STUB = [[3498, -1118], [3523, -1077]];   // STUB: a driveway that leaves 18. novembra iela behind the edge
const near = ([ax, az], [bx, bz], x, z) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
// where the wood leaves room: the fence, the posts, their road and what the marksman sees from his tower
function bdNoTree(x, z) {
  const b = beyond(x, z); if (b < -120) return false; if (Math.abs(b) < 1.1) return true;
  for (const p of POSTS) {
    if (Math.abs(x - p.O[0]) > 100 || Math.abs(z - p.O[1]) > 100) continue; const [u, v] = p.uv(x, z), w = p.e + 3.6;
    if (p.tower ? u > -24 && u < 40 && Math.abs(v) < w + 4 : u > -8 && u < 9 && Math.abs(v) < w) return true;
    if (p.boom && u > -66 && u < 0 && Math.abs(v) < w) return true;
    for (const o of p.things) { const q = Math.hypot(o.a, o.b) + 1.6; if (Math.abs(u - o.u) > q || Math.abs(v - o.v) > q) continue; const c = Math.cos(o.turn), s = Math.sin(o.turn), du = u - o.u, dv = v - o.v; if (Math.abs(du * c + dv * s) < o.a + 1.6 && Math.abs(dv * c - du * s) < o.b + 1.6) return true; }
  }
  if (b > -30) { const [u, v] = MAIN.uv(x, z); if (Math.abs(v - WALKWAY[0]) < 3 && u > -20 && u < 140 || near(...STUB, x, z) < 5.5) return true; }
  return false;
}
function forest(blocked) {
  const out = []; let no = 0;
  for (const o of SIDE) for (let s = -FAR; s < FAR;) {
    const i = o.first[Math.max(0, Math.min(o.first.length - 1, Math.floor((s - S0) / CELL)))], line = Math.abs(o.p[i][1]); let d = Math.min(line, Math.abs(o.p[i - 1][1])) - 6;
    while (d < FAR) {
      const k = no++, thin = Math.max(0, d - line - 22), gap = 6.6 + Math.min(5.5, thin * 0.09), ps = s + (rand(k, 1) - 0.5) * 5, pd = d + (rand(k, 2) - 0.5) * gap * 0.8; d += gap;
      if (Math.abs(ps) > Math.abs(pd) + (o.z ? 0 : 1e-6) || thin > 0 && rand(k, 8) > 6.6 / gap) continue;   // each corner once
      const [x, z] = o.z ? [o.g * pd, ps] : [ps, o.g * pd], back = beyond(x, z); if (back < 1.4 || pd > EDGE + 6 && rand(k, 9) < 0.2 || bdNoTree(x, z) || blocked(x, z, 2.2)) continue;
      const q = rand(k, 3), kind = q < 0.42 ? 0 : q < 0.74 ? 3 : q < 0.93 ? 2 : 1, h = (kind === 1 ? 12 : 14) + 9 * rand(k, 4); out.push([x, z, kind, h, (kind === 0 ? 2 : kind === 3 ? 2.1 : 2.3) + 0.9 * rand(k, 5)]);
      if (back < 26 && rand(k, 6) < 0.45) { const sx = x + 2.2 + rand(k, 7), sz = z + 1.6; if (beyond(sx, sz) > 1.4 && !bdNoTree(sx, sz) && !blocked(sx, sz, 1.2)) out.push([sx, sz, 4, 1.1 + 1.6 * rand(k, 10), 0.8 + 0.9 * rand(k, 11)]); }
    }
    s += 6.6;
  }
  return out;
}

/* All of it over the ground: ground(x, z) the level of the land → { solids: what stands in the way of a body and a bullet,
   plates: the floors and the roofs of the towers, posts: of each its booms, its tower and the eye of its marksman (what of
   it there is) }. A solid: its thing (k, u, v, a, b, look, turn, border-posts.mjs), its post p, the outline (ring, bb), its
   longer axis (ux, uz, ha, hb), base: the level it stands on, y: its top */
function borderWorld(ground) {
  const solids = [], plates = [], posts = [];
  for (const p of POSTS) {
    const base = (cx, cz, ux, uz, a) => Math.min(ground(cx, cz), ground(cx + ux * a, cz + uz * a), ground(cx - ux * a, cz - uz * a));
    const put = o => {
      const c = Math.cos(o.turn), s = Math.sin(o.turn), ax = p.U[0] * c + p.V[0] * s, az = p.U[1] * c + p.V[1] * s, [cx, cz] = p.at(o.u, o.v), side = o.b > o.a, [ux, uz, ha, hb] = side ? [-az, ax, o.b, o.a] : [ax, az, o.a, o.b], ring = rect(cx, cz, ux, uz, ha, hb), y0 = base(cx, cz, ux, uz, ha);
      return { ...o, p, cx, cz, ax, az, ux, uz, ha, hb, ht: o.h, ring, bb: bboxOf(ring), base: y0, y: y0 + o.h };
    };
    const own = [], light = [];
    for (const o of p.things) if (LIGHT.has(o.k)) light.push(put(o)); else if (OPEN.has(o.k)) { light.push(put(o)); if (o.k === 'arch') for (const q of [-1, 1]) own.push({ ...put({ ...o, v: o.v + q * (o.b - 0.2), b: 0.2, k: 'foot' }), base: put(o).base }); } else own.push(put(o));
    solids.push(...own); const W = { p, things: [...own.filter(o => o.k !== 'foot'), ...light], booms: [], tower: null, eye: null }; posts.push(W);
    if (p.boom) W.booms = [-1, 1].map(s => { const a = p.at(0, s * p.boom.v[0]), b = p.at(0, s * p.boom.post); return { s, a, b, len: p.boom.post - p.boom.v[0], y: Math.max(ground(...a), ground(...b)) + p.boom.y + 0.06 }; });
    if (p.tower) {
      const T = p.tower, [x, z] = p.at(T.u, T.v), foot = ground(x, z), ring = rect(x, z, ...p.U, T.half, T.half), bb = bboxOf(ring), plate = (y0, y1) => ({ ring, bb, top: y1, base: y0, y0: foot + y0, y: foot + y1 });
      plates.push(plate(T.floor - 0.2, T.wall), plate(T.roof - 0.15, T.roof)); W.tower = { ...T, x, z, foot }; W.eye = [x - p.U[0] * (T.half + 0.35), foot + T.wall + 0.32, z - p.U[1] * (T.half + 0.35)];
    }
  }
  return { solids, plates, posts };
}

export { EDGE, FENCE_H, MAIN, PATHS, POSTS, RING, STEP, WALKWAY, back, bdNoTree, beyond, borderWorld, fencePieces, floats, forest, gaps, outward };
