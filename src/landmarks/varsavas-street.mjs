import { ASPH, BRICK, FIELD, FLAT, axis, street, table } from './street-plan.mjs';

/* ---- Varšavas iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/varsavas-data.mjs): the kerbs, the walks, the strips of grass with
   their gaps at the drives, the bays of the bus stops and of the parked cars, the island and the way round under the overpass of Smilšu
   iela, the lamps, the trees, the signs. Read off the orthophoto of LGIA (0.25 m a pixel) and Mapillary pictures of 2019–2024; under the
   overpass, which hides the street on the orthophoto, off the pictures of spring 2020. Described in docs/city-places.md, "Varšavas iela".
   Numbers only: no drawing and no imports from the city but street-plan.mjs.

   A place on the street is (s, d): s metres along its axis, the line of the map, from Jātnieku iela southwards to 18. novembra iela, d
   metres off it, + to the west (the odd houses), − to the east (the even ones). */
const V = axis([[-360.9, 117.3], [-365.6, 127.3], [-372.8, 191], [-373.6, 282.5], [-381.6, 392.1], [-381.3, 417.4], [-378.6, 441.5], [-367.9, 553.7], [-362.2, 616.1], [-355.4, 696.2], [-355.6, 718.6], [-342.6, 872], [-340.3, 891.9], [-329.4, 1032.9], [-326, 1052], [-322.2, 1063.3],
  [-316.4, 1075.1], [-309.9, 1084.4], [-298.7, 1096.5], [-118.6, 1243.7], [-48.2, 1301], [-20.9, 1323.7]]);
const LEFT = -1, RIGHT = 1;   // east and west

/* ---- the kerbs ---- [s, the left one, the right one]: a street of two lanes, wider under the overpass (326), where an island of cobbles
   parts them, and to Arodu iela (501); beside it the bays of the stops and of the parked cars */
const EDGES = [[0, -3.7, 3.8], [30, -3.7, 4], [110, -3.8, 4.2], [150, -3.9, 4.4], [160, -4.2, 4.8], [195, -4.8, 6.6], [250, -4.7, 6.8], [300, -4.7, 6.5], [322, -4.9, 6.3], [332, -6, 6.6], [345, -7.2, 6.7], [358, -7.5, 6.7], [430, -7.5, 6.7], [440, -7.4, 7], [447, -7.3, 8.6], [462, -7.3, 8], [472, -7.3, 8.3], [483, -7.3, 9.8],
  [503, -7.3, 10], [512, -4, 9.9], [521, -4.1, 8.6], [527, -5.4, 7.8], [532, -6, 7.8], [560, -6, 7.8], [567, -5.2, 7.8], [575, -3.9, 7.8], [588, -3.9, 7.2], [596, -3.9, 5.6], [604, -3.9, 4.3], [612, -3.9, 4.2], [619.5, -3.9, 4.2], [621, -6.7, 4.2], [645, -6.7, 4.2], [646.5, -3.9, 4.2], [700, -3.8, 4], [710, -3.8, 4], [712, -3.8, 6.9],
  [752, -3.8, 6.9], [754, -3.8, 4], [774, -3.8, 4], [786, -5.5, 4.2], [811, -5.5, 4.2], [822, -4, 4.2], [829, -4, 4.1], [830.5, -7, 4.1], [844.5, -7, 4.1], [846, -4, 4.2], [854, -4, 4.3], [855.5, -7, 4.6], [866, -7, 5.6], [869, -4, 5.8], [880, -4, 6.3], [894, -4, 6.3], [905, -4, 4.9], [912, -4.2, 4.1], [945, -4.6, 4.1], [985, -4.6, 4.1],
  [1005, -4, 4.1], [1017, -3.9, 4.1], [1023, -3.9, 6.6], [1046, -3.9, 6.6], [1050, -6.5, 6.6], [1062, -6.5, 6.6], [1064, -6.5, 4], [1068, -3.9, 4], [1118, -3.9, 4], [1124, -3.9, 6.6], [1130, -3.9, 6.6], [1142, -5.6, 6.6], [1185, -5.8, 6.6], [1196, -4, 6.6], [1199, -4, 6.6], [1200.5, -4, 4], [1245, -4, 4.1], [1290, -5.4, 5.9], [1330, -5.6, 6], [1350.8, -5.7, 6.2]];
