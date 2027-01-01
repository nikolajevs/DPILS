import { ASPH, BRICK, FIELD, FLAT, SETT, axis, street } from './street-plan.mjs';

/* ---- Smilšu iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/smilsu-data.mjs): the kerbs, the walks, the strips of grass with
   their gaps at the drives, the islands at Tukuma iela, the bays of the bus stops, the zebras, the lamps, the trees, the signs. Read off
   the orthophoto of LGIA (0.25 m a pixel) and Mapillary pictures of 2020–2024; before the overpass, which is younger than the
   orthophoto, off the pictures of April 2021 laid out on the ground. The tools are described in docs/city-places.md, "Smilšu iela".
   Numbers only: no drawing and no imports from the city but street-plan.mjs.

   A place on the street is (s, d) on one of two axes: s metres along it, d metres off it.
   - A: from the roundabout of 18. novembra and Ventspils iela north-eastwards to Jātnieku iela, + to the east (the even houses);
   - B: from the east end of the overpass eastwards to the same roundabout, + to the south (the even houses);
   - C and D: the ways from A into the roundabout, one lane, and out of it, two; both measured from A, + to the north-west. */
const A = axis([[59.7, 352.9], [116.1, 293.4], [194.4, 208.8], [353.9, 39.4], [404.1, -15.3], [431.8, -44.6], [673.8, -303.8], [680.5, -311.3], [773.2, -408.8], [808.8, -445.5], [816.4, -453.9], [820.9, -461.4], [822.6, -466.7], [823.0, -472.8], [822.1, -489.1], [789.4, -778.1]]);
const B = axis([[-267.6, 440.4], [-127, 428.2], [-12.8, 419], [-8.1, 418.3]]);
const C = axis([[59.7, 352.9], [52.7, 356.5], [44.6, 364.5], [39.1, 368.9], [33.7, 371.8], [28.2, 372.1], [21.6, 371.9]]), D = axis([[59.7, 352.9], [58.8, 361.1], [36.9, 384.5], [29.9, 390.8]]);
const LEFT = -1, RIGHT = 1;   // west and east on A, north and south on B

/* ---- the kerbs ---- [s, the left one, the right one]. A: four lanes, past Valkas iela (899) the trams in the middle two; from
   Aizpilsētas iela (1044) it is wider, and before Enerģētiķu šķērsiela the kerb on the right goes back behind a row of parked cars */
const EDGES_A = [[0, -6.9, 5.1], [2, -6.9, 5.7], [5, -6.9, 6.2], [10, -7, 6.5], [140, -6.9, 6.5], [300, -7.1, 6.4], [455, -7.4, 6.2], [560, -7.4, 6.2], [700, -7.3, 6.4], [900, -7, 6.6], [1043, -7, 6.6], [1091, -7, 6.7], [1100, -7.4, 6.9], [1115, -8.3, 7.4], [1127, -8.8, 7.6], [1130, -8.8, 18],
  [1184, -8.9, 18], [1189, -8.9, 12], [1191, -8.9, 9], [1376, -9, 9], [1405, -8.9, 9], [1414, -9, 9.2], [1422, -8.6, 9], [1434.4, -7, 7]];
// B: four lanes to Kauņas iela (141), three past it; beside them the bays of the stops, paved with setts
const EDGES_B = [[0, -6.5, 6.5], [20, -6.8, 6.2], [45, -7.2, 6], [172, -7.2, 6], [177.5, -7.2, 8.8], [202, -7.2, 8.8], [206.5, -7.2, 6], [232, -7.2, 6], [237, -4.5, 6], [256, -4.5, 6], [261, -5, 6.4]];
// C: its kerb goes on from that of A and only then draws in to the width of one lane; on the left the island
const EDGES_C = [[0, -2.6, 6.6], [2.3, -2.5, 6.5], [5, -2.3, 5.5], [7.9, -2, 4.6], [14.8, -1.4, 3.9], [21.6, -1.6, 3.4], [27.7, -2.1, 3.14], [44.5, -2.4, 3.14]];
const EDGES_D = [[0, -4.06, 3.75], [3.1, -4.06, 3.75], [8.3, -3.75, 3.75], [49.6, -3.75, 3.75]];
const BAYS = [[RIGHT, 176.5, 203, 2.8], [LEFT, 199, 232.5, 2.8]];

