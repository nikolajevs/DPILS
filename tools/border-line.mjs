#!/usr/bin/env node
/* The line of the quarantine round the whole city and the place of every post on it → src/landmarks/border-line.mjs.
   No browser, some 20 s:   node tools/border-line.mjs [plan.json: the same for a drawing]

   The line runs 26–90 m inside the edge of the map. Where a road leaves the city it goes straight across it, as far as the
   post of that place needs (src/landmarks/border-posts.mjs span); between two posts it takes the cheapest way (dynamic
   programming on a grid of 4 × 2 m) round the houses, off the roads it does not have to cross, off the ponds, with as few
   bends as that takes. Houses may stay behind it, in the fog.

   A post is moved along its road, and turned over from right to left, until most of what it is made of has room: no
   house, no water, no other road, no pole of a street under it. What still has none is left out (drop).

   Which road gets which post: MANNED; the others are shut for good, each in another way (SHUTS, by turns), the tracks get
   a gate (rails), the paths only a board on the fence. Run it again after a change to the kinds of the posts, to MANNED or
   to the houses and streets near the edge, then node tools/border-test.mjs and tools/poles.cjs (trunks.js). */
import { readFileSync, writeFileSync } from 'node:fs';
import { LIGHT, OPEN, SHUTS, layout } from '../src/landmarks/border-posts.mjs';
import { ROAD_W } from '../src/world/road-widths.mjs';
import { loadWorld } from './city-world.mjs';

const ROOT = new URL('..', import.meta.url), world = loadWorld();
const glob = (f, k) => { const w = {}; new Function('window', readFileSync(new URL(f, ROOT), 'utf8'))(w); return w[k]; };
const C = glob('citydata.js', 'CITY'), POLES = glob('poles.js', 'POLES') || [], EDGE = 3500, K = 3450;
const ringOf = d => { let x = 0, z = 0; const o = []; for (let i = 0; i + 1 < d.length; i += 2) { x += d[i]; z += d[i + 1]; o.push([x / 10, z / 10]); } return o; };

/* the sides of the square: along: the axis the side runs on (0 x, 1 z), sign: which way out */
const SIDES = { E: [1, 1], S: [0, 1], W: [1, -1], N: [0, -1] };
const sdOf = (S, x, z) => { const [a, g] = SIDES[S]; return a ? [z, EDGE - g * x] : [x, EDGE - g * z]; };   // → [s along the side, d inside the edge]
const xzOf = (S, s, d) => { const [a, g] = SIDES[S]; return a ? [g * (EDGE - d), s] : [s, g * (EDGE - d)]; };

// ---- what is in the way
const near = (m, x, z, c = 20) => m.get(Math.floor(x / c) * 1e4 + Math.floor(z / c)) || [];
const file = (m, bb, v, pad, c = 20) => { for (let i = Math.floor((bb[0] - pad) / c); i <= Math.floor((bb[2] + pad) / c); i++) for (let j = Math.floor((bb[1] - pad) / c); j <= Math.floor((bb[3] + pad) / c); j++) { const k = i * 1e4 + j; let l = m.get(k); if (!l) m.set(k, l = []); l.push(v); } };
const bbOf = r => [Math.min(...r.map(p => p[0])), Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[0])), Math.max(...r.map(p => p[1]))];
const segD = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const HOUSE = new Map(), ROAD = new Map(), POLE = new Map(), rim = bb => Math.max(-bb[0], -bb[1], bb[2], bb[3]) > EDGE - 260;
for (const b of C.b) { const r = ringOf(b[7]); if (r.length > 2) { const bb = bbOf(r); if (rim(bb)) file(HOUSE, bb, r, 8); } }
const LINES = C.l.map(([cls, n, d]) => ({ cls, name: C.names[n] || '', p: ringOf(d) }));
for (const l of LINES) if (l.cls <= 9 && l.cls !== 5) for (let i = 1; i < l.p.length; i++) { const s = { l, a: l.p[i - 1], b: l.p[i], hw: l.cls <= 4 ? ROAD_W[l.cls] / 2 : l.cls === 6 ? 1 : l.cls === 7 ? 1.4 : 1.9 }, bb = bbOf([s.a, s.b]); if (rim(bb)) file(ROAD, bb, s, 14); }
for (let i = 0; i < POLES.length; i += 3) if (Math.max(Math.abs(POLES[i]), Math.abs(POLES[i + 1])) > EDGE - 260) file(POLE, [POLES[i], POLES[i + 1], POLES[i], POLES[i + 1]], [POLES[i], POLES[i + 1]], 4);
// the sheds of the yards and the houses as the city has them stand not all in C.b: those of the server's own model, but for what is of the quarantine
const stands = (x, z) => { const b = world.buildingAt(x, z); return !!b && !b.prop && !b.canopy; }, beside = (x, z) => stands(x, z) || stands(x + 0.9, z) || stands(x - 0.9, z) || stands(x, z + 0.9) || stands(x, z - 0.9);
const houseD = (x, z) => { let d = beside(x, z) ? 0.6 : 8; for (const r of near(HOUSE, x, z)) { let ins = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { d = Math.min(d, segD(x, z, r[j], r[i])); if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) ins = !ins; } if (ins) return -1; } return d; };
const wet = (x, z) => world.waterAt(x, z);

