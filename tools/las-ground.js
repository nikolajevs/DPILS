#!/usr/bin/env node
/* The ground of the whole city on a 1 m lattice from the LGIA lidar point clouds (Digitālā augstuma modeļa pamatdati,
   CC0; LAS tiles of 1 × 1 km, 2013–2019, see docs/tools-and-sources.md) — the raw material of the terrain grid
   (tools/terrain.js --las).

   Usage: node tools/las-ground.js <cache-dir> [tile …]

   With no tiles named it takes every tile over the square of the city (citydata.js hx, hy and 30 m round it: 64 tiles,
   about 250 MB each). The tiles are streamed through curl, several at once (LAS_JOBS, 4 by default); a download cut
   off on the way goes on from the byte it reached, and the points read are checked against the header. Nothing of a
   tile is kept: for each one the cache gets <tile>.bin, its cells of 1 m in the frame of the city (x east, z south,
   whole metres from the corner -hx - 30, -hy - 30): per cell the sum of the heights over 80 m and the number of the
   ground points (class 2), the same of the water surface (class 14), and the lowest point of any class that is not
   vegetation (3-5), a building (6) or noise (7) — under a bridge deck, the ground or the water where the ground class
   is missing. A tile already in the cache is not read again. <tile>.json keeps the count of its points per class. */
'use strict';
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { cityToLKS, lksToCity } = require('./lks92.js');
const [dir, ...only] = process.argv.slice(2);
if (!dir) { console.error('usage: node tools/las-ground.js <cache-dir> [tile …]'); process.exit(1); }
const ROOT = path.join(__dirname, '..'), BASE = 'https://s3.storage.pub.lvdc.gov.lv/lgia-opendata/las/', H0 = 80, PAD = 30;
global.window = {}; require(path.join(ROOT, 'citydata.js')); const { hx, hy } = window.CITY;
const X0 = -hx - PAD, Z0 = -hy - PAD, X1 = hx + PAD, Z1 = hy + PAD;
// the map sheets of 25 km over the city and their south-west corners (LKS-92 metres)
const SHEETS = { 2443: [650000, 175000], 3421: [650000, 200000] };
const tileName = (E, N) => { for (const [s, [e0, n0]] of Object.entries(SHEETS)) if (E >= e0 && E < e0 + 25000 && N >= n0 && N < n0 + 25000) { const de = E - e0, dn = N - n0; return `${s}-${Math.floor(dn / 5000) + 1}${Math.floor(de / 5000) + 1}-${Math.floor(dn % 5000 / 1000) + 1}${Math.floor(de % 5000 / 1000) + 1}`; } return null; };
const tileCorner = name => { const [s, RC, rc] = name.split('-'), [e0, n0] = SHEETS[s]; return [e0 + (+RC[1] - 1) * 5000 + (+rc[1] - 1) * 1000, n0 + (+RC[0] - 1) * 5000 + (+rc[0] - 1) * 1000]; };
let tiles = only;
if (!tiles.length) { const set = new Set(); for (let x = X0; x <= X1; x += 25) for (let z = Z0; z <= Z1; z += 25) { const t = tileName(...cityToLKS(x, z)); if (t) set.add(t); } tiles = [...set].sort(); }
fs.mkdirSync(dir, { recursive: true });

