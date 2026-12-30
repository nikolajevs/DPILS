import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { BGRID, BLD, buildingAt } from '../world/data.js';
import { walkH } from '../world/walkgrid.js';
import { roofLift } from '../buildings/roofs.js';
import { WALL_T } from '../buildings/warehouses.mjs';
import { WIN, cellCol, glassBack, h12 } from '../buildings/houses.mjs';
import { glazedAt, glazedPanes, glazedRound, raise } from '../landmarks/glazing.js';
import { U, scene } from '../render/renderer.js';
import { TOUCH } from '../render/device.js';
import { worldSpace } from '../render/world-space.js';
import { addPane, mendPanes, setPane } from '../render/broken-glass.js';
import { areaOf, fh, pieceAt, piecePoly, pieces, sectors } from '../render/fracture.mjs';
import { groundH } from '../fortress/ground-height.js';
import { terrainH } from '../world/terrain.js';
import { PANE_DMG as DMG } from '../../server/panes.mjs';   // by weapon: 1 brings a pane of ordinary size down

/* ---------- windows that break ----------
   Every pane between the bars of a window breaks on its own (the shader draws it: src/render/broken-glass.js; the pattern of
   the cracks: src/render/fracture.mjs). The first bullet leaves a hole in a web of cracks, the next ones bring the pane
   down; a pellet does less, the СВД more, a small pane goes at once. What falls is the very pieces missing from the pane:
   they drop out of the frame one after another, tumble, the big ones break again on the ground, ring (onGlass, mp.js) and
   lie there, crunching underfoot (glassUnder). Some pieces stay in the frame and a few of those let go later; a bullet
   knocks out the one it meets. A grenade takes every pane it can see round it, the farther ones only crack.

   Where the glass is:
   - a home drawn hollow (src/buildings/houses.mjs): the windows of its plan. They are openings: a bullet and a grenade fly
     through them, so the panes are met on the way (glassEvents, glassThrough), going in and coming out;
   - any other house: the grid of its facade (BLD.win, src/buildings/buildings.js) with the panes of the cell of the atlas
     its shader picks there (STATE.facPanes, src/render/facade-atlas.mjs) — the bullet ends on the wall, in the glass (glassHit);
   - the landmarks, the schools and the shops: the tiles with glass laid on their walls (src/landmarks/glazing.js).
   Every page sees the same shots and blasts, and the pattern of a pane comes from its place, so every page breaks the same
   windows the same way; a new round mends them (clearGlass). The server keeps by the same rules which windows of the homes
   stand open (server/panes.mjs): the drones of a raid fly in through them, and it says so (dronePane). */
const S = 256, BAR = 0.05;   // a cell of the facade atlas; a bar this near the point struck does not save the pane beside it
const rnd = (a, b) => a + Math.random() * (b - a);
let glassFn = null, sprayFn = null;
const onGlass = fn => { glassFn = fn; };   // fn(kind, [x, y, z], strength): 'crack' a hole in a pane, 'break' it comes down, 'tink' a piece lands
const onSpray = fn => { sprayFn = fn; };   // the particles (impacts.js puff)

/* ---------- the panes ----------
   pane: { host, i, x1, z1, tx, tz, nx, nz, s0, s1, y0, y1, open, sill, deep } — its wall (a point of the plane of the glass,
   the way along it, the way out) and its rectangle in it: s along, y absolute; open: there is a room behind it; sill: the
   level of the sill under it, deep: how far the glass stands behind the face of the wall. host.brk[i] is its state once it
   broke. */
