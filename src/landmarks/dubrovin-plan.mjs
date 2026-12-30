/* ---------- the park of Dubrovin ----------
   The middle of the park as it was rebuilt in 2009–2012: the oval fountain with its sunken walk, the granite terrace with the
   mayor Pāvels Dubrovins, the square and the terrace of the war memorial, the paths between them. Measured from the orthophoto
   of the LGIA (25 cm, 2022), the lidar and the photographs of Mapillary (2020). Pure numbers: the page draws them
   (src/landmarks/dubrovin.js), the turf runs up to them (src/world/dubrovin-lawns.mjs), the terrain is laid under them
   (src/world/terrain.js) and the game server walks on the same steps and stops at the same walls (server/world.mjs).
   Heights are metres over the zero of the page. */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const pip = (x, z, r) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
// metres from the outline r, less than 0 inside it
const outline = (x, z, r) => { let d = 1e9; for (let i = 0, j = r.length - 1; i < r.length; j = i++) d = Math.min(d, segDist(x, z, r[j], r[i])); return pip(x, z, r) ? -d : d; };
// a frame at (x, z) with u along (ux, uz) and v to the right of it (seen from above, z down)
const frame = (x, z, ux, uz) => ({ x, z, ux, uz, at: (u, v) => [x + ux * u - uz * v, z + uz * u + ux * v], to: (X, Z) => [(X - x) * ux + (Z - z) * uz, (Z - z) * ux - (X - x) * uz] });
const inRect = (u, v, [a, b, c, d]) => Math.max(a - u, u - b, c - v, v - d);   // metres out of the rectangle [u0, u1, v0, v1], less than 0 inside

/* ---- the fountain ----
   An ellipse: the outer face of the parapet. Everything round it lies at a distance e from it, e < 0 inside: the cap of the
   parapet −0.5…0, the white slope of the basin down through the water at −1.4 to its bed at −2.6, the walk 0…1.6, the wall that holds the lawn 1.6…2 */
const BASIN = { x: -1724.2, z: 1375.65, a: 24.95, b: 16.65, t: -34.8 * Math.PI / 180, cap: 0.5, water: -1.4, bed: -2.6, walk: 1.6, wall: 2 };
const Y = { walk: -3.5, cap: -3, lawn: -3.02, wall: -2.96, water: -3.34, bed: -4.25 };
const JETS = [-1724.4, 1376.8];
const CT = Math.cos(BASIN.t), ST = Math.sin(BASIN.t);
// the point e metres out of the ellipse at its angle f, and the direction out of it there
function oval(f, e = 0) {
  const { x, z, a, b } = BASIN, c = Math.cos(f), s = Math.sin(f), l = Math.hypot(c / a, s / b), nu = c / a / l, nv = s / b / l, u = a * c + e * nu, v = b * s + e * nv;
  return [x + u * CT - v * ST, z + u * ST + v * CT, nu * CT - nv * ST, nu * ST + nv * CT];
}
// where (x, z) lies: [e, f] of the nearest point of the ellipse
function round(x, z) {
  const { a, b } = BASIN, X = x - BASIN.x, Z = z - BASIN.z, u = X * CT + Z * ST, v = Z * CT - X * ST, p = Math.abs(u), q = Math.abs(v); let c = Math.SQRT1_2, s = Math.SQRT1_2;
  for (let i = 0; i < 5; i++) {   // to the centre of the curve at the last guess, and out from there through the point
    const ex = (a * a - b * b) * c ** 3 / a, ez = (b * b - a * a) * s ** 3 / b, r = Math.hypot(a * c - ex, b * s - ez), k = Math.hypot(p - ex, q - ez) || 1e-9;
    c = clamp(((p - ex) * r / k + ex) / a, 0, 1); s = clamp(((q - ez) * r / k + ez) / b, 0, 1); const l = Math.hypot(c, s) || 1; c /= l; s /= l;
  }
  const d = Math.hypot(p - a * c, q - b * s); return [(p / a) ** 2 + (q / b) ** 2 < 1 ? -d : d, Math.atan2(v < 0 ? -s : s, u < 0 ? -c : c)];
}
const ovalRing = (e, n = 96) => Array.from({ length: n }, (_, i) => oval(i * 2 * Math.PI / n, e).slice(0, 2));
/* The ways down to the walk: a frame each, u out from the wall, v along it; hw half the width, n steps of TREAD to the lawn, a
   landing of pavers behind them; the ramp has no steps and runs over run metres */
