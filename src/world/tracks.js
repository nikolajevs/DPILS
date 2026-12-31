import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { SegGrid } from '../core/geometry.js';
import { C } from '../core/env.js';
import { dec, rnd } from '../core/util.js';
import { geoIn, geoOut, snapGeo } from '../core/ready.js';
import { LITE } from '../render/device.js';
import { scene } from '../render/renderer.js';
import { railKind } from './rail-kinds.mjs';
import { terrainH } from './terrain.js';
import { PITCH, TRACK_U, bedMaterial, railMaterial, sleeperMaterial, stripMaterial } from './track-material.js';
import { GAUGE, sleeperGeometry } from './track-models.js';
import { tramBed } from './tram-beds.mjs';

/* ---------- the tracks: the railway and the tram ----------
   A track is a chain of rows across it, one at every point of its line and where something changes along it. A row knows how
   high the heads of its rails stand over the ground, what they lie in, how far its sleepers reach. Four meshes come of the
   rows, over the whole city: the bed (the stone of the railway, the pavers of the tram), the strip on it (painted sleepers,
   earth, rust, the grooves in asphalt), the rails, and, as instances round the eye only, the sleepers with their plates and
   loose stones (tracksNear). The materials are in track-material.js, the sleeper in track-models.js.

   The rails of a tram stand in what the photographs show there (tram-beds.mjs); in a carriageway they are flush. A railway
   track is flush where a street crosses it on the level, with the rails down to the asphalt over RAMP metres.

   Points: where two tracks lie closer than a sleeper is long, one of them (own) carries both: its sleepers reach under the
   rails of the other, which has none there. */
const RAIL_TOP = 0.17, FOOT = 0.13;   // the head of a railway's rail over the ground (the platforms, crossings and trains count on it), the height of a rail
const KINDS = {   // top: the head of the rail over the ground, cov: bare ground (0…1), slp: the sleepers show, flu: 0.5 in pavers, 1 in asphalt
  road: { top: 0.008, cov: 0, slp: 0, flu: 1 }, setts: { top: 0.012, cov: 0, slp: 0, flu: 0.5 }, P: { top: 0.024, cov: 0, slp: 0, flu: 0.5 },
  G: { top: 0.075, cov: 0.36, slp: 0, flu: 0 }, S: { top: 0.15, cov: 0.7, slp: 1, flu: 0 }, B: { top: 0.15, cov: 1, slp: 1, flu: 0 },
  rail: { top: RAIL_TOP, cov: 0, slp: 1, flu: 0 }, cross: { top: 0.018, cov: 0, slp: 0, flu: 1 } };
const RAMP = { 8: 9, 9: 2.5 }, LONG = 1.35, PAIR = 2.72, WIDE = 1.7;
/* The profile of a rail, foot to foot over the head: across, up, the number of the point: the material gives the faces between
   them their normals by it. LITE: the sides go straight from the foot to the head */
const PROFILE = [[-0.06, 0.01, 1], [-0.012, 0.026, 2], [-0.01, 0.094, 3], [-0.035, 0.105, 4], [-0.034, 0.13, 5], [0.034, 0.13, 6], [0.035, 0.105, 7], [0.01, 0.094, 8], [0.012, 0.026, 9], [0.06, 0.01, 10]].filter(p => !LITE || p[2] % 5 < 2 || p[2] === 4 || p[2] === 7);
const STAT = { tracks: 0, rows: 0, km: 0, long: 0, near: [0, 0, 0, 0], ms: 0 };

