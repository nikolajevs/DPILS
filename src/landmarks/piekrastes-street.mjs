import { ASPH, BRICK, FLAT, axis, street, table } from './street-plan.mjs';

/* ---- Piekrastes iela, the street itself: the plan ----
   Where everything of the street lies between its blocks (src/landmarks/piekrastes-data.mjs, src/buildings/kimija.mjs): the kerbs, the walks
   behind their strips of grass, the bays, the platforms of the bus stops, the lamps, the trees, the signs, the roofed car park and the car
   wash. Read off the orthophoto of LGIA (0.25 m a pixel) and Mapillary pictures of September 2020 and April 2021. Described in
   docs/city-places.md, "Piekrastes iela". Numbers only: no drawing and no imports from the city but street-plan.mjs.

   A place on the street is (s, d): s metres along its axis, the line of the map, from the junction with Vidzemes iela north-eastwards to
   Rēzeknes iela, d metres off it, + to the railway, − to the blocks. From 285 to 365 the street lies on its bridge (src/landmarks/junction.js). */
const PX = axis([[-1057.3, -1129.4], [-936.8, -1180.8], [-927.5, -1185], [-915.3, -1191.4], [-902.4, -1199.4], [-890.7, -1207.8], [-878.9, -1217.8], [-867.4, -1229.2], [-856.5, -1241.9], [-846.7, -1255.5], [-838.4, -1269.4], [-830.1, -1286.9], [-798.4, -1360.1],
  [-791.1, -1377.3], [-781.5, -1398.3], [-764.9, -1431.5], [-758, -1444.2], [-671.9, -1575.5], [-640.2, -1628.6], [-609.4, -1677.8], [-598.9, -1696.3], [-545.4, -1801.7], [-525.2, -1838], [-380.2, -2038.7], [-315, -2130.3], [-295.9, -2158.4], [-277, -2188.2], [-125, -2460.7], [-119.4, -2473.4], [-116.1, -2486.5], [-116.3, -2493.7]]);
const LEFT = -1, RIGHT = 1;   // the blocks and the railway

/* ---- the kerbs ---- [s, the left one, the right one]: two lanes; the bays of the stop (475–552) and of the parked cars (835–921, 1195–1262);
   past the fence of the car park the asphalt goes on to its gate (865–924) */
const EDGES = [[0, -4.5, 4.5], [255, -4.5, 4.5], [285, -4.1, 4.1], [365, -4.3, 4.1], [372, -5, 4.2], [440, -5, 4.2], [460, -4.8, 4.3], [471, -4.9, 4.4], [476, -5, 6], [490, -5, 7], [500, -5, 7.7], [521, -5, 7.8], [530, -5, 6.8], [545, -5, 5.3], [552, -5, 4.5], [560, -5, 4.3], [575, -4.5, 4.3], [790, -4.5, 4.3],
  [800, -4.8, 4.5], [835, -4.8, 4.2], [845, -5.4, 4], [860, -8.8, 3.9], [865, -9, 4.3], [880, -9.5, 15], [889, -10, 16], [900, -10.9, 16], [908, -12, 16], [914, -12.4, 16], [918, -10.4, 16], [921, -8.6, 8], [924, -5.6, 4.6], [926, -4.8, 4.5], [1190, -5, 4.5], [1195, -5, 4.5], [1212, -7.7, 4.5], [1244, -7.7, 4.5], [1250, -6.2, 4.5], [1262, -4.4, 4.5],
  [1280, -4.9, 4.9], [1290, -4.9, 5.5], [1305, -4.9, 6.5], [1310, -4.9, 6.9], [1343, -4.9, 6.9], [1350, -4.8, 6], [1362, -4.5, 4.8], [1375, -4.4, 4], [1560, -4.3, 3.9], [1640, -4.1, 3.7], [1672, -4.1, 3.6], [1680, -4.6, 5], [1685, -4.9, 5.8], [1692.2, -5.8, 7.4]];
const kerb = (side, s) => table(EDGES, s, side < 0 ? 1 : 2);