const TREAD = 0.34, LANDING = 1.5, DEG = Math.PI / 180;
const WAYS = [{ f: 272.6, hw: 2.9, n: 3 }, { f: 184.4, hw: 1.5, n: 4 }, { f: 91, hw: 1.25, n: 4 }, { f: 3.2, hw: 1.5, n: 0, run: 6.5 }].map(w => {
  const [x, z, nx, nz] = oval(w.f * DEG, BASIN.walk); let F = frame(x, z, nx, nz); if (!w.n) { const l = Math.hypot(-1691.5 - x, 1355.1 - z); F = frame(x, z, (-1691.5 - x) / l, (1355.1 - z) / l); }
  const top = w.n ? (w.n - 1) * TREAD : w.run; return { ...w, F, top, end: top + (w.n ? LANDING : 1) };
});
// the level of the way w at (u, v) of its frame, NaN beside it
function wayAt(w, u, v) {
  if (Math.abs(v) > w.hw || u < -0.6 || u > w.end) return NaN;
  const h = Y.lawn - Y.walk; if (!w.n) return Y.walk + h * clamp(u / w.run, 0, 1);
  return Y.walk + h * clamp(Math.floor(u / TREAD + 1e-6) + 1, 0, w.n) / w.n;
}
const CHEEK = 0.3;   // the walls beside a way, from the wall round the walk to its top
const waysNear = (x, z) => WAYS.map(w => [w, ...w.F.to(x, z)]);
// the slope of the basin, [e, level]: gentle at its rim, then down to the bed
const SLOPE = [[-0.5, -3.06], [-1.7, -3.42], [-2.6, Y.bed]];
const slope = e => { for (let i = 1; i < SLOPE.length; i++) if (e >= SLOPE[i][0]) { const [a, p] = SLOPE[i - 1], [b, q] = SLOPE[i]; return p + (q - p) * (e - a) / (b - a); } return Y.bed; };
// how far out of the parapet (x, z) lies if it is on the water of the basin, else NaN
const nearBasin = (x, z) => Math.abs(x - BASIN.x) < 26 && Math.abs(z - BASIN.z) < 24, pool = (x, z) => { if (!nearBasin(x, z)) return NaN; const [e] = round(x, z); return e <= BASIN.water + 0.15 ? e : NaN; };
const poolAt = (x, z) => !Number.isNaN(pool(x, z)), poolBed = (x, z) => { const e = pool(x, z); return e === e ? slope(e) : NaN; };

/* ---- the terrace of Dubrovins ----
   Slabs of grey granite: three steps on the sides to the fountain, level with the ground at its back */
const TERRACE = [[-1733.5, 1348.3], [-1736.3, 1354.5], [-1740.2, 1355.5], [-1743.4, 1354.5], [-1743.5, 1351], [-1738.4, 1346.9], [-1734.3, 1346.4]];
const T_STEP = 0.42, T_Y = [-2.87, -2.72, -2.57], T_OPEN = 3;   // the first sides have the steps
// how far inside the sides with the steps, and is it inside at all
const terraceIn = (x, z) => { if (!pip(x, z, TERRACE)) return -1; let d = 1e9; for (let i = 0; i < T_OPEN; i++) d = Math.min(d, segDist(x, z, TERRACE[i], TERRACE[i + 1])); return d; };
const STATUE = { x: -1737.5, z: 1353.35, a: Math.atan2(1375.65 - 1353.35, -1724.2 + 1737.5) };   // he looks over the fountain
const DISCS = [[-1737.4, 1348.6], [-1740.3, 1349.4], [-1742.3, 1351.4]];
// the paved ground round it, from the arc of the walk behind it to the steps of the fountain
const FORECOURT = [[-1730.2, 1347.4], [-1733.3, 1346.6], [-1736.2, 1346.4], [-1739, 1347.2], [-1741.8, 1348.8], [-1744.3, 1351.2], [-1746.1, 1354.2], [-1747.1, 1357.4], [-1745.9, 1358.4], [-1742, 1358.3], [-1739.6, 1360.2], [-1737.3, 1361], [-1731.3, 1356.7], [-1732.4, 1353.4]];