const kerb = (side, s) => table(EDGES, s, side < 0 ? 1 : 2);
// the bays of the parked cars, paved with grey pavers where the asphalt stops: [side, from s, to s, how wide]
const BAYS = [[LEFT, 621, 645, 2.8], [LEFT, 830.5, 844.5, 3], [LEFT, 855.5, 866, 3], [LEFT, 1050, 1062, 2.6], [RIGHT, 712, 752, 2.9], [RIGHT, 1023, 1062, 2.5], [RIGHT, 1124, 1199, 2.6]];

/* ---- the walks ---- how far off the axis each ends. grass: behind the kerb, from s, to s, how wide */
const EAST_A = [[508.5, 521, 2.2], [567, 574.5, 2.4], [580, 588.6, 2.7], [593.5, 610, 2.7], [614, 619.6, 2.7], [648, 656, 2.7], [680, 687, 4]];
const EAST_B = [[714, 729, 4.2], [736, 754, 4.2], [761, 774.4, 6], [775, 785.5, 4.8], [806, 820.5, 5], [827.5, 829.2, 6.4], [830.7, 844.3, 3.4], [845.8, 847, 6.4], [853, 854.2, 6.4], [855.7, 866, 3.4], [868.5, 874, 6], [879, 905.5, 6.2], [910, 947, 6.7], [953.5, 981, 5.5]];
/* on the west side a strip of grass lies between the kerb and the walk; ways paved across it lead to the kerb. lawn: the edge of the walk on the
   side of the street, LINKS: where it comes up to the kerb [from s, to s] */
