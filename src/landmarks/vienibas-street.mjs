import { ASPH, BRICK, FLAT, axis, street } from './street-plan.mjs';

/* ---- Vienības iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/vienibas-data.mjs): the kerbs, the walks, the grass and the
   trees, the platform of the tram, the lane for parked cars, the boulevard, the zebras, the lamps, the signs. Read off the orthophoto
   of LGIA (0.25 m a pixel) and Mapillary pictures, the panoramas of June 2021 up to Kandavas iela and those of 2020 past it; the tools
   are described in docs/city-places.md, "Vienības iela". Numbers only: no drawing and no imports from the city but street-plan.mjs.

   A place on the street is (s, d) on one of two axes: s metres along it northwards, d metres off it, + to the east (the even houses).
   - A: from Raiņa iela to the roundabout of Kandavas iela. Between Saules and Rīgas iela (431–539) it is the paved street before the
     Unity House, laid by src/landmarks/vienibas-rigas.js;
   - N: from that roundabout to the one of Cietokšņa iela, over the low ground. */
const A = axis([[-1261.2, 1791.9], [-1316.5, 1699.6], [-1371.4, 1605.1], [-1428.8, 1512.9], [-1482.5, 1422.6], [-1510.6, 1376], [-1539.7, 1330.4], [-1564.7, 1288.6], [-1590.3, 1240.9], [-1657.7, 1128.6], [-1692, 1069], [-1701, 1052]]);
const N = axis([[-1752, 1053.7], [-1795.6, 979.4], [-1800.9, 969.6], [-1818.5, 940.9], [-1836.5, 909.6], [-1844.3, 880.2], [-1847.3, 793.1], [-1849.1, 703], [-1847.4, 597.8], [-1845.8, 583.2], [-1842.3, 570.1], [-1837.6, 558.5], [-1829.5, 530.4]]);
const WEST = -1, EAST = 1;

/* ---- A, the single carriageway ---- [s, the west kerb, the east one]: 11 m to Lāčplēša iela, 10 m before the university, whose
   corner at Saules iela stands out into it. VN_R: past Rīgas iela, as far as the two directions part */
const EDGES_A = [[0, -5.1, 6.1], [100, -5.1, 6.1], [115, -5.3, 6], [125, -5.6, 6], [173, -6.3, 5.4], [199, -6.4, 5], [222, -6.9, 4.6], [232, -7, 4.6], [262, -6.6, 4.6], [280, -6, 5.4], [300, -5.6, 5.5], [313, -5.4, 5.8], [318, -5, 5.9],
  [331, -4.9, 4.3], [345, -5.2, 4.5], [360, -5.5, 4.5], [405, -5.5, 4.5], [409.5, -3.4, 4.5], [431, -3.4, 4.5]];
const EDGES_R = [[539, -5, 5], [549, -5, 5], [552.5, -7.95, 5], [590, -7.95, 5]];
/* ---- A, the boulevard ---- a carriageway to the south and one to the north, at first about a wedge of round cobbles, past Parādes iela
   with grass between. The strip of red pavers along the west kerb is for parked cars */
const EDGES_S = [[588, -7.95, 0.4], [590, -7.95, 0.4], [600, -8.2, 0.2], [609, -9, 0.1], [611.5, -9.1, -0.25], [614, -9.2, -1.1], [620, -9.5, -2], [628, -9.9, -2.4], [632, -10, -2.4], [634, -7.8, -2.4], [641, -7.8, -2.4],
  [652, -9.8, -2.6], [660, -9.8, -3], [715, -10, -3.1], [760, -10, -3.15], [780, -10.3, -3.4], [795, -10.5, -3.7], [816, -11, -3.9], [830, -10.75, -3.75], [845, -9.9, -3.2], [859, -9.6, -2.8]];
const EDGES_N = [[588, -0.4, 5], [600, -0.2, 4.8], [609, -0.1, 5], [611.5, 0.25, 5.3], [614, 1, 6.1], [620, 2.2, 8], [625, 3.1, 8.8], [630, 3.7, 9.3], [641, 3.8, 9.7], [652, 3.9, 10.4], [660, 3.5, 10.2], [715, 3.5, 10.1], [760, 3.4, 10], [785, 3.2, 9.9], [800, 3.1, 9.7], [816, 2.8, 9.3], [830, 2.6, 9.2], [840, 3.2, 9.8], [846, 4.6, 11.2], [856, 6.6, 13.2]];
const RED_LANE = [WEST, 551, 633, 2.7];
/* The walks: how far off the axis each ends, beside a house its wall as it stands in citydata.js. grass: behind the kerb, from s, to s,
   how wide; begin: where the walk begins that does not at the kerb */
