import { hb, obb } from '../core/util.js';
import { flatRoof, roofFace } from '../buildings/walls.js';
import { KIND, SHUT } from './town-material.js';

/* ---------- the roof of a private house (src/landmarks/valkas-data.mjs) ----------
   The houses of Valkas iela are described like those of Rīgas iela and drawn by the same walls (town.js), but they stand each on
   its own plot: a gable, a hip, a half-hip or a mansard with wide eaves over the main part of the outline, turned with its
   gable or its slope to the street, and lean-to roofs over what sticks out of it.

   roof     { k: gable, hip, half, gam (a mansard: two pitches), flat; front: 1 the gable looks at the first side of the
              description, 0 the slope does; m, c the material and the colour; top the ridge; at, m2, c2: left of at (metres
              from the left end of the first side) another covering; strip: [from, to, m, c] a strip of another
              covering across the roof }
   gab      { c, k the colour and the kind of the gables, w: [from the middle of the gable to the right, bottom, top, width,
              colour] their windows, belt: the colour of a small roof along their foot } */
const MAT = { slate: 1, seam: 2, tile: 3, felt: 5 }, OUT = 0.42, END = 0.32, BREAK = [1.05, 1.75], LEAN = 0.3;   // the eaves, the overhang of a gable, the break of a mansard: in from the wall and up, the fall of a lean-to

/* Draws the roof into b (heights over the level of the house). Returns its shape for the walk (src/buildings/roofs.js) and for what
   stands on it: hAt(x, z) the height of the slopes, ends: the outlines of the gables, eaves: their lines */