const lawn = (rows, links) => {
  const P = []; let k = 0; const base = s => table(rows, s);
  for (const [a, b] of links) { while (k < rows.length && rows[k][0] < a - 0.9) P.push(rows[k++]); while (k < rows.length && rows[k][0] < b + 0.9) k++; P.push([a - 0.5, base(a - 0.5)], [a, kerb(RIGHT, a) + 0.1], [b, kerb(RIGHT, b) + 0.1], [b + 0.5, base(b + 0.5)]); }
  return P.concat(rows.slice(k));
};
const WALKS = [
  { side: LEFT, look: ASPH, from: 0.3, to: 161, edge: [[0, 5.5], [110, 5.6], [150, 5.8], [161, 6]] }, { side: LEFT, look: ASPH, from: 178, to: 324, edge: [[178, 6.4], [200, 6.9], [324, 6.9]] },
  { side: LEFT, look: BRICK, from: 324, to: 337.8, edge: [[324, 18], [337.8, 18]] },
  { side: LEFT, look: BRICK, from: 345.5, to: 496, edge: [[345.5, 16.5], [349, 14.5], [354, 12.6], [360, 11.4], [400, 11], [495, 10.6]] },
  { side: LEFT, look: BRICK, from: 507.5, to: 688, edge: [[507.5, 9], [536, 9], [537, 11.2], [552, 11.2], [553, 9], [580, 9.3], [600, 9.6], [660, 9.6], [688, 10.5]], grass: EAST_A },
  { side: LEFT, look: BRICK, from: 704, to: 985, edge: [[704, 10.8], [730, 10.8], [730.6, 20.8], [763, 20.8], [763.6, 12.2], [820, 12.2], [832, 13], [985, 12.7]], grass: EAST_B },
  { side: LEFT, look: BRICK, from: 999, to: 1030, edge: [[999, 12.5], [1030, 12.5]], grass: [[1000, 1029.4, 5.6]] },
  { side: LEFT, look: BRICK, from: 1039, to: 1100, edge: [[1039, 12.5], [1100, 12.5]], grass: [[1039.6, 1046.5, 5.8], [1067.5, 1072, 5.6], [1075.5, 1099.4, 5.6]] },
  { side: LEFT, look: BRICK, from: 1116, to: 1216, edge: [[1116, 12.2], [1216, 12.2]], grass: [[1116.6, 1130, 5.6], [1130.5, 1143, 4.5], [1158, 1171, 4], [1175, 1194, 4], [1198, 1215.4, 5.4]] },
  { side: LEFT, look: BRICK, from: 1236, to: 1334, edge: [[1236, 11.5], [1334, 12]], grass: [[1243, 1262, 4.2], [1262.5, 1333, 3.2]] },
  { side: RIGHT, look: ASPH, from: 197, to: 320, edge: [[197, 8.2], [250, 8.5], [320, 8]] },
  { side: RIGHT, look: BRICK, from: 328, to: 434, edge: [[328, 9.1], [405, 9.1], [432, 16.8], [434, 16.8]], begin: [[328, 7.1], [405, 6.9], [432, 13.9], [434, 13.9]] },
  { side: RIGHT, look: BRICK, from: 449, to: 503, edge: [[449, 14], [503, 14]], begin: [[449, 11.2], [484, 11.2], [485, 10], [503, 10.1]] }, { side: RIGHT, look: BRICK, from: 511, to: 532, edge: [[511, 14.5], [532, 14.5]], begin: [[511, 11.7], [532, 11.7]] },
  { side: RIGHT, look: BRICK, from: 541, to: 677, edge: [[541, 14], [546, 11], [550, 10.6], [588, 10.5], [598, 8], [604, 7.1], [665, 7.1], [672, 8.3], [677, 9.6]] },
  { side: RIGHT, look: BRICK, from: 684, to: 776, edge: [[684, 13.8], [776, 13.8]], begin: lawn([[684, 11.2], [776, 11.3]], [[690, 696.5], [701, 708.5], [729.8, 736.8], [750.8, 753.2], [761.5, 767.2]]) },
  { side: RIGHT, look: BRICK, from: 791, to: 822, edge: [[791, 13.8], [822, 13.8]], begin: [[791, 11.3], [822, 11.4]] },
  { side: RIGHT, look: BRICK, from: 836, to: 1092, edge: [[836, 13.8], [903, 13.8], [905, 12.7], [1092, 12.7]], begin: lawn([[836, 11.3], [903, 11.3], [905, 10.1], [1092, 10.1]], [[843, 852], [878, 893.5], [905, 908.5], [929, 934.5], [1010, 1016.5], [1024.9, 1027.1], [1043.5, 1045.9], [1063.1, 1065.5], [1071, 1075.5]]) },
  { side: RIGHT, look: BRICK, from: 1105, to: 1217, edge: [[1105, 12.7], [1217, 12.7]], begin: lawn([[1105, 10.2], [1217, 10.2]], [[1124, 1126], [1161, 1163], [1197, 1199]]) },
  { side: RIGHT, look: BRICK, from: 1234, to: 1334, edge: [[1234, 12.7], [1334, 12.7]], begin: lawn([[1234, 10], [1334, 10]], [[1238, 1241.5], [1311, 1317]]) },
  // beside the parked cars a second walk, at the kerb
  ...[[709.5, 729.2, 8.4], [737.4, 750.2, 8.4], [1017.5, 1024.3, 8.2], [1027.7, 1042.9, 8.2], [1046.5, 1062.5, 8.2], [1118, 1123.4, 8.1], [1126.6, 1160.4, 8.1], [1163.6, 1196.4, 8.1], [1199.6, 1201, 8.1]].map(([from, to, e]) => ({ side: RIGHT, look: BRICK, from, to, edge: [[from, e], [to, e]] })),
  // the paved ways from the walks to the yards, the doors and the garages: [side, from s, to s, from d (0: the kerb), to d]
  ...[[RIGHT, 504.5, 510, 0, 24], [RIGHT, 534.4, 540.2, 0, 21], [RIGHT, 677.5, 683.5, 0, 17.3], [RIGHT, 730, 736.8, 13.7, 21.9], [RIGHT, 761.5, 767.2, 13.7, 20], [RIGHT, 1071, 1075.5, 12.6, 21], [RIGHT, 1218, 1233.6, 0, 22],
    [LEFT, 575, 579.6, 9, 13], [LEFT, 588.8, 593.2, 9.2, 17.5], [LEFT, 610.4, 614, 9.5, 15], [LEFT, 1071.4, 1074.8, 12.4, 18], [LEFT, 1085, 1086.6, 12.4, 18.5]].map(([side, from, to, a, b]) => ({ side, look: BRICK, from, to, edge: [[from, b], [to, b]], ...a && { begin: [[from, a], [to, a]] } })),
];
const VA = street(V, { edges: EDGES, walks: WALKS, strips: BAYS });
VA.exact = true;   // its kerbs lie off the line of the map: what stands beside the street goes by them