const WALKS_A = [
  { side: WEST, look: ASPH, from: 6, to: 104, edge: [[6, 10.4], [104, 10.4]], grass: [[8, 101, 2.4]] },
  { side: WEST, look: BRICK, from: 112, to: 200, edge: [[112, 10.7], [125, 11.2], [150, 11.6], [175, 12.2], [200, 12.2]], grass: [[115, 198, 2.4]] },
  { side: WEST, look: BRICK, from: 222, to: 318, edge: [[222, 11.9], [227, 11.8], [262, 11.6], [318, 10.85]] },
  { side: WEST, look: BRICK, from: 331, to: 425, edge: [[331, 13.4], [337, 13.4], [338.5, 10.9], [415, 10.9], [419, 12], [425, 12]] },
  { side: EAST, look: BRICK, from: 333, to: 424, edge: [[333, 6.9], [345, 7], [368, 7.15], [368.6, 6.6], [424, 6.6]] },   // the platform of the tram, then the walk to Saules iela
];
const WALKS_R = [{ side: WEST, look: BRICK, from: 544.4, to: 641, edge: [[544.4, 10.4], [590, 10.45], [600, 10.9], [610, 11.6], [628, 12.2], [641, 12.6]] }];
const WALKS_S = [...WALKS_R, { side: WEST, look: BRICK, from: 652, to: 803.5, edge: [[652, 14], [658, 13.72], [700, 14.05], [718, 14.12], [786, 14.42], [803.5, 14.5]], grass: [[661, 702, 2.1], [717, 801, 2.1]] }];
const WALKS_N = [
  { side: EAST, look: BRICK, from: 599.6, to: 645, begin: [[599.6, 4.9], [605, 5.1], [610, 5.4], [615, 6.9], [620, 8.9], [625, 10.8], [630, 12], [640, 12.7], [645, 12.9]], edge: [[599.6, 8], [602, 7.3], [610, 8.3], [615, 9.3], [620, 10.9], [625, 12.6], [630, 14.1], [640, 15.2], [645, 15.5]] },
  { side: EAST, look: BRICK, from: 655, to: 829, edge: [[655, 14.6], [700, 14.5], [750, 14.4], [762, 14.4], [800, 14.1], [829, 13.7]], grass: [[661, 702, 1.9], [712, 744.5, 1.9], [757, 811.5, 1.9], [820, 829, 1.9]] },
];
// where the streets that cross it meet it: [s, how far their walks reach from there, on which side only]
const CROSS_A = [[0, 8, WEST], [107.6, 7.5, WEST], [325.3, 8.5, WEST], [430.6, 7.5, WEST]];
const west = (T, s) => T.kerbAt(WEST, s) - 0.55;
const VN_A = street(A, { edges: EDGES_A, walks: WALKS_A, cross: CROSS_A }), VN_R = street(A, { edges: EDGES_R, walks: WALKS_R, strips: [RED_LANE] });
const VN_S = street(A, { edges: EDGES_S, walks: WALKS_S, strips: [RED_LANE] }), VN_N = street(A, { edges: EDGES_N, walks: WALKS_N });
/* [s, d, which way the arm reaches: 1 to +d]: on the west to Lāčplēša iela, before the university in the grass behind its walk, on the
   boulevard on both outer sides */
const lampsOf = (X, L) => () => L.map(([s, d, g]) => { const [x, z] = X.at(s, d), m = X.mid(s); return [x, z, -m[3] * g, m[2] * g, true]; });
const LAMPS_A = [...[8.5, 34, 61, 85, 115.3, 141.5, 167, 192.3, 229.5, 260.3, 288.3, 316].map(s => [s, west(VN_A, s), 1]), [343.4, -15.6, 1], [370.8, -14.8, 1], [383.3, -14.6, 1], [410.9, -16.2, 1]];
const LAMPS_R = [[577, -11, 1]], LAMPS_S = [[606, -11.9, 1], [632, -12.8, 1], ...[661, 694, 727, 760.5, 793.5, 823.5].map(s => [s, west(VN_S, s), 1])], LAMPS_N = [661.5, 694, 726, 759, 793.5, 823.5].map(s => [s, VN_N.kerbAt(EAST, s) + 0.6, -1]);
VN_A.lamps = lampsOf(A, LAMPS_A); VN_R.lamps = lampsOf(A, LAMPS_R); VN_S.lamps = lampsOf(A, LAMPS_S); VN_N.lamps = lampsOf(A, LAMPS_N);

