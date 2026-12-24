import { STATE } from '../core/state.js';
import { box, polyA } from '../core/geometry.js';
import { hb, obb, pip, rnd, sh } from '../core/util.js';
import { COL } from '../world/data.js';
import { TERR, terrainH } from '../world/terrain.js';
import { flatPlain, flatRoof } from './walls.js';
import { wallTopSet } from './roofs.js';
import { WALL_T, edgeGaps, solidParts, whOpen } from './warehouses.mjs';
import { floorAdd } from './wh-floor.js';
import { lateInside } from './house-draw.js';

/* ---------- the Maxima halls drawn hollow (the plan: src/buildings/shops-plan.mjs) ----------
   The landmark draws the outer walls; here the inside: plaster, a tiled floor, a lit ceiling, gondolas and the
   checkout, and the walk of it all. */

const WALL_IN = hb('#eceae4'), DADO = hb('#d5dbe0'), FLOOR = hb('#d8d2c6'), CEIL_C = hb('#f4f5f6'), LAMP = hb('#fbf8ee'), REVEAL = hb('#c5c8cb');
const SHELF = hb('#c5c9cc'), GOODS = ['#c8423a', '#e0b23a', '#3d7fb8', '#5aa05a', '#e8e2d0', '#d7763a'].map(hb), TILL = hb('#3a4046'), BELT = hb('#2c3136');

function drawShop(plan, G, gb, b, fa) {
  const fy = fa - gb, r = plan.inner, n = r.length >> 1, yc = fy + (plan.ceil ?? plan.h - 0.35), seed = Math.floor(rnd(plan.id, 9) * 255);
  const wall = (P, s0, s1, y0, y1, nx, nz, col) => {
    const a = P(s1, y0), e = P(s0, y0), b1 = P(s0, y1), c = P(s1, y1);
    polyA(G.plain, [a, e, b1, c], col, -nx, 0, -nz);
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x1 = r[2 * i], z1 = r[2 * i + 1], x2 = r[2 * j], z2 = r[2 * j + 1], L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.02) continue;
    const tx = (x2 - x1) / L, tz = (z2 - z1) / L, nx = tz, nz = -tx, g = edgeGaps(plan.doors, x1, z1, x2, z2, L, fy, true), P = (s, y) => [x1 + tx * s, y, z1 + tz * s];
    const yd = fy + 1.15;
    for (const [s0, s1] of g ? solidParts(g, L) : [[0, L]]) { wall(P, s0, s1, fy, yd, nx, nz, DADO); wall(P, s0, s1, yd, yc, nx, nz, WALL_IN); }
    if (g) for (const q of g) wall(P, q.s0, q.s1, q.top, yc, nx, nz, WALL_IN);
  }
  flatRoof(G.roof, [r], fy, FLOOR, 0, seed);
  flatPlain(G.plain, [r], yc, CEIL_C, true);
  shopFit(plan, G.plain, fy, yc);
  const steps = [];
  for (const d of plan.doors) {
    const top = fy + d.ht, P = (s, v, y) => [d.x + d.tx * s + d.nx * v, y, d.z + d.tz * s + d.nz * v], W = d.w / 2;
    polyA(G.plain, [P(-W, 0.02, 0), P(-W, -WALL_T, 0), P(-W, -WALL_T, top), P(-W, 0.02, top)], REVEAL, d.tx, 0, d.tz);
    polyA(G.plain, [P(W, 0.02, 0), P(W, -WALL_T, 0), P(W, -WALL_T, top), P(W, 0.02, top)], REVEAL, -d.tx, 0, -d.tz);
    polyA(G.plain, [P(-W, 0.02, top), P(W, 0.02, top), P(W, -WALL_T, top), P(-W, -WALL_T, top)], REVEAL, 0, -1, 0);
    polyA(G.plain, [P(-W, 0.02, 0.02), P(W, 0.02, 0.02), P(W, -WALL_T, fy), P(-W, -WALL_T, fy)], FLOOR, 0, 1, 0);
    const { out, rise, count } = shopStoop(d, fa);
    if (!count) continue;
    steps.push({ d, out, rise });
    const dp = out / count, gbc = STATE.GBC;
    if (gbc) STATE.GBC = (x, y, z) => gbc(x, 1, z);
    for (let q = 0; q < count; q++) {
      const dist = dp * (q + 1) - dp / 2;
      box(G.plain, d.x + d.nx * dist, d.z + d.nz * dist, d.tx, d.tz, W + 0.25, dp / 2, fy - rise - 0.35, fy - rise * q / count, REVEAL);
    }
    STATE.GBC = gbc;
  }
  for (const p of plan.props) {
    const { cx, cz, ux, uz, ha, hb: hw, ht } = p;
    const vx = -uz, vz = ux, c0 = COL.s.length / 6, Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, s]) => [cx + ux * a * ha + vx * s * hw, cz + uz * a * ha + vz * s * hw]);
    for (let q = 0; q < 4; q++) { const A = Q[q], B = Q[(q + 1) % 4]; COL.add(A[0], A[1], B[0], B[1], 0, 0); }
    wallTopSet(c0, COL.s.length / 6, fa + ht);
  }
  b.wh = whOpen(plan, fa, plan.h);
  b.top = plan.h;
  floorAdd(plan.inner, fa, plan.doors, fy, gb, [], steps);
}
function shopStoop(d, floor) {
  if (!TERR.on) return { out: 0, rise: 0, count: 0 };
  const height = v => Math.max(0, floor - terrainH(d.x + d.nx * v, d.z + d.nz * v));
  let out = 0;
  for (let i = 0; i < 3; i++) out = Math.min(2.5, Math.max(0.28, Math.round(height(out) / 0.17) * 0.28));
  const rise = height(out);
  return { out, rise, count: rise < 0.4 ? 0 : Math.max(1, Math.round(rise / 0.17)) };
}

