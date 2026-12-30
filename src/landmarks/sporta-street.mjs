import { ASPH, BRICK, FLAT, SLAB, axis, street } from './street-plan.mjs';

/* ---- Sporta iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/sporta-data.mjs): the kerbs, the bay of the cars, the walks and
   the grass before them, the lines, the steps up to the terrace of the hostel, the lamps, the trees, the signs. Read off the orthophoto of
   LGIA (0.25 m a pixel) and Mapillary pictures of 2020–2024; the tools are described in docs/city-places.md, "Sporta iela". Numbers only:
   no drawing and no imports from the city but its helpers (street-plan.mjs).

   A place on the street is (s, d): s metres along its axis from Cietokšņa iela east to the roundabout of Kandavas iela, d metres off it,
   + to the south. */
const A = axis([[-1636.7, 604.7], [-1593.3, 624], [-1519.1, 657.1], [-1482.3, 672.6], [-1425.7, 697.8], [-1353.2, 729.3], [-1297.1, 753], [-1292.6, 754.5], [-1286.3, 755.2], [-1268.8, 764.1]]);
const NORTH = -1, SOUTH = 1, END = 375;   // past END the two directions part round an island and are laid as any pair

/* The kerbs: [s, the north one, the south one]. From 18.5 to 80.5 the south one runs behind the bay, from 304 to 328 the north one round
   the wide mouth of Stadiona iela, where the lorries stand */
const EDGES = [[0, -4.8, 7.3], [18.5, -4.9, 7.2], [24.5, -4.95, 11.5], [47, -4.95, 11.5], [60, -5.2, 11.5], [76, -5.6, 11.4], [80.5, -5.8, 5.4], [100, -6, 5.4], [120, -6.4, 5.4], [135, -6.5, 5.55], [160, -6.3, 5.7], [175, -6.1, 5.75], [195, -5.9, 5.8], [230, -5.8, 6.1],
  [250, -5.6, 6.1], [284, -5.4, 6.2], [304, -5.6, 6.2], [305, -10, 6.2], [309, -14, 6.2],
  [318, -14.4, 6], [321, -13.6, 5.9], [323.2, -11.5, 5.9], [324.6, -8.6, 5.8], [326, -6.3, 5.8], [328, -5.6, 5.8], [366, -5.7, 5.8], [371, -5.2, 5.3], [375.3, -4, 4]];
const BAY = [18.5, 24.5, 76, 80.5, 6.6];   // of the bay: where it begins and ends, at the lane and behind, and its edge at the lane
/* The walk on the north side: a strip apart from the kerb, grass between; of new pavers by the crossing, of asphalt past it. begin, edge:
   how far off the axis it begins and ends. On the south side there is none, only trodden paths */
const WALKS = [
  { side: NORTH, look: BRICK, from: 0, to: 40, begin: [[0, 5.6], [2, 6.3], [14, 6.9], [40, 7.2]], edge: [[0, 7.9], [2, 8.2], [14, 8.6], [40, 9.4]] },
  { side: NORTH, look: ASPH, from: 40, to: 291, begin: [[40, 7.2], [60, 7.6], [84, 7.9], [100, 8.3], [125, 8.9], [133, 9.1], [164, 8.5], [170, 8.3], [187, 8.3], [227, 8], [288, 7.8]], edge: [[40, 9.4], [60, 9.6], [84, 10.2], [100, 10.7], [125, 11.2], [133, 12], [164, 11.4], [288, 11.1]] },
];
// [s, d, which way its arm reaches]: on the grass behind the north kerb, by the entrance to the yards and by the roundabout on the other side
const LAMPS = [...[[14, 0.9], [44.5, 0.9], [70, 0.95], [97.7, 0.95], [134.6, 1], [164, 0.9], [195, 0.95], [225, 0.95], [252.5, 0.95], [281, 0.95], [357, 0.9]].map(([s, o]) => [s, o]), [314.5, 0.6, SOUTH], [373.4, 2.5, SOUTH]];
const kerb = (side, s) => { let k = 0; while (k < EDGES.length - 2 && s > EDGES[k + 1][0]) k++; const a = EDGES[k], b = EDGES[k + 1], i = side < 0 ? 1 : 2; return a[i] + (b[i] - a[i]) * Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0]))); };
const LAMP_AT = LAMPS.map(([s, o, side = NORTH]) => [s, kerb(side, s) + side * o, -side]);
const SP = street(A, { edges: EDGES, walks: WALKS, lamps: LAMP_AT });

