import { S } from './surface.js';
import { LOOK } from './looks.js';
import { Light, TAU } from './pen.js';
import { windowPane } from '../buildings/house-windows.js';
import { DEEP, edges, faces, isOpen, things, unityPlan, wins } from './plan.mjs';

/* ---------- the rooms of Vienības nams: walls, floors, ceilings, windows, doors, stairs, lamps ----------
   A room is what the plan has cut out of the masonry: its walls are the faces of the masonry round it (plan.mjs faces: the same
   that stop the body), so a door or a window in the plan is an opening here by itself. */
const STEEL = S('#3a332d', 'metal', 0.5), SILL = S('#e8e6de', 'gloss', 0.4), RAIL = S('#33302c', 'metal', 0.45), HAND = S('#7a4a28', 'wood', 0.7), BRASS = S('#b28a45', 'metal', 0.3), GILT = S('#b08a3e', 'metal', 0.35), OPAL = S('#fff1d8', 'lamp', 0.35), COLD = S('#f2f6ff', 'lamp', 0.4), PEARL = S('#f3efe6', 'gloss', 0.12), RADIATOR = S('#e9e8e3', 'gloss', 0.35), CORD = S('#26231f'), BLACK = S('#1b1b1d');
const cutsOf = (a, b, step, edge = 0.4) => { const L = b - a, out = [a]; if (L > 2.4 * edge) { out.push(a + edge); const n = Math.max(1, Math.round((L - 2 * edge) / step)); for (let i = 1; i <= n; i++) out.push(a + edge + (L - 2 * edge) * i / n); } out.push(b); return out; };
const uniq = l => l.sort((a, b) => a - b).filter((x, i) => !i || x - l[i - 1] > 0.003);