/* The lamps, [s, d, which way the arm reaches: 1 to +d]: on the west side to the overpass, on both to Ludzas iela, on the east after it */
const LAMPS_E = [363, 394, 424, 454, 484, 517, 552, 584, 616, 650, 683, 717, 751, 784.5, 817.5, 849, 881, 914.5, 946.5, 979.5, 1011.5, 1042, 1078, 1115, 1146, 1177, 1204.5, 1237, 1272.5, 1299, 1329];
const LAMPS_W = [[8.5, 5.6], [45.5, 5.2], [83, 5.6], [119, 4.9], [151, 5.3], [189, 7.3], [213, 7.6], [241, 7.7], [272.5, 7.6], [310.5, 7.3], [363.5, 7.5], [401, 7.5], [424.5, 9], [454.5, 9.4], [484, 10.7], [517, 11.3], [551.7, 10.9], [585.3, 10.7]];
const LAMPS = [...LAMPS_E.map(s => [s, kerb(LEFT, s) - 0.62, 1]), ...LAMPS_W.map(([s, d]) => [s, d, -1])];
VA.lamps = () => LAMPS.map(([s, d, g]) => { const [x, z] = V.at(s, d), m = V.mid(s); return [x, z, -m[3] * g, m[2] * g, true]; });

/* The mapped footways beside the street, by their two ends: the walks of the plan take their place (null), or they go along these (s, d) */
const FEET = [
  [-227.1, 1169.9, -382.4, 565.6, null], [-385.1, 548.8, -380.2, 520.7, null], [-380.2, 520.7, -385.3, 442.4, null], [-404.5, 444.7, -391.1, 443.1, null], [-346.9, 965.7, -339.3, 965, null], [-330.7, 964.1, -322.9, 963.2, null], [-114, 1261.9, -109.7, 1256.5, null],
  [-339.6, 800.5, -338.1, 806.7, null], [-337.6, 815.8, -337.8, 819.6, null], [-337.8, 819.6, -297.2, 1081.6, null], [-283.2, 1094.5, -208.9, 1155.8, null], [-195, 1167.3, -118.2, 1229.6, null], [-100.4, 1245.4, -26.7, 1305.1, null], [-353.9, 622.1, -339.6, 800.5, null], [-365.4, 480.7, -354.2, 605, null], [-373, 441.1, -365.4, 480.7, null],
  [-40.3, 1322.6, -221.3, 1174.7, null], [-212.4, 1181.8, -143.8, 1234, null], [-286.7, 1115.7, -247.4, 1148.2, null], [-145.7, 1236.2, -143.8, 1234, null], [-279.3, 1126.9, -276.9, 1124.2, null], [-264.6, 1138.9, -262.2, 1136.2, null], [-249.7, 1151.2, -247.4, 1148.2, null], [-174.1, 1212.9, -171.6, 1209.8, null], [-202.8, 1189.5, -200.3, 1186.3, null],
  // over the mouths of Arodu, Ludzas, Miera, Puškina and Tautas iela
  [-354.2, 605, -353.9, 622.1, [[495, -10], [501, -12.9], [508, -8.6]]], [-338.1, 806.7, -337.6, 815.8, [[687.6, -9.6], [694, -10.6], [704.4, -9.6]]], [-297.2, 1081.6, -283.2, 1094.5, [[984.6, -11.3], [993, -11.1], [999.4, -11.2]]],
  [-208.9, 1155.8, -195, 1167.3, [[1099.6, -10.9], [1116.5, -10.8]]], [-118.2, 1229.6, -100.4, 1245.4, [[1215.6, -10.9], [1236.4, -10.4]]],
];
// a footway that comes from under the overpass and ended on the street: [the end that goes, what is nearer than this goes with it, the (s, d) in its place]
const ENDS = [[-378.6, 441.5, 80, [[325.6, -76], [325.6, -17.6]]], [-365.4, 480.7, 30, [[346.4, -30], [346.4, -16]]]];
/* Round the island under the overpass the two lanes lie on both its sides, and with them the line the buses keep to (src/transit/transit.js) */
const ROUND = [[326.1, 0], [331, 0], [345, -2.65], [431, -2.65], [438.8, 0]], ISLE = [-378.6, 441.5, -367.9, 553.7];
const near = (x, z) => x > -470 && x < 0 && z > 90 && z < 1360;
const same = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) ? 1 : e(0, x1, z1) && e(n - 2, x0, z0) ? -1 : 0; };
// a mapped line l (pts: flat x, z pairs) takes its place here; false: it is not laid
function vaWalk(l) {
  const p = l.pts, n = p.length;
  if (l.cls <= 4) { const g = same(p, ...ISLE); if (g) { const Q = g > 0 ? ROUND : ROUND.toReversed(); l.pts = [p[0], p[1], ...Q.slice(1, -1).flatMap(([s, d]) => V.at(s, d)), p[n - 2], p[n - 1]]; } return true; }
  if (l.cls !== 6 && l.cls !== 15 || !near(p[0], p[1]) && !near(p[n - 2], p[n - 1])) return true;
  for (const [x0, z0, x1, z1, M] of FEET) if (same(p, x0, z0, x1, z1)) { if (!M) return false; l.pts = M.flatMap(([s, d]) => V.at(s, d)); return true; }
  for (const [x, z, far, M] of ENDS) {
    const at = i => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3, last = at(n - 2); if (!last && !at(0)) continue;
    const Q = []; for (let i = 0; i < n; i += 2) if (Math.abs(V.along(p[i], p[i + 1])[1]) > far) Q.push([p[i], p[i + 1]]); if (!Q.length) continue;
    const E = M.map(q => V.at(...q)); l.pts = (last ? [...Q, ...E] : [...E.reverse(), ...Q]).flat(); return true;
  }
  return true;
}
/* What is paved besides, level with the ground, the carriageways over it: [the points (s, d), half the width, the pattern, the colour]: the bays
   of the parked cars inside their kerbs, the two roads under the overpass that meet before the street, the pavers among its columns */
