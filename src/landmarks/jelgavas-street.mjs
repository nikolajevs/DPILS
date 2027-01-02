import { ASPH, BRICK, FLAT, axis, street, table } from './street-plan.mjs';

/* ---- Jelgavas iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/jelgavas-data.mjs): the kerbs, the walks, the strips of grass with
   their gaps at the drives, the road without kerbs past the bus stop Naftas bāze with its shoulders of gravel, the bays of the stops, the lamps, the trees, the
   signs, the level crossing. Read off the orthophoto of LGIA (0.25 m a pixel), the trees beside it off the lidar, the signs and the lamps off the
   map features and the pictures of Mapillary of 2016–2024. Described in docs/city-places.md, "Jelgavas iela".
   Numbers only: no drawing and no imports from the city but street-plan.mjs.

   A place on the street is (s, d): s metres along its axis, the line of the map, from Jātnieku iela south-eastwards to Nometņu iela, d
   metres off it, + to the south-west (the odd houses), − to the north-east (the even ones). */
const J = axis([[-28.9, 101.5], [0.3, 126.2], [152.1, 269.2], [166, 282.8], [485.8, 582.9], [545, 639], [583.3, 675.2], [626.5, 715.7], [669.1, 756], [762.6, 843.4], [848.1, 925], [1168.5, 1226.9], [1192.1, 1248.6], [1305.7, 1355.6], [1314.4, 1362.9], [1323, 1371.3], [1485.8, 1483], [1525.9, 1509.4], [1740.5, 1648.4],
  [1837.1, 1710.2], [1849.9, 1718.1], [1904.9, 1749.3], [1970.4, 1781.5], [2020.7, 1803.5], [2049.6, 1817.5], [2175.4, 1870], [2274, 1911.5], [2329, 1935.3], [2370.4, 1951.9], [2390.4, 1960.6], [2402.5, 1965], [2453.3, 1977.7], [2472.9, 1982.1], [2505.8, 1988.4], [2547.1, 1994], [2598, 1997.2]]);
const LEFT = -1, RIGHT = 1;   // north-east and south-west

/* ---- the kerbs ---- [s, the left one, the right one]: a street of 10–11 m to Stiklu iela, where the buses stop in two bays (1796), and on to
   Kūdras iela; from the stop Naftas bāze (2215) a road of 7–8 m, wider at the stops of Nometņu iela (3130–3165) */
const EDGES = [[0, -7.6, 5.5], [9, -6.6, 5.4], [16, -6, 5.4], [24, -5.4, 5.4], [36, -5.2, 5.35], [100, -5.1, 5.3], [220, -5.1, 5.2], [350, -5.1, 5.2], [368, -5, 5.1], [400, -4.8, 5.1], [470, -4.5, 5.1], [500, -4.7, 5.1], [585, -4.9, 5.2], [610, -5, 5.3], [700, -5, 5.3], [724, -5.2, 5.2], [780, -5.5, 5.2], [800, -5.9, 5.2], [826, -5.9, 5.2],
  [856, -5.6, 5.2], [895, -5.4, 5.2], [905, -5.1, 5.2], [1000, -4.8, 5.3], [1040, -4.7, 5.4], [1110, -4.8, 5.2], [1190, -5, 5.1], [1206, -5.3, 4.9], [1300, -5.3, 5], [1400, -5.3, 4.9], [1640, -5.2, 5.1], [1660, -5.1, 5.3], [1700, -5.1, 5], [1740, -5, 5], [1784, -5.2, 5], [1795, -7, 6.9], [1808, -7, 6.9], [1819, -5.4, 5.2],
  [1835, -5.5, 5], [1852, -5.5, 5.2], [1940, -5.2, 5.1], [2040, -4.9, 4.9], [2082, -4.9, 4.5], [2140, -4.6, 4.6], [2160, -4, 4.7], [2215, -3.8, 4.7], [2240, -4.2, 3.3], [2340, -4.2, 3.2], [2370, -4.1, 3.1], [2440, -3.9, 3.3], [2540, -3.9, 3.8], [2600, -3.8, 4.2], [2622, -3.9, 4.6], [2660, -3.5, 3.3], [2700, -4.4, 3], [2740, -4.3, 2.9],
  [2840, -3.7, 2.8], [2940, -4.4, 2.8], [3040, -3.7, 2.9], [3100, -4.6, 3.6], [3130, -5, 4], [3146, -6, 6.4], [3165, -5.6, 6.4], [3176, -5.3, 4], [3200, -4.9, 3.2], [3240, -4.7, 3.4], [3252, -5.2, 4], [3275, -5.2, 5.6], [3290, -5, 5.8]];
const kerb = (side, s) => table(EDGES, s, side < 0 ? 1 : 2);
/* where no kerb stands and the gravel of a shoulder lies beside the asphalt: [side, from s, to s, how wide the shoulder is] */
const BARE = [[LEFT, 2160, 2224, 0.6], [LEFT, 2224, 2470, 0.8], [LEFT, 2470, 2560, 0.6], [LEFT, 2560, 2618, 2.4], [LEFT, 2618, 2675, 3], [LEFT, 2675, 2716, 0.6], [LEFT, 2716, 2840, 3.4], [LEFT, 2840, 3060, 1.4], [LEFT, 3060, 3139, 1], [LEFT, 3148, 3290, 0.8],
  [RIGHT, 2150, 2224, 0.6], [RIGHT, 2224, 2450, 1.1], [RIGHT, 2450, 2515, 2.6], [RIGHT, 2515, 2640, 0.9], [RIGHT, 2640, 3050, 0.9], [RIGHT, 3050, 3143, 1.6], [RIGHT, 3168, 3245, 1], [RIGHT, 3245, 3290, 3.4]];

