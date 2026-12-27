/* ---- Parādes iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/parades-data.mjs) and the park: its sidewalk, the grass
   between it and the carriageway, the trees, the fences. Read off the orthophoto of LGIA (0.25 m a pixel) and Mapillary
   pictures of 2020–2024; the tools are described in docs/city-places.md, "Parādes iela". Numbers only: no drawing and no
   imports from the city, so that the streets (src/world/streets.js), the trees (src/world/trees.js), the landmark that draws
   it (src/landmarks/parades.js) and the server (server/world.mjs) read the same.

   A place on the street is (s, d): s metres along its middle from Cietokšņa iela to the west, d metres off it, + to the
   north, where the houses stand. The houses of the game stand up to 2 m farther from the middle than in the picture, so the
   sidewalk is laid to their walls and the grass is that much wider. */
const AXIS = [[-1366, 1092], [-1376, 1099.2], [-1481.9, 1165.2], [-1581.6, 1227.7], [-1599, 1238.6], [-1663.7, 1282.3], [-1702.7, 1302.6], [-1755.6, 1333.8], [-1803.4, 1362.1], [-1906.4, 1423.4], [-1997.7, 1477.2]];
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

/* The sidewalks. OSM maps them as footways of their own, and the streets draw them: a path 2 m wide where a walk of pavers
   three metres wide lies. WALKS: a mapped line by its two ends (x1, z1, x2, z2), half its width here and, where it does not lie
   where the walk of the game must, the line it takes instead, as (s, d). The street itself then has kerbs and no walks of
   its own (src/world/street-tags.js, kerb). */
const WALKS = [
  [-1589.8, 1221.6, -1380.2, 1094.7, 1.9, [[258.5, 9], [250, 7.6], [138, 7.6], [112, 6.6], [70, 6.6], [62, 7.8], [13.5, 7.8]]],
  [-1380.2, 1094.7, -1375.5, 1091.8, 1.9, [[13.5, 7.8], [7.6, 7.3]]],
  [-1675.5, 1280.5, -1607.2, 1237.7, 2.3, [[363, 7], [353, 7.9], [343, 10], [300, 8.7], [281.6, 7.9]]],
  [-1675.5, 1280.5, -1680, 1283.1, 1.45], [-1680, 1283.1, -1804.5, 1354.4, 1.45], [-1804.5, 1354.4, -1809, 1357.3, 1.45], [-1906.8, 1415.9, -1809, 1357.3, 1.45],
  [-1912.4, 1419, -1906.8, 1415.9, 1.45], [-1949, 1440.8, -1912.4, 1419, 1.45], [-1952.9, 1443.1, -1949, 1440.8, 1.45], [-2021.7, 1484, -1952.9, 1443.1, 1.45],
  [-1597.4, 1253.2, -1684.6, 1306.1, 1.5], [-1691.4, 1310.4, -1992.4, 1516.8, 1.5], [-1684.6, 1306.1, -1691.4, 1310.4, 1.5],
];
/* What is paved besides, laid by the streets in the same way: from (s, d) to (s, d), half its width, the pattern (LAY of
   src/core/paving.js: 2 herringbone, 9 cobbles; none: the pavers of the walk), the colour. The carriageways lie over it. */
const PATHS = [
  [[124.2, 2.8], [124.2, 5.4], 1.8], [[124.2, -2.8], [124.2, -6.6], 1.8],   // the crossing by Ģimnāzijas iela
  [[219, 3.1], [219, 6], 0.8], [[298.2, -0.5], [298.2, 9.6], 6.2], [[600.8, 3.1], [600.8, 10.6], 1.9],   // to a door of 13, before the door of 11, to the gate of the kindergarten
  [[268.1, 3], [268.1, 8.9], 3.9, 9, '#85796b'], [[270, -3.2], [270.2, -12], [271.5, -30], [273, -56], 3.6, 9, '#85796b'],   // the islands of Vienības iela: old cobbles
  [[504, 25], [504, 37.5], 7, 2, '#8f8778'],   // the square before the school
];
/* The carriageway, where the mapped line swings 2 m aside at the crossing of Vienības iela and the photographs show it straight:
   a mapped line by its two ends, the line it takes */
