import { KIT, LAMP, OPEN, h12 } from './kit.js';
import { PB, hb, pick, rnd, sh } from '../core/util.js';

/* ---------- balconies and loggias ----------
   After the street photographs of Daugavpils (Mapillary 2016–2024): a thin concrete slab, its underside stained and its
   cover fallen off along the front edge; the railing the house was built with — bars, the rays of the sixties, the
   scrolls of the fifties, the pebble panels of the nine-storey blocks — hung by many tenants with profiled steel,
   flat sheets, boards or slate, each in a colour of his own; a part glazed, in brown wood or white plastic.
   Two pens (src/buildings/kit.js): K what is seen from afar, N the small parts drawn only near the eye (the handrail and its
   posts, the frame of the glazing, a sash left open, the washing). Both stand at the wall the balcony hangs on. */
const RAILS = PB(['#5f3026', '#35503f', '#2c2d2e', '#6f7475', '#4d3526', '#3f5468']);
const SHEETS = PB(['#3f6a4c', '#dcdcd6', '#5b3c2b', '#939a9b', '#4c6883', '#cdbb93', '#6c302d', '#bdb8aa', '#7d8f6f', '#a7532f']);
const FRAMES = PB(['#5f3d28', '#e6e5df', '#7a5232', '#a9b8a4', '#9fb0b8', '#efeee9']), WHITE = hb('#f4f4f1'), ALU = hb('#c9cdce');
const PANES = { [KIT.wood7]: 7, [KIT.wood5]: 5, [KIT.pvc4]: 4, [KIT.pvc6]: 6 };   // the panes in 3 m of each glazing
const DARK = hb('#1b1e21'), STEEL = hb('#8b9092'), CREAM = hb('#e8e3d4');
const seeThrough = p => p >= KIT.boards && p <= KIT.forged;

/* How the balconies of one house were built, and what their tenants made of them. era: 'fifties' (three or four
   storeys of brick), 'sixties' (five), 'panel' (the pebble panels), 'new' (rendered, plastic windows) */
function balconyStyle(id, era, tint) {
  const r = k => rnd(id, 300 + k), old = era === 'fifties', fresh = era === 'new', panel = era === 'panel';
  const rail = old ? (r(0) < 0.42 ? KIT.forged : r(0) < 0.75 ? KIT.rays : KIT.bars) : panel ? (r(0) < 0.62 ? KIT.pebble : r(0) < 0.82 ? KIT.flat : KIT.slate) : fresh ? (r(0) < 0.55 ? KIT.conc : KIT.bars) : r(0) < 0.62 ? KIT.bars : KIT.rays;
  const paint = rail === KIT.pebble ? pick(PEBBLE, id, 301) : rail === KIT.flat ? pick(SHEETS, id, 301) : rail === KIT.slate ? hb('#d6d4cc') : rail === KIT.conc ? sh(tint, 0.94) : fresh ? hb('#3a3d40') : pick(RAILS, id, 301);
  return {
    id, rail, paint, dep: fresh ? 1.15 : old ? 0.95 : 0.92, th: fresh ? 0.16 : 0.13, console: old && r(2) < 0.8, slab: fresh ? sh(tint, 0.9) : pick(CONC, id, 303),
    clad: fresh ? 0 : old ? 0.22 : panel ? 0.14 : 0.62, own: pick(SHEETS, id, 304), glazed: r(5) * (fresh ? 0.5 : old ? 0.55 : 0.75), door: r(6) < 0.5 ? -1 : 1, plastic: fresh ? 0.9 : 0.45
  };
}
const PEBBLE = PB(['#fbf8f0', '#efe9dc', '#e2dccf', '#f3ead8']), CONC = PB(['#d6d3ca', '#c9c5bb', '#dcd8cd']);

/* What one tenant did: the piece his railing is closed with, its paint, the glazing. u: the numbers of the balcony,
   0…1 each; front: a colour photographed (the blocks of Ķīmija, src/buildings/series.js) */
