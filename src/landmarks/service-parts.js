import { offsetRing } from '../core/util.js';
import { WALL_T } from '../buildings/warehouses.mjs';
import { FK } from './fuel-material.js';
import { K, Pen } from './fuel-mesh.js';
import { GLASS_IN, aprons, fill, holesOf, hoop, reveal, rim, ringPen, wallFace } from './fuel-parts.js';
import { LOOKS, P, TOTEMS } from './service-looks.js';

/* ---------- the car services from outside (service.js puts them into the city) ----------
   hall: the walls with their gates and glass, the bands, the boards, the roof; stand: the totems, the flagpoles and what
   else stands in the yards; more: what only one house has. The looks: service-looks.js. All of it over the level of the
   floor its caller has set (fuel-mesh.js level). */
const DARK = P('#24272a', 0.5), STEEL = K('#a9adb0', FK.metal, 0.35), WHITE = P('#eceeed'), CONC = K('#a9a69e', FK.conc), DECK = K('#63676a', FK.roof), YELLOW = P('#e3b51c', 0.5), BLACK = P('#17191c', 0.5), FAR = K('#ffffff', FK.far), PANE = P('#1a2228', 0.07);
const wallPen = (B, p, w) => { const q = p.wall(w); return Object.assign(new Pen(B, q.x, q.z, q.ux, q.uz, q.nx, q.nz), { L: q.L }); };

// a sheet between two gables over the box s0 … v1: its ridge runs along the longer side
function gable(F, s0, s1, v0, v1, y, rise, k, wall, o = 0.35) {
  const along = s1 - s0 >= v1 - v0, m = along ? (v0 + v1) / 2 : (s0 + s1) / 2, half = along ? (v1 - v0) / 2 : (s1 - s0) / 2, a0 = (along ? s0 : v0) - o, a1 = (along ? s1 : v1) + o, l = Math.hypot(half, rise), low = o * rise / half, T = l + o * l / half;
  const Q = (a, c, h) => (along ? [a, c, h] : [c, a, h]), N = (c, h) => (along ? [0, c, h] : [c, 0, h]);
  for (const q of [-1, 1]) {
    const e = m + q * (half + o), C = [Q(a0, e, y - low), Q(a1, e, y - low), Q(a1, m, y + rise), Q(a0, m, y + rise)], UV = [[a0, 0], [a1, 0], [a1, T], [a0, T]];
    F.face(C, N(q * rise / l, half / l), k, UV); F.face(C.map(([a, b, h]) => [a, b, h - 0.07]), N(-q * rise / l, -half / l), k, UV);
    F.face([Q(a0, e, y - low - 0.12), Q(a1, e, y - low - 0.12), Q(a1, e, y - low + 0.01), Q(a0, e, y - low + 0.01)], N(q, 0), DARK);
  }
  for (const [a, q] of [[along ? s0 : v0, -1], [along ? s1 : v1, 1]]) {
    F.face([Q(a, m - half, y), Q(a, m + half, y), Q(a, m, y + rise)], along ? [q, 0, 0] : [0, q, 0], wall, [[m - half, y], [m + half, y], [m, y + rise]]);
    const e = a + q * o; for (const s of [-1, 1]) F.face([Q(e, m + s * (half + o), y - low - 0.12), Q(e, m, y + rise - 0.12), Q(e, m, y + rise + 0.01), Q(e, m + s * (half + o), y - low + 0.01)], along ? [q, 0, 0] : [0, q, 0], DARK);
  }
  F.rod(Q(a0, m, y + rise + 0.02), Q(a1, m, y + rise + 0.02), 0.08, k, 8, true);
}
// windows with nothing behind them: dark panes in frames that stand a little out of the wall
function blind(W, [, a, b, y0, y1, n, wide], frame) {
  const step = (b - a) / n; for (let i = 0; i < n; i++) {
    const m = a + step * (i + 0.5), h = (wide || step - 0.24) / 2, s0 = m - h, s1 = m + h; for (const [p, q, c, d] of [[s0 - 0.07, s0, y0, y1], [s1, s1 + 0.07, y0, y1], [s0 - 0.07, s1 + 0.07, y0 - 0.07, y0], [s0 - 0.07, s1 + 0.07, y1, y1 + 0.07], [m - 0.03, m + 0.03, y0, y1]]) W.box(p, q, 0, 0.05, c, d, frame, 'blrtd');
    W.face([[s0, 0.02, y0], [s1, 0.02, y0], [s1, 0.02, y1], [s0, 0.02, y1]], [0, 1, 0], PANE);
  }
}

