#!/usr/bin/env node
/* Builds terrain.js — the height of the ground over the city — in the frame of citydata.js.

   Usage: node tools/terrain.js citydata.js terrain.js --las las-cache-dir      (STEP=5 by default, metres)
          node tools/terrain.js citydata.js terrain.js --lgia DTM_Latvija_20m.txt
          node tools/terrain.js citydata.js terrain.js --tiles tile-cache-dir

   --las (the source used): the lidar point clouds of LGIA themselves, ground (class 2) and water surface (class 14)
   summed per 1 m cell by tools/las-ground.js into the cache directory; each node of a STEP grid takes the mean height of
   the ground points within half a step, or the water surface where the ground has next to no points; nodes with
   neither (under houses, bridge decks, the river) are filled from their neighbours (fromLas).
   --lgia (the source until December 2026): the digital terrain model of the Latvian Geospatial Information Agency, bare ground from
   airborne laser scanning 2013–2019, 20 m grid in LKS-92 TM, heights in LAS-2000,5 (open data:
   https://data.gov.lv/dati/lv/dataset/digitlais-reljefa-modelis-ar-tkla-soli-20m, the file
   https://s3.storage.pub.lvdc.gov.lv/lgia-opendata/citi/dtm/DTM_Latvija_20m.7z unpacked; lines "E N Z").
   --tiles: the public AWS Terrain Tiles (Terrarium PNG; EU-DEM over Latvia, 25 m, a surface model with some of the
   forest and roofs in it), downloaded into the cache directory; smoothed over about 35 m.

   Heights are stored in decimetres above the lowest point, as text: each the difference from the LOCO-I median guess
   of its three neighbours, one printable character (src/world/terrain-code.mjs). */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), https = require('https'), readline = require('readline');
const [, , cityFile, outFile, mode, src] = process.argv;
if (!cityFile || !outFile || !['--las', '--lgia', '--tiles'].includes(mode) || !src) { console.error('usage: node tools/terrain.js citydata.js terrain.js --las las-cache-dir | --lgia DTM.txt | --tiles cache-dir'); process.exit(1); }
global.window = {}; eval(fs.readFileSync(cityFile, 'utf8')); const C = window.CITY;
const { lat0, lon0, kx, ky, hx, hy } = C, Z = 13, STEP = mode === '--las' ? +(process.env.STEP || 5) : 20;
// LKS-92 / Latvia TM (EPSG:3059): GRS80, central meridian 24°, k0 0.9996, false easting 500000, northing -6000000
function lks92(lat, lon) {
  const a = 6378137, f = 1 / 298.257222101, n = f / (2 - f), k0 = 0.9996, A = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64);
  const al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240];
  const p = lat * Math.PI / 180, l = (lon - 24) * Math.PI / 180, c = 2 * Math.sqrt(n) / (1 + n);
  const t = Math.sinh(Math.atanh(Math.sin(p)) - c * Math.atanh(c * Math.sin(p))), xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
  let E = eta, N = xi; for (let j = 1; j <= 3; j++) { E += al[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta); N += al[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta); }
  return [500000 + k0 * A * E, -6000000 + k0 * A * N];
}
const nx = Math.ceil(2 * hx / STEP) + 1, nz = Math.ceil(2 * hy / STEP) + 1, H = new Float64Array(nx * nz);
const nodeLL = (i, j) => { const x = -hx + i * STEP, z = -hy + j * STEP; return [lat0 - z / ky, lon0 + x / kx]; };
// the LGIA grid: read only the lines inside the city's box in LKS-92, then sample it bilinearly at the nodes. The
// listed coordinates are one cell off: fitted against OpenStreetMap (the fortress ditches, the streams, the water along
// the river banks, the cutting of Latgales iela), the ground lines up when every node reads the grid 20 m east and
// 20 m south of its own position (the three fits give 18–20 m east, 20–22 m south)
const LGIA_SHIFT = [20, -20];
async function fromLgia(file) {
  let e0 = 1e12, e1 = -1e12, n0 = 1e12, n1 = -1e12;
  for (const [la, lo] of [nodeLL(0, 0), nodeLL(nx - 1, 0), nodeLL(0, nz - 1), nodeLL(nx - 1, nz - 1)]) { const [e, n] = lks92(la, lo); e0 = Math.min(e0, e); e1 = Math.max(e1, e); n0 = Math.min(n0, n); n1 = Math.max(n1, n); }
  e0 += LGIA_SHIFT[0] - 100; n0 += LGIA_SHIFT[1] - 100; e1 += LGIA_SHIFT[0] + 100; n1 += LGIA_SHIFT[1] + 100;
  const G = new Map(); let ge = 1e12, gn = 1e12;
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  for await (const line of rl) { const s = line.trim().split(/\s+/), e = +s[0]; if (!(e >= e0 && e <= e1)) continue; const n = +s[1]; if (!(n >= n0 && n <= n1)) continue; G.set(Math.round(e) + ',' + Math.round(n), +s[2]); ge = Math.min(ge, e); gn = Math.min(gn, n); }
  if (!G.size) throw new Error('no LGIA points inside the city');
  const R = 20, oe = ge % R, on = gn % R, z = (e, n) => G.get(Math.round(e) + ',' + Math.round(n));
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const [e0, n0] = lks92(...nodeLL(i, j)), e = e0 + LGIA_SHIFT[0], n = n0 + LGIA_SHIFT[1], fe = (e - oe) / R, fn = (n - on) / R, ie = Math.floor(fe), jn = Math.floor(fn), u = fe - ie, v = fn - jn;
    const a = z(ie * R + oe, jn * R + on), b = z((ie + 1) * R + oe, jn * R + on), c = z(ie * R + oe, (jn + 1) * R + on), d = z((ie + 1) * R + oe, (jn + 1) * R + on);
    H[j * nx + i] = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
  return 'the LGIA digital terrain model (airborne laser scanning 2013–2019, 20 m; read 20 m east and south of the listed coordinates)';
}

