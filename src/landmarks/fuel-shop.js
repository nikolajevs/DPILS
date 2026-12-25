import { GB } from '../core/geometry.js';
import { STATE } from '../core/state.js';
import { pip } from '../core/util.js';
import { glazing } from '../buildings/house-draw.js';
import { windowPane } from '../buildings/house-windows.js';
import { WALL_T } from '../buildings/warehouses.mjs';
import { OPEN_R } from '../render/materials.js';
import { P } from './fuel-brands.js';
import { FK, fuelMaterial } from './fuel-material.js';
import { K, Pen, lift } from './fuel-mesh.js';
import { GLASS_IN, fill, glassRuns, holesOf, reveal, ringPen, wallFace } from './fuel-parts.js';
import { SHOP } from './fuel-plan.mjs';
import { SPECK, lazyLod, speck } from './lazy-tiles.js';

/* ---------- inside the shops of the filling stations ----------
   What stands where: furnish in fuel-plan.mjs, the same things stop a body and a bullet on the page and on the server. A
   sales room of white walls over light tiles under a ceiling of lamps: the till with the shelf behind it, the glass doors of
   the refrigerators, the coffee, low racks of goods, tables; a store behind the partition; the car wash with its brushes
   beside it. The light: fuel-material.js. Built near the eye only (lazy-tiles.js); the glass farther off is a dark sheet of
   the outside (FAR of fuel-parts.js). */
const NEAR = 150, EARLY = 90, KEEP = 170, TILES = []; let MAT = null;
const WALL = K('#e6e5e0', FK.plaster, 0.1), WHITE = P('#eeefed', 0.4), SHELF = P('#d7dadb', 0.4), DARK = P('#22262a', 0.4), BLACK = P('#101214', 0.35), STEEL = K('#b4b9bc', FK.metal, 0.3), WOOD = K('#b98d5e', FK.wood), LAMP = K('#ffffff', FK.lamp, 1), CONC = K('#8f8f8b', FK.conc), WET = K('#dfe5e7', FK.panel, 0.2), RUBBER = P('#17181a', 0.8), CARD = K('#a98558', FK.paint, 0.85), IRON = P('#6f777c', 0.45), CROME = K('#d7dadc', FK.metal, 0.14);