const inset = 0.054, half = 0.0275;
// the panes of a window of a home, [s0, s1, y0, y1] in its own numbers: as src/buildings/house-windows.js draws its bars
function sashes(w, h) {
  if (w.sash) return w.sash;
  const out = w.sash = [], a = w.s0, e = w.s1, lo = w.y0, hi = w.y1;
  if (h.ser) {
    if (w.panes === 0) { let y = lo + inset; for (let b = lo + 0.0985; ; b += 0.933) { const t = Math.min(b - 0.032, hi - inset); if (t - y > 0.05) out.push([a + inset, e - inset, y, t]); if (b > hi) break; y = Math.max(y, b + 0.032); } return out; }
    if (w.panes === 1) { out.push([a + inset, e - inset, lo + inset, hi - inset]); return out; }
    if (w.bar === 2) { const p = (e - a) / w.panes; for (let k = 0; k < w.panes; k++) out.push([a + k * p + inset, a + (k + 1) * p - inset, lo + inset, hi - inset]); return out; }   // a shop front: no transom
    const pitch = (e - a - 2 * half) / w.panes, bar = (lo + hi) / 2 + 0.2 * (hi - lo);
    for (let k = 0; k < w.panes; k++) for (const [y0, y1] of [[lo + inset, bar - half], [bar + half, hi - inset]]) out.push([a + 2 * half + k * pitch, a + (k + 1) * pitch, y0, y1]);
    return out;
  }
  const c = WIN[h.arow][w.col], ks = (e - a) / (c[2] - c[0]), ky = (hi - lo) / (c[3] - c[1]), m = 0.033;
  for (const r of STATE.facPanes[h.arow * 4 + w.col] || []) {
    const q = [Math.max(a + m, a + (r[0] - c[0]) * ks), Math.min(e - m, a + (r[2] - c[0]) * ks), Math.max(lo + m, hi - (r[3] - c[1]) * ky), Math.min(hi - m, hi - (r[1] - c[1]) * ky)];
    if (q[1] - q[0] > 0.04 && q[3] - q[2] > 0.04) out.push(q);
  }
  return out;
}
const homePane = (h, w, i) => { const q = sashes(w, h)[i], d = glassBack(w, h); return { host: w, i, x1: w.x1 - w.nx * d, z1: w.z1 - w.nz * d, tx: w.tx, tz: w.tz, nx: w.nx, nz: w.nz, s0: q[0], s1: q[1], y0: h.gb + q[2], y1: h.gb + q[3], open: true, sill: h.gb + w.y0, deep: d }; };
// the pane of a list of rectangles at (s, y), or the one behind the bar there
function sashAt(list, s, y) {
  let best = -1, bd = BAR;
  for (let i = 0; i < list.length; i++) { const q = list[i], d = Math.max(q[0] - s, s - q[1], q[2] - y, y - q[3]); if (d <= 0) return i; if (d < bd) { bd = d; best = i; } }
  return best;
}
// the cell of the facade atlas in the bay k, storey f of a wall (src/render/materials.js): cellCol, and the sheds and garages it leaves out
function facadeCol(g, front, k, f) {
  if (g.arow !== 7 && g.arow !== 8 && g.arow !== 11) return cellCol(g.arow, g.sd, k, f, g.shop);
  const F = Math.fround, s97 = F(F(g.sd) * 97), hc = h12(F(k + s97), F(f + s97));
  if (g.arow === 11) return front && f === 0 ? 1 + Math.floor(hc * 2.999) : 0;
  return front && f === 0 ? (k === 0 ? 3 : hc < 0.35 ? 1 : hc < 0.55 ? 0 : 2) : hc < 0.1 ? 1 : hc < 0.55 ? 0 : 2;
}
// a wall of a house by its facade grid: the edge i of its outline, or null when no window is drawn on it
function facadeWall(b, i) {
  const g = b.win, r = b.ring, n = r.length >> 1, j = (i + 1) % n, x1 = r[2 * i], z1 = r[2 * i + 1], dx = r[2 * j] - x1, dz = r[2 * j + 1] - z1, L = Math.hypot(dx, dz);
  if (!g || g.arow < 0 || L < g.bay * 0.55 || (g.small && !g.timber && L < 2.5)) return null;   // a blank wall (buildings.js)
  const tx = dx / L, tz = dz / L, cnt = Math.max(1, Math.round(L / g.bay));
  return { b, i, x1, z1, tx, tz, nx: tz, nz: -tx, L, cnt, cw: L / cnt };
}
function facadePanes(W, k, f) {
  const g = W.b.win; if (k < 0 || k >= W.cnt || f < 0 || f >= g.floors) return [];
  return (STATE.facPanes[g.arow * 4 + facadeCol(g, W.i === g.front, k, f)] || []).map(r => [(k + r[0] / S) * W.cw, (k + r[2] / S) * W.cw, g.gb + g.yb + (f + 1 - r[3] / S) * g.fh, g.gb + g.yb + (f + 1 - r[1] / S) * g.fh]);
}
const facadePane = (W, k, f, i, q) => ({ host: W.b, i: W.i + ':' + k + ':' + f + ':' + i, x1: W.x1, z1: W.z1, tx: W.tx, tz: W.tz, nx: W.nx, nz: W.nz, s0: q[0], s1: q[1], y0: q[2], y1: q[3], open: false, sill: null, deep: 0 });
const tilePane = (g, i, q) => ({ host: g, i, x1: g.x1, z1: g.z1, tx: g.tx, tz: g.tz, nx: g.nx, nz: g.nz, s0: q[0], s1: q[1], y0: q[2], y1: q[3], open: false, sill: g.sill, deep: g.deep });

/* The panes of the homes a straight way crosses: from o along the unit vector d, up to len; yAt(t): the height there (a
   bullet falls). → [{ t, pane, s, y }], nearest first. */