/* --las (the source used): the ground points of the LGIA lidar point clouds, read by tools/las-ground.js into a cache of
   1 m cells in the frame of the city (the raw points lie where they are: no shift as in the 20 m model). A node takes
   the mean height of the ground points (class 2) in the square of one step round it (the cells on its edge at half
   weight); where it has next to none of them but the water surface (class 14), the mean of that. The nodes with
   neither — under buildings, under bridge decks, on water the scanner missed — are filled from their neighbours ring
   by ring (a node of a water outline of citydata.js only from water) and then relaxed towards the mean of their four
   neighbours, the measured ones held: a smooth surface under a building from the ground round it. */
const pipRows = (rings, x0, z0, s, nx, nz) => {   // the nodes inside the rings (even-odd), row by row
  const m = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    const z = z0 + j * s, xs = [];
    for (const r of rings) for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) { const zi = r[i + 1], zk = r[k + 1]; if ((zi > z) !== (zk > z)) xs.push(r[i] + (r[k] - r[i]) * (z - zi) / (zk - zi)); }
    xs.sort((a, b) => a - b);
    for (let p = 0; p + 1 < xs.length; p += 2) for (let i = Math.max(0, Math.ceil((xs[p] - x0) / s)), ie = Math.min(nx - 1, Math.floor((xs[p + 1] - x0) / s)); i <= ie; i++) m[j * nx + i] = 1;
  }
  return m;
};
async function fromLas(dir) {
  const files = fs.readdirSync(dir).filter(f => /^\d{4}-\d\d-\d\d\.bin$/.test(f)); if (!files.length) throw new Error('no tiles in ' + dir + ' (tools/las-ground.js)');
  // the cells of all tiles in one lattice over the square and 30 m round it
  const CX0 = Math.floor(-hx) - 30, CZ0 = Math.floor(-hy) - 30, CNX = Math.ceil(2 * hx) + 60, CNZ = Math.ceil(2 * hy) + 60, CN = CNX * CNZ;
  const GS = new Float32Array(CN), GC = new Float32Array(CN), WS = new Float32Array(CN), WC = new Float32Array(CN);
  for (const f of files) {
    const b = fs.readFileSync(path.join(dir, f)), bx0 = b.readInt32LE(0), bz0 = b.readInt32LE(4), NX = b.readInt32LE(8), NZ = b.readInt32LE(12), n = NX * NZ;
    const part = (T, o, bytes) => new T(b.buffer.slice(b.byteOffset + 16 + o, b.byteOffset + 16 + o + bytes * n));   // each part copied: an odd n leaves them off the alignment
    const gs = part(Float32Array, 0, 4), gc = part(Uint16Array, 4 * n, 2), ws = part(Float32Array, 6 * n, 4), wc = part(Uint16Array, 10 * n, 2);
    for (let j = 0; j < NZ; j++) { const cj = bz0 + j - CZ0; if (cj < 0 || cj >= CNZ) continue;
      for (let i = 0; i < NX; i++) { const ci = bx0 + i - CX0; if (ci < 0 || ci >= CNX) continue; const k = j * NX + i, c = cj * CNX + ci; GS[c] += gs[k]; GC[c] += gc[k]; WS[c] += ws[k]; WC[c] += wc[k]; } }
  }
  // the nodes: the mean of the cells within half a step (the edge cells at half weight)
  const S = STEP, half = S / 2, V = new Float64Array(nx * nz), K = new Uint8Array(nx * nz);   // K: 1 ground, 2 water, 0 none
  let nG = 0, nW = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = -hx + i * S, z = -hy + j * S; let gs = 0, gc = 0, ws = 0, wc = 0;
    // the cells whose centres (c + 0.5) lie within half a step of the node; those exactly on the edge at half weight
    for (let cz = Math.ceil(z - half - 0.5 - 1e-9); cz <= Math.floor(z + half - 0.5 + 1e-9); cz++) { const wz = Math.abs(Math.abs(cz + 0.5 - z) - half) < 1e-6 ? 0.5 : 1, rz = cz - CZ0; if (rz < 0 || rz >= CNZ) continue;
      for (let cx = Math.ceil(x - half - 0.5 - 1e-9); cx <= Math.floor(x + half - 0.5 + 1e-9); cx++) { const w = wz * (Math.abs(Math.abs(cx + 0.5 - x) - half) < 1e-6 ? 0.5 : 1), rx = cx - CX0; if (rx < 0 || rx >= CNX) continue;
        const c = rz * CNX + rx; gs += w * GS[c]; gc += w * GC[c]; ws += w * WS[c]; wc += w * WC[c]; } }
    const k = j * nx + i;
    if (gc >= 2 && gc >= 0.15 * wc) { V[k] = 80 + gs / gc; K[k] = 1; nG++; } else if (wc >= 2) { V[k] = 80 + ws / wc; K[k] = 2; nW++; }
  }
  // the water outlines of citydata.js on the nodes
  const dec = a => { const o = []; let x = 0, z = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push(x / 10, z / 10); } return o; };
  const WM = pipRows(C.a.filter(a => a[0] === 0).flatMap(a => a.slice(1).map(dec)), -hx, -hy, S, nx, nz);
  const FILL = new Uint8Array(nx * nz); for (let k = 0; k < nx * nz; k++) if (!K[k]) FILL[k] = 1;
  /* under a bridge deck (the bridge ways of citydata.js, 14 m either side) a node off the water is filled across the
     bridge, from the first ground node on either side of it along the normal of the deck: below the deck runs a road
     or a railway that goes on beside it, while along the bridge the nodes are its ramps, metres higher */
  let nB = 0;
  for (const l of C.l) {
    if (!l[3]) continue; const p = dec(l[2]);
    for (let a = 0; a + 3 < p.length; a += 2) {
      const x1 = p[a], z1 = p[a + 1], dx = p[a + 2] - x1, dz = p[a + 3] - z1, L = Math.hypot(dx, dz); if (L < 0.1) continue; const ux = -dz / L, uz = dx / L, R = 14;
      for (let j = Math.max(0, Math.floor((Math.min(z1, z1 + dz) - R + hy) / S)); j <= Math.min(nz - 1, Math.ceil((Math.max(z1, z1 + dz) + R + hy) / S)); j++)
        for (let i = Math.max(0, Math.floor((Math.min(x1, x1 + dx) - R + hx) / S)); i <= Math.min(nx - 1, Math.ceil((Math.max(x1, x1 + dx) + R + hx) / S)); i++) {
          const k = j * nx + i; if (K[k] || WM[k]) continue;
          const x = -hx + i * S, z = -hy + j * S, t = ((x - x1) * dx + (z - z1) * dz) / (L * L); if (t < 0 || t > 1) continue;
          const off = (x - x1) * ux + (z - z1) * uz; if (Math.abs(off) > R) continue;
          const side = sg => { for (let d = S / 2; d <= 40; d += S / 2) { const ii = Math.round((x + ux * sg * d + hx) / S), jj = Math.round((z + uz * sg * d + hy) / S); if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) return null; const kk = jj * nx + ii; if (K[kk] === 1) return [d, V[kk]]; } return null; };
          const A = side(1), B = side(-1); if (!A || !B) continue;
          V[k] = (A[1] * B[0] + B[1] * A[0]) / (A[0] + B[0]); K[k] = 4; nB++;
        }
    }
  }
  const UNDER = new Uint8Array(nx * nz); for (let k = 0; k < nx * nz; k++) if (K[k] === 4) { K[k] = 3; UNDER[k] = 1; }   // held as they are below
  // ring by ring from the neighbours (a water node from water only), then relaxed with the measured nodes held
  let front = [];
  for (let k = 0; k < nx * nz; k++) if (!K[k]) front.push(k);
  const nF = front.length + nB;
  for (let pass = 0; front.length && pass < 2000; pass++) {
    const set = [], val = [];
    for (const k of front) { const i = k % nx, j = (k - i) / nx; let s = 0, m = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const kk = jj * nx + ii; if (!K[kk] || WM[k] && K[kk] !== 2) continue; s += V[kk]; m++; }
      if (m) { set.push(k); val.push(s / m); } }
    if (!set.length) { if (front.some(k => WM[k])) { for (const k of front) WM[k] = 0; continue; } break; }   // water cut off from any water: from the land round it
    set.forEach((k, n) => { V[k] = val[n]; K[k] = WM[k] ? 2 : 3; }); const done = new Set(set); front = front.filter(k => !done.has(k));
  }
  if (front.length) throw new Error(front.length + ' nodes left empty');
  for (let it = 0; it < 60; it++) for (let k = 0; k < nx * nz; k++) if (FILL[k] && !UNDER[k]) { const i = k % nx, j = (k - i) / nx; let s = 0, m = 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const kk = jj * nx + ii; if (WM[k] && K[kk] !== 2) continue; s += V[kk]; m++; }
    if (m) V[k] = s / m; }
  for (let k = 0; k < nx * nz; k++) H[k] = V[k];
  console.log(`${files.length} tiles; nodes: ${nG} ground, ${nW} water surface, ${nF} filled`);
  CELLS = { GS, GC, WS, WC, CX0, CZ0, CNX, CNZ };
  return `the LGIA lidar point clouds (airborne laser scanning 2013–2019; ground points, class 2, the water surface where there are none, class 14)`;
}
let CELLS = null;