function cotRoof(b, T, ring, seed, w) {
  const r = T.roof, H = T.H, mat = MAT[r.m] ?? 1, c = hb(r.c), o = w ? w.o : obb(ring), [xl, zl, xr, zr] = T.sides[0];
  if (r.k === 'flat' || !o) { flatRoof(b, [Float32Array.from(ring)], H + 0.03, c, mat, seed); return { k: 0, y: H + 0.03, wt: H, cot: { ends: [], eaves: [] } }; }
  // the main part: the largest rectangle inside the outline
  const R = w ? w.R : [[-o.a, o.a, -o.b, o.b]], big = R.reduce((a, q) => ((q[1] - q[0]) * (q[3] - q[2]) > (a[1] - a[0]) * (a[3] - a[2]) ? q : a)), [u0, u1, v0, v1] = big;
  const sl = Math.hypot(xr - xl, zr - zl), sx = (xr - xl) / sl, sz = (zr - zl) / sl, onU = Math.abs(sx * o.ux + sz * o.uz) > 0.7, ridgeU = onU !== !!r.front;
  // its own axes: p along the ridge, q across it
  const ax = ridgeU ? o.ux : -o.uz, az = ridgeU ? o.uz : o.ux, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, cx = o.cx + cu * o.ux - cv * o.uz, cz = o.cz + cu * o.uz + cv * o.ux;
  const a = (ridgeU ? u1 - u0 : v1 - v0) / 2, h = (ridgeU ? v1 - v0 : u1 - u0) / 2, tan = Math.max(0.15, (r.top - H) / h), P = (p, q, y) => [cx + ax * p - az * q, y, cz + az * p + ax * q];
  const hip = r.k === 'hip', half = r.k === 'half', gam = r.k === 'gam' && h > BREAK[0] + 0.6, A = a + (hip ? OUT : END), L = 0.03;
  // the profile across the ridge: [how far from it, height] from the eaves up
  const prof = gam ? [[h + 0.3, H - 0.12], [h - BREAK[0], H + BREAK[1]], [0, Math.max(r.top, H + BREAK[1] + 0.5)]] : [[h + OUT, H - OUT * tan], [0, r.top]], yOf = d => { for (let i = 0; i + 1 < prof.length; i++) if (d >= prof[i + 1][0] || i + 2 === prof.length) { const [d0, y0] = prof[i], [d1, y1] = prof[i + 1]; return y0 + (d0 - d) * (y1 - y0) / (d0 - d1); } };
  const rh = Math.max(0, a - h), cut = half ? H + 0.52 * (r.top - H) : 0, ch = half ? (r.top - cut) / tan : 0;   // the ridge of a hip; where the gable of a half-hip is cut off, its half width there
  // several coverings: the ridge runs along the first side, its left part has the second one, a strip across it another
  const dir = sx * ax + sz * az, on = u => (Math.abs(u) === Infinity ? (u * dir > 0 ? 1 : -1) : ((xl + sx * u) - cx) * ax + ((zl + sz * u) - cz) * az), I = Infinity;
  const parts = (r.strip ? [[-I, r.strip[0], c, mat], [r.strip[0], r.strip[1], hb(r.strip[3]), MAT[r.strip[2]]], [r.strip[1], I, c, mat]] : r.at === undefined ? [[-I, I, c, mat]] : [[-I, r.at, hb(r.c2), MAT[r.m2]], [r.at, I, c, mat]])
    .map(([p, q, k, m]) => (dir > 0 ? [on(p), on(q), k, m] : [on(q), on(p), k, m]));
  for (const t of [-1, 1]) {
    const S = p => P(p[0], t * p[1], p[2] + L);
    if (hip) roofFace(b, [[-A, h + OUT, prof[0][1]], [A, h + OUT, prof[0][1]], [rh, 0, r.top], [-rh, 0, r.top]].map(S), ax, az, c, mat, seed);
    else if (half) roofFace(b, [[-A, h + OUT, prof[0][1]], [A, h + OUT, prof[0][1]], [A, ch, cut], [a - ch * 0.8, 0, r.top], [-a + ch * 0.8, 0, r.top], [-A, ch, cut]].map(S), ax, az, c, mat, seed);
    else for (const [p0, p1, k, m] of parts) for (let i = 0; i + 1 < prof.length; i++) { const f = p0 === -1 ? -A : p0, g = p1 === 1 ? A : p1, [d0, y0] = prof[i], [d1, y1] = prof[i + 1]; roofFace(b, [[f, d0, y0], [g, d0, y0], [g, d1, y1], [f, d1, y1]].map(S), ax, az, k, m, seed); }
    if (hip) roofFace(b, [P(t * A, -(h + OUT), prof[0][1] + L), P(t * A, h + OUT, prof[0][1] + L), P(t * rh, 0, r.top + L)], -az, ax, c, mat, seed);
    if (half) roofFace(b, [P(t * A, -ch, cut + L), P(t * A, ch, cut + L), P(t * (a - ch * 0.8), 0, r.top + L)], -az, ax, c, mat, seed);
  }
  // the gables, each seen from outside from its left end to its right
  const ends = [], eaves = [], side = (p0, q0, p1, q1, n) => { const s = P(p0, q0, 0), e = P(p1, q1, 0); return { x: s[0], z: s[2], tx: (e[0] - s[0]) / Math.hypot(e[0] - s[0], e[2] - s[2]), tz: (e[2] - s[2]) / Math.hypot(e[0] - s[0], e[2] - s[2]), nx: n[0], nz: n[1], L: Math.hypot(e[0] - s[0], e[2] - s[2]) }; };
  for (const t of [-1, 1]) {
    if (!hip) ends.push({ ...side(t * a, -h, t * a, h, [ax * t, az * t]), out: END, main: true, P: [[0, H], ...(gam ? [[BREAK[0], yOf(h - BREAK[0])], [h, prof[2][1]], [2 * h - BREAK[0], yOf(h - BREAK[0])]] : half ? [[h - ch, cut], [h + ch, cut]] : [[h, r.top]]), [2 * h, H]], rim: [[h - prof[0][0], prof[0][1]], ...(gam ? [[BREAK[0], prof[1][1]], [h, prof[2][1]], [2 * h - BREAK[0], prof[1][1]]] : half ? [[h - ch, cut], [h + ch, cut]] : [[h, r.top]]), [h + prof[0][0], prof[0][1]]] });
    else eaves.push({ ...side(t * a, -h, t * a, h, [ax * t, az * t]), out: OUT, y: prof[0][1], e: OUT, h: H });
    eaves.push({ ...side(-a, t * h, a, t * h, [-az * t, ax * t]), out: prof[0][0] - h, y: prof[0][1], e: A - a, h: H });
  }
  // what sticks out of the main part: a lean-to falling away from it
  const lean = [], eps = 0.35;
  for (const q of R) if (q !== big) for (const [p0, p1, q0, q1, du, dv] of [[q[0], u0, q[2], q[3], -1, 0], [u1, q[1], q[2], q[3], 1, 0], [q[0], q[1], q[2], v0, 0, -1], [q[0], q[1], v1, q[3], 0, 1]]) {
    if (p1 - p0 < eps || q1 - q0 < eps) continue; const D = du ? p1 - p0 : q1 - q0, W = (u, v) => [o.cx + u * o.ux - v * o.uz, o.cz + u * o.uz + v * o.ux];
    if (lean.some(l => p0 > l.b[0] - 0.1 && p1 < l.b[1] + 0.1 && q0 > l.b[2] - 0.1 && q1 < l.b[3] + 0.1)) continue;
    const slope = Math.abs(du * (o.ux * ax + o.uz * az) + dv * (-o.uz * ax + o.ux * az)) < 0.5 || hip, more = slope && tan > LEAN + 0.05 ? LEAN * D / (tan - LEAN) : 0, y = d => H + 0.05 + LEAN * d;   // d from the outer wall towards the main part; against a slope it runs on till it meets it
    const pt = (d, s) => { const [u, v] = du ? [du > 0 ? p1 - d : p0 + d, s] : [s, dv > 0 ? q1 - d : q0 + d]; return W(u, v); }, s0 = du ? q0 : p0, s1 = du ? q1 : p1, V = (d, s) => { const g = pt(d, s); return [g[0], y(d), g[1]]; }, ex = du ? -o.uz : o.ux, ez = du ? o.ux : o.uz;
    roofFace(b, [V(-0.3, s0 - 0.15), V(-0.3, s1 + 0.15), V(D + more, s1 + 0.15), V(D + more, s0 - 0.15)], ex, ez, c, mat, seed); lean.push({ b: [p0, p1, q0, q1], du, dv, D });
    for (const [s, sg] of [[s0, -1], [s1, 1]]) { const f = pt(0, s), g = pt(D, s), l = Math.hypot(g[0] - f[0], g[1] - f[1]), n = du ? [-o.uz * sg, o.ux * sg] : [o.ux * sg, o.uz * sg]; ends.push({ x: f[0], z: f[1], tx: (g[0] - f[0]) / l, tz: (g[1] - f[1]) / l, nx: n[0], nz: n[1], L: l, P: [[0, H], [l, y(D)], [l, H]] }); }
  }
  const hAt = (x, z) => { const p = Math.abs((x - cx) * ax + (z - cz) * az), q = Math.abs(-(x - cx) * az + (z - cz) * ax); return q > h + 0.1 || p > a + 0.1 ? H + 0.1 : hip ? Math.min(yOf(q), H + (a - p) * tan) : yOf(q); };
  const box = { cx, cz, ux: ax, uz: az, a, b: h }, walk = lean.length || gam ? { k: 3, tp: gam ? BREAK[1] / BREAK[0] : tan, e: H, y: gam ? H + BREAK[1] : r.top } : hip ? { k: 2, o: box, y: r.top, tp: tan, es: tan, rr: rh, e: prof[0][1] } : { k: 1, o: box, y: r.top, tp: tan, e: prof[0][1] };
  return { ...walk, wt: H, hAt, slope: tan, cot: { ends, eaves }, wings: { o: box, R: [], W: (u, v) => [cx + u * ax - v * az, cz + u * az + v * ax] } };
}