/* ---- a hall ---- */
function hall(B, FARS, p, lamp) {
  const Q = LOOKS[p.key], r = Float32Array.from(p.outer), n = r.length >> 1, top = p.h, E = p.frame, uv = (x, z) => [(x - E.A[0]) * E.ux + (z - E.A[1]) * E.uz, (x - E.A[0]) * E.vx + (z - E.A[1]) * E.vz];
  for (let i = 0; i < n; i++) {
    const W = ringPen(B, r, i); if (W.L < 0.03) continue; const H = holesOf(p, i);
    // of boards that lie level the pattern turns with them
    const F = Q.turn ? Object.assign(Object.create(Pen.prototype), W, { face(P4, nn, k, T, g) { return Pen.prototype.face.call(this, P4, nn, k, k === Q.wall && T ? T.map(([a, b]) => [b * 0.8, a]) : T, g); } }) : W;
    wallFace(F, W.L, -1.6, top, H, (s, y) => (y < 0.35 ? Q.plinth : Q.wall), [], 1); { let s = 0; for (const h of [...H.filter(h => h.y0 < 0.3), { a: W.L, b: W.L }]) { if (h.a - s > 0.02) W.box(s, h.a, 0, 0.03, -1.6, 0.35, Q.plinth, 'blrt'); s = Math.max(s, h.b); } }
    for (const h of H) {
      reveal(W, h, 0, h.gate ? -WALL_T : -GLASS_IN, h.gate ? CONC : Q.frame, h.w && h.y0 > 0.3 ? Q.frame : null);
      const f = new Pen(FARS, W.x, W.z, W.ux, W.uz, W.vx, W.vz); f.face([[h.a, -GLASS_IN + 0.02, h.y0], [h.b, -GLASS_IN + 0.02, h.y0], [h.b, -GLASS_IN + 0.02, h.y1], [h.a, -GLASS_IN + 0.02, h.y1]], [0, 1, 0], FAR, [[h.a, h.y0], [h.b, h.y0], [h.b, h.y1], [h.a, h.y1]]);
      if (h.d) W.face([[h.a, 0, 0.001], [h.b, 0, 0.001], [h.b, -WALL_T, 0.001], [h.a, -WALL_T, 0.001]], [0, 0, 1], CONC, [[h.a, 0], [h.b, 0], [h.b, WALL_T], [h.a, WALL_T]]);
      if (h.gate) {   // its frame, the guards at its foot, the leaf rolled up under the lintel, a lamp over it
        for (const s of [h.a - 0.14, h.b]) { W.box(s, s + 0.14, 0, 0.05, 0, h.y1, STEEL, 'blr'); for (let j = 0; j < 5; j++) W.box(s, s + 0.14, 0, 0.07, j * 0.22, (j + 1) * 0.22, j % 2 ? BLACK : YELLOW, 'blr'); }
        W.box(h.a - 0.14, h.b + 0.14, 0, 0.06, h.y1, h.y1 + 0.14, STEEL, 'blrtd');
        W.box(h.a, h.b, -0.3, -0.24, h.y1 - 0.34, h.y1, Q.gate, 'fbd'); W.box(h.a, h.b, -0.31, -0.23, h.y1 - 0.38, h.y1 - 0.34, BLACK, 'fbd');
        const m = (h.a + h.b) / 2; W.box(m - 0.22, m + 0.22, 0, 0.3, h.y1 + 0.2, h.y1 + 0.26, DARK, 'blrt'); W.face([[m - 0.2, 0.04, h.y1 + 0.199], [m + 0.2, 0.04, h.y1 + 0.199], [m + 0.2, 0.28, h.y1 + 0.199], [m - 0.2, 0.28, h.y1 + 0.199]], [0, 0, -1], K('#ffffff', FK.lamp, 0.8)); const [x, , z] = W.p(m, 0.7, 0); lamp(x, h.y1 + 0.1, z);
      } else if (h.d) {
        for (const s of [h.a - 0.07, h.b]) W.box(s, s + 0.07, 0, 0.03, 0, h.y1 + 0.07, Q.frame, 'blr'); W.box(h.a - 0.07, h.b + 0.07, 0, 0.03, h.y1, h.y1 + 0.07, Q.frame, 'btd'); const [x, , z] = W.p((h.a + h.b) / 2, 0.6, 0); lamp(x, 2.9, z);
      }
    }
  }
  for (const [w, a, b, y0, y1, o, k] of Q.strips) wallPen(B, p, w).box(a, b, 0, o, y0, y1, k, 'blrtd');
  for (const s of Q.blind) blind(wallPen(B, p, s[0]), s, Q.frame);
  for (const [name, w, s, y, h, o, v] of Q.signs) wallPen(B, p, w).sign('s_' + name, s, y - h / 2, y + h / 2, v || 0, 1, o);
  // the roof
  if (Q.gable) { const F = new Pen(B, E.A[0], E.A[1], E.ux, E.uz, E.vx, E.vz); fill(B, r, top, true, DECK, uv); gable(F, 0, E.L, 0, E.dep, top, Q.gable[1], Q.gable[0], Q.wall); }
  else {
    const o = Q.hang || 0.08, ek = Q.eave; hoop(B, r, top - (Q.hang ? 0.6 : 0.16), top + 0.2, o, o, ek, true); rim(B, r, 0, o, top - (Q.hang ? 0.6 : 0.16), false, ek); rim(B, r, o, -0.22, top + 0.2, true, ek); hoop(B, r, top, top + 0.2, -0.22, -0.22, ek, false, true); fill(B, offsetRing(r, -0.22), top, true, DECK, uv);
    // the fans and the hatches over it
    const F = new Pen(B, E.A[0], E.A[1], E.ux, E.uz, E.vx, E.vz), m = p.key === 'favorits-main' ? 7 : 3; for (let i = 0; i < m; i++) { const s = E.L * (E.L > E.dep ? (i + 0.7) / (m + 0.4) : 0.42 + 0.2 * (i % 2)), v = E.dep * (E.L > E.dep ? 0.55 : (i + 0.7) / (m + 0.4)); if (p.H.r && p.key === 'renault-main') continue; F.box(s - 0.6, s + 0.6, v - 0.6, v + 0.6, top, top + 0.42, i % 2 ? P('#c5c9ca', 0.45) : P('#e4e8e9', 0.2), 'fblrt'); }
  }
  aprons(B, p, Q); (MORE[p.key] || (() => {}))(B, p, Q);
}

