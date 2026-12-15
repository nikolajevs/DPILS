import { box, polyA } from '../core/geometry.js';
import { hb, pip, sh } from '../core/util.js';
import { COL } from '../world/data.js';
import { terrainH, TERR } from '../world/terrain.js';
import { flatPlain } from './walls.js';
import { wallTopSet } from './roofs.js';
import { WALL_T, edgeGaps, hallWalls, solidParts, whOpen } from './warehouses.mjs';
import { floorAdd } from './wh-floor.js';

/* ---------- the halls drawn hollow (the plan: src/buildings/warehouses.mjs) ----------
   buildings.js draws the facade of a hall as of any house, but leaves its openings out (edgeGaps); here the rest: the
   inner face of the walls, the reveals of the openings, the floor, the ceiling under the roof, the rolled-up shutters
   over the gates, the racks and the crates, and the walking collision of it all (COL). The floor is level at the
   highest ground inside: the walk stands on it (wh-floor.js → walkLift), the ground never shows through. */

const WALL_IN = hb('#a3a49e'), FLOOR = hb('#7f7d77'), CEIL_C = hb('#9a9c9e'), REVEAL = hb('#8e8c86'), SHUTTER = hb('#8d9295');
const RACK = hb('#2f5d8a'), BEAM = hb('#c8642a'), CARGO = [hb('#b08a5a'), hb('#c4a06c'), hb('#d9d6cc'), hb('#8f6f47')], WOOD = hb('#9a7448'), PALLET = hb('#a88a5c'), SACK = hb('#d2cbb6');

