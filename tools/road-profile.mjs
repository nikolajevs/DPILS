#!/usr/bin/env node
/* Evens out the long profile of the streets, sidewalks and tram tracks in terrain.js, in place.

   Usage: node tools/road-profile.mjs [terrain.js] [--dry]

   The 1 m detail of the lidar (tools/terrain.js gradeStreets) levels a street across, and along it takes the median of
   the ground over ±10 m and the mean over ±14 m: a hump or a dip longer than that — a buried pipe, a patch of the
   asphalt laid on an old one, the ground of a verge that the line of OSM runs over, a gap in the points under parked
   cars — stayed in the street, and a car, the eye and the tram tracks went up and down it. Here every street, lane,
   sidewalk, footway and tram track of citydata.js (classes 0–6, 9; not bridges) is sampled every 2 m (the median of
   the ground across it), the samples are joined into one network (the ends and shared nodes of the OSM ways are one
   point, so streets meeting at a junction meet), and the network gets the smooth profile nearest its ground: the
   least of Σ a (h − r)² + Σ κ (Δh)² / Δs, a membrane with a length ℓ = √κ of 25 m on a street, 12 m on a footway.
   A straight grade stays as it is (it is its own mean), a hump or a dip shorter than about 2ℓ goes, a crest or the foot
   of a hill is rounded over some tens of metres. A sample the profile would take more than 1 m off its ground (0.5 m on
   a footway: a ramp, a cutting, steps: real) is held to it, and the profile found again; samples are held fast within 45 m of a bridge (the decks, the underpasses below them and
   the fine patches of the page: src/world/terrain.js PATCHES) and 15 m of a railway (its own profile, terrainRails).
   The ground then moves by the change of the profile across the way (its carriageway and sidewalks, as gradeStreets),
   blending out over 3 m: a camber or a kerb stays. The change, less 8 cm, goes into the detail blocks of the file, exactly (the
   5 m grid is not touched); the server and the page read the same file. Run it again after tools/terrain.js --las. */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { decodeHeights, detailAt, detailTiles, encodeDetail, terrainDetail } from '../src/world/terrain-code.mjs';
import { streetTags } from '../src/world/street-tags.js';

const require = createRequire(import.meta.url);
const file = process.argv.slice(2).find(a => !a.startsWith('--')) || 'terrain.js', DRY = process.argv.includes('--dry');
globalThis.window = {}; require('../citydata.js'); const C = window.CITY;
const src = fs.readFileSync(file, 'utf8'), head = JSON.parse(src.match(/window\.TERRAIN = (\{.*?\});\n/)[1]);
const str = k => src.match(new RegExp(`window\\.TERRAIN\\.${k} = '([^']*)'`))[1];
const T = { ...head, h: str('h'), dm: str('dm'), dh: str('dh') };
const q = decodeHeights(T.h, T.nx, T.nz), det = terrainDetail(T), D = detailTiles(T, det);
const gridH = (x, z) => { let gx = (x - T.x0) / T.step, gz = (z - T.z0) / T.step; gx = Math.max(0, Math.min(T.nx - 1.001, gx)); gz = Math.max(0, Math.min(T.nz - 1.001, gz));
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * T.nx + i; return ((q[k] * (1 - fx) + q[k + 1] * fx) * (1 - fz) + (q[k + T.nx] * (1 - fx) + q[k + T.nx + 1] * fx) * fz) * 0.1; };
const H = (x, z) => gridH(x, z) + detailAt(D, x, z);
const dec = a => { const o = []; let x = 0, z = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push(x / 10, z / 10); } return o; };
const fss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

// what holds the profile: the decks of every bridge (45 m), the railways (15 m); segments in 50 m cells
const HOLD = new Map(), hkey = (i, j) => i * 4099 + j;
const hold = (seg, r) => { for (let a = Math.floor((Math.min(seg[0], seg[2]) - r) / 50); a <= Math.floor((Math.max(seg[0], seg[2]) + r) / 50); a++) for (let b = Math.floor((Math.min(seg[1], seg[3]) - r) / 50); b <= Math.floor((Math.max(seg[1], seg[3]) + r) / 50); b++) { const k = hkey(a, b); if (!HOLD.has(k)) HOLD.set(k, []); HOLD.get(k).push([...seg, r]); } };
for (const l of C.l) { const r = l[3] ? 45 : l[0] === 8 ? 15 : 0; if (!r) continue; const p = dec(l[2]); for (let i = 0; i + 3 < p.length; i += 2) hold([p[i], p[i + 1], p[i + 2], p[i + 3]], r); }
const held = (x, z) => { for (const g of HOLD.get(hkey(Math.floor(x / 50), Math.floor(z / 50))) || []) { const dx = g[2] - g[0], dz = g[3] - g[1], l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - g[0]) * dx + (z - g[1]) * dz) / l2)); if (Math.hypot(x - g[0] - dx * t, z - g[1] - dz * t) < g[4]) return true; } return false; };

