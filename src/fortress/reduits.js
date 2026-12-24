import { FORT_RED } from './houses.mjs';
import { LMWS } from '../landmarks/tiles.js';
import { shrub } from '../landmarks/hedges.js';
import { COL } from '../world/data.js';
import { polyA } from '../core/geometry.js';
import { hash, hb, offsetRing, sh, triangulate } from '../core/util.js';
import { floorOf, standing } from './stand.js';

/* ---- the reduits of the lunettes ----
   Casemated keeps of red brick standing in the dry moats of the outer works (OSM: defensive_works=reduit, named
   "2. reduīte", "5. reduīte", "6. reduīte"; "1. redulīte" is mapped as ruins). From Mapillary photographs (2020, 2024):
   walls of weathered red brick with a row of small loopholes, quoins of pale stone at the corners, a round-arched
   gateway, and earth on the flat vaulted roof, grown over with grass and bushes; of the first only broken walls and a
   brick vault are left. Outlines from citydata.js (OSM), the heights of the walls and of the earth on them from the LGIA
   lidar (src/buildings/lidar.js); the gateway is put in the longest straight wall, the gorge. */
// the broken top of a ruined wall at a distance t along it: smooth noise, now and then a breach
function fortRuinH(H, t) {
  const n = (u, s) => { const i = Math.floor(u), f = u - i, w = f * f * (3 - 2 * f); return hash(i * 53 + s) * (1 - w) + hash((i + 1) * 53 + s) * w; };
  const v = 0.55 * n(t / 4.5, 7) + 0.3 * n(t / 1.6, 19) + 0.15 * n(t / 0.7, 31);
  return H * Math.max(0.15, 0.25 + 0.85 * v - (n(t / 9, 43) > 0.82 ? 0.45 : 0));
}
const RED_BRK = [222, 182, 166], RED_STONE = [212, 206, 194], RED_TURF = hb('#4e6a32'), RED_DARK = hb('#1e1d1c');