/* ---- the walks ---- how far off the axis each ends: at the walls and the fences. grass: behind the kerb, from s, to s, how wide */
const wide = w => ([a, b]) => [a, b, w];
const WEST = [[12.5, 53], [57, 82], [89.5, 110], [139, 155.5], [158, 173], [176.5, 188], [191, 206.5], [212, 223], [226, 236.5], [242, 252], [255, 261], [263.5, 297], [316.5, 328], [330.5, 344.5], [347, 361], [366, 377], [380.5, 404], [409.5, 418.5], [427, 456], [459, 471], [486.5, 496],
  [516.5, 524], [533, 568], [590, 604], [606.5, 631], [634, 645], [650, 660], [664, 690], [715.5, 725], [730, 747], [750, 769], [776, 782], [784, 800.5], [808.5, 837], [840, 856], [858, 888], [911, 921], [923, 948], [952, 979], [982, 1000.5]].map(wide(1.6)), WEST_FAR = [[1009, 1031], [1054, 1066]].map(wide(1.6));
const EAST = [[10, 33], [36, 45], [49, 62.5], [94, 109], [140, 155], [158, 183], [199, 222.5], [226, 236.5], [240, 262], [267.5, 293], [317.5, 329], [332, 366.5], [370, 388.5], [393, 412.5], [425, 458.5], [460, 494], [517.5, 522], [528, 571], [585, 604], [607.5, 690.5], [717, 774], [777, 812], [815, 881],
  [913, 961], [981, 1006]].map(wide(1.5)), LAWN = [[1135, 1141], [1146, 1173.5], [1177, 1205], [1209, 1222.5], [1226, 1328]].map(wide(2.7)), PINES = [[1340, 1406]].map(wide(2.6));
const SHARP = [[1207.5, 1223], [1262, 1329], [1337, 1374]].map(wide(2.1));
const CROSS = [[124.3, 11.5], [307, 9], [504.3, 9], [704, 10], [899.3, 10.5], [1003, 4, LEFT], [971, 5.5, RIGHT], [1043.9, 10]], CROSS_B = [[19, 8, LEFT], [141, 11]];
const WALKS_A = [
  { side: LEFT, look: ASPH, from: 0.3, to: 117, edge: [[0, 9.6], [5, 11.51], [117, 11.7]], grass: WEST }, { side: LEFT, look: ASPH, from: 131, to: 302.5, edge: [[131, 11.3], [160, 10.9], [262, 11], [265, 11.8], [303, 11.8]], grass: WEST },
  { side: LEFT, look: ASPH, from: 311, to: 499.5, edge: [[311, 11.8], [500, 11.9]], grass: WEST }, { side: LEFT, look: ASPH, from: 509, to: 699, edge: [[509, 12], [690, 12], [699, 12]], grass: WEST }, { side: LEFT, look: ASPH, from: 714, to: 894, edge: [[709, 11.8], [748, 11.7], [752, 11.2], [894, 11.2]], grass: WEST },
  { side: LEFT, look: ASPH, from: 904, to: 1038.5, edge: [[904, 11.3], [945, 11.4], [1038, 11.9]], grass: [...WEST, ...WEST_FAR] }, { side: LEFT, look: ASPH, from: 1049.5, to: 1134, edge: [[1049.5, 11.4], [1100, 11.5], [1120, 14.8], [1134, 14.9]], grass: WEST_FAR },
  { side: LEFT, look: ASPH, from: 1134, to: 1415, edge: [[1134, 14.9], [1329, 14.8], [1415, 14.5]], grass: [...LAWN, ...PINES] },
  { side: RIGHT, look: ASPH, from: 0.3, to: 81.5, edge: [[0, 7.9], [5, 10.506], [82, 10.6]], grass: EAST }, { side: RIGHT, look: ASPH, from: 91, to: 117, edge: [[91, 10.3], [117, 10.3]], grass: EAST }, { side: RIGHT, look: ASPH, from: 131, to: 302.5, edge: [[131, 10.9], [220, 10.7], [303, 10.4]], grass: EAST },
  { side: RIGHT, look: ASPH, from: 311, to: 499.5, edge: [[311, 10.5], [400, 10.5], [500, 10.3]], grass: EAST }, { side: RIGHT, look: ASPH, from: 509, to: 699, edge: [[509, 10.4], [699, 10.9]], grass: EAST }, { side: RIGHT, look: ASPH, from: 709, to: 894, edge: [[709, 10.9], [894, 10.9]], grass: EAST },
  { side: RIGHT, look: ASPH, from: 904, to: 1040, edge: [[904, 11.3], [1040, 10.6]], grass: EAST }, { side: RIGHT, look: ASPH, from: 1048, to: 1092.5, edge: [[1048, 11.3], [1092.5, 11.4]] },
  { side: RIGHT, look: ASPH, from: 1204, to: 1417, edge: [[1204, 13.9], [1417, 13.9]], grass: SHARP },
];
const WALKS_B = [
  { side: LEFT, look: BRICK, from: 0.3, to: 133.5, edge: [[0, 9.8], [133.5, 10.2]] }, { side: LEFT, look: BRICK, from: 148.5, to: 257, edge: [[148.5, 10.1], [200, 10.6], [257, 10.9]], grass: [[238.5, 251.5, 2.4]] },
  { side: RIGHT, look: BRICK, from: 0.3, to: 133.5, edge: [[0, 9.9], [28, 10], [30, 11.5], [133.5, 11.4]], grass: [[45, 51.5], [56, 64.5], [69, 79], [84, 97.5], [101, 113.5], [117.5, 127]].map(wide(1.9)) },
  { side: RIGHT, look: BRICK, from: 148.5, to: 257.5, edge: [[148.5, 11.3], [257.5, 11.2]], grass: [[154, 169], [209, 226], [242, 251.5]].map(wide(1.9)) },
];
const WALKS_C = [{ side: RIGHT, look: BRICK, from: 0.3, to: 44.5, edge: EDGES_C.map(([s, , d]) => [s, d + 2.7]) }];
const WALKS_D = [{ side: LEFT, look: BRICK, from: 2.9, to: 49.6, edge: [[0, 6.8], [49.6, 6.5]] }, { side: RIGHT, look: BRICK, from: 8, to: 49.6, edge: [[0, 6.5], [49.6, 6.5]] }];
const SM_A = street(A, { edges: EDGES_A, walks: WALKS_A, cross: CROSS }), SM_B = street(B, { edges: EDGES_B, walks: WALKS_B, strips: BAYS, cross: CROSS_B }), SM_C = street(C, { edges: EDGES_C, walks: WALKS_C }), SM_D = street(D, { edges: EDGES_D, walks: WALKS_D });
SM_A.exact = SM_B.exact = true;   // the lamps, the poles of the tram and the cars go by its own kerbs (src/world/streets.js), not by half a width along the line

