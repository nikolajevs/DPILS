import { GB } from '../core/geometry.js';
import { STATE } from '../core/state.js';
import { bbox, pip } from '../core/util.js';
import { glazing } from '../buildings/house-draw.js';
import { windowPane } from '../buildings/house-windows.js';
import { WALL_T } from '../buildings/warehouses.mjs';
import { OPEN_R } from '../render/materials.js';
import { FK } from './fuel-material.js';
import { K, Pen, lift } from './fuel-mesh.js';
import { GLASS_IN, fill, holesOf, reveal, ringPen, wallFace } from './fuel-parts.js';
import { lazyLod } from './lazy-tiles.js';
import { LOOKS, P } from './service-looks.js';
import { tyre, tyrePile } from './service-parts.js';

/* ---------- inside the car services ----------
   What stands where: service-plan.mjs, the same things stop a body and a bullet on the page and on the server. A workshop
   under a ceiling of sheet with lamps: a painted floor with the bays marked on it, a lift of two posts in every bay or two
   plates let into the floor, benches, racks of parts, the machine for the tyres; a shop or a showroom, a store behind the
   partitions. Built near the eye only (lazy-tiles.js); farther off the glass and the gates are dark sheets (FAR of
   service-parts.js). */
const NEAR = 150, EARLY = 90, KEEP = 170, IN = 0.22, TILES = [];   // IN: how far all inside is lit by its own lamps
const look = (c, kind, much = 0) => K(c, kind, much, IN), paint = (c, r = 0.4) => P(c, r, IN);
const WALL = look('#dfe0db', FK.plaster, 0.1), STORE = look('#c9c8c1', FK.plaster, 0.3), WHITE = paint('#eeefed'), DARK = paint('#22262a'), BLACK = paint('#101214', 0.35), STEEL = look('#b4b9bc', FK.metal, 0.3), IRON = paint('#6f777c', 0.45), WOOD = look('#b98d5e', FK.wood), LAMP = K('#ffffff', FK.lamp, 1), SHEET = look('#cfd3d4', FK.rib), TILE = look('#c3bfb6', FK.floor, 0.1), SLAB = look('#8f8f8b', FK.conc), YEL = paint('#e3b51c', 0.5), CARD = look('#a98558', FK.paint, 0.85), RED = paint('#b8202a', 0.35), SCREEN = K('#8fd0ee', FK.paint, 0.1, 0.8), LEATHER = paint('#24262a', 0.35), SHELF = paint('#d7dadb');
const goods = (sd, k) => K('#ffffff', FK.goods, ((sd * 31 + k * 47) % 250 + 2) / 255, IN), rnd = i => { const v = Math.sin(i * 91.7) * 4375.5; return v - Math.floor(v); };

function* build(t) {
  const { p } = t, B = new GB(true), panes = new GB(true, true), gbc = lift(p.floor), it = draw(p, B, panes); let done = false;
  while (!done) { const was = STATE.GBC; STATE.GBC = gbc; try { done = it.next().done; } finally { STATE.GBC = was; } yield; }
  const m = B.take(t.mat); if (m) { m.name = 'service room'; m.castShadow = m.receiveShadow = true; m.userData.noProbe = true; yield m; } yield glazing(panes);
}
// what is left of the outline r (points [s, v]) where a·s + b·v ≤ c
const cut = (r, a, b, c) => r.flatMap((p, i) => { const q = r[(i + 1) % r.length], d = a * p[0] + b * p[1] - c, e = a * q[0] + b * q[1] - c, on = d <= 0 ? [p] : []; if (d <= 0 !== e <= 0) { const t = d / (d - e); on.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } return on; });

