/* ---- Rīgas iela, the street itself: the plan ----
   Where everything of the street lies: the paving of its pedestrian part from Cietokšņa iela to the station, the part by the
   shopping centre "Solo" rebuilt in 2020, and what stands on them. Read off Mapillary pictures of May 2020 laid flat on the
   ground (one every 6 m, 2 cm a pixel), their places along the street taken from the orthophoto of LGIA; the tools are described in
   docs/city-places.md, "Rīgas iela". Numbers only: no drawing and no imports from the city, so that the streets
   (src/world/streets.js), the trees (src/world/trees.js) and the landmark that draws it (src/landmarks/rigas.js) read the same.

   A place on the street is (s, d): s metres along it from Cietokšņa iela to the station, d metres off the middle of the
   red band, + to the north, as measured in the pictures. In the city of the game some houses stand nearer to the street than they do
   (on the south side by up to 3 m between Mihoelsa and Viestura iela), so the middle is moved between them (SHIFT) and the
   sidewalks are drawn narrower where they must be (NORTH, SOUTH): at() does that, the measured numbers stay as they are. */
const AXIS = [[-1300.3, 1187.4], [-1249, 1155.7], [-1215, 1133.9], [-1040.3, 1024], [-1036, 1020.7], [-965.9, 975.9], [-813, 877.4], [-805.5, 872.1]];
const SOLO = [[-1416.4, 1257.9], [-1307.7, 1191.7]];
const WEST = [[-1541.3, 1331.6], [-1555.8, 1340.5], [-1621.2, 1379.2], [-1656.3, 1400.5], [-1720.9, 1438.5], [-1739.9, 1449.6], [-1769.8, 1467.9], [-1845, 1515.5], [-1857.9, 1522.5]];
const RED = 2.68, EDGE = 2.95;   // half the red band; with the drain and the stones along it
const SHIFT = [[0, 0], [118, 0], [135, 1.2], [160, 1.1], [200, 0.45], [230, 0.2], [255, 0], [400, 0], [470, -0.3], [587, -0.35]];
const NORTH = [[0, 1], [130, 1], [160, 0.9], [225, 0.95], [243, 0.78], [262, 0.74], [290, 0.78], [300, 0.9], [330, 1], [344, 0.93], [360, 0.93], [376, 0.86], [392, 0.92], [410, 1], [436, 0.95], [446, 0.82], [468, 0.75], [495, 0.69], [505, 0.78], [516, 0.72], [530, 0.82], [560, 0.87], [587, 1]];
const SOUTH = [[0, 1], [122, 1], [135, 0.62], [160, 0.7], [200, 0.82], [230, 0.72], [250, 1], [587, 1]];
const table = (T, s) => { if (s <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (s <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]); } return T[T.length - 1][1]; };
// a line with its bends rounded off: line(s) → [x, z, the direction along it]
function lineOf(P) {
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const on = s => { let k = 0; while (k < P.length - 2 && s > S[k + 1]) k++; const t = (s - S[k]) / (S[k + 1] - S[k]); return [P[k][0] + (P[k + 1][0] - P[k][0]) * t, P[k][1] + (P[k + 1][1] - P[k][1]) * t]; };
  const line = s => { const a = on(s - 4), m = on(s), b = on(s + 4), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [(a[0] + m[0] + b[0]) / 3, (a[1] + m[1] + b[1]) / 3, dx / l, dz / l]; };
  line.total = S[S.length - 1]; return line;
}
const mid = lineOf(AXIS), solo = lineOf(SOLO), west = lineOf(WEST), LENGTH = mid.total, SOLO_LENGTH = solo.total;
const off = (l, d) => [l[0] + l[3] * d, l[1] - l[2] * d];
// d as measured → metres off the middle in the city of the game, for the pedestrian part and for the part by "Solo"
const drawn = (s, d) => { const a = Math.abs(d); return table(SHIFT, s) + (a <= EDGE ? d : Math.sign(d) * (EDGE + (a - EDGE) * table(d > 0 ? NORTH : SOUTH, s))); };
const at = (s, d) => off(mid(s), drawn(s, d));
const soloDrawn = d => 0.6 + (d < -EDGE ? -EDGE + (d + EDGE) * 0.81 : d > EDGE ? EDGE + (d - EDGE) * 0.75 : d);
const soloAt = (s, d) => off(solo(s), soloDrawn(d));
// (x, z) → [s, metres off the line in the city of the game]
function along(P, x, z) {
  let best = null, s = 0;
  for (let k = 0; k + 1 < P.length; k++) {
    const a = P[k], b = P[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, t = (x - a[0]) * ux + (z - a[1]) * uz, d = (x - a[0]) * uz - (z - a[1]) * ux, e = Math.abs(d) + Math.max(0, -t, t - L) * 3;
    if (!best || e < best[0]) best = [e, s + t, d]; s += L;
  }
  return [best[1], best[2]];
}

/* The streets across: where their striped paving begins and ends along Rīgas iela (Viestura, Alejas, Krāslavas iela). It lies level
   with the walks, without kerbs; the red band stops at it. */
const ACROSS = [[252.4, 260.2], [303.6, 313.4], [394.4, 405]];
const boxAt = side => side > 0 ? 3.35 : -3.65;   // where the boxes of flowers stand by "Solo"
const START = -2.6, END = 578.6;   // the kerb of Cietokšņa iela, the kerb of the hatched lay-by on Stacijas iela
// the patches of old cobbles under the trees and the benches: from, to, the near and the far edge
const PATCH = [[8.6, 17.3, 4.6, 7.1], [21.1, 29, 4.4, 6.8], [162.1, 169, 4.1, 6.4], [176.8, 188.6, 4, 6.3], [203.1, 209.7, 4.1, 6.2],
  [222.5, 233.6, 4, 6.6], [241, 245.6, 4.5, 6.8], [275.9, 291.6, 4.1, 5.9], [352, 359, 4.2, 6.5], [372, 380, 4.2, 6.3], [486.4, 497.9, 4.8, 7],
  [514.3, 524, 5.2, 7.1], [544.4, 554.1, 5.1, 7.1], [8.2, 17.9, -4.1, -6.7], [57.1, 65.4, -4.2, -6.7], [68.9, 76.2, -4.1, -6.4],
  [141, 148.3, -4.1, -6.6], [165.1, 176, -4.1, -6.7], [187.1, 196.6, -4.1, -6.6], [214.9, 230.5, -4.1, -6.9], [275.8, 284.2, -4.3, -7.4],
  [342.7, 347.6, -3.8, -6.4], [367, 384.2, -3.8, -6.1], [423, 427.4, -4.7, -7], [437, 447.6, -4.7, -7.4], [454.8, 463.5, -4.7, -7.3],
  [492.8, 501.5, -4.7, -8.4], [517.4, 522.6, -3.9, -6.5], [544.5, 554.1, -4.6, -7.2]];
// the young trees, each in an iron grate with a cage round the trunk; a third number: the tree is gone, the grate is left
const YOUNG = [[8.8, -4.9], [17.1, -5.1], [36.1, -5], [44.9, -5], [58.4, -5.1], [73.6, -5.1], [109.2, -5.2], [116, -5.3], [141.4, -5.1], [147.6, -5],
  [165.5, -5], [175.2, -5.1], [187.5, -5.1], [196.2, -5], [209.7, -5], [229.5, -5.4], [243.9, -5.4], [267.6, -5.5], [277.9, -5.1], [292.3, -5.4],
  [369.2, -5.1], [376, -5], [383.4, -4.9], [390, -5, 1], [412.8, -6], [446.9, -5.9], [455.7, -5.9], [463, -5.8], [500.5, -5.9], [521.8, -5.1],
  [533.3, -5.8, 1], [553.2, -5.9], [135.4, 5], [147.5, 4.9], [162.6, 4.9], [176.9, 4.7], [188.6, 4.7], [197.8, 4.7], [245.3, 5], [265.3, 4.7],
  [274.5, 4.7], [291.1, 5], [299.4, 5], [358.3, 5.7], [374, 5.5], [379.8, 5.5], [436.3, 5.9], [524.3, 6.2], [553.5, 6.2]];
/* the raised beds of granite: from, to, the near and the far face, where the old chestnut stands (off the first end; 0: none), flowers (1: in the
   first half, 2: in the second, 3: all over; else red mulch) */
const BED = [[34.5, 43.7, 4.5, 6.6, 4.2, 1], [49.8, 58.4, 4.5, 6.6, 6, 0], [63, 73.4, 4.5, 6.6, 5.2, 0], [81, 85.1, 4.5, 6.6, 2, 0],
  [102.4, 109.3, 4.5, 6.6, 1.2, 2], [115.9, 122.4, 4.5, 6.6, 2.2, 2], [209.5, 216.3, 4.2, 6.3, 3.4, 0], [218.1, 225.3, 4.2, 6.3, 3.6, 0],
  [339.8, 347.5, 4.6, 6.5, 5.6, 0], [411.8, 413.7, 5, 6.4, 0.9, 0], [422.3, 423.6, 5, 6.4, 0, 0], [445.8, 450.4, 4.8, 6.9, 2.7, 0],
  [467.5, 472.6, 4.9, 7, 2.6, 0], [481.3, 486.2, 4.9, 7, 3.4, 0], [497.9, 502.8, 4.9, 7, 2.3, 0], [513.6, 519.1, 4.8, 6.9, 4.4, 0],
  [537.8, 544.2, 4.9, 7, 2.8, 0], [319.9, 329.1, -3.8, -6.2, 8.1, 1], [329.9, 336, -3.8, -6.2, 3.2, 0], [348, 352.2, -3.8, -6.2, 0, 3],
  [352.3, 357.8, -3.8, -6.2, 3.6, 0], [432.5, 436.9, -4.8, -7.4, 3, 0], [471.5, 476.9, -4.6, -7, 3.4, 0], [487.7, 492.8, -4.7, -7.2, 2.6, 0],
  [511, 516.6, -4.7, -7.2, 2.7, 0], [538.4, 544.4, -4.5, -7, 2.5, 0]];
// the lamps, their arm towards the middle of the street
const LAMP = [[14.3, 4.1], [59, 3.9], [106.6, 3.9], [153, 3.8], [198.8, 3.7], [244.8, 3.8], [292.7, 3.6], [339.2, 3.7], [386.3, 3.8], [438, 3.7],
  [488.7, 3.8], [538.4, 4], [38.3, -3.6], [83.1, -3.6], [136.2, -3.6], [177, -3.7], [223, -3.6], [269.8, -3.7], [316, -3.7], [363.4, -3.6],
  [413.6, -3.8], [463, -3.7], [512.6, -3.9], [562.4, -3.6]];
// the benches, their backs to the houses
const BENCH = [[10.8, 6.3], [14.9, 6.3], [22.8, 6.3], [26.8, 6.3], [207.7, 6.4], [243.2, 6.6], [280.1, 5.7], [287.7, 5.7], [356.6, 6.3], [378.4, 6.2],
  [493.2, 6.9], [496.4, 6.9], [516.9, 7], [547.7, 7], [550.7, 7], [12, -6.6], [16.2, -6.6], [63.3, -6.5], [72.4, -6.4], [144.9, -6.5], [168.4, -6.6],
  [192.4, -6.5], [217.7, -6.7], [222.1, -6.7], [345.8, -6.3], [373, -6.1], [380.6, -6.1], [425.4, -6.9], [440.4, -7.1], [443.9, -7.1], [458.6, -7.1],
  [461.6, -7.1], [495.9, -7.9], [520.1, -6.5], [547.9, -7], [551.3, -7]];
// the bins beside them
const BIN = [[12.7, 6.3], [24.8, 6.3], [204.6, 6.3], [283.9, 5.7], [354, 6.2], [376.2, 6.2], [491.2, 6.9], [545.6, 7], [14.2, -6.6], [61, -6.5],
  [75.1, -6.4], [170.8, -6.6], [190.2, -6.5], [343.8, -6.3], [376.8, -6.1], [428.1, -6.9], [438, -7.1], [446.1, -7.1], [456.6, -7.1], [545.7, -7]];
// the bowls of flowers
const BOWL = [[5.8, 5.7], [273, 5], [362.5, 5.1], [407.6, 5.9], [157.9, -4.8], [202.6, -4.5]];
// the manholes
const LID = [[30.7, 1.9], [6.1, 2], [44.9, -1.7], [60.3, 2.2], [72.5, -0.8], [93.6, 2.2], [123.8, 2.2], [124.3, -2.1], [128, -1.8], [161.4, -0.4],
  [173.3, -1.7], [211.1, -0.1], [246.4, -2], [353.7, -1], [393.1, -1.2], [396.8, 0], [397.8, 2], [451.7, -1.9], [485.5, 1.2], [483.8, -1.5],
  [487.3, -0.8], [498.7, 1.2], [536.5, 1.1], [538.9, -1.1], [562.2, 1.3], [564.3, -0.6], [7.9, -6.5], [38.7, -7.2], [91.3, 7.6], [91.6, -7.6],
  [130.9, -7.3], [153.3, -6.8], [186, -6.2], [213.7, -6], [247.9, -5], [262.6, 5.4], [296.8, -4.8], [317.9, -4.2], [393, -3.6], [407.9, -4.2],
  [408.8, -6.4], [414.9, 6.6], [449.8, -6.9], [476.7, -7.2], [484.2, -7.4], [478.7, 7.2], [559.3, -6]];
// the small round lids in the drains, a pair in each place
const DRAIN = [29.7, 59.9, 92.9, 124.5, 173.3, 212.3, 246.3, 298.5, 353.4, 392.8, 406.9, 451.8, 498.9, 538.5];
// by "Solo", along its own line: the trees on the black mats, the dark lamps, the tall boxes of flowers (1: by the parked cars, −1: by the walk), the bicycle racks, the cubes to sit on
const M_TREE = [19.8, 27.8, 35.2, 43.3, 59.5, 70, 88.2, 95.5, 104, 112.2];
const M_LAMP = [6, 23, 40, 57, 74.5, 91.5, 108.5, 124.5];
const M_BOX = [[29.5, 1], [31.9, 1], [48, 1], [50.3, 1], [67.4, 1], [69.7, 1], [85, 1], [87.2, 1], [102.6, 1], [104.8, 1], [41.6, -1], [43.8, -1],
  [93.7, -1], [95.8, -1], [112.4, -1], [114.6, -1]];
const M_RACK = [25, 46.4, 74, 86.2, 107.6];
const M_CUBE = [49, 50.2, 81.8, 83, 109.4, 110.5];
/* The street west of Vienības iela, along the park: a carriageway 6 m wide (src/world/streets.js draws it), beside it on either side a strip of old
   cobbles level with it (the trees stand in the southern one, cars park on the northern), then a kerb and the raised walk: old pavers to
   the walls of the houses on the south, asphalt on the north. Its own line s runs west from Vienības iela, d is + to the south; the
   pictures are of May 2020, s of the walks: from, to. */
const W_ROAD = 2.88, W_STRIP = 5.1, W_PATH = 7.7, W_SOUTH = [[6, 104], [127, 231], [252, 364]], W_NORTH = [[14, 104], [130, 262]];
const W_TREE = [[22, 2.9, 10], [33, 2.6, 9.5], [38.5, 2.7, 10.5], [47, 2.8, 10], [63, 2.3, 9], [70.5, 2.9, 11], [78, 2.1, 8.5], [94, 2, 8], [148, 3.2, 12], [175, 2.8, 11], [201, 2, 7.5], [207, 2.3, 8], [230, 2, 7.5], [257, 1.9, 7], [263, 1.8, 7], [269, 2.5, 8.5], [283, 1.8, 7], [300, 2.4, 8.5]];
// the two canals with water before the station: from, to, the near and the far wall
const CANAL_WALL = 0.28, CANAL = [[562.9, 578.8, 3.2, 5.4], [562.9, 578.8, -3.2, -5.4]];

/* Where the kerbs, raised walks, gutters and markings of the other streets stop (capsules x1, z1, x2, z2, r, src/world/streets.js):
   at the streets across, at the mouth of Mihoelsa iela, at both ends and along the carriageway by "Solo". */
const cap = (f, s0, s1, d, r) => { const a = off(f(s0), d), b = off(f(s1), d); return [a[0], a[1], b[0], b[1], r]; };
const RG_CAPS = [...ACROSS.map(([a, b]) => cap(mid, a - 2, b + 2, 0, 8.2)), cap(mid, 121, 131, -3, 6), cap(solo, 8, 118, 3.02, 1.95), cap(solo, 119, 126, 1, 0.8), cap(solo, 1, 7, 1, 0.8)];
for (const [W, g] of [[W_SOUTH, 1], [W_NORTH, -1]]) for (const [a, b] of W) for (let s = a + 1.6; s < b - 1.6; s += 20) RG_CAPS.push(cap(west, s, Math.min(s + 20, b - 1.6), g * 4.5, 1.65));   // the line bends: a capsule every 20 m
for (const s of [-1.6, 576.7]) { const a = off(mid(s), 6), b = off(mid(s), -6); RG_CAPS.push([a[0], a[1], b[0], b[1], 2.1]); }

/* The trees of the street, each [x, z, kind, radius of the crown, height] (kind 1: the broadleaf model of src/world/trees.js): the young ones in
   their grates, the old chestnuts in the beds, the ones planted by "Solo" in 2020. The lidar (2017) saw some of the same trees and some that
   are gone; none of its trees is planted on the street (rgNoTree). */
const vary = (k, a, b) => a + (b - a) * ((k * 0.618) % 1);
const RG_TREES = [];
YOUNG.forEach(([s, d, gone], k) => { if (!gone) RG_TREES.push([...at(s, d), 1, vary(k, 1.4, 1.9), vary(k + 3, 5, 6.4)]); });
BED.forEach(([s0, , a, b, t], k) => { if (t) RG_TREES.push([...at(s0 + t, (a + b) / 2), 1, vary(k, 3, 3.9), vary(k + 5, 11, 14)]); });
M_TREE.forEach((s, k) => RG_TREES.push([...soloAt(s, -4.7), 1, vary(k, 1, 1.3), vary(k + 2, 4.4, 5.2)]));
W_TREE.forEach(([s, r, h]) => RG_TREES.push([...off(west(s), 4.1), 1, r, h]));
for (const [s, r, h] of [[155, 4.6, 17], [186, 5, 18], [229, 3.4, 13]]) RG_TREES.push([...off(west(s), -8.6), 1, r, h]);   // by the park, off its path
const onStreet = (x, z, south, north) => {
  if (x < -1430 || x > -795 || z < 860 || z > 1275) return false;
  const [s, d] = along(AXIS, x, z); if (s > -3 && s < END && d > -south && d < north) return true;
  const [t, e] = along(SOLO, x, z); return t > 0 && t < SOLO_LENGTH && e > -8.5 && e < 5;
};
/* the floor of the street lies at (x, z): the side of a cut sidewalk would stand up through it (src/world/streets.js, exposedSkirt).
   rgNear: the box round it, to ask first */
const rgNear = (x0, z0, x1, z1) => x1 > -1430 && x0 < -795 && z1 > 860 && z0 < 1275;
const rgPaved = (x, z) => {
  const [s, d] = along(AXIS, x, z); if (s > START && s < END && Math.abs(d) < 7.6) return true;
  const [t, e] = along(SOLO, x, z); return t > 2 && t < SOLO_LENGTH - 0.3 && e > -8 && e < 3.9;
};
const onWest = (x, z) => {
  if (x > -1535 || x < -1870 || z < 1320 || z > 1540) return false;
  const [s, d] = along(WEST, x, z); return (d > 0 && d < 7.6 && W_SOUTH.some(([a, b]) => s > a && s < b)) || (d <= 0 && d > -8.3 && W_NORTH.some(([a, b]) => s > a && s < b));
};
const rgNoTree = (x, z) => onStreet(x, z, 9.5, 8) || inLot(x, z) || onWest(x, z);
const rgNoLamp = (x, z) => onStreet(x, z, 8, 8);   // the street has lamps of its own

/* The corner of Viestura iela, Rīgas iela 57. The cadastre has a house there (record 5038 of citydata.js), the pictures of 2019–2021 a vacant lot: earth and
   broken bricks where the house stood, a painted fence of boards on the stubs of its walls along both streets, a wall of
   grey blocks laid dry on the side of the drive to the yards. To the yards, under the trees, no fence is seen: open. The house is
   taken out of the records (src/buildings/houses.mjs buildingRecords), src/landmarks/rigas-lot.js draws the lot.
   LOT: its corners, as those of the house: on Rīgas iela by the drive, at Viestura iela, the two at the back.
   LOT_FENCE: along Rīgas iela and along Viestura iela, 2.2 m past the house; a stretch: from, to, the top over the ground, what it is
   ('paint': painted, 'bare': a sheet put in later, 'old': bare brown boards). LOT_FOOT: the top of the stubs under the boards. */
const LOT = [[-1104.6, 1056.6], [-1093.6, 1050.2], [-1101.7, 1037.1], [-1112.3, 1043.8]], LOT_FOOT = 0.28, LOT_WALL = { h: 1.96, half: 0.1 };
const LOT_FENCE = [
  { a: LOT[0], b: LOT[1], parts: [[0, 12.7, 2.4, 'paint']] },
  { a: LOT[1], b: [-1102.85, 1035.25], parts: [[0, 4.45, 2.45, 'paint'], [4.5, 7.3, 2.25, 'paint'], [7.3, 8.4, 2.15, 'bare'], [8.5, 9.4, 2.05, 'bare'], [9.4, 15.6, 2.05, 'paint'], [15.6, 17.6, 1.9, 'old']] }];
// the same as straight walls [x1, z1, x2, z2, half the thickness, height, what it is] for the body, the shots (src/world/fence-shots.mjs) and the bots (server/world.mjs)
function lotWalls() {
  const o = [];
  for (const { a, b, parts } of LOT_FENCE) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), P = s => [a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L]; for (const [s0, s1, h] of parts) o.push([...P(s0), ...P(s1), 0.06, h, 'boards']); }
  o.push([...LOT[0], ...LOT[3], LOT_WALL.half, LOT_WALL.h, 'block']); return o;
}
const inLot = (x, z) => { for (let i = 0; i < 4; i++) { const a = LOT[i], b = LOT[(i + 1) % 4]; if ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) > 0) return false; } return true; };