// the network: a node every ≤ 2 m, the vertices of the OSM ways shared
const LANE = { 0: 11, 1: 9, 2: 7.5, 3: 6, 4: 3.6, 5: 6, 6: 2, 9: 3 }, ELL = { 6: 8 }, ELL0 = 15;
const X = [], Z = [], R = [], RN = [], A = [], HW = [], E = [], vid = new Map(), ways = [];
const node = (x, z, key) => { if (key !== undefined && vid.has(key)) return vid.get(key); const i = X.length; X.push(x); Z.push(z); R.push(0); RN.push(0); A.push(0); HW.push(0); if (key !== undefined) vid.set(key, i); return i; };
for (const l of C.l) {
  const cls = l[0]; if (!(cls in LANE) || l[3]) continue;
  const p = dec(l[2]), n = p.length >> 1; if (n < 2) continue;
  const tg = cls <= 3 ? streetTags(p) : null, hw = tg && tg.lanes >= 4 ? 6.5 : tg && tg.hw ? tg.hw : LANE[cls] / 2, side = cls <= 3 ? 2.7 : cls === 4 || cls === 5 ? 0.6 : 0.3, k = (ELL[cls] || ELL0) ** 4;
  const ids = [];
  for (let s = 0; s < n - 1; s++) {
    const x1 = p[2 * s], z1 = p[2 * s + 1], x2 = p[2 * s + 2], z2 = p[2 * s + 3], L = Math.hypot(x2 - x1, z2 - z1); if (L < 1e-3) continue;
    const m = Math.max(1, Math.ceil(L / 2)), ux = -(z2 - z1) / L, uz = (x2 - x1) / L;
    for (let j = 0; j <= m; j++) {
      if (j === 0 && ids.length) continue;
      const t = j / m, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t, end = j === 0 || j === m;
      const i = node(x, z, end ? Math.round(x * 10) + ',' + Math.round(z * 10) : undefined);
      const a = []; for (let o = -0.6 * hw; o <= 0.6 * hw + 1e-6; o += Math.max(0.5, 0.3 * hw)) a.push(H(x + ux * o, z + uz * o));
      a.sort((u, v) => u - v); R[i] += a[a.length >> 1]; RN[i]++; HW[i] = Math.max(HW[i], hw);
      if (ids.length) { const pi = ids[ids.length - 1], d = Math.hypot(x - X[pi], z - Z[pi]); if (d < 1e-3) continue; A[pi] += d / 2; A[i] += d / 2;
        if (ids.length > 1) { const pa = ids[ids.length - 2], d1 = Math.hypot(X[pi] - X[pa], Z[pi] - Z[pa]), f = 2 / (d1 + d); E.push(pa, pi, i, -f / d1, f / d1 + f / d, -f / d, k * (d1 + d) / 2); } }
      ids.push(i);
    }
  }
  if (ids.length > 1) ways.push({ ids, hw, side });
}
const N = X.length; for (let i = 0; i < N; i++) R[i] /= RN[i] || 1;
const HOLDN = new Uint8Array(N); for (let i = 0; i < N; i++) HOLDN[i] = held(X[i], Z[i]) ? 1 : 0;
console.log(`network: ${ways.length} ways, ${N} nodes, ${E.length / 7} bends, ${HOLDN.reduce((s, v) => s + v, 0)} held`);

/* (diag(w) + L) h = w r by conjugate gradients, w = a (half the edges at the node) or held fast. A node the profile takes
   more than TAU off its ground (1 m on a street, 0.5 m on a footway: a ramp, a ditch the path goes down into, steps)
   is held from then on, and the network solved again, until none is left: the profile meets the real ground there */
