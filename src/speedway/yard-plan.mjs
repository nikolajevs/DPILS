import { SPW_AXIS } from '../landmarks/speedway-axis.mjs';
import { lmW } from '../landmarks/frame.mjs';
import { boxRing } from '../landmarks/void-kit.mjs';
import { G0, Y } from './stand-kit.mjs';

/* ---------- round the track: the pits, the canopies over the two entrances, the gates, the masts ----------
   Numbers only, in the frame of the track (u to Puškina iela, v to Jelgavas iela), heights h over the track; drawn by yard.js,
   the solids stop a body and a shot on the page and on the server. From the orthophoto and the laser scan of LGIA, Mapillary
   (2019–2023) and the plan of the club. The fences round the site are runs of yards.js (tools/speedway-fences.mjs). */
const F = SPW_AXIS.f;
// the pits: eighteen boxes of two metres under nine blue gables, open to the paddock; low boards between them, a wall behind
const PITS = { u0: -110.9, u1: -106, v0: -18, v1: 18.4, n: 18, h: 3.5, ridge: 4.6, board: 1.2, back: 2.7 };
const pitV = i => PITS.v0 + (PITS.v1 - PITS.v0) * i / PITS.n;
// the two cabins behind the workshop: the changing rooms and the showers
const CABINS = [{ at: [-97.7, -89.4, 56.5, 59.2], h: 3 }, { at: [-97.7, -89.4, 60.4, 63.5], h: 3 }];
// the canopies: over the main entrance from Jelgavas iela, over the one from Puškina iela; [u0, u1, v0, v1], the foot and the top of the plate
const MAIN = { at: [-7, 1.7, 63.6, 68.5], y0: 3.05, y: 3.85, posts: [[-6.4, 64.2], [1.1, 64.2], [-6.4, 67.4], [1.1, 67.4]] }, SIDE = { at: [99.4, 104.2, -29.4, -20.8], y0: 3.2, y: 4, posts: [[100, -28.8], [100, -21.4], [103.5, -28.8], [103.5, -21.4]] };
const SUB = { at: [100.7, 103.1, -47.3, -42.4], h: 2.7 };   // the transformer by Puškina iela
/* the gates of blue sheet: the middle, half the width, the line they hang in (ax: across it), the way their leaves stand open;
   h: their height */
const GATES = [{ ax: 'u', at: 103.2, c: -12.9, w: 2.5, open: -1, h: 2.3 }, { ax: 'u', at: -114.1, c: 41.2, w: 3.3, open: 1, h: 2.5 }];
const leaves = GATES.flatMap(g => [-1, 1].map(s => { const c = g.c + s * (g.w - 0.05), a = [g.at + g.open * 0.1, c], b = [g.at + g.open * (g.w - 0.1), c + s * 0.25]; return { g, a, b }; }));
// the low walls and the steps of things: what stands in the paddock [type, u0, u1, v0, v1, h]
const KIT = [['tyres', -100.9, -99.7, 21.5, 24.5, 1.2], ['tank', -108.9, -107.6, -21.9, -20.4, 1.5], ['bins', -98.6, -96.9, 46, 46.8, 1.3], ['barrier', -88.4, -87.9, 20.5, 23.7, 1], ['barrier', -91, -90.5, -19, -15.8, 1]];

/* the masts: twelve, a cross-beam with seven lamps on each; out: away from the track */
const MASTS = [[-56.6, 45.4], [-50, -46], [-92, -3.2], [-84.5, 27.3], [-77.9, -30.5], [-17.2, -46.2], [15.4, -46.5], [49.9, -46.4], [76.8, -32.9], [90.9, -4.6], [82.9, 26], [55.4, 45.6]];
const MAST = { top: 15.2, r: 0.2, head: 2.7, lamps: 7 };

/* the tall old trees between stand A and the fence along Jelgavas iela and behind the pits: [u, v, height, the radius of the crown],
   where the laser scan found them (lidar-trees.js), their crowns kept clear of the stand */
const TREES = [[-98.1, 66.9, 16, 4.6], [-75.4, 65.6, 18, 5.4], [-65.5, 66.2, 18, 5], [-47.1, 66.3, 18, 3.7], [-40.1, 66.9, 19, 4], [-33, 66.4, 18.5, 3.7], [-27.6, 66.5, 18.5, 3.7], [-18.1, 66.6, 19, 3.9], [13, 67, 16, 3.9], [31.5, 66.9, 17, 3.9], [46.4, 66.9, 15, 3.8], [-112.6, -9.7, 15, 3.9], [-112.6, 0.7, 15, 3.7], [-112.6, 17.7, 18, 4.3]];
const thin = ([a, b], [c, d], t) => { const L = Math.hypot(c - a, d - b), p = -(d - b) / L * t / 2, q = (c - a) / L * t / 2; return [[a + p, b + q], [c + p, d + q], [c - p, d - q], [a - p, b - q]]; };
const SOLIDS = [
  { ring: boxRing(PITS.u0, PITS.u0 + 0.2, PITS.v0, PITS.v1), h: PITS.back }, ...[...Array(PITS.n + 1).keys()].map(i => ({ ring: boxRing(PITS.u0 + 0.2, PITS.u1 - 0.9, pitV(i) - 0.1, pitV(i) + 0.1), h: i % PITS.n ? PITS.board : PITS.back })),
  ...CABINS.map(o => ({ ring: boxRing(...o.at), h: o.h })), { ring: boxRing(...SUB.at), h: SUB.h }, ...leaves.map(l => ({ ring: thin(l.a, l.b, 0.2), h: l.g.h })), ...KIT.map(([, a, b, c, d, h]) => ({ ring: boxRing(a, b, c, d), h }))
].map(o => ({ ring: o.ring, y: Y(o.h), h: o.h }));
const PLATES = [{ at: [PITS.u0 - 0.2, PITS.u1 + 0.3, PITS.v0 - 0.2, PITS.v1 + 0.2], y0: PITS.h, y: PITS.h + 0.55 }, MAIN, SIDE].map(p => ({ ring: boxRing(...p.at), y0: p.y0, y: p.y }));
// posts for the body alone: [u, v, half the thickness]
const POSTS = [...MASTS.map(([u, v]) => [u, v, 0.45]), ...[...Array(PITS.n + 1).keys()].map(i => [PITS.u1 - 0.1, pitV(i), 0.06]), ...MAIN.posts.map(p => [...p, 0.12]), ...SIDE.posts.map(p => [...p, 0.12])];

const flat = ring => ring.flatMap(([u, v]) => lmW(F, u, v));
// for the server and the page: the plates as canopies { ring, top, base, y0, y }; the posts [x, z, x, z, half]
const spwPlates = () => PLATES.map(p => ({ ring: flat(p.ring), top: p.y - p.y0 + 3, base: G0, y0: Y(p.y0), y: Y(p.y) }));
const spwPosts = () => POSTS.map(([u, v, r]) => { const [x, z] = lmW(F, u, v); return [x, z, x, z, r]; });
const solidsOf = () => SOLIDS.map(o => ({ ring: flat(o.ring), y: o.y }));

export { CABINS, GATES, KIT, MAIN, MAST, MASTS, PITS, PLATES, POSTS, SIDE, SOLIDS, SUB, TREES, flat, leaves, pitV, solidsOf, spwPlates, spwPosts, thin };