/* ---------- a mesh with its own attributes ---------- */
class Verts {
  constructor(attrs) { this.A = { position: [Float32Array, 3], ...attrs }; this.n = 0; this.cap = 4096; this.idx = []; for (const k in this.A) this[k] = new this.A[k][0](this.cap * this.A[k][1]); }
  at(x, y, z) {
    if (this.n === this.cap) { this.cap *= 2; for (const k in this.A) { const a = new this.A[k][0](this.cap * this.A[k][1]); a.set(this[k]); this[k] = a; } }
    if (STATE.GBC) y += STATE.GBC(x, y, z);
    this.position.set([x, y, z], 3 * this.n); return this.n++;
  }
  // a quad between two rows, a → b on the left row, c → d on the right one, facing up
  quad(a, b, c, d) { this.idx.push(a, c, b, b, c, d); }
  geo() {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry(); for (const k in this.A) { const [T, s] = this.A[k]; g.setAttribute(k, new THREE.BufferAttribute(this[k].slice(0, this.n * s), s, T !== Float32Array)); }
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1)); return snapGeo(g);
  }
}

/* ---------- the rows ----------
   T: { li, cls, dp (its points), je (the cuts of its ends), gbc }; spans(T, s) → where it is flush: [from, to, kind] */
const NEAR = { cells: new Map(), rows: [], n: 0 };   // rows: x, z, the way across, metres along, the ground at −1.5 and +1.5, the reach to both sides, the top, slp, concrete, the class, how much wider across in a bend, how bright the rails are
const F = 15, CELL = 32;
/* What the track lies in, along it: T.runs [from, to, kind], T.at(d) → x, z and the way there, T.s, T.L. Where it goes from
   one height of the rails down to another, the place is kept in lows: the ramp may run on into the next line */