/* ---- the lamps ---- */
// how a lamp of a kind is drawn at (u, v), its light at the height y, the ceiling at top
const LAMP = {
  none() {},
  globe(P, u, v, y, top) { P.turn(u, v, top - 0.03, [[0.09, 0], [0.09, 0.03]], 8, BRASS); P.bar([u, v, y + 0.13], [u, v, top], 0.022, BRASS); P.turn(u, v, y - 0.17, [[0, 0], [0.1, 0.03], [0.165, 0.1], [0.18, 0.18], [0.15, 0.27], [0.07, 0.33]], 10, OPAL); },
  panel(P, u, v, y, top) { P.box(u - 0.3, u + 0.3, v - 0.3, v + 0.3, top - 0.025, top, S('#d8dadb', 'metal', 0.5), 'y+y-'); P.face([[u - 0.29, v - 0.29, top - 0.026], [u + 0.29, v - 0.29, top - 0.026], [u + 0.29, v + 0.29, top - 0.026], [u - 0.29, v + 0.29, top - 0.026]], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]], COLD); },
  strip(P, u, v, y, top) { for (const s of [-0.6, 0.6]) P.bar([u + s, v, y + 0.04], [u + s, v, top], 0.012, CORD); P.box(u - 0.75, u + 0.75, v - 0.05, v + 0.05, y, y + 0.06, S('#cfd2d3', 'metal', 0.4), 'y-'); P.face([[u - 0.74, v - 0.045, y], [u + 0.74, v - 0.045, y], [u + 0.74, v + 0.045, y], [u - 0.74, v + 0.045, y]], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]], COLD); },
  pendant(P, u, v, y, top) { P.bar([u, v, y + 0.2], [u, v, top], 0.014, CORD); P.turn(u, v, y - 0.02, [[0.2, 0], [0.16, 0.1], [0.05, 0.2], [0.025, 0.26]], 12, S('#2c3a36', 'gloss', 0.3)); P.turn(u, v, y - 0.015, [[0, 0], [0.18, 0.004]], 10, OPAL); },
  bulb(P, u, v, y, top) { P.bar([u, v, y + 0.1], [u, v, top], 0.012, CORD); P.turn(u, v, y - 0.08, [[0, 0], [0.045, 0.03], [0.05, 0.07], [0.022, 0.14], [0.02, 0.19]], 8, S('#ffc987', 'lamp', 0.7)); },
  spots(P, u, v, y, top) { P.box(u - 1.2, u + 1.2, v - 0.015, v + 0.015, top - 0.06, top - 0.03, BLACK); for (const s of [-0.8, 0, 0.8]) for (const w of [-1, 1]) { P.bar([u + s, v, top - 0.06], [u + s, v + 0.12 * w, top - 0.24], 0.075, BLACK, 6); P.face([[u + s - 0.035, v + 0.1 * w, top - 0.25], [u + s + 0.035, v + 0.1 * w, top - 0.25], [u + s + 0.035, v + 0.15 * w, top - 0.236], [u + s - 0.035, v + 0.15 * w, top - 0.236]], [0, 0.3 * w, -0.95], [[0, 0], [1, 0], [1, 1], [0, 1]], OPAL); } },
  round(P, u, v, y, top) { P.turn(u, v, top - 0.09, [[0.27, 0], [0.3, 0.04], [0.3, 0.09]], 14, S('#e9e4d4', 'gloss', 0.4)); P.turn(u, v, top - 0.12, [[0, 0], [0.16, 0.012], [0.25, 0.04]], 14, OPAL); },
  // crystal: two crowns of candles on curved arms, strings of beads between them, drops of glass under them
  crystal(P, u, v, y, top) {
    const G = S('#e6ecef', 'metal', 0.1), W = S('#f4f0e6', 'gloss', 0.15); P.bar([u, v, y + 0.3], [u, v, top], 0.016, W); P.turn(u, v, top - 0.07, [[0.03, 0], [0.11, 0.04], [0.12, 0.07]], 10, W); P.turn(u, v, y - 0.4, [[0, 0], [0.03, 0.04], [0.055, 0.09], [0.02, 0.17], [0.075, 0.3], [0.025, 0.42], [0.05, 0.58], [0.015, 0.72]], 8, G);
    for (const [n, r, h] of [[10, 0.62, 0], [6, 0.36, 0.3]]) for (let i = 0; i < n; i++) {
      const at = (q, z, o = 0) => { const a = (i + o) * TAU / n + h; return [u + Math.cos(a) * q, v + Math.sin(a) * q, y + h + z]; }; P.bar(at(0.03, -0.04), at(r * 0.4, -0.17), 0.011, W, 4); P.bar(at(r * 0.4, -0.17), at(r * 0.8, -0.17), 0.011, W, 4); P.bar(at(r * 0.8, -0.17), at(r, -0.05), 0.011, W, 4);
      P.turn(...at(r, -0.05), [[0.008, 0], [0.036, 0.018], [0.036, 0.024]], 6, G); P.turn(...at(r, -0.03), [[0.009, 0], [0.009, 0.075]], 5, W); P.turn(...at(r, 0.045), [[0.005, 0], [0.015, 0.022], [0, 0.07]], 5, OPAL);
      for (const [q, z, o] of [[r, -0.16, 0], [r * 0.8, -0.27, 0], [r * 0.98, -0.12, 0.25], [r * 0.96, -0.15, 0.5], [r * 0.98, -0.12, 0.75], [r * 0.5, -0.27, 0.5]]) P.turn(...at(q, z, o), [[0, 0], [0.014, 0.03], [0, 0.08]], 4, G);
    }
  },
  // the concert hall: a hoop of brass with candles under a rosette in the shape of a star
  ring(P, u, v, y, top) {
    const W = S('#f2f0ea'); for (let i = 0; i < 16; i++) { const a = i * TAU / 16, b = (i + 0.5) * TAU / 16, c = (i + 1) * TAU / 16, r = i % 2 ? 1.55 : 1.1, p = (q, t, h) => [u + Math.cos(t) * q, v + Math.sin(t) * q, top - h]; for (const [m, e] of [[a, -1], [c, 1]]) { const A = p(0.1, b, 0.2), T = p(r, b, 0.03), E = p(0.62, m, 0.02), x = (m + b) / 2; P.face([A, T, E], [Math.cos(x) * 0.12 - e * Math.sin(x) * 0.35, Math.sin(x) * 0.12 + e * Math.cos(x) * 0.35, -0.92], [[0, 0], [1, 0], [0, 1]], W); } }
    P.bar([u, v, y + 0.5], [u, v, top - 0.15], 0.035, BRASS); P.turn(u, v, y + 0.35, [[0.02, 0], [0.12, 0.1], [0.06, 0.22], [0.14, 0.36], [0.02, 0.5]], 8, BRASS); const R = 1.35, n = 24, at = (a, r, h) => [u + Math.cos(a) * r, v + Math.sin(a) * r, y + h];
    for (let i = 0; i < n; i++) { const a = i * TAU / n, b = (i + 1) * TAU / n; for (const h of [0, 0.12]) P.bar(at(a, R, h), at(b, R, h), 0.03, BRASS); P.bar(at(a, R, 0), at(b, R, 0.12), 0.015, BRASS); P.turn(...at(a, R, 0.13), [[0.016, 0], [0.016, 0.16]], 5, S('#f5f0e2')); P.turn(...at(a, R, 0.29), [[0.012, 0], [0.034, 0.04], [0, 0.13]], 5, OPAL); if (i % 4 === 0) { P.bar(at(a, R, 0.06), at(a, 0.06, 0.5), 0.022, BRASS); P.bar(at(a, R, 0.06), at(a, 0.06, 1.7), 0.014, BRASS); } }
  }
};
// the lamps of a room: a grid of them over each of its parts
function lampsOf(room, look) {
  if (look.lamp === 'none') return []; const out = [], st = room.stairs;
  if (st) { const top = room.y1; for (let k = 0; k < st.levels.length; k++) { const y = k + 1 < st.levels.length ? st.levels[k + 1] - 0.22 : top, a = st.a + st.dir * (st.L0 - 0.5), c = (st.c0 + st.c1) / 2; out.push({ p: st.ax === 'u' ? [a, c, y - 0.32] : [c, a, y - 0.32], top: y, i: 3.4, kind: 'globe' }); } const b = st.a + st.dir * (st.L0 + st.run + st.L1 / 2), c = (st.c0 + st.c1) / 2; out.push({ p: st.ax === 'u' ? [b, c, top - 0.5] : [c, b, top - 0.5], top, i: 4, kind: 'globe' }); return out; }
  for (const a of room.parts) { const n = Math.max(1, Math.round((a.u1 - a.u0) / look.pitch)), m = Math.max(1, Math.round((a.v1 - a.v0) / look.pitch)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u = a.u0 + (a.u1 - a.u0) * (i + 0.5) / n, v = a.v0 + (a.v1 - a.v0) * (j + 0.5) / m; if (!a.box && !isOpen(u, v, a.y1 - 0.1, false)) continue; out.push({ p: [u, v, a.y1 - look.drop], top: a.y1, i: look.i, kind: look.lamp }); } }
  return out;
}
const winsOf = id => wins.filter(w => w.room === id);
function lightOf(room, more = []) {
  const look = LOOK[room.look], lamps = [...lampsOf(room, look), ...more];
  return new Light(room, winsOf(room.id).map(w => ({ p: [w.u - w.nu * w.t, w.v - w.nv * w.t, (w.y0 + w.y1) / 2], n: [-w.nu, -w.nv], area: w.w * (w.y1 - w.y0) * 0.85 })), lamps, look.warm);
}