/* The lamps of 2018, at both kerbs: [s, d, which way the arm reaches: 1 to +d] */
const LAMPS_W = [10.3, 48.3, 76, 108.1, 138.6, 169.2, 201.3, 232, 261.1, 292.1, 323.6, 354, 388.7, 428.1, 456.6, 491, 523, 556.4, 589.8, 617.3, 656.2, 683.9, 716.8, 748, 781.7, 817.8, 853.9, 888.1, 931, 956.4, 989.9, 1023.5, 1059, 1086.1, 1108.9, 1134.4, 1160.3, 1183.4, 1211.4, 1233.9, 1255.1, 1285.4, 1310.2, 1338.9, 1361.6, 1386.7];
const LAMPS_E = [10.7, 48.9, 75.9, 107.7, 138, 169.5, 201.6, 231, 260.6, 291.1, 322.9, 351.7, 388, 425.5, 455.6, 488.2, 521.8, 555.9, 589.8, 617.1, 652.9, 684.2, 716.3, 748.2, 781.3, 817.5, 854.3, 888.9, 921.3, 955.7, 989.6, 1023, 1057, 1087.1, 1119, 1150, 1177.6, 1211.2, 1233.7, 1255, 1285.4, 1310.1, 1339.3, 1360.9, 1387.1, 1411.5];
const LAMPS_S = [38.8, 62.3, 93.1, 123.9, 157.5, 179.6, 202, 226.3, 249.8], off = (T, g, s) => T.kerbAt(g, s) + g * 0.62;
const LAMPS_A = [...LAMPS_W.map(s => [s, off(SM_A, LEFT, s), 1]), ...LAMPS_E.map(s => [s, off(SM_A, RIGHT, s), -1])], LAMPS_B = LAMPS_S.map(s => [s, off(SM_B, RIGHT, s), -1]);
const LAMPS_D = [[35.4, 4.35, -1]];   // on the island of the roundabout
const lampsOf = (X, L) => () => L.map(([s, d, g]) => { const [x, z] = X.at(s, d), m = X.mid(s); return [x, z, -m[3] * g, m[2] * g, true]; });
SM_A.lamps = lampsOf(A, LAMPS_A); SM_B.lamps = lampsOf(B, LAMPS_B); SM_D.lamps = lampsOf(D, LAMPS_D);

/* The mapped footways beside the street, by their two ends: the walks of the plan take their place (null), or what is left of them goes
   along [x, z] of their own points off the walks (KEEP: as far as s lo of the axis) and the points [axis, s, d] */
