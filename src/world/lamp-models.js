import * as THREE from 'three';
import { hb, sh } from '../core/util.js';

/* ---------- the models of the street lamps ----------
   After the street photographs of Daugavpils (Mapillary 2016–2024), two kinds. Steel, on the main streets, the squares
   and the car parks: a tapered galvanised pole on a concrete ring, its inspection door by the ground, a tube bent out
   over the road, a flat LED head with cooling ribs. Concrete, on most of the side streets: a square post thinner to its
   top, a steel pipe held to it by two straps and bent over, a rounded head with a glass bowl.
   The light is in the same place for both (src/world/lamps.js): 1.37 m along the arm (x), 7.84 m up.
   lampFar: both kinds in one geometry of some 130 triangles, for all the lamps of the city; the shader folds the
   parts of the other kind (the fourth byte of aRL) into a point. lampNear(kind): the full model of one kind; it holds the
   far one inside it, so the lamps near the eye wear it over themselves and nothing has to be taken away.
   aRL: roughness, glow at night, material (0 plain, 0.5 concrete, 1 bare metal), kind (0 both, 0.5 steel, 1 concrete). */
const ZINC = hb('#a3a8ab'), CONC = hb('#a9a69d'), DARK = hb('#3c3f42'), HEAD = hb('#8f9599'), COBRA = hb('#a7adb0'), GLASS = hb('#e9ebe6'), RUST = hb('#6a4a3a'), RING = hb('#96938b');
const M_ZINC = [0.48, 0, 1], M_CONC = [0.92, 0, 0.5], M_PAINT = [0.45, 0, 0], M_GLOW = [0.15, 1, 0];

class Solid {
  constructor() { this.p = []; this.n = []; this.c = []; this.r = []; this.i = []; this.kind = 0; this.turn = null; }
  // points and normals given from now on are turned by a in the plane of the arm about (x, y)
  tilt(a, x = 0, y = 0) { this.turn = a ? [Math.cos(a), Math.sin(a), x, y] : null; return this; }
  v(x, y, z, nx, ny, nz, c, m) {
    if (this.turn) { const [k, s, px, py] = this.turn, dx = x - px, dy = y - py; x = px + dx * k - dy * s; y = py + dx * s + dy * k; [nx, ny] = [nx * k - ny * s, nx * s + ny * k]; }
    const l = Math.hypot(nx, ny, nz) || 1;
    this.p.push(x, y, z); this.n.push(nx / l * 127, ny / l * 127, nz / l * 127); this.c.push(c[0], c[1], c[2]); this.r.push(m[0] * 255, m[1] * 255, m[2] * 255, this.kind * 255);
    return this.p.length / 3 - 1;
  }
  // a triangle turned to face the way its normals look
  t(a, b, c) {
    const P = this.p, N = this.n, q = k => [P[3 * k], P[3 * k + 1], P[3 * k + 2]], [A, B, C] = [q(a), q(b), q(c)];
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const g = (u[1] * w[2] - u[2] * w[1]) * (N[3 * a] + N[3 * b] + N[3 * c]) + (u[2] * w[0] - u[0] * w[2]) * (N[3 * a + 1] + N[3 * b + 1] + N[3 * c + 1]) + (u[0] * w[1] - u[1] * w[0]) * (N[3 * a + 2] + N[3 * b + 2] + N[3 * c + 2]);
    if (g >= 0) this.i.push(a, b, c); else this.i.push(a, c, b);
  }
  quad(a, b, c, d) { this.t(a, b, c); this.t(a, c, d); }
  /* a skin over rings of as many points each, closed round: ring = { at: [[x, y, z, nx, ny, nz] …], c } */
  skin(rings, m) {
    let last = null;
    for (const { at, c } of rings) {
      const k = [...at, at[0]].map(q => this.v(q[0], q[1], q[2], q[3], q[4], q[5], c, m));
      if (last) for (let j = 0; j + 1 < k.length; j++) this.quad(last[j], last[j + 1], k[j + 1], k[j]);
      last = k;
    }
  }
  // a round tube along a path in the plane of the arm: P = [[x, y, radius] …]
  tube(P, n, c, m, z = 0) {
    const rings = P.map(([x, y, r], i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l, sl = (a[2] - b[2]) / l;
      return { c: Array.isArray(c[0]) ? c[i] : c, at: Array.from({ length: n }, (_, j) => { const t = (j + 0.5) / n * 2 * Math.PI, e = Math.cos(t), f = Math.sin(t); return [x - ty * e * r, y + tx * e * r, z + f * r, -ty * e + tx * sl, tx * e + ty * sl, f]; }) };
    });
    this.skin(rings, m);
  }
  // a flat lid over a ring of points, looking along (nx, ny, nz)
  lid(at, nx, ny, nz, c, m) { const k = at.map(q => this.v(q[0], q[1], q[2], nx, ny, nz, c, m)); for (let j = 1; j + 1 < k.length; j++) this.t(k[0], k[j], k[j + 1]); }
  box(x0, x1, y0, y1, z0, z1, c, m, faces = 'xXyYzZ') {
    const F = { x: [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], -1, 0, 0], X: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], 1, 0, 0], y: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0],
      Y: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], 0, 1, 0], z: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], 0, 0, -1], Z: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1] };
    for (const f of faces) { const [a, b, d, e, nx, ny, nz] = F[f]; const k = [a, b, d, e].map(q => this.v(q[0], q[1], q[2], nx, ny, nz, c, m)); this.quad(k[0], k[1], k[2], k[3]); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n.map(Math.round)), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.c), 3, true)); g.setAttribute('aRL', new THREE.BufferAttribute(new Uint8Array(this.r.map(Math.round)), 4, true));
    g.setIndex(this.i); return g;
  }
}
/* The section of a square post h thick either way with its edges cut by e, lying at the height y: the broad faces keep
   their own normals and the cut edges run between them */