// one tile: its box in the city frame, the cells read into it, written when the last point is in
function readTile(name) {
  return new Promise((resolve, reject) => {
    const [E0, N0] = tileCorner(name), cs = [[0, 0], [1000, 0], [0, 1000], [1000, 1000]].map(([a, b]) => lksToCity(E0 + a, N0 + b));
    const bx0 = Math.max(X0, Math.floor(Math.min(...cs.map(c => c[0]))) - 1), bz0 = Math.max(Z0, Math.floor(Math.min(...cs.map(c => c[1]))) - 1);
    const bx1 = Math.min(X1, Math.ceil(Math.max(...cs.map(c => c[0]))) + 1), bz1 = Math.min(Z1, Math.ceil(Math.max(...cs.map(c => c[1]))) + 1);
    const NX = bx1 - bx0, NZ = bz1 - bz0, n = NX * NZ;
    const GS = new Float32Array(n), GC = new Uint16Array(n), WS = new Float32Array(n), WC = new Uint16Array(n), LO = new Float32Array(n).fill(1e9), CLS = new Float64Array(32);
    let head = null, buf = Buffer.alloc(0), got = 0, total = 0, tries = 0, t0 = Date.now();
    const onData = chunk => {
      got += chunk.length; const b = buf.length ? Buffer.concat([buf, chunk]) : chunk; let o = 0;
      if (!head) { if (b.length < 227 || b.length < b.readUInt32LE(96)) { buf = b; return; }
        head = { rl: b.readUInt16LE(105), sx: b.readDoubleLE(131), sy: b.readDoubleLE(139), sz: b.readDoubleLE(147), ox: b.readDoubleLE(155), oy: b.readDoubleLE(163), oz: b.readDoubleLE(171), n: b.readUInt32LE(107) }; o = b.readUInt32LE(96); }
      const { rl, sx, sy, sz, ox, oy, oz } = head;
      for (; o + rl <= b.length; o += rl) {
        total++; const cls = b[o + 15] & 31; CLS[cls]++;
        if (cls >= 3 && cls <= 7) continue;
        const [x, z] = lksToCity(b.readInt32LE(o) * sx + ox, b.readInt32LE(o + 4) * sy + oy), i = Math.floor(x) - bx0, j = Math.floor(z) - bz0;
        if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
        const k = j * NX + i, h = b.readInt32LE(o + 8) * sz + oz - H0;
        if (cls === 2) { GS[k] += h; if (GC[k] < 65535) GC[k]++; }
        else if (cls === 14) { WS[k] += h; if (WC[k] < 65535) WC[k]++; }
        if (h < LO[k]) LO[k] = h;
      }
      buf = Buffer.from(b.subarray(o));
    };
    const fetch = () => {
      const cp = spawn('curl', ['-sS', '--fail', '--retry', '3', ...(got ? ['-r', got + '-'] : []), BASE + name.split('-')[0] + '/' + name + '.las']); let err = '';
      cp.stderr.on('data', d => { err += d; }); cp.stdout.on('data', onData);
      cp.on('close', code => {
        if ((code || !head || total < head.n) && tries < 8) { tries++; console.error(`${name}: resumed at ${got} (${err.trim() || 'short'})`); fetch(); return; }
        if (!head || total < head.n) { reject(new Error(`${name}: ${head ? head.n - total : 'all'} points missing`)); return; }
        const hdr = Buffer.alloc(16); hdr.writeInt32LE(bx0, 0); hdr.writeInt32LE(bz0, 4); hdr.writeInt32LE(NX, 8); hdr.writeInt32LE(NZ, 12);
        const f = path.join(dir, name + '.bin'), part = f + '.part';
        fs.writeFileSync(part, Buffer.concat([hdr, Buffer.from(GS.buffer), Buffer.from(GC.buffer), Buffer.from(WS.buffer), Buffer.from(WC.buffer), Buffer.from(LO.buffer)]));
        fs.renameSync(part, f);
        const cls = {}; CLS.forEach((c, k) => { if (c) cls[k] = c; }); fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify({ points: total, classes: cls, box: [bx0, bz0, NX, NZ] }));
        resolve({ name, total, s: (Date.now() - t0) / 1000, mb: got / 1048576 });
      });
    };
    fetch();
  });
}

(async () => {
  const todo = tiles.filter(t => !fs.existsSync(path.join(dir, t + '.bin'))), jobs = +process.env.LAS_JOBS || 4, t0 = Date.now();
  console.log(`${tiles.length} tiles over the city, ${todo.length} to read`);
  let next = 0, done = 0, failed = 0;
  await Promise.all(Array.from({ length: Math.min(jobs, todo.length) }, async () => {
    while (next < todo.length) {
      const name = todo[next++];
      try { const r = await readTile(name); done++; console.log(`${name}: ${r.total} points, ${r.mb.toFixed(0)} MB in ${r.s.toFixed(0)} s (${done}/${todo.length}, ${((Date.now() - t0) / 60000).toFixed(1)} min)`); }
      catch (e) { failed++; console.error(e.message); }
    }
  }));
  console.log(`done: ${done} read, ${failed} failed, ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  if (failed) process.exit(1);
})();