function runsOf(T, spans, lows) {
  const p = T.dp, n = p.length >> 1, s = [0]; for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]));
  const L = s[n - 1]; if (L < 0.3) return false;
  let seg = 0; const at = d => { while (seg + 2 < n && s[seg + 1] < d) seg++; while (seg > 0 && s[seg] > d) seg--; const l = s[seg + 1] - s[seg] || 1, t = (d - s[seg]) / l; return [p[2 * seg] + (p[2 * seg + 2] - p[2 * seg]) * t, p[2 * seg + 1] + (p[2 * seg + 3] - p[2 * seg + 1]) * t, (p[2 * seg + 2] - p[2 * seg]) / l, (p[2 * seg + 3] - p[2 * seg + 1]) / l]; };
  const flush = spans(T, s), runs = [], put = (a, b, k) => { const e = runs[runs.length - 1]; if (b - a < 0.01) return; if (e && e[2] === k) e[1] = b; else runs.push([a, b, k]); };
  const open = (a, b) => {
    if (T.cls === 8) return put(a, b, 'rail');
    const m = Math.max(1, Math.ceil((b - a) / 6)); for (let k = 0; k < m; k++) { const q = at(a + (b - a) * (k + 0.5) / m); put(a + (b - a) * k / m, a + (b - a) * (k + 1) / m, tramBed(q[0], q[1])); } };
  let d = 0; for (const [a, b, k] of flush) { open(d, a); put(Math.max(a, d), b, k); d = Math.max(d, b); } open(d, L);
  runs.forEach(([a, b, k], i) => { const top = KINDS[k].top, low = (e, o) => { if (o && KINDS[o[2]].top <= top) return; const [x, z] = at(e); lows.add(x, z, x, z, top, T.cls); }; low(a, runs[i - 1]); low(b, runs[i + 1]); });
  return Object.assign(T, { s, L, at, runs });
}
function rowsOf(T, others, lows, frame) {
  const { s, L, at, runs } = T, ramp = RAMP[T.cls];
  // where the track runs beside another one closer than a sleeper is long: a row every 2 m
  const beside = (x, z, tx, tz) => { let best = null; others.near(x, z, PAIR, (id, dist, px, pz) => {
    const o = id * 6, S = others.s, lj = S[o + 5]; if (lj === T.li) return; const ex = S[o + 2] - S[o], ez = S[o + 3] - S[o + 1], el = Math.hypot(ex, ez) || 1; if (Math.abs(ex * tx + ez * tz) < 0.94 * el) return;
    const t = ((px - S[o]) * ex + (pz - S[o + 1]) * ez) / (el * el); if (dist < 0.05 && (t < 0.001 || t > 0.999)) return;   // the next line of the same track
    const lat = (px - x) * -tz + (pz - z) * tx; if (Math.abs(Math.abs(lat) - dist) > 0.05) return;   // past its end
    if (!best || Math.abs(lat) > Math.abs(best[0])) best = [lat, S[o + 4] > T.len || S[o + 4] === T.len && lj < T.li]; }); return best; };
  const stops = new Set(s); let was = false;
  for (let q = 1; q < L; q += 2) { const [x, z, tx, tz] = at(q), on = !!beside(x, z, tx, tz); if (on || was) stops.add(q); if (on && !was) stops.add(Math.max(0, q - 2)); was = on; }
  for (const [a, b] of runs) for (const e of [a, b]) if (e > 0.01 && e < L - 0.01) for (const w of [-ramp, -0.02, 0.02, ramp]) if (e + w > 0.01 && e + w < L - 0.01) stops.add(e + w);
  for (const e of [0, L]) { const [x, z] = at(e); lows.near(x, z, ramp, (id, d) => { if (d > 0.1 && lows.s[id * 6 + 5] === T.cls && ramp - d < L) stops.add(Math.abs(e - ramp + d)); }); }
  const S = [...stops].sort((a, b) => a - b).filter((q, i, A) => !i || q - A[i - 1] > 0.015), m = S.length; if (m < 2) return null;
  const kindAt = q => { for (const r of runs) if (q <= r[1]) return r[2]; return runs[runs.length - 1][2]; };
  // the heads come down to the lower of two heights before it begins, over the ramp
  const topAt = (q, x, z, tx, tz) => { const own = KINDS[kindAt(q)].top; let t = own; lows.near(x, z, ramp, (id, d) => { const o = id * 6, S = lows.s; if (S[o + 4] < own && S[o + 5] === T.cls && Math.abs((S[o] - x) * -tz + (S[o + 1] - z) * tx) < 1.3) t = Math.min(t, S[o + 4] + (own - S[o + 4]) * d / ramp); }); return t; };
  const q = []; for (const d of S) { const [x, z] = at(d); q.push(x, z); }
  const rows = [];
  for (let i = 0; i < m; i++) {
    const [tx, tz, k] = frame(q, i, m, T.je), x = q[2 * i], z = q[2 * i + 1], K = KINDS[kindAt(S[i])], nb = beside(x, z, tx, tz);
    let l = LONG, r = LONG; if (nb) { if (nb[1]) l = r = 0; else if (nb[0] < 0) l = LONG - nb[0]; else r = LONG + nb[0]; }
    const y = (u, b) => { const X = x - tz * u * k, Z = z + tx * u * k; return terrainH(X, Z) + (b ? b(X, 0, Z) : 0); };
    rows.push({ x, z, tx, tz, m: k, s: S[i], K, kind: kindAt(S[i]), top: topAt(S[i], x, z, tx, tz), l, r, sw: !!nb, yl: y(-1.5, T.gbc), yr: y(1.5, T.gbc) });
  }
  for (let i = 1; i < m - 1; i++) { const a = rows[i]; if (!a.l && rows[i - 1].l && rows[i + 1].l) a.l = a.r = LONG; }
  return fewer(rows);
}
/* The rows that matter: on a straight level piece of track most lie on the line between two others, across it, in height and
   in all else within SLACK. They leave a third of the triangles out */
const SLACK = 0.015, APART = 48;
function fewer(rows) {
  const out = [rows[0]]; let a = 0;
  const free = (a, b) => { const A = rows[a], B = rows[b], d = B.s - A.s; if (d > APART) return false;
    for (let i = a + 1; i < b; i++) { const r = rows[i], t = (r.s - A.s) / d, off = k => Math.abs(r[k] - A[k] - (B[k] - A[k]) * t); if (r.kind !== A.kind || r.kind !== B.kind || r.sw !== A.sw || r.sw !== B.sw || off('x') + off('z') > SLACK || off('yl') > SLACK || off('yr') > SLACK || off('top') > 0.004 || off('l') + off('r') > 0.03) return false; }
    return true; };
  for (let i = 1; i < rows.length; i++) if (i === rows.length - 1 || !free(a, i + 1)) { out.push(rows[i]); a = i; }
  return out;
}

