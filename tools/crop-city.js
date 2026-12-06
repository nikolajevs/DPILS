#!/usr/bin/env node
/* Cuts the city down to a square round the origin of citydata.js: 2 × EDGE metres a side (7 × 7 km by default; it was cut to 10 × 10 km first, then to 7 × 7).
   The data are cut as they are, without downloading anything again (OpenStreetMap, the cadastre and the feeds have
   moved on since they were built, and the tools that built them clip at the old edge):

   - citydata.js: the buildings wholly inside the square (lidar.js keeps the measurements of those, re-keyed); the
     land use and the water cut at the square widened by 150 m, the streets, rails, rivers and walls too (as
     tools/process.js cut them at the old edge); the trees and the named places inside; hx = hy = EDGE.
   - lidar-trees.js: the trees inside.
   - transit.js and intercity.js: every trip as far as it runs inside. Where a run crosses the edge it gets a stop there
     with no name, its time interpolated by the distance along the shape between the stops on either side, so the bus
     or the tram drives in from the edge and out to it (as tools/intercity.js did at the old edge); the trips that
     never stop inside go. Stops nobody serves any more are dropped.
   - trains.js: the two lines out of the station end at the edge.
   - parking.js, parks.js, yards.js, schools.js: what lies wholly outside goes (with what hangs on it: the aisles,
     spaces and gates of a car park, the paths and points of a park).
   - terrain.js: the nodes of its grid that cover the square.

   Usage: node tools/crop-city.js [EDGE]          (in the root of the repository; rewrites the files in place) */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), E = +(process.argv[2] || 3500), M = 150;
const inSq = (x, z, e = E) => Math.abs(x) < e && Math.abs(z) < e;

// a data file: the comment before it, the object, what follows (written back the same way)
function load(file, name) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8'), at = src.indexOf('window.' + name);
  const j0 = src.indexOf('{', at), j1 = src.lastIndexOf('}');
  return { file, pre: src.slice(0, j0), obj: JSON.parse(src.slice(j0, j1 + 1)), post: src.slice(j1 + 1) };
}
const save = f => fs.writeFileSync(path.join(ROOT, f.file), f.pre + JSON.stringify(f.obj) + f.post);
// rings and lines of citydata.js and the feeds: decimetres, the first point absolute, then the steps
const dec = a => { const o = []; let x = 0, z = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push([x / 10, z / 10]); } return o; };
const enc = pts => { const o = []; let lx = 0, lz = 0; for (const [x, z] of pts) { const X = Math.round(x * 10), Z = Math.round(z * 10); o.push(X - lx, Z - lz); lx = X; lz = Z; } return o; };
const area = r => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; };
// a ring cut to the square of half side e (Sutherland–Hodgman, one side after the other)
function clipRing(r, e) {
  let o = r;
  for (const [ax, sg] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
    const ins = p => sg * p[ax] <= e, cut = (p, q) => { const t = (sg * e - p[ax]) / (q[ax] - p[ax]); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
    const n = o, res = []; if (!n.length) return res;
    for (let i = 0; i < n.length; i++) { const p = n[i], q = n[(i + 1) % n.length]; if (ins(p)) { res.push(p); if (!ins(q)) res.push(cut(p, q)); } else if (ins(q)) res.push(cut(p, q)); }
    o = res;
  }
  // the points on the edge rounded to the decimetre, repeats dropped
  const out = []; for (const p of o) { const q = [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10], l = out[out.length - 1]; if (!l || l[0] !== q[0] || l[1] !== q[1]) out.push(q); }
  if (out.length > 1 && out[0][0] === out[out.length - 1][0] && out[0][1] === out[out.length - 1][1]) out.pop();
  return out;
}
// a polyline cut to the square: the pieces inside, each ending on the edge where it leaves (Liang–Barsky)
function clipLine(p, e) {
  const pieces = []; let cur = [];
  const seg = (a, b) => { let t0 = 0, t1 = 1; const d = [b[0] - a[0], b[1] - a[1]];
    for (const [pp, q] of [[-d[0], a[0] + e], [d[0], e - a[0]], [-d[1], a[1] + e], [d[1], e - a[1]]]) { if (pp === 0) { if (q < 0) return null; continue; } const r = q / pp; if (pp < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; } }
    return [t0, t1]; };
  const at = (a, b, t) => [Math.round((a[0] + (b[0] - a[0]) * t) * 10) / 10, Math.round((a[1] + (b[1] - a[1]) * t) * 10) / 10];
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i], b = p[i + 1], c = seg(a, b);
    if (!c) { if (cur.length > 1) pieces.push(cur); cur = []; continue; }
    const s = c[0] > 0 ? at(a, b, c[0]) : a, t = c[1] < 1 ? at(a, b, c[1]) : b;
    if (!cur.length || c[0] > 0) { if (cur.length > 1) pieces.push(cur); cur = [s]; }
    cur.push(t); if (c[1] < 1) { pieces.push(cur); cur = []; }
  }
  if (cur.length > 1) pieces.push(cur);
  return pieces.filter(q => { let L = 0; for (let i = 1; i < q.length; i++) L += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); return L > 0.5; });
}
const log = (...a) => console.log(...a);