function fortReduit(K, B) {
  const r = B.r, n = r.length >> 1, S = LMWS[3], H = B.H;
  // the gorge: the longest wall
  let gi = 0, gl = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(r[2 * j] - r[2 * i], r[2 * j + 1] - r[2 * i + 1]); if (l > gl) { gl = l; gi = i; } }
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x1 = r[2 * i], z1 = r[2 * i + 1], x2 = r[2 * j], z2 = r[2 * j + 1], L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.2) continue;
    const tx = (x2 - x1) / L, tz = (z2 - z1) / L, nx = tz, nz = -tx, N = [nx, 0, nz];                       // (nx, nz) points out
    const P = (t, y, d = 0) => [x1 + tx * t + nx * d, y, z1 + tz * t + nz * d];
    // the wall in pieces; a ruin's pieces stop at broken heights
    const m = Math.max(1, Math.ceil(L / (B.ruin ? 1.4 : 6)));
    for (let k = 0; k < m; k++) {
      const a = L * k / m, b = L * (k + 1) / m, ya = B.ruin ? fortRuinH(H, acc + a) : H, yb = B.ruin ? fortRuinH(H, acc + b) : H;
      K.brk.q(P(a, -0.4), P(b, -0.4), P(b, yb), P(a, ya), N, [(acc + a) / S, -0.4 / S, (acc + b) / S, -0.4 / S, (acc + b) / S, yb / S, (acc + a) / S, ya / S], sh(RED_BRK, 0.92 + 0.12 * hash(i * 31 + k)));
      if (B.ruin) {   // the broken top and the inner face
        K.brk.q(P(a, ya, 0), P(b, yb, 0), P(b, yb, -0.9), P(a, ya, -0.9), [0, 1, 0], [0, 0, (b - a) / S, 0, (b - a) / S, 0.9 / S, 0, 0.9 / S], sh(RED_BRK, 0.8));
        K.brk.q(P(a, -0.4, -0.9), P(b, -0.4, -0.9), P(b, yb, -0.9), P(a, ya, -0.9), [-nx, 0, -nz], [(acc + a) / S, 0, (acc + b) / S, 0, (acc + b) / S, yb / S, (acc + a) / S, ya / S], sh(RED_BRK, 0.75));
      }
    }
    // the gateway in the gorge, loopholes elsewhere (and beside the gateway)
    const gate = i === gi && !B.ruin ? L / 2 : -99;
    if (gate > 0) {
      const w = 1.6, ys = 2.3, seg = 12, C = P(gate, ys, 0.02);
      polyA(K.cap, [P(gate - w, 0, 0.02), P(gate + w, 0, 0.02), P(gate + w, ys, 0.02), P(gate - w, ys, 0.02)], RED_DARK, nx, 0, nz);   // the dark opening
      for (let k = 0; k < seg; k++) { const t0 = Math.PI * k / seg, t1 = Math.PI * (k + 1) / seg;
        polyA(K.cap, [C, P(gate - w * Math.cos(t0), ys + w * Math.sin(t0), 0.02), P(gate - w * Math.cos(t1), ys + w * Math.sin(t1), 0.02)], RED_DARK, nx, 0, nz); }
      for (let k = 0; k < seg; k++) {                                                                  // the brick arch ring
        const t0 = Math.PI * k / seg, t1 = Math.PI * (k + 1) / seg, c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        K.brk.q(P(gate - w * c0, ys + w * s0, 0.06), P(gate - w * c1, ys + w * s1, 0.06), P(gate - (w + 0.45) * c1, ys + (w + 0.45) * s1, 0.06), P(gate - (w + 0.45) * c0, ys + (w + 0.45) * s0, 0.06), N, [0, 0, 0.2, 0, 0.2, 0.2, 0, 0.2], sh(RED_BRK, 1.12));
      }
    }
    if (!B.ruin) for (let t = 1.6; t < L - 1.4; t += 2.1) {
      if (gate > 0 && Math.abs(t - gate) < 2.6) continue;
      polyA(K.cap, [P(t - 0.17, 1.75, 0.02), P(t + 0.17, 1.75, 0.02), P(t + 0.17, 2.3, 0.02), P(t - 0.17, 2.3, 0.02)], RED_DARK, nx, 0, nz);
    }
    // pale stone quoins where the wall turns
    const pi = (i - 1 + n) % n, px = x1 - r[2 * pi], pz = z1 - r[2 * pi + 1], pl = Math.hypot(px, pz) || 1;
    if (Math.abs(px / pl * tz - pz / pl * tx) > 0.35 && L > 2) {
      const top = B.ruin ? H * 0.5 : H;
      for (let y = 0, k = 0; y < top - 0.3; y += 0.5, k++) { const w = k % 2 ? 0.45 : 0.8; K.ren.q(P(0, y + 0.03, 0.05), P(w, y + 0.03, 0.05), P(w, y + 0.47, 0.05), P(0, y + 0.47, 0.05), N, [0, 0, 0.3, 0, 0.3, 0.2, 0, 0.2], RED_STONE); }
    }
    COL.add(x1 + nx * 0.15, z1 + nz * 0.15, x2 + nx * 0.15, z2 + nz * 0.15, 0.2, 0);
    acc += L;
  }
  if (B.ruin) return;
  // the earth on the roof: turf from the top of the walls up to a flat crown, and bushes on it
  const inner = offsetRing(r, -1.3), { tris } = triangulate([Array.from(inner)]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    polyA(K.cap, [[r[2 * i], H, r[2 * i + 1]], [r[2 * j], H, r[2 * j + 1]], [inner[2 * j], B.top, inner[2 * j + 1]], [inner[2 * i], B.top, inner[2 * i + 1]]], sh(RED_TURF, 1.05), 0, 1, 0);
  }
  for (let k = 0; k < tris.length; k += 3) polyA(K.cap, [tris[k], tris[k + 1], tris[k + 2]].map(q => [inner[2 * q], B.top, inner[2 * q + 1]]), RED_TURF, 0, 1, 0);
  for (let k = 0; k < 14; k++) {   // bushes on the earth, at random points of the crown's triangles
    const t = 3 * Math.floor(hash(k * 7 + B.r.length) * tris.length / 3), a = hash(k * 11 + 3), b = hash(k * 13 + 5), [p, q] = a + b > 1 ? [1 - a, 1 - b] : [a, b];
    const I = tris[t], J = tris[t + 1], L = tris[t + 2], x = inner[2 * I] + (inner[2 * J] - inner[2 * I]) * p + (inner[2 * L] - inner[2 * I]) * q, z = inner[2 * I + 1] + (inner[2 * J + 1] - inner[2 * I + 1]) * p + (inner[2 * L + 1] - inner[2 * I + 1]) * q, sc = 0.6 + 1.0 * hash(k * 5 + 1);
    shrub(x, z, 2.3 * sc, 1.7 * sc, { green: k % 2 ? 'clip' : 'free', y: B.top });
  }
}
function fortReduits(K) { for (const B of FORT_RED) standing(floorOf(B), () => fortReduit(K, B)); }

export { fortReduits };