const ASPHALT = '#83847f', YARD = '#5f6061', PAVERS = '#8d857a', CONCRETE = '#a19d94', EARTH = '#8a7c60', STONE = '#aea596';
/* The mapped footways beside the street: those that have a way of their own take it, by their two ends, the points between as (s, d), half
   the width, the look, the colour; those that lie on its walks, its steps and its terrace go (null) */
const FEET = [
  [-1665.5, 579.4, -1369.6, 712.4, null], [-1369.6, 712.4, -1348.8, 717.8, null], [-1348.8, 717.8, -1337.2, 720.5, null], [-1456.6, 673.3, -1459, 667, null], [-1460.8, 661.8, -1463.5, 653.8, null], [-1475.8, 655.3, -1467.1, 649.5, null],
  [-1337.2, 720.5, -1279.8, 748, [[330, -13.7], [343, -13.1], [372, -11.9], [381, -11]], 1.75, BRICK, PAVERS], [-1279.8, 748, -1268.1, 753, [[390, -10.4]], 1.5, BRICK, PAVERS], [-1268.1, 753, -1259.9, 755.3, [], 1.4, BRICK, PAVERS], [-1294.9, 747.4, -1292.3, 741.3, [], 1.2, BRICK, PAVERS],   // before Stadiona iela 2
  [-1303.9, 768.2, -1347.7, 748.4, [[346, 15.8]], 1.3, FLAT, ASPHALT], [-1303.9, 768.2, -1299.3, 758.4, [], 1.45, FLAT, ASPHALT],   // round the lawn before Kandavas iela 19
  [-1495.5, 678.4, -1347.7, 748.4, [[168.9, 8.8], [205, 8.9], [215, 9.4], [255, 9.8], [300, 9.8], [312, 11.5]], 0.65, FLAT, EARTH], [-1512, 745.1, -1455.3, 684.4, [[180.6, 23.4], [188.4, 12.3]], 0.75, FLAT, EARTH], [-1482.3, 672.6, -1512, 745.1, [], 0.5, FLAT, EARTH], [-1482.3, 672.6, -1509, 683.4, [[161.3, 6.2], [155.5, 12.8]], 0.35, FLAT, CONCRETE],
  [-1618.2, 602.7, -1606.6, 562.5, [], 0.95, FLAT, CONCRETE], [-1415.2, 674.9, -1467.1, 649.5, [[186, -25]], 1.35, FLAT, ASPHALT], [-1443.3, 679.2, -1429.2, 646.4, [], 1.35, FLAT, ASPHALT],
];
// the steps the map has as lines (class 15): drawn after the plan
const FLIGHTS = [[-1459, 667, -1460.8, 661.8], [-1479.5, 663.4, -1475.8, 655.3]];
const near = (x, z) => x > -1690 && x < -1240 && z > 540 && z < 850;
const same = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) ? 1 : e(0, x1, z1) && e(n - 2, x0, z0) ? -1 : 0; };
// a mapped line l (pts: flat x, z pairs) takes its line and its covering here; false: it is not laid
function spWalk(l) {
  const p = l.pts, n = p.length; if (l.cls !== 6 && l.cls !== 15 || !near(p[0], p[1]) || !near(p[n - 2], p[n - 1])) return true;
  if (l.cls === 15) return !FLIGHTS.some(q => same(p, ...q));
  for (const [x0, z0, x1, z1, M, hw, lay, col] of FEET) {
    const g = same(p, x0, z0, x1, z1); if (!g) continue; if (!M) return false;
    if (M.length) { const Q = M.map(([s, d]) => A.at(s, d)); if (g < 0) Q.reverse(); l.pts = [p[0], p[1], ...Q.flat(), p[n - 2], p[n - 1]]; } l.lay = lay; l.col = col; l.hw = hw; return true;
  }
  return true;
}
/* What is paved besides, level with the ground, the carriageway over it: [the points (s, d), half the width, the pattern, the colour]: the
   ways from the crossings to the walks, the asphalt by the lower steps and before the tower, the slabs of the terrace and before the
   steps, the narrow paths of concrete to the houses of Cietokšņa iela */