/* ---- N ---- two lanes, grass behind either kerb, a lay-by of pavers for parked cars before the gardens (LAYBY); before the roundabout of
   Cietokšņa iela the two directions part round an island (NORTHWARD, SOUTHWARD) */
const EDGES_P = [[0, -5.4, 5.4], [15, -5.4, 5.45], [30, -5.45, 5.45], [45, -5.5, 5.1], [60, -5.1, 4.7], [80, -4.8, 4.5], [95, -4.3, 4.3], [125, -4.3, 4], [136, -4.3, 4], [138.5, -7.2, 4], [154, -7.2, 4], [159, -4.5, 3.95], [175, -4.85, 3.45], [182, -5.1, 3], [190, -4.9, 3.3], [198, -4.3, 3.9], [240, -4.4, 3.9], [268, -4.3, 4.3], [295, -4.3, 4.2], [320, -4.4, 3.9],
  [345, -4.6, 3.7], [372, -4.55, 3.7], [410, -4.36, 3.8], [455, -4.36, 3.9], [478, -4.7, 4], [490, -4.85, 3.6], [505, -4.4, 3.3], [515, -4.2, 4.1], [521, -4, 4.8]];
const NORTHWARD = [[521, -0.6, 4.8], [530, 0.4, 6], [538, 1.8, 7.2], [540, 2.6, 7.5], [545, 3.8, 9], [550, 5, 12]], SOUTHWARD = [[521, -4, 0.6], [530, -3.5, 1.1], [538, -3.2, 1.6], [540, -3.1, 1.5], [546, -3.2, 1.6], [550, -4, 2]];
const LAYBY = [WEST, 137, 156.5, 2.8];
const WALKS_P = [
  { side: WEST, look: BRICK, from: 10, to: 158, edge: [[10, 9.2], [30, 9.1], [60, 8.2], [80, 7.9], [95, 7.3], [130, 7.3], [133, 9.1], [158, 9.1]], grass: [[12, 81.5, 1.9], [91, 129, 1.2]] },
  { side: EAST, look: BRICK, from: 6, to: 100, begin: [[6, 5.5], [11, 5.5], [13, 7.6], [90, 7.5], [100, 6.2]], edge: [[6, 9.8], [85, 9.7], [100, 8.5]] },
];
const VN_P = street(N, { edges: EDGES_P, walks: WALKS_P, strips: [LAYBY] }), VN_UP = street(N, { edges: NORTHWARD }), VN_DOWN = street(N, { edges: SOUTHWARD });
const LAMPS_P = [19.2, 49.7, 80, 107.7, 138.5, 166.4, 202, 231.9, 260.3, 292, 319.2, 359.8, 394, 436.4, 476.3, 507.3].map(s => [s, VN_P.kerbAt(EAST, s) + 0.7, -1]), LAMPS_UP = [[537, 7.7, -1]];
VN_P.lamps = lampsOf(N, LAMPS_P); VN_UP.lamps = lampsOf(N, LAMPS_UP);

/* The mapped footways beside the street, by their two ends: the walks of the plan take their place (null), or what is left of them goes
   between the points [axis, s, d]; look: the pattern, the colour, half the width */
const ASPHALT = '#83847f', GREY = '#8a867f', LIGHT = '#a09c93', RED = '#7d5f59', STONE = '#77736c', BEIGE = '#a89a80';
const FEET = [
  [-1271.8, 1791.9, -1322.3, 1707.8, null], [-1326.6, 1700.6, -1372.5, 1624.5, null], [-1434, 1521.3, -1382.8, 1605.7, null], [-1438.3, 1514, -1488.4, 1430.3, null], [-1537, 1319.6, -1580.1, 1230.3, null], [-1550.9, 1327.9, -1600.5, 1248.3, null], [-1668.1, 1083.9, -1583.3, 1224.9, null],
  [-1823.8, 944.2, -1764, 1049.8, null], [-1748.9, 1041.2, -1792.5, 970.2, null],
  [-1463.5, 1421.1, -1446.3, 1472.8, [[A, 422, 17.1], [A, 422, 5.2]], [BRICK, GREY, 1.2]], [-1838.6, 922.1, -1821.8, 942.9, [[N, 131, -8], [N, 131, -3.9]], [BRICK, GREY, 1.4]],
];
const LOOKS = [[-1208.7, 1866.5, -1253.2, 1794.4, BRICK, BEIGE, 1.3], [-1241.5, 1792, -1197.6, 1860.4, BRICK, GREY, 1.2], [-1248.8, 1780.3, -1298.2, 1694.5, FLAT, ASPHALT, 1.2], [-1304.2, 1684.3, -1349.6, 1609.9, FLAT, ASPHALT, 1.2], [-1413.3, 1507.7, -1361.1, 1593, FLAT, ASPHALT, 1.3], [-1417.1, 1501.4, -1469.3, 1411.8, BRICK, GREY, 1.4],
  [-1797.5, 961.7, -1835.4, 863.4, BRICK, GREY, 1.15], [-1835.5, 835.9, -1835.6, 831.8, BRICK, GREY, 1.15], [-1835.9, 857.7, -1835.5, 835.9, BRICK, GREY, 1.15], [-1835.6, 831.8, -1814.9, 542.5, BRICK, GREY, 1.15]];
