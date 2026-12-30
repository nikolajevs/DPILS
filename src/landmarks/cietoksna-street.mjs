import { axis, street } from './street-plan.mjs';

/* ---- Cietokšņa iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/cietoksna-data.mjs): the kerbs, the cobbles inside them, the
   walks, the grass and the trees, the platform of the tram, the zebras, the lamps, the signs. Read off the orthophoto of LGIA (0.25 m a
   pixel) and Mapillary pictures of 2020–2025, those of the part rebuilt in 2021 with the tram; the tools are described in
   docs/city-places.md, "Cietokšņa iela". Numbers only: no drawing and no imports from the city but its helpers (street-plan.mjs).

   A place on the street is (s, d) on one of two axes: s metres along it, d metres off it, + to the right.
   - A: from 18. novembra iela north to Sporta iela, + to the east (the even houses);
   - B: from Sporta iela west to the roundabout of Daugavas iela, + to the north. */
const A = axis([[-960.6, 1763.6], [-975.5, 1739.4], [-1028, 1648.5], [-1086.9, 1553.1], [-1094.9, 1536.4], [-1142.9, 1459.8], [-1144, 1457.9], [-1172.6, 1410.6], [-1192.2, 1377], [-1195.4, 1371.5], [-1249.1, 1281.6], [-1275.8, 1238.1], [-1304.4, 1190], [-1309.3, 1183.6], [-1315, 1176], [-1320, 1168], [-1357.7, 1104.5], [-1363.5, 1095.3],
  [-1371.9, 1083.3], [-1393.6, 1048.9], [-1468, 923.1], [-1480.4, 903.1], [-1497.3, 874.8], [-1523.9, 822.1], [-1591.5, 711.2], [-1625.8, 650.3], [-1630.2, 640], [-1637.6, 620.8], [-1638.7, 614.8], [-1638.4, 610.4], [-1636.7, 604.7]]);
const B = axis([[-1636.7, 604.7], [-1647, 600], [-1659.2, 592.5], [-1671.5, 589.1], [-1749.9, 555.3], [-1770.3, 545.9], [-1798, 532], [-1829, 517.5], [-1860, 503.5], [-1884.4, 493.8], [-1915.4, 479.4], [-1937.5, 473.6], [-1966.6, 470.3], [-2055.1, 461.2], [-2151.5, 455.3], [-2197.7, 453.8], [-2232.3, 450.8], [-2256.5, 441.5], [-2275, 436], [-2300, 440.5], [-2315, 445]]);
const WEST = -1, EAST = 1, SOUTH = -1, NORTH = 1;
// what a walk is laid with: ASPH asphalt, else the pattern of its pavers (LAY of src/core/paving.js)
const ASPH = -1, BRICK = 1, SLAB = 3, FLAT = 8, FIELD = 9;

/* ---- A ---- the kerbs: [s, the west one, the east one]. South of the square the street is 7–9.9 m wide, on the square four lanes and the
   bay of the buses, north of Parādes iela 7–8 m with the tram beside it */
const EDGES_A = [[0, -4, 4.2], [50, -4, 4.2], [60, -4.6, 2.9], [122, -4.6, 2.9], [137, -5.4, 2.4], [165, -5.3, 2.4], [190, -5, 4.6], [236, -5, 4.6], [247, -5.3, 4.6], [336, -5.3, 4.6], [355, -3.4, 3.7], [450, -3.4, 3.7], [463, -3.7, 4.5], [500, -3.7, 4.5], [508, -4.2, 3.6], [662, -4.2, 3.6],
  [676, -4.4, 3.8], [688, -5, 5.6], [697, -5.2, 6.8], [716, -5.2, 6.8], [721, -5.2, 7.6], [744, -5.2, 7.6], [756, -5.2, 5.2], [770, -5.2, 5], [786, -5, 5.6], [798, -4, 6.3], [812, -3.9, 6.3], [821, -3.9, 3.6], [838, -3.9, 4], [850, -3.9, 4.2], [975, -4.4, 4.2], [983, -4.6, 4.3], [1012, -4.3, 3.4], [1040, -4.4, 3.4], [1064, -5, 3.1], [1084, -4.8, 2.4],
  [1090, -5, 2.3], [1094, -10.7, 2.1], [1130, -10.7, 2.3], [1136, -4.5, 2.5], [1146, -4.1, 2.8], [1157, -3.8, 3.1], [1191, -3.1, 3.8], [1226, -2.8, 4.2], [1239, -2.35, 4.1], [1249, -2.35, 4], [1262, -2.9, 3.95], [1281, -3.1, 3.8], [1304, -2.9, 4.1], [1316, -2.5, 4.3], [1326, -3.2, 4.9], [1334, -5.3, 5.2], [1345.6, -5.3, 5.2]];