/* ---- the walks ---- how far off the axis each ends: at the walls and the fences. grass: behind the kerb, from s, to s, how wide */
const wide = w => ([a, b, v = w]) => [a, b, v];
const GRASS_L = [[8.5, 36.3], [38.7, 44], [49, 60.5], [65, 80.5], [84.5, 103], [125, 133.5], [137, 155.5], [161, 172], [191, 200], [205, 209.5], [214, 225]].map(wide(2.3));
const GRASS_LA = [[250, 272.5], [277, 300], [311, 330], [334.5, 348.5]].map(wide(2.8)), GRASS_LB = [[372.5, 477], [491, 536], [540, 586.5]].map(wide(2.9)), GRASS_LC = [[609.7, 623, 2.8], [629, 702.5, 2.7]];
const GRASS_LD = [[727, 767, 2.3], [773, 820, 2]], GRASS_LE = [[862, 895], [904, 955]].map(wide(2)), GRASS_LF = [[977, 1008], [1012, 1070], [1091, 1115], [1119, 1185]].map(wide(2.4));
const GRASS_LG = [[1206.5, 1230, 2.2], [1251, 1272, 2.2], [1278, 1303, 2.2], [1335, 1365.5, 2.5], [1370, 1381, 2.5], [1385, 1387, 2.5], [1393, 1424.5, 2.5], [1430, 1453, 2.5], [1457.5, 1521.5, 2.5], [1531, 1547.5, 2.5], [1553, 1571, 2.5], [1574.5, 1592, 2.5], [1596, 1630, 2.5]];
const GRASS_R = [[39.5, 103], [126, 140], [145, 178], [193, 212], [216.5, 225]].map(wide(2.1)), GRASS_RA = [[251.5, 260], [271, 280], [293, 331], [334, 348.5]].map(wide(2.2)), GRASS_RB = [[371, 471], [494, 507], [511, 586.5]].map(wide(2.2)), GRASS_RC = [[612, 702.5]].map(wide(2.2));
const GRASS_RD = [[750, 765], [785, 819]].map(wide(2)), GRASS_RE = [[862, 876], [884, 887], [904, 906], [934.5, 942], [948, 955]].map(wide(1.9)), GRASS_RF = [[966, 1074], [1080.5, 1084.5], [1093, 1109.5], [1116, 1148.5], [1151.5, 1167.5]].map(wide(2.1));
const GRASS_RG = [[1204, 1212.5, 1.3], [1236.5, 1238, 1], [1247, 1249, 1], [1254, 1265, 1.4], [1278, 1281, 1.4], [1306.5, 1316, 1.6], [1324, 1333.5], [1342.5, 1346.5], [1370, 1380], [1388, 1397.5], [1433, 1480.5, 1.9], [1488.5, 1551, 1.9], [1559, 1636, 1.9]].map(wide(2));
const way = (side, from, to, a, b, a1 = a, b1 = b, look = ASPH) => ({ side, look, from, to, begin: [[from, a], [to, a1]], edge: [[from, b], [to, b1]] });   // a walk off the kerb, grass between
const WALKS = [
  { side: LEFT, look: ASPH, from: 5, to: 108.5, edge: [[5, 10.6], [60, 10.5], [108.5, 10.3]], grass: GRASS_L }, { side: LEFT, look: ASPH, from: 121, to: 226, edge: [[121, 10.2], [200, 10.2], [212, 10.6], [226, 10.9]], grass: GRASS_L },
  { side: LEFT, look: ASPH, from: 246.5, to: 353.5, edge: [[246.5, 10.5], [300, 10.6], [353.5, 10.7]], grass: GRASS_LA }, { side: LEFT, look: ASPH, from: 367, to: 591, edge: [[367, 10.5], [591, 10.6]], grass: GRASS_LB },
  { side: LEFT, look: ASPH, from: 606, to: 708.5, edge: [[606, 9.9], [650, 9.9], [708.5, 10.3]], grass: GRASS_LC }, { side: LEFT, look: ASPH, from: 720, to: 829.5, edge: [[720, 10.5], [820, 10.6], [829.5, 11]], grass: GRASS_LD },
  { side: LEFT, look: ASPH, from: 858, to: 960, edge: [[858, 10.5], [960, 10.5]], grass: GRASS_LE }, { side: LEFT, look: ASPH, from: 970.5, to: 1076, edge: [[970.5, 10], [1040, 9.7], [1076, 9.7]], grass: GRASS_LF }, { side: LEFT, look: ASPH, from: 1090.5, to: 1186.5, edge: [[1090.5, 9.6], [1186.5, 9.6]], grass: GRASS_LF },
  { side: LEFT, look: ASPH, from: 1204, to: 1311, edge: [[1204, 9.5], [1311, 9.5]], grass: GRASS_LG }, { side: LEFT, look: ASPH, from: 1329.5, to: 1640, edge: [[1329.5, 9.6], [1400, 9.8], [1640, 9.7]], grass: GRASS_LG },
  { side: RIGHT, look: ASPH, from: 37, to: 109.5, edge: [[37, 10.2], [109.5, 10.4]], grass: GRASS_R }, { side: RIGHT, look: ASPH, from: 120.5, to: 228.5, edge: [[120.5, 10.4], [228.5, 10.5]], grass: GRASS_R }, { side: RIGHT, look: ASPH, from: 245, to: 354, edge: [[245, 10.3], [354, 10.3]], grass: GRASS_RA },
  { side: RIGHT, look: ASPH, from: 365.5, to: 475.5, edge: [[365.5, 10.5], [475.5, 10.5]], grass: GRASS_RB }, { side: RIGHT, look: ASPH, from: 487, to: 594, edge: [[487, 10.5], [594, 10.5]], grass: GRASS_RB }, { side: RIGHT, look: ASPH, from: 603, to: 709, edge: [[603, 10.3], [709, 10.5]], grass: GRASS_RC },
  { side: RIGHT, look: ASPH, from: 718.5, to: 829.5, edge: [[718.5, 10.5], [829.5, 10.5]], grass: GRASS_RD }, { side: RIGHT, look: ASPH, from: 858, to: 958, edge: [[858, 10.2], [958, 10.3]], grass: GRASS_RE }, { side: RIGHT, look: ASPH, from: 964.5, to: 1085, edge: [[964.5, 10.3], [1085, 10.3]], grass: GRASS_RF },
  { side: RIGHT, look: ASPH, from: 1092, to: 1190, edge: [[1092, 10.3], [1190, 9.9]], grass: GRASS_RF }, { side: RIGHT, look: BRICK, from: 1202, to: 1257, edge: [[1202, 8.9], [1257, 8.9]], grass: GRASS_RG }, { side: RIGHT, look: ASPH, from: 1257, to: 1316.5, edge: [[1257, 9.4], [1316.5, 9.5]], grass: GRASS_RG },
  { side: RIGHT, look: ASPH, from: 1323.5, to: 1638, edge: [[1323.5, 9.6], [1420, 9.5], [1440, 9], [1638, 9]], grass: GRASS_RG },
  // past the railway: the walk on the right to Stiklu iela, on the left along the works to Rasas iela
  way(RIGHT, 1690.5, 1716, 7.6, 9.8), { side: RIGHT, look: ASPH, from: 1723.5, to: 1832, edge: [[1723.5, 9.8], [1745, 10], [1832, 10.1]], grass: [[1725, 1784, 2.3], [1784, 1788, 1.4]] }, { side: LEFT, look: ASPH, from: 1768.5, to: 1831, edge: [[1768.5, 9.4], [1825, 9.5], [1831, 11]], grass: [[1769, 1784, 2.1], [1784, 1789, 1]] }, way(LEFT, 1693, 1768.5, 7.4, 8.9, 7.6, 9.3),
  way(LEFT, 1852, 1983.5, 8.3, 9.8, 7.7, 9.3), { side: LEFT, look: ASPH, from: 2003.5, to: 2082, edge: [[2003.5, 9.3], [2082, 9.7]], grass: [[2004.5, 2081, 2.5]] }, { side: LEFT, look: ASPH, from: 2082, to: 2143, edge: [[2082, 9.8], [2143, 9.8]] }, way(LEFT, 2143, 2160.5, 6.9, 8.6),
  way(RIGHT, 2082, 2098.6, 7.7, 11.6), { side: RIGHT, look: ASPH, from: 2098.6, to: 2101.4, edge: [[2098.6, 11.6], [2101.4, 11.6]] }, way(RIGHT, 2101.4, 2152, 7.7, 11.8),
  way(LEFT, 2220, 2348, 8, 9.7), way(LEFT, 2370.5, 2464, 8.1, 9.6, 6.9, 8.4),
];
const JE = street(J, { edges: EDGES, walks: WALKS, bare: BARE });
JE.exact = true;   // its kerbs lie off the line of the map: what stands beside the street goes by them

