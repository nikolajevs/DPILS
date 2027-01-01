import { ASPH, BRICK, FLAT, axis, street } from './street-plan.mjs';

/* ---- Stacijas iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/stacijas-data.mjs): the kerbs, the walks, the grass, the trees,
   the zebras, the markings, the lamps, the signs, the pipe of the heating on its supports. Read off the orthophoto of LGIA (0.25 m a
   pixel, laid out along the axis) and pictures and map features of Mapillary (2020, 2025); the tools are described in
   docs/city-places.md, "Stacijas iela". Numbers only: no drawing and no imports from the city but street-plan.mjs.

   A place on the street is (s, d): s metres along it from the lower 18. novembra iela north-westwards past the station to Kraujas
   iela, d metres off it, + to the railway (the even houses). Some outlines of the map stand up to 3 m nearer to the street than
   the houses do (40 at s 628, the wall at s 1090, 58 at s 1213): there the kerb gives way, so that a walk is left before them. */
const A = axis([[-347.1, 1502.8], [-345.8, 1498.5], [-345.6, 1493.8], [-349, 1478.1], [-362.9, 1434.2], [-373.9, 1410.2], [-431.2, 1306.2], [-436.4, 1298.3], [-508.7, 1208.1], [-533.5, 1176.4], [-558.8, 1145.6], [-595.6, 1102.7], [-599.6, 1098.7], [-618, 1078],
  [-652.2, 1041.3], [-676.9, 1016.7], [-723.9, 964.2], [-776.7, 908.6], [-805.5, 872.1], [-821.8, 848.6], [-866.3, 780.4], [-897.9, 726.4], [-902, 720.3], [-930, 671.4], [-936.9, 658.7], [-942.7, 650.5], [-956.4, 633.6], [-962.9, 626.4], [-987.9, 602],
  [-1069.5, 508.6], [-1110, 459.5], [-1253, 288.4], [-1327.2, 197.8], [-1339.9, 181.7], [-1481.3, -12.1], [-1520.4, -63.6], [-1565.4, -121.5], [-1678.5, -265.7], [-1687.2, -276.9], [-1723.6, -323.5], [-1748, -355.2], [-1786.2, -403.7],
  [-1808.3, -416.8], [-1820.1, -419.7], [-1831.5, -420.2], [-1847.1, -416.2], [-1858.2, -410.3], [-1910.3, -370], [-1920.8, -362.9], [-1932.7, -357.9], [-1949.1, -355.5], [-1967.6, -356.2], [-1978.9, -357.6], [-1993.4, -361.7], [-2007.4, -368.8]]);
const WEST = -1, EAST = 1;

/* [s, the west kerb, the east one]: two lanes to the station, the hatched lay-by before Rīgas iela (768–815), the track of the tram on
   the east side (965–1030), three lanes before Kārklu iela (1450–1510), the lay-bys of the buses (1228–1272, 2330–2370, 2500–2538),
   the lane to the store Depo (2255–2335) */
const EDGES = [[0, -3.6, 5.5], [50, -3.6, 5.5], [60, -3.6, 5.3], [73, -3.6, 5.3], [125, -2.8, 5], [150, -2.8, 5], [156, -3.1, 4.6], [200, -3.6, 4.2], [235, -3.9, 3.4], [245, -3.6, 3.5], [280, -3.6, 2.9], [300, -3.6, 2.9], [320, -3.6, 3.1], [350, -3.3, 3], [400, -3.2, 3.4], [430, -3.2, 3.4],
  [460, -4, 3.6], [500, -3.5, 3.8], [530, -3.4, 4.1], [570, -3.8, 4.6], [598, -4, 4.6], [617, -5.3, 1.9], [639, -5.3, 1.9], [658, -4.2, 4.6], [690, -4, 5.2], [745, -3.7, 5], [762, -4.8, 5.1], [767, -5.2, 5.2], [770, -8.1, 5.2], [814, -8.1, 5], [818, -5, 5], [845, -5, 5], [890, -5, 5],
  [897, -3.9, 4.8], [906, -3.5, 4.7], [945, -3.4, 4.6], [960, -3, 4.2], [975, -3, 4.4], [990, -3.2, 5.6], [1009, -3.6, 7], [1022, -3.9, 7.1], [1034, -4.1, 6.6], [1048, -5, 6.6], [1060, -6.2, 6.4], [1078, -6.2, 4.6], [1103, -5.9, 2.4], [1112, -5.9, 2.7], [1130, -5.9, 3.3], [1190, -6, 3.8],
  [1215, -5.4, 4.5], [1229, -5.2, 4.8], [1236, -6.8, 4.9], [1262, -6.8, 5], [1272, -5.1, 5], [1440, -5.1, 5], [1460, -5.2, 6.4], [1503, -5.2, 6.6], [1550, -5.3, 5.7], [1605, -5.3, 5.6], [1660, -5.5, 4.8], [1800, -5.2, 5], [2240, -5.3, 5.1],
  [2256, -5.5, 4.8], [2262, -8.6, 4.8], [2328, -8.7, 4.8], [2333, -8.6, 8], [2338, -5.6, 8.1], [2366, -5.6, 8.1], [2375, -5.8, 5.6], [2400, -6, 6], [2412, -5.3, 8.8], [2425, -4.8, 9.5], [2440, -5.2, 9], [2450, -5.7, 8.8], [2470, -5.2, 7.2], [2480, -5, 5.5],
  [2498, -4.8, 5.3], [2504, -7, 5.4], [2532, -7.1, 5.6], [2540, -5, 5.8], [2560, -4.9, 6], [2572, -4.7, 6.1], [2590, -5.4, 5.5], [2600, -5.5, 5.3], [2610, -5.6, 6.6], [2625, -5.7, 9.4], [2649, -5.7, 9.4]];