/* The tracks of the city. list: { li, id, cls, pts, dp, je, gbc }; o, from src/world/streets.js: spans (where a track is
   flush), frame, floor and setts (what they draw along such a run). A generator, so that the load can draw in between */
function* layTracks(list, o) {
  const bed = new Verts({ aT: [Float32Array, 4] }), strip = new Verts({ aT: [Float32Array, 4], aQ: [Uint8Array, 4], aO: [Uint8Array, 1] });
  const grids = { 8: new SegGrid(20), 9: new SegGrid(20) }, kinds = new Map();
  for (const T of list) { const p = T.pts; T.len = 0; for (let i = 0; i + 3 < p.length; i += 2) T.len += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); for (let i = 0; i + 3 < p.length; i += 2) grids[T.cls].add(p[i], p[i + 1], p[i + 2], p[i + 3], T.len, T.li); if (T.cls === 8) kinds.set(T.li, railKind(dec(C.l[T.id][2]))); }
  const lows = new SegGrid(20), laid = []; for (const T of list) { yield; if (runsOf(T, o.spans, lows)) laid.push(T); }
  for (const T of laid) {
    yield; STATE.GBC = T.gbc;
    const rows = rowsOf(T, grids[T.cls], lows, o.frame); if (!rows) continue;
    for (let i = 0; i < rows.length;) { let j = i; const k = rows[i].kind; while (j < rows.length && rows[j].kind === k) j++; const run = rows.slice(i, j).flatMap(r => [r.x, r.z]); if (j - i > 1) { if (k === 'road' || k === 'cross') o.floor(run, T.cls); else if (k === 'setts') o.setts(run); } i = j; }
    const old = T.cls === 8 ? kinds.get(T.li) : 1, base = Math.floor(rnd(T.id, 7) * 400) * PITCH; STAT.tracks++; STAT.rows += rows.length; STAT.km += rows[rows.length - 1].s / 1000;
    const across = (r, u) => [r.x - r.tz * u * r.m, r.z + r.tx * u * r.m];
    // the bed
    if (T.cls === 8 || rows.some(r => r.kind === 'P')) {
      const [A, B] = bedEdges(T, rows, grids[T.cls], kinds); let last = null;
      rows.forEach((r, i) => {
        if (T.cls === 9 && r.kind !== 'P') { last = null; return; }
        const c = [[A[i].u, A[i].e], [-WIDE, A[i].e + A[i].u * -1 - WIDE], [WIDE, B[i].e + B[i].u - WIDE], [B[i].u, B[i].e]]; if (T.cls === 9) { c[1] = [-0.6, A[i].e - A[i].u - 0.6]; c[2] = [0.6, B[i].e + B[i].u - 0.6]; }
        const v = c.map(([u, e], q) => { const [x, z] = across(r, u), k = bed.at(x, 0, z), K = q === 0 ? A[i].k : q === 3 ? B[i].k : -1; bed.aT.set([base + r.s, u, e, T.cls === 9 ? 3 : K < 0 ? old : (old + K) / 2], 4 * k); return k; });
        if (last) for (let k = 0; k < 3; k++) bed.quad(last[k], v[k], last[k + 1], v[k + 1]);
        last = v; });
    }
    // the strip
    let last = null; const con = old === 0;
    for (const r of rows) {
      const wl = Math.max(WIDE, r.l + 0.15), wr = Math.max(WIDE, r.r + 0.15);
      const v = [-wl, wr].map(u => { const [x, z] = across(r, u), k = strip.at(x, 0, z); strip.aT.set([base + r.s, u, r.l, r.r], 4 * k);
        strip.aQ.set([255 * r.K.cov, 255 * r.K.slp, (r.kind === 'cross' ? old < 2 : con && !r.sw) ? 255 : 0, Math.round(255 * r.K.flu)], 4 * k); strip.aO[k] = T.cls === 9 ? 90 * (r.K.cov > 0) : [110, 230, 170][old]; return k; });
      if (last) strip.quad(last[0], v[0], last[1], v[1]); last = v;
    }
    // for the sleepers round the eye and the height of the rails
    const bright = T.cls === 9 ? 1 : [1, 0.9, 0.45][old], f = new Float32Array(rows.length * F), t = NEAR.rows.push(f) - 1;
    rows.forEach((r, i) => { f.set([r.x, r.z, -r.tz, r.tx, base + r.s, r.yl, r.yr, r.l, r.r, r.top, r.K.slp, con && !r.sw ? 1 : 0, T.cls, r.m, bright], F * i); if (!i) return; const q = rows[i - 1];
      for (let a = Math.floor(Math.min(q.x, r.x) / CELL); a <= Math.floor(Math.max(q.x, r.x) / CELL); a++) for (let b = Math.floor(Math.min(q.z, r.z) / CELL); b <= Math.floor(Math.max(q.z, r.z) / CELL); b++) { const k = a * 4096 + b; (NEAR.cells.get(k) || NEAR.cells.set(k, []).get(k)).push(t, i - 1); } });
  }
  STATE.GBC = null;
  layMeshes(bed.geo(), strip.geo());
}
/* The rails along the rows of NEAR: their heads stand over the ground as the sleepers do, whatever the ground does between
   the points of the profile. Made of the rows alone: the file of the finished streets holds none (tracksReady), and one file
   does for a phone and for a computer, whose profile has more points */