/* The lamps stand on the right, their arms over the carriageway: [s, d, which way the arm reaches: 1 to +d] */
const LAMPS_S = [28.5, 54.3, 78.6, 103.5, 133.1, 163.5, 194.3, 221.5, 253.8, 275.5, 299, 313, 340.7, 372, 402.5, 433.8, 464.3, 494.4, 521.5, 553.8, 582, 613, 641, 670.6, 699.5, 728.5, 759.5, 789.9, 816.7, 863.8, 895.9, 922.1, 951.8, 981, 1009.8, 1041.1, 1070.9, 1101.5, 1131.9, 1161.1, 1184.5, 1211, 1248.2, 1280.3, 1305.5, 1345.2, 1374.5, 1406.2, 1438.4, 1467.6, 1498.2, 1528.5,
  1561.5, 1594.9, 1630.2, 1658.5, 1699.5, 1726.5, 1763.7, 1790, 1831.4, 1865.9, 1894.2, 1935.4, 1969.9, 2002.1, 2036, 2074.7, 2116.1, 2154.9, 2231.8, 2266.8, 2301.7, 2335.5, 2371.1, 2420.4, 2450, 2480.1, 2513.9, 2550.5, 2586, 2616, 2654.6, 2688.3, 2722.9, 2756, 2794.5, 2835, 2860.8, 2891, 2924.5, 2961, 2995, 3035.5, 3068.5, 3106, 3138, 3173.5, 3209.5, 3247];
// those that stand back from the kerb: behind the walk, on the shoulder, beside the bays
const BACK = { 28.5: 1.2, 1658.5: 4.2, 1726.5: 5.6, 1763.7: 1.4, 1790: 3.8, 3068.5: 3.4, 3106: 4.6 };
const LAMPS = [...LAMPS_S.map(s => [s, kerb(RIGHT, s) + (BACK[s] || (s > 2150 ? 1.7 : 0.62)), -1]), [1206.2, -6.2, 1], [1313, -9.2, 1], [2087.8, -7.6, 1], [2126.3, -7.6, 1], [1833.8, -10.6, 1], [2710.8, -9.2, 1]];
JE.lamps = () => LAMPS.map(([s, d, g]) => { const [x, z] = J.at(s, d), m = J.mid(s); return [x, z, -m[3] * g, m[2] * g, true]; });

/* The mapped footways beside the street lie where the walks of the plan do: what of such a line runs along a walk is not laid, the rest of it stays. l (pts: flat
   x, z pairs) takes its new place here; false: nothing of it is left */
const near = (x, z) => x > -60 && x < 2640 && z > 60 && z < 2040;
const walked = (s, d) => Math.abs(d) < 11.95 && Math.abs(d) > 5.5 && (s > 2159 && s < 2221 && d < 0 || s > 1983 && s < 2004 && d < 0 || WALKS.some(w => w.side * d > 0 && s > w.from - 1.6 && s < w.to + 1.6));
function jeWalk(l) {
  const p = l.pts, n = p.length; if (l.cls !== 6) return true; let any = false; for (let i = 0; i < n && !any; i += 2) any = near(p[i], p[i + 1]); if (!any) return true;
  const Q = []; for (let i = 0; i + 2 < n; i += 2) { const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), a = J.along(p[i], p[i + 1]), b = J.along(p[i + 2], p[i + 3]), k = Math.abs(a[1]) < 14 || Math.abs(b[1]) < 14 ? Math.max(1, Math.ceil(L / 2)) : 1, on = Math.abs(b[0] - a[0]) > 1.5 * Math.abs(b[1] - a[1]);
    for (let j = 0; j < k; j++) { const at = t => [p[i] + (p[i + 2] - p[i]) * t, p[i + 1] + (p[i + 3] - p[i + 1]) * t], u = at(j / k), v = at((j + 1) / k), m = at((j + 0.5) / k); Q.push([u, v, on && walked(...J.along(...m)), L / k, j === 0]); } }
  if (!Q.some(q => q[2])) return true;
  const runs = []; for (const q of Q) { if (q[2]) { runs.push(null); continue; } const r = runs[runs.length - 1]; if (r) { r.L += q[3]; if (q[4]) r.P.push(q[0]); r.end = q[1]; } else runs.push({ P: [q[0]], end: q[1], L: q[3] }); }
  const best = runs.filter(Boolean).sort((a, b) => b.L - a.L)[0]; if (!best || best.L < 3.5) return false;
  l.pts = [...best.P, best.end].flat(); return true;
}
/* What is paved besides, level with the ground, the carriageways over it: [the points (s, d), half the width, the pattern, the colour]: the mouth of Jātnieku iela, the court of
   the shop of Jauda, the yards before Dinaz and the office of the oil depot, the turning place of the buses across from them, the yards of the works past Rasas iela */
