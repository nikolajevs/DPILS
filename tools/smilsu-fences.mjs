import { A, B, LEFT, RIGHT, WALKS_A, WALKS_B } from '../src/landmarks/smilsu-street.mjs';

/* The fences of Smilšu iela between its houses, off the pictures of Mapillary (2020–2024) laid on the line of the houses: what fills them,
   how high, their colour, piers and plinths. They go to YARDS.schoolWorks of yards.js with the other runs set by hand (tools/school-hand.js),
   and the front gardens of tools/fences.mjs give way to them. Openings are left where the pictures show gates.
   [kind, height, from s, to s, colour, pier, plinth]: a run along the outer edge of the walk of that side, at a place where the plan has no
   walk along the line of its ends */
const TAN = ['block', '#cfa06c', 0.2], RED = ['brick', '#a0503a', 0.2], CREAM = ['plaster', '#d6cdb4', 0.16], WHITE = ['plaster', '#dcdbd4', 0.11], CONC = ['plaster', '#a29f98', 0.1], FOOT = [0.25, 'plaster', '#8f8b84'];
const DARK = '#2b2b2b', WINE = '#55262c', BROWN = '#3f2c28', GREEN = '#1f4a3c';
const A_WEST = [
  ['pickets', 1.1, 20.5, 56, '#6e6255', CONC, FOOT], ['boards', 1.65, 57.5, 66.6, '#8a5230'], ['boards', 1.7, 75.3, 84, '#8a4f2c'], ['sheet', 1.65, 87, 102.8, WINE],
  ['sheet', 1.65, 147.3, 154.6, '#3c292b'], ['sheet', 1.9, 156.2, 157.9, '#7e868a'], ['boards', 1.8, 188.3, 190.9, '#3d302b'],
  ['sheet', 1.6, 208.3, 211, '#6c7a86'], ['sheet', 1.8, 214, 218.4, '#4a3a36'], ['boards', 1.6, 218.4, 221.6, '#4c6076'], ['bars', 1.7, 221.6, 227.8, DARK, CREAM, [0.3, 'plaster', '#d6cdb4']], ['sheet', 1.8, 239.2, 241.8, '#6b5850'],
  ['sheet', 1.65, 252.3, 262.6, '#9dbfa2', CONC], ['sheet', 1.75, 274.3, 283.7, '#8f9ba8'],
  ['sheet', 1.75, 327.3, 346.8, '#3a3f46'], ['sheet', 1.95, 361.3, 365.8, '#1f4a34'], ['sheet', 1.6, 377.3, 380.8, '#5a2d2d'], ['sheet', 1.75, 402.3, 408.8, '#a9afb2'], ['boards', 1.7, 419.3, 424.8, '#2c5a3e'], ['sheet', 1.8, 437.3, 440.8, '#9aa0a3'],
  ['boards', 1.7, 455.3, 463, '#1f4f3a'], ['boards', 1.6, 463, 467.3, '#3f6b47'], ['boards', 1.6, 467.3, 475, '#a3503f'], ['boards', 1.7, 475, 495.5, '#5a2422'],
  ['sheet', 1.65, 528.3, 532.8, '#3a3230'], ['boards', 1.7, 545.3, 559.8, '#6fa98a'], ['sheet', 1.8, 570.3, 573, '#24584c', ['brick', '#c9a06a', 0.19]], ['pickets', 1.55, 573, 580.8, '#4a3228', ['brick', '#c9a06a', 0.19], [0.6, 'brick', '#c9a06a']],
  ['sheet', 1.8, 588.3, 591.5, '#3a2b28'], ['pickets', 1.55, 591.5, 608.8, '#4a3228', ['brick', '#c9a06a', 0.19], [0.6, 'brick', '#c9a06a']], ['sheet', 1.85, 625.3, 628.8, '#c3c8ca', ['plaster', '#3c3f42', 0.1]],
  ['sheet', 2, 644.3, 648.7, '#2d4148'], ['sheet', 1.7, 664.2, 679, '#6b2433'], ['sheet', 1.75, 679, 682.8, '#3a1d22'],
  ['sheet', 1.75, 725.3, 734, '#5a2430'], ['sheet', 1.5, 734, 745, '#6b2a2e', RED, [0.5, 'brick', '#a0503a']], ['boards', 1.75, 745, 749.7, '#6b5140'],
  ['euro', 1.5, 759.3, 768, '#b9b5ac'], ['boards', 1.55, 768, 775.8, '#4a4036'], ['sheet', 2, 793.2, 796.8, '#6b3f30'], ['sheet', 1.7, 801.2, 806.8, '#1f5a44'],
  ['boards', 1.75, 815.3, 828.8, '#8d8a84'], ['sheet', 1.8, 838.3, 842, '#1f8a5a'], ['plaster', 1.9, 842, 844.8, '#cfc4aa'], ['plaster', 1.9, 854.2, 855.5, '#cfc4aa'], ['plaster', 1.9, 859, 860, '#cfc4aa'], ['sheet', 1.7, 866.3, 875.8, '#4a2420', ['plaster', '#c9ae4a', 0.12]],
  ['sheet', 1.75, 919.3, 926, '#6b2a24'], ['boards', 1.55, 926, 937.8, '#4a3a34'], ['sheet', 1.75, 945.3, 952.8, '#2f2c2e'], ['sheet', 1.7, 963.3, 975.5, '#8e2a2c', null, [0.45, 'plaster', '#9d9a93']], ['sheet', 1.75, 975.5, 980.8, '#7a2628', ['plaster', '#a29f98', 0.16]],
];
const A_EAST = [
  ['pickets', 1.15, 3, 20.8, '#3f352f', WHITE], ['pickets', 1.15, 26.6, 47.5, '#3f352f', WHITE], ['bars', 1.7, 48.2, 64.6, DARK, TAN, [0.5, 'block', '#cfa06c']], ['bars', 1.7, 69, 82.5, DARK, TAN, [0.5, 'block', '#cfa06c']],
  ['boards', 1.75, 136.5, 149.8, '#2f2623', ['plaster', '#8a8580', 0.13]], ['sheet', 1.8, 149.8, 153, '#5a2a2a'], ['pickets', 1.65, 153, 172.5, '#33302f', ['block', '#8a8580', 0.17]], ['sheet', 1.8, 172.5, 193, '#3a2b28'], ['boards', 1.6, 197, 201.8, '#6a6a66'],
  ['sheet', 1.75, 215.3, 221.8, '#3f3a3a', ['block', '#a89f92', 0.19]], ['block', 1.7, 231.2, 233, '#c4b296'], ['sheet', 1.85, 233, 235.9, '#1f6a4a'], ['sheet', 1.75, 247.3, 262, '#4a2228', ['plaster', '#d8d6d0', 0.14]], ['sheet', 1.65, 266, 274.8, '#a9adb0'],
  ['boards', 1.75, 327.3, 349.8, '#96684c', CONC, FOOT], ['boards', 1.85, 353.3, 358, '#4a4f3c'], ['sheet', 1.95, 358, 361.7, '#3a4a34'], ['sheet', 1.75, 388.3, 400.4, '#3f2a28'], ['sheet', 1.9, 403.8, 411.8, '#5a5a34'],
  ['sheet', 1.7, 421.3, 428, '#7a2f2c'], ['sheet', 1.7, 428, 437.8, '#3a3a3e'], ['sheet', 1.8, 450.3, 455.5, '#4a3030', ['brick', '#b0886a', 0.19]], ['boards', 1.75, 458.8, 461.8, '#2f6a45'], ['sheet', 1.85, 475.3, 484.8, '#4a302c'],
  ['boards', 2.2, 513.2, 523.5, '#33261f'], ['pickets', 1.85, 523.5, 545, '#3a2b24'], ['boards', 1.7, 545, 559.8, '#2f5a3e'], ['sheet', 1.8, 568.3, 575, GREEN], ['sheet', 1.6, 578.4, 585.8, '#1f3f30'],
  ['boards', 1.85, 595.3, 613, '#5a5a48'], ['sheet', 1.8, 613, 630.8, GREEN], ['sheet', 1.8, 646.3, 663, '#4a302c'], ['boards', 1.8, 663, 682.7, '#5a4a38'],
  ['sheet', 1.8, 722.3, 746, '#3a2826'], ['sheet', 1.8, 746, 755.8, '#4a342e', ['block', '#b8a68a', 0.17]], ['sheet', 1.65, 768.3, 775, '#33261f', CONC], ['sheet', 1.8, 775, 778, '#2f5a40'], ['sheet', 1.9, 781.4, 786.6, '#1f5a44', null, [0.5, 'plaster', '#9d9a93']], ['sheet', 1.85, 786.6, 790.8, '#1f5a44', ['block', '#c0ae90', 0.17]],
  ['sheet', 1.75, 810.3, 820, '#2f2b2c'], ['sheet', 1.75, 820, 826.8, '#5f6a78'], ['sheet', 1.85, 849.3, 853.2, '#4a3a36'], ['pickets', 1.85, 853.2, 873, '#5a3228', null, [0.5, 'plaster', '#9d9a93']], ['sheet', 1.8, 876.4, 879.8, '#4a302a'],
  ['sheet', 1.75, 922.3, 932, '#33261f'], ['boards', 1.9, 935.5, 952.8, '#55524c'], ['sheet', 1.75, 965.3, 975.5, '#5a2f2c'], ['sheet', 1.85, 988.3, 1003, '#2f2423'], ['sheet', 1.8, 1006.5, 1023.8, '#2f2423'],
];
const B_NORTH = [
  ['pickets', 1.3, 42.3, 47.6, '#2f6a45'], ['sheet', 1.85, 65.3, 69.8, '#cfc3a0'], ['sheet', 1.9, 101.3, 104.6, '#d4d7d8'], ['boards', 1.95, 108.3, 110, '#3a5a9a'], ['sheet', 1.95, 110, 111.8, '#1f4a38'],
  ['boards', 1.85, 163.3, 166.8, '#a39a90'], ['sheet', 1.9, 174.3, 178.8, '#4a3834', ['plaster', '#d8a598', 0.16]], ['sheet', 1.8, 194.3, 201.5, '#8fa868'], ['sheet', 1.8, 201.5, 204.8, '#2f8a55'], ['sheet', 1.85, 230.3, 233.5, '#5f6672'], ['sheet', 1.85, 236.8, 239.8, '#a3b57a'],
];
const B_SOUTH = [
  ['sheet', 1.8, 46.3, 48, '#2f2b2a'], ['boards', 1.9, 48, 57, '#a8a5a0'], ['boards', 1.65, 57, 76, '#3f3129'], ['sheet', 1.85, 79.2, 84.8, '#43262a'], ['sheet', 1.95, 96.3, 100.7, '#5a2624'],
  ['sheet', 1.85, 112.3, 117.5, '#1f5a40'], ['sheet', 1.85, 121, 133, '#1f4a3a'], ['boards', 1.8, 167.3, 175.7, '#3a2f2a'], ['sheet', 1.9, 190.2, 192.8, '#5a3230'],
  ['boards', 1.7, 202.3, 209.7, '#5f3a34'], ['sheet', 1.8, 225.3, 232.5, '#7f858c'], ['pickets', 1.6, 232.5, 237, '#4a3a30'], ['sheet', 1.8, 240.3, 242.8, '#80868c'],
];
// the railings of steel tube beside the walks: [height, [s, d]…]
const FRAMES = [[A, 0.9, [690.3, -11.2], [697.8, -11.2]], [A, 0.9, [1226, -11.4], [1328, -11.4]], [A, 0.9, [1340, -11.3], [1406, -11.3]], [B, 0.95, [2, 10.2], [28.2, 10.3]], [B, 0.95, [30, 10.9], [45.6, 10.9]]];