/* ---- what is raised to the height of a kerb ---- how far off the axis each ends: the walk from the bridge to Zeltkalna iela, the platforms of the three stops */
const flat = (side, from, to, edge, begin) => ({ side, look: ASPH, from, to, edge: [[from, edge], [to, edge]], ...begin && { begin: [[from, begin], [to, begin]] } });
const WALKS = [flat(LEFT, 385.5, 431.5, 6.7), flat(RIGHT, 506.5, 521, 13), flat(RIGHT, 958.5, 973, 8), flat(RIGHT, 973, 984, 10.3), flat(RIGHT, 1310, 1345, 9.7)];
const PK = street(PX, { edges: EDGES, walks: WALKS });
PK.exact = true;   // its kerbs lie off the line of the map: what stands beside the street goes by them

/* The lamps, [s, d, which way the arm reaches: 1 to +d]: on the side of the blocks all along, four old ones of concrete before the garages, the tall one by the footbridge */
const LAMPS = [...[27, 52.3, 77, 102, 127.5, 152.5, 178.5, 204, 230, 255.5].map(s => [s, -5.6, 1]), ...[376, 403, 428, 453, 481, 508, 533].map(s => [s, kerb(LEFT, s) - (s < 431 ? 2.1 : 0.65), 1]), ...[556.5, 580, 601.5, 628.5, 650, 672, 695, 719.5, 742, 775, 814.5].map(s => [s, kerb(LEFT, s) - 0.8, 1]),
  [854, -8.5, 1], [897, -13.4, 1], ...[933.7, 971.4, 1018, 1058, 1098, 1137, 1174].map(s => [s, -5.6, 1]), [1208.5, -8.2, 1], [1255, -6.4, 1], ...[1299, 1336.5, 1372.5, 1410.5, 1433, 1472.5, 1508.5, 1547.5, 1586.5, 1622, 1662.3, 1684.5].map(s => [s, kerb(LEFT, s) - 0.8, 1]),
  [743, 15.8, -1], [1497.5, 8.7, -1], [1534, 8.7, -1], [1566.5, 6, -1], [1609, 6.3, -1]];
PK.lamps = () => LAMPS.map(([s, d, g]) => { const [x, z] = PX.at(s, d), m = PX.mid(s); return [x, z, -m[3] * g, m[2] * g, true]; });

/* ---- the footways ---- level with the ground, of light old asphalt. The map has them: here is where each runs, between its two ends, and how
   wide it is: [the two ends on the map, the (s, d) between them (null: as the map has it), half the width, the colour] */