function railGeo() {
  const rail = new Verts({ normal: [Int8Array, 3], aR: [Float32Array, 3] }), n = PROFILE.length;
  for (const f of NEAR.rows) for (const side of [-1, 1]) {
    let from = -1, was = 0;
    for (let a = 0; a < f.length; a += F) {
      const nx = f[a + 2], nz = f[a + 3], m = f[a + 13], off = side * GAUGE, up = f[a + 9] - FOOT, want = f[a + 5] + (f[a + 6] - f[a + 5]) * (off + 1.5) / 3, k0 = rail.n;
      for (let [w, h, j] of PROFILE) {
        let y = up + h; if (y < 0.002) { y = 0.002; w = Math.sign(w) * 0.037; }
        const u = (off + w) * m, x = f[a] + nx * u, z = f[a + 1] + nz * u, k = rail.at(x, want + y - terrainH(x, z), z);
        rail.normal.set([Math.round(nx * 127), 0, Math.round(nz * 127)], 3 * k); rail.aR.set([f[a + 4], j, f[a + 14]], 3 * k);
      }
      if (from >= 0) for (let j = 0; j + 1 < n; j++) if (Math.max(up, was) + Math.max(PROFILE[j][1], PROFILE[j + 1][1]) > 0.002) rail.quad(from + j, k0 + j, from + j + 1, k0 + j + 1);   // but for what lies in the ground
      from = k0; was = up;
    }
  }
  return rail.geo();
}
let laidGeo = null;   // the bed and the strip, till the streets stand (tracksReady)
function layMeshes(...geos) {
  laidGeo = geos.slice(); geos.push(railGeo()); const [b, s, r] = [bedMaterial, stripMaterial, railMaterial].map((mat, k) => { const M = mat(), g = geos[k]; if (!g) return null; const m = new THREE.Mesh(g, M); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m; });
  if (b) b.renderOrder = -35; if (s) s.renderOrder = -33.5; if (r) r.castShadow = true;
  makeNear();
}
// for the finished streets (src/world/streets-ready.js)
const tracksReady = {
  out: () => ({ geos: laidGeo.map(g => g && geoOut(g)), cells: NEAR.cells, rows: NEAR.rows, stat: { tracks: STAT.tracks, rows: STAT.rows, km: STAT.km } }),
  lay(v) { for (const [k, l] of v.cells) NEAR.cells.set(k, l); NEAR.rows.push(...v.rows); Object.assign(STAT, v.stat); layMeshes(...v.geos.map(g => g && geoIn(g))); },
  done() { laidGeo = null; },
};
/* The edges of the bed: past the sleepers on the free side, half way to the next track alongside on the other: the tracks of
   a station or a yard lie in one bed of stone, a pair of tram tracks in one floor of pavers. u: across, e: how far inside the
   edge of the bed that is (the stones thin out towards 0, src/world/track-material.js), k: the kind of the track there, −1
   for none */