// ---- the roads that cross the edge, each as one long line outwards through the place
function wayOut(l, i, S) {   // from the segment i of l: 130 m inwards and 90 m outwards
  const grow = (p, q, left) => {   // on from q, coming from p
    const out = []; let a = p, b = q, cur = null, k = -1, dir = 0;
    const next = () => {
      if (cur && cur.p[k + dir]) { k += dir; return cur.p[k]; }
      const ux = b[0] - a[0], uz = b[1] - a[1], n = Math.hypot(ux, uz) || 1; let best = null, bc = 0.6;
      for (const s of near(ROAD, b[0], b[1])) for (const e of [0, 1]) { const m = s.l, t = e ? m.p.length - 1 : 0, o = m.p[t], w = m.p[e ? t - 1 : 1]; if (m === cur || m.cls !== l.cls || Math.hypot(o[0] - b[0], o[1] - b[1]) > 0.6) continue; const c = ((w[0] - o[0]) * ux + (w[1] - o[1]) * uz) / n / (Math.hypot(w[0] - o[0], w[1] - o[1]) || 1); if (c > bc) { bc = c; best = { m, k: e ? t - 1 : 1, dir: e ? -1 : 1 }; } }
      if (!best) return null; cur = best.m; k = best.k; dir = best.dir; return cur.p[k];
    };
    return { start(m, kk, d) { cur = m; k = kk; dir = d; return this; }, run() { while (left > 0) { const c = next(); if (!c) break; out.push(c); left -= Math.hypot(c[0] - b[0], c[1] - b[1]); a = b; b = c; } return out; } };
  };
  const a = l.p[i - 1], b = l.p[i], outA = sdOf(S, ...a)[1] < sdOf(S, ...b)[1], [q, p, kq, kp, dq] = outA ? [a, b, i - 1, i, -1] : [b, a, i, i - 1, 1];
  return [...grow(q, p, 130).start(l, kp, -dq).run().reverse(), p, q, ...grow(p, q, 90).start(l, kq, dq).run()];
}
const cross = [];
for (const [S, [a, g]] of Object.entries(SIDES)) for (const l of LINES) if (l.cls <= 8 && l.cls !== 5) for (let i = 1; i < l.p.length; i++) {
  const da = sdOf(S, ...l.p[i - 1]), db = sdOf(S, ...l.p[i]), D = EDGE - 3458; if ((da[1] < D) === (db[1] < D)) continue;
  const s = da[0] + (db[0] - da[0]) * (da[1] - D) / (da[1] - db[1]); if (Math.abs(s) < 3458) cross.push({ S, s, cls: l.cls, name: l.name, way: wayOut(l, i, S) });
}
const MANNED = [['E', -1095, 'main'], ['W', 852, 'army'], ['S', 729, 'army', [62, 90]], ['S', 751, 'small', [56, 90]], ['W', 249, 'cont'], ['E', 2579, 'cont'], ['S', -2750, 'med'], ['E', 1909, 'med'], ['S', -1172, 'police'], ['W', -309, 'police'], ['N', 2386, 'police'],
  ['N', -3038, 'police'], ['S', -3148, 'cont'], ['W', 3086, 'small'], ['S', -2867, 'small'], ['S', -664, 'small'], ['W', -1009, 'small'], ['W', -944, 'small'], ['N', 70, 'small'], ['E', 1216, 'small'], ['S', -957, 'small', [26, 44]]];