const FEET = [
  [156.5, 264.4, 272.2, 139.9, null], [142.2, 250.5, 258.8, 125.9, null], [265.9, 118, 393.4, -16.9, null], [279, 132.8, 407.1, -3.8, null], [762.4, -411.7, 669.9, -314.5, null], [779.5, -750.4, 797.4, -448.8, null],
  [797.4, -448.8, 772, -421.5, null], [686.2, -303, 727.4, -347, null], [727.4, -347, 780.6, -401.9, null], [815.3, -439, 780.6, -401.9, null], [156.5, 264.4, 147.8, 273.9, null], [133.3, 260.2, 142.2, 250.5, null],
  [400.8, -25, 527.2, -167.1, [[A, 694.4, -11.4], [A, 696, -13.2], [A, 699, -13.9]]], [416.4, -13.8, 546.5, -147.5, [[A, 694.5, 10.6], [A, 695.2, 13.2], [A, 698, 13.6]]],
  [533.5, -173.5, 663, -307.5, [[A, 708, -13.6], [A, 711.5, -13], [A, 714.6, -10.4]]], [552.8, -154.3, 677.3, -293.6, [[A, 707, 13.6], [A, 710, 13.4], [A, 712.6, 10.7]]],
  [803.9, -758.4, 839.6, -552.5, [[A, 1206.6, 13.7], [A, 1205, 15.9], [A, 1203, 20.1], [A, 1204, 24.5]]],
  [-133.3, 419.7, -241.5, 430, null], [-122, 418.6, -13.6, 409.5, null], [-121.1, 439.3, -8.6, 428.5, null], [-267.1, 448, -131.2, 440.5, null], [-258.2, 431.8, -241.5, 430, null],
];
// a footway that comes from beyond the street and goes on along it: what is left lies before s = 0
const TAILS = [[58.7, 189.4, 133.3, 260.2, A, [0.6, -9.4]], [147.8, 273.9, 113.8, 469.7, A, [2.6, 9.2]], [-365.4, 480.7, -218.7, 444.3, B, [0.6, 8.9]], [-258.2, 431.8, -378.6, 441.5, B, [0.6, -8.4]]];
const near = (x, z) => x > -430 && x < 870 && z > -860 && z < 620;
const same = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) ? 1 : e(0, x1, z1) && e(n - 2, x0, z0) ? -1 : 0; };
// a mapped line l (pts: flat x, z pairs) takes its place here; false: it is not laid
function smWalk(l) {
  const p = l.pts, n = p.length; if (l.cls !== 6 || !near(p[0], p[1]) || !near(p[n - 2], p[n - 1])) return true;
  for (const [x0, z0, x1, z1, M] of FEET) if (same(p, x0, z0, x1, z1)) { if (!M) return false; l.pts = M.flatMap(([X, s, d]) => X.at(s, d)); return true; }
  for (const [x0, z0, x1, z1, X, end] of TAILS) {
    if (!same(p, x0, z0, x1, z1)) continue;
    const Q = []; for (let i = 0; i < n; i += 2) { const [s, d] = X.along(p[i], p[i + 1]); if (s < -2 || Math.abs(d) > 25) Q.push([p[i], p[i + 1]]); }
    const [ex, ez] = X.at(...end), a = Q[0], b = Q[Q.length - 1]; if (Math.hypot(a[0] - ex, a[1] - ez) < Math.hypot(b[0] - ex, b[1] - ez)) Q.unshift([ex, ez]); else Q.push([ex, ez]); l.pts = Q.flat(); return true;
  }
  return true;
}
/* What is paved besides, level with the ground, the carriageways over it: [axis, the points (s, d), half the width, the pattern, the
   colour]: the asphalt between the walk and the cars by the Culture Palace, the bays of the stops inside their kerbs, the drive of the filling station */
const ASPHALT = '#83847f', SETTS = '#77756f';
const PATHS = [[A, [[1093, 14.5], [1128.5, 14.5]], 7.2, FLAT, ASPHALT], [A, [[1097, -17.3], [1133.5, -17.3]], 3.4, FLAT, ASPHALT], [A, [[1072.4, -11.3], [1072.4, -15.2]], 2.6, FLAT, ASPHALT],
  [B, [[174, 6.9], [178, 7.3], [202, 7.3], [205.5, 6.9]], 1.75, SETT, SETTS], [B, [[197.5, -5.7], [233.5, -5.7]], 1.75, SETT, SETTS]];
const smPaths = () => PATHS.map(([X, pts, hw, lay, col]) => ({ cls: 6, pts: X.way(pts).flatMap(([s, d]) => X.at(s, d)), hw, lay, col }));