/* ---- walls, floors, ceilings ---- */
const COVE = { 1: [[0, 0.14], [0.03, 0.14], [0.04, 0.09], [0.1, 0.03], [0.1, 0]], 2: [[0, 0.52], [0.06, 0.52], [0.06, 0.44], [0.13, 0.42], [0.18, 0.28], [0.3, 0.15], [0.46, 0.1], [0.46, 0.05], [0.52, 0.05], [0.52, 0]] };
// where the walls of a room stand on its floor (or meet its ceiling): [[p, q], …], for the dark along them
function* shell(P, room, light, o = {}) {
  const look = LOOK[room.look], foot = [], head = [], put = [], skirt = o.skirt || S(look.floor.i > 5 || look.floor.i === 3 ? '#6f675c' : '#7c5330', 'gloss', 0.5);
  for (const a of room.parts) for (const [p, q, n] of edges(a.ring)) for (const c of faces(p, q, n, a.y0, a.y1)) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], at = s => [p[0] + t[0] * s, p[1] + t[1] * s]; put.push({ a, c, n, t, at, L }); if (c.y0 < a.y0 + 0.01) foot.push([at(c.s0), at(c.s1)]); if (c.y1 > a.y1 - 0.01) head.push([at(c.s0), at(c.s1)]); }
  const near = (l, u, v) => { let d = 9; for (const [p, q] of l) { const x = q[0] - p[0], z = q[1] - p[1], t = Math.max(0, Math.min(1, ((u - p[0]) * x + (v - p[1]) * z) / (x * x + z * z || 1))); d = Math.min(d, Math.hypot(u - p[0] - x * t, v - p[1] - z * t)); } return d; };
  for (const { a, c, n, t, at, L } of put) {
    const ys = [c.y0, c.y1], cut = y => { if (y > c.y0 + 0.01 && y < c.y1 - 0.01) ys.push(y); }, N = [-n[0], -n[1], 0]; if (c.s1 - c.s0 < 0.004) continue;
    for (const y of cutsOf(a.y0, a.y1, 1.6, 0.45)) cut(y); if (!o.bare) cut(a.y0 + 0.09); if (look.dado) { cut(a.y0 + look.dado[0]); cut(a.y0 + look.dado[0] + 0.05); } for (const [y] of o.bands || []) cut(y);
    const ss = [c.s0, c.s1]; for (const s of cutsOf(0, L, 1.6)) if (s > c.s0 + 0.02 && s < c.s1 - 0.02) ss.push(s); uniq(ss); const Y = uniq(ys), X = uniq(ss);
    P.room(light, (u, v, y) => { const s = (u - at(0)[0]) * t[0] + (v - at(0)[1]) * t[1]; return (1 - 0.35 * Math.exp((a.y0 - y) / 0.22)) * (1 - 0.3 * Math.exp((y - a.y1) / 0.3)) * (1 - 0.28 * Math.exp(-Math.max(0, Math.min(s, L - s)) / 0.3)); });
    for (let j = 0; j + 1 < Y.length; j++) {
      const m = (Y[j] + Y[j + 1]) / 2, h = m - a.y0, band = (o.bands || []).filter(b => m > b[0]).pop(), dado = look.dado && h < look.dado[0] + 0.05, k = h < 0.09 && !o.bare ? skirt : band ? band[1] : dado ? h > look.dado[0] ? o.cap || S('#cfc6b2', 'gloss', 0.5) : look.dado[1] : look.wall, turn = dado && look.dado[2];
      for (let i = 0; i + 1 < X.length; i++) { const A = at(X[i]), B = at(X[i + 1]), T = [[X[i], Y[j]], [X[i + 1], Y[j]], [X[i + 1], Y[j + 1]], [X[i], Y[j + 1]]]; P.face([[...A, Y[j]], [...B, Y[j]], [...B, Y[j + 1]], [...A, Y[j + 1]]], N, turn ? T.map(([x, y]) => [y, x]) : T, k); }
    }
    if (look.crown && c.y1 > a.y1 - 0.01 && c.y1 - c.y0 > 0.6) cove(P, a, c, n, t, at, L, COVE[look.crown], o.crown || S('#f1eee4', 'gloss', 0.6));
  }
  yield;
  for (const a of room.parts) for (const up of [true, false]) {
    if (up && o.noFloor) continue; const y = up ? a.y0 : a.y1, list = up ? foot : head; P.room(light, (u, v) => 1 - 0.4 * Math.exp(-near(list, u, v) / 0.35)); plane(P, a, y, up, up ? look.floor : look.ceil); yield;
  }
}
// the level face of a void, cut into a grid (and to its outline)
function plane(P, a, y, up, k) {
  const us = uniq([...cutsOf(a.u0, a.u1, 1.6), ...a.ring.map(p => p[0])]), vs = uniq([...cutsOf(a.v0, a.v1, 1.6), ...a.ring.map(p => p[1])]), n = [0, 0, up ? 1 : -1];
  for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
    let R = [[us[i], vs[j]], [us[i + 1], vs[j]], [us[i + 1], vs[j + 1]], [us[i], vs[j + 1]]]; if (!a.box) R = clip(a.ring, R); if (R.length < 3) continue; P.face(R.map(p => [...p, y]), n, R, k);
  }
}
// what of the ring lies in a cell of the grid (its corners lie on the lines of the grid: what is left is convex)
function clip(ring, cell) {
  const [a, , c] = cell; let R = ring.map(p => p.slice());
  for (const [k, lim, s] of [[0, a[0], 1], [0, c[0], -1], [1, a[1], 1], [1, c[1], -1]]) { const out = []; R.forEach((p, i) => { const q = R[(i + 1) % R.length], x = (p[k] - lim) * s, y = (q[k] - lim) * s; if (x >= -1e-9) out.push(p); if ((x < -1e-9) !== (y < -1e-9)) { const t = x / (x - y); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); R = out; if (!R.length) break; }
  R = R.filter((p, i) => Math.hypot(p[0] - R[(i + 1) % R.length][0], p[1] - R[(i + 1) % R.length][1]) > 1e-4); const area = R.reduce((s, p, i) => { const q = R[(i + 1) % R.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0); return Math.abs(area) < 1e-4 ? [] : R;
}
// the moulding between a wall and the ceiling: its profile [out from the wall, under the ceiling], mitred in the corners
function cove(P, a, c, n, t, at, L, prof, k) {
  const end = (s, way) => { const [u, v] = at(s + way * 0.05), y = a.y1 - 0.05, inn = isOpen(u - n[0] * 0.05, v - n[1] * 0.05, y, false); return !inn ? -1 : isOpen(u + n[0] * 0.05, v + n[1] * 0.05, y, false) ? 1 : 0; }, e0 = end(c.s0, -1), e1 = end(c.s1, 1);
  const pt = (s, e, [d, h]) => { const [u, v] = at(s + e * d); return [u - n[0] * d, v - n[1] * d, a.y1 - h]; };
  for (let i = 0; i + 1 < prof.length; i++) { const [p, q] = [prof[i], prof[i + 1]], dx = q[0] - p[0], dy = p[1] - q[1], l = Math.hypot(dx, dy) || 1, N = [-n[0] * dy / l, -n[1] * dy / l, -dx / l]; P.face([pt(c.s0, -e0, p), pt(c.s1, e1, p), pt(c.s1, e1, q), pt(c.s0, -e0, q)], N, [[c.s0, p[1]], [c.s1, p[1]], [c.s1, q[1]], [c.s0, q[1]]], k); }
}

/* ---- the pictures on the walls: none is in the plan, they hang where a wall is free ---- */
const FRAME = { small: ['canvas', GILT, 1.5, 1.05, 2.4], mirror: ['canvas', GILT, 1.1, 1.4, 3.4], gallery: ['canvas', GILT, 1.3, 0.95, 3], lounge: ['canvas', BRASS, 0.9, 0.7, 2.6], tradition: ['canvas', HAND, 0.8, 0.6, 2.2], media: ['photo', S('#1b1b1d'), 1.3, 0.85, 1.9], corridor: ['photo', HAND, 0.7, 0.52, 4.6], foyer2: ['photo', BRASS, 0.75, 1, 2.6], konc: ['photo', BRASS, 0.8, 1.1, 2.8], class: ['photo', HAND, 0.8, 0.6, 3.4], office: ['photo', HAND, 0.6, 0.45, 3], library: ['photo', HAND, 0.8, 0.6, 5], usa: ['photo', S('#1b1b1d'), 0.8, 0.6, 1.7], cafe: ['photo', HAND, 0.55, 0.7, 1.7], bar: ['photo', GILT, 0.5, 0.65, 1.3], radio: ['photo', HAND, 0.8, 0.6, 2.4] };
function* pictures(P, room, light) {
  const f = FRAME[room.id] || FRAME[room.look]; if (!f) return; const [kind, k, w, h, pitch] = f, y = room.y0 + (h > 0.9 ? 1.35 : 1.5), m = y + h / 2; let i = Math.round(room.y0 * 7);
  for (const a of room.parts) for (const [p, q, n] of edges(a.ring)) for (const c of faces(p, q, n, a.y0, a.y1)) {
    if (c.y0 > y - 0.1 || c.y1 < y + h + 0.1) continue; const L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], s0 = c.s0 + (c.s0 < 0.02 ? 0.4 : 1.15), s1 = c.s1 - (c.s1 > L - 0.02 ? 0.4 : 1.15), N = Math.floor((s1 - s0 - w) / pitch) + 1; if (s1 - s0 < w) continue;
    for (let j = 0; j < N; j++) {
      const s = (s0 + s1) / 2 + (j - (N - 1) / 2) * pitch, at = (x, d, z) => [p[0] + t[0] * (s + x) - n[0] * d, p[1] + t[1] * (s + x) - n[1] * d, z], A = at(-w / 2 - 0.05, 0.02, 0), B = at(w / 2 + 0.05, 0.9, 0), box = (x0, x1, d0, d1, z0, z1, q2, no) => { const C = at(x0, d0, 0), D = at(x1, d1, 0); P.box(Math.min(C[0], D[0]), Math.max(C[0], D[0]), Math.min(C[1], D[1]), Math.max(C[1], D[1]), z0, z1, q2, no); };
      i += 37; if (things.some(o => !o.soft && o.y1 > y - 0.1 && o.y0 < y + h && o.u0 < Math.max(A[0], B[0]) && o.u1 > Math.min(A[0], B[0]) && o.v0 < Math.max(A[1], B[1]) && o.v1 > Math.min(A[1], B[1]))) continue;
      P.small(...at(0, 0.25, m), i); const e = 0.045; for (const [x0, x1, z0, z1] of [[-w / 2 - e, w / 2 + e, y - e, y], [-w / 2 - e, w / 2 + e, y + h, y + h + e], [-w / 2 - e, -w / 2, y, y + h], [w / 2, w / 2 + e, y, y + h]]) box(x0, x1, 0, 0.035, z0, z1, k);
      const flip = (n[0] * t[1] - n[1] * t[0]) < 0, U0 = flip ? 1 : 0, U1 = 1 - U0; P.face([at(-w / 2, 0.02, y), at(w / 2, 0.02, y), at(w / 2, 0.02, y + h), at(-w / 2, 0.02, y + h)], [-n[0], -n[1], 0], [[U0, 0], [U1, 0], [U1, 1], [U0, 1]], S('#c9b89a', kind)); P.free(); yield;
    }
  }
}

/* ---- the windows: what is behind the wall of the street (src/landmarks/unity-house.js draws it up to the glass) ---- */
const PLAN = unityPlan(), GLASS = new Map(PLAN.wins.map(p => [p.w, p]));
function window1(P, panes, room, light, w) {
  const look = LOOK[room.look], z = GLASS.get(w), tu = -w.nv, tv = w.nu, h = w.w / 2, at = (s, d, y) => [w.u + tu * s - w.nu * d, w.v + tv * s - w.nv * d, y], In = [-w.nu, -w.nv, 0], side = [tu, tv, 0], wall = look.wall; P.room(light); P.seed(Math.abs(w.c * 7 + w.y0));
  const quad = (pts, n, k) => P.face(pts, n, [[0, 0], [1, 0], [1, 1], [0, 1]], k), box = (s0, s1, d0, d1, y0, y1, k, no = '') => { const A = at(s0, d0, 0), B = at(s1, d1, 0); P.box(Math.min(A[0], B[0]), Math.max(A[0], B[0]), Math.min(A[1], B[1]), Math.max(A[1], B[1]), y0, y1, k, no); }, slant = w.ax === null;
  // the reveals from the glass to the face of the room
  quad([at(-h, DEEP, w.y0), at(-h, w.t, w.y0), at(-h, w.t, w.y1), at(-h, DEEP, w.y1)], side, wall); quad([at(h, DEEP, w.y0), at(h, w.t, w.y0), at(h, w.t, w.y1), at(h, DEEP, w.y1)], side.map(x => -x), wall);
  quad([at(-h, DEEP, w.y1), at(h, DEEP, w.y1), at(h, w.t, w.y1), at(-h, w.t, w.y1)], [0, 0, -1], wall); quad([at(-h, DEEP, w.y0), at(h, DEEP, w.y0), at(h, w.t, w.y0), at(-h, w.t, w.y0)], [0, 0, 1], SILL);
  // the bars of steel, seen from the street in its light too
  const day = 0.55; P.small(...at(0, w.t + 0.3, (w.y0 + w.y1) / 2), 3); P.cube = P.cube.map(([d, l]) => [Math.max(d, day), l]);
  const bar = (s0, s1, y0, y1) => { if (!slant) return box(s0, s1, DEEP - 0.045, DEEP + 0.035, y0, y1, STEEL); for (const [d, n] of [[DEEP - 0.04, 1], [DEEP + 0.03, -1]]) quad([at(s0, d, y0), at(s1, d, y0), at(s1, d, y1), at(s0, d, y1)], In.map(x => -x * n), STEEL); }, [n, m] = w.grid, e = 0.05, cw = (w.w - 2 * e) / n, ch = (w.y1 - w.y0 - 2 * e) / m;
  for (const s of [-1, 1]) bar(s < 0 ? -h : h - e, s < 0 ? -h + e : h, w.y0, w.y1); bar(-h + e, h - e, w.y0, w.y0 + e); bar(-h + e, h - e, w.y1 - e, w.y1); for (let i = 1; i < n; i++) bar(-h + e + cw * i - 0.02, -h + e + cw * i + 0.02, w.y0 + e, w.y1 - e); for (let j = 1; j < m; j++) bar(-h + e, h - e, w.y0 + e + ch * j - 0.02, w.y0 + e + ch * j + 0.02);
  P.free(); if (z) { z.tint = STEEL.c; windowPane(panes, PLAN, z, null); } if (w.round) return ring(P, at, w, In, wall); if (slant) return;
  const y = room.y0, low = w.y0 - y; if (w.look !== 'shop' && low > 0.5) box(-h - 0.06, h + 0.06, w.t - 0.02, w.t + 0.13, w.y0 - 0.035, w.y0, SILL, 'y-');
  // a radiator under it, the curtains
  if (low > 0.75 && low < 1.1 && w.look === 'steel' && w.w > 1.2) { const n = 11; P.small(...at(0, w.t + 0.3, y + 0.5), 1); for (let i = 0; i < n; i++) { const s = -0.55 + 0.1 * i; box(s, s + 0.075, w.t + 0.03, w.t + 0.11, y + 0.14, w.y0 - 0.14, RADIATOR, 'y-'); } P.free(); }
  if (room.look === 'concert') { P.small(...at(0, w.t + 0.4, w.y1 - 1), 40); pelmet(P, at, h + 0.12, w.t + 0.1, w.y1 + 0.18, S('#a9772c', 'cloth', 0.5), -In[0], -In[1]); P.free(); }
  else if (room.look === 'small' || room.look === 'mirror') { const k = room.look === 'small' ? S('#c79a2e', 'cloth', 0.6) : S('#8f2f33', 'cloth', 0.6); P.small(...at(0, w.t + 0.4, (w.y0 + w.y1) / 2), 11); for (const s of [-1, 1]) folds(P, at, s * (h + 0.42), s * (h - 0.12), w.t + 0.1, room.y0 + 0.04, w.y1 + 0.3, k); folds(P, at, -h - 0.42, h + 0.42, w.t + 0.16, w.y1 - 0.12, w.y1 + 0.34, k); P.free(); }
  else if (['office', 'digital', 'class', 'radio'].includes(room.look)) { P.small(...at(0, w.t + 0.4, (w.y0 + w.y1) / 2), 2); const f = 0.2 + 0.5 * Math.abs(Math.sin(w.c * 5.1 + w.y0)); box(-h + 0.02, h - 0.02, DEEP + 0.06, DEEP + 0.065, w.y1 - (w.y1 - w.y0) * f, w.y1, S('#d9d5c6', 'cloth', 0), 'y+y-u' + (w.nu ? '' : '-')); P.free(); }
}
// a curtain: a wavy sheet across s0 … s1 at the depth d, from y0 to y1, seen from both sides
function folds(P, at, s0, s1, d, y0, y1, k) {
  const L = Math.abs(s1 - s0), n = Math.max(4, Math.round(L / 0.09)), g = i => [s0 + (s1 - s0) * i / n, d + (i % 2 ? 0.045 : 0)]; for (let i = 0; i < n; i++) { const [a, da] = g(i), [b, db] = g(i + 1), A = at(a, da, y0), B = at(b, db, y0), x = B[0] - A[0], z = B[1] - A[1], l = Math.hypot(x, z); for (const s of [1, -1]) P.face([A, B, at(b, db, y1), at(a, da, y1)], [s * z / l, -s * x / l, 0], [[i * 0.09, y0], [i * 0.09 + 0.09, y0], [i * 0.09 + 0.09, y1], [i * 0.09, y1]], k); }
}
// the ochre cloth over a tall window, its lower edge falling to a point
function pelmet(P, at, h, d, y1, k, nu, nv) { const E = [[-h, 1.35], [-h * 0.55, 1.2], [-h * 0.25, 1.35], [0, 1.6], [h * 0.25, 1.35], [h * 0.55, 1.2], [h, 1.35]]; for (let i = 0; i + 1 < E.length; i++) { const [a, p] = E[i], [b, q] = E[i + 1]; for (const s of [1, -1]) P.face([at(a, d, y1 - p), at(b, d, y1 - q), at(b, d, y1), at(a, d, y1)], [-nu * s, -nv * s, 0], [[a, 0], [b, 0], [b, 1], [a, 1]], k); } }
// round a round window: the wall fills the corners of the opening
function ring(P, at, w, In, wall) {
  const r = 0.47, h = w.w / 2, m = (w.y0 + w.y1) / 2, n = 24; P.free();
  for (let i = 0; i < n; i++) { const a = i * TAU / n, b = (i + 1) * TAU / n, c = q => at(Math.cos(q) * r, w.t, m + Math.sin(q) * r), g = (q, d) => at(Math.cos(q) * r, d, m + Math.sin(q) * r), o = q => { const k = h / Math.max(Math.abs(Math.cos(q)), Math.abs(Math.sin(q))); return at(Math.cos(q) * k, w.t, m + Math.sin(q) * k); }, x = (a + b) / 2, T = at(1, 0, 0), O = at(0, 0, 0), N = [-(T[0] - O[0]) * Math.cos(x), -(T[1] - O[1]) * Math.cos(x), -Math.sin(x)], uv = [[0, 0], [1, 0], [1, 1], [0, 1]]; P.face([c(a), c(b), o(b), o(a)], In, uv, wall); P.face([g(a, DEEP), g(b, DEEP), g(b, w.t), g(a, w.t)], N, uv, wall); }
}

/* ---- the doors ---- */
const LEAVES = { bronze: [S('#4a3626', 'wood', 0.6), BRASS], street: [S('#4e3524', 'wood', 0.4), BRASS], wood: [S('#8a5a30', 'wood', 0.5), BRASS], velvet: [S('#5c2320', 'wood', 0.5), GILT], dark: [S('#2c1712', 'wood', 0.6), BRASS], glass: [S('#3d4043', 'metal', 0.45), S('#b9bcbe', 'metal', 0.25)] };
const free = (a0, a1, b0, b1, y) => !things.some(t => !t.soft && t.u0 < a1 && t.u1 > a0 && t.v0 < b1 && t.v1 > b0 && t.y0 < y + 2 && t.y1 > y + 0.05);
function door1(P, panes, d, lightAt) {
  const X = (s, c) => (d.ax === 'u' ? [s, c] : [c, s]), h = d.w / 2, look = LEAVES[d.leaf], out = d.leaf === 'bronze' ? -1 : d.out, from = out < 0 ? d.lo + 0.3 : d.lo, to = out > 0 ? d.hi - 0.3 : d.hi, inner = -out;   // out: the side of the street, drawn with the facade (the bronze doors stand under the columns)
  const box = (s0, s1, c0, c1, y0, y1, k, no) => { const [a, b] = [X(Math.min(s0, s1), Math.min(c0, c1)), X(Math.max(s0, s1), Math.max(c0, c1))]; P.box(a[0], b[0], a[1], b[1], y0, y1, k, no); }, mid = (from + to) / 2, sides = inner ? [inner] : [-1, 1], face = s => (s > 0 ? d.hi : d.lo);
  P.room(lightAt(inner || 1)); P.small(...X(face(inner || 1) + 0.4 * (inner || 1), d.c), d.y0 + 1.3, 5);
  const jamb = look ? look[0] : S('#ddd6c4'), T = [[0, 0], [1, 0], [1, 1], [0, 1]]; if (d.y0 < 0.9 || to - from > 0.02) {
    for (const s of [-1, 1]) { const c = d.c + s * h; P.face([[...X(from, c), d.y0], [...X(to, c), d.y0], [...X(to, c), d.y1], [...X(from, c), d.y1]], [...X(0, -s), 0], T, jamb); }
    P.face([[...X(from, d.c - h), d.y1], [...X(to, d.c - h), d.y1], [...X(to, d.c + h), d.y1], [...X(from, d.c + h), d.y1]], [0, 0, -1], T, jamb); const y = d.y0 + 0.003; P.face([[...X(d.lo, d.c - h), y], [...X(d.hi, d.c - h), y], [...X(d.hi, d.c + h), y], [...X(d.lo, d.c + h), y]], [0, 0, 1], T, S('#7d7468', 'terrazzo'));
  }
  if (!look) { P.free(); return; }
  // the frame round it on the face of the wall
  for (const s of sides) { const f = face(s), g = f + s * 0.035; for (const c of [-1, 1]) box(f, g, d.c + c * h, d.c + c * (h + 0.11), d.y0, d.y1 + 0.11, jamb); box(f, g, d.c - h, d.c + h, d.y1, d.y1 + 0.11, jamb); }
  // the leaves stand open: folded back to the wall where there is room beside the door, or square to it
  const n = d.w > 1.25 ? 2 : 1, lw = d.w / n - 0.01, H = Math.min(d.y1 - d.y0, d.leaf === 'bronze' ? 2.75 : 9) - 0.01; if (d.leaf === 'bronze') { box(from, from + 0.1, d.c - h, d.c + h, d.y0 + H, d.y0 + H + 0.1, look[0]); for (let i = 1; i < 6; i++) box(from + 0.03, from + 0.07, d.c - h + d.w * i / 6 - 0.012, d.c - h + d.w * i / 6 + 0.012, d.y0 + H + 0.1, d.y1, look[0]); }
  const flat = (s, c) => { const e = d.c + c * (h + 0.05), f = d.c + c * (h + lw + 0.12), F1 = face(s); for (const q of [0.15, 0.5, 0.95]) { const x = e + (f - e) * q; if (isOpen(...X(F1 - s * 0.04, x), d.y0 + 1.2) || !isOpen(...X(F1 + s * 0.15, x), d.y0 + 1.2)) return false; } const [a, b] = [X(F1, e), X(F1 + s * 0.2, f)]; return free(Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1]), d.y0); };
  for (const c of n > 1 ? [-1, 1] : [d.c * 7 % 2 > 1 ? 1 : -1]) {
    const s = sides.find(q => flat(q, c)) ?? 0, z = s ? sides.find(q => q === s) : sides[sides.length - 1], f = face(z);
    if (s) leaf(P, panes, d, look, X, box, H, [f + z * 0.05, f + z * 0.095], d.c + c * (h + 0.02), c, lw, true);
    else { const start = Math.abs(to - from) > lw ? z > 0 ? to - lw : from + lw : f; leaf(P, panes, d, look, X, box, H, [d.c + c * (h - 0.05), d.c + c * (h - 0.005)], start, z, lw, false); }
  }
  P.free();
}
// a leaf: thin through [t0, t1], from its hinge at e, lw long the way g; along: whether it lies along the wall
function leaf(P, panes, d, [k, metal], X, box, H, [t0, t1], e, g, lw, along) {
  const y = d.y0 + 0.005, B = (a, b, y0, y1, u, v, q) => (along ? box(u, v, e + g * a, e + g * b, y0, y1, q) : box(e + g * a, e + g * b, u, v, y0, y1, q)), m = (t0 + t1) / 2, hw = Math.abs(t1 - t0) / 2;
  if (d.leaf === 'glass') { for (const [a, b, c, f] of [[0, 0.07, 0, H], [lw - 0.07, lw, 0, H], [0.07, lw - 0.07, 0, 0.16], [0.07, lw - 0.07, H - 0.08, H]]) B(a, b, y + c, y + f, m - hw, m + hw, k); B(lw - 0.12, lw - 0.09, y + 0.85, y + 1.35, m - hw - 0.04, m + hw + 0.04, metal); return; }
  B(0, lw, y, y + H, m - hw, m + hw, k); const inset = S(d.leaf === 'velvet' ? '#74302a' : d.leaf === 'wood' ? '#9a6a3b' : '#5b3f2a', 'wood', 0.5), rows = d.leaf === 'bronze' || d.leaf === 'street' || d.leaf === 'velvet' ? [[0.12, 0.8], [0.95, 1.6], [1.75, H - 0.14]] : [[0.12, 0.85], [1.02, H - 0.14]];
  for (const [a, b] of rows) if (b > a) B(0.11, lw - 0.11, y + a, y + b, m - hw - 0.012, m + hw + 0.012, inset); B(lw - 0.09, lw - 0.06, y + 0.98, y + 1.14, m - hw - 0.05, m + hw + 0.05, metal);
}

/* ---- the stairs ---- */
// set: the things of another house (src/petera/inside.js), the looks of its treads and its walls
function steps(P, room, light, { set = things, tread = LOOK[room.look].floor, side = LOOK[room.look]?.wall } = {}) {
  const st = room.stairs, X = (s, c) => { const a = st.a + st.dir * s; return st.ax === 'u' ? [a, c] : [c, a]; }, under = S('#e4dfd0'), mid = (st.c0 + st.c1) / 2, dir = st.ax === 'u' ? [st.dir, 0] : [0, st.dir], cross = st.ax === 'u' ? [0, 1] : [1, 0];
  const quad = (P4, n, k, T = [[0, 0], [1, 0], [1, 1], [0, 1]]) => P.face(P4, n, T, k); P.room(light); P.seed(9);
  for (const t of set) if (t.land === room.id || t.panel === room.id) { P.box(t.u0, t.u1, t.v0, t.v1, t.y0, t.y1, t.panel ? side : tread, t.panel ? '' : 'y-'); if (!t.panel) quad([[t.u0, t.v0, t.y0], [t.u1, t.v0, t.y0], [t.u1, t.v1, t.y0], [t.u0, t.v1, t.y0]], [0, 0, -1], under); }
  for (let k = 0; k + 1 < st.levels.length; k++) {
    const y0 = st.levels[k], y1 = st.levels[k + 1], ym = (y0 + y1) / 2, n = Math.round((ym - y0) / 0.165);
    for (const [c0, c1, lo, up] of [[st.c0, st.c0 + st.w, y0, true], [st.c1 - st.w, st.c1, ym, false]]) {
      const S0 = st.L0, r = st.run / n, h = (ym - y0) / n, s = i => (up ? S0 + r * i : S0 + st.run - r * i), f = up ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const a = s(i), b = s(i + 1), y = lo + h * (i + 1); quad([[...X(a, c0), y], [...X(a, c1), y], [...X(b, c1), y], [...X(b, c0), y]], [0, 0, 1], tread, [[a, c0], [a, c1], [b, c1], [b, c0]]); quad([[...X(a, c0), y - h], [...X(a, c1), y - h], [...X(a, c1), y], [...X(a, c0), y]], [-dir[0] * f, -dir[1] * f, 0], tread, [[c0, 0], [c1, 0], [c1, h], [c0, h]]);
        const e = up ? c1 : c0, g = up ? 1 : -1; quad([[...X(a, e), y - h - 0.28], [...X(b, e), y - 0.28], [...X(b, e), y], [...X(a, e), y]], [cross[0] * g, cross[1] * g, 0], under);
      }
      const A = s(0), B = s(n), q = Math.hypot(st.run, ym - y0); quad([[...X(A, c0), lo - 0.28], [...X(A, c1), lo - 0.28], [...X(B, c1), lo + (ym - y0) - 0.28], [...X(B, c0), lo + (ym - y0) - 0.28]], [dir[0] * f * (ym - y0) / q, dir[1] * f * (ym - y0) / q, -st.run / q], under);
      // the rail on its inner side
      const e = up ? c1 : c0, at = (t, z) => [...X(s(t * n), e), lo + (ym - y0) * t + z]; P.bar(at(0, 0.95), at(1, 0.95), 0.055, HAND, 6); P.bar(at(0, 0.5), at(1, 0.5), 0.02, RAIL); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; P.bar(at(t, 0.05), at(t, 0.95), i % 4 === 0 ? 0.035 : 0.018, RAIL); }
    }
    // round the turn, at both landings
    for (const [x, y] of [[st.L0 + st.run, ym], [st.L0, y1]]) for (const z of [0.95, 0.5]) P.bar([...X(x, mid - 0.08), y + z], [...X(x, mid + 0.08), y + z], z > 0.6 ? 0.055 : 0.02, z > 0.6 ? HAND : RAIL);
  }
  const Y = st.levels[st.levels.length - 1]; guard(P, X(st.L0, st.c0), X(st.L0, mid - 0.08), Y);
}
// a rail with bars between two points of a floor
function guard(P, a, b, y, h = 0.95) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 0.13)); P.bar([...a, y + h], [...b, y + h], 0.055, HAND, 6); for (let i = 0; i <= n; i++) { const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]; P.bar([...p, y], [...p, y + h], i % 8 ? 0.018 : 0.035, RAIL); } }

export { BRASS, GILT, HAND, LAMP, OPAL, PEARL, RAIL, STEEL, cutsOf, door1, folds, guard, lightOf, pictures, plane, shell, steps, uniq, window1, winsOf };