const ASPHALT = '#8d8982', CONC = '#a5a29a', EARTH = '#857a5f', ROAD = '#5b5b5e', PAVERS = '#a39c90';
const OWN = [
  // on the side of the blocks, from the junction to the bridge and on to Rēzeknes iela, over the mouths of the streets
  [-1058.1, -1137.1, -835.9, -1288, [[6, -7.3], [141, -7.3], [200, -7], [255, -6.9], [271, -6.2]], 1], [-804.1, -1362.5, -783.4, -1440.3, [[372, -6.1], [430, -6.1], [434, -8.4], [438.5, -12]], 0.9], [-790.8, -1402.4, -778.9, -1417.8, null, 0.8], [-783.4, -1440.3, -776.1, -1446.1, null, 1.5],
  [-776.1, -1446.1, -714.9, -1543, [[457, -16.9], [480, -15.8], [523, -14.2], [550, -12.7], [556, -13.6], [560, -18.4]], 1.25], [-714.9, -1543, -708, -1547.8, null, 1.5], [-708, -1547.8, -627.5, -1677.6, null, 1.35], [-627.5, -1677.6, -623.5, -1684, null, 1.35],
  [-541.4, -1844.9, -623.5, -1684, [[907, -17.4], [880, -16.5], [851, -16.3], [846, -14.8], [758, -14.7]], 1.3], [-541.4, -1844.9, -534.6, -1848.8, null, 1.3], [-534.6, -1848.8, -328.9, -2135.9, [[926, -14.9], [1110, -15], [1268, -15]], 1.35], [-328.9, -2135.9, -324.9, -2141.7, null, 1.5],
  [-324.9, -2141.7, -254.2, -2262.7, [[1284, -15], [1311, -15.5], [1345, -16.2], [1400, -16.4]], 1.05], [-254.2, -2262.7, -135.4, -2493.1, [[1428, -15.9], [1530, -15.85], [1590, -15.6], [1600, -17.5], [1620, -19.7], [1640, -21.8], [1658, -23], [1672, -22.7], [1685, -20.3]], 1.1],
  // along the two bays
  [-573.9, -1781.2, -545.5, -1838.7, [[852, -12.2], [860, -10.6], [892, -11.4], [901, -13.3]], 0.8], [-337.5, -2123.7, -371.3, -2076.9, [[1254, -12], [1246, -9.3], [1212, -9.3], [1205, -12]], 0.8],
  // on the side of the railway: to the bridge, on to the bus stop and the crossing behind it, a strip of concrete before the fence of the car park
  [-1052.3, -1123.5, -826.8, -1280.2, [[6, 7.6], [200, 7.5], [262, 7.3]], 0.9], [-793.6, -1358.1, -704.4, -1517.8, [[372, 6.3], [386, 6.95], [440, 6.95], [452, 7.3], [480, 7.7], [500, 9], [507, 9.6], [521, 9.6], [541, 8], [547, 6.8]], 0.85], [-585.2, -1709.9, -547.6, -1791.1, [[782, 5.3], [840, 5], [858, 4.8]], 0.55, CONC],
  // the crossings and what leads to them, to the blocks, to the footbridge and along the platforms
  [-704.4, -1517.8, -711.9, -1522.9, null, 1.5], [-711.9, -1522.9, -718.4, -1527.8, null, 1.3], [-761.8, -1446.1, -753.8, -1442, null, 1.5], [-753.8, -1442, -751.3, -1440.4, null, 1.2], [-591.3, -1721.7, -585.2, -1709.9, null, 1.5], [-596.4, -1734.7, -591.3, -1721.7, null, 1], [-585.2, -1709.9, -582.3, -1686.2, null, 1], [-598.9, -1696.3, -581.8, -1687.4, null, 1.1], [-609.4, -1677.8, -592.2, -1668.7, null, 1.1],
  [-506.5, -1871.8, -521.7, -1867.6, null, 1], [-494, -1871.1, -506.5, -1871.8, null, 1.5], [-484.1, -1882.4, -494, -1871.1, null, 0.9], [-498.7, -1901, -519.4, -1911.9, null, 0.9], [-424.8, -2064.9, -382.3, -2036, null, 1], [-442.7, -1978.2, -430.2, -1969.7, null, 1], [-317.7, -2173.6, -300.5, -2161.3, null, 1.1], [-231.7, -2384, -182.6, -2356.9, null, 1],
  [-300.5, -2161.3, -289.3, -2154.2, null, 1.5], [-289.3, -2154.2, -271.7, -2181.1, null, 0.8], [-487.3, -1916.4, -497.1, -1922.4, null, 1], [-525.4, -1862.2, -529.8, -1865.2, null, 1], [-533, -1851, -528.7, -1864.4, null, 1], [-639.5, -1689.6, -609.3, -1708.3, null, 1], [-603.3, -1753, -585.4, -1757.1, null, 1],
  // trodden over the grass
  ...[[-454.4, -1936.4, -462.9, -1950.2], [-432.2, -1967.1, -471, -1963.6], [-205.4, -2347.7, -198.2, -2329.2], [-277.2, -2221.9, -272.3, -2196.8], [-752.1, -1439.2, -743, -1425.2], [-272.1, -2123, -289.3, -2154.2]].map(q => [...q, null, 0.5, EARTH]),
];
const near = (x, z) => x > -1070 && x < -90 && z > -2510 && z < -1110;
const same = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) ? 1 : e(0, x1, z1) && e(n - 2, x0, z0) ? -1 : 0; };
// a mapped line l (pts: flat x, z pairs) takes its place here; false: it is not laid
function pkWalk(l) {
  const p = l.pts, n = p.length; if (l.cls !== 6 || l.lay !== undefined || !near(p[0], p[1]) || !near(p[n - 2], p[n - 1])) return true;
  for (const [x0, z0, x1, z1, M, hw, col = ASPHALT] of OWN) {
    const g = same(p, x0, z0, x1, z1); if (!g) continue;
    l.lay = FLAT; l.col = col; l.hw = hw;
    if (M) { const Q = PX.way([PX.along(x0, z0), ...M, PX.along(x1, z1)]).slice(1, -1).map(q => PX.at(...q)), A = [[x0, z0], ...Q, [x1, z1]]; l.pts = (g > 0 ? A : A.reverse()).flat(); }
    return true;
  }
  return true;
}

