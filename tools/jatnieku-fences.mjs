import { A0, B0, J, LEFT, RIGHT, WALKS_J } from '../src/landmarks/jatnieku-street.mjs';

/* The fences of Jātnieku iela between its houses, off the pictures of Mapillary (2020–2022) laid on the line of the houses: what fills them,
   how high, their colour, piers and plinths. They go to YARDS.schoolWorks of yards.js with the other runs set by hand (tools/school-hand.js),
   and the front gardens of tools/fences.mjs give way to them. Openings are left where the pictures show gates for cars.
   [kind, height, from s, to s, colour, pier, plinth]: a run along the outer edge of the walk of that side; s from the corner of Andreja
   Pumpura iela (A), from Ventspils iela (B) */
const YELLOW = ['brick', '#c2a05a', 0.19], TAN = ['block', '#cdb98a', 0.19], GREY = ['block', '#8a8580', 0.17], PINK = ['block', '#c9a0a0', 0.19], CREAM = ['block', '#c9bfa5', 0.19], POSTS = ['plaster', '#d8d5cd', 0.1], FOOT = [0.35, 'plaster', '#8f8b84'];
const B_LEFT = [
  ['boards', 1.7, 40, 45, '#b5574a'], ['boards', 1.5, 45, 51, '#8a7f70'], ['sheet', 1.7, 69, 75, '#2f6a4a'], ['sheet', 1.8, 75, 80, '#1f3a30'], ['sheet', 1.7, 80, 86, '#3f7a55'], ['boards', 1.7, 120, 122.5, '#3a302a'], ['sheet', 1.9, 145.6, 150.8, '#1f7a50'],
  ['sheet', 1.9, 201.2, 208, '#5a9a58', ['brick', '#9a4a3a', 0.19]], ['boards', 1.6, 212.6, 219, '#1f5a3a'], ['sheet', 1.9, 230, 236.4, '#0f4a38'], ['sheet', 2, 246.4, 253.8, '#1f3f2a'], ['boards', 1.9, 274.2, 281.4, '#26221f'], ['sheet', 1.8, 298.2, 303.5, '#8a3a34'], ['sheet', 1.7, 303.5, 307.3, '#3a3534'],
  ['sheet', 1.8, 328, 332, '#8a3a34'], ['sheet', 2, 332, 346, '#7a8490'], ['sheet', 1.9, 353.2, 356.6, '#5a2a2c', YELLOW], ['panel', 1.6, 388.5, 404.5, '#8f8b84', GREY], ['slats', 1.5, 405, 422, '#8b8f90', PINK, FOOT],
  ['boards', 1.6, 450, 455, '#8a7f74'], ['sheet', 1.9, 466, 473.2, '#7a3a38'], ['boards', 1.6, 491.4, 503.6, '#6a625a'], ['sheet', 1.9, 504.2, 514, '#3f2826', ['brick', '#b5935a', 0.19], [0.6, 'stone', '#8f8a80']], ['sheet', 1.8, 514, 519, '#3a2a28'], ['sheet', 1.8, 531.5, 534.4, '#5a2a28'], ['boards', 1.6, 542.3, 548.5, '#4a3228'],
  ['sheet', 1.8, 598.3, 627.6, '#3f2624'], ['sheet', 1.8, 638.4, 643, '#4a3026'], ['brick', 1.9, 684, 691, '#cfcac0'], ['bars', 1.7, 697, 699.7, '#6a5e54'], ['sheet', 1.8, 709.5, 717, '#2e2220'], ['bars', 1.5, 717, 720.5, '#4a4038', ['brick', '#c9a24a', 0.19], [0.5, 'brick', '#c9a24a']], ['sheet', 1.8, 720.5, 727, '#4a2a28'],
  ['sheet', 2.1, 736, 745.6, '#2a2220', null], ['boards', 1.4, 750.4, 752.8, '#3a2a28'], ['sheet', 2, 797, 802.5, '#7a7e80'], ['sheet', 2.1, 802.5, 807.8, '#3a2a28'], ['block', 1.8, 817, 822, '#8a8070'], ['plaster', 1.6, 831, 836, '#dcdad4'], ['sheet', 1.7, 847, 856.6, '#5a1f26', CREAM],
  ['boards', 1.6, 866.2, 873.4, '#b8b2a4'], ['sheet', 1.4, 909.7, 912, '#3a6a78'],
];
const B_RIGHT = [
  ['boards', 1.5, 22, 27, '#8a6a4a'], ['boards', 1.6, 27, 33.5, '#4a3a28'], ['sheet', 1.8, 33.5, 41.5, '#332624'], ['sheet', 1.9, 52.5, 60, '#4a2222'], ['mesh', 1.5, 78.2, 84.8, '#4a4f4a'], ['sheet', 1.9, 99.8, 103.8, '#4a2826'], ['sheet', 1.9, 120.6, 124.4, '#c9cdd0'],
  ['sheet', 1.9, 205.2, 213, '#3a2426'], ['sheet', 1.8, 213, 221.5, '#201e1e'], ['boards', 1.6, 230, 236, '#23201f'], ['boards', 1.6, 236, 241, '#7a9a70'], ['sheet', 2, 265.6, 273.3, '#6a7886'], ['sheet', 2, 291.5, 297.8, '#8a9298'], ['sheet', 1.9, 317.6, 324.3, '#3f2624'], ['sheet', 2, 333, 341, '#3a1f20'], ['mesh', 1.1, 342, 367, '#7d827f'],
  ['sheet', 2, 494, 497.8, '#3a2a28'], ['sheet', 1.8, 510.2, 517, '#3a2824'], ['sheet', 1.7, 517, 521.5, '#5f5f63'], ['sheet', 1.7, 543.3, 555, '#56565a'], ['brick', 1.7, 555, 557, '#8a4a3a'],
  ['boards', 1.1, 668, 671.4, '#5a2a2c', null, FOOT], ['sheet', 1.7, 709.4, 724.3, '#5a2430', POSTS], ['sheet', 1.7, 736, 745, '#4a1f2c', POSTS], ['boards', 1.5, 746, 765, '#7a7870'], ['boards', 1.4, 785, 795.2, '#7a8070'], ['sheet', 1.6, 802, 804.5, '#9a4a3a'], ['boards', 1.4, 804.5, 811, '#7a766a'],
  ['sheet', 1.7, 811, 815, '#4a2428'], ['boards', 1.6, 815, 817, '#7a7870'], ['sheet', 1.7, 817, 820.4, '#33201f'], ['boards', 1.5, 836.6, 846.5, '#6a665c'], ['sheet', 1.9, 883.8, 891, '#5a2226'], ['boards', 1.5, 894.5, 911, '#5a3f2c'], ['boards', 1.5, 941.4, 960.5, '#6f6a60'],
];
// by Andreja Pumpura iela, on the right: brown sheets before the yard beside the house 6, the gate, green boards, the wall of green panels
const A_RIGHT = [['sheet', 1.9, 75.8, 90.4, '#2e2523', null, [0.25, 'plaster', '#8f8b84']], ['sheet', 1.9, 91, 95.2, '#2e2523', null], ['sheet', 1.9, 128, 129.6, '#3f6a4a'], ['boards', 1.8, 133.5, 142, '#3f6a4a'], ['panel', 1.9, 143, 153, '#a9b8a0']];
const A_LEFT = [['boards', 1.75, 200.3, 217, '#9aa0a4'], ['block', 1.5, 226, 236, '#cdb98a', TAN]];
/* Those that do not follow the walk: [kind, height, [s, d]…, colour, pier, plinth], s of the whole axis: the wall of rough blocks before the
   houses at the bend, the low one with bars that goes on from it, the mesh along the yards at the houses 46, the railings of steel tube */
