#!/usr/bin/env node
/* Builds fortress-relief.js — the earthworks of the Dinaburg fortress as they stand — from the LGIA lidar point clouds
   (Digitālā augstuma modeļa pamatdati, CC0; docs/tools-and-sources.md).

   Usage: node tools/fort-relief.mjs <cache-dir> [fortress-relief.js]
   The four tiles over the fortress (about 250 MB each) are downloaded into the cache once and stay there with the
   points cut out of them. DEBUG=1 also writes raster pictures of the steps (raw arrays) into the cache.

   What it does:
   1. reads the ground points of the lidar within RAD of the centre of the fortress (class 2; on the works the slopes and
      the tops of the walls, which the classifier took for buildings, class 6 and 11, as well);
   2. moves the retaining walls of OpenStreetMap (fortress.js) onto the step the points show (snapWalls);
   3. lays a lattice of 0.5 m over the points: robust planes, which keep the edges of the ramparts sharp, and at a wall
      only the points of the side the node is on (lattice);
   4. finds the zone of the works, the streets through it left out, and the ground under it for the height grid of
      the page, whose nodes there are replaced (zone, base);
   5. covers the zone with triangles that stay within TOL of the lattice, the walls and the edge of the zone as fixed
      sides, two heights along a wall (tin);
   6. writes it all as text (write). src/fortress/relief.mjs reads it, for the page and the game server alike. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { heightAt, indexed, lattice } from './fort-relief/lattice.mjs';
import { snapWalls } from './fort-relief/walls.mjs';
import { dist2, grow, outlines, parts, shrink } from './fort-relief/zone.mjs';
import { ROAD_W } from '../src/world/road-widths.mjs';
import { OUTWORK, gateLevel, gatesOf, isCasemate, isGate } from '../src/fortress/works.mjs';
import { lmL, lmW } from '../src/landmarks/frame.mjs';
import { KON, konCut } from '../src/fortress/konstantin.mjs';
import { terrainHeights } from '../src/world/terrain-code.mjs';
import { levelGround } from '../src/world/terrain-level.mjs';
import { ALPHA, DIGITS, decodeLand, landIndex } from '../src/fortress/relief.mjs';
import { Tin, refine, split } from './fort-relief/tin.mjs';

const require = createRequire(import.meta.url), { cityToLKS, lksToCity } = require('./lks92.js');
const [cache, outFile = 'fortress-relief.js'] = process.argv.slice(2);
if (!cache) { console.error('usage: node tools/fort-relief.mjs <cache-dir> [fortress-relief.js]'); process.exit(1); }
const ROOT = path.resolve(import.meta.dirname, '..'), DEBUG = process.env.DEBUG === '1', t0 = Date.now();
const say = m => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)} s  ${m}`);
const TILES = ['2443-52-11', '2443-52-12', '2443-52-21', '2443-52-22'], URL = 'https://s3.storage.pub.lvdc.gov.lv/lgia-opendata/las/2443/';
const CX = -2790, CZ = -390, RAD = 690;   // the centre of the fortress (src/fortress/fort-circle.mjs) and how far the points are read

const med = a => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
const glob = f => { const s = fs.readFileSync(path.join(ROOT, f), 'utf8'); return JSON.parse(s.slice(s.indexOf('{', s.indexOf('window.')), s.lastIndexOf('}') + 1)); };
const dec = a => { const o = []; let x = 0, z = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push(x / 10, z / 10); } return o; };

// ---- 1. the points: x, z (the frame of the city), h (above sea level), class; sorted by cells of 1 m
function readPoints() {
  const file = path.join(cache, 'points.bin');
  if (!fs.existsSync(file)) {
    const X = [], n0 = TILES.length;
    for (const t of TILES) {
      const f = path.join(cache, t + '.las');
      if (!fs.existsSync(f)) { say(`${t}: downloading`); execFileSync('curl', ['-sS', '--fail', '--retry', '5', '-C', '-', '-o', f + '.part', URL + t + '.las']); fs.renameSync(f + '.part', f); }
      const b = fs.readFileSync(f), off = b.readUInt32LE(96), rl = b.readUInt16LE(105), n = b.readUInt32LE(107), sc = k => b.readDoubleLE(131 + 8 * k), [sx, sy, sz, ox, oy, oz] = [0, 1, 2, 3, 4, 5].map(sc);
      const o = new Float32Array(n * 4); let m = 0;
      for (let i = 0, p = off; i < n; i++, p += rl) {
        const cls = b[p + 15] & 31; if (cls === 7) continue;
        const [x, z] = lksToCity(b.readInt32LE(p) * sx + ox, b.readInt32LE(p + 4) * sy + oy); if (Math.hypot(x - CX, z - CZ) > RAD) continue;
        o[m++] = x; o[m++] = z; o[m++] = b.readInt32LE(p + 8) * sz + oz; o[m++] = cls;
      }
      X.push(o.slice(0, m)); say(`${t}: ${n} points, ${m / 4} by the fortress (${X.length} of ${n0})`);
    }
    fs.writeFileSync(file, Buffer.concat(X.map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
  }
  const b = fs.readFileSync(file); return indexed(new Float32Array(b.buffer, b.byteOffset, b.length / 4));
}

const pts = readPoints(); say(`${pts.n} points read`);
const FT = glob('fortress.js'), C = glob('citydata.js');
// the lattice: 0.5 m over the fortress
const G = { X0: CX - 660, Z0: CZ - 660, W: 2641, H: 2641, st: 0.5 }, NN = G.W * G.H;
// marks the nodes inside a ring [x, z, …] (grown by r) with v
function fill(m, ring, v, r = 0) {
  const n = ring.length >> 1; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < n; i++) { x0 = Math.min(x0, ring[2 * i]); x1 = Math.max(x1, ring[2 * i]); z0 = Math.min(z0, ring[2 * i + 1]); z1 = Math.max(z1, ring[2 * i + 1]); }
  for (let j = Math.max(0, Math.floor((z0 - r - G.Z0) / G.st)); j <= Math.min(G.H - 1, Math.ceil((z1 + r - G.Z0) / G.st)); j++) for (let i = Math.max(0, Math.floor((x0 - r - G.X0) / G.st)); i <= Math.min(G.W - 1, Math.ceil((x1 + r - G.X0) / G.st)); i++) {
    const x = G.X0 + i * G.st, z = G.Z0 + j * G.st; let c = false, near = false;
    for (let a = 0, b = n - 1; a < n; b = a++) { const xa = ring[2 * a], za = ring[2 * a + 1], xb = ring[2 * b], zb = ring[2 * b + 1]; if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) c = !c;
      if (r > 0 && !near) { const dx = xb - xa, dz = zb - za, t = Math.max(0, Math.min(1, ((x - xa) * dx + (z - za) * dz) / (dx * dx + dz * dz || 1))); near = Math.hypot(xa + dx * t - x, za + dz * t - z) < r; } }
    if (c || near) m[j * G.W + i] = v;
  }
}
// marks the nodes within r of a line [x, z, …]
function brush(m, p, r, v) { for (let k = 0; k + 3 < p.length; k += 2) { const xa = p[k], za = p[k + 1], dx = p[k + 2] - xa, dz = p[k + 3] - za, l2 = dx * dx + dz * dz || 1;
  for (let j = Math.max(0, Math.floor((Math.min(za, za + dz) - r - G.Z0) / G.st)); j <= Math.min(G.H - 1, Math.ceil((Math.max(za, za + dz) + r - G.Z0) / G.st)); j++) for (let i = Math.max(0, Math.floor((Math.min(xa, xa + dx) - r - G.X0) / G.st)); i <= Math.min(G.W - 1, Math.ceil((Math.max(xa, xa + dx) + r - G.X0) / G.st)); i++) {
    const x = G.X0 + i * G.st, z = G.Z0 + j * G.st, t = Math.max(0, Math.min(1, ((x - xa) * dx + (z - za) * dz) / l2)); if (Math.hypot(xa + dx * t - x, za + dz * t - z) < r) m[j * G.W + i] = v; } } }
const at = (m, x, z) => { const i = Math.round((x - G.X0) / G.st), j = Math.round((z - G.Z0) / G.st); return i < 0 || j < 0 || i >= G.W || j >= G.H ? 0 : m[j * G.W + i]; };

/* The houses of citydata.js that are no houses (works.mjs): casemates under the earth of the works and the blocks of the
   gates. The tops of the casemates are ground here, their sides walls where the points show a step. */