function tenant(st, u, front = null) {
  const glaze = u(0) < st.glazed, clad = seeThrough(st.rail) && (u(1) < st.clad || (glaze && u(1) < 0.9));
  const fill = clad ? (u(2) < 0.58 ? KIT.sheet : u(2) < 0.82 ? KIT.flat : u(2) < 0.94 ? KIT.boards : KIT.slate) : st.rail;
  const fc = front || (!clad ? st.paint : fill === KIT.slate ? CONC[0] : u(3) < 0.45 ? st.own : SHEETS[Math.floor(u(4) * SHEETS.length)]);
  const g = !glaze ? 0 : u(5) < st.plastic ? (u(6) < 0.65 ? KIT.pvc4 : KIT.pvc6) : u(6) < 0.6 ? KIT.wood7 : KIT.wood5;
  return { fill, fc, hung: clad, glaze: g, gc: g === KIT.pvc4 ? WHITE : g === KIT.pvc6 ? (u(7) < 0.7 ? ALU : FRAMES[0]) : FRAMES[Math.floor(u(7) * FRAMES.length)] };
}

/* One balcony. o: s its middle along the wall, hw its half width, y the floor, h the storey over it, last nothing over
   it (else the slab of the next one) but, with eaves, those of a pitched roof; sides false: a loggia between side walls
   (the front only); lamp the seed of the window behind (0…255, KIT's LAMP); open a home whose inside is drawn: no inner
   faces and no glass before its windows; st, t: balconyStyle, tenant; u its numbers */
function balcony(K, N, o) {
  const { s, hw, y, st, t, u, lamp = 128, open = false, sides = true } = o, { dep, th } = o.dep ? o : st;
  const a = s - hw, b = s + hw, w = 2 * hw, u0 = u(8), top = y + 1.03, see = seeThrough(t.fill), d = t.hung || !see ? dep + 0.008 : dep - 0.035;
  // the slab: its edge, and the underside
  K.use(KIT.conc, st.slab).box(a, b, 0, dep, y - th, y, sides ? 'FLRT' : 'FT', TWO, u0 * 2, u(9));
  K.use(KIT.under, st.slab).under(a, b, 0, dep, y - th, u0, u0 + w / 3);
  // the railing, or what hangs on it: over the edge of the slab
  const y0 = t.hung || !see ? y - th * 0.55 : y + 0.02, uw = w / 2, ud = d / 2;
  K.use(t.fill, t.fc);
  K.front(a, b, y0, top, d, u0, u0 + uw);
  if (sides) { K.left(0, d, y0, top, a, u0 - ud, u0); K.right(0, d, y0, top, b, u0 + uw + ud, u0 + uw); }
  if (see || !open && !t.glaze) {   // from the other side (not before the windows of a home one looks out of)
    const e = see ? 0 : 0.03;
    K.back(a + e, b - e, y0, top, d - e, u0, u0 + uw);
    if (sides) { K.right(0, d - e, y0, top, a + e, u0 - ud, u0); K.left(0, d - e, y0, top, b - e, u0 + uw + ud, u0 + uw); }
  }
  // the glazing: whole panes, up to the slab above or its own roof
  const gt = o.last ? y + Math.min(2.53, o.h - 0.5) : y + o.h - th;
  if (t.glaze) {
    const n = PANES[t.glaze], k = Math.max(2, Math.round(w * n / 3)), q = Math.max(1, Math.round(dep * n / 3)), g0 = Math.floor(u(10) * n) / n, g1 = g0 + k / n;
    K.use(t.glaze, t.gc, lamp, LAMP + (open ? OPEN : 0));
    K.front(a, b, top, gt, d, g0, g1);
    if (sides) { K.left(0, d, top, gt, a, g0 - q / n, g0); K.right(0, d, top, gt, b, g1 + q / n, g1); }
    frame(N, o, t, a, b, d, top, gt, n, k, g0);
  } else railing(N, o, t, a, b, d, top, see);
  if (o.last && (t.glaze || !o.eaves && u(11) < 0.22)) awning(K, a, b, dep, t.glaze ? gt : y + Math.min(2.3, o.h - 0.75), u, t.glaze ? 0.06 : 0.26);
  if (N.off) return;
  N.plain(sh(st.slab, 0.55), 0.6).box(a, b, dep, dep + 0.012, y - 0.045, y + 0.012, 'FT');   // the drip strip along the edge
  if (st.console && sides) for (const c of [a + hw * 0.32, b - hw * 0.32]) bracket(N, c, dep, y - th, st);
}