/* ---- what only one house has ---- */
// a beam from a to b [x, z], its foot and its top at both ends [y0, y1], th thick
function beam(B, [ax, az], [bx, bz], [a0, a1], [b0, b1], th, k) {
  const l = Math.hypot(bx - ax, bz - az), F = new Pen(B, ax, az, (bx - ax) / l, (bz - az) / l), h = th / 2, up = Math.hypot(l, b1 - a1);
  for (const q of [-1, 1]) F.face([[0, q * h, a0], [l, q * h, b0], [l, q * h, b1], [0, q * h, a1]], [0, q, 0], k, [[0, a0], [l, b0], [l, b1], [0, a1]]);
  F.face([[0, -h, a1], [l, -h, b1], [l, h, b1], [0, h, a1]], [-(b1 - a1) / up, 0, l / up], k, [[0, 0], [up, 0], [up, th], [0, th]]); F.face([[0, -h, a0], [l, -h, b0], [l, h, b0], [0, h, a0]], [(b0 - a0) / up, 0, -l / up], k, [[0, 0], [up, 0], [up, th], [0, th]]);
  for (const [s, y0, y1, q] of [[0, a0, a1, -1], [l, b0, b1, 1]]) F.face([[s, -h, y0], [s, h, y0], [s, h, y1], [s, -h, y1]], [q, 0, 0], k);
}
const MORE = {
  // the frames that slope up from both ends of the glass to a pier out by the street
  'renault-main'(B, p, Q) {
    beam(B, [-1738.2, 543.4], [-1728.4, 547.1], [5, 6.35], [7.0, 8.9], 0.5, Q.wall); beam(B, [-1728.9, 546.4], [-1732.4, 533], [7.7, 8.7], [5.6, 6.35], 0.42, Q.wall);
    beam(B, [-1764.4, 523.5], [-1773.6, 523.8], [5, 6.35], [7.0, 8.9], 0.5, Q.wall); beam(B, [-1772.9, 523], [-1757.2, 512.4], [7.7, 8.7], [5.6, 6.35], 0.42, Q.wall);
  },
  // the blue canopy over both doors on yellow posts, a yellow gable over each door
  'malu-shop'(B, p) {
    const W = wallPen(B, p, 'F'), blue = K('#2b5aa6', FK.rib), y = P('#e3b51c', 0.45), a = 4.6, b = 14.8, o = 1.5; W.face([[a, 0, 3.12], [b, 0, 3.12], [b, o, 2.72], [a, o, 2.72]], [0, 0.26, 0.96], blue, [[a, 0], [b, 0], [b, o], [a, o]]); W.box(a, b, 0, o, 2.58, 2.7, y, 'blrd');
    for (const s of [6.2, 13.2]) { W.face([[s - 1.3, o + 0.02, 2.66], [s + 1.3, o + 0.02, 2.66], [s, o + 0.02, 3.42]], [0, 1, 0], y, [[0, 0], [2.6, 0], [1.3, 0.8]]); for (const q of [-1, 1]) W.face([[s + q * 1.36, o + 0.06, 2.64], [s, o + 0.06, 3.46], [s, 0, 3.46], [s + q * 1.36, 0, 2.64]], [q * 0.52, 0, 0.85], blue, [[0, 0], [1.6, 0], [1.6, 1.5], [0, 1.5]]); for (const q of [-1.15, 1.15]) W.rod([s + q, o - 0.08, -0.4], [s + q, o - 0.08, 2.6], 0.05, y, 10); }
    const N = wallPen(B, p, 'R'); for (let i = 0; i < 12; i++) N.box(5.2 + i * 0.28, 5.5 + i * 0.28, 0.02, 1, 0.1 + i * 0.27, 0.15 + i * 0.27, DARK, 'fblrtd'); N.box(8.5, 9.9, 0.02, 1, 3.35, 3.4, DARK, 'fblrtd'); for (const v of [0.04, 1]) N.rod([5.2, v, 1.1], [8.5, v, 4.35], 0.02, STEEL, 6); N.rod([8.5, 1, 4.35], [9.9, 1, 4.35], 0.02, STEEL, 6); for (const s of [8.55, 9.85]) N.rod([s, 0.96, -0.5], [s, 0.96, 4.35], 0.03, STEEL, 6);
  },
  // the posts between the panes of the long front
  'favorits-main'(B, p) { const W = wallPen(B, p, 'L'); for (let s = 0.6; s < 26; s += 2.45) W.box(s - 0.07, s + 0.07, 0, 0.1, 0, 3.5, P('#6d767b', 0.35), 'blr'); },
  'skuba-office'(B, p) { const W = wallPen(B, p, 'L'); for (const s of [14.9, 19.9]) W.rod([s, 1.2, -0.6], [s, 1.2, 2.7], 0.05, WHITE, 10); }
};