/* --las, the fine detail (DETAIL=0 leaves it out). The ground on a 1 m lattice, smoothed: each node the mean of the ground
   points of the cells round it under a Gaussian of SIGMA (1.2 m), a cell weighing as many points as it has, up to 4
   (normalized convolution: a node beside a gap in the points takes the ones it has). Where the ground points are too
   few, the water surface the same way; with neither, the STEP grid (H, filled as above) under the few there are. The
   noise of the scanner (a few centimetres) and what is smaller than a metre or two go, the slopes stay. */
const SIGMA = +(process.env.SIGMA || 1.2), DS = 1;
function fineGround() {
  const { GS, GC, WS, WC, CX0, CZ0, CNX, CNZ } = CELLS, NX = Math.round(2 * hx / DS) + 1, NZ = Math.round(2 * hy / DS) + 1, N = NX * NZ;
  const R = 3, KW = []; for (let o = -R; o < R; o++) { const d = o + 0.5; KW.push(Math.exp(-d * d / (2 * SIGMA * SIGMA))); }   // cells x + o, centred at x + o + 0.5
  const conv = A => {   // the cells → the nodes, a row and then a column at a time
    const O = new Float32Array(NX * CNZ);
    for (let r = 0; r < CNZ; r++) { const row = r * CNX; for (let i = 0; i < NX; i++) { const c0 = row + Math.round(-hx + i * DS) - CX0; let s = 0; for (let o = -R; o < R; o++) s += KW[o + R] * A[c0 + o]; O[r * NX + i] = s; } }
    const P = new Float32Array(N);
    for (let j = 0; j < NZ; j++) { const r0 = Math.round(-hy + j * DS) - CZ0; for (let i = 0; i < NX; i++) { let s = 0; for (let o = -R; o < R; o++) s += KW[o + R] * O[(r0 + o) * NX + i]; P[j * NX + i] = s; } }
    return P;
  };
  const wv = (S, Cn) => { const w = new Float32Array(CNX * CNZ), v = new Float32Array(CNX * CNZ); for (let c = 0; c < w.length; c++) if (Cn[c]) { w[c] = Math.min(Cn[c], 4); v[c] = w[c] * (80 + S[c] / Cn[c]); } return [w, v]; };
  let [w, v] = wv(GS, GC); const WG = conv(w), VG = conv(v); [w, v] = wv(WS, WC); const WW = conv(w), VW = conv(v); w = v = null;
  let sk = 0; for (const k of KW) sk += k; const FULL = 4 * sk * sk, w0 = 0.04 * FULL;
  const h = new Float32Array(N), kind = new Uint8Array(N);   // kind: 1 ground, 2 water, 0 from the STEP grid
  const coarse = (x, z) => { let gx = (x + hx) / STEP, gz = (z + hy) / STEP; gx = Math.max(0, Math.min(nx - 1.001, gx)); gz = Math.max(0, Math.min(nz - 1.001, gz));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i; return (H[k] * (1 - fx) + H[k + 1] * fx) * (1 - fz) + (H[k + nx] * (1 - fx) + H[k + nx + 1] * fx) * fz; };
  for (let j = 0, k = 0; j < NZ; j++) for (let i = 0; i < NX; i++, k++) {
    const g = WG[k], f = coarse(-hx + i * DS, -hy + j * DS);
    if (g >= 0.15 * FULL || g > 0.3 * WW[k] && g > 0.05 * FULL) { h[k] = (VG[k] + w0 * f) / (g + w0); kind[k] = 1; }
    else if (WW[k] >= 0.1 * FULL) { h[k] = VW[k] / WW[k]; kind[k] = 2; }
    else { const a = g / (0.15 * FULL); h[k] = g > 0 ? (VG[k] + w0 * f) / (g + w0) * a + f * (1 - a) : f; }
  }
  return { h, kind, NX, NZ };
}

