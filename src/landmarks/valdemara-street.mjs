/* ---- Krišjāņa Valdemāra iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/valdemara-data.mjs): its middle, its walks, the crossings,
   the trees in the strips of cobbles, the small things on the walks. Read off the orthophoto of LGIA (0.25 m a pixel) and
   Mapillary pictures of 2020–2024; the tools are described in docs/city-places.md, "Krišjāņa Valdemāra iela". Numbers only: no
   drawing and no imports from the city, so that the streets (src/world/streets.js), the trees (src/world/trees.js), the server and
   the tests read the same.

   A place on the street is (s, d): s metres along its middle from Alejas iela in the south-west to Stacijas iela in the north-east,
   d metres off it, + to the south-east. Between s 702 and 1014 lies the park, where there is no street. */
const AXIS = [[-1459.6, 1791.7], [-1454.9, 1785.8], [-1423.2, 1766.6], [-1416.1, 1761.5], [-1394.2, 1747], [-1324, 1704.9], [-1306.5, 1692.9], [-1237.2, 1652.2],
  [-1194.85, 1624.96], [-1083.6, 1558.7], [-1040.9, 1534.1], [-971.2, 1491.6], [-888.6, 1440.8], [-872.1, 1430.6], [-862.7, 1423.8], [-596.4, 1260.7], [-568.3, 1244.5], [-508.7, 1208.1]];
const S = [0]; for (let i = 1; i < AXIS.length; i++) S.push(S[i - 1] + Math.hypot(AXIS[i][0] - AXIS[i - 1][0], AXIS[i][1] - AXIS[i - 1][1]));
const LENGTH = S[S.length - 1], PARK = [702, 1014];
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

/* The carriageway from kerb to kerb and what of it at each kerb is cobbles (src/world/street-tags.js says the same to the streets,
   hw and strip; tools/valdemara-street-test.mjs holds the two together): from s, to s, half the width, the strip */
const ROADS = [[0, 53.3, 3.4, 0], [53.3, 170.7, 4.3, 0], [170.7, 313.5, 4.45, 1.25], [313.5, 443, 5, 1.35], [443, 573.9, 4.7, 1.3], [573.9, 690.2, 4.9, 1.2], [690.2, 701.9, 4.9, 0], [1014.2, 1116.4, 3.7, 0]];
/* The nodes of Ģimnāzijas iela and of Viestura iela: OSM has them 1.6 m and 1 m nearer the houses of the north-west side than the
   middle between the kerbs lies, and it jogs a metre aside before the latter. Every line that has the node takes it here: x, z of the map, x, z of the game */
const NODES = [[-1195.7, 1623.6, -1194.85, 1624.96], [-872.7, 1429.8, -872.1, 1430.6], [-888.6, 1441.3, -888.6, 1440.8], [-884.1, 1437.5, -884.1, 1438]];
/* The mapped footways along the street from Teātra iela to the park: the raised walks at the kerb take their place. The ones that
   lead across, the two at the ends and the one before the council stay, narrower, of asphalt. */
const REACH = 9, WALK = [57, 703], ASPHALT = '#83847f', FLAT = 8;   // the pattern of src/core/paving.js (LAY)
// a mapped line l (pts: flat x, z pairs) takes its place here; false: it is not laid
function kvWalk(l) {
  const p = l.pts, n = p.length;
  if (p[0] < -1475 || p[0] > -495 || p[1] < 1195 || p[1] > 1805) return true;
  if (l.cls <= 5) { for (let i = 0; i < n; i += 2) for (const [x, z, X, Z] of NODES) if (Math.abs(p[i] - x) < 0.15 && Math.abs(p[i + 1] - z) < 0.15) { p[i] = X; p[i + 1] = Z; } return true; }
  if (l.cls !== 6 || l.lay !== undefined) return true;
  let s0 = Infinity, s1 = -Infinity; for (let i = 0; i < n; i += 2) { const [s, d] = along(p[i], p[i + 1]); if (Math.abs(d) > REACH + 0.5) return true; s0 = Math.min(s0, s); s1 = Math.max(s1, s); }
  if (s1 - s0 < 4) return true;
  if (s0 > WALK[0] && s1 < WALK[1] && !(s0 > 162 && s1 < 187)) return false;   // but for the ones over the tracks of Vienības iela
  if (s1 < 60 || s0 > PARK[1]) { l.hw = 0.95; l.lay = FLAT; l.col = ASPHALT; }
  return true;
}
/* The crossings, true where zebras are painted (the orthophoto and the photographs), false where the walk only leads over */
const CROSSINGS = [[59.5, 0, true], [53.3, -8.6, true], [189, 0, false], [313.5, -6, false], [313.5, 6, false], [437, 0, true], [443, -7, true], [443, 5.7, true], [579.5, 0, false], [574, -6, false], [574, 6, false],
  [682, 0, true], [695.8, 0, true], [690.2, -6.2, true]].map(([s, d, on]) => [...at(s, d), on]);

/* The trees that stand in the cobbles at the kerb, each in a square of earth, and in the grass before the walk at the south-west
   end, about where the photographs show their trunks; the heights are the lidar's of 2017. The crowns are cut back from the walls.
   [s, d, kind (src/world/trees.js: 1 broadleaf, 2 birch), the radius of the crown, height] */