/* The gables of the roof with their windows, the boards along its edges and the underside of its eaves. mk(e): a Wall of
   town.js on the line e, whose s runs from right to left as seen from outside */
function cotTrim(T, roof, mk, look, id) {
  const g = { c: T.wall, k: T.k, ...T.gab }, trim = T.roof.trim || '#d9d6cc', dark = '#8f8a80';
  const wall = e => { const right = e.nx * -e.tz + e.nz * e.tx > 0;   // from outside, does the line run from left to right
    const s = right ? { x: e.x + e.tx * e.L, z: e.z + e.tz * e.L, tx: -e.tx, tz: -e.tz } : e; return [mk({ x1: s.x, z1: s.z, tx: s.tx, tz: s.tz, nx: e.nx, nz: e.nz, L: e.L }), p => (right ? e.L - p : p)]; };
  for (const e of roof.cot.ends) {
    const [W, S] = wall(e), k = look(W, g.c, e.main ? g.k : T.k), kt = W.look(hb(trim), KIND.plain), kd = W.look(hb(dark), KIND.plain), Q = e.P;
    W.face(Q.map(([p, y]) => [S(p), 0, y]), [0, 1, 0], k); if (!e.main) continue;
    for (const [o, y0, y1, w, c] of g.w || []) {
      const s = e.L / 2 - o, hole = { s, hw: w / 2, y0, y1, ys: y1, sh: 'rect' }, f = 0.09; W.shut(hole, 0.035, c ? SHUT.boards : SHUT.window, hb(c || T.win.c), { id, n: w > 0.75 ? 2 : 1, lit: 0.3 });
      for (const q of [-1, 1]) W.box(s + q * (w / 2 + f / 2) - f / 2, s + q * (w / 2 + f / 2) + f / 2, 0, 0.07, y0 - f, y1 + f, kt, 'flrt'); W.box(s - w / 2, s + w / 2, 0, 0.07, y1, y1 + f, kt, 'ftb'); W.box(s - w / 2 - f, s + w / 2 + f, 0, 0.11, y0 - f, y0, kt, 'flrtb');
    }
    if (g.belt) { const kb = W.look(hb(g.belt), KIND.plain), y = T.H; W.face([[0, 0.03, y + 0.28], [e.L, 0.03, y + 0.28], [e.L, 0.4, y + 0.02], [0, 0.4, y + 0.02]], [0, 0.57, 0.82], kb); W.face([[0, 0.4, y + 0.02], [e.L, 0.4, y + 0.02], [e.L, 0, y], [0, 0, y]], [0, 0, -1], kb, 0.7); }
    // the boards along the rim and the underside of the overhang
    for (let i = 0; i + 1 < e.rim.length; i++) {
      const [p0, y0] = e.rim[i], [p1, y1] = e.rim[i + 1], D = e.out, up = Math.hypot(p1 - p0, y1 - y0);
      W.face([[S(p0), D, y0 + 0.03], [S(p1), D, y1 + 0.03], [S(p1), D, y1 - 0.17], [S(p0), D, y0 - 0.17]], [0, 1, 0], kt); W.face([[S(p0), 0, y0], [S(p1), 0, y1], [S(p1), D, y1], [S(p0), D, y0]], [0, 0, -Math.abs(p1 - p0) / up], kd, 0.8);
    }
  }
  for (const e of roof.cot.eaves) { const [W] = wall(e), kt = W.look(hb(trim), KIND.plain), kd = W.look(hb(dark), KIND.plain), D = e.out; W.rect(-e.e, e.L + e.e, e.y - 0.1, e.y + 0.03, D, kt); W.face([[-e.e, 0, e.y], [e.L + e.e, 0, e.y], [e.L + e.e, D, e.y], [-e.e, D, e.y]], [0, 0, -1], kd, 0.8); }
}
// painted shutters on both sides of a window, their panels in the second colour
function shutters(W, h, d) {
  const w = Math.min(0.5, h.hw * 0.95), k = W.look(hb(h.sc), KIND.plain), p = W.look(hb(h.sp || h.sc), KIND.plain), f = 0.07, m = (h.y0 + h.y1) / 2;
  for (const q of [-1, 1]) {
    const c = h.s + q * (h.hw + 0.17 + w / 2), l = c - w / 2, r = c + w / 2; W.box(l, r, d, d + 0.045, h.y0 - 0.02, h.y1 + 0.02, k);
    for (const [lo, hi] of [[h.y0 + f, m - f / 2], [m + f / 2, h.y1 - f]]) W.rect(l + f, r - f, lo, hi, d + 0.05, p);
  }
}
/* A dormer of a house of this kind: a front with a window standing on the slope, its cheeks and a flat roof that leans back until
   it meets the slope. q: the side of the house it faces, s: its middle along it, w: its width; o: hAt (x, z → the height of the
   roof), top (the ridge), the colours wall and roof with the kinds kind and plain; quad: the drawer of townTop */