/* The walks: how far off the axis each ends, beside a house its wall as it stands in citydata.js, by a yard its fence; asphalt to the
   houses at the corner of Lāčplēša iela, pavers about the station, asphalt again past Kandavas iela. grass: behind the kerb, from s, to
   s, how wide; begin: where the walk begins that does not at the kerb */
const WALKS = [
  { side: WEST, look: ASPH, from: 3, to: 70, edge: [[3, 7], [13, 7], [21, 6.7], [30, 6.3], [38, 5.3], [42, 5.3], [50, 5.9], [70, 5.9]], grass: [[8, 43, 0.7]] },
  { side: WEST, look: ASPH, from: 72, to: 216, edge: [[72, 5.7], [100, 5.7], [123, 4.8], [149, 5], [181, 5.5], [216, 5.9]], grass: [[126, 212, 0.6]] },
  { side: WEST, look: ASPH, from: 234, to: 332, edge: [[234, 6.9], [283, 6.7], [291, 7], [332, 7]], grass: [[291, 331, 1.4]] },
  { side: WEST, look: ASPH, from: 349, to: 506, edge: [[349, 7], [506, 7.1]], grass: [[352, 391, 1.5], [399, 417, 1.5], [426, 473, 1.5], [483, 505, 1.5]] },
  { side: WEST, look: ASPH, from: 513, to: 556, edge: [[513, 6.5], [519, 6.3], [528, 6.1], [543, 5.6], [549, 5.3], [556, 5.6]] },
  { side: WEST, look: BRICK, from: 569, to: 658, edge: [[569, 8.3], [598, 8.3], [617, 9.3], [640, 9.3], [658, 8.4]], grass: [[574, 648, 2.3]] },
  { side: WEST, look: BRICK, from: 671, to: 768, edge: [[671, 6.7], [696, 6.5], [719, 5.9], [725, 6.3], [731, 7], [737, 7.2], [756, 8.5], [768, 9.6]], grass: [[676, 727, 1.1]] },
  { side: WEST, look: BRICK, from: 768, to: 775, edge: [[768, 9.8], [775, 10.2]] },
  { side: WEST, look: BRICK, from: 802, to: 892, edge: [[802, 13.4], [808, 13.2], [822, 11.9], [837, 11.5], [840, 8.6], [870, 8.6], [872, 10], [892, 9.7]], grass: [[855, 866, 1.7]] },
  { side: WEST, look: BRICK, from: 905, to: 1029, edge: [[905, 7.9], [926, 8.1], [939, 7.8], [945, 8.1], [946, 7], [953, 7.1], [969, 7], [980, 7.3], [1003, 8.5], [1012, 9.2], [1029, 9.2]], grass: [[916, 929, 1.1]] },
  { side: WEST, look: ASPH, from: 1057, to: 1098, edge: [[1057, 9.8], [1064, 9.9], [1080, 10.1], [1098, 10.1]] },
  { side: WEST, look: ASPH, from: 1126, to: 1312, edge: [[1126, 11.8], [1140, 12.5], [1198, 12.5], [1206, 11.3], [1312, 11]], grass: [[1129, 1199, 4.4], [1199, 1237, 2.8], [1260, 1311, 2.9]] },
  { side: WEST, look: ASPH, from: 1326, to: 1630, edge: [[1326, 11.3], [1400, 11.4], [1630, 11.4]], grass: [[1328, 1382, 3.5], [1397, 1400, 3.5], [1406, 1569, 3.5], [1579, 1628, 3.5]] },
  { side: WEST, look: ASPH, from: 1656, to: 1801, edge: [[1656, 10], [1668, 9.8], [1801, 9.7]], grass: [[1660, 1672, 2.1], [1683, 1701, 2.2], [1714, 1736, 2.3], [1776, 1801, 2.4]] },
  { side: WEST, look: ASPH, from: 1801, to: 2250, edge: [[1801, 9.6], [2204, 9.6], [2210, 7.7], [2250, 7.7]], grass: [[1801, 1828, 2.3], [1841, 1898, 2.3], [1912, 1926, 2.3], [1936, 1943, 2.3], [1954, 1965, 2.3], [1976, 2037, 2.3], [2051, 2169, 2.3], [2180, 2204, 2.3]] },
  { side: WEST, look: ASPH, from: 2423, to: 2606, edge: [[2423, 8.9], [2498, 8.8], [2504, 9.2], [2532, 9.2], [2540, 8.7], [2606, 8.5]], grass: [[2424, 2499, 2], [2540, 2585, 1.8], [2592, 2606, 1.4]] },
  { side: EAST, look: ASPH, from: 486, to: 556, edge: [[486, 6.4], [500, 6.4], [512, 6.6], [556, 6.8]] },
  { side: EAST, look: ASPH, from: 569, to: 638, edge: [[569, 7.4], [600, 7.4], [612, 5.3], [618, 3.45], [638, 3.3]] },
  { side: EAST, look: BRICK, from: 746, to: 811, edge: [[746, 8], [811, 8.1]] },
  { side: EAST, look: BRICK, from: 822, to: 844, edge: [[822, 9], [824, 10.6], [843, 10.6], [844, 9]] },
  { side: EAST, look: BRICK, from: 844, to: 1041, edge: [[844, 8], [925, 7.7], [935, 7.6], [958, 7.6], [985, 8.2], [1000, 10.4], [1016, 10.4], [1022, 9.6], [1041, 9.4]], grass: [[933, 980, 1]] },
  { side: EAST, look: ASPH, from: 1057, to: 1200, edge: [[1057, 8.6], [1068, 7.3], [1077, 6.4], [1103, 4.1], [1130, 5.3], [1200, 5.6]] },
  { side: EAST, look: ASPH, from: 1200, to: 1312, edge: [[1200, 5.7], [1205, 5.8], [1222, 7.1], [1228, 8.2], [1312, 8.2]], grass: [[1228, 1310, 1.7]] },
  { side: EAST, look: ASPH, from: 1318, to: 1510, edge: [[1318, 8.6], [1445, 8.8], [1462, 9.3], [1510, 9.4]], grass: [[1320, 1344, 2.1], [1361, 1446, 2.1], [1462, 1479, 1.6], [1489, 1506, 1.4]] },
  { side: EAST, look: ASPH, from: 1552, to: 1724, edge: [[1552, 7.9], [1600, 7.5], [1724, 7.3]], grass: [[1620, 1722, 0.6]] },
  { side: EAST, look: ASPH, from: 1744, to: 1784, edge: [[1744, 7.3], [1784, 7.3]] },
  { side: EAST, look: BRICK, from: 2342, to: 2368, edge: [[2342, 10], [2368, 10.8]] },
  { side: EAST, look: ASPH, from: 2585, to: 2606, edge: [[2585, 7.5], [2606, 7.8]] },
];
// where the streets that cross it meet it: [s, how far their walks reach from there, on which side only]
const CROSS = [[226, 7, WEST], [342, 8, WEST], [563, 7.5, WEST], [664.5, 7.5, WEST], [899, 7, WEST]];
const ST = street(A, { edges: EDGES, walks: WALKS, cross: CROSS });
/* The lamps: on the west behind the kerb, before the station on the edge of its walk; the arm reaches over the carriageway */
const LAMPS = [23, 63, 99, 136, 173, 209, 236.5, 268, 311, 335.5, 369, 403, 434, 477, 520, 547, 610, 643, 680, 715, 748, 778, 813, 851, 890, 919, 952, 984, 1012, 1057.6, 1080, 1131, 1165, 1199, 1225, 1275, 1308, 1341, 1375, 1408, 1448, 1486, 1522, 1567, 1593, 1626, 1664, 1698, 1735, 1782, 1824, 1869, 1914, 1959, 1996, 2037,
  2079, 2117, 2160, 2199, 2244, 2275, 2310, 2351, 2388, 2422, 2463, 2498, 2541, 2569, 2604];