const gates = gatesOf(FT), houses = [], casemates = [];
C.b.forEach((b, id) => { const r = dec(b[7]); if (!r.length || Math.hypot(r[0] - CX, r[1] - CZ) > RAD + 40) return; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (isCasemate(cx, cz)) casemates.push([`casemate ${id}`, [...r, r[0], r[1]]]); else if (!isGate(gates, cx, cz)) houses.push(r); });

// ---- 2. the walls: first the faces of the gates, whose place is known (works.mjs), then what the lines of fortress.js show
const rect = (f, u0, u1, v) => [[u0, -v], [u1, -v], [u1, v], [u0, v]].flatMap(([u, w]) => lmW(f, u, w));
const faces = [], face = (f, u, v0, v1, ...at) => { const V = [v0, ...at, v1].map(v => lmW(f, u, v)); for (let i = 0; i + 1 < V.length; i++) faces.push([...V[i], ...V[i + 1]]); };
for (const g of gates) {
  const p = g.pw + 0.15; face(g.f, -g.a, -(g.kind === 'nik' ? 9.4 : g.W), g.kind === 'nik' ? 9.4 : g.W, -p, p);
  if (g.kind !== 'nik') face(g.f, g.a2, -(g.cut ? p + 0.4 : 3.4), g.cut ? p + 0.4 : 3.4, -p, p);
  for (const P of g.wings || []) for (let i = 0; i + 1 < P.length; i++) faces.push([...lmW(g.f, ...P[i]), ...lmW(g.f, ...P[i + 1])]);
  if (g.cut) for (const s of [-1, 1]) { const [A, B] = [lmW(g.f, g.a2, s * (p + 0.4)), lmW(g.f, g.cut, s * (p + 0.4))]; faces.push([...A, ...B]); }
}
// what stands in the zone with no ground of its own: the house of the Nicholas gate, the road through the Konstantin gate
const blocks = gates.filter(g => g.house).map(g => rect(g.f, ...g.house)); blocks.push(konCut());
for (const r of blocks) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (!(i & 1) || r === blocks[0]) faces.push([r[2 * i], r[2 * i + 1], r[2 * j], r[2 * j + 1]]); }   // their sides part the ground (the ends of the cut are open)
const inVault = (x, z, h) => gates.some(g => { const [u, v] = lmL(g.f, x, z); return u > -g.a - 0.1 && u < g.a2 + 0.1 && Math.abs(v) < g.W && h < gateLevel(g, u) + (g.kind === 'pst' ? 3 : 4.6); });   // under the vaults and in the recesses of the portals
for (const P of KON.sides) for (const W of [[[P.uo, KON.pw], [P.uo, 5.4], [P.uo, 7.6]], P.wing]) for (let i = 0; i + 1 < W.length; i++) faces.push([...lmW(KON.f, W[i][0], P.sg * W[i][1]), ...lmW(KON.f, W[i + 1][0], P.sg * W[i + 1][1])]);   // the Konstantin gate
for (const L of [OUTWORK.face, OUTWORK.wing, OUTWORK.quay]) for (let i = 0; i + 1 < L.length; i++) faces.push([...L[i], ...L[i + 1]]);   // the outwork beyond the bridge
const DECK = gates.filter(g => g.deck), onDeck = (x, z, h) => h > 91 && DECK.some(g => { const [u, v] = lmL(g.f, x, z); return u < -g.a && u > g.deck[0][0] && Math.abs(v) < 5.5; });   // the wooden bridge is no ground
const { lines, segs: walls } = snapWalls(FT, faces, casemates, pts, say);
/* the floor of a gate in front of its two faces, where the points are those of a slope or of nothing: [x, z, height] every
   0.4 m; the points of the lidar there are left out */
const floors = [], inFloor = (x, z) => gates.some(g => { const [u, v] = lmL(g.f, x, z), p = g.pw + 0.5; return Math.abs(v) < p && ((g.cut && u > g.a2 && u < g.cut) || (!g.cut && g.kind !== 'nik' && u > g.a2 && u < g.a2 + 2) || (g.kind !== 'nik' && u < -g.a && u > -g.a - 1.5)); });
for (const g of gates) for (let u = -g.a - 1.4; u < (g.cut || g.a2 + 2); u += 0.4) for (let v = -g.pw - 0.45; v < g.pw + 0.5; v += 0.4) { const [x, z] = lmW(g.f, u, v); if (inFloor(x, z)) floors.push(x, z, gateLevel(g, u), 2); }