// ---- citydata.js and lidar.js
const city = load('citydata.js', 'CITY'), C = city.obj, lid = load('lidar.js', 'LIDAR');
// it only cuts: a wider square would mark the city larger than the data it holds
if (!(E > 0) || E > C.hx || E > C.hy) { console.error(`the city is already ${C.hx} × ${C.hy} from the origin: give a half side of at most ${Math.min(C.hx, C.hy)} m`); process.exit(1); }
{
  const keep = []; C.b.forEach((rec, id) => { if (dec(rec[7]).every(([x, z]) => inSq(x, z))) keep.push(id); });
  const L = lid.obj, D = Buffer.from(L.d, 'base64'), lidOk = L.n === C.b.length;
  if (!lidOk) console.warn('lidar.js was not built for this citydata.js: left as it is');
  const nb = C.b.length; C.b = keep.map(id => C.b[id]);
  if (lidOk) {
    const d = Buffer.alloc(keep.length * 5); keep.forEach((id, k) => D.copy(d, k * 5, id * 5, id * 5 + 5));
    let key = 0; for (let id = 0; id < C.b.length; id++) { const r = C.b[id][7]; key = (key + r[0] * 7 + r[1] * 13 + id) % 1000000007; }
    L.n = C.b.length; L.key = key; L.d = d.toString('base64');
  }
  log(`buildings ${nb} → ${C.b.length}`);
  const na = C.a.length, A = [];
  for (const rec of C.a) {
    const rings = rec.slice(1).map(dec), all = rings[0].every(([x, z]) => inSq(x, z, E + M));
    if (all && rings.every(r => r.every(([x, z]) => inSq(x, z, E + M)))) { A.push(rec); continue; }
    const o = clipRing(rings[0], E + M); if (o.length < 3 || Math.abs(area(o)) < 6) continue;
    const out = [rec[0], enc(o)]; for (const h of rings.slice(1)) { const c = clipRing(h, E + M); if (c.length >= 3 && Math.abs(area(c)) > 20) out.push(enc(c)); }
    A.push(out);
  }
  C.a = A; log(`areas ${na} → ${C.a.length}`);
  const nl = C.l.length, Ls = [];
  for (const rec of C.l) { const p = dec(rec[2]); if (p.every(([x, z]) => inSq(x, z, E + M))) { Ls.push(rec); continue; } for (const q of clipLine(p, E + M)) Ls.push([rec[0], rec[1], enc(q), ...rec.slice(3)]); }
  C.l = Ls; log(`lines ${nl} → ${C.l.length}`);
  const nt = C.t.length / 2, T = []; for (let i = 0; i + 1 < C.t.length; i += 2) if (inSq(C.t[i] / 10, C.t[i + 1] / 10)) T.push(C.t[i], C.t[i + 1]);
  C.t = T; log(`trees ${nt} → ${T.length / 2}`);
  const np = C.p.length; C.p = C.p.filter(p => inSq(p[1], p[2])); log(`places ${np} → ${C.p.length}`);
  C.hx = E; C.hy = E;
  save(city); if (lidOk) save(lid);
}

