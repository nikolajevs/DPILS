import { ASPH, BRICK, FLAT, axis, street, table } from './street-plan.mjs';

/* ---- Kauņas iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/kaunas-data.mjs): the kerbs, the walks, the strips of grass with
   their gaps at the drives, the bays, the islands at Užvaldes iela, the zebras, the markings, the lamps, the signs, the railings at the
   kerb. Read off the orthophoto of LGIA (0.25 m a pixel) laid out straight along the street, the map features and the pictures of
   Mapillary of 2016–2022. The tools are described in docs/city-places.md, "Kauņas iela".
   Numbers only: no drawing and no imports from the city but street-plan.mjs.

   A place on the street is (s, d): s metres along its axis, the line of the map, from Siguldas iela north-westwards over 18. novembra
   iela (469) and, turning north past Ludzas iela (885), over Smilšu iela (1247) and Jātnieku iela (1572) to the roundabout (2828);
   d metres off it, + to the right (the even houses). */
const K = axis([[550.4, 1397.3], [466.1, 1317.3], [395.1, 1250.3], [388.6, 1243.9], [381.5, 1236.9], [310.9, 1171], [297, 1156.8], [221.2, 1085.5], [210.2, 1074.7], [200.3, 1066], [125.9, 995.7], [41.6, 916.8], [29.8, 906.2], [-46.4, 834.4], [-58.3, 822.9], [-79.5, 804.5], [-86.6, 794.3], [-92.8, 778.3], [-94.7, 768.8], [-101.3, 706.3],
  [-111.8, 594.6], [-119.1, 522.9], [-127, 428.2], [-141.1, 276.1], [-143.3, 258], [-156.7, 114.5], [-176.5, -119.6], [-197.3, -323.7], [-201.6, -357.5], [-211.2, -463.1], [-238, -743.5], [-256.4, -943.3], [-268.1, -1064.7], [-272, -1105.1], [-273.2, -1111.7], [-274.9, -1117.2], [-279.5, -1124.7], [-294.8, -1138.2]]);
const LEFT = -1, RIGHT = 1;
// two tables of kerbs [s, d], the left one and the right one, in one: [s, the left d, the right d]
const both = (L, R) => [...new Set([...L, ...R].map(q => q[0]))].sort((u, v) => u - v).map(s => [s, table(L, s), table(R, s)]);

/* ---- the kerbs ---- two lanes as far as Užvaldes iela (2423), four from there. On the left it goes back behind the parked cars (278–295,
   433–441, 761–789), to the yards of the works (1602–1651, 1876–1993) and by the houses at Aglonas iela (2048–2101), on the right behind
   those past Smilšu iela (1262–1277) and at the long garden (2033–2084) */
const LEFT_K = [[0, -3.9], [120, -3.9], [215, -3.8], [232, -4.3], [277.4, -4.2], [278.6, -8], [295.4, -8], [296.6, -4.3], [350, -4.5], [360, -4.7], [431.4, -4.7], [432.6, -8.6], [441.4, -8.6], [442.6, -4.7], [447, -4.6], [480, -4.2], [490, -4], [584, -4], [604, -4.4], [640, -4.5], [698, -4.3], [716, -4.1], [759.9, -4.2], [761.1, -7.2], [789.4, -7.2], [790.6, -4.2],
  [819, -4.2], [838, -4.6], [856, -4.7], [877, -5.2], [893, -5], [915, -4.8], [980, -4.6], [1010, -4.5], [1060, -4.7], [1090, -5], [1148, -5], [1160, -4.7], [1234, -4.7], [1257, -5.1], [1398, -5.1], [1420, -4.9], [1560, -4.8], [1584, -4.9], [1600.5, -4.9], [1602, -6], [1651, -6], [1653.5, -3.9], [1700, -3.8], [1790, -4.4], [1874, -4.6], [1876.5, -6], [1993, -6], [1995.5, -4.5],
  [2014, -4.7], [2016, -5], [2046, -5], [2048, -7.7], [2101, -7.7], [2103.2, -5], [2160, -4.9], [2372, -4.9], [2378, -5.5], [2405, -6.3], [2445, -6.5], [2700, -6.3], [2790, -6.1], [2808, -6], [2815, -6.4], [2828.3, -8.5]];
const RIGHT_K = [[0, 3.9], [100, 3.9], [212, 3.8], [235, 3.7], [320, 4.2], [350, 4.5], [446, 4.5], [484, 3.9], [530, 4], [585, 4.2], [604, 4.6], [698, 4.5], [720, 4.3], [800, 4.5], [870, 4.6], [913, 4.4], [975, 4.4], [1070, 4.3], [1090, 4.2], [1108, 4.7], [1234, 4.8], [1259.5, 4.7], [1262, 6.5], [1276.5, 6.5], [1279, 4.8], [1293, 4.2], [1398, 4.2], [1420, 4.5], [1560, 4.5], [1584, 4.7],
  [1605, 4.8], [1623, 5.2], [1790, 5.3], [1804, 4.8], [1850, 4.9], [1872, 5], [1999, 5], [2016, 4.1], [2030, 4.2], [2033, 7.2], [2084, 7.2], [2087, 4.4], [2365, 4.6], [2375, 5.2], [2400, 6.1], [2437, 6.3], [2735, 6.4], [2803, 6.4], [2812, 6.6], [2828.3, 8.5]];
