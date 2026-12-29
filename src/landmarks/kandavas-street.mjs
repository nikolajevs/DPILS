/* ---- Kandavas iela, the street itself: the plan ----
   Where everything of the street lies between its houses (src/landmarks/kandavas-data.mjs): the two carriageways of the boulevard with
   the grass and the paved strip between them, the parking by the furniture shops, the single carriageways past both roundabouts,
   the walks, the trees, the lamps, the markings. Read off the orthophoto of LGIA (0.25 m a pixel) and Mapillary pictures of
   2019–2025; the tools are described in docs/city-places.md, "Kandavas iela". Numbers only: no drawing and no imports from the
   city, so that the streets (src/world/streets.js), the trees (src/world/trees.js), the server and the tests read the same.

   A place on the street is (s, d) on one of four axes: s metres along it, d metres off it, + to the right.
   - W: the boulevard from the roundabout of Vienības iela to Cietokšņa iela, eastwards;
   - E: the boulevard from Cietokšņa iela to the roundabout of Viestura iela, eastwards;
   - R: from that roundabout to Stacijas iela, eastwards;
   - V: from the roundabout of Vienības iela to Muzeja iela, westwards. */
function axis(P) {
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const mid = s => { let k = 0; while (k < P.length - 2 && s > S[k + 1]) k++; const a = P[k], b = P[k + 1], L = S[k + 1] - S[k], ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, t = s - S[k]; return [a[0] + ux * t, a[1] + uz * t, ux, uz]; };
  const at = (s, d) => { const m = mid(s); return [m[0] - m[3] * d, m[1] + m[2] * d]; };
  const along = (x, z) => {   // (x, z) → [s, d]
    let best = null;
    for (let k = 0; k + 1 < P.length; k++) {
      const a = P[k], b = P[k + 1], L = S[k + 1] - S[k], ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, t = (x - a[0]) * ux + (z - a[1]) * uz, d = (z - a[1]) * ux - (x - a[0]) * uz, e = Math.abs(d) + Math.max(0, k ? -t : 0, k + 2 < P.length ? t - L : 0);
      if (!best || e < best[0]) best = [e, S[k] + t, d];
    }
    return [best[1], best[2]];
  };
  return { mid, at, along, length: S[S.length - 1] };
}
const W = axis([[-1700, 1035], [-1480, 908]]), E = axis([[-1490, 912], [-1260, 780]]), R = axis([[-1262, 790], [-1116.56, 702.93], [-975, 592.8]]), V = axis([[-1735, 1043.8], [-1925, 1156.5]]);

/* What a street with a plan asks for (src/world/streets.js, src/world/street-tags.js: plan for a carriageway of a pair, road for a
   single one). walks: [side, from s, to s, where it begins off the axis (0: at the kerb), where it ends, the look, the same two at its
   other end]; the look: ASPH asphalt, else the pattern of its pavers (LAY of src/core/paving.js) */
const ASPH = -1, BRICK = 1, SLAB = 3, SETT = 6, FLAT = 8, FIELD = 9;
const HALF = 3.6, CORNER = 1.2;   // half a carriageway of the boulevard; the grass between has square ends, their corners rounded
const pieces = (p, along) => { const Q = []; for (let i = 0; i < p.length; i += 2) Q.push([p[i], p[i + 1], ...along(p[i], p[i + 1])]); return Q; };
// the points of a line p (flat x, z pairs) with more of them at the places s of want, none nearer than gap to one that is there: a piece of a few millimetres has no direction
function cutAt(p, along, want, gap) {
  const out = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    const a = along(p[i - 2], p[i - 1])[0], b = along(p[i], p[i + 1])[0], g = gap / (Math.abs(b - a) || 1), T = want.map(s => (s - a) / (b - a)).filter(t => t > g && t < 1 - g).sort((u, v) => u - v).filter((t, k, all) => !k || t - all[k - 1] > g);
    for (const t of T) out.push(p[i - 2] + (p[i] - p[i - 2]) * t, p[i - 1] + (p[i + 1] - p[i - 1]) * t);
    out.push(p[i], p[i + 1]);
  }
  return out;
}
/* the slabs of the walks on the sides given along a line p: [{ p, A, B, look }], a piece of the line and how far off it, to its own
   right, the slab begins and ends; kerb(side, s, d) how far the kerb is from the line, which lies d off the axis */
