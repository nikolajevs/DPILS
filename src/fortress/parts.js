import { ASHLAR } from './textures.js';
import { LMWHITE, lmW } from '../landmarks/core.js';
import { polyA } from '../core/geometry.js';
import { sh } from '../core/util.js';

/* ---- parts of walls that the models of the fortress are put together from ----
   In the frame of a model f = [x, z, ux, uz]: u along (ux, uz), v across it, y over its floor. */
// top of an opening at v: rect, round (elliptic if its rise differs from its half width) or pointed (two arcs)
function fortArchY(h, v) {
  const dv = Math.abs(v - h.vc); if (dv >= h.w || h.sh === 'rect') return h.ys;
  const H = h.ya - h.ys;
  if (h.sh === 'round') return h.ys + H * Math.sqrt(Math.max(0, 1 - (dv / h.w) * (dv / h.w)));
  const R = (h.w * h.w + H * H) / (2 * h.w); return h.ys + Math.sqrt(Math.max(0, R * R - (h.w - R - dv) * (h.w - R - dv)));
}
const fortP = (f, u, v, y) => { const w = lmW(f, u, v); return [w[0], y, w[1]]; };
// a flat wall in the plane u = up (facing out = ±1 along u) from v0 to v1, y0 to y1, with openings cut out
function fortWallPlane(B, f, up, out, v0, v1, y0, y1, holes, S, col) {
  const N = [f[2] * out, 0, f[3] * out], q = (P, Q, R2, T) => B.q(fortP(f, up, P[0], P[1]), fortP(f, up, Q[0], Q[1]), fortP(f, up, R2[0], R2[1]), fortP(f, up, T[0], T[1]), N,
    [P[0] / S, P[1] / S, Q[0] / S, Q[1] / S, R2[0] / S, R2[1] / S, T[0] / S, T[1] / S], col);
  let v = v0;
  for (const h of holes.slice().sort((a, b) => a.vc - b.vc)) {
    const a = h.vc - h.w, b = h.vc + h.w;
    if (a > v) q([v, y0], [a, y0], [a, y1], [v, y1]);
    if (h.yb > y0) { const t = Math.min(h.yb, y1); q([a, y0], [b, y0], [b, t], [a, t]); }
    const n = h.sh === 'rect' ? 1 : 14, lo = Math.max(y0, h.yb);
    if (h.yb < y1) for (let k = 0; k < n; k++) { const va = a + (b - a) * k / n, vb = a + (b - a) * (k + 1) / n, ya = Math.max(lo, fortArchY(h, va)), yb = Math.max(lo, fortArchY(h, vb)); if (ya < y1 || yb < y1) q([va, Math.min(ya, y1)], [vb, Math.min(yb, y1)], [vb, y1], [va, y1]); }
    v = b;
  }
  if (v1 > v) q([v, y0], [v1, y0], [v1, y1], [v, y1]);
}
// an arch ring between two curves, from the plane uf (front, out of the wall by out) back to ub
function fortArchRing(B, f, uf, ub, out, hin, hout, S, col, n = 16) {
  const at = (h, t) => { const v = h.vc - h.w + 2 * h.w * t; return [v, fortArchY(h, v)]; }, N = [f[2] * out, 0, f[3] * out];
  for (let k = 0; k < n; k++) {
    const t0 = k / n, t1 = (k + 1) / n, i0 = at(hin, t0), i1 = at(hin, t1), o0 = at(hout, t0), o1 = at(hout, t1);
    B.q(fortP(f, uf, i0[0], i0[1]), fortP(f, uf, i1[0], i1[1]), fortP(f, uf, o1[0], o1[1]), fortP(f, uf, o0[0], o0[1]), N, [i0[0] / S, i0[1] / S, i1[0] / S, i1[1] / S, o1[0] / S, o1[1] / S, o0[0] / S, o0[1] / S], col);
    // intrados, facing down and in
    const mx = (i0[0] + i1[0]) / 2 - hin.vc, ny = -1, cn = [-mx, ny]; const l = Math.hypot(cn[0], cn[1]) || 1, w0 = lmW(f, 0, 0), wv = lmW(f, 0, 1), ev = [wv[0] - w0[0], wv[1] - w0[1]];
    B.q(fortP(f, uf, i0[0], i0[1]), fortP(f, ub, i0[0], i0[1]), fortP(f, ub, i1[0], i1[1]), fortP(f, uf, i1[0], i1[1]), [ev[0] * cn[0] / l, cn[1] / l, ev[1] * cn[0] / l], [0, i0[1] / S, (ub - uf) / S, i0[1] / S, (ub - uf) / S, i1[1] / S, 0, i1[1] / S], sh(col, 0.85));
    const ox = (o0[0] + o1[0]) / 2 - hout.vc, on = [ox, 1], ol = Math.hypot(on[0], on[1]);
    B.q(fortP(f, uf, o0[0], o0[1]), fortP(f, uf, o1[0], o1[1]), fortP(f, ub, o1[0], o1[1]), fortP(f, ub, o0[0], o0[1]), [ev[0] * on[0] / ol, on[1] / ol, ev[1] * on[0] / ol], [0, o0[1] / S, (ub - uf) / S, o0[1] / S, (ub - uf) / S, o1[1] / S, 0, o1[1] / S], sh(col, 0.95));
  }
}
// box in the gate frame with a texture on its faces
function fortTBox(B, f, u0, u1, v0, v1, y0, y1, S, col, faces = 'nsewt') {
  const P = (u, v, y) => fortP(f, u, v, y), ex = f[2], ez = f[3], uv = (a, b, c, d) => [a / S, b / S, c / S, b / S, c / S, d / S, a / S, d / S];
  if (faces.includes('w')) B.q(P(u0, v0, y0), P(u0, v1, y0), P(u0, v1, y1), P(u0, v0, y1), [-ex, 0, -ez], uv(v0, y0, v1, y1), col);
  if (faces.includes('e')) B.q(P(u1, v0, y0), P(u1, v1, y0), P(u1, v1, y1), P(u1, v0, y1), [ex, 0, ez], uv(v0, y0, v1, y1), col);
  if (faces.includes('n')) B.q(P(u0, v0, y0), P(u1, v0, y0), P(u1, v0, y1), P(u0, v0, y1), [ez, 0, -ex], uv(u0, y0, u1, y1), sh(col, 0.92));
  if (faces.includes('s')) B.q(P(u0, v1, y0), P(u1, v1, y0), P(u1, v1, y1), P(u0, v1, y1), [-ez, 0, ex], uv(u0, y0, u1, y1), sh(col, 0.92));
  if (faces.includes('t')) B.q(P(u0, v0, y1), P(u1, v0, y1), P(u1, v1, y1), P(u0, v1, y1), [0, 1, 0], uv(u0, v0, u1, v1), sh(col, 1.05));
  if (faces.includes('b')) B.q(P(u0, v0, y0), P(u1, v0, y0), P(u1, v1, y0), P(u0, v1, y0), [0, -1, 0], uv(u0, v0, u1, v1), sh(col, 0.7));
}
// a flat sprite or tile on the plane u = up facing out; left/right as seen by the viewer
function fortTile(B, f, up, out, vA, vB, y0, y1, t, lit = 0, col = LMWHITE) {
  const vl = out < 0 ? Math.min(vA, vB) : Math.max(vA, vB), vr = out < 0 ? Math.max(vA, vB) : Math.min(vA, vB), N = [f[2] * out, 0, f[3] * out];
  B.q(fortP(f, up, vl, y0), fortP(f, up, vr, y0), fortP(f, up, vr, y1), fortP(f, up, vl, y1), N, [t.u0, t.v0, t.u1, t.v0, t.u1, t.v1, t.u0, t.v1], col, lit);
}
// a flat convex polygon of any number of corners in a plain builder (polyA takes three or four), facing N
const fortFan = (B, P, col, N) => { for (let i = 1; i + 1 < P.length; i += 2) polyA(B, i + 2 < P.length ? [P[0], P[i], P[i + 1], P[i + 2]] : [P[0], P[i], P[i + 1]], col, ...N); };

