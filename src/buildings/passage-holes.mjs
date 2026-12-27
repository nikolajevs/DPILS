/* ---------- the footprint holes of the houses: courtyards and through-passages (проезды) ----------
   One list for the page and for the game server. The page puts these holes into BLD (buildingAt, inBuilding) and
   opens the walking collision by them (passages.js); the server (server/world.mjs) reads citydata.js itself and asks
   the same function, so online a bullet, a grenade and a bot pass a courtyard or a passage exactly where they pass it
   in the training game and where the body walks. No imports from the page: Node runs this file on the server.

   RULE: every through-passage in a building must be passable — see docs/city-streets.md «Проезды сквозь здания» and CLAUDE.md.
   When a new block with a passage is modelled, register its holes in passageHolesOf: the model, the body, the shots,
   the grenades and the bots then all open it, in the page and on the server. */

import { rampHoles } from '../fortress/ramps.mjs';
import { passHouse, townPass } from '../fortress/town-houses.mjs';

/* Miera iela 143 (drawn by src/buildings/miera.js): the frame of the house — u along the long side
   (0.684 · east − 0.7295 · south), v across it towards the south-east, origin (905, −247) — and the two bridges over
   the passages: [u0, u1, v0, v1], the centre and the width of the opening, whether cars drive through. */
const UX = 0.684, UZ = -0.7295, VX = -UZ, VZ = UX, OX = 905, OZ = -247;
const W = (u, v) => [OX + UX * u + VX * v, OZ + UZ * u + VZ * v];
const MIERA_BRIDGES = [{ r: [-48, -42.25, 1.9, 11.5], c: -45.5, w: 3.8, cars: true }, { r: [22.85, 28.85, 2.1, 11.9], c: 25.95, w: 2.6, cars: false }];

// the cadastre outline of the house: 29–33 corners round its centre
function mieraOf(outer) {
  const n = outer.length >> 1; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += outer[2 * i] / n; z += outer[2 * i + 1] / n; }
  return n >= 29 && n <= 33 && Math.hypot(x - 910, z + 246) < 8;
}
// the passage openings as footprint holes: the rectangles the bridges leave open below, reaching MIERA_MOUTH past
// both faces of the bridge. The back wall of the cadastre's notch stands 1–6.5 cm mouth-side of the bridge face, and a
// hole that stopped at the face left that sliver solid: a bullet punched it, but a sight line (a bot's eye) and a
// blast ray stopped dead in the mouth of the passage. Past the face the hole lies in the open notch, so it opens
// nothing else; the walking collision (passages.js) takes the reach back, its walls stay where the model draws them.
const MIERA_MOUTH = 0.2;
function mieraHoles() {
  const holes = [], m = MIERA_MOUTH;
  for (const { r: [, , v0, v1], c, w } of MIERA_BRIDGES) { const hw = w / 2; const h = [W(c - hw, v0 - m), W(c + hw, v0 - m), W(c + hw, v1 + m), W(c - hw, v1 + m)]; holes.push(new Float32Array(h.flat())); }
  return holes;
}

/* Daugavpils Olimpiskais centrs (drawn by src/landmarks/olympic-center.js): the concrete drum over the pond stands
   on a cantilever, and under it a covered walkway (OSM way 842382228, covered=yes) runs along the drum from the arch
   on the front (edge 21 of the outline, open to the plaza by Balvu iela) to the back corner by the car park (edge 12).
   The frame of the model (LMF.oc in src/landmarks/core.js: origin, u axis), the outline in it (OSM way 233137668, the
   cadastre's to a decimetre; clockwise in u, v) and the walkway: from `back` metres before corner 12 to corner `to`,
   `depth` metres in from the face. Its hole is that strip, reaching 0.4 m out past the face so the outline edges under
   the drum fall inside it; the collision keeps the inner wall and the two end walls (passages.js). */
const OC_F = [-1534.2, 416.2, -0.4292, -0.9032];
const OC_BODY = [
  [3.9, -43.9], [2.8, -41.4], [-10.5, -47.5], [-19.8, -51.7], [-25.2, -50.6], [-28.0, -47.7], [-54.2, 9.7], [-54.1, 13.0],
  [-51.9, 16.5], [-24.6, 27.9], [-8.9, 41.3], [-1.4, 51.7], [3.4, 55.0], [5.4, 56.3], [13.5, 57.8], [19.8, 56.7],
  [24.1, 54.1], [26.9, 49.9], [28.9, 44.4], [29.3, 40.5], [29.8, 36.0], [30.2, 31.8], [31.0, 23.6], [36.1, 7.5],
  [39.3, 0.3], [47.7, -14.9], [48.8, -21.5], [46.9, -28.7], [41.4, -34.2], [32.3, -37.8], [8.9, -42.9], [4.9, -43.7]];
const OC_WALK = { back: 3.0, to: 22, depth: 3.0 };
const ocW = (u, v) => [OC_F[0] + u * OC_F[2] - v * OC_F[3], OC_F[1] + u * OC_F[3] + v * OC_F[2]];
// an open chain of local points moved d metres into the building (d < 0: out of it), mitred at its inner corners
function ocOffset(c, d) {
  const n = c.length, nr = [];
  for (let i = 0; i < n - 1; i++) { const du = c[i + 1][0] - c[i][0], dv = c[i + 1][1] - c[i][1], L = Math.hypot(du, dv) || 1; nr.push([dv / L, -du / L]); }
  return c.map((p, i) => { const a = nr[Math.max(0, i - 1)], b = nr[Math.min(n - 2, i)], den = Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [p[0] + (a[0] + b[0]) * d / den, p[1] + (a[1] + b[1]) * d / den]; });
}
// the face the walkway runs under: from its back end on edge 11 through corners 12 … 22
function ocWalkChain() {
  const a = OC_BODY[11], b = OC_BODY[12], L = Math.hypot(a[0] - b[0], a[1] - b[1]), t = OC_WALK.back / L;
  return [[b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t], ...OC_BODY.slice(12, OC_WALK.to + 1)];
}
function ocWalkHole() { const c = ocWalkChain(), ring = [...ocOffset(c, -0.4), ...ocOffset(c, OC_WALK.depth).reverse()]; return new Float32Array(ring.flatMap(([u, v]) => ocW(u, v))); }
// the cadastre outline of the centre: 32 corners round its centre
function ocOf(outer) {
  const n = outer.length >> 1; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += outer[2 * i] / n; z += outer[2 * i + 1] / n; }
  return n === 32 && Math.hypot(x + 1533.2, z - 406.1) < 6;
}

// the footprint holes of the through-passages of a building (empty if it has none); id: its index in citydata's C.b
function passageHolesOf(id, outer) {
  if (mieraOf(outer)) return mieraHoles();
  if (ocOf(outer)) return [ocWalkHole()];
  const T = passHouse(outer); if (T) return [new Float32Array(townPass(T, outer, MIERA_MOUTH).P.flat())];   // a described house with a driveway through it (18. novembra iela 193V)
  return rampHoles(outer);   // the ramps of the artillery arsenal: their steps and terraces are those of src/fortress/ramps.mjs
}

// all the holes of a building: its inner rings in the data (closed courtyards) and its through-passages.
// rings: the decoded rings of the record, the outer first
function footprintHoles(id, rings) {
  const ph = passageHolesOf(id, rings[0]);
  return ph.length ? rings.slice(1).concat(ph) : rings.slice(1);
}

export { MIERA_BRIDGES, MIERA_MOUTH, OC_BODY, OC_F, OC_WALK, UX, UZ, VX, VZ, W, footprintHoles, mieraOf, ocOffset, ocWalkChain, passageHolesOf };
