import { ASPH, BRICK, FIELD, FLAT, axis, road } from './street-plan.mjs';

/* ---- Viestura iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/viestura-data.mjs): the carriageways, the strips between them
   with their walks, the walks at the houses, the trees, the lamps, the signs, the markings. Read off the orthophoto of LGIA (0.25 m a
   pixel) and Mapillary pictures of 2019–2025; the tools are described in docs/city-places.md, "Viestura iela". Numbers only: no
   drawing and no imports from the city, so that the streets (src/world/streets.js), the trees (src/world/trees.js), the server and
   the tests read the same.

   A place on the street is (s, d): s metres along it from 18. novembra iela to the roundabout of Kandavas iela, northwards; d metres
   off the axis, + to the right, east, the side of the even numbers. The traffic to the north has the whole street to itself between
   Raiņa and Krišjāņa Valdemāra iela and from Saules iela on; elsewhere a second carriageway leads back south, west of it. */
const VI = axis([[-700, 1707], [-721.8, 1655.9], [-757.6, 1598.7], [-866, 1424], [-916, 1334], [-980, 1240], [-1033, 1150], [-1088.6, 1045.7], [-1140.3, 957.7], [-1162, 923.9], [-1234.2, 810.7], [-1253.9, 776.2]]);

/* The kerbs, [s, the west one, the east one]. NORTH: with the pocket of the buses before the bus station (488–521). SOUTH: with the
   places for cars before the clinic, along the kerb (102–115) and aslant (126–201), and those before the Palace of Culture (589–611) */
const NORTH = [[23, 0.2, 7], [45, -1.6, 5.2], [58, -2.2, 4.4], [205, -2.2, 4.4], [214, -1.2, 5.3], [228, 0, 6.4], [318, 0, 6.4], [334, -0.8, 5.8], [350, -1.5, 5], [380, -2, 4.5], [420, -2.2, 4.4], [436, -2.5, 4.2], [450, -2.5, 4.3], [465, -2, 5], [480, -1.2, 5.7],
  [485.5, -0.85, 5.9], [488, -0.7, 8], [500, 0.4, 8.2], [515, 1, 8.4], [521, 1.3, 8.5], [526, 1.6, 6.9], [540, 2.2, 7.3], [552, 2.9, 8.3], [560, 3.2, 8.5], [640, 3.2, 8.6], [655, 3.3, 9.7], [674, 2.2, 8.6], [693, 1.2, 7.5], [712, 0, 6.4], [730, -1, 5.4], [749, -2.1, 4.4],
  [768, -3.9, 3.9], [830, -4, 4], [870, -3.9, 3.6], [885, -3.8, 3.1], [1049, -3.8, 3.2]];
const SOUTH = [[23, -12, -4.5], [43, -15.4, -7.8], [52, -17, -10], [60, -17, -10.6], [66, -15.4, -10.6], [71.5, -13.8, -10.4], [73.5, -13.4, -6.9], [84, -12.8, -6.8], [100, -12.8, -6.8], [102, -15.4, -6.8], [115.5, -15.4, -6.8], [117.5, -12.8, -6.8], [123.5, -12.8, -6.8], [126, -18.3, -6.8],
  [140, -18.3, -7.3], [160, -18.3, -8.6], [201, -18, -8.4], [204, -13.6, -8.3], [218, -13.4, -7.2], [327, -12.5, -5.8], [333, -12.6, -6], [342, -12.8, -6.3], [365, -13.6, -6.9], [385, -14, -7.3], [415, -15, -7.9], [436, -15.2, -8.3], [447, -13.6, -8.2], [475, -12.9, -6.9], [495, -12.5, -5.6], [510, -12, -4.9],
  [530, -10.7, -3.3], [537, -10.2, -2.9], [546, -9.9, -3], [556, -9.5, -3.2], [587, -9.5, -3.2], [589, -11, -3.2], [611, -11, -3.2], [613, -9.6, -3.2], [650, -9.8, -3.3]];

/* The walks: [side, from s, to s, where it begins off the axis (0: at the kerb), where it ends, the look, the same two at its other end]:
   the strip between the carriageways too, where it is paved from kerb to kerb: of round cobbles from the turning place to Raiņa iela */