/* ---- dressed stone: every stone a block of the granite photograph of its own (ASHLAR), without the joints of the picture ---- */
const frac = q => q - Math.floor(q);
const stoneUV = (w, h, seed) => { const r = ASHLAR[Math.floor(frac(seed * 0.6180339) * ASHLAR.length)], W = r[2] - r[0], H = r[3] - r[1], k = Math.max(1, w / 2 / W, h / 2 / H), du = w / 2 / k, dv = h / 2 / k, u = r[0] + (W - du) * frac(seed * 0.37), v = r[1] + (H - dv) * frac(seed * 0.71); return [u, v, u + du, v, u + du, v + dv, u, v + dv]; };
// one stone; faces as fortTBox
function fortStone(B, f, u0, u1, v0, v1, y0, y1, col, faces = 'nsewt', seed = u0 * 3.1 + v0 * 7.3 + y0 * 5.7) {
  const P = (u, v, y) => fortP(f, u, v, y), ex = f[2], ez = f[3], du = Math.abs(u1 - u0), dv = Math.abs(v1 - v0), dy = y1 - y0; seed = Math.abs(seed);
  if (faces.includes('w')) B.q(P(u0, v0, y0), P(u0, v1, y0), P(u0, v1, y1), P(u0, v0, y1), [-ex, 0, -ez], stoneUV(dv, dy, seed), col);
  if (faces.includes('e')) B.q(P(u1, v0, y0), P(u1, v1, y0), P(u1, v1, y1), P(u1, v0, y1), [ex, 0, ez], stoneUV(dv, dy, seed), col);
  if (faces.includes('n')) B.q(P(u0, v0, y0), P(u1, v0, y0), P(u1, v0, y1), P(u0, v0, y1), [ez, 0, -ex], stoneUV(du, dy, seed + 1), sh(col, 0.94));
  if (faces.includes('s')) B.q(P(u0, v1, y0), P(u1, v1, y0), P(u1, v1, y1), P(u0, v1, y1), [-ez, 0, ex], stoneUV(du, dy, seed + 2), sh(col, 0.94));
  if (faces.includes('t')) B.q(P(u0, v0, y1), P(u1, v0, y1), P(u1, v1, y1), P(u0, v1, y1), [0, 1, 0], stoneUV(du, dv, seed + 3), col);
  if (faces.includes('b')) B.q(P(u0, v0, y0), P(u1, v0, y0), P(u1, v1, y0), P(u0, v1, y0), [0, -1, 0], stoneUV(du, dv, seed + 4), sh(col, 0.7));
}
// a course of stones about L long on the wall u = up (out = ±1: the way it faces), standing d proud of it
function fortCourse(B, f, up, out, v0, v1, y0, y1, d, L, col, faces = 'nstb') {
  const n = Math.max(1, Math.round((v1 - v0) / L)), a = Math.min(up, up + out * d), b = Math.max(up, up + out * d); faces += out < 0 ? 'w' : 'e';
  for (let k = 0; k < n; k++) { const p = v0 + (v1 - v0) * k / n, q = v0 + (v1 - v0) * (k + 1) / n, s = Math.abs(p * 7.3 + y0 * 5.7 + up); fortStone(B, f, a, b, p + 0.004, q - 0.004, y0, y1, sh(col, 0.93 + 0.14 * frac(s * 3.7)), faces, s); }
}
// a moulding along the wall: prof: [proud of the wall, y] from below, in stones about L long, its ends closed
function fortMould(B, f, up, out, v0, v1, prof, col, L = 1.2) {
  const n = Math.max(1, Math.round((v1 - v0) / L)), P = (d, v, y) => fortP(f, up + out * d, v, y);
  for (let k = 0; k < n; k++) { const a = v0 + (v1 - v0) * k / n + 0.004, b = v0 + (v1 - v0) * (k + 1) / n - 0.004, s = Math.abs(a * 7.3 + prof[0][1] * 5.7 + up), c = sh(col, 0.93 + 0.14 * frac(s * 3.7));
    for (let i = 0; i + 1 < prof.length; i++) { const [d0, y0] = prof[i], [d1, y1] = prof[i + 1], l = Math.hypot(d1 - d0, y1 - y0); if (l < 1e-4) continue; const no = (y1 - y0) / l, ny = -(d1 - d0) / l;
      B.q(P(d0, a, y0), P(d0, b, y0), P(d1, b, y1), P(d1, a, y1), [f[2] * out * no, ny, f[3] * out * no], stoneUV(b - a, l, s + i), sh(c, ny < -0.3 ? 0.8 : 1)); } }
  for (const [v, s] of [[v0, -1], [v1, 1]]) for (let i = 0; i + 1 < prof.length; i++) { const [d0, y0] = prof[i], [d1, y1] = prof[i + 1]; if (y1 - y0 < 1e-4) continue; B.q(P(0, v, y0), P(d0, v, y0), P(d1, v, y1), P(0, v, y1), [-f[3] * s, 0, f[2] * s], [0.2, 0.2, 0.2 + d0 / 2, 0.2, 0.2 + d1 / 2, 0.2 + (y1 - y0) / 2, 0.2, 0.2 + (y1 - y0) / 2], sh(col, 0.94)); }
}
// the curve of an arch h (as fortArchY) by its length: at(t), t = 0 … 1: [v, y, the normal out of it nv, ny]; len
function fortCurve(h) {
  const H = h.ya - h.ys, C = [], M = 48;
  if (h.sh === 'round') for (let i = 0; i <= M; i++) { const a = Math.PI * i / M, nv = -Math.cos(a) / h.w, ny = Math.sin(a) / H, l = Math.hypot(nv, ny); C.push([h.vc - h.w * Math.cos(a), h.ys + H * Math.sin(a), nv / l, ny / l]); }
  else { const R = (h.w * h.w + H * H) / (2 * h.w), c = R - h.w, a1 = Math.acos(c / R); for (let i = 0; i <= M; i++) { const s = i <= M / 2 ? -1 : 1, a = a1 * (i <= M / 2 ? 2 * i / M : 2 - 2 * i / M); C.push([h.vc + s * (R * Math.cos(a) - c), h.ys + R * Math.sin(a), s * Math.cos(a), Math.sin(a)]); } }
  const S = [0]; for (let i = 1; i <= M; i++) S.push(S[i - 1] + Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1])); const len = S[M];
  return { len, at: t => { const s = Math.max(0, Math.min(1, t)) * len; let i = 1; while (i < M && S[i] < s) i++; const q = (s - S[i - 1]) / (S[i] - S[i - 1] || 1), a = C[i - 1], b = C[i], nv = a[2] + (b[2] - a[2]) * q, ny = a[3] + (b[3] - a[3]) * q, l = Math.hypot(nv, ny) || 1; return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, nv / l, ny / l]; } };
}
/* The wedges of an arch round the curve h on the wall u = up: n of them, deep[k % 2] long and proud[k % 2] of the wall, their
   undersides reaching back behind it. uv(w, h, seed): the picture on a face of that size. */