function slabsOf(X, walks, sides, p, kerb) {
  const Q = pieces(p, X.along), g = Q[Q.length - 1][2] > Q[0][2] ? 1 : -1, out = []; if (g < 0) Q.reverse();
  for (const [side, s0, s1, a0, b0, look, a1 = a0, b1 = b0] of walks) {
    if (!sides.includes(side)) continue; const lo = Math.max(s0, Q[0][2]), hi = Math.min(s1, Q[Q.length - 1][2]); if (hi - lo < 0.5) continue;
    const pick = s => { let k = 0; while (k < Q.length - 2 && Q[k + 1][2] < s) k++; const a = Q[k], b = Q[k + 1], t = (s - a[2]) / (b[2] - a[2] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, s, a[3] + (b[3] - a[3]) * t]; };
    const P = [pick(lo), ...Q.filter(q => q[2] > lo + 0.05 && q[2] < hi - 0.05), pick(hi)]; if (g < 0) P.reverse();   // the way the line itself runs
    const A = [], B = [];
    for (const [, , s, d] of P) { const t = (s - s0) / (s1 - s0), a = a0 + (a1 - a0) * t, b = b0 + (b1 - b0) * t, u = g * (a0 ? side * a - d : side * (kerb(side, s, d) + 0.1)), v = g * (side * b - d); A.push(Math.min(u, v)); B.push(Math.max(u, v)); }
    out.push({ p: P.flatMap(q => [q[0], q[1]]), A, B, look });
  }
  return out;
}
// a pair of carriageways. split: the d between them; islands: the grass or the paving between, from s to s; bays: [side, from s, to s at its full depth, how deep, over how many metres the kerb runs out to it]
function pair(X, { split, islands, bays = [], walks, lamps }) {
  const outer = (side, s) => HALF + bays.reduce((w, [g, a, b, deep, run]) => g === side ? Math.max(w, deep * Math.max(0, Math.min(1, (s - a) / run + 1, (b - s) / run + 1))) : w, 0);
  const inner = (s, gap) => {   // how far the inner kerb is off the middle of a carriageway, gap between the two middles: null where their asphalt meets
    const I = islands.find(([a, b]) => s >= a - 1e-6 && s <= b + 1e-6); if (!I) return null;
    const u = Math.min(s - I[0], I[1] - s), full = gap / 2 - 0.02; if (u < 0.03) return full; return u >= CORNER ? HALF : Math.min(full, HALF + CORNER - Math.sqrt(CORNER * CORNER - (CORNER - u) * (CORNER - u)));
  };
  const want = []; for (const [, a, b, , run] of bays) want.push(a - run, a, b, b + run);
  for (const I of islands) for (const [e, g] of [[I[0], 1], [I[1], -1]]) for (const u of [-0.02, 0, 0.05, 0.2, 0.5, 0.85, CORNER]) want.push(e + g * u);
  for (const [, a, b] of walks) want.push(a, b);
  const sideOf = d => d < split ? -1 : 1;
  return { half: HALF, along: X.along, cut: p => cutAt(p, X.along, want, 0.015), inner, outer, sideOf, slabs: (p, side) => slabsOf(X, walks, [side], p, outer),
    lamps: () => lamps.map(([s, d, g]) => { const [x, z] = X.at(s, d), m = X.mid(s); return [x, z, -m[3] * g, m[2] * g, true]; }) };
}
// a single carriageway between kerbs: edges [s, the d of the left kerb, of the right one]
function road(X, { edges, walks, lamps }) {
  const kerbAt = (side, s) => { let k = 0; while (k < edges.length - 2 && s > edges[k + 1][0]) k++; const a = edges[k], b = edges[k + 1], t = Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0]))), i = side < 0 ? 1 : 2; return a[i] + (b[i] - a[i]) * t; };
  const outer = (side, s, d) => side * (kerbAt(side, s) - d), want = [...edges.map(e => e[0]), ...walks.flatMap(w => [w[1], w[2]])];
  return { along: X.along, cut: p => cutAt(p, X.along, want, 0.3), kerbAt, outer, slabs: p => slabsOf(X, walks, [-1, 1], p, outer), lamps: () => lamps.map(([s, d, g]) => { const [x, z] = X.at(s, d), m = X.mid(s); return [x, z, -m[3] * g, m[2] * g, true]; }) };
}

/* The boulevard. W: the carriageways 16 m apart, limes between them, a gap at s 185 where a walk crosses. E: 9.6 m apart, between them a
   strip of small red-brown setts with a railing; on the south side the parking of the furniture shops, 9 m deep */