// the crossings as OSM maps them: painted, and those without paint
const CROSSINGS = [[A, 114.4, 0], [A, 133.8, 0], [A, 124.3, -10], [A, 124.3, 10], [A, 305.6, 9.5], [A, 490.4, 0], [A, 516.3, 0], [A, 503.5, -8.9], [A, 504.8, 10], [A, 703, 13.6], [A, 703.6, -13.7], [A, 889.8, 0], [A, 909.2, 0], [A, 898.7, -10.3], [A, 900.8, 9.6], [A, 1043.7, -9.7], [A, 1089.5, 0], [A, 1148.5, 24.1], [A, 1199, 24.7],
  [A, 1407.9, 0], [A, -22.4, -3.5], [A, -23.1, 5.1], [A, -54.4, 15.6], [B, 131.1, 0], [B, 151.2, 0], [B, 141, -9.1], [B, 141, 11.7], [B, 255.7, 0], [B, 265.4, 11.4]].map(([X, s, d]) => [...X.at(s, d), true])
  .concat([[A, 87.5, 10], [A, 114.5, 29], [A, 307, -10], [A, 578, 9.8], [A, 692.5, 0], [A, 714.1, 0], [A, 970.9, 9.8], [A, 1043.9, 10.1], [A, 1421, 12.7]].map(([X, s, d]) => [...X.at(s, d), false]));
/* The markings, [axis, the points (s, d), half the width, [dash, gap]]: the double line in the middle, the broken ones between the lanes; at
   Tukuma iela one lane each way goes round the islands, the place before them is hatched; past Valkas iela, among the rails, there are none */
const DASH = [3, 6], MID = -0.45, twice = (X, a, b, d) => [-0.13, 0.13].map(o => [X, [[a, d + o], [b, d + o]], 0.06]);
const wedge = (a, b, l, r) => [[A, [[a, MID - 0.13], [b, l]], 0.06], [A, [[a, MID + 0.13], [b, r]], 0.06], ...Array.from({ length: Math.floor(Math.abs(b - a) / 2.6) - 1 }, (_, i) => { const t = (i + 1.6) * 2.6 / Math.abs(b - a), s = a + (b - a) * t, g = Math.sign(b - a); return [A, [[s + 0.7 * g, MID + (l - MID) * t], [s - 0.7 * g, MID + (r - MID) * t]], 0.12]; })];
const STROKES = [...[[1, 108], [138, 297], [316.5, 452], [556, 692], [716, 883]].flatMap(([a, b]) => twice(A, a, b, MID)), ...wedge(452, 474.6, -1.75, 0.85), ...wedge(556, 533, -1.75, 0.85),
  ...[[11, 88], [156, 297], [316.5, 440], [575, 692], [716, 866]].map(([a, b]) => [A, [[a, 3.05], [b, 3.05]], 0.06, DASH]), ...[[11, 110], [158, 297], [316.5, 440], [575, 692], [716, 884]].map(([a, b]) => [A, [[a, -3.85], [b, -3.85]], 0.06, DASH]),
  ...twice(B, 1, 124, -0.6), ...twice(B, 158, 249, -0.6), [B, [[1, 2.7], [106, 2.7]], 0.06, DASH], [B, [[178, 2.7], [231, 2.7]], 0.06, DASH], [B, [[1, -3.9], [128, -3.9]], 0.06, DASH], [B, [[176, -3.9], [194, -3.9]], 0.06, DASH],
  [D, [[9, 0], [24, 0]], 0.06, DASH], [D, [[36, 0], [45, 0]], 0.06, DASH]];
const smStrokes = () => STROKES.map(([X, pts, hw, dash]) => ({ p: X.way(pts).flatMap(([s, d]) => X.at(s, d)), hw, dash }));

/* The trees: [s, d, the radius of the crown, height], in the grass behind the kerbs: the young maples set about 2018 and the old trees between
   them, as high as the lidar measured. BARE: where the lidar took a lamp or a post for a tree, and where the widening of 2020 took them */
