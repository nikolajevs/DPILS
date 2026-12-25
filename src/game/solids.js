import { CAR_SPEC, applyImpulse, bodyBox, carVel, toLocal, toWorld } from '../../server/vehicles.mjs';
import { TTILE } from '../core/env.js';
import { TX } from '../transit/transit.js';
import { tileKey, treeTiles } from '../world/trees.js';
import { terrainH } from '../world/terrain.js';
import { fortLift } from '../fortress/ground-height.js';
import { bulletDrop } from '../../server/combat.mjs';

/* ---------- the buses, the trams, the trains and the tree trunks for a player's car ----------
   carCollide (vehicles.js) pushes the car out of them, blocked (inHouse) undoes a step that left the body in them —
   the same undo, its turn too, that keeps a car from sticking to a house. The body is its box (x0…x1 along, ±hw across),
   not the three circles of the walls: a trunk met by a corner of the bumper stops it at the paint.
   The transit: TX.solid, every section drawn this frame (standing at a stop too) as a box (transit.js, trains.js).
   The trees: a grid of 4 m cells over each tree tile's list, built the first time a car comes near it — the city has
   tens of thousands of trees, a car looks at the few cells round it. */
const TRUNK_R = [0.26, 0.22, 0.165, 0.22, 0];   // the trunk of each kind of model a little over the ground (src/world/tree-models.js); a shrub has none
const TC = 4;
// the radius of a trunk by its model's kind and its scales across and up (trees.js add), as the shader draws it
// (src/world/tree-material.js TREE_BEGIN); tools/poles.cjs writes them for the server (trunks.js)
export const trunkR = (type, sc, sy) => TRUNK_R[type] && Math.max(0.12, Math.min(0.5, TRUNK_R[type] * Math.sqrt(sc * sy)));
const cellKey = (x, z) => Math.floor(x / TC) * 65536 + Math.floor(z / TC);
function trunkGrid(t) {
  if (t.grid && t.gridN === t.list.length) return t.grid;
  const g = new Map(), l = t.list;
  for (let i = 0; i < l.length; i += 6) {
    const r = trunkR(l[i + 2], l[i + 3], l[i + 5]); if (!r) continue;
    const k = cellKey(l[i], l[i + 1]); let a = g.get(k); if (!a) g.set(k, a = []);
    a.push(l[i], l[i + 1], r);
  }
  t.grid = g; t.gridN = l.length; return g;
}
// every trunk within r of x, z: fn(tx, tz, radius)
export function trunksNear(x, z, r, fn) {
  for (let i = Math.floor((x - r) / TTILE); i <= Math.floor((x + r) / TTILE); i++) for (let j = Math.floor((z - r) / TTILE); j <= Math.floor((z + r) / TTILE); j++) {
    const t = treeTiles.get(tileKey(i, j)); if (!t) continue;
    const g = trunkGrid(t);
    for (let a = Math.floor((x - r) / TC); a <= Math.floor((x + r) / TC); a++) for (let b = Math.floor((z - r) / TC); b <= Math.floor((z + r) / TC); b++) {
      const l = g.get(a * 65536 + b); if (!l) continue;
      for (let k = 0; k < l.length; k += 3) fn(l[k], l[k + 1], l[k + 2]);
    }
  }
}
// a trunk at the car's height: its foot not far below the wheels, nor above the roof (a bridge over the trees, a cutting)
// B: the body as it stands or lies (bodyBox)
const trunkAtCar = (c, B, x, z) => { const y = terrainH(x, z) + fortLift(x, z); return c.y + Math.min(0, B.lo) < y + 3 && c.y + B.hi > y; };
const boxAtCar = (c, B, b) => c.y + Math.min(0, B.lo) < b.y + b.h && c.y + B.hi > b.y + 0.1;

/* the car out of the trunks and the transit: moves c, calls met(lx, lz, m) with the point of the body that met it (its
   own frame, as hitPoint) and the push. Returns whether it moved */