/* ---- the memorial to the soldiers of 1944 ----
   u runs from the middle of the park to the steles and on, v to the south-east. Slabs [u0, u1, v0, v1, level], the highest one
   under a point counts */
const M = frame(-1781.3, 1409.8, -0.8487, 0.5288); M.at = (u, v) => [M.x + M.ux * u + 0.5288 * v, M.z + M.uz * u + 0.8487 * v]; M.to = (x, z) => [(x - M.x) * M.ux + (z - M.z) * M.uz, (x - M.x) * 0.5288 + (z - M.z) * 0.8487];
const PLAZA = [-13.5, 49, -11.3, 11.3], LOW = -2.24, UP = -1.88, TOP = UP + 0.75;
const both = L => L.flatMap(([a, b, c, d, y]) => [[a, b, c, d, y], [a, b, -d, -c, y]]);
const SLABS = [
  [19.95, 20.3, -11.3, 11.3, LOW + 0.18], [20.3, 23.2, -11.3, 11.3, UP + 0.01],                      // two long steps over the square
  [40.1, 49.6, -4.9, 4.9, UP + 0.15], [40.45, 50, -4.55, 4.55, UP + 0.3], [49.95, 51, -4.4, 4.4, UP + 0.45], [50.3, 51, -4.4, 4.4, UP + 0.6],   // the platform before the steles
  ...both([0, 1, 2, 3].map(k => [47.7 + 0.35 * k, 50, 4.4, 11, UP + 0.15 * (k + 1)])),              // up to the terrace beside it
  ...both([0, 1, 2, 3].map(k => [58, 63.5 + 0.34 * (4 - k), 7.6, 11 + 0.34 * (4 - k), UP + 0.15 * (k + 1)])),   // and down round its far corners
  [49.1, 63.5, 4.4, 11, TOP], [49.1, 63.5, -11, -4.4, TOP], [50.65, 63.5, -4.4, 4.4, TOP]];
const FAN = { u: 48, r0: 1.7, r1: 4.45, half: 0.3, front: 4.1, back: 5.9, foot: UP + 0.3, turns: [-75, -45, -15, 15, 45, 75] };   // six steles like the rays of a crown
const FLAME = [43.3, 46.7, -1.6, 1.6, UP + 0.8], NAMES_BED = [17.4, 23.4, -4.2, 4.2], PLANTER = [63.9, 66.6, -7.4, 7.4, UP + 0.75], BACK = [63.5, 63.9, -7.5, 7.5, TOP + 0.55];
const SHRUBS = both([[29.3, 40.4, -12.8, -11.35], [42, 47.6, -12.8, -11.35]]);   // beds of dogwood along the square
const ISLES = [[-1774.2, 1400.1, -1775.7, 1397.7, -1778.4, 1399.2, -1776.9, 1401.7], [-1776.1, 1403, -1774.8, 1405.3, -1772.1, 1403.7, -1773.4, 1401.5], [-1774, 1406.6, -1772.5, 1409.3, -1769.8, 1407.7, -1771.3, 1405.1], [-1771.7, 1410.5, -1770.3, 1413.1, -1767.6, 1411.5, -1769.1, 1409]]
  .map(r => [0, 2, 4, 6].map(i => [r[i], r[i + 1]]));   // four squares of grass in the paving
const nearM = (u, v) => u > -16 && u < 71 && Math.abs(v) < 17;

/* The level one stands on where it is built, NaN on the lawns, the paths and the paving that lie on the ground */
function floor(x, z) {
  if (x > -1756 && x < -1684 && z > 1342 && z < 1404) {
    const [e] = round(x, z); if (e < -BASIN.cap) return e < BASIN.bed ? NaN : slope(e);   // the bed of the basin is the ground
    if (e < 0) return Y.cap; if (e < BASIN.walk) return Y.walk;
    if (e < 11) for (const [w, u, v] of waysNear(x, z)) { const y = wayAt(w, u, v); if (y === y) return y; }
    if (e < BASIN.wall) return Y.wall;
    const d = terraceIn(x, z); if (d >= 0) return T_Y[Math.min(2, Math.floor(d / T_STEP))];
    return NaN;
  }
  const [u, v] = M.to(x, z); if (u < 19 || u > 66 || Math.abs(v) > 13) return NaN;
  let y = NaN; for (const s of SLABS) if (u >= s[0] && u <= s[1] && v >= s[2] && v <= s[3] && !(y >= s[4])) y = s[4]; return y;
}

