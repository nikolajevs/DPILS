/* ---- Valkas iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/valkas-data.mjs): how wide its carriageway is, its walks,
   the trees set by hand. Read off the orthophoto of LGIA (0.25 m a pixel) and Mapillary pictures of 2020–2024; the tools are
   described in docs/city-places.md, "Valkas iela". Numbers only: no drawing and no imports from the city, so that the streets
   (src/world/streets.js), the trees (src/world/trees.js) and the tests read the same.

   A place on the street is (s, d): s metres along its middle from the houses of Vidzemes iela in the north-west to the railway in
   the south-east, d metres off it, + to the south-west, where the tram runs. From end to end it is five streets:
   0–157 a yard road between kerbs, 157–358 bare sand between fences, 358–708 the new asphalt with walks behind a verge,
   708–1348 the street of the tram, 1348–2107 the wide road past the market to the railway. */
const AXIS = [[163.2, -793.4], [209.2, -747.2], [220.3, -736.5], [268.3, -692.7], [276.3, -684.1], [311.6, -645.3], [320.9, -639], [356, -605.8], [419.2, -543.2], [429.3, -533.2], [484.1, -484.3], [585.2, -387.2],
  [666, -310.5], [673.8, -303.8], [682.1, -298.7], [851.9, -136.8], [937.8, -55.4], [944.3, -50.3], [979.7, -16.6], [1000.5, 5], [1056.5, 59.2], [1073.1, 75], [1125, 124.5],
  [1135.3, 139.3], [1147.9, 157.8], [1167, 174.5], [1258.4, 244.3], [1295.4, 273.8], [1377.2, 337], [1389.6, 347.5], [1396.8, 353.4], [1403.1, 361.4], [1485.3, 478.8], [1507.2, 511.8],
  [1553.7, 575.5], [1603.1, 643.9], [1617.8, 664.9], [1625.1, 673.7], [1642.7, 693.8]];
const S = [0]; for (let i = 1; i < AXIS.length; i++) S.push(S[i - 1] + Math.hypot(AXIS[i][0] - AXIS[i - 1][0], AXIS[i][1] - AXIS[i - 1][1]));
const LENGTH = S[S.length - 1];
// the middle at s: x, z and the direction along it
function mid(s) {
  let k = 0; while (k < AXIS.length - 2 && s > S[k + 1]) k++;
  const a = AXIS[k], b = AXIS[k + 1], L = S[k + 1] - S[k], ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, t = s - S[k];
  return [a[0] + ux * t, a[1] + uz * t, ux, uz];
}
const at = (s, d) => { const m = mid(s); return [m[0] - m[3] * d, m[1] + m[2] * d]; };
// (x, z) → [s, d]
function along(x, z) {
  let best = null;
  for (let k = 0; k + 1 < AXIS.length; k++) {
    const a = AXIS[k], b = AXIS[k + 1], L = S[k + 1] - S[k], ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, t = (x - a[0]) * ux + (z - a[1]) * uz, d = (z - a[1]) * ux - (x - a[0]) * uz, e = Math.abs(d) + Math.max(0, -t, t - L);
    if (!best || e < best[0]) best = [e, S[k] + t, d];
  }
  return [best[1], best[2]];
}

/* The walks. OSM maps them as footways of their own, two metres of pavers in the game; here they are of asphalt, as wide as the
   pictures show. WALKS: from s to s, the side (−1 north-east, 1 south-west), half the width, and where they are of pavers after
   all, true. The street itself has kerbs and no walks of its own (src/world/street-tags.js) but along the works at its far end. */
const WALKS = [
  [-30, 157, -1, 0.75], [440, 712, -1, 1], [440, 712, 1, 1],
  [712, 1345, -1, 1.05], [712, 1188, 1, 0.95], [1188, 1345, 1, 1.05],
  [1365, 1556, 1, 1.3], [1556, 1690, 1, 1.3, true], [1365, 1772, -1, 1.2], [1690, 1825, 1, 1], [1772, 1885, -1, 1],
];
const REACH = 14.5;   // farther from the middle a footway is none of this street
const ASPHALT = '#83847f', PAVERS = '#8f8b83', FLAT = 8, SLAB = 3;   // the colours; the patterns of src/core/paving.js (LAY)
// a mapped footway l (pts: flat x, z pairs) takes its width and its covering here
function vkWalk(l) {
  const p = l.pts; if (l.cls !== 6 || l.lay !== undefined || p[0] < 120 || p[0] > 1700 || p[1] < -860 || p[1] > 740) return;
  let s0 = Infinity, s1 = -Infinity, d = 0; for (let i = 0; i < p.length; i += 2) { const q = along(p[i], p[i + 1]); if (Math.abs(q[1]) > REACH) return; s0 = Math.min(s0, q[0]); s1 = Math.max(s1, q[0]); d += 2 * q[1] / p.length; }
  const m = (s0 + s1) / 2, w = s1 - s0 > 4 ? WALKS.find(w => m >= w[0] && m <= w[1] && Math.sign(d) === w[2]) : null;   // a short one leads across the verge to a crossing
  l.hw = w ? w[3] : 0.9; l.lay = w && w[4] ? SLAB : FLAT; l.col = w && w[4] ? PAVERS : ASPHALT;
}
/* What is paved besides, laid by the streets in the same way: from (s, d) to (s, d), half its width, the pattern and the colour. The
   carriageways lie over it. */