export function solidPush(c, met) {
  const S = CAR_SPEC[c.kind], B = bodyBox(c), zl = B.off - B.hw, zr = B.off + B.hw, mid = (S.x0 + S.x1) / 2, half = (S.x1 - S.x0) / 2, reach = half + 0.6;
  let moved = false;
  const shove = (pl, ps, lx, lz) => {   // a push in the car's frame, the car with it
    const [ox, oz] = toWorld(c, 0, 0), [wx, wz] = toWorld(c, pl, ps), m = Math.hypot(pl, ps);
    c.x += wx - ox; c.z += wz - oz; met(lx, lz, m); moved = true;
  };
  const [cx, cz] = toWorld(c, mid, B.off);
  trunksNear(cx, cz, reach, (tx, tz, R) => {
    if (Math.abs(tx - cx) > reach || Math.abs(tz - cz) > reach) return;
    const [tl, ts] = toLocal(c, tx, tz), ql = Math.max(S.x0, Math.min(S.x1, tl)), qs = Math.max(zl, Math.min(zr, ts)), dl = tl - ql, ds = ts - qs, d = Math.hypot(dl, ds);
    if (d >= R || !trunkAtCar(c, B, tx, tz)) return;
    if (d > 1e-6) { shove(-dl / d * (R - d), -ds / d * (R - d), ql, qs); return; }
    // the trunk inside the box: out over the nearest side
    const e = [S.x1 - tl, tl - S.x0, zr - ts, ts - zl], m = Math.min(...e), k = e.indexOf(m);
    shove(k === 0 ? -(m + R) : k === 1 ? m + R : 0, k === 2 ? -(m + R) : k === 3 ? m + R : 0, k === 0 ? S.x1 : k === 1 ? S.x0 : tl, k === 2 ? zr : k === 3 ? zl : ts);
  });
  for (const b of TX.solid) {
    if (Math.abs(b.x - cx) > b.hl + reach || Math.abs(b.z - cz) > b.hl + reach || !boxAtCar(c, B, b)) continue;
    // the two boxes apart along the axis they overlap least on (separating axes)
    const [px, pz] = toWorld(c, mid, B.off), [ax, az] = toWorld(c, mid + 1, B.off), [rx, rz] = toWorld(c, mid, B.off + 1);
    const f = [ax - px, az - pz], r = [rx - px, rz - pz], u = [b.fx, b.fz], n = [b.fz, -b.fx], D = [px - b.x, pz - b.z];
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1];
    let best = Infinity, A = null;
    for (const q of [f, r, u, n]) {
      const o = half * Math.abs(dot(f, q)) + B.hw * Math.abs(dot(r, q)) + b.hl * Math.abs(dot(u, q)) + b.hw * Math.abs(dot(n, q)) - Math.abs(dot(D, q));
      if (o <= 0) { A = null; break; }
      if (o < best) { best = o; A = q; }
    }
    if (!A) continue;
    const s = dot(D, A) < 0 ? -1 : 1, m = Math.min(1, best), wx = A[0] * s * m, wz = A[1] * s * m;
    // where they met: the car's corners in the bus, else the bus's corners in the car, else the car's side facing it
    let hl = 0, hs = 0, hn = 0;
    for (const [a, z] of [[S.x1, zl], [S.x1, zr], [S.x0, zl], [S.x0, zr]]) {
      const [x, y] = toWorld(c, a, z), d = [x - b.x, y - b.z];
      if (Math.abs(dot(d, u)) < b.hl && Math.abs(dot(d, n)) < b.hw) { hl += a; hs += z; hn++; }
    }
    if (!hn) for (const [a, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const [l, w] = toLocal(c, b.x + u[0] * a * b.hl + n[0] * z * b.hw, b.z + u[1] * a * b.hl + n[1] * z * b.hw);
      if (l > S.x0 && l < S.x1 && w > zl && w < zr) { hl += l; hs += w; hn++; }
    }
    if (!hn) { const [l, w] = toLocal(c, c.x - wx, c.z - wz); hl = Math.max(S.x0, Math.min(S.x1, l)); hs = Math.max(zl, Math.min(zr, w)); hn = 1; }
    c.x += wx; c.z += wz; met(hl / hn, hs / hn, m); moved = true;
    if ((b.v || 0) > 0.4) {   // a moving bus, tram or train: the knock of two bodies, the transit counted as a heavy mass
      const mass = b.k === 2 ? 40000 : b.k ? 12000 : 18000, share = mass / (mass + (CAR_SPEC[c.kind].mass || 1000));
      const nx = wx / (Math.hypot(wx, wz) || 1), nz = wz / (Math.hypot(wx, wz) || 1);
      const cv = carVel(c), vn = (cv[0] - b.fx * b.v) * nx + (cv[1] - b.fz * b.v) * nz;
      if (vn < -0.3) applyImpulse(c, [-(1.15) * vn * nx * share, -(1.15) * vn * nz * share, 0]);
    }
  }
  return moved;
}