/* The strips of cobbles left between the asphalt and the kerbs in the old part of the street, and the lay-by before the houses 72 and 74
   that is paved instead: [side, from s, to s, how wide] */
const COBBLES = [[WEST, 156, 233, 1], [EAST, 192, 233, 0.9], [WEST, 248, 335, 0.9], [EAST, 248, 335, 0.9]], LAYBY = [WEST, 1094, 1130, 5.6];
/* The walks: how far off the axis each ends; beside a house that is its wall as it stands in citydata.js, elsewhere the edge on the
   orthophoto and the photographs. grass: behind the kerb, from s, to s, how wide */
const WALKS_A = [
  { side: WEST, look: ASPH, from: 5, to: 150, edge: [[5, 7], [21.8, 7], [22.3, 7.4], [50, 7.4], [62, 7.6], [77, 8.1], [91, 8.6], [112, 8.2], [150, 8.2]], grass: [[8, 30, 1], [34, 41, 1], [63, 87, 1], [92, 104, 1], [109, 117, 1], [139, 149, 1]] },
  { side: WEST, look: BRICK, from: 150, to: 339, edge: [[150, 8.3], [154, 8.7], [186, 8.6], [195, 8.1], [199.6, 8.1], [200.1, 9.35], [218.6, 9.2], [219.2, 7.6], [240, 7.6], [248, 8.9], [259, 9.7], [266, 10.1], [273, 8.7], [339, 8.8]] },
  { side: WEST, look: BRICK, from: 339, to: 665, edge: [[339, 7.6], [355, 7.6], [378, 7.4], [392, 7.2], [420, 7.2], [441, 7.4], [458, 7.4], [464, 6.6], [482, 6.6], [482.5, 7.8], [490, 7.8], [504, 8.1], [556, 7.9], [563, 7.9], [568, 7.1], [606, 7], [622, 6.7], [665, 6.9]] },
  { side: WEST, look: BRICK, from: 665, to: 787, edge: [[665, 7.2], [688, 8.7], [787, 8.7]] },
  { side: WEST, look: ASPH, from: 787, to: 981, edge: [[787, 9], [828, 8.9], [847, 8.7], [878, 8.5], [901, 8.4], [952, 9], [954, 9.6], [981, 9.6]], grass: [[799, 828, 2.3], [838, 881, 1.8], [897, 977, 2]] },
  { side: WEST, look: SLAB, from: 1011, to: 1066, edge: [[1011, 9.5], [1031, 9.5], [1043, 9.8], [1057, 10.8], [1066, 11]] },
  { side: WEST, look: ASPH, from: 1158, to: 1176, edge: [[1158, 5.6], [1176, 5.3]] },   // the stop
  { side: WEST, look: ASPH, from: 1211, to: 1293, edge: [[1211, 6.2], [1230, 5.4], [1236, 5.1], [1242, 3.8], [1247, 3.8], [1252, 5.1], [1262, 5.1], [1280, 5.6], [1293, 6.1]] },
  { side: WEST, look: ASPH, from: 1299, to: 1329, edge: [[1299, 7.6], [1311, 6.2], [1318, 6], [1329, 7.8]] },
  { side: EAST, look: ASPH, from: 5, to: 125, edge: [[5, 7.1], [50, 7.2], [55, 5.6], [62, 5.5], [84, 5.35], [118, 5.1], [125, 5.3]], grass: [[8, 23, 1], [33, 43, 1], [59, 117, 0.7]] },
  { side: EAST, look: BRICK, from: 134, to: 339, edge: [[134, 6.1], [154, 6.2], [159, 6.7], [232, 6.65], [247, 6.9], [259, 6.4], [264, 6.4], [269, 5.85], [291, 6.1], [300, 6.5], [315, 6.85], [339, 7.2]] },
  { side: EAST, look: BRICK, from: 339, to: 665, edge: [[339, 7.2], [357, 7.15], [378, 7], [412, 7.1], [434, 6.75], [447, 6.65], [463, 6.6], [483, 6.8], [486.5, 6.1], [508.5, 6.1], [510, 6.55], [532, 6.25], [556, 6], [566, 6.3], [602, 6.55], [630, 6.65], [657, 6.4], [665, 6.6]], grass: [[584, 611, 1.2], [638, 659, 1.2]] },
  { side: EAST, look: BRICK, from: 665, to: 768, edge: [[665, 7], [688, 11.3], [768, 11.3]] },
  // past the tram: behind the track, before the long house 9613 to its wall, with the platform of the stop
  { side: EAST, look: BRICK, from: 789, to: 989, edge: [[789, 13], [803, 13], [805, 11.7], [812, 11.1], [826, 11.2], [827, 13.4], [834, 13.4], [836, 12], [989, 12]], begin: [[789, 6.2], [800, 6.4], [812, 6.4], [818, 6.5], [826, 6.9], [839, 7.6], [858, 7.7], [859, 8.4], [989, 8.4]] },
  { side: EAST, look: BRICK, from: 1016, to: 1044, edge: [[1016, 5.5], [1036, 4.9], [1044, 4.4]] },   // the stop between the carriageway and the track
];
/* Where the streets that cross it meet it: [s, how far their walks reach from there, on which side only]. There the walk is no wider than
   those of the city: theirs goes on from it */