// ---- 3. the ground: class 2, and what stands on the works or behind a wall whatever its class; the water a step lower
const WORK = new Uint8Array(NN); for (const [, , p] of FT.rings) fill(WORK, p, 1, 1.5); for (const [, p] of casemates) fill(WORK, p, 1, 1); for (const w of walls) brush(WORK, w, 4.5, 1);
const HOUSE = new Uint8Array(NN); for (const r of houses) { fill(WORK, r, 0, 4); fill(HOUSE, r, 1, 0.9); }   // round a house only what is ground for sure
/* The water: class 14 above the river. Where it is 6 m wide or more it is a pond, with a bed a step lower. Elsewhere in the
   moats it is a ditch a metre or two wide (its line: fortress.js) on a mown floor, where the classifier took the wet grass
   for water too: the floor stays, and the ditch is cut into it (ditchAt), its banks fixed sides of the triangles. */
const WATER = 0.4, wet = new Uint8Array(NN), WH = new Float32Array(NN), WN = new Uint16Array(NN);
{ const P = pts.P; for (let k = 0; k < P.length; k += 4) if (P[k + 3] === 14 && P[k + 2] > 88.3) { const i = Math.round((P[k] - G.X0) / G.st), j = Math.round((P[k + 1] - G.Z0) / G.st); if (i < 0 || j < 0 || i >= G.W || j >= G.H) continue; const q = j * G.W + i; wet[q] = 1; WH[q] += P[k + 2]; WN[q]++; } }
const shut = shrink(grow(wet, G.W, G.H, 4), G.W, G.H, 4), POND = grow(shrink(shut, G.W, G.H, 6), G.W, G.H, 8); for (let k = 0; k < NN; k++) if (!shut[k]) POND[k] = 0;
const DITCH = [], DD = new Float32Array(NN).fill(99), DR = new Uint8Array(NN);   // the ditches { p: [x, z, …], lvl, hw }; the distance of a node from the nearest one within 7 m, which (+ 1)
for (const line of FT.ditches) {
  const q = [], n = line.length >> 1; for (let i = 0; i + 1 < n; i++) { const dx = line[2 * i + 2] - line[2 * i], dz = line[2 * i + 3] - line[2 * i + 1], m = Math.max(1, Math.round(Math.hypot(dx, dz) / 2.5)); for (let k = i ? 1 : 0; k <= m; k++) q.push([line[2 * i] + dx * k / m, line[2 * i + 1] + dz * k / m]); }
  const H = q.map(([x, z]) => { const a = []; let c = 0; const i0 = Math.round((x - G.X0) / G.st), j0 = Math.round((z - G.Z0) / G.st); if (i0 < 8 || j0 < 8 || i0 > G.W - 9 || j0 > G.H - 9 || POND[j0 * G.W + i0]) return NaN; for (let j = j0 - 7; j <= j0 + 7; j++) for (let i = i0 - 7; i <= i0 + 7; i++) { const k = j * G.W + i; if (WN[k]) { a.push(WH[k] / WN[k]); c++; } } return c > 5 ? med(a) : NaN; });
  let a = 0; while (a < q.length) { if (H[a] !== H[a]) { a++; continue; } let b = a, e = a, gap = 0; while (b + 1 < q.length && gap < 9 && !(H[b + 1] === H[b + 1] && Math.abs(H[b + 1] - H[a]) > 0.25)) { b++; if (H[b] === H[b]) { e = b; gap = 0; } else { gap++; const [x, z] = q[b]; if (at(POND, x, z)) break; } }
    if (e - a > 5) { const lvl = med(H.slice(a, e + 1).filter(v => v === v)); DITCH.push({ p: q.slice(a, e + 1).flat(), lvl, hw: lvl < 88.8 ? 0.95 : 0.65 }); } a = Math.max(e, a) + 1; } }
DITCH.forEach((d, id) => { for (let k = 0; k + 3 < d.p.length; k += 2) { const [xa, za, xb, zb] = d.p.slice(k, k + 4), dx = xb - xa, dz = zb - za, l2 = dx * dx + dz * dz || 1; for (let j = Math.floor((Math.min(za, zb) - 7 - G.Z0) / G.st); j <= (Math.max(za, zb) + 7 - G.Z0) / G.st; j++) for (let i = Math.floor((Math.min(xa, xb) - 7 - G.X0) / G.st); i <= (Math.max(xa, xb) + 7 - G.X0) / G.st; i++) { if (i < 0 || j < 0 || i >= G.W || j >= G.H) continue; const x = G.X0 + i * G.st, z = G.Z0 + j * G.st, t = Math.max(0, Math.min(1, ((x - xa) * dx + (z - za) * dz) / l2)), r = Math.hypot(xa + dx * t - x, za + dz * t - z), q = j * G.W + i; if (r < DD[q]) { DD[q] = r; DR[q] = id + 1; } } } });
// the ditch at (x, z): [metres from its middle, the ditch] or null further than 7 m
const ditchAt = (x, z) => { let b = null, m = 7; for (const d of DITCH) for (let k = 0; k + 3 < d.p.length; k += 2) { const xa = d.p[k], za = d.p[k + 1], dx = d.p[k + 2] - xa, dz = d.p[k + 3] - za; if (Math.abs(xa - x) > 12 || Math.abs(za - z) > 12) continue; const t = Math.max(0, Math.min(1, ((x - xa) * dx + (z - za) * dz) / (dx * dx + dz * dz || 1))), r = Math.hypot(xa + dx * t - x, za + dz * t - z); if (r < m) { m = r; b = d; } } return b && [m, b]; };
const BED = 0.4, BANK = 0.55, ditchH = (r, d, floor) => { const top = Math.max(floor, d.lvl + 0.1); return r <= d.hw ? d.lvl - BED : r < d.hw + BANK ? d.lvl - BED + (top - d.lvl + BED) * (r - d.hw) / BANK : top; };
say(`${DITCH.length} ditches: ${DITCH.map(d => `${(d.p.length / 2 * 2.5).toFixed(0)} m at ${d.lvl.toFixed(2)}`).join(', ')}`);
const keep = []; { const P = pts.P; for (let k = 0; k < P.length; k += 4) { const c = P[k + 3], x = P[k], z = P[k + 1]; if (c !== 2 && c !== 6 && c !== 11 && c !== 14) continue; if (at(HOUSE, x, z) || (c !== 2 && c !== 14 && !at(WORK, x, z)) || inFloor(x, z) || onDeck(x, z, P[k + 2]) || inVault(x, z, P[k + 2])) continue; keep.push(x, z, P[k + 2] - (c === 14 && at(POND, x, z) ? WATER : 0), c); } }
for (const v of floors) keep.push(v);
const land = indexed(Float32Array.from(keep)); say(`${land.n} points of the ground`);
const NEAR = new Uint8Array(NN), all = [FT.main, ...FT.rings.map(r => r[2]), ...FT.walls, ...FT.banks.map(b => b[1]), ...FT.ditches, ...walls]; for (const p of all) brush(NEAR, p, 26, 1); for (const [, p] of FT.moats) fill(NEAR, p, 1, 20);
const L = lattice(land, walls, G, (i, j) => NEAR[j * G.W + i] === 1); say(`lattice laid, ${L.holes} nodes filled from around`);
for (let k = 0; k < NN; k++) if (DR[k] && L.h[k]) L.h[k] = ditchH(DD[k], DITCH[DR[k] - 1], L.h[k]);

