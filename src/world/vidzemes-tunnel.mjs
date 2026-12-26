/* The walk and cycle tunnel under the railway beside Vidzemes iela (OSM way 784086050, 55.8916 N, 26.5231 E), east of the
   street's own bridge: a pipe of corrugated steel 32 m long, 4.3 m wide and 3.15 m high, its ends cut along the slopes of
   the embankment. Photographs: Mapillary, May 2020; heights: the lidar.

   The embankment stays the ground of the city (one height a point); the tunnel is a passage below it, told by the height
   one asks from, like the gates of the fortress. Shared by the page (src/world/terrain.js, src/fortress/ground-height.js,
   src/render/materials.js, src/landmarks/vidzemes-tunnel.js) and the server (server/world.mjs): what a body, a bullet, a
   grenade and a bot meet is what is drawn.

   u runs along the axis from the south mouth to the north one, v across it, to the east; heights over the zero of the page. */
const AX = -1055.9, AZ = -1023.1, BX = -1060.7, BZ = -1054.2, L = Math.hypot(BX - AX, BZ - AZ), TX = (BX - AX) / L, TZ = (BZ - AZ) / L;
const MX = (AX + BX) / 2, MZ = (AZ + BZ) / 2, REACH = 26;   // the square round the middle with all of it
const F0 = 3.92, F1 = -0.0038;   // the floor: a fall of 12 cm to the north
const HALF = 2.15, FOOT = 1.95, BELLY = 1.2, RISE = 1.95, CROWN = BELLY + RISE;   // the section: half its width at the belly and at the floor, the height of the belly, the crown over it
// the slopes the ends are cut along: h = H0 + K · (u − U0 − S · v). The embankment crosses the path askew
const SOUTH = { H0: 7.1, K: 1.12, U0: 2.95, S: 0.28, wings: [-5.7, 4.1] }, NORTH = { H0: 7, K: -1.08, U0: 29.5, S: 0.13, wings: [-5.7, 3.9] };
const MOUTHS = [SOUTH, NORTH];

const near = (x, z, r = 0) => Math.abs(x - MX) < REACH + r && Math.abs(z - MZ) < REACH + r;
const local = (x, z) => [(x - AX) * TX + (z - AZ) * TZ, (z - AZ) * TX - (x - AX) * TZ];
const point = (u, v) => [AX + TX * u - TZ * v, AZ + TZ * u + TX * v];
const floorY = u => F0 + F1 * u;
const slope = (M, u, v) => M.H0 + M.K * (u - M.U0 - M.S * v);
// how high the cut end stands over the floor: under 0 before the mouth, over the vault inside
const cutY = (u, v) => Math.min(slope(SOUTH, u, v), slope(NORTH, u, v)) - floorY(u);
const vault = v => Math.abs(v) < HALF ? BELLY + RISE * Math.sqrt(1 - (v / HALF) ** 2) : 0;
const halfAt = h => h < BELLY ? HALF - (HALF - FOOT) * ((BELLY - h) / BELLY) ** 2 : HALF * Math.sqrt(Math.max(0, 1 - ((h - BELLY) / RISE) ** 2));
// where the slope of a mouth stands h over the floor
const cutU = (M, v, h) => (F0 + h - M.H0 + M.K * (M.U0 + M.S * v)) / (M.K - F1);

/* The ground at (x, z) for one who asks from the height y; top: the ground of the embankment there. In the pipe, and in
   the open cut of its mouths from any height, the floor; over the vault the embankment. Without a height the floor */
function tunnelY(x, z, y, top) {
  if (!near(x, z)) return top;
  const [u, v] = local(x, z);
  if (Math.abs(v) >= HALF - 0.03 || cutY(u, v) < -0.6) return top;
  const f = floorY(u), roof = f + vault(v);
  return y == null || y < roof || top < roof ? f : top;
}
// in the opening of a mouth, where the slope has a hole
function inMouth(x, z) {
  if (!near(x, z)) return false;
  const [u, v] = local(x, z), h = cutY(u, v);
  return h > 0 && h < CROWN && Math.abs(v) < halfAt(h);
}
// under the embankment: the pipe with the ground over it
function covered(x, z) {
  if (!near(x, z)) return false;
  const [u, v] = local(x, z);
  return Math.abs(v) < HALF && cutY(u, v) >= vault(v);
}
/* What a shot or a grenade met at (x, y, z), a step inside the steel: the normal into the pipe, or null when it did not
   come from there */
