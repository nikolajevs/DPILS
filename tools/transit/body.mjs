/* What a body is put together of round its skin (skin.mjs): the doors, the lining, the saloon. */
import { KIND, Mesh, PART } from './mesh.mjs';
import { LOOK as L, bogie, card, person, pole, rail, seat } from './parts.mjs';
import { Skin, cross, grow, minus, rect, union } from './skin.mjs';

export const GLASS = { c: '#10171c', r: 0.04, k: KIND.glass }, FARGLASS = { c: '#161d23', r: 0.12, k: KIND.glass };   // of the light body: opaque, lit at night
/* A model in the making. far: the light one — no saloon, dark glass, no small pieces. */
export class Body {
  constructor(spec, far) { this.M = new Mesh(); this.G = new Mesh(); this.S = new Skin(spec); this.far = far; this.both = []; this.right = []; this.left = []; this.doors = []; this.holes = { [-1]: [], 1: [] }; }
  // a region of both sides (or of one: 'r', 'l'); null: nothing there (the line of a hidden detail)
  add(on, look, o = {}, side = '') { if (this.far && o.fine) return this; (side === 'r' ? this.right : side === 'l' ? this.left : this.both).push({ on, look, ...o, n: this.n = (this.n || 0) + 1 }); return this; }
  /* a pane: the black edge of its glass printed on it, the glass in it a little into the skin; sash: a line across it, the
     vent over it */
  pane(on, side = '', { edge = 0.035, look = L.frame, glass = GLASS, deep = 0.012 } = {}) {
    const inn = edge ? grow(on, -edge) : on; if (edge) this.add(on, look, {}, side);
    this.add(inn, this.far ? FARGLASS : glass, this.far ? {} : { glass: true, off: -deep, rim: L.rubber }, side);
    for (const s of side === 'r' ? [-1] : side === 'l' ? [1] : [-1, 1]) this.holes[s].push(...grow(on, -edge - 0.004)); return this;
  }
  /* a door on the right between z0 and z1 (from the sill y0 to y1): leaves 1 or 2; it slides out and aside, or folds (fold) */
  door(z0, z1, y0, y1, { leaves = 2, frame = L.frame, sill = L.yellow, glass = [0.28, 0.09], kind = 'slide', skinTo = null, r = 0.06, bar = true } = {}) {
    const S = this.S, M = this.M; this.doors.push([z0, z1, y0, y1]);
    if (this.far) {
      this.add(S.side(rect(z0, z1, y0, y1)), frame, {}, 'r'); if (sill) this.add(S.side(rect(z0, z1, y0, y0 + 0.06)), sill, {}, 'r');
      const w = (z1 - z0) / leaves; for (let i = 0; i < leaves; i++) this.add(S.side(rect(z0 + i * w + 0.07, z0 + (i + 1) * w - 0.07, y0 + glass[0], y1 - glass[1])), FARGLASS, {}, 'r'); return this;
    }
    const hole = S.side(rect(z0, z1, y0, y1)); this.add(grow(hole, 0.03, false), L.rubber, {}, 'r'); this.add(hole, null, {}, 'r'); this.holes[-1].push(...hole);
    const w = (z1 - z0) / leaves; if (sill) M.box(sill, [-S.half(y0) + 0.02, y0 - 0.015, (z0 + z1) / 2], [0.12, 0.05, z1 - z0 + 0.04], 0.01);
    for (let i = 0; i < leaves; i++) {
      const a = z0 + i * w, b = a + w, dir = leaves === 1 ? 1 : i ? 1 : -1, on = S.side(rect(a + 0.004, b - 0.004, y0 + 0.012, y1 - 0.008)), pane = S.side(rect(a + 0.075, b - 0.075, y0 + glass[0], y1 - glass[1], r));
      const parts = kind === 'fold' ? [[a, (a + b) / 2], [(a + b) / 2, b]] : [[a, b]];
      M.now = this.G.now = kind === 'fold' ? [PART.fold, dir > 0 ? z1 : z0, 0, 0] : [PART.door, dir * w * 0.93, 0, 0];
      if (kind === 'fold') { for (const [p, q] of parts) { const pn = S.side(rect(p + 0.045, q - 0.045, y0 + glass[0], y1 - glass[1], r)); S.paint(M, this.G, [{ on: S.side(rect(p + 0.003, q - 0.003, y0 + 0.012, y1 - 0.008)), look: frame }, { on: grow(pn, 0.02), look: L.rubber }, { on: pn, look: GLASS, glass: true, off: -0.01, rim: L.rubber }], { within: on }); } }
      else S.paint(M, this.G, [{ on, look: frame }, ...(skinTo ? [{ on: S.side(rect(a + 0.03, b - 0.03, y0 + 0.02, y0 + skinTo, 0.03)), look: this.doorSkin || frame }] : []), { on: pane, look: GLASS, glass: true, off: -0.012, rim: L.rubber }], { within: on, shift: 0.004 });
      S.paint(M, this.G, [{ on: minus(on, pane), look: L.wall }], { within: on, shift: -0.03, flip: true });
      if (bar && kind !== 'fold') { const e = dir > 0 ? a + 0.1 : b - 0.1, x = -S.half(1.4) + 0.075, m = dir > 0 ? b - 0.1 : a + 0.1; M.tube(L.pole, [[x, y0 + 0.75, e], [x - 0.0, y0 + 0.95, (e + m) / 2], [x, y0 + 1.35, m]], 0.014, 5, { soft: 4, cap: false }); }
      M.now = this.G.now = [0, 0, 0, 0];
    }
    return this;
  }
  // the skin itself, and behind it the lining from y0 (the floor) to y1 (the ceiling)
  skin(y0, y1, { look = L.wall, coarse = 1, from = -1e9, to = 1e9 } = {}) {
    const S = this.S, sort = l => [...this.both, ...l].sort((a, b) => a.n - b.n), c = this.far ? 2.2 : coarse;
    S.paint(this.M, this.G, sort(this.right), { mirror: -1, coarse: c }); S.paint(this.M, this.G, sort(this.left), { mirror: 1, coarse: c }); if (this.far) return this;
    const box = S.sheet(rect(Math.max(S.u0, from), Math.min(S.u1, to), S.hy(y0), S.hy(y1)));
    for (const m of [-1, 1]) S.paint(this.M, this.G, [{ on: minus(box, this.holes[m]), look }], { mirror: m, within: box, shift: -0.055, flip: true, coarse: 1.6 });
    return this;
  }
  /* a flat sheet across the body at the height y from z0 to z1, in short of the skin all round: seen from above (up 1) or
     from below; x0: only from there to the left side (+x), x1: only up to there */
  plane(y, z0, z1, look, up = 1, { inset = 0.045, x0 = -9, x1 = 9 } = {}) {
    const S = this.S, h = S.hy(y), N = [], n = 10; for (const E of [S.R, S.F]) for (let i = 0; i <= n; i++) N.push(S.at(E.zc + E.s * E.K * (E === S.R ? n - i : i) / n, h));
    const X = z => { let k = 1; while (k < N.length - 1 && N[k][2] < z) k++; const a = N[k - 1], b = N[k], t = Math.max(0, Math.min(1, (z - a[2]) / Math.max(1e-6, b[2] - a[2]))); return a[0] + (b[0] - a[0]) * t - inset; };
    const Z = [z0, ...N.map(p => p[2]).filter(z => z > z0 + 0.03 && z < z1 - 0.03 && X(z) > 0.1), z1]; for (let i = 0; i + 1 < Z.length; i++) { const [a, b] = [Z[i], Z[i + 1]], L_ = z => Math.max(-X(z), x0), R_ = z => Math.min(X(z), x1); if (b - a < 1e-3) continue; const P = [[L_(a), y, a], [L_(b), y, b], [R_(b), y, b], [R_(a), y, a]]; this.M.flat(up > 0 ? P : P.reverse(), look); }
    return this;
  }
  /* the floor and the ceiling of the saloon from z0 to z1, the light strips under it, the rails with their loops */
  saloon(z0, z1, y0, y1, { floor = L.floor, strips = 0.42, loops = true } = {}) {
    const M = this.M; this.plane(y0, z0, z1, floor).plane(y1, z0, z1, L.ceil, -1);
    for (const s of [-1, 1]) { M.box(L.strip, [s * strips, y1 - 0.012, (z0 + z1) / 2], [0.14, 0.03, z1 - z0 - 0.5], 0); if (loops) rail(M, s * 0.56, y1 - 0.22, z0 + 0.4, z1 - 0.4, Math.floor((z1 - z0) / 0.9)); }
    M.box(L.ceil, [0, y1 - 0.02, (z0 + z1) / 2], [0.34, 0.06, z1 - z0], 0.02, '+y'); return this;
  }
  /* seats in rows: [z, ry, places…] with a place = x; the people on them get their numbers in turn */
  seats(rows, y, o = {}) { for (const [z, ry, ...xs] of rows) for (const x of xs) { const xx = typeof x === 'object' ? x[0] : x, on = (this.wells || []).find(w => z > w[0] && z < w[1] && Math.abs(xx) > w[2]), h = typeof x === 'object' ? x[1] : on ? Math.min(0.45, on[3] - 0.08) : 0; seat(this.M, xx, y + h, z, ry, o); if (!o.empty) { this.who = (this.who || 0) + 1; person(this.M, xx, y + h, z, ry, this.who, { bust: o.plain }); } } return this; }
  stand(list, y) { for (const [x, z, ry] of list) { this.who = (this.who || 0) + 1; person(this.M, x, y, z, ry, this.who + 100, { stand: true }); } return this; }
  poles(list, y0, y1) { for (const [x, z] of list) pole(this.M, x, y0, y1, z); return this; }
  /* the box over a bogie or a wheel, on both sides from x to the wall (or right across: x = 0): what of it stands in the
     saloon, and its dark inside as it is seen from below */
  well(z, w, y0, y1, x = 0.5) {
    const M = this.M, X = this.S.half(1.0) - 0.05, W = L.shell, D = L.under, a = z - w / 2, b = z + w / 2;
    for (const s of x ? [-1, 1] : [1]) { const p = x ? s * x : -X, q = s * X, F = (P, look) => { const e = P[1].map((v, i) => v - P[0][i]), f = P[3].map((v, i) => v - P[0][i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], c = [(p + q) / 2, (y0 + y1) / 2, z], m = P[0].map((v, i) => (v + P[2][i]) / 2 - c[i]), up = n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0; M.flat(up ? P : [...P].reverse(), look); M.flat((up ? [...P].reverse() : P).map(v => v.map((t, i) => t - Math.sign(m[i]) * (Math.abs(m[i]) > 0.02 ? 0.012 : 0))), D); };
      F([[p, y1, a], [p, y1, b], [q, y1, b], [q, y1, a]], W); if (x) F([[p, y0, a], [p, y0, b], [p, y1, b], [p, y1, a]], W); F([[p, y0, a], [q, y0, a], [q, y1, a], [p, y1, a]], W); F([[p, y0, b], [q, y0, b], [q, y1, b], [p, y1, b]], W); }
    (this.wells = this.wells || []).push([a - 0.12, b + 0.12, x - 0.25, y1 - y0]); return this;
  }
  // a round lamp on an end of the skin: its ring, the lens; at (x, y), both sides
  lamp(x, y, r, look, { back = false, ring = L.chrome, well = null } = {}) {
    const S = this.S, E = back ? S.R : S.F, n = this.far ? 6 : 14, c = q => S.face(Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * 2 * Math.PI; return [x + q * Math.cos(a), y + q * Math.sin(a)]; }), E);
    if (!this.far) { if (well) this.add(c(r * 1.35), well); if (ring) this.add(c(r * 1.12), ring, { off: 0.008, rim: ring }); } return this.add(c(r), look, this.far ? {} : { off: 0.004 });
  }
  /* a sign on the front (or the back) with its middle at (x, y): stuck on the skin; or, o < 0, a flat board that far
     behind the glass */
  tag(look0, id, x, y, hw, hh, { back = false, o = 0.012 } = {}) {
    if (this.far) { if (look0.k !== KIND.board) return this; o = 0.035; }   // the light body: its boards alone, over the dark panes
    const S = this.S, E = back ? S.R : S.F, d = back ? -1 : 1, look = { ...look0, s: id }, P = (px, py, off) => { const h = S.hy(py), u = S.ux(Math.min(Math.abs(px), S.half(h) * 0.995), h, E), a = S.at(u, h), n = S.normal(u, h); return [px, py + n[1] * off, a[2] + n[2] * off]; };
    if (o < 0) { const e = [-1, 1].map(k => { const a = P(Math.abs(x) + hw, y + k * hh, 0)[2], b = P(0, y + k * hh, 0)[2]; return (d > 0 ? Math.min(a, b) : Math.max(a, b)) + d * o; }), z = [e[0], e[1]]; this.M.flat([[x - d * hw, y - hh, z[0]], [x + d * hw, y - hh, z[0]], [x + d * hw, y + hh, z[1]], [x - d * hw, y + hh, z[1]]], look, [[0, 0], [1, 0], [1, 1], [0, 1]]); return this; }
    const n = this.far ? 4 : Math.max(2, Math.round(hw / 0.06)), m = this.far ? 1 : Math.ceil(hh / 0.04), X = t => x + d * hw * (2 * t - 1), Y = t => y + hh * (2 * t - 1);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i / n, b = (i + 1) / n, c = j / m, e = (j + 1) / m; this.M.flat([P(X(a), Y(c), o), P(X(b), Y(c), o), P(X(b), Y(e), o), P(X(a), Y(e), o)], look, [[a, c], [b, c], [b, e], [a, e]]); }
    return this;
  }
  // a sign on the side s (−1 the right): its middle at (z, y)
  plate(look, id, z, y, hw, hh, s = -1, o = 0.004) { const lit = look.k === KIND.board; if (!this.far || lit) card(this.M, look, [s * (this.S.half(this.S.hy(y)) + (this.far ? 0.02 : o)), y, z], hw, hh, s < 0 ? '-x' : '+x', id); return this; }
  bogies(zs, o = {}) { for (const z of zs) bogie(this.M, z, this.far ? { low: true, seg: 9, ...o } : o); if (this.far) this.M.box(L.under, [0, 0.42, 0], [2.0, 0.3, this.S.L * 1.7]); return this; }
  // the cut in the skirt over a bogie or a wheel, its middle at z, w wide, up to y
  arch(z, w, y, r = 0.12, side = '') { return this.add(this.S.side([[z - w / 2 - 0.1, -1], [z + w / 2 + 0.1, -1], [z + w / 2, y, r], [z - w / 2, y, r]]), this.far ? L.under : null, {}, side); }
  /* the cab from z0 (the wall behind it) to z1: its floor, the desk dash [z, y, depth], the driver at [x, z] */
  cab({ z0, z1, floor, y1, dash: [dz, dy, dd], seat: [sx, sz], wall = 0, vest = '#2b3a55', open = false }) {
    if (this.far) return this; const M = this.M, w = this.S.half(1.2) - 0.05;
    // (in a bus the driver sits on the left, half a wall behind him)
    if (open) { M.box(L.dark, [w * 0.55, (floor + 1.5) / 2, z0], [w * 0.86, 1.5 - floor, 0.04]); M.box(L.dark, [0.16, (floor + 1.1) / 2, (z0 + z1) / 2], [0.04, 1.1 - floor, z1 - z0]); } else M.box(L.wall, [w * 0.55, (floor + y1) / 2, z0], [w * 0.9, y1 - floor, 0.05]); if (!open) M.box(L.dark, [-w * 0.1, (floor + 1.2) / 2 + 0.2, z0], [w * 0.4, 1.0, 0.04]); if (wall) M.box(L.wall, [-w + 0.1, (floor + y1) / 2, z0], [0.2, y1 - floor, 0.05]);
    const l = open ? -0.14 / w : 1; M.flat([[-w * l, floor, z0], [-w * l, floor, z1], [-w * 0.72 * l, floor, z1 + 0.55], [w * 0.72, floor, z1 + 0.55], [w, floor, z1], [w, floor, z0]], L.dark); if (!open) M.flat([[-w * 0.9, y1, z0], [w * 0.9, y1, z0], [w * 0.8, y1, z1 - 0.5], [-w * 0.8, y1, z1 - 0.5]], L.dark);
    M.box(L.dash, [0, dy - 0.2, dz + dd / 2 - 0.05], [w * 1.62, 0.42, dd], 0.06); M.box(L.dash, [sx, dy + 0.03, dz + 0.1], [0.9, 0.14, 0.24], 0.04); M.flat([[sx - 0.26, dy + 0.06, dz - 0.022], [sx - 0.26, dy - 0.02, dz - 0.032], [sx + 0.26, dy - 0.02, dz - 0.032], [sx + 0.26, dy + 0.06, dz - 0.022]].reverse(), L.screen);
    M.box(L.dark, [sx, floor + 0.2, sz], [0.3, 0.4, 0.3]); M.box(L.dark, [sx, floor + 0.46, sz + 0.03], [0.5, 0.12, 0.5], 0.04); M.box(L.dark, [sx, floor + 0.85, sz - 0.24], [0.48, 0.72, 0.12], 0.04); M.box(L.dark, [sx, floor + 1.3, sz - 0.26], [0.26, 0.18, 0.1], 0.04);
    person(M, sx, floor, sz + 0.03, 0, 0, { h: 0.5, driver: true, vest }); return this;
  }
  card(look, c, hw, hh, dir, id) { if (!this.far) card(this.M, look, c, hw, hh, dir, id); return this; }
}
export { cross, grow, minus, rect, union };