const post = (h, e, y, x = 0) => [[h, -h + e, 1, 0], [h, h - e, 1, 0], [h - e, h, 0, 1], [-h + e, h, 0, 1], [-h, h - e, -1, 0], [-h, -h + e, -1, 0], [-h + e, -h, 0, -1], [h - e, -h, 0, -1]].map(([a, b, na, nb]) => [x + a, y, b, na, 0.01, nb]);
/* The section of a lamp's head at x: w half wide, from y0 up to y1, round over the top and flat below */
const over = (x, w, y0, y1, n = 8) => Array.from({ length: n }, (_, j) => { const t = Math.PI * j / (n - 1), e = Math.cos(t), f = Math.sin(t); return [x, y0 + (y1 - y0) * Math.pow(f, 0.75), w * Math.sign(e) * Math.pow(Math.abs(e), 0.8), 0, f + 0.05, e]; });

// the arms: [x, y, radius] along the middle of the tube
const ARM_S = [[0, 7.42, 0.036], [0, 7.6, 0.034], [0.025, 7.71, 0.032], [0.1, 7.795, 0.031], [0.22, 7.84, 0.03], [1.12, 7.965, 0.029]];
const ARM_C = [[0.122, 6.25, 0.025], [0.122, 7.38, 0.025], [0.14, 7.52, 0.025], [0.2, 7.64, 0.025], [0.32, 7.72, 0.025], [1.1, 7.93, 0.025]];
const TILT = 0.13, half = y => 0.142 - (0.142 - 0.083) * y / 7.3;   // the post: half its side at the height y