// the near parts of a glazed one: the sill board, the corner posts and the top rail, one sash that stands open
function frame(N, o, t, a, b, d, top, gt, n, k, g0) {
  if (N.off) return;
  const { u, sides = true } = o, c = t.gc, e = 0.028;
  N.plain(sh(c, 0.92), 0.5).box(a - (sides ? 0.03 : 0), b + (sides ? 0.03 : 0), d, d + 0.045, top - 0.02, top + 0.018, 'FTD');
  if (sides) { N.box(a - 0.03, a, 0, d, top - 0.02, top + 0.018, 'LTD'); N.box(b, b + 0.03, 0, d, top - 0.02, top + 0.018, 'RTD'); }
  N.plain(sh(c, 0.86), 0.5);
  if (sides) { N.box(a - 0.012, a + 0.05, d - 0.05, d + 0.014, top, gt, 'FLR'); N.box(b - 0.05, b + 0.012, d - 0.05, d + 0.014, top, gt, 'FLR'); }
  N.box(a, b, d, d + 0.016, gt - 0.05, gt, 'FD');
  if (k > 2 && !o.open && u(12) < 0.3) {   // a sash turned out on its hinge, the dark of the balcony behind it
    const i = 1 + Math.floor(u(13) * (k - 2)), pw = (b - a) / k, s0 = a + i * pw + e, w = pw - 2 * e, g = g0 + i / n, an = 0.5 + 0.9 * u(14), y0 = top + 0.04, y1 = t.glaze === KIT.wood7 || t.glaze === KIT.wood5 ? gt - (gt - top) * 0.24 : gt - 0.06;
    N.plain(DARK, 0.9).front(s0, s0 + w, y0, y1, d + 0.004);
    const c1 = Math.cos(an), s1 = Math.sin(an), n0 = [-s1, c1, 0], P = [s0, d + 0.02], Q = [s0 + w * c1, d + 0.02 + w * s1], uv = [g + 0.004, g + 1 / n - 0.004, 0.01, 0.76];
    N.use(t.glaze, c, 0, 0).quad([P[0], P[1], y0], [Q[0], Q[1], y0], [Q[0], Q[1], y1], [P[0], P[1], y1], n0, uv);
    N.quad([Q[0], Q[1], y0], [P[0], P[1], y0], [P[0], P[1], y1], [Q[0], Q[1], y1], [s1, -c1, 0], [uv[1], uv[0], uv[2], uv[3]]);
  }
}

// the near parts of an open one: the handrail on its posts, and what its tenant keeps there
function railing(N, o, t, a, b, d, top, see) {
  if (N.off) return;
  const { u, y, sides = true, open } = o, wood = u(12) < 0.4, hc = wood ? pick(FRAMES, Math.floor(u(13) * 999), 1) : t.hung ? sh(o.st.paint, 0.95) : sh(t.fc, 0.9), q = 0.028, e = d - 0.012;
  N.plain(hc, wood ? 0.7 : 0.45).box(a - q, b + q, e - q, e + q, top - 0.005, top + 0.035, 'FBTD');
  if (sides) for (const x of [a, b]) N.box(x - q, x + q, 0, e - q, top - 0.005, top + 0.035, 'LRTD');
  if (see || t.hung) {
    const pc = sh(see ? t.fc : o.st.paint, 0.95), m = 0.018;
    N.plain(pc, 0.5);
    for (const x of [a + m, b - m, ...(b - a > 2.2 ? [(a + b) / 2] : [])]) N.box(x - m, x + m, d - 0.05, d - 0.05 + 2 * m, y, top, see ? 'FBLR' : 'BLR');
  }
  if (open) return;   // nothing before the windows of a home one looks out of
  const what = u(15);
  if (what < 0.2) {   // the washing, on lines under the slab above
    const len = Math.min(b - a - 0.3, 1.4 + 0.6 * u(16)), s0 = a + 0.15 + (b - a - 0.3 - len) * u(17), y1 = y + 2.02, dw = d * 0.62;
    const l0 = LINES[Math.floor(u(18) * LINES.length)], l1 = l0 + len / 2;
    N.use(KIT.linen, LINEN).front(s0, s0 + len, y1 - 0.92, y1, dw, l0, l1); N.back(s0, s0 + len, y1 - 0.92, y1, dw, l0, l1);
    N.plain(STEEL, 0.4); for (const k of [dw - 0.16, dw]) N.box(a + 0.03, b - 0.03, k - 0.003, k + 0.003, y1 - 0.012, y1 - 0.006, 'FD');
  } else if (what < 0.42) {   // a cupboard at one end
    const h = u(16) < 0.6 ? 0.82 : 1.75, w = 0.42 + 0.3 * u(17), s0 = u(18) < 0.5 ? a + 0.05 : b - 0.05 - w;
    N.plain(u(16) * 7 % 1 < 0.6 ? pick(FRAMES, Math.floor(u(17) * 999), 2) : CREAM, 0.7).box(s0, s0 + w, 0.03, 0.42, y, y + h, 'FLRT');
    N.plain(sh(CREAM, 0.35), 0.8).box(s0 + w / 2 - 0.004, s0 + w / 2 + 0.004, 0.42, 0.422, y + 0.05, y + h - 0.04, 'F');
  }
  if (u(19) < 0.1) dish(N, u(20) < 0.5 ? a + 0.1 : b - 0.1, d + 0.06, top + 0.18, u(21));
}
const LINEN = hb('#f4f4f2'), TWO = [2, 1], LINES = [0.01, 0.157, 0.365, 0.497, 0.66];   // between which clothes of the picture a line begins