function bedEdges(T, rows, grid, kinds) {
  const S = grid.s, tram = T.cls === 9, reach = tram ? 5.4 : 9, free = tram ? 1.3 : 2.35;
  const sides = rows.map(r => { const w = [free, free, -1, -1];
    grid.near(r.x, r.z, reach, (id, d, px, pz) => { const o = id * 6; if (S[o + 5] === T.li) return; const ex = S[o + 2] - S[o], ez = S[o + 3] - S[o + 1], el = Math.hypot(ex, ez) || 1; if (Math.abs(ex * r.tx + ez * r.tz) < 0.8 * el) return;
      const lat = (px - r.x) * -r.tz + (pz - r.z) * r.tx; if (Math.abs(lat) < (tram ? 1.6 : 2.5)) return; const h = Math.abs(lat) / 2 + 0.25, k = lat > 0 ? 1 : 0; if (w[k] > 0 || h < -w[k]) { w[k] = -h; w[2 + k] = kinds.get(S[o + 5]) ?? -1; } });
    return w; });   // negative: a neighbour that far
  return [0, 1].map(k => sides.map((w, i) => { let v = w[k]; if (v < 0) for (let j = Math.max(0, i - 2); j <= Math.min(rows.length - 1, i + 2); j++) if (sides[j][k] > 0 && Math.abs(rows[j].s - rows[i].s) < 6) v = free;   // a neighbour that comes and goes for a point or two makes no notch
    const u = Math.abs(v); return { u: k ? u : -u, e: v < 0 ? 2 : 0, k: v < 0 ? w[2 + k] : -1 }; }));
}

