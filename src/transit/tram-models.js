import { GB, box, polyA } from '../core/geometry.js';
import { hb } from '../core/util.js';

/* ---------- the old tram of Daugavpils, the RVZ-6 ----------
   It runs no more: one stands in the fortress (src/fortress/furnish.js); the trams on the lines are models/transit
   (fleet.js). Drawn from photos of the city's cars. Front towards +z, the rails at y = 0, the right side (the doors, the
   kerb of a one-way car) at −x. A body is a shell: the cross-section (its right half, bottom to the middle of the
   roof, mirrored for the left) drawn along the car and, at each end, swept round a rounded corner into the end face —
   the side edge stays straight, the end face leans back with the height (the raked windscreen) and bows out in the
   middle. Its colours go by the bands of the section; the windows, the doors, the stripes and the lamps are thin
   panels laid over the flat sides and the end faces. A model is two geometries: the body and its glow (the lit
   windows, the lamps and the route display, shown in the dark). The length is the car's own, never stretched. */
const LEN = 14.0;

// a value given per row of the section, between the rows by the height
function byY(prof, vals, y) {
  if (y <= prof[0][1]) return vals[0];
  for (let i = 1; i < prof.length; i++) if (y <= prof[i][1]) { const t = (y - prof[i - 1][1]) / (prof[i][1] - prof[i - 1][1]); return vals[i - 1] + (vals[i] - vals[i - 1]) * t; }
  return vals[vals.length - 1];
}
// a square bar from A to B
function bar(G, A, B, w, col) {
  const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L = Math.hypot(dx, dy, dz); if (L < 1e-4) return;
  const d = [dx / L, dy / L, dz / L], up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nm = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
  const s1 = nm(cr(d, up)), s2 = cr(s1, d), h = w / 2;
  const off = (P, a, b) => [P[0] + (s1[0] * a + s2[0] * b) * h, P[1] + (s1[1] * a + s2[1] * b) * h, P[2] + (s1[2] * a + s2[2] * b) * h];
  for (const [a1, b1, a2, b2] of [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]])
    polyA(G, [off(A, a1, b1), off(A, a2, b2), off(B, a2, b2), off(B, a1, b1)], col, s1[0] * (a1 + a2) / 2 + s2[0] * (b1 + b2) / 2, s1[1] * (a1 + a2) / 2 + s2[1] * (b1 + b2) / 2, s1[2] * (a1 + a2) / 2 + s2[2] * (b1 + b2) / 2);
}

/* the shell. S: { L, prof: [[x, y]…] (the right half, bottom → the middle of the roof), front/rear: { cl (the corner's
   length), segs, tip: [per row] (how far the end face stands back from ±L), r: [per row] (the end face's half-width
   to the section's), bow }, colour(zone, band, ci) } — zone 'side' | 'fc' | 'fcap' | 'rc' | 'rcap', band the
   section's segment from the bottom, ci the corner's segment from the side. The normals are smooth over the grid. */