ST.lamps = () => LAMPS.map(s => { const d = ST.kerbAt(WEST, s) - 0.5, [x, z] = A.at(s, d), m = A.mid(s); return [x, z, -m[3], m[2], true]; });

/* The mapped footways beside the street, by their two ends: the walks of the plan take their place (null), or what is left of them goes
   on between its points i and j, or from a place (s, d) of the street */
const near = (x, z) => x > -2130 && x < -330 && z > -630 && z < 1520;
const FEET = [
  [-588.8, 1396.4, -439, 1304.7, { to: 4, end: [3.5, -6] }], [-439, 1304.7, -444.8, 1298.3, null], [-444.8, 1298.3, -653.7, 1047.2, null], [-653.7, 1047.2, -662, 1039, null], [-662, 1039, -813, 877.4, null], [-943.8, 664.7, -813, 877.4, null],
  [-988.2, 619.7, -943.8, 664.7, null], [-988.2, 619.7, -1002.4, 604, null], [-1338.1, 214.7, -1002.4, 604, null], [-1682.6, -261.6, -1344.1, 194.7, null], [-1688.5, -269.7, -1682.6, -261.6, null],
  [-708.1, 978.4, -599.6, 1098.7, null], [-762.6, 909, -812.9, 848.8, null], [-812.9, 848.8, -817.9, 841.2, null], [-817.9, 841.2, -931.2, 653.7, null],
  [-1065.6, 197.1, -931.2, 653.7, { to: 14, end: [1511, 9.6] }], [-1412, 71.7, -1174.1, 151.3, { from: 7, end: [1549, 8.2] }],
  [-2118.5, 229.5, -1740.8, -315.4, { west: 2606, end: [2605, -7.8] }], [-1735.1, -307.7, -1688.5, -269.7, { to: 2, end: [2249.5, -6.6] }], [-1949.5, -360.5, -1889.1, -552.3, { from: 5, end: [2604, 7.6] }],
  [-1747.4, -364.7, -1747.8, -367.6, null],
];
const same = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) ? 1 : e(0, x1, z1) && e(n - 2, x0, z0) ? -1 : 0; };
// a mapped line l (pts: flat x, z pairs) takes its place here; false: it is not laid
function stWalk(l) {
  const p = l.pts, n = p.length; if (l.cls !== 6 || l.lay !== undefined || !near(p[0], p[1]) || !near(p[n - 2], p[n - 1])) return true;
  for (const [x0, z0, x1, z1, M] of FEET) {
    const g = same(p, x0, z0, x1, z1); if (!g) continue; if (!M) return false;
    const Q = []; for (let i = 0; i < n; i += 2) Q.push([p[i], p[i + 1]]); if (g < 0) Q.reverse();
    const E = A.at(...M.end), K = M.west ? Q.slice(0, Q.findIndex(q => { const [s, d] = A.along(...q); return s < M.west && Math.abs(d) < 20; })) : M.to !== undefined ? Q.slice(0, M.to + 1) : Q.slice(M.from);
    l.pts = (M.from === undefined ? [...K, E] : [E, ...K]).flat(); return true;
  }
  return true;
}
/* What is paved besides, level with the ground: [the points (s, d), half the width, the pattern, the colour]: the walk from the bend by
   Depo down to the bridge, the place before the shelter at Kārklu iela, the one at the stop past Kandavas iela, the drive along the garages */
