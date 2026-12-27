import { lmW } from '../landmarks/frame.mjs';
import { F, holds } from './plan.mjs';
import { DIR } from './things.mjs';

/* ---------- the pen the rooms of Vienības nams are drawn with ----------
   And those of the church of St Peter (src/petera/), in its own frame. Everything is drawn in the frame of the house, [u, v, y], y absolute, into the vertices of surface.js. The light of each
   vertex is worked out here once, from the windows and the lamps of its room (Light): no lamp of a room is a light of the
   scene. */
const TAU = 2 * Math.PI, byte = x => Math.max(0, Math.min(255, Math.round(255 * Math.sqrt(Math.max(0, x) / 4))));

/* The light of a room: wins [{ p, n, area }] with n into the room, lamps [{ p: [u, v, y], i: how strong }], warm 0 … 1 */
class Light {
  constructor(room, wins, lamps, warm) {
    this.wins = wins; this.lamps = lamps; this.warm = Math.round(255 * warm); this.many = room.parts.length > 1 ? room.parts : null;
    const area = room.parts.reduce((s, a) => s + (a.u1 - a.u0) * (a.v1 - a.v0), 0), h = room.y1 - room.y0;
    this.day = Math.min(0.5, 0.75 * wins.reduce((s, w) => s + w.area, 0) / (area + 8)) + 0.012; this.amb = 0.42 * lamps.reduce((s, l) => s + l.i, 0) / (area + 0.8 * h * Math.sqrt(area) + 6);
  }
  seen(p, u, v) { if (!this.many) return 1; let n = 0; for (const t of [0.25, 0.5, 0.75]) { const a = p[0] + (u - p[0]) * t, b = p[1] + (v - p[1]) * t; if (this.many.some(r => holds(r, a, b) || a >= r.u0 && a <= r.u1 && b >= r.v0 && b <= r.v1 && r.box)) n++; } return n / 3 > 0.9 ? 1 : 0; }
  // [the daylight, the light of the lamps] on a surface at (u, v, y) that faces n
  at(u, v, y, [a, b, c]) {
    let day = this.day * (1 + 0.15 * c), lamp = this.amb * (1 - 0.25 * c);
    for (const w of this.wins) {
      const x = w.p[0] - u, z = w.p[1] - v, h = w.p[2] - y, d2 = x * x + z * z + h * h, d = Math.sqrt(d2) + 1e-3, out = -(x * w.n[0] + z * w.n[1]) / d; if (out <= 0) continue;
      const on = 0.2 + 0.8 * (x * a + z * b + h * c) / d; if (on > 0 && this.seen(w.p, u, v)) day += 1.5 * w.area * out * on / (Math.PI * d2 + w.area);
    }
    for (const l of this.lamps) { const x = l.p[0] - u, z = l.p[1] - v, h = l.p[2] - y, d2 = x * x + z * z + h * h; if (d2 > 400) continue; const on = 0.12 + 0.88 * (x * a + z * b + h * c) / (Math.sqrt(d2) + 1e-3); if (on > 0 && this.seen(l.p, u, v)) lamp += l.i * on / (d2 + 0.7); }
    return [day, lamp];
  }
}
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