function* draw(p, B, panes) {
  const { frame: E, H } = p, Q = LOOKS[p.key], F = new Pen(B, E.A[0], E.A[1], E.ux, E.uz, E.vx, E.vz), uv = (x, z) => [(x - F.x) * F.ux + (z - F.z) * F.uz, (x - F.x) * F.vx + (z - F.z) * F.vz], acc = paint(Q.accent), dado = paint(Q.dado, 0.35), H0 = p.ceil;
  const R = Q.work, work = (s, v) => !!R && s > R[0] && s < R[2] && v > R[1] && v < R[3], at = (W, s) => { const [x, , z] = W.p(s, -0.25, 0); return work(...uv(x, z)); }, plain = Q.store ? STORE : WALL;
  const O = Float32Array.from(p.outer), I = Float32Array.from(p.inner), n = O.length >> 1;
  // the walls from their inner face to the glass
  for (let i = 0; i < n; i++) {
    const W0 = ringPen(B, O, i), W = ringPen(B, I, i); if (W.L < 0.05) continue; const from = (W.x - W0.x) * W0.ux + (W.z - W0.z) * W0.uz, holes = holesOf(p, i, from).filter(h => h.b > 0 && h.a < W.L);
    // where the workshop meets the shop along this wall
    const ends = []; if (R) for (let s = 0.1; s < W.L; s += 0.1) if (at(W, s) !== at(W, s - 0.1)) ends.push(s - 0.05);
    wallFace(W, W.L, 0, H0, [...holes, { a: -1, b: -1, y0: 1.35, y1: 1.35 }], (s, y) => (at(W, s) ? (y < 1.35 ? dado : WALL) : plain), ends, -1);
    for (const h of holes) {
      const d1 = h.gate ? WALL_T : WALL_T - GLASS_IN; reveal(W, h, 0, d1, h.gate ? SLAB : Q.frame, h.y0 > 0.3 ? WHITE : null); if (h.d) W.face([[h.a, 0, 0.002], [h.b, 0, 0.002], [h.b, d1, 0.002], [h.a, d1, 0.002]], [0, 0, 1], SLAB, [[h.a, 0], [h.b, 0], [h.b, 0.4], [h.a, 0.4]]);
      if (h.d && !h.gate) { for (const s of [h.a - 0.07, h.b]) W.box(s, s + 0.07, -0.02, 0, 0, h.y1 + 0.07, IRON, 'flr'); W.box(h.a - 0.07, h.b + 0.07, -0.02, 0, h.y1, h.y1 + 0.07, IRON, 'ftd'); W.sign('s_exit', (h.a + h.b) / 2, h.y1 + 0.14, h.y1 + 0.36, -0.02, -1, { glow: 0.99 }); }
      if (h.gate) {   // the leaf under the ceiling on its rails
        const y = h.y1 + 0.06, top = Math.min(H0 - 0.03, y + 0.05), leaf = K('#d5d9da', FK.paint, 0.4, IN); W.box(h.a, h.b, -3.2, -0.5, y, top, leaf, 'fbd'); for (let j = 1; j < 6; j++) W.box(h.a, h.b, -0.5 - j * 0.45 - 0.008, -0.5 - j * 0.45 + 0.008, y - 0.004, y, DARK, 'd');
        for (const [s, q] of [[h.a, -1], [h.b, 1]]) { W.box(Math.min(s, s + q * 0.07), Math.max(s, s + q * 0.07), -0.06, 0, 0, h.y1, STEEL, 'flr'); W.box(Math.min(s, s + q * 0.05), Math.max(s, s + q * 0.05), -3.3, -0.02, h.y1, h.y1 + 0.07, STEEL, 'flrd'); }
      }
    }
  }
  for (const w of p.wins) { w.tint ||= Q.frame.c; windowPane(panes, p, w, null); } yield;
  // the floor and the ceiling, those of the workshop apart from the rest
  const S = Array.from({ length: n }, (_, i) => uv(I[2 * i], I[2 * i + 1])), area = (r, floor, ceil) => { const l = r.filter((q, i) => { const e = r[(i + 1) % r.length]; return Math.hypot(q[0] - e[0], q[1] - e[1]) > 1e-3; }); if (l.length < 3) return; let A = 0; l.forEach((q, i) => { const e = l[(i + 1) % l.length]; A += q[0] * e[1] - e[0] * q[1]; }); if (Math.abs(A) < 0.05) return; const ring = l.flatMap(([s, v]) => { const [x, , z] = F.p(s, v, 0); return [x, z]; }); fill(B, ring, 0.002, true, floor, uv); fill(B, ring, H0, false, ceil, uv); };
  const rest = r => area(r, Q.store ? SLAB : TILE, Q.store ? SHEET : look('#e9e9e5', FK.ceil, 1));
  if (!R) rest(S);
  else { const a = cut(S, -1, 0, -R[0]), b = cut(a, 1, 0, R[2]), c = cut(b, 0, -1, -R[1]); rest(cut(S, 1, 0, R[0])); rest(cut(a, -1, 0, -R[2])); rest(cut(b, 0, 1, R[1])); rest(cut(c, 0, -1, -R[3])); area(cut(c, 0, 1, R[3]), look(Q.floor, FK.conc), SHEET); }
  yield;
  for (const q of p.parts) {   // the partitions, their doorways
    const G = new Pen(B, q.cx, q.cz, q.ux, q.uz), side = e => { const [x, , z] = G.p(0, e * 0.3, 0); return work(...uv(x, z)); };
    for (const e of [-1, 1]) { const f = e < 0 ? 'f' : 'b'; if (side(e) && !q.door) { G.box(-q.ha, q.ha, -q.hb, q.hb, 0, 1.35, dado, f); G.box(-q.ha, q.ha, -q.hb, q.hb, 1.35, q.y1, WALL, f); } else G.box(-q.ha, q.ha, -q.hb, q.hb, q.y0, q.y1, side(e) ? WALL : plain, f); }
    G.box(-q.ha, q.ha, -q.hb, q.hb, q.y0, q.y1, plain, q.door ? 'd' : 'lr'); if (q.door) { for (const s of [-q.ha - 0.07, q.ha]) G.box(s, s + 0.07, -q.hb - 0.015, q.hb + 0.015, 0, q.y0 + 0.07, IRON, 'fblr'); G.box(-q.ha - 0.07, q.ha + 0.07, -q.hb - 0.015, q.hb + 0.015, q.y0, q.y0 + 0.07, IRON, 'fbd'); }
  }
  yield;
  // the lamps: long tubes over the workshop and the store, across the bays
  const bb = S.reduce((q, [s, v]) => [Math.min(q[0], s), Math.min(q[1], v), Math.max(q[2], s), Math.max(q[3], v)], [1e9, 1e9, -1e9, -1e9]), y = H0 - 0.42;
  for (let s = bb[0] + 2.1; s < bb[2] - 1; s += 4.4) for (let v = bb[1] + 2.4; v < bb[3] - 0.6; v += 3.9) {
    const [x, , z] = F.p(s, v, 0); if (!(work(s, v) || Q.store) || !pip(x, z, I) || p.parts.some(q => Math.abs((x - q.cx) * -q.uz + (z - q.cz) * q.ux) < 0.4 && Math.abs((x - q.cx) * q.ux + (z - q.cz) * q.uz) < q.ha + 1)) continue;
    F.box(s - 0.8, s + 0.8, v - 0.09, v + 0.09, y, y + 0.07, WHITE, 'fblrt'); F.face([[s - 0.78, v - 0.075, y - 0.001], [s + 0.78, v - 0.075, y - 0.001], [s + 0.78, v + 0.075, y - 0.001], [s - 0.78, v + 0.075, y - 0.001]], [0, 0, -1], LAMP); for (const q of [-0.6, 0.6]) F.rod([s + q, v, y + 0.07], [s + q, v, H0], 0.008, DARK, 4);
  }
  yield;
  p.bays.forEach((b, i) => bay(new Pen(B, b.d.x, b.d.z, b.d.tx, b.d.tz, b.ux, b.uz), p, b, i, H.flat, acc)); yield;
  let k = 0; for (const f of p.furn) { const G = new Pen(B, f.cx, f.cz, f.ux, f.uz, f.fx, f.fz); THINGS[f.kd](G, f, acc, Math.abs(Math.round(f.cx * 7 + f.cz * 13)) % 97 + ++k); yield; }
  posters(p, B, work, uv, I);
  for (const [name, s, v, to, y, h, o] of Q.inner || []) { const G = 'FB'.includes(to) ? F.at(s, v) : F.at(s, v, 1); G.sign('s_' + name, 0, y - h / 2, y + h / 2, 0, to === 'F' || to === 'R' ? -1 : 1, o); }
  for (const [s, v, r] of Q.discs || []) {
    F.lathe(s, v, [[r, 0], [r, 0.012], [r - 0.12, 0.014]], STEEL, 40); F.lathe(s, v, [[r - 0.12, 0.014], [0.001, 0.014]], paint('#3a3f44', 0.15), 40);
    F.lathe(s, v, [[r * 0.8, H0 - 0.5], [r * 0.8, H0 - 0.4], [r * 0.8 - 0.12, H0 - 0.4], [r * 0.8 - 0.12, H0 - 0.5]], WHITE, 36); F.lathe(s, v, [[r * 0.8 - 0.12, H0 - 0.5], [r * 0.8, H0 - 0.5]], LAMP, 36); for (let j = 0; j < 4; j++) { const a = Math.PI * (j / 2 + 0.25), c = Math.cos(a) * (r * 0.8 - 0.06), d = Math.sin(a) * (r * 0.8 - 0.06); F.rod([s + c, v + d, H0 - 0.4], [s + c, v + d, H0], 0.006, DARK, 4); }
  }
  yield;
}