const ROUND = [-1755.6, 1063.2, -1605.7, 1240, 804];   // the footway round the roundabout and down the west side of the boulevard: what is left of it ends at the drive of the car park
const near = (x, z) => x > -1890 && x < -1230 && z > 520 && z < 1870;
const same = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) ? 1 : e(0, x1, z1) && e(n - 2, x0, z0) ? -1 : 0; };
// a mapped line l (pts: flat x, z pairs) takes its place and its covering here; false: it is not laid
function vnWalk(l) {
  const p = l.pts, n = p.length; if (l.cls !== 6 || !near(p[0], p[1]) || !near(p[n - 2], p[n - 1])) return true;
  for (const [x0, z0, x1, z1, M, K] of FEET) { if (!same(p, x0, z0, x1, z1)) continue; if (!M) return false; l.pts = M.flatMap(([X, s, d]) => X.at(s, d)); [l.lay, l.col, l.hw] = K; return true; }
  for (const [x0, z0, x1, z1, ...K] of LOOKS) if (same(p, x0, z0, x1, z1)) { [l.lay, l.col, l.hw] = K; return true; }
  if (same(p, ...ROUND.slice(0, 4))) { const Q = []; for (let i = 0; i < n; i += 2) { const [s, d] = A.along(p[i], p[i + 1]); if (s > ROUND[4] || Math.abs(d) > 20) Q.push(p[i], p[i + 1]); } l.pts = [...Q, ...A.at(ROUND[4], -13.6)]; [l.lay, l.col, l.hw] = [BRICK, GREY, 1.25]; }
  return true;
}
/* What is paved besides, level with the ground, the carriageways over it: [axis, the points (s, d), half the width, the pattern, the
   colour]: the place before house 4 beyond Raiņa iela, where the tram stops; the drives over the track with their light pavers, the platform by the shops at 20, the entrances from the walk to the houses
   and to the park of the university, the walks across the grass of the boulevard */
const PATHS = [[A, [[-44, 16.1], [-6, 16.1]], 2.35, BRICK, BEIGE], [A, [[26.5, 5.9], [26.5, 16.2]], 4, BRICK, BEIGE], [A, [[132.5, 5.8], [132.5, 16.6]], 3.4, BRICK, BEIGE], [A, [[202, 5], [202, 16.6]], 2.4, BRICK, BEIGE], [A, [[222.4, 4.4], [222.4, 16]], 2.2, BRICK, BEIGE], [A, [[317.6, 5.7], [317.6, 16]], 2.6, BRICK, BEIGE], [A, [[299, 15], [315.4, 14.7]], 2, BRICK, BEIGE],
  [A, [[333.6, 6.8], [333.6, 17]], 1.6, BRICK, BEIGE], [A, [[422.4, 6.4], [422.4, 17]], 1.7, BRICK, BEIGE], [A, [[43.5, -10.2], [43.5, -13.8]], 3.6, FLAT, ASPHALT], [A, [[75.5, -10.2], [75.5, -17]], 1.9, FLAT, ASPHALT],
  [A, [[161, -11.4], [161, -14.4]], 3.2, BRICK, GREY], [A, [[377, -10.8], [377, -19]], 2.4, BRICK, GREY], [A, [[594.5, -10.4], [594.5, -17]], 4.7, BRICK, GREY],
  [A, [[816, -3.8], [816, 2.7]], 1.35, BRICK, GREY], [A, [[658.4, -2.6], [658.4, 3.5]], 1.4, BRICK, GREY], [N, [[131, 3.9], [131, 6.6]], 1.4, BRICK, GREY]];
