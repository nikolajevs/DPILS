/* ---------- round the ice hall: the square before it, the yard behind it ----------
   Numbers only, in the frame of the hall (src/ledus/plan.mjs: u from the front to the back, v to the south; metres, heights
   absolute), from the orthophoto of LGIA (0.25 m) and the photographs of Mapillary (2020–2021) and of the press; drawn by yard.js. */
const box = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
// the fence of the yard: red steel beams one over another between posts; the two gates stand open
const FENCE = [[[70.7, -20.3], [75.2, -20.3]], [[80.4, -20.3], [82.2, -17], [83.7, -13.2], [84.9, -9.5], [85.6, -6], [86, -2], [85.9, 2], [85.4, 6], [84.4, 10], [82.9, 14], [80.7, 17.8], [79.9, 17.8]], [[74.5, 17.8], [70.7, 17.8]]];
const FENCE_TOP = 3.85, GATES = [[75.2, -20.3, 80.4, -20.3], [74.5, 17.8, 79.9, 17.8]];
// what stands in the yard: a cabin, the cooling frame, a blue container; the white cabin of the electric company outside
const CABIN = { at: [70.9, 73.9, -19.6, -17.5], y: 5.1 }, COOLER = { at: [71.6, 74.1, -16.6, -8.9], y: 5.1 }, TANK = { at: [75.4, 76.7, -14.6, -11.2], y: 3.3 }, SUB = { at: [85.3, 88.9, 17.9, 21.3], y: 4.1 };
/* the square: the round of it with three towers of flowers, the steps of stripes between it and the hall, the arc along the
   curved glass */
const ROUND = { u: -50.5, v: -1.2, r: 17 }, ARC = { u: 11.07, v: 0, r: 35.1 };   // the middle and the radius of the round, of the red line of the arc
const TOWERS = [[-54.2, -2.9], [-47.6, -5.7], [-47.8, 1.5]];
const POTS = [[-20.2, -9.4], [-20.9, -5.2], [-21.2, 2.6], [-20.6, 6.9]];
const LAMPS = [[-24.6, -4.6], [-24.6, 0.4], [-22.5, -18.5], [-34.4, -3.6], [-34.4, 0.4], [-20.6, 13.6]];
const FLAGS = Array.from({ length: 6 }, (_, i) => [-27.5 - 1.9 * i, 17.4 + 2.2 * i]);
const TREE = [-13.6, 21.4];   // the maple in its round kerb by the southern corner
const SOLIDS = [
  ...FENCE.flatMap(L => L.slice(1).map((q, i) => { const p = L[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = -(q[1] - p[1]) / l * 0.12, b = (q[0] - p[0]) / l * 0.12; return { ring: [[p[0] + a, p[1] + b], [q[0] + a, q[1] + b], [q[0] - a, q[1] - b], [p[0] - a, p[1] - b]], y: FENCE_TOP, fence: true }; })),
  ...[CABIN, COOLER, TANK, SUB].map(o => ({ ring: box(...o.at), y: o.y })),
  ...POTS.map(([u, v]) => ({ ring: box(u - 0.4, u + 0.4, v - 0.4, v + 0.4), y: 1.85 })), ...TOWERS.map(([u, v]) => ({ ring: box(u - 0.75, u + 0.75, v - 0.75, v + 0.75), y: 3.3 }))
];

export { ARC, CABIN, COOLER, FENCE, FENCE_TOP, FLAGS, GATES, LAMPS, POTS, ROUND, SOLIDS, SUB, TANK, TOWERS, TREE, box };