// the floor of the hall: the highest ground inside (on the ring and on a 3 m grid), absolute, never under gb + 0.06
function floorLevel(plan, gb) {
  if (!TERR.on) return 0.06;
  const r = plan.inner; let hi = -1e9, x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (let i = 0; i < r.length; i += 2) { hi = Math.max(hi, terrainH(r[i], r[i + 1])); x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
  for (let x = x0 + 1.5; x < x1; x += 3) for (let z = z0 + 1.5; z < z1; z += 3) if (pip(x, z, r)) hi = Math.max(hi, terrainH(x, z));
  return Math.max(hi + 0.03, gb + 0.06);
}

// the walking collision of the hall instead of its plain outline (in the house's range of COL: roofSet tops it)
function hallCollision(plan) { for (const w of hallWalls(plan)) COL.add(w[0], w[1], w[2], w[3], 0, 0); }

/* Everything inside. G, D: the sets of the tile (main, detail); gb: the level the house stands at (absolute); h: its
   walls (over gb); b: its BLD entry, given wh here. Heights below are over gb, as the builder draws. */
function drawHall(plan, G, D, gb, h, b, fa) {
  const fy = fa - gb, r = plan.inner, n = r.length >> 1, yc = h - 0.02;
  // the inner face of the walls, open at the openings: the lintel over each
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x1 = r[2 * i], z1 = r[2 * i + 1], x2 = r[2 * j], z2 = r[2 * j + 1], L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.02) continue;
    const tx = (x2 - x1) / L, tz = (z2 - z1) / L, nx = tz, nz = -tx, g = edgeGaps(plan.doors, x1, z1, x2, z2, L, fy, true), P = (s, y) => [x1 + tx * s, y, z1 + tz * s];
    for (const [s0, s1] of g ? solidParts(g, L) : [[0, L]]) polyA(G.plain, [P(s0, fy), P(s1, fy), P(s1, yc), P(s0, yc)], WALL_IN, -nx, 0, -nz);
    if (g) for (const q of g) polyA(G.plain, [P(q.s0, q.top), P(q.s1, q.top), P(q.s1, yc), P(q.s0, yc)], WALL_IN, -nx, 0, -nz);
  }
  flatPlain(G.plain, [r], fy, FLOOR, false);
  flatPlain(G.plain, [r], yc, CEIL_C, true);
  // the reveals of the openings: the jambs and the head, the shutter rolled up over a gate
  for (const d of plan.doors) {
    const top = fy + d.ht, P = (s, v, y) => [d.x + d.tx * s + d.nx * v, y, d.z + d.tz * s + d.nz * v], W = d.w / 2;
    polyA(G.plain, [P(-W, 0.02, 0), P(-W, -WALL_T, 0), P(-W, -WALL_T, top), P(-W, 0.02, top)], REVEAL, d.tx, 0, d.tz);
    polyA(G.plain, [P(W, 0.02, 0), P(W, -WALL_T, 0), P(W, -WALL_T, top), P(W, 0.02, top)], REVEAL, -d.tx, 0, -d.tz);
    polyA(G.plain, [P(-W, 0.02, top), P(W, 0.02, top), P(W, -WALL_T, top), P(-W, -WALL_T, top)], REVEAL, 0, -1, 0);
    polyA(G.plain, [P(-W, 0.02, 0.02), P(W, 0.02, 0.02), P(W, -WALL_T, fy), P(-W, -WALL_T, fy)], FLOOR, 0, 1, 0);   // the threshold up to the floor
    if (d.gate) box(D.plain, d.x + d.nx * 0.22, d.z + d.nz * 0.22, d.tx, d.tz, W + 0.15, 0.2, top, top + 0.45, SHUTTER);
  }
  // the props
  for (let k = 0; k < plan.props.length; k++) {
    const p = plan.props[k], { cx, cz, ux, uz, ha, hb: hw, ht } = p, seed = (plan.id * 31 + k) >>> 0, R = q => ((Math.sin(seed * 12.9898 + q * 78.233) * 43758.5453) % 1 + 1) % 1;
    if (p.kind === 0) {   // a rack: two end frames, the shelves on orange beams, cargo on all but the top one
      for (const s of [-1, 1]) box(D.plain, cx + ux * s * (ha - 0.05), cz + uz * s * (ha - 0.05), ux, uz, 0.05, hw, fy, fy + ht, RACK);
      const lv = Math.max(2, Math.round(ht / 1.1));
      for (let l = 0; l <= lv; l++) {
        const y = fy + 0.12 + (ht - 0.18) * l / lv;
        box(D.plain, cx, cz, ux, uz, ha - 0.1, hw, y, y + 0.06, BEAM);
        if (l < lv) for (let c = 0; c < 3; c++) { if (R(l * 5 + c) < 0.25) continue; const u = (c - 1) * (ha - 0.1) * 0.66, bh = Math.min(0.85, (ht - 0.18) / lv - 0.15) * (0.6 + R(l * 7 + c) * 0.4);
          box(D.plain, cx + ux * u, cz + uz * u, ux, uz, (ha - 0.1) * 0.3, hw - 0.06, y + 0.06, y + 0.06 + bh, CARGO[Math.floor(R(l * 3 + c + 9) * 4)]); }
      }
    } else if (p.kind === 1) {   // a stack of crates, each layer a little turned
      const layers = Math.round(ht / 0.55);
      for (let l = 0; l < layers; l++) { const a = (R(l) - 0.5) * 0.12, cu = Math.cos(a), su = Math.sin(a), y = fy + l * 0.55 + (l ? 0 : 0);
        box(D.plain, cx, cz, ux * cu - uz * su, uz * cu + ux * su, ha - 0.02 * l, hw - 0.02 * l, y, y + 0.53, sh(WOOD, 0.9 + R(l + 3) * 0.2)); }
    } else {   // pallets of sacks
      box(D.plain, cx, cz, ux, uz, ha, hw, fy, fy + 0.15, PALLET, false);
      box(D.plain, cx, cz, ux, uz, ha - 0.05, hw - 0.05, fy + 0.15, fy + ht, SACK);
    }
    // the walk: a prop is a wall up to its top (a body jumps onto it, roofs.js roofLift stands it there)
    const vx = -uz, vz = ux, c0 = COL.s.length / 6, Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, s]) => [cx + ux * a * ha + vx * s * hw, cz + uz * a * ha + vz * s * hw]);
    for (let q = 0; q < 4; q++) { const A = Q[q], B = Q[(q + 1) % 4]; COL.add(A[0], A[1], B[0], B[1], 0, 0); }
    wallTopSet(c0, COL.s.length / 6, fa + ht);
  }
  b.wh = whOpen(plan, fa, h - fy);
  floorAdd(plan.inner, fa, plan.doors, fy, gb);
}

export { drawHall, floorLevel, hallCollision };