const ASPHALT = '#83847f', STONE = '#77736c', RED = '#8d6058', DIRT = '#8b8270';
const PATHS = [[[[2423.5, -8], [2414, -9.6], [2304, -18.6]], 1, FLAT, ASPHALT], [[[1484, 9.2], [1484, 13.2]], 4.6, FLAT, ASPHALT], [[[1249, -6.9], [1249, -8.6]], 11, FLAT, ASPHALT], [[[1402.6, -5.2], [1402.6, -8.8]], 1.7, FLAT, ASPHALT], [[[1402.6, 5.1], [1402.6, 7.4]], 1.7, FLAT, ASPHALT],
  [[[2347.6, -5.6], [2347.6, -9]], 1.3, FLAT, ASPHALT], [[[372, 6], [400, 6.6], [440, 7.6], [482, 8]], 2.4, FLAT, DIRT]];
const stPaths = () => PATHS.map(([pts, hw, lay, col]) => ({ cls: 6, pts: A.way(pts).flatMap(([s, d]) => A.at(s, d)), hw, lay, col }));

// the painted crossings; the two at Lāčplēša iela are in its own plan
const CROSSINGS = [[227, -6.6], [384, -0.1], [668.4, -6.6], [789.7, -1.4], [1040.5, 0.5], [1117, -11], [1402.6, 0], [1646.4, -13], [2347.6, 1.2], [2588, 0]].map(([s, d]) => [...A.at(s, d), true]);
/* The markings: [the points (s, d), half the width, [dash, gap]]. Past the station two lanes with a broken line between, before Kārklu
   and Balvu iela a lane for those who turn left; the noses of the islands hatched, and the lay-by before Rīgas iela */
