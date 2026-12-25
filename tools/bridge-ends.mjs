#!/usr/bin/env node
/* Raises the ground at the ends of a street bridge to the street, in terrain.js, in place.

   Usage: node tools/bridge-ends.mjs [terrain.js] [--dry]

   The lidar ground falls away to the stream before the ends of the bridge of Daugavas iela by the pumping station
   «Šuņupe»: retaining walls hold the street there, and the survey rounds their edge off over several metres. The street
   dipped by 0.6 m before the bridge, leaned across with the bank, and its sidewalk hung over the slope. For APPROACH
   metres before each end the ground between the edges of the deck takes the straight line from the street before the
   bridge to the street behind it, down to the old ground within a metre past each edge: the wings of the abutments
   (src/world/small-bridges.js) stand there.
   The change goes into the detail blocks of the file (the 5 m grid is not touched); the server and the page read the same
   file. Run it once, after tools/road-level.mjs: a second run finds the street level and moves nothing. */
import fs from 'node:fs';
import { decodeHeights, detailAt, detailTiles, encodeDetail, terrainDetail } from '../src/world/terrain-code.mjs';

// the ends of the bridge as in citydata.js, how far its deck reaches to the left (-) and right (+) of that line, m
const BRIDGES = [{ at: [-2318, 615.9, -2324.6, 600.4], q0: 8.2, q1: 6.3 }];
const APPROACH = 14;

const file = process.argv.slice(2).find(a => !a.startsWith('--')) || 'terrain.js', DRY = process.argv.includes('--dry');
const src = fs.readFileSync(file, 'utf8'), head = JSON.parse(src.match(/window\.TERRAIN = (\{.*?\});\n/)[1]);
const str = k => src.match(new RegExp(`window\\.TERRAIN\\.${k} = '([^']*)'`))[1];
const T = { ...head, h: str('h'), dm: str('dm'), dh: str('dh') }, q = decodeHeights(T.h, T.nx, T.nz), det = terrainDetail(T), D = detailTiles(T, det);
const gridH = (x, z) => { const gx = (x - T.x0) / T.step, gz = (z - T.z0) / T.step, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * T.nx + i; return ((q[k] * (1 - fx) + q[k + 1] * fx) * (1 - fz) + (q[k + T.nx] * (1 - fx) + q[k + T.nx + 1] * fx) * fz) * 0.1; };
const H = (x, z) => gridH(x, z) + detailAt(D, x, z), ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const { x0, z0, s: DS, b: DB, nbx, nbz, q: DQ } = T.d, NX = nbx * DB, change = new Map();
for (const { at: [ax, az, bx, bz], q0, q1 } of BRIDGES) {
  const L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, P = (s, o) => [ax + tx * s - tz * o, az + tz * s + tx * o];
  const mean = s => [-2, 0, 2].reduce((m, o) => m + H(...P(s, o)) / 3, 0), h0 = mean(-APPROACH), h1 = mean(L + APPROACH), line = s => h0 + (h1 - h0) * (s + APPROACH) / (L + 2 * APPROACH), R = L / 2 + APPROACH + 12, [cx, cz] = P(L / 2, 0);
  if (Math.max(Math.abs(H(ax, az) - line(0)), Math.abs(H(bx, bz) - line(L))) < 0.05) { console.log(`(${ax}, ${az}): level already`); continue; }
  for (let b = Math.ceil((cz - R - z0) / DS); b <= (cz + R - z0) / DS; b++) for (let a = Math.ceil((cx - R - x0) / DS); a <= (cx + R - x0) / DS; a++) {
    if (a < 0 || b < 0 || a >= NX || b >= nbz * DB) continue; const x = x0 + a * DS, z = z0 + b * DS, u = (x - ax) * tx + (z - az) * tz, o = (z - az) * tx - (x - ax) * tz;
    const s = u < L / 2 ? u : L - u, along = ease((s + APPROACH) / 5) * (1 - ease((s - 0.8) / 1.4)), across = 1 - ease(((o < 0 ? -o - q0 : o - q1) + 0.1) / 0.8), w = along * across, G = H(x, z), dh = (line(u) - G) * w;
    if (Math.abs(dh) >= DQ / 2 && (dh > 0 || o > -5.5 && o < 5.5)) change.set(b * NX + a, dh); }
  console.log(`(${ax}, ${az}): the line ${line(0).toFixed(2)} → ${line(L).toFixed(2)} m, the ground at the ends was ${H(ax, az).toFixed(2)} and ${H(bx, bz).toFixed(2)}`);
}
// into the blocks: the stored values plus the change, new blocks where there were none
const bb = DB * DB, out = new Map(); det.blocks.forEach((k, t) => out.set(k, det.v.subarray(t * bb, (t + 1) * bb))); const own = new Set(); let clipped = 0, top = 0;
for (const [c, v] of change) { const i = c % NX, j = Math.floor(c / NX), k = Math.floor(j / DB) * nbx + Math.floor(i / DB); if (!own.has(k)) { own.add(k); out.set(k, Int16Array.from(out.get(k) || new Int16Array(bb))); }
  const B = out.get(k), o = j % DB * DB + i % DB; let nv = B[o] + Math.round(v / DQ); top = Math.max(top, Math.abs(v)); if (Math.abs(nv) > 127) { nv = Math.sign(nv) * 127; clipped++; } B[o] = nv; }
console.log(`${change.size} nodes move, at most ${top.toFixed(2)} m; ${own.size} blocks changed, ${clipped} values clipped at ±${(127 * DQ).toFixed(2)} m`);
if (DRY || !change.size) process.exit(0);
const blocks = [...out.keys()].filter(k => out.get(k).some(x => x)).sort((a, b) => a - b), vals = new Int16Array(blocks.length * bb); blocks.forEach((k, t) => vals.set(out.get(k), t * bb));
const enc = encodeDetail(blocks, vals, DB);
fs.writeFileSync(file, src.replace(/window\.TERRAIN\.dm = '[^']*';/, () => `window.TERRAIN.dm = '${enc.dm}';`).replace(/window\.TERRAIN\.dh = '[^']*';/, () => `window.TERRAIN.dh = '${enc.dh}';`));
