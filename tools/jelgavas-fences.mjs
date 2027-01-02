import { J, JE, LEFT, RIGHT, WALKS } from '../src/landmarks/jelgavas-street.mjs';
import { table } from '../src/landmarks/street-plan.mjs';

/* The fences of Jelgavas iela, off the pictures of Mapillary (2016–2024) laid on the lines of its houses and walks: what fills them, how
   high, their colour, piers and plinths. They go to YARDS.schoolWorks of yards.js with the other runs set by hand (tools/school-hand.js),
   and the front gardens of tools/fences.mjs give way to them.
   row: [from s, to s, kind, height, colour, pier, plinth], along the back of the walk; free: the same with its places [(s, d)…] in place of from and to.
   s along the street, d off its axis, + to the south-west (src/landmarks/jelgavas-street.mjs) */
const CONC = ['plaster', '#a29f98', 0.1], LOW = [0.35, 'plaster', '#8f8b84'], SILL = [0.2, 'plaster', '#8f8b84'], BLACK = '#26292a', TAN = ['block', '#b3a07c', 0.24], GREY = ['block', '#8a8680', 0.24], BROWN_BLOCK = ['block', '#6f5a4a', 0.24], CREAM = ['brick', '#d8c49a', 0.24], WHITE = ['brick', '#dcd8ce', 0.24], OCHRE = ['plaster', '#c29a4a', 0.24], RED_BRICK = ['brick', '#a04a30', 0.24], STADIUM = ['block', '#a98f5e', 0.24];
const LEFT_ROWS = [
  [60.3, 63.5, 'sheet', 1.9, '#7a2d28', CONC], [83.5, 86.5, 'sheet', 1.9, '#8a3a30', CONC], [86.5, 104, 'sheet', 1.9, '#4a2226'], [133.5, 142.5, 'sheet', 1.9, '#6b2a24'], [142.5, 160, 'boards', 1.6, '#7f8a6e'], [175, 180, 'sheet', 1.5, '#7d3a2e', CONC], [200, 203.6, 'sheet', 1.9, '#6b2430'], [205.3, 212, 'boards', 1.5, '#6f6a50'], [212, 213.8, 'sheet', 1.5, '#7fa03a'],
  [248, 272.5, 'sheet', 1.7, '#2c2624', BROWN_BLOCK, [0.4, 'block', '#6f5a4a']], [272.5, 276, 'pickets', 1.6, '#4f7a4a', CONC], [277, 299.5, 'pickets', 1.5, '#4a2a26', CONC, LOW], [306, 309, 'sheet', 1.5, '#a9a294', CONC], [309, 322, 'pickets', 1.5, '#2f2522', CONC],
  // the wall of the stadium Lokomotīve, with bars on it, and bars between its piers
  [371.5, 430, 'bars', 2.4, '#a9aeae', null, [1.9, 'block', '#a98f5e']], [430, 484, 'bars', 1.9, '#a9aeae', STADIUM, [0.4, 'block', '#a98f5e']], [484.4, 489.6, 'bars', 2, '#8f9595', STADIUM], [490, 541, 'bars', 1.9, '#a9aeae', STADIUM, [0.4, 'block', '#a98f5e']], [549.5, 571.5, 'bars', 2.4, '#a9aeae', null, [1.9, 'block', '#a98f5e']],
  [622.6, 627.3, 'sheet', 2, '#7a2026', ['plaster', '#dcd8d0', 0.24]], [643, 653, 'sheet', 1.7, '#3a2a22', TAN],
  // the low wall of the park of the house of culture, open at its steps
  [731, 747, 'stone', 0.7, '#b5a684'], [750, 765, 'stone', 0.7, '#b5a684'], [777.5, 806, 'stone', 0.7, '#b5a684'], [809, 819, 'stone', 0.7, '#b5a684'],
  [971, 977, 'boards', 2, '#4b3a30'], [977, 993, 'boards', 1.5, '#8d877a'], [1008, 1013.3, 'sheet', 1.7, '#0f5c3c'], [1013.5, 1040.5, 'boards', 1.7, '#4f8a62'], [1040.5, 1063.8, 'sheet', 1.8, '#5a322c', CONC, [0.6, 'plaster', '#b9b09c']], [1112.5, 1122.5, 'sheet', 1.8, '#3f2b25', CREAM, [0.4, 'plaster', '#5a5650']],
  [1155, 1157.8, 'sheet', 2, '#d3d3cf'], [1173.6, 1178.5, 'boards', 1.6, '#7d5f4c'], [1179, 1186, 'pickets', 1.2, '#7a6a58'], [1223.4, 1231, 'slats', 1.5, '#6e352c', ['plaster', '#dcd8d0', 0.16]], [1231, 1241, 'bars', 1.6, BLACK, RED_BRICK, [0.35, 'brick', '#a04a30']], [1241.5, 1252.5, 'sheet', 1.7, '#7d1f34', ['plaster', '#cfcdc6', 0.2]],
  [1265.7, 1274, 'sheet', 1.7, '#0f7a4c'], [1278, 1296, 'sheet', 2, '#b4bcc0'], [1330, 1366, 'pickets', 1.4, '#4f6b52', CONC], [1366, 1373, 'sheet', 1.9, '#2f6a45'], [1373.5, 1383, 'sheet', 1.5, '#0f5c48', null, LOW], [1383, 1409, 'sheet', 1.5, '#4f2f2c', null, LOW], [1409, 1426, 'bars', 1.5, BLACK, GREY, LOW], [1426, 1432, 'sheet', 1.5, '#5a4338', TAN],
  [1432, 1454, 'pickets', 1.5, '#5a4338', TAN, LOW], [1455.5, 1459.5, 'sheet', 1.8, '#5d2b28'], [1460, 1482, 'slats', 1.4, '#6f3d28', CONC, LOW], [1490, 1516, 'chain', 1.4, '#8d9290', CONC], [1523, 1530, 'sheet', 1.5, '#58b895'], [1541, 1549, 'pickets', 1, '#4f7a4a'], [1549, 1572, 'sheet', 1.6, '#8a5a3c', ['plaster', '#d8ceb8', 0.24]], [1572, 1592, 'pickets', 1.6, '#b39a90', ['plaster', '#6b5448', 0.14]],
  [1592, 1599, 'sheet', 1.7, '#6b4438'], [1599, 1615, 'pickets', 1.5, '#4a332b', CONC], [1615.3, 1636, 'sheet', 1.8, '#2a1f1b', WHITE], [1712, 1780, 'boards', 2, '#5f574f'], [1780, 1826, 'boards', 1.9, '#8f8678'],
];
const RIGHT_ROWS = [
  [139, 142.5, 'boards', 1.7, '#5a4636'], [142.5, 145.3, 'sheet', 1.8, '#8d9294'], [162.4, 180, 'sheet', 1.6, '#22302a', CONC], [182, 187.5, 'sheet', 1.8, '#22302a'], [187.5, 194, 'sheet', 1.9, '#7a3428'], [194, 207, 'euro', 1.5, '#a5a29a'], [209.5, 216.5, 'sheet', 2, '#5a1f26'],
  [297.5, 303, 'boards', 1.8, '#5a4636'], [303, 306.3, 'sheet', 1.9, '#6b6f73'], [316, 336, 'bars', 1.7, BLACK, GREY], [735.6, 742.5, 'sheet', 2, '#3a2a22'], [742.5, 749, 'sheet', 1.9, '#4a342a', OCHRE], [749, 774, 'sheet', 1.8, '#4a342a', OCHRE, [0.5, 'plaster', '#a58a58']], [774, 806, 'bars', 1.8, '#b9a468', GREY, LOW],
  [875, 888, 'bars', 1.6, '#dcdcd8'], [904.5, 911, 'pickets', 1.5, '#e4e2dc'], [911, 915, 'boards', 1.8, '#c29a4a', GREY], [930, 934, 'boards', 1.8, '#c29a4a', GREY], [934, 946, 'sheet', 2, '#2b2422'], [980, 986.6, 'sheet', 2, '#6f7f8c'],
  // the painted wall of the sports ground (its pictures: src/landmarks/jelgavas.js)
  [1004.6, 1022, 'plaster', 2.4, '#3f6fae'], [1022, 1033, 'plaster', 2.4, '#4f9a5a'], [1033, 1041, 'plaster', 2.4, '#2f5a48'], [1041, 1051, 'plaster', 2.4, '#4a7fc0'], [1051, 1064, 'plaster', 2.4, '#4fa8b0'],
  [1118, 1128, 'sheet', 2, '#c6cac9'], [1167.5, 1171.5, 'sheet', 1.8, '#5a4338'], [1171.5, 1179.8, 'euro', 1.7, '#c9c0a8'], [1255, 1259, 'sheet', 2, '#26282a'], [1259, 1264.5, 'plaster', 2.2, '#e6e4de'], [1284, 1287.5, 'bars', 1.7, BLACK, ['brick', '#9c5a40', 0.3], [0.5, 'brick', '#9c5a40']], [1308.5, 1315, 'slab', 2.1, '#8f8b82'], [1315, 1327, 'bars', 1.9, BLACK, TAN],
  [1385, 1408, 'bars', 1.9, BLACK, ['brick', '#b98a58', 0.3], LOW], [1408, 1441, 'slab', 2.1, '#8f8b82'], [1441, 1446, 'sheet', 2.1, '#c29a5a'], [1483.4, 1492.5, 'sheet', 2, '#8d979c'], [1497.5, 1556, 'slab', 2, '#9a968c'], [1626, 1632, 'boards', 1.8, '#6b6156'], [1741, 1816, 'slab', 2.2, '#9a968c'], [1816, 1823, 'sheet', 2, '#c0c6c8'],
];
const FREE = [
  ['sheet', 1.9, [[1264.5, 9.6], [1264.5, 11.4], [1283, 11.4]], '#c0c6c8'], ['bars', 1.8, [[1311, 9.9], [1311, 23.6], [1309, 47.3]], BLACK], ['panel', 2.5, [[1835, 77.2], [1834, 24]], '#b5b2a8'],
  // past Stiklu iela: the white panels of the works, the white wall of house 2A with its bars, the yard of the oil depot, the walls behind the asphalt of the lots
  ['panel', 1.9, [[1881, -13], [1930, -12.6], [1976, -12.2]], '#c9c8c2'], ['bars', 1.9, [[2004.5, -11.6], [2009.5, -11.5]], '#3f6a9f'], ['panel', 1.9, [[2012, -11.4], [2034, -11]], '#c9c8c2'], ['bars', 1.9, [[2034, -11], [2073, -10.7], [2103, -10.4]], '#7a5a48', null, [1.3, 'plaster', '#e0ded6']], ['bars', 1.9, [[2123.5, -10.4], [2144, -10.3]], '#7a5a48', null, [1.3, 'plaster', '#e0ded6']],
  ['weld', 1.5, [[2190, -16.6], [2209.5, -16.6]], '#dcdcd8'], ['weld', 1.6, [[2228, -10.3], [2290, -10.3], [2340, -10.4]], '#7a5a48', CONC], ['plaster', 2, [[2474, -18], [2500, -18.2]], '#c9c3ae'], ['plaster', 1.9, [[2525, -18], [2556, -18]], '#c9c3ae'], ['bars', 1.7, [[2572, -18.8], [2596, -18.6]], '#7a756c'],
  // the front garden of the works of the heating pipes
  ['block', 0.5, [[9.5, 17.2], [20.5, 17.2]], '#a89a80'],
];
// the railings of steel tube: [side, the places [s, how far beyond the kerb]…]
const RAILS = [[LEFT, [9.5, 0.4], [20, 0.4], [35.3, 0.4]], [RIGHT, [25, 0.5], [30, 0.5], [35.4, 0.5]], [RIGHT, [40, 0.5], [47, 0.5]], [RIGHT, [49, 0.5], [76, 0.5], [103, 0.5]]];
// the hedges: [clipped or free, height, [(s, d)…], width]
const HEDGE = [['free', 1.6, [[322.5, -11.5], [334, -11.5]], 1.2], ['clip', 1.8, [[317, 11.2], [333, 11.2]], 0.7], ['clip', 1.1, [[400, 12.6], [436, 12.6], [471, 12.6]], 0.9], ['clip', 1.1, [[516, 12.6], [550, 12.6], [581, 12.6]], 0.9]];