/* ---- the roofed car park "pik" ---- [s, d] of the corners of its roof, from the street end by the footbridge round: along the street, the far
   gable, the back; the height of the eaves and of the ridge; how far apart its columns stand */
const SHED = { front: [[794.5, 9.6], [889.4, 23.2]], deep: 18.9, eaves: 4.6, ridge: 7.3, step: 6.3 };
/* ---- the car wash by Zeltkalna iela ---- its roof, [s, d] of the corners: of the side to the street, of the side to the drive, the far one, the fence */
const WASH = { roof: [[416.9, -25.5], [422.6, -22.6], [429.5, -36.7], [423.6, -39.7]], under: 3, top: 3.9 };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/* What is paved besides, level with the ground, the carriageways over it: [the points (s, d), half the width, the pattern, the colour] */
const front = e => SHED.front.map(([s, d]) => [s - e * 0.142, d + e * 0.99]);   // the front of the car park, e metres into it
const PATHS = [
  // the paths over the grass that the map lacks
  [[[1078.5, 4], [1078.5, 13]], 0.9, FLAT, ASPHALT], [[[1029.3, -15], [1029.3, -4.3]], 0.9, FLAT, ASPHALT], [[[1343.8, -16], [1343.8, -4.5]], 1.1, FLAT, ASPHALT], [[[1525, -15.6], [1525, -4]], 0.9, FLAT, ASPHALT],
  // the yard of the car park: under its roof, between it and the fence, at its two ends
  [front(9.45), 9.7, BRICK, PAVERS], [[[796, 8.4], [814, 10.9]], 1.5, BRICK, PAVERS], [[[812, 9.3], [888.6, 20.3]], 2.9, BRICK, PAVERS], [[[846, 9.3], [868, 12.6]], 2.6, BRICK, PAVERS], [[[787.3, 7], [787.3, 28]], 6.3, BRICK, PAVERS], [[[895, 17], [895, 42]], 5.4, BRICK, PAVERS],
  // before the pumping station
  [[[1288.6, 10], [1288.6, 22]], 7.3, BRICK, PAVERS],
  // the car wash: its floor and the asphalt round it
  [[mix(WASH.roof[0], WASH.roof[1], 0.5), mix(WASH.roof[3], WASH.roof[2], 0.5)], 4.2, FLAT, CONC], [[[428.5, -20.5], [437, -38]], 5.2, FLAT, ROAD], [[[413.6, -26.5], [420.5, -42]], 2.6, FLAT, ROAD], [[[413.6, -24.4], [422, -20.4], [434.5, -19]], 2.3, FLAT, ROAD], [[[420, -42.6], [440, -42]], 2.6, FLAT, ROAD],
];
const pkPaths = () => PATHS.map(([pts, hw, lay, col]) => ({ cls: 6, pts: PX.way(pts).flatMap(([s, d]) => PX.at(s, d)), hw, lay, col }));