/* ---- what stands in the yards ---- */
function stand(B, o, S) {
  const F = new Pen(B, o.cx, o.cz, o.ux, o.uz), { ha, hb, ht } = o;
  if (o.k === 'totem') { const [nm, c] = TOTEMS[S.k + (o.alt ? 2 : '')]; F.box(-ha - 0.2, ha + 0.2, -hb - 0.2, hb + 0.2, -1, 0.12, CONC); F.box(-ha, ha, -hb, hb, 0.1, ht, P(c, 0.35, 0.3), 'fblrtd'); for (const q of [-1, 1]) F.sign('s_' + nm, 0, 0.3, ht - 0.03, q * hb, q, { w: 2 * ha - 0.05, glow: 0.6, rough: 0.25 }); }
  else if (o.k === 'pier') F.box(-ha, ha, -hb, hb, -1.2, ht, LOOKS['renault-main'].wall);
  else if (o.k === 'flag') { F.rod([0, 0, 0], [0, 0, ht], 0.055, WHITE, 10, false, 0.035); F.lathe(0, 0, [[0.001, ht], [0.06, ht + 0.05], [0.05, ht + 0.11], [0.001, ht + 0.14]], STEEL, 10); F.box(-0.16, 0.16, -0.16, 0.16, -0.5, 0.06, CONC); }
  else if (o.k === 'board') { for (const s of [-ha + 0.06, ha - 0.06]) F.rod([s, 0, -0.5], [s, 0, ht], 0.04, STEEL, 8, true); const h = Math.min(ht - 0.35, 2 * ha / 1.31); F.box(-ha, ha, -0.03, 0.03, ht - h, ht, WHITE, 'fblrtd'); for (const q of [-1, 1]) F.sign('s_board', 0, ht - h + 0.02, ht - 0.02, q * 0.031, q, { glow: 0.25, w: 2 * ha - 0.06 }); }
  else if (o.k === 'tyrepile') tyrePile(F, ha, hb, ht);
  else if (o.k === 'boards') {   // the frame at the gate of a yard: a sign along its top, the posters under it
    const k = P('#1f56a8', 0.45); for (const s of [-ha, ha]) F.box(s - 0.07, s + 0.07, -0.07, 0.07, -0.6, ht, k); F.box(-ha, ha, -0.05, 0.05, ht - 0.95, ht, k, 'fblrtd'); F.box(-ha + 0.1, ha - 0.1, -0.025, 0.025, 0.5, ht - 0.98, WHITE, 'fblrtd');
    for (const q of [-1, 1]) { F.sign('s_montaza', 0, ht - 0.92, ht - 0.03, q * 0.052, q, { glow: 0.2 }); F.sign('s_krasa', 0, 0.55, ht - 1.02, q * 0.027, q, { glow: 0.1, rough: 0.5 }); }
  } else if (o.k === 'leaf') { const k = K('#1f56a8', FK.rib), e = P('#1b4a92', 0.45); for (const q of [-1, 1]) F.face([[-ha, q * 0.02, 0.12], [ha, q * 0.02, 0.12], [ha, q * 0.02, ht], [-ha, q * 0.02, ht]], [0, q, 0], k, [[-ha, 0], [ha, 0], [ha, ht], [-ha, ht]]); for (const s of [-ha, ha]) F.box(s - 0.05, s + 0.05, -0.05, 0.05, -0.4, ht + 0.1, e); for (const y of [0.1, ht - 0.05]) F.box(-ha, ha, -0.03, 0.03, y, y + 0.05, e, 'fbtd'); }
}
// tyres laid on one another, from end to end
const RUBBER = P('#1b1c1e', 0.8), TREAD = P('#26282a', 0.9);
function tyre(F, s, v, y, r = 0.32, w = 0.2) { F.lathe(s, v, [[r * 0.6, y + 0.02], [r * 0.92, y], [r, y + w * 0.2], [r, y + w * 0.8], [r * 0.92, y + w], [r * 0.6, y + w - 0.02], [r * 0.58, y + w * 0.5], [r * 0.6, y + 0.02]], RUBBER, 16); F.lathe(s, v, [[r + 0.002, y + w * 0.44], [r + 0.002, y + w * 0.56]], TREAD, 16); }
function tyrePile(F, ha, hb, ht) { const r = Math.min(hb, 0.34), n = Math.max(1, Math.floor(ha / r)); for (let i = 0; i < n; i++) { const s = -ha + r + i * (2 * ha - 2 * r) / Math.max(1, n - 1), m = Math.floor(ht / 0.2) - ((i * 7) % 3 === 1 ? 1 : 0); for (let j = 0; j < m; j++) tyre(F, n > 1 ? s : 0, 0.02 * ((i + j) % 3 - 1), j * 0.2, r - 0.01); } }

export { hall, stand, tyre, tyrePile, wallPen };