const LIVE = [['N', -3373], ['E', -337]];   // the tracks with trains

const sites = [], paths = []; cross.sort((a, b) => a.cls - b.cls || a.s - b.s);
for (const c of cross) {
  if (c.cls >= 6 && c.cls <= 7) { paths.push(c); continue; }
  if (c.cls === 8) { const t = sites.find(o => o.rail && o.S === c.S && Math.abs(o.s1 - c.s) < 30 | Math.abs(o.s0 - c.s) < 30); if (t) { t.s0 = Math.min(t.s0, c.s); t.s1 = Math.max(t.s1, c.s); t.ways.push(c.way); } else sites.push({ rail: true, S: c.S, s0: c.s, s1: c.s, ways: [c.way], live: LIVE.some(([S, s]) => S === c.S && Math.abs(s - c.s) < 12) }); continue; }
  const m = MANNED.find(([S, s]) => S === c.S && Math.abs(s - c.s) < 7);
  if (sites.some(o => !o.rail && o.S === c.S && Math.abs(o.s - c.s) < (c.cls === 4 ? 25 : 7))) continue;   // the other half of the same road, a lane beside it
  sites.push({ S: c.S, s: c.s, cls: c.cls, name: c.name, e: ROAD_W[c.cls] / 2, way: c.way, kind: m ? m[2] : null, range: m && m[3] || [30, 80] });
}
for (let i = sites.length - 1; i >= 0; i--) { const o = sites[i]; if (o.rail && !o.live && sites.some(q => q.S === o.S && ['cont', 'army', 'med', 'police'].includes(q.kind) && Math.abs(q.s - (o.s0 + o.s1) / 2) < 30)) sites.splice(i, 1); }   // a siding beside a big post: the fence runs over it
{ let n = 0; for (const o of sites.filter(o => !o.rail && !o.kind).sort((a, b) => a.S.localeCompare(b.S) || a.s - b.s)) o.kind = SHUTS[n++ * 3 % SHUTS.length]; }

// ---- the place of a post on its road
const along = (w, S, d) => {   // where the way comes to d metres from the edge → [point, direction out]
  for (let i = w.length - 1; i > 0; i--) { const a = sdOf(S, ...w[i - 1]), b = sdOf(S, ...w[i]); if ((a[1] >= d) !== (b[1] >= d)) { const t = (a[1] - d) / (a[1] - b[1]), p = [w[i - 1][0] + (w[i][0] - w[i - 1][0]) * t, w[i - 1][1] + (w[i][1] - w[i - 1][1]) * t]; return p; } } return null; };