const EDGES = both(LEFT_K, RIGHT_K), kerb = (side, s) => table(EDGES, s, side < 0 ? 1 : 2);

/* ---- the grass behind the kerb ---- [from s, to s, how far off the axis it ends, where the walk begins] */
const GRASS_L = [[4, 16, 7.6], [21, 45.5, 7.6], [52, 97, 7.6], [113, 115, 8.6], [117, 142, 8.6], [146.5, 184, 8.6], [188, 211.5, 8.7], [234.5, 257.5, 8.6], [264, 277, 8.1], [297, 327, 8.3], [351.5, 373, 7.9], [378, 431, 7.9], [443, 447.5, 8.8],
  [489, 501.5, 5.1], [506.5, 539.5, 5.1], [544.5, 557, 5.1], [560, 564.5, 5.1], [567, 581, 5.1], [604, 639.8, 7.6], [646, 697, 7.6], [717.5, 741, 7.6], [748, 759.5, 7.2], [791, 818, 7.4], [839.5, 851.5, 7.7],
  [896, 911, 8], [915, 930.5, 8], [944, 974, 7.8], [977, 983, 7.6], [986.5, 999, 7.6], [1001, 1009, 7.6], [1013, 1023, 7.6], [1029, 1052, 7.6], [1056, 1068, 7.6], [1090, 1147.5, 7.5], [1160, 1166, 7.8], [1169.5, 1183.5, 7.9], [1187, 1195.5, 7.9], [1199, 1220, 7.9], [1223, 1233.5, 7.9],
  [1257, 1267, 7.2], [1274, 1282.5, 7.3], [1294.5, 1304.5, 7.3], [1309, 1325.5, 7.3], [1329.5, 1343.5, 7.4], [1346.5, 1354.5, 7.4], [1359, 1363.5, 7.4], [1367, 1384, 7.5], [1389, 1398, 7.5], [1420, 1448, 8.7], [1451.5, 1486, 8.7], [1499.5, 1512, 8.7], [1517.5, 1546.5, 8.7], [1550.5, 1560, 8.7],
  [1584, 1600, 6.3], [1654, 1720, 5], [1720, 1790, 5.1], [1790, 1873.5, 6], [1996, 1999, 7.4], [2016, 2028.5, 8.4], [2032, 2046, 8.2], [2104, 2112, 8.1], [2112, 2121, 7.3], [2121, 2139, 6.6], [2142.5, 2161, 6.6], [2168.5, 2188.5, 6.6], [2192.5, 2205, 6.6], [2227, 2254.5, 6.5], [2260, 2263.5, 6.5], [2269, 2281.5, 6.5], [2289.5, 2303, 6.5],
  [2311.5, 2326, 6.5], [2329.5, 2339.5, 6.5], [2344.5, 2354.5, 6.5], [2361.5, 2370, 6.6], [2437.5, 2444.5, 8.9], [2449, 2466.5, 8.9], [2472, 2485.5, 8.9], [2489.5, 2509, 8.9], [2513, 2516.5, 8.9], [2520.5, 2549, 8.9], [2553, 2575, 8.9], [2578, 2606, 8.9], [2613.5, 2628, 9.2], [2638.5, 2651.5, 8.8], [2664.5, 2676, 8.7], [2684.5, 2692.5, 8.2], [2696.5, 2707, 8.1],
  [2710.5, 2722, 8], [2732, 2744.5, 8], [2756, 2766, 8], [2776, 2790.5, 8], [2797, 2802.5, 8]];
const GRASS_R = [[4, 50, 9.8], [55, 66.5, 9.8], [74, 97, 9.8], [119.5, 172, 8.9], [177, 211.5, 7.5], [234.5, 243, 8.9], [247, 249, 8.9], [256, 284.5, 9], [289, 326, 9.1], [354, 376, 8.5], [381, 411, 8.5], [414, 446, 8.6], [488.5, 498, 7.4], [504, 508, 7.6], [512.5, 518, 7.6], [523, 552, 8], [558, 583.5, 8.1], [604, 646.5, 8.1], [651, 697, 8.1], [719.5, 752.5, 8.2],
  [755.5, 817, 8.3], [838, 848.5, 7.8], [851.5, 868.5, 7.9], [913, 923, 6.7], [927, 964, 6.8], [973, 1071, 6.8], [1089.5, 1101, 6.6], [1108.5, 1166, 6.8], [1177, 1194.5, 6.8], [1281.5, 1284.5, 7.1], [1292.5, 1307, 7], [1320.5, 1346, 6.7], [1356, 1370, 6.8], [1383.5, 1397.5, 6.9], [1419.5, 1452, 7.8], [1457, 1470.5, 7.8], [1480.5, 1489, 7.8], [1493, 1512.5, 7.8],
  [1517, 1534.5, 7.3], [1542.5, 1560, 7.6], [1584, 1603.7, 6.6], [1623, 1646, 7], [1654, 1674.5, 7], [1676, 1689, 7], [1703, 1725.5, 6.6], [1727, 1745.5, 6.6], [1752, 1789, 6.6], [1804, 1849, 6], [1852, 1868.5, 6.2], [1873, 1889, 6.9], [1894, 1932, 7.1], [1935, 1951, 7.1], [1959, 1990, 7.1], [1993.5, 1999, 7.8], [2017, 2030, 8.3],
  [2088, 2100, 7.3], [2104, 2140, 7.3], [2144, 2166, 7.3], [2181, 2205, 7.3], [2227.5, 2244, 7], [2248.5, 2327.5, 7], [2332, 2339.5, 7], [2343.5, 2365, 7], [2368, 2385, 7.1], [2385, 2406, 7.2], [2437.5, 2447, 7.9], [2451, 2480, 7.9], [2484, 2504, 7.8], [2508, 2533, 7.7], [2537, 2560, 7.7], [2564, 2587, 7.6], [2590.5, 2608, 7.5],
  [2638, 2658, 7.4], [2663, 2697, 7.5], [2701, 2735, 7.3], [2754, 2803, 7.5]];