// a roof of its own over the last one: a sheet falling outwards
function awning(K, a, b, dep, y, u, drop) {
  const c = SHEETS[Math.floor(u(22) * SHEETS.length)], d = dep + 0.14, s0 = a - 0.08, s1 = b + 0.08, l = Math.hypot(d, drop), n = [0, drop / l, d / l], w = (s1 - s0) / 2, y0 = y + 0.05 + drop, y1 = y + 0.05;
  K.use(KIT.sheet, c).quad([s0, d, y1], [s1, d, y1], [s1, 0, y0], [s0, 0, y0], n, [0, w, 0.02, 0.98]);
  K.plain(sh(c, 0.6), 0.7).quad([s0, 0, y0 - 0.02], [s1, 0, y0 - 0.02], [s1, d, y1 - 0.02], [s0, d, y1 - 0.02], [0, -n[1], -n[2]]);
  K.plain(sh(c, 0.85), 0.55).front(s0, s1, y1 - 0.05, y1, d);
}

// a cantilever under the slab of an old one, thinner to its end
function bracket(N, s, dep, y, st) {
  const e = 0.09, d = dep * 0.78, h0 = 0.24, h1 = 0.07, l = Math.hypot(d, h0 - h1);
  N.use(KIT.conc, st.slab);
  N.quad([s - e, 0, y - h0], [s - e, d, y - h1], [s - e, d, y], [s - e, 0, y], [-1, 0, 0], [0, d / 2, 0, h0]);
  N.quad([s + e, d, y - h1], [s + e, 0, y - h0], [s + e, 0, y], [s + e, d, y], [1, 0, 0], [0, d / 2, 0, h0]);
  N.front(s - e, s + e, y - h1, y, d, 0, e, 0, h1);
  N.quad([s - e, 0, y - h0], [s + e, 0, y - h0], [s + e, d, y - h1], [s - e, d, y - h1], [0, (h0 - h1) / l, -d / l], [0, e, 0, d]);
}