function glassEvents(o, d, len, yAt = t => o[1] + d[1] * t) {
  const out = [], seen = new Set(), x2 = o[0] + d[0] * len, z2 = o[2] + d[2] * len;
  // the 60 m cells of BGRID on the way
  let i = Math.floor(o[0] / 60), j = Math.floor(o[2] / 60); const ie = Math.floor(x2 / 60), je = Math.floor(z2 / 60), si = d[0] > 0 ? 1 : -1, sj = d[2] > 0 ? 1 : -1;
  const di = Math.abs(d[0]) > 1e-9 ? 60 / Math.abs(d[0]) : Infinity, dj = Math.abs(d[2]) > 1e-9 ? 60 / Math.abs(d[2]) : Infinity;
  let ti = di < Infinity ? ((i + (si > 0 ? 1 : 0)) * 60 - o[0]) / d[0] : Infinity, tj = dj < Infinity ? ((j + (sj > 0 ? 1 : 0)) * 60 - o[2]) / d[2] : Infinity;
  for (let guard = 0; guard < 80; guard++) {
    for (const id of BGRID.get((i + 2000) * 4096 + j + 2000) || []) {
      const b = BLD[id], h = b.wh; if (!h || !h.wins || seen.has(id)) continue; seen.add(id);
      const bb = b.bb; let t0 = 0, t1 = len;
      for (const [p, v, lo, hi] of [[o[0], d[0], bb[0], bb[2]], [o[2], d[2], bb[1], bb[3]]]) {
        if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) t1 = -1; continue; }
        const a = (lo - p) / v, e = (hi - p) / v; t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e));
      }
      if (t1 < t0) continue;
      for (const w of h.wins) {
        const den = d[0] * w.nx + d[2] * w.nz; if (Math.abs(den) < 1e-4) continue;
        const t = ((w.x1 - o[0]) * w.nx + (w.z1 - o[2]) * w.nz - glassBack(w, h)) / den; if (t <= 0 || t > len) continue;
        const s = (o[0] + d[0] * t - w.x1) * w.tx + (o[2] + d[2] * t - w.z1) * w.tz; if (s < w.s0 || s > w.s1) continue;
        const y = yAt(t); if (y < h.gb + w.y0 || y > h.gb + w.y1) continue;
        const k = sashAt(sashes(w, h), s, y - h.gb); if (k >= 0) out.push({ t, pane: homePane(h, w, k), s, y });
      }
    }
    if (i === ie && j === je) break;
    if (ti < tj) { i += si; ti += di; } else { j += sj; tj += dj; }
  }
  return out.length > 1 ? out.sort((a, b) => a.t - b.t) : out;
}

/* ---------- the state of a broken pane ---------- */
const states = new Set(), late = [], jobs = [];   // late: the pieces that let go of the frame later; jobs: the panes a blast will reach
const bit = (st, id) => (st.gone[id >> 5] >>> (id & 31)) & 1;
function begin(p, s, y, bullet) {   // struck for the first time, at (s, y) of its wall
  s = Math.max(p.s0 + 0.01, Math.min(p.s1 - 0.01, s)); y = Math.max(p.y0 + 0.01, Math.min(p.y1 - 0.01, y));
  const seed = (Math.imul(Math.round((p.x1 + p.tx * p.s0) * 16), 73856093) ^ Math.imul(Math.round((p.z1 + p.tz * p.s0) * 16), 83492791) ^ Math.imul(Math.round(p.y0 * 16), 19349663)) >>> 7 & 255;
  const area = (p.s1 - p.s0) * (p.y1 - p.y0), sc = Math.round(Math.max(0.55, Math.min(2.4, Math.sqrt(area) / 0.75)) * 32) / 32;   // as the shader reads it
  const st = { p, s, y, seed, sc, area, rect: [p.s0 - s, p.s1 - s, p.y0 - y, p.y1 - y], gone: [0, 0], acc: 0, reach: 0.3, full: false, holes: [], id: 0 };
  st.id = addPane({ x: p.x1 + p.tx * s, y, z: p.z1 + p.tz * s, nx: p.nx, nz: p.nz, rect: st.rect, seed, sc, bullet, onDrop: () => { states.delete(st); st.id = 0; if (p.host.brk && p.host.brk[p.i] === st) delete p.host.brk[p.i]; } });
  if (!st.id) return null;
  (p.host.brk ||= {})[p.i] = st; states.add(st); return st;
}
const show = st => setPane(st.id, { lo: st.gone[0] >>> 0, hi: st.gone[1] >>> 0, reach: st.reach, full: st.full, holes: st.holes });
// piece id leaves the pane: marked gone, its polygon handed to the shards. most: no more shards than this (the biggest)
function release(st, ids, dir, power, most = 99) {
  const cut = [];
  for (const id of ids) { if (bit(st, id)) continue; st.gone[id >> 5] |= 1 << (id & 31); const poly = piecePoly(st.seed, st.sc, st.rect, id); if (poly) cut.push({ poly, a: areaOf(poly) }); }
  if (cut.length > most) cut.sort((a, b) => b.a - a.a).length = most;
  for (const c of cut) if (c.a > 1e-5) launch(st, c.poly, c.a, dir, power);
}
// a hole and cracks round it (or one more)
function crack(st, u, v, dir) {
  if (st.acc > 0 && st.holes.length < 2) st.holes.push([u, v]);
  const n = sectors(st.seed), out = [];
  if (!st.holes.length) for (let i = 0; i < n; i++) if (fh(st.seed, 700 + i) < 0.4) out.push(i);   // some of the innermost pieces go with the bullet
  release(st, out, dir, 0.6);
}
// what stays in the frame when the pane comes down: pieces that sit in its rebate, the bottom ones best, the big ones worst
function stays(st, id, poly, power) {
  if (id < 2 * sectors(st.seed)) return false;
  const r = st.rect, on = (ax, v) => poly.some(q => Math.abs(q[ax] - v) < 1e-4);
  const k = on(1, r[2]) ? 0.66 : on(0, r[0]) || on(0, r[1]) ? 0.46 : on(1, r[3]) ? 0.24 : 0;
  return fh(st.seed, 740 + id) < k * (areaOf(poly) > 0.05 * st.sc * st.sc ? 0.35 : 1) * (1 - 0.7 * power);
}
function collapse(st, dir, power, most) {
  const fall = [];
  for (let id = 0; id < pieces(st.seed); id++) {
    if (bit(st, id)) continue;
    const poly = piecePoly(st.seed, st.sc, st.rect, id);
    if (poly && stays(st, id, poly, power)) { if (fh(st.seed, 810 + id) < 0.35) late.push({ st, id, t: 0.5 + 6 * fh(st.seed, 880 + id) }); } else fall.push(id);
  }
  st.full = true; release(st, fall, dir, power, most); show(st);
}
/* The pane p is struck at (s, y) by something flying along dir. dmg: how much of an ordinary pane it breaks. */
function strike(p, s, y, dir, dmg) {
  const at = [p.x1 + p.tx * s, y, p.z1 + p.tz * s]; let st = p.host.brk && p.host.brk[p.i];
  if (!st) { st = begin(p, s, y, true); if (!st) return; }
  const u = s - st.s, v = y - st.y;
  if (st.full) {   // what hangs in the frame: the piece it meets goes, with those farther out that it held
    const id = pieceAt(st.seed, st.sc, u, v); if (bit(st, id)) return;
    release(st, [id], dir, 0.5); show(st); if (glassFn) glassFn('crack', at, 0.5); return;
  }
  spray(at, dir, p, 5);
  const k = st.area < 0.1 ? 2.2 : st.area < 0.22 ? 1.4 : st.area > 1.6 ? 0.6 : 1;
  crack(st, u, v, dir); st.acc += dmg * k;
  if (st.acc >= 1) { collapse(st, dir, 0.25 * dmg); if (glassFn) glassFn('break', at, 0.5 + Math.min(0.7, 0.55 * Math.sqrt(st.area))); return; }
  st.reach = (0.28 + 0.75 * st.acc) * st.sc; show(st);
  if (glassFn) glassFn('crack', at, 1);
}
// glass dust and splinters off the point struck: most fly on with the bullet, some back at the shooter
const DUST = new THREE.Color();
function spray(at, dir, p, n) {
  if (!sprayFn) return; const c = DUST.setHex(0xe4eef0).multiplyScalar(1 - 0.72 * (U.night.value || 0)).getHex();
  for (let i = 0; i < n; i++) { const k = p.open && i % 3 ? rnd(1, 5) : -rnd(0.5, 2.5); sprayFn(at[0], at[1], at[2], dir[0] * k + rnd(-0.9, 0.9), dir[1] * k + rnd(-0.4, 1.2), dir[2] * k + rnd(-0.9, 0.9), rnd(0.18, 0.45), rnd(0.008, 0.02), 0.004, c, 0.9, -9); }
}

