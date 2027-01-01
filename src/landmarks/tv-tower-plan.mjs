/* ---------- the TV tower: its measures, its ladders and its decks ----------
   One module for the page (src/landmarks/tv-tower.js draws it and lets the body climb it) and for the game server
   (server/world.mjs: the decks stop bullets and hold grenades, a body on them stands on a floor and not in the air).

   Measured on the photographs of the tower: six of Mapillary from all sides (2020–2021), turned into straight elevations
   by the pose of the camera, and those of Wikimedia Commons (category "Daugavpils Radio and TV Tower"), which show the
   ladder in its cage inside one leg, the landings and the eight-sided decks. The top is 204 m (LSM), the base a square
   of 20 m (OSM way 778910828).

   The frame TV_F: the middle of the base, u and v along its sides; all heights here are over the ground. The ladder
   goes up inside the leg at +u +v (it looks south-south-west); r runs from the middle towards that leg, t across it.

   The climb: nine ladders one over another, each a step nearer to the middle than the last, so that the body, coming
   over the edge of a landing, has the next ladder before it: one key held takes it from the ground to the deck at 181 m
   and the other key all the way down. There the way goes a quarter round the mast to the last ladder, up to the
   platform on the very top. */
import { lmW } from './frame.mjs';

const TV_F = [-405.55, 1114.19, 0.5015, 0.8652], S2 = Math.SQRT2;
// half the side of the lattice at the height y: the legs bend at 48.8 m; over 146 m a slender shaft as wide all the way
const PROFILE = [[0, 9.7], [16.3, 8.65], [48.8, 6.1], [81, 4.5], [113, 2.9], [146, 1.5]], SHAFT = 1.3, MAST_R = 0.45, CABLES = 0.6;
function halfWidth(y) {
  let k = 1; while (k < PROFILE.length - 1 && y > PROFILE[k][0]) k++;
  const [y0, a] = PROFILE[k - 1], [y1, b] = PROFILE[k]; return a + (b - a) * (y - y0) / (y1 - y0);
}
// the bands of the paint, from the ground: red, white, red …; the height where each ends
const BANDS = [16.3, 48.8, 81, 113, 146, 175, 1e9], redAt = y => BANDS.findIndex(t => y < t) % 2 === 0;
// (r, t) → (u, v)
const uv = (r, t) => [(r - t) / S2, (r + t) / S2];

/* the decks, from the ground up: y the floor; the last is the platform on the very top (the real one is 2 m across, this
   one 3.8 m: a body must find room beside the hatch) */
const DECK = { a: 16.3, b: 32.5, c: 48.8, d: 65, ring: 89, e: 113, big: 148.6, red: 181.2, top: 202 }, PLATE = 0.12, RAIL = 1.1;
const TIP = 206, BIG = 4.05, REDR = 2.6, TOPR = 1.9;   // TIP: the end of the rod; the eight-sided decks: from the middle to a side
/* the ladders: at (r, t) the plane it stands in, n the side the body climbs on (in r, t), from g to the floor y;
   over: how far behind the plane the body is set down on the deck */
const LADDERS = [
  { r: 10.2, t: 0, n: [1, 0], g: 0, y: DECK.a }, { r: 8.8, t: 0, n: [1, 0], g: DECK.a, y: DECK.b }, { r: 7.2, t: 0, n: [1, 0], g: DECK.b, y: DECK.c },
  { r: 6.0, t: 0, n: [1, 0], g: DECK.c, y: DECK.d }, { r: 4.3, t: 0, n: [1, 0], g: DECK.d, y: DECK.ring }, { r: 2.5, t: 0, n: [1, 0], g: DECK.ring, y: DECK.e },
  { r: 0.62, t: 0, n: [1, 0], g: DECK.e, y: DECK.big },          // on the corner of the cable shaft
  { r: -1.5, t: 0, n: [1, 0], g: DECK.big, y: DECK.red, over: 0.62 },   // inside the shaft, on the opposite leg
  { r: 0, t: 0.5, n: [0, 1], g: DECK.red, y: DECK.top }           // on the mast
];
const HATCH = { hw: 0.5, out: 1.03 };   // the opening over a ladder: half its width, how far it reaches from the plane