function* build(t) {
  const { p } = t, B = new GB(true, true), panes = new GB(true, true), gbc = lift(p.floor), it = draw(p, B, panes); let done = false;
  while (!done) { const was = STATE.GBC; STATE.GBC = gbc; try { done = it.next().done; } finally { STATE.GBC = was; } yield; }
  const m = B.take(MAT); if (m) { m.name = 'fuel shop'; m.castShadow = m.receiveShadow = true; m.userData.noProbe = true; yield m; } yield glazing(panes);
}
function* draw(p, B, panes) {
  const { frame: E, sp } = p, A = p.brand.shop, F = new Pen(B, E.A[0], E.A[1], E.ux, E.uz, E.vx, E.vz), uv = (x, z) => [(x - F.x) * F.ux + (z - F.z) * F.uz, (x - F.x) * F.vx + (z - F.z) * F.vz], acc = P(A.accent, 0.4), tun = sp.tun != null ? sp.tun + 2.3 : -1;
  // what every vertex carries for the light (fuel-material.js)
  const g = sp.glass.filter(q => q[0] === 'F')[0], ang = Math.round((Math.atan2(E.uz, E.ux) / (2 * Math.PI) + 1) * 65536) % 65536, byte = v => Math.max(0, Math.min(255, Math.round(v)));
  B.L.set([E.A[0], p.floor, E.A[1]]); const light = (share, day = true) => B.A.set([byte(E.L * 10), byte(E.dep * 10), ang >> 8, ang & 255, day ? byte(g[1] * 10) : 0, day ? byte(g[2] * 10) : 0, F.vx * -F.uz + F.vz * F.ux > 0 ? 1 : 0, byte(share * 255)]);
  light(0.9);
  const O = Float32Array.from(p.outer), I = Float32Array.from(p.inner), n = O.length >> 1, floor = K(A.floor, FK.floor, 0.02), H0 = SHOP.ceil;
  // the walls from their inner face to the glass
  for (let i = 0; i < n; i++) {
    const W0 = ringPen(B, O, i), W = ringPen(B, I, i); if (W.L < 0.05) continue; const from = (W.x - W0.x) * W0.ux + (W.z - W0.z) * W0.uz, H = holesOf(p, i, from).filter(h => h.b > 0 && h.a < W.L), runs = glassRuns(H), frame = A.frame;
    const wet = tun > 0 ? s => uv(...[0, 2].map(j => W.p(s, -0.02, 0)[j]))[0] < tun : () => false;
    wallFace(W, W.L, 0, H0, H, (s, y) => (runs.some(([a, b, t, low]) => low && s > a - 0.09 && s < b + 0.09 && y < t + 0.01) ? frame : wet(s) ? WET : WALL), runs.flatMap(([a, b]) => [a - 0.08, b + 0.08]), -1);
    for (const h of H) { reveal(W, h, 0, h.gate ? WALL_T : WALL_T - GLASS_IN, h.gate ? WET : frame, h.y0 > 0.3 ? WHITE : null); if (h.d) W.face([[h.a, 0, 0.002], [h.b, 0, 0.002], [h.b, WALL_T - GLASS_IN, 0.002], [h.a, WALL_T - GLASS_IN, 0.002]], [0, 0, 1], h.gate ? CONC : K('#4a4d50', FK.brush), [[h.a, 0], [h.b, 0], [h.b, 0.3], [h.a, 0.3]]); }
    for (const h of H) if (h.d && !h.gate) doorIn(W, h, W.L, H, panes, p, A);
    if (!wet(W.L / 2)) { let s = 0.02; for (const h of [...H.filter(h => h.y0 < 0.1), { a: W.L, b: W.L }]) { if (h.a - s > 0.1) W.box(s, h.a, -0.014, 0, 0, 0.09, P('#8c9093', 0.5), 'ft'); s = h.b; } }
  }
  for (const w of p.wins) { w.tint ||= A.frame.c; windowPane(panes, p, w, null); } yield;
  // the floor and the ceiling, the wash apart
  if (tun > 0) { const q = [[WALL_T, tun], [tun, E.L - WALL_T]]; for (const [i, [a, b]] of q.entries()) { const R = [[a, WALL_T], [b, WALL_T], [b, E.dep - WALL_T], [a, E.dep - WALL_T]]; F.face(R.map(([s, v]) => [s, v, 0]), [0, 0, 1], i ? floor : CONC, R); F.face(R.map(([s, v]) => [s, v, H0]), [0, 0, -1], i ? K('#e9e9e5', FK.ceil, 1) : K('#cfd4d5', FK.rib), R); } }
  else { fill(B, I, 0, true, floor, uv); fill(B, I, H0, false, K('#e9e9e5', FK.ceil, 1), uv); }
  for (const q of p.parts) {
    const G = new Pen(B, q.cx, q.cz, q.ux, q.uz), s0 = -q.ha, wash = s => { const [x, , z] = G.p(0, s, 0); return tun > 0 && uv(x, z)[0] < tun; }; for (const e of [-1, 1]) G.box(s0, q.ha, -q.hb, q.hb, q.y0, q.y1, wash(e * 0.3) ? WET : WALL, e < 0 ? 'f' : 'b');
    if (!q.door) { G.box(s0, q.ha, -q.hb, q.hb, q.y0, q.y1, WHITE, 'lr'); for (const e of [-1, 1]) if (!wash(e * 0.3)) G.box(s0, q.ha, e < 0 ? -q.hb - 0.014 : q.hb, e < 0 ? -q.hb : q.hb + 0.014, 0, 0.09, P('#8c9093', 0.5), e < 0 ? 'ft' : 'bt'); }
    else { G.box(s0, q.ha, -q.hb, q.hb, q.y0, q.y1, WHITE, 'd'); for (const s of [s0 - 0.07, q.ha]) G.box(s, s + 0.07, -q.hb - 0.015, q.hb + 0.015, 0, q.y0 + 0.07, IRON, 'fblr'); G.box(s0 - 0.07, q.ha + 0.07, -q.hb - 0.015, q.hb + 0.015, q.y0, q.y0 + 0.07, IRON, 'fbd'); }
  }
  yield;
  if (tun > 0) { light(0.75, false); tunnel(F, sp.tun, E.dep, A); light(0.9); yield; }
  let nr = 0; for (const f of p.furn) {
    // its own frame: s along it, v out of its front, to the one that stands before it
    const G = new Pen(B, f.cx, f.cz, f.ux, f.uz, f.fx, f.fz), sd = Math.abs(Math.round(f.cx * 7 + f.cz * 13)) % 97 + 1; THINGS[f.kd](G, f, acc, sd + nr++, A); yield;
  }
  dress(F, p, A, acc, uv, I); yield;
}
// the doorway from inside: the leaves of glass slid aside behind the panes next to them, or a frame and the sign of the way out
function doorIn(W, h, L, H, panes, p, A) {
  const { d } = h, w = h.b - h.a, m = (h.a + h.b) / 2;
  if (d.main) {
    for (const [a, b] of [[h.a - w / 2 + 0.06, h.a + 0.06], [h.b - 0.06, h.b + w / 2 - 0.06]]) if (H.some(q => q.w && q.y0 < 0.3 && q.a < a + 0.3 && q.b > b - 0.35)) windowPane(panes, p, { x1: W.x, z1: W.z, tx: W.ux, tz: W.uz, nx: W.vx, nz: W.vz, s0: a, s1: b, y0: 0.02, y1: 2.32, panes: 1, deep: -0.2, tint: A.frame.c }, null);
    W.box(h.a - w / 2, h.b + w / 2, -0.02, 0.16, SHOP.door + 0.005, SHOP.door + 0.17, A.frame, 'ftd'); W.box(m - 0.06, m + 0.06, -0.06, -0.02, SHOP.door + 0.04, SHOP.door + 0.11, BLACK, 'flrd'); return;
  }
  W.box(h.a - 0.07, h.a, -0.02, 0, 0, 2.42, IRON, 'flr'); W.box(h.b, h.b + 0.07, -0.02, 0, 0, 2.42, IRON, 'flr'); W.box(h.a - 0.07, h.b + 0.07, -0.02, 0, 2.35, 2.42, IRON, 'ftd'); W.sign('exit', m, 2.5, 2.68, -0.02, -1, { glow: 0.99 });
}

