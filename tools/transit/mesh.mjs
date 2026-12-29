/* What the models of the public transport are made of (tools/transit/build.mjs): a mesh of many looks in one buffer and the
   pieces it is put together from — boxes with worn edges, tubes, turned parts, extruded outlines, people.
   Metres, the front towards +z, the right side (the doors, the kerb) towards −x, the road or the heads of the rails at y = 0. */
import * as THREE from 'three';

/* A look: c — the colour (sRGB), s — a slot of the livery instead (1–4, src/transit/fleet.mjs), r, m — roughness and
   metalness, k — the kind, which the shader treats its own way (KIND). */
export const KIND = { plain: 0, head: 1, tail: 2, brake: 3, right: 4, left: 5, inside: 6, strip: 7, board: 8, number: 9, decal: 10, run: 11, glass: 12, screen: 13 };
export const PART = { none: 0, wheel: 1, door: 2, fold: 3, bend: 4, person: 5, steer: 6 };
const M4 = new THREE.Matrix4(), V = new THREE.Vector3(), N = new THREE.Vector3();
export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const shade = (hex, f) => '#' + rgb(hex).map(v => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0')).join('');

export class Mesh {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.surf = []; this.part = []; this.uv = []; this.idx = []; this.now = [0, 0, 0, 0]; this.at = null; }
  // everything drawn in fn belongs to a moving part; or stands where the matrix puts it
  as(part, fn) { const old = this.now; this.now = part; fn(); this.now = old; }
  in(mx, fn) { const old = this.at; this.at = old ? old.clone().multiply(mx) : mx; fn(); this.at = old; }
  v(p, n, look, uv) {
    let [x, y, z] = p, [nx, ny, nz] = n;
    if (this.at) { V.set(x, y, z).applyMatrix4(this.at); x = V.x; y = V.y; z = V.z; N.set(nx, ny, nz).transformDirection(this.at); nx = N.x; ny = N.y; nz = N.z; }
    this.pos.push(x, y, z); this.nrm.push(nx, ny, nz); const c = look.rgb || (look.rgb = rgb(look.c || '#ffffff'));
    this.col.push(c[0], c[1], c[2], 255); this.surf.push(Math.round((look.r ?? 0.6) * 255), Math.round((look.m ?? 0) * 255), look.k || 0, look.s || 0);
    this.part.push(...this.now); this.uv.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
    return this.pos.length / 3 - 1;
  }
  // a triangle, wound the way the normals of its corners look
  tri(a, b, c) {
    const p = this.pos, n = this.nrm, d = (i, j, k) => p[3 * i + k] - p[3 * j + k], u = [d(b, a, 0), d(b, a, 1), d(b, a, 2)], v = [d(c, a, 0), d(c, a, 1), d(c, a, 2)];
    const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (Math.hypot(...g) < 1e-10) return;
    let s = 0; for (const i of [a, b, c]) for (let k = 0; k < 3; k++) s += g[k] * n[3 * i + k];
    if (s < 0) this.idx.push(a, c, b); else this.idx.push(a, b, c);
  }
  // a flat polygon (convex, anticlockwise as seen from n)
  flat(P, look, uv) {
    const a = P[0]; let n = [0, 0, 0];
    for (let i = 1; i + 1 < P.length; i++) { const b = P[i], c = P[i + 1], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      n[0] += u[1] * w[2] - u[2] * w[1]; n[1] += u[2] * w[0] - u[0] * w[2]; n[2] += u[0] * w[1] - u[1] * w[0]; }
    const l = Math.hypot(...n) || 1; n = n.map(x => x / l); const k = P.map((p, i) => this.v(p, n, look, uv && uv[i]));
    for (let i = 1; i + 1 < k.length; i++) this.tri(k[0], k[i], k[i + 1]);
  }
  // a grid of points P[j][i] with smooth normals, seen from the side where (∂i × ∂j) points; ring: the i-s close up
  grid(P, look, { ring = false, flip = false } = {}) {
    const J = P.length, I = P[0].length, K = [];
    for (let j = 0; j < J; j++) { K.push([]); for (let i = 0; i < I; i++) {
      const i0 = ring ? (i + I - 1) % I : Math.max(0, i - 1), i1 = ring ? (i + 1) % I : Math.min(I - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(J - 1, j + 1);
      const a = P[j][i1].map((x, k) => x - P[j][i0][k]); let b = P[j1][i].map((x, k) => x - P[j0][i][k]);
      let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => (flip ? -x : x) / l);
      K[j].push(this.v(P[j][i], n, look)); } }
    for (let j = 0; j + 1 < J; j++) for (let i = 0; i < (ring ? I : I - 1); i++) { const q = (i + 1) % I, a = K[j][i], b = K[j][q], c = K[j + 1][q], d = K[j + 1][i]; this.tri(a, b, c); this.tri(a, c, d); }
  }
  // a box by its middle and full sizes, its edges broken by e
  box(look, [cx, cy, cz], [sx, sy, sz], e = 0, open = '') {
    const h = [sx / 2, sy / 2, sz / 2], C = [cx, cy, cz]; e = Math.min(e, ...h.map(x => x * 0.9));
    const P = (a, b, c) => [C[0] + a, C[1] + b, C[2] + c];
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      if (open.includes((s > 0 ? '+' : '-') + 'xyz'[ax])) continue;
      const u = (ax + 1) % 3, w = (ax + 2) % 3, q = (a, b, d) => { const o = [0, 0, 0]; o[ax] = s * d; o[u] = a; o[w] = b; return P(...o); };
      const F = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => q(a * (h[u] - e), b * (h[w] - e), h[ax])); this.flat(s > 0 ? F : F.reverse(), look);
      if (e) for (const t of [-1, 1]) {   // the broken edges between this face and the next axis' one
        const A = (d, b) => { const o = [0, 0, 0]; o[ax] = s * (h[ax] - (d ? e : 0)); o[u] = t * (h[u] - (d ? 0 : e)); o[w] = b * (h[w] - e); return P(...o); };
        const E = [A(0, -1), A(1, -1), A(1, 1), A(0, 1)]; this.flat(s * t > 0 ? E : E.reverse(), look);
        for (const v of [-1, 1]) { const o = k => { const x = [0, 0, 0]; x[ax] = s * (h[ax] - (k === 0 ? 0 : e)); x[u] = t * (h[u] - (k === 1 ? 0 : e)); x[w] = v * (h[w] - (k === 2 ? 0 : e)); return P(...x); };
          if (ax === 0) { const T = [o(0), o(1), o(2)]; this.flat(s * t * v > 0 ? T : T.reverse(), look); } }
      }
    }
  }
  // a tube through the points, r thick (a number or one per point), smoothed between them when soft
  tube(look, pts, r, seg = 6, { soft = 0, cap = true } = {}) {
    let P = pts.map(p => new THREE.Vector3(...p));
    if (soft && P.length > 2) P = new THREE.CatmullRomCurve3(P, false, 'centripetal').getPoints(soft * (P.length - 1));
    const n = P.length, T = P.map((p, i) => P[Math.min(n - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize());
    let u = Math.abs(T[0].y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); const R = i => (Array.isArray(r) ? r[Math.min(r.length - 1, Math.round(i / (n - 1) * (r.length - 1)))] : r), K = [], rim = [[], []];
    for (let i = 0; i < n; i++) {
      u = u.clone().sub(T[i].clone().multiplyScalar(u.dot(T[i]))).normalize(); const w = T[i].clone().cross(u); K.push([]);
      for (let k = 0; k < seg; k++) { const a = k / seg * 2 * Math.PI, d = u.clone().multiplyScalar(Math.cos(a)).add(w.clone().multiplyScalar(Math.sin(a))); const q = P[i].clone().addScaledVector(d, R(i)).toArray(); if (i === 0) rim[0].push(q); if (i === n - 1) rim[1].push(q); K[i].push(this.v(q, d.toArray(), look)); }
      if (i) for (let k = 0; k < seg; k++) { const q = (k + 1) % seg; this.tri(K[i - 1][k], K[i - 1][q], K[i][q]); this.tri(K[i - 1][k], K[i][q], K[i][k]); }
    }
    if (cap && seg > 3) for (const [i, s] of [[0, -1], [n - 1, 1]]) { const ring = Array.from({ length: seg }, (_, k) => this.v(rim[i ? 1 : 0][k], T[i].clone().multiplyScalar(s).toArray(), look)); for (let k = 1; k + 1 < seg; k++) this.tri(ring[0], ring[k], ring[k + 1]); }
  }
  // turned about the axle (along x) through (y, z): prof [[radius, x, look?]…], from the outside in as seen from +x·dir
  turn(look, prof, y, z, seg = 16, out = 1) {
    for (let i = 0; i + 1 < prof.length; i++) {
      const [r0, x0, l0] = prof[i], [r1, x1] = prof[i + 1], lk = l0 || look, dr = r1 - r0, dx = x1 - x0, l = Math.hypot(dr, dx); if (l < 1e-6) continue;
      const nr = -dx / l, nx = dr / l, s = out, K = [[], []];
      for (let k = 0; k <= seg; k++) { const a = k / seg * 2 * Math.PI, c = Math.cos(a), q = Math.sin(a), n = [s * nx, s * nr * c, s * nr * q]; K[0].push(this.v([x0, y + r0 * c, z + r0 * q], n, lk)); K[1].push(this.v([x1, y + r1 * c, z + r1 * q], n, lk)); }
      for (let k = 0; k < seg; k++) { const [a, b, c, d] = [K[0][k], K[0][k + 1], K[1][k + 1], K[1][k]]; this.tri(a, b, c); this.tri(a, c, d); }
    }
  }
  // an outline in the plane (z, y), pushed from x0 to x1
  slab(look, poly, x0, x1) {
    const sh = poly.map(p => new THREE.Vector2(p[0], p[1])); if (THREE.ShapeUtils.area(sh) < 0) { sh.reverse(); poly = [...poly].reverse(); }
    const T = THREE.ShapeUtils.triangulateShape(sh, []), [a, b] = x0 < x1 ? [x0, x1] : [x1, x0];
    for (const [x, s] of [[a, -1], [b, 1]]) { const k = sh.map(p => this.v([x, p.y, p.x], [s, 0, 0], look)); for (const [i, j, l] of T) this.tri(k[i], k[j], k[l]); }
    for (let i = 0; i < sh.length; i++) { const p = sh[i], q = sh[(i + 1) % sh.length], l = p.distanceTo(q); if (l < 1e-6) continue; const n = [0, -(q.x - p.x) / l, (q.y - p.y) / l];
      const k = [[a, p], [b, p], [b, q], [a, q]].map(([x, o]) => this.v([x, o.y, o.x], n, look)); this.tri(k[0], k[1], k[2]); this.tri(k[0], k[2], k[3]); }
  }
  // a ball or an egg
  ball(look, [cx, cy, cz], [rx, ry, rz], a = 8, b = 6, from = 0, to = 1) {
    const K = [];
    for (let j = 0; j <= b; j++) { const t = (from + (to - from) * j / b) * Math.PI; K.push([]); for (let i = 0; i <= a; i++) { const f = i / a * 2 * Math.PI, n = [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)], m = [n[0] / rx, n[1] / ry, n[2] / rz], l = Math.hypot(...m) || 1; K[j].push(this.v([cx + n[0] * rx, cy + n[1] * ry, cz + n[2] * rz], m.map(x => x / l), look)); }
      if (j) for (let i = 0; i < a; i++) { this.tri(K[j - 1][i], K[j - 1][i + 1], K[j][i + 1]); this.tri(K[j - 1][i], K[j][i + 1], K[j][i]); } }
  }
  get tris() { return this.idx.length / 3; }
}