const wide = (side, L) => L.map(([a, b, d]) => [a, b, +(d - side * kerb(side, (a + b) / 2)).toFixed(2)]);

/* ---- the walks ---- asphalt as far as the fences and the houses: [from s, to s, the edge [s, how far off the axis it ends]…]; where one
   does not begin behind the kerb or the grass (begin), how far off the axis it does */
const walk = (side, from, to, edge, begin) => ({ side, look: ASPH, from, to, edge: typeof edge === 'number' ? [[from, edge], [to, edge]] : edge, ...(begin ? { begin } : { grass: wide(side, side < 0 ? GRASS_L : GRASS_R) }) });
const WALKS = [
  walk(LEFT, 1, 102, 9.7), walk(LEFT, 112.5, 215.6, 10.7), walk(LEFT, 227, 333.8, 10.8), walk(LEFT, 346, 449.8, [[346, 11.3], [420, 11.3], [449.8, 11]]), walk(LEFT, 478.5, 488, 11), walk(LEFT, 488, 588.2, 7.4), walk(LEFT, 599, 704.8, 10.5), walk(LEFT, 715, 818.6, [[715, 10.2], [747, 10.8], [800, 10.8], [818, 10.4]]),
  walk(LEFT, 829.4, 858.3, 9.8), walk(LEFT, 858.3, 878, [[858.3, 9.8], [866, 11.3], [878, 13.5]], [[858.3, 7.7], [877.5, 9.8], [878, 9.8]]), walk(LEFT, 892, 1074.5, [[892, 11.8], [896, 9.9], [1000, 9.7], [1074, 9.5]]), walk(LEFT, 1084.6, 1148.4, 10), walk(LEFT, 1154.6, 1239.2, 9.5), walk(LEFT, 1255.2, 1403.6, 9.2),
  walk(LEFT, 1415, 1566.6, 10.7), walk(LEFT, 1577.8, 1600.4, 8.2), walk(LEFT, 1608.6, 1652, 8), walk(LEFT, 1652, 1999.2, [[1652, 6.7], [1700, 7], [1790, 7.4], [1874, 7.6], [1890, 7.8], [1993, 7.8], [1999, 9.4]]), walk(LEFT, 2015, 2089.4, 10), walk(LEFT, 2096, 2209, [[2096, 10], [2108, 10], [2121, 8.5], [2209, 8.3]]), walk(LEFT, 2218.6, 2302.4, 8.2),
  walk(LEFT, 2310.6, 2372, 8.2), walk(LEFT, 2372, 2417.6, [[2372, 8.3], [2378, 9.5], [2387, 10.6], [2417.6, 10.6]], [[2372, 6.7], [2378, 8.1], [2386, 8.9], [2409, 8.7], [2411, 7], [2417.6, 6.6]]), walk(LEFT, 2429.4, 2606.6, 10.7), walk(LEFT, 2613.4, 2628.4, 11), walk(LEFT, 2638.4, 2690, 10.6), walk(LEFT, 2690, 2806, 10.4),
  walk(RIGHT, 1, 102.4, 11.2), walk(RIGHT, 112, 219.6, [[112, 10.5], [170, 10.3], [219.6, 10]]), walk(RIGHT, 230.6, 335.2, 10), walk(RIGHT, 346.8, 449.8, 10), walk(RIGHT, 478.5, 588.2, 9.5), walk(RIGHT, 599, 703.4, 9.8), walk(RIGHT, 713, 820.6, 10), walk(RIGHT, 831, 1074, [[831, 10], [868, 10], [885, 9], [1074, 9]]), walk(RIGHT, 1084.6, 1101.6, 9),
  walk(RIGHT, 1108, 1167.4, 9), walk(RIGHT, 1176.6, 1238.8, 9), walk(RIGHT, 1255.2, 1403, 9), walk(RIGHT, 1413, 1535.4, 9.8), walk(RIGHT, 1542, 1566.6, 9.9), walk(RIGHT, 1577.8, 1791.8, [[1578, 9], [1605, 9], [1650, 8.9], [1791.8, 8.7]]), walk(RIGHT, 1801.4, 1999.2, [[1801.4, 8.2], [1850, 8.2], [1880, 9], [1999.2, 9.2]]), walk(RIGHT, 2016, 2140, 10),
  walk(RIGHT, 2143.6, 2210.4, 9.8), walk(RIGHT, 2221.6, 2417.8, 9.2), walk(RIGHT, 2428.4, 2618.4, 10.3), walk(RIGHT, 2629.6, 2740, [[2629.6, 10], [2680, 10], [2692, 9.2], [2740, 9.1]]), walk(RIGHT, 2751, 2806, 9.1),
];
const KU = street(K, { edges: EDGES, walks: WALKS, cross: [[1246.5, 11], [1572.3, 11]], gap: 0.05 });
KU.exact = true;   // the lamps and the cars go by its own kerbs (src/world/streets.js), not by half a width along the line