/* ---------- what breaks it ---------- */
// a bullet passed the panes of tr.glass up to the distance h (impacts.js, as it does the fences)
function passGlass(tr, h, dirAt) {
  const q = tr.glass;
  while (q && q.length && q[0].t <= h) { const e = q.shift(); if (e.t < tr.len + 0.05) strike(e.pane, e.s, e.y, dirAt(e.t), DMG[tr.w] ?? 0.5); }
}
// a bullet met a wall (the refined hit of impacts.js: point, normal, building, edge): true when it struck the glass drawn there
function glassHit(s, w, dir) {
  if (s.kind !== 'wall' || (s.b && s.b.wh && s.b.wh.wins)) return false;
  const at = tileHit(s, w, dir); if (at) return true;
  if (!s.e || !s.b || !s.b.win) return false;
  const r = s.b.ring, n = r.length >> 1; let i = 0; while (i < n && (r[2 * i] !== s.e[0] || r[2 * i + 1] !== s.e[1])) i++;
  const W = i < n && facadeWall(s.b, i); if (!W) return false;
  const g = s.b.win, a = (s.x - W.x1) * W.tx + (s.z - W.z1) * W.tz, k = Math.floor(a / W.cw), f = Math.floor((s.y - g.gb - g.yb) / g.fh);
  const list = facadePanes(W, k, f), m = sashAt(list, a, s.y); if (m < 0) return false;
  strike(facadePane(W, k, f, m, list[m]), a, s.y, dir, DMG[w] ?? 0.5); return true;
}
// a landmark's glass: the wall the bullet met is the outline of the house, the glass stands a little before or behind it
function tileHit(s, w, dir) {
  let best = null, bt = 1.5;
  for (const g of glazedAt(s.x, s.z)) {
    raise(g, terrainH);
    const den = dir[0] * g.nx + dir[2] * g.nz; if (den > -0.03) continue;
    const t = ((g.x1 - s.x) * g.nx + (g.z1 - s.z) * g.nz) / den; if (Math.abs(t) >= bt) continue;
    const a = (s.x + dir[0] * t - g.x1) * g.tx + (s.z + dir[2] * t - g.z1) * g.tz, y = s.y + dir[1] * t; if (a < g.s0 || a > g.s1 || y < g.ya || y > g.yb) continue;
    const list = glazedPanes(g), k = sashAt(list, a, y); if (k >= 0) { bt = Math.abs(t); best = [tilePane(g, k, list[k]), a, y]; }
  }
  if (best) strike(best[0], best[1], best[2], dir, DMG[w] ?? 0.5); return !!best;
}
// a thrown thing went from a to b (nades.js): the pane it flew through comes down
function glassThrough(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz); if (L < 1e-3) return;
  const d = [dx / L, dy / L, dz / L];
  for (const e of glassEvents(a, d, L)) strike(e.pane, e.s, e.y, [d[0] * 0.5, d[1] * 0.5, d[2] * 0.5], 9);
}
// every pane within R of (x, z): fn(pane, the distance of its middle from (x, y, z))
function panesRound(x, y, z, R, fn) {
  const seen = new Set();
  const near = p => { const m = (p.s0 + p.s1) / 2, d = Math.hypot(p.x1 + p.tx * m - x, (p.y0 + p.y1) / 2 - y, p.z1 + p.tz * m - z); if (d < R) fn(p, d); };
  for (let i = Math.floor((x - R) / 60); i <= Math.floor((x + R) / 60); i++) for (let j = Math.floor((z - R) / 60); j <= Math.floor((z + R) / 60); j++) for (const id of BGRID.get((i + 2000) * 4096 + j + 2000) || []) {
    const b = BLD[id], bb = b.bb; if (seen.has(id) || !(b.win || b.wh && b.wh.wins) || bb[0] > x + R || bb[2] < x - R || bb[1] > z + R || bb[3] < z - R) continue; seen.add(id);
    const h = b.wh;
    if (h && h.wins) { for (const w of h.wins) { const m = (w.s0 + w.s1) / 2; if (Math.hypot(w.x1 + w.tx * m - x, w.z1 + w.tz * m - z) < R + 1.5) sashes(w, h).forEach((_, k) => near(homePane(h, w, k))); } continue; }
    const g = b.win; if (g.arow < 0) continue;
    for (let e = 0; e < b.ring.length >> 1; e++) {
      const W = facadeWall(b, e); if (!W) continue; const out = (x - W.x1) * W.nx + (z - W.z1) * W.nz; if (out <= 0 || out > R) continue;   // the glass on its face, struck from outside
      const a = (x - W.x1) * W.tx + (z - W.z1) * W.tz;
      for (let k = Math.max(0, Math.floor((a - R) / W.cw)); k <= Math.min(W.cnt - 1, Math.floor((a + R) / W.cw)); k++) for (let f = 0; f < g.floors; f++) facadePanes(W, k, f).forEach((q, m) => near(facadePane(W, k, f, m, q)));
    }
  }
  for (const g of glazedRound(x, z, R)) if ((x - g.x1) * g.nx + (z - g.z1) * g.nz > 0) glazedPanes(raise(g, terrainH)).forEach((q, k) => near(tilePane(g, k, q)));
}
// nothing solid between the blast and the pane (half a metre short of its wall)
function sees(x, y, z, p) {
  const m = (p.s0 + p.s1) / 2, dx = p.x1 + p.tx * m - x, dy = (p.y0 + p.y1) / 2 - y, dz = p.z1 + p.tz * m - z, L = Math.hypot(dx, dy, dz);
  for (let t = 0.3; t < L - 0.55; t += 0.4) if (buildingAt(x + dx / L * t, z + dz / L * t, y + dy / L * t)) return false;
  return true;
}
/* A grenade went off at (x, y, z), reach R: the panes it sees within R come down, blown away from it, those up to 1.7 R off
   crack, the farther the fewer. The wave reaches them one after another, a few a frame. */