const CROSS_A = [[0, 9], [55, 7, WEST], [130, 7], [239.5, 8], [264, 7, EAST], [310, 7, WEST], [347, 15], [457, 6.5], [562, 6.5], [613, 7, WEST], [677, 9, WEST]];
const ct = s => s < 700 ? [s, -4.75 - (s > 135 && s < 340 ? 0.95 : 0) - (s >= 60 && s < 128 ? 0.4 : 0), 1] : [s, -4.75, 1];
const LAMPS_A = [...[26, 64, 96, 157, 193, 226, 285, 328, 388, 420, 480, 514, 587, 620, 654].map(ct), [706, -5.9, 1], [738.5, -5.9, 1], [757, -5.9, 1], [712, 9, -1], [748, 8.6, -1],
  ...[801, 824, 849, 874, 901, 921, 944, 966].map(s => [s, s < 940 ? -4.6 : -4.75, 1]), [1029, -5, 1], [1053, -5.4, 1], [1086, -5.6, 1], [1139, -5.1, 1], [1171, -4.1, 1], [1203, -3.7, 1], [1233, -3.1, 1], [1265, -3.4, 1], [1301, -3.5, 1], [1323, -3.5, 1]];
const CT_A = street(A, { edges: EDGES_A, walks: WALKS_A, strips: [...COBBLES, LAYBY], cross: CROSS_A, lamps: LAMPS_A });

/* ---- B ---- two lanes and the turning ones between grass, the tram on the south side; where the two directions part round an island
   (by Sporta iela and by both roundabouts) the streets lay them as any other pair */
const EDGES_B = [[38, -5.5, 5.5], [48, -5.7, 4.2], [57, -5.2, 3.7], [61, -5.1, 6.2], [114, -4.4, 6.2], [118, -4.3, 2.9], [138, -4.9, 3], [146, -5.5, 5.5], [272, -5.5, 5.5], [300, -5.4, 5.2], [318, -5.2, 5], [330, -4.6, 4.4], [345, -3.9, 3.9], [358, -3.9, 3.9], [380, -3.5, 3.5], [400, -3.7, 4.3], [430, -4.6, 5.4], [447, -4.9, 5.9], [464, -5, 6.3], [500, -5, 6.6], [530, -4.9, 6.2], [544, -4.8, 5.5], [556, -4.5, 4.5], [566, -4, 3.6], [580, -3.7, 3.4], [600, -3.5, 3.4], [625, -3.8, 3.7], [640, -4.4, 4], [650, -5.5, 5.5]];
const BAY = [NORTH, 61, 114, 2.5];   // the bay of the buses, of cobbles
const WALKS_B = [{ side: NORTH, look: BRICK, from: 57, to: 118, edge: [[57, 9.4], [118, 9.4]] }];
const LAMPS_B = [[76, 7, -1], [106, 7, -1], [130, 3.9, -1], [280, 6.4, -1], [308, 6, -1], [377, 4.4, -1], [418, 6, -1], [452, 6.9, -1], [566, 5.4, -1], [592, 4.3, -1], [625, 4.6, -1]];
const CT_B = street(B, { edges: EDGES_B, walks: WALKS_B, strips: [BAY], lamps: LAMPS_B });