/* ---- the car wash: rails and a gantry with its brushes drawn aside, lamps along the walls, a grating down the middle ---- */
function tunnel(F, m, dep, A) {
  const a = WALL_T, b = m + 2.23, v0 = 0.7, v1 = dep - 0.7, blue = K('#1f58b8', FK.brush), red = K(A.accent, FK.brush);
  F.box(m - 0.22, m + 0.22, v0 + 0.3, v1 - 0.3, 0.002, 0.006, K('#4a4e51', FK.lid), 't'); for (const s of [m - 1.35, m + 1.35]) F.box(s - 0.04, s + 0.04, v0, v1, 0.002, 0.03, YEL, 'lrtfb');
  for (const [s, q] of [[a, 1], [b, -1]]) { F.box(Math.min(s, s + q * 0.07), Math.max(s, s + q * 0.07), v0, v1, 2.72, 2.82, LAMP, q > 0 ? 'rd' : 'ld'); F.box(Math.min(s, s + q * 0.05), Math.max(s, s + q * 0.05), v0, v1, 0.02, 0.3, RUBBER, q > 0 ? 'rt' : 'lt'); }
  const g = dep * 0.62; for (const [s, q] of [[a + 0.02, 1], [b - 0.02, -1]]) { F.box(Math.min(s, s + q * 0.16), Math.max(s, s + q * 0.16), g - 0.3, g + 0.3, 0.03, 3.0, WHITE, 'fblr'); for (const y of [0.6, 1.0, 1.4, 1.8, 2.2]) F.rod([s + q * 0.17, g, y], [s + q * 0.23, g, y], 0.018, STEEL, 6, true); F.lathe(s + q * 0.24, g - 0.62, [[0.02, 0.2], [0.21, 0.22], [0.23, 1.2], [0.21, 2.3], [0.02, 2.32]], q > 0 ? blue : red, 16); F.rod([s + q * 0.24, g - 0.62, 2.3], [s + q * 0.24, g - 0.62, 3.0], 0.03, STEEL, 7); }
  F.box(a + 0.02, b - 0.02, g - 0.3, g + 0.3, 2.86, 3.18, WHITE, 'fbd'); F.rod([a + 0.4, g - 0.5, 3.02], [b - 0.4, g - 0.5, 3.02], 0.16, blue, 14); F.sign('mazgatava', (a + b) / 2, 2.92, 3.12, g - 0.302, -1, { tint: A.accent, glow: 0.5 });
  for (const v of [0.45, dep - 0.45]) F.box(m - 1.95, m + 1.95, v - 0.14, v + 0.14, 3.02, 3.19, STEEL, 'fbd');   // the rolled shutters
}
const YEL = P('#e3b51c', 0.5);