// and the strips inside the kerbs, each as wide as the asphalt leaves it and a little longer (past s lo and hi, where the kerb turns back, straight on), under the asphalt at its edge: the lane for parked cars, the lay-by
const inside = (X, T, E, [g, a, b, w, lo, hi], lay, col) => { const S = [a, ...E.map(e => e[0]).filter(s => s > a + 0.5 && s < b - 0.5), b]; return [X, S.map(s => [s, T.kerbAt(g, Math.max(lo, Math.min(hi, s))) - g * (w / 2 + 0.7)]), w / 2 + 0.8, lay, col]; };
const vnPaths = () => [...PATHS, inside(A, VN_R, EDGES_R, [WEST, 549, 588.2, 2.7, 552.5, 632], BRICK, RED), inside(A, VN_S, EDGES_S, [WEST, 588, 634.2, 2.7, 552.5, 632], BRICK, RED), inside(N, VN_P, EDGES_P, [WEST, 135.5, 159.5, 2.8, 138.5, 154], BRICK, LIGHT)].map(([X, pts, hw, lay, col]) => ({ cls: 6, pts: X.way(pts).flatMap(([s, d]) => X.at(s, d)), hw, lay, col }));

// the crossings as OSM maps them: painted, and three without paint at Krišjāņa Valdemāra iela
const CROSSINGS = [[A, 201.1, -0.7], [A, 222.1, -1.1], [A, 319.6, 0.3], [A, 332.2, -0.3], [A, 645, -12.6], [A, 648.7, 14.2], [A, 658.4, -6.4], [A, 658.4, 6.9], [A, 816, -7.4], [A, 816, 6.1], [N, 9, 0], [N, 131, 0], [N, 544.5, 6.2], [N, 544.5, -0.9]].map(([X, s, d]) => [...X.at(s, d), true])
  .concat([[A, 102.2, 0], [A, 114.7, 0], [A, 108.4, 18.3], [A, 107, -9.2]].map(([X, s, d]) => [...X.at(s, d), false]));
/* The markings, [axis, the points (s, d), half the width, [dash, gap]]: two lanes one way and one the other as far as Lāčplēša iela, the
   places for cars along the west kerb before the university and on the red pavers, the hatched noses of the islands */
const DASH = [3, 6], ticks = (X, T, a, b, step, side, w) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step).map(s => [X, [[s, T.kerbAt(side, s) - side * 0.15], [s, T.kerbAt(side, s) - side * w]], 0.05]);
const STROKES = [[A, [[9, -2], [101, -2]], 0.06, DASH], [A, [[9, 1.3], [101, 1.3]], 0.06], [A, [[114, -2.2], [146, -2.6]], 0.06, DASH], [A, [[114, 0.9], [143, 0.7], [166, -3.1], [198.6, -3.3]], 0.06], [A, [[150, 0.5], [170, 0.2]], 0.06, DASH], [A, [[170, 0.2], [198.6, 0.1]], 0.06],
  [A, [[226, -4], [262, -3.7], [280, -3.1], [317, -2.4]], 0.06, DASH], [A, [[226, -0.8], [262, -0.4], [280, 0.2], [317, 0.85]], 0.06], [A, [[335, 0.7], [420, 0.7]], 0.06, DASH], ...ticks(A, VN_A, 338, 401, 6.2, WEST, 2.3),
  [A, [[550, 0.1], [588, 0.1], [600, -0.6], [611, -0.7]], 0.06], [A, [[597, -0.3], [611, 0.55]], 0.06], ...[602.5, 605.2, 607.9].map((s, i) => [A, [[s, -0.45], [s + 1, 0.05 + 0.17 * i]], 0.1]), ...ticks(A, VN_R, 552.8, 588, 5.8, WEST, 2.6), ...ticks(A, VN_S, 593.4, 630, 5.8, WEST, 2.6),
  [A, [[662, -6.4], [715, -6.55], [780, -6.85], [806, -7.1]], 0.06, DASH], [A, [[806, -7.1], [814, -7.45]], 0.06], [A, [[818.4, -7.4], [845, -6.5]], 0.06], [A, [[651.8, -9.5], [651.8, -5.9]], 0.15, [0.5, 0.4]],
  [A, [[662, 6.9], [715, 6.8], [800, 6.4]], 0.06, DASH], [A, [[800, 6.4], [814, 6.1]], 0.06], [A, [[818.4, 6], [838, 6.3]], 0.06], [A, [[641.6, 3.9], [641.6, 9.5]], 0.15, [0.5, 0.4]],
  [N, [[16, -0.8], [36, 0]], 0.06], [N, [[16, 0.8], [36, 0]], 0.06], ...[18.5, 21, 23.5, 26, 28.5].map((s, i) => [N, [[s, 0.6 - 0.1 * i], [s + 1.2, -0.52 + 0.1 * i]], 0.1]), [N, [[36, 0], [60, 0]], 0.06], [N, [[60, -0.1], [118, -0.1]], 0.06, DASH], [N, [[118, -0.1], [128.6, -0.1]], 0.06], [N, [[133.4, -0.1], [145, -0.1]], 0.06], [N, [[145, -0.1], [176, -0.7], [186, -0.9], [198, -0.2], [505, -0.4]], 0.06, DASH], [N, [[505, -0.4], [521, 0.2]], 0.06],
  [N, [[521, 0.2], [539.5, 1.2]], 0.06], [N, [[521, 0.3], [539.5, 2.8]], 0.06], ...[528, 531, 534, 537].map((s, i) => [N, [[s, 0.6 + 0.18 * i], [s + 0.9, 1.1 + 0.42 * i]], 0.1])];
