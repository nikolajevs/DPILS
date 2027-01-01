import { HX, HY } from '../core/env.js';
import { TERR, terrainH, walkLift } from './terrain.js';
import { walkH } from './walkgrid.js';

/* The carriageway as a height field, like groundSurf for the grass. The asphalt is densified to 0.15 m of the heights
   while the ground layers sag under them on a crest by up to 0.35 m, and the asphalt writes no depth: a skirt footed on
   the drawn ground beside a carriageway stands a third of a metre below the road it meets, and its whole face paints
   over the asphalt as a concrete wall — the kerb blocks and half-metre kerbs of Lielā iela in Grīva. Where a skirt edge
   meets a carriageway its foot follows the road surface instead, a hand below it; over grass it keeps the drawn ground.
   The same index gives car tyres the height of the rendered asphalt between its vertices. */
let RS = null;
function buildRoadSurf(b) {
  if (!TERR.on || !b.ni) return;
  const n = b.ni / 3, P = b.pos, S = 32, NX = Math.ceil(2 * HX / S) + 1, NZ = Math.ceil(2 * HY / S) + 1;
  /* heights per triangle corner, in triangle order: the builder is indexed, its triangle t owns vertices idx[3t..],
     not 3t.. — reading H[3t] of a per-vertex array gave the feet of the skirts strangers' heights (wedges and gaps at
     every junction) and, past the array's end, NaN: whole skirt triangles vanished from the kerb line */
  const H = new Float32Array(n * 3);
  const D = new Float32Array(n * 10), cnt = new Int32Array(NX * NZ + 1);
  for (let t = 0; t < n; t++) {
    const a = b.idx[3 * t], c = b.idx[3 * t + 1], d = b.idx[3 * t + 2], k = t * 10;
    H[3 * t] = P[3 * a + 1] + terrainH(P[3 * a], P[3 * a + 2]);
    H[3 * t + 1] = P[3 * c + 1] + terrainH(P[3 * c], P[3 * c + 2]);
    H[3 * t + 2] = P[3 * d + 1] + terrainH(P[3 * d], P[3 * d + 2]);
    const ax = P[3 * a], az = P[3 * a + 2], bx = P[3 * c], bz = P[3 * c + 2], cx = P[3 * d], cz = P[3 * d + 2];
    D[k] = ax; D[k + 1] = az; D[k + 2] = bx; D[k + 3] = bz; D[k + 4] = cx; D[k + 5] = cz;
    D[k + 6] = Math.min(ax, bx, cx); D[k + 7] = Math.min(az, bz, cz); D[k + 8] = Math.max(ax, bx, cx); D[k + 9] = Math.max(az, bz, cz);
    for (let j = Math.max(0, Math.floor((D[k + 7] + HY) / S)); j <= Math.min(NZ - 1, Math.floor((D[k + 9] + HY) / S)); j++)
      for (let i = Math.max(0, Math.floor((D[k + 6] + HX) / S)); i <= Math.min(NX - 1, Math.floor((D[k + 8] + HX) / S)); i++) cnt[j * NX + i + 1]++;
  }
  for (let c = 0; c < NX * NZ; c++) cnt[c + 1] += cnt[c];
  const idx = new Int32Array(cnt[NX * NZ]), cur = cnt.slice(0, NX * NZ);
  for (let t = 0; t < n; t++) {
    const k = t * 10;
    for (let j = Math.max(0, Math.floor((D[k + 7] + HY) / S)); j <= Math.min(NZ - 1, Math.floor((D[k + 9] + HY) / S)); j++)
      for (let i = Math.max(0, Math.floor((D[k + 6] + HX) / S)); i <= Math.min(NX - 1, Math.floor((D[k + 8] + HX) / S)); i++) idx[cur[j * NX + i]++] = t;
  }
  RS = { D, H, idx, cnt, NX, NZ, S, sheet: sheetsOf(b.idx, n, P.length / 3), rims: new Map() };
}
// the sheet of every triangle: the triangles that hang together by their vertices — one street, as it was laid
function sheetsOf(idx, n, verts) {
  const up = new Int32Array(verts).map((_, v) => v), root = v => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; };
  for (let t = 0; t < n; t++) { const a = root(idx[3 * t]); up[root(idx[3 * t + 1])] = a; up[root(idx[3 * t + 2])] = a; }
  const sheet = new Int32Array(n); for (let t = 0; t < n; t++) sheet[t] = root(idx[3 * t]); return sheet;
}
/* Where two streets meet, their sheets of asphalt lie one over the other. Each is laid on the ground at its own vertices
   and runs straight between them, so the two are up to 20 cm apart, and nothing shows it: the asphalt writes no depth,
   the last one laid is seen. A wheel that took the nearer of the two jumped from one to the other in the middle of the
   crossing as onto a kerb — the swarm (tools/road-swarm.mjs) found 1100 such steps of more than 6 cm. So between the
   sheets the wheel rolls on their mean, each weighed by how far the point lies inside its rim: a sheet comes in from
   nothing at its own rim, and the ground under the wheel has no edge.
   rimsOf: the rims of the sheets in a cell of the index, [x1, z1, x2, z2, sheet]: the edges one triangle only has. An edge
   that touches the cell has both its triangles in the list of the cell. Made when a wheel first comes there. */