const TAU = new Float32Array(N).fill(0.6); for (const l of ways) if (l.hw <= 1) for (const i of l.ids) TAU[i] = 0.35;
const h = Float64Array.from(R), w = new Float64Array(N);
const mul = (v, o) => { for (let i = 0; i < N; i++) o[i] = w[i] * v[i]; for (let e = 0; e < E.length; e += 7) { const t = E[e + 6] * (E[e + 3] * v[E[e]] + E[e + 4] * v[E[e + 1]] + E[e + 5] * v[E[e + 2]]); o[E[e]] += t * E[e + 3]; o[E[e + 1]] += t * E[e + 4]; o[E[e + 2]] += t * E[e + 5]; } };
const DG = new Float64Array(N); for (let e = 0; e < E.length; e += 7) for (let m = 0; m < 3; m++) DG[E[e + m]] += E[e + 6] * E[e + 3 + m] ** 2;
for (let pass = 0; pass < 12; pass++) {
  for (let i = 0; i < N; i++) w[i] = HOLDN[i] ? 1e6 : Math.max(A[i], 0.5);
  const b = new Float64Array(N), r = new Float64Array(N), pp = new Float64Array(N), Ap = new Float64Array(N); for (let i = 0; i < N; i++) b[i] = w[i] * R[i];
  mul(h, Ap); for (let i = 0; i < N; i++) r[i] = b[i] - Ap[i];
  const Mi = new Float64Array(N); for (let i = 0; i < N; i++) Mi[i] = 1 / (w[i] + DG[i]);   // Jacobi preconditioner
  const zz = new Float64Array(N); for (let i = 0; i < N; i++) zz[i] = r[i] * Mi[i]; pp.set(zz);
  let rz = 0; for (let i = 0; i < N; i++) rz += r[i] * zz[i]; const r0 = Math.sqrt(rz) || 1; let it = 0;
  for (; it < 20000 && Math.sqrt(Math.abs(rz)) > 1e-7 * r0; it++) {
    mul(pp, Ap); let pa = 0; for (let i = 0; i < N; i++) pa += pp[i] * Ap[i]; const al = rz / pa;
    for (let i = 0; i < N; i++) { h[i] += al * pp[i]; r[i] -= al * Ap[i]; zz[i] = r[i] * Mi[i]; }
    let rz2 = 0; for (let i = 0; i < N; i++) rz2 += r[i] * zz[i]; const be = rz2 / rz; rz = rz2; for (let i = 0; i < N; i++) pp[i] = zz[i] + be * pp[i];
  }
  let big = 0, most = 0, nh = 0; for (let i = 0; i < N; i++) { const e = Math.abs(h[i] - R[i]); if (e > 0.1) big++; if (e > most) most = e; if (!HOLDN[i] && e > TAU[i]) { HOLDN[i] = 1; nh++; } }
  console.log(`pass ${pass}: ${it} iterations, ${big} nodes move more than 10 cm, at most ${most.toFixed(2)} m; ${nh} more held`);
  if (!nh) break;
}

// how rough the ways were and are: the mean |second difference| over 10 m, per km
const rough = v => { let s = 0, c = 0; for (const W of ways) { const I = W.ids; for (let k = 5; k + 5 < I.length; k++) { s += Math.abs(v[I[k - 5]] + v[I[k + 5]] - 2 * v[I[k]]); c++; } } return s / c; };
console.log(`roughness (|Δ²h| over ±10 m): ${rough(R).toFixed(3)} → ${rough(h).toFixed(3)} m`);
if (process.env.LIST) {   // the ways that change most, for a look in the page
  const top = ways.map(W => { let m = 0, at = 0; for (const i of W.ids) if (Math.abs(h[i] - R[i]) > m) { m = Math.abs(h[i] - R[i]); at = i; } return [m, X[at], Z[at], h[at] - R[at], W.hw]; }).filter(t => t[4] >= +(process.env.HW || 0)).sort((a, b) => b[0] - a[0]).slice(0, +process.env.LIST);
  for (const t of top) console.log(`  ${t[3] > 0 ? '+' : ''}${t[3].toFixed(2)} m at (${t[1].toFixed(0)}, ${t[2].toFixed(0)}), half width ${t[4]}`);
}
if (process.env.AT) { const [ax, az] = process.env.AT.split(',').map(Number); for (const W of ways) { const I = W.ids; let b = 1e9, bk = 0; I.forEach((i, k) => { const d = Math.hypot(X[i] - ax, Z[i] - az); if (d < b) { b = d; bk = k; } }); if (b > 3) continue; const o = []; for (let k = Math.max(0, bk - 40); k < Math.min(I.length, bk + 41); k += 4) o.push(`${R[I[k]].toFixed(1)}/${h[I[k]].toFixed(1)}${HOLDN[I[k]] ? 'H' : ''}`); console.log(`hw ${W.hw}: ` + o.join(' ')); } }
if (DRY) process.exit(0);