/* The ground laid under it, a node of the lattice of the fine relief at a time (y: the ground of the lidar): the basin and the
   walk dug out, the lawn round the wall and the squares of the memorial level, all of it running out over a few metres.
   Under a floor the ground lies some way below it: between two nodes it is a straight line and would show through */
const LEVEL = 5.2, RUN = 4;   // the lawn is level this far from the parapet, and runs out over RUN metres
const lawnZone = (x, z, e) => { const [u, v] = WAYS[3].F.to(x, z); return Math.min(e - LEVEL, inRect(u, v, [0, WAYS[3].end + 1.6, -4.4, 4.4])); };
function lay(x, z, y) {
  if (x > -1762 && x < -1678 && z > 1336 && z < 1410) {
    const [e] = round(x, z); if (e > 17) return y;
    if (e < -0.9) return Y.bed; if (e < BASIN.wall + 0.75) return Y.walk - 0.3;
    const w = WAYS[3], [u, v] = w.F.to(x, z); if (Math.abs(v) < w.hw + CHEEK + 0.75 && u > -2 && u < w.run) return Y.walk + (Y.lawn - Y.walk) * clamp(u / w.run, 0, 1) - 0.3 * (1 - smooth((u - w.run + 1.5) / 1.5));
    const d = lawnZone(x, z, e); return d <= 0 ? Y.lawn : Y.lawn + (y - Y.lawn) * smooth(d / RUN);
  }
  const [u, v] = M.to(x, z); if (!nearM(u, v) || u < 4) return y;
  const d = inRect(u, v, [10, 67.5, -12, 12]), base = Math.abs(v) > 11.25 ? LOW + (UP - LOW) * smooth((u - 15) / 12) : u < 21.6 ? LOW : UP;   // a step under the two long ones of the square, a slope on the lawns beside it
  return d >= 4 ? y : base + (d <= 0 ? 0 : (y - base) * smooth(d / 4));
}
const LAID = [[-1762, 1336, -1678, 1410], [-1862, 1396, -1772, 1466]];   // the boxes lay() changes anything in
// the lawn over the ground dug away beside the walls: its own level there, NaN elsewhere
const lawnAt = (x, z) => { if (x < -1756 || x > -1684 || z < 1342 || z > 1404) return NaN; const [e] = round(x, z); return e > 1 && e < 12 && lawnZone(x, z, e) < 0 ? Y.lawn : NaN; };

/* ---- the beds ----
   Between the wall of the fountain and the walk round it: f0…f1 degrees of the ellipse, out to e metres */
const along = (f0, f1, e0, e1) => { const n = Math.max(2, Math.ceil(Math.abs(f1 - f0) / 2)), at = (i, e) => oval((f0 + (f1 - f0) * i / n) * DEG, typeof e === 'number' ? e : e[0] + (e[1] - e[0]) * i / n).slice(0, 2); return [...Array.from({ length: n + 1 }, (_, i) => at(i, e0)), ...Array.from({ length: n + 1 }, (_, i) => at(n - i, e1))]; };
const BEDS = [along(281.5, 309, 2.03, [4.2, 4.1]), along(238.5, 264, 2.03, [4.8, 3.9]), along(50, 84, 2.03, 4), along(99, 122, 2.03, 3.6), along(14.4, 33.4, 2.03, 3.8)];
// everything the turf keeps off, as outlines of [x, z]
const rectM = ([a, b, c, d]) => [M.at(a, c), M.at(b, c), M.at(b, d), M.at(a, d)], rectW = (w, u0, u1, v0, v1) => [w.F.at(u0, v0), w.F.at(u1, v0), w.F.at(u1, v1), w.F.at(u0, v1)];
const FLOORS = [FORECOURT, TERRACE, ...BEDS, rectM([58, 65.2, -12.7, 12.7]), rectM([47.5, 63.7, -11.1, 11.1]), rectM([63, 66.7, -7.5, 7.5]), ...SHRUBS.map(rectM), rectM([40.3, 42.1, -14, -11]), rectM([40.3, 42.1, 11, 14]), ...WAYS.map(w => rectW(w, -0.3, w.end, -w.hw - (w.n ? 0 : CHEEK) - 0.02, w.hw + (w.n ? 0 : CHEEK) + 0.02))]
  .map(r => ({ r, bb: [Math.min(...r.map(p => p[0])), Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[0])), Math.max(...r.map(p => p[1]))] }));