const PATHS = [[[[16.6, -4.6], [16.6, -7.2]], 1.1, FLAT, CONCRETE], [[[17.2, 7], [18.4, 12], [19.4, 16.5], [23.6, 22]], 1.05, FLAT, ASPHALT], [[[352, -5.2], [352, -11.8]], 1.1, BRICK, PAVERS],
  [[[187.4, -13.2], [208, -13.2]], 2.1, FLAT, ASPHALT], [[[232.5, -21.6], [256, -21.6]], 7.9, FLAT, YARD], [[[167.1, -6], [167.1, -12.1]], 2.25, SLAB, STONE], [[[165.3, -23.2], [185.7, -23.2]], 3.3, SLAB, STONE], [[[167.1, -17.6], [167.1, -20.5]], 2.05, SLAB, STONE],
  ...[102.7, 121.5, 137.6].map(s => [[[s, 5.2], [s, 19]], 0.32, FLAT, CONCRETE])];
const spPaths = () => PATHS.map(([pts, hw, lay, col]) => ({ cls: 6, pts: A.way(pts).flatMap(([s, d]) => A.at(s, d)), hw, lay, col }));

const CROSSINGS = [[16.5, 1.1]].map(([s, d]) => [...A.at(s, d), true]);
/* The markings no rule of the streets gives, as strokes [the points (s, d), half the width, [dash, gap]]: the middle of the street, its solid
   lines before Cietokšņa iela and the roundabout, the edge of the bay and the lines between its places, the line at which Stadiona iela gives way */
const MIDDLE = [[0, 1.7], [18, 1.3], [45, 0.95], [60, 0.55], [80, 0.2], [100, 0], [130, -0.3], [165, 0], [230, 0], [250, 0.25], [280, 0.1], [309, -0.2], [368, -0.2]];
const mid = (a, b) => { const v = s => { let k = 0; while (k < MIDDLE.length - 2 && s > MIDDLE[k + 1][0]) k++; const [s0, d0] = MIDDLE[k], [s1, d1] = MIDDLE[k + 1]; return [s, d0 + (d1 - d0) * (s - s0) / (s1 - s0)]; }; return [v(a), ...MIDDLE.filter(([s]) => s > a + 1 && s < b - 1), v(b)]; };
const STALLS = Array.from({ length: 19 }, (_, i) => 25.6 + 2.75 * i);
const STROKES = [[mid(1, 13.5), 0.06], [mid(20, 45), 0.06, [3, 1]], [mid(45.6, 367), 0.06, [1, 3]], [[[372.8, -0.2], [375.3, 0.2], [379.5, 1.6]], 0.06], [[[BAY[0] + 1.6, BAY[4]], [BAY[3] - 1, BAY[4]]], 0.05, [0.6, 0.4]], ...STALLS.map(s => [[[s, BAY[4] + 0.1], [s, 11.2]], 0.05]), [[[284.5, -5.3], [295, -5.3]], 0.12, [0.5, 0.3]]];
const spStrokes = () => STROKES.map(([pts, hw, dash]) => ({ p: A.way(pts).flatMap(([s, d]) => A.at(s, d)), hw, dash }));

/* The trees: [s, d, the radius of the crown, height], broadleaf (src/world/trees.js): the row of maples before Stadiona iela 2, the young
   ones on the lawn, the second of the two limes before the tower; the others are those of the lidar. BARE: where the lidar took a lamp for a tree */
const MAPLES = [[326.5, -9.6, 3.4, 13], [332.5, -7.4, 4, 15], [338.6, -7.6, 4.2, 16], [344.8, -7.3, 3.7, 15], [349, -7.5, 3.4, 14], [355.6, -7.4, 3.9, 15], [361.8, -7.2, 3.5, 14.5], [367.4, -7.4, 3.7, 14], [373.8, -8.2, 2.8, 11]];
const SP_TREES = [...MAPLES, [46, -11.8, 0.9, 3.2], [52, -11.7, 0.8, 3], [57.5, -11.9, 1, 3.4], [63, -11.8, 0.9, 3.1], [218.5, -19, 4, 9]].map(([s, d, r, h]) => [...A.at(s, d), 1, r, h]);
const SP_BARE = [[196, -5.2]].map(q => A.at(...q));

/* The small things, where the photographs and the map features of Mapillary show them (src/landmarks/street-things.js). The signs:
   [s, d, what from the top down, the side of the world their faces look to, degrees from the north] */