// ---- 4. the zone of the works: what is steep, dug or built there, without the streets that keep their level through it
const roads = C.l.filter(l => l[0] <= 4).map(l => ({ p: dec(l[2]), w: ROAD_W[l[0]], bridge: !!l[3] })).filter(r => { for (let i = 0; i < r.p.length; i += 2) if (Math.hypot(r.p[i] - CX, r.p[i + 1] - CZ) < 640) return true; return false; });
const TOWN = 91.3, h = L.h;   // the ground of the town lies over it, the floors of the moats under it
let Z = new Uint8Array(NN);
for (let j = 2; j < G.H - 2; j++) for (let i = 2; i < G.W - 2; i++) { const k = j * G.W + i; if (!NEAR[k]) continue; const gx = (h[k + 2] - h[k - 2]) / (4 * G.st), gz = (h[k + 2 * G.W] - h[k - 2 * G.W]) / (4 * G.st); if (gx * gx + gz * gz > 0.24 * 0.24) Z[k] = 1; }
Z = grow(shrink(Z, G.W, G.H, 1.5), G.W, G.H, 1.5);   // no lone steps, ruts and heaps
const core = new Uint8Array(NN); for (const [, , p] of FT.rings) fill(core, p, 1); for (const [, p] of FT.moats) fill(core, p, 1); for (const w of walls) brush(core, w, 2.5, 1);
for (let k = 0; k < NN; k++) if (core[k] || (NEAR[k] && h[k] < TOWN && h[k] > 88.4)) Z[k] = 1;
Z = shrink(grow(Z, G.W, G.H, 10), G.W, G.H, 10);
{ const [lab, size] = parts(Z, G.W, G.H), hit = new Uint8Array(size.length); for (let k = 0; k < NN; k++) if (core[k]) hit[lab[k]] = 1; for (let k = 0; k < NN; k++) if (Z[k] && (!hit[lab[k]] || size[lab[k]] < 1600)) Z[k] = 0; }
Z = grow(Z, G.W, G.H, 5);
{ const [lab, size] = parts(Z, G.W, G.H, 0); for (let k = 0; k < NN; k++) if (!Z[k] && size[lab[k]] < 1600) Z[k] = 1; }
say('zone marked');

/* the streets through the zone, and the passages of the gates, as lines with a level of their own: the median of the
   ground within 1.4 m every 2 m, the mean over 10 m; under a gate block, where the points show its top, the line between its two mouths.
   w: half the width kept level, cut: the zone leaves them to the streets of the city */
const inBlock = (x, z, m = 0) => blocks.some(r => { let s = 1e9; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, ax = r[2 * i], az = r[2 * i + 1], dx = r[2 * j] - ax, dz = r[2 * j + 1] - az, l = Math.hypot(dx, dz); s = Math.min(s, (dx * (z - az) - dz * (x - ax)) / l * Math.sign(area(r))); } return s > -m; });
function area(r) { let s = 0; const n = r.length >> 1; for (let i = 0; i < n; i++) { const j = (i + 1) % n; s += r[2 * i] * r[2 * j + 1] - r[2 * j] * r[2 * i + 1]; } return s / 2; }
function profile(p, w, cut) {
  const X = [], H = [], n = p.length >> 1;
  for (let i = 0; i + 1 < n; i++) { const L = Math.hypot(p[2 * i + 2] - p[2 * i], p[2 * i + 3] - p[2 * i + 1]), m = Math.max(1, Math.round(L / 2)); for (let k = i ? 1 : 0; k <= m; k++) { const x = p[2 * i] + (p[2 * i + 2] - p[2 * i]) * k / m, z = p[2 * i + 1] + (p[2 * i + 3] - p[2 * i + 1]) * k / m; X.push([x, z]); const a = []; if (!inBlock(x, z, 1.5)) land.near(x, z, 1.4, q => { if (land.P[q + 3] === 2 && Math.hypot(land.P[q] - x, land.P[q + 1] - z) < 1.4) a.push(land.P[q + 2]); }); H.push(a.length > 3 ? med(a) : NaN); } }
  for (let i = 0; i < H.length; i++) if (H[i] !== H[i]) { let a = i - 1, b = i; while (b < H.length && H[b] !== H[b]) b++; for (let k = i; k < b; k++) H[k] = a < 0 ? (b < H.length ? H[b] : NaN) : b < H.length ? H[a] + (H[b] - H[a]) * (k - a) / (b - a) : H[a]; i = b; }
  const S = H.map((_, i) => { let s = 0, c = 0; for (let k = Math.max(0, i - 3); k <= Math.min(H.length - 1, i + 3); k++) if (H[k] === H[k]) { s += H[k]; c++; } return c ? s / c : NaN; }); return { X, H: S, w, cut };
}
const ways = roads.filter(r => !r.bridge).map(r => profile(r.p, r.w / 2 + 0.9, true));
// the gates stand level across, as far as their portals and wings go; the bridge of the Nicholas gate hangs over the moat at one height
const level = (f, u0, u1, w, at) => { const n = Math.max(2, Math.ceil((u1 - u0) / 2)), X = [], H = []; for (let k = 0; k <= n; k++) { const u = u0 + (u1 - u0) * k / n; X.push(lmW(f, u, 0)); H.push(at(u)); } return { X, H, w, cut: false, gate: true }; };
for (const g of gates) { ways.push(level(g.f, -g.a - 3, (g.cut || g.a2) + (g.kind === 'nik' ? 7 : 3), g.kind === 'nik' ? 13 : g.W + 1, u => gateLevel(g, u))); if (g.deck) ways.push(level(g.f, g.deck[0][0] - 2, -g.a, 5.5, u => gateLevel(g, u))); }
// the level of the nearest line within its width + m of (x, z): [height, distance past its edge] or null
function wayAt(x, z, m, cutOnly = false) { let best = null; for (const w of ways) { if (cutOnly && !w.cut) continue; for (let i = 0; i + 1 < w.X.length; i++) { const [ax, az] = w.X[i], dx = w.X[i + 1][0] - ax, dz = w.X[i + 1][1] - az; if (Math.abs(ax - x) > w.w + m + 3 || Math.abs(az - z) > w.w + m + 3) continue; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(ax + dx * t - x, az + dz * t - z) - w.w; const e = w.gate ? d - 100 : d; if (d < m && (!best || e < best[1]) && w.H[i] === w.H[i]) best = [w.H[i] + (w.H[i + 1] - w.H[i]) * t, e]; } } return best; }
const FULL = Z.slice(); for (const w of ways) if (w.cut) brush(Z, w.X.flat(), w.w, 0);
for (const r of blocks) fill(Z, r, 1); for (const P of KON.sides) fill(Z, [[P.uo - 1.5, KON.pw], [P.ui + 1.5, KON.pw], [P.ui + 1.5, 7], [P.uo - 1.5, 7]].flatMap(([u, v]) => lmW(KON.f, u, P.sg * v)), 1); for (const g of gates) if (!g.house) fill(Z, rect(g.f, -g.a - 1.5, (g.cut || g.a2) + 1.5, g.W + 1.2), 1);   // the works run on over the passages, the streets stop a step before the gates
Z = grow(shrink(Z, G.W, G.H, 2), G.W, G.H, 2);
{ const [lab, size] = parts(Z, G.W, G.H), hit = new Uint8Array(size.length); for (let k = 0; k < NN; k++) if (core[k]) hit[lab[k]] = 1; for (let k = 0; k < NN; k++) if (Z[k] && (!hit[lab[k]] || size[lab[k]] < 600)) Z[k] = 0; }
{ const [lab, size] = parts(Z, G.W, G.H, 0); for (let k = 0; k < NN; k++) if (!Z[k] && size[lab[k]] < 120 && !wayAt(G.X0 + (k % G.W) * G.st, G.Z0 + ((k / G.W) | 0) * G.st, 0.5, true)) Z[k] = 1; }
for (let k = 0; k < NN; k++) { const i = k % G.W, j = (k / G.W) | 0; if (Z[k] && Math.hypot(G.X0 + i * G.st - CX, G.Z0 + j * G.st - CZ) > 640) Z[k] = 0; }
say('streets cut out of the zone');