// all of it stands a few millimetres inside the near model of its kind
function lampFar() {
  const s = new Solid(), thin = (arm, r) => arm.map(([x, y]) => [x, y, r]);
  s.kind = 0.5;
  s.tube([[0, -0.3, 0.103], [0, 7.55, 0.042]], 6, sh(ZINC, 0.95), M_ZINC);
  s.tube(thin([ARM_S[1], ARM_S[2], ARM_S[3], ARM_S[4], [1.15, 7.969]], 0.021), 3, ZINC, M_ZINC);
  s.tilt(TILT, 1.08, 7.955); s.box(1.165, 1.735, 7.902, 7.963, -0.112, 0.112, HEAD, M_PAINT, 'xXYzZ'); s.box(1.16, 1.65, 7.886, 7.903, -0.1, 0.1, GLASS, M_GLOW, 'y'); s.tilt(0);
  s.kind = 1;
  const C4 = [[1, -1], [1, 1], [-1, 1], [-1, -1]], h0 = half(-0.3) - 0.008, h1 = half(7.28) - 0.006;
  C4.forEach(([a, b], k) => {   // the post: four faces of their own
    const [e, f] = C4[(k + 1) % 4], nx = (a + e) / 2, nz = (b + f) / 2;
    const q = [[a * h0, -0.3, b * h0], [e * h0, -0.3, f * h0], [e * h1, 7.28, f * h1], [a * h1, 7.28, b * h1]].map(c => s.v(c[0], c[1], c[2], nx, 0.01, nz, CONC, M_CONC)); s.quad(q[0], q[1], q[2], q[3]);
  });
  s.lid(C4.map(([a, b]) => [a * h1, 7.28, b * h1]), 0, 1, 0, CONC, M_CONC);
  s.tube(thin([ARM_C[0], ARM_C[1], ARM_C[2], ARM_C[3], ARM_C[4], [1.12, 7.935]], 0.017), 3, sh(ZINC, 0.9), M_ZINC);
  s.tilt(TILT, 1.06, 7.92);
  const head = [[1.12, 0.052, 7.899, 7.97], [1.32, 0.12, 7.899, 8.003], [1.5, 0.118, 7.899, 7.996], [1.68, 0.055, 7.901, 7.935]].map(([x, w, a, b]) => ({ c: COBRA, at: over(x, w, a, b, 5) }));
  s.skin(head, M_PAINT); s.lid(head[3].at, 1, 0, 0, COBRA, M_PAINT);
  s.box(1.24, 1.53, 7.838, 7.9, -0.062, 0.062, GLASS, M_GLOW, 'yxXzZ'); s.tilt(0);
  return s.geometry();
}

/* From afar (src/world/lamps.js THIN_R) a post is a third of a pixel and its head a pixel: the post of three faces, the back
   and the sides of the head, the glass under it, 16 triangles for either kind instead of 130 */
function lampThin() {
  const s = new Solid();
  s.tube([[0, -0.3, 0.125], [0, 7.55, 0.062]], 3, sh(CONC, 0.98), M_CONC);
  s.tilt(TILT, 1.08, 7.955); s.box(1.165, 1.735, 7.902, 7.968, -0.112, 0.112, HEAD, M_PAINT, 'XYzZ'); s.box(1.2, 1.62, 7.886, 7.9, -0.095, 0.095, GLASS, M_GLOW, 'y'); s.tilt(0);
  return s.geometry();
}