const ASPHALT = '#83847f', GREY = '#a5a29a';
const PATHS = [...BAYS.map(([side, a, b, w]) => { const k = (a + b) / 2, d = kerb(side, k) - side * (w / 2 - 0.15); return [[[a, d], [b, d]], w / 2 + 0.25, BRICK, GREY]; }),
  [[[335.2, -24], [335.2, -78]], 4, BRICK, GREY], [[[341.8, -6.6], [341.8, -78]], 2.4, FLAT, ASPHALT], [[[329.2, -19.6], [329.2, -78]], 1.9, FLAT, ASPHALT], [[[327.3, -21.2], [344.2, -21.2]], 2.9, FLAT, ASPHALT],
  [[[374, -13.4], [413, -13.2]], 2.6, BRICK, GREY], [[[413, -13], [442, -13]], 2.5, BRICK, GREY]];   // the parked cars before house 48, the yard before house 50
const vaPaths = () => PATHS.map(([pts, hw, lay, col]) => ({ cls: 6, pts: V.way(pts).flatMap(([s, d]) => V.at(s, d)), hw, lay, col }));

// the crossings as OSM maps them: painted, and those without paint
const CROSSINGS = [[164, 0.3], [170, -7.6], [405, 0], [442, 25], [851, 0], [1240, 0], [1336.5, 0]].map(([s, d]) => [...V.at(s, d), true]).concat([[697, -9.9], [501, -12.8], [992, -11], [1108, -10.8], [1098, 11.5], [825, -11.7]].map(([s, d]) => [...V.at(s, d), false]));
/* The markings, [the points (s, d), half the width, [dash, gap]] */
const DASH = [2, 4], BROKEN = [4, 2], BAY = [1, 1], YIELD = [0.5, 0.35];
const line = (a, b, d, dash, e = d, hw = 0.06) => [[[a, d], [b, e]], hw, dash], twice = (a, b, d) => [-0.13, 0.13].map(o => line(a, b, d + o));
const STROKES = [line(1, 32, 0), line(34, 138, 0, DASH), line(140, 158.5, 0), line(176, 318, 0, DASH),
  // round the island, and the edges beside it
  [[[322, 0], [344.5, -0.5], [431.5, -0.5], [438, 0]], 0.06], [[[322, 0], [344.5, -4.85], [431.5, -4.85], [438, 0]], 0.06], [[[336, -5.7], [345, -6.85], [500, -6.85]], 0.06], line(348, 400, 2.9, DASH), line(409, 430, 2.9, DASH), ...twice(446, 498, 0),
  line(443, 467, -3.6), line(469, 494, -3.6, DASH), line(460, 545, 3.7, DASH), line(470, 545, 7, DASH), [[[443, 3.6], [444.5, 8], [452, 3.6], [443, 3.6]], 0.06],
  line(509, 688, 0), line(526, 572, -3.5, BAY), line(604, 690, 3.65), line(648, 690, -3.5), line(580, 618, -3.5),
  // the place that is not driven on before the car park, hatched
  [[[533, 7.3], [547, 4], [600, 4]], 0.06], ...Array.from({ length: 17 }, (_, i) => 548 + i * 2.9).map(s => [[[s, 4.1], [s + 2.6, Math.min(7.4, kerb(RIGHT, s + 2.6) - 0.3)]], 0.1]),
  line(705, 774.5, 0), line(776, 848, 0, DASH), line(854, 990, 0, DASH), line(996, 1095, 0, BROKEN), line(1116, 1236, 0), line(776, 822, -3.6, BAY), line(1133, 1198, -3.6, BAY), line(858, 905, 3.75, BAY),
  // between the parked cars
  ...[[712.8, 752, 3.75, 6.3], [1025, 1065, 3.95, 6.4], [1124.5, 1199, 3.9, 6.4], [1049.5, 1066, -3.9, -6.3], [832.5, 845, -4.1, -6.8], [857, 866.5, -4.1, -6.8], [622.5, 646, -3.95, -6.5]].flatMap(([a, b, d, e]) => [line(a, b, d, BAY), ...Array.from({ length: Math.floor((b - a) / 5.75) + 1 }, (_, i) => [[[a + 5.75 * i, d], [a + 5.75 * i, e]], 0.05])]),
  line(705, 774, -3.5), line(1003, 1030, -3.6), line(1068, 1096, -3.6), line(1000, 1020, 3.7), line(1066, 1096, 3.7),
  [[[1243, 0], [1290, -1.5], [1331, -1.5]], 0.06], [[[1250, 0.3], [1285, 1.9], [1330, 1.9]], 0.06, DASH], [[[1331.5, -1.4], [1331.5, 5.8]], 0.2],
  // where one gives way: the mouths of Arodu, Ludzas, Miera iela, the street to the school, Puškina and Tautas iela
  ...[[494.5, 500.5, -7.8], [690.5, 696.5, -4.9], [985.5, 991.5, -6.2], [1031, 1034.6, -4.9], [1100, 1106.6, -5], [1099.5, 1104, 5.1], [1217.5, 1224, -5]].map(([a, b, d]) => line(a, b, d, YIELD, d, 0.16))];