const PATHS = [
  [[539, 4.75], [561, 4.75], 1.35, 1, '#7a564c'], [[595, 4.75], [607, 4.75], 1.35, 1, '#7a564c'],   // cars stand on red pavers before 51 and 45
  [[471, -5.2], [499, -5.2], 1.7, 9, '#85796b'],   // the slope of cobbles under 34
  [[1467, -11.6], [1508.5, -11.6], 3.4, 8, '#7d7e7a'], [[1514, -11.6], [1552.5, -11.6], 3.4, 8, '#7d7e7a'], [[1569, -11.6], [1662, -11.6], 3.4, 8, '#7d7e7a'],   // the market before the pavilions
];
const vkPaths = () => PATHS.map(p => { const pts = p.filter(Array.isArray), [hw, lay, col] = p.slice(pts.length); return { cls: 6, pts: pts.flatMap(([s, d]) => at(s, d)), hw, lay, col }; });

/* Walks and sand get no clearance of their own over the drawn ground, whose chords stand up to 0.35 m over the hollows: grass
   showed through them in patches. Under this street and the sandy ones that end at it the ground is lowered as under asphalt.
   CLEAR: [x, z, half a square], for startDepth of src/world/ground.js */
const CLEAR = [AXIS, [[188.6, -512.3], [311.6, -645.3]], [[226.3, -458.2], [409.6, -656.6]], [[402.5, -559.7], [-8, -133]]].flatMap(line => line.slice(1).flatMap(([x, z], i) => {
  const [ax, az] = line[i], n = Math.ceil(Math.hypot(x - ax, z - az) / 90);
  return Array.from({ length: n }, (_, k) => [ax + (x - ax) * (k + 0.5) / n, az + (z - az) * (k + 0.5) / n, Math.max(Math.abs(x - ax), Math.abs(z - az)) / n / 2 + 15]);
}));

/* The market before the pavilions, opposite Valkas iela 3 and 1: tables of dark red laths on frames of steel, in rows behind the
   hedge, bare on the pictures of March 2020; tents and umbrellas over some of them as on the orthophoto of a summer day.
   TABLES: a row from s to s, d of its middle. TENTS: [s, d, half its side, colour], UMBRELLAS: [s, d, the radius, colour] */
const TABLE = { half: 1.35, deep: 0.42, h: 0.82, gap: 0.5 };
const TABLES = [[1471.5, 1506.5, -9.6], [1517.5, 1550, -9.6], [1572, 1589.5, -9.4], [1601.5, 1640, -9.6]];
const TENTS = [[1543.5, -11.6, 1.45, '#3f9a8a'], [1602, -11.6, 1.5, '#5fae9c'], [1610.5, -13.9, 1.4, '#2f8f92'], [1653, -11.4, 1.6, '#e0b92f']];
const UMBRELLAS = [[1478.4, -9.6, 1.4, '#d9713a'], [1493, -9.6, 1.25, '#c9ccc8'], [1520.6, -9.6, 1.4, '#d8803f'], [1531, -9.6, 1.2, '#9aa9b8'], [1573.4, -9.4, 1.3, '#d9bf38'], [1577.8, -9.4, 1.25, '#d8b530'], [1608, -9.6, 1.3, '#3d4650'], [1615.6, -9.6, 1.25, '#6d86ad'], [1621.6, -9.6, 1.2, '#d9c53c'], [1625.2, -9.6, 1.2, '#cfae34']];
// the tables of a row, [the middle s, d]
const tables = () => TABLES.flatMap(([a, b, d]) => { const L = 2 * TABLE.half + TABLE.gap, n = Math.floor((b - a + TABLE.gap) / L); return Array.from({ length: n }, (_, i) => [a + TABLE.half + i * L, d]); });
// over the crossing of Lielā Dārza iela by the corner: a mast in black and white, its arm holds the sign of the crossing. [s, d, how far the arm reaches, towards s]
const MAST = [1686.4, 9.4, 4.2, -1];
/* What of this stands in the way of a body: [x1, z1, x2, z2, half its width, its height]; the page (src/landmarks/valkas.js) and the
   server (server/world.mjs) put it up from here */
const vkSolids = () => tables().map(([s, d]) => [...at(s - TABLE.half + 0.1, d), ...at(s + TABLE.half - 0.1, d), TABLE.deep, TABLE.h]);

export { AXIS, CLEAR, LENGTH, MAST, PATHS, TABLE, TENTS, UMBRELLAS, WALKS, along, at, mid, tables, vkPaths, vkSolids, vkWalk };