/* ---- 5. the height grid of the page under the zone: the relief itself at its nodes, so that whatever the page stands on the
   grid (a fence, a lamp) stands on the works to within half a metre; the streets, the gates and the houses level */
const ts = fs.readFileSync(path.join(ROOT, 'terrain.js'), 'utf8'), T = { ...JSON.parse(ts.match(/window\.TERRAIN\s*=\s*(\{.*?\});/)[1]), h: ts.match(/window\.TERRAIN\.h\s*=\s*'([^']*)'/)[1] }, q = terrainHeights(T);
for (const _ of levelGround(T, q, new Float32Array(q.length).fill(1), C, dec));
const nx = T.nx, st = T.step, base = new Float32Array(q.length); for (let k = 0; k < q.length; k++) base[k] = q[k];
/* a house that stands in the works keeps its ground: the sheet under it and 6 m round it lies at the level of the points
   beside its walls, so that the page, which stands it on the sheet, stands it on the works */
const sites = []; for (const r of houses) { const H = [], n = r.length >> 1; let inside = 0, k = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = r[2 * j] - r[2 * i], dz = r[2 * j + 1] - r[2 * i + 1], l = Math.hypot(dx, dz), s = Math.sign(area(r)); for (let t = 1; t < l; t += 2) { const x = r[2 * i] + dx * t / l + s * dz / l * 1.6, z = r[2 * i + 1] + dz * t / l - s * dx / l * 1.6; k++; if (at(Z, x, z)) inside++; const v = at(h, x, z); if (v === v && v) H.push(v); } }
  if (inside > 0.25 * k && H.length > 3) sites.push({ r, level: med(H) }); }
const SITE = new Uint16Array(NN); sites.forEach((s, i) => fill(SITE, s.r, i + 1, 6)); say(`${sites.length} houses stand in the works`);
const set = new Map(), free = [], i0 = Math.floor((G.X0 - T.x0) / st), i1 = Math.ceil((G.X0 + (G.W - 1) * G.st - T.x0) / st), j0 = Math.floor((G.Z0 - T.z0) / st), j1 = Math.ceil((G.Z0 + (G.H - 1) * G.st - T.z0) / st);
const touch = new Uint8Array(q.length);   // the nodes of the cells the zone touches
for (let j = 0; j < G.H; j++) for (let i = 0; i < G.W; i++) if (Z[j * G.W + i]) { const a = Math.floor((G.X0 + i * G.st - T.x0) / st + 1e-6), b = Math.floor((G.Z0 + j * G.st - T.z0) / st + 1e-6), k = b * nx + a; if (!touch[k] || !touch[k + nx + 1] || !touch[k + 1] || !touch[k + nx]) { touch[k] = touch[k + 1] = touch[k + nx] = touch[k + nx + 1] = 1; } }
for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * nx + i, x = T.x0 + i * st, z = T.z0 + j * st; const inZ = at(FULL, x, z) || at(Z, x, z), way = touch[k] || inZ ? wayAt(x, z, 7.2) : null;
  if (way && (inZ || way[1] < 1)) { base[k] = way[0] * 10 - T.base * 10; set.set(k, 1); } else if (at(Z, x, z) && at(SITE, x, z)) { base[k] = (sites[at(SITE, x, z) - 1].level - T.base) * 10; set.set(k, 1); } else if (at(Z, x, z)) { const v = at(h, x, z); if (v > 80) base[k] = (v - T.base) * 10; else free.push(k); set.set(k, 1); } else if (touch[k]) set.set(k, 1); }
for (let it = 0; it < 1500; it++) { let m = 0; for (const k of free) { const v = (base[k - 1] + base[k + 1] + base[k - nx] + base[k + nx]) / 4, d = v - base[k]; base[k] += d * 1.8; m = Math.max(m, Math.abs(d)); } if (m < 0.02) break; }
for (const k of set.keys()) base[k] = Math.round(base[k]);
const ground = (x, z) => { const gx = (x - T.x0) / st, gz = (z - T.z0) / st, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * nx + i; return T.base + ((base[k] * (1 - fx) + base[k + 1] * fx) * (1 - fz) + (base[k + nx] * (1 - fx) + base[k + nx + 1] * fx) * fz) / 10; };
say(`${set.size} nodes of the grid under the zone, ${free.length} of them free`);