// ---- lidar-trees.js: 6 bytes a tree, x and z in fifths of a metre from −6600
{
  const f = load('lidar-trees.js', 'LIDAR_TREES'), b = Buffer.from(f.obj.d, 'base64'), o = [];
  for (let k = 0; k + 5 < b.length; k += 6) { const x = (b[k] | b[k + 1] << 8) / 5 - 6600, z = (b[k + 2] | b[k + 3] << 8) / 5 - 6600; if (inSq(x, z)) o.push(b.subarray(k, k + 6)); }
  log(`lidar trees ${f.obj.n} → ${o.length}`); f.obj.n = o.length; f.obj.d = Buffer.concat(o).toString('base64'); save(f);
}

// ---- the feeds of the trams and buses (transit.js, intercity.js): patterns [route, shape, head, stops, along (dm), arr, dep]
function cropFeed(file, name) {
  const f = load(file, name), F = f.obj, shapes = F.shapes.map(s => { const p = dec(s), cum = [0]; for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { p, cum }; });
  const pointAt = (sh, a) => { const { p, cum } = sh; if (a <= 0) return p[0]; let i = 1; while (i < p.length - 1 && cum[i] < a) i++; const t = Math.min(1, (a - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1)); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; };
  const edgeBetween = (sh, a, b) => { const inA = inSq(...pointAt(sh, a)); for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (inSq(...pointAt(sh, m)) === inA) a = m; else b = m; } return (a + b) / 2; };
  const cut = (sh, a0, a1) => { const o = [pointAt(sh, a0)]; for (let i = 0; i < sh.p.length; i++) if (sh.cum[i] > a0 && sh.cum[i] < a1) o.push(sh.p[i]); o.push(pointAt(sh, a1)); return o; };
  const stops = F.stops.slice(), stopKey = new Map(stops.map((s, i) => [s[0] + '@' + s[1] + ',' + s[2], i]));
  const edgeStop = (x, z) => { const s = ['', Math.round(x * 10), Math.round(z * 10)], key = '@' + s[1] + ',' + s[2]; if (!stopKey.has(key)) { stopKey.set(key, stops.length); stops.push(s); } return stopKey.get(key); };
  const newShapes = [], shapeIdx = new Map(), shapeOf = (si, pts, k) => { if (!shapeIdx.has(k)) { shapeIdx.set(k, newShapes.length); newShapes.push(pts); } return shapeIdx.get(k); };
  const patIdx = new Array(F.patterns.length).fill(-1), shift = new Array(F.patterns.length).fill(0), pats = []; let cutN = 0;
  F.patterns.forEach((pat, pi) => {
    const [ri, si, hi, st, al, arr, dep] = pat, sh = shapes[si], on = st.map(s => inSq(stops[s][1] / 10, stops[s][2] / 10));
    if (on.every(Boolean) && sh.p.every(([x, z]) => inSq(x, z))) { patIdx[pi] = pats.length; pats.push([ri, shapeOf(si, sh.p, 's' + si), hi, st, al, arr, dep]); return; }
    const i0 = on.indexOf(true), i1 = on.lastIndexOf(true); if (i0 < 0) return;
    const A = al.map(v => v / 10), P = [];   // [stop, along, arr, dep]
    if (i0 > 0) { const e = edgeBetween(sh, A[i0 - 1], A[i0]), t = (e - A[i0 - 1]) / ((A[i0] - A[i0 - 1]) || 1), tt = Math.round(dep[i0 - 1] + (arr[i0] - dep[i0 - 1]) * t); P.push([edgeStop(...pointAt(sh, e)), e, tt, tt]); }
    for (let i = i0; i <= i1; i++) if (on[i]) P.push([st[i], A[i], arr[i], dep[i]]);
    if (i1 < st.length - 1) { const e = edgeBetween(sh, A[i1], A[i1 + 1]), t = (e - A[i1]) / ((A[i1 + 1] - A[i1]) || 1), tt = Math.round(dep[i1] + (arr[i1 + 1] - dep[i1]) * t); P.push([edgeStop(...pointAt(sh, e)), e, tt, tt]); }
    const a0 = P[0][1], a1 = P[P.length - 1][1]; if (P.length < 2 || a1 - a0 < 20) return;
    const off = P[0][3], s2 = shapeOf(si, cut(sh, a0, a1), si + ':' + a0.toFixed(1) + ':' + a1.toFixed(1));
    patIdx[pi] = pats.length; shift[pi] = off; cutN++;
    pats.push([ri, s2, hi, P.map(p => p[0]), P.map(p => Math.round((p[1] - a0) * 10)), P.map(p => p[2] - off), P.map(p => p[3] - off)]);
  });
  const trips = []; for (const t of F.trips) if (patIdx[t[0]] >= 0) trips.push([patIdx[t[0]], t[1] + shift[t[0]], t[2]]);
  trips.sort((a, b) => a[1] - b[1]);
  // only the stops still served, in their old order
  const used = new Set(); for (const p of pats) for (const s of p[3]) used.add(s);
  const remap = new Map(), S = []; stops.forEach((s, i) => { if (used.has(i)) { remap.set(i, S.length); S.push(s); } });
  for (const p of pats) p[3] = p[3].map(s => remap.get(s));
  log(`${file}: patterns ${F.patterns.length} → ${pats.length} (${cutN} cut at the edge), trips ${F.trips.length} → ${trips.length}, stops ${F.stops.length} → ${S.length} (${S.filter(s => !s[0]).length} at the edge), shapes ${F.shapes.length} → ${newShapes.length}`);
  F.stops = S; F.shapes = newShapes.map(enc); F.patterns = pats; F.trips = trips; save(f);
}
cropFeed('transit.js', 'TRANSIT'); cropFeed('intercity.js', 'INTERCITY');