// the crossings: painted, and the places where a footway comes to the street and nothing is painted
const CROSSINGS = [[2.3, 0], [458.4, 0], [549.4, 0], [779.2, 0], [957.9, 0], [1310.3, 0], [446.6, -18.9], [568, -16.6], [1276, -14.6]].map(([s, d]) => [...PX.at(s, d), true])
  .concat([[728.5, -15.2], [916, -15.6], [735, 0], [757, 0], [928, 0], [983, 0], [1038, 0], [1075, 0], [1160, 0], [1355, 0], [1420, 0], [1507, 0], [1539, 0]].map(([s, d]) => [...PX.at(s, d), false]));
/* The markings, [the points (s, d), half the width, [dash, gap]]: the line in the middle, whole before the crossings; where one gives way */
const DASH = [2, 4], YIELD = [0.5, 0.35], MID = -0.05;
const SOLID = [[5, 25], [434, 454], [462, 482], [526, 546], [553, 573], [756, 774], [785, 804], [935, 955], [961, 981], [1287, 1307], [1314, 1334], [1668, 1690]], BROKEN = [[25, 282], [368, 434], [482, 526], [573, 756], [804, 935], [981, 1287], [1334, 1668]];
const line = (a, b, d, dash, hw = 0.06) => [[[a, d], [b, d]], hw, dash];
const STROKES = [...SOLID.map(([a, b]) => line(a, b, MID)), ...BROKEN.map(([a, b]) => line(a, b, MID, DASH)), line(431, 453, -5.2, YIELD, 0.16), line(555, 576, -5, YIELD, 0.16), line(1264, 1283, -4.9, YIELD, 0.16)];
const pkStrokes = () => STROKES.map(([pts, hw, dash]) => ({ p: PX.way(pts).flatMap(([s, d]) => PX.at(s, d)), hw, dash }));

/* The trees: [s, d, the radius of the crown, height, the kind: 1 broad-leaved, 2 a birch, 4 a bush], those the lidar of the city does not have: the
   young row before the junction, the birches before house 13, the young limes along the blocks, what grows wild before the garages */
const row = (d, r, h, S) => S.map((s, i) => [s, d, r + 0.15 * (i % 3), h + 0.35 * (i * 7 % 3)]);
const TREES = [...row(-17, 1.4, 4.2, [7, 13.5, 20, 25, 33, 39, 44, 51, 56, 62, 69, 75, 80.5, 93, 99, 104, 136.5, 161.5, 168, 175, 187.5, 193.5, 205.5, 212, 231]), [779.5, -9.6, 1.5, 4.2], [809.5, -10.5, 1.3, 3.6], [820.5, -12.2, 1.2, 3.4],
  ...[[843, -21], [849, -19.8], [855, -21.3], [866, -20.3], [870.5, -21.5], [883.5, -20.6], [894, -21]].map(([s, d], i) => [s, d, 2.3 + 0.2 * (i % 3), 13 + 1.1 * (i * 5 % 4), 2]),
  ...row(-9, 1.3, 4, [1026, 1049, 1054, 1060, 1070, 1082, 1110, 1148, 1154, 1166, 1173, 1189]), ...row(-10.2, 1.3, 3.8, [1088, 1094, 1177.5, 1184, 1195, 1202]), ...row(-12.3, 1.5, 4.6, [985.5, 1003, 1014]), [995, -18.2, 2.6, 8], [1364, -21, 2, 6.5], [1435, -18.6, 1.8, 6],
  [544, 12.6, 2.4, 8], [600, 16, 2.6, 9], [625, 17, 3.2, 11], [759.6, 7.6, 1.6, 4.6], [908, 17.6, 4.4, 11], [964, 11.3, 2.2, 8], [984.5, 11.6, 2.4, 9], [1073, 13, 2, 7], [1086, 9, 1.8, 6], [1137, 7, 1.6, 5.5], [1181, 12, 2.2, 8], [1229, 13, 2, 7], [1234, 13, 2.2, 7.5], [1239, 13, 2, 7], [1247, 12, 2.2, 7.5], [1353, 12, 2.4, 8], [1369, 20, 2.4, 8], [1389, 8, 1.8, 6], [1396, 16, 2.4, 8],
  ...[1603, 1609, 1615.5, 1628.5, 1635, 1641.5, 1648, 1654, 1667.5, 1679].map((s, i) => [s, -12.5, 0.9 + 0.1 * (i % 2), 1.5 + 0.12 * (i % 3), 4]), ...[[412, -18.8], [414.5, -18.2], [417, -19], [436, -31.5], [439, -31.8]].map(([s, d], i) => [s, d, 0.6, 1.1 + 0.5 * (i % 2), 4])];
