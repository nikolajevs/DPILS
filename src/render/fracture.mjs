/* ---------- how a pane of glass breaks ----------
   One pattern, worked out twice from the same whole numbers: in the shader (src/render/broken-glass.js), which draws the
   cracks and leaves out the pieces that are gone, and here, which cuts the same pieces as polygons for the shards that fall
   (src/game/glass.js). So what drops out of a window is exactly the piece that is then missing from it.
   Glass struck at a point breaks into 8–10 rays from it, and across them into rings, each sector at its own radii: four rings
   of pieces, the two outer ones split once more by a ray of their own. 6 pieces a sector, at most 60 a pane: two words of bits
   say which are gone. seed: 0…255, one of the patterns; sc: how coarse it is (a big shop window breaks into bigger pieces).
   Coordinates are metres in the plane of the pane from the point struck: u along the wall, v up. */
const TAU = 2 * Math.PI;
function fh(s, k) {   // the hash both sides share: whole numbers only, so the GPU gives the same
  let h = (Math.imul(s, 747796405) + Math.imul(k, 2891336453)) >>> 0;
  h = Math.imul(((h >>> ((h >>> 28) + 4)) ^ h) >>> 0, 277803737) >>> 0;
  h = ((h >>> 22) ^ h) >>> 0;
  return (h & 4095) / 4095;
}
const FH_GLSL = `
float fh(uint s, uint k) {
  uint h = s * 747796405u + k * 2891336453u;
  h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  h = (h >> 22u) ^ h;
  return float(h & 4095u) / 4095.0;
}
`;
// the numbers of the pattern, the same in both: how far a ray strays, the radii of the rings (from, spread), their slant
const STRAY = 0.6, RING = [[0.035, 0.035], [0.13, 0.1], [0.4, 0.34]], SLANT = [0.86, 0.28], MID = [0.35, 0.3];

const sectors = s => 8 + s % 3, pieces = s => 6 * sectors(s);
const ray = (s, i, n) => i + STRAY * (fh(s, 16 + (i + n) % n) - 0.5);
const rad = (s, i, k, side, sc) => sc * (RING[k][0] + RING[k][1] * fh(s, 48 + i * 3 + k)) * (SLANT[0] + SLANT[1] * fh(s, 80 + i * 6 + k * 2 + side));
const idOf = (ring, i, side, n) => ring < 2 ? ring * n + i : 2 * n * (ring - 1) + 2 * i + side;
function sector(s, sc, i) {   // the directions of its two rays and the ray between them, the ends of its three chords
  const n = sectors(s), st = TAU / n, ph = fh(s, 1) * TAU, a0 = ray(s, i, n), a1 = ray(s, i + 1, n), am = a0 + (a1 - a0) * (MID[0] + MID[1] * fh(s, 32 + i));
  const dir = a => [Math.cos(ph + a * st), Math.sin(ph + a * st)], L = dir(a0), R = dir(a1), M = dir(am), chords = [];
  for (let k = 0; k < 3; k++) {
    const rl = rad(s, i, k, 0, sc), rr = rad(s, i, k, 1, sc), p = [L[0] * rl, L[1] * rl], q = [R[0] * rr, R[1] * rr], ex = q[0] - p[0], ey = q[1] - p[1];
    const t = (p[0] * ey - p[1] * ex) / (M[0] * ey - M[1] * ex);
    chords.push([p, [M[0] * t, M[1] * t], q]);
  }
  return { L, M, R, chords };
}
// the piece the point (u, v) lies in
function pieceAt(s, sc, u, v) {
  const n = sectors(s), st = TAU / n; let a = (Math.atan2(v, u) - fh(s, 1) * TAU) / st; a -= Math.floor(a / n) * n;
  const j = Math.floor(a + 0.5), i = ((a < ray(s, j, n) ? j - 1 : j) + n) % n, S = sector(s, sc, i);
  let ring = 0;
  for (let k = 0; k < 3; k++) { const [p, , q] = S.chords[k]; if ((q[0] - p[0]) * (v - p[1]) - (q[1] - p[1]) * (u - p[0]) < 0) ring = k + 1; }
  return idOf(ring, i, S.M[0] * v - S.M[1] * u > 0 ? 1 : 0, n);
}
function clip(poly, ax, sign, lim) {   // the part of a polygon where sign · p[ax] ≤ sign · lim
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = sign * (a[ax] - lim), db = sign * (b[ax] - lim);
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
const areaOf = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - p[i][1] * q[0]; } return a / 2; };
// piece id cut to the pane [u0, u1, v0, v1]: its polygon, or null when none of it lies in the pane
function piecePoly(s, sc, rect, id) {
  const n = sectors(s), ring = id < 2 * n ? Math.floor(id / n) : 1 + Math.floor(id / (2 * n)), rest = ring < 2 ? id - ring * n : id - 2 * n * (ring - 1);
  const i = ring < 2 ? rest : rest >> 1, side = ring < 2 ? -1 : rest & 1, S = sector(s, sc, i), FAR = 40;
  const a = side === 1 ? 1 : 0, b = side === 0 ? 1 : 2, dirs = [S.L, S.M, S.R], at = k => S.chords[k];
  const inner = ring === 0 ? [[0, 0]] : [at(ring - 1)[b], at(ring - 1)[a]];
  const outer = ring === 3 ? [[dirs[a][0] * FAR, dirs[a][1] * FAR], [dirs[b][0] * FAR, dirs[b][1] * FAR]] : [at(ring)[a], at(ring)[b]];
  let p = [...inner, ...outer];
  for (const [ax, sign, lim] of [[0, -1, rect[0]], [0, 1, rect[1]], [1, -1, rect[2]], [1, 1, rect[3]]]) { p = clip(p, ax, sign, lim); if (p.length < 3) return null; }
  return Math.abs(areaOf(p)) > 2e-6 ? p : null;
}