const DASH = [3, 6], LONG = [6, 3], LINE = 0.06, STOP = 0.17;
const ticks = (s0, s1, step, f) => Array.from({ length: Math.floor((s1 - s0) / step + 1e-6) + 1 }, (_, i) => s0 + i * step).map(s => [f(s), 0.1]);
// an arrow on the lane at (s, d), g = 1 for those who drive with s growing: on (a), to the left (l), to the right (r)
const arrow = (s, d, g, ways) => [...ways].flatMap(w => {
  const k = w === 'a' ? 0 : w === 'l' ? -g : g, tip = w === 'a' ? [s + 2.2 * g, d] : [s + 1.2 * g, d + 1.05 * k], from = w === 'a' ? [[s - 2.2 * g, d]] : [[s - 2.2 * g, d], [s + 0.6 * g, d]];
  return [[[...from, tip], 0.075], ...[1, -1].map(e => [[tip, w === 'a' ? [tip[0] - 0.9 * g, d + 0.3 * e] : [tip[0] + 0.3 * e - 0.25 * g, tip[1] - 0.75 * k]], 0.075])];
});
const STROKES = [
  [[[478, -0.1], [530, 0.3], [560, 0.4]], LINE, DASH], [[[581, 0.4], [598, 0.3], [617, -1.7], [639, -1.7], [658, 0.2]], LINE, DASH], [[[673, 0.5], [745, 0.6]], LINE, DASH], [[[745, 0.6], [767, 0.1]], LINE],
  [[[767, 0.1], [783.5, -1]], LINE], [[[767, 0.1], [783.5, 1]], LINE], [[[796, -1], [812, 0.1]], LINE], [[[796, 1], [812, 0.1]], LINE], ...ticks(773, 782, 3, s => [[s, 0.1 - (s - 767) * 0.055], [s + 1.5, 0.1 + (s + 0.5 - 767) * 0.055]]), ...ticks(797, 806, 3, s => [[s + 1.5, 0.1 - (811 - s) * 0.055], [s, 0.1 + (811 - s) * 0.055]]),
  [[[768, -5.3], [787, -5.4]], LINE, [1, 1]], [[[792.4, -5.4], [816, -5.2]], LINE, [1, 1]], ...ticks(772.5, 783, 2.6, s => [[s, -5.6], [s + 2.4, -7.9]]), ...ticks(794.5, 810, 2.6, s => [[s, -5.6], [s + 2.4, -7.9]]),
  [[[812, 0.1], [845, 0]], LINE], [[[845, 0], [896, 0.3]], LINE, DASH], [[[904, 0.6], [956, 0.6]], LINE, DASH], [[[957, 0.9], [957, 4]], STOP, [0.5, 0.4]], [[[983, -2.9], [983, 0.8]], STOP], [[[985, 1], [1009, 1.6], [1036, 1.2]], LINE, DASH],
  [[[1060, -0.6], [1074, -1.7], [1099, -1.9]], LINE], [[[1129, -2], [1160, -2], [1200, -0.6]], LINE], [[[1200, -0.6], [1230, -0.1], [1394, 0]], LINE, DASH], [[[1411, 0], [1440, 0]], LINE, DASH],
  [[[1440, 0], [1452, -1], [1505.5, -1]], LINE], [[[1443, 1.2], [1452, 1.9], [1472, 1.9]], LINE, DASH], [[[1472, 1.9], [1505.5, 1.9]], LINE], [[[1505.5, -0.9], [1505.5, 1.9]], STOP], [[[1541, -5.1], [1541, -0.2]], STOP], [[[1541, 0], [1582, 0.1]], LINE],
  [[[1582, 0.1], [1637, -1.3]], LINE], [[[1584, 0.3], [1610, 1.6]], LINE, [1, 3]], [[[1610, 1.6], [1637, 1.7]], LINE], [[[1637, -1.2], [1637, 1.7]], STOP], [[[1631, -6], [1645, -6]], STOP, [0.5, 0.4]],
  [[[1666, 0], [1655, -0.9], [1653.2, -0.5], [1652.8, 0.4], [1653.4, 1.2], [1655, 1.6], [1666, 0]], LINE], ...ticks(1654.5, 1662, 1.9, s => [[s, 1.5 - (s - 1655) * 0.13], [s + 1.5, -0.85 + (s + 1.5 - 1655) * 0.08]]),
  [[[1666, 0], [1800, -0.1], [2176, -0.1]], LINE, DASH], [[[2176, -0.1], [2338, -0.3]], LINE, LONG], [[[2260, -5.3], [2333, -5.4]], LINE, [1, 1]],
  [[[2351, -0.1], [2395, 0], [2410, 1.7]], LINE], [[[2395, 0], [2411, 2.4]], LINE], [[[2471, 1.3], [2500, 0.3]], LINE], [[[2471, 1.9], [2500, 0.3]], LINE], [[[2500, 0.3], [2585.8, 0.3]], LINE], [[[2590.4, 0.3], [2599, 0], [2611, 0.9]], LINE], [[[2599, 0], [2611, 1.6]], LINE],
  ...[1458, 1478, 1497].flatMap(s => [...arrow(s, 0.4, 1, 'a'), ...arrow(s, 4.3, 1, 'r')]), ...[1596, 1619, 1631].flatMap(s => arrow(s, s < 1610 ? 0.1 : 0.2, 1, 'l')), ...[1619, 1631].flatMap(s => arrow(s, 3.5, 1, 'a')), ...[1563].flatMap(s => arrow(s, -2.7, -1, 'al')),
];
const stStrokes = () => STROKES.map(([pts, hw, dash]) => ({ p: A.way(pts).flatMap(([s, d]) => A.at(s, d)), hw, dash }));

/* The trees: [s, d, the radius of the crown, height, the kind: 1 broadleaf, 3 columnar]. The old ones in the grass behind the kerbs, as
   high as the lidar of 2017 measured; the limes set since along the railway past the fuel station, one in eight metres */
