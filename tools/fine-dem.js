#!/usr/bin/env node
/* Builds a fine relief (1 m) of a small box of the city from one LGIA lidar tile (Digitālā augstuma modeļa pamatdati,
   CC0; see docs/tools-and-sources.md) — for a place the 20 m grid of terrain.js cannot draw (a pond in its steep banks).

   Usage: node tools/fine-dem.js <tile> <x0> <z0> <x1> <z1> <out.js>
          node tools/fine-dem.js 2443-52-13 -1545 262 -1385 405 src/world/olympic-pond-dem.js

   The tile is streamed through curl (about 165 MB; a download cut off on the way goes on from the byte it reached), and
   nothing of it is kept on disk. In each cell of 1 m: the mean height of the ground points (class 2). The water gives
   no ground points: its level is the median of the water surface points (class 14) in the box, and an empty cell
   inside a water polygon of citydata.js takes it. The other empty cells (under buildings, under a bridge) are filled
   from their neighbours, ring by ring. Written as an ES module: the heights as one byte a cell, in steps of 2.5 cm over
   `base`, base64; heights in metres above sea level (LAS-2000,5), like terrain.js before its reference is taken off. */
'use strict';
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { cityToLKS, lksToCity } = require('./lks92.js');
const [tile, ...rest] = process.argv.slice(2), out = rest.pop(), [X0, Z0, X1, Z1] = rest.map(Number);
if (!tile || !out || [X0, Z0, X1, Z1].some(v => !Number.isFinite(v))) { console.error('usage: node tools/fine-dem.js <tile> <x0> <z0> <x1> <z1> <out.js>'); process.exit(1); }
const ROOT = path.join(__dirname, '..'), NX = Math.round(X1 - X0), NZ = Math.round(Z1 - Z0), STEP = 0.025;