/* The lamps, [s, d]: as far as 18. novembra iela on the right, from there to the trams on the left, then on the right again */
const LAMPS = [...[30, 61.9, 92, 121, 150.8, 180, 211.4, 239.5, 267, 299, 328.2, 357.5, 386, 414, 445].map(s => [s, kerb(RIGHT, s) + 0.75]),
  ...[491.2, 525.8, 550, 581, 607.6, 639.3, 667, 696, 721.4, 755.5, 795, 815, 843.6, 871.8, 895.8, 921.7, 951.1, 979.7, 1005.1, 1036.8, 1066.5, 1092.8, 1117.3, 1145.6, 1191.5, 1229, 1261.5, 1297, 1331.2, 1362, 1396.6, 1423.5, 1456.3, 1484.5, 1522.9, 1559.4].map(s => [s, kerb(LEFT, s) - 0.62]),
  [1601.7, -6.9], ...[1635, 1674, 1712, 1748.5, 1786.5, 1822, 1854.5, 1892.5, 1930.5, 1965.3].map(s => [s, kerb(LEFT, s) - 0.55]), [1996, -5.65], ...[2026.3, 2059.8, 2094.8, 2126.6, 2162.3, 2196.6, 2232.1, 2266.3, 2301.1, 2337, 2372.9, 2405, 2440, 2473.9, 2512.2, 2549.3, 2582.2, 2607, 2652.5, 2687.7, 2722.3, 2760.5, 2793.7].map(s => [s, s === 2549.3 ? 7.5 : Math.max(6.3, kerb(RIGHT, s) + 0.62)])];
KU.lamps = () => LAMPS.map(([s, d]) => { const [x, z] = K.at(s, d), m = K.mid(s), g = -Math.sign(d); return [x, z, -m[3] * g, m[2] * g, true]; });

/* The mapped footways beside the street, by their two ends: the walks of the plan take their place, whole or, of those that come from beyond
   it (TAILS), as far as s lo of the axis, where what is left ends at the point (s, d) */
const FEET = [
  [477.2, 1313.5, 398.6, 1239.6], [459.5, 1324.6, 386.7, 1256], [379.2, 1248.5, 302.1, 1174.2], [390.6, 1232, 314.1, 1160.9], [293.3, 1165.8, 217.5, 1095.8], [305.3, 1152.5, 231.4, 1081.1], [196.1, 1070.1, 121.5, 1000.6], [204.5, 1055.7, 128.9, 985.8], [46.9, 911.1, 120.2, 977.7], [31.1, 920.3, 106.7, 990.2], [23.3, 911.9, -53.1, 841.7],
  [-39.2, 827.4, 35.1, 898.4], [-101.5, 597.8, -52.1, 816.2], [-99.3, 800.6, -64.9, 828.7], [-119.7, 603.1, -102.7, 784.7], [-102.2, 588.3, -116.4, 434], [-121.1, 587, -136.1, 436], [-132.9, 270.9, -117.5, 421], [-151.3, 272.8, -137.7, 422.8], [-146.4, 107.7, -133.7, 262.2], [-152.1, 262.2, -168.1, 109.2], [-165.3, -116.6, -147.3, 98.8],
  [-165.8, 95.2, -205.2, -319.8], [-166.1, -124.3, -187.4, -321.6], [-207.3, -334.7, -215.4, -409.7], [-189.4, -338.2, -207.5, -533.5], [-216, -416, -229.5, -531.2], [-229.9, -538.9, -246.5, -730.2], [-208.3, -542.4, -229.1, -731.4], [-226.1, -748.4, -247.6, -939.9], [-251, -746.9, -269.7, -946.9], [-248.1, -947.2, -255.4, -1061.1],
  [-270.3, -955.6, -285.4, -1116.6], [-256.2, -1069, -271.5, -1129],
];
const TAILS = [[1161.6, 1231.6, 482.9, 1319.2, 0.5, [0.8, 10.4]], [856.9, 1355.9, 470.1, 1333.5, 0.5, [0.8, -8.7]]];
const near = (x, z) => x > -380 && x < 1200 && z > -1160 && z < 1480;
const same = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) ? 1 : e(0, x1, z1) && e(n - 2, x0, z0) ? -1 : 0; };
// a mapped line l (pts: flat x, z pairs) takes its place here; false: it is not laid
function kuWalk(l) {
  const p = l.pts, n = p.length; if (l.cls !== 6 || l.lay !== undefined || !near(p[0], p[1]) || !near(p[n - 2], p[n - 1])) return true;
  if (FEET.some(q => same(p, ...q))) return false;
  for (const [x0, z0, x1, z1, lo, end] of TAILS) {
    const g = same(p, x0, z0, x1, z1); if (!g) continue;
    const Q = []; for (let i = 0; i < n; i += 2) Q.push([p[i], p[i + 1]]); if (g < 0) Q.reverse();
    const k = Q.findIndex(q => { const [s, d] = K.along(...q); return s >= lo && Math.abs(d) < 14; }); l.pts = [...Q.slice(0, k < 0 ? Q.length : k), K.at(...end)].flat(); return true;
  }
  return true;
}
/* What is paved besides, level with the ground: the drives from the walk to the gates [from s, to s, side], the paths over the lawns of the left
   side [s, half the width, how far off the axis it reaches], all of asphalt but where a pattern of pavers and a colour are given */
