import { ROUGH } from '../world/palette.js';
import { GB, Sink, lathe, polyA } from '../core/geometry.js';
import { edgeN, hb, obb, triangulate } from '../core/util.js';
import { TILE } from '../core/env.js';
import { KitGB } from './kit.js';

/* ---------- buildings ---------- */
const tiles = new Map();
// sink: the builders of a set that is thrown away. kit: the small parts, by the atlas of kit.js
function newSet(sink = false) { const B = sink ? Sink : GB; return { fac: new B(true), roof: new B(true), plain: new B(false), ser: new B(true), kit: sink ? new Sink(true) : new KitGB() }; }
function tileOf(x, z) { const i = Math.floor(x / TILE), j = Math.floor(z / TILE), k = (i + 100) * 1000 + j + 100; let t = tiles.get(k); if (!t) tiles.set(k, t = { x0: i * TILE, z0: j * TILE, m: newSet(), d: newSet(), meshes: [], det: [] }); return t; }
function wallQuad(b, x1, z1, x2, z2, y0, y1, nx, nz, tint, u0, u1, v0, v1, row, seed, fl) {
  const a = b.vert(x1, y0, z1, nx, 0, nz, tint, u0, v0, row, seed, fl), c = b.vert(x2, y0, z2, nx, 0, nz, tint, u1, v0, row, seed, fl);
  const d = b.vert(x2, y1, z2, nx, 0, nz, tint, u1, v1, row, seed, fl), e = b.vert(x1, y1, z1, nx, 0, nz, tint, u0, v1, row, seed, fl);
  b.tri(c, a, e); b.tri(c, e, d);
}
/* The open door of a home seen from afar: a dark leaf in the opening that the facade shader (fl 16) draws only past
   OPEN_R, where the glass of the homes shuts too (src/render/materials.js). The inside of a home is drawn near the eye
   only and its walls have no back, so without the leaf a far doorway showed the street behind the house; with it a home
   past OPEN_R is closed all round, and what stands behind it need not be drawn (src/render/occlusion.js). */
const DOOR_DARK = hb('#1d1b19');
function farDoor(b, x1, z1, x2, z2, y0, y1, nx, nz, seed) { wallQuad(b, x1, z1, x2, z2, y0, y1, nx, nz, DOOR_DARK, 0, 1, 0, 1, 3, seed, 18); }
// textured roof face (planar polygon), uv in metres along the eave and up the slope
function roofFace(b, P, ex, ez, tint, mat, seed) {
  if (b.sink) return;
  const [A, B] = P, D = P[P.length - 1];
  let nx = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]), ny = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]), nz = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const flip = ny < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
  const ux = ex, uz = ez, y0 = Math.min(...P.map(p => p[1])), cos = Math.max(0.2, ny);
  const k = P.map(p => b.vert(p[0], p[1], p[2], nx, ny, nz, tint, (p[0] * ux + p[2] * uz) / 3, (p[1] - y0) / Math.sqrt(1 - cos * cos + 1e-6) / 3 * (1 - cos * cos > 1e-4 ? 1 : 0) + (1 - cos * cos > 1e-4 ? 0 : (-p[0] * uz + p[2] * ux) / 3), mat, seed, ROUGH[mat]));
  for (let i = 1; i < k.length - 1; i++) { if (flip) b.tri(k[0], k[i + 1], k[i]); else b.tri(k[0], k[i], k[i + 1]); }
}
// a flat roof; uv in metres across and along the long side of its outline, so the rolls, slabs and seams of the atlas
// run along the house, not along the axes of the city
function flatRoof(b, rings, y, tint, mat, seed) {
  if (b.sink) return;
  const { flat, tris } = triangulate(rings), v = b.v, o = obb(rings[0]), ux = o ? o.ux : 1, uz = o ? o.uz : 0; b.ensure(flat.length / 2);
  for (let i = 0; i < flat.length; i += 2) { const x = flat[i], z = flat[i + 1]; b.vert(x, y, z, 0, 1, 0, tint, (z * ux - x * uz) / 3, (x * ux + z * uz) / 3, mat, seed, ROUGH[mat]); }
  for (let i = 0; i < tris.length; i += 3) b.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]);
}
/* The cap bent over a ridge or a hip p–q of a roof: a wing w metres down each of the two faces beside it (n1, n2 their
   upward normals), lifted a few centimetres off them, the fold standing proud over the line. */