/* The lines of the map take the middle of the carriageway between their ends, where the two differ: by the two ends, the points between as
   [axis, s]. The drives that end on the street move with it */
const ROADS = [
  [-1142.9, 1459.8, -960.6, 1763.6, A, CT_A, [264, 246, 190, 165, 137, 122, 60, 45, 28]],
  [-1636.7, 604.7, -1480.4, 903.1, A, CT_A, [1329, 1316, 1304, 1281, 1226, 1191, 1157, 1146, 1137, 1084, 1064, 1040]],
  [-1749.9, 555.3, -1671.5, 589.1, B, CT_B, [118, 62, 52]],
];
// at the lay-by and at the bay of the buses that is the middle of the lanes, not of all that is paved
const midOf = (X, T, s) => X === A && s > 1086 && s < 1140 ? -1.2 : X === B && s > 57 && s < 119 ? -0.75 : (T.kerbAt(-1, s) + T.kerbAt(1, s)) / 2;
/* The mapped footways beside the street: those apart from its walks take their real way, by the two ends, the points between as
   [axis, s, d], half the width; those that lie on its walks go (null) */
const FEET = [
  [-1491.6, 899.8, -1680.2, 601.9, [[A, 1064, -11.7], [A, 1080, -12], [A, 1130, -12], [A, 1146, -11.9], [A, 1157, -9.9], [A, 1177, -8.35], [A, 1195, -6.65], [A, 1210, -5.3], [A, 1230, -4.1], [A, 1240, -3], [A, 1249, -3], [A, 1262, -4], [A, 1290, -5], [A, 1302, -6], [A, 1311, -4.8], [A, 1319, -4.6], [A, 1326, -6.3], [A, 1334.6, -13.6], [A, 1334.8, -19.6]], 1.2],
  [-1489.2, 866.6, -1616.9, 645.9, [[A, 1065, 9.7], [A, 1085, 8.5], [A, 1110, 7.6], [A, 1150, 7.95], [A, 1180, 8.2], [A, 1200, 8.3], [A, 1212, 8.7], [A, 1226, 9.1], [A, 1262, 9.1], [A, 1281, 8.9]], 1.1],
  [-968.4, 1762, -1029.7, 1660.3, null], [-958.9, 1759, -1020.6, 1653.3, null], [-1034.4, 1652.5, -1085.1, 1566.7, null], [-1025.1, 1646.6, -1074.6, 1559.9, null], [-1092, 1555.9, -1137.5, 1481.9, null], [-1080.4, 1550.1, -1126.4, 1475.2, null],
  [-1476.1, 925.4, -1375, 1093.9, null], [-1459.1, 917, -1386.6, 1039.3, null], [-1386.6, 1039.3, -1363.7, 1078.1, null],
];
const near = (x, z) => x > -2330 && x < -940 && z > 425 && z < 1780;
const ASPHALT = '#83847f', GREY = '#8a867f', RED = '#94625a', STONE = '#77736c', LIGHT = '#a09c93', DARK = '#6b6c6d';
const same = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) ? 1 : e(0, x1, z1) && e(n - 2, x0, z0) ? -1 : 0; };
// a mapped line l (pts: flat x, z pairs) takes its line and its covering here; false: it is not laid
function ctWalk(l) {
  const p = l.pts, n = p.length; if (!near(p[0], p[1]) || !near(p[n - 2], p[n - 1])) return true;
  const lay = (g, Q) => { if (g < 0) Q.reverse(); l.pts = [p[0], p[1], ...Q.flat(), p[n - 2], p[n - 1]]; };
  if (l.cls <= 3) { for (const [x0, z0, x1, z1, X, T, M] of ROADS) { const g = same(p, x0, z0, x1, z1); if (g) lay(g, M.map(s => X.at(s, midOf(X, T, s)))); } if (l.cls <= 2) return true; }
  if (l.cls <= 5) {   // a drive of the northern part ends on the middle of the carriageway
    for (const i of [0, n - 2]) { const [s, d] = A.along(p[i], p[i + 1]); if (s > 1030 && s < 1312 && Math.abs(d) < 0.35 && l.cls >= 4) [p[i], p[i + 1]] = A.at(s, midOf(A, CT_A, s)); }
    return true;
  }
  if (l.cls !== 6) return true;
  for (const [x0, z0, x1, z1, M, hw] of FEET) { const g = same(p, x0, z0, x1, z1); if (!g) continue; if (!M) return false; lay(g, M.map(([X, s, d]) => X.at(s, d))); l.lay = FLAT; l.col = ASPHALT; l.hw = hw; return true; }
  // the others beside the western part are of asphalt too
  if (l.lay === undefined && [0, n - 2].every(i => { const [s, d] = B.along(p[i], p[i + 1]); return s > 176 && s < 700 && Math.abs(d) < 22; })) { l.lay = FLAT; l.col = ASPHALT; l.hw = 1.3; }
  return true;
}
/* What is paved besides, level with the ground, the carriageways over it: [axis, the points (s, d), half the width, the pattern, the
   colour]: the crossings of the track in red and light bands, the walk to the stop, the round of red pavers behind the shelters of the
   square, the lay-by, the bed of stones before the shops on the north side */