const on = (g, L) => L.map(([s, r, h, d]) => [A, s, d ?? SM_A.kerbAt(g, s) + g * 0.95, r, h]), young = (g, L) => on(g, L.map((s, i) => [s, 1.15 + 0.15 * (i * 3 % 4), 4.6 + 0.35 * (i * 5 % 4)]));
const TREES = [...young(LEFT, [411.5, 448.9, 536, 541, 545.5, 551, 564, 636.3, 674, 679, 686.8, 721.4, 736.6, 791.4]), ...on(LEFT, [[462, 3.6, 11.8], [581.4, 3.6, 13.5, -9.2], [1149, 1.6, 6.5], [1180.6, 2, 7.8], [1258.1, 2.4, 7.6], [1308, 2.6, 12], [1316.5, 3, 13.5]]),
  ...young(RIGHT, [12.5, 20, 92.2 + 2.6, 211.9, 333, 366, 371, 376.4, 430, 466, 492, 559, 562.6, 600, 615, 619.5, 633, 637, 647.5, 651, 656.2, 660, 665.6, 672, 679, 718, 727, 731.5, 738, 745, 756, 760, 764, 789.5, 794, 799.5, 810, 826, 830, 839, 845.5, 859, 864]),
  ...on(RIGHT, [[320.5, 2.2, 7], [538, 3, 9], [804, 3, 8.4], [887, 2.6, 9, 11.9], [933.5, 4.2, 11.2], [941, 2.8, 9], [947, 2.6, 9], [979.6, 3, 9.5, 8.6], [985.6, 4.2, 14.4, 8.6], [993, 3, 10, 8.4], [998, 4, 11, 8.4], [1266.5, 4, 16, 10.2], [1273.5, 3.4, 13, 10.2], [1292, 2.6, 9, 10.2], [1298.5, 2.8, 10, 10.2]])];
const SI_TREES = TREES.map(([X, s, d, r, h]) => [...X.at(s, d), 1, r, h]);
const SI_BARE = [[A, 49.2, 5.3], [A, 231.1, -6.1], [A, 492.8, 8.4], [A, 588.6, 5.9], [A, 710.7, 9.5], [A, 748.6, 5.9], [A, 786.5, 11.3], [A, 1053.2, -10], [A, 1065.9, -7.9], [A, 1136.2, -6.7], [A, 1397.1, 7.9], [B, -2.1, -5.4], [B, 94.3, -6.5], [B, 123, -2], [B, 166.8, -6.8], [B, 171.8, -7.2], [B, 197.8, -6.1], [B, 256.6, -6.1],
  [B, 14.6, 11.9], [B, 25.8, 12.3], [B, 55.2, 8.8], [B, 69.5, 8.6], [B, 108.7, 8.4], [B, 114.3, 11.1], [B, 180.3, 7], [B, 205.3, 7.8], [B, 213.5, 5.8], [B, 256.2, 0.9]].map(([X, s, d]) => X.at(s, d));

/* The small things, where the photographs and the map features of Mapillary show them (src/landmarks/street-things.js). The signs:
   [axis, s, d, what from the top down, the side of the world their faces look to, degrees from the north] */
const UP = 223, DOWN = 43;   // for those who drive with s growing, and the other way; past the bend of 1120 they are 173 and 353
const SIGNS = [[A, 105, 7.5, ['main', 'lanes'], UP], [A, 111.3, -7.9, 'nostop', DOWN], [A, 92.9, -7.9, 'nostop', DOWN], [A, 141.4, -7.9, ['main', 'lanes'], DOWN], [A, 156.3, 7.4, 'nostop', UP], [A, 117.2, -13.4, ['yield', 'lanes'], 318], [A, 132.1, 13.4, ['yield', 'lanes'], 147], [A, 292.8, 7.4, 'main', UP], [A, 303, -13, 'yield', 316], [A, 312.4, 12, ['yield', 'walk'], 152], [A, 319.6, -8, 'main', DOWN],
  [A, 477.6, 7.3, 'main', UP], [A, 487.2, 7.2, 'walk', UP], [A, 493.4, -8.4, 'walk', DOWN], [A, 513.3, 7.2, 'walk', UP], [A, 519.4, -8.4, 'walk', DOWN], [A, 524.8, -8.4, 'main', DOWN], [A, 487.4, MID, ['walk', 'keep'], DOWN], [A, 519.2, MID, ['walk', 'keep'], UP], [A, 475.9, MID, 'keep', UP], [A, 531.8, MID, 'keep', DOWN], [A, 498.6, -13.4, ['yield', 'walk'], 316], [A, 510.4, 13.8, ['yield', 'walk'], 143], [A, 510.7, -13.4, 'park', 175],
  [A, 687.8, 7.4, 'main', UP], [A, 698.6, -12.2, ['yield', 'walk'], 324], [A, 709.3, 12.2, ['yield', 'walk'], 145], [A, 729.4, -8.3, 'main', DOWN], [A, 884, 7.6, ['main', 'lanes'], UP], [A, 892.6, -14.2, ['yield', 'lanes'], 322], [A, 906.2, 13.6, ['yield', 'lanes'], 161], [A, 915, -7.8, ['main', 'lanes'], DOWN], [A, 917.9, 7.6, 'nostop', UP], [A, 975.7, 10.9, 'yield', 143], [A, 980.4, 7.6, 'nostop', UP], [A, 1030.9, 7.6, 'main', UP],
  [A, 1038, -12.6, ['yield', 'walk'], 309], [A, 1050, 12.4, 'yield', 143], [A, 1053.6, 7.3, 'nostop', 211], [A, 1066.4, -7.8, 'main', 68], [A, 1077.9, 7.4, 'main', UP], [A, 1085.9, 7.5, 'walk', UP], [A, 1092.8, -7.9, 'walk', 35], [A, 1189.4, 13.6, 'walk', 138], [A, 1204.7, 11.6, 'yield', 144], [A, 1398.6, -9.7, 'nostop', 5], [A, 1404.4, 9.8, ['walk', 'bus'], 173], [A, 1411.4, -9.7, 'walk', 353],
  [B, 51.7, 6.7, 'nostop', 264], [B, 73.8, 6.7, 'lanes', 268], [B, 128.6, 7.2, ['main', 'lanes'], 268], [B, 128.9, -7.9, 'nostop', 88], [B, 153.6, -7.9, ['main', 'lanes'], 88], [B, 134.4, -13.4, 'yield', 358], [B, 147.8, 14, 'yield', 182], [B, 194.4, -7.9, 'nostop', 88], [B, 205.6, 9.2, 'nostop', 268], [B, 236.2, -7.4, 'lanes', 88], [B, 253, 6.9, ['main', 'walk'], 268]];