function shellNormal(x, y, z) {
  if (!near(x, z)) return null;
  const [u, v] = local(x, z), h = y - floorY(u), c = cutY(u, v);
  if (Math.abs(v) > HALF + 0.4 || h < 0.05 || h > CROWN + 0.4 || c < 0.1 || h > c) return null;
  let a = -v / HALF ** 2, b = h > BELLY ? (BELLY - h) / RISE ** 2 : 0; const l = Math.hypot(a, b) || 1; a /= l; b /= l;
  return [-TZ * a, b, TX * a];
}
// the same opening in the shaders of the ground: p, a point of the plan
const f = n => { const s = String(+n.toFixed(7)); return /[.e]/.test(s) ? s : s + '.0'; };
// true only outside the square with the mouths, a metre to spare: nothing of the ground is open there
const FAR_GLSL = `bool offMouth(vec2 p) { return abs(p.x - ${f(MX)}) > 21.0 || abs(p.y - ${f(MZ)}) > 21.0; }`;
const MOUTH_GLSL = `
bool inMouth(vec2 p) {
  if (abs(p.x - ${f(MX)}) > 20.0 || abs(p.y - ${f(MZ)}) > 20.0) return false;
  vec2 d = p - vec2(${f(AX)}, ${f(AZ)});
  float u = dot(d, vec2(${f(TX)}, ${f(TZ)})), v = d.y * ${f(TX)} - d.x * ${f(TZ)};
  float h = min(${f(SOUTH.H0)} + ${f(SOUTH.K)} * (u - ${f(SOUTH.U0)} - ${f(SOUTH.S)} * v), ${f(NORTH.H0)} + ${f(NORTH.K)} * (u - ${f(NORTH.U0)} - ${f(NORTH.S)} * v)) - ${f(F0)} - ${f(F1)} * u;
  if (h < 0.0 || h > ${f(CROWN)}) return false;
  float q = h < ${f(BELLY)} ? (${f(BELLY)} - h) / ${f(BELLY)} : (h - ${f(BELLY)}) / ${f(RISE)};
  return abs(v) < (h < ${f(BELLY)} ? ${f(HALF)} - ${f(HALF - FOOT)} * q * q : ${f(HALF)} * sqrt(1.0 - q * q));
}`;

/* ---- the slopes round the mouths ----
   The lidar rounds the cut ends off: the ground there is laid on the planes of the cut again, with the path level before
   them and a step behind the low walls of concrete that hold the foot of the slope on either side. h: the ground as it
   was; edge: its patch is on a lattice of half a metre */
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const WALL = { a: 2.05, front: -0.05, back: 0.28 };   // from the pipe outwards; its two faces, metres up the slope from the foot
// the top of a wing wall over the floor, falling from the pipe to its far end; −1 where there is none
function wingTop(M, v) {
  const end = v < 0 ? M.wings[0] : M.wings[1], t = (Math.abs(v) - WALL.a) / (Math.abs(end) - WALL.a);
  return t < -0.02 || t > 1 ? -1 : 1.15 - 0.7 * Math.max(0, t);
}
function mouthGround(x, z, h) {
  if (!near(x, z)) return h;
  const [u, v] = local(x, z), M = u < L / 2 ? SOUTH : NORTH, c = cutY(u, v), s = c / Math.abs(M.K), fl = floorY(u);
  const w = (v < 0 ? 1 - ease((-v - 6) / 3) : 1 - ease((v - 4.5) / 3)) * (1 - ease((c - 3.9) / 1.7)) * (1 - ease((-0.4 - s) / 5.5));
  if (!w) return h;
  const g = fl + Math.max(0, c, s >= 0.55 ? wingTop(M, v) - 0.04 : 0);
  return h + (g - h) * w;
}
// the squares of the depth grid under the ground (src/world/ground.js) left out round the mouths: it runs up to a metre and a
// half under a slope, through the pipe. A sheet of its own closes the slope there (src/landmarks/vidzemes-tunnel.js, SHEET)
const SHEET = { v: 5.6, s0: -3.6, s1: 8.6 };
function mouthSkip(x, z) {
  if (!near(x, z)) return false;
  const [u, v] = local(x, z), s = cutY(u, v) / 1.1;
  return Math.abs(v) < 3.3 && s > -0.9 && s < 5.8;
}
/* the edge of the pipe's section from its west foot over the crown to the east one, n pieces: [v, h, nv, nh], the normal
   outwards */