// metres from (x, z) to the nearest of what is built or paved here, less than 0 on it; no more than far
function clear(x, z, far = 4) {
  let d = far;
  if (Math.abs(x - BASIN.x) < 34 && Math.abs(z - BASIN.z) < 32) d = Math.min(d, round(x, z)[0] - 1.9);
  for (const { r, bb } of FLOORS) if (x > bb[0] - far && x < bb[2] + far && z > bb[1] - far && z < bb[3] + far) d = Math.min(d, outline(x, z, r));
  const [u, v] = M.to(x, z), p = inRect(u, v, PLAZA); if (p < far) { let q = p; if (p < 0) for (const r of ISLES) q = Math.max(q, -outline(x, z, r)); d = Math.min(d, q); }
  return d;
}

/* ---- the paths ----
   The footways of the map (their first and last points) that are wider or narrower than two metres, or run otherwise here: half
   the width, or null where the page draws something of its own in their place; then other points */
const PAVER = { lay: 0, col: '#807b74' };
const WALKS = [
  [-1733.1, 1360.7, -1733.1, 1360.7, null], [-1733.1, 1360.7, -1734, 1359, null], [-1714.3, 1390.7, -1713.1, 1392.6, null], [-1747.6, 1389.8, -1746, 1388.8, null], [-1734, 1359, -1735.5, 1356.4, null], [-1730.6, 1348, -1746.2, 1357.2, null],
  [-1702.1, 1361.7, -1691.5, 1355.1, 1.3, () => [...WAYS[3].F.at(WAYS[3].end - 0.5, 0), -1691.5, 1355.1]],
  [-1757, 1395.3, -1747.6, 1389.8, 1.5, () => [-1757, 1395.3, ...WAYS[1].F.at(WAYS[1].end - 0.4, 0)]],
  [-1713.1, 1392.6, -1712, 1394.6, 1.2, () => [...WAYS[2].F.at(WAYS[2].end - 0.4, 0), -1712, 1394.6]],
  [-1815.6, 1431.7, -1757, 1395.3, 2, () => [...M.at(-12.8, 0.35), -1757, 1395.3]],
  [-1806.5, 1366.9, -1752.9, 1457.1, 3], [-1797.3, 1420.4, -1861.3, 1443, 1.15], [-1842.7, 1464.1, -1797.3, 1420.4, 1.15], [-1746.2, 1357.2, -1746.7, 1366.9, 0.9]];
// a line of the map { cls, pts: x, z pairs } takes its width here; false: the page draws it otherwise
function dpWalk(l) {
  const p = l.pts, n = p.length; if (l.cls !== 6 && l.cls !== 15 || p[0] < -1862 || p[0] > -1690 || p[1] < 1340 || p[1] > 1470) return true;
  const same = (i, x, z) => Math.abs(p[i] - x) < 0.3 && Math.abs(p[i + 1] - z) < 0.3, w = WALKS.find(w => same(0, w[0], w[1]) && same(n - 2, w[2], w[3])); if (!w) return true;
  if (w[4] === null) return false;
  l.hw = w[4]; l.lay = PAVER.lay; l.col = PAVER.col; if (w[5]) l.pts = w[5](); return true;
}

/* ---- what stops a body ----
   Walls [ax, az, bx, bz, half, top]: the parapet, the walls round the walk with the ways through them, the sides of the terraces */