const YOUNG = [1827, 1834, 1842, 1850, 1858, 1866, 1874, 1882, 1890, 1898, 1906, 1914, 1922, 1930, 1939, 1947, 1955, 1962, 1972, 1980, 1988, 1996, 2004, 2012, 2020, 2028, 2036, 2044, 2052, 2060, 2074, 2083, 2090, 2099, 2107, 2115, 2124, 2132, 2140, 2148, 2156, 2164, 2172];
const TREES = [[294, -4.3, 3, 11], [304, -4.3, 2, 8], [317, -4.3, 2.4, 9], [324, -4.3, 2, 8], [367.3, -4.1, 2.6, 9], [404.5, -3.9, 2, 8.5], [581, -5, 5.4, 24], [594, -5.1, 4.6, 24], [611.5, -6.6, 4, 21], [628.5, -6.7, 4.6, 24], [637.5, -6.6, 5, 25], [648, -6, 4.4, 23],
  [678.5, -4.7, 3.6, 16], [688, -4.6, 3, 15], [699, -4.5, 3, 14.5], [712.5, -4.4, 3.6, 16], [721, -4.4, 3, 14], [829.5, -6.6, 3.2, 15], [835.8, -6.8, 3.4, 15.5], [861.5, -5.9, 3.4, 11], [974.5, -4.6, 2.2, 9], [987.5, -4.6, 2.4, 9], [993.6, -4.7, 2.6, 10], [1001, -4.9, 2.4, 9.5],
  [1152, -8, 3.2, 14], [1160.4, -8.2, 3.2, 12], [1167.8, -7.6, 3.6, 14], [1176, -7.8, 3.4, 12], [1184.5, -7.8, 3, 11], [1202, -7.2, 3.6, 11], [1209, -7.2, 3.4, 12], [1277.5, -6.6, 3.8, 11], [1303, -6.6, 3.4, 15], [1333, -6.9, 3.2, 12], [1340.8, -7, 3.6, 14.5], [1348.4, -6.9, 3, 12], [1368.3, -6.9, 3.6, 15],
  [1381, -6.8, 3, 13], [1417, -6.8, 3.2, 12], [1439, -7, 3.2, 13], [1450.2, -6.9, 2.6, 12], [1456.5, -7, 3, 12], [1464, -7, 2.6, 11], [1476.8, -6.9, 2.6, 9], [1516, -7, 2.6, 9], [1550, -7.1, 2.6, 10], [1560.5, -7.1, 2.4, 8], [1581.2, -7.2, 2.4, 7.5], [1597, -7.2, 2.6, 9], [1617.5, -7.2, 2.8, 11], [1622.5, -7.3, 2.6, 11],
  [1278.2, 5.9, 2.8, 12], [1334, 6.3, 2.8, 12], [1365.5, 6.2, 2.8, 13], [1376.7, 6.3, 3, 14], [1384.3, 6.3, 2.8, 13], [1426, 6.3, 3.4, 15], [1433.5, 6.3, 2.8, 12], ...YOUNG.map((s, i) => [s, 8.8 + 0.15 * (i % 3), 2 + 0.15 * (i * 5 % 4), 6.6 + 0.35 * (i * 7 % 4)])];
const ST_TREES = TREES.map(([s, d, r, h, k = 1]) => [...A.at(s, d), k, r, h]);

/* The small things, where the photographs and the map features of Mapillary show them (src/landmarks/street-things.js). The signs:
   [s, d, what from the top down, the side of the world their faces look to, degrees from the north] */