const vaStrokes = () => STROKES.map(([pts, hw, dash]) => ({ p: V.way(pts).flatMap(([s, d]) => V.at(s, d)), hw, dash }));

/* The trees: [s, d, the radius of the crown, height], those the lidar of the city does not have: the old limes and maples over the gardens in
   the north, the young firs before house 50, the low apples and rowans in the grass of the walks */
const TREES = [[75.1, -9.4, 3.6, 12], [106, -6.5, 3.4, 11], [171, -9.5, 4, 13], [194, -7.3, 3.4, 12], [207, -7.9, 3.8, 13], [216, -8.3, 3.4, 12], [225, -7.9, 3.8, 13.5], [234, -8.5, 3.6, 12], [262, -8.5, 4, 14], [268, -7.5, 3.4, 12],
  [448, -13, 1.6, 4.5], [456, -13, 1.6, 4.2], [461, -13, 1.5, 4.6], [467, -13, 1.6, 4.4], [560, -14.6, 3, 8], [586, -13.8, 3, 8], [664, -11.9, 4.5, 11], [796.5, -14.5, 2, 5.5], [810, -15, 2.2, 6], [836.5, -14.8, 3.4, 9], [846.3, -8.8, 1.7, 4.8], [853.6, -8.7, 1.6, 4.6], [858.5, -8.7, 1.7, 5], [921, -7.6, 1.5, 4.6], [925.5, -7.6, 1.6, 4.8], [936.5, -8.2, 1.5, 4.4], [1007, -7.4, 3, 9],
  ...[113, 122, 132, 140].map((s, i) => [s, 8, 1.7 + 0.1 * (i % 3), 4.8 + 0.3 * (i % 2)]), [757, 9.3, 1.8, 6], [1021.5, 14.6, 3, 9], [1036, 14.5, 4.5, 16], [1048.5, 14.3, 4.5, 16]];
const VA_TREES = TREES.map(([s, d, r, h]) => [...V.at(s, d), 1, r, h]);

/* The small things, where the photographs and the map features of Mapillary show them (src/landmarks/street-things.js). The signs:
   [s, d, what from the top down, the side of the world their faces look to, degrees from the north] */