// ---- 6. the triangles
const U = 16, OX = Math.round(CX - 700) * U, OZ = Math.round(CZ - 700) * U, SIZE = 1400 * U, iu = v => Math.round(v * U);
const segs = [], WALL = 2, EDGE = 1, BLOCK = 3, SLOPE = 4, zi = (x, z) => at(Z, x, z) && !inBlock(x, z, -0.05);
/* A side of the edge is straight between its two ends, the ground of the city beside it is not: where the edge crosses a
   rampart (RAD ends the zone across two of them) a side of 34 m ran 4 m under the crest, a rift with the sky in it. So a
   side is halved where the ground is furthest from it until it follows the ground to within RIM. */
const RIM = 0.02, along = (ax, az, bx, bz, out) => {
  const l = Math.hypot(bx - ax, bz - az) / U, n = Math.ceil(l / 0.25), h0 = ground(ax / U, az / U), h1 = ground(bx / U, bz / U); let far = RIM, at = 0;
  for (let i = 2; i < n - 1; i++) { const t = i / n, d = Math.abs(ground((ax + (bx - ax) * t) / U, (az + (bz - az) * t) / U) - h0 - (h1 - h0) * t); if (d > far) { far = d; at = t; } }
  if (!at) { out.push([ax, az, bx, bz, EDGE]); return; }
  const x = Math.round(ax + (bx - ax) * at), z = Math.round(az + (bz - az) * at); along(ax, az, x, z, out); along(x, z, bx, bz, out);
};
for (const r of outlines(Z, G.W, G.H, 1.1)) { const n = r.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; along(iu(G.X0 + r[2 * i] * G.st), iu(G.Z0 + r[2 * i + 1] * G.st), iu(G.X0 + r[2 * j] * G.st), iu(G.Z0 + r[2 * j + 1] * G.st), segs); } }
for (const r of blocks) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, dx = r[2 * j] - r[2 * i], dz = r[2 * j + 1] - r[2 * i + 1], m = Math.max(1, Math.round(Math.hypot(dx, dz) / 2.5)); for (let k = 0; k < m; k++) segs.push([iu(r[2 * i] + dx * k / m), iu(r[2 * i + 1] + dz * k / m), iu(r[2 * i] + dx * (k + 1) / m), iu(r[2 * i + 1] + dz * (k + 1) / m), BLOCK]); }
// a wall that is the side of a block is told already
const onSide = w => blocks.some(r => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, dx = r[2 * j] - r[2 * i], dz = r[2 * j + 1] - r[2 * i + 1], l = Math.hypot(dx, dz), d = (x, z) => Math.abs((x - r[2 * i]) * dz - (z - r[2 * i + 1]) * dx) / l, t = (x, z) => ((x - r[2 * i]) * dx + (z - r[2 * i + 1]) * dz) / l; if (d(w[0], w[1]) < 0.1 && d(w[2], w[3]) < 0.1 && t((w[0] + w[2]) / 2, (w[1] + w[3]) / 2) > 0 && t((w[0] + w[2]) / 2, (w[1] + w[3]) / 2) < l) return true; } return false; });
for (const w of walls) { if (onSide(w)) continue; const L = Math.hypot(w[2] - w[0], w[3] - w[1]), n = Math.ceil(L / 0.25), P = s => [w[0] + (w[2] - w[0]) * s, w[1] + (w[3] - w[1]) * s]; let a = -1;
  for (let i = 0; i <= n + 1; i++) { const p = P(Math.min(1, i / n)), ok = i <= n && zi(...p); if (ok && a < 0) a = i; if (!ok && a >= 0) { if ((i - 1 - a) * L / n > 1) { const m = Math.max(1, Math.round((i - 1 - a) * L / n / 3.2)); for (let k = 0; k < m; k++) { const s = P((a + (i - 1 - a) * k / m) / n), e = P((a + (i - 1 - a) * (k + 1) / m) / n); segs.push([iu(s[0]), iu(s[1]), iu(e[0]), iu(e[1]), WALL]); } } a = -1; } } }
// the banks of the ditches: the foot and the top on both sides, closed at the ends
const beside = (p, d) => { const o = [], n = p.length >> 1; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let ax = p[2 * i] - p[2 * a], az = p[2 * i + 1] - p[2 * a + 1], bx = p[2 * b] - p[2 * i], bz = p[2 * b + 1] - p[2 * i + 1]; const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); if (la) { ax /= la; az /= la; } if (lb) { bx /= lb; bz /= lb; } let nx = -(az + bz), nz = ax + bx; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const c = Math.max(0.6, (la ? -az * nx + ax * nz : -bz * nx + bx * nz)); o.push([p[2 * i] + nx * d / c, p[2 * i + 1] + nz * d / c]); } return o; };
for (const d of DITCH) for (const w of [d.hw - 0.05, d.hw + BANK]) { const l = beside(d.p, w), r = beside(d.p, -w).reverse(), ring = [...l, ...r]; ring.forEach(([x, z], i) => { const [X, Z_] = ring[(i + 1) % ring.length]; if (zi(x, z) && zi(X, Z_) && zi((x + X) / 2, (z + Z_) / 2)) segs.push([iu(x), iu(z), iu(X), iu(Z_), SLOPE]); }); }
let S = segs, more = true; for (let it = 0; more && it < 6; it++) [S, more] = split(S);
const tin = new Tin(OX, OZ, OX + SIZE, OZ + SIZE); for (const s of S) { s[5] = tin.add(s[0], s[1]); s[6] = tin.add(s[2], s[3]); } for (const s of S) tin.fix(s[5], s[6], s[4]);
say(`${S.length} fixed sides`);
/* in the zone and outside the blocks of the gates: the middle of a triangle tells, by the sides as they were split: by those
   before it a sliver where a wall meets the edge lay outside, and the refining made a hole of 2 m² in the scarp of it */
const rings = S.filter(s => s[4] === EDGE), odd = (x, z) => { let c = false; for (const [ax, az, bx, bz] of rings) if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; return c; };
for (let t = 0; t < tin.dom.length; t++) { const a = tin.tv[3 * t], b = tin.tv[3 * t + 1], c = tin.tv[3 * t + 2], x = (tin.x[a] + tin.x[b] + tin.x[c]) / 3, z = (tin.z[a] + tin.z[b] + tin.z[c]) / 3; tin.dom[t] = odd(x, z) && !inBlock(x / U, z / U) ? 1 : 0; }
/* the heights of the fixed vertices: at the edge of the zone the ground outside; at a wall and at the block of a gate one
   for each part between two fixed sides, by the points seen from there */
