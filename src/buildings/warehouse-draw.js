import { box, polyA } from '../core/geometry.js';
import { hb, obb, offsetRing, pip, rnd, sh, triangulate } from '../core/util.js';
import { ROUGH } from '../world/palette.js';
import { COL } from '../world/data.js';
import { terrainH, TERR } from '../world/terrain.js';
import { flatRoof, wallQuad } from './walls.js';
import { wallTopSet } from './roofs.js';
import { WALL_T, edgeGaps, hallWalls, solidParts, whOpen } from './warehouses.mjs';
import { floorAdd } from './wh-floor.js';
import { lateInside } from './house-draw.js';

/* ---------- the halls drawn hollow (the plan: src/buildings/warehouses.mjs) ----------
   buildings.js draws the facade of a hall as of any house, but leaves its openings out (edgeGaps); here the rest: the
   inner face of the walls, the reveals of the openings, the floor, the ceiling under the roof, the rolled-up shutters
   over the gates, the racks and the crates, and the walking collision of it all (COL). The floor is level at the
   highest ground inside: the walk stands on it (wh-floor.js → walkLift), the ground never shows through. */

const WALL_IN = [hb('#b9bcb8'), hb('#c9c3b4'), hb('#a9b3b0')], DADO = [hb('#5f6e69'), hb('#6a6458'), hb('#4f5f6e')], FLOOR = hb('#b8ad9b'), CEIL_C = hb('#eef0f2'), STEEL = hb('#5b6166'), LAMP = hb('#fbf8ee'), LINE_Y = hb('#d9b02a'), GUARD = hb('#e0b326'), DARK = hb('#2c2c2a'), REVEAL = hb('#8e8c86'), SHUTTER = hb('#8d9295');
const BLUE = hb('#3a6ea5'), GREY_C = hb('#7d8288'), RACK = hb('#2f5d8a'), BEAM = hb('#c8642a'), CARGO = [hb('#b08a5a'), hb('#c4a06c'), hb('#d9d6cc'), hb('#8f6f47')], WOOD = hb('#9a7448'), PALLET = hb('#a88a5c'), SACK = hb('#d2cbb6');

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

// a flat ceiling facing down: the seamed sheet steel of the roof atlas (2)
function ceiling(b, r, y, tint, seed) {
  const { flat, tris } = triangulate([r]), v = b.v, o = obb(r), ux = o ? o.ux : 1, uz = o ? o.uz : 0; b.ensure(flat.length / 2);
  for (let i = 0; i < flat.length; i += 2) { const x = flat[i], z = flat[i + 1]; b.vert(x, y, z, 0, -1, 0, tint, (z * ux - x * uz) / 3, (x * ux + z * uz) / 3, 2, seed, ROUGH[2]); }
  for (let i = 0; i < tris.length; i += 3) b.triDown(v + tris[i], v + tris[i + 1], v + tris[i + 2]);
}

/* Everything inside. G, D: the sets of the tile (main, detail); gb: the level the house stands at (absolute); h: its
   walls (over gb); b: its BLD entry, given wh here. Heights below are over gb, as the builder draws. */