const ISLANDS_W = [[16.5, 21.3], [24.1, 183.4], [186.6, 246.6]], ISLANDS_E = [[26.5, 216], [219, 235.3]], BAY = [1, 61, 209, 9, 2.5];
const WALKS_W = [[-1, 59, 181, 10.6, 13.9, ASPH], [-1, 185.5, 216.5, 10.6, 13.9, ASPH], [-1, 220.5, 246, 10.6, 13.9, SLAB],
  [1, 28, 62, 18, 20.9, ASPH], [1, 69, 186.5, 18, 20.9, ASPH], [1, 191.5, 209.5, 18, 20.9, ASPH], [1, 214.5, 247, 18, 20.9, ASPH]];
const WALKS_E = [[-1, 28, 105, 10.8, 13.9, ASPH], [-1, 111, 153, 10.8, 13.9, ASPH], [-1, 159, 171, 10.8, 13.9, ASPH], [-1, 178, 201.5, 10.8, 13.9, ASPH], [-1, 206.5, 215, 10.8, 13.9, ASPH],
  [1, 29, 56, 0, 21.3, BRICK], [1, 56, 213.5, 0, 21.3, BRICK], [1, 213.5, 220, 0, 21.3, BRICK], [1, 220, 249, 18.2, 21, BRICK]];
const LAMPS_W = [...[32, 66, 99, 132, 165, 199, 232].map(s => [s, -8.7, 1]), [40, 16.5, -1], ...[73, 104, 137, 169, 206, 238].map(s => [s, 15.8, -1])];
const LAMPS_E = [...[58.5, 86.5, 113.5, 141.5, 167, 199].map(s => [s, -8.6, 1]), [227, -11.3, 1], ...[29, 58.5, 87, 116, 145, 173, 203].map(s => [s, 18.9, -1]), [231, 10.4, -1]];
const KA_WEST = pair(W, { split: 3.5, islands: ISLANDS_W, walks: WALKS_W, lamps: LAMPS_W }), KA_EAST = pair(E, { split: 0.7, islands: ISLANDS_E, bays: [BAY], walks: WALKS_E, lamps: LAMPS_E });

/* R: it narrows to the drive of the fuel station and widens again to three lanes before Stacijas iela. V: on its north side the open
   parking before the shops and the office at 2B */
const EDGES_R = [[29, -0.8, 11.5], [62, -0.4, 11.2], [72, 0, 11], [80, 0.4, 10.9], [91.5, 0.9, 9.9], [120, 0.3, 8.9], [150, -1.5, 7.1], [169, -3.1, 5.6], [189, -2.9, 10.1], [209, -2.3, 13.1], [224, -2, 14.2], [236, -1.9, 13], [254, -2, 11.4], [294, -2.6, 12.3], [308, -3.4, 12.4], [323, -4.4, 12.5]];
const MIDDLE_R = [[72, 5.5], [91.5, 5.4], [120, 4.6], [150, 2.8], [169, 1.25], [189, 3.6], [209, 5.4], [224, 6.1], [236, 5.6], [254, 4.7], [294, 4.8], [306, 3.9]];
const WALKS_R = [[-1, 36, 57, 0, 3.5, BRICK], [-1, 63.5, 91.5, 0, 2.7, ASPH, 0, 1.5], [-1, 91.5, 120, 0, 1.5, ASPH, 0, 2.1], [-1, 120, 152, 0, 2.1, ASPH, 0, 4],
  [1, 79, 91.5, 12, 14, ASPH, 10.7, 13], [1, 91.5, 120, 10.7, 13, ASPH, 9.7, 12], [1, 120, 150, 9.7, 12, ASPH, 7.9, 10.2], [1, 150, 169, 7.9, 10.2, ASPH, 6.4, 8.6], [1, 169, 189, 6.4, 8.6, ASPH, 11.3, 13.5], [1, 189, 209, 11.3, 13.5, ASPH, 14, 16.2], [1, 209, 229, 14, 16.2, ASPH, 15, 17.2],
  [1, 241.5, 255, 14.5, 16.9, ASPH], [1, 255, 259.5, 14.5, 16.9, ASPH, 11.9, 14.3], [1, 259.5, 294, 11.9, 14.3, ASPH, 12.9, 14.6], [1, 294, 313, 0, 14.6, ASPH]];