const cumOf = w => { const c = [0]; for (let i = 1; i < w.length; i++) c.push(c[i - 1] + Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1])); return c; };
const at = (w, c, s) => { let i = 1; while (i < w.length - 1 && c[i] < s) i++; const t = (s - c[i - 1]) / (c[i] - c[i - 1] || 1); return [w[i - 1][0] + (w[i][0] - w[i - 1][0]) * t, w[i - 1][1] + (w[i][1] - w[i - 1][1]) * t]; };
const nearest = (w, c, p) => { let b = 1e9, s = 0; for (let i = 1; i < w.length; i++) { const dx = w[i][0] - w[i - 1][0], dz = w[i][1] - w[i - 1][1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((p[0] - w[i - 1][0]) * dx + (p[1] - w[i - 1][1]) * dz) / l)) : 0, d = Math.hypot(p[0] - w[i - 1][0] - dx * t, p[1] - w[i - 1][1] - dz * t); if (d < b) { b = d; s = c[i - 1] + Math.sqrt(l) * t; } } return [s, b]; };
const outOf = S => (SIDES[S][0] ? [SIDES[S][1], 0] : [0, SIDES[S][1]]);
const WEIGHT = { tower: 60, leg: 0, booth: 6, hut: 6, truck: 6, apc: 9, van: 7, tent: 4, cont: 8, board: 5, mast: 3, bus: 30, berm: 20, twall: 6, wreck: 8, gate: 25, rgate: 40, arch: 12, stack: 2, hog: 0.7, cone: 0.1, plast: 0.6, block: 1.5 };
function room(L, O, U, own) {   // the things of a layout that have no room, and how bad that is
  const V = [-U[1], U[0]], P = (u, v) => [O[0] + U[0] * u + V[0] * v, O[1] + U[1] * u + V[1] * v], drop = []; let cost = 0;
  const c = cumOf(own), [s0] = nearest(own, c, O), lat = u => { const [x, z] = at(own, c, s0 + u); return (x - O[0]) * V[0] + (z - O[1]) * V[1]; };
  for (const o of [...L.things.filter(o => o.k !== 'leg'), ...(L.tower ? [{ k: 'tower', u: L.tower.u, v: L.tower.v, a: L.tower.half + 0.4, b: L.tower.half + 0.4, turn: 0, no: -1 }] : [])]) {
    const cs = Math.cos(o.turn), sn = Math.sin(o.turn), open = OPEN.has(o.k); let bad = 0;
    for (let i = -Math.ceil(o.a); i <= Math.ceil(o.a) && !bad; i++) for (let j = -Math.ceil(o.b); j <= Math.ceil(o.b) && !bad; j++) {
      const p = Math.max(-o.a, Math.min(o.a, i)), q = Math.max(-o.b, Math.min(o.b, j)); if (open && Math.abs(Math.abs(q) - o.b) > 1 && o.k === 'arch') continue;
      const u = o.u + p * cs - q * sn, v = o.v + p * sn + q * cs, [x, z] = P(u, v);
      if (houseD(x, z) < 0.7 || wet(x, z)) bad = 1;
      for (const s of near(ROAD, x, z)) if (!L.rail && s.l.cls <= 8 && s.l.cls !== 6 && s.l.cls !== 7 && !own.includes(s.a) && !own.includes(s.b) && segD(x, z, s.a, s.b) < s.hw + 0.3) bad = 1;
      if (!open && near(POLE, x, z).some(([a, b]) => Math.hypot(a - x, b - z) < 0.75)) bad = 1;
    }
    if (!bad && !L.rail && Math.abs(o.u) > 3) { const w = lat(o.u), reach = Math.abs(o.v - w) - (Math.abs(sn) > 0.5 ? o.a : o.b); if (o.v === 0 ? Math.abs(w) > 0.4 : Math.abs(o.v) < L.e + 4 && reach < L.e / 2 + 1.36 && L.boom) bad = 1; }   // a bend of the road runs into it
    if (bad) { cost += WEIGHT[o.k] ?? 2; if (o.no >= 0) drop.push(o.no); else cost += 60; }
  }
  for (let v = -L.span; v <= L.span; v += 1) { const [x, z] = P(0, v); if (houseD(x, z) < 1.2) cost += 40; if (wet(x, z)) cost += 15; if (Math.max(Math.abs(x), Math.abs(z)) > EDGE - 8) cost += 20; }
  return { cost, drop };
}
for (const o of sites) {
  if (o.rail) {   // across all its tracks at once
    const n = outOf(o.S); let best = null;
    for (let d = 34; d <= 76; d += 3) {
      const mid = o.ways[Math.floor(o.ways.length / 2)], p = along(mid, o.S, d), q = along(mid, o.S, d - 14) || p, r = along(mid, o.S, d + 14); if (!p || !r) continue;
      let U = [q[0] - r[0], q[1] - r[1]]; const l = Math.hypot(...U); U = U.map(v => v / l); const V = [-U[1], U[0]]; let lo = 0, hi = 0;
      for (const w of o.ways) for (let i = 1; i < w.length; i++) { const f = c => (c[0] - p[0]) * U[0] + (c[1] - p[1]) * U[1], a = f(w[i - 1]), b = f(w[i]); if ((a < 0) !== (b < 0)) { const t = a / (a - b), v = (w[i - 1][0] + (w[i][0] - w[i - 1][0]) * t - p[0]) * V[0] + (w[i - 1][1] + (w[i][1] - w[i - 1][1]) * t - p[1]) * V[1]; if (Math.abs(v) < 45) { lo = Math.min(lo, v); hi = Math.max(hi, v); } } }
      const m = (lo + hi) / 2, O = [p[0] + V[0] * m, p[1] + V[1] * m], e = (hi - lo) / 2 + 2.6;
      for (const flip of [false, true]) { const kind = o.live ? 'live' : 'rail', L = { ...layout(kind, e, flip), rail: true }, R = room(L, O, U, mid), cost = R.cost + Math.abs(d - 46) * 0.12 + (hi - lo) * 0.3; if (!best || cost < best.cost) best = { cost, O, U, e: +e.toFixed(2), flip, drop: R.drop, kind, span: L.span, d }; }
    }
    Object.assign(o, best); continue;
  }
  if (o.kind === 'main') { const O = [3460, -1095.6], U = [0.90638, -0.42245], L = layout('main', o.e), R = room(L, O, U, o.way); Object.assign(o, { O, U, flip: false, drop: [], span: L.span, cost: R.cost, d: 40 }); continue; }
  const n = outOf(o.S), c = cumOf(o.way); let best = null;
  for (let d = o.range[0]; d <= o.range[1]; d += 2) {
    const p = along(o.way, o.S, d); if (!p) continue; const [s] = nearest(o.way, c, p), a = at(o.way, c, Math.max(0, s - 9)), b = at(o.way, c, Math.min(c.at(-1), s + 9)); let U = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...U) || 1; U = U.map(v => v / l);
    // a road almost along the edge: the post turns towards the edge, the line has to stay the graph of a function
    { const k = U[0] * n[0] + U[1] * n[1], w = [U[0] - n[0] * k, U[1] - n[1] * k], lw = Math.hypot(...w) || 1, m = 0.42; if (k < m) U = [n[0] * m + w[0] / lw * Math.sqrt(1 - m * m), n[1] * m + w[1] / lw * Math.sqrt(1 - m * m)]; }
    for (const flip of [false, true]) { const L = layout(o.kind, o.e, flip), R = room(L, p, U, o.way), cost = R.cost + Math.abs(d - 46) * 0.12; if (!best || cost < best.cost) best = { cost, O: p, U, flip, drop: R.drop, span: L.span, d }; }
  }
  Object.assign(o, best);
}

