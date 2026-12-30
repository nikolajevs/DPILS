/* ---- Saules iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/saules-data.mjs): how far its walks reach, the trees at the
   kerb, the low walls, the red pavers. Read off the orthophoto of LGIA (0.25 m a pixel) and Mapillary pictures of 2019–2025; the
   tools are described in docs/city-places.md, "Saules iela". Numbers only: no drawing and no imports from the city, so that the
   streets (src/world/streets.js), the trees (src/world/trees.js), the landmark that draws the rest (src/landmarks/saules.js), the
   server (server/world.mjs) and the test read the same.

   The street comes in two pieces, on both sides of Vienības iela: from the dam of Daugavas iela to Vienības iela (WEST) and from
   Ģimnāzijas iela to Stacijas iela (EAST). A place on it is (piece, s, d): s metres along the middle from the west end of the
   piece, d metres off it, + to the south. */
const WEST = 0, EAST = 1;
const AXES = [
  [[-1826, 1652.3], [-1821.3, 1635.5], [-1815.3, 1626.1], [-1807.4, 1618.9], [-1714.9, 1563.5], [-1693.7, 1550.7], [-1675.4, 1539.7], [-1583.5, 1485.1], [-1482.5, 1422.6]],
  [[-1361.7, 1348.2], [-1320.5, 1324.5], [-1282.8, 1301.6], [-1249.1, 1281.6], [-1243.9, 1278.1], [-1137.9, 1215.1], [-1095, 1188.8], [-1038.8, 1153.2], [-1027.7, 1146.4], [-960.8, 1105.6], [-949.9, 1100.3], [-872.8, 1056.3], [-723.9, 964.2]],
];
const CUM = AXES.map(A => { const S = [0]; for (let i = 1; i < A.length; i++) S.push(S[i - 1] + Math.hypot(A[i][0] - A[i - 1][0], A[i][1] - A[i - 1][1])); return S; });
const LENGTH = CUM.map(S => S[S.length - 1]);
// the middle at s: x, z and the direction along it
function mid(p, s) {
  const A = AXES[p], S = CUM[p]; let k = 0; while (k < A.length - 2 && s > S[k + 1]) k++;
  const a = A[k], b = A[k + 1], L = S[k + 1] - S[k], ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, t = s - S[k];
  return [a[0] + ux * t, a[1] + uz * t, ux, uz];
}
const at = (p, s, d) => { const m = mid(p, s); return [m[0] - m[3] * d, m[1] + m[2] * d]; };
// (x, z) → [piece, s, d]
function along(x, z) {
  let best = null;
  AXES.forEach((A, p) => { for (let k = 0; k + 1 < A.length; k++) {
    const a = A[k], b = A[k + 1], L = CUM[p][k + 1] - CUM[p][k], ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, t = (x - a[0]) * ux + (z - a[1]) * uz, d = (z - a[1]) * ux - (x - a[0]) * uz, e = Math.abs(d) + Math.max(0, -t, t - L);
    if (!best || e < best[0]) best = [e, p, CUM[p][k] + t, d];
  } });
  return best.slice(1);
}

/* The walks go from the kerb to the walls of the houses, not 2.6 m as those of the city. EDGE: how far from the middle the walk ends on
   the south and on the north, by s; between the numbers it goes straight. Beside a house it is the wall itself (as it stands in
   citydata.js), elsewhere the edge on the orthophoto. The last house before Stacijas iela stands at the kerb: no walk there on the north. */