const ASPHALT = '#83847f', CONCRETE = '#a39e92';
const DRIVES = [[501.5, 506.5], [539.5, 544.5], [557, 560], [564.5, 567], [911, 915], [930.5, 943], [1267, 1274], [1283, 1294], [1305, 1308.5], [1325.5, 1329.5], [1343.5, 1346.5], [1355, 1359], [1363.5, 1370], [1602, 1612], [1941, 1992], [2139, 2143.5], [2161, 2168], [2189, 2192.5], [2254.5, 2259.5], [2263.5, 2268.5], [2281, 2289], [2326, 2329.5], [2339.5, 2344.5], [2354.5, 2361.5], [2370, 2375]].map(q => [...q, LEFT]);
const LAWN = [[116, 1, 14.5], [132, 1, 14.5], [145, 1.8, 14.5], [164.8, 1.2, 14.5], [186, 1.8, 14.5], [194.3, 1, 14.5], [200, 0.9, 14.5], [213.2, 1, 14.5], [744.6, 2.8, 16]];
const FRONT = (side, s) => side < 0 ? (s > 1595 && s < 1615 ? 14 : s > 1935 && s < 1995 ? 12.7 : 11.1) : 11.2, EDGE = (side, s) => { const w = WALKS.find(w => w.side === side && s >= w.from && s <= w.to); return w ? table(w.edge, s) : side * kerb(side, s); };
const PATHS = [...DRIVES.flatMap(([a, b, g]) => { const n = Math.ceil((b - a) / 8), w = (b - a) / n; return Array.from({ length: n }, (_, i) => { const s = a + w * (i + 0.5); return [[[s, g * (EDGE(g, s) - 0.1)], [s, g * FRONT(g, s)]], w / 2 + (n > 1 ? 0.05 : 0), FLAT, ASPHALT]; }); }), ...LAWN.map(([s, h, d]) => [[[s, -EDGE(LEFT, s) + 0.1], [s, -d]], h, FLAT, ASPHALT]),
  [[[643, -4.9], [643, -7.7]], 3, FLAT, CONCRETE], [[[1386.5, -5.5], [1386.5, -7.5]], 2.4, FLAT, CONCRETE], [[[480.6, -10.9], [480.6, -14.5]], 2.2, BRICK, '#a8a08c']];   // the slabs of the stop and of the old one, the corner of 18. novembra iela
const kuPaths = () => PATHS.map(([pts, hw, lay, col]) => ({ cls: 6, pts: K.way(pts).flatMap(([s, d]) => K.at(s, d)), hw, lay, col }));

/* The crossings: painted, and the places where the guess of the city would paint one and there is none. Those at Smilšu and Jātnieku iela are in
   the plans of these streets */
const ZEBRAS = [116.2, 214.2, 349.2, 449.5, 482.4, 601, 700, 836.8, 1088, 1399.6, 1417.8, 2206.8, 2225.1, 2410.5, 2435.5, 2805.6];
const CROSSINGS = [...ZEBRAS.map(s => [s, (kerb(LEFT, s) + kerb(RIGHT, s)) / 2]), [106.6, 10.4], [221.3, -9.6], [225.4, 10], [340.6, 9.2], [593.4, -8.9], [709.7, -9.5], [886.6, -12.4], [1079.5, -8], [1079.3, 10.1], [1408.8, -9.5], [1408.2, 8.6], [1796.4, 10.6], [2010.1, -8.6], [2012, 9.7], [2216, 10.1], [2423.5, -12.6], [2423, 12.2], [2633.3, -12.6], [2624.1, 9.5], [2745.1, 12.3]].map(([s, d]) => [...K.at(s, d), true])
  .concat([[97.4, 0], [233.2, 0], [329.7, 0], [584.4, 0], [718.7, 0], [820.4, 0], [1070, 0], [106.2, -9.2], [339.5, -8.7], [593.7, 9.2], [708.4, 8.1], [823.4, -9.8], [825.7, 9.8], [2214.4, -11.5], [2092.7, -9], [2610, -10]].map(([s, d]) => [...K.at(s, d), false]));

/* The markings, [the points (s, d), half the width, [dash, gap]]: the middle, broken, solid before the crossings; from Užvaldes iela the
   solid middle and the lanes either side; the hatched wedges before the islands and before the roundabout */
