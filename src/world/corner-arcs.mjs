/* The rounded corner between two edges that are lines of points themselves: the kerbs of two streets, of which either may
   bend (src/world/road-curves.mjs), a kerb and the edge of a driveway, the edges of two lanes of a yard. The corner used
   to be found from the last metre of each kerb as if both were straight, so a street that had been given a curve lost the
   round corners of its junctions: 446 blocks of the city kept a square one.
   A path is one edge walked away from the corner: its points and, at each, the metres from where the edge ended (below 0
   where it is run on past its end, to meet the other edge over a gap). No three.js: the tools import it. */

// the path from the end e (0 the first point, 1 the last) of the run r (x, z pairs): run on by ext metres, then max metres of it
export function pathOf(r, e, ext, max) {
  const n = r.length >> 1, at = k => 2 * (e ? n - 1 - k : k), p = [], s = [];
  let k = 1; const x0 = r[at(0)], z0 = r[at(0) + 1]; while (k < n - 1 && Math.hypot(r[at(k)] - x0, r[at(k) + 1] - z0) < 0.6) k++;
  const dx = r[at(k)] - x0, dz = r[at(k) + 1] - z0, l = Math.hypot(dx, dz) || 1;
  p.push(x0 - dx / l * ext, z0 - dz / l * ext); s.push(-ext);
  let acc = 0; p.push(x0, z0); s.push(0);
  for (let i = 1; i < n && acc < max; i++) {
    const x = r[at(i)], z = r[at(i) + 1], m = p.length, d = Math.hypot(x - p[m - 2], z - p[m - 1]); if (d < 0.05 && i < n - 1) continue;
    // where one run is carried on by the next, their ends may lie a hand's width past each other
    if (d < 0.5 && ((x - p[m - 2]) * (p[m - 2] - p[m - 4]) + (z - p[m - 1]) * (p[m - 1] - p[m - 3])) < 0.5 * d * Math.hypot(p[m - 2] - p[m - 4], p[m - 1] - p[m - 3])) continue;
    acc += d; p.push(x, z); s.push(acc); }
  return { p, s };
}
// the point at s of a path and the way the path goes there, turning evenly from point to point; into o as [x, z, dx, dz]
function at(P, s, o) {
  const S = P.s, p = P.p, n = S.length; let i = 0; while (i < n - 2 && S[i + 1] < s) i++;
  const dir = j => { const x = p[2 * j + 2] - p[2 * j], z = p[2 * j + 3] - p[2 * j + 1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  const u = dir(i), t = Math.max(0, Math.min(1, (s - S[i]) / ((S[i + 1] - S[i]) || 1)));
  o[0] = p[2 * i] + (p[2 * i + 2] - p[2 * i]) * t; o[1] = p[2 * i + 1] + (p[2 * i + 3] - p[2 * i + 1]) * t;
  // the first point of a path is where it was run on from its end: straight
  const v = t < 0.5 ? (i > 1 ? dir(i - 1) : u) : i < n - 2 ? dir(i + 1) : u, w = Math.abs(t - 0.5);
  const dx = u[0] * (1 - w) + v[0] * w, dz = u[1] * (1 - w) + v[1] * w, l = Math.hypot(dx, dz) || 1; o[2] = dx / l; o[3] = dz / l; return o;
}
// the nearest point of a path to (x, z): [distance, below 0 on the other side of it than side, its s]
function near(P, x, z, side, o) {
  const p = P.p, S = P.s; let bd = Infinity;
  for (let i = 0; i < S.length - 1; i++) {
    const ax = p[2 * i], az = p[2 * i + 1], dx = p[2 * i + 2] - ax, dz = p[2 * i + 3] - az, q = dx * dx + dz * dz || 1e-12;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / q)), ex = x - ax - dx * t, ez = z - az - dz * t, d = Math.hypot(ex, ez);
    if (d < bd - 1e-9) { bd = d; o[0] = (dx * ez - dz * ex) * side < 0 ? -d : d; o[1] = S[i] + (S[i + 1] - S[i]) * t; } }
  return o;
}
/* where the two paths cross first: [x, z, s on A, s on B]; the middle of the gap where they do not */
export function crossing(A, B) {
  const a = A.p, b = B.p; let best = null, bs = Infinity;
  for (let i = 0; i < A.s.length - 1; i++) for (let j = 0; j < B.s.length - 1; j++) {
    const ax = a[2 * i], az = a[2 * i + 1], dx = a[2 * i + 2] - ax, dz = a[2 * i + 3] - az, ex = b[2 * j + 2] - b[2 * j], ez = b[2 * j + 3] - b[2 * j + 1], den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const qx = b[2 * j] - ax, qz = b[2 * j + 1] - az, t = (qx * ez - qz * ex) / den, u = (qx * dz - qz * dx) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) continue;
    const sa = A.s[i] + (A.s[i + 1] - A.s[i]) * t, sb = B.s[j] + (B.s[j + 1] - B.s[j]) * u; if (sa + sb < bs) { bs = sa + sb; best = [ax + dx * t, az + dz * t, sa, sb]; } }
  return best;
}
/* The arc of radius r that touches the paths A and B, its centre on the side of A given by side (+1: to the right of the
   way A goes, as x grows to the right and z down; the other side of B): the centre is the point r from both. A walks out
   until the point r to its side is as far from B. maxA, maxB: how far along each the arc may start. tol: how far either
   edge may reach into the circle (an edge that turns towards it). Null where there is none. */