/* The same in GLSL. fracture(q, s, sc): the ring, the sector and the side of the piece q lies in, and the lines round it —
   d: the distances to its left and right border and to the chord inside and outside of it; nb: the pieces behind them. */
const f = x => x.toFixed(4);
const FRACTURE_GLSL = FH_GLSL + `
struct Frac { int id, i, ring; vec4 d; ivec4 nb; };
float brkRay(uint s, int i, int n) { return float(i) + ${f(STRAY)} * (fh(s, 16u + uint((i + n) % n)) - 0.5); }
float brkRad(uint s, int i, int k, int side, float sc) {
  vec2 r = k == 0 ? vec2(${RING[0].map(f)}) : k == 1 ? vec2(${RING[1].map(f)}) : vec2(${RING[2].map(f)});
  return sc * (r.x + r.y * fh(s, uint(48 + i * 3 + k))) * (${f(SLANT[0])} + ${f(SLANT[1])} * fh(s, uint(80 + i * 6 + k * 2 + side)));
}
int brkId(int ring, int i, int side, int n) { i = (i + n) % n; return ring < 2 ? ring * n + i : 2 * n * (ring - 1) + 2 * i + side; }
Frac fracture(vec2 q, uint s, float sc) {
  int n = 8 + int(s % 3u); float st = 6.2831853 / float(n), ph = fh(s, 1u) * 6.2831853;
  float a = (atan(q.y, q.x) - ph) / st; a -= floor(a / float(n)) * float(n);
  int j = int(floor(a + 0.5)); if (a < brkRay(s, j, n)) j--;
  float a0 = brkRay(s, j, n), a1 = brkRay(s, j + 1, n); int i = (j + n) % n;
  float am = mix(a0, a1, ${f(MID[0])} + ${f(MID[1])} * fh(s, uint(32 + i)));
  vec2 L = vec2(cos(ph + a0 * st), sin(ph + a0 * st)), R = vec2(cos(ph + a1 * st), sin(ph + a1 * st)), M = vec2(cos(ph + am * st), sin(ph + am * st));
  int ring = 0; float dc[3];
  for (int k = 0; k < 3; k++) {
    vec2 p = L * brkRad(s, i, k, 0, sc), e = R * brkRad(s, i, k, 1, sc) - p;
    dc[k] = (e.x * (q.y - p.y) - e.y * (q.x - p.x)) / length(e);
    if (dc[k] < 0.0) ring = k + 1;
  }
  float dl = abs(L.x * q.y - L.y * q.x), dr = abs(R.x * q.y - R.y * q.x), dm = M.x * q.y - M.y * q.x;
  int side = dm > 0.0 ? 1 : 0, w = ring < 2 ? 0 : 1; Frac F;
  F.id = brkId(ring, i, side, n); F.i = i; F.ring = ring;
  F.d = vec4(w == 1 && side == 1 ? abs(dm) : dl, w == 1 && side == 0 ? abs(dm) : dr, ring > 0 ? abs(dc[ring - 1]) : 1e3, ring < 3 ? abs(dc[ring]) : 1e3);
  F.nb = ivec4(w == 1 && side == 1 ? brkId(ring, i, 0, n) : brkId(ring, i - 1, 1, n), w == 1 && side == 0 ? brkId(ring, i, 1, n) : brkId(ring, i + 1, 0, n),
    ring > 0 ? brkId(ring - 1, i, side, n) : F.id, ring < 3 ? brkId(ring + 1, i, side, n) : F.id);
  return F;
}
`;
export { FRACTURE_GLSL, areaOf, fh, pieceAt, piecePoly, pieces, sectors };