const BINS = [[A, 30.2, 7.4], [A, 82.6, -8.1], [A, 189.5, 7.6], [A, 264.9, -8], [A, 462.9, -8.4], [A, 554.3, 7], [A, 713.1, 7.5], [A, 1019.7, -8.5], [A, 1071.3, -8.6], [A, 1212.8, -12.1], [A, 1391.6, 9.6], [B, 110.6, 10.9], [B, 193, 10.7], [B, 223, -9.9], [B, 253.8, -6]];
const CABINETS = [[A, 27.3, 10.3, 0.4, 1.4], [A, 48.6, -10.8, 0.4, 1.4], [A, 65.4, -11, 0.4, 1.2], [A, 81, 10.3, 0.4, 1.6], [A, 137, 10.9, 0.35, 1.2], [A, 172.6, 10.4, 0.35, 1.2], [A, 200.4, 10.4, 0.4, 1.4], [A, 220.5, -10.5, 0.4, 1.3], [A, 265.4, -11.2, 0.4, 1.3], [A, 297.5, -11.2, 0.4, 1.4], [A, 329, -11.2, 0.35, 1.2], [A, 361, 10.2, 0.4, 1.4], [A, 379.4, -11.3, 0.4, 1.4],
  [A, 420.9, -11.3, 0.4, 1.3], [A, 440, -11.3, 0.4, 1.2], [A, 458.1, -11.4, 0.4, 1.4], [A, 476, 10, 0.45, 1.8], [A, 526, -11.6, 0.4, 1.4], [A, 575.1, -11.5, 0.45, 1.7], [A, 628, -11.5, 0.4, 1.4], [A, 681.4, -11.6, 0.4, 1.4], [A, 727, -11.3, 0.4, 1.3], [A, 790.4, -7.9, 0.35, 1.2], [A, 795.4, 10.5, 0.4, 1.4], [A, 802.4, -10.8, 0.4, 1.3], [A, 857, -10.8, 0.4, 1.4], [A, 867.4, -10.8, 0.4, 1.4], [A, 878.6, 10.5, 0.4, 1.4],
  [A, 923.6, -10.9, 0.4, 1.4], [A, 950.4, -11, 0.4, 1.4], [A, 977, -11.2, 0.4, 1.4], [B, 53.2, -9.2, 0.35, 1.2], [B, 74.7, 10.9, 0.4, 1.4], [B, 102.8, -9.8, 0.4, 1.3], [B, 148.6, -9.6, 0.4, 1.3], [B, 170.6, 10.7, 0.4, 1.4], [B, 196.6, -10.1, 0.4, 1.4], [B, 227.6, 10.6, 0.4, 1.4]];
