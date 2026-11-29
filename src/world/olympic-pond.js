import * as THREE from 'three';
import { C } from '../core/env.js';
import { GB, polyA } from '../core/geometry.js';
import { dec, hb, pip, sh } from '../core/util.js';
import { scene } from '../render/renderer.js';
import { OC_BODY, OC_F } from '../buildings/passage-holes.mjs';
import { COL } from './data.js';
import { DEM } from './olympic-pond-dem.js';
import { TERR, terrainH } from './terrain.js';   // a cycle: used at run time only

/* ---------- the pond of Olimpiskais centrs ----------
   Along the north side of the centre a pond lies in steep banks: a basin under the concrete drum, a narrow channel
   under a footbridge, a larger basin to the east. The lidar (LGIA, 2017) has its water at 90.27 m, the plaza at the
   doors at 92.5 m, the banks round it at 92.0–92.5 m falling to the water over 3–4 m, and the deck of the footbridge
   at 91.9 m. The 20 m grid of terrain.js smoothed all that into a shallow dish a metre deep, the water up to the brim,
   the bridge on it. Here a fine patch of the terrain (src/world/terrain.js, PATCHES) lays out the lidar ground of the
   place (1 m, src/world/olympic-pond-dem.js, built by tools/fine-dem.js), on a 0.5 m grid:
   - the footprint of the centre stands level at the plaza; by the drum the ground falls to the water right at its
     outline, where the retaining wall under the railing stands in the water (src/landmarks/olympic-center.js: the floor
     of the walkway over the half metre the drop takes inside the outline is laid level, and walked on as a deck);
   - the ends of the footbridge stand level at its deck;
   - over the last 10 m of the box the patch fades into the grid.
   The water lies at the lowest ground round it (waterLevel): the patch keeps the bed of the pond at the level of its
   surface. The footbridge (OSM, a footway on a bridge) is drawn here, after the photographs (Mapillary, 2020): a deck of
   the paving of the paths between low parapets of red-brown brick with a concrete coping, on concrete abutments. */
const OCP = { on: false, plaza: 0, water: 0, deck: 0 };
const PLAZA = 92.48, DECK = 91.9;   // above sea level: the plaza at the doors, the deck of the footbridge (lidar)
const BR = { A: [-1480.1, 343.9], B: [-1464.9, 357.6], HW: 1.0, WALL: 0.3 };   // the footbridge: its line, the inner face of a parapet, its thickness
const ocW = (u, v) => [OC_F[0] + u * OC_F[2] - v * OC_F[3], OC_F[1] + u * OC_F[3] + v * OC_F[2]];
const fss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const brLocal = (x, z) => { const [ax, az] = BR.A, dx = BR.B[0] - ax, dz = BR.B[1] - az, L = Math.hypot(dx, dz); return [((x - ax) * dx + (z - az) * dz) / L, ((x - ax) * -dz + (z - az) * dx) / L, L]; };