/* the change across each way, into the 1 m lattice, less 8 cm (as T0 of tools/terrain.js: no step where it starts; the
   few centimetres everywhere would make every block along every way a block of the file, half as big again) */
const DZ = 0.08, dz0 = i => { const e = h[i] - R[i], a = Math.abs(e) - DZ; return a > 0 ? Math.sign(e) * a : 0; };
const { x0, z0, s: DS, b: DB, nbx, nbz, q: DQ } = T.d, NX = nbx * DB, NZ = nbz * DB, S = new Float32Array(NX * NZ), Wt = new Float32Array(NX * NZ), M = new Float32Array(NX * NZ);
for (const W of ways) {
  const I = W.ids, IN = W.hw + 0.3 + W.side, OUT = IN + 3;
  for (let k = 0; k + 1 < I.length; k++) {
    const a = I[k], c = I[k + 1], da = dz0(a), dc = dz0(c); if (!da && !dc) continue;
    const x1 = X[a], z1 = Z[a], dx = X[c] - x1, dz = Z[c] - z1, l2 = dx * dx + dz * dz || 1e-9;
    const i0 = Math.max(0, Math.floor((Math.min(x1, x1 + dx) - OUT - x0) / DS)), i1 = Math.min(NX - 1, Math.ceil((Math.max(x1, x1 + dx) + OUT - x0) / DS));
    const j0 = Math.max(0, Math.floor((Math.min(z1, z1 + dz) - OUT - z0) / DS)), j1 = Math.min(NZ - 1, Math.ceil((Math.max(z1, z1 + dz) + OUT - z0) / DS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + i * DS, z = z0 + j * DS, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)), d = Math.hypot(x - x1 - dx * t, z - z1 - dz * t); if (d >= OUT) continue;
      const wv = d <= IN ? 1 : 1 - fss((d - IN) / (OUT - IN)), wt = wv / (1 + d), c2 = j * NX + i;
      S[c2] += wt * (da + (dc - da) * t); Wt[c2] += wt; if (wv > M[c2]) M[c2] = wv;
    }
  }
}
// into the blocks: the stored values plus the change, in steps of DQ, new blocks where there were none
const bb = DB * DB, old = new Map(); det.blocks.forEach((k, t) => old.set(k, det.v.subarray(t * bb, (t + 1) * bb)));
const touched = new Set(); for (let c = 0; c < S.length; c++) if (Wt[c] > 0 && Math.abs(M[c] * S[c] / Wt[c]) >= DQ / 2) touched.add(Math.floor(Math.floor(c / NX) / DB) * nbx + Math.floor(c % NX / DB));
let clipped = 0, added = 0; const out = new Map(old);
for (const k of touched) {
  const bi = k % nbx, bj = (k - bi) / nbx, v = Int16Array.from(old.get(k) || new Int16Array(bb)); if (!old.has(k)) added++;
  for (let j = 0; j < DB; j++) for (let i = 0; i < DB; i++) {
    const c = (bj * DB + j) * NX + bi * DB + i; if (!Wt[c]) continue;
    let nv = v[j * DB + i] + Math.round(M[c] * S[c] / Wt[c] / DQ); if (Math.abs(nv) > 127) { nv = Math.sign(nv) * 127; clipped++; } v[j * DB + i] = nv;
  }
  out.set(k, v);
}
const blocks = [...out.keys()].filter(k => out.get(k).some(x => x)).sort((a, b) => a - b), vals = new Int16Array(blocks.length * bb); blocks.forEach((k, t) => vals.set(out.get(k), t * bb));
const enc = encodeDetail(blocks, vals, DB);
console.log(`detail: ${touched.size} blocks changed, ${added} new, ${blocks.length} in all; ${clipped} values clipped at ±${(127 * DQ).toFixed(2)} m`);
fs.writeFileSync(file, src.replace(/window\.TERRAIN\.dm = '[^']*';/, () => `window.TERRAIN.dm = '${enc.dm}';`).replace(/window\.TERRAIN\.dh = '[^']*';/, () => `window.TERRAIN.dh = '${enc.dh}';`).replace(/the streets levelled(, their long profile evened out \(tools\/road-profile\.mjs\))?/, 'the streets levelled, their long profile evened out (tools/road-profile.mjs)'));