const vnStrokes = () => STROKES.map(([X, pts, hw, dash]) => ({ p: X.way(pts).flatMap(([s, d]) => X.at(s, d)), hw, dash }));

/* The trees: [s, d, the radius of the crown, height]. The limes behind the west kerb, on the stretch before the houses 9 and 11 among the
   cobbles there; the clipped chestnuts before the university; on the boulevard the limes at both outer kerbs and the young ones in the
   grass between; the maples before the gardens past Kandavas iela. Where the orthophoto and the panoramas show them, as high as the
   lidar of 2017 measured. The rows between the track and the houses are the lidar's own */
const row = (X, T, side, off, L) => L.map(([s, r, h, d]) => [X, s, d ?? T.kerbAt(side, s) + side * off, r, h]);
const COBBLED = [[225.5, 284.6], [287.4, 315.4]], BED = 1.55;   // the round cobbles between the west kerb and the pavers, how wide
const TREES = [...row(A, VN_A, WEST, 1.15, [[19.5, 4.4, 18], [41.5, 4.2, 19], [47.5, 4.6, 20.5], [57.5, 4.2, 21], [65, 4.6, 22], [71.5, 4, 20], [78.5, 4.6, 19.5], [89, 4, 19], [94, 4.4, 20], [118, 4, 17], [122.5, 3.6, 16], [128, 4, 19], [133, 4.2, 19], [138.4, 4.4, 20], [145, 4.6, 20], [153, 4, 19], [160.4, 4.6, 21], [164.6, 4.2, 20], [170.5, 3.6, 18], [188.6, 3, 14.4]]),
  ...row(A, VN_A, WEST, 0.85, [[234, 3.2, 15], [239.5, 3.2, 17.5], [249, 3.2, 17], [255, 3.6, 17.5], [266, 2.6, 13], [272.5, 2.8, 14], [284, 3.4, 17.5], [291.5, 3.2, 18], [297.5, 3.6, 19], [305.5, 2.4, 12]]),
  ...row(A, VN_A, WEST, 0, [342, 346.5, 354.8, 359, 363.2, 367.4, 371.8, 381, 388, 392.2, 396.4, 400.8, 408, 413].map((s, i) => [s, 2.5 + 0.15 * (i % 3), 6.4 + 0.3 * (i * 7 % 4), -13.1])),
  ...row(A, VN_S, WEST, 1.1, [[665.5, 3, 18], [671, 3.4, 18], [683.2, 3.2, 18], [689, 3.4, 18.5], [697, 3.6, 19], [701, 3, 18], [724, 3, 16], [731, 3.2, 17.8], [736, 3.4, 18], [741.5, 3.4, 18.8], [747, 2.8, 16], [756, 3, 16], [764, 2.8, 16], [769.7, 3.2, 15.8], [775.2, 2.8, 14.5], [785.5, 2.8, 13], [790, 2.4, 12.4]]),
  ...row(A, VN_N, WEST, 0, [[674, 2.5, 7.5, 0.4], [681, 2.6, 7.6, 0.5], [687.5, 2.8, 8, 0.2], [694.5, 2.6, 7.5, 0.1], [701.5, 2.6, 7.4, 0.1], [712.5, 1.1, 4.6, -0.6], [720.5, 1.3, 5, 0.2], [728, 1.2, 4.8, -0.4], [745.5, 1.2, 4.8, -0.4], [756.5, 1.2, 4.6, -0.6], [775, 1.2, 4.8, -0.6], [784, 1.3, 5, -0.8], [793, 1.2, 4.8, -0.9], [805.5, 1.1, 4.4, -0.8], [812, 1.1, 4.6, -0.8], [825.8, 1.2, 4.8, -0.4], [835, 1.2, 4.6, -0.5], [842, 1, 4.4, -0.2]]),
  ...row(A, VN_N, EAST, 1.05, [[682, 3.6, 19], [690.5, 3.4, 18.5], [714.5, 3.4, 17], [719.8, 2.8, 13], [728, 3.6, 18], [735.5, 2.8, 13], [741, 3, 15], [762.5, 3.4, 17.5], [771, 3.2, 16.5], [783, 3.2, 17], [799, 2.4, 12], [808, 2.4, 13], [821, 2.6, 16]]),
  ...row(N, VN_P, WEST, 0, [[17, 3.6, 11, -10.6], [25, 3.8, 12, -10.5], [33, 3.6, 12, -10.4], [48.5, 3.6, 11, -9.7], [74, 3.4, 11, -9.5]])];