// ---- the line of a side: straight across its posts, the cheapest way between them
const DS = 4, DD = 2, D0 = 26, D1 = 112, ND = (D1 - D0) / DD + 1;
function run(S, [s0, d0], [s1, d1]) {   // → points [s, d] from one to the other
  const n = Math.max(1, Math.round((s1 - s0) / DS)), h = (s1 - s0) / n, cost = new Float64Array((n + 1) * ND).fill(Infinity), from = new Int16Array((n + 1) * ND), dOf = j => D0 + j * DD;
  const cell = new Float64Array((n + 1) * ND);
  for (let i = 0; i <= n; i++) { let out = 0; for (let j = 0; j < ND; j++) {
    const d = dOf(j), [x, z] = xzOf(S, s0 + h * i, d), hd = houseD(x, z); let c = 0.0006 * (d - 44) ** 2; if (hd < 1.3) c += 400; else if (hd < 4) c += (4 - hd) * 1.5; if (hd < 0) out++;
    if (wet(x, z)) c += 1.2; for (const r of near(ROAD, x, z)) { const q = segD(x, z, r.a, r.b); if (r.l.cls <= 4 ? q < r.hw + 1.6 : r.l.cls === 8 && q < 3) { c += r.l.cls <= 4 ? 60 : 6; break; } }
    cell[i * ND + j] = c + out * 0.8; } }
  const lim = d => Math.max(0, Math.min(ND - 1, (d - D0) / DD)), j0 = lim(d0), j1 = lim(d1), J = 7, J0 = 1;
  for (let j = 0; j < ND; j++) { const k = Math.abs(j - j0); if (k <= J0) { cost[j] = k * k * 0.5; from[j] = -1; } }
  for (let i = 1; i <= n; i++) for (let j = 0; j < ND; j++) for (let q = Math.max(0, j - J); q <= Math.min(ND - 1, j + J); q++) {
    const c = cost[(i - 1) * ND + q]; if (c + cell[i * ND + j] + 0.22 * (j - q) ** 2 >= cost[i * ND + j]) continue; let e = 0; const a = xzOf(S, s0 + h * (i - 1), dOf(q)), b = xzOf(S, s0 + h * i, dOf(j)); for (let w = 1, m = Math.max(2, Math.abs(j - q) + 1); w < m && !e; w++) if (houseD(a[0] + (b[0] - a[0]) * w / m, a[1] + (b[1] - a[1]) * w / m) < 1.3) e = 400;
    const t = c + cell[i * ND + j] + e + 0.22 * (j - q) ** 2; if (t < cost[i * ND + j]) { cost[i * ND + j] = t; from[i * ND + j] = q; } }
  let b = Infinity, j = 0; for (let q = 0; q < ND; q++) { const k = Math.abs(q - j1); if (k <= J0 && cost[n * ND + q] + k * k * 0.5 < b) { b = cost[n * ND + q] + k * k * 0.5; j = q; } }
  const out = []; for (let i = n; i > 0; i--) { out.push([s0 + h * i, dOf(j)]); j = from[i * ND + j]; } out.push([s0, dOf(j)]); out.reverse(); out[0] = [s0, d0]; out[n] = [s1, d1];
  // fewer points: a straight piece where it stays clear of the houses
  const free = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.ceil(L); for (let i = 0; i <= m; i++) if (houseD(...xzOf(S, p[0] + (q[0] - p[0]) * i / m, p[1] + (q[1] - p[1]) * i / m)) < 1) return false; return true; };
  const keep = [0], split = (a, b) => { let w = 0, k = -1; for (let i = a + 1; i < b; i++) { const p = out[a], q = out[b], e = Math.abs((q[0] - p[0]) * (out[i][1] - p[1]) - (q[1] - p[1]) * (out[i][0] - p[0])) / Math.hypot(q[0] - p[0], q[1] - p[1]); if (e > w) { w = e; k = i; } } if (k > 0 && (w > 1.6 || !free(out[a], out[b]) && w > 0.05)) { split(a, k); split(k, b); } else keep.push(b); };
  split(0, n); return keep.map(i => out[i]);
}
const LINE = {}, report = [];
for (const S of 'ESWN') {
  const L = sites.filter(o => o.S === S && o.O).map(o => { const V = [-o.U[1], o.U[0]], f = v => sdOf(S, o.O[0] + V[0] * v, o.O[1] + V[1] * v), sg = f(1)[0] > f(-1)[0] ? 1 : -1; return { o, f, sg, a: -o.span, b: o.span, m: f(0)[0], k: Math.abs(f(1)[0] - f(0)[0]) }; }).sort((p, q) => p.m - q.m);
  for (let i = 1; i < L.length; i++) { const p = L[i - 1], q = L[i], gap = q.m - p.m, need = (p.b + 1) * p.k + (q.span ?? -q.a + 1) * q.k; if (need > gap - 3) { const f = Math.max(0.35, (gap - 3) / need); p.b *= f; q.a *= f; report.push(`${S} ${p.m | 0}/${q.m | 0}: close together, spans × ${f.toFixed(2)}`); } }
  let cur = [-K, EDGE - K]; const pts = [cur];
  for (const p of L) { const a = p.f(p.sg * p.a), b = p.f(p.sg * p.b); pts.push(...run(S, cur, a).slice(1), p.f(0), b); cur = b; }
  pts.push(...run(S, cur, [K, EDGE - K]).slice(1)); for (let i = 1; i < pts.length; i++) if (pts[i][0] <= pts[i - 1][0]) report.push(`${S}: the line goes back at ${pts[i]}`);
  LINE[S] = pts.map(([s, d]) => [+s.toFixed(2), +(SIDES[S][1] * (EDGE - d)).toFixed(2)]);
}
// ---- the boards of the paths: where each crosses the line
const lineAt = (S, s) => { const L = LINE[S]; for (let i = 1; i < L.length; i++) if (s <= L[i][0]) return L[i - 1][1] + (L[i][1] - L[i - 1][1]) * Math.max(0, (s - L[i - 1][0]) / (L[i][0] - L[i - 1][0])); return L.at(-1)[1]; };
const PATHS = []; for (const c of paths) for (let i = 1; i < c.way.length; i++) { const f = p => { const [s] = sdOf(c.S, ...p); return SIDES[c.S][1] * ((SIDES[c.S][0] ? p[0] : p[1]) - lineAt(c.S, s)); }, a = f(c.way[i - 1]), b = f(c.way[i]); if ((a < 0) !== (b < 0)) { const t = a / (a - b), p = [c.way[i - 1][0] + (c.way[i][0] - c.way[i - 1][0]) * t, c.way[i - 1][1] + (c.way[i][1] - c.way[i - 1][1]) * t]; if (Math.abs(sdOf(c.S, ...p)[0]) < K && !PATHS.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 12) && !sites.some(o => o.O && Math.hypot(o.O[0] - p[0], o.O[1] - p[1]) < o.span + 3)) PATHS.push(p.map(v => +v.toFixed(1))); break; } }
// ---- the level of the land under the line, for the fog: every 250 m, the mean of 100 m
const LAND = {}; for (const S of 'EWNS') LAND[S] = Array.from({ length: 29 }, (_, i) => { const s = Math.max(-K, Math.min(K, -3500 + 250 * i)); let g = 0; for (let k = -5; k <= 5; k++) { const q = Math.max(-K, Math.min(K, s + 10 * k)); g += world.ground(...xzOf(S, q, 40)) / 11; } return +g.toFixed(1); });