const ASPHALT = '#54544f', CONCRETE = '#807c73';
const PATHS = [[[[11, 8.2], [20.6, 8.2]], 3.1, FLAT, ASPHALT], [[[1983.6, -12], [2003.6, -12]], 4.3, BRICK, '#b0958a'], [[[1985.2, -5], [1985.2, -8]], 1.8, FLAT, ASPHALT], [[[2001.6, -5], [2001.6, -8]], 1.9, FLAT, ASPHALT],
  [[[1644, -7.7], [1687.5, -7.7]], 1.2, FLAT, '#77756f'], [[[2161.5, -9.8], [2218.5, -9.8]], 6.2, FLAT, CONCRETE], [[[2155, 14.3], [2213, 14.3]], 9.9, FLAT, CONCRETE], [[[2044, 8.6], [2062, 8.6]], 4, FLAT, ASPHALT], [[[2348.5, -10.5], [2367.5, -10.5]], 6.6, FLAT, ASPHALT],
  [[[2490.5, -10.6], [2558, -10.6]], 6.9, FLAT, ASPHALT], [[[2582, -6.3], [2595, -6.3]], 1.5, FLAT, CONCRETE], [[[2595.5, -10.4], [2618, -10.4]], 6.8, FLAT, ASPHALT], [[[3140.5, -6.4], [3149, -6.4]], 1.6, FLAT, ASPHALT]];
const jePaths = () => PATHS.map(([pts, hw, lay, col]) => ({ cls: 6, pts: J.way(pts).flatMap(([s, d]) => J.at(s, d)), hw, lay, col }));

// the crossings, painted ones and those without paint, as the orthophoto shows them
const CROSSINGS = [37.7, 227, 246.6, 369, 588.5, 607.5, 704.6, 724.3, 824.6, 859.1, 956.5, 1202.6, 1831.4, 2100, 2621, 3143.5].map(s => [...J.at(s, 0), true]).concat([105.9, 123.9, 350.3, 1310.8, 2933, 3091.4].map(s => [...J.at(s, 0), false])).concat([[115.4, 9.4], [360.5, -9.6], [713.8, 11], [962, 8.9], [1317, -8.7], [1843, -12.2], [598.5, 9.3], [598.5, -10], [714, -10.3]].map(([s, d]) => [...J.at(s, d), true]), [[481, 9.2], [964.5, -9], [1196, 8.7], [1196, -8.5]].map(([s, d]) => [...J.at(s, d), false]));
/* The markings, [the points (s, d), half the width, [dash, gap]] */
const DASH = [2, 4], BROKEN = [4, 2], YIELD = [0.5, 0.35];
const line = (a, b, d, dash, e = d, hw = 0.06) => [[[a, d], [b, e]], hw, dash];
const STROKES = [line(12, 35.5, 0, 0, 0.1), line(40, 97, 0.1, DASH), line(97, 110, 0), line(125, 135, 0), line(135, 174, 0, DASH), line(174, 223.4, 0, 0, -1.9), line(178, 223.4, 0.6, 0, 1.7), [[[223.6, -2], [223.6, 0.3]], 0.2], [[[249.6, -0.3], [249.6, 1.7]], 0.2], line(249.8, 282, 1.7, 0, 0.1), line(249.8, 275, -1.5), line(282, 334, 0, BROKEN), line(334, 355, 0),
  line(371.5, 408, 0), line(408, 440, 0, DASH), line(440, 474.5, 0), line(488, 587, 0, DASH), line(610, 625, 0), line(625, 690, 0, DASH), line(690, 702.5, 0), line(727, 741, 0), line(741, 772, 0, BROKEN), line(772, 821.2, 0, 0, -1.6), line(786, 821.2, 0.3, 0, 1.6), [[[821.4, -1.7], [821.4, 0]], 0.2], [[[862.3, -5.3], [862.3, 1.5]], 0.2], line(863, 900, 1.5, 0, 0.2),
  line(900, 954, 0, DASH), line(959, 962, 0), line(968, 1076, 0), line(1092, 1120, 0), line(1120, 1180, 0, DASH), line(1180, 1200, 0), line(1206, 1236, 0), line(1236, 1300, 0, DASH), line(1300, 1310, 0), line(1331, 1345, 0), line(1345, 1590, 0, DASH), line(1590, 1640, 0), line(1648, 1664, 0), line(1690, 1829, 0), [[[1638.5, 0.2], [1638.5, 5]], 0.2], [[[1693.6, -5], [1693.6, -0.2]], 0.2],
  line(1852, 1897, 0), line(1897, 2008, 0, BROKEN), line(2008, 2042, 0), line(2062, 2098, 0), line(2102.5, 2122, 0), line(2122, 2172, 0, BROKEN), line(2172, 2265, -0.1, [1.5, 2.5], -0.4), line(2265, 2314, -0.4, BROKEN), line(2314, 2346, -0.4), line(2366, 2468, -0.4, DASH), line(2488, 2600, -0.1, DASH), line(2600, 2618.5, 0), line(2623.5, 2650, 0.1), line(2650, 2836, 0.1, DASH, -0.9), line(2860, 3050, -0.8, DASH, -0.5),
  line(3078, 3125, -0.4, DASH), line(3125, 3141, 0), line(3146, 3180, 0), line(3180, 3240, -0.3, DASH), line(3240, 3284, -0.2),
  // the stops of the buses at their bays, where one gives way
  line(1784, 1818, -5.1, [1, 1]), line(1784, 1818, 5, [1, 1]), line(3144, 3170, 3.6, [1, 1]),
  ...[[110.5, 115.5, 5.5], [114, 119.5, -5.3], [355, 360, 5.4], [360.5, 366, -5.2], [475.5, 480.5, 5.3], [595, 599.5, 5.4], [598.5, 604, -5.2], [710, 714.5, 5.4], [713.5, 718.5, -5.4], [965, 970, -5.4], [1191, 1196, 5.3], [1194.5, 1201, -5.3], [1320, 1328, -5.5], [1842, 1849, -5.7]].map(([a, b, d]) => line(a, b, d, YIELD, d, 0.16))];