function roofCap(b, p, q, n1, n2, col, w = 0.17) {
  if (b.sink) return;
  const lx = q[0] - p[0], ly = q[1] - p[1], lz = q[2] - p[2], ll = Math.hypot(lx, ly, lz) || 1;
  let ax = n1[0] + n2[0], ay = n1[1] + n2[1], az = n1[2] + n2[2]; const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
  const top = P => [P[0] + ax * 0.07, P[1] + ay * 0.07, P[2] + az * 0.07];
  for (const n of [n1, n2]) {
    let dx = (ly * n[2] - lz * n[1]) / ll, dy = (lz * n[0] - lx * n[2]) / ll, dz = (lx * n[1] - ly * n[0]) / ll;   // down the face, square to the line
    if (dy > 0) { dx = -dx; dy = -dy; dz = -dz; }
    const dl = (Math.hypot(dx, dy, dz) || 1) / w, wing = P => [P[0] + dx / dl + n[0] * 0.03, P[1] + dy / dl + n[1] * 0.03, P[2] + dz / dl + n[2] * 0.03];
    polyA(b, [top(p), top(q), wing(q), wing(p)], col, n[0] + ax, n[1] + ay, n[2] + az);
  }
}
// the fascia board along an eave p–q (both at the eave height), facing out along (nx, nz)
function fascia(b, p, q, nx, nz, col, h = 0.16) { polyA(b, [p, q, [q[0], q[1] - h, q[2]], [p[0], p[1] - h, p[2]]], col, nx, 0, nz); }
/* The trim of a gable roof over the box P (P(su, sv, y, a, b): su along the ridge, sv across it, ux, uz the ridge's
   direction): the cap over the ridge, the fascia boards along both eaves and the barge boards along the verges, and
   the underside of each verge overhang from the gable wall (a) out to the end of the roof (A): without it the slope
   is seen through from below. A, B the roof with its overhang, yE its eaves, yR its ridge, tp its pitch. */
function gableTrim(b, P, ux, uz, a, A, B, yE, yR, tp, capC, fasC, sofC) {
  if (b.sink) return;
  const vx = -uz, vz = ux, l = Math.hypot(tp, 1), nS = sv => [vx * sv * tp / l, 1 / l, vz * sv * tp / l];
  roofCap(b, P(-1, 0, yR, A, 0), P(1, 0, yR, A, 0), nS(-1), nS(1), capC);
  for (const sv of [-1, 1]) fascia(b, P(-1, sv, yE, A, B), P(1, sv, yE, A, B), vx * sv, vz * sv, fasC);
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    fascia(b, P(su, sv, yE, A, B), P(su, 0, yR, A, 0), ux * su, uz * su, fasC);
    const n = nS(sv); polyA(b, [P(su, sv, yE, A, B), P(su, 0, yR, A, 0), P(su, 0, yR, a, 0), P(su, sv, yE, a, B)], sofC, -n[0], -n[1], -n[2]);
  }
}
// the trim of a hip roof: the caps over the ridge (rr: its half length) and the four hips, the fascia all round; es the
// pitch of the ends
function hipTrim(b, P, ux, uz, A, B, rr, yE, yR, tp, es, capC, fasC) {
  if (b.sink) return;
  const vx = -uz, vz = ux, l = Math.hypot(tp, 1), nS = sv => [vx * sv * tp / l, 1 / l, vz * sv * tp / l];
  const le = Math.hypot(es, 1), nE = su => [ux * su * es / le, 1 / le, uz * su * es / le];
  if (rr > 0.1) roofCap(b, P(-1, 0, yR, rr, 0), P(1, 0, yR, rr, 0), nS(-1), nS(1), capC);
  for (const su of [-1, 1]) for (const sv of [-1, 1]) roofCap(b, P(su, 0, yR, rr, 0), P(su, sv, yE, A, B), nS(sv), nE(su), capC);
  for (const sv of [-1, 1]) fascia(b, P(-1, sv, yE, A, B), P(1, sv, yE, A, B), vx * sv, vz * sv, fasC);
  for (const su of [-1, 1]) fascia(b, P(su, -1, yE, A, B), P(su, 1, yE, A, B), ux * su, uz * su, fasC);
}
function flatPlain(b, rings, y, col, down) {
  if (b.sink) return;
  const { flat, tris } = triangulate(rings), v = b.v; b.ensure(flat.length / 2);
  for (let i = 0; i < flat.length; i += 2) b.vert(flat[i], y, flat[i + 1], 0, down ? -1 : 1, 0, col);
  for (let i = 0; i < tris.length; i += 3) (down ? b.triDown : b.triUp).call(b, v + tris[i], v + tris[i + 1], v + tris[i + 2]);
}
// horizontal band between a ring and its offset (soffits, cornice undersides)
function band(b, r, q, y, col, down) {
  if (b.sink) return;
  const n = r.length >> 1;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; const P = [[r[2 * i], y, r[2 * i + 1]], [r[2 * j], y, r[2 * j + 1]], [q[2 * j], y, q[2 * j + 1]], [q[2 * i], y, q[2 * i + 1]]]; polyA(b, P, col, 0, down ? -1 : 1, 0); }
}
function vband(b, q, y0, y1, col, outward = 1) { if (b.sink) return; const n = q.length >> 1; for (let i = 0; i < n; i++) { const j = (i + 1) % n, e = edgeN(q, i); if (e[2] < 0.02) continue; polyA(b, [[q[2 * i], y0, q[2 * i + 1]], [q[2 * j], y0, q[2 * j + 1]], [q[2 * j], y1, q[2 * j + 1]], [q[2 * i], y1, q[2 * i + 1]]], col, e[0] * outward, 0, e[1] * outward); } }