class Pen {
  constructor(B, frame = F) { this.B = B; this.F = frame; this.light = null; this.cube = null; this.ao = null; this.o = null; }
  // the light of the room from now on, for each vertex; ao(u, v, y): how much the corners take
  room(light, ao = null) { this.light = light; this.cube = null; this.ao = ao; this.o = null; this.B.A[2] = light.warm; }
  // the light of a small thing at (u, v, y): worked out once, from six sides
  small(u, v, y, seed = 0) { this.cube = AXES.map(n => this.light.at(u, v, y, n)); this.B.A[3] = seed; }
  seed(s) { this.B.A[3] = Math.floor(s) & 255; }
  // a thing at (u, v) on the floor y, its front r quarter turns from +u: [a, b, h] are then ahead of it, to its side (towards +v when r = 0) and up
  place(u, v, y, r = 0, seed = null) { const [c, s] = DIR[r & 3]; this.o = { u, v, y, c, s }; if (seed != null) this.B.A[3] = Math.floor(seed) & 255; }
  free() { this.o = null; this.cube = null; }
  vert(p, n, k, s, t) {
    const o = this.o, [u, v, y] = o ? [o.u + p[0] * o.c - p[1] * o.s, o.v + p[0] * o.s + p[1] * o.c, o.y + p[2]] : p, m = o ? [n[0] * o.c - n[1] * o.s, n[0] * o.s + n[1] * o.c, n[2]] : n;
    let day, lamp;
    if (this.cube) { const c = this.cube, x = m[0] * m[0], z = m[1] * m[1], h = m[2] * m[2], X = c[m[0] > 0 ? 0 : 1], Z = c[m[1] > 0 ? 2 : 3], H = c[m[2] > 0 ? 4 : 5], foot = o ? 0.55 + 0.45 * Math.min(1, p[2] / 0.45) : 1, a = m[2] > 0.7 ? 1 : foot; day = (x * X[0] + z * Z[0] + h * H[0]) * a; lamp = (x * X[1] + z * Z[1] + h * H[1]) * a; }
    else { [day, lamp] = this.light.at(u, v, y, m); if (this.ao) { const a = this.ao(u, v, y); day *= a; lamp *= 0.35 + 0.65 * a; } }
    const A = this.B.A, F = this.F, [x, z] = lmW(F, u, v); A[0] = byte(day); A[1] = byte(lamp);
    return this.B.vert(x, y, z, m[0] * F[2] - m[1] * F[3], m[2], m[0] * F[3] + m[1] * F[2], k.c, s, t, k.i, k.m, 0);
  }
  /* a flat face of points [u, v, y] turned to n (one, or one for each point), T: [s, t] of each in its picture (metres) */
  face(P, n, T, k) {
    const own = Array.isArray(n[0]), n0 = own ? n[0] : n, i = P.map((p, j) => this.vert(p, own ? n[j] : n, k, T[j][0], T[j][1])), [a, b, c] = P, x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    // (u, v, y) is a left-handed frame when v is taken for z: the winding turns with it
    const up = (x[1] * y[2] - x[2] * y[1]) * n0[0] + (x[2] * y[0] - x[0] * y[2]) * n0[1] + (x[0] * y[1] - x[1] * y[0]) * n0[2] < 0;
    for (let j = 1; j + 1 < i.length; j++) if (up) this.B.tri(i[0], i[j], i[j + 1]); else this.B.tri(i[0], i[j + 1], i[j]);
  }
  // a box; the picture of its faces runs along its longer side; no: faces left out (of 'u-', 'u+', 'v-', 'v+', 'y-', 'y+')
  box(a0, a1, b0, b1, y0, y1, k, no = '') {
    const a = a1 - a0, b = b1 - b0, h = y1 - y0, side = (P, n, w, q) => { const T = w >= h ? [[q, 0], [q + w, 0], [q + w, h], [q, h]] : [[0, q], [0, q + w], [h, q + w], [h, q]]; this.face(P, n, T, k); };
    if (!no.includes('u-')) side([[a0, b0, y0], [a0, b1, y0], [a0, b1, y1], [a0, b0, y1]], [-1, 0, 0], b, b0); if (!no.includes('u+')) side([[a1, b0, y0], [a1, b1, y0], [a1, b1, y1], [a1, b0, y1]], [1, 0, 0], b, b0);
    if (!no.includes('v-')) side([[a0, b0, y0], [a1, b0, y0], [a1, b0, y1], [a0, b0, y1]], [0, -1, 0], a, a0); if (!no.includes('v+')) side([[a0, b1, y0], [a1, b1, y0], [a1, b1, y1], [a0, b1, y1]], [0, 1, 0], a, a0);
    const T = a >= b ? [[a0, b0], [a1, b0], [a1, b1], [a0, b1]] : [[b0, a0], [b0, a1], [b1, a1], [b1, a0]];
    if (!no.includes('y+')) this.face([[a0, b0, y1], [a1, b0, y1], [a1, b1, y1], [a0, b1, y1]], [0, 0, 1], T, k); if (!no.includes('y-')) this.face([[a0, b0, y0], [a1, b0, y0], [a1, b1, y0], [a0, b1, y0]], [0, 0, -1], T, k);
  }
  /* the prism over a ring of points [a, b], from y0 to y1: its sides, its top, its underside (ring: convex, or seen from one of
     its points) */
  prism(ring, y0, y1, k, { top = k, under = null, smooth = false } = {}) {
    const n = ring.length, area = ring.reduce((s, p, i) => { const q = ring[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), g = Math.sign(area), N = ring.map((p, i) => { const q = ring[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / L * g, -(q[0] - p[0]) / L * g, 0]; }); let s = 0;
    for (let i = 0; i < n; i++) { const p = ring[i], q = ring[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]); let m = N[i]; if (smooth) { const a = N[(i + n - 1) % n], b = N[(i + 1) % n], A = [m[0] + a[0], m[1] + a[1]], C = [m[0] + b[0], m[1] + b[1]], x = Math.hypot(...A), z = Math.hypot(...C); m = [[A[0] / x, A[1] / x, 0], [C[0] / z, C[1] / z, 0], [C[0] / z, C[1] / z, 0], [A[0] / x, A[1] / x, 0]]; } this.face([[...p, y0], [...q, y0], [...q, y1], [...p, y1]], m, [[s, 0], [s + L, 0], [s + L, y1 - y0], [s, y1 - y0]], k); s += L; }
    if (top) this.face(ring.map(p => [...p, y1]), [0, 0, 1], ring, top); if (under) this.face(ring.map(p => [...p, y0]), [0, 0, -1], ring, under);
  }
  // a body turned round the upright at (a, b): prof [[r, h], …] from its foot up, h over y0
  turn(a, b, y0, prof, n, k) {
    for (let j = 0; j + 1 < prof.length; j++) {
      const [r0, h0] = prof[j], [r1, h1] = prof[j + 1], l = Math.hypot(r1 - r0, h1 - h0) || 1, out = (h1 - h0) / l, up = -(r1 - r0) / l, m = Math.max(r0, r1);
      for (let i = 0; i < n; i++) { const p = i * TAU / n, q = (i + 1) * TAU / n, [c0, s0, c1, s1] = [Math.cos(p), Math.sin(p), Math.cos(q), Math.sin(q)], P = [[a + r0 * c0, b + r0 * s0, y0 + h0], [a + r0 * c1, b + r0 * s1, y0 + h0], [a + r1 * c1, b + r1 * s1, y0 + h1], [a + r1 * c0, b + r1 * s0, y0 + h1]], N0 = [out * c0, out * s0, up], N1 = [out * c1, out * s1, up], T = [[p * m, h0], [q * m, h0], [q * m, h1], [p * m, h1]];
        const use = r0 < 1e-4 ? [1, 2, 3] : r1 < 1e-4 ? [0, 1, 2] : [0, 1, 2, 3], N = [N0, N1, N1, N0]; this.face(use.map(x => P[x]), use.map(x => N[x]), use.map(x => T[x]), k); }
    }
  }
  // a thin bar between two points
  bar(A, B, w, k, sides = 4) {
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(...d); if (L < 1e-4) return; for (let i = 0; i < 3; i++) d[i] /= L;
    const up = Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], s = x(d, up), l = Math.hypot(...s), p = s.map(t => t / l), q = x(p, d), r = w / 2 / Math.cos(Math.PI / sides), dir = t => p.map((m, i) => m * Math.cos(t) + q[i] * Math.sin(t)), off = (P, n) => P.map((m, i) => m + n[i] * r);
    for (let i = 0; i < sides; i++) { const a = (i - 0.5) * TAU / sides, b = (i + 0.5) * TAU / sides, m = dir((a + b) / 2), M = dir(a), N = dir(b); this.face([off(A, M), off(A, N), off(B, N), off(B, M)], sides > 4 ? [M, N, N, M] : m, [[0, 0], [w, 0], [w, L], [0, L]], k); }
  }
}

export { Light, Pen, TAU };