const KA_RAIL = road(R, { edges: EDGES_R, walks: WALKS_R, lamps: [[56, 12.1, -1], [79.5, 11.6, -1], [106.5, 10.7, -1], [136.5, 9.4, -1], [192, 10.9, -1], [222, 14.6, -1], [249, 12.2, -1], [274, 12.4, -1], [303, 13, -1]] });
const EDGES_V = [[20, -4, 3], [51, -4, 3], [52.2, -4, 8.5], [122.4, -3.8, 8.5], [123.6, -3.8, 2.4], [131, -3.7, 2.3], [190, -3.7, 2.2], [207, -3.6, 2.4]];
const WALKS_V = [[1, 29, 51.6, 8.6, 11, ASPH], [1, 51.6, 123, 0, 11, ASPH], [1, 123, 141.5, 0, 5.3, ASPH], [1, 141.5, 148.3, 0, 5.3, ASPH], [1, 155.5, 199.5, 0, 5.3, ASPH], [-1, 60, 194, 0, 5.7, ASPH]];
const KA_POND = road(V, { edges: EDGES_V, walks: WALKS_V, lamps: [[62, -4.8, 1], [95, -4.6, 1], [132.5, -4.5, 1], [169.5, -4.5, 1]] });

/* The lines of the map that take another way between their ends here: by the two ends, the points between, as [axis, s, d]. The end of
   the drive to the fuel station moves to where it leaves the street */
const ROADS = [
  [-1286, 779.1, -1480.4, 903.1, [[E, 236, -9], [E, 228.3, -6.4], [E, 217.5, -5], [E, 205, -4.25], [E, 190, -4.05], [E, 40, -4.05]]],
  [-1472.2, 916.3, -1268.6, 796.8, [[E, 40.3, 5.7], [E, 48, 5.6], [E, 208, 5.6], [E, 236.9, 5], [E, 240.5, 7.9]]],
  [-1205, 761, -987.9, 602, MIDDLE_R.map(([s, d]) => [R, s, d])],
  [-1849.3, 1111.7, -1752, 1053.7, [[V, 130, -0.7], [V, 50, -0.6]]],
  [-1849.3, 1111.7, -1912.2, 1149.3, [[V, 136, -0.7], [V, 195, -0.6]]],
];
/* The mapped footways along the street lie under its walks, of asphalt, level with the ground: they carry each walk on across the drives.
   By the two ends, the points between */
const FEET = [
  [-1680.2, 1010.4, -1491.6, 899.8, [[W, 36, -12.25], [W, 240, -12.25]], 1.6], [-1475, 927.5, -1506.8, 946.3, [[W, 244, 19.45], [W, 216, 19.45]], 1.6],
  [-1308.7, 792.8, -1475.3, 890.2, [[E, 212, -12.35], [E, 30, -12.35]], 1.5], [-1459.1, 917, -1289.7, 819.5, [[E, 28, 19.75], [E, 216, 19.75]], 1.5],
];
const same = (p, x0, z0, x1, z1) => { const n = p.length, e = (i, x, z) => Math.hypot(p[i] - x, p[i + 1] - z) < 0.3; return e(0, x0, z0) && e(n - 2, x1, z1) ? 1 : e(0, x1, z1) && e(n - 2, x0, z0) ? -1 : 0; };
const ASPHALT = '#83847f';
const near = (x, z) => x > -1990 && x < -960 && z > 585 && z < 1440;
// a mapped line l (pts: flat x, z pairs) takes its line and its covering here
function kaWalk(l) {
  const p = l.pts, n = p.length; if (!near(p[0], p[1]) || !near(p[n - 2], p[n - 1])) return;
  const lay = rows => { for (const [x0, z0, x1, z1, M, hw] of rows) { const g = same(p, x0, z0, x1, z1); if (!g) continue; const Q = M.flatMap(([X, s, d]) => [X.at(s, d)]); if (g < 0) Q.reverse(); l.pts = [p[0], p[1], ...Q.flat(), p[n - 2], p[n - 1]]; return hw || true; } return 0; };
  if (l.cls <= 3) { lay(ROADS); return; }
  if (l.cls === 4) { if (same(p, -1084.4, 679.3, -942.7, 650.5) > 0) [p[0], p[1]] = R.at(237, 5.6); return; }
  if (l.cls !== 6 || l.lay !== undefined) return;
  const hw = lay(FEET); if (hw) { l.lay = FLAT; l.col = ASPHALT; l.hw = hw; return; }
  // the others beside the carriageways are of asphalt too
  const q = l.pts; let far = 0; for (let i = 0; i < q.length; i += 2) { const D = Math.min(...[W, E, R, V].map(X => { const [s, d] = X.along(q[i], q[i + 1]); return s > -4 && s < X.length + 4 ? Math.abs(d) : 99; })); far = Math.max(far, D); }
  if (far < 24) { l.lay = FLAT; l.col = ASPHALT; l.hw = 1.1; }
}
/* What is paved besides, laid by the streets level with the ground, the carriageways over it: [axis, the points (s, d), half the width,
   the pattern, the colour]: the strip of setts between the carriageways, the walk through the grass at s 185, the crossing by the roundabout */