const VN_TREES = TREES.map(([X, s, d, r, h]) => [...X.at(s, d), 1, r, h]);

/* The small things, where the photographs and the map features of Mapillary show them (src/landmarks/street-things.js). The signs:
   [axis, s, d, what from the top down, the side of the world their faces look to, degrees from the north] */
const UP = 150, DOWN = 330;   // for those who drive with s growing, and the other way; past the bend of N 178 and 358
const SIGNS = [[A, 11.5, -5.7, 'main', DOWN], [A, 84, -5.75, 'nostop', DOWN], [A, 97.4, 6.6, ['main', 'lanes'], UP], [A, 118.6, -5.95, 'main', DOWN], [A, 175.5, 5.7, 'lanes', UP], [A, 197.2, 5.4, ['yield', 'walk'], UP], [A, 197.4, -7.2, 'walk', UP], [A, 226, -7.7, ['yield', 'walk'], DOWN], [A, 232.6, -8.6, 'park', 40], [A, 262.6, -7.3, 'nostop', DOWN],
  [A, 316, 6.25, ['walk', 'main'], UP], [A, 317.4, -5.8, ['walk', 'nostop'], UP], [A, 334.4, -5.7, ['walk', 'main'], DOWN], [A, 394, -6.1, 'park', DOWN], [A, 415.6, 4.95, ['main', 'nostop'], UP],
  [A, 551, -8.9, 'park', 60], [A, 613.6, 0.2, 'keep', UP], [A, 636.5, -8.4, 'park', DOWN], [A, 640.4, 0.6, 'keep', DOWN], [A, 639.4, 3.1, 'no', DOWN], [A, 642.6, 11, ['yield', 'walk'], UP], [A, 639.4, -13.2, ['walk', 'nostop'], 40], [A, 654.8, -10.4, ['yield', 'walk'], DOWN], [A, 655, -1.4, 'no', UP], [A, 655.6, 11.1, 'walk', UP], [A, 661.8, -11.1, 'walk', DOWN], [A, 663.6, 11.2, ['main', 'one'], UP],
  [A, 702.4, -11.4, 'yield', 240], [A, 710.8, 11.4, 'yield', 60], [A, 731.4, 2.2, 'no', DOWN], [A, 802.4, -12.2, ['yield', 'nostop'], 240], [A, 813, 10.4, 'walk', UP], [A, 819.2, -11.7, 'walk', DOWN],
  [N, 12.6, -0.4, ['walk', 'keep'], DOWN], [N, 12.2, -6.2, ['yield', 'walk'], DOWN], [N, 6.4, 6.6, 'walk', UP], [N, 81.6, -5.6, 'yield', 240], [N, 104.4, 4.9, 'yield', 60], [N, 128.8, 4.8, 'walk', UP], [N, 133.8, -5.1, 'walk', DOWN], [N, 147, -7.7, 'park', DOWN], [N, 201, 5.2, 'yield', 88], [N, 250.4, 4.9, 'yield', 88], [N, 334.4, 4.4, 'yield', 88], [N, 478, 4.9, 'yield', 88], [N, 541.2, 2.1, 'keep', 178]];
const BINS = [[A, 115.6, -10.9], [A, 585.8, -10.9], [A, 598.5, -11.4], [N, 55.4, -8.9], [N, 88.8, -8.3], [N, 530, 9.2]];
// the containers for rubbish before house 5: [axis, s, d, how many, their colours]
const CONTAINERS = [[A, 16.6, -6.15, 3, ['#d1a62a', '#2f6b3f', '#26292b']]];
const CABINETS = [[A, 228, 16.4, 0.4, 1.2], [A, 287, -10.8, 0.4, 1.2], [A, 549.4, -11.1, 0.4, 1.2], [A, 613, -12.1, 0.35, 1.1], [A, 662, 14.9, 0.4, 1.2], [A, 831.5, 15.6, 0.5, 1.6], [N, 493, 12.4, 0.4, 1.2]];
const FLAGPOLES = ['#3f7fbf', '#e07b39', '#e2c04a', '#2f5fa8', '#d9628a', '#7fb04a', '#6fb3d9'].map((col, i) => [A, 553 + 2.3 * i, -15.3, col]);   // each with its banner, of what colour
/* The yellow pavers with ribs for the feet of the blind along the platform and before the crossings: [from s, to s, from d, to d], the
   same two at its far end */