// ---- trains.js: the legs (from the station outwards) end where they leave the square
{
  const f = load('trains.js', 'TRAINS'), T = f.obj;
  T.legs = T.legs.map((l, k) => { const p = dec(l), pc = clipLine(p, E), q = pc.length ? pc[0] : p.slice(0, 2); log(`train leg ${k}: ${p.length} → ${q.length} points`); return enc(q); });
  save(f);
}

// ---- the smaller files: what lies wholly outside goes, with what hangs on it
const outside = r => { for (let i = 0; i + 1 < r.length; i += 2) if (inSq(r[i], r[i + 1])) return false; return true; };
const ringOf = rec => rec.find(v => Array.isArray(v) && v.length >= 4 && typeof v[0] === 'number' && !Array.isArray(v[0])) || (rec.find(v => Array.isArray(v) && Array.isArray(v[0])) || [])[0];
function dropIdx(list, gone) { const map = new Map(); let n = 0; list.forEach((_, i) => { if (!gone.has(i)) map.set(i, n++); }); return map; }
{
  const f = load('parking.js', 'PARKING'), P = f.obj, gone = new Set();
  P.lots.forEach((L, i) => { if (outside(L[7])) gone.add(i); });
  const map = dropIdx(P.lots, gone), n0 = [P.lots.length, P.aisles.length, P.spaces.length, P.gates.length];
  P.lots = P.lots.filter((_, i) => !gone.has(i));
  for (const k of ['aisles', 'spaces', 'gates']) P[k] = P[k].filter(r => map.has(r[0])).map(r => [map.get(r[0]), ...r.slice(1)]);
  log(`parking: lots ${n0[0]} → ${P.lots.length}, aisles ${n0[1]} → ${P.aisles.length}, spaces ${n0[2]} → ${P.spaces.length}, gates ${n0[3]} → ${P.gates.length}`); save(f);
}
{
  const f = load('parks.js', 'PARKS'), P = f.obj, gone = new Set();
  P.parks.forEach((p, i) => { if (outside(p[2])) gone.add(i); });
  const map = dropIdx(P.parks, gone), n0 = P.parks.length; P.parks = P.parks.filter((_, i) => !gone.has(i));
  // records whose first field is the park they belong to
  for (const k of ['paths', 'pitches', 'tracks', 'areas', 'beds', 'wet', 'rows', 'points']) {
    const m = P[k].length;
    P[k] = P[k].filter(r => map.has(r[0]) && !(ringOf(r) && outside(ringOf(r))) && !(k === 'points' && !inSq(r[2], r[3]))).map(r => [map.get(r[0]), ...r.slice(1)]);
    if (P[k].length !== m) log(`parks.${k} ${m} → ${P[k].length}`);
  }
  const m = P.fences.length; P.fences = P.fences.filter(r => !outside(r[2])); if (m !== P.fences.length) log(`parks.fences ${m} → ${P.fences.length}`);
  log(`parks ${n0} → ${P.parks.length}`); save(f);
}
for (const [file, name] of [['yards.js', 'YARDS'], ['schools.js', 'SCHOOLS']]) {
  const f = load(file, name), D = f.obj; let gone = 0;
  for (const k in D) { if (!Array.isArray(D[k])) continue; const m = D[k].length;
    D[k] = D[k].filter(r => { const g = Array.isArray(r) && typeof r[0] === 'number' && r.length >= 4 && !r.some(Array.isArray) ? r : Array.isArray(r) ? ringOf(r) : null; if (g && g.length >= 4) return !outside(g); const p = Array.isArray(r) ? r.filter(v => typeof v === 'number') : []; return p.length < 3 || inSq(p[p.length - 2], p[p.length - 1]); });
    gone += m - D[k].length; }
  if (gone) { console.warn(`${file}: ${gone} records outside — check that nothing indexed them`); save(f); } else log(`${file}: all inside`);
}