const jeStrokes = () => STROKES.map(([pts, hw, dash]) => ({ p: J.way(pts).flatMap(([s, d]) => J.at(s, d)), hw, dash: dash || undefined }));

/* The trees: [s, d, the radius of the crown, height], those the lidar saw and the city's list of trees does not have: most of them stood in the
   grass beside the kerb or over the carriageway with their crowns */
const TREES = [[79.2, 11.6, 3.7, 17.1], [89.8, 11.6, 3.2, 17.8], [104.2, 12.2, 2.2, 5.2], [118.8, -11.8, 3.7, 11.6], [120.2, -16.8, 4.8, 12.8], [386.2, -11.8, 4.2, 16], [397.2, -13.8, 4.8, 15.5], [408.8, -12.8, 4.8, 18], [408.8, -6.5, 4.2, 14.1], 
  [416.2, -15.8, 4.8, 17], [419.8, -12.8, 4.2, 17.5], [432.8, -12.2, 1.7, 15.8], [433.2, 12.2, 3.7, 10.4], [437.2, -13.8, 2.7, 18.1], [442.2, -6.5, 4.7, 17], [444.2, -11.8, 4.8, 19.6], [449.8, -13.8, 4.8, 18.9], [454.2, -11.8, 4.7, 18.9], 
  [463.8, -12.2, 4.8, 18.4], [471.8, -12.2, 4.2, 16.3], [490.2, -12.8, 1.7, 12.1], [496.8, -12.8, 2.7, 16.2], [498.2, -6.5, 4.2, 11.9], [501.8, -13.2, 2.2, 15.1], [511.2, -11.8, 3.2, 16.6], [516.2, -13.2, 3.2, 16.7], [530.2, -12.8, 2.7, 14.6], 
  [533.8, -6.5, 2.7, 8], [570.8, -6.5, 3.2, 15.7], [586.8, -6.5, 2.7, 11.9], [619.8, 6.4, 4.2, 16.3], [666.2, -11.8, 3.7, 13.7], [686.8, -11.8, 3.2, 15.1], [753.2, -6.5, 1.7, 5], [879.8, -6.5, 3.7, 10.4], [923.2, -11.8, 4.7, 10.6], 
  [927.8, -12.8, 4.2, 11.3], [977.2, -12.8, 2.2, 6.5], [982.8, -11.8, 1.7, 4.2], [993.2, -6.5, 2.7, 10.3], [1017.8, 13.2, 4.8, 14.7], [1021.2, 15.8, 4.7, 14.3], [1033.8, 6.4, 4.2, 10.9], [1052.2, -6.5, 4.2, 19.5], [1064.2, 6.4, 2.7, 14.7], 
  [1079.2, -14.2, 4.7, 12.8], [1101.8, -6.5, 2.2, 6.2], [1111.2, -6.5, 2.7, 7], [1128.8, 6.4, 2.2, 8.2], [1132.8, -6.5, 3.7, 12.5], [1143.8, -6.5, 3.7, 10], [1159.8, -6.5, 3.7, 12], [1169.8, -6.5, 4.8, 17.9], [1182.2, -6.5, 4.2, 11.8], 
  [1263.8, -6.5, 3.2, 12.3], [1269.8, -6.5, 2.2, 9.8], [1396.2, 12.2, 1.7, 5.1], [1411.2, 13.2, 4.8, 23.8], [1418.8, 12.2, 4.8, 26.6], [1421.8, 15.8, 4.8, 26.6], [1434.8, 11.8, 3.7, 13], [1441.8, -6.5, 2.2, 10.4], [1526.2, 6.4, 3.2, 12], 
  [1529.2, 15.8, 4.8, 13.6], [1532.2, 11.8, 4.8, 15], [1537.2, 13.2, 4.8, 15.5], [1542.8, 11.6, 4.8, 13.3], [1564.8, -6.5, 2.2, 4.3], [1569.8, -6.5, 1.7, 4.2], [1600.2, -6.5, 1.7, 5.1], [1625.2, -6.5, 3.7, 15.8], [1720.8, -11.8, 4.8, 22], 
  [1732.8, -13.2, 4.8, 13], [1744.8, -11.8, 4.7, 15.9], [1753.8, -11.8, 4.8, 22.8], [1756.8, 16.8, 2.2, 7.2], [1760.8, 13.8, 4.8, 9.6], [1762.8, -11.8, 4.8, 23], [1765.2, -15.8, 4.7, 20.7], [1767.8, 6.4, 3.7, 13.5], [1773.2, -11.8, 3.7, 16.7], 
  [1774.2, 11.8, 3.7, 9.2], [1775.2, 6.4, 3.7, 13.5], [1781.2, 6.4, 2.7, 10.6], [1782.2, 11.6, 4.2, 12.6], [1786.2, 6.4, 2.2, 13.4], [1836.8, 17.2, 2.2, 7.3], [1859.2, 6.8, 4.8, 17.2], [1866.8, 9.2, 4.8, 16.6], [1880.8, 12.8, 4.8, 15.8], 
  [1884.8, 6.2, 2.7, 13], [1901.2, -13.2, 1.7, 7.7], [1904.2, 6.2, 2.2, 11.2], [1907.2, -13.2, 1.7, 8], [1909.8, 13.2, 4.8, 14], [1910.2, 6.2, 4.8, 14.4], [1917.2, -14.2, 4.8, 12.1], [1918.2, 6.2, 3.2, 12.5], [1918.2, 14.8, 4.8, 15.1], 
  [1924.8, 11.8, 3.7, 13.7], [1927.2, -6.2, 2.2, 10.2], [1932.8, 14.8, 4.8, 14.2], [1933.8, -5.9, 3.7, 13.5], [1940.8, -13.8, 2.2, 7.5], [1950.2, -6.8, 2.7, 15.6], [1957.2, -6.2, 3.2, 10.2], [1963.8, 7.2, 4.2, 16.2], [1971.8, -6.2, 1.7, 10.4], 
  [1977.2, 6.2, 4.8, 19.8], [1979.8, -7.2, 2.7, 8.7], [2001.8, 6.2, 3.2, 17.2], [2027.2, 13.8, 3.2, 20.5], [2027.8, 6.8, 2.7, 17.6], [2034.2, 11.8, 4.8, 18.1], [2038.2, 13.2, 4.2, 18.6], [2044.2, -10.9, 4.7, 12.5], [2053.8, -12.2, 4.8, 14.5], 
  [2058.8, -16.8, 4.8, 12.3], [2064.8, -6.8, 4.8, 10.6], [2069.2, -12.8, 4.8, 12.6], [2070.2, 6.8, 3.2, 11.5], [2070.8, 14.2, 4.8, 14.1], [2078.2, 6.2, 3.7, 9.9], [2078.8, 14.2, 4.8, 12.6], [2087.2, 16.2, 4.8, 12.1], [2087.8, -6.2, 2.2, 8.2], 
  [2094.8, -7.2, 4.2, 13.9], [2101.8, -6.8, 2.2, 8.8], [2102.8, 16.8, 4.8, 10.9], [2107.2, 14.8, 4.8, 11.4], [2112.2, 17.2, 4.8, 11.9], [2123.8, 15.2, 4.2, 9.8], [2125.2, -11.2, 3.2, 13.8], [2130.2, -6.8, 3.7, 13.1], [2130.8, 16.2, 3.7, 8], 
  [2140.8, -6.8, 4.8, 12.4], [2143.8, 15.8, 4.8, 14.4], [2146.8, -5.9, 4.8, 11.4], [2149.2, 6.2, 1.7, 7.4], [2152.2, -5.9, 4.8, 12.7], [2156.8, -5.9, 4.7, 12.4], [2232.2, 14.8, 2.2, 11.8], [2240.8, -5.9, 2.2, 5.4], [2241.2, 14.8, 4.8, 13.8], 
  [2248.8, -6.2, 2.7, 12.4], [2250.2, 13.8, 4.2, 13.8], [2256.8, -5.9, 1.7, 5.5], [2262.2, 13.8, 3.7, 14.8], [2270.8, 14.2, 4.8, 13.3], [2278.2, -5.9, 3.2, 10.6], [2285.2, -7.2, 2.7, 12.1], [2285.2, 13.2, 4.8, 14], [2289.2, 15.2, 4.7, 13.5], 
  [2293.2, -6.6, 3.2, 10.2], [2298.2, 6.2, 3.2, 12.4], [2299.8, 13.8, 4.8, 9.8], [2303.2, -5.9, 3.2, 10.7], [2306.2, 14.2, 4.8, 11.2], [2312.8, -6.2, 3.2, 12.9], [2313.8, 13.8, 4.8, 11.4], [2319.8, -6.2, 3.7, 14.1], [2321.8, 15.8, 4.8, 12.1], 
  [2327.2, 10.2, 4.8, 11.7], [2330.8, 15.2, 4.8, 12.2], [2339.2, 17.2, 3.2, 8.6], [2344.2, -11.8, 4.8, 15.5], [2351.8, 16.2, 2.7, 9.2], [2358.2, 10.8, 4.7, 17.6], [2362.2, 6.8, 4.8, 18.1], [2374.8, -6.2, 4.2, 13.7], [2481.2, -6.6, 2.7, 15.3], 
  [2483.8, -14.8, 4.8, 20.8], [2487.8, -5.9, 4.8, 16.8], [2490.8, -15.2, 4.8, 21.8], [2512.8, 15.8, 2.7, 11.7], [2540.8, 7.8, 3.2, 12.3], [2550.2, 13.2, 1.7, 4.6], [2580.8, 8.8, 4.8, 21.8], [2583.2, 12.8, 3.7, 21.7], [2590.2, 6.8, 4.8, 20.3], 
  [2893.2, -11.2, 3.2, 6.4], [2908.8, 16.2, 4.2, 10.1], [2916.8, 7.8, 2.2, 9.2], [2949.2, 14.2, 4.7, 17.7], [2958.8, 7.2, 1.7, 6.1], [3171.2, 16.2, 3.7, 8.8], [3178.2, 12.2, 1.7, 10.1], [3186.2, 9.2, 3.2, 18.3], [3239.8, 14.8, 4.7, 13.3], 
  [3277.8, 14.8, 1.7, 4.7]];