const back = (side, s) => { const w = WALKS.find(w => w.side === side && s > w.from - 2 && s < w.to + 2); return side * (table(w.edge, s) + 0.14); };   // the back of the walk, a hand beyond it
const row = side => ([a, b, kind, h, colour, pier, plinth]) => { const E = WALKS.filter(w => w.side === side).flatMap(w => w.edge.map(e => e[0])).filter(s => s > a + 1 && s < b - 1); return [kind, h, [a, ...E, b].map((s, i, all) => [s, back(side, i ? s - 0.01 : s + 0.01)]), colour, pier, plinth]; };
const ROWS = [...LEFT_ROWS.map(row(LEFT)), ...RIGHT_ROWS.map(row(RIGHT)), ...FREE];
const flat = pts => J.way(pts).flatMap(([s, d]) => J.at(s, d).map(v => Math.round(v * 10) / 10));
const jeFences = () => ROWS.map(([kind, h, pts, colour, pier, plinth]) => { const r = [kind, h, flat(pts), colour]; if (pier || plinth) r.push(pier || null); if (plinth) r.push(plinth); return r; })
  .concat(RAILS.map(([side, ...pts]) => ['frame', 0.95, flat(pts.map(([s, d]) => [s, JE.kerbAt(side, s) + side * d])), '#a3a8aa']));
const jeHedges = () => HEDGE.map(([kind, h, pts, w]) => [kind, h, flat(pts), w]);
/* what ran here before along the boundaries of the map and goes for them, by its first point: the fences of the works, of the city, those set by
   tools/fences.mjs; the pictures show others */
const JE_OUT = [[1454.9, 1405.9], [1535.3, 1502.7], [1728.7, 1616.6], [1568.3, 1526.2], [1155.2, 1232.2], [1094, 1173.4], [1068.1, 1148.5], [1014.1, 1096.6], [924.1, 1010.2], [1259.2, 1417.3], [1435.6, 1434.2]], JE_OUT_SCHOOL = [[874.8, 936], [877.8, 939], [877.3, 938.5]];
const JE_OUT_CITY = [[697.5, 796.9], [399.2, 481.7], [373.6, 462.4], [332.4, 421.3], [291.5, 385.2], [602.5, 707], [608.1, 712.4], [332.9, 421.8], [606.5, 710.8]];

export { HEDGE, JE_OUT, JE_OUT_CITY, JE_OUT_SCHOOL, RAILS, ROWS, jeFences, jeHedges };