function walls() {
  const out = [], put = (a, b, half, top) => out.push([a[0], a[1], b[0], b[1], half, top]), N = 120;
  for (let i = 0; i < N; i++) {
    const f0 = i * 2 * Math.PI / N, f1 = (i + 1) * 2 * Math.PI / N; put(oval(f0, -BASIN.cap / 2), oval(f1, -BASIN.cap / 2), BASIN.cap / 2, Y.cap);
    for (const [a, b] of rim(f0, f1)) put(oval(a, 1.8), oval(b, 1.8), 0.2, Y.wall);
  }
  for (const w of WAYS) for (const g of [-1, 1]) { const end = w.n ? w.top + 0.3 : w.run - 0.6, v = g * (w.hw + CHEEK / 2); put(w.F.at(0, v), w.F.at(end, v), CHEEK / 2, Y.wall); }
  for (const g of [-1, 1]) put(M.at(49.3, g * 10.85), M.at(57.9, g * 10.85), 0.15, TOP);
  const [a, b, c, d, y] = PLANTER; for (const [p, q] of [[[b, c], [b, d]], [[a, c], [b, c]], [[a, d], [b, d]]]) put(M.at(...p), M.at(...q), 0.12, y);
  put(M.at((BACK[0] + BACK[1]) / 2, BACK[2]), M.at((BACK[0] + BACK[1]) / 2, BACK[3]), 0.2, BACK[4]);
  return out;
}
// the parts of f0…f1 of the wall round the walk that no way opens
function rim(f0, f1) {
  let S = [[f0, f1]];
  for (const w of WAYS) { const c = w.f * DEG, l = Math.hypot(...[0, 1].map(k => oval(c + 0.01, 1.8)[k] - oval(c, 1.8)[k])) / 0.01, h = (w.hw + (w.n ? 0 : 0.35)) / l;
    S = S.flatMap(([a, b]) => { const m = c + 2 * Math.PI * Math.round(((a + b) / 2 - c) / (2 * Math.PI)), p = m - h, q = m + h; return b <= p || a >= q ? [[a, b]] : [[a, p], [q, b]].filter(([s, e]) => e - s > 1e-4); }); }
  return S;
}
/* Blocks { ring: flat x, z pairs, base, y }: they stop a shot as well. The steles, the box of the flame, the bed with the names,
   Dubrovins himself */
function blocks() {
  const flat = r => Float32Array.from(r.flat()), quad = (F, a, b, c, d) => flat([F.at(a, c), F.at(b, c), F.at(b, d), F.at(a, d)]), out = [];
  for (const F of steles()) out.push({ ring: quad(F, FAN.r0, FAN.r1, -FAN.half, FAN.half), base: FAN.foot, y: FAN.foot + FAN.front });
  out.push({ ring: quad(M, ...FLAME.slice(0, 4)), base: UP + 0.3, y: FLAME[4] }, { ring: quad(M, 18.2, 22.9, -3.6, 3.6), base: LOW, y: LOW + 0.75 });
  const f = frame(STATUE.x, STATUE.z, Math.cos(STATUE.a), Math.sin(STATUE.a)); out.push({ ring: quad(f, -0.25, 0.25, -0.3, 0.3), base: T_Y[1], y: T_Y[1] + 1.95 });
  return out;
}
// the frame of every stele: u out along it from the middle of the fan
const steles = () => FAN.turns.map(t => { const [x, z] = M.at(FAN.u, 0), c = Math.cos(t * DEG), s = Math.sin(t * DEG), p = M.at(FAN.u + c, s); return frame(x, z, p[0] - x, p[1] - z); });