/* ---- the things: G stands in the middle of each, v towards the one who stands before it ---- */
const goods = (sd, k) => K('#ffffff', FK.goods, ((sd * 31 + k * 47) % 250 + 2) / 255);
const THINGS = {
  till(G, f, acc, sd, A) {
    const { ha, hb, ht } = f; G.box(-ha, ha, -hb, hb - 0.03, 0.08, ht - 0.05, WOOD, 'fblr'); G.box(-ha + 0.02, ha - 0.02, -hb + 0.03, hb - 0.05, 0, 0.08, BLACK, 'fblr'); G.box(-ha + 0.01, ha - 0.01, hb - 0.03, hb - 0.012, 0.45, ht - 0.14, acc, 'btd'); G.box(-ha - 0.03, ha + 0.03, -hb - 0.02, hb + 0.03, ht - 0.05, ht, P('#e9e8e4', 0.2), 'fblrtd');
    const c = ha > 1 ? -ha * 0.35 : 0, screen = K('#8fd0ee', FK.paint, 0.1, 0.85); G.box(c - 0.03, c + 0.03, -0.06, 0.0, ht, ht + 0.16, BLACK, 'fblr'); G.box(c - 0.2, c + 0.2, -0.07, -0.03, ht + 0.14, ht + 0.42, BLACK); G.face([[c - 0.18, -0.072, ht + 0.16], [c + 0.18, -0.072, ht + 0.16], [c + 0.18, -0.072, ht + 0.4], [c - 0.18, -0.072, ht + 0.4]], [0, -1, 0], screen); G.box(c - 0.09, c + 0.09, 0.0, 0.03, ht + 0.2, ht + 0.32, BLACK, 'blrt'); G.sign('eye', c, ht + 0.21, ht + 0.31, 0.032, 1, { glow: 0.9 });
    G.box(c + 0.3, c + 0.4, 0.08, 0.24, ht, ht + 0.05, BLACK); G.face([[c + 0.31, 0.12, ht + 0.052], [c + 0.39, 0.12, ht + 0.052], [c + 0.39, 0.23, ht + 0.052], [c + 0.31, 0.23, ht + 0.052]], [0, 0, 1], screen); G.sign('kase', c, 2.42, 2.66, 0, 1, { tint: A.accent, glow: 0.9 }); G.sign('kase', c, 2.42, 2.66, 0, -1, { tint: A.accent, glow: 0.9 }); for (const s of [-0.3, 0.3]) G.rod([c + s, 0, 2.6], [c + s, 0, SHOP.ceil], 0.006, STEEL, 5);
    if (ha > 1) {   // a glass case of buns and a grill with its rollers, or a stand of small things
      const s = ha * 0.45; if (A.parts) { G.box(s - 0.35, s + 0.35, -0.1, 0.1, ht, ht + 0.4, SHELF); return; }
      G.box(s - 0.42, s + 0.42, -0.2, 0.2, ht, ht + 0.06, STEEL); for (const q of [-1, 1]) for (const e of [-1, 1]) G.box(s + q * 0.4 - 0.012, s + q * 0.4 + 0.012, e * 0.18 - 0.012, e * 0.18 + 0.012, ht, ht + 0.42, STEEL, 'fblr'); G.box(s - 0.42, s + 0.42, -0.2, 0.2, ht + 0.41, ht + 0.45, STEEL, 'fblrtd'); G.box(s - 0.38, s + 0.38, -0.17, 0.17, ht + 0.23, ht + 0.24, WHITE);
      for (let i = 0; i < 6; i++) { G.rod([s - 0.33 + i * 0.13, -0.12, ht + 0.1], [s - 0.33 + i * 0.13, 0.13, ht + 0.1], 0.03, K('#8a3a1c', FK.paint, 0.3, 0.1), 8, true); G.rod([s - 0.33 + i * 0.13, -0.1, ht + 0.28], [s - 0.33 + i * 0.13, 0.1, ht + 0.28], 0.038, K('#c98a3e', FK.paint, 0.6, 0.12), 8, true); }
      G.face([[s - 0.38, -0.1, ht + 0.405], [s + 0.38, -0.1, ht + 0.405], [s + 0.38, 0.1, ht + 0.405], [s - 0.38, 0.1, ht + 0.405]], [0, 0, -1], K('#ffd9a0', FK.lamp, 1));
    }
    const m = -ha + 0.22; for (let k = 0; k < 3; k++) { G.box(m - 0.14, m + 0.14, 0.02 + k * 0.05, 0.05 + k * 0.05 + 0.02, ht, ht + 0.3 - k * 0.09, goods(sd, k), 'b'); G.box(m - 0.14, m + 0.14, 0.02 + k * 0.05, 0.05 + k * 0.05 + 0.02, ht, ht + 0.3 - k * 0.09, SHELF, 'flrt'); }
  },
  back(G, f, acc, sd, A) {
    const { ha, hb, ht } = f; G.box(-ha, ha, -hb, hb - 0.04, 0, ht, WHITE); G.box(-ha, ha, hb - 0.04, hb, 0, 0.92, P('#d9dbd9', 0.35), 'blrt'); for (let s = -ha + 0.55; s < ha - 0.2; s += 0.55) G.box(s - 0.004, s + 0.004, hb, hb + 0.002, 0.05, 0.9, IRON, 'b'); G.box(-ha, ha, hb - 0.05, hb + 0.03, 0.92, 0.95, WOOD, 'blrt');
    if (A.parts) { for (let k = 0; k < 3; k++) { G.face([[-ha + 0.04, hb - 0.036, 1.04 + k * 0.38], [ha - 0.04, hb - 0.036, 1.04 + k * 0.38], [ha - 0.04, hb - 0.036, 1.36 + k * 0.38], [-ha + 0.04, hb - 0.036, 1.36 + k * 0.38]], [0, 1, 0], goods(sd, k), [[0, 0], [2 * ha, 0], [2 * ha, 0.32], [0, 0.32]]); G.box(-ha, ha, hb - 0.04, hb, 1.01 + k * 0.38, 1.04 + k * 0.38, SHELF, 'btd'); } return; }
    const w = Math.min(1.5, ha * 1.1); G.box(-w / 2 - 0.05, w / 2 + 0.05, hb - 0.04, hb + 0.04, 1.02, 1.12 + w / SMOKE, acc, 'blrtd'); G.sign('smokes', 0, 1.06, 1.06 + w / SMOKE, hb + 0.041, 1, { glow: 0.55, w }); for (let k = 0; k < 3; k++) for (const e of [-1, 1]) { const a = e * (w / 2 + 0.12), b = e * (ha - 0.04); if (Math.abs(b) - Math.abs(a) > 0.2) { const [p, q] = a < b ? [a, b] : [b, a]; G.face([[p, hb - 0.036, 1.04 + k * 0.38], [q, hb - 0.036, 1.04 + k * 0.38], [q, hb - 0.036, 1.36 + k * 0.38], [p, hb - 0.036, 1.36 + k * 0.38]], [0, 1, 0], goods(sd + 5, k), [[p, 0], [q, 0], [q, 0.32], [p, 0.32]]); G.box(p, q, hb - 0.04, hb + 0.02, 1.01 + k * 0.38, 1.04 + k * 0.38, SHELF, 'btd'); } }
    G.box(-Math.min(ha, 1.1), Math.min(ha, 1.1), -hb, -hb + 0.1, ht + 0.1, ht + 0.72, BLACK, 'blrtd'); G.sign('menu', -0.02, ht + 0.13, ht + 0.69, -hb + 0.101, 1, { glow: 0.99, w: Math.min(ha * 2 - 0.1, 1.05) });
  },
  fridge(G, f, acc, sd) {
    const { ha, hb, ht } = f, d = hb - 0.09; G.box(-ha, ha, -hb, hb, 0, 0.17, DARK, 'blrt'); G.box(-ha, ha, -hb, hb, ht - 0.24, ht, DARK, 'flrtd'); G.box(-ha, ha, -hb, d, 0.17, ht - 0.24, DARK, 'lrf'); for (const q of [-1, 1]) G.box(Math.min(q * ha, q * (ha - 0.035)), Math.max(q * ha, q * (ha - 0.035)), d, hb, 0.17, ht - 0.24, DARK, 'blr');
    const w = ha - 0.035, y0 = 0.17, y1 = ht - 0.24; G.face([[-w, d, y0], [w, d, y0], [w, d, y1], [-w, d, y1]], [0, 1, 0], K('#ffffff', FK.drinks, sd / 255), [[0, 0], [2 * w, 0], [2 * w, y1 - y0], [0, y1 - y0]]); G.box(w - 0.09, w - 0.06, hb, hb + 0.035, 0.8, 1.35, STEEL, 'blrtd');
    G.face([[-ha, hb + 0.001, ht - 0.24], [ha, hb + 0.001, ht - 0.24], [ha, hb + 0.001, ht], [-ha, hb + 0.001, ht]], [0, 1, 0], K('#0f4f9a', FK.paint, 0.3, 0.6)); G.sign('dzerieni', 0, ht - 0.19, ht - 0.05, hb + 0.002, 1, { glow: 0.9 });
  },
  coffee(G, f, acc, sd, A) {
    const { ha, hb, ht } = f; G.box(-ha, ha, -hb, hb, 0.08, ht - 0.04, P('#33302d', 0.45), 'fblr'); G.box(-ha, ha, -hb + 0.02, hb - 0.03, 0, 0.08, BLACK, 'blr'); G.box(-ha - 0.02, ha + 0.02, -hb, hb + 0.02, ht - 0.04, ht, WOOD, 'fblrtd');
    if (A.parts) { G.box(-ha + 0.1, ha - 0.1, -hb, 0.05, ht, ht + 0.45, goods(sd, 1), 'b'); G.box(-ha + 0.1, ha - 0.1, -hb, 0.05, ht, ht + 0.45, SHELF, 'lrt'); return; }
    const n = ha > 0.9 ? 2 : 1; for (let i = 0; i < n; i++) { const s = (i - (n - 1) / 2) * 0.62 - 0.12; G.box(s - 0.21, s + 0.21, -hb + 0.03, 0.14, ht + 0.34, ht + 0.72, BLACK, 'fblrtd'); G.box(s - 0.21, s + 0.21, -hb + 0.03, -0.08, ht, ht + 0.34, BLACK, 'blr'); G.box(s - 0.21, s + 0.21, -hb + 0.03, 0.15, ht, ht + 0.05, STEEL); G.rod([s, 0.04, ht + 0.27], [s, 0.04, ht + 0.34], 0.03, STEEL, 8, true); G.lathe(s, 0.04, [[0.028, ht + 0.05], [0.037, ht + 0.15], [0.001, ht + 0.148]], P('#f0ece4', 0.6), 12); G.face([[s - 0.12, 0.142, ht + 0.45], [s + 0.12, 0.142, ht + 0.45], [s + 0.12, 0.142, ht + 0.64], [s - 0.12, 0.142, ht + 0.64]], [0, 1, 0], K('#e9a45b', FK.paint, 0.1, 0.8)); G.box(s - 0.2, s + 0.2, 0.14, 0.145, ht + 0.36, ht + 0.41, CROME, 'b'); }
    for (let k = 0; k < 3; k++) G.lathe(ha - 0.18, -0.12 + k * 0.12, [[0.04, ht], [0.042, ht + 0.22 + 0.05 * k], [0.001, ht + 0.22 + 0.05 * k]], k === 1 ? acc : P('#f0ece4', 0.6), 12); G.box(-ha, ha, -hb, -hb + 0.05, 1.98, 2.62, P('#2a2420', 0.5), 'blrtd'); G.sign('kafija', 0, 2.36, 2.58, -hb + 0.052, 1, { glow: 0.95, tint: '#ffd9a0' }); G.sign('menu', 0, 2.0, 2.33, -hb + 0.052, 1, { glow: 0.99 });
  },
  rack(G, f, acc, sd) {
    const { ha, hb, ht } = f; G.box(-ha, ha, -hb, hb, 0, 0.14, DARK, 'fblrt'); G.box(-ha, ha, -0.02, 0.02, 0.14, ht, SHELF); for (const q of [-1, 1]) { G.box(q * ha - 0.018, q * ha + 0.018, -hb * 0.72, hb * 0.72, 0.1, ht, SHELF); G.box(q * ha - 0.02, q * ha + 0.02, -hb * 0.74, hb * 0.74, ht - 0.15, ht, acc); }
    for (let k = 0; k < 4; k++) { const y = 0.14 + k * 0.325, d = hb - 0.02 - k * 0.055; for (const q of [-1, 1]) { if (k) G.box(-ha, ha, Math.min(0, q * d), Math.max(0, q * d), y - 0.025, y, SHELF, 'dt'); const v = q * (d - 0.02), L = 2 * ha - 0.05, h = 0.27; G.face([[-ha + 0.025, v, y - 0.03], [ha - 0.025, v, y - 0.03], [ha - 0.025, v, y + h], [-ha + 0.025, v, y + h]], [0, q, 0], goods(sd + (q > 0 ? 11 : 0), k), [[0, -0.03], [L, -0.03], [L, h], [0, h]]); if (k === 3) G.face([[-ha + 0.025, v, y + h * 0.75], [ha - 0.025, v, y + h * 0.75], [ha - 0.025, q * 0.03, y + h * 0.75], [-ha + 0.025, q * 0.03, y + h * 0.75]], [0, 0, 1], P('#6d5a48', 0.6)); } }
  },
  table(G, f, acc) { const y = f.ht; G.lathe(0, 0, [[0.27, 0], [0.27, 0.02], [0.04, 0.05], [0.032, y - 0.05], [0.2, y - 0.035]], STEEL, 18); G.lathe(0, 0, [[0.2, y - 0.035], [0.35, y - 0.03], [0.35, y], [0.001, y]], WOOD, 24); G.box(-0.05, 0.05, -0.03, 0.03, y, y + 0.09, acc); },
  stock(G, f, acc, sd) {
    const { ha, hb, ht } = f, h = i => { const v = Math.sin((i + sd) * 91.7) * 4375.5; return v - Math.floor(v); }; for (const s of [-ha + 0.02, ha - 0.02]) for (const v of [-hb + 0.02, hb - 0.02]) G.box(s - 0.02, s + 0.02, v - 0.02, v + 0.02, 0, ht, IRON, 'fblrt');
    for (let k = 0; k < 4; k++) { const y = 0.12 + k * (ht - 0.2) / 3.4; G.box(-ha, ha, -hb, hb, y - 0.03, y, IRON, 'fblrtd'); let s = -ha + 0.06; for (let i = 0; s < ha - 0.2; i++) { const w = 0.24 + 0.22 * h(k * 9 + i), t = 0.18 + 0.2 * h(k * 5 + i + 40), e = Math.min(ha - 0.05, s + w); if (h(k + i * 3 + 70) > 0.22) { G.box(s, e, -hb + 0.05, hb - 0.03 - 0.06 * h(i + k), y, y + t, CARD, 'blrt'); G.box((s + e) / 2 - 0.025, (s + e) / 2 + 0.025, -hb + 0.05, hb - 0.028 - 0.06 * h(i + k), y, y + t + 0.001, P('#cdb48a', 0.5), 'bt'); } s = e + 0.05; } }
  }
};
const SMOKE = 1.65;