const WALKS_N = [
  [-1, 53, 61.5, 0, 10.5, BRICK], [-1, 83.6, 125, 0, 6.7, FIELD], [-1, 125, 160, 0, 6.7, FIELD, 0, 8.5], [-1, 160, 205.5, 0, 8.5, FIELD, 0, 8.2], [-1, 205.5, 217, 0, 8.2, BRICK, 0, 7.8],
  [-1, 220, 318, 0, 4.7, BRICK, 0, 4.2], [-1, 330, 338, 0, 6, BRICK], [-1, 415, 428, 0, 7.8, BRICK], [-1, 437, 447, 0, 8.2, BRICK], [-1, 533.5, 545, 0, 3, BRICK], [-1, 544, 555, 0, 3.1, BRICK], [-1, 636.5, 651, 0, 3.2, BRICK],
  [-1, 652, 674, 0, 1.3, BRICK, 0, 2.2], [-1, 674, 703, 0, 2.2, BRICK, 0, 3.4], [-1, 703, 728, 0, 3.4, BRICK, 0, 4.4], [-1, 728, 755.5, 0, 4.4, BRICK],
  [-1, 767, 790, 0, 7, ASPH], [-1, 790, 808, 0, 8.6, ASPH], [-1, 808, 838, 0, 7, ASPH], [-1, 838, 868, 0, 10, ASPH, 0, 7], [-1, 873, 897, 0, 7, BRICK], [-1, 912, 966.5, 0, 7.2, BRICK], [-1, 981, 1049, 0, 4.9, BRICK],
  [1, 53, 96, 0, 7.4, BRICK], [1, 96, 117.5, 0, 9.4, BRICK], [1, 129, 134, 0, 6.4, FIELD], [1, 129, 208, 6.4, 9.6, BRICK], [1, 208, 215, 0, 9.6, BRICK],
  [1, 219, 230, 0, 9.4, BRICK], [1, 230, 314, 7.7, 9.6, BRICK, 8.2, 11], [1, 314, 323, 0, 11, BRICK], [1, 331, 337, 0, 10.9, BRICK], [1, 337, 417, 7.8, 10.7, ASPH, 6.1, 8.6], [1, 417, 432, 0, 8.6, BRICK],
  [1, 453, 486, 0, 9.3, BRICK], [1, 486, 543, 0, 12, BRICK], [1, 546, 568, 0, 13, BRICK], [1, 577.5, 648, 0, 14, BRICK, 0, 15],
  [1, 652, 676, 0, 12.8, BRICK], [1, 676, 706, 0, 11.7, BRICK], [1, 706, 755.5, 0, 11, BRICK, 0, 10.2], [1, 767, 790, 0, 7.9, BRICK], [1, 790, 848, 0, 7.5, BRICK, 0, 7], [1, 848, 868, 0, 7.4, BRICK], [1, 873, 897, 0, 8, BRICK],
  [1, 912, 1012, 0, 5.3, BRICK], [1, 1012, 1049, 0, 9.2, BRICK],
];
const WALKS_S = [
  [-1, 45, 58.5, 0, 18.5, BRICK], [-1, 45, 126, 18.5, 23.2, BRICK], [-1, 117.8, 123.2, 0, 18.5, BRICK], [-1, 126, 200.5, 0, 23.2, BRICK], [-1, 200.5, 214, 18.3, 23.2, BRICK], [-1, 203.8, 211, 0, 18.3, FIELD], [-1, 211, 214, 0, 18.3, BRICK],
  [-1, 330, 337, 0, 19.5, BRICK], [-1, 337, 361, 15.3, 19.5, ASPH], [-1, 370, 384, 0, 15.5, ASPH], [-1, 384, 400, 0, 17.6, ASPH], [-1, 400, 433, 0, 20.4, ASPH],
  [-1, 440, 447, 0, 20.8, BRICK], [-1, 447, 500, 0, 15.4, FIELD, 0, 14.2], [-1, 447, 500, 15.4, 20.8, BRICK, 14.2, 18.9], [-1, 500, 530, 0, 14.2, FIELD, 0, 12.4], [-1, 500, 530, 14.2, 17.6, BRICK, 12.4, 16], [-1, 530, 543, 0, 16, BRICK],
  [-1, 547, 556, 0, 16.2, BRICK], [-1, 556, 562.5, 11.1, 16.2, BRICK], [-1, 562.5, 565.5, 0, 16.2, BRICK], [-1, 565.5, 587.3, 11.1, 16.2, BRICK], [-1, 587.3, 613, 0, 20, BRICK], [-1, 613, 637, 11.2, 16.2, BRICK], [-1, 637, 648, 0, 16.2, BRICK],
];
// [s, d, which way the arm points: +1 to the east]
const LAMPS_N = [...[[95, 5.6], [131.5, 5.4], [169.5, 5.4], [203, 5.4], [231.5, 7.3], [259, 7.4], [287, 7.4], [314.5, 7.4], [335, 6.8], [363, 5.9], [393, 5.5], [416, 5.4], [456, 5.6], [486.5, 9.1], [527.5, 8.1], [556, 9.5], [576.8, 9.6], [614, 9.7], [637, 9.7], [659.5, 10.5],
  [692, 8.6], [720, 7], [746, 5.6], [771.5, 5], [799, 5], [825, 5], [856.5, 4.9], [881, 4.4], [916, 4.2], [952, 4.2], [986, 4.2], [1022, 4.3], [1045, 4.3]].map(([s, d]) => [s, d, -1]), [308, -1, 1]];