const HAIR = 0.06, DASH = [1, 3], LONG = [3, 1], MID = [[0, 0], [1560, -0.1], [1604, 0.1], [1640, 0.6], [1700, 1], [1740, 0.7], [1770, 0.4], [1800, 0.1], [1850, 0.2], [1880, 0.5], [1960, 0.9], [1990, 0.6], [2000, 0.3], [2016, -0.6], [2030, -0.1], [2828, -0.1]];
const line = (s0, s1, dOf, dash) => { const n = Math.max(1, Math.ceil((s1 - s0) / 12)); return [Array.from({ length: n + 1 }, (_, i) => { const s = s0 + (s1 - s0) * i / n; return [s, dOf(s)]; }), HAIR, dash]; }, mid = s => table(MID, s), at = d => () => d;
const SOLID = [[489, 507], [1090.5, 1106], [1214, 1232.5], [1258, 1272], [1376, 1397], [1420.5, 1440], [1542, 1559.5], [1584.5, 1608], [1611, 1627], [1776, 1800], [1801.8, 1816], [1966, 1999], [2016, 2031], [2195, 2204.5], [2227.5, 2246], [2357, 2364]], BROKEN = [[841, 1068], [1106, 1214], [1272, 1376], [1440, 1542], [1627, 1746], [1850, 1955], [2052, 2155], [2272, 2330]], HALVES = [[1746, 1776], [1816, 1850], [1955, 1966], [2031, 2052], [2155, 2192], [2246, 2272], [2330, 2357]];
// a wedge from its point (s0, d 0) to its broad end at s1, from d a to d b: its sides and the stripes across it
const wedge = (s0, s1, a, b, n) => { const t = s => (s - s0) / (s1 - s0), g = Math.sign(s1 - s0); return [[[[s0, 0], [s1, a]], 0.07], [[[s0, 0], [s1, b]], 0.07], ...Array.from({ length: n }, (_, i) => { const s = s0 + (s1 - s0) * (i + 1) / (n + 0.4), e = s - g * 1.9 * Math.min(1, t(s) + 0.15); return [[[s, a * t(s)], [e, b * t(e)]], 0.2]; })]; };
const STROKES = [...SOLID.map(([p, q]) => line(p, q, mid)), ...BROKEN.map(([p, q]) => line(p, q, mid, DASH)), ...HALVES.map(([p, q]) => line(p, q, mid, LONG)), line(2482, 2740, at(0)), line(2750.5, 2803.5, at(0)),
  line(2438, 2473, at(-3.2), LONG), line(2473, 2803, at(-3.2), DASH), line(2438, 2700, at(3.2), DASH), line(2700, 2741, at(3.2), LONG), line(2751, 2803, at(3.2), LONG),
  ...wedge(2364, 2401.5, -1.35, 1.75, 17), ...wedge(2482, 2445, -1.45, 1.7, 15), ...wedge(2810, 2821.5, -2.2, 1.8, 5), [[[444.9, 0.1], [444.9, 4]], 0.18], [[[487.1, -3.7], [487.1, -0.1]], 0.18], [[[878.5, -6.1], [886.5, -6.1]], HAIR, [0.5, 0.5]]];
const kuStrokes = () => STROKES.map(([pts, hw, dash]) => ({ p: K.way(pts).flatMap(([s, d]) => K.at(s, d)), hw, dash }));

/* The islands at Užvaldes iela, [from s, to s, d from, d to, the same two at the far end], the red pavers of the crossings through them */
const ISLANDS = [[2402.4, 2409, -1.4, 1.8, -1.45, 1.75], [2412, 2415, -1.45, 1.7, -0.6, 0.9], [2431, 2433.9, -0.7, 0.9, -1.5, 1.6], [2437, 2444.2, -1.5, 1.65, -1.45, 1.7]], REFUGES = [[2409, 2412, -1.45, 1.7], [2433.9, 2437, -1.5, 1.6]];

/* ---- the small things ---- where the photographs and the map features of Mapillary show them (src/landmarks/street-things.js).
   The signs: [s, d, what from the top down, where their faces look: 0 along the street to its end, 180 back to its beginning, 90 to the right] */