/* What hangs on the walls and lies on the floor of the sales room: posters, the mat, a fire extinguisher, the name over the
   back wall */
function dress(F, p, A, acc, uv, I) {
  const { sp } = p, [s0, s1, v1] = sp.room, d = p.doors[0], [ds] = uv(d.x, d.z), T = WALL_T, inn = (s, v) => { const [x, , z] = F.p(s, v, 0); return pip(x, z, I); }, busy = (s, v, w) => p.furn.some(f => { const [a, b] = uv(f.cx, f.cz); return Math.abs(a - s) < w + Math.max(f.ha, f.hb) && Math.abs(b - v) < 0.9; }) || p.navs.some(q => { const [a, b] = uv(q.x, q.z); return Math.abs(a - s) < w + 0.9 && Math.abs(b - v) < 0.5; }) || p.doors.some(q => { const [a, b] = uv(q.x, q.z); return Math.abs(a - s) < w + q.w / 2 + 0.2 && Math.abs(b - v) < 0.7; });
  F.face([[ds - d.w / 2, T + 0.1, 0.006], [ds + d.w / 2, T + 0.1, 0.006], [ds + d.w / 2, T + 1.5, 0.006], [ds - d.w / 2, T + 1.5, 0.006]], [0, 0, 1], K('#3a3d40', FK.brush), [[0, 0], [2, 0], [2, 1.4], [0, 1.4]]);
  let k = 0; for (let s = s0 + 1; s < s1 - 0.8 && k < 4; s += 0.4) { if (!inn(s, v1 - 0.05) || busy(s, v1, 0.55) || p.wins.some(w => { const [a, b] = uv(w.x1 + w.tx * (w.s0 + w.s1) / 2, w.z1 + w.tz * (w.s0 + w.s1) / 2); return Math.abs(a - s) < 1.6 && Math.abs(b - v1) < 0.7; })) continue; F.box(s - 0.46, s + 0.46, v1 - 0.03, v1, 0.94, 2.28, IRON, 'flrtd'); F.sign('p_' + A.posters[k % A.posters.length], s, 0.98, 2.24, v1 - 0.031, -1, { glow: 0.35, w: 0.84 }); s += 1.5; k++; }
  if (A.sign && s1 - s0 > 6) { const m = (s0 + s1) / 2; if (inn(m, v1 - 0.05)) F.sign(A.sign[0] === 'minimarkets' || A.sign[0] === 'degviela' ? 'veikals' : A.sign[0], m, 2.62, 3.0, v1 - 0.005, -1, { tint: A.sign[1] === '#ffffff' ? A.accent : A.sign[1], glow: 0.7, deep: 0.03 }); }
  const e = d.w / 2 + 0.55; for (const q of [-1, 1]) { const s = ds + q * e; if (s > s0 + 0.4 && s < s1 - 0.4 && !busy(s, T + 0.3, 0.3)) { F.lathe(s, T + 0.32, [[0.15, 0], [0.16, 0.62], [0.13, 0.64], [0.13, 0.6], [0.001, 0.6]], STEEL, 16); break; } }
}

function shopTiles(p, sign) {
  if (p) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < p.outer.length; i += 2) { x0 = Math.min(x0, p.outer[i]); x1 = Math.max(x1, p.outer[i]); z0 = Math.min(z0, p.outer[i + 1]); z1 = Math.max(z1, p.outer[i + 1]); } TILES.push({ x0, z0, s: Math.max(x1 - x0, z1 - z0), p, m: null }); return; }
  MAT = fuelMaterial(sign, true); const B = new GB(true, true), was = STATE.GBC; STATE.GBC = null; new Pen(B, 0, 0, 1, 0).face(SPECK.map(([x, y, z]) => [x, z, y]), [0, 0, 1], WALL); speck(B.mesh(MAT)); STATE.GBC = was;
}
function shopLod(x, z, y) { if (TILES.length) lazyLod(TILES, x, z, y, NEAR, build, { soon: OPEN_R, margin: EARLY, keep: KEEP, reach: 0 }); }

export { shopLod, shopTiles };