const PK_TREES = TREES.map(([s, d, r, h, type = 1]) => [...PX.at(s, d), type, r, h]);

/* The small things, where the photographs show them (src/landmarks/street-things.js). The signs: [s, d, what from the top down, where their
   faces look: 1 to those who come from the junction with Vidzemes iela, −1 to those who come from Rēzeknes iela, 'l' to the blocks, 'r' to the railway] */
const look = (s, f) => { const [, , ux, uz] = PX.mid(s), [x, z] = f === 1 ? [-ux, -uz] : f === -1 ? [ux, uz] : f === 'l' ? [uz, -ux] : [-uz, ux]; return Math.round((Math.atan2(x, -z) * 180 / Math.PI + 360) % 360); };
const SIGNS = [[413, 5.1, 'main', 1], [438.5, -13.6, 'yield', 'l'], [452.5, -14.6, 'walk', 'l'], [454.8, 5.2, 'walk', 1], [461.8, -5.6, 'walk', -1], [478, 7.2, 'nostop', 1], [546, 6.2, 'walk', 1], [552.6, -5.7, 'walk', -1], [558.8, -11.2, 'yield', 'l'], [574, -5.5, 'main', -1], [771.8, 5.1, 'walk', 1], [787, -5.3, 'walk', -1], [780.6, 6.2, 'yield', 'r'], [829.6, 5.8, 'yield', 'r'],
  [954.6, 5.3, 'walk', 1], [961.2, -5.6, 'walk', -1], [1266, -9.4, 'yield', 'l'], [1287, -5.7, 'main', -1], [1306.2, 7.4, 'walk', 1], [1313.8, -5.7, 'walk', -1]].map(([s, d, what, f]) => [s, d, what, look(s, f)]);
const BINS = [[514.6, 11.8], [1051.5, -17.3], [1372.5, -18.5]];
const CABINETS = [[405.8, -12.3, 0.45, 1.55], [407.3, -12, 0.4, 1.3], [560, -14, 0.45, 1.5]];
const BENCHES = [[510.2, 12.1, -1], [512.8, 12.1, -1], [1053.3, -17.5, 1], [1521.8, -18.8, 1], [1569.8, -18.7, 1]];   // [s, d, which way one looks from it: 1 to +d]
const CONTAINERS = [[919.6, 17.6, '#1f56a8'], [1689.4, -16.4, '#2f7a46', 1]];   // [s, d, the colour, a bell for glass]
const MASTS = [[426.8, -9.6], [428.4, -8.3], [430, -10.3]];   // the three bare flagpoles before the car wash
const POSTER = [661, -9.2];   // the advertisement in its dark red frame, across the street
// the hoovers of the car wash, its pay machine and the one for coffee: [s, d, half its sides along and across, height, the colour]
const PUMPS = [[433.4, -26.6, 0.45, 0.4, 1.9, '#b4b8ba'], [434.9, -25.3, 0.95, 0.4, 2.1, '#2f8f8b'], [437, -23.9, 0.7, 0.45, 2.6, '#e9e7e1']];
/* Where the stops are, in place of what the rule of src/transit/stops.js gives: the stop of the feed (x, z), its shelters */
const STOPS = [{ stop: [-713.9, -1470.9], at: [PX.at(517.4, 11.2)] }, { stop: [-478.7, -1867.9], at: [PX.at(978.3, 9.2)] }, { stop: [-271.6, -2166.5], at: [PX.at(1339.6, 8.7)] }];