function lampNear(kind) {
  const s = new Solid();
  if (kind === 0) {
    // the ring of concrete it stands in, the foot plate on its bolts, the pole, its door towards the pavement
    s.tube([[0, -0.4, 0.25], [0, 0.05, 0.25], [0, 0.075, 0.232]], 16, RING, M_CONC); s.lid(ringAt(0.232, 0.075, 16), 0, 1, 0, RING, M_CONC);
    s.box(-0.16, 0.16, 0.06, 0.094, -0.16, 0.16, sh(ZINC, 0.8), M_ZINC, 'xXYzZ');
    for (const a of [-1, 1]) for (const b of [-1, 1]) { s.tube([[a * 0.13, 0.09, 0.016], [a * 0.13, 0.14, 0.016]], 6, RUST, M_PAINT, b * 0.13); s.lid(ringAt(0.016, 0.14, 6, a * 0.13, b * 0.13), 0, 1, 0, RUST, M_PAINT); }
    s.tube([[0, 0.09, 0.128], [0, 0.16, 0.118], [0, 1.6, 0.104], [0, 7.5, 0.053], [0, 7.58, 0.05]], 16, [sh(ZINC, 0.72), sh(ZINC, 0.82), ZINC, ZINC, ZINC], M_ZINC);
    s.box(-0.1215, -0.08, 0.52, 0.92, -0.048, 0.048, sh(ZINC, 0.5), M_ZINC, 'xyYzZ'); s.box(-0.1245, -0.08, 0.53, 0.91, -0.042, 0.042, sh(ZINC, 1.02), M_ZINC, 'xyYzZ'); s.box(-0.128, -0.1, 0.71, 0.73, -0.008, 0.008, DARK, M_PAINT);
    // the sleeve of the arm over its top, the arm, a clamp under the head
    s.tube([[0, 7.36, 0.06], [0, 7.62, 0.058], [0, 7.635, 0.05]], 14, sh(ZINC, 0.92), M_ZINC); s.lid(ringAt(0.05, 7.635, 14), 0, 1, 0, sh(ZINC, 0.92), M_ZINC);
    for (const y of [7.42, 7.55]) s.box(-0.075, -0.05, y - 0.012, y + 0.012, -0.012, 0.012, DARK, M_ZINC);
    s.tube(ARM_S, 12, ZINC, M_ZINC);
    // the head: a flat plate drawn in to its neck, ribs over its back, the pane with its rim under it
    s.tilt(TILT, 1.08, 7.955);
    s.tube([[0.98, 7.955, 0.042], [1.13, 7.955, 0.046]], 10, HEAD, M_PAINT);
    const sec = (x, w, y0, y1, e) => ({ c: HEAD, at: [[y1, -w + e, 1, 0], [y1, w - e, 1, 0], [y1 - e, w, 0, 1], [y0 + e, w, 0, 1], [y0, w - e, -1, 0], [y0, -w + e, -1, 0], [y0 + e, -w, 0, -1], [y1 - e, -w, 0, -1]].map(([y, z, ny, nz]) => [x, y, z, 0, ny, nz]) });
    const body = [sec(1.02, 0.05, 7.915, 7.99, 0.012), sec(1.1, 0.085, 7.902, 7.985, 0.014), sec(1.17, 0.142, 7.895, 7.975, 0.016), sec(1.7, 0.138, 7.895, 7.972, 0.016), sec(1.755, 0.118, 7.9, 7.962, 0.014)];
    s.skin(body, M_PAINT); s.lid(body[0].at, -1, 0, 0, HEAD, M_PAINT); s.lid(body[4].at, 1, 0, 0, HEAD, M_PAINT);
    for (let k = -3; k <= 3; k++) s.box(1.2, 1.62, 7.97, 7.997, k * 0.034 - 0.004, k * 0.034 + 0.004, sh(HEAD, 0.92), M_PAINT, 'xXYzZ');
    s.box(1.13, 1.68, 7.884, 7.896, -0.12, 0.12, DARK, M_PAINT, 'xXyzZ'); s.box(1.145, 1.665, 7.878, 7.885, -0.107, 0.107, GLASS, M_GLOW, 'xXyzZ');
    s.tilt(0);
  } else {
    // the post in the ground, darker where the rain splashes it, an iron door, its top
    const cut = 0.028, P = [-0.4, 0.05, 0.5, 2.6, 5, 7.3].map((y, i) => ({ c: sh(CONC, [0.6, 0.66, 0.86, 1, 1.03, 1][i]), at: post(half(y), cut, y) }));
    s.skin(P, M_CONC); s.skin([P[5], { c: CONC, at: post(half(7.3) - 0.02, 0.012, 7.32) }], M_CONC); s.lid(post(half(7.3) - 0.02, 0.012, 7.32), 0, 1, 0, CONC, M_CONC);
    { const h = half(0.9); s.box(-h - 0.006, -h + 0.02, 0.72, 1.08, -0.07, 0.07, sh(RUST, 1.1), M_PAINT, 'xyYzZ'); s.box(-h - 0.012, -h, 0.89, 0.91, 0.03, 0.05, DARK, M_ZINC); }
    // the pipe, held by two straps bolted behind
    s.tube(ARM_C, 10, sh(ZINC, 0.95), M_ZINC); s.lid(ringAt(0.025, 6.25, 10, 0.122), 0, -1, 0, DARK, M_ZINC);
    for (const y of [6.5, 7.12]) {
      const h = half(y) + 0.007; s.skin([{ c: DARK, at: post(h, cut, y - 0.025) }, { c: DARK, at: post(h, cut, y + 0.025) }], M_ZINC); s.lid(post(h, cut, y + 0.025), 0, 1, 0, DARK, M_ZINC); s.lid(post(h, cut, y - 0.025), 0, -1, 0, DARK, M_ZINC);
      s.box(h - 0.01, 0.155, y - 0.025, y + 0.025, -0.034, 0.034, DARK, M_ZINC); for (const z of [-0.05, 0.05]) s.box(-h - 0.03, -h, y - 0.009, y + 0.009, z - 0.009, z + 0.009, RUST, M_ZINC, 'xyYzZ');
    }
    // the head: a shell round over its back, drawn in to the pipe and to its nose, a rim, the bowl of glass under it
    s.tilt(TILT, 1.06, 7.92);
    const y0 = 7.9, body = [[1.0, 0.034, 7.89, 7.95], [1.09, 0.05, 7.89, 7.965], [1.18, 0.1, y0 - 0.004, 7.99], [1.32, 0.13, y0 - 0.004, 8.012], [1.5, 0.128, y0 - 0.004, 8.005], [1.62, 0.1, y0 - 0.004, 7.975], [1.7, 0.055, y0 - 0.002, 7.93], [1.72, 0.01, y0, 7.905]].map(([x, w, a, b]) => ({ c: COBRA, at: over(x, w, a, b, 10) }));
    s.skin(body, M_PAINT); s.lid(body[0].at, -1, 0, 0, COBRA, M_PAINT);
    s.box(1.14, 1.63, y0 - 0.012, y0, -0.105, 0.105, DARK, M_PAINT, 'xXyzZ');
    const bowl = [[1, 0], [0.96, 0.35], [0.78, 0.72], [0.42, 0.94]].map(([k, d]) => ({ c: GLASS, at: Array.from({ length: 14 }, (_, j) => { const t = j / 14 * 2 * Math.PI, e = Math.cos(t), f = Math.sin(t); return [1.385 + 0.225 * k * e, y0 - 0.01 - 0.07 * d, 0.1 * k * f, e * 0.45 * k, -0.25 - d, f * k]; }) }));
    s.skin(bowl, M_GLOW); s.lid(bowl[3].at, 0, -1, 0, GLASS, M_GLOW);
    s.tilt(0);
  }
  return s.geometry();
}
/* The lamp of the fortress: a black pole, thick to the height of a man, a tube bent over like the neck of a swan and a wide
   flat shade of sheet iron turned a little to the road (Mapillary, 2020 and 2021). Lower than the others, one model for
   any distance; FORT_LAMP: where its light is along the arm and over the ground, and its height */