const SIGNS = [[14, 6.2, 'kids', 227], [217.5, -4.3, ['yield', 'walk'], 165], [236.6, -7.2, 'main', 282], [335.8, -7.4, 'yield', 261], [347, 3.5, 'thirty', 165], [382, -3.7, 'walk', 322], [386.4, 3.8, 'walk', 142], [419, -7.4, 'thirty', 307], [423.4, -7.3, 'no', 134], [474, -7.5, 'nostop', 320], [488.4, 4.3, 'nostop', 140], [546.4, -4.1, 'nostop', 320], [555.6, 7.1, 'nostop', 140],
  [558.4, -9, ['main', 'walk'], 250], [571.8, 5.1, 'yield', 143], [579.4, -4.5, 'walk', 322], [574.6, 5.1, 'walk', 142], [583, -4.5, 'main', 325], [638.6, 7.5, 'no', 222], [645, -9.6, 'park', 320], [658.6, -9.2, ['stop', 'walk'], 240], [672.4, -6.1, 'walk', 232], [679.5, -4.6, 'nostop', 320], [732, 7.4, 'no', 308], [744.6, 8.4, 'yield', 67],
  [785.9, -0.1, ['walk', 'keep'], 142], [793.5, 0.1, ['walk', 'keep'], 322], [786.6, 5.9, 'walk', 142], [793, -8.6, 'walk', 322], [783, -8.9, 'nostop', 322], [801.4, -8.7, ['main', 'one'], 343], [812.6, 8.4, 'no', 312], [864.4, -5.6, 'nostop', 320], [883, 8.3, 'main', 162], [893.6, -5.4, ['one', 'main'], 91], [904, -8, ['main', 'one'], 100], [906.4, 5.4, ['one', 'main'], 150], [915, -4.1, ['main', 'one'], 340],
  [930.6, -3.9, 'park', 139], [950, -3.9, 'park', 341], [955, 5, 'yield', 150], [981.6, -3.8, 'stop', 329], [1037.6, 7.4, 'walk', 142], [1028.4, -9.8, 'yield', 226], [1043.8, 7.4, 'walk', 320], [1058.4, -10.3, 'no', 67], [1100, -10.8, ['yield', 'walk'], 265], [1127.4, -10.4, 'walk', 85], [1311.4, -5.7, 'yield', 250], [1360, 6, 'yield', 110], [1401, 6.1, 'walk', 142], [1404.4, -6.2, 'walk', 322],
  [1398.6, 0, ['walk', 'keep'], 142], [1406.6, 0, ['walk', 'keep'], 322], [1414.4, -5.9, 'park', 342], [1508.6, 10, 'main', 142], [1550.6, 8.4, 'main', 50], [1556, -6, 'yield', 322], [1579.6, -12, 'nostop', 320], [1614, 6.6, 'main', 142], [1629.4, -9.8, ['yield', 'walk'], 247], [1661.4, -6.2, 'main', 322], [1738, -6.3, 'nostop', 320], [1804, 6.4, 'yield', 110], [1820.4, 6.7, 'park', 142],
  [1826.6, -5.9, 'nostop', 320], [1850, -6.3, 'park', 320], [1900.4, -10.4, 'yield', 240], [1966.4, -10.4, 'yield', 240], [2216, 6, 'nostop', 142], [2291, -15.8, ['yield', 'walk'], 240], [2345.4, 9.2, 'walk', 140], [2350.2, -6.3, 'walk', 320], [2412.2, 2.2, 'keep', 120], [2468, 1.4, 'keep', 250], [2585.6, 6.1, 'walk', 95], [2590.8, -6, 'walk', 275], [2613, 1.3, 'keep', 95], [2640.6, 10.2, 'yield', 270]];
const BINS = [[280, -7.1], [350, 4.2], [401, -7.4], [508, 7], [661, -9.8], [721, 7.4], [784, -9.6], [805, -12.7], [830, 9.8], [941, -4.2], [956.4, -5.2], [1000.4, 9.6], [1256, -9.9], [1488, 10.6], [1640, -13.3], [2343, 9.2], [2366, 9.6], [2508.9, -8.9]];
// [s, d, half the width, the height]
const CABINETS = [[239.4, -7.3, 0.4, 1.2], [505.5, 6.4, 0.4, 1.2], [543, 7.3, 0.4, 1.2], [557, -8.1, 0.4, 1.2], [669.6, -10.6, 0.4, 1.2], [681.6, -4.6, 0.4, 1.3], [842, -9.9, 0.4, 1.2], [937.6, -8.9, 0.4, 1.2], [965.4, -8.6, 0.4, 1.2], [1020, -8.6, 0.4, 1.2], [1105, -12.5, 0.4, 1.2], [1639, -15.5, 0.4, 1.2], [1674, -10.6, 0.4, 1.2], [1713, -10.4, 0.4, 1.2], [1740, -10.6, 0.4, 1.2],
  [1803, -11.8, 0.4, 1.2], [1888, -13.3, 0.5, 1.4], [1921, -14, 0.4, 1.2], [2018, -14.2, 0.4, 1.2], [2040, -12.7, 0.4, 1.2], [2075, -12.9, 0.4, 1.2]];
/* Where the shelters of the stops stand, in place of what the rule of src/transit/stops.js gives: the stop of the feed (x, z), the places */
const STOPS = [{ stop: [-817.9, 838.4], at: [834.6, 839.8].map(s => A.at(s, 8.2)) }, { stop: [-801.3, 892.2], at: [A.at(753, -5.6)] }, { stop: [-914.7, 684.5], at: [A.at(995, 8.7)] }, { stop: [-1740, -356.1], at: [A.at(2361, 9.3)] }, { stop: [-1888.8, -372.8], at: [A.at(2512, -9.1)] }, { stop: [-1189.5, 352.4], at: [A.at(1483.4, 12)] }, { stop: [-1096.8, 499], at: [A.at(1243, -7.9)] }];
/* The islands of round cobbles on the crossings, raised to the height of a walk: [s0, s1, from d, to d at s0, the same at s1]; the red
   pavers on either side of the one before the station; the islands of grass where the directions part, their outlines */