const parts_ = new Map(), single = new Float64Array(tin.x.length).fill(NaN), ang = (a, b) => Math.atan2(tin.z[b] - tin.z[a], tin.x[b] - tin.x[a]);
const seen = (x, z, ex = 0, ez = 0) => { const v = heightAt(land, L.near, x, z, ex, ez); if (v === v) return v; for (let r = 2; r < 40; r++) for (let q = 0; q < 24; q++) { const u = at(h, x + ex * 2 + Math.cos(q * 0.2618) * r * 0.25, z + ez * 2 + Math.sin(q * 0.2618) * r * 0.25); if (u) return u; } return TOWN; };
{ const sides = new Map(), put = (a, b, m) => { if (!sides.has(a)) sides.set(a, []); sides.get(a).push([ang(a, b), m, b]); };
  for (let t = 0; t < tin.dom.length; t++) for (let e = 0; e < 3; e++) if (tin.tc[3 * t + e]) { const a = tin.tv[3 * t + (e + 1) % 3], b = tin.tv[3 * t + (e + 2) % 3]; if (a < b || tin.tn[3 * t + e] < 0) { put(a, b, tin.tc[3 * t + e]); put(b, a, tin.tc[3 * t + e]); } }
  for (const [v, list] of sides) { const x = tin.x[v] / U, z = tin.z[v] / U; if (list.some(l => l[1] === EDGE)) { single[v] = ground(x, z); continue; }
    if (list.length < 2) { single[v] = seen(x, z); continue; }
    if (list.every(l => l[1] === SLOPE)) { const q = ditchAt(x, z); single[v] = q ? ditchH(q[0] < q[1].hw + 0.25 ? 0 : 9, q[1], at(h, x, z) || TOWN) : seen(x, z); continue; }
    list.sort((a, b) => a[0] - b[0]); parts_.set(v, list.map(([a], i) => { const b = i + 1 < list.length ? list[i + 1][0] : list[0][0] + 2 * Math.PI, m = (a + b) / 2; return [a, b, seen(x, z, Math.cos(m) * 0.3, Math.sin(m) * 0.3)]; })); }
  // a wall that has no step at a vertex or two between those that have it (a bush, a lamp: the points are of neither side) takes theirs
  const on = (v, m) => { for (const p of parts_.get(v)) { let a = m; while (a < p[0]) a += 2 * Math.PI; if (a <= p[1]) return p[2]; } return NaN; }, tall = v => { const p = parts_.get(v); if (!p) return 0; const q = p.map(r => r[2]); return Math.max(...q) - Math.min(...q); };
  const next = v => sides.get(v).filter(l => l[1] !== SLOPE && l[1] !== EDGE).map(l => l[2]), end = (from, v, n) => tall(v) > 2 ? v : n && parts_.has(v) && tall(v) < 0.6 ? next(v).filter(q => q !== from).map(q => end(v, q, n - 1)).find(q => q !== undefined) : undefined;
  let mended = 0; const take = []; for (const [v, ps] of parts_) { if (tall(v) > 0.6) continue; const N = next(v).map(q => end(v, q, 2)).filter(q => q !== undefined); if (N.length < 2) continue;
    take.push([ps, ps.map(p => { const m = (p[0] + p[1]) / 2, H = N.map(q => on(q, m)).filter(q => q === q); return H.length ? H.reduce((s, q) => s + q, 0) / H.length : p[2]; })]); mended++; }
  for (const [ps, H] of take) ps.forEach((p, i) => { p[2] = H[i]; });
  say(`${mended} gaps in the walls closed`); }
const node = [], corner = (t, e) => { const v = tin.tv[3 * t + e]; if (v < single.length) { if (single[v] === single[v]) return single[v]; const ps = parts_.get(v); if (!ps) return 0;
    const x = (tin.x[tin.tv[3 * t]] + tin.x[tin.tv[3 * t + 1]] + tin.x[tin.tv[3 * t + 2]]) / 3 - tin.x[v], z = (tin.z[tin.tv[3 * t]] + tin.z[tin.tv[3 * t + 1]] + tin.z[tin.tv[3 * t + 2]]) / 3 - tin.z[v]; let a = Math.atan2(z, x); if (a < ps[0][0]) a += 2 * Math.PI; for (const p of ps) if (a >= p[0] && a <= p[1]) return p[2]; return ps[0][2]; }
  return node[v]; };
const no = new Uint8Array(NN); for (const w of walls) brush(no, w, 0.45, 1); for (const s of S) if (s[4] !== WALL) brush(no, [s[0] / U, s[1] / U, s[2] / U, s[3] / U], 0.7, 1); for (const r of blocks) fill(no, r, 1, 0.5);
const TOL = 0.15, add0 = tin.add.bind(tin); tin.add = (x, z) => { node[tin.x.length] = h[((z - iu(G.Z0)) / (U * G.st)) * G.W + (x - iu(G.X0)) / (U * G.st)]; return add0(x, z); };
const steep = new Float32Array(NN).fill(1); for (let j = 1; j < G.H - 1; j++) for (let i = 1; i < G.W - 1; i++) { const k = j * G.W + i; if (!Z[k]) continue; const c = Math.hypot(Math.max(Math.abs(h[k + 1] - h[k]), Math.abs(h[k] - h[k - 1])), Math.max(Math.abs(h[k + G.W] - h[k]), Math.abs(h[k] - h[k - G.W]))) / G.st; steep[k] = 1 / Math.hypot(1, c || 0); }
const R = refine(tin, { W: G.W, H: G.H, step: U * G.st, ox: iu(G.X0), oz: iu(G.Z0), cand: (i, j) => { const k = j * G.W + i; return Z[k] && !no[k] ? h[k] : NaN; }, corner, steep: k => steep[k], apart: 1.2 * U, tol: TOL, max: 160000 });
let inside = 0; for (const d of tin.dom) inside += d; say(`${inside} triangles, ${tin.x.length} vertices${R.left ? `, still ${R.left.toFixed(2)} m off` : ''}`);