/* ---- a bay: s across it, v in through the gate: the lines on the floor, the plate over the cables between the posts of the
   lift, or two plates let into the floor; its number over the gate ---- */
function bay(G, p, b, i, flat, acc) {
  const w = b.d.w / 2 + 0.1, v0 = WALL_T + 0.35; for (const q of [-1, 1]) G.box(q * w - 0.05, q * w + 0.05, v0, 7.6, 0.003, 0.008, YEL, 't'); G.box(-w, w, 7.55, 7.65, 0.003, 0.008, YEL, 't'); G.box(-w, w, v0 + 0.05, v0 + 0.33, 0.003, 0.01, K('#4a4e51', FK.lid, 0, IN), 't');
  if (i < 3) G.sign('s_' + (i + 1), -w - 0.36, 2.5, 3.1, WALL_T + 0.01, 1, { tint: '#23282d', glow: 0.2 });
  if (!flat) { G.box(-1.8, 1.8, 4.12, 4.48, 0, 0.035, IRON, 'fblrt'); return; }
  for (const q of [-0.82, 0.82]) { G.box(q - 0.34, q + 0.34, 2.2, 6.4, 0, 0.05, STEEL, 'fblrt', IRON); for (const v of [2.2, 6.28]) for (let j = 0; j < 6; j++) G.box(q - 0.34 + j * 0.68 / 6, q - 0.34 + (j + 1) * 0.68 / 6, v, v + 0.12, 0.05, 0.053, j % 2 ? BLACK : YEL, 't'); }
  G.box(1.25, 1.55, 3.9, 4.2, 0, 0.004, acc, 't');
}

