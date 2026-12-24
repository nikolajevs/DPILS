/* ---------- the ramps of the two arsenals and the south wall of the museum's yard ----------
   Steps of granite between two parapets lead up to the upper floor of both arsenals, each flight to a terrace on the
   roof of a low annex: two at the ends of the artillery arsenal, one along the south wall of the yard of the engineering
   one, which the wall goes on from to the west, with two gates of steel mesh (OSM: ways 981626652 and 723806776, the
   aerial photograph of LGIA; heights: street photographs, only looked at). In the data the two of the artillery arsenal
   are houses, solid from the ground up: passage-holes.mjs opens them, and what stops and what bears a body there is
   given here, for the page, the bullets, the bots and the server's watch over heights. Drawn by arsenals.js and
   south-yard.js. */
import { lmL, lmW } from '../landmarks/frame.mjs';
import { FORT_BLD } from './houses.mjs';

const UP = 5, STEPS = 34, PARAPET = 0.9;
const ART = FORT_BLD.find(b => b.key === 'art'), SOUTH = [-2503.2, -305.4, -0.9892, -0.1463];   // SOUTH: from the corner of the wing on Aleksandra iela along the wall, v into the yard
/* f: the frame; foot, head: u where the steps leave the ground and where they come to the terrace; v0, v1: the middles of
   the two parapets, half: half their thickness; deck: the terrace, boxes [u0, u1, v0, v1]; edge: its free edges,
   [u, v, u, v, what stands on them] */
const RAMPS = [
  ...ART.ramps.map(([foot, head, v0, v1], i) => { const [a, b, c, d] = ART.annex[i], end = i ? b : a; return { f: ART.f, foot, head, v0, v1, half: 0.15, deck: [[a, b, c, d]], edge: [[a, c, b, c, 1], [end, c, end, d, 1]] }; }),
  { f: SOUTH, foot: 26, head: 8, v0: 0.25, v1: 5.15, half: 0.25, deck: [[0, 8, 0, 5.4], [0, 5.9, 4.9, 10.5]], edge: [[0, 0.25, 8, 0.25, PARAPET], [8, 5.15, 5.65, 5.15, PARAPET], [5.65, 5.15, 5.65, 10.25, PARAPET], [5.65, 10.25, 0, 10.25, PARAPET]] }];
const MUSEUM_RAMP = RAMPS[2];
// the wall of the yard west of the ramp: its height, its thickness, the openings of the gates along it [u0, u1], its far end at the wing on Imperatora iela
const YARD_WALL = { h: 2.35, w: 0.5, gates: [[33.8, 40.2], [52.3, 55.5]], end: 76.8 };

const stepY = k => (k + 0.55) * UP / STEPS;   // step k over the floor
// the height of the steps or of the terrace at (x, z) over the foot of the ramp; null beside them
function rampUp(x, z) {
  for (const r of RAMPS) {
    if (Math.abs(x - r.f[0]) > 130 || Math.abs(z - r.f[1]) > 130) continue;
    const [u, v] = lmL(r.f, x, z), t = (u - r.foot) / (r.head - r.foot);
    if (t >= 0 && t < 1 && v > r.v0 && v < r.v1) return stepY(Math.floor(t * STEPS));
    for (const [a, b, c, d] of r.deck) if (u > a && u < b && v > c && v < d) return UP;
  }
  return null;
}
// what bears the body: [its outline, the height over the foot]; the three lowest steps meet a lower ground
function rampFloors(r) {
  const ring = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]].flatMap(([u, v]) => lmW(r.f, u, v)), at = k => r.foot + (r.head - r.foot) * k / STEPS, out = r.deck.map(([a, b, c, d]) => [ring(a, b, c, d), UP]);
  for (let k = -3; k < STEPS; k++) out.push([ring(at(k), at(k + 1), r.v0, r.v1), stepY(k)]);
  return out;
}
/* The straight pieces that stop a body, a bullet and a look: [ax, az, bx, bz, the height over the ground, half the
   thickness, the infill of a fence it is like (src/world/fence-shots.mjs)]: of a ramp, over its foot; of the wall */
function rampWalls(r) {
  const out = [], N = 9, at = k => r.foot + (r.head - r.foot) * k / N;
  for (const v of [r.v0, r.v1]) for (let k = 0; k < N; k++) out.push([...lmW(r.f, at(k), v), ...lmW(r.f, at(k + 1), v), Math.max(UP * (k + 1) / N + PARAPET, r === MUSEUM_RAMP && v === r.v0 ? YARD_WALL.h : 0), r.half, 'brick']);
  for (const [ua, va, ub, vb, h] of r.edge) out.push([...lmW(r.f, ua, va), ...lmW(r.f, ub, vb), UP + h, r.half, 'brick']);
  return out;
}
function yardWall() {
  const { h, w, gates: [A, B], end } = YARD_WALL, S = (u, v) => lmW(SOUTH, u, v), out = [[MUSEUM_RAMP.foot, A[0]], [A[1], B[0]], [B[1], end]].map(([a, b]) => [...S(a, w / 2), ...S(b, w / 2), h, w / 2, 'brick']);
  for (const [a, b] of [A, B]) for (const u of [a + 0.06, b - 0.06]) out.push([...S(u, w), ...S(u, w + (b - a) / 2), 2.5, 0.05, 'mesh']);   // the leaves of the gates stand open, into the yard
  return out;
}
// the feet of the ramps, which a bot does not climb, and the ways through the gates for its routes (server/world.mjs)
const rampFeet = () => RAMPS.map(r => [...lmW(r.f, r.foot, r.v0), ...lmW(r.f, r.foot, r.v1)]);
const yardWays = () => YARD_WALL.gates.map(([a, b]) => { const [x, z] = lmW(SOUTH, (a + b) / 2, 0.25); return { x, z, nx: -SOUTH[3], nz: SOUTH[2], w: b - a - 0.3 }; });
/* The outlines of the data that hold a ramp or its annex, opened (passage-holes.mjs): the two houses of the ramps whole,
   the annexes out of the arsenal. outer: an outline; more than four corners: a strip open to the outside (passages.js) */
function rampHoles(outer) {
  const n = outer.length >> 1; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += outer[2 * i] / n; z += outer[2 * i + 1] / n; }
  if (Math.abs(x + 2665) > 45 || Math.abs(z + 122) > 25) return [];
  const strip = (a, b, c, d) => [[a, c], [b, c], [b, d], [(a + b) / 2, d], [a, d]].flatMap(([u, v]) => lmW(ART.f, u, v));
  for (const i of [0, 1]) { const [a, b, c, d] = ART.annex[i], [foot, , v0, v1] = ART.ramps[i], [u] = lmL(ART.f, x, z); if (n < 14 && u > Math.min(a, foot) && u < Math.max(b, foot)) return [strip(Math.min(a, foot) - 0.8, Math.max(b, foot) + 0.8, Math.min(v0, c) - 0.6, v1 + 0.8)]; }
  return n > 24 && Math.hypot(x + 2661, z + 131.8) < 3 ? ART.annex.map(([a, b, c, d]) => strip(a - 0.4, b + 0.4, c - 0.6, d)) : [];
}

export { MUSEUM_RAMP, RAMPS, SOUTH, STEPS, UP, YARD_WALL, rampFeet, rampFloors, rampHoles, rampUp, rampWalls, stepY, yardWall, yardWays };