function shell(G, S) {
  const pr = S.prof, n = pr.length, R = 2 * n - 1, L = S.L;
  const row = i => (i < n ? [pr[i][0], pr[i][1], i] : [-pr[R - 1 - i][0], pr[R - 1 - i][1], R - 1 - i]);
  const cols = [];   // [fn(x, y, k) → [x, z], zone, ci]
  const end = (E, sg) => {
    const zc = k => Math.min(L - E.cl, L - E.tip[k] - E.bow - 0.25), edge = k => L - E.tip[k] - E.bow;
    const corner = th => (x, y, k) => [x * (E.r[k] + (1 - E.r[k]) * Math.cos(th)), sg * (zc(k) + (edge(k) - zc(k)) * Math.sin(th))];
    const list = [(x, y, k) => [0, sg * (L - E.tip[k])]];
    for (let s = E.segs; s >= 0; s--) list.push(corner(s / E.segs * Math.PI / 2));
    return list;
  };
  const re = end(S.rear, -1), fe = end(S.front, 1).reverse();
  re.forEach((f, j) => cols.push([f, j === 0 ? 'rcap' : 'rc', j === 0 ? 0 : S.rear.segs - j]));
  fe.forEach((f, j) => cols.push([f, j === fe.length - 1 ? 'fcap' : 'fc', j]));
  // the grid of points
  const C = cols.length, P = [];
  for (let j = 0; j < C; j++) { const a = []; for (let i = 0; i < R; i++) { const [x, y, k] = row(i), [px, pz] = cols[j][0](x, y, k); a.push([px, y, pz]); } P.push(a); }
  const N = [];
  for (let j = 0; j < C; j++) { const a = []; for (let i = 0; i < R; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(R - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(C - 1, j + 1);
    let di = [P[j][i1][0] - P[j][i0][0], P[j][i1][1] - P[j][i0][1], P[j][i1][2] - P[j][i0][2]], dj = [P[j1][i][0] - P[j0][i][0], P[j1][i][1] - P[j0][i][1], P[j1][i][2] - P[j0][i][2]];
    if (Math.hypot(...dj) < 1e-4) dj = [0, 0, 1];
    let nx = di[1] * dj[2] - di[2] * dj[1], ny = di[2] * dj[0] - di[0] * dj[2], nz = di[0] * dj[1] - di[1] * dj[0];
    const l = Math.hypot(nx, ny, nz) || 1; a.push([nx / l, ny / l, nz / l]); } N.push(a); }
  for (let j = 0; j < C - 1; j++) {
    // the zone of a column pair: the side between the two corners, else the corner or the end face it belongs to
    const [, za, ca] = cols[j], [, zb] = cols[j + 1];
    const zone = za === 'rcap' ? 'rcap' : zb === 'fcap' ? 'fcap' : za === 'rc' && zb === 'fc' ? 'side' : za === 'rc' ? 'rc' : 'fc';
    const ci = zone === 'rc' || zone === 'fc' ? ca : 0;
    for (let i = 0; i < R - 1; i++) {
      const band = i < n - 1 ? i : R - 2 - i, col = S.colour(zone, band, ci); if (!col) continue;
      const A = P[j][i], B = P[j][i + 1], Cc = P[j + 1][i + 1], D = P[j + 1][i];
      const ex = [Cc[0] - A[0], Cc[1] - A[1], Cc[2] - A[2]], fx = [D[0] - B[0], D[1] - B[1], D[2] - B[2]];
      if (Math.hypot(ex[1] * fx[2] - ex[2] * fx[1], ex[2] * fx[0] - ex[0] * fx[2], ex[0] * fx[1] - ex[1] * fx[0]) < 1e-5) continue;
      const k = [[j, i], [j, i + 1], [j + 1, i + 1], [j + 1, i]].map(([a, b]) => { const p = P[a][b], m = N[a][b]; return G.vert(p[0], p[1], p[2], m[0], m[1], m[2], col); });
      G.tri(k[0], k[1], k[2]); G.tri(k[0], k[2], k[3]);
    }
  }
  return P;
}
// a panel on the flat side s (±1): z0..z1 × y0..y1, `off` out of the skin
function side(G, S, s, z0, z1, y0, y1, col, off = 0.01) { if (z1 - z0 < 1e-3) return; const x = s * (S.W + off); polyA(G, [[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], col, s, 0, 0); }
// a panel on an end face (e = +1 the front, −1 the rear): x0..x1 × y0..y1 within one band, split at the middle
function face(G, S, e, x0, x1, y0, y1, col, off = 0.012) {
  const E = e > 0 ? S.front : S.rear, pr = S.prof, xs = pr.map(p => p[0]), half = y => byY(pr, E.r, y) * byY(pr, xs, y);
  const z = (x, y) => e * (S.L - byY(pr, E.tip, y) - E.bow * Math.min(1, Math.abs(x) / half(y)) + off);
  const q = (a, b) => polyA(G, [[a, y0, z(a, y0)], [b, y0, z(b, y0)], [b, y1, z(b, y1)], [a, y1, z(a, y1)]], col, 0, 0, e);
  if (x0 < 0 && x1 > 0) { q(x0, 0); q(0, x1); } else q(x0, x1);
}
// the windows of a side: the spans between zFrom and zTo left by the doors, cut into panes about `w` wide
function panes(zFrom, zTo, doors, w, gap) {
  const spans = []; let a = zFrom;
  for (const [d0, d1] of [...doors].sort((p, q) => p[0] - q[0])) { if (d0 > a) spans.push([a, d0 - gap]); a = Math.max(a, d1 + gap); }
  if (zTo > a) spans.push([a, zTo]);
  const out = [];
  for (const [s0, s1] of spans) { const len = s1 - s0; if (len < 0.3) continue; const k = Math.max(1, Math.round(len / w)), pw = (len - gap * (k - 1)) / k;
    for (let i = 0; i < k; i++) out.push([s0 + i * (pw + gap), s0 + i * (pw + gap) + pw]); }
  return out;
}

/* ---- RVZ-6 (Riga, 1960s–80s): white over sky blue with a white skirt, the rounded ends with three windscreens, the
   small route window over them, one headlamp in the middle over the chrome bumper, the row of windows with white posts
   and their small top lights, three double doors on the right; the grey diamond pantograph. Runs alone or in pairs. */
/* look: other paint for a tram on show (src/fortress/furnish.js) — top, low, side and roof its colours, down: the
   pantograph folded */
function rvz6(look = {}) {
  const G = new GB(false), H = new GB(false);
  const WHT = hb(look.top || '#eef0ee'), ROOF = hb(look.roof || '#d3d7d7'), BLUE = hb(look.low || '#2f74c4'), SIDE = look.side ? hb(look.side) : WHT, GLASS = hb('#253139'), DOORF = hb(look.side || '#4b5154'), CHROME = hb('#c9cdcf'),
    DARK = hb('#262829'), PANC = hb('#8b9194'), BLACK = hb('#151515'), LENS = hb('#e9e6d8'), TAILC = hb('#b51a1a');
  const WARM = hb('#d9b27c'), WHITE = hb('#fffaf0'), REDL = hb('#ff2a18');
  const L = LEN / 2, W = 1.3;
  const tip = [0.08, 0, 0.03, 0.05, 0.22, 0.28, 0.42, 0.6, 0.82, 0.95];
  const S = {
    L, W,
    prof: [[1.26, 0.42], [W, 0.55], [W, 1.18], [W, 1.28], [W, 2.24], [1.28, 2.46], [1.18, 2.72], [0.95, 2.9], [0.55, 3.01], [0, 3.05]],
    front: { cl: 1.25, segs: 4, bow: 0.1, tip, r: [0.42, 0.42, 0.42, 0.42, 0.42, 0.4, 0.38, 0.36, 0.34, 0.34] },
    rear: { cl: 1.1, segs: 4, bow: 0.08, tip: tip.map(t => t * 0.8), r: [0.45, 0.45, 0.45, 0.45, 0.45, 0.42, 0.4, 0.38, 0.36, 0.36] },
    colour(zone, b, ci) {
      if (b >= 6) return ROOF;
      if (b === 0) return WHT;
      if (b === 1) return BLUE;
      if (zone === 'side') return b === 2 ? SIDE : WHT;
      if (b === 2) return BLUE;
      if (b === 3) return (zone === 'fc' || zone === 'rc') && ci === 0 ? WHT : GLASS;
      return WHT;
    },
  };
  const P = shell(G, S);
  // the posts between the middle windscreen and the side ones (on the end faces' edges)
  const R = P[0].length, cIdx = [1, P.length - 2];
  for (const j of cIdx) for (const i of [3, R - 1 - 4]) { const a = P[j][i], b = P[j][i + 1], e = Math.sign(a[2]), sx = Math.sign(a[0]);
    bar(G, [a[0] + sx * 0.01, a[1], a[2] + e * 0.02], [b[0] + sx * 0.01, b[1], b[2] + e * 0.02], 0.09, WHT); }
  // the running gear: two bogies, the frame between them
  for (const z of [L - 3.0, -(L - 3.0)]) { box(G, 0, z, 0, 1, 1.2, W - 0.22, 0.1, 0.6, DARK); for (const zz of [z - 0.9, z + 0.9]) box(G, 0, zz, 1, 0, W - 0.2, 0.33, 0.02, 0.5, BLACK); }
  box(G, 0, 0, 0, 1, L - 1.4, W - 0.25, 0.38, 0.48, DARK);
  // the doors on the right, the windows with their posts and top lights
  const zc = L - S.front.cl, zr0 = -(L - S.rear.cl);
  const doors = [[zc - 1.3, zc - 0.1], [-0.35, 0.85], [zr0 + 0.12, zr0 + 1.32]];
  for (const s of [-1, 1]) {
    for (const [a, b] of panes(zr0 + 0.1, zc - 0.1, s < 0 ? doors : [], 0.92, 0.12)) {
      side(G, S, s, a, b, 1.3, 2.22, GLASS, 0.012); side(G, S, s, a, b, 1.96, 2.0, WHT, 0.02);
      side(H, S, s, a + 0.03, b - 0.03, 1.33, 2.19, WARM, 0.03); }
  }
  for (const [a, b] of doors) {
    const m = (a + b) / 2;
    side(G, S, -1, a - 0.04, b + 0.04, 0.5, 2.4, DOORF);
    for (const [p, q] of [[a, m - 0.015], [m + 0.015, b]]) {
      side(G, S, -1, p, q, 0.52, 2.37, SIDE, 0.016);
      side(G, S, -1, p + 0.05, q - 0.05, 0.6, 1.14, BLUE, 0.022); side(G, S, -1, p + 0.05, q - 0.05, 1.24, 2.28, GLASS, 0.022);
      side(H, S, -1, p + 0.08, q - 0.08, 1.27, 2.25, WARM, 0.03); }
  }
  // the ends: the route window over the windscreens, the headlamp, the bumper; the tail lamps
  for (const e of [1, -1]) {
    face(G, S, e, -0.24, 0.24, 2.27, 2.44, GLASS); face(H, S, e, -0.21, 0.21, 2.29, 2.42, WARM, 0.025);
    box(G, 0, e * (L + 0.03), 1, 0, 0.62, 0.06, 0.44, 0.62, CHROME);
    for (const y of [0.49, 0.55]) box(G, 0, e * (L + 0.095), 1, 0, 0.6, 0.006, y, y + 0.02, DARK);
  }
  face(G, S, 1, -0.11, 0.11, 0.7, 0.9, BLACK); face(G, S, 1, -0.08, 0.08, 0.73, 0.87, LENS, 0.02); face(H, S, 1, -0.08, 0.08, 0.73, 0.87, WHITE, 0.03);
  for (const sx of [-1, 1]) { face(G, S, 1, sx * 0.4 - 0.05, sx * 0.4 + 0.05, 0.74, 0.82, LENS, 0.02); face(H, S, 1, sx * 0.4 - 0.05, sx * 0.4 + 0.05, 0.74, 0.82, WHITE, 0.03);
    face(G, S, -1, sx * 0.42 - 0.07, sx * 0.42 + 0.07, 0.72, 0.86, TAILC); face(H, S, -1, sx * 0.42 - 0.07, sx * 0.42 + 0.07, 0.72, 0.86, REDL, 0.025); }
  box(G, 0, L - 0.95, 1, 0, 0.16, 0.1, 2.98, 3.16, WHT);   // the roof lamp over the cab
  // the diamond pantograph up to the contact wire
  const pz = 1.3, yb = 3.22, ym = look.down ? 3.3 : 4.45, yt = look.down ? 3.42 : 5.72;
  box(G, 0, pz, 0, 1, 0.55, 0.5, 3.0, 3.15, DARK);
  for (const sx of [-0.35, 0.35]) {
    const B = [sx, yb, pz], F = [sx, ym, pz + 0.85], Bk = [sx, ym, pz - 0.85], T = [sx, yt, pz];
    bar(G, B, F, 0.05, PANC); bar(G, B, Bk, 0.05, PANC); bar(G, F, T, 0.04, PANC); bar(G, Bk, T, 0.04, PANC);
    bar(G, [sx, 3.15, pz - 0.3], B, 0.06, PANC); bar(G, [sx, 3.15, pz + 0.3], B, 0.06, PANC);
  }
  for (const [y, z] of [[ym, pz + 0.85], [ym, pz - 0.85], [yt, pz]]) bar(G, [-0.35, y, z], [0.35, y, z], 0.04, PANC);
  for (const [x0, y0, x1, y1, w] of [[-0.7, 0, 0.7, 0, 0.06], [-0.7, 0, -0.88, -0.11, 0.04], [0.7, 0, 0.88, -0.11, 0.04]]) bar(G, [x0, yt + 0.06 + y0, pz], [x1, yt + 0.06 + y1, pz], w, BLACK);
  return [G, H];
}

export { rvz6 };
