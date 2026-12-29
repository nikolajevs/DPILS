/* ---- Imantas iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/imantas-data.mjs): the two carriageways, the grass between
   them with its trees, lamps and railing, the walks, the grass by the kerbs, the lay-bys of the bus stops. Read off the
   orthophoto of LGIA (0.25 m a pixel) and Mapillary pictures of 2019–2021; the tools are described in docs/city-places.md, "Imantas
   iela". Numbers only: no drawing and no imports from the city, so that the streets (src/world/streets.js), the trees
   (src/world/trees.js), the guard rails (src/world/guard-rails.mjs), the fences (tools/school-hand.js) and the tests read the same.

   A place on the street is (s, d): s metres along the south carriageway from Daugavas iela to Viestura iela, d metres off its middle,
   + to the south. The middle of the north carriageway lies at d = −9. The houses of the game stand up to 2 m nearer to the middle than
   in the pictures on the north side, so the walk there is that much narrower. */
const AXIS = [[-1582.8, 1742.2], [-1398.3, 1632.1], [-1351.5, 1603.2], [-1236.9, 1533.9], [-1144.9, 1478.8], [-913.7, 1338.7]];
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

/* The carriageways: two lanes each, HALF their half width. OSM draws the north one 8 to 9.3 m off the south one; here it runs straight.
   ROADS: a mapped line by its two ends, the line it takes between them, as (s, d) */
const HALF = 3.25, NORTH = -9;
const ROADS = [[-1371.4, 1605.1, -1589.8, 1737.1, [[235, NORTH], [101, NORTH], [30, NORTH], [12, -8.7]]], [-928.3, 1336.7, -1371.4, 1605.1, [[755, NORTH], [404, NORTH], [382, NORTH], [270, NORTH]]]];
/* The grass between them, HALF + KERB off either middle: from s to s, its ends rounded; asphalt in between, where the streets cross */
const ISLANDS = [[12.5, 127.8], [138.4, 244.3], [266.8, 387], [397, 517.2], [528.6, 646.7], [658.4, 766]];
// the bus stops: the side (+1 south, −1 north), from s to s at its full depth, how deep, and over how many metres the kerb runs out to it
const BAYS = [[1, 160, 182, 2.1, 7], [-1, 93, 119, 1.3, 6]];
// how far the outer kerb of a side is from the middle of its carriageway at s
const outer = (side, s) => HALF + BAYS.reduce((w, [g, a, b, deep, run]) => g === side ? Math.max(w, deep * Math.max(0, Math.min(1, (s - a) / run + 1, (b - s) / run + 1))) : w, 0);
/* how far the inner kerb is at s, gap the distance between the two middles: null where the asphalt of the two meets */
function inner(s, gap) {
  const I = ISLANDS.find(([a, b]) => s >= a - 1e-6 && s <= b + 1e-6); if (!I) return null;
  const r = gap / 2 - HALF, u = Math.min(s - I[0], I[1] - s); return u >= r ? HALF : gap / 2 - Math.sqrt(Math.max(0, r * r - (r - u) * (r - u)));
}
// the points of a carriageway (flat x, z pairs) with more of them where its width changes
function cut(p) {
  const want = []; for (const [, a, b, , run] of BAYS) want.push(a - run, a, b, b + run);
  for (const I of ISLANDS) for (const [e, g] of [[I[0], 1], [I[1], -1]]) for (const u of [-0.02, 0, 0.08, 0.25, 0.5, 0.85, 1.3]) want.push(e + g * u);
  const out = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    const a = along(p[i - 2], p[i - 1])[0], b = along(p[i], p[i + 1])[0], T = want.map(s => (s - a) / (b - a)).filter(t => t > 1e-4 && t < 1 - 1e-4).sort((u, v) => u - v);
    for (const t of T) out.push(p[i - 2] + (p[i] - p[i - 2]) * t, p[i - 1] + (p[i + 1] - p[i - 1]) * t);
    out.push(p[i], p[i + 1]);
  }
  return out;
}

/* The walks, raised as every other in the city, of grey pavers from the kerb or from the grass before it to the walls:
   [side, from s, to s, where it begins off the middle (0: at the kerb), where it ends, the same at its other end]. */
