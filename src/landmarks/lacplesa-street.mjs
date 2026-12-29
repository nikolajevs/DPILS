/* ---- Lāčplēša iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/lacplesa-data.mjs): its middle, what it is paved with, how
   far its walks reach, the crossings, a few trees, the wall with the paintings by Stacijas iela. Read off the orthophoto of LGIA
   (0.25 m a pixel) and Mapillary pictures of 2019–2024; the tools are described in docs/city-places.md, "Lāčplēša iela". Numbers
   only: no drawing and no imports from the city, so that the streets (src/world/streets.js), the trees (src/world/trees.js), the
   landmark that draws the rest (src/landmarks/lacplesa.js), the server (server/world.mjs) and the test read the same.

   A place on the street is (s, d): s metres along its middle from Muzeja iela in the west to Stacijas iela in the east, d metres
   off it, + to the south. */
const AXIS = [[-1640.3, 1641], [-1526.2, 1572], [-1436.2, 1517.5], [-1432.5, 1515.3], [-1428.8, 1512.9], [-1421.8, 1508.8], [-1415.1, 1504.8], [-1306.9, 1438.8], [-1195.4, 1371.5], [-1089.4, 1308],
  [-1013.2, 1261.8], [-989.8, 1247.6], [-984.4, 1243], [-975, 1237.5], [-899.1, 1190.7], [-866, 1170.1], [-851.3, 1161.9], [-793.5, 1127.8], [-657.2, 1043.8], [-652.2, 1041.3]];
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

/* The drive under Vienības iela 11: OSM has it 2.6 m east of the passage the photographs show at the end of the house (pass of its
   description, src/landmarks/lacplesa-data.mjs). Every line that has one of its nodes takes it here: x, z of the map, x, z of the game */
const NODES = [[-1460.9, 1554.5, -1463, 1555.8], [-1467.4, 1543.5, -1469.7, 1544.9], [-1458.7, 1558.1, -1460.9, 1559.4], [-1468.5, 1541.7, -1470.8, 1543.1], [-1470.5, 1538.3, -1472.8, 1539.7]];
// a mapped line l (pts: flat x, z pairs) takes its place here
function lcLine(l) {
  const p = l.pts; if (l.cls > 5 || p[0] < -1600 || p[0] > -1400 || p[1] < 1500 || p[1] > 1640) return;
  for (let i = 0; i < p.length; i += 2) for (const [x, z, X, Z] of NODES) if (Math.abs(p[i] - x) < 0.15 && Math.abs(p[i + 1] - z) < 0.15) { p[i] = X; p[i + 1] = Z; }
}

/* The carriageway from kerb to kerb (src/world/street-tags.js says the same to the streets): from s, to s, half the width; the strip of
   round cobbles at each kerb and the setts between the two, 0 where it is asphalt */
const ROADS = [[0, 133.3, 4, 0], [133.3, 643.7, 4, 1.25], [643.7, 767.3, 4, 0], [767.3, 923.2, 4.3, 0], [923.2, 1156, 3.4, 0]];
/* The walks go from the kerb to the walls of the houses, as those of Saules iela. EDGE: how far from the middle the walk ends on the
   south and on the north, by s; between the numbers it goes straight. Beside a house it is the wall itself (as it stands in
   citydata.js), elsewhere the edge on the orthophoto and the photographs; 0: no walk, grass behind the kerb (the park). */
const EDGE = [
  [[0, 6.3], [127, 6.3], [128, 6.4], [137, 6.4], [199, 6.14], [238, 6.4], [264, 6.4], [265, 7], [268, 7], [269, 8.87], [282, 9.12], [283, 6.45], [298, 6.45], [299, 6.21], [300, 6.21], [348, 7], [349, 6.8], [369, 6.8], [370, 7.03], [383, 7.24], [384, 7], [395, 7], [396, 8.98], [410, 9.4], [433, 9.48], [474, 9.32], [491, 9.56], [492, 7], [526, 7], [527, 9.68], [566, 9.17], [567, 7], [630, 7], [631, 6.46], [657, 6.3], [658, 6.04], [741, 6], [742, 6.2], [759, 6.2], [760, 6.6], [784, 6.6], [785, 7.5], [787, 7.5], [788, 8.57], [792, 8.61], [793, 7.24], [836, 7.84], [837, 7.5], [839, 7.5], [840, 7], [904, 7], [905, 5.6], [923, 5.6], [924, 5.4], [925, 5.4], [926, 6.84], [932, 6.74], [933, 5.4], [992, 5.4], [993, 5.8], [1001, 5.8], [1002, 6.4], [1005, 6.4], [1006, 5.68], [1021, 6.65], [1022, 6.4], [1023, 6.4], [1024, 6.1], [1031, 6.1], [1032, 7.45], [1036, 7.28], [1037, 5.5], [1097, 5.5], [1098, 6.08], [1105, 6.19], [1110, 6.2], [1111, 5.62], [1156.5, 5.62]],
  [[0, 7], [28, 7], [29, 7.25], [52, 7.27], [53, 7], [68, 7], [69, 8.44], [121, 7.42], [123, 7.6], [124, 7.3], [237, 7.3], [238, 6.8], [262, 6.8], [263, 0], [388, 0], [389, 6.4], [396, 6.4], [397, 7], [514, 5.48], [515, 6.4], [525, 6.4], [526, 7.5], [527, 8.38], [543, 7.99], [544, 7.5], [545, 6.8], [567, 6.8], [569, 6.18], [583, 5.98], [584, 5.98], [585, 7.53], [589, 7.57], [590, 5.56], [618, 5.91], [619, 6.4], [621, 6.4], [622, 6.85], [643, 7], [739, 7], [740, 7.45], [747, 7.28], [748, 7], [777, 7], [778, 7.2], [905, 7.2], [906, 6.2], [925, 6.2], [926, 5.2], [943, 5.2], [944, 6.96], [945, 5.54], [958, 5.09], [959, 3.89], [976, 4.47], [981, 4.19], [984, 4.46], [986, 5.15], [988, 5.2], [989, 5.6], [1000, 5.6], [1001, 5], [1032, 5], [1033, 5.3], [1156.5, 5.3]],
];
function edge(s, d) { const E = EDGE[d > 0 ? 0 : 1]; let k = 0; while (k < E.length - 2 && s > E[k + 1][0]) k++; const [a, x] = E[k], [b, y] = E[k + 1]; return x + (y - x) * Math.max(0, Math.min(1, (s - a) / (b - a))); }
// where the walk is of asphalt and not of pavers (asph in src/world/street-tags.js): from s, to s, the side (1 south, −1 north)
const ASPHALT = [[263.2, 389.9, 1], [923.2, 1156, -1]];
/* The streets across it: [s, how far their walks reach from their middle]. There the walk of Lāčplēša iela is no wider than those of the
   city, NARROW from its kerb: the walk of the street across goes on from it, and comes down to the crossing with its kerb. */