/* ---- the things: G stands in the middle of each, v towards the one who stands before it ---- */
const can = (G, s, v, y, r, h, k) => { G.lathe(s, v, [[0.001, y + h], [r, y + h], [r, y]], k, 12); };
const THINGS = {
  // a post of the lift: its front to the car, the arms folded along the drive
  post(G, f, acc) {
    const { ha, hb, ht } = f; G.box(-ha, ha, -hb, hb - 0.1, 0, ht, acc, 'fblrt'); for (const q of [-1, 1]) G.box(q > 0 ? ha - 0.06 : -ha, q > 0 ? ha : -ha + 0.06, hb - 0.1, hb, 0, ht, acc, 'blrt'); G.box(-ha - 0.12, ha + 0.12, -hb - 0.08, hb + 0.02, 0, 0.025, IRON, 'fblrt'); G.rod([0, hb - 0.06, 0.02], [0, hb - 0.06, ht], 0.025, STEEL, 8);
    G.box(-ha + 0.07, ha - 0.07, hb - 0.1, hb + 0.06, 0.1, 0.75, IRON, 'blrtd'); for (const q of [-1, 1]) { G.box(q > 0 ? 0.08 : -1.05, q > 0 ? 1.05 : -0.08, hb + 0.02, hb + 0.12, 0.1, 0.2, IRON); G.lathe(q * 0.98, hb + 0.07, [[0.001, 0.29], [0.065, 0.29], [0.065, 0.2]], BLACK, 10); }
    G.box(-0.11, 0.11, -hb - 0.12, -hb, 1.2, 1.55, IRON, 'flrtd'); G.box(-0.03, 0.03, -hb - 0.135, -hb - 0.12, 1.44, 1.5, RED, 'flrtd'); for (let j = 0; j < 4; j++) for (const s of [-ha, ha]) G.box(s - 0.004, s + 0.004, -hb, hb - 0.1, 0.3 + j * 0.2, 0.4 + j * 0.2, j % 2 ? BLACK : YEL, 'lr');
  },
  bench(G, f, acc, sd) {
    const { ha, hb, ht } = f, T = ht - 0.06; G.box(-ha, ha, -hb, hb, T, ht, WOOD, 'fblrtd'); for (const s of [-ha + 0.05, ha - 0.05]) for (const v of [-hb + 0.05, hb - 0.05]) G.box(s - 0.03, s + 0.03, v - 0.03, v + 0.03, 0, T, IRON, 'fblr'); G.box(-ha + 0.08, ha - 0.75, -hb + 0.04, hb - 0.08, 0.2, 0.23, IRON, 'fblrtd');
    G.box(ha - 0.68, ha - 0.08, -hb + 0.03, hb - 0.02, 0.12, T, acc, 'fblrd'); for (let j = 0; j < 4; j++) { const a = 0.15 + j * 0.175; G.box(ha - 0.65, ha - 0.11, hb - 0.02, hb - 0.01, a, a + 0.16, IRON, 'blrt'); G.box(ha - 0.5, ha - 0.26, hb - 0.01, hb + 0.01, a + 0.11, a + 0.13, STEEL, 'blrtd'); }
    G.box(-ha + 0.16, -ha + 0.3, hb - 0.24, hb + 0.02, ht, ht + 0.14, paint('#2f4f86', 0.4)); G.box(-ha + 0.14, -ha + 0.32, hb + 0.02, hb + 0.05, ht + 0.06, ht + 0.16, STEEL); G.rod([-ha + 0.1, hb + 0.08, ht + 0.05], [-ha + 0.36, hb + 0.08, ht + 0.05], 0.009, STEEL, 5, true);
    for (let j = 0; j < 4; j++) can(G, -0.35 + j * 0.13, -hb + 0.14 + 0.03 * (j % 2), ht, 0.045, 0.14 + 0.06 * rnd(sd + j), [RED, YEL, acc, DARK][j]); G.box(0.35, 0.72, -0.16, 0.06, ht, ht + 0.16, RED); G.rod([0.4, -0.05, ht + 0.2], [0.67, -0.05, ht + 0.2], 0.01, DARK, 5, true);
    G.box(-0.95, 0.95, -hb - 0.03, -hb, 1.18, 2.0, IRON, 'blrtd'); G.sign('s_tools', 0, 1.2, 1.98, -hb + 0.002, 1, { glow: 0.3, w: 1.86, rough: 0.6 });
  },
  rack(G, f, acc, sd) {
    const { ha, hb, ht } = f; for (const s of [-ha + 0.03, ha - 0.03]) { for (const v of [-hb + 0.03, hb - 0.03]) G.box(s - 0.03, s + 0.03, v - 0.03, v + 0.03, 0, ht, paint('#2f5796', 0.45), 'fblrt'); for (let j = 0; j < 3; j++) G.rod([s, -hb + 0.03, 0.2 + j * 0.7], [s, hb - 0.03, 0.8 + j * 0.7], 0.012, STEEL, 4); }
    for (let k = 0; k < 4; k++) {
      const y = 0.16 + k * 0.6; if (y > ht - 0.1) break; for (const v of [-hb, hb - 0.04]) G.box(-ha, ha, v, v + 0.04, y - 0.09, y, paint('#d9691c', 0.45), 'fbtd'); G.box(-ha + 0.02, ha - 0.02, -hb + 0.04, hb - 0.04, y - 0.02, y, SHEET, 'td');
      if ((k + sd) % 3 === 0) { for (let s = -ha + 0.16; s < ha - 0.1; s += 0.215) tyreUp(G, s, 0, y, Math.min(0.29, hb - 0.03)); continue; }
      for (let s = -ha + 0.1, i = 0; s < ha - 0.25; i++) { const r = rnd(sd * 3 + k * 9 + i), w = 0.2 + 0.26 * r, h = 0.14 + 0.24 * rnd(sd + k * 5 + i), e = Math.min(ha - 0.08, s + w); if (r < 0.2) { can(G, s + 0.1, 0.05, y, 0.085, 0.3, [RED, YEL, DARK, acc][(i + sd) % 4]); s += 0.24; continue; } if (r < 0.88) G.box(s, e, -hb + 0.06, hb - 0.06 - 0.08 * r, y, y + h, [CARD, CARD, acc, WHITE, paint('#38424a', 0.5)][(i + sd + k) % 5], 'fblrt'); s = e + 0.05; }
    }
  },
  tool(G, f) {
    const { ha, hb, ht } = f; G.box(-ha, ha, -hb, hb - 0.02, 0.13, ht - 0.05, RED, 'fblrd'); G.box(-ha - 0.02, ha + 0.02, -hb - 0.01, hb + 0.01, ht - 0.05, ht, BLACK, 'fblrtd'); for (let j = 0; j < 6; j++) { const a = 0.17 + j * 0.138; G.box(-ha + 0.03, ha - 0.03, hb - 0.02, hb - 0.008, a, a + 0.122, RED, 'blrt'); G.box(-ha + 0.07, ha - 0.07, hb - 0.008, hb + 0.006, a + 0.095, a + 0.112, STEEL, 'blrtd'); }
    for (const s of [-ha + 0.08, ha - 0.08]) for (const v of [-hb + 0.08, hb - 0.1]) G.rod([s - 0.02, v, 0.065], [s + 0.02, v, 0.065], 0.062, BLACK, 10, true); G.rod([ha + 0.05, -hb + 0.05, ht - 0.12], [ha + 0.05, hb - 0.05, ht - 0.12], 0.014, STEEL, 6, true); for (let j = 0; j < 4; j++) G.box(-0.3 + j * 0.14, -0.27 + j * 0.14, -0.14, 0.1 - 0.02 * j, ht, ht + 0.012, STEEL, 'fblrt');
  },
  drum(G, f) { const { ha, ht } = f, k = paint('#1f4f93', 0.4), r = ha - 0.01; G.lathe(0, 0, [[r, 0], [r, 0.28], [r + 0.012, 0.3], [r, 0.32], [r, 0.58], [r + 0.012, 0.6], [r, 0.62], [r, ht - 0.02], [r - 0.02, ht], [r - 0.03, ht - 0.02], [0.001, ht - 0.02]], k, 22); G.rod([0.1, 0, ht - 0.03], [0.1, 0, ht + 0.38], 0.022, STEEL, 8, true); G.path([[0.1, 0, ht + 0.34], [0.1, 0.16, ht + 0.36], [0.1, 0.22, ht + 0.24]], 0.014, STEEL, 6); G.box(-0.16, 0.12, r + 0.001, r + 0.006, 0.36, 0.55, YEL, 'b'); },
  compressor(G, f, acc) {
    const { ha, hb, ht } = f, r = 0.24; G.rod([-ha + 0.08, 0, 0.42], [ha - 0.08, 0, 0.42], r, acc, 18, true); for (const q of [-1, 1]) G.rod([q * (ha - 0.08), 0, 0.42], [q * ha, 0, 0.42], r * 0.86, acc, 18, true, r * 0.5); for (const s of [-ha + 0.2, ha - 0.2]) for (const v of [-0.16, 0.16]) G.box(s - 0.02, s + 0.02, v - 0.02, v + 0.02, 0, 0.26, BLACK, 'fblr'); G.box(-ha + 0.14, ha - 0.14, -hb + 0.1, hb - 0.1, 0.66, 0.69, BLACK, 'fblrtd');
    G.rod([-0.42, 0, 0.84], [-0.08, 0, 0.84], 0.13, DARK, 14, true); G.box(0.1, 0.42, -0.14, 0.14, 0.69, 0.95, IRON); for (let j = 0; j < 4; j++) G.box(0.14, 0.38, -0.1, 0.1, 0.96 + j * 0.045, 0.98 + j * 0.045, STEEL, 'fblrtd'); G.box(0.17, 0.35, -0.07, 0.07, 0.95, ht, IRON, 'fblrt'); G.box(-0.5, 0.48, -0.24, -0.16, 0.69, 1.08, look('#30353a', FK.mesh, 0.1), 'fb');
  },
  // the machine that takes a tyre off its rim, a wheel on it
  changer(G, f, acc) {
    const { ha, hb, ht } = f; G.box(-ha, ha - 0.18, -hb + 0.08, hb, 0.04, 0.6, acc, 'fblrt'); G.box(-ha - 0.02, ha - 0.16, -hb + 0.06, hb + 0.02, 0, 0.05, BLACK, 'fblrt'); G.box(-0.08, 0.1, -hb, -hb + 0.14, 0, ht, IRON, 'fblrt'); G.box(-0.05, 0.07, -hb + 0.06, 0.12, ht - 0.12, ht, IRON, 'fblrtd'); G.rod([0.01, 0.06, 0.84], [0.01, 0.06, ht + 0.05], 0.022, STEEL, 8, true); G.lathe(-0.12, 0.04, [[0.001, 0.64], [0.24, 0.64], [0.24, 0.6]], STEEL, 16); tyre(G, -0.12, 0.04, 0.65, 0.31, 0.19); G.lathe(-0.12, 0.04, [[0.001, 0.72], [0.1, 0.71], [0.17, 0.78], [0.19, 0.82]], STEEL, 14); G.box(ha - 0.18, ha, -0.05, 0.05, 0.3, 0.38, BLACK); for (let j = 0; j < 3; j++) G.box(-0.4 + j * 0.16, -0.32 + j * 0.16, hb, hb + 0.13, 0.06, 0.1, BLACK, 'blrt');
  },
  desk(G, f, acc, sd) {
    const { ha, hb, ht } = f; G.box(-ha, ha, -hb + 0.1, hb - 0.03, 0.06, ht - 0.04, WHITE, 'fblr'); G.box(-ha + 0.02, ha - 0.02, -hb + 0.12, hb - 0.05, 0, 0.06, BLACK, 'fblr'); G.box(-ha, ha, hb - 0.03, hb - 0.014, 0.5, 0.72, acc, 'btd'); G.box(-ha - 0.02, ha + 0.02, -hb, hb + 0.02, ht - 0.04, ht, WOOD, 'fblrtd');
    for (const c of [-ha * 0.45, ha * 0.5]) { G.box(c - 0.03, c + 0.03, -0.02, 0.02, ht, ht + 0.14, BLACK, 'fblr'); G.box(c - 0.26, c + 0.26, -0.03, 0.0, ht + 0.1, ht + 0.42, BLACK); G.face([[c - 0.245, -0.032, ht + 0.115], [c + 0.245, -0.032, ht + 0.115], [c + 0.245, -0.032, ht + 0.405], [c - 0.245, -0.032, ht + 0.405]], [0, -1, 0], SCREEN); G.box(c - 0.2, c + 0.2, -0.28, -0.14, ht, ht + 0.02, DARK, 'fblrt'); }
    for (let j = 0; j < 3; j++) G.box(-0.12 + j * 0.05, 0.1 + j * 0.05, 0.08 + j * 0.02, 0.3 + j * 0.02, ht + j * 0.006, ht + 0.006 + j * 0.006, [WHITE, YEL, WHITE][j], 'fblrt'); can(G, 0.24, 0.2, ht, 0.035, 0.1, sd % 2 ? RED : acc);
  },
  sofa(G, f) { const { ha, hb, ht } = f; G.box(-ha, ha, -hb, hb, 0.08, 0.26, LEATHER, 'fblr'); for (const q of [-1, 1]) { G.box(q > 0 ? ha - 0.16 : -ha, q > 0 ? ha : -ha + 0.16, -hb, hb, 0.26, 0.58, LEATHER, 'fblrt'); G.box(q > 0 ? 0.01 : -ha + 0.17, q > 0 ? ha - 0.17 : -0.01, -hb + 0.2, hb, 0.26, 0.43, LEATHER, 'blrt'); G.box(q > 0 ? 0.01 : -ha + 0.17, q > 0 ? ha - 0.17 : -0.01, -hb, -hb + 0.2, 0.26, ht, LEATHER, 'fblrt'); } for (const s of [-ha + 0.08, ha - 0.08]) for (const v of [-hb + 0.06, hb - 0.06]) G.rod([s, v, 0], [s, v, 0.08], 0.02, STEEL, 6); },
  shelf(G, f, acc, sd) {
    const { ha, hb, ht } = f; G.box(-ha, ha, -hb, -hb + 0.03, 0, ht, SHELF, 'fb'); for (const s of [-ha, ha - 0.03]) G.box(s, s + 0.03, -hb, hb, 0, ht, SHELF, 'fblrt'); G.box(-ha, ha, -hb, hb, ht - 0.22, ht, acc, 'fblrtd'); G.box(-ha, ha, -hb, hb - 0.04, 0, 0.12, DARK, 'bt');
    for (let k = 0; k < 4; k++) { const y = 0.12 + k * 0.4, L = 2 * ha - 0.08, d = hb - 0.05; if (k) G.box(-ha + 0.03, ha - 0.03, -hb + 0.03, hb - 0.02, y - 0.025, y, SHELF, 'btd'); if ((k + sd) % 4 === 1) { for (let s = -ha + 0.18; s < ha - 0.12; s += 0.235) can(G, s, 0.02, y, 0.09, 0.27, [RED, YEL, DARK, acc, WHITE][Math.floor((s + ha) / 0.47 + sd) % 5]); continue; } G.face([[-ha + 0.04, d, y], [ha - 0.04, d, y], [ha - 0.04, d, y + 0.31], [-ha + 0.04, d, y + 0.31]], [0, 1, 0], goods(sd, k), [[0, 0], [L, 0], [L, 0.31], [0, 0.31]]); }
  },
  // an engine on a stand, cut out of its car to be looked at: the block, the head and its cover, the pulleys and the belt, the pipes
  motor(G, f, acc) {
    const { ha, hb } = f, a = ha - 0.14, w = hb - 0.18; G.box(-ha, ha, -hb, hb, 0, 0.12, BLACK, 'fblrt'); G.box(-ha + 0.12, ha - 0.12, -hb + 0.12, hb - 0.12, 0.12, 0.5, WHITE, 'fblrt'); G.box(-a, a, -w, w, 0.5, 0.6, IRON, 'fblr'); G.box(-a, a, -w + 0.03, w - 0.03, 0.6, 0.92, STEEL, 'fblrt'); G.box(-a, a, -w + 0.06, w - 0.06, 0.92, 1.08, IRON, 'fblrt'); G.box(-a + 0.02, a - 0.02, -w + 0.09, w - 0.09, 1.08, 1.2, acc, 'fblrt'); G.lathe(-a + 0.16, 0, [[0.05, 1.2], [0.05, 1.24], [0.001, 1.24]], BLACK, 12);
    for (let j = 0; j < 4; j++) { const s = -a + 0.13 + j * (2 * a - 0.26) / 3; G.rod([s, w - 0.06, 1.0], [s, w + 0.1, 0.94], 0.03, STEEL, 8); G.rod([s, w + 0.1, 0.94], [s, w + 0.12, 0.72], 0.03, STEEL, 8); G.rod([s, -w + 0.06, 1.0], [s, -w - 0.08, 1.06], 0.034, DARK, 8); } G.rod([-a + 0.06, w + 0.12, 0.7], [a - 0.06, w + 0.12, 0.7], 0.045, STEEL, 10, true); G.rod([-a + 0.06, -w - 0.09, 1.08], [a - 0.06, -w - 0.09, 1.08], 0.055, DARK, 10, true);
    for (const [v, y, r] of [[0, 0.66, 0.1], [-0.02, 1.02, 0.12], [w - 0.02, 0.86, 0.06]]) G.rod([a, v, y], [a + 0.06, v, y], r, STEEL, 16, true); G.rod([a - 0.24, w + 0.02, 0.86], [a - 0.04, w + 0.02, 0.86], 0.08, STEEL, 14, true); for (const [p, q] of [[[-0.1, 0.66], [-0.14, 1.02]], [[0.1, 0.66], [w + 0.04, 0.86]], [[0.09, 1.08], [w + 0.03, 0.9]]]) G.rod([a + 0.03, ...p], [a + 0.03, ...q], 0.014, BLACK, 4);
  },
  tyres(G, f) { tyrePile(G, f.ha, f.hb, f.ht); },
  plant(G, f, acc, sd) { G.lathe(0, 0, [[0.14, 0], [0.2, 0.34], [0.17, 0.34], [0.16, 0.3], [0.001, 0.3]], paint('#d9d5cc', 0.6), 14); const k = [paint('#3d6b34', 0.6), paint('#4f8040', 0.6)]; for (let j = 0; j < 16; j++) { const a = j * 2.4 + sd, c = Math.cos(a), s = Math.sin(a), h = 0.55 + 0.95 * rnd(sd + j), r = 0.14 + 0.24 * rnd(j * 3 + sd); G.rod([0, 0, 0.3], [c * r * 0.4, s * r * 0.4, h * 0.8], 0.008, k[0], 4); const t = [-s * 0.055, c * 0.055], P0 = [c * r * 0.35, s * r * 0.35, h * 0.72], M = [c * r * 0.8, s * r * 0.8, h], E = [c * r * 1.3, s * r * 1.3, h - 0.12]; for (const q of [1, -1]) G.face([P0, [M[0] + t[0], M[1] + t[1], M[2]], E, [M[0] - t[0], M[1] - t[1], M[2]]], [-c * 0.4 * q, -s * 0.4 * q, 0.9 * q], k[j % 2]); } }
};
// a tyre on its tread, its axle along s
function tyreUp(G, s, v, y, r) {
  const w = 0.095, n = 14, k = paint('#1b1c1e', 0.8), P0 = i => { const a = 2 * Math.PI * i / n; return [Math.cos(a), Math.sin(a)]; };
  for (let i = 0; i < n; i++) { const [a, b] = P0(i), [c, d] = P0(i + 1), R = q => [[a * r * q, b * r * q], [c * r * q, d * r * q]], [o0, o1] = R(1), [i0, i1] = R(0.62); G.face([[s - w, v + o0[0], y + r + o0[1]], [s + w, v + o0[0], y + r + o0[1]], [s + w, v + o1[0], y + r + o1[1]], [s - w, v + o1[0], y + r + o1[1]]], [[0, a, b], [0, a, b], [0, c, d], [0, c, d]], k); for (const q of [-1, 1]) G.face([[s + q * w, v + o0[0], y + r + o0[1]], [s + q * w, v + o1[0], y + r + o1[1]], [s + q * w * 0.8, v + i1[0], y + r + i1[1]], [s + q * w * 0.8, v + i0[0], y + r + i0[1]]], [q, 0, 0], k); }
}