function fortVoussoirs(B, f, up, out, h, n, deep, proud, back, col, uv = stoneUV, gap = 0.006) {
  const C = fortCurve(h), P = (d, v, y) => fortP(f, up + out * d, v, y), N = [f[2] * out, 0, f[3] * out], W = (nv, ny) => [-f[3] * nv, ny, f[2] * nv], e = gap / C.len;
  for (let k = 0; k < n; k++) {
    const a = C.at(k / n + e), b = C.at((k + 1) / n - e), D = deep[k % deep.length], p = proud[k % proud.length], s = k * 5.3 + h.vc + 40, c = sh(col, 0.92 + 0.16 * frac(s * 0.618)), A = [a[0] + a[2] * D, a[1] + a[3] * D], Q = [b[0] + b[2] * D, b[1] + b[3] * D], w = Math.hypot(b[0] - a[0], b[1] - a[1]), wo = Math.hypot(Q[0] - A[0], Q[1] - A[1]), t = uv(wo, D, s), m = (1 - w / wo) / 2 * (t[2] - t[0]);
    B.q(P(p, a[0], a[1]), P(p, b[0], b[1]), P(p, Q[0], Q[1]), P(p, A[0], A[1]), N, [t[0] + m, t[1], t[2] - m, t[3], t[4], t[5], t[6], t[7]], c);
    const mv = (a[2] + b[2]) / 2, my = (a[3] + b[3]) / 2, u1 = uv(w, p + back, s + 1), u2 = uv(D, p, s + 2), u3 = uv(wo, p, s + 3);
    B.q(P(-back, a[0], a[1]), P(-back, b[0], b[1]), P(p, b[0], b[1]), P(p, a[0], a[1]), W(-mv, -my), u1, sh(c, 0.82));
    if (p <= 0) continue; B.q(P(0, A[0], A[1]), P(0, Q[0], Q[1]), P(p, Q[0], Q[1]), P(p, A[0], A[1]), W(mv, my), u3, c);
    B.q(P(0, a[0], a[1]), P(0, A[0], A[1]), P(p, A[0], A[1]), P(p, a[0], a[1]), W(-a[3], a[2]), u2, sh(c, 0.9)); B.q(P(0, b[0], b[1]), P(0, Q[0], Q[1]), P(p, Q[0], Q[1]), P(p, b[0], b[1]), W(b[3], -b[2]), u2, sh(c, 0.9));
  }
}
// the sides of an opening h in the wall u = up, going back into it, and what closes it there (fill(plane))
function fortReveal(B, f, up, out, h, back, S, col, fill = null) {
  const P = (d, v, y) => fortP(f, up - out * d, v, y), W = (nv, ny) => [-f[3] * nv, ny, f[2] * nv];
  for (const s of [-1, 1]) B.q(P(0, h.vc + s * h.w, h.yb), P(back, h.vc + s * h.w, h.yb), P(back, h.vc + s * h.w, h.ys), P(0, h.vc + s * h.w, h.ys), W(-s, 0), [0, h.yb / S, back / S, h.yb / S, back / S, h.ys / S, 0, h.ys / S], sh(col, 0.85));
  B.q(P(0, h.vc - h.w, h.yb), P(0, h.vc + h.w, h.yb), P(back, h.vc + h.w, h.yb), P(back, h.vc - h.w, h.yb), [0, 1, 0], [0, 0, 2 * h.w / S, 0, 2 * h.w / S, back / S, 0, back / S], col);
  if (h.sh === 'rect') B.q(P(0, h.vc - h.w, h.ys), P(0, h.vc + h.w, h.ys), P(back, h.vc + h.w, h.ys), P(back, h.vc - h.w, h.ys), [0, -1, 0], [0, 0, 2 * h.w / S, 0, 2 * h.w / S, back / S, 0, back / S], sh(col, 0.7));
  else { const C = fortCurve(h), n = 10; for (let k = 0; k < n; k++) { const a = C.at(k / n), b = C.at((k + 1) / n); B.q(P(0, a[0], a[1]), P(0, b[0], b[1]), P(back, b[0], b[1]), P(back, a[0], a[1]), W(-(a[2] + b[2]) / 2, -(a[3] + b[3]) / 2), [k * C.len / n / S, 0, (k + 1) * C.len / n / S, 0, (k + 1) * C.len / n / S, back / S, k * C.len / n / S, back / S], sh(col, 0.78)); } }
  if (fill) fill(up - out * back);
}

export { fortArchRing, fortArchY, fortCourse, fortCurve, fortFan, fortMould, fortP, fortReveal, fortStone, fortTBox, fortTile, fortVoussoirs, fortWallPlane, stoneUV };
