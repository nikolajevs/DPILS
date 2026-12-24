#!/usr/bin/env node
/* Lays the carriageways level across where the ground under them bulges, in terrain.js, in place.

   Usage: node tools/road-level.mjs [terrain.js] [--dry]      LIST=30: the places it changes most

   tools/terrain.js gradeStreets levels every street across with its sidewalks, and where two streets run side by side at
   different heights (a main street on a dam, a local one at its foot, their axes 8–11 m apart) their strips overlap: the
   ground there is the mean of the two, and the slope between them came to lie across the carriageways themselves — level
   up to the axis, then falling by a fifth. The asphalt is a ribbon with a point at each edge (src/world/streets.js): it
   passed up to 0.7 m under the ground at the axis of Lielā iela and 1 m on Daugavas iela, the lane line hung over it, and
   a car, whose wheels take the asphalt within 0.4 m of the ground (wheelGround, src/world/road-surface.js), met an
   invisible step across the whole street where the two came further apart.
   Here every carriageway (classes 0–5 of citydata.js, not bridges) is looked at each metre: where the ground bulges over
   or sags under the straight line between its edges by more than BULGE, the carriageway takes the height of its axis right
   across, the street beside it its own, and the slope goes between their edges. Where they are too close for that (two
   carriageways running together) the slope takes the edge of each of them, no steeper than it must be. Places the page
   levels itself (terrain-level.mjs: the railways, the dams, the cutting), 45 m round the bridges and the arch of Rīgas iela
   are left alone.
   The change goes into the detail blocks of the file (the 5 m grid is not touched); the server and the page read the same
   file. Run it once, after tools/terrain.js --las and tools/road-profile.mjs, on what they
   wrote: a second run still moves the slopes beside the streets by up to 0.3 m. */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { decodeHeights, detailAt, detailTiles, encodeDetail, terrainDetail } from '../src/world/terrain-code.mjs';
import { levelGround } from '../src/world/terrain-level.mjs';
import { ROAD_W } from '../src/world/road-widths.mjs';
import { streetTags } from '../src/world/street-tags.js';

const require = createRequire(import.meta.url);
const file = process.argv.slice(2).find(a => !a.startsWith('--')) || 'terrain.js', DRY = process.argv.includes('--dry');
globalThis.window = {}; require('../citydata.js'); const C = window.CITY;
const src = fs.readFileSync(file, 'utf8'), head = JSON.parse(src.match(/window\.TERRAIN = (\{.*?\});\n/)[1]);
const str = k => src.match(new RegExp(`window\\.TERRAIN\\.${k} = '([^']*)'`))[1];
const T = { ...head, h: str('h'), dm: str('dm'), dh: str('dh') };
const dec = a => { const o = []; let x = 0, z = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push(x / 10, z / 10); } return o; };
const fss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const q = decodeHeights(T.h, T.nx, T.nz), keep = new Float32Array(q.length).fill(1); { const q2 = q.slice(); for (const _ of levelGround(T, q2, keep, C, dec)); for (let k = 0; k < q.length; k++) if (q2[k] !== q[k]) keep[k] = Math.min(keep[k], 0.5); }
const det = terrainDetail(T), D = detailTiles(T, det);
const cellOf = (x, z) => { const gx = Math.max(0, Math.min(T.nx - 1.001, (x - T.x0) / T.step)), gz = Math.max(0, Math.min(T.nz - 1.001, (z - T.z0) / T.step)), i = Math.floor(gx), j = Math.floor(gz); return [j * T.nx + i, gx - i, gz - j]; };
const gridH = (x, z) => { const [k, fx, fz] = cellOf(x, z); return ((q[k] * (1 - fx) + q[k + 1] * fx) * (1 - fz) + (q[k + T.nx] * (1 - fx) + q[k + T.nx + 1] * fx) * fz) * 0.1; };
const H = (x, z) => gridH(x, z) + detailAt(D, x, z);
// Rīgas iela passes through the dam under Daugavas iela at (−1918, 1608): a patch of its own (src/world/rigas-arch.js)
const free = (x, z) => { if (Math.abs(x) > -T.x0 - 5 || Math.abs(z) > -T.z0 - 5 || Math.hypot(x + 1918, z - 1608) < 45) return false; const [k] = cellOf(x, z); return keep[k] > 0.999 && keep[k + 1] > 0.999 && keep[k + T.nx] > 0.999 && keep[k + T.nx + 1] > 0.999; };