function church(b, gold, kind, o, h, r, wallCol, name) {
  const s = o.ux > 0 ? -1 : 1, sq = Math.PI / 4 + Math.atan2(o.uz, o.ux);
  const at = (du, dv) => [o.cx + o.ux * du - o.uz * dv, o.cz + o.uz * du + o.ux * dv];
  const CROSS = hb('#e8c860');
  const onion = (x, z, y, R, g) => { lathe(g, x, z, y, [[R * 0.8, 0], [R, R * 0.35], [R * 0.86, R * 0.75], [R * 0.45, R * 1.15], [R * 0.12, R * 1.6], [0, R * 2]], 14, 0, CROSS); lathe(g, x, z, y + R * 2, [[0.09, 0], [0.09, R * 0.9]], 4, 0, CROSS); lathe(g, x, z, y + R * 2.5, [[R * 0.3, 0], [R * 0.3, 0.14]], 4, sq, CROSS); };
  if (kind === 8) {
    const R0 = Math.max(1.6, o.b * 0.45), top = h + r * 0.5;
    lathe(b, o.cx, o.cz, top, [[R0 * 0.78, 0], [R0 * 0.78, R0 * 1.5], [R0 * 0.86, R0 * 1.5], [R0 * 0.86, R0 * 1.62]], 12, 0, wallCol); onion(o.cx, o.cz, top + R0 * 1.62, R0, gold);
    const w = Math.max(1.6, o.b * 0.42), [tx, tz] = at(s * (o.a - w), 0), th = h * 1.75;
    lathe(b, tx, tz, 0, [[w * 1.414, 0], [w * 1.414, th], [w * 1.5, th], [w * 1.5, th + 0.4]], 4, sq, wallCol); onion(tx, tz, th + 0.4, w * 0.85, gold);
    if (/Собор|katedr/i.test(name)) for (const [du, dv] of [[0.45, 0.55], [0.45, -0.55], [-0.2, 0.55], [-0.2, -0.55]]) { const [x, z] = at(du * o.a, dv * o.b); lathe(b, x, z, h, [[R0 * 0.4, 0], [R0 * 0.4, R0 * 1.1]], 10, 0, wallCol); onion(x, z, h + R0 * 1.1, R0 * 0.52, gold); }
  } else if (kind === 9) {
    const w = Math.max(1.8, o.b * 0.36), th = h * 2.1;
    for (const sv of [-1, 1]) { const [x, z] = at(s * (o.a - w), sv * (o.b - w)); lathe(b, x, z, 0, [[w * 1.414, 0], [w * 1.414, th], [w * 1.2, th], [w * 1.2, th + w], [0, th + w * 3.4]], 4, sq, wallCol); lathe(b, x, z, th + w * 3.4, [[0.1, 0], [0.1, 1.6]], 4, 0, CROSS); }
  } else if (kind === 10) {
    const w = Math.max(2, o.b * 0.5), th = h * 2.3, [x, z] = at(s * (o.a - w), 0);
    lathe(b, x, z, 0, [[w * 1.414, 0], [w * 1.414, th]], 4, sq, wallCol); lathe(b, x, z, th, [[w * 1.5, 0], [0, w * 4.5]], 4, sq, hb('#4f7a66'));
  } else { const w = Math.max(1.2, o.b * 0.3); lathe(b, o.cx, o.cz, h + r * 0.6, [[w, 0], [w, 2], [0, 2 + w * 1.6]], 6, 0, wallCol); }
}

export { band, church, farDoor, flatPlain, flatRoof, gableTrim, hipTrim, newSet, roofFace, tileOf, tiles, vband, wallQuad };