/* ---- flat shapes: convex outlines as lists of [u, v] ---- */
// the part of the convex outline P where a·u + b·v ≤ c
function clip(P, a, b, c) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const A = P[i], B = P[(i + 1) % P.length], da = a * A[0] + b * A[1] - c, db = a * B[0] + b * B[1] - c;
    if (da <= 0) out.push(A);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const k = da / (da - db); out.push([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k]); }
  }
  return out.length > 2 ? out : [];
}
const area = P => P.reduce((s, [a, b], i) => { const [c, d] = P[(i + 1) % P.length]; return s + a * d - c * b; }, 0) / 2;
// the convex outline P without the convex hole H: convex pieces
function cut(P, H) {
  const out = []; let rest = P; if (area(H) < 0) H = [...H].reverse();
  for (let i = 0; i < H.length && rest.length; i++) {
    const [x0, y0] = H[i], [x1, y1] = H[(i + 1) % H.length], a = y1 - y0, b = x0 - x1, c = a * x0 + b * y0;   // a·u + b·v ≤ c: the side of the hole
    const o = clip(rest, -a, -b, -c); if (o.length && Math.abs(area(o)) > 1e-3) out.push(o);
    rest = clip(rest, a, b, c);
  }
  return out;
}
const square = w => [[w, w], [-w, w], [-w, -w], [w, -w]];
// the eight-sided deck: its sides look along u, v and the diagonals, the corners between them
const octagon = R => Array.from({ length: 8 }, (_, k) => { const a = (k + 0.5) * Math.PI / 4, c = R / Math.cos(Math.PI / 8); return [c * Math.cos(a), c * Math.sin(a)]; });
// a box in (r, t) as an outline
const boxRT = (r0, r1, t0, t1) => [uv(r0, t0), uv(r1, t0), uv(r1, t1), uv(r0, t1)];
function hatchOf(L, grow = 0) {
  const w = HATCH.hw + grow, o = HATCH.out + grow;
  return L.n[0] ? boxRT(L.r, L.r + L.n[0] * o, -w, w) : boxRT(L.r - w, L.r + w, L.t, L.t + L.n[1] * o);
}
const edges = P => P.map((a, i) => [a, P[(i + 1) % P.length]]);
/* the decks as they stand: shape: the whole outline (convex pieces of it), floor: the convex pieces left by the openings,
   holes, rails: the railings along its open edges, legs: what stands on it */
function decks() {
  const out = [], corner = (y, from, wide = 2.6) => {   // the landing in the corner by the leg: back to r = from
    const w = halfWidth(y) + 0.25; return clip(clip(clip(square(w), -1 / S2, -1 / S2, -from), -1 / S2, 1 / S2, wide), 1 / S2, -1 / S2, wide);
  };
  const add = (y, shape, holes, rails, o = {}) => {
    let floor = shape; for (const h of holes) floor = floor.flatMap(p => cut(p, h));
    out.push({ y, shape, holes, floor, rails, legs: [], ...o });
  };
  // three sides of the hatch have a rail, the fourth is the ladder
  const guard = L => { const P = hatchOf(L, 0.03); return L.n[0] ? [[P[0], P[1]], [P[1], P[2]], [P[2], P[3]]] : [[P[3], P[0]], [P[1], P[2]], [P[2], P[3]]]; };
  LADDERS.forEach((L, k) => {
    const y = L.y, H = hatchOf(L), G = guard(L), up = LADDERS[k + 1], w = halfWidth(y), at = halfWidth(y + 1), leg = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [a * at, b * at, legR(y) + 0.02]);
    if (y === DECK.ring) {   // the gallery all round, on the inside and the outside of the legs, with the landing in its corner
      const o = w + 1.35, i = w - 0.25, P = corner(y, up.r - 1), q = i - 2.6 * S2, r = (q + i) / S2;
      const shape = [P, [[o, o], [-o, o], [-o, i], [o, i]], [[-o, -i], [o, -i], [o, -o], [-o, -o]], [[-i, i], [-o, i], [-o, -i], [-i, -i]], [[o, i], [i, i], [i, -i], [o, -i]]];
      const inner = [uv(r, 2.6), uv(up.r - 1, 2.6), uv(up.r - 1, -2.6), uv(r, -2.6)];
      add(y, shape, [H], [...G, ...edges(square(o)), [inner[0], inner[1]], [inner[1], inner[2]], [inner[2], inner[3]], [[q, i], [-i, i]], [[-i, i], [-i, -i]], [[-i, -i], [i, -i]], [[i, -i], [i, q]]], { legs: leg });
    } else if (y === DECK.e) {
      const P = square(w + 0.25); add(y, [P], [H, boxRT(-CABLES, CABLES, -CABLES, CABLES)], [...G, ...edges(P)], { legs: leg, shaft: true });
    } else if (y === DECK.big) add(y, [octagon(BIG)], [H], [...G, ...edges(octagon(BIG))], { legs: [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [a * SHAFT, b * SHAFT, 0.1]), eight: BIG });
    else if (y === DECK.red) add(y, [octagon(REDR)], [H], [...G, ...edges(octagon(REDR))], { legs: [[0, 0, MAST_R]], eight: REDR });
    else if (y === DECK.top) add(y, [octagon(TOPR)], [H], [...G, ...edges(octagon(TOPR))], { eight: TOPR });
    else { const P = corner(y, up.r - 1); add(y, [P], [H], [...G, ...edges(P)], { legs: [leg[0]] }); }
  });
  return out;
}
// the radius of a leg at the height y
const legR = y => y < 146 ? 0.27 - 0.13 * y / 146 : 0.09;