const BULGE = 0.1, REACH = 3, STEEP = 0.8, GENTLE = 0.12;   // m; how far a level edge blends out into the ground beside it, m; the slope between two streets: at most where there is room, where they run together
// the carriageways, a station every metre: the point, the way along, the half width to either side, the height of the axis
const halfOf = (cls, p) => { const t = cls <= 3 ? streetTags(p) : null; if (t && t.oneway) return t.hw || Math.max(2.6, t.lanes * 1.75 + 0.85); return t && t.lanes >= 4 ? 6.5 : t && t.hw ? t.hw : cls === 5 ? 3 : ROAD_W[cls] / 2; };
const X = [], Z = [], TX = [], TZ = [], HW = [], WAY = [], CUM = [], ways = [];
for (const l of C.l) {
  if (l[0] > 5 || l[3]) continue; const p = dec(l[2]), n = p.length >> 1, first = X.length; let s = 0; if (n < 2) continue; const hw = halfOf(l[0], p);
  for (let i = 0; i < n - 1; i++) { const dx = p[2 * i + 2] - p[2 * i], dz = p[2 * i + 3] - p[2 * i + 1], L = Math.hypot(dx, dz); if (L < 1e-3) continue; const m = Math.max(1, Math.round(L));
    for (let k = i && X.length > first ? 1 : 0; k <= m; k++) { X.push(p[2 * i] + dx * k / m); Z.push(p[2 * i + 1] + dz * k / m); TX.push(dx / L); TZ.push(dz / L); HW.push(hw); WAY.push(ways.length); CUM.push(s + L * k / m); } s += L; }
  if (X.length > first) ways.push([first, X.length]);
}
const N = X.length, CELL = 8, key = (i, j) => i * 100003 + j, cells = new Map();
for (let i = 0; i < N; i++) { const k = key(Math.floor(X[i] / CELL), Math.floor(Z[i] / CELL)); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
// the nearest station of each carriageway within r of a point: [station, distance]
const around = (x, z, r) => { const best = new Map(); for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) for (const i of cells.get(key(a, b)) || []) { const d = Math.hypot(X[i] - x, Z[i] - z); if (d > r) continue; const w = best.get(WAY[i]); if (!w || d < w[1]) best.set(WAY[i], [i, d]); } return best; };
// the bridges, for the distance kept from them
const BR = new Map(); for (const l of C.l) { if (!l[3]) continue; const p = dec(l[2]); for (let i = 0; i + 3 < p.length; i += 2) { const g = [p[i], p[i + 1], p[i + 2], p[i + 3]]; for (let a = Math.floor((Math.min(g[0], g[2]) - 60) / 60); a <= Math.floor((Math.max(g[0], g[2]) + 60) / 60); a++) for (let b = Math.floor((Math.min(g[1], g[3]) - 60) / 60); b <= Math.floor((Math.max(g[1], g[3]) + 60) / 60); b++) { const k = key(a, b); if (!BR.has(k)) BR.set(k, []); BR.get(k).push(g); } } }
const toBridge = (x, z) => { let m = 60; for (const g of BR.get(key(Math.floor(x / 60), Math.floor(z / 60))) || []) { const dx = g[2] - g[0], dz = g[3] - g[1], l2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - g[0]) * dx + (z - g[1]) * dz) / l2)); m = Math.min(m, Math.hypot(x - g[0] - dx * t, z - g[1] - dz * t)); } return m; };