const PATHS = [[A, [[1214, 4.1], [1214, 8.2]], 1.9, BRICK, RED], [A, [[1295.5, 3.9], [1295.5, 8.2]], 2.4, BRICK, RED], [A, [[1159.3, -9.6], [1159.3, -5.4]], 1.3, FLAT, ASPHALT], [A, [[723.5, 11.2], [723.5, 19.5]], 9.5, BRICK, RED], [A, [[877.5, 4.4], [877.5, 8.5]], 1.4, BRICK, GREY],
  [A, [[999, 3], [999, 10.4]], 1.1, FLAT, DARK], [A, [[2, -4.3], [5.4, -2.9]], 0.9, FLAT, DARK],   // between the two carriageways of Kandavas iela and at the corner of 18. novembra iela, where the arms of the crossing leave a gap
 
  [A, [[485.1, -7.4], [485.1, -34]], 4.6, BRICK, GREY],   // the yard behind the arcade
  [B, [[122, 4], [150, 4]], 0.95, FIELD, STONE], [B, [[121, 6.6], [153, 6.4]], 1.7, BRICK, LIGHT], [B, [[118, 9.8], [154, 9.6]], 1.6, BRICK, GREY], [B, [[36, 10.9], [58, 10.6]], 1.8, BRICK, GREY]];
// and the strips inside the kerbs, each as wide as the asphalt leaves it
const inside = (X, T, [g, a, b, w], lay, col) => { const S = [a, ...(X === A ? EDGES_A : EDGES_B).map(e => e[0]).filter(s => s > a + 1 && s < b - 1), b]; return [X, S.map(s => [s, T.kerbAt(g, s) - g * w / 2]), w / 2 + 0.15, lay, col]; };
const ctPaths = () => [...PATHS, ...COBBLES.map(c => inside(A, CT_A, c, FIELD, STONE)), inside(A, CT_A, LAYBY, BRICK, LIGHT), inside(B, CT_B, BAY, FIELD, STONE)].map(([X, pts, hw, lay, col]) => ({ cls: 6, pts: X.way(pts).flatMap(([s, d]) => X.at(s, d)), hw, lay, col }));

// the zebras that no footway of the map gives: by Raiņa iela, by Rīgas iela, before Sporta iela
const CROSSINGS = [[A, 129.3, -7.6], [A, 129.3, 7.6], [A, 135.8, -1.3], [A, 669, -0.2], [A, 686, 0.2], [A, 677, -8.2], [A, 1295.5, 0.6]].map(([X, s, d]) => [...X.at(s, d), true]);
/* The markings no rule of the streets gives, as strokes [axis, the points (s, d), half the width, [dash, gap]]: the lanes of the square and
   the hatched corner before its bay, the middle of the street beside the tram, the solid line on the bend */