// the water polygons of the city in the box
global.window = {}; require(path.join(ROOT, 'citydata.js')); const C = window.CITY;
const dec = a => { const n = a.length >> 1, o = []; let x = 0, y = 0; for (let i = 0; i < n; i++) { x += a[2 * i]; y += a[2 * i + 1]; o.push(x / 10, y / 10); } return o; };
const pip = (x, z, r) => { let c = false; const n = r.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = r[2 * i], zi = r[2 * i + 1], xj = r[2 * j], zj = r[2 * j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const WATER = C.a.filter(a => a[0] === 0).map(a => dec(a[1])).filter(r => { for (let i = 0; i < r.length; i += 2) if (r[i] > X0 && r[i] < X1 && r[i + 1] > Z0 && r[i + 1] < Z1) return true; return false; });

// the box in LKS-92 (it is turned a little against the city frame: the points are put back into city cells one by one)
const cs = [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]].map(([x, z]) => cityToLKS(x, z));
const E0 = Math.min(...cs.map(p => p[0])), E1 = Math.max(...cs.map(p => p[0])), N0 = Math.min(...cs.map(p => p[1])), N1 = Math.max(...cs.map(p => p[1]));
const SUM = new Float64Array(NX * NZ), CNT = new Uint16Array(NX * NZ), WS = [];
let head = null, buf = Buffer.alloc(0), got = 0, total = 0, tries = 0;
function onData(chunk) {
  got += chunk.length; const b = buf.length ? Buffer.concat([buf, chunk]) : chunk; let o = 0;
  if (!head) { if (b.length < 227 || b.length < b.readUInt32LE(96)) { buf = b; return; }
    head = { rl: b.readUInt16LE(105), sx: b.readDoubleLE(131), sy: b.readDoubleLE(139), sz: b.readDoubleLE(147), ox: b.readDoubleLE(155), oy: b.readDoubleLE(163), oz: b.readDoubleLE(171), n: b.readUInt32LE(107) }; o = b.readUInt32LE(96); }
  const { rl, sx, sy, sz, ox, oy, oz } = head;
  for (; o + rl <= b.length; o += rl) {
    total++; const cls = b[o + 15] & 31; if (cls !== 2 && cls !== 14) continue;
    const E = b.readInt32LE(o) * sx + ox; if (E < E0 || E > E1) continue; const N = b.readInt32LE(o + 4) * sy + oy; if (N < N0 || N > N1) continue;
    const [x, z] = lksToCity(E, N), i = Math.floor(x - X0), j = Math.floor(z - Z0); if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
    const h = b.readInt32LE(o + 8) * sz + oz; if (cls === 14) { WS.push(h); continue; }
    SUM[j * NX + i] += h; if (CNT[j * NX + i] < 65535) CNT[j * NX + i]++;
  }
  buf = Buffer.from(b.subarray(o));
}
function fetch() {
  const url = 'https://s3.storage.pub.lvdc.gov.lv/lgia-opendata/las/' + tile.split('-')[0] + '/' + tile + '.las';
  const cp = spawn('curl', ['-sS', '--fail', '--retry', '3', ...(got ? ['-r', got + '-'] : []), url]); let err = '';
  cp.stderr.on('data', d => { err += d; }); cp.stdout.on('data', onData);
  cp.on('close', code => {
    if ((code || !head || total < head.n) && tries < 6) { tries++; console.error(`${tile}: resumed at ${got} (${err.trim() || 'short'})`); fetch(); return; }
    if (!head || total < head.n) { console.error(`${tile}: ${head ? head.n - total : 'all'} points missing`); process.exit(1); }
    write();
  });
}
function write() {
  const H = new Float32Array(NX * NZ).fill(NaN); let nGround = 0, nWater = 0, nFill = 0;
  for (let k = 0; k < NX * NZ; k++) if (CNT[k]) { H[k] = SUM[k] / CNT[k]; nGround++; }
  WS.sort((a, b) => a - b); const W = WS.length ? Math.round(WS[WS.length >> 1] * 100) / 100 : NaN;
  if (Number.isFinite(W)) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (!CNT[k] && WATER.some(r => pip(X0 + i + 0.5, Z0 + j + 0.5, r))) { H[k] = W; nWater++; } }
  for (let pass = 0; pass < 200; pass++) {   // the rest from their neighbours, ring by ring
    const nxt = H.slice(); let left = 0;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (!Number.isNaN(H[k])) continue; let s = 0, n = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= NX || c >= NZ) continue; const v = H[c * NX + a]; if (!Number.isNaN(v)) { s += v; n++; } }
      if (n >= 2) { nxt[k] = s / n; nFill++; } else left++; }
    H.set(nxt); if (!left) break;
  }
  let lo = 1e9; for (const v of H) if (v < lo) lo = v; const base = Math.floor(lo * 4) / 4 - 0.25;
  const q = Buffer.alloc(NX * NZ); for (let k = 0; k < NX * NZ; k++) q[k] = Math.max(0, Math.min(255, Math.round((H[k] - base) / STEP)));
  const src = `/* The ground of the box x ${X0}…${X1}, z ${Z0}…${Z1} on a 1 m grid, from the LGIA lidar tile ${tile} (built by tools/fine-dem.js):
   the mean of the ground points in each cell, the water at the level of its surface (${W} m), the empty cells filled
   from their neighbours. Heights above sea level: base + h × step, one byte a cell (row by row, x first), base64. */
export const DEM = { x0: ${X0}, z0: ${Z0}, nx: ${NX}, nz: ${NZ}, base: ${base}, step: ${STEP}, water: ${W},
  h: '${q.toString('base64')}' };
`;
  fs.writeFileSync(out, src);
  console.log(`${tile}: ${total} points, ${(got / 1e6).toFixed(0)} MB; ${nGround} ground cells, ${nWater} water (${W} m, ${WS.length} points), ${nFill} filled; ${NX} × ${NZ} → ${out}`);
}
fetch();