// ---- 7. the water, each piece at its own level: the ponds, a little wider than wet (their banks cut them), and the ditches
const pond = grow(POND, G.W, G.H, 3), water = []; { const [lab, size] = parts(pond, G.W, G.H), hs = size.map(() => []); for (let k = 0; k < NN; k++) if (WN[k] && Z[k]) hs[lab[k]].push(WH[k] / WN[k]);
  for (let id = 1; id < size.length; id++) { if (size[id] < 160 || hs[id].length < 12) { for (let k = 0; k < NN; k++) if (lab[k] === id) pond[k] = 0; } }
  for (const r of outlines(pond, G.W, G.H, 0.9)) { const k = Math.round(r[1] + 0.5) * G.W + Math.round(r[0] + 0.5); let id = 0; for (const q of [k, k - 1, k - G.W, k - G.W - 1]) id ||= lab[q]; if (area(r) > 0 && id) water.push([Math.round(med(hs[id]) * 100), ...r.map((v, i) => Math.round((i & 1 ? G.Z0 + v * G.st : G.X0 + v * G.st) * 10))]); } }
for (const d of DITCH) { const l = beside(d.p, d.hw + 0.35), r = beside(d.p, -d.hw - 0.35).reverse(); water.push([Math.round(d.lvl * 100), ...[...l, ...r].flat().map(v => Math.round(v * 10))]); }
say(`${water.length} waters`);

// ---- 8. the file
const mesh = { x: [], z: [], h: [], t: [] }, ids = new Map(); for (let t = 0; t < tin.dom.length; t++) if (tin.dom[t]) for (let e = 0; e < 3; e++) { const v = tin.tv[3 * t + e], hh = Math.round(corner(t, e) * 100), key = `${v} ${hh}`; let id = ids.get(key); if (id === undefined) { ids.set(key, id = mesh.x.length); mesh.x.push(tin.x[v]); mesh.z.push(tin.z[v]); mesh.h.push(hh); } mesh.t.push(id); }
function encode(M, x0, z0, h0) {
  const nv = M.x.length, nt = M.t.length / 3, out = [], num = v => { while (v >= DIGITS) { out.push(ALPHA[DIGITS + v % DIGITS]); v = Math.floor(v / DIGITS); } out.push(ALPHA[v]); }, diff = v => num(v < 0 ? -2 * v - 1 : 2 * v);
  const by = new Map(); for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) by.set(M.t[3 * t + e] * nv + M.t[3 * t + (e + 1) % 3], t);
  const id = new Int32Array(nv).fill(-1), done = new Uint8Array(nt); let n = 0, l = [0, 0, 0];
  const at = v => [M.x[v] - x0, M.z[v] - z0, M.h[v] - h0], put = (v, p) => { const a = at(v); for (let k = 0; k < 3; k++) diff(a[k] - p[k]); id[v] = n++; }, sides = new Set(), open = [], tri = (a, b, c) => { for (const s of [[a, b, c], [b, c, a], [c, a, b]]) { sides.add(s[0] * nv + s[1]); open.push(s); } };
  for (let s = 0; s < nt; s++) { if (done[s]) continue; done[s] = 1; const S = [M.t[3 * s], M.t[3 * s + 1], M.t[3 * s + 2]]; for (const v of S) { if (id[v] < 0) { num(0); put(v, l); } else num(n - id[v]); l = at(v); } tri(...S);
    while (open.length) { const [a, b, c] = open.pop(); if (sides.has(b * nv + a)) continue; const t = by.get(b * nv + a); if (t === undefined) { num(0); continue; } done[t] = 1; const v = M.t[3 * t] + M.t[3 * t + 1] + M.t[3 * t + 2] - a - b;
      if (id[v] < 0) { num(1); const A = at(a), D = at(b), E = at(c); put(v, [0, 1, 2].map(k => A[k] + D[k] - E[k])); } else num(n - id[v] + 1); tri(b, a, v); } }
  return { n: [n, nt], t: out.join('') };
}
const H0 = 80, enc = encode(mesh, OX, OZ, H0 * 100), rows = []; { const ks = [...set.keys()].sort((a, b) => a - b); for (let i = 0; i < ks.length;) { let j = i; while (j + 1 < ks.length && ks[j + 1] === ks[j] + 1 && (ks[j + 1] % nx)) j++; const r = [(ks[i] / nx) | 0, ks[i] % nx, base[ks[i]]]; for (let k = i + 1; k <= j; k++) r.push(base[ks[k]] - base[ks[k - 1]]); rows.push(r); i = j + 1; } }
const LAND = { u: U, x0: OX / U, z0: OZ / U, h0: H0, n: enc.n, water, base: rows, t: enc.t }, back = landIndex(decodeLand(LAND));
{ let s = 0, m = 0; for (let k = 0; k < NN; k += 97) if (Z[k] && !no[k]) { const v = back.at(G.X0 + (k % G.W) * G.st, G.Z0 + ((k / G.W) | 0) * G.st); if (v === v && h[k] === h[k]) { s += Math.abs(v - h[k]); m++; } } say(`read back: ${back.nt} triangles, ${back.walls.length} pieces of wall, ${back.rim.length / 2} sides at the rim, off by ${(s / m * 100).toFixed(1)} cm on average`); }
fs.writeFileSync(path.resolve(outFile), `/* The earthworks of the Dinaburg fortress: LGIA lidar (Digitālā augstuma modeļa pamatdati, CC0), tools/fort-relief.mjs; read by src/fortress/relief.mjs */\nwindow.FORT_LAND = ${JSON.stringify(LAND)};\n`);
say(`${outFile}: ${(fs.statSync(path.resolve(outFile)).size / 1024).toFixed(0)} KB (triangles ${(enc.t.length / 1024).toFixed(0)}, grid ${(JSON.stringify(rows).length / 1024).toFixed(0)}, water ${(JSON.stringify(water).length / 1024).toFixed(0)})`);
if (DEBUG) { const o = []; for (let t = 0; t < tin.dom.length; t++) if (tin.dom[t]) for (let e = 0; e < 3; e++) { const v = tin.tv[3 * t + e]; o.push(tin.x[v] / U, tin.z[v] / U, corner(t, e)); } fs.writeFileSync(path.join(cache, 'tin.bin'), Buffer.from(Float32Array.from(o).buffer)); }
if (DEBUG) { fs.writeFileSync(path.join(cache, 'zone.bin'), Z); fs.writeFileSync(path.join(cache, 'zone.json'), JSON.stringify({ roads, blocks, gates })); }
if (DEBUG) { fs.writeFileSync(path.join(cache, 'walls.json'), JSON.stringify({ lines, walls })); fs.writeFileSync(path.join(cache, 'lattice.bin'), Buffer.from(L.h.buffer)); }