// how far the ground leaves the straight line between the edges, and how much of the new level the station takes
const at = (i, d) => H(X[i] - TZ[i] * d, Z[i] + TX[i] * d), bulge = i => { const w = HW[i], a = at(i, -w), b = at(i, w); let m = 0; for (let k = 1; k < 8; k++) { const e = Math.abs(at(i, w * (k / 4 - 1)) - a - (b - a) * k / 8); if (e > m) m = e; } return m; };
const K = new Float32Array(N), LV = new Float32Array(N), B0 = new Float32Array(N);
for (let i = 0; i < N; i++) { const b = bulge(i); B0[i] = b; if (b > BULGE && free(X[i], Z[i])) K[i] = fss((b - BULGE) / 0.12) * fss((toBridge(X[i], Z[i]) - 45) / 15); }
// the widest of the stations 6 m round, then the mean of them: no step where a place begins
const spread = (V, r, max) => { const o = new Float32Array(N); for (const [a, b] of ways) for (let i = a; i < b; i++) { let m = 0, c = 0; for (let k = Math.max(a, i - r); k <= Math.min(b - 1, i + r); k++) { m = max ? Math.max(m, V[k]) : m + V[k]; c++; } o[i] = max ? m : m / c; } return o; };
const K1 = spread(spread(K, 6, true), 6, false);
// the level: the ground at the axis, the mean of ±6 m along
const ax = new Float32Array(N); for (let i = 0; i < N; i++) ax[i] = (at(i, -0.5) + at(i, 0) + at(i, 0.5)) / 3;
for (const [a, b] of ways) for (let i = a; i < b; i++) { const r = Math.min(6, i - a, b - 1 - i); let s = 0; for (let k = i - r; k <= i + r; k++) s += ax[k]; LV[i] = s / (2 * r + 1); }
/* the half widths laid level: the whole carriageway, less what the slope to a street beside it needs. The gap g between
   their edges carries the drop at up to STEEP; the less of it there is, the gentler the slope and the more of it lies on
   the carriageways, half on each */
const EL = Float32Array.from(HW), ER = Float32Array.from(HW), use = new Uint8Array(N);
for (let i = 0; i < N; i++) if (K1[i] > 0) { use[i] = 1; for (const [, [j]] of around(X[i], Z[i], 18)) use[j] = 1; }
for (let i = 0; i < N; i++) if (use[i]) for (const [w, [j, d]] of around(X[i], Z[i], 18)) {
  if (w === WAY[i] || Math.abs(TX[i] * TX[j] + TZ[i] * TZ[j]) < 0.8 || d < 1) continue;
  const drop = Math.abs(LV[i] - LV[j]), g = d - HW[i] - HW[j], room = Math.max(0, Math.min(1, g / (drop / STEEP + 1e-6))), need = drop / (GENTLE + (STEEP - GENTLE) * room); if (need <= g) continue;
  const e = Math.max(0.5, HW[i] - (need - g) / 2), left = (X[j] - X[i]) * -TZ[i] + (Z[j] - Z[i]) * TX[i] < 0;
  if (left) EL[i] = Math.min(EL[i], e); else ER[i] = Math.min(ER[i], e);
}
const EL1 = spread(EL, 4, false), ER1 = spread(ER, 4, false);