function glassBlast(x, y, z, R) {
  const reach = 1.7 * R, hit = []; y += 0.15;
  panesRound(x, y, z, reach, (p, d) => hit.push({ p, d }));
  hit.sort((a, b) => a.d - b.d); let down = 0;
  for (const { p, d } of hit) {
    if (jobs.length > 220) break;
    const near = d < R * (0.8 + 0.4 * fh(Math.round(p.x1 * 8 + p.s0 * 8) & 255, Math.round(p.y0 * 8) & 511));
    if (!near && fh(Math.round(p.z1 * 8 + p.s0 * 16) & 255, 900 + (Math.round(p.y0 * 8) & 511)) > 1.5 * (1 - d / reach)) continue;
    if (!sees(x, y, z, p)) continue;
    if (near) down++;
    jobs.push({ t: d / 340 + rnd(0, 0.05), p, from: [x, y, z], power: Math.max(0, 1 - d / R), near });
  }
  if (down) jobs.sort((a, b) => a.t - b.t);
  if (hit.length && jobs.length && glassFn) { const j = jobs[0].p; glassFn('break', [j.x1 + j.tx * j.s0, j.y0, j.z1 + j.tz * j.s0], Math.min(1.7, 0.75 + down * 0.05)); }
  jobs.most = Math.max(5, Math.round((TOUCH ? 90 : 420) / Math.max(1, down)));   // the shards of a pane: so many panes share the pool
}
function blastPane(j) {
  const p = j.p, had = p.host.brk && p.host.brk[p.i], m = (p.s0 + p.s1) / 2, h = (p.y0 + p.y1) / 2;
  const st = had || begin(p, m + (p.s1 - p.s0) * rnd(-0.22, 0.22), h + (p.y1 - p.y0) * rnd(-0.22, 0.22), false); if (!st || (st.full && !j.near)) return;
  const dx = p.x1 + p.tx * st.s - j.from[0], dy = st.y - j.from[1], dz = p.z1 + p.tz * st.s - j.from[2], L = Math.hypot(dx, dy, dz) || 1, dir = [dx / L, dy / L, dz / L];
  if (j.near) { st.acc = 1; collapse(st, dir, 0.35 + 0.65 * j.power, jobs.most); return; }
  st.acc = Math.max(st.acc, 0.6); st.reach = Math.max(st.reach, 1.1 * st.sc);
  const out = []; for (let id = 0; id < 4 * sectors(st.seed); id++) if (fh(st.seed, 620 + id) < 0.12) out.push(id);   // here and there a piece drops out
  release(st, out, dir, 0.1, 3); show(st);
}