const b = s => s + B0, a = s => s + A0;
const ALONG = [['block', 1.9, [[0.5, 5.35], [8, 5.35]], '#8f8478', ['block', '#9a8e80', 0.2]], ['block', 1.9, [[14.5, 5.35], [17, 5.35]], '#8f8478', ['block', '#9a8e80', 0.2]], ['block', 1.9, [[24.6, 5.35], [31.5, 5.6], [33.5, 5.9]], '#8f8478', ['block', '#9a8e80', 0.2]],
  ['bars', 1.8, [[33.7, 6.1], [40, 7], [50, 8.5]], '#26282a', ['block', '#8a4a3e', 0.2], [0.75, 'block', '#8a4a3e']],
  ['frame', 0.95, [[b(596.5), 6.95], [b(618), 6.95], [b(654.5), 7.1]], '#8a6250']];

function edgeOf(side) {
  const P = WALKS_J.filter(w => w.side === side).flatMap(w => w.edge.filter(([s]) => s >= w.from - 1 && s <= w.to + 1)).sort((p, q) => p[0] - q[0]);
  return s => { let k = 0; while (k < P.length - 2 && s > P[k + 1][0]) k++; const [p, q] = [P[k], P[k + 1]], t = Math.max(0, Math.min(1, (s - p[0]) / (q[0] - p[0] || 1))); return p[1] + (q[1] - p[1]) * t; };
}
const flat = pts => J.way(pts).flatMap(([s, d]) => J.at(s, d).map(v => Math.round(v * 10) / 10));
function jnFences() {
  const out = [], put = (kind, h, p, colour, pier, plinth) => { const r = [kind, h, p, colour]; if (pier || plinth) r.push(pier || null); if (plinth) r.push(plinth); out.push(r); };
  for (const [side, list, o] of [[LEFT, A_LEFT, a], [RIGHT, A_RIGHT, a], [LEFT, B_LEFT, b], [RIGHT, B_RIGHT, b]]) {
    const edge = edgeOf(side); for (const [kind, h, s0, s1, colour, pier, plinth] of list) put(kind, h, flat([s0, s1].map(s => [o(s), side * (edge(o(s)) + 0.15)])), colour, pier, plinth);
  }
  for (const [kind, h, pts, colour, pier, plinth] of ALONG) put(kind, h, flat(pts), colour, pier, plinth);
  return out;
}
export { ALONG, A_LEFT, A_RIGHT, B_LEFT, B_RIGHT, jnFences };