// the new ground on the 1 m lattice round the places
const { x0, z0, s: DS, b: DB, nbx, nbz, q: DQ } = T.d, NX = nbx * DB, nodes = new Set();
for (let i = 0; i < N; i++) if (K1[i] > 0.01) { const r = HW[i] + 12; for (let b = Math.ceil((Z[i] - r - z0) / DS); b <= (Z[i] + r - z0) / DS; b++) for (let a = Math.ceil((X[i] - r - x0) / DS); a <= (X[i] + r - x0) / DS; a++) if (a >= 0 && b >= 0 && a < NX && b < nbz * DB) nodes.add(b * NX + a); }
const change = new Map();
for (const c of nodes) {
  const x = x0 + c % NX * DS, z = z0 + Math.floor(c / NX) * DS; if (!free(x, z)) continue;
  const G = H(x, z); let s = 0, w = 0, k = 0, inside = false; const L = [];
  for (const [, [i, d]] of around(x, z, 16)) { const side = (x - X[i]) * -TZ[i] + (z - Z[i]) * TX[i], e = d - (side < 0 ? EL1[i] : ER1[i]); if (e < REACH) { L.push([e, i]); if (e <= 0) inside = true; } }
  for (const [e, i] of L) {
    if (inside && e > 0) continue;
    // inside the level part, by the depth where several cross; outside, by the nearness to the edge, against the ground
    const wt = inside ? 0.02 - e : (1 - e / REACH) ** 2 / (e / REACH + 1e-3); s += wt * LV[i]; w += wt; k += wt * K1[i];
  }
  if (!w) continue; k /= w; if (!inside) { s += 0.5 * G; w += 0.5; }
  const dh = k * (s / w - G); if (Math.abs(dh) >= DQ / 2) change.set(c, dh);
}
const top = []; for (const [c, v] of change) top.push([v, c]); top.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]));
let len = 0; for (let i = 0; i < N; i++) if (K1[i] > 0.05) len++;
console.log(`${N} stations, ${len} m of carriageway laid level; ${change.size} nodes move, at most ${top.length ? Math.abs(top[0][0]).toFixed(2) : 0} m`);
if (process.env.LIST) { const seen = new Set(); let n = +process.env.LIST; for (const i of [...Array(N).keys()].filter(i => K1[i] > 0.05).sort((a, b) => B0[b] - B0[a])) { const k = key(Math.floor(X[i] / 40), Math.floor(Z[i] / 40)); if (seen.has(k)) continue; seen.add(k); console.log(`  ${B0[i].toFixed(2)} m at (${X[i].toFixed(0)}, ${Z[i].toFixed(0)}), half width ${HW[i]}`); if (!--n) break; } }

// into the blocks: the stored values plus the change, new blocks where there were none
const bb = DB * DB, out = new Map(); det.blocks.forEach((k, t) => out.set(k, det.v.subarray(t * bb, (t + 1) * bb))); const had = out.size; let clipped = 0; const own = new Set();
for (const [c, v] of change) {
  const i = c % NX, j = Math.floor(c / NX), k = Math.floor(j / DB) * nbx + Math.floor(i / DB); if (!own.has(k)) { own.add(k); out.set(k, Int16Array.from(out.get(k) || new Int16Array(bb))); }
  const B = out.get(k), o = j % DB * DB + i % DB; let nv = B[o] + Math.round(v / DQ); if (Math.abs(nv) > 127) { nv = Math.sign(nv) * 127; clipped++; } B[o] = nv;
}
const blocks = [...out.keys()].filter(k => out.get(k).some(x => x)).sort((a, b) => a - b), vals = new Int16Array(blocks.length * bb); blocks.forEach((k, t) => vals.set(out.get(k), t * bb));
console.log(`detail: ${own.size} blocks changed, ${out.size - had} new, ${blocks.length} in all; ${clipped} values clipped at ±${(127 * DQ).toFixed(2)} m`);
if (DRY) process.exit(0);
const enc = encodeDetail(blocks, vals, DB);
fs.writeFileSync(file, src.replace(/window\.TERRAIN\.dm = '[^']*';/, () => `window.TERRAIN.dm = '${enc.dm}';`).replace(/window\.TERRAIN\.dh = '[^']*';/, () => `window.TERRAIN.dh = '${enc.dh}';`).replace(/(evened out \(tools\/road-profile\.mjs\))(, level across \(tools\/road-level\.mjs\))?/, '$1, level across (tools/road-level.mjs)'));