const BENCHES = [[A, 85.4, -7.9, 1], [A, 566.3, 7.5, -1], [A, 1066.4, 9.9, -1], [A, 1083.6, -10.4, 1]];   // [axis, s, d, which way one looks from it: 1 to +d]
/* The containers for rubbish: [axis, s, d, the colour, a bell for glass]; the round beds of flowers before the Culture Palace, each with its concrete rim */
const CONTAINERS = [[A, 1066.6, 7.8, '#2f6b3f'], [A, 1063.4, 12.4, '#3f9a4a', 1], [A, 477.6, -12.3, '#2b62b8'], [A, 1228.6, -12.1, '#2c3236'], [A, 1230.6, -12.1, '#2c3236']];
const BEDS = [[A, 1055.6, 7.7], [A, 1060.6, 7.7], [A, 1071.3, 7.7], [A, 1076, 7.7], [A, 1081.5, 7.7]];
/* The islands of round cobbles at Tukuma iela, raised to the height of a walk: pieces between two cross-sections [s0, s1, from d, to d at s0, the same at s1] */
const ISLANDS = [[A, 474.8, 476.2, -0.9, 0, -1.65, 0.75], [A, 476.2, 488.2, -1.65, 0.75, -1.65, 0.75], [A, 518.5, 531.4, -1.65, 0.75, -1.65, 0.75], [A, 531.4, 532.8, -1.65, 0.75, -0.9, 0]];
/* The end of the overpass (src/world/smilsu-overpass.js): on both sides the concrete wall with the clear screens goes on along the kerb to
   Andreja Pumpura iela, which it closes: [from (s, d), to (s, d), which way the screens bend] */
const SCREENS = [[[0.2, -7], [14, -7.2], 1], [[1, 7], [28.5, 6.8], -1]], SCREEN = { h: 1, top: 3.5, half: 0.16 };
/* Where the stops are, in place of what the rule of src/transit/stops.js gives: the stop of the feed (x, z), its shelters, or the pole alone */
const STOPS = [{ stop: [131.1, 267.1], pole: A.at(78.4, -8.2) }, { stop: [68.7, 358], pole: A.at(26.5, 7.5) }, { stop: [391.3, -11.1], pole: A.at(470.9, -8.4) }, { stop: [444.4, -37.1], pole: A.at(569.4, 7.3) },
  { stop: [790.9, -437.7], at: [A.at(1072.4, -13.4)] }, { stop: [797.1, -441.5], pole: A.at(1083, -7.8) }, { stop: [802.3, -419.2], pole: A.at(1064, 7.4) }, { stop: [802.3, -428.5], pole: A.at(1079.4, 7.4) }, { stop: [805.5, -730.8], pole: A.at(1383.7, 9.7) }, { stop: [800.3, -745.7], at: [A.at(1395.3, 10.9)] },
  { stop: [-100.9, 439.6], pole: B.at(196.9, 9.3) }, { stop: [-31.2, 415.5], pole: B.at(207, -7.8) }];

// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const smSolids = () => [...CABINETS.map(([X, s, d, w, h]) => [X, s, d, w, 0.24, h]), ...BINS.map(([X, s, d]) => [X, s, d, 0.05, 0.26, 0.63]), ...BENCHES.map(([X, s, d]) => [X, s, d, 0.9, 0.25, 0.45]), ...CONTAINERS.map(([X, s, d]) => [X, s, d, 0.68, 0.55, 1.3]), ...BEDS.map(([X, s, d]) => [X, s, d, 0.05, 0.6, 0.5])]
  .map(([X, s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...X.at(s - k, d), ...X.at(s + k, d), half, h]; }).concat(SCREENS.map(([a, b]) => [...B.at(...a), ...B.at(...b), SCREEN.half, SCREEN.top]));
// the lamps of the streets that cross it do not stand on its carriageway
const smNoLamp = (x, z) => near(x, z) && [[A, SM_A, 1, 1432], [B, SM_B, 1, 258]].some(([X, T, a, b]) => { const [s, d] = X.along(x, z); return s > a && s < b && d > T.kerbAt(LEFT, s) - 0.4 && d < T.kerbAt(RIGHT, s) + 0.4; });

export { A, B, C, D, BEDS, BENCHES, BINS, CABINETS, CONTAINERS, CROSSINGS, EDGES_A, EDGES_B, FEET, FIELD, ISLANDS, LAMPS_A, LAMPS_B, LAMPS_D, LEFT, PATHS, RIGHT, SCREEN, SCREENS, SIGNS, SI_BARE, SI_TREES, SM_A, SM_B, SM_C, SM_D, STOPS, STROKES, TAILS, TREES, WALKS_A, WALKS_B, WALKS_C, WALKS_D, smNoLamp, smPaths, smSolids, smStrokes, smWalk };