const ISLANDS = [[784.2, 785.2, -0.35, 0.35, -0.9, 0.9], [785.2, 787.4, -0.9, 0.9, -0.9, 0.9], [792, 794.2, -0.9, 0.9, -0.9, 0.9], [794.2, 795.2, -0.9, 0.9, -0.35, 0.35], [1397, 1400, -0.75, 0.75, -0.75, 0.75], [1405.2, 1408.2, -0.75, 0.75, -0.75, 0.75]];
const PINK = [[787.6, 791.8, 5.3, 8]];
const ISLETS = [[[2410.6, 2], [2413, 1.7], [2425, 1], [2440, 0.6], [2455, 0.5], [2468, 1], [2470.4, 1.5], [2468, 1.9], [2455, 2.6], [2440, 2.9], [2425, 2.7], [2413, 2.4]], [[2611.6, 1.2], [2620, 1], [2630, 1], [2637, 1.5], [2639.6, 2.3], [2637, 2.9], [2630, 3.5], [2620, 2.9], [2613, 1.8]]];

/* The pipes of the city's heating, two beside each other, along the railway side from the yard of house 10 to the sheds of house 16, on
   supports of concrete; before the garages over the edge of their roofs; where a gate lets cars in they rise over it (GATE), and past
   Raiņa iela they lie low. PIPE: [s, d of their middle, their height over the ground]; POSTS: [s, d, how high, 1 a trestle with one foot and
   an arm to +d, 2 a low block] */
const FRONT = [[286, 3.5], [295, 4.1], [304, 4.6], [322, 5.7], [340, 6.8], [358, 7.7], [376, 8.6], [385, 9.1], [403, 10.5], [421, 11.8], [439, 13.5], [466, 16], [475, 16.9], [487, 18.5]], front = s => { let k = 0; while (k < FRONT.length - 2 && s > FRONT[k + 1][0]) k++; const [a, b] = [FRONT[k], FRONT[k + 1]]; return a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]); };
const OVER = 0.5, roof = (s0, s1) => FRONT.map(f => f[0]).filter(s => s > s0 + 1 && s < s1 - 1).concat(s0, s1).sort((a, b) => a - b).map(s => [s, front(s) + OVER, 3.55]);
const PIPE = [[79, 27, 0.3], [79, 26.6, 2.7], [100, 21, 2.7], [130, 17.5, 2.7], [155, 14.8, 2.8], [180, 11.4, 2.8], [203, 8.2, 2.9], [203.4, 8.1, 5.4], [216, 7.2, 5.4], [216.4, 7.1, 1.1], [235, 6.6, 1.1], [255, 8, 1.1], [281, 9.6, 1.1], [281.4, 9.6, 3.55], [285.2, 4.1, 3.55], ...roof(287, 354), [354.4, front(354.4) + OVER, 5.6], [375, front(375) + OVER, 5.6], [375.4, front(375.4) + OVER, 3.55], ...roof(376, 479), [483.6, 10.2, 3.55], [484, 9.6, 0.2]];
const pipeAt = s => { let k = 0; while (k < PIPE.length - 2 && s > PIPE[k + 1][0]) k++; const [a, b] = [PIPE[k], PIPE[k + 1]], t = b[0] === a[0] ? 0 : Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0]))); return a.map((v, i) => v + (b[i] - v) * t); };
const spread = (s0, s1, n) => Array.from({ length: n }, (_, i) => s0 + (s1 - s0) * i / (n - 1));
const POSTS = [...spread(84, 199, 14).map(s => [s, pipeAt(s)[1], 1]), [204.2, pipeAt(204.2)[1], 1], [215.2, pipeAt(215.2)[1], 1], ...spread(221, 277, 9).map(s => [s, pipeAt(s)[1], 2]), ...[...spread(290, 352, 8), 355.4, 374, ...spread(381, 474, 12)].map(s => [s, front(s) - 0.3, 1])].map(([s, d, k]) => [s, d, pipeAt(s)[2] - 0.42, k]);

// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const stSolids = () => [...CABINETS.map(([s, d, w, h]) => [s, d, w, 0.24, h]), ...BINS.map(([s, d]) => [s, d, 0.05, 0.26, 0.63]), ...POSTS.map(([s, d, h, k]) => [s, d, 0.05, k === 2 ? 0.5 : 0.2, h])].map(([s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...A.at(s - k, d), ...A.at(s + k, d), half, h]; });
// the lamps of the streets that cross it do not stand on its carriageway
const stNoLamp = (x, z) => { if (!near(x, z)) return false; const [s, d] = A.along(x, z); return s > 3 && s < 2646 && d > ST.kerbAt(WEST, s) - 0.4 && d < ST.kerbAt(EAST, s) + 0.4; };

export { A, BINS, CABINETS, CROSSINGS, EAST, EDGES, FEET, ISLANDS, ISLETS, LAMPS, PATHS, PINK, PIPE, POSTS, RED, SIGNS, ST, STONE, STOPS, STROKES, ST_TREES, TREES, WALKS, WEST, stNoLamp, stPaths, stSolids, stStrokes, stWalk };