// how far off the axis the walks of a side end at s; between two walks along the line from one to the other
function edgeOf(walks, side) {
  const P = walks.filter(w => w.side === side).flatMap(w => w.edge.filter(([s]) => s >= w.from - 1 && s <= w.to + 1)).sort((a, b) => a[0] - b[0]);
  return s => { let k = 0; while (k < P.length - 2 && s > P[k + 1][0]) k++; const [a, b] = [P[k], P[k + 1]], t = Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0] || 1))); return a[1] + (b[1] - a[1]) * t; };
}
const flat = (X, pts) => X.way(pts).flatMap(([s, d]) => X.at(s, d).map(v => Math.round(v * 10) / 10));
function smFences() {
  const out = [];
  for (const [X, walks, side, list] of [[A, WALKS_A, LEFT, A_WEST], [A, WALKS_A, RIGHT, A_EAST], [B, WALKS_B, LEFT, B_NORTH], [B, WALKS_B, RIGHT, B_SOUTH]]) {
    const edge = edgeOf(walks, side);
    for (const [kind, h, s0, s1, colour, pier, plinth] of list) {
      const r = [kind, h, flat(X, [[s0, side * (edge(s0) + 0.15)], [s1, side * (edge(s1) + 0.15)]]), colour];
      if (pier || plinth) r.push(pier || null); if (plinth) r.push(plinth); out.push(r);
    }
  }
  return out.concat(FRAMES.map(([X, h, ...pts]) => ['frame', h, flat(X, pts), '#a3a8aa']));
}
export { A_EAST, A_WEST, B_NORTH, B_SOUTH, FRAMES, smFences };