const SETTS = '#79625a', GREY = '#8a867f';
const PATHS = [[E, [[26.6, 0.6], [215.9, 0.6]], 1.7, SETT, SETTS], [E, [[26.6, 2.9], [46, 1.4]], 2.9, SETT, SETTS], [E, [[219.1, 0.2], [235.2, -1.6]], 3, SETT, SETTS], [W, [[185, -1.5], [185, 8.5]], 1.5, FLAT, ASPHALT], [W, [[22.7, -1.5], [22.7, 8.5]], 1.3, FLAT, ASPHALT],
  [E, [[8, -19.2], [48, -19.2]], 5.2, BRICK, GREY], [W, [[77.6, 24.1], [87, 24.1]], 2.8, BRICK, GREY], [V, [[37, 1.6], [22.5, 0.9]], 1.9, FIELD, '#77736c']];   // the square before the school 17, the terrace of the grill 4K, the cobbles in the wedge before the roundabout
const kaPaths = () => PATHS.map(([X, pts, hw, lay, col]) => ({ cls: 6, pts: pts.flatMap(([s, d]) => X.at(s, d)), hw, lay, col }));

// the crossings: the zebras of both carriageways, over Cietokšņa iela, by the roundabouts
const CROSSINGS = [[W, 22.7, -4.2], [W, 22.7, 11.9], [W, 248.5, -4.4], [W, 248.5, 11.4], [E, 12.7, -11.5], [E, 14, 19.5], [E, 24, -3.4], [E, 24, 9.9], [E, 217.5, -5], [E, 217.5, 5.5], [R, 34.5, 5.2], [R, 69.5, 5.4], [R, 313, 1.9]].map(([X, s, d]) => [...X.at(s, d), true]);
/* The markings no rule of the streets gives, as strokes [axis, s, d, s, d, half the width, [dash, gap]]: along the parking and between
   its places, along the strip of setts, the hatched corner before the roundabout, the lanes before Stacijas iela */
const STALLS = Array.from({ length: 47 }, (_, i) => 62 + i * 3.1);
const STROKES = [[E, 59, 9.35, 211.5, 9.35, 0.06, [1, 1]], ...STALLS.map(s => [E, s, 9.5, s + 5.5, 18, 0.05]), [E, 28.5, -0.85, 214, -0.85, 0.06], [E, 46, 2.45, 214, 2.45, 0.06],
  [E, 204, 2.6, 216, 4.6, 0.06], [E, 219, 4.8, 234, 3, 0.06], ...[207, 210, 213].map(s => [E, s, 2.4, s + 1.6, 2.4 + (s - 203) * 0.17 + 0.3, 0.12]), ...[221, 224, 227].map(s => [E, s, 2.1, s + 1.6, 4.35 - (s - 219) * 0.11, 0.12]),
  [R, 37, 5.3, 54, 5.3, 0.06], [R, 245, 2.5, 264, 2.5, 0.06], [R, 266, 2.5, 296, 2.6, 0.06, [1, 3]], [R, 233, 5.8, 297, 6.8, 0.07], [R, 94, 5.4, 118, 4.7, 0.06, [3, 6]], [R, 122, 4.5, 148, 3, 0.06, [3, 6]], [R, 152, 2.7, 166, 1.6, 0.06, [3, 6]], [V, 56, -0.6, 190, -0.65, 0.06, [2, 6]]];