const middle = (X, T, a, b) => [a, ...(X === A ? EDGES_A : EDGES_B).map(e => e[0]).filter(s => s > a + 2 && s < b - 2), b].map(s => [s, midOf(X, T, s)]);
const STROKES = [[A, [[701, -1.75], [757, -1.75]], 0.06, [3, 3]], [A, [[692, 1.5], [757, 1.6]], 0.06], [A, [[692, 1.8], [757, 1.9]], 0.06], [A, [[713, 5.05], [752, 5.05]], 0.06, [1, 1]], [A, [[694, 5.05], [711, 5.05]], 0.06], ...[696, 699, 702, 705, 708].map(s => [A, [[s, 5.2], [s + 1.4, 6.6]], 0.12]),
  [A, middle(A, CT_A, 802, 973), 0.06, [3, 6]], [A, middle(A, CT_A, 1022, 1064), 0.06, [3, 3]], [A, middle(A, CT_A, 1088, 1291), 0.06, [3, 6]], [A, middle(A, CT_A, 1300, 1334), 0.06], ...[1094, 1136].map((s, i) => [A, [[s, -4.9], [i ? 1130 : 1100, -4.9]], 0.06, [1, 1]]), [A, [[1100, -4.9], [1130, -4.9]], 0.06, [1, 1]],
  [B, middle(B, CT_B, 45, 136), 0.06], [B, [[63, 3.6], [112, 3.5]], 0.06, [1, 1]], [B, [[286, 0.4], [328, 0.1]], 0.06], [B, [[296, -1.6], [326, -0.1]], 0.06], [B, [[362, 0], [440, 0.4]], 0.06, [3, 6]], [B, [[446, 0.5], [540, 0.6]], 0.06], [B, [[572, 0], [640, -0.3]], 0.06, [3, 6]]];
const ctStrokes = () => STROKES.map(([X, pts, hw, dash]) => ({ p: X.way(pts).flatMap(([s, d]) => X.at(s, d)), hw, dash }));

/* The trees at the kerbs: KERBSIDE in the pavers, each in a square of earth, but for those in the strips of cobbles, which stand
   among the stones by the kerb; ROW in the grass behind it. Where and how high as the
   orthophoto shows their crowns and the lidar of 2017 measured them, the young ones as the photographs of 2021–2025 show them.
   [side, s, the radius of the crown, height] */
const OLD = 1, PIT = [1.15, 0.52];   // broadleaf (src/world/trees.js); half the square along the street and across
const KERBSIDE = [...[[157.5, 3.4, 11], [163.5, 4, 14], [197, 4.4, 14], [209, 4.4, 13], [222, 3.4, 10], [251, 3.6, 14], [260, 4, 12], [272, 3.4, 11], [301, 5.6, 16], [324, 1.6, 6], [403, 1.8, 6.5], [421, 2.4, 11], [430, 3.8, 15], [479, 1.8, 6.5], [490.5, 4.8, 15], [504, 4.6, 15], [538, 1.9, 7], [547, 1.7, 6], [588, 3.2, 10], [607, 2.8, 7.5], [624, 3.2, 9], [636, 1.7, 6], [641.5, 1.5, 5.5], [657.5, 1.8, 6.5]].map(t => [WEST, ...t]),
  ...[[216, 3, 9], [255.5, 3.8, 13], [273, 4.4, 14], [280, 4, 14], [293, 3.6, 14], [320, 4.2, 16], [363, 1.8, 6.5], [370.5, 3.6, 14], [396.5, 5.2, 14], [424, 5, 16], [481, 3.6, 11], [505, 3.6, 14], [536, 4.4, 16], [573, 1.8, 6]].map(t => [EAST, ...t])];
const ROW = [...[[47.5, 4.4, 15], [81, 4.4, 15], [95, 5, 16], [106, 4.4, 13], [146.5, 4, 14], [809, 3.4, 11], [823, 4.4, 15], [841, 4.4, 15], [852.5, 5, 17], [861.5, 4.8, 17], [872, 4.4, 16], [909, 5, 18], [920, 3.6, 14], [934.5, 4.4, 16], [957, 5.4, 18], [967, 4.6, 16]].map(t => [WEST, ...t]),
  ...[[20.5, 5, 15], [37.5, 5, 15], [73.1, 5, 18], [86, 3.8, 15], [105, 3.8, 16], [586, 1.7, 6], [592.5, 1.9, 6.5], [599, 1.7, 6], [606, 1.8, 6.5], [640.5, 1.7, 6], [647, 1.9, 6.5], [654.5, 1.8, 6]].map(t => [EAST, ...t])];