// a satellite dish on the rail, looking up to the south-west of the wall it hangs on
function dish(N, s, d, y, k) {
  const R = 0.3 + 0.1 * k, n = 10, ax = [0.45 - 0.9 * k, 0.8, 0.4], l = Math.hypot(...ax); for (let i = 0; i < 3; i++) ax[i] /= l;
  const e = [ax[1], -ax[0], 0], el = Math.hypot(e[0], e[1]); e[0] /= el; e[1] /= el;
  const f = [ax[1] * e[2] - ax[2] * e[1], ax[2] * e[0] - ax[0] * e[2], ax[0] * e[1] - ax[1] * e[0]];
  const c = [s, d, y], rim = i => { const t = i / n * 2 * Math.PI, p = Math.cos(t) * R, q = Math.sin(t) * R; return [0, 1, 2].map(j => c[j] + e[j] * p + f[j] * q + ax[j] * 0.07); };
  N.plain(hb('#dcdedd'), 0.45);
  for (let i = 0; i < n; i++) {
    const p = rim(i), q = rim(i + 1);
    N.tri(c, q, p, ax); N.tri(c, p, q, [-ax[0], -ax[1], -ax[2]]);
  }
  N.plain(STEEL, 0.4, 0.3).bar([s, d - 0.06, y - 0.2], c, 0.03); N.bar([c[0], c[1], c[2] - 0.05], [0, 1, 2].map(j => c[j] + ax[j] * R * 1.15), 0.018);
}

/* A door out to a balcony on a plain wall beside the window (the walls of the generic houses have windows only): from
   s0 to s1, y its sill; plastic: a new one */
function balconyDoor(K, s0, s1, y, h, lamp, plastic, c) {
  K.use(KIT.bdoor, c, lamp, LAMP).front(s0, s1, y + 0.015, y + h, 0.022, (plastic ? 1 / 3 : 0) + 0.003, (plastic ? 2 / 3 : 1 / 3) - 0.003, 0.004, 0.996);
}

/* The balconies of one wall of a generic house (src/buildings/buildings.js), its bays bw wide, a window in the middle of
   each: x1, z1 → the start of the wall (its bays go to the left as one looks at it from outside), off which bays take
   them, wall the number of the wall, eaves: the roof is a pitched one. sd: the seed of the facade, by which the shader
   lights the windows (materials.js): a glazed balcony is lit with the window behind it. */
function balconyWall(K, N, o) {
  const { id, wall = 0, era, tint, x1, z1, nx, nz, cnt, bw, yb, fh, floors, off, sd, open, ownDoor, eaves } = o, st = balconyStyle(id, era, tint), small = era === 'fifties', step = small ? 3 : 2;
  K.on(x1, z1, nx, nz); N.on(x1, z1, nx, nz);
  for (let k = 0; k < cnt; k++) {
    if ((k + off) % step) continue;
    const mid = -(k + 0.5) * bw, side = st.door, s = small ? mid + side * 0.145 * bw : mid, hw = (small ? 0.345 : 0.48) * bw;
    for (let f = 1; f < floors; f++) {
      const u = q => rnd(id * 31 + wall * 1009 + k * 101 + f, 340 + q), t = tenant(st, u), y = yb + f * fh, lamp = windowLamp(k, f, sd);
      balcony(K, N, { s, hw, y, h: fh, last: f === floors - 1, eaves, st, t, u, lamp, open });
      if (t.glaze || ownDoor && h12(k + sd * 97, f + sd * 97) > 0.9) continue;   // (the cell of the facade has a door already: materials.js, col 1 of row 2)
      const d0 = mid + side * 0.288 * bw, d1 = mid + side * 0.487 * bw, new1 = u(23) < st.plastic;
      balconyDoor(K, Math.min(d0, d1), Math.max(d0, d1), y, Math.min(2.2, fh * 0.75), lamp, new1, new1 ? WHITE : pick(DOORS, id, 306));
    }
  }
}
const DOORS = PB(['#e6e3da', '#dcd6c6', '#8a6646', '#cfd6cf']);
// how late the lamp of window (k, f) burns, 0…255: the hashes of the facade shader (src/render/materials.js), its dark columns
// and floors gone to bed folded in; lit once it is over 1 − uLit
function windowLamp(k, f, sd) {
  const col = h12(k + sd * 57 + 11, sd * 57 + 11), fl = h12(sd * 71 + 23, f + sd * 71 + 23), w = h12(k + sd * 13.1 + 5, f + sd * 13.1 + 5);
  if (col >= 0.86) return 255;   // the stairs: lit all night
  return Math.max(0, Math.round(255 * (1 - (1 - w) / ((col < 0.18 ? 0.12 : 1) * (fl < 0.14 ? 0.25 : 1)))));
}

export { balcony, balconyDoor, balconyStyle, balconyWall, tenant };