/* ---------- the shards ----------
   One instanced mesh of six-cornered plates: each shard brings its own corners (its piece of the pane), so what falls has
   the outline of what is missing. A slot of the pool is written while its shard moves, then left alone. */
const MAX = TOUCH ? 260 : 900, LIE = TOUCH ? 25 : 60, VERTS = 6;
const geo = new THREE.BufferGeometry();
{
  const idx = []; for (let k = 0; k < VERTS; k++) idx.push(0, 1 + k, 1 + (k + 1) % VERTS);
  geo.setIndex(idx); geo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(3 * (VERTS + 1)).fill(0), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 3 * (VERTS + 1) }, (_, k) => (k % 3 === 2 ? 1 : 0)), 3));
  geo.setAttribute('aI', new THREE.Float32BufferAttribute(Array.from({ length: VERTS + 1 }, (_, k) => k), 1));
}
const COR = ['aA', 'aB', 'aC'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(4 * MAX), 4); geo.setAttribute(n, a); return a; });
const mat = worldSpace(new THREE.MeshStandardMaterial({ color: 0x9fbab6, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, envMapIntensity: 0.8 }));
{
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = function (s, r) {
    before.call(this, s, r);
    s.vertexShader = 'attribute float aI; attribute vec4 aA, aB, aC;\nvarying vec3 vRim;\n' + s.vertexShader.replace('#include <begin_vertex>', `
      int ci = int(aI + 0.5); vec2 cor = ci == 0 ? vec2(0.0) : ci == 1 ? aA.xy : ci == 2 ? aA.zw : ci == 3 ? aB.xy : ci == 4 ? aB.zw : ci == 5 ? aC.xy : aC.zw;
      vec3 transformed = vec3(cor, 0.0);
      vRim = vec3(ci == 0 ? 1.0 : 0.0, sqrt(abs(aA.x * aA.w - aA.y * aA.z) + abs(aB.x * aB.w - aB.y * aB.z) + abs(aC.x * aC.w - aC.y * aC.z)), 0.0);`);
    // the cut edge catches the light all round, the face shows mostly what it mirrors
    s.fragmentShader = 'varying vec3 vRim;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float rim = vRim.x * vRim.y * 0.6, rimW = max(fwidth(rim), 1e-5), edge = 1.0 - smoothstep(0.0022, 0.0022 + rimW, rim);
      edge *= min(1.0, 0.0044 / rimW);
      diffuseColor = mix(diffuseColor, vec4(0.40, 0.54, 0.51, 0.65), edge);`)
      .replace('#include <opaque_fragment>', `float shine = dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.34));
      diffuseColor.a = clamp(diffuseColor.a + 0.45 * shine, 0.0, 0.8);
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'shard';
}
const mesh = new THREE.InstancedMesh(geo, mat, MAX);
mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData.noProbe = true; scene.add(mesh);
for (const a of [mesh.instanceMatrix, ...COR]) a.setUsage(THREE.DynamicDrawUsage);
const slots = new Array(MAX).fill(null), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(), Pv = new THREE.Vector3(), AX = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), RX = new THREE.Vector3(1, 0, 0);
let turn = 0, sweep = 0, moving = 0;
const touched = (a, i) => { const n = a.itemSize; a.addUpdateRange(i * n, n); a.needsUpdate = true; };
function corners(i, poly) {   // the six corners of slot i, round the middle of the shard
  let p = poly; while (p.length > VERTS) { let k = 0, m = 1e9; for (let q = 0; q < p.length; q++) { const a = p[(q + p.length - 1) % p.length], b = p[q], c = p[(q + 1) % p.length], t = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); if (t < m) { m = t; k = q; } } p = p.filter((_, q) => q !== k); }
  for (let k = 0; k < VERTS; k++) { const v = p[Math.min(k, p.length - 1)], a = COR[k >> 1]; a.array[4 * i + 2 * (k & 1)] = v[0]; a.array[4 * i + 2 * (k & 1) + 1] = v[1]; }
  for (const a of COR) touched(a, i);
}
function put(i) { const p = slots[i], s = p ? p.k : 0; if (p) M.compose(Pv.set(p.x, p.y, p.z), p.q, ONE.set(s, s, s)); else M.makeScale(0, 0, 0); mesh.setMatrixAt(i, M); touched(mesh.instanceMatrix, i); }
function newShard(p, poly) {   // into the next slot: the oldest gives its place
  const i = turn; turn = (turn + 1) % MAX; if (slots[i] && !slots[i].down) moving--;
  slots[i] = p; moving++; corners(i, poly); put(i); mesh.count = Math.max(mesh.count, i + 1);
}
// a shard out of the pane st: its polygon (in the plane of the pane from the point struck), its area, how it is thrown
function launch(st, poly, area, dir, power) {
  const p = st.p; let cu = 0, cv = 0; for (const q of poly) { cu += q[0] / poly.length; cv += q[1] / poly.length; }
  const s = st.s + cu, r = Math.hypot(cu, cv), k = Math.exp(-r / (0.25 + 0.9 * power)), fast = (1.2 + 5 * power) * k * rnd(0.5, 1.2) / (1 + 12 * area);
  const inward = dir[0] * p.nx + dir[2] * p.nz < 0, see = p.open;
  let vx = dir[0] * fast + rnd(-0.25, 0.25), vy = dir[1] * fast * 0.6 + rnd(-0.2, 0.3), vz = dir[2] * fast + rnd(-0.25, 0.25);
  // out of the plane of the wall, or it would fall inside it: with the blow, or back at whoever fired; a wall one cannot see
  // through gives all of it back to the street
  const vn = vx * p.nx + vz * p.nz, side = !see ? 1 : (Math.random() < 0.6 + 0.35 * power ? inward : !inward) ? -1 : 1, want = side * Math.max(Math.abs(vn) * (see ? 1 : 0.5), rnd(0.25, 1.1));
  vx += p.nx * (want - vn); vz += p.nz * (want - vn);
  const sp = rnd(2, 9) * (0.4 + power) / (1 + 6 * Math.sqrt(area));
  newShard({ x: p.x1 + p.tx * s + p.nx * 0.012 * side, y: st.y + cv, z: p.z1 + p.tz * s + p.nz * 0.012 * side, vx, vy, vz, q: new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-p.tz, p.tx)),
    // it tips over along the wall, the top going out first, and turns a little about any other way
    ax: new THREE.Vector3(p.tx * side + rnd(-0.5, 0.5), rnd(-0.5, 0.5), p.tz * side + rnd(-0.5, 0.5)).normalize(), sp, wait: power > 0.3 ? rnd(0, 0.04) : r * 0.1 + Math.max(0, cv) * 0.12 + rnd(0, 0.16) * (1 + 2 * area),
    t: 0, k: 1, r: Math.sqrt(area), poly: poly.map(q => [q[0] - cu, q[1] - cv]), floor: null, wall: p, down: false, hit: 0 }, poly.map(q => [q[0] - cu, q[1] - cv]));
}
const floorAt = (x, y, z) => Math.max(groundH(x, z, y) + walkH(x, z), roofLift(x, z, y));
function rest(p, y) {   // it lies flat, not quite: on the grit under it
  p.down = true; moving--; p.y = y + rnd(0.003, 0.009); p.t = 0;
  p.q.setFromAxisAngle(UP, rnd(0, 6.28)).multiply(Q.setFromAxisAngle(RX, Math.PI / 2 + rnd(-0.07, 0.07)));
}
function smash(p) {   // a big piece hits the ground: three or four out of it, each a fan of its corners
  const P = p.poly, n = P.length, c = [rnd(-0.2, 0.2) * p.r, rnd(-0.2, 0.2) * p.r], cuts = n > 3 ? [0, 1, Math.ceil(n / 2), n - 1] : [0, 1, 2];
  for (let k = 0; k < cuts.length; k++) {
    const a = cuts[k], b = k + 1 < cuts.length ? cuts[k + 1] : n + cuts[0], part = [c]; for (let q = a; q <= b; q++) part.push(P[q % n]);
    let cu = 0, cv = 0; for (const q of part) { cu += q[0] / part.length; cv += q[1] / part.length; }
    const loc = part.map(q => [q[0] - cu, q[1] - cv]), ar = Math.abs(areaOf(loc)); if (ar < 1e-5) continue;
    AX.set(cu, cv, 0).applyQuaternion(p.q);
    newShard({ x: p.x + AX.x, y: p.y + 0.02, z: p.z + AX.z, vx: p.vx * 0.3 + rnd(-1.1, 1.1), vy: rnd(0.3, 1.3), vz: p.vz * 0.3 + rnd(-1.1, 1.1), q: p.q.clone(), ax: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), sp: rnd(4, 12), wait: 0,
      t: 0, k: 1, r: Math.sqrt(ar), poly: loc, floor: p.floor, wall: null, down: false, hit: 1 }, loc);
  }
}
function step(p, i, dt) {
  if (p.wait > 0) { p.wait -= dt; return; }
  p.vy -= 9.81 * dt; const k = Math.max(0, 1 - (0.35 + 0.05 * Math.hypot(p.vx, p.vy, p.vz)) * dt); p.vx *= k; p.vy *= k; p.vz *= k;
  p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.q.premultiply(Q.setFromAxisAngle(p.ax, p.sp * dt));
  const w = p.wall;
  if (w) {   // still in the depth of the wall: some come to rest on the sill
    const d = (p.x - w.x1) * w.nx + (p.z - w.z1) * w.nz - w.deep;
    if (d > 0.02 || d < -WALL_T - 0.02) p.wall = null;
    else if (w.sill != null && p.y < w.sill + 0.01) { rest(p, w.sill); return; }
  }
  if (p.floor == null || (p.y < p.floor + 0.2 && !p.sure)) { p.sure = p.floor != null; p.floor = floorAt(p.x, p.y, p.z); }
  if (p.y > p.floor + 0.006) return;
  p.y = p.floor + 0.006; const v = -p.vy;
  if (glassFn && v > 1.2 && p.hit < 2) glassFn('tink', [p.x, p.y, p.z], Math.min(1.4, v / 9 * (0.45 + 3.2 * p.r)));
  if (!p.hit && p.r > 0.075 && v > 2.2) { smash(p); if (slots[i] === p) { slots[i] = null; moving--; } return; }
  if (v > 1 && p.hit < 3) { p.hit++; p.vy = v * rnd(0.1, 0.24); p.vx = p.vx * 0.5 + rnd(-0.3, 0.3); p.vz = p.vz * 0.5 + rnd(-0.3, 0.3); p.sp *= 0.6; p.sure = false; } else rest(p, p.floor);
}
function tickGlass(dt) {
  dt = Math.min(dt, 0.05);
  if (jobs.length) { for (const j of jobs) j.t -= dt; for (let n = 0; n < 10 && jobs.length && jobs[0].t <= 0; n++) blastPane(jobs.shift()); }
  for (let i = late.length - 1; i >= 0; i--) { const l = late[i]; if (!l.st.id) { late.splice(i, 1); continue; } if ((l.t -= dt) > 0) continue; late.splice(i, 1); if (!bit(l.st, l.id)) { release(l.st, [l.id], [0, 0, 0], 0); show(l.st); } }
  if (moving > 0) for (let i = 0; i < MAX; i++) { const p = slots[i]; if (!p || p.down) continue; step(p, i, dt); put(i); }
  // the ones that lie: gone after a minute, shrinking for the last second; a part of the pool looked at each frame
  if (mesh.count) for (let n = 0; n < 60; n++) {
    sweep = (sweep + 1) % MAX; const p = slots[sweep]; if (!p || !p.down) continue;
    p.t += dt * MAX / 60; if (p.t < LIE - 1) continue;
    p.k = Math.max(0, LIE - p.t); if (p.t >= LIE) slots[sweep] = null; put(sweep);
  }
}
// how much broken glass lies underfoot at (x, z), the eyes at y: 0…1 (the steps crunch: mp.js)
function glassUnder(x, y, z) {
  if (!mesh.count) return 0; let n = 0;
  for (let i = 0; i < mesh.count; i++) { const p = slots[i]; if (p && p.down && Math.abs(p.x - x) < 0.5 && Math.abs(p.z - z) < 0.5 && p.y < y && p.y > y - 2.2) n += 0.12 + 2 * p.r; }
  return Math.min(1, n);
}
/* the glass of the cars (car-glass.js): a crumb of a tempered pane, r its size, thrown from (x, y, z); the noise and the dust
   of a pane struck there */