const LAMPS_S = [[85, -14.4], [107, -16.6], [140, -19.4], [175, -19.4], [206, -14.8], [334, -13.7], [360, -14.7], [388, -15.1], [414, -16.1], [443.5, -15.2], [470.5, -14.2], [497, -13.6], [531, -11.8], [561, -10.6], [587, -10.7], [614.5, -10.7], [635.5, -10.7]].map(([s, d]) => [s, d, 1]);
const VI_NORTH = road(VI, { edges: NORTH, walks: WALKS_N, lamps: LAMPS_N }), VI_SOUTH = road(VI, { edges: SOUTH, walks: WALKS_S, lamps: LAMPS_S });

/* The lines of the map run down the middle of their carriageways: by the two ends, the points between. NODES: a drive ends on the
   carriageway where that lies now */
const ROADS = [
  [-705.4, 1684.3, -913.7, 1338.7, [[40, 2.2], [58, 1.1], [122.6, 1.1], [205, 1.1], [216.4, 1.4], [230, 3.1], [316, 3.2], [327.1, 2.9], [336, 2.4], [350, 1.8], [380, 1.3], [418, 1.1]]],
  [-928.3, 1336.7, -872.7, 1429.8, [[415, -11.4], [385, -10.6], [365, -10.2], [342, -9.5]]],
  [-814.4, 1524.7, -716.5, 1689.1, [[205, -10.9], [160, -10.9], [140, -10.2], [122, -9.8], [84, -9.8], [72, -11.8], [62, -13.2], [48, -12.67], [42.6, -11.49]]],
];
const NODES = [[-757.6, 1598.7, 122.6, 1.1]];
const near = (x, z) => x > -1300 && x < -640 && z > 740 && z < 1740, close = (p, i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3;
/* The mapped footways between the carriageways and beside them: the strips and the walks of the plan take their place. Those that lead
   across the street stay */
const COVER = [[60, 206, -23.5, 9.8], [226, 316, -4.8, 11.2], [337, 420, -20.5, 10.8], [446, 532, -21, 9.5], [556, 636, -16.4, 14.5], [658, 754, -4.5, 12], [769, 862, -9, 8], [878, 896, -7.5, 8], [914, 1043, -7.5, 9.5]];
// a mapped line l (pts: flat x, z pairs) takes its line here; false: it is not laid
function viWalk(l) {
  const p = l.pts, n = p.length; if (!near(p[0], p[1]) || !near(p[n - 2], p[n - 1])) return true;
  if (l.cls === 2) for (const [x0, z0, x1, z1, M] of ROADS) { const g = close(p, 0, x0, z0) && close(p, n - 2, x1, z1) ? 1 : close(p, 0, x1, z1) && close(p, n - 2, x0, z0) ? -1 : 0; if (!g) continue; const Q = M.map(q => VI.at(...q)); if (g < 0) Q.reverse(); l.pts = [p[0], p[1], ...Q.flat(), p[n - 2], p[n - 1]]; return true; }
  if (l.cls === 3 || l.cls === 4) for (const [x, z, s, d] of NODES) for (const i of [0, n - 2]) if (close(p, i, x, z)) [p[i], p[i + 1]] = VI.at(s, d);
  if (l.cls !== 6 || l.lay !== undefined) return true;
  let s0 = Infinity, s1 = -Infinity, d0 = Infinity, d1 = -Infinity; for (let i = 0; i < n; i += 2) { const [s, d] = VI.along(p[i], p[i + 1]); s0 = Math.min(s0, s); s1 = Math.max(s1, s); d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
  return !(s1 - s0 > 3 && s1 - s0 > d1 - d0 && COVER.some(([a, b, u, v]) => (s0 + s1) / 2 > a - 6 && (s0 + s1) / 2 < b + 6 && s0 > a - 14 && s1 < b + 14 && d0 > u && d1 < v));
}
/* What is laid besides: the turning place between the carriageways by 18. novembra iela, a street of no name; and level with the ground, half
   the width, the pattern, the colour: the walks through the grass between the carriageways, of asphalt and from Lāčplēša to Saules
   iela of pavers, and the one across the lawn at Krišjāņa Valdemāra iela */
const ASPHALT = '#83847f', TAN = '#8f887b';
const MIDDLE = [[[337.5, -3.9], [350, -4.1], [380, -4.7], [415.5, -5.1]], [[446.5, -5.4], [465, -4.6], [505, -2.6], [515, -2.1], [534, -0.7]], [[554.5, 0], [637, 0]]];
const PATHS = [[MIDDLE[0], 1.3, FLAT, ASPHALT], [MIDDLE[1], 1.3, FLAT, ASPHALT], [MIDDLE[2], 1.25, BRICK, TAN], [[[294, -4], [318.5, -15.3]], 1.1, FLAT, ASPHALT]], TURN = [77.8, 5.2];
const viPaths = () => [{ cls: 4, pts: [...VI.at(TURN[0], -9.8), ...VI.at(TURN[0], 1.1)], hw: TURN[1] }, ...PATHS.map(([pts, hw, lay, col]) => ({ cls: 6, pts: pts.flatMap(q => VI.at(...q)), hw, lay, col }))];

// the crossings: painted (the orthophoto, the pictures), and without paint across Krišjāņa Valdemāra iela
const CROSSINGS = [[57, -13.6], [56, 1.2], [208.7, -10.9], [208.7, 1.1], [225.5, 2.6], [216.6, 8.4], [215.8, -17.5], [332.6, -9.2], [419, -11.6], [419.4, 1.1], [537.7, -6.4], [537.2, 5], [552.6, 5.8], [552.4, -6.2], [544.2, 13.5], [544.6, -12.9],
  [863.1, 0], [877, 0], [870.2, 8.2], [910.6, 0], [1044.4, 0], [1055.8, 6.9]].map(q => [...VI.at(...q), true]);
/* The markings no rule of the streets gives: [s, d, s, d, half the width, [dash, gap]]: the line between the lanes, whole before the
   crossings, along the pocket of the buses, and the places for cars before the clinic, their fronts to the walk */
const STALLS = Array.from({ length: 22 }, (_, i) => 127.6 + i * 3.4), DASH = [3, 6];
const STROKES = [[60, 1.1, 194, 1.1, 0.06, DASH], [194, 1.1, 204, 1.1, 0.06], [231, 3.2, 298, 3.2, 0.06, DASH], [298, 3.2, 316, 3.2, 0.06], [337, 2.4, 350, 1.8, 0.06, DASH], [350, 1.8, 380, 1.3, 0.06, DASH], [380, 1.3, 402, 1.2, 0.06, DASH], [402, 1.2, 414.5, 1.1, 0.06],
  [449, 0.9, 465, 1.5, 0.06, DASH], [465, 1.5, 484, 2.4, 0.06, DASH], [488, 4.9, 500, 5.2, 0.06, [1, 1]], [500, 5.2, 520, 5.5, 0.06, [1, 1]], [558, 5.85, 622, 5.85, 0.06, DASH], [622, 5.85, 634, 5.9, 0.06], [61.5, -13.6, 71, -12, 0.06], [84, -9.8, 122, -9.8, 0.06, DASH], [122, -9.8, 140, -10.1, 0.06, DASH],
  ...STALLS.map(s => [s, -18.1, s + 4.6, -13.2, 0.05])];
const viStrokes = () => STROKES.map(([s0, d0, s1, d1, hw, dash]) => ({ p: [...VI.at(s0, d0), ...VI.at(s1, d1)], hw, dash }));

/* The trees: [s, d, kind (src/world/trees.js: 1 broadleaf, 2 birch), the radius of the crown, height]: limes in the strips between the
   carriageways, young ones in iron grates among the cobbles, old ashes and limes at the kerbs, where the orthophoto and the pictures show
   them, as high as the lidar of 2017 found the old ones. The other trees of the street are the lidar's own */
const V = i => ((i * 7919) % 13) / 13;   // a little of its own to each
const row = (d, r, h, list) => list.map((q, i) => { const [s, e] = Array.isArray(q) ? q : [q, d]; return [s, e, 1, r * (0.88 + 0.24 * V(i + 3)), h * (0.9 + 0.2 * V(i * 5 + 1))]; });
const GRATES = [99.7, 106.2, 112.8, 119.7, 126.6, 133.4, 140.8, 147.2, 154.7, 162.2, 168.3, 175.8, 183.5, 189.4, 196.4, 203].map(s => [s, s < 125 ? -4.5 : s > 158 ? -5.4 : -4.5 - (s - 125) * 0.027]);
const TREES = [
  ...row(-4.4, 3.3, 11, [61.6, 67.8]), ...row(0, 1.6, 6, GRATES), ...row(5.4, 3.4, 14, [138.5, 153, 162.5, 174, 182, 190.5, 198]), [143.5, 5.5, 1, 4.6, 18.5],
  ...row(7.2, 3.6, 13.5, [236, 244.6, 253, 264, 279.5, 293, 303, 309.7]),
  ...row(0, 1.9, 8.5, [[334, -5], [349.5, -5.9], [360.5, -6.2], [369.5, -6.4], [381, -6.6], [391, -6.8], [401, -7], [409, -7.2]]), ...row(0, 2, 8.5, [[356.5, -2.2], [366, -2.4], [374.5, -2.6], [383, -2.7], [399.8, -2.8], [405.5, -2.8], [412, -2.8]]), [340.5, -1.9, 1, 3.4, 12],
  ...row(6, 3.6, 15, [[342, 6.2], [349, 6], [357.5, 6], [366.5, 5.7], [374, 5.7], [383.5, 5.5], [391, 5.3], [399, 5.3], [409, 5.3], [421.5, 5.7]]), ...row(-14.3, 3, 14.5, [340, 346, 351.5, 357]), ...row(-16, 3, 14, [395, 403.2]),
  ...row(0, 2.4, 13.5, [[451.5, -14.3], [458.5, -14.2], [466, -14], [473.5, -13.8], [478.5, -13.7], [485, -13.6], [491, -13.5], [502, -13], [508.5, -12.9], [523.5, -11.9], [528.5, -11.7]]),
  ...row(0, 2.1, 8.5, [[449, -7.3], [457.7, -7], [464, -6.7], [470.5, -6.4], [483, -5.6], [489.5, -5.3], [497, -4.7], [504.5, -4.5], [513.2, -4], [519.5, -3.4], [527.5, -2.8]]), ...row(0, 1.8, 7.5, [[477, -2.2], [488.5, -1.5], [498, -0.6], [510, 0.2], [520.5, 0.6], [527, 1]]),
  ...row(0, 1, 4, [[458.5, 6.1], [471, 6.5], [476.5, 6.7], [482.7, 6.9]]), [525.5, 8.8, 1, 4.4, 14.5],
  ...row(-10.5, 2.9, 15.5, [557.5, 573, 579.5, 585, 619.5, 627]), ...row(-12, 2.8, 14, [597, 605.5]),
  ...row(-1.9, 2.1, 8.5, [557.5, 563.5, 573, 580.5, 586, 594.5, 604, 612.5, 620, 628.5]), ...row(2.1, 2.1, 9, [558.5, 568.5, 577.5, 584, 592, 599, 606.5, 617.5, 625, 633.5]),
  ...row(9.7, 3.6, 16, [562, 580, 586, 594, 602.5, 609]), [583.2, 9.7, 1, 3, 18], ...row(9.8, 3, 14, [621.5, 642]),
  [664, 10.2, 1, 5.2, 19.5], [680, 9.1, 1, 4.6, 18.5], [707, 7.6, 1, 4.6, 18.5], [728.5, 6.4, 1, 4, 17], [741, 5.7, 1, 4.2, 16], [659.5, 2.2, 1, 3.6, 14], [676.5, 1.2, 1, 3.8, 15],
  ...row(4.9, 3.6, 16.5, [781, 787.5, 795, 803.5, 811.5]), ...row(-4.9, 3.5, 14.5, [779, 806.5]), [857, -4.9, 1, 3.2, 13], [886.5, 4.4, 1, 4.4, 17],
];
const VI_TREES = TREES.map(([s, d, kind, r, h]) => [...VI.at(s, d), kind, r, h]);

/* The railing of low steel frames along the strips between the carriageways and the boxes of flowers that hang on it; the rails of tube
   by the walks: as [s, d] from point to point (tools/school-hand.js lays them) */
const FRAMES = [[[339, -1.5], [350, -2], [380, -2.5], [414, -2.7]], [[448.5, -3.1], [465, -2.6], [480, -1.8], [490, -1.2], [500, -0.2], [515, 0.4], [532, 1.2]], [[556, 2.7], [635, 2.7]]];
const TUBES = [[[59.5, -17.7], [66.5, -15.9], [98.5, -14.9]], [[227, -0.7], [292, -0.7]], [[297, -0.7], [314, -0.7]], [[231, 8], [312, 8.1]], [[136, 6.2], [205, 6.2]]];
// a place on the railing of frames: the d at s
const onRail = s => { for (const L of FRAMES) for (let i = 0; i + 1 < L.length; i++) if (s >= L[i][0] && s <= L[i + 1][0]) return L[i][1] + (L[i + 1][1] - L[i][1]) * (s - L[i][0]) / (L[i + 1][0] - L[i][0]); return 0; };
const BOXES = [454, 461.7, 465.8, 473, 484, 493, 501.8, 509, 516.3, 524, 561, 565.5, 575, 580.5, 588.5, 596, 603, 610, 614, 621.5, 629.5].map(s => [s, onRail(s)]), BOX = [0.95, 0.22, 0.45, 0.85];   // half the length and the width, from the height, to it

/* The small things, where the photographs and the map features of Mapillary show them (src/landmarks/street-things.js). The signs: [s, d,
   what from the top down, the side of the world their faces look to, degrees from the north] */
const SIGNS = [[58.6, -18.8, 'yield', 340], [59, -3, 'keep', 160], [62.5, 5, ['one', 'nostop'], 165], [81, 5.2, 'main', 165], [109, 5.2, 'bus', 160], [120.4, -13.6, 'park', 330], [134.8, 5.2, 'park', 160], [173, 5.2, 'main', 158], [212.6, -3.2, 'keep', 335], [212.4, 5.9, ['walk', 'nostop'], 155],
  [229.6, 7.2, ['one', 'nostop'], 155], [313, 7.2, ['main', 'lanes'], 155], [317.2, -1.1, ['no', 'lanes'], 335], [333, -2, 'keep', 145], [333.4, -5, 'no', 145], [336, 6.6, 'nostop', 150], [347, -2.6, 'main', 40], [404.5, -15.5, 'nostop', 330], [417, 5.2, ['main', 'lanes', 'walk'], 155], [421.4, -7.4, ['walk', 'keep'], 330],
  [420.8, -15.8, 'walk', 330], [424.4, -3.2, 'no', 330], [430.6, 5.2, 'walk', 155], [439.4, -3.8, ['walk', 'keep'], 155], [440.5, -7, 'no', 150], [453.6, 5.2, 'walk', 155], [475, -13.7, 'nostop', 335], [483.8, 6.6, 'park', 160], [516.2, 9.3, 'bus', 150], [533, 8, ['main', 'walk'], 150], [532, -11.5, 'nostop', 340],
  [535.2, 1.3, 'no', 325], [540.4, -2.3, ['walk', 'keep'], 330], [540.2, -11, ['walk', 'yield'], 325], [549.4, 2, ['walk', 'keep'], 155], [549, -10.6, ['walk', 'main'], 335], [549.4, 9.2, ['walk', 'nostop'], 150], [598.4, -2.7, 'main', 330], [609.6, 9.6, 'main', 160], [638.4, 9.5, ['yield', 'lanes', 'walk'], 155], [637.4, -10.8, 'nostop', 340], [640.6, 0.4, ['walk', 'keep'], 330], [641.5, 2.4, 'no', 330], [641.4, -10.8, 'walk', 340],
  [658, 10.5, 'walk', 160], [663, 9.9, ['one', 'nostop'], 165], [751, 5.3, ['walk', 'one'], 155], [774.6, 4.8, 'one', 160], [775.4, -4.8, ['walk', 'nostop'], 140], [835, 4.9, 'nostop', 155], [842, 4.9, 'bus', 155], [859, 4.9, ['yield', 'walk'], 155], [861.4, -4.8, 'walk', 140], [874.8, -4.7, 'nostop', 135], [879.4, 4, ['walk', 'one'], 160], [895.4, 4, 'stop', 160],
  [907.8, -4.7, 'walk', 140], [921, -4.6, 'nostop', 140], [924.4, 4, 'nostop', 160], [979.4, -8.6, 'no', 116], [983.4, -4.5, 'nostop', 160], [1008, 4.1, 'park', 150], [1040.4, 4.1, 'walk', 145], [1042, -4.6, 'walk', 130]];
const BINS = [[93, 6.6], [111.4, 5.3], [188, -19], [213, 9], [273.6, -3.7], [299, 10.4], [351, -2.9], [375, -14.9], [417.8, -6.6], [424, 7.6], [575, -1.7], [769.6, -5.2], [779, 7], [940, -4.6]];
const CABINETS = [[61.4, 6.7, 0.4, 1.2], [177, -7.9, 0.4, 1.1], [368.4, -14.8, 0.4, 1.2], [411.6, -19.4, 0.4, 1.2], [535.5, -14.6, 0.35, 1.1], [711, 9.9, 0.4, 1.2], [752.4, 8.2, 0.4, 1.2], [798, 6.8, 0.35, 1], [837, -6.6, 0.35, 1.1], [885.4, -6.3, 0.4, 1.2]];
// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const viSolids = () => [...CABINETS.map(([s, d, w, h]) => [s, d, w, 0.24, h]), ...BINS.map(([s, d]) => [s, d, 0.05, 0.26, 0.63])].map(([s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...VI.at(s - k, d), ...VI.at(s + k, d), half, h]; });

// the lamps of the streets that cross it do not stand on its carriageways, nor between them (src/world/streets.js)
const viNoLamp = (x, z) => { if (!near(x, z)) return false; const [s, d] = VI.along(x, z); if (s < 40 || s > 1049) return false; const two = s < 216 || (s > 322 && s < 652), T = two ? VI_SOUTH : VI_NORTH; return d > T.kerbAt(-1, s) - 0.4 && d < VI_NORTH.kerbAt(1, s) + 0.4; };

export { BINS, BOX, BOXES, CABINETS, CROSSINGS, FRAMES, GRATES, LAMPS_N, LAMPS_S, MIDDLE, NORTH, ROADS, SIGNS, SOUTH, STALLS, STROKES, TREES, TUBES, TURN, VI, VI_NORTH, VI_SOUTH, VI_TREES, WALKS_N, WALKS_S, viNoLamp, viPaths, viSolids, viStrokes, viWalk };