const TACTILE = [[335, 367.4, 6.05, 6.45, 6.25, 6.65], [330.9, 333.4, -5.6, -5, -5.7, -5.1], [318.4, 320.8, -5.7, -5.1, -5.7, -5.1], [657.2, 659.8, -10.6, -10, -10.6, -10], [657.2, 659.8, 10.5, 11.1, 10.5, 11.1]];
/* Where the shelters of the stops stand, in place of what the rule of src/transit/stops.js gives: the stop of the feed (x, z), the places */
const STOPS = [{ stop: [-1438.2, 1493.2], at: [339.6, 345.6, 351.6].map(s => A.at(s, 5.5)) }, { stop: [-1559.9, 1289.1], at: [580.6, 585.4].map(s => A.at(s, 6.2)) }, { stop: [-1413.2, 1517.3], at: [A.at(305.6, 15.3)] }];
/* The islands of round cobbles, raised to the height of a walk: pieces between two cross-sections [s0, s1, from d, to d at s0, the same at
   s1]: the wedge where the directions part, the noses by Parādes iela, at the ends of N */
const ISLANDS = [[A, 612.6, 614, -0.35, 0.25, -0.9, 0.8], [A, 614, 620, -0.9, 0.8, -1.8, 2], [A, 620, 628, -1.8, 2, -2.2, 3.3], [A, 628, 638.6, -2.2, 3.4, -2.2, 3.6], [A, 638.6, 640.6, -2.2, 3.6, -1.2, 2.6], [A, 640.6, 641.6, -1.2, 2.6, 0, 1.4], [A, 653, 654.4, -0.4, 1.6, -1.8, 3], [A, 654.4, 656.8, -1.8, 3, -2.4, 3.6], [N, 541.4, 545.2, 1.6, 2.6, 1.75, 3.6]];
const SMALL = [[N, 5.6, 7.8, 0.55], [N, 10.3, 15.6, 0.7]];   // the two raised strips in the middle of the carriageway before the roundabout: from s, to s, half the width

// the bays of house 5, three-sided, two storeys high: its front to the street from its north end to the south one, where along it their middles are, how wide at the wall and in front, how deep, how high; the level of the house
const BAYS = { a: [-1315.5, 1727.6], b: [-1285.6, 1778.3], at: [6.9, 25.3, 33.6, 52], wide: 3.7, front: 1.9, deep: 1.15, h: 7.3, foot: 0.49 };
const bayWalls = () => { const { a, b, at, deep, h } = BAYS, l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], p = (s, d) => [a[0] + t[0] * s + t[1] * d, a[1] + t[1] * s - t[0] * d]; return at.map(s => [...p(s - 1, deep / 2 - 0.1), ...p(s + 1, deep / 2 - 0.1), deep / 2, h]); };

// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const vnSolids = () => [...CONTAINERS.map(([X, s, d, n]) => [X, s, d, n * 0.7 - 0.1, 0.5, 1.2]), ...CABINETS.map(([X, s, d, w, h]) => [X, s, d, w, 0.24, h]), ...BINS.map(([X, s, d]) => [X, s, d, 0.05, 0.26, 0.63])].map(([X, s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...X.at(s - k, d), ...X.at(s + k, d), half, h]; }).concat(bayWalls());
// the lamps of the streets that cross it do not stand on its carriageways
const vnNoLamp = (x, z) => { if (!near(x, z)) return false; const on = (X, T, a, b) => { const [s, d] = X.along(x, z); return s > a && s < b && d > T.kerbAt(-1, s) - 0.4 && d < T.kerbAt(1, s) + 0.4; }; return on(A, VN_A, 6, 425) || on(A, VN_R, 545, 588) || on(A, VN_S, 588, 850) || on(A, VN_N, 588, 850) || on(N, VN_P, 8, 521); };

export { A, BAYS, BED, BINS, CABINETS, COBBLED, CONTAINERS, CROSSINGS, CROSS_A, EAST, EDGES_A, EDGES_N, EDGES_P, EDGES_R, EDGES_S, FEET, FLAGPOLES, ISLANDS, LAYBY, N, PATHS, RED_LANE, SIGNS, SMALL, STONE, STOPS, STROKES, TACTILE, TREES, VN_A, VN_DOWN, VN_N, VN_P, VN_R, VN_S, VN_TREES, VN_UP, WALKS_A, WALKS_N, WALKS_P, WALKS_R, WALKS_S, WEST, vnNoLamp, vnPaths, vnSolids, vnStrokes, vnWalk };