/* Streets lie level across and run evenly along. The lidar ground of a street is its asphalt, kerbs and gutters with it,
   and where the line of OSM runs off the middle, the verge, the ditch or the slope of the dam beside it: the ribbons of
   the page, laid on it, leaned and rocked. Each street (classes 0-5, not on a bridge) gets a profile along its line —
   every 2 m the median of the ground across the middle of the carriageway, then the median over ±10 m and the mean
   over ±14 m (both narrowing to the ends, so that streets meeting at a junction meet), no steeper than 10 % — and the
   ground takes it level across the carriageway and its sidewalks (2.7 m beyond the kerb on a street, 0.6 m on a lane),
   blending back to the lidar over GRADE_OUT metres. Where streets meet, their profiles are averaged (the nearer axis
   counting more). Water is left as it is. The long profile is evened out further by tools/road-profile.mjs, run on the
   terrain.js this writes. */
const LANE = { 0: 11, 1: 9, 2: 7.5, 3: 6, 4: 3.6, 5: 6 }, GRADE_OUT = 3;
function gradeStreets(F) {
  const { h, kind, NX, NZ } = F, N = NX * NZ, S = new Float32Array(N), W = new Float32Array(N), M = new Float32Array(N);
  const { streetTags } = require('../src/world/street-tags.js'), fss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  const at = (x, z) => { let gx = (x + hx) / DS, gz = (z + hy) / DS; gx = Math.max(0, Math.min(NX - 1.001, gx)); gz = Math.max(0, Math.min(NZ - 1.001, gz));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * NX + i; return (h[k] * (1 - fx) + h[k + 1] * fx) * (1 - fz) + (h[k + NX] * (1 - fx) + h[k + NX + 1] * fx) * fz; };
  const dec = a => { const o = []; let x = 0, z = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push(x / 10, z / 10); } return o; };
  /* the decks of the bridges (road and rail), in cells of 50 m: under a bridge that crosses it a street is levelled across
     its carriageway alone and blends back within 1.5 m (from 15 m to 30 m off the deck it widens to the rest). Levelled
     with its sidewalks there, a street under a railway bridge dug 4–5 m into the embankment at the abutments */
  const BR = new Map(), bkey = (i, j) => i * 4099 + j;
  for (const l of C.l) { if (!l[3]) continue; const p = dec(l[2]);
    for (let i = 0; i + 3 < p.length; i += 2) { const sgm = [p[i], p[i + 1], p[i + 2], p[i + 3]];
      for (let a = Math.floor((Math.min(sgm[0], sgm[2]) - 30) / 50); a <= Math.floor((Math.max(sgm[0], sgm[2]) + 30) / 50); a++) for (let b = Math.floor((Math.min(sgm[1], sgm[3]) - 30) / 50); b <= Math.floor((Math.max(sgm[1], sgm[3]) + 30) / 50); b++) { const k = bkey(a, b); if (!BR.has(k)) BR.set(k, []); BR.get(k).push(sgm); } } }
  const crossing = (x, z, tx, tz) => { let best = 1e9;   // the distance to the nearest deck crossing the way (tx, tz)
    for (const g of BR.get(bkey(Math.floor(x / 50), Math.floor(z / 50))) || []) { const dx = g[2] - g[0], dz = g[3] - g[1], l2 = dx * dx + dz * dz || 1; if (Math.abs(dx * tx + dz * tz) > 0.7 * Math.sqrt(l2)) continue;
      const t = Math.max(0, Math.min(1, ((x - g[0]) * dx + (z - g[1]) * dz) / l2)); best = Math.min(best, Math.hypot(x - g[0] - dx * t, z - g[1] - dz * t)); }
    return best; };
  let lines = 0, len = 0;
  for (const l of C.l) {
    const cls = l[0]; if (!(cls in LANE) || l[3]) continue;
    const p = dec(l[2]), n = p.length >> 1; let L = 0; const cum = [0]; for (let i = 1; i < n; i++) cum.push(L += Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1])); if (L < 4) continue;
    const tg = cls <= 3 ? streetTags(p) : null, hw = tg && tg.lanes >= 4 ? 6.5 : tg && tg.hw ? tg.hw : LANE[cls] / 2, side = cls <= 3 ? 2.7 : 0.6;
    const ST = 2, M2 = Math.ceil(L / ST) + 1, X = new Float32Array(M2), Z = new Float32Array(M2), raw = new Float32Array(M2), med = new Float32Array(M2), pr = new Float32Array(M2), IN = new Float32Array(M2), OUT = new Float32Array(M2);
    let sg = 0;
    for (let k = 0; k < M2; k++) {
      const d = Math.min(L, k * L / (M2 - 1)); while (sg < n - 2 && cum[sg + 1] < d) sg++; const sl = Math.max(1e-6, cum[sg + 1] - cum[sg]), t = (d - cum[sg]) / sl;
      X[k] = p[2 * sg] + (p[2 * sg + 2] - p[2 * sg]) * t; Z[k] = p[2 * sg + 1] + (p[2 * sg + 3] - p[2 * sg + 1]) * t;
      const ux = -(p[2 * sg + 3] - p[2 * sg + 1]) / sl, uz = (p[2 * sg + 2] - p[2 * sg]) / sl, a = [];
      for (let o = -0.6 * hw; o <= 0.6 * hw + 1e-6; o += Math.max(0.5, 0.3 * hw)) a.push(at(X[k] + ux * o, Z[k] + uz * o));
      a.sort((u, v) => u - v); raw[k] = a[a.length >> 1];
      const f = fss((crossing(X[k], Z[k], uz, -ux) - 15) / 15); IN[k] = hw + 0.3 + (side - 0.3) * f; OUT[k] = IN[k] + 1.5 + (GRADE_OUT - 1.5) * f;
    }
    for (let k = 0; k < M2; k++) { const w = Math.min(5, k, M2 - 1 - k), a = Array.from(raw.subarray(k - w, k + w + 1)).sort((u, v) => u - v); med[k] = a[w]; }
    for (let k = 0; k < M2; k++) { const w = Math.min(7, k, M2 - 1 - k); let t = 0; for (let j = -w; j <= w; j++) t += med[k + j]; pr[k] = t / (2 * w + 1); }
    const g = 0.10 * L / (M2 - 1); for (let k = 1; k < M2; k++) pr[k] = Math.max(pr[k - 1] - g, Math.min(pr[k - 1] + g, pr[k])); for (let k = M2 - 2; k >= 0; k--) pr[k] = Math.max(pr[k + 1] - g, Math.min(pr[k + 1] + g, pr[k]));
    for (let k = 0; k < M2 - 1; k++) {
      const x1 = X[k], z1 = Z[k], dx = X[k + 1] - x1, dz = Z[k + 1] - z1, l2 = dx * dx + dz * dz || 1, ob = Math.max(OUT[k], OUT[k + 1]);
      const i0 = Math.max(0, Math.floor((Math.min(x1, x1 + dx) - ob + hx) / DS)), i1 = Math.min(NX - 1, Math.ceil((Math.max(x1, x1 + dx) + ob + hx) / DS));
      const j0 = Math.max(0, Math.floor((Math.min(z1, z1 + dz) - ob + hy) / DS)), j1 = Math.min(NZ - 1, Math.ceil((Math.max(z1, z1 + dz) + ob + hy) / DS));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const c = j * NX + i; if (kind[c] === 2) continue;
        const x = -hx + i * DS, z = -hy + j * DS, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)), d = Math.hypot(x - x1 - dx * t, z - z1 - dz * t);
        const inner = IN[k] + (IN[k + 1] - IN[k]) * t, outer = OUT[k] + (OUT[k + 1] - OUT[k]) * t;
        if (d >= outer) continue;
        const w = d <= inner ? 1 : 1 - fss((d - inner) / (outer - inner)), wt = w / (1 + d);
        S[c] += wt * (pr[k] + (pr[k + 1] - pr[k]) * t); W[c] += wt; if (w > M[c]) M[c] = w;
      }
    }
    lines++; len += L;
  }
  let moved = 0, most = 0;
  for (let c = 0; c < N; c++) if (M[c] > 0) { const v = h[c] * (1 - M[c]) + S[c] / W[c] * M[c], e = Math.abs(v - h[c]); if (e > 0.05) moved++; if (e > most) most = e; h[c] = v; }
  console.log(`streets: ${lines} lines, ${(len / 1000).toFixed(0)} km graded; ${moved} nodes moved more than 5 cm, at most ${most.toFixed(2)} m`);
}