const KEEP = -2.65;
const SIGNS = [[69, 5.3, 'nostop', 5], [164, -11, 'yield', 93], [158.5, -6.4, 'nostop', 185], [161, 5.9, 'walk', 5], [167, -6.3, 'walk', 185], [346.2, KEEP, 'keep', 352], [430.8, KEEP, 'keep', 177], [402.5, 7.6, 'walk', 3], [408, -8, 'walk', 183], [411, 8.1, 'lanes', 7], [419, 9.6, 'main', 10], [441.5, -8.1, 'main', 183], [467, -8, 'lanes', 182], [482.6, 10.5, 'main', 8],
  [490.5, -11.2, 'path', 175], [497, -15.6, 'yield', 94], [513, -9.4, 'path', 10], [514, -5, 'main', 185], [523, 9.2, 'lanes', 5], [652.5, -5, 'park', 184], [684, -11.2, 'path', 170], [686, 5, 'main', 5], [689.2, -7.7, 'yield', 96], [709.6, -5.2, 'main', 184], [710, -11.9, 'path', 350], [824, 9, 'no', 48], [837, 7, 'yield', 275], [841, 14.6, 'park', 107], [847.6, 5.2, 'walk', 4], [853.6, -5, 'walk', 184],
  [976, 5, 'main', 4], [981, -13.6, 'path', 160], [985, -9.5, 'yield', 67], [1004, -13.4, 'path', 320], [1005, -5.2, 'main', 130], [1020, 8.2, 'main', 309], [1029.4, -9.4, 'yield', 40], [1042, -5.6, 'main', 129], [1086, 4.9, 'main', 309], [1096.5, -13.3, 'path', 129], [1099.4, -8.8, 'yield', 45], [1106.5, 8.4, 'yield', 240], [1119.5, -13, 'path', 309], [1120, -5.2, 'main', 129],
  [1211, 5, 'main', 309], [1213, -13.2, 'path', 129], [1215.4, -8.6, 'yield', 45], [1236.6, 5.1, 'walk', 309], [1239, -12.9, 'path', 309], [1243.4, -5.1, ['main', 'walk'], 129], [1280, 7, 'lanes', 309], [1329, -6.9, 'kids', 129], [1331.5, -12.6, 'path', 129], [338.6, -12, 'thirty', 275], [412, -11.6, 'park', 183]];
const BINS = [[501, 11.5], [550.5, -10.6], [804.5, -8.6], [893.3, 8.9], [1163, -8.6], [1236.6, 9.3]];
const CABINETS = [[124.5, 9.4, 0.4, 1.3], [447.6, -15.7, 0.5, 1.6], [516.5, -11.4, 0.4, 1.3], [528, -12.2, 0.45, 1.5], [685.5, -7.3, 0.4, 1.3], [1011, -7.3, 0.4, 1.3], [1117.2, -7.8, 0.4, 1.4], [1205, -6, 0.4, 1.3], [1317.5, 8.4, 0.45, 1.5]];
const BENCHES = [[931.5, -19.5, 1], [943, -20, 1]];   // [s, d, which way one looks from it: 1 to +d]
const CONTAINERS = [[900, 8.9, '#2f7a46', 1], [804, -7.2, '#2f6b3f'], [553, -10.4, '#2f6b3f'], [860.4, -8.6, '#2f6b3f']];   // [s, d, the colour, a bell for glass]
// the flagpoles: [s, d, the colour of the flag]: of the filling station, of the works before house 32
const FLAGS = [[805.5, 15.4, '#e8b82c'], [810, 15.8, '#e8b82c'], [814.5, 15.4, '#e8b82c'], [232.5, -10.7, '#e3c23a'], [236.7, -10.7, '#e3c23a'], [240.9, -10.7, '#e3c23a'], [245.1, -10.7, '#e3c23a']];
/* The island of cobbles between the lanes under the overpass, raised to the height of a walk, with a gap at the crossing: pieces between two
   cross-sections [s0, s1, from d, to d at s0, the same at s1] */
const ISLANDS = [[345.4, 349.5, -2.9, -2.4, -4.4, -0.9], [349.5, 402.4, -4.4, -0.9, -4.4, -0.9], [405.6, 427.5, -4.4, -0.9, -4.4, -0.9], [427.5, 431.6, -4.4, -0.9, -2.9, -2.4]];
/* Where the stops are, in place of what the rule of src/transit/stops.js gives: the stop of the feed (x, z), its shelters */
const STOPS = [{ stop: [-373.6, 593.6], at: [V.at(498.2, 11.4)] }, { stop: [-347.6, 675.2], at: [V.at(543.6, -8.8)] }, { stop: [-327.8, 892.2], at: [V.at(788, -9.3)] }, { stop: [-343.4, 972], at: [V.at(888, 10)] }, { stop: [-149.9, 1203.8], at: [V.at(1151.1, -8.5)] }];