const SIGNS_AT = [[100.2, -7.8, 'yield', 280], [114, 11.2, ['yield', 'walk'], 94], [122, 4.7, ['kids', 'thirty'], 190], [138.2, 4.6, 'nostop', 180], [151.3, -4.6, 'nostop', 10], [158.5, 4.7, 'park', 190], [210.4, -4.7, ['kids', 'thirty'], 5], [215.9, -7.4, 'yield', 270], [233.4, 10.8, 'yield', 105], [333.6, -11.2, 'yield', 282], [347.6, 10.8, 'yield', 103], [357.8, 5.3, 'kids', 185], [414.4, -5.3, 'nostop', 15], [443.6, -5.4, 'kids', 10],
  [588.7, -11, ['yield', 'nostop'], 280], [599.7, -11, ['kids', 'nostop'], 100], [600.4, 10.4, 'yield', 97], [606.6, 5.3, 'kids', 188], [695, 5.2, 'main', 190], [698, -6, 'kids', 10], [704.2, -9.4, 'yield', 278], [713.3, 10.6, 'yield', 103], [725.9, -4.8, 'main', 8], [817.8, -11, 'yield', 279], [831.4, 10.8, 'yield', 80], [839.4, 8.2, 'path', 200], [843, -5.3, 'main', 8], [869.9, 5.3, 'main', 182], [879.2, -10.6, 'yield', 300],
  [903.9, -5.5, 'main', 8], [1067, 5, 'main', 188], [1070.6, 9.5, 'path', 343], [1075, -10.2, 'yield', 284], [1084.4, 11, 'yield', 98], [1091, -5.7, 'main', 5], [1091.3, 9.4, 'path', 190], [1108.3, 9.6, 'yield', 100], [1148, -8, 'yield', 290], [1176.8, 10, 'yield', 98], [1236.4, 9.3, 'path', 345], [1262.4, -5.8, 'main', 5], [1390.8, 4.9, 'main', 189], [1396.1, 7.7, 'path', 341], [1404.2, -10.8, 'yield', 277], [1412.6, 11, 'yield', 100],
  [1414.6, -11.8, ['kids', 'thirty'], 100], [1418.5, 5.2, 'kids', 190], [1419, 9.6, 'path', 200], [1424.9, -5.6, 'main', 9], [1561.4, 9.7, 'path', 350], [1589.6, 8.8, 'path', 200], [1782.8, 6, 'main', 188], [1787.6, 8.4, 'path', 346], [1801.2, 9.6, 'yield', 100], [1806.7, 8.2, 'path', 195], [1813.2, -5.1, 'main', 10], [1984.1, 5.8, 'main', 190], [1998.5, 9.2, 'path', 350], [2016.2, 11, 'yield', 105], [2018.4, 10, 'path', 186], [2024.3, -5.7, 'main', 5],
  [2088.6, -9.6, 'yield', 284], [2193.5, 5.1, 'main', 192], [2204.4, 9.3, 'path', 345], [2209.2, -9, 'yield', 300], [2222, 9.4, 'yield', 120], [2226.6, 8.8, 'path', 184], [2237.1, -5.6, 'main', 7], [2394.8, 6.6, 'main', 188], [2406.2, 8.8, 'path', 340], [2414.4, 0.1, 'keep', 345], [2418.3, -10.8, 'yield', 277], [2428.9, 10.6, 'yield', 120], [2431.8, 0.1, 'keep', 198], [2453, -7.1, 'main', 8], [2606.4, -10.4, 'yield', 300], [2608.4, 7, 'main', 190],
  [2616.6, 9.8, 'path', 340], [2629.4, 10.6, 'yield', 95], [2629, -11.4, 'yield', 279], [2632.4, 9.6, 'path', 184], [2665.6, -6.9, 'main', 9], [2725.4, 7, 'main', 192], [2734.8, 8.8, 'path', 350], [2751.4, 9.6, 'yield', 120], [2754.2, 8.8, 'path', 181], [2763.9, -6.7, 'main', 12], [2802.4, 8.8, 'path', 15], [2804.6, -8.4, 'path', 195], [2813.8, 7.8, ['yield', 'ring'], 205]];
// at either end of each crossing with no lights, to those who drive up to it; three streets have lights
const WALK_SIGNS = ZEBRAS.filter(s => s !== 449.5 && s !== 482.4).flatMap(s => [[s - 2.4, kerb(RIGHT, s - 2.4) + 0.6, 'walk', 180], [s + 2.4, kerb(LEFT, s + 2.4) - 0.6, 'walk', 0]]);
const SIGNS = [...SIGNS_AT, ...WALK_SIGNS].map(([s, d, what, f]) => { const m = K.mid(s); return [s, d, what, Math.round((Math.atan2(m[2], -m[3]) * 180 / Math.PI + f + 360) % 360)]; });
const BINS = [[119.4, -5], [210.6, -5.6], [253.8, -8.9], [698.4, -7.2], [760.7, 5.7], [1092.3, 4.9], [1290.3, 5.4], [1621.7, 8.5], [1787.4, -5.2], [2075.9, -9.6], [2413.6, 7.8]];
/* The cabinets of the cables at the fences and the walls: [s, d, half the width, height] */
const CABINETS = [[24.7, 11.1, 0.45, 1.3], [123, 11, 0.45, 1.3], [276.3, 10.8, 0.45, 1.3], [303.7, 10.8, 0.45, 1.3], [319.6, 10.8, 0.45, 1.3], [410, 10.7, 0.45, 1.3], [490.1, 10.2, 0.3, 1.15], [534.9, 10.1, 0.3, 1.15], [551.1, 10.2, 0.3, 1.15], [568.4, -10.6, 0.5, 1.3], [605.5, -9.5, 0.59, 1.3], [698.6, -9.9, 0.45, 1.3], [762.5, 11.2, 0.34, 1.15], [898.4, -11.7, 0.42, 1.3], [1211.6, -9.7, 0.49, 1.3], [1233.9, -10.1, 0.31, 1.15], [1312.3, -10.9, 0.31, 1.15], [1351.8, 9.7, 0.3, 1.15], [1394.8, -10.9, 0.3, 1.15], [1395.8, -10.9, 0.59, 1.3], [1449.8, 10.5, 0.3, 1.15], [1603.3, 9.5, 0.34, 1.15], [1837.3, 8.4, 0.36, 1.3], [2050.8, -10.9, 0.3, 1.15], [2070.4, 11.5, 0.31, 1.15], [2078.1, -11.3, 0.38, 1.3], [2098.5, 11.3, 0.41, 1.3], [2138.7, -10.9, 0.3, 1.15], [2150.1, 11.1, 0.3, 1.15], [2152.2, 11.1, 0.3, 1.15], [2154.1, -10.7, 0.3, 1.15], [2176.2, 11, 0.3, 1.15], [2280.6, -11, 0.3, 1.15], [2322.2, -10.9, 0.3, 1.15], [2360.4, 10.2, 0.3, 1.15], [2405.4, -10.8, 0.3, 1.15], [2474.2, -10.6, 0.41, 1.3], [2509, -10.5, 0.5, 1.3], [2520, -10.3, 0.41, 1.3], [2553.4, -10.5, 0.3, 1.15], [2589.5, -10.7, 0.59, 1.3], [2594.9, 10.2, 0.3, 1.15], [2595.7, 10.2, 0.3, 1.15], [2684.7, -10.4, 0.3, 1.15], [2703.9, -10.2, 0.3, 1.15], [2720.7, -10.1, 0.3, 1.15], [2735.7, 8.9, 0.3, 1.15], [2736, -10.4, 0.3, 1.15], [2765.1, -10, 0.3, 1.15]];
const CONTAINERS = [[508.9, 5.3, '#d9b71f'], [511.4, 5.3, '#2b62b8']];   // the yellow one and the blue one for sorted rubbish
const KIOSK = [1065.4, -12.2, 2.75, 1.2, 2.8];   // the white kiosk of the locksmiths: s, d, half its length and depth, height
/* The railings of steel tube behind the kerb, before the school, at the corners and along the four lanes: [side, from s, to s]; where the grass has a
   gap they have one too. ROWS: the same in pieces [side, from s, to s, d] */