/* The STEP grid from the fine ground (its nodes), and the detail: what the fine ground adds to the bilinear heights of
   the grid, less T0 (12 cm: the bumps under it go, and what is over it grows from nothing, with no step where it
   starts), in steps of DQ (2 cm), in blocks of DB × DB nodes where it is anything. */
const T0 = +(process.env.T0 || 0.12), DQ = 0.02, DB = 8;
function detailOf(F, base) {
  const { h, NX, NZ } = F, r = STEP / DS;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = h[Math.min(NZ - 1, j * r) * NX + Math.min(NX - 1, i * r)];
  const q = new Int16Array(nx * nz); for (let k = 0; k < q.length; k++) q[k] = Math.round((H[k] - base) * 10);
  const coarse = (x, z) => { let gx = (x + hx) / STEP, gz = (z + hy) / STEP; gx = Math.max(0, Math.min(nx - 1.001, gx)); gz = Math.max(0, Math.min(nz - 1.001, gz));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i; return ((q[k] * (1 - fx) + q[k + 1] * fx) * (1 - fz) + (q[k + nx] * (1 - fx) + q[k + nx + 1] * fx) * fz) * 0.1 + base; };
  const nbx = Math.ceil(NX / DB), nbz = Math.ceil(NZ / DB), blocks = [], vals = [], blk = new Int16Array(DB * DB); let nonzero = 0, clipped = 0;
  for (let bj = 0; bj < nbz; bj++) for (let bi = 0; bi < nbx; bi++) {
    let any = false;
    for (let j = 0; j < DB; j++) for (let i = 0; i < DB; i++) {
      const I = bi * DB + i, J = bj * DB + j; let v = 0;
      if (I < NX && J < NZ) { const e = h[J * NX + I] - coarse(-hx + I * DS, -hy + J * DS), a = Math.abs(e) - T0; if (a > 0) { v = Math.round(Math.sign(e) * a / DQ); if (Math.abs(v) > 127) { v = Math.sign(v) * 127; clipped++; } } }
      blk[j * DB + i] = v; if (v) { any = true; nonzero++; }
    }
    if (any) { blocks.push(bj * nbx + bi); vals.push(Int16Array.from(blk)); }
  }
  const v = new Int16Array(blocks.length * DB * DB); vals.forEach((b, t) => v.set(b, t * DB * DB));
  console.log(`detail: ${blocks.length} blocks of ${DB} m (${(100 * blocks.length / (nbx * nbz)).toFixed(1)} %), ${(100 * nonzero / (NX * NZ)).toFixed(1)} % of the nodes, ${clipped} clipped at ±${(127 * DQ).toFixed(2)} m`);
  return { d: { x0: -hx, z0: -hy, s: DS, b: DB, nbx, nbz, q: DQ }, blocks, v };
}