const CROSS = [[0, 5.3], [130.8, 5.6], [247.3, 9], [389.9, 5.3], [520.2, 6], [649.4, 6], [772.7, 11], [906.3, 8], [996, 5.6], [1156, 6]], NARROW = 2.7, SLANT = 0.3;
// where the walk beside a line of the street ends at its point (x, z), the kerb h from the middle: on the side the way (dx, dz) has on its right (sg 1) or on its left (−1)
const sideOf = (s, dx, dz, sg) => { const m = mid(s); return (m[2] * dx + m[3] * dz) * sg > 0 ? 1 : -1; };
function lcWalk(x, z, dx, dz, sg, h) {
  const [s] = along(x, z), e = edge(s, sideOf(s, dx, dz, sg));
  return CROSS.some(([c, r]) => Math.abs(s - c) < r - SLANT / 2) ? Math.min(e, h + NARROW) : e;
}
// the line dp of the street with points added where its walk grows wider behind a corner and where its edge turns, and its half widths H at them
const TURNS = () => [...CROSS.flatMap(([c, r]) => [c - r, c - r + SLANT, c + r - SLANT, c + r]), ...EDGE.flat().map(e => e[0])];
function lcSplit(dp, H) {
  const P = [], W = [], T = TURNS();
  for (let i = 0; i < H.length; i++) {
    P.push(dp[2 * i], dp[2 * i + 1]); W.push(H[i]); if (i === H.length - 1) break;
    const [a] = along(dp[2 * i], dp[2 * i + 1]), [b] = along(dp[2 * i + 2], dp[2 * i + 3]); if (Math.abs(b - a) < 0.01) continue;
    let was = 0; for (const t of T.map(v => (v - a) / (b - a)).filter(t => t > 0.001 && t < 0.999).sort((u, v) => u - v)) {
      if ((t - was) * Math.abs(b - a) < 0.05) continue; was = t;
      P.push(dp[2 * i] + (dp[2 * i + 2] - dp[2 * i]) * t, dp[2 * i + 1] + (dp[2 * i + 3] - dp[2 * i + 1]) * t); W.push(H[i] + (H[i + 1] - H[i]) * t);
    }
  }
  return [P, W];
}

/* The crossings, true where zebras are painted (OSM, the orthophoto and the photographs), false where the walk only leads over */
const CROSSINGS = [[-1527.1, 1580.9, true], [-1532.9, 1571.2, true], [-1432.2, 1507.1, true], [-1425.6, 1517.9, true], [-1310.8, 1434, true], [-1303.9, 1443.8, true], [-1198.7, 1366, true], [-1192.2, 1377, true],
  [-980.8, 1249.8, true], [-971, 1244, true], [-967.7, 1232.9, true], [-978.4, 1230.9, true], [-989.8, 1247.6, true], [-988, 1237, true], [-895.1, 1196.2, true], [-885.1, 1181.9, true], [-882.9, 1169.9, true],
  [-874, 1163.7, true], [-851.3, 1161.9, true], [-783.8, 1121.5, true], [-793.5, 1127.8, true], [-657.2, 1043.8, true], [-663.1, 1030.4, true]];

/* The trees in the grass before the wall of the works by Muzeja iela, which the lidar of 2017 does not have: [s, d, kind
   (src/world/trees.js: 1 broadleaf), the radius of the crown, height] */
const ROW = [[22, 8.2, 1, 1.6, 6.5], [40.5, 8.1, 1, 2.3, 9], [52, 8.3, 1, 2, 8], [79, 8.2, 1, 1.8, 7]];
const LC_TREES = ROW.map(([s, d, kind, r, h]) => [...at(s, d), kind, r, h]);

/* The wall of the yard by Stacijas iela that the street artists painted for the friends of the city abroad (photographs of 2020): between
   s0 and s1, d from the middle, half its thickness, its height, how many panels */
const MURAL = { s0: 1098.4, s1: 1146.4, d: 5.75, half: 0.12, h: 2.35, n: 12 };
// what of it stops a body: [x1, z1, x2, z2, half its width, its height]
const lcSolids = () => [[...at(MURAL.s0, MURAL.d), ...at(MURAL.s1, MURAL.d), MURAL.half, MURAL.h]];

export { ASPHALT, AXIS, CROSS, CROSSINGS, EDGE, LC_TREES, LENGTH, MURAL, NODES, ROADS, ROW, along, at, edge, lcLine, lcSolids, lcSplit, lcWalk, mid };