const pits = (side, a, b, at, half, grass, end) => { const out = []; let s = a; for (const p of at) { out.push([side, s, p - half, 0, end], [side, p - half, p + half, grass, end]); s = p + half; } out.push([side, s, b, 0, end]); return out; };
const PITS = [457.2, 463.6, 470.6, 477.2, 484.2, 491.8];
const WALKS = [
  [1, 41, 84, 5.6, 8.6], [1, 84, 96, 0, 8.6], [1, 96, 121, 5.2, 8.6], [1, 121, 145.5, 0, 8.8], [1, 145.5, 152.5, 5.2, 8.8], [1, 152.5, 199, 0, 8.8], [1, 199, 212.5, 5.2, 8.8], [1, 212.5, 218.5, 0, 9.4], [1, 218.5, 231.5, 5.3, 11.1],
  [1, 231.5, 264, 0, 9.1], [1, 264, 273, 0, 9.1], [1, 273, 321.5, 5.2, 9.1], [1, 321.5, 331, 0, 9.4], [1, 331, 377.5, 5.2, 9.7], [1, 377.5, 400, 0, 9.7], [1, 400, 407, 0, 9.2], [1, 407, 436.5, 5.2, 9.2], [1, 436.5, 453, 0, 9.1],
  ...pits(1, 453, 508, PITS, 1.25, 5, 9), [1, 508, 516.5, 0, 9], [1, 516.5, 538, 0, 7.8], [1, 538, 547.5, 4.9, 7.8], [1, 547.5, 613, 4.9, 8.2], [1, 613, 623, 0, 8.2], [1, 623, 639, 4.9, 8.2],
  [1, 639, 660, 0, 8.2], [1, 660, 667, 0, 9.6], [1, 667, 702, 5.2, 9.5, 5.2, 9.1], [1, 702, 708, 0, 9.1], [1, 708, 717.5, 5.2, 8.8], [1, 717.5, 727, 0, 8.8], [1, 727, 760, 5, 8.7], [1, 760, 769, 0, 8.7],
  [-1, 86, 126, 0, 16.9], [-1, 126, 173, 0, 17.1], [-1, 173, 204, 0, 16.7], [-1, 204, 222, 0, 17.1], [-1, 222, 231.5, 14, 17.1], [-1, 231.5, 272.5, 0, 17], [-1, 272.5, 290, 14.2, 16.4], [-1, 290, 305, 0, 16.4],
  [-1, 305, 323, 0, 14.6], [-1, 323, 338, 0, 14.7, 0, 15.1], [-1, 338, 353, 0, 15.1], [-1, 353, 361, 0, 16], [-1, 361, 369, 13.7, 16.4], [-1, 369, 385, 0, 14.7, 0, 15.1], [-1, 385, 399, 0, 15.1],
  [-1, 399, 415, 0, 13.6, 0, 14.1], [-1, 415, 428.5, 13.6, 16], [-1, 428.5, 456, 13.2, 14.7, 13.2, 15.1], [-1, 456, 483, 13.2, 15.1], [-1, 483, 491.5, 13.7, 16.2], [-1, 491.5, 499, 0, 16.2], [-1, 499, 504.5, 13.7, 16.2], [-1, 504.5, 538.5, 0, 16.2],
  [-1, 538.5, 546, 14, 16.2], [-1, 546, 561, 14, 16.5], [-1, 561, 578, 0, 16.6], [-1, 578, 610, 0, 17.1], [-1, 610, 622, 0, 16.5], [-1, 622, 624, 0, 16.7], [-1, 624, 637.5, 13.7, 16.7], [-1, 637.5, 661, 0, 16.7], [-1, 661, 667, 0, 17.4],
  [-1, 667, 672.5, 14, 17.4], [-1, 672.5, 685, 0, 17], [-1, 685, 729, 0, 16.6], [-1, 729, 760.5, 14, 17.1], [-1, 760.5, 769, 0, 17.1],
];
/* the slabs of the walks along the outer side of a carriageway p (flat x, z pairs): [{ p, A, B }], a piece of its line and how far off it
   the slab begins and ends */