// minimal PNG reader: 8-bit RGB or RGBA, non-interlaced
function readPng(buf) {
  let p = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8 || d[12]) throw new Error('unsupported PNG'); }
    else if (type === 'IDAT') idat.push(d); else if (type === 'IEND') break;
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), out = Buffer.alloc(w * h * bpp), stride = w * bpp;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), row = out.subarray(y * stride, (y + 1) * stride), prev = y ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? row[i - bpp] : 0, b = prev ? prev[i] : 0, c = prev && i >= bpp ? prev[i - bpp] : 0;
      let v = src[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      row[i] = v & 255;
    }
  }
  return { w, h, bpp, px: out };
}
const get = url => new Promise((res, rej) => https.get(url, r => { if (r.statusCode !== 200) { rej(new Error(r.statusCode + ' ' + url)); r.resume(); return; } const b = []; r.on('data', d => b.push(d)); r.on('end', () => res(Buffer.concat(b))); }).on('error', rej));
const tileX = lon => (lon + 180) / 360 * 2 ** Z, tileY = lat => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** Z; };

async function fromTiles(cacheDir) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const lonW = lon0 - hx / kx, lonE = lon0 + hx / kx, latN = lat0 + hy / ky, latS = lat0 - hy / ky;
  const tx0 = Math.floor(tileX(lonW)), tx1 = Math.floor(tileX(lonE)), ty0 = Math.floor(tileY(latN)), ty1 = Math.floor(tileY(latS));
  const tiles = new Map();
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const f = path.join(cacheDir, `${Z}_${tx}_${ty}.png`);
    if (!fs.existsSync(f)) fs.writeFileSync(f, await get(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${tx}/${ty}.png`));
    tiles.set(tx + ',' + ty, readPng(fs.readFileSync(f)));
  }
  // height at a fractional global pixel position, bilinear
  const at = (gx, gy) => { const x = Math.floor(gx), y = Math.floor(gy); let s = 0;
    for (const [dx, dy, wt] of [[0, 0, (1 - (gx - x)) * (1 - (gy - y))], [1, 0, (gx - x) * (1 - (gy - y))], [0, 1, (1 - (gx - x)) * (gy - y)], [1, 1, (gx - x) * (gy - y)]]) {
      const X = x + dx, Y = y + dy, t = tiles.get(Math.floor(X / 256) + ',' + Math.floor(Y / 256)), i = ((Y & 255) * 256 + (X & 255)) * t.bpp;
      s += wt * (t.px[i] * 256 + t.px[i + 1] + t.px[i + 2] / 256 - 32768); }
    return s; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = -hx + i * STEP, z = -hy + j * STEP, lon = lon0 + x / kx, lat = lat0 - z / ky;
    H[j * nx + i] = at(tileX(lon) * 256 - 0.5, tileY(lat) * 256 - 0.5);
  }
  // EU-DEM carries some of the forest and the roofs: two passes of a 5 × 5 binomial blur (σ ≈ 35 m) leave the lie of
  // the land and take out the bumps
  const K5 = [1, 4, 6, 4, 1];
  for (let pass = 0; pass < 2; pass++) for (const dir of [[1, 0], [0, 1]]) {
    const T = Float64Array.from(H);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let s = 0, w = 0;
      for (let k = -2; k <= 2; k++) { const ii = i + dir[0] * k, jj = j + dir[1] * k; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; s += T[jj * nx + ii] * K5[k + 2]; w += K5[k + 2]; }
      H[j * nx + i] = s / w; }
  }
  return 'AWS Terrain Tiles (EU-DEM), smoothed';
}
(async () => {
  const what = mode === '--las' ? await fromLas(src) : mode === '--lgia' ? await fromLgia(src) : await fromTiles(src);
  if (H.some(v => !Number.isFinite(v))) throw new Error('holes in the grid');
  let F = null; if (mode === '--las' && process.env.DETAIL !== '0') { F = fineGround(); CELLS = null; gradeStreets(F); }
  let lo = 1e9, hi = -1e9; for (const v of H) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (F) for (let k = 0; k < F.h.length; k++) { if (F.h[k] < lo) lo = F.h[k]; if (F.h[k] > hi) hi = F.h[k]; }
  const base = Math.floor(lo), det = F ? detailOf(F, base) : null, q = new Int16Array(nx * nz); for (let k = 0; k < q.length; k++) q[k] = Math.round((H[k] - base) * 10);
  const { encodeHeights, encodeDetail } = require('../src/world/terrain-code.mjs'), txt = encodeHeights(q, nx, nz), dt = det ? encodeDetail(det.blocks, det.v, det.d.b) : null;
  const head = { x0: -hx, z0: -hy, step: STEP, nx, nz, base, enc: 'med' }; if (det) head.d = det.d;
  fs.writeFileSync(outFile, `/* Ground heights over Daugavpils, ${STEP} m grid, decimetres above ${base} m, from ${what}${det ? `; d: the detail of the ground on a ${DS} m lattice, smoothed, the streets levelled, in steps of ${DQ * 100} cm, in blocks of ${DB} m (dm the blocks, dh their values)` : ''} (built by tools/terrain.js; the text of h, dm, dh: src/world/terrain-code.mjs) */\nwindow.TERRAIN = ${JSON.stringify(head)};\nwindow.TERRAIN.h = '${txt}';\n` + (dt ? `window.TERRAIN.dm = '${dt.dm}';\nwindow.TERRAIN.dh = '${dt.dh}';\n` : ''));
  const brs = s => zlib.brotliCompressSync(Buffer.from(s), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }).length;
  console.log(`${nx} × ${nz} heights, ${base}–${hi.toFixed(1)} m, ${(txt.length / 1024).toFixed(0)} KB (${(brs(txt) / 1024).toFixed(0)} KB in brotli)` + (dt ? `; detail ${((dt.dm.length + dt.dh.length) / 1048576).toFixed(1)} MB (${(brs(dt.dm + dt.dh) / 1048576).toFixed(2)} MB in brotli)` : ''));
})().catch(e => { console.error(e); process.exit(1); });