const kaStrokes = () => STROKES.map(([X, s0, d0, s1, d1, hw, dash]) => ({ p: [...X.at(s0, d0), ...X.at(s1, d1)], hw, dash }));
// the islets of grass between the lanes at the drive to the fuel station and before Stacijas iela: their outline
const ISLETS = [[R, [[215, 4.1], [217, 3.6], [231.5, 3.2], [232.6, 3.6], [232.6, 5], [231.8, 5.4], [217, 4.5]]], [R, [[297.5, 3], [301, 3.1], [318, 4.7], [320, 5.4], [318, 6], [299, 6.9], [297, 6.2]]]];

/* The trees: limes along both walks of the western boulevard and the low ones cut round in the grass between, where the orthophoto shows
   their crowns, as high as the lidar of 2017 found them. The other trees of the street are the lidar's own. [axis, s, d, kind, the radius of
   the crown, height] */
const TREES = [
  ...[[27, 3.3, 10], [38.5, 3.3, 11], [51, 3, 9.5], [66.5, 3, 11], [78.5, 3.6, 13], [91.5, 3, 11], [96.5, 2.8, 11], [104, 3.3, 12], [112, 3.6, 12.5], [124, 3.2, 12], [137, 3.3, 12.5], [143, 3, 11.5], [153, 3.4, 13], [161, 3, 12], [168, 3.3, 12.5], [180, 2.8, 11.5], [190, 3, 10.5], [195, 3.2, 10], [209, 3.3, 10], [215, 3, 9.5], [222, 3.1, 11], [236.5, 3.2, 10]].map(([s, r, h]) => [W, s, -8.9, 1, r, h]),
  ...[[33, 3, 13], [45, 3, 13], [50.5, 3.3, 13], [57, 3.1, 13], [80, 3.6, 12], [92, 2.9, 13], [99, 2.8, 14], [106, 3.2, 14], [112.5, 3.3, 15], [119.5, 2.9, 13], [128.5, 3.1, 12], [134, 3, 12], [141.5, 3, 16], [148.5, 3.3, 14], [154.5, 2.9, 14], [163.5, 2.4, 10], [172, 2.4, 12], [215, 2.5, 9], [224, 3.6, 12], [235, 2.1, 7]].map(([s, r, h]) => [W, s, 16.6, 1, r, h]),
  ...[[27, 5.5, 2.9], [33, 4.8, 2.4], [38.5, 6, 2.8], [41.5, 1, 2.3], [46.5, 2.2, 3], [49.5, 6.3, 2.8], [54, 1.7, 3], [61.5, 6.3, 3.3], [63, 1.7, 3.2], [67.5, 6, 2.8], [80, 5.6, 3], [84.5, 1.2, 2.7], [90.5, 1.7, 3], [95, 5.5, 2.8], [101, 1.7, 2.8], [104.5, 6, 3], [109, 1.7, 3], [113.5, 6, 3], [118, 1.7, 2.8], [122.5, 6, 2.8], [127, 1.8, 2.9],
    [130.5, 4.6, 3], [135.5, 1.6, 2.6], [139.5, 5.8, 2.5], [144, 2.2, 2.4], [148.5, 5.4, 2.8], [152, 2.2, 2], [158.5, 4.6, 1.7], [163.5, 3, 2.4], [169.5, 3.2, 2.4], [179.5, 4.2, 2.4], [181.5, 1.3, 2.1], [206, 2, 2.4], [211, 1.4, 2.8], [217, 1.5, 3], [219.5, 5.4, 2.7]].map(([s, d, r], i) => [W, s, d, 1, r, 5.6 + (i * 7 % 5) * 0.4]),
];
const KA_TREES = TREES.map(([X, s, d, kind, r, h]) => [...X.at(s, d), kind, r, h]);

/* The small things, where the photographs and the map features of Mapillary show them (src/landmarks/street-things.js). The signs:
   [axis, s, d, what from the top down, the side of the world their faces look to, degrees from the north] */