const ROADS = [[-1581.6, 1227.7, -1755.6, 1333.8, [[254.8, 0], [261.5, 0.3], [275.3, 0], [285, -1], [353.4, -0.9], [365.1, -0.8], [397.4, 0], [458.8, 0]]]];
const W_KIND = 0, W_COL = '#8f8b83';   // the walk itself: pavers of mixed sizes, grey
const prPaths = () => PATHS.map(p => { const pts = p.filter(Array.isArray), [hw, lay = W_KIND, col = W_COL] = p.slice(pts.length); return { cls: 6, pts: pts.flatMap(([s, d]) => at(s, d)), hw, lay, col }; });
// a mapped footway or street l (pts: flat x, z pairs) takes its width and its line here
function prWalk(l) {
  if ((l.cls !== 6 && l.cls !== 3) || l.pts[0] < -2030 || l.pts[0] > -1370 || l.pts[1] < 1090) return;
  const p = l.pts, n = p.length, same = (i, x, z) => Math.abs(p[i] - x) < 0.3 && Math.abs(p[i + 1] - z) < 0.3;
  const w = (l.cls === 6 ? WALKS : ROADS).find(w => same(0, w[0], w[1]) && same(n - 2, w[2], w[3]) || same(0, w[2], w[3]) && same(n - 2, w[0], w[1])); if (!w) return;
  if (l.cls === 3) { l.pts = [w[0], w[1], ...w[4].slice(1, -1).flatMap(([s, d]) => at(s, d)), w[2], w[3]]; return; }   // its ends are met by other streets
  l.hw = w[4]; l.lay = W_KIND; l.col = W_COL; if (w[5]) l.pts = w[5].flatMap(([s, d]) => at(s, d));
}

/* The red crossing before the school (OSM: a table, traffic_calming=table): from, to, half its width. The ribbed yellow strips
   where the walk meets a crossing: from, to along the street, the near and the far edge */
const TABLE = [482.2, 488.6, 2.96];
const TACTILE = [[483.9, 486.9, 3.25, 3.85], [483.9, 486.9, -3.25, -3.85], [517.6, 520.6, -3.25, -3.85], [640.5, 643.5, 3.25, 3.85], [640.5, 643.5, -3.25, -3.85],
  [122.7, 125.7, 3.25, 3.85], [265.3, 265.9, 8.9, 10.8], [270.6, 271.2, 8.9, 10.8]];
const FLAGPOLES = [[-1813.3, 1326.9], [-1811.6, 1329.6], [-1809.9, 1332.3]];
/* The trees by the walk that the lidar of 2017 did not tell apart, set by the photographs of May 2020: young ones before the house 17
   (their places from the orthophoto), and west of Teātra iela an avenue, limes in the grass by the carriageway and birches
   behind the walk, about where the pictures show their trunks. [s, d, kind (src/world/trees.js: 1 broadleaf, 2 birch), the radius of the crown, height] */
const ROW = [[21, 4.5, 1, 2.5, 9], [33, 4.5, 1, 3, 10], [43, 4.5, 1, 1.4, 5], [48.5, 4.5, 1, 2.9, 9.5], [56, 4.5, 1, 1.4, 5],
  [394, 4.05, 1, 3.2, 14], [418, 4.2, 1, 3, 13], [427, 4.15, 1, 3.4, 15], [439, 4.4, 1, 3.2, 14], [448, 4.3, 1, 3, 13], [462, 3.95, 1, 3.6, 16], [471, 3.95, 1, 3.2, 14], [497, 3.95, 1, 3.4, 15],
  [419, 10.4, 2, 2.4, 17], [425, 10.2, 2, 2.2, 16], [441, 9.9, 2, 2.4, 18], [446, 10.4, 2, 2.2, 16], [458, 9.8, 2, 2.4, 17], [465, 9.6, 2, 2.3, 18], [500, 9.4, 2, 2.5, 18], [505, 10, 2, 2.3, 17],
  [540, 4.2, 1, 3.2, 14], [549, 4.3, 1, 3, 13], [559, 4.2, 1, 3.3, 15], [577, 4.3, 1, 3.2, 14], [588, 4.2, 1, 3, 14], [609, 4.3, 1, 3.3, 15], [619, 4.2, 1, 3, 13],
  [546, 8.8, 2, 2.4, 17], [593, 8.8, 2, 2.3, 17], [596.5, 8.8, 2, 2.2, 16], [608, 8.9, 1, 3.4, 16],
  [652, 4.3, 1, 3, 13], [664, 4.2, 1, 3.3, 14], [693, 4.2, 1, 3.2, 14], [703, 4.3, 1, 3, 13], [722, 4.2, 1, 3.2, 14]];
const PR_TREES = ROW.map(([s, d, kind, r, h]) => [...at(s, d), kind, r, h]);

export { AXIS, FLAGPOLES, LENGTH, PR_TREES, TABLE, TACTILE, WALKS, W_COL, W_KIND, along, at, mid, prPaths, prWalk };