/* ---------- round the eye ---------- */
const NEAR_R = LITE ? 34 : 64, FULL_R = LITE ? 9 : 24, CAPS = LITE ? [90, 1200] : [420, 4600], STEP = 3;
const mesh = []; let ex = NaN, ez = NaN, ey = 0;   // wood and concrete: [the full model, the plain one] of each
function makeNear() {
  const mat = sleeperMaterial();
  for (const concrete of [false, true]) for (const full of [true, false]) {
    const g = sleeperGeometry(concrete, full), cap = CAPS[full ? 0 : 1];
    for (const [k, n] of [['iA', 4], ['iB', 4], ['iC', 3]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * cap), n).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.name = 'sleepers'; m.frustumCulled = false; m.visible = false; m.receiveShadow = true; m.userData.moves = m.userData.noProbe = true;   // not for a batch, a box or a city cube (src/render/batch.js, culling.js, cityprobe.js)
    scene.add(m); mesh.push(m);
  }
}
// where the sleepers of one track give way to those of another, the last of them are as long as those before
const reach = (f, a, b, t) => f[a] < 0.5 ? f[b] : f[b] < 0.5 ? f[a] : f[a] + (f[b] - f[a]) * t;
// the sleepers round the eye at (x, z), y over the ground, when it has moved a few metres (from updateLod in src/render/post.js)
function tracksNear(x, z, y = 0) {
  if (!mesh.length || Math.hypot(x - ex, z - ez) < STEP && Math.abs(y - ey) < STEP) return;
  const t0 = performance.now(); ex = x; ez = z; ey = y;
  const R = NEAR_R, n = [0, 0, 0, 0], seen = new Set();
  if (y < R * 0.8) for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) {
    const l = NEAR.cells.get(i * 4096 + j); if (!l) continue;
    for (let q = 0; q < l.length; q += 2) {
      const key = l[q] * 65536 + l[q + 1]; if (seen.has(key)) continue; seen.add(key);
      const f = NEAR.rows[l[q]], a = l[q + 1] * F, b = a + F; if (f[a + 10] < 0.5 || f[b + 10] < 0.5) continue;
      const s0 = f[a + 4], s1 = f[b + 4], ds = s1 - s0;
      for (let k = Math.ceil(s0 / PITCH - 0.5); (k + 0.5) * PITCH < s1; k++) {
        const t = ((k + 0.5) * PITCH - s0) / ds, v = c => f[a + c] + (f[b + c] - f[a + c]) * t, X = v(0), Z = v(1), D = Math.hypot(X - x, Z - z, y); if (D > R || v(7) + v(8) < 1) continue;
        const wood = !(f[a + 11] > 0.5 && f[b + 11] > 0.5), M = wood ? 0 : 2, w = D < FULL_R && n[M] < CAPS[0] ? M : M + 1; if (n[w] >= CAPS[w & 1]) continue;
        const h = rnd(k, 31), turn = wood ? (rnd(k, 17) - 0.5) * 0.05 : 0, nx = v(2) - v(3) * turn, nz = v(3) + v(2) * turn, l1 = Math.hypot(nx, nz), g = mesh[w].geometry.attributes, o = n[w]++;
        g.iA.array.set([X, Z, nx / l1, nz / l1], 4 * o);
        // the slope along: per metre of the way −t, which is what z of the model runs along
        g.iB.array.set([v(5), v(6), 0.5 * (f[a + 5] + f[a + 6] - f[b + 5] - f[b + 6]) / ds, h], 4 * o); g.iC.array.set([reach(f, a + 7, b + 7, t), reach(f, a + 8, b + 8, t), Math.max(0.012, v(9) - FOOT + 0.002) + (wood ? 0.006 * (rnd(k, 5) - 0.5) : 0)], 3 * o);
      }
    }
  }
  mesh.forEach((m, k) => { m.visible = n[k] > 0; m.geometry.instanceCount = n[k]; STAT.near[k] = n[k]; if (n[k]) for (const a of ['iA', 'iB', 'iC']) { const q = m.geometry.attributes[a]; q.clearUpdateRanges(); q.addUpdateRange(0, n[k] * q.itemSize); q.needsUpdate = true; } });
  TRACK_U.uSleepR.value = y < R * 0.8 ? Math.sqrt(Math.max(0, R * R - y * y)) - STEP : 0; STAT.ms = +(performance.now() - t0).toFixed(2);
}
/* how high the heads of the rails stand over the ground at (x, z): the trams and the trains run on them; 0 off a track.
   level: the height of the surface asked about, for what may be on another level than the track — the wheels of a car on
   the overpass of 18. novembra iela ran over the rails 8 m below it, a kerb of 17 cm at each. Without it any track counts */
const RAIL_LEVEL = 1;
function railTop(x, z, cls, level = null) {
  const l = NEAR.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); let best = 0.8, top = 0;
  if (l) for (let q = 0; q < l.length; q += 2) { const f = NEAR.rows[l[q]], a = l[q + 1] * F, b = a + F; if (f[a + 12] !== cls) continue; const dx = f[b] - f[a], dz = f[b + 1] - f[a + 1], t = Math.max(0, Math.min(1, ((x - f[a]) * dx + (z - f[a + 1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - f[a] - dx * t, z - f[a + 1] - dz * t); if (d < best && (level === null || Math.abs((f[a + 5] + f[a + 6]) * (1 - t) + (f[b + 5] + f[b + 6]) * t - 2 * level) < 2 * RAIL_LEVEL)) { best = d; top = f[a + 9] + (f[b + 9] - f[a + 9]) * t; } }
  return top;
}

export { RAIL_TOP, STAT as TRACKS, layTracks, railTop, tracksNear, tracksReady };