const SIGNS = [[W, 21.2, 16.4, 'walk', 240], [W, 26.6, 7.1, 'walk', 240], [W, 25.6, 0, 'walk', 60], [W, 34.4, -8.9, ['yield', 'ring'], 60], [W, 18.8, 0.3, 'no', 240], [W, 17.6, 7, 'keep', 240], [W, 70.6, 16.4, 'park', 250], [W, 210.5, -9, 'park', 40],
  [W, 246, 16.3, ['walk', 'main'], 240], [W, 246, 0.4, 'walk', 60], [E, 27.4, 0.3, 'walk', 60], [E, 27.8, 4, ['no', 'keep'], 240], [E, 27, -8.7, ['walk', 'main'], 60], [E, 61, 18.9, 'park', 300], [E, 97, 18.9, 'park', 280], [E, 119, 18.9, 'park', 250],
  [E, 152.3, -10.3, ['yield', 'one'], 30], [E, 104.5, -10.2, ['yield', 'keep'], 35], [E, 163.5, -9.6, 'no', 164], [E, 178.8, -9.6, 'no', 190], [E, 214.6, 9.9, 'walk', 240], [E, 215.2, 0.8, 'walk', 240], [E, 221, -9.6, 'walk', 60], [E, 220.4, -0.3, 'walk', 60],
  [E, 236.4, 9.6, ['yield', 'ring'], 240], [E, 233.9, 0.4, 'no', 70], [R, 36.8, -1.8, ['walk', 'ring'], 60], [R, 32.4, 12.4, 'walk', 240], [R, 71.6, -0.8, 'walk', 60], [R, 67.4, 11.9, 'walk', 240], [R, 153.8, -4.8, 'yield', 30], [R, 230, 17.8, 'stop', 150],
  [R, 216.6, 4, 'keep', 230], [R, 299, 5, 'keep', 230], [R, 297, 13.1, 'main', 230], [R, 317, 13.2, ['walk', 'yield'], 240], [R, 317.2, 5.3, 'walk', 60], [V, 34, -4.8, 'main', 250], [V, 198.5, 6, 'no', 120]];
const BINS = [[W, 35, -10.2], [W, 80, -10.2], [W, 240, -10.2], [W, 223, 17.6], [W, 27.4, 17.4], [E, 31, 20.8], [E, 198, -10.4], [R, 70.5, -2.9], [R, 169, 9], [V, 97, 11.4], [V, 184, 5.7], [V, 58, -6.3]];
const CABINETS = [[W, 230, 16, 0.4, 1.2], [E, 57, 21.8, 0.4, 1.2], [E, 182, 21.8, 0.4, 1.2], [E, 35, -14.6, 0.35, 1], [V, 146, 8.6, 0.4, 1.1], [R, 171.5, 9, 0.35, 1]];
const FLAGPOLES = [[W, 231.5, -14.9], [W, 236, -14.9]], PYLON = [W, 242.6, -15.6];   // of the shop at 15: two flags and the tall white board
const BOXES = [44, 82.5, 120.5, 159, 197], BOX = [0.77, 1.1, 0.28, 0.55];   // the orange petunias in the strip of setts: s on E; d, half the length and the width, the height
const TENTS = [[79.7, 24.2], [83.9, 24.2]];   // over the tables of the grill 4K: s, d on W
// what of it stops a body: a wall from (ax, az) to (bx, bz), half its thickness, its height
const kaSolids = () => [...CABINETS.map(([X, s, d, w, h]) => [X, s, d, w, 0.24, h]), ...BINS.map(([X, s, d]) => [X, s, d, 0.05, 0.26, 0.63]), ...BOXES.map(s => [E, s, BOX[0], BOX[1], BOX[2], BOX[3]]), [...PYLON, 0.75, 0.2, 7.5]]
  .map(([X, s, d, w, half, h]) => { const k = Math.max(0.01, w - half); return [...X.at(s - k, d), ...X.at(s + k, d), half, h]; });

// the lamps of the streets that cross it do not stand on its carriageways, nor in the grass between (src/world/streets.js)
const kaNoLamp = (x, z) => near(x, z) && ([[W, -8.2, 15.4], [E, -7.8, 18.2]].some(([X, a, b]) => { const [s, d] = X.along(x, z); return s > 14 && s < X.length - 10 && d > a && d < b; }) || [[R, KA_RAIL], [V, KA_POND]].some(([X, T]) => { const [s, d] = X.along(x, z); return s > 30 && s < X.length - 12 && d > T.kerbAt(-1, s) - 0.3 && d < T.kerbAt(1, s) + 0.3; }));

export { BAY, BINS, BOX, BOXES, CABINETS, CROSSINGS, E, FLAGPOLES, HALF, ISLANDS_E, ISLANDS_W, ISLETS, KA_EAST, KA_POND, KA_RAIL, KA_TREES, KA_WEST, PYLON, R, ROADS, SIGNS, STALLS, STROKES, TENTS, TREES, V, W, WALKS_E, WALKS_R, WALKS_V, WALKS_W, kaNoLamp, kaPaths, kaSolids, kaStrokes, kaWalk };