// how far behind the kerb a trunk stands: in the middle of its square, or of the grass; in the cobbles it is before it
const cobbled = ([g, s]) => COBBLES.some(([side, a, b]) => side === g && s > a && s < b), PITS = KERBSIDE.filter(t => !cobbled(t));
const treeAt = ([g, s], pit) => { const G = WALKS_A.filter(w => w.side === g).flatMap(w => w.grass || []).find(([a, b]) => s >= a && s <= b); return [s, CT_A.kerbAt(g, s) + g * (cobbled([g, s]) ? -0.32 : pit ? PIT[1] + 0.25 : (G ? Math.min(G[2], 1.4) : 1) / 2 + (G && G[2] > 1.5 ? 0.45 : 0))]; };
const PIT_AT = PITS.map(t => treeAt(t, true)), PIT_XZ = PIT_AT.map(q => A.at(...q));
const CT_TREES = [...PITS.map((t, i) => [...PIT_XZ[i], OLD, t[2], t[3]]), ...[...KERBSIDE.filter(cobbled), ...ROW].map(t => [...A.at(...treeAt(t, false)), OLD, t[2], t[3]])];
// whether a tree at (x, z) stands in the pavers of a walk (its foot goes up to them)
const ctPit = (x, z) => x < -950 && x > -1400 && z > 1040 && z < 1760 && PIT_XZ.some(q => Math.abs(q[0] - x) < 0.05 && Math.abs(q[1] - z) < 0.05);

/* The small things, where the photographs and the map features of Mapillary show them (src/landmarks/street-things.js). The signs:
   [axis, s, d, what from the top down, the side of the world their faces look to, degrees from the north] */
const UP_A = 150, DOWN_A = 330, UP_B = 113, DOWN_B = 293;   // for those who drive with s growing, and the other way
const SIGNS = [[A, 11.5, -4.35, 'park', DOWN_A], [A, 49.4, -4.35, 'park', DOWN_A], [A, 121.6, 3.3, ['yield', 'walk'], UP_A], [A, 137.8, -5.8, ['yield', 'walk'], DOWN_A], [A, 124.6, -9.6, ['walk', 'main'], 240], [A, 135.6, 9.2, ['walk', 'main'], 60],
  [A, 312.5, -5.7, 'walk', DOWN_A], [A, 331, 5, ['yield', 'walk'], UP_A], [A, 358.4, -3.8, ['yield', 'walk'], DOWN_A], [A, 421.6, 4.1, 'park', UP_A], [A, 447.6, 4.1, ['walk', 'main'], UP_A], [A, 469.4, -4.1, ['walk', 'main'], DOWN_A],
  [A, 552, 4, ['walk', 'main'], UP_A], [A, 572.2, -4.6, ['walk', 'main'], DOWN_A], [A, 609, -4.6, 'main', DOWN_A], [A, 658.6, 4, ['walk', 'main'], UP_A], [A, 691.5, -5.6, ['walk', 'main'], DOWN_A], [A, 750, 6.8, 'main', UP_A], [A, 759, 5.6, ['yield', 'walk'], UP_A], [A, 798.6, -4.4, 'yield', DOWN_A],
  [A, 811, 8.6, 'main', UP_A], [A, 965, 4.6, 'main', UP_A], [A, 975.4, -4.9, 'walk', UP_A], [A, 1016, -4.8, ['walk', 'main'], DOWN_A], [A, 1291.6, 7.3, 'walk', UP_A], [A, 1298.6, -3.4, 'walk', DOWN_A], [A, 1325, 9.4, 'yield', UP_A],
  [B, 11, 7.4, 'walk', UP_B], [B, 52, -6.3, 'main', DOWN_B], [B, 425, 6.2, 'main', UP_B], [B, 502, -5.6, 'main', DOWN_B]];