/* ---- the furniture ---- [x, z], from the pictures of Mapillary */
const LAMPS = [[-1999.3, 1490.9], [-1983.4, 1481.5], [-1973.3, 1491.9], [-1966.5, 1471.4], [-1951.8, 1511.4], [-1935.8, 1512.8], [-1932.5, 1501.3], [-1925.2, 1484.2], [-1919.7, 1471.5], [-1913.1, 1512.1], [-1906.1, 1435.7], [-1905.2, 1446.8], [-1895, 1514.4], [-1888.5, 1484.7], [-1881.4, 1442.7], [-1870.7, 1513.7], [-1869.8, 1413.9], [-1869.6, 1438.3], [-1856.6, 1405.6], [-1855.6, 1500.3], [-1850.8, 1487.6], [-1850.5, 1434.3], [-1847.3, 1450.1], [-1845.5, 1468.5], [-1838.9, 1421.4], [-1833.1, 1460.1], [-1822.8, 1416.6], [-1819.9, 1460.2], [-1819.3, 1482.4], [-1805.3, 1443.3], [-1803.7, 1379.5], [-1797.5, 1469], [-1793.9, 1375.1], [-1785.7, 1364.1], [-1776.6, 1424.5], [-1773.4, 1356.7], [-1766, 1442.1], [-1755.3, 1345.8], [-1753.9, 1396.2], [-1754.1, 1375.1], [-1748, 1365.9], [-1738.1, 1433.5], [-1733.9, 1401.3], [-1731.2, 1331.2], [-1721.9, 1347.1], [-1722.1, 1420.5], [-1718.8, 1400.1], [-1712.3, 1320.1], [-1707.9, 1347.8], [-1700.1, 1410.9], [-1698.8, 1387], [-1692.4, 1372.9], [-1689.5, 1358.2]];
const BINS = [[-1850.7, 1401.8], [-1843.6, 1472.8], [-1840.1, 1494.5], [-1816.2, 1440.6], [-1792.8, 1397.6], [-1782.4, 1361.7], [-1782.4, 1393.8], [-1761.4, 1395], [-1757.3, 1441.1], [-1754, 1344.9], [-1748.9, 1361.2], [-1717.9, 1396.1], [-1706.2, 1414.6], [-1690.9, 1364.5]];
const BENCHES = [[-1844.5, 1398.3], [-1845.9, 1498.2], [-1826.1, 1450.7], [-1811.8, 1478.1], [-1785.3, 1461.9], [-1734.7, 1331.4], [-1731.8, 1430], [-1721.3, 1397.8], [-1691, 1368.9]];
const RINGSIDE = [[-155, 2.5], [-146, 2.5], [-138, 2.5], [-165, 2.5], [169, 2.5], [160, 2.5], [151, 2.5], [142, 2.5], [-32, 2.5], [11.2, 2.5], [36.6, 2.6], [-18, 3.5], [46.4, 3.4]].flatMap(([f, e]) => oval(f * DEG, e).slice(0, 2));   // benches behind the wall round the walk, their faces to the water: degrees of the ellipse, metres out of it

// trees the lidar put on the paving, on a bed and on the wall, where they stand: the kind, how high, how wide
const TREES = [[-1771.9, 1407.2, 1, 25.6, 7.2], [...M.at(43.7, 12.15), 1, 27.2, 8], [-1722.2, 1398.1, 1, 18.8, 7.2], [-1750.9, 1384.9, 3, 14.8, 2.4]];
const TAPS = [[-1755.7, 1358.4]];   // drinking water
// the clipped shrubs in an arc behind Dubrovins, past the edge of the paving there
const HEDGE = (() => { const L = FORECOURT.slice(1, 6), O = L.map((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - (b[1] - a[1]) / l * 1.15, p[1] + (b[0] - a[0]) / l * 1.15]; }), out = []; let left = 0;
  for (let i = 0; i + 1 < O.length; i++) { const [a, b] = [O[i], O[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; left < l; left += 0.95) out.push([a[0] + (b[0] - a[0]) * left / l, a[1] + (b[1] - a[1]) * left / l]); left -= l; } return out; })();

const DP_LOW = [[-1690, 1400], [-1724, 1376], [-1724, 1310], [-1790, 1400], [-1850, 1460], [-1930, 1480], [-1990, 1495]];   // the park lies under the level that tells water elsewhere: the server looks at the map of the water round these points
const DP_WALLS = walls(), DP_BLOCKS = blocks();

export { BACK, BASIN, BEDS, BENCHES, BINS, CHEEK, DISCS, DP_BLOCKS, DP_LOW, DP_WALLS, FAN, FLAME, FLOORS, FORECOURT, HEDGE, ISLES, JETS, LAID, LAMPS, LOW, M, NAMES_BED, PAVER, PLANTER, PLAZA, RINGSIDE, SHRUBS, SLABS, SLOPE, STATUE, TAPS, T_OPEN, T_STEP, T_Y, TERRACE, TOP, TREAD, TREES, UP, WAYS, Y, clear, dpWalk, floor, frame, lawnAt, lay, oval, ovalRing, pip, poolAt, poolBed, rectM, rim, round, steles, wayAt };