const RAILS = [[RIGHT, 124, 209], [RIGHT, 1584.5, 1595], [RIGHT, 1781, 1788], [RIGHT, 1805, 1815], [LEFT, 2016.5, 2026], [RIGHT, 2018, 2024.5], [RIGHT, 2369, 2393], [RIGHT, 2396, 2404], [LEFT, 2390, 2408], [LEFT, 2438, 2470], [RIGHT, 2441.5, 2605], [LEFT, 2639, 2645], [RIGHT, 2645, 2725], [RIGHT, 2756, 2800]], RAIL_H = 0.95;
const ROWS = RAILS.flatMap(([g, a, b]) => (g < 0 ? [...GRASS_L, [2375, 2409]] : GRASS_R).map(([p, q]) => [Math.max(a, p + 0.3), Math.min(b, q - 0.3)]).filter(([p, q]) => q - p > 1.5).map(([p, q]) => [g, p, q]));
const railAt = (g, s) => kerb(g, s) + g * 0.4, rails = () => ROWS.flatMap(([g, p, q]) => LAMPS.concat(SIGNS).filter(([s, d]) => s > p && s < q && Math.abs(d - railAt(g, s)) < 0.18).reduce((L, [s]) => L.flatMap(([a, b]) => s > a && s < b ? [[a, s - 0.16], [s + 0.16, b]] : [[a, b]]), [[p, q]]).filter(([a, b]) => b - a > 0.8).map(([a, b]) => [g, a, b]));
// where the stop is, in place of what the rule of src/transit/stops.js gives: the stop of the feed (x, z) and its pole
const STOPS = [{ stop: [65.6, 953.4], pole: K.at(638.4, -5.4) }];

/* The trees set by hand: [s, d, the radius of the crown, height]; the others stand where the lidar saw them (this one it put in the middle of the walk). BARE: where it took a lamp or a sign for one */
const TREES = [[309.3, 6.9, 7.6, 17.8]], KU_TREES = TREES.map(([s, d, r, h]) => [...K.at(s, d), 1, r, h]), KU_BARE = [];

// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const kuSolids = () => [...CABINETS.map(([s, d, w, h]) => [s, d, w, 0.24, h]), ...BINS.map(([s, d]) => [s, d, 0.05, 0.26, 0.63]), ...CONTAINERS.map(([s, d]) => [s, d, 0.69, 0.55, 1.22]), [KIOSK[0], KIOSK[1], KIOSK[2], KIOSK[3], KIOSK[4]]]
  .map(([s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...K.at(s - k, d), ...K.at(s + k, d), half, h]; })
  .concat(rails().flatMap(([g, a, b]) => { const n = Math.ceil((b - a) / 9); return Array.from({ length: n }, (_, i) => { const p = a + (b - a) * i / n, q = a + (b - a) * (i + 1) / n; return [...K.at(p, railAt(g, p)), ...K.at(q, railAt(g, q)), 0.05, RAIL_H]; }); }));
// the lamps of the streets that cross it do not stand on its carriageway
const kuNoLamp = (x, z) => { if (!near(x, z)) return false; const [s, d] = K.along(x, z); return s > 1 && s < K.length && d > kerb(LEFT, s) - 0.4 && d < kerb(RIGHT, s) + 0.4; };

// from the axis to the far edge of the walks, the grass beside the kerb too: no front garden stands here (tools/fences.mjs, tools/gardens-page.mjs)
const kuStrip = (x, z) => { if (!near(x, z)) return false; const [s, d] = K.along(x, z), w = WALKS.find(w => w.side === Math.sign(d) && s >= w.from && s <= w.to); return !!w && Math.abs(d) < table(w.edge, s) + 0.15; };

export { BINS, CABINETS, CONTAINERS, CROSSINGS, EDGES, FEET, GRASS_L, GRASS_R, ISLANDS, K, KIOSK, KU, KU_BARE, KU_TREES, LAMPS, LEFT, PATHS, RAIL_H, REFUGES, RIGHT, ROWS, SIGNS, STOPS, STROKES, TAILS, TREES, WALKS, kuNoLamp, kuPaths, kuSolids, kuStrip, kuStrokes, kuWalk, railAt, rails };