/* The old works west of the street. The tower of the villa: [s, d of its middle, half its side, the top of its walls]. The yards that one sees
   over their fences: HULKS, what is left of walls and roofs there [from s, to s, from d, to d, from, to the height, the colour]; the runways of
   the cranes, of concrete by the empty shops and of steel nearer to Jātnieku iela: GANTRY { concrete, top: the height of the beam, legs: the
   places (s, d) of its columns in a row }; BRIDGES, the girders of the cranes that lie across two runways [from (s, d), to (s, d), the height, the colour] */
const TOWER = [867.4, 19.8, 1.75, 10.5];
const HULKS = [[196, 203.6, 11.6, 23.4, 0, 7.6, '#8d867c'], [203.6, 243, 16.4, 20.6, 0, 3.5, '#7d6f62'], [203.6, 243.4, 15.9, 21.1, 3.5, 3.75, '#54433b'], [250.8, 262.4, 17.3, 25, 0, 4.3, '#8a7c66'], [250.4, 262.8, 25.2, 49, 3.6, 4.1, '#9a968d'], [250.8, 262.4, 47.5, 48.6, 0, 3.6, '#8a7c66'],
  [250.8, 251.6, 25, 47.5, 0, 3.6, '#a39d92'], [261.6, 262.4, 25, 47.5, 0, 3.6, '#a39d92']];
const GANTRIES = [{ concrete: 1, top: 9.6, legs: [[227.5, 27.4], [238.5, 26.6], [249.8, 25.7]] }, { concrete: 1, top: 9.6, legs: [[263.6, 25.6], [275, 25.1], [285.4, 24.7], [296.8, 24.2]] }, { concrete: 1, top: 9.6, legs: [[209, 47.5], [220, 47], [231, 46.6], [242, 46.2], [264, 45.6], [275, 45.3], [286, 45], [297, 44.7]] },
  { top: 8.8, legs: [[28.5, 13.6], [41, 10.7], [53.6, 8.2]] }, { top: 8.8, legs: [[30, 22.9], [42.4, 20.8], [54.6, 18.8]] }, { top: 8.2, legs: [[91.3, 14.2], [91.3, 24.5], [91.6, 34.6], [91.9, 44.5]] }, { top: 8.2, legs: [[106.6, 14], [107, 24.5], [107.4, 34.6], [107.8, 44.5]] }];
const BRIDGES = [[[47.6, 8.6], [49.3, 21], 9.5, '#7f8d97'], [[90.4, 29.6], [108, 28.6], 8.9, '#8e4440']];

// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const vaSolids = () => [...CABINETS.map(([s, d, w, h]) => [s, d, w, 0.24, h]), ...BINS.map(([s, d]) => [s, d, 0.05, 0.26, 0.63]), ...BENCHES.map(([s, d]) => [s, d, 0.9, 0.25, 0.45]), ...CONTAINERS.map(([s, d]) => [s, d, 0.68, 0.55, 1.3])]
  .map(([s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...V.at(s - k, d), ...V.at(s + k, d), half, h]; })
  .concat([[...V.at(TOWER[0] - 0.01, TOWER[1]), ...V.at(TOWER[0] + 0.01, TOWER[1]), TOWER[2], 16]], HULKS.filter(q => !q[4]).map(([a, b, c, e, , h]) => { const t = Math.min(b - a, e - c) / 2; return b - a > e - c ? [...V.at(a + t, (c + e) / 2), ...V.at(b - t, (c + e) / 2), t, h] : [...V.at((a + b) / 2, c + t), ...V.at((a + b) / 2, e - t), t, h]; }),
    GANTRIES.flatMap(({ concrete, top, legs }) => legs.map(([s, d]) => [...V.at(s - 0.5, d), ...V.at(s + 0.5, d), concrete ? 0.4 : 0.3, top])));
// the lamps of the streets that cross it do not stand on its carriageway
const vaNoLamp = (x, z) => { if (!near(x, z)) return false; const [s, d] = V.along(x, z); return s > 1 && s < 1350 && d > kerb(LEFT, s) - 0.4 && d < kerb(RIGHT, s) + 0.4; };

export { BAYS, BENCHES, BINS, BRIDGES, CABINETS, CONTAINERS, CROSSINGS, EDGES, ENDS, FEET, FIELD, FLAGS, GANTRIES, HULKS, ISLANDS, LAMPS, LEFT, PATHS, RIGHT, SIGNS, STOPS, STROKES, TOWER, TREES, V, VA, VA_TREES, WALKS, vaNoLamp, vaPaths, vaSolids, vaStrokes, vaWalk };