const JE_TREES = TREES.map(([s, d, r, h]) => [...J.at(s, d), 1, r, h]);

/* The small things, where the photographs and the map features of Mapillary show them (src/landmarks/street-things.js). The signs:
   [s, d, what from the top down, the side of the world their faces look to, degrees from the north] */
const SIGNS = [[35.3, 6.2, 'walk', 315], [40, -6.3, 'walk', 131], [24, -10.8, 'yield', 197], [109.5, 7.4, 'nostop', 312], [120.6, 12.2, 'yield', 225], [224.4, 6.2, 'yield', 318], [225, -10.5, 'main', 55], [244.6, 11.6, 'main', 231], [249.5, -8.6, 'yield', 145], [261, 6.2, 'nostop', 312], [280, -6.2, 'main', 135], [348.5, 6.1, 'main', 315], [366, 6.2, 'walk', 315], [371.8, -6, 'walk', 135],
  [491, -6, 'main', 135], [583, 6.2, 'kids', 315], [586.5, 6.1, ['main', 'walk'], 315], [591, -6.1, 'walk', 135], [604, 11.4, 'yield', 224], [605.2, 6.2, 'walk', 315], [610.2, -6.2, ['main', 'walk'], 135], [618, -6.1, 'kids', 135], [684, 6.3, 'nostop', 315], [688, -6.1, 'nostop', 135], [700.5, 6.3, ['main', 'walk'], 315], [707, -6.3, 'walk', 135], [718.5, 11.4, 'yield', 230], [721.8, 6.2, 'walk', 315], [726.6, -6.4, ['main', 'walk'], 135],
  [725, 11.2, 'path', 95], [804.5, 6.1, 'lanes', 315], [820, -7.2, 'main', 155], [822, 6.4, ['yield', 'lanes'], 315], [842, 13, 'nostop', 252], [861, -7, ['yield', 'lanes'], 135], [865.5, 6.3, ['main', 'nostop'], 318], [893, -7.8, 'yield', 104], [916, -6.6, 'bus', 128], [951, -6.1, 'nostop', 135], [954, 6.2, ['main', 'walk'], 318], [959.2, -6.2, 'walk', 135], [959, -12.4, 'yield', 38], [964.2, 11.6, 'yield', 230], [980.6, -6, 'main', 135],
  [1090, -11.4, 'yield', 30], [1190.6, -11.6, 'yield', 29], [1201.6, 10.4, 'yield', 216], [1199.6, 6.2, 'walk', 318], [1206.4, -6.4, 'walk', 135], [1209.6, 6.2, ['kids', 'thirty'], 318], [1300.4, -6.4, ['kids', 'thirty'], 137], [1307.5, 6, 'walk', 318], [1331, -10.6, 'yield', 40], [1595.5, 6, ['rail', 'thirty'], 325], [1653.4, -7.6, 'rail', 128], [1660.6, 7.4, ['rail', 'thirty'], 320], [1711.5, 6, 'thirty', 325], [1719, -6.4, 'rail', 140], [1738, -6.6, ['rail', 'thirty'], 148],
  [1655, 15.4, 'yield', 233], [1797, -8, 'bus', 139], [1809, 7.9, 'bus', 322], [1829, 6.2, ['main', 'walk'], 325], [1834, -7, 'walk', 145], [1836.4, -13.4, 'stop', 36], [1837, 13.1, 'thirty', 32], [1855, 6.3, 'nostop', 325], [1859.5, -6.6, ['main', 'lanes'], 118], [1956, 6.2, 'nostop', 330], [2033, -6, 'nostop', 118], [2097.6, 5.7, 'walk', 330], [2103, -6, 'walk', 118],
  [2336, 5.3, 'main', 323], [2376.6, -5.6, 'main', 117], [2347.5, -10.4, 'path', 68], [2477, 8.5, 'yield', 219], [2618.4, 6, 'walk', 295], [2624, -5.7, 'walk', 117], [2674, -11.1, 'yield', 20], [2839.4, -8, 'yield', 20], [2869, -6, 'main', 119], [3141, 7.2, 'walk', 282], [3152, -8.4, 'walk', 108], [3204, 9.8, 'yield', 200], [3234, -10.2, 'yield', 30], [3255, -9.4, 'no', 274]];