// a point of the body (map x, z) in a trunk or a transit box: blocked() of driveStep, beside the houses
export function inSolid(c, pts) {
  const B = bodyBox(c);
  for (const [x, z] of pts) {
    let hit = false;
    trunksNear(x, z, 0.5, (tx, tz, R) => { if (!hit && Math.hypot(tx - x, tz - z) < R - 0.05 && trunkAtCar(c, B, tx, tz)) hit = true; });
    if (hit) return true;
    for (const b of TX.solid) {
      const dx = x - b.x, dz = z - b.z; if (Math.abs(dx) > b.hl + 1 || Math.abs(dz) > b.hl + 1) continue;
      if (Math.abs(dx * b.fx + dz * b.fz) < b.hl - 0.05 && Math.abs(dx * b.fz - dz * b.fx) < b.hw - 0.05 && boxAtCar(c, B, b)) return true;
    }
  }
  return false;
}

// the walker at P (radius 0.45 m, the feet at feet, absolute) out of the trunks he walked into (player.js collide)
export function trunkPush(P, feet) {
  trunksNear(P.x, P.z, 1, (tx, tz, R) => {
    const dx = P.x - tx, dz = P.z - tz, d = Math.hypot(dx, dz), Rr = R + 0.45;
    if (d >= Rr || d < 1e-5) return;
    const y = terrainH(tx, tz) + fortLift(tx, tz); if (feet >= y + 3 || feet + 1.9 <= y) return;   // over the trunk (a roof, a bridge) or under it
    P.x = tx + dx / d * Rr; P.z = tz + dz / d * Rr;
  });
}

/* how far a bullet flies from o along d before it meets a trunk, or len (car-hit.js carPath: the same falling arc when v
   is given). The trunk stands 3 m up from its foot; the walk over the cells is 4 m at a time, each
   trunk near the line tried by its circle */
const TRUNK_UP = 3;
export function trunkPath(o, d, len, v, k = 0) {
  const h = Math.hypot(d[0], d[2]); if (h < 1e-4) return len;
  const ux = d[0] / h, uz = d[2] / h, seen = new Set(); let best = len;
  for (let s = 0; s < len * h + TC; s += TC) {
    if (s / h > best) break;
    trunksNear(o[0] + ux * s, o[2] + uz * s, TC, (tx, tz, R) => {
      const key = tx * 7919 + tz; if (seen.has(key)) return; seen.add(key);
      const ax = tx - o[0], az = tz - o[2], along = ax * ux + az * uz, off2 = ax * ax + az * az - along * along;
      if (along < 0 || off2 >= R * R) return;
      const t = (along - Math.sqrt(R * R - off2)) / h; if (t < 0 || t >= best) return;   // t: along d (the full direction)
      const y = o[1] + d[1] * t - (v ? bulletDrop(t, v, k) : 0), foot = terrainH(tx, tz) + fortLift(tx, tz);
      if (y > foot && y < foot + TRUNK_UP) best = t;
    });
  }
  return best;
}