const EDGE = [
  [[[0, 5.7], [44, 5.7], [47, 6.5], [64, 6.54], [105, 7.72], [109, 7.05], [206, 7.05], [212, 7.4], [294, 7.44], [297, 7.5], [305, 8], [396, 8], [400, 6.2], [418, 6.2]],
    [[0, 5.7], [46, 5.7], [49, 7.42], [50, 7.79], [134, 8.01], [135, 8.1], [139, 7.2], [249, 7.4], [254, 8.41], [294, 8.06], [298, 6], [307, 5.67], [335, 5.22], [364, 5.1], [365, 6.1], [383, 5.7], [418, 5.6]]],
  [[[0, 6], [6, 8], [53, 8], [54, 7.89], [85, 8.42], [92, 9], [122, 8.21], [124, 8.29], [148, 8.16], [225, 8.64], [254, 8.58], [255, 8.25], [264, 6.9], [306, 6.47], [310, 6.53], [311, 7.36], [312, 7.8], [330, 6.7], [392, 6.7], [400, 8], [461, 8], [470, 6.5], [488, 6.5], [497, 9.2], [545, 7.98], [547, 6.77], [562, 6.6], [568, 6.9], [576, 6.2], [744, 6.2]],
    [[0, 6], [7, 7.8], [8, 7.34], [9, 6.68], [10, 6.68], [52, 7.6], [55, 8.33], [77, 8.3], [87, 7.68], [121, 8.03], [123, 8.2], [132, 6.6], [136, 6.62], [137, 6.48], [217, 6.93], [253, 6.84], [254, 6.96], [262, 6.4], [266, 6.41], [273, 6.78], [274, 6.44], [288, 6.49], [289, 6.36], [304, 6.45], [310, 7], [385, 7], [396, 8.6], [397, 8.54], [399, 7.6], [435, 6.86], [436, 6.86], [437, 7.08], [462, 6.85], [470, 6.2], [482, 9.9], [483, 7.7], [484, 6.7], [530, 7.4], [546, 8.3], [547, 6.66], [548, 6.66], [553, 8.55], [554, 8.3], [558, 8.3], [572, 7.8], [575, 8.34], [576, 7.01], [603, 7.8], [606, 7.74], [607, 7.39], [626, 7.15], [627, 7.35], [634, 7.77], [672, 7.85], [673, 8.1], [680, 6.2], [721, 6.2], [723, 3.72], [744, 3.62]]],
];
function edge(p, s, d) { const E = EDGE[p][d > 0 ? 0 : 1]; let k = 0; while (k < E.length - 2 && s > E[k + 1][0]) k++; const [a, x] = E[k], [b, y] = E[k + 1]; return x + (y - x) * Math.max(0, Math.min(1, (s - a) / (b - a))); }
/* The streets across it with a crossing of their own by the corner: [piece, s, how far their walks reach from their middle]. There the walk
   of Saules iela is no wider than those of the city, NARROW from its kerb: the walk of the street across goes on from it, and comes down
   to the crossing with its kerb. */
const CROSS = [[EAST, 0, 5.3], [EAST, 130.8, 5.3], [EAST, 260.4, 5.3], [EAST, 377.3, 5.9], [EAST, 390.3, 5.9], [EAST, 468.6, 5.3]], NARROW = 2.7, SLANT = 0.3;
// the head of the strip between the carriageways of Viestura iela, south of the street: from s to s, how far its paving reaches, over the end of the walk of that street
const HEAD = [EAST, 377, 390.5, 7.7];
// where the walk beside a street line with the tag `walls` ends at its point (x, z), the kerb h from the middle: on the side the way (dx, dz) has on its right (sg 1) or on its left (−1)
function saWalk(x, z, dx, dz, sg, h) {
  const [p, s] = along(x, z), m = mid(p, s), d = (m[2] * dx + m[3] * dz) * sg, e = edge(p, s, d);
  if (p === HEAD[0] && d > 0 && s > HEAD[1] && s < HEAD[2]) return HEAD[3];
  return CROSS.some(([q, c, r]) => q === p && Math.abs(s - c) < r - SLANT / 2) ? Math.min(e, h + NARROW) : e;
}
// the line dp of such a street with points added where its walk grows wider behind a corner, and its half widths H at them
function saSplit(dp, H) {
  const P = [], W = [];
  for (let i = 0; i < H.length; i++) {
    P.push(dp[2 * i], dp[2 * i + 1]); W.push(H[i]); if (i === H.length - 1) break;
    const [p, a] = along(dp[2 * i], dp[2 * i + 1]), [q, b] = along(dp[2 * i + 2], dp[2 * i + 3]); if (p !== q || Math.abs(b - a) < 0.01) continue;
    const ts = CROSS.flatMap(([o, c, r]) => o === p ? [c - r, c - r + SLANT, c + r - SLANT, c + r].map(v => (v - a) / (b - a)) : []).filter(t => t > 0.001 && t < 0.999).sort((u, v) => u - v);
    for (const t of ts) { P.push(dp[2 * i] + (dp[2 * i + 2] - dp[2 * i]) * t, dp[2 * i + 1] + (dp[2 * i + 3] - dp[2 * i + 1]) * t); W.push(H[i] + (H[i + 1] - H[i]) * t); }
  }
  return [P, W];
}

/* The trees at the kerb, young ones in square pits as the orthophoto and the pictures of May 2020 show them, moved off the asphalt where
   the carriageway of the game is wider: [piece, s, d, kind (src/world/trees.js: 1 broadleaf), the radius of the crown, height] */