function shopFit(plan, B, fy, yc) {
  const o = obb(plan.inner);
  if (o) {
    const vx = -o.uz, vz = o.ux;
    for (let u = -o.a + 2.2; u <= o.a - 2.2; u += 4.4) for (const v of o.b > 6 ? [-o.b / 3, o.b / 3] : [0]) {
      const cx = o.cx + o.ux * u + vx * v, cz = o.cz + o.uz * u + vz * v;
      box(B, cx, cz, o.ux, o.uz, 0.7, 0.12, yc - 0.18, yc - 0.08, LAMP);
    }
  }
  for (let k = 0; k < plan.props.length; k++) {
    const p = plan.props[k], { cx, cz, ux, uz, ha, hb: hw, ht } = p, seed = (plan.id * 31 + k) >>> 0, R = q => ((Math.sin(seed * 12.9898 + q * 78.233) * 43758.5453) % 1 + 1) % 1;
    if (p.kind === 0) {
      box(B, cx, cz, ux, uz, ha, hw, fy, fy + 0.12, SHELF);
      const lv = 4;
      for (let l = 1; l <= lv; l++) {
        const y = fy + 0.12 + (ht - 0.18) * l / lv;
        box(B, cx, cz, ux, uz, ha - 0.04, hw, y, y + 0.04, SHELF);
        if (l < lv) for (let c = 0; c < 4; c++) {
          if (R(l * 5 + c) < 0.18) continue;
          const u = (c - 1.5) * (ha - 0.12) * 0.48, bh = 0.22 + R(l * 7 + c) * 0.18;
          box(B, cx + ux * u, cz + uz * u, ux, uz, (ha - 0.12) * 0.2, hw - 0.06, y + 0.04, y + 0.04 + bh, GOODS[Math.floor(R(l * 3 + c + 9) * GOODS.length)]);
        }
      }
    } else {
      box(B, cx, cz, ux, uz, ha, hw, fy, fy + 0.92, TILL);
      box(B, cx, cz, ux, uz, ha - 0.08, hw - 0.08, fy + 0.92, fy + 0.98, BELT, false);
      box(B, cx + ux * (ha - 0.28), cz + uz * (ha - 0.28), ux, uz, 0.18, 0.16, fy + 0.98, fy + ht, sh(TILL, 1.15));
    }
  }
}

function* shopInside(plan, B, fy, yc, ceil = true) {
  shopFit(plan, B, fy, yc);
  yield;
}

function drawTenantShop(plan, gb, fa) {
  if (plan.shop) return;
  const d = plan.doors.find(q => q.shop); if (!d || !plan.inner) return;
  const fy = fa - gb, ht = Math.min(1.85, (plan.fh || 2.8) - 0.85), props = [];
  const add = (cx, cz, ux, uz, ha, hw, h, kind) => { if (pip(cx, cz, plan.inner)) props.push({ cx, cz, ux, uz, ha, hb: hw, ht: h, kind }); };
  for (let row = 0; row < 3; row++) for (const side of [-2.5, 2.5]) add(d.x - d.nx * (3.4 + row * 3.1) + d.tx * side, d.z - d.nz * (3.4 + row * 3.1) + d.tz * side, d.tx, d.tz, 1.35, 0.36, ht, 0);
  add(d.x - d.nx * 4.4 + d.tx * 4.6, d.z - d.nz * 4.4 + d.tz * 4.6, d.tx, d.tz, 1.2, 0.42, 1.05, 2);
  if (!props.length) return;
  for (const p of props) {
    const { cx, cz, ux, uz, ha, hb: hw, ht: ph } = p;
    const vx = -uz, vz = ux, c0 = COL.s.length / 6, Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, s]) => [cx + ux * a * ha + vx * s * hw, cz + uz * a * ha + vz * s * hw]);
    for (let q = 0; q < 4; q++) { const A = Q[q], B = Q[(q + 1) % 4]; COL.add(A[0], A[1], B[0], B[1], 0, 0); }
    wallTopSet(c0, COL.s.length / 6, fa + ph);
  }
  lateInside(d.x - d.nx * 4, d.z - d.nz * 4, B => shopInside({ inner: plan.inner, props, id: plan.id || 0 }, B, fy, fy, false), gb);
}

export { drawShop, drawTenantShop };