function crumb(x, y, z, vx, vy, vz, r) {
  const n = 4 + (Math.random() * 2 | 0), poly = Array.from({ length: n }, (_, k) => { const a = k / n * 6.283 + rnd(-0.3, 0.3), l = r * rnd(0.7, 1.1); return [Math.cos(a) * l, Math.sin(a) * l]; });
  newShard({ x, y, z, vx, vy, vz, q: new THREE.Quaternion().setFromAxisAngle(UP, rnd(0, 6.28)), ax: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), sp: rnd(4, 14), wait: 0, t: 0, k: 1, r, poly, floor: null, wall: null, down: false, hit: 1 }, poly);
}
const glassNoise = (kind, at, k) => { if (glassFn) glassFn(kind, at, k); };
const glassSpray = (at, dir, n) => spray(at, dir, { open: true }, n);
function clearGlass() {
  slots.fill(null); mesh.count = 0; turn = 0; moving = 0; late.length = 0; jobs.length = 0;
  for (const st of states) { st.id = 0; delete st.p.host.brk[st.p.i]; } states.clear(); mendPanes();
}
function glassSamples() {   // for the warm-up of the shaders (mp.js loadModels)
  const m = new THREE.InstancedMesh(geo, mat, 1); m.receiveShadow = true; m.setMatrixAt(0, M.makeScale(0, 0, 0)); return [m];
}

const glassState = () => ({ broken: states.size, down: [...states].filter(s => s.full).length, moving, lying: slots.filter(p => p && p.down).length, events: glassEvents });   // for checks: window.__city.glass

export { crumb, glassNoise, glassSpray, glassState, clearGlass, glassBlast, glassEvents, glassHit, glassSamples, glassThrough, glassUnder, onGlass, onSpray, passGlass, tickGlass };
