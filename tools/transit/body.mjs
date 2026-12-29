/* What a body is put together of round its skin (skin.mjs): the doors, the lining, the saloon. */
import { KIND, Mesh, PART } from './mesh.mjs';
import { LOOK as L, card, person, pole, rail, seat } from './parts.mjs';
import { Skin, cross, grow, minus, rect, union } from './skin.mjs';

export const GLASS = { c: '#10171c', r: 0.04, k: KIND.glass }, FARGLASS = { c: '#161d23', r: 0.12 };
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
  /* the floor and the ceiling of the saloon from z0 to z1, the light strips under it, the rails with their loops */
  saloon(z0, z1, y0, y1, { floor = L.floor, strips = 0.42, loops = true, half = null } = {}) {
    const M = this.M, w = (half || this.S.half(1.2)) - 0.045, wt = Math.min(w, this.S.half(this.S.hy(y1)) - 0.02);
    M.flat([[-w, y0, z0], [-w, y0, z1], [w, y0, z1], [w, y0, z0]], floor); M.flat([[-wt, y1, z1], [-wt, y1, z0], [wt, y1, z0], [wt, y1, z1]], L.ceil);
    for (const s of [-1, 1]) { M.box(L.strip, [s * strips, y1 - 0.012, (z0 + z1) / 2], [0.14, 0.03, z1 - z0 - 0.5], 0); if (loops) rail(M, s * 0.56, y1 - 0.22, z0 + 0.4, z1 - 0.4, Math.floor((z1 - z0) / 0.9)); }
    M.box(L.ceil, [0, y1 - 0.02, (z0 + z1) / 2], [0.34, 0.06, z1 - z0], 0.02, '+y'); return this;
  }
  /* seats in rows: [z, ry, places…] with a place = x; the people on them get their numbers in turn */
  seats(rows, y, o = {}) { for (const [z, ry, ...xs] of rows) for (const x of xs) { const h = typeof x === 'object' ? x[1] : 0, xx = typeof x === 'object' ? x[0] : x; seat(this.M, xx, y + h, z, ry, o); if (!o.empty) { this.who = (this.who || 0) + 1; person(this.M, xx, y + h, z, ry, this.who); } } return this; }
  stand(list, y) { for (const [x, z, ry] of list) { this.who = (this.who || 0) + 1; person(this.M, x, y, z, ry, this.who + 100, { stand: true }); } return this; }
  poles(list, y0, y1) { for (const [x, z] of list) pole(this.M, x, y0, y1, z); return this; }
  card(look, c, hw, hh, dir, id) { if (!this.far) card(this.M, look, c, hw, hh, dir, id); return this; }
}
export { cross, grow, minus, rect, union };