function section(n) {
  const out = [], a = Math.round(n / 8);
  for (let i = 0; i < a; i++) { const h = BELLY * i / a, k = 2 * (HALF - FOOT) * (BELLY - h) / BELLY ** 2, l = Math.hypot(1, k); out.push([-halfAt(h), h, -1 / l, -k / l]); }
  for (let i = 0, m = n - 2 * a; i <= m; i++) { const t = Math.PI * i / m, c = -Math.cos(t), q = Math.sin(t), nv = c / HALF, nh = q / RISE, l = Math.hypot(nv, nh); out.push([HALF * c, BELLY + RISE * q, nv / l, nh / l]); }
  for (let i = a - 1; i >= 0; i--) { const [v, h, nv, nh] = out[i]; out.push([-v, h, -nv, nh]); }
  return out;
}
// the openings in plan with the concrete round them and the path before them, triangles [x, z, …]: no grass stands there (src/world/grass.js)
let bare = null;
function mouthBare() {
  if (bare) return bare;
  bare = [];
  for (const M of MOUTHS) {
    const k = Math.sign(M.K), e = section(24).map(([v, h, nv, nh]) => point(cutU(M, v + 0.45 * nv, Math.max(0, h + 0.45 * nh)), v + 0.45 * nv)), c = point(cutU(M, 0, 1), 0), p = e[0], q = e[e.length - 1], P = point(cutU(M, -FOOT, 0) - k * 0.8, -FOOT), Q = point(cutU(M, FOOT, 0) - k * 0.8, FOOT);
    for (let i = 0; i + 1 < e.length; i++) bare.push(...c, ...e[i], ...e[i + 1]);
    bare.push(...c, ...p, ...q, ...p, ...P, ...q, ...q, ...P, ...Q);
  }
  return bare;
}

/* ---- for the server: the sides of the pipe in the way of the bots, the way through it ---- */
const SIDE = 2.02, SIDES = [-1, 1].map(k => [...point(cutU(SOUTH, k * SIDE, 0.35), k * SIDE), ...point(cutU(NORTH, k * SIDE, 0.35), k * SIDE)]);
// a side of the pipe within r of the point
function sideBy(x, z, r) {
  if (!near(x, z)) return false;
  return SIDES.some(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t) < r; });
}
// points along the axis, as those of the gates of the fortress (navDoors, server/bots.mjs)
function tunnelWays() {
  const out = [], u0 = -7, u1 = L + 7, n = 7;
  for (let k = 0; k <= n; k++) { const [x, z] = point(u0 + (u1 - u0) * k / n, 0); out.push({ x, z, nx: TX, nz: TZ, w: 2 * SIDE }); }
  return out;
}

export { BELLY, CROWN, FAR_GLSL, FOOT, HALF, L as LENGTH, MOUTHS, MOUTH_GLSL, NORTH, SHEET, SIDE, SIDES, SOUTH, TX, TZ, WALL, covered, cutU, cutY, floorY, halfAt, inMouth, local, mouthBare, mouthGround, mouthSkip, near as nearTunnel, point, section, shellNormal, sideBy, tunnelWays, tunnelY, vault, wingTop };