// the columns of the roof of the car park, [s, d]: two rows at its edges and one under the ridge
const shedPosts = () => { const [a, b] = SHED.front, L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round((L - 1.2) / SHED.step); return [0.5, SHED.deep / 2, SHED.deep - 0.5].flatMap(e => Array.from({ length: n + 1 }, (_, i) => mix(...front(e), (0.6 + (L - 1.2) * i / n) / L))); };
// the posts of the car wash: along both its long sides, five in each
const washPosts = () => { const [a, b, c, e] = WASH.roof; return [[a, e], [b, c]].flatMap(([p, q], k) => [0.03, 0.27, 0.5, 0.73, 0.97].map(t => mix(mix(p, q, t), mix(k ? a : b, k ? e : c, t), 0.05))); };
// the walls between its bays and at its end to the street: [from (s, d), to (s, d)]
const washWalls = () => { const [a, b, c, e] = WASH.roof; return [0.03, 0.27, 0.5, 0.73].map((t, i) => [mix(mix(a, e, t), mix(b, c, t), 0.06), mix(mix(a, e, t), mix(b, c, t), i ? 0.8 : 0.94)]); };

// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const pkSolids = () => [...CABINETS.map(([s, d, w, h]) => [s, d, w, 0.24, h]), ...BINS.map(([s, d]) => [s, d, 0.05, 0.26, 0.63]), ...BENCHES.map(([s, d]) => [s, d, 0.9, 0.25, 0.45]), ...CONTAINERS.map(([s, d]) => [s, d, 0.68, 0.55, 1.3]), ...PUMPS.map(([s, d, a, b, h]) => [s, d, a, b, h])]
  .map(([s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...PX.at(s - k, d), ...PX.at(s + k, d), half, h]; })
  .concat([[...PX.at(POSTER[0], POSTER[1] - 0.6), ...PX.at(POSTER[0], POSTER[1] + 0.6), 0.1, 2.7]], washWalls().map(([a, b]) => [...PX.at(...a), ...PX.at(...b), 0.06, 2.3]),
    shedPosts().map(([s, d]) => [...PX.at(s - 0.01, d), ...PX.at(s + 0.01, d), 0.2, SHED.eaves]), washPosts().map(([s, d]) => [...PX.at(s - 0.01, d), ...PX.at(s + 0.01, d), 0.09, WASH.under]));
// the lamps of the streets that cross it stand neither on its carriageway nor on its footways, those of the yards not under the roof of the car park
const WAYS = OWN.filter(q => q[6] === undefined).map(([x0, z0, x1, z1, M, hw]) => ({ hw, p: M ? [[x0, z0], ...M.map(q => PX.at(...q)), [x1, z1]] : [[x0, z0], [x1, z1]] }));
const onWay = (x, z) => WAYS.some(({ p, hw }) => p.some(([ax, az], i) => { if (!i) return false; const dx = p[i - 1][0] - ax, dz = p[i - 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t) < hw + 0.2; }));
const underRoof = (s, d) => { const [a, b] = SHED.front, t = (s - a[0]) * 0.99 + (d - a[1]) * 0.142, e = (d - a[1]) * 0.99 - (s - a[0]) * 0.142; return t > -1 && t < Math.hypot(b[0] - a[0], b[1] - a[1]) + 1 && e > -1 && e < SHED.deep + 1; };
const pkNoLamp = (x, z) => { if (!near(x, z)) return false; const [s, d] = PX.along(x, z); return s > 1 && s < PX.length && d > kerb(LEFT, s) - 0.4 && d < kerb(RIGHT, s) + 0.4 || underRoof(s, d) || onWay(x, z); };

export { BENCHES, BINS, CABINETS, CONTAINERS, CROSSINGS, EDGES, LAMPS, LEFT, MASTS, OWN, PATHS, PK, PK_TREES, POSTER, PUMPS, PX, RIGHT, SHED, SIGNS, STOPS, STROKES, TREES, WALKS, WASH, pkNoLamp, pkPaths, pkSolids, pkStrokes, pkWalk, shedPosts, washPosts, washWalls };