/* ---- how much nearer to the city than usual (44 m inside the edge) the line lies there, for the fog: where a post could not
   stand farther out the fog comes to meet it. Every 250 m, a part of the most within 125 m */
const BACK = {}; for (const S of 'EWNS') BACK[S] = Array.from({ length: 29 }, (_, i) => { let m = 0; for (let k = -12; k <= 12; k++) { const s = Math.max(-K, Math.min(K, -3500 + 250 * i + 10 * k)); if (Math.abs(s) < K - 60) m = Math.max(m, EDGE - Math.abs(lineAt(S, s)) - 44); } return +(0.7 * m).toFixed(1); });
// ---- where the line lies on water: [from, to] along the side, no fence but a boom of floats
const WET = {}; for (const S of 'EWNS') { const L = LINE[S], out = []; let a = null; for (let s = L[0][0]; ; s += 2) { const end = s >= L.at(-1)[0], v = lineAt(S, s), on = !end && (SIDES[S][0] ? wet(v, s) : wet(s, v)); if (on && a === null) a = s; if (!on && a !== null) { if (s - a > 12) out.push([Math.round(a), Math.round(s)]); a = null; } if (end) break; } WET[S] = out; }

const SITES = sites.filter(o => o.O).sort((a, b) => a.S.localeCompare(b.S) || a.O[SIDES[a.S][0]] - b.O[SIDES[b.S][0]]).map(o => [o.kind, +o.O[0].toFixed(2), +o.O[1].toFixed(2), +o.U[0].toFixed(5), +o.U[1].toFixed(5), o.e, o.flip ? 1 : 0, o.drop, o.name || '']);
const rows = l => l.map(r => '  ' + JSON.stringify(r)).join(',\n');
writeFileSync(new URL('src/landmarks/border-line.mjs', ROOT), `/* Made by tools/border-line.mjs, not by hand.
   LINE: the line of the quarantine along each side of the map: E and W [z, x], N and S [x, z]. SITES: the posts [kind, x, z, the
   way out of the city x, z, half the road, turned over, the things left out, the street]. PATHS: where a path meets the
   fence. LAND: the level of the land along each side, every 250 m from −3500. BACK: how
   much nearer to the city the line lies there, for the fog. WET: where the line lies on water, from and to
   along the side */
const LINE = {
${[...'ESWN'].map(S => `  ${S}: ${JSON.stringify(LINE[S])}`).join(',\n')}
};
const SITES = [
${rows(SITES)}
];
const PATHS = ${JSON.stringify(PATHS)};
const LAND = ${JSON.stringify(LAND).replace(/"/g, '')};
const BACK = ${JSON.stringify(BACK).replace(/"/g, '')};
const WET = ${JSON.stringify(WET).replace(/"/g, '')};

export { BACK, LAND, LINE, PATHS, SITES, WET };
`);
for (const o of sites) console.log(`${o.S} ${String(Math.round(o.s ?? (o.s0 + o.s1) / 2)).padStart(5)} ${(o.kind || '—').padEnd(7)} e ${o.e} d ${o.d} cost ${o.cost?.toFixed(1)} ${o.flip ? 'flip ' : ''}drop [${o.drop}] ${o.name || ''}`);
console.log(report.join('\n')); console.log(`${SITES.length} posts, ${PATHS.length} paths, ${Object.values(LINE).reduce((n, l) => n + l.length, 0)} points`);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ LINE, SITES, PATHS }));
