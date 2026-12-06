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
  return `the LGIA lidar point clouds (airborne laser scanning 2013–2019; ground points, class 2, the water surface where there are none, class 14)`;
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
  let lo = 1e9, hi = -1e9; for (const v of H) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const base = Math.floor(lo), q = new Int16Array(nx * nz); for (let k = 0; k < q.length; k++) q[k] = Math.round((H[k] - base) * 10);
  const { encodeHeights } = require('../src/world/terrain-code.mjs'), txt = encodeHeights(q, nx, nz);
  fs.writeFileSync(outFile, `/* Ground heights over Daugavpils, ${STEP} m grid, decimetres above ${base} m, from ${what} (built by tools/terrain.js; the text of h: src/world/terrain-code.mjs) */\nwindow.TERRAIN = ${JSON.stringify({ x0: -hx, z0: -hy, step: STEP, nx, nz, base, enc: 'med' })};\nwindow.TERRAIN.h = '${txt}';\n`);
  const br = zlib.brotliCompressSync(Buffer.from(txt), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }).length;
  console.log(`${nx} × ${nz} heights, ${base}–${hi.toFixed(1)} m, ${(txt.length / 1024).toFixed(0)} KB (${(br / 1024).toFixed(0)} KB in brotli)`);
})().catch(e => { console.error(e); process.exit(1); });