/* The tower in the world for a body, a bullet and a grenade. base: the height of the ground in the middle. ladders: as
   those of the houses (src/buildings/ladders.js): the foot x, z on the plane, the normal, the ground g, the top wt and
   the floor behind it yr. floors: the convex pieces a body stands on, the underside y0. plates: the decks as the canopies
   of the city (base, y0, y), the highest first: buildingAt gives the first whose underside is not over the point.
   walls: [ax, az, bx, bz, half, top, bottom], absolute */
const FOOT = { h: 0.5, top: 0.8, half: 1.3 };
function tvWorld(base) {
  const W = ([u, v]) => lmW(TV_F, u, v), flat = P => P.flatMap(W), dir = ([r, t]) => { const [u, v] = uv(r, t); return [u * TV_F[2] - v * TV_F[3], u * TV_F[3] + v * TV_F[2]]; };
  const ladders = [], floors = [], plates = [], walls = [];
  const wall = (a, b, half, y0, y1) => { const A = W(a), B = W(b); walls.push([A[0], A[1], B[0], B[1], half, base + y1, base + y0]); };
  for (const L of LADDERS) {
    const [x, z] = W(uv(L.r, L.t)), [nx, nz] = dir(L.n); ladders.push({ x, z, nx, nz, g: base + L.g, wt: base + L.y, yr: base + L.y, over: L.over });
    const s = 0.3, [a, b] = L.n[0] ? [uv(L.r, -s), uv(L.r, s)] : [uv(L.r - s, L.t), uv(L.r + s, L.t)]; wall(a, b, 0.03, L.g - (L.g ? 0 : 2), L.y + RAIL - 0.1);   // nobody walks through the ladder
  }
  for (const d of decks()) {
    for (const P of d.floor) floors.push({ ring: flat(P), y: base + d.y, y0: base + d.y - PLATE });
    for (const P of d.shape) { const ring = Float32Array.from(flat(P)), bb = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < ring.length; i += 2) { bb[0] = Math.min(bb[0], ring[i]); bb[1] = Math.min(bb[1], ring[i + 1]); bb[2] = Math.max(bb[2], ring[i]); bb[3] = Math.max(bb[3], ring[i + 1]); }
      plates.push({ ring, bb, kind: 12, holes: d.holes.map(h => Float32Array.from(flat(h))), canopy: true, base: d.y - PLATE, top: d.y, y0: base + d.y - PLATE, y: base + d.y }); }
    for (const [a, b] of d.rails) wall(a, b, 0.03, d.y - 0.1, d.y + RAIL - 0.1);   // a running jump clears it
    for (const [u, v, r] of d.legs) wall([u, v], [u, v], r, d.y - 0.1, d.y + 2.4);
    if (d.shaft) for (const [a, b] of edges(boxRT(-CABLES, CABLES, -CABLES, CABLES))) wall(a, b, 0, d.y - 0.1, d.y + 2.4);
  }
  plates.sort((a, b) => b.y - a.y);
  // on the ground: the concrete feet with the legs in them, the cable shaft
  const feet = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => { const c = PROFILE[0][1], e = FOOT.half; return [[a * c - e, b * c - e], [a * c + e, b * c - e], [a * c + e, b * c + e], [a * c - e, b * c + e]]; });
  feet.forEach((P, k) => { for (const [a, b] of edges(P)) wall(a, b, 0, -2, FOOT.top); const c = PROFILE[0][1], [a, b] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][k]; wall([a * c, b * c], [a * c, b * c], 0.3, -2, 4); floors.push({ ring: flat(P), y: base + FOOT.top, y0: -Infinity }); });
  for (const [a, b] of edges(boxRT(-CABLES, CABLES, -CABLES, CABLES))) wall(a, b, 0, -2, 4);
  return { ladders, floors, plates, walls, feet: feet.map(flat) };
}
/* the floor of a deck under the feet at (x, z), absolute, or null: of plates, the highest not over the feet (0.6 m of grace) */
function tvFloor(plates, x, z, feet, pip) {
  const q = plates[0].bb, far = 8; if (x < q[0] - far || x > q[2] + far || z < q[1] - far || z > q[3] + far) return null;
  for (const p of plates) if (p.y <= feet + 0.6 && x >= p.bb[0] && x <= p.bb[2] && z >= p.bb[1] && z <= p.bb[3] && pip(x, z, p.ring)) return p.y;
  return null;
}

export { BANDS, BIG, CABLES, DECK, FOOT, HATCH, LADDERS, MAST_R, PLATE, PROFILE, RAIL, REDR, SHAFT, TIP, TOPR, TV_F, boxRT, clip, decks, edges, halfWidth, legR, octagon, redAt, tvFloor, tvWorld, uv };