function slabs(p, side) {
  const Q = []; for (let i = 0; i < p.length; i += 2) Q.push([p[i], p[i + 1], ...along(p[i], p[i + 1])]);
  const g = Math.sign(Q[Q.length - 1][2] - Q[0][2]) * side, out = [];   // which way off the line the outer side is
  if (Q[0][2] > Q[Q.length - 1][2]) Q.reverse();
  for (const [sd, s0, s1, a0, b0, a1 = a0, b1 = b0] of WALKS) {
    if (sd !== side) continue; const lo = Math.max(s0, Q[0][2]), hi = Math.min(s1, Q[Q.length - 1][2]); if (hi - lo < 0.5) continue;
    const pick = s => { let k = 0; while (k < Q.length - 2 && Q[k + 1][2] < s) k++; const a = Q[k], b = Q[k + 1], t = (s - a[2]) / (b[2] - a[2] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, s, a[3] + (b[3] - a[3]) * t]; };
    const R = [pick(lo), ...Q.filter(q => q[2] > lo + 0.05 && q[2] < hi - 0.05), pick(hi)]; if (g !== side) R.reverse();   // the way the line itself runs
    const A = [], B = []; for (const [, , s, d] of R) { const t = (s - s0) / (s1 - s0), a = a0 + (a1 - a0) * t, b = b0 + (b1 - b0) * t; A.push(g * (a0 ? a - Math.abs(d) : outer(side, s) + 0.1)); B.push(g * (b - Math.abs(d))); }
    out.push(g > 0 ? { p: R.flatMap(r => [r[0], r[1]]), A, B } : { p: R.flatMap(r => [r[0], r[1]]), A: B, B: A });
  }
  return out;
}

/* What is paved besides, laid by the streets level with the ground: from (s, d) to (s, d), half its width, the pattern (LAY of
   src/core/paving.js: 1 brick, 8 flat) and the colour. The carriageways lie over it. */
const GREY = '#8a867f', RED = '#8a675c', BRICK = 1;
const CROSS = [[125.2, 1.75], [141.2, 1.75], [234.8, 1.75], [270.3, 1.5], [381.5, 1.6], [404.3, 1.4], [511, 1.4], [535.1, 1.5], [640.6, 1.6], [664.3, 1.5], [763, 1.9]];   // the crossings: the red pavers through the grass
const PATHS = [...CROSS.map(([s, hw]) => [[s, -6.4], [s, -2.6], hw, BRICK, RED]), [[326.8, 9.2], [326.8, 27], 2.5, 8, '#6f706e']];   // the last: the drive into the yard between 18 and Ģimnāzijas iela 19
const imPaths = () => PATHS.map(p => { const pts = p.filter(Array.isArray), [hw, lay, col] = p.slice(pts.length); return { cls: 6, pts: pts.flatMap(([s, d]) => at(s, d)), hw, lay, col }; });
// a mapped footway or carriageway l (pts: flat x, z pairs) takes its width, its covering or its line here
function imWalk(l) {
  const p = l.pts, n = p.length; if (p[0] < -1600 || p[0] > -900 || p[1] < 1320 || p[1] > 1770) return;
  if (l.cls === 2) { const w = ROADS.find(w => Math.hypot(p[0] - w[0], p[1] - w[1]) < 0.3 && Math.hypot(p[n - 2] - w[2], p[n - 1] - w[3]) < 0.3); if (w) l.pts = [w[0], w[1], ...w[4].flatMap(([s, d]) => at(s, d)), w[2], w[3]]; return; }
  if (l.cls !== 6 || l.lay !== undefined) return;
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i += 2) { const [s, d] = along(p[i], p[i + 1]); if (s < -2 || s > LENGTH + 8 || d < -21 || d > 10) return; lo = Math.min(lo, d); hi = Math.max(hi, d); }
  l.lay = BRICK; l.col = GREY; if (hi < -14 && p[0] < -1500) l.hw = 1.25;   // the one behind the guard rail by Daugavas iela
}

/* The lamps stand in the grass, an arm over either carriageway (s, at d = LAMP); the railing of low steel frames along its north edge */
const LAMP = -4.5, RAIL = -5.45;
const LAMPS_S = [21, 46, 71.5, 96.5, 121.6, 144.8, 167, 192.5, 214.6, 238.4, 272.8, 299.6, 329.5, 360.5, 385.2, 416, 448.5, 481, 514.4, 550.2, 581, 611.4, 644.6, 681, 719.3, 755.6];
const RAILING = [[93, 122.8], [143.4, 232.4], [272.4, 379.4], [406.4, 509.2], [537.2, 638.4], [666.6, 760.4]];
/* The trees: limes by the walks, pollarded ones in the grass between the carriageways. [s, d, kind (src/world/trees.js: 1 broadleaf,
   2 birch), the radius of the crown, height]; the taller ones as high as the lidar of 2017 found them */