const ROW = [[73, -5.4, 1, 3.4, 15], [107, -5.4, 1, 3.4, 14], [117, -5.4, 1, 3, 13], [125, -5.4, 1, 2.8, 12], [135, -5.4, 1, 2.8, 12], [148, -5.4, 1, 3.6, 15],
  [191.5, -3.8, 1, 2.6, 10], [262, -3.8, 1, 3, 15], [273, -3.8, 1, 3.2, 16], [285.5, -3.8, 1, 2.9, 13], [297.5, -3.8, 1, 2.6, 12],
  [325, -4.3, 1, 3, 13], [350.5, -4.3, 1, 2.6, 12], [361, -4.3, 1, 3.4, 15], [372, -4.3, 1, 3.4, 16], [388, -4.3, 1, 3.2, 14], [400, -4.3, 1, 3.4, 15], [408, -4.3, 1, 3, 13], [428.5, -4.3, 1, 2.2, 9],
  [395.5, 4.3, 1, 3.2, 14], [409, 4.3, 1, 3, 13], [431.5, 4.3, 1, 2.6, 11], [287, 3.8, 1, 1.3, 5], [297, 3.8, 1, 1.2, 4.5],
  [453, -4, 1, 2.9, 12], [459, -4, 1, 3, 13], [464, -4, 1, 2.6, 11], [470, -4, 1, 3, 13], [481, -4, 1, 2.9, 12], [507.5, -4, 1, 3.1, 14], [520.5, -4, 1, 3.2, 15], [540, -4, 1, 3.3, 15], [560.5, -4, 1, 3, 14],
  [506.5, 4, 1, 2, 9], [513, 4, 1, 1.9, 8], [518, 4, 1, 2.3, 9], [544, 4, 1, 2.3, 9], [564, 4, 1, 3, 11],
  [583.5, 4.3, 1, 3, 13], [591.5, 4.3, 1, 3.2, 14], [598, 4.3, 1, 1.4, 5.5], [595.5, -4.3, 1, 1.7, 7], [615.5, -4.3, 1, 1.8, 8], [620, -4.3, 1, 2, 8], [625.5, -4.3, 1, 1.8, 8], [631, -4.3, 1, 2.1, 9], [640.5, -4.3, 1, 2.6, 12],
  [629, 4.3, 1, 3.6, 16], [636, 4.3, 1, 3, 13], [648, 4.3, 1, 3.3, 15], [658.5, 4.3, 1, 1.2, 4.5], [665, 4.3, 1, 1.7, 5.5]];
const KV_TREES = ROW.map(([s, d, kind, r, h]) => [...at(s, d), kind, r, h]);

/* What stands on the walks, where the photographs show it (2020–2024). The signs: [s, d, what, the side of the world its face looks to,
   degrees from the north]: 'no' the red disc of no entry, 'one' a one-way street, 'walk' a crossing, 'yield' a triangle on its point */
const SIGNS = [[13.3, 4.2, 'no', 238], [44.4, -4.2, 'one', 58], [47.6, 7.4, 'walk', 130], [61.7, -7.2, 'walk', 318], [323, 5.7, 'no', 238], [1107, 5.2, 'yield', 238]];
// the waste containers: [s, d, how many, their colours]; the cabinets of the cables: [s, d, half the width, height]; the litter bins; the poles of the flags before GASO
const CONTAINERS = [[274.5, 5.05, 2, ['#26292b', '#2f6b3f']], [613, 5.55, 2, ['#2f6b3f', '#d1a62a']]];
const CABINETS = [[109.4, -6.9, 0.4, 1.1], [267.3, 7, 0.35, 1.1], [306, -4.85, 0.5, 1.25], [1056.8, 7.3, 0.4, 1.1], [1076.3, 7.5, 0.4, 1.1]];
const BINS = [[69.3, 7.4], [311.2, -7.4], [317.8, 7.9], [1104, -5.6]];
const FLAGPOLES = [[1032, 9.4], [1035.5, 9.4], [1039, 9.4]];
// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const kvSolids = () => [...CONTAINERS.map(([s, d, n]) => [s, d, n * 0.7 - 0.1, 0.5, 1.2]), ...CABINETS.map(([s, d, w, h]) => [s, d, w, 0.24, h]), ...BINS.map(([s, d]) => [s, d, 0.05, 0.26, 0.63])]
  .map(([s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...at(s - k, d), ...at(s + k, d), half, h]; });

// the driveway of cobbles through the house 21, at the corner of Ģimnāzijas iela, into its yard: the line, half its width, the pattern, the colour
const PATHS = [[[337.2, -7.6], [337.1, -21.5], [342, -26.5], 1.6, 9, '#77736c']];
const kvPaths = () => PATHS.map(p => { const pts = p.filter(Array.isArray), [hw, lay, col] = p.slice(pts.length); return { cls: 6, pts: pts.flatMap(([s, d]) => at(s, d)), hw, lay, col }; });

export { AXIS, BINS, CABINETS, CONTAINERS, CROSSINGS, FLAGPOLES, KV_TREES, LENGTH, PARK, ROADS, ROW, SIGNS, along, at, kvPaths, kvSolids, kvWalk, mid };