// ---- terrain.js: the nodes of its grid over the square (the text of src/world/terrain-code.mjs)
{
  const src = fs.readFileSync(path.join(ROOT, 'terrain.js'), 'utf8'), m = src.match(/window\.TERRAIN = (\{.*?\});/), H = JSON.parse(m[1]), hs = src.match(/window\.TERRAIN\.h = '([^']*)'/);
  if (hs) {
    const { encodeHeights, terrainHeights } = require('../src/world/terrain-code.mjs');
    const q = terrainHeights({ ...H, h: hs[1] }), s = H.step, i0 = Math.max(0, Math.floor((-E - H.x0) / s)), j0 = Math.max(0, Math.floor((-E - H.z0) / s));
    const i1 = Math.min(H.nx - 1, Math.ceil((E - H.x0) / s)), j1 = Math.min(H.nz - 1, Math.ceil((E - H.z0) / s)), nx = i1 - i0 + 1, nz = j1 - j0 + 1, o = new Int16Array(nx * nz);
    for (let j = 0; j < nz; j++) o.set(q.subarray((j0 + j) * H.nx + i0, (j0 + j) * H.nx + i1 + 1), j * nx);
    const H2 = { ...H, x0: H.x0 + i0 * s, z0: H.z0 + j0 * s, nx, nz, enc: 'med' };
    log(`terrain ${H.nx} × ${H.nz} → ${nx} × ${nz} (x ${H2.x0}…${H2.x0 + (nx - 1) * s}, z ${H2.z0}…${H2.z0 + (nz - 1) * s})`);
    let out = src.replace(m[1], JSON.stringify(H2)).replace(hs[1], () => encodeHeights(o, nx, nz));
    // the fine detail: the blocks that touch the square (its lattice stays where it is)
    const dm = src.match(/window\.TERRAIN\.dm = '([^']*)'/), dh = src.match(/window\.TERRAIN\.dh = '([^']*)'/);
    if (H.d && dm && dh) {
      const { terrainDetail, encodeDetail } = require('../src/world/terrain-code.mjs'), det = terrainDetail({ ...H, dm: dm[1], dh: dh[1] }), b = H.d.b, bm = b * H.d.s, n = b * b, keep = [];
      det.blocks.forEach((k, t) => { const bi = k % H.d.nbx, bj = (k - bi) / H.d.nbx, x = H.d.x0 + bi * bm, z = H.d.z0 + bj * bm; if (x < E && x + bm > -E && z < E && z + bm > -E) keep.push(t); });
      const v = new Int16Array(keep.length * n); keep.forEach((t, i) => v.set(det.v.subarray(t * n, (t + 1) * n), i * n));
      const e = encodeDetail(keep.map(t => det.blocks[t]), v, b); out = out.replace(/window\.TERRAIN\.dm = '[^']*'/, () => `window.TERRAIN.dm = '${e.dm}'`).replace(/window\.TERRAIN\.dh = '[^']*'/, () => `window.TERRAIN.dh = '${e.dh}'`);
      log(`terrain detail: ${det.blocks.length} → ${keep.length} blocks`);
    }
    fs.writeFileSync(path.join(ROOT, 'terrain.js'), out);
  }
}