const V = i => ((i * 7919) % 13) / 13;   // a little of its own to each
const row = (d, r, h, list) => list.map((s, i) => [s, d + 0.25 * (V(i + s) - 0.5), 1, r * (0.85 + 0.3 * V(i + 3)), h * (0.88 + 0.24 * V(i * 5 + 1))]);
const TREES = [
  ...row(4.5, 3.4, 16, [47, 57, 68.5, 79]), ...row(4.3, 2.9, 15.5, [102, 107.5, 112.5, 118, 148.5, 202, 207.5, 221.5, 226.5, 229.8, 275.8, 281.5, 286, 289.8, 297.5, 303, 306.5, 312.5, 319.5]),
  ...row(4.3, 3, 16.5, [333, 343, 347.6, 352.5, 358, 363.5, 368.5, 374, 408.5, 413, 418.5, 424.5, 431]), ...row(4.1, 2.9, 15.5, PITS), ...row(4.1, 2.8, 16.5, [540.5, 545, 552, 559.5, 567, 574.5, 581.5, 588.5, 596, 602.5, 609, 624.5, 628.6, 633.5]),
  ...row(4.2, 2.3, 12.5, [671.5, 682.5, 693, 699, 710.5, 715.5, 729.5, 741]),
  ...row(-13.3, 2.6, 11, [274.8, 284]), ...row(-12.95, 2.6, 14, [365, 418, 430.5, 437.8, 444.5, 451.6, 458.2, 466.6, 475, 480.6]), ...row(-13.1, 3, 15.5, [486, 502, 541.5, 547, 552.8, 558.6]), ...row(-13, 2.5, 14.5, [626.4, 631.6, 635.8, 670]),
  ...row(-13.2, 1.1, 4.8, [732.5, 739, 745.5, 752]),
  ...row(-4.35, 1.6, 8, [102.5, 107, 111.5, 117.4, 159.5, 171, 177.8, 181.6, 196.2, 205.8, 209.6, 213, 278, 283.6, 302.3, 312.6, 323, 347, 368, 374.2, 377.6, 537.6, 557.8, 577.8, 584, 588, 597, 629, 633.6, 668.4, 673.2, 687.4, 693.8, 703, 709, 721.2, 733.4, 739]),
];
const IM_TREES = TREES.map(([s, d, kind, r, h]) => [...at(s, d), kind, r, h]);
// the beams of steel at the west end (src/world/guard-rails.mjs): behind the north kerb, in the grass between, by the houses
const line = (a, b, d, step = 24) => { const n = Math.max(1, Math.round((b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => at(a + (b - a) * i / n, d).map(v => +v.toFixed(1))).flat(); };
const BEAMS = [{ f: 1, p: line(15, 86, -12.75) }, { f: -1, p: line(14.5, 91, RAIL) }, { f: -1, p: line(21, 40, 3.75) }];

// the lamps of the streets that cross it do not stand between its outer kerbs (src/world/streets.js)
const imNoLamp = (x, z) => { if (x < -1600 || x > -900 || z < 1320 || z > 1770) return false; const [s, d] = along(x, z); return s > 0 && s < LENGTH && d > NORTH - HALF - 0.3 && d < HALF + 0.3; };
// for the tag of its carriageways (src/world/street-tags.js, plan): what streets.js asks for
const IMANTAS_PLAN = { half: HALF, along, cut, inner, outer, slabs, sideOf: d => d < -4 ? -1 : 1, lamps: () => LAMPS_S.map(s => { const [x, z] = at(s, LAMP), m = mid(s); return [x, z, -m[3], m[2]]; }) };

export { AXIS, BAYS, BEAMS, CROSS, HALF, IMANTAS_PLAN, IM_TREES, ISLANDS, LAMP, LAMPS_S, LENGTH, NORTH, PATHS, RAIL, RAILING, TREES, WALKS, along, at, imNoLamp, imPaths, imWalk, inner, line, mid, outer };