/* What hangs on the walls of the workshop, each where a stretch of wall is bare: the prices, the oils, a calendar of works */
function posters(p, B, work, uv, I) {
  const free = (x, z, w) => !p.furn.some(f => f.ht > 1 && Math.hypot(f.cx - x, f.cz - z) < w + Math.max(f.ha, 0.3)) && ![...p.doors, ...p.navs].some(d => Math.hypot(d.x - x, d.z - z) < w + d.w / 2 + 0.2) && !p.wins.some(q => { const m = (q.s0 + q.s1) / 2; return Math.hypot(q.x1 + q.tx * m - x, q.z1 + q.tz * m - z) < w + (q.s1 - q.s0) / 2 + 0.3; }), names = ['s_prices', 's_oil', 's_remonts'], walls = [];
  for (let i = 0; i < I.length / 2; i++) { const W = ringPen(B, I, i); walls.push({ W, a: 0.8, b: W.L - 0.8, v: -0.004, q: -1 }); }
  for (const c of p.parts) if (!c.door) { const W = new Pen(B, c.cx, c.cz, c.ux, c.uz); for (const q of [-1, 1]) walls.push({ W, a: -c.ha + 0.7, b: c.ha - 0.7, v: q * (c.hb + 0.004), q }); }
  const hung = []; for (const { W, a, b, v, q } of walls.sort((m, l) => (l.b - l.a) - (m.b - m.a))) for (let s = a; s < b && names.length; s += 0.4) { const [x, , z] = W.p(s, v + q * 0.3, 0); if (!work(...uv(x, z)) || !free(x, z, 0.6) || hung.some(([c, d]) => Math.hypot(c - x, d - z) < 1.6)) continue; W.sign(names.shift(), s, 1.5, 2.35, v, q, { glow: 0.3, rough: 0.5 }); hung.push([x, z]); }
}

// a hall for roomLod, drawn in the material mat
function room(p, mat) { const b = bbox(Float32Array.from(p.outer)); TILES.push({ x0: b[0], z0: b[1], s: Math.max(b[2] - b[0], b[3] - b[1]), p, mat, m: null }); }
function roomLod(x, z, y) { if (TILES.length) lazyLod(TILES, x, z, y, NEAR, build, { soon: OPEN_R, margin: EARLY, keep: KEEP, reach: 0 }); }

export { room, roomLod };