const PITS = [
  ...[17, 23.5, 29, 35.5, 41.5].map((s, i) => [EAST, s, -4.7, 1, 1.5 + 0.2 * (i % 3), 6 + i % 2]), ...[57.5, 63, 70].map((s, i) => [EAST, s, -4.7, 1, 1.7 + 0.2 * (i % 2), 6.5 + i % 2]), ...[92, 98.7, 105, 111, 117.5].map((s, i) => [EAST, s, -4.7, 1, 1.6 + 0.2 * (i % 3), 6 + i % 2]),
  ...[17, 23.5, 30, 36, 41.7].map((s, i) => [EAST, s, 5.2, 1, 1.7 + 0.2 * (i % 2), 6.5 + i % 2]), [EAST, 57.4, 5.2, 1, 1.3, 5.5], [EAST, 62.6, 5.2, 1, 1.1, 5], [EAST, 67.8, 5.2, 1, 2.1, 7.5], [EAST, 100, 5.2, 1, 2, 7.5], [EAST, 110.5, 5.2, 1, 2.1, 7.5],
  [EAST, 146, 5, 1, 2.6, 9.5], [EAST, 184.5, 5, 1, 2, 8], [EAST, 214.4, 5, 1, 2.4, 9], [EAST, 281, 4.8, 1, 2.6, 10], [EAST, 337.5, 5, 1, 1.8, 7], [EAST, 410.5, -4.6, 1, 2.4, 9], [EAST, 400.5, 5, 1, 3.2, 13], [EAST, 454.5, 5, 1, 2.6, 11],
  [WEST, 240, -4.7, 1, 3.6, 13], [WEST, 327.5, -4.3, 1, 2.8, 11], [WEST, 367, -4.3, 1, 2.6, 10],
];
// other trees, with no pit: the row behind the walk along the university, cut round, and those in the grass
const ROW = [
  ...[352, 358.5, 371.5, 378, 384.5, 391].map((s, i) => [WEST, s, 9.6, 1, 2.9 + 0.2 * (i % 2), 6.6]),
  [WEST, 144, -8.6, 1, 3.8, 14], [WEST, 157, -8.6, 1, 4, 15], [WEST, 193, -8.4, 1, 3.4, 13], [WEST, 203, -8.8, 1, 3.6, 14], [WEST, 226, -8.4, 1, 3.6, 14], [EAST, 385, -9, 1, 3.4, 13], [EAST, 390.5, -9.6, 1, 3.6, 14],
  [EAST, 609, 8.6, 1, 3.6, 14], [EAST, 657, 8.2, 1, 3.8, 15], [EAST, 687, 8, 1, 3.2, 13],
];
const SA_TREES = [...PITS, ...ROW].map(([p, s, d, kind, r, h]) => [...at(p, s, d), kind, r, h]);
const PIT_AT = PITS.map(([p, s, d]) => at(p, s, d)), inPit = (x, z) => x < -700 && x > -1900 && z > 900 && z < 1700 && PIT_AT.some(q => Math.abs(q[0] - x) < 0.05 && Math.abs(q[1] - z) < 0.05);
const PIT = 0.7;   // half the square of earth round a trunk

/* The low walls, each a line of (s, d) with half its thickness, its height and what it is of: `granite` — the edge of grey slabs round the
   lawns by Muzeja iela; `concrete` — the retaining wall before Viestura iela 60; `arches` — the white wall of the yard at 22, with
   blind arches, as high as a storey */
const WALLS = [
  { of: 'granite', p: WEST, line: [[109, 7.35], [164.4, 7.35], [164.4, 15]], half: 0.2, h: 0.46 },
  { of: 'granite', p: WEST, line: [[179, 15], [179, 7.35], [205, 7.35]], half: 0.2, h: 0.46 },
  { of: 'concrete', p: EAST, line: [[409, 8.25], [462, 8.25]], half: 0.13, h: 1.35 },
  { of: 'arches', p: EAST, line: [[7.6, 8.3], [44.5, 8.3]], half: 0.17, h: 3.5 },
];
// what of the walls stands in the way of a body: [x1, z1, x2, z2, half its width, its height]
const saSolids = () => WALLS.flatMap(({ p, line, half, h }) => line.slice(1).map((b, i) => [...at(p, ...line[i]), ...at(p, ...b), half, h]));

/* The red pavers over the grey ones of the walk, where cars stand along the kerb: [piece, from s, to s, from d, to d] */
const RED = [[WEST, 110, 152, 3.2, 5], [WEST, 181, 199, 3.2, 5], [WEST, 312, 396, 3.2, 5.1]];
// the red crossing with a light border, level with the walks, by Muzeja iela: [piece, from s, to s, half its width]
const TABLE = [WEST, 169, 175, 2.95];

export { AXES, EAST, LENGTH, PIT, PITS, RED, SA_TREES, TABLE, WALLS, WEST, along, at, edge, inPit, mid, saSolids, saSplit, saWalk };