const BINS = [[62.4, -9.9], [313.5, -10.2], [474.5, 10], [520.1, 11.2], [602.8, -11.4], [683.2, 11], [721.4, 10.2], [757.2, -9.9], [803.7, -10.1], [821, 10.2], [881.5, 9.9], [892.6, 9.7], [1118.1, 10.9], [1151.8, 9.9], [1244.2, 8.5], [1249, -9.2], [1279.6, 9.2], [1365.5, -9.3], [1792.1, -9], [2216, -9]];
// the cabinets of the cables and of the gas by the fences: [s, d, half the width, the height]
const CABINETS = [[127.8, 10.2, 0.35, 1.2], [132.8, -10.2, 0.35, 1.2], [154.5, -10.1, 0.35, 1.1], [161.8, 10.3, 0.35, 1.2], [177.4, -10.1, 0.35, 1.1], [209.1, 10.3, 0.35, 1.1], [214.6, -10.4, 0.35, 1.2], [291, -10.4, 0.35, 1.1], [307.4, 10.1, 0.35, 1.1], [312.2, -10.4, 0.35, 1.1], [375, 11, 0.45, 1.4], [380, 11, 0.45, 1.4], [463, 11, 0.45, 1.3], [627.8, -9.7, 0.35, 1.2],
  [701.1, 11, 0.45, 1.5], [822.3, 11.3, 0.4, 1.3], [838.6, 12.6, 0.5, 1.5], [868, 9.9, 0.45, 1.4], [953.6, 10, 0.35, 1.2], [1008.5, -9.5, 0.35, 1.2], [1013.5, -9.5, 0.35, 1.1], [1077.6, 10.1, 0.35, 1.2], [1094.6, 10.1, 0.35, 1.2], [1125, 10.1, 0.45, 1.3], [1153.4, -9.4, 0.35, 1.2], [1165, 9.7, 0.35, 1.2], [1278.7, 9.3, 0.35, 1.2], [1301.7, -9.3, 0.35, 1.1], [1325.8, 10.2, 0.4, 1.3], [1351.1, -9.4, 0.35, 1.1], [1373.3, -9.5, 0.35, 1.2],
  [1395, -9.6, 0.35, 1.1], [1409.1, -9.6, 0.35, 1.2], [1453.8, -9.6, 0.35, 1.2], [1502, 8.8, 0.4, 1.3], [1504.5, 8.8, 0.4, 1.3], [1521.5, -9.6, 0.35, 1.1], [1534, -9.6, 0.35, 1.2], [1556.5, 8.9, 0.4, 1.3], [1569, -9.5, 0.35, 1.2], [1592.6, -9.5, 0.35, 1.1], [1615, -9.5, 0.35, 1.2], [1637.1, 9.9, 0.45, 1.5], [1622, 8.8, 0.35, 1.2], [1676, -8.4, 0.55, 1.7], [1802.2, 9.8, 0.4, 1.3], [1830.2, -12.6, 0.45, 1.4], [1831.8, 9.4, 0.4, 1.3], [2345.4, -10.6, 0.5, 1.5]];
const BENCHES = [[427.5, 11.2, -1], [442.1, 11.2, -1], [458.1, 11.2, -1], [524, 11.2, -1], [541, 11.2, -1], [556.8, 11.2, -1], [575.7, 11.2, -1], [647.9, 11.3, -1], [778.6, -13.8, 1]];   // [s, d, which way one looks from it: 1 to +d]
const CONTAINERS = [[366.5, 11.8, '#2f6b3f'], [368.2, 11.8, '#2f6b3f'], [1643.5, -11.6, '#2f6b3f']];   // [s, d, the colour]
const FLAGS = [[2007.5, -10.8, '#2f6fc0'], [2009.5, -10.8, '#e9e9e6'], [2011.5, -10.8, '#2f6fc0']];   // beside the shop of Jauda: [s, d, the colour of the flag]
/* The advertising boards: [s, d, how wide, the height of its middle, the colour, which way it looks: 1 to those who come from Jātnieku iela] */
const BOARDS = [[743, 11.2, 2.4, 2.4, '#8f3a3a', 1], [1704.5, 11.6, 6, 4.4, '#d8d5cc', 1], [1829, -11.2, 2, 2.2, '#e7e5de', 1], [2343, -10.8, 2.4, 2.2, '#3f6f9e', -1]];