const BINS = [[A, 172, 6.2], [A, 290, -8.1], [A, 487.6, 5.6], [A, 499, 5.6], [A, 519.5, 5.8], [A, 709.5, -6.1], [A, 720, 10.7], [A, 757.5, 10.7], [A, 796.5, 8.6], [A, 807, -6.9], [A, 848, 11.3], [A, 965, -7], [A, 984.5, 11.4], [A, 1019, 3.9], [A, 1168, -5.1], [B, 58.5, 8.8]];
const CABINETS = [[A, 138.6, 5.7, 0.4, 1.1], [A, 443.6, -7, 0.4, 1.2], [A, 656.4, -6.5, 0.4, 1.2], [A, 799, -8.6, 0.45, 1.3], [A, 899, -8, 0.35, 1.1], [A, 1034, -9, 0.4, 1.1], [B, 171, 8.7, 0.4, 1.2], [B, 457, 8.4, 0.4, 1.2]];
// the benches: [axis, s, d, which way one looks from it: 1 to the right of the street, −1 to its left]
const BENCHES = [[A, 251, 5.9, -1], [A, 831, 10.4, -1], [A, 841, 11, -1], [A, 844.5, 11, -1], [A, 735, 10.7, -1], [B, 92, 8.8, -1]];
/* The yellow pavers with ribs for the feet of the blind along the platform and before the stops: [from s, to s, from d, to d] on A */
const TACTILE = [[818.2, 826, 6.95, 7.35, 7.3, 7.7], [826, 839, 7.3, 7.7, 8, 8.4], [839, 857.8, 8, 8.4, 8.1, 8.5], [818, 818.6, 7.4, 11, 7.4, 11], [823, 823.6, 7.6, 11, 7.6, 11], [854, 854.6, 8.5, 11.8, 8.5, 11.8], [857.4, 858, 8.5, 11.8, 8.5, 11.8], [1018, 1036, 5, 5.4, 4.45, 4.85], [1158.4, 1175.6, -4.55, -4.15, -4.2, -3.8]];
/* Where the shelters of the stops stand, in place of what the rule of src/transit/stops.js gives: the stop of the feed (x, z) and the
   places: the three on the square, the one before Sporta iela, the one by the bay behind it */
const STOPS = [{ stop: A.at(713.7, 5.1), at: [[706, 10.3], [722.5, 10.7], [729, 10.7]].map(q => A.at(...q)) }, { stop: A.at(1220.6, -5), at: [A.at(1163.6, -5.6)] }, { stop: [-1681.7, 582.4], at: [B.at(84, 8.5)] }];

/* The arcade between the gymnasium at 33 and the house 35, open to the yard: the line of its face from house to house (s, d) on A, how many
   arches, half of a pier along it, how thick it is and how high */
const ARCADE = { a: [480.3, -6.7], b: [489.8, -7.75], n: 3, pier: 0.42, deep: 0.6, h: 4.9 };
// its piers: from (ax, az) to (bx, bz) along the middle of the wall
function arcadePiers() { const { a, b, n, pier, deep } = ARCADE, L = Math.hypot(b[0] - a[0], b[1] - a[1]); return Array.from({ length: n + 1 }, (_, i) => { const c = Math.max(pier, Math.min(L - pier, i * L / n)), q = [c - pier + 0.3, c + pier - 0.3].map(v => A.at(a[0] + (b[0] - a[0]) * v / L, a[1] + (b[1] - a[1]) * v / L - deep / 2)); return [...q[0], ...q[1]]; }); }

// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const ctSolids = () => [...CABINETS.map(([X, s, d, w, h]) => [X, s, d, w, 0.24, h]), ...BINS.map(([X, s, d]) => [X, s, d, 0.05, 0.26, 0.63])].map(([X, s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...X.at(s - k, d), ...X.at(s + k, d), half, h]; }).concat(arcadePiers().map(q => [...q, ARCADE.deep / 2, ARCADE.h]));
// the lamps of the streets that cross it do not stand on its carriageway, nor one in the narrow walk of Lāčplēša iela behind the corner
const ctNoLamp = (x, z) => near(x, z) && (Math.hypot(x + 1209.8, z - 1374.8) < 1 || [[A, CT_A, 6], [B, CT_B, 40]].some(([X, T, a]) => { const [s, d] = X.along(x, z); return s > a && s < X.length - (X === B ? 62 : 4) && d > T.kerbAt(-1, s) - 0.4 && d < T.kerbAt(1, s) + 0.4; }));

export { A, ARCADE, B, BENCHES, BINS, CABINETS, COBBLES, CROSSINGS, CROSS_A, CT_A, CT_B, CT_TREES, EDGES_A, EDGES_B, FEET, LAYBY, PIT, PITS, PIT_AT, ROADS, SIGNS, STOPS, STROKES, TACTILE, WALKS_A, WALKS_B, ctNoLamp, ctPaths, ctPit, ctSolids, ctStrokes, ctWalk, midOf };