const BLACK = hb('#2b2c2e'), INNER = hb('#b9bab4'), FORT_LAMP = { u: 1.1, y: 5.62, h: 6.5 };
function lampFort() {
  const s = new Solid(), n = 12, circle = (r, y, ny) => Array.from({ length: n }, (_, j) => { const t = (j + 0.5) / n * 2 * Math.PI, e = Math.cos(t), f = Math.sin(t); return [1.05 + r * e, y, r * f, (ny > 0 ? 0.4 : -0.35) * e, ny, (ny > 0 ? 0.4 : -0.35) * f]; });
  s.box(-0.15, 0.15, -0.2, 0.03, -0.15, 0.15, BLACK, M_PAINT, 'xXYzZ');
  s.tube([[0, 0, 0.088], [0, 1.15, 0.088], [0, 1.2, 0.062], [0, 5.35, 0.05]], 8, BLACK, M_PAINT);
  s.tube([[0, 5.3, 0.052], [0, 5.32, 0.074], [0, 5.62, 0.074], [0, 5.66, 0.036]], 8, BLACK, M_PAINT);
  s.tube([[0, 5.6, 0.032], [0, 5.97, 0.032], [0.06, 6.2, 0.032], [0.2, 6.36, 0.032], [0.42, 6.43, 0.032], [0.66, 6.38, 0.032], [0.86, 6.24, 0.032], [1, 6.02, 0.032], [1.04, 5.88, 0.032]], 6, BLACK, M_PAINT);
  s.tilt(0.3, 1.05, 5.86);
  s.tube([[1.05, 5.93, 0.03], [1.05, 5.92, 0.085], [1.05, 5.8, 0.11]], 10, BLACK, M_PAINT);
  s.skin([circle(0.1, 5.81, 1), circle(0.24, 5.755, 1), circle(0.43, 5.665, 1), circle(0.445, 5.64, 1)].map(at => ({ c: BLACK, at })), M_PAINT);
  s.skin([circle(0.445, 5.64, -1), circle(0.2, 5.725, -1), circle(0.13, 5.735, -1)].map(at => ({ c: INNER, at })), M_PAINT);
  s.lid(circle(0.15, 5.7, -1), 0, -1, 0, GLASS, M_GLOW); s.tilt(0);
  return s.geometry();
}
const ringAt = (r, y, n, x = 0, z = 0) => Array.from({ length: n }, (_, j) => { const t = (j + 0.5) / n * 2 * Math.PI; return [x + r * Math.cos(t), y, z + r * Math.sin(t)]; });

export { FORT_LAMP, lampFar, lampFort, lampNear, lampThin };