function drawHall(plan, G, D, gb, h, b, fa) {
  const fy = fa - gb, r = plan.inner, n = r.length >> 1, yc = h - 0.02;
  /* the inner face of the walls, open at the openings, the lintel over each: the sheet steel or the concrete panels of
     the facade atlas laid blank (no windows), a painted dado a metre and a half high under them; the floor of cast
     concrete slabs, the ceiling of seamed sheet steel (the roof atlas) */
  const seed = Math.floor(rnd(plan.id, 9) * 255), rowIn = rnd(plan.id, 21) < 0.55 ? 6 : 10, pal = Math.floor(rnd(plan.id, 22) * 3), wc = WALL_IN[pal], dc = DADO[pal], yd = fy + 1.5;
  const wall = (P, s0, s1, y0, y1, nx, nz, L) => {   // drawn from s1 to s0: its face looks inward
    const a = P(s1, 0), e = P(s0, 0), U = L / 6, V = y => (y - fy) / (yc - fy);
    wallQuad(G.fac, a[0], a[2], e[0], e[2], y0, y1, -nx, -nz, y0 < yd - 0.01 ? dc : wc, U * (1 - s1 / L), U * (1 - s0 / L), V(y0), V(y1), rowIn, seed, 2);
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x1 = r[2 * i], z1 = r[2 * i + 1], x2 = r[2 * j], z2 = r[2 * j + 1], L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.02) continue;
    const tx = (x2 - x1) / L, tz = (z2 - z1) / L, nx = tz, nz = -tx, g = edgeGaps(plan.doors, x1, z1, x2, z2, L, fy, true), P = (s, y) => [x1 + tx * s, y, z1 + tz * s];
    for (const [s0, s1] of g ? solidParts(g, L) : [[0, L]]) { wall(P, s0, s1, fy, yd, nx, nz, L); wall(P, s0, s1, yd, yc, nx, nz, L); }
    if (g) for (const q of g) wall(P, q.s0, q.s1, q.top, yc, nx, nz, L);
  }
  flatRoof(G.roof, [r], fy, FLOOR, 0, seed);
  ceiling(G.roof, r, yc, CEIL_C, seed);
  // the inside (the walkway line, the trusses and the lamps, the props) is drawn near the eye only (house-draw.js lateInside)
  { let mx = 0, mz = 0; for (let i = 0; i < n; i++) { mx += r[2 * i] / n; mz += r[2 * i + 1] / n; } lateInside(mx, mz, B => hallInside(plan, B, fy, yc), gb); }
  // the reveals of the openings: the jambs and the head, the shutter rolled up over a gate
  for (const d of plan.doors) {
    const top = fy + d.ht, P = (s, v, y) => [d.x + d.tx * s + d.nx * v, y, d.z + d.tz * s + d.nz * v], W = d.w / 2;
    polyA(G.plain, [P(-W, 0.02, 0), P(-W, -WALL_T, 0), P(-W, -WALL_T, top), P(-W, 0.02, top)], REVEAL, d.tx, 0, d.tz);
    polyA(G.plain, [P(W, 0.02, 0), P(W, -WALL_T, 0), P(W, -WALL_T, top), P(W, 0.02, top)], REVEAL, -d.tx, 0, -d.tz);
    polyA(G.plain, [P(-W, 0.02, top), P(W, 0.02, top), P(W, -WALL_T, top), P(-W, -WALL_T, top)], REVEAL, 0, -1, 0);
    polyA(G.plain, [P(-W, 0.02, 0.02), P(W, 0.02, 0.02), P(W, -WALL_T, fy), P(-W, -WALL_T, fy)], FLOOR, 0, 1, 0);   // the threshold up to the floor
    if (d.gate) {   // the shutter rolled up over a gate, the striped guards at its corners, a lamp over it
      box(D.plain, d.x + d.nx * 0.22, d.z + d.nz * 0.22, d.tx, d.tz, W + 0.15, 0.2, top, top + 0.45, SHUTTER);
      for (const s of [-1, 1]) for (let q = 0; q < 4; q++) box(D.plain, d.x + d.tx * s * (W + 0.1) + d.nx * 0.08, d.z + d.tz * s * (W + 0.1) + d.nz * 0.08, d.tx, d.tz, 0.08, 0.07, q * 0.3, q * 0.3 + 0.3, q % 2 ? DARK : GUARD);
      box(D.plain, d.x + d.nx * 0.25, d.z + d.nz * 0.25, d.tx, d.tz, 0.25, 0.15, top + 0.7, top + 0.85, LAMP);
    } else {   // a canopy over a door, a lamp under it
      box(D.plain, d.x + d.nx * 0.5, d.z + d.nz * 0.5, d.tx, d.tz, W + 0.35, 0.5, top + 0.3, top + 0.42, SHUTTER);
      box(D.plain, d.x + d.nx * 0.2, d.z + d.nz * 0.2, d.tx, d.tz, 0.15, 0.1, top + 0.12, top + 0.27, LAMP);
    }
  }
  // the walk: a prop is a wall up to its top (a body jumps onto it, roofs.js roofLift stands it there)
  for (const p of plan.props) {
    const { cx, cz, ux, uz, ha, hb: hw, ht } = p;
    const vx = -uz, vz = ux, c0 = COL.s.length / 6, Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, s]) => [cx + ux * a * ha + vx * s * hw, cz + uz * a * ha + vz * s * hw]);
    for (let q = 0; q < 4; q++) { const A = Q[q], B = Q[(q + 1) % 4]; COL.add(A[0], A[1], B[0], B[1], 0, 0); }
    wallTopSet(c0, COL.s.length / 6, fa + ht);
  }
  b.wh = whOpen(plan, fa, h - fy);
  floorAdd(plan.inner, fa, plan.doors, fy, gb);
}