function cotDormer(q, s, w, o, quad) {
  const at = (a, d) => [q.x1 + q.tx * (s + a) - q.nx * d, q.z1 + q.tz * (s + a) - q.nz * d], P = (a, d, y) => { const [x, z] = at(a, d); return [x, y, z]; }, h = d => o.hAt(...at(0, d));
  const D = 0.75, y0 = h(D), y1 = Math.min(y0 + 1.55, o.top - 0.15); if (y1 - y0 < 0.7) return;
  const lean = d => y1 + 0.1 * (d - D); let e = D + 0.4; while (e < 6 && h(e) < lean(e) - 0.02) e += 0.1;
  const hw = w / 2, N = [q.nx, 0, q.nz], front = (a0, a1, lo, hi, d, c) => quad([P(a0, D - d, lo), P(a1, D - d, lo), P(a1, D - d, hi), P(a0, D - d, hi)], N, c, d ? o.plain : o.kind, [[a0, lo], [a1, lo], [a1, hi], [a0, hi]]);
  front(-hw, hw, y0 - 0.15, y1, 0, o.wall);
  for (const k of [-1, 1]) quad([P(k * hw, D, y0 - 0.15), P(k * hw, D, y1), P(k * hw, e, lean(e)), P(k * hw, e, h(e) - 0.15)], [q.tx * k, 0, q.tz * k], o.wall, o.kind, [[0, y0], [0, y1], [e, y1], [e, h(e)]]);
  // the window: a white frame, the panes and a post in the middle
  const g = Math.max(0.35, Math.min(0.8, hw - 0.45)), lo = y0 + 0.28, hi = y1 - 0.2, WHITE = hb('#ece9e2'), GLASS = hb('#2c3740'); front(-g - 0.08, g + 0.08, lo - 0.08, hi + 0.08, 0.02, WHITE);
  for (const [a, b] of g > 0.5 ? [[-g, -0.03], [0.03, g]] : [[-g, g]]) front(a, b, lo, hi, 0.03, GLASS);
  // the roof with its rim
  const r = hw + 0.25, f = D - 0.3, T = [P(-r, f, lean(f) + 0.1), P(r, f, lean(f) + 0.1), P(r, e + 0.2, lean(e) + 0.1), P(-r, e + 0.2, lean(e) + 0.1)]; quad(T, [q.nx * 0.1, 0.99, q.nz * 0.1], o.roof, o.plain, [[0, 0], [w, 0], [w, e], [0, e]]);
  quad([P(-r, f, lean(f) - 0.05), P(r, f, lean(f) - 0.05), P(r, f, lean(f) + 0.1), P(-r, f, lean(f) + 0.1)], N, o.roof, o.plain, [[0, 0], [w, 0], [w, 0.1], [0, 0.1]]);
  quad([P(-r, f, lean(f) - 0.05), P(r, f, lean(f) - 0.05), P(r, D, lean(D) - 0.05), P(-r, D, lean(D) - 0.05)], [0, -1, 0], o.roof, o.plain, [[0, 0], [w, 0], [w, 0.3], [0, 0.3]]);
  for (const k of [-1, 1]) quad([P(k * r, f, lean(f) - 0.05), P(k * r, e, lean(e) - 0.05), P(k * r, e, lean(e) + 0.1), P(k * r, f, lean(f) + 0.1)], [q.tx * k, 0, q.tz * k], o.roof, o.plain, [[0, 0], [e, 0], [e, 0.1], [0, 0.1]]);
}

export { cotDormer, cotRoof, cotTrim, shutters };