const SEAM = 0.01, RIM = 6;   // sheets this close are one; a rim farther than RIM does not matter
function rimsOf(cell) {
  const { D, idx, cnt, sheet, rims } = RS; let r = rims.get(cell); if (r) return r;
  const once = new Map();
  for (let q = cnt[cell]; q < cnt[cell + 1]; q++) {
    const t = idx[q], k = t * 10;
    for (let e = 0; e < 3; e++) {
      const a = k + 2 * e, b = k + 2 * ((e + 1) % 3), first = D[a] < D[b] || D[a] === D[b] && D[a + 1] < D[b + 1], i = first ? a : b, j = first ? b : a;
      const key = `${sheet[t]},${D[i]},${D[i + 1]},${D[j]},${D[j + 1]}`; once.set(key, once.has(key) ? null : [D[i], D[i + 1], D[j], D[j + 1], sheet[t]]);
    }
  }
  r = []; for (const e of once.values()) if (e) r.push(...e);
  rims.set(cell, r = Float64Array.from(r)); return r;
}
// how far the point lies inside the rim of a sheet, RIM at most
function inRim(px, pz, of) {
  const { NX, NZ, S } = RS; let best = RIM * RIM;
  for (let j = Math.max(0, Math.floor((pz - RIM + HY) / S)); j <= Math.min(NZ - 1, Math.floor((pz + RIM + HY) / S)); j++)
    for (let i = Math.max(0, Math.floor((px - RIM + HX) / S)); i <= Math.min(NX - 1, Math.floor((px + RIM + HX) / S)); i++) {
      const r = rimsOf(j * NX + i);
      for (let k = 0; k < r.length; k += 5) {
        if (r[k + 4] !== of) continue;
        const ax = r[k], az = r[k + 1], dx = r[k + 2] - ax, dz = r[k + 3] - az, l2 = dx * dx + dz * dz;
        let t = l2 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + t * dx - px, ez = az + t * dz - pz, d = ex * ex + ez * ez; if (d < best) best = d;
      }
    }
  return Math.sqrt(best);
}
const hitS = [], hitH = [], hitD = [];   // the sheets over a point: their numbers, heights, how far from the level asked for
function between(px, pz, n) {
  let sum = 0, w = 0; for (let k = 0; k < n; k++) { const q = inRim(px, pz, hitS[k]) + 1e-4; w += q; sum += q * hitH[k]; }
  return sum / w;
}
// Absolute height of the asphalt. At crossings on two levels, stay on the deck selected by walkLift.
function roadHeightAt(px, pz, level = null) {
  if (!RS) return null;
  const { D, H, idx, cnt, sheet, NX, NZ, S } = RS;
  const i = Math.floor((px + HX) / S), j = Math.floor((pz + HY) / S);
  if (i < 0 || j < 0 || i >= NX || j >= NZ) return null;
  const cell = j * NX + i;
  let n = 0, lo = Infinity, hi = -Infinity;
  for (let q = cnt[cell]; q < cnt[cell + 1]; q++) {
    const t = idx[q], k = t * 10;
    if (px < D[k + 6] || pz < D[k + 7] || px > D[k + 8] || pz > D[k + 9]) continue;
    const ax = D[k], az = D[k + 1], bx = D[k + 2], bz = D[k + 3], cx = D[k + 4], cz = D[k + 5];
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(det) < 1e-9) continue;
    const u = ((px - ax) * (cz - az) - (cx - ax) * (pz - az)) / det, v = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) / det;
    if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
    const a = t * 3, h = H[a] + u * (H[a + 1] - H[a]) + v * (H[a + 2] - H[a]);
    if (level === null) return h;
    const d = Math.abs(h - level); if (d >= 0.4) continue;   // the road chords follow the terrain to about 0.15 m
    let m = 0; while (m < n && hitS[m] !== sheet[t]) m++;
    if (m < n && d >= hitD[m]) continue;   // a sheet folded over itself in a bend: its nearer leaf
    hitS[m] = sheet[t]; hitH[m] = h; hitD[m] = d; if (m === n) n++;
  }
  if (!n) return null;
  for (let m = 0; m < n; m++) { lo = Math.min(lo, hitH[m]); hi = Math.max(hi, hitH[m]); }
  return n === 1 ? hitH[0] : hi - lo < SEAM ? (lo + hi) / 2 : between(px, pz, n);
}
function wheelGround(x, z, prev) {
  const level = walkLift(x, z, prev);
  if (!RS || walkH(x, z) > 0) return level;   // raised pavement, platforms and steps have their own surface
  return roadHeightAt(x, z, level) ?? level;
}
/* The drawn top under a point, for the contact shade of a car (src/game/car-contact.js): wheelGround's surface, and
   between the asphalt and a pavement, where neither is drawn, the kerb stone. It stands CH = 0.15 astride its line
   0.08 m behind the road edge (src/world/streets.js), 2 cm above the pavement slab (WH = 0.13), so a point with a
   pavement a hand's width on one side and the asphalt on the other is on its top. shadeKind tells what the last point
   was: 0 the ground, 1 the asphalt, 2 a pavement, 3 a kerb. */
let shadeKind = 0;
const KERB_REACH = 0.2, KERB_PROUD = 0.02, AXES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function shadeGround(x, z, prev) {
  const level = walkLift(x, z, prev);
  if (walkH(x, z) > 0) { shadeKind = 2; return level; }
  const road = roadHeightAt(x, z, level);
  if (road !== null) { shadeKind = 1; return road; }
  for (const [dx, dz] of AXES) {
    const wx = x + dx * KERB_REACH, wz = z + dz * KERB_REACH;
    if (walkH(wx, wz) > 0 && roadHeightAt(x - dx * KERB_REACH, z - dz * KERB_REACH, level) !== null) { shadeKind = 3; return walkLift(wx, wz, prev) + KERB_PROUD; }
  }
  shadeKind = 0;
  return level;
}

export { buildRoadSurf, roadHeightAt, shadeGround, shadeKind, wheelGround };