// the outline of the centre: how far a point is inside it (negative outside; far outside its box, -1e9)
const RING = OC_BODY.map(([u, v]) => ocW(u, v)), RB = [Math.min(...RING.map(p => p[0])) - 2, Math.min(...RING.map(p => p[1])) - 2, Math.max(...RING.map(p => p[0])) + 2, Math.max(...RING.map(p => p[1])) + 2];
function inside(x, z) {
  if (x < RB[0] || x > RB[2] || z < RB[1] || z > RB[3]) return -1e9;
  let c = false, d = 1e9;
  for (let i = 0, j = RING.length - 1; i < RING.length; j = i++) { const [xi, zi] = RING[i], [xj, zj] = RING[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
    const ex = xj - xi, ez = zj - zi, t = Math.max(0, Math.min(1, ((x - xi) * ex + (z - zi) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(x - xi - ex * t, z - zi - ez * t)); }
  return c ? d : -d;
}

/* Called by terrainInit once the grid is final (base: the height terrain.js counts its decimetres from): the patch. */
function ocPondPatch(base) {
  const bin = atob(DEM.h), N = DEM.nx * DEM.nz, D = new Float32Array(N), off = base + TERR.ref;
  for (let k = 0; k < N; k++) D[k] = DEM.base + bin.charCodeAt(k) * DEM.step - off;
  OCP.plaza = PLAZA - off; OCP.water = DEM.water - off; OCP.deck = DECK - off;
  const dem = (x, z) => {   // bilinear between the centres of the cells
    const gx = Math.max(0, Math.min(DEM.nx - 1.001, x - DEM.x0 - 0.5)), gz = Math.max(0, Math.min(DEM.nz - 1.001, z - DEM.z0 - 0.5)), i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * DEM.nx + i;
    return (D[k] * (1 - fx) + D[k + 1] * fx) * (1 - fz) + (D[k + DEM.nx] * (1 - fx) + D[k + DEM.nx + 1] * fx) * fz; };
  const S = 0.5, X0 = DEM.x0 + 1, Z0 = DEM.z0 + 1, nx = Math.round((DEM.nx - 2) / S) + 1, nz = Math.round((DEM.nz - 2) / S) + 1, X1 = X0 + (nx - 1) * S, Z1 = Z0 + (nz - 1) * S, d = new Float32Array(nx * nz);
  // the water of the city in the box: inside its outline the low margins (reeds, mud: under 0.45 m over the surface) are
  // the bed, so the water fills them; the higher banks the outline takes in stay (ground.js draws no water over them)
  const water = C.a.filter(a => a[0] === 0).map(a => dec(a[1])).filter(r => { for (let k = 0; k < r.length; k += 2) if (r[k] > X0 && r[k] < X1 && r[k + 1] > Z0 && r[k + 1] < Z1) return true; return false; });
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = X0 + i * S, z = Z0 + j * S; let h = dem(x, z);
    if (h < OCP.water + 0.45 && water.some(r => pip(x, z, r))) h = OCP.water;
    if (inside(x, z) >= 0) h = OCP.plaza;
    const [s, q, L] = brLocal(x, z), ws = s < 0.5 ? 1 - fss((-s - 1) / 3) : s > L - 0.5 ? 1 - fss((s - L - 1) / 3) : 0;
    if (ws > 0) h += (OCP.deck - h) * ws * (1 - fss((Math.abs(q) - 1.8) / 2.2));
    const w = fss(Math.min(x - X0, X1 - x, z - Z0, Z1 - z) / 10);
    d[j * nx + i] = (h - terrainH(x, z)) * w;
  }
  OCP.on = true;
  // the depth grids under it (src/world/ground.js): the deep one at 1 m and over the water too, the top one of its own
  // 0.25 m under the ground, neither across the retaining wall of the drum
  return { x0: X0, z0: Z0, s: S, nx, nz, d, ds: 1, dm: 0.4, bed: true, tc: 0.25, skip: (x, z) => inside(x, z) > -1 };
}

// the footbridge's line in citydata.js: streets.js lays its paving on the deck and leaves the rest to lmPondBridge
const pondBridgeLine = pts => { const n = pts.length >> 1; if (n < 2) return false; const e = [pts[0], pts[1], pts[2 * n - 2], pts[2 * n - 1]];
  return Math.hypot(e[0] - BR.A[0], e[1] - BR.A[1]) + Math.hypot(e[2] - BR.B[0], e[3] - BR.B[1]) < 2 || Math.hypot(e[0] - BR.B[0], e[1] - BR.B[1]) + Math.hypot(e[2] - BR.A[0], e[3] - BR.A[1]) < 2; };

/* The footbridge: a concrete slab under the paving, brick parapets with a coping on both sides, an abutment at each end
   down to the ground, its wings back into the bank. Drawn without a shift (STATE.GBC null): y over the ground at each
   vertex, made absolute from the deck. */
function lmPondBridge(G) {
  if (!OCP.on) return;
  const [ax, az] = BR.A, [, , L] = brLocal(...BR.B), tx = (BR.B[0] - ax) / L, tz = (BR.B[1] - az) / L, nx = -tz, nz = tx;
  const P = (s, q, y) => { const x = ax + tx * s + nx * q, z = az + tz * s + nz * q; return [x, y - terrainH(x, z), z]; };   // y: absolute (above the reference)
  const quad = (a, b, c, d, col, N) => polyA(G, [a, b, c, d], col, N[0], N[1], N[2]);
  const BRICK = hb('#7d4636'), COPE = hb('#b4b0a8'), CON = hb('#a19d95'), Y = OCP.deck, H = 0.92, T = 0.45, Q0 = BR.HW, Q1 = BR.HW + BR.WALL;
  const SEG = 8, ds = L / SEG;
  for (let k = 0; k < SEG; k++) {
    const s0 = k * ds, s1 = s0 + ds;
    for (const sd of [-1, 1]) {
      const a = Q0 * sd, b = Q1 * sd, o = [nx * sd, 0, nz * sd], in_ = [-nx * sd, 0, -nz * sd], c = sh(BRICK, 0.94 + ((k * 7 + (sd > 0 ? 3 : 0)) % 5) * 0.03);
      quad(P(s0, b, Y - T), P(s1, b, Y - T), P(s1, b, Y + H), P(s0, b, Y + H), c, o);        // the outer face, down over the slab
      quad(P(s1, a, Y), P(s0, a, Y), P(s0, a, Y + H), P(s1, a, Y + H), c, in_);               // the inner face
      quad(P(s0, a - 0.05 * sd, Y + H), P(s1, a - 0.05 * sd, Y + H), P(s1, b + 0.05 * sd, Y + H), P(s0, b + 0.05 * sd, Y + H), COPE, [0, 1, 0]);   // the coping
      quad(P(s0, a - 0.05 * sd, Y + H + 0.07), P(s1, a - 0.05 * sd, Y + H + 0.07), P(s1, b + 0.05 * sd, Y + H + 0.07), P(s0, b + 0.05 * sd, Y + H + 0.07), sh(COPE, 1.05), [0, 1, 0]);
      for (const qq of [a - 0.05 * sd, b + 0.05 * sd]) quad(P(s0, qq, Y + H), P(s1, qq, Y + H), P(s1, qq, Y + H + 0.07), P(s0, qq, Y + H + 0.07), COPE, qq === a - 0.05 * sd ? in_ : o);
      const A = P(s0, (Q0 + Q1) / 2 * sd, Y), B = P(s1, (Q0 + Q1) / 2 * sd, Y); COL.add(A[0], A[2], B[0], B[2], BR.WALL / 2, 0);
    }
    quad(P(s1, -Q1, Y - T), P(s0, -Q1, Y - T), P(s0, Q1, Y - T), P(s1, Q1, Y - T), sh(CON, 0.75), [0, -1, 0]);   // the underside
  }
  // the paving of the deck does not write depth (the ground layers do not): a copy of the deck that does keeps the water
  // under the bridge from painting itself over it (a metre past its ends too, over the level ground at them)
  { const b = new GB(false); polyA(b, [P(-1, -Q1, Y - 0.01), P(L + 1, -Q1, Y - 0.01), P(L + 1, Q1, Y - 0.01), P(-1, Q1, Y - 0.01)], CON, 0, 1, 0);
    const m = b.mesh(new THREE.MeshBasicMaterial({ colorWrite: false })); if (m) { m.renderOrder = -36; m.frustumCulled = false; scene.add(m); } }
  for (const sd of [-1, 1]) for (const [s, N] of [[0, [-tx, 0, -tz]], [L, [tx, 0, tz]]]) quad(P(s, Q0 * sd, Y), P(s, Q1 * sd, Y), P(s, Q1 * sd, Y + H), P(s, Q0 * sd, Y + H), sh(BRICK, 0.97), N);   // the ends of the parapets
  // the abutments: a concrete wall across each end facing the water, from under the slab down to the ground before it
  for (const [s, dir] of [[0.4, 1], [L - 0.4, -1]]) {
    const foot = qq => { const ss = s + dir * 0.6, x = ax + tx * ss + nx * qq, z = az + tz * ss + nz * qq; return Math.min(Y - T, terrainH(x, z) - 0.3); };
    for (let m = 0; m < 4; m++) { const q0 = -Q1 - 0.2 + m * (2 * Q1 + 0.4) / 4, q1 = q0 + (2 * Q1 + 0.4) / 4;
      quad(P(s, q0, foot(q0)), P(s, q1, foot(q1)), P(s, q1, Y - T + 0.01), P(s, q0, Y - T + 0.01), CON, [tx * dir, 0, tz * dir]); }
  }
}

export { OCP, lmPondBridge, ocPondPatch, pondBridgeLine };