export function arcBetween(A, B, side, r, maxA, maxB, tol = 0.07) {
  const o = [0, 0, 0, 0], q = [0, 0], X = crossing(A, B); if (!X) return null;
  const gap = s => { at(A, s, o); near(B, o[0] - o[3] * side * r, o[1] + o[2] * side * r, -side, q); return q[0] - r; };
  let s0 = X[2], g0 = gap(s0); if (g0 >= 0) return null;
  let s1 = s0, hit = false;
  while (s1 < maxA) { s1 = Math.min(maxA, s1 + 0.3); if (gap(s1) >= 0) { hit = true; break; } s0 = s1; }
  if (!hit) return null;
  for (let k = 0; k < 24; k++) { const m = (s0 + s1) / 2; if (gap(m) >= 0) s1 = m; else s0 = m; }
  if (Math.abs(gap(s1)) > 0.02) return null;   // it jumped: the nearest point went over to another part of B
  const sa = s1, sb = q[1], ox = o[0] - o[3] * side * r, oz = o[1] + o[2] * side * r; if (sb > maxB || sb < X[3]) return null;
  // neither edge comes into the circle
  for (const [P, s, sx] of [[A, sa, X[2]], [B, sb, X[3]]]) for (let i = 0; i < P.s.length; i++) if (P.s[i] > sx + 0.05 && P.s[i] < s + 2 * r && Math.hypot(P.p[2 * i] - ox, P.p[2 * i + 1] - oz) < r - tol) return null;
  const ta = at(A, sa, [0, 0, 0, 0]), tb = at(B, sb, [0, 0, 0, 0]);
  let a0 = Math.atan2(ta[1] - oz, ta[0] - ox), da = Math.atan2(tb[1] - oz, tb[0] - ox) - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  if (da * side > 0) return null;   // the arc runs round the outside of the corner
  let bx = ox - X[0], bz = oz - X[1]; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
  return { ox, oz, r, sa, sb, cx: X[0], cz: X[1], ca: X[2], cb: X[3], tax: ta[0], taz: ta[1], tbx: tb[0], tbz: tb[1], a0, da, bx, bz, sn: Math.min(1, r / bl), A, B, side };
}
// the arc as points at the radius rad, a step of at most turn from one to the next
export function arcPoints(F, rad, turn = Math.PI / 32) {
  const n = Math.max(4, Math.ceil(Math.abs(F.da) / turn)), o = [];
  for (let k = 0; k <= n; k++) { const a = F.a0 + F.da * k / n; o.push(F.ox + Math.cos(a) * rad, F.oz + Math.sin(a) * rad); }
  return o;
}
/* The ground between the corner and the arc, as a fan: its first point, then those of the edge of A from the corner to the
   arc, the arc and the edge of B back. The edges are moved lap metres out over the roads, the arc is as given. */
export function cornerFan(F, lapA, lapB, arc) {
  const o = [], lap = Math.max(lapA, lapB) / Math.max(0.25, F.sn), q = [0, 0, 0, 0], fan = [F.cx - F.bx * lap, F.cz - F.bz * lap];
  const edge = (P, s0, s1, side, lap) => { const S = [s0]; for (const s of P.s) if (s > s0 + 0.05 && s < s1 - 0.05) S.push(s); S.push(s1); const e = [];
    for (const s of S) { at(P, s, q); e.push([q[0] + q[3] * side * lap, q[1] - q[2] * side * lap]); } return e; };
  for (const [x, z] of edge(F.A, F.ca, F.sa, F.side, lapA).slice(1)) o.push(x, z);
  for (const v of arc) o.push(v);
  for (const [x, z] of edge(F.B, F.cb, F.sb, -F.side, lapB).slice(1).reverse()) o.push(x, z);
  return [...fan, ...o];
}