/* What one does not walk through, each a line with a thickness: [x1, z1, x2, z2, half, height] — the walls of the canals, the boxes and
   bowls of flowers, the bins, the racks. The page stops the player at them (src/landmarks/rigas.js), the server's bots go round them
   and round the beds, onto which a player steps (server/world.mjs: beds). */
function rgSolids(beds = false) {
  const o = [], w = CANAL_WALL / 2, add = (a, b, half, h) => o.push([...a, ...b, half, h]);
  for (const [s0, s1, a, e] of CANAL) {
    const g = Math.sign(a), n = Math.abs(a) + w, f = Math.abs(e) - w;
    for (const d of [n, f]) add(at(s0, g * d), at(s1, g * d), w, 0.5);
    for (const s of [s0 + w, s1 - w]) add(at(s, g * n), at(s, g * f), w, 0.5);
  }
  for (const [s, side] of M_BOX) add(soloAt(s - 0.1, boxAt(side)), soloAt(s + 0.1, boxAt(side)), 0.45, 1);
  for (const [s, d] of BOWL) add(at(s, d), at(s, d), 0.85, 0.55);
  for (const [s, d] of BIN) add(at(s, d), at(s, d), 0.22, 0.9);
  for (const s of M_RACK) for (const u of [-1, 0, 1]) add(soloAt(s + u, -4.1), soloAt(s + u, -4.9), 0.05, 0.82);
  if (beds) for (const [s0, s1, a, e] of BED) { const half = Math.abs(e - a) / 2, m = (a + e) / 2, c = (s0 + s1) / 2, r = Math.max(0, (s1 - s0) / 2 - half); add(at(c - r, m), at(c + r, m), half, 0.4); }
  return o;
}

export { ACROSS, AXIS, BED, BENCH, BIN, BOWL, CANAL, CANAL_WALL, DRAIN, EDGE, END, LAMP, LENGTH, LID, LOT, LOT_FENCE, LOT_FOOT, LOT_WALL, M_BOX, M_CUBE, M_LAMP, M_RACK, M_TREE, PATCH, RED, RG_CAPS, RG_TREES, SOLO, SOLO_LENGTH, START, WEST, W_NORTH, W_PATH, W_ROAD, W_SOUTH, W_STRIP, W_TREE, YOUNG, along, at, boxAt, drawn, inLot, lotWalls, mid, off, rgNear, rgNoLamp, rgNoTree, rgPaved, rgSolids, solo, soloAt, soloDrawn, west };