/* The stops: the stop of the feed (x, z), its shelters of the city's make (at) or its sign alone (pole); three shelters of their own make are drawn by src/landmarks/jelgavas.js */
const STOPS = [{ stop: [626.5, 727.1], at: [J.at(889.5, 9)] }, { stop: [665, 749.4], pole: J.at(916, -6.9) }, { stop: [909.5, 977.5], at: [J.at(1238.3, -8.6)] }, { stop: [875.2, 962.7], at: [J.at(1275.8, 8.4)] }, { stop: [1311.2, 1350.3], pole: J.at(1799, -8.1) }, { stop: [1289.4, 1350.3], pole: J.at(1806, 8) },
  { stop: [1592.2, 1565.5], pole: J.at(2238.6, 5.2) }, { stop: [1698.3, 1611.9], pole: J.at(2205.4, -8.2) }, { stop: [1883.6, 1745.4], pole: J.at(2530, 6) }, { stop: [2018.8, 1797.4], pole: J.at(2580.6, -7.4) }, { stop: [2469.4, 1969.9], pole: J.at(3127.5, -8.2) }, { stop: [2458, 1990.3], pole: J.at(3166.4, 7.6) }];
/* SHELTERS: a roof of corrugated sheet on posts of steel (frame), a wall of plaster under a pitched roof (house), a round one of glass and white steel (round): [the kind, s, d of the middle, half its length, half its depth] */
const SHELTERS = [['frame', 2209, -10, 2.7, 1.3], ['house', 2588.4, -9.3, 3.3, 1.5], ['round', 3132.5, -11.6, 1.9, 1.9]];

/* The level crossing: on either side of the tracks a striped arm raised on its yellow post, two red lamps on a board and the cross of St Andrew, [s, d, which way the lamps look: −1 to those who come from Jātnieku iela]; the striped rails beside the walks [from (s, d), to (s, d)] */
const GATES = [[1638.6, 6.4, -1], [1692.9, -6.1, 1]];
const STRIPED = [[[1647.8, -5.7], [1659.5, -5.7]], [[1651, 6], [1663.5, 6]], [[1690.5, 6], [1701.5, 6]], [[1671.5, -5.6], [1676.5, -5.6]]];
/* The heating pipes over the street on their gantry: two pipes, from the left bank to the right one; LEGS: the concrete pylons (s, d) */
const PIPES = { y: 6.1, r: 0.34, gap: 1, legs: [[1843.4, -46], [1845.6, -29], [1847.6, -14], [1850.2, 9.5], [1851.6, 23], [1854, 44]] };
/* The guard rails of steel beside the road on its bank past Graftio iela (src/world/guard-rails.mjs): side, from s, to s, how far off the kerb */
const BEAMS = [[LEFT, 2979, 3058, 1.7], [RIGHT, 2981, 3044, 1.5]].map(([side, a, b, o]) => ({ f: -side, p: Array.from({ length: Math.ceil((b - a) / 8) + 1 }, (_, i) => Math.min(b, a + 8 * i)).flatMap(s => J.at(s, kerb(side, s) + side * o).map(v => Math.round(v * 100) / 100)) }));
/* The painted wall of the sports ground (tools/jelgavas-fences.mjs builds it): from s, to s, its face, from and to the height; a row of pictures of its sports */
const MURAL = { from: 1004.8, to: 1063.8, d: 10.24, y0: 0.12, y1: 2.3 };
// the cyclones of the joinery behind Stiklu iela 7: [s, d, the radius, from, to the height]
const CYCLONES = [[1812.5, -27, 1.05, 7.6, 11.6], [1815.6, -26.4, 1.05, 7.6, 11.6], [1818.4, -26, 0.8, 7.2, 10.4]];

// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const jeSolids = () => [...CABINETS.map(([s, d, w, h]) => [s, d, w, 0.24, h]), ...BINS.map(([s, d]) => [s, d, 0.05, 0.26, 0.63]), ...BENCHES.map(([s, d]) => [s, d, 0.9, 0.25, 0.45]), ...CONTAINERS.map(([s, d]) => [s, d, 0.68, 0.55, 1.3])]
  .map(([s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...J.at(s - k, d), ...J.at(s + k, d), half, h]; })
  .concat(PIPES.legs.map(([s, d]) => [...J.at(s - 0.01, d), ...J.at(s + 0.01, d), 0.34, PIPES.y]), GATES.map(([s, d]) => [...J.at(s - 0.2, d), ...J.at(s + 0.2, d), 0.3, 1.3]),
    STRIPED.map(([a, b]) => [...J.at(...a), ...J.at(...b), 0.07, 1]), SHELTERS.flatMap(([k, s, d, a, b]) => k === 'house' ? [[...J.at(s - a, d - b), ...J.at(s + a, d - b), 0.12, 2.6], [...J.at(s - a, d - b), ...J.at(s - a, d + b), 0.12, 2.6], [...J.at(s + a, d - b), ...J.at(s + a, d + b), 0.12, 2.6]] : k === 'round' ? [[...J.at(s - a, d - 0.8), ...J.at(s, d - b), 0.08, 2.4], [...J.at(s, d - b), ...J.at(s + a, d - 0.8), 0.08, 2.4]] : []),
    CYCLONES.map(([s, d, r, , y]) => [...J.at(s - 0.01, d), ...J.at(s + 0.01, d), r, y]));
// the lamps of the streets that cross it do not stand on its carriageway
const jeNoLamp = (x, z) => { if (!near(x, z)) return false; const [s, d] = J.along(x, z); return s > 2 && s < 3289 && d > kerb(LEFT, s) - 0.4 && d < kerb(RIGHT, s) + 0.4; };

export { BARE, BEAMS, BENCHES, BINS, BOARDS, CABINETS, CONTAINERS, CROSSINGS, CYCLONES, EDGES, FLAGS, GATES, J, JE, JE_TREES, LAMPS, LEFT, MURAL, PATHS, PIPES, RIGHT, SHELTERS, SIGNS, STOPS, STRIPED, STROKES, TREES, WALKS, jeNoLamp, jePaths, jeSolids, jeStrokes, jeWalk, kerb };