const UP = 293, DOWN = 113;   // for those who drive with s growing, and the other way
const SIGNS = [[3.6, -5.6, 'main', DOWN], [13.4, 7.9, 'walk', UP], [19.6, -5.6, 'walk', DOWN], [18.4, 8.4, 'park', UP], [288.6, -14.4, ['yield'], 14], [317.6, 6.9, 'nostop', UP], [325.4, 8.6, 'yield', 203], [350.6, 6.1, 'main', DOWN], [367.8, 6.2, ['walk', 'main'], UP], [373.6, -6.4, 'walk', DOWN], [377.2, 8.4, ['yield', 'ring'], UP]];
const BINS = [[226.4, -12.1], [286, -11.8], [187, -20.6], [331.6, -15.3]];
const CABINETS = [[224.6, -7.1, 0.4, 1.1], [286.8, -15.4, 0.45, 1.3]];
const BENCHES = [[166, -22.4, 0], [184.9, -22, 180], [198.5, -15.7, 90], [381, -12.6, 90]];   // [s, d, the way one looks from it, degrees from the way of the street]
const CONTAINERS = [[29.4, 12.9, '#55705a'], [31.2, 12.9, '#55705a'], [33, 12.9, '#55705a'], [316.2, -17.3, '#c9b52c'], [318.4, -17.3, '#2b62b8']];   // [s, d, the colour]
const BOARD = [69.7, -11.7, 1.35];   // a stand of notices in a red frame: its middle, half its length
const SHRUBS = [[258.4, -15.7, 2.2, 1.7], [263, -15.7, 2.3, 1.8], [267, -15.8, 2.2, 1.6], [188.6, -19.6, 2.2, 1.8], [190.6, -21.4, 2.6, 2.2], [48.6, 17.4, 2.6, 2.2]];   // [s, d, how wide, how high]

/* The two flights up to the terrace before the entrance of the hostel, with a wall on each side: from the foot a to the head b (s, d), half the
   width; groups: [how far from the foot a group of steps begins, how many]; h: half the thickness of the walls, how high they stand over the steps */
const STAIRS = [{ a: [167.1, -11.9], b: [167.1, -18.1], hw: 2.05, groups: [[0, 3], [2.3, 3], [4.5, 3]] }, { a: [187.6, -14.6], b: [183.7, -18.5], hw: 1.55, groups: [[0, 4], [2.9, 4]] }];
const TREAD = 0.34, CHEEK = 0.14, CHEEK_H = 0.62;
const PLANTER = { from: 169.6, to: 182, d: -18.05, half: 0.12, h: 0.45, green: [170.2, 181.2, -19.2] };   // the wall that holds the bed at the edge of the terrace, the low shrubs in it
// the walls beside the steps: from (ax, az) to (bx, bz) along the middle of each
const cheeks = () => STAIRS.flatMap(({ a, b, hw }) => { const P = A.at(...a), Q = A.at(...b), L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), ux = (Q[0] - P[0]) / L, uz = (Q[1] - P[1]) / L, o = hw + CHEEK; return [-1, 1].map(g => [P[0] - ux * 0.35 - uz * o * g, P[1] - uz * 0.35 + ux * o * g, Q[0] + ux * 0.3 - uz * o * g, Q[1] + uz * 0.3 + ux * o * g]); });

// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const spSolids = () => [...CABINETS.map(([s, d, w, h]) => [s, d, w, 0.24, h]), ...BINS.map(([s, d]) => [s, d, 0.05, 0.26, 0.63]), ...CONTAINERS.map(([s, d]) => [s, d, 0.68, 0.55, 1.3]), [BOARD[0], BOARD[1], BOARD[2], 0.08, 2.1], [(PLANTER.from + PLANTER.to) / 2, PLANTER.d, (PLANTER.to - PLANTER.from) / 2, PLANTER.half, PLANTER.h]]
  .map(([s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...A.at(s - k, d), ...A.at(s + k, d), half, h]; }).concat(cheeks().flatMap(([ax, az, bx, bz]) => [0, 1, 2].map(i => { const p = t => [ax + (bx - ax) * t / 3, az + (bz - az) * t / 3]; return [...p(i), ...p(i + 1), CHEEK, CHEEK_H + 0.1]; })));   // in thirds: each at the height of its own ground
// the lamps of the streets that meet it do not stand on its carriageway nor on the asphalt round the mouth of Stadiona iela
const spNoLamp = (x, z) => near(x, z) && (() => { const [s, d] = A.along(x, z); return s > 4 && s < END + 4 && d > SP.kerbAt(NORTH, s) - 0.4 && d < SP.kerbAt(SOUTH, s) + 0.4; })();

export { A, BAY, BENCHES, BINS, BOARD, CABINETS, CHEEK, CHEEK_H, CONTAINERS, CROSSINGS, EDGES, FEET, FLIGHTS, LAMP_AT, PATHS, PLANTER, SHRUBS, SIGNS, SP, SP_BARE, SP_TREES, STAIRS, STROKES, TREAD, WALKS, cheeks, spNoLamp, spPaths, spSolids, spStrokes, spWalk };