// the inside of a hall, into B (a cell of the insides, built near the eye): the walkway line a metre in from the walls,
// the roof trusses with their lamps, the racks, the crates and the sacks
function hallInside(plan, B, fy, yc) {
  const r = plan.inner, n = r.length >> 1;
  // the floor markings: a yellow walkway line a metre in from the walls
  const m0 = offsetRing(r, -1.0), m1 = offsetRing(r, -1.12);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; polyA(B, [[m0[2 * i], fy + 0.012, m0[2 * i + 1]], [m0[2 * j], fy + 0.012, m0[2 * j + 1]], [m1[2 * j], fy + 0.012, m1[2 * j + 1]], [m1[2 * i], fy + 0.012, m1[2 * i + 1]]], LINE_Y, 0, 1, 0); }
  // the roof trusses across the short side every 6 m, purlins along it, a row of lamps under every other truss
  const o = obb(r);
  if (o) {
    const vx = -o.uz, vz = o.ux, nt = Math.max(1, Math.floor(o.a * 2 / 6)), yb0 = yc - 0.55;
    for (let k = 0; k < nt; k++) {
      const u = (k - (nt - 1) / 2) * 6, cx = o.cx + o.ux * u, cz = o.cz + o.uz * u;
      box(B, cx, cz, vx, vz, o.b - 0.05, 0.08, yb0, yb0 + 0.18, STEEL);   // the bottom chord
      const ns = Math.max(1, Math.round(o.b / 2));
      for (let q = -ns; q <= ns; q++) { const v = q * (o.b - 0.2) / ns; box(B, cx + vx * v, cz + vz * v, o.ux, o.uz, 0.05, 0.05, yb0 + 0.18, yc, STEEL); }
      if (k % 2 === 0) for (const v of o.b > 8 ? [-o.b / 3, o.b / 3] : [0]) box(B, cx + vx * v + o.ux * 0.6, cz + vz * v + o.uz * 0.6, vx, vz, 0.6, 0.12, yb0 - 0.12, yb0 - 0.02, LAMP);
    }
    for (const v of [-o.b * 0.5, 0, o.b * 0.5]) box(B, o.cx + vx * v, o.cz + vz * v, o.ux, o.uz, o.a - 0.05, 0.06, yc - 0.14, yc, STEEL, false);
  }
  // the props
  for (let k = 0; k < plan.props.length; k++) {
    const p = plan.props[k], { cx, cz, ux, uz, ha, hb: hw, ht } = p, seed = (plan.id * 31 + k) >>> 0, R = q => ((Math.sin(seed * 12.9898 + q * 78.233) * 43758.5453) % 1 + 1) % 1;
    if (p.kind === 0) {   // a rack: two end frames, the shelves on orange beams, cargo on all but the top one
      for (const s of [-1, 1]) box(B, cx + ux * s * (ha - 0.05), cz + uz * s * (ha - 0.05), ux, uz, 0.05, hw, fy, fy + ht, RACK);
      const lv = Math.max(2, Math.round(ht / 1.1));
      for (let l = 0; l <= lv; l++) {
        const y = fy + 0.12 + (ht - 0.18) * l / lv;
        box(B, cx, cz, ux, uz, ha - 0.1, hw, y, y + 0.06, BEAM);
        if (l < lv) for (let c = 0; c < 3; c++) { if (R(l * 5 + c) < 0.25) continue; const u = (c - 1) * (ha - 0.1) * 0.66, bh = Math.min(0.85, (ht - 0.18) / lv - 0.15) * (0.6 + R(l * 7 + c) * 0.4);
          box(B, cx + ux * u, cz + uz * u, ux, uz, (ha - 0.1) * 0.3, hw - 0.04, y + 0.06, y + 0.17, PALLET, false);
          box(B, cx + ux * u, cz + uz * u, ux, uz, (ha - 0.1) * 0.28, hw - 0.08, y + 0.17, y + 0.17 + bh, CARGO[Math.floor(R(l * 3 + c + 9) * 4)]); }
      }
    } else if (p.kind === 1) {   // a stack of crates, each layer a little turned
      const layers = Math.round(ht / 0.55), kc = R(40), base = kc < 0.6 ? WOOD : kc < 0.82 ? BLUE : GREY_C;   // timber crates, plastic boxes or steel bins
      for (let l = 0; l < layers; l++) { const a = (R(l) - 0.5) * 0.12, cu = Math.cos(a), su = Math.sin(a), y = fy + l * 0.55, wu = ux * cu - uz * su, wz = uz * cu + ux * su, c = sh(base, 0.88 + R(l + 3) * 0.24), hh = hw - 0.02 * l;
        box(B, cx, cz, wu, wz, ha - 0.02 * l, hh, y, y + 0.53, c);
        if (base === WOOD) for (const v of [-1, 1]) box(B, cx - wz * v * (hh + 0.012), cz + wu * v * (hh + 0.012), wu, wz, ha - 0.02 * l - 0.04, 0.012, y + 0.22, y + 0.31, sh(c, 0.7), false); }   // a batten round its middle
    } else {   // pallets of sacks
      box(B, cx, cz, ux, uz, ha, hw, fy, fy + 0.15, PALLET, false);
      box(B, cx, cz, ux, uz, ha - 0.05, hw - 0.05, fy + 0.15, fy + ht, SACK);
    }
  }
}

export { drawHall, floorLevel, hallCollision };
