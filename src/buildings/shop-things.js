import { hb, rnd } from '../core/util.js';
import { quad } from '../fortress/hall-mesh.js';
import { REG } from './shop-goods.js';
import { SHOP } from './shop-material.js';

/* ---------- what stands in the shops, drawn (the plan: shop-layout.mjs, the hall: shop-draw.js) ----------
   One function for each kind of thing. It draws with a Pen in the frame of its thing: a to the right of who looks at its
   front, b out to him, y over the floor, the thing itself from −ha to ha and −hb to hb. */
const K = (c, kind, much = 0, third = 0) => ({ c: hb(c), i: [kind, Math.round(255 * much), Math.round(255 * third)] });
// a colour that is one in a few of many: made once
const made = new Map(), paint = (c, rough = 0.5, kind = SHOP.paint) => { const k = c + rough + kind; let q = made.get(k); if (!q) made.set(k, q = K(c, kind, rough)); return q; };
const reg = (name, r = 0) => { const l = REG[name]; return Array.isArray(l) ? l[Math.floor(r * l.length) % l.length] : l; };

const STEEL = K('#c9cdd0', SHOP.metal, 0.32), DARK = K('#23272b', SHOP.paint, 0.45), WHITE = K('#eceef0', SHOP.paint, 0.35), SHELF = K('#d6d9db', SHOP.paint, 0.4), BLACK = K('#121416', SHOP.paint, 0.3), RUBBER = K('#1b1c1e', SHOP.paint, 0.8);
const OAK = K('#b98f5e', SHOP.wood, 0.1), WALNUT = K('#6d4a30', SHOP.wood, 0.4), PINE = K('#c8a672', SHOP.wood, 0.7, 0.8), CARTON = ['#b08a5c', '#a57f52', '#ba9566'].map(c => K(c, SHOP.rough, 0)), WIRE = K('#d3d8db', SHOP.wire), LED = K('#fff6e4', SHOP.lamp, 0.55), LEDC = K('#f2f8ff', SHOP.lamp, 0.5);
const CLOTHS = ['#2b3a55', '#7c2f35', '#d9d3c6', '#3c4a3e', '#8c8f94', '#b88a5a', '#1f2226', '#5b7ea3', '#a9566a', '#c9b26a'], SOFT = ['#8b9aa6', '#a98f78', '#5c6b62', '#74525a'];
const ZERO = [[0, 0], [0, 0], [0, 0], [0, 0]];

class Pen {
  constructor(B, p, fy, seed) { this.B = B; this.p = p; this.fy = fy; this.seed = seed; this.n = 0; this.ux = p.ux; this.uz = p.uz; this.vx = -p.uz; this.vz = p.ux; }
  r(k) { return rnd(this.seed, k); }
  at(a, b, y) { const { p } = this; return [p.cx + this.ux * a + this.vx * b, this.fy + y, p.cz + this.uz * a + this.vz * b]; }
  dir(a, b, y) { return [this.ux * a + this.vx * b, y, this.uz * a + this.vz * b]; }
  quad(P, n, T, k) { quad(this.B, P.map(q => this.at(...q)), this.dir(...n), T, k); }
  // an upright face: across b (side ±1: it looks to ±b) or across a (end)
  face(a0, a1, y0, y1, b, side, k, T) { const s = side; this.quad([[a0, b, y0], [a1, b, y0], [a1, b, y1], [a0, b, y1]], [0, s, 0], T || (s > 0 ? [[a0, y0], [a1, y0], [a1, y1], [a0, y1]] : [[-a0, y0], [-a1, y0], [-a1, y1], [-a0, y1]]), k); }
  end(b0, b1, y0, y1, a, side, k, T) { const s = side; this.quad([[a, b0, y0], [a, b1, y0], [a, b1, y1], [a, b0, y1]], [s, 0, 0], T || (s < 0 ? [[b0, y0], [b1, y0], [b1, y1], [b0, y1]] : [[-b0, y0], [-b1, y0], [-b1, y1], [-b0, y1]]), k); }
  flat(a0, a1, b0, b1, y, side, k, T) { this.quad([[a0, b0, y], [a1, b0, y], [a1, b1, y], [a0, b1, y]], [0, 0, side], T || [[a0, b0], [a1, b0], [a1, b1], [a0, b1]], k); }
  // f front, b back, l, r ends, t top, u underside
  box(a0, a1, b0, b1, y0, y1, k, sides = 'fblrt') {
    for (const s of sides) if (s === 'f') this.face(a0, a1, y0, y1, b1, 1, k); else if (s === 'b') this.face(a0, a1, y0, y1, b0, -1, k); else if (s === 'l') this.end(b0, b1, y0, y1, a0, -1, k); else if (s === 'r') this.end(b0, b1, y0, y1, a1, 1, k); else this.flat(a0, a1, b0, b1, s === 't' ? y1 : y0, s === 't' ? 1 : -1, k);
  }
  /* a shelf of goods from y0 to y1 behind the face at b that looks to side: deep metres, lit by lamps of its own or not.
     at an end (end: ±1) from b0 to b1 instead */
  goods(name, r, a0, a1, y0, y1, b, side, deep, { back = 0.35, lit = 0, end = false } = {}) {
    const g = reg(name, r), off = Math.floor(r * 97) * 0.13, w = a1 - a0, k = { c: [Math.round(255 * deep), Math.round(255 * back), Math.round(255 * lit)], i: [SHOP.goods, g.i, Math.min(255, Math.round((y1 - y0) * 100))] }, T = flip => (flip ? [[w + off, 0], [off, 0], [off, y1 - y0], [w + off, y1 - y0]] : [[off, 0], [w + off, 0], [w + off, y1 - y0], [off, y1 - y0]]);
    if (end) this.end(a0, a1, y0, y1, b, side, k, T(side > 0)); else this.face(a0, a1, y0, y1, b, side, k, T(side < 0));
  }
  // a strip of an atlas laid flat (prices along a shelf, crates from above); up: metres of it along y
  strip(name, r, a0, a1, y0, y1, b, side, lit = 0) { const g = reg(name, r), w = a1 - a0, o = r * 3, H = g.h, k = { c: [200, 204, 207], i: [SHOP.flat, g.i, Math.round(255 * lit)] }; this.face(a0, a1, y0, y1, b, side, k, side > 0 ? [[o, 0], [o + w, 0], [o + w, H], [o, H]] : [[o + w, 0], [o, 0], [o, H], [o + w, H]]); }
  // goods cut out against what is behind them
  cut(name, r, a0, a1, y0, y1, b, side) { const g = reg(name, r), w = a1 - a0, o = r * 3; this.face(a0, a1, y0, y1, b, side, { c: [255, 255, 255], i: [SHOP.cut, g.i, 0] }, side > 0 ? [[o, 0], [o + w, 0], [o + w, y1 - y0], [o, y1 - y0]] : [[o + w, 0], [o, 0], [o, y1 - y0], [o + w, y1 - y0]]); }
  // a board of the signs; glow 0 … 1
  sign(name, a, y, w, b, side = 1, glow = 0.35, r = 0) { const g = reg(name, r), h = w * g.h / g.w, k = { c: [255, 255, 255], i: [SHOP.sign, g.i, Math.round(255 * glow)] }; this.face(a - w / 2, a + w / 2, y - h / 2, y + h / 2, b, side, k, side > 0 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[1, 0], [0, 0], [0, 1], [1, 1]]); return h; }
  // round about a vertical axis: prof [[radius, y], …], from the bottom up; sq: how wide along b against along a
  turn(a, b, prof, k, n = 8, sq = 1) {
    const C = Array.from({ length: n + 1 }, (_, i) => [Math.cos(2 * Math.PI * i / n), Math.sin(2 * Math.PI * i / n)]);
    for (let j = 0; j + 1 < prof.length; j++) { const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], sl = (r0 - r1) / (Math.hypot(r1 - r0, y1 - y0) || 1); for (let i = 0; i < n; i++) { const p = C[i], q = C[i + 1], N = c => this.dir(c[0] * Math.sqrt(1 - sl * sl), c[1] * Math.sqrt(1 - sl * sl), sl); quad(this.B, [this.at(a + p[0] * r0, b + p[1] * r0 * sq, y0), this.at(a + q[0] * r0, b + q[1] * r0 * sq, y0), this.at(a + q[0] * r1, b + q[1] * r1 * sq, y1), this.at(a + p[0] * r1, b + p[1] * r1 * sq, y1)], [N(p), N(q), N(q), N(p)], [[p[0], y0], [q[0], y0], [q[0], y1], [p[0], y1]], k); } }
  }
}

// what the rows of a supermarket hold, by the number of the row; and the shelves along the walls
const SETS = [['drink'], ['jar', 'box', 'jar'], ['box', 'bag'], ['coffee', 'sweet', 'coffee'], ['sweet', 'bag', 'sweet'], ['clean', 'care', 'clean'], ['home', 'fold', 'gadget'], ['pet', 'bag', 'pet'], ['box', 'jar', 'bag'], ['drink', 'drink', 'jar'], ['toy'], ['book'], ['pet', 'pet', 'home']];
const AISLE = ['drink', 'food', 'food', 'sweet', 'sweet', 'homeS', 'homeS', 'food', 'food', 'drink'];
const COLD = [['milk'], ['meat', 'cheese'], ['ready', 'milk', 'drink']], WALLS = { 5: ['bread', 'bread', 'coffee'], 6: ['shoe', 'shoe', 'shoebox'], 7: ['home', 'fold'], 8: ['toy'], 9: ['drug'], 10: ['book'], 11: ['beauty'], 12: ['pet', 'home'] };
const levels = (y0, y1, step) => { const n = Math.max(1, Math.round((y1 - y0) / step)), h = (y1 - y0) / n; return Array.from({ length: n }, (_, i) => [y0 + i * h, y0 + (i + 1) * h]); };

const DRAW = {
  gondola(q, { ha, hb: w, ht, c }, L) {
    const set = SETS[c % SETS.length], top = ht - 0.03, acc = L.accent;
    q.box(-ha, ha, -w + 0.03, w - 0.03, 0, 0.13, DARK, 'fblr'); q.box(-ha, ha, -0.03, 0.03, 0.13, ht + 0.02, SHELF, 'lrt');
    levels(0.13, top, 0.41).forEach(([a, b], j) => {
      for (const s of [-1, 1]) {
        const e = j ? w - 0.07 : w - 0.02, n = Math.max(1, Math.round(ha / 1.25)); q.box(-ha, ha, s > 0 ? 0 : -e, s > 0 ? e : 0, a, a + 0.028, SHELF, s > 0 ? 'lr' : 'lr');
        q.strip('price', q.r(j * 7 + s + 3), -ha, ha, a - 0.008, a + 0.036, s * (e + 0.004), s); q.flat(-ha, ha, s > 0 ? e - 0.05 : -e, s > 0 ? e : -e + 0.05, a + 0.036, 1, SHELF);
        for (let i = 0; i < n; i++) { const u = -ha + 2 * ha * i / n, r = q.r(j * 31 + i * 7 + (s > 0 ? 400 : 0)); q.goods(set[(j + (i >> 1)) % set.length], r, u, u + 2 * ha / n, a + 0.036, b - 0.008, s * (e - 0.012), s, e - 0.05); q.box(u - 0.012, u + 0.012, s > 0 ? e - 0.03 : -e + 0.006, s > 0 ? e - 0.006 : -e + 0.03, a, b, SHELF, s > 0 ? 'f' : 'b'); }
      }
    });
    for (const s of [-1, 1]) {   // the ends: goods of the week under a poster
      const a = s * ha; q.end(-w + 0.02, w - 0.02, 0.13, top, a - s * 0.002, s, SHELF); for (const [y0, y1] of levels(0.13, top - 0.34, 0.42)) q.goods(set[0], q.r(77 + s + y0), -w + 0.05, w - 0.05, y0 + 0.02, y1 - 0.02, a + s * 0.012, s, 0.22, { end: true });
      const g = reg('poster', q.r(5 + s)), T = [[0, 0], [1, 0], [1, 1], [0, 1]]; q.end(-w + 0.05, w - 0.05, top - 0.32, top + 0.12, a + s * 0.014, s, { c: [255, 255, 255], i: [SHOP.sign, g.i, 60] }, s < 0 ? T : [T[1], T[0], T[3], T[2]]);
    }
    if (ha > 1.9 && L.ceil > 3.9) { const y = Math.min(3.05, L.ceil - 0.6); q.box(-1.15, 1.15, -0.03, 0.03, y - 0.24, y + 0.24, acc, 'lrtu'); for (const s of [-1, 1]) { q.sign('s:' + (AISLE[c] || 'sale'), 0, y, 2.24, s * 0.034, s, 0.3); q.box(s * 0.9 - 0.006, s * 0.9 + 0.006, -0.006, 0.006, y + 0.24, L.ceil, STEEL, 'fblr'); } }
  },
  fridge(q, { ha, hb: w, ht, c }) {   // an open cold cabinet along a wall
    const set = COLD[c % COLD.length], d = 2 * w, f = w - 0.02, n = Math.max(1, Math.round(ha / 0.625)); q.box(-ha, ha, -w, w, 0, 0.3, DARK, 'flr'); for (let y = 0.07; y < 0.26; y += 0.05) q.box(-ha + 0.05, ha - 0.05, w - 0.001, w + 0.006, y, y + 0.018, STEEL, 'ft');
    for (const s of [-1, 1]) q.box(s > 0 ? ha - 0.04 : -ha, s > 0 ? ha : -ha + 0.04, -w, w, 0.3, ht, WHITE, 'fblr'); q.box(-ha, ha, -w, w + 0.02, ht - 0.26, ht, WHITE, 'ftu'); q.box(-ha + 0.05, ha - 0.05, w - 0.08, w - 0.05, ht - 0.275, ht - 0.26, LEDC, 'fu');
    levels(0.34, ht - 0.27, 0.36).forEach(([a, b], j) => { const e = f - (j ? 0.1 : 0); for (let i = 0; i < n; i += 2) { const u0 = -ha + 0.04 + (2 * ha - 0.08) * i / n, u1 = Math.min(ha - 0.04, u0 + (2 * ha - 0.08) * 2 / n); q.goods(set[(j + (i >> 2)) % set.length], q.r(j * 13 + i), u0, u1, a + 0.036, b - 0.004, e - 0.01, 1, d - 0.2 - (j ? 0.1 : 0), { back: 0.9, lit: 0.85 }); } q.strip('price', q.r(j), -ha + 0.04, ha - 0.04, a - 0.01, a + 0.036, e, 1, 0.5); q.flat(-ha + 0.04, ha - 0.04, e - 0.06, e, a + 0.036, 1, WHITE); });
    for (let i = 0; i <= n; i++) { const u = -ha + 0.02 + (2 * ha - 0.04) * i / n; q.box(u - 0.018, u + 0.018, w - 0.01, w + 0.012, 0.3, ht - 0.26, BLACK, 'flr'); if (i) q.box(u - 0.075, u - 0.055, w + 0.012, w + 0.045, 0.95, 1.4, STEEL, 'flr'); }   // the frames of its glass doors and their handles
  },
  freezer(q, { ha, hb: w, ht }) {
    q.box(-ha, ha, -w, w, 0.08, ht, WHITE, 'fblr'); q.box(-ha + 0.04, ha - 0.04, -w + 0.04, w - 0.04, 0, 0.08, BLACK, 'fblr'); for (const s of [-1, 1]) { q.face(-ha, ha, ht * 0.42, ht * 0.6, s * (w + 0.003), s, K('#2a6ab0', SHOP.paint, 0.35)); q.strip('price', q.r(s + 3), -ha + 0.03, ha - 0.03, ht - 0.06, ht - 0.012, s * (w + 0.004), s, 0.2); }
    const r = 0.055, y = ht - 0.17, g = reg('frozen', 0), k = { c: [240, 246, 250], i: [SHOP.flat, g.i, 70] }; q.box(-ha, ha, -w, -w + r, ht - 0.01, ht, DARK, 't'); q.box(-ha, ha, w - r, w, ht - 0.01, ht, DARK, 't'); for (const s of [-1, 1]) q.box(s > 0 ? ha - r : -ha, s > 0 ? ha : -ha + r, -w, w, ht - 0.01, ht, DARK, 't');
    q.flat(-ha + r, ha - r, -w + r, 0, y, 1, k, [[2 * ha, 0.95], [0, 0.95], [0, 0], [2 * ha, 0]]); q.flat(-ha + r, ha - r, 0, w - r, y, 1, k, [[0, 0.95], [2 * ha, 0.95], [2 * ha, 0], [0, 0]].map(([a, b]) => [a + 0.4, 0.95 - b]));
    for (const s of [-1, 1]) { q.face(-ha + r, ha - r, y, ht, s * (w - r), -s, WHITE); q.end(-w + r, w - r, y, ht, s * (ha - r), -s, WHITE); } q.box(-ha + r, ha - r, -0.02, 0.02, y, ht + 0.02, STEEL, 'fbt'); for (let a = -ha + 0.83; a < ha - 0.2; a += 0.83) q.box(a - 0.012, a + 0.012, -w + r, w - r, ht - 0.02, ht + 0.006, STEEL, 'lrt');
  },
  produce(q, { ha, hb: w, ht, c }) {   // a stand with crates down both its sides
    q.box(-ha, ha, -w + 0.06, w - 0.06, 0, 0.12, DARK, 'fblr'); q.box(-ha, ha, -w, w, 0.12, 0.62, PINE, 'fblr'); const y0 = 0.64, y1 = ht - 0.04, g = reg('crate', q.r(c)), k = { c: [40, 60, 40], i: [SHOP.flat, g.i, 0] }, n = Math.hypot(w, y1 - y0), o = Math.floor(q.r(2) * 6) * g.w / 6;
    for (const s of [-1, 1]) { q.quad([[-ha, s * w, y0], [ha, s * w, y0], [ha, 0, y1], [-ha, 0, y1]], [0, s * (y1 - y0) / n, w / n], (s > 0 ? [[o, 0], [o + 2 * ha, 0], [o + 2 * ha, g.h], [o, g.h]] : [[o + 2 * ha, 0], [o, 0], [o, g.h], [o + 2 * ha, g.h]]).map(([a, b]) => [a * g.w / 3 / 0.5 * 0.5, b]), k); q.strip('price', q.r(9 + s), -ha, ha, 0.6, 0.65, s * (w + 0.006), s); q.quad([[s * ha, -w, y0], [s * ha, w, y0], [s * ha, 0, y1 + 0.03]], [s, 0, 0], [[0, 0], [1, 0], [0.5, 0.4]], PINE); }
    q.box(-0.012, 0.012, -0.012, 0.012, y1, y1 + 0.62, STEEL, 'fblr'); for (const s of [-1, 1]) q.sign('s:veg', 0, y1 + 0.7, 0.9, s * 0.014, s, 0.25);
  },
  counter(q, p, L) { if (p.c) cafeBar(q, p, L); else deliBar(q, p); },
  bakery(q, { ha, hb: w, ht }) {
    const f = w - 0.05, brown = K('#4a2f1e', SHOP.paint, 0.5); q.box(-ha, ha, -w, w, 0, 0.5, WALNUT, 'flr'); for (const s of [-1, 1]) q.box(s > 0 ? ha - 0.05 : -ha, s > 0 ? ha : -ha + 0.05, -w, w - 0.02, 0.5, ht, WALNUT, 'flr'); q.box(-ha, ha, -w, w + 0.14, ht - 0.3, ht, brown, 'ftulr'); q.box(-ha + 0.06, ha - 0.06, w - 0.1, w - 0.06, ht - 0.315, ht - 0.3, K('#ffd49a', SHOP.lamp, 0.6), 'fu');
    levels(0.54, ht - 0.32, 0.38).forEach(([a, b], j) => { const e = f - j * 0.09, n = Math.max(1, Math.round(ha / 1.25)); for (let i = 0; i < n; i++) q.goods('bread', q.r(j * 5 + i), -ha + 0.05 + (2 * ha - 0.1) * i / n, -ha + 0.05 + (2 * ha - 0.1) * (i + 1) / n, a + 0.03, b - 0.01, e, 1, 0.42, { back: 0.55, lit: 0.6 }); q.box(-ha + 0.05, ha - 0.05, e - 0.02, e + 0.03, a - 0.01, a + 0.03, OAK, 'ft'); q.strip('price', q.r(j + 3), -ha + 0.05, ha - 0.05, a - 0.016, a + 0.026, e + 0.034, 1, 0.3); });
  },
  wine(q, { ha, hb: w, ht }) { woodShelf(q, ha, w, ht, () => 'wine', 0.37, 0.25, WALNUT); },
  shelf(q, { ha, hb: w, ht, c }) {
    const set = WALLS[c] || WALLS[7]; if (c === 5 || c === 7 || c === 10) { woodShelf(q, ha, w, ht, j => set[j % set.length], 0.4, c === 5 ? 0.3 : 0.12, c === 10 ? WALNUT : OAK); return; }
    const white = WHITE, f = w - 0.02; q.box(-ha, ha, -w, w, 0, 0.12, DARK, 'flr'); for (const s of [-1, 1]) q.box(s > 0 ? ha - 0.03 : -ha, s > 0 ? ha : -ha + 0.03, -w, w, 0.12, ht, white, 'fblr'); q.box(-ha, ha, -w, w, ht - 0.1, ht, white, 'ftu'); q.box(-ha + 0.04, ha - 0.04, f - 0.03, f - 0.01, ht - 0.112, ht - 0.1, LEDC, 'fu');
    levels(0.12, ht - 0.12, c === 6 ? 0.33 : 0.39).forEach(([a, b], j) => { const n = Math.max(1, Math.round(ha / 1.25)); for (let i = 0; i < n; i++) q.goods(set[(j + i) % set.length], q.r(j * 11 + i), -ha + 0.03 + (2 * ha - 0.06) * i / n, -ha + 0.03 + (2 * ha - 0.06) * (i + 1) / n, a + 0.03, b - 0.006, f, 1, 2 * w - 0.1, { back: 0.8, lit: 0.35 }); q.box(-ha + 0.03, ha - 0.03, f - 0.01, f + 0.012, a, a + 0.03, white, 'ft'); });
  },
  till(q, { ha, hb: w, c }, L) {   // the belt, the scanner, the seat behind them, sweets at its near end, a number on a post
    const acc = L.accent, b1 = w, b0 = -w * 0.1; q.box(-ha, ha, b0, b1, 0.1, 0.82, WHITE, 'fblr'); q.box(-ha + 0.04, ha - 0.04, b0 + 0.03, b1 - 0.03, 0, 0.1, BLACK, 'fblr'); q.face(-ha, ha, 0.52, 0.7, b1 + 0.004, 1, acc); q.box(-ha, ha, b0, b1, 0.82, 0.86, STEEL, 'fblr'); q.flat(-ha, ha, b0, b1, 0.86, 1, STEEL); q.flat(-ha + 0.08, 0.35, b0 + 0.07, b1 - 0.07, 0.864, 1, RUBBER); q.flat(0.45, 0.8, b0 + 0.1, b1 - 0.12, 0.866, 1, BLACK); q.flat(0.9, ha - 0.06, b0 + 0.06, b1 - 0.06, 0.865, 1, SHELF);
    q.box(0.1, 0.95, -w, -w * 0.86, 0, 1.0, acc, 'fblrt'); q.box(0.42, 0.84, b0 - 0.04, b0 + 0.02, 1.0, 1.34, BLACK, 'fblrt'); q.face(0.45, 0.81, 1.04, 1.31, b0 - 0.042, -1, K('#8fb8d8', SHOP.screen, q.r(1))); q.box(0.6, 0.66, b0 - 0.02, b0, 0.86, 1.02, BLACK, 'fblr'); q.box(1.02, 1.12, b1 - 0.2, b1 - 0.14, 0.86, 1.16, BLACK, 'fblrt'); q.face(1.025, 1.115, 1.0, 1.14, b1 - 0.139, 1, LEDC);
    q.turn(0.2, -w * 0.5, [[0.17, 0], [0.17, 0.03], [0.03, 0.05], [0.03, 0.48], [0.2, 0.5], [0.2, 0.56], [0.001, 0.57]], BLACK, 10);
    for (const [y0, y1] of [[0.2, 0.52], [0.54, 0.86], [0.88, 1.2]]) q.goods('sweet', q.r(y0 * 9), b0, b1, y0, y1, -ha - 0.012, -1, 0.18, { end: true, back: 0.6 }); q.box(-ha - 0.01, -ha + 0.02, b0, b1, 0.86, 1.24, SHELF, 'fbrt');
    q.box(-0.02, 0.02, b0 + 0.0, b0 + 0.04, 0.86, 2.32, STEEL, 'fblr'); q.box(-0.36, 0.4, b0 - 0.02, b0 + 0.06, 2.16, 2.34, acc, 'lrtu'); q.sign('s:tills', 0.02, 2.25, 0.76, b0 + 0.062, 1, 0.3); q.sign('s:tills', 0.02, 2.25, 0.76, b0 - 0.022, -1, 0.3); q.box(-0.05, 0.09, b0 - 0.01, b0 + 0.05, 2.34, 2.4, c % 3 === 2 ? K('#b0b5b8', SHOP.paint, 0.4) : K('#54c878', SHOP.lamp, 0.12), 'fblrt');
  },
  self(q, { ha, hb: w, ht }, L) { q.box(-ha, ha, -w, w - 0.05, 0.08, 0.88, WHITE, 'fblr'); q.box(-ha + 0.03, ha - 0.03, -w + 0.03, w - 0.08, 0, 0.08, BLACK, 'fblr'); for (const s of [-1, 1]) q.face(-ha, ha, 0.46, 0.74, s > 0 ? w - 0.046 : -w - 0.004, s, L.accent); q.face(-0.2, 0.2, 0.98, ht - 0.05, -w + 0.016, -1, L.accent); q.box(-ha, ha, -w, w, 0.88, 0.93, STEEL, 'fblrt'); q.box(-0.2, 0.2, -w + 0.02, -w + 0.09, 0.98, ht - 0.05, BLACK, 'fblrt'); q.face(-0.175, 0.175, 1.02, ht - 0.09, -w + 0.095, 1, K('#7fc0e8', SHOP.screen, q.r(1))); q.flat(-0.16, 0.16, 0.0, w - 0.06, 0.934, 1, BLACK); q.box(ha - 0.05, ha - 0.02, -w + 0.02, -w + 0.05, 0.93, 1.95, STEEL, 'fblr'); q.turn(ha - 0.035, -w + 0.035, [[0.04, 1.95], [0.04, 2.06], [0.001, 2.07]], K('#58d078', SHOP.lamp, 0.35), 8); },
  trolleys(q, { ha, hb: w }, L) {   // a row of them, one pushed into another, between two rails
    const red = L.accent, n = Math.max(3, Math.floor((2 * ha - 0.9) / 0.23)); for (const s of [-1, 1]) for (const y of [0.3, 0.55]) q.box(-ha, ha, s * w - 0.015, s * w + 0.015, y, y + 0.03, STEEL, 'fbtu');
    for (let i = 0; i <= n; i++) {
      const a = -ha + 0.05 + (2 * ha - 0.95) * i / n, b = w - 0.12, y0 = 0.52, y1 = 0.98, full = i === n, l = full ? 0.85 : 0.24;
      q.quad([[a, b, y1], [a, -b, y1], [a + 0.04, -b, y0 - 0.08], [a + 0.04, b, y0 - 0.08]], [-1, 0, 0], [[0, 0.5], [2 * b, 0.5], [2 * b, 0], [0, 0]], WIRE); for (const s of [-1, 1]) q.quad([[a, s * b, y0 - 0.06], [a + l, s * (b - 0.02 * l), y0], [a + l, s * (b - 0.02 * l), y1 - 0.12 * l], [a, s * b, y1]], [0, s, 0], [[0, 0], [l, 0], [l, 0.46], [0, 0.46]], WIRE);
      q.box(a - 0.05, a - 0.02, -b, b, y1 + 0.01, y1 + 0.04, red, 'fblrtu'); if (full) q.quad([[a + l, b, y0], [a + l, -b, y0], [a + l, -b, y1 - 0.1], [a + l, b, y1 - 0.1]], [1, 0, 0], [[0, 0], [2 * b, 0], [2 * b, 0.4], [0, 0.4]], WIRE);
      for (const s of [-1, 1]) { q.box(a, a + 0.03, s * b - 0.012, s * b + 0.012, 0.1, y1, STEEL, 'lrfb'); q.box(a - 0.02, a + 0.08, s * b - 0.015, s * b + 0.015, 0, 0.1, RUBBER, 'fblr'); if (full) q.box(a + l - 0.1, a + l, s * (b - 0.06) - 0.015, s * (b - 0.06) + 0.015, 0, 0.1, RUBBER, 'fblr'); }
    }
  },
  flowers(q, { ha, hb: w, ht }) {
    for (let j = 0; j < 3; j++) { const y = 0.12 + j * 0.24, b0 = w - 0.33 * (j + 1), b1 = b0 + 0.33; q.box(-ha, ha, b0, b1, 0, y, PINE, 'flrt'); for (let a = -ha + 0.2, i = 0; a < ha - 0.1; a += 0.34, i++) { const m = (b0 + b1) / 2, k = K(['#d8334a', '#f0c93a', '#f3f0ea', '#c65ab0', '#f08a3a', '#8a5ac8'][Math.floor(q.r(j * 9 + i) * 6)], SHOP.cloth); q.turn(a, m, [[0.09, y], [0.12, y + 0.24]], K(['#3a4046', '#7b8288'][i % 2], SHOP.paint, 0.4), 7); leaves(q, a, m, y + 0.34, 0.15, 7, K('#3f7a34', SHOP.cloth)); for (let f = 0; f < 9; f++) { const t = f * 2.4, r = 0.03 + 0.105 * Math.sqrt(f / 9), h = y + 0.5 + 0.06 * q.r(f + i); q.turn(a + r * Math.cos(t), m + r * Math.sin(t), [[0.012, h - 0.03], [0.036, h], [0.02, h + 0.02], [0.001, h + 0.012]], k, 5); } } }
    if (ht) q.sign('poster', 0, 1.16, 0.7, -w + 0.02, 1, 0.2, q.r(4));
  },
  pallet(q, { ha, hb: w, ht, c }) {
    for (const s of [-1, 0, 1]) q.box(-ha, ha, s * (w - 0.05) - 0.05, s * (w - 0.05) + 0.05, 0, 0.1, PINE, 'fblr'); q.box(-ha, ha, -w, w, 0.1, 0.13, PINE, 'fblrt'); const y1 = ht - 0.05;
    if (!c) { cartons(q, -ha + 0.03, ha - 0.03, -w + 0.03, w - 0.03, 0.13, y1, 3); return; }
    const set = SETS[(c * 3 + Math.floor(q.r(8) * 9)) % 10], L = levels(0.13, y1, 0.34), k = CARTON[c % 3]; for (const [j, [a, b]] of L.entries()) { const nm = set[j % set.length], r = q.r(j); for (const s of [-1, 1]) { q.goods(nm, r, -ha + 0.03, ha - 0.03, a + 0.05, b, s * (w - 0.03), s, 0.16); q.goods(nm, r + 0.1, -w + 0.03, w - 0.03, a + 0.05, b, s * (ha - 0.03), s, 0.16, { end: true }); } q.box(-ha + 0.02, ha - 0.02, -w + 0.02, w - 0.02, a, a + 0.055, k, 'fblrt'); }
    const g = reg('crate', 0); if (g) q.flat(-ha + 0.03, ha - 0.03, -w + 0.03, w - 0.03, y1, 1, k); q.box(-0.015, 0.015, -0.015, 0.015, y1, y1 + 0.5, STEEL, 'fblr'); for (const s of [-1, 1]) q.sign('poster', 0, y1 + 0.52, 0.62, s * 0.017, s, 0.2, q.r(3));
  },
  rack(q, { ha, hb: w, ht }) {
    const blue = K('#1f4f94', SHOP.paint, 0.4), or = K('#e0701c', SHOP.paint, 0.4), n = ht > 2.2 ? 3 : 2, h = ht / n; for (const a of [-1, 1]) for (const b of [-1, 1]) q.box(a * (ha - 0.04) - 0.04, a * (ha - 0.04) + 0.04, b * (w - 0.04) - 0.04, b * (w - 0.04) + 0.04, 0, ht, blue, 'fblrt');
    for (let j = 0; j < n; j++) { const y = j * h + (j ? 0 : 0.02); if (j) { for (const b of [-1, 1]) q.box(-ha + 0.08, ha - 0.08, b * (w - 0.03) - 0.025, b * (w - 0.03) + 0.025, y - 0.1, y, or, 'fbtu'); q.flat(-ha + 0.08, ha - 0.08, -w + 0.05, w - 0.05, y - 0.01, 1, PINE); q.flat(-ha + 0.08, ha - 0.08, -w + 0.05, w - 0.05, y - 0.03, -1, PINE); } cartons(q, -ha + 0.12, ha - 0.12, -w + 0.06, w - 0.06, y, y + (h - 0.16) * (0.6 + 0.4 * q.r(j)), 4 + j); }
  },
  // a high rack of a builders' store: goods one takes by hand down to 2.1 m on both its sides, wrapped pallets over them
  high(q, { ha, hb: w, ht, c, sign }, L) {
    const steel = paint('#3f474d', 0.45), beam = paint('#e0701c', 0.4), bays = Math.max(1, Math.round(2 * ha / 2.75)), bw = 2 * ha / bays, stock = STOCK[c % STOCK.length];
    for (let i = 0; i <= bays; i++) for (const s of [-1, 1]) for (const b of [s * (w - 0.05), s * 0.12]) { const a = Math.max(-ha + 0.045, Math.min(ha - 0.045, -ha + i * bw)); q.box(a - 0.045, a + 0.045, b - 0.05, b + 0.05, 0, ht, steel, 'fblr'); }
    for (const y of [2.15, 3.4, 4.55]) { for (const s of [-1, 1]) q.box(-ha, ha, s * (w - 0.05) - 0.03, s * (w - 0.05) + 0.03, y - 0.12, y, beam, 'fbtu'); q.flat(-ha, ha, -w + 0.08, w - 0.08, y - 0.02, 1, PINE); q.flat(-ha, ha, -w + 0.08, w - 0.08, y - 0.05, -1, PINE); }
    for (let i = 0; i < bays; i++) {
      const a0 = -ha + i * bw + 0.07, a1 = a0 + bw - 0.14;
      if (stock.long) for (const [y0, y1] of [[0.1, 0.95], [1.05, 1.95]]) planks(q, a0 - 0.07, a1 + 0.07, -w + 0.12, w - 0.12, y0, y1 - 0.2 * q.r(i), i + y0 * 7, stock.long);
      else if (stock.sacks) for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const a = a0 + (a1 - a0) * k / 2, b = a0 + (a1 - a0) * (k + 1) / 2 - 0.05; sacks(q, a, b, s > 0 ? 0.08 : -w + 0.06, s > 0 ? w - 0.06 : -0.08, 0.13, 1.1 + 0.8 * q.r(i * 5 + k + s), stock.sacks[Math.floor(q.r(i * 3 + k + s + 9) * stock.sacks.length)]); }
      else for (const s of [-1, 1]) levels(0.12, 2.02, 0.475).forEach(([y0, y1], j) => { const f = s * (w - 0.1); q.box(a0, a1, s > 0 ? 0.06 : -w + 0.09, s > 0 ? w - 0.09 : -0.06, y0, y0 + 0.03, SHELF, 'fbu'); q.strip('price', q.r(j + i * 3 + s), a0, a1, y0 - 0.006, y0 + 0.036, s * (w - 0.086), s); q.goods(stock.goods[(j + (i >> 1)) % stock.goods.length], q.r(j * 17 + i * 5 + s + 2), a0, a1, y0 + 0.036, y1 - 0.01, f, s, w - 0.25, { back: 0.5 }); });
      if (!stock.long && !stock.sacks) q.box(a0, a1, -0.02, 0.02, 0.1, 2.02, SHELF, 'fb');
      for (const [j, y] of [2.17, 3.42, 4.57].entries()) for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {   // the pallets
        const r = q.r(i * 31 + j * 7 + k * 3 + s + 40); if (r < 0.14) continue; const a = a0 + (a1 - a0) * k / 2 + 0.05, b = a0 + (a1 - a0) * (k + 1) / 2 - 0.06, h = (j === 2 ? 0.75 : 0.9) * (0.62 + 0.38 * q.r(i + j * 11 + k * 5 + s)), z0 = s > 0 ? 0.1 : -w + 0.08, z1 = s > 0 ? w - 0.08 : -0.1;
        q.box(a, b, z0, z1, y, y + 0.12, PINE, 'fblr'); q.box(a + 0.02, b - 0.02, z0 + 0.02, z1 - 0.02, y + 0.12, y + 0.12 + h, WRAP[Math.floor(r * 97) % WRAP.length], 'fblrt');
        q.box(a + 0.012, b - 0.012, z0 + 0.012, z1 - 0.012, y + 0.12 + h * 0.42, y + 0.12 + h * 0.5, CARTON[k], 'fblr');
      }
    }
    if (sign && L.ceil > 6.2) for (const s of [-1, 1]) { q.end(-0.95, 0.95, 4.3, 5.2, s * (ha + 0.012), s, L.accent); const g = reg('s:' + sign), T = [[0, 0], [1, 0], [1, 1], [0, 1]]; q.end(-0.94, 0.94, 4.58, 4.92, s * (ha + 0.022), s, { c: [255, 255, 255], i: [SHOP.sign, g.i, 90] }, s < 0 ? T : [T[1], T[0], T[3], T[2]]); }
  },
  rail(q, { ha, hb: w, ht, c }) {
    if (c === 0) { for (const s of [-1, 1]) { q.box(s * (ha - 0.03) - 0.015, s * (ha - 0.03) + 0.015, -0.015, 0.015, 0.04, ht, BLACK, 'fblrt'); q.box(s * (ha - 0.03) - 0.02, s * (ha - 0.03) + 0.02, -w + 0.02, w - 0.02, 0, 0.04, BLACK, 'fblrt'); } q.box(-ha + 0.03, ha - 0.03, -0.014, 0.014, ht - 0.05, ht - 0.022, BLACK, 'fbtu'); coats(q, -ha + 0.08, ha - 0.08, -0.2, 0.2, ht - 1.13, ht - 0.03, q.r(1)); return; }
    const back = K(c === 2 ? '#2a2f36' : '#e4ded4', SHOP.paint, 0.6), n = Math.max(1, Math.round(ha / 0.625)); q.face(-ha, ha, 0, ht, -w + 0.02, 1, back); q.box(-ha, ha, -w, w - 0.08, 0.02, 0.1, c === 2 ? BLACK : OAK, 'ftlr');
    for (let i = 0; i < n; i++) { const a = -ha + 2 * ha * i / n, b = a + 2 * ha / n, two = q.r(i) < 0.35; if (two) { q.box(a + 0.06, b - 0.06, -w + 0.03, w - 0.1, 0.62, 0.65, OAK, 'fltru'); stacks(q, a + 0.1, b - 0.1, -w + 0.06, w - 0.12, 0.65, i); q.box(a + 0.06, b - 0.06, -w + 0.03, w - 0.1, 1.12, 1.15, OAK, 'fltru'); stacks(q, a + 0.1, b - 0.1, -w + 0.06, w - 0.12, 1.15, i + 5); stacks(q, a + 0.1, b - 0.1, -w + 0.06, w - 0.12, 0.1, i + 9); } else { q.box(a + 0.05, b - 0.05, -0.012, 0.012, 1.42, 1.444, STEEL, 'fbtu'); coats(q, a + 0.07, b - 0.07, -0.18, 0.17, 0.33, 1.43, q.r(i + 20)); } q.box(a + 0.06, b - 0.06, -w + 0.03, w - 0.12, 1.68, 1.71, OAK, 'fltru'); if (q.r(i + 3) < 0.7) stacks(q, a + 0.1, b - 0.1, -w + 0.06, w - 0.14, 1.71, i + 13); }
    q.box(-ha, ha, -w + 0.02, -w + 0.06, ht - 0.03, ht, LED, 'fut');
  },
  table(q, { ha, hb: w, ht, c }) {
    const t = c === 4 ? OAK : c === 5 ? WHITE : WALNUT; q.box(-ha, ha, -w, w, ht - 0.05, ht, t, 'fblrtu'); for (const a of [-1, 1]) for (const b of [-1, 1]) q.box(a * (ha - 0.06) - 0.025, a * (ha - 0.06) + 0.025, b * (w - 0.06) - 0.025, b * (w - 0.06) + 0.025, 0, ht - 0.05, c === 4 ? OAK : BLACK, 'fblr');
    if (c === 4) { q.turn(0, 0, [[0.05, ht], [0.09, ht + 0.1], [0.04, ht + 0.22]], WHITE, 9); leaves(q, 0, 0, ht + 0.32, 0.16, 8, K('#4c7a3f', SHOP.cloth)); for (const s of [-1, 1]) { q.turn(s * ha * 0.55, 0, [[0.13, ht + 0.003], [0.14, ht + 0.012], [0.001, ht + 0.013]], WHITE, 12); } }
    else if (c === 5) { for (const s of [-1, 1]) q.cut('shoe', q.r(s + 2), -ha + 0.05, ha - 0.05, ht, ht + 0.3, s * w * 0.4, s); } else { stacks(q, -ha + 0.08, ha - 0.08, -w + 0.05, -0.03, ht, 1); stacks(q, -ha + 0.08, ha - 0.08, 0.03, w - 0.05, ht, 7); if (ht < 1) { q.box(-ha + 0.06, ha - 0.06, -w + 0.06, w - 0.06, 0.24, 0.27, t, 'fblrt'); stacks(q, -ha + 0.1, ha - 0.1, -w + 0.1, w - 0.1, 0.27, 11); } }
  },
  dummy(q, { ha }) { q.box(-ha, ha, -0.35, 0.35, 0, 0.12, WHITE, 'fblrt'); for (const s of [-1, 1]) mannequin(q, s * ha * 0.48, 0.02 * s, 0.12, s + 3); },
  bed(q, { ha, hb: w, c }) {   // its head at −a
    const cl = K(SOFT[c % 4], SHOP.cloth), wh = K('#f1efe9', SHOP.cloth); q.box(-ha, ha, -w, w, 0.06, 0.26, c % 2 ? OAK : K('#77736b', SHOP.cloth), 'fblr'); q.box(-ha + 0.02, ha - 0.02, -w + 0.02, w - 0.02, 0.26, 0.46, wh, 'fblrt'); q.box(-ha * 0.42, ha + 0.015, -w - 0.02, w + 0.02, 0.2, 0.52, cl, 'fblrt'); q.box(-ha * 0.42 - 0.22, -ha * 0.42 + 0.002, -w - 0.015, w + 0.015, 0.24, 0.54, wh, 'fblrt');
    for (const s of [-1, 1]) { q.box(-ha + 0.1, -ha + 0.5, s * w * 0.48 - w * 0.4, s * w * 0.48 + w * 0.4, 0.46, 0.6, wh, 'fblrt'); q.box(-ha + 0.36, -ha + 0.6, s * w * 0.4 - 0.2, s * w * 0.4 + 0.2, 0.5, 0.68, cl, 'fblrt'); } q.box(-ha - 0.06, -ha, -w - 0.03, w + 0.03, 0, 1.06, c % 2 ? OAK : K('#77736b', SHOP.cloth), 'fblrt');
  },
  sofa(q, { ha, hb: w, ht, c }) { const k = K(SOFT[(c + 1) % 4], SHOP.cloth), k2 = K(SOFT[(c + 2) % 4], SHOP.cloth); for (const a of [-1, 1]) for (const b of [-1, 1]) q.box(a * (ha - 0.08) - 0.025, a * (ha - 0.08) + 0.025, b * (w - 0.08) - 0.025, b * (w - 0.08) + 0.025, 0, 0.12, WALNUT, 'fblr'); q.box(-ha, ha, -w, w, 0.12, 0.3, k, 'fblr'); q.box(-ha, ha, -w, -w + 0.2, 0.3, ht, k, 'fblrt'); for (const s of [-1, 1]) { q.box(s > 0 ? ha - 0.17 : -ha, s > 0 ? ha : -ha + 0.17, -w, w, 0.3, 0.6, k, 'fblrt'); q.box(s > 0 ? 0.01 : -ha + 0.18, s > 0 ? ha - 0.18 : -0.01, -w + 0.2, w + 0.02, 0.3, 0.45, k, 'fblrt'); q.box(s * ha * 0.45 - 0.2, s * ha * 0.45 + 0.2, -w + 0.2, -w + 0.34, 0.45, 0.76, k2, 'fblrt'); } },
  desk(q, { ha, hb: w, ht, c }, L) { q.box(-ha, ha, -w, w, 0, ht - 0.05, c % 2 ? WHITE : WALNUT, 'fblr'); q.box(-ha - 0.02, ha + 0.02, -w - 0.02, w + 0.03, ht - 0.05, ht, c % 2 ? OAK : WHITE, 'fblrtu'); q.face(-ha + 0.1, ha - 0.1, 0.1, 0.16, w + 0.003, 1, LED); q.box(-0.42, -0.08, -0.05, -0.01, ht + 0.08, ht + 0.32, BLACK, 'fblrt'); q.face(-0.4, -0.1, ht + 0.1, ht + 0.3, -0.052, -1, K('#9cc4e0', SHOP.screen, q.r(1))); q.box(-0.28, -0.22, -0.06, 0, ht, ht + 0.08, BLACK, 'fblr'); q.box(0.3, 0.42, 0.02, 0.2, ht, ht + 0.06, BLACK, 'fblrt'); q.sign('poster', 0.02, ht * 0.55, 0.6, w + 0.004, 1, 0.12, q.r(6)); if (L) q.box(0.55, 0.7, -0.2, 0.1, ht, ht + 0.28, L.accent, 'fblrt'); },
  show(q, { ha, hb: w, ht, c }) {
    if (c < 2) {   // a wall of screens over a shelf of boxes, or of phones
      q.box(-ha, ha, -w, -w + 0.06, 0, ht, c ? WHITE : DARK, 'flrt'); q.box(-ha, ha, -w, w, 0, 0.62, c ? WHITE : BLACK, 'flrt'); q.goods('gadget', q.r(1), -ha + 0.03, ha - 0.03, 0.1, 0.56, w + 0.002, 1, 2 * w - 0.1, { back: 0.7, lit: 0.4 }); const m = Math.max(1, Math.round(ha / (c ? 0.4 : 0.7))), g = 2 * ha / m;
      for (let i = 0; i < m; i++) { const a = -ha + g * (i + 0.5); if (c) { for (let j = 0; j < 3; j++) { q.box(a - 0.05, a + 0.05, -w + 0.06, -w + 0.08, 0.9 + j * 0.3, 1.1 + j * 0.3, BLACK, 'lrtf'); q.face(a - 0.044, a + 0.044, 0.91 + j * 0.3, 1.09 + j * 0.3, -w + 0.082, 1, K('#6aa8e0', SHOP.screen, q.r(i * 3 + j))); } } else { q.box(a - g * 0.46, a + g * 0.46, -w + 0.06, -w + 0.12, 0.82, 0.82 + g * 0.54, BLACK, 'flrtu'); q.face(a - g * 0.445, a + g * 0.445, 0.84, 0.8 + g * 0.54, -w + 0.123, 1, K(['#3a8ad8', '#d86a3a', '#3ab07a', '#a05ad0'][Math.floor(q.r(i + 5) * 4)], SHOP.screen, q.r(i))); } } return;
    }
    q.box(-ha, ha, -w, w, 0, ht - 0.32, c === 3 ? K('#f4e6ea', SHOP.paint, 0.35) : WHITE, 'fblr'); q.box(-ha - 0.01, ha + 0.01, -w - 0.01, w + 0.01, ht - 0.32, ht - 0.28, OAK, 'fblrt'); for (const s of [-1, 1]) q.cut(c === 3 ? 'beauty' : 'gadget', q.r(s + 3), -ha + 0.04, ha - 0.04, ht - 0.28, ht + 0.02, s * w * 0.45, s); q.box(-ha, ha, -0.02, 0.02, ht - 0.28, ht + 0.12, c === 3 ? K('#d8a8b8', SHOP.paint, 0.4) : SHELF, 'fblrt');
  },
  stand(q, { ha, hb: w, ht, c }) {   // a poster on either side of a box of light on a foot
    q.box(-ha - 0.03, ha + 0.03, -w * 1.9, w * 1.9, 0, 0.06, DARK, 'fblrt'); q.box(-ha * 0.8, ha * 0.8, -w * 0.5, w * 0.5, 0.06, 0.5, DARK, 'fblr'); const y1 = ht - 0.03, y0 = 0.5; q.box(-ha, ha, -w, w, y0, y1, STEEL, 'fblrtu');
    for (const s of [-1, 1]) { const r = (c * 0.17 + (s > 0 ? 0.5 : 0)) % 1; q.sign('light', 0, (y0 + y1) / 2, Math.min(2 * ha - 0.08, (y1 - y0 - 0.08) / reg('light', r).h), s * (w + 0.004), s, 0.75, r); }
  },
  bench(q, { ha, hb: w, ht, c }) { if (c) { q.box(-ha, ha, -w, w, 0.12, ht, K('#8a6f58', SHOP.cloth), 'fblrt'); q.box(-ha + 0.05, ha - 0.05, -w + 0.05, w - 0.05, 0, 0.12, BLACK, 'fblr'); return; } for (let i = 0; i < 4; i++) { const b = -w + (i + 0.5) * w / 2; q.box(-ha, ha, b - w * 0.21, b + w * 0.21, ht - 0.04, ht, OAK, 'fblrtu'); } for (const s of [-1, 1]) { q.box(s * ha * 0.75 - 0.03, s * ha * 0.75 + 0.03, -w + 0.03, w - 0.03, 0, 0.03, STEEL, 'fblrt'); q.box(s * ha * 0.75 - 0.03, s * ha * 0.75 + 0.03, -0.05, 0.05, 0.03, ht - 0.04, STEEL, 'fblr'); } },
  plant(q, { ha, ht, c }) { const h = 0.5; q.turn(0, 0, [[ha * 0.62, 0], [ha * 0.95, h], [ha * 0.95, h + 0.02], [ha * 0.82, h + 0.02], [ha * 0.8, h - 0.06], [0.001, h - 0.06]], c === 1 ? K('#3a3f43', SHOP.rough, 0) : K('#e4e2dc', SHOP.paint, 0.5), 14); const g = K(['#3e6b34', '#4d7f3a', '#2f5c3a'][c % 3], SHOP.cloth); for (let j = 0; j < 4; j++) leaves(q, 0, 0, h + 0.05 + (ht - h) * (0.2 + 0.22 * j), 0.42 - 0.07 * j, 9, g, j); },
  cafe(q, { ht, c }) {
    q.turn(0, 0, [[0.22, 0], [0.22, 0.02], [0.03, 0.05], [0.03, ht - 0.03], [0.36, ht - 0.03], [0.37, ht - 0.01], [0.36, ht], [0.001, ht]], c ? OAK : BLACK, 16); q.turn(0.12, 0.05, [[0.03, ht], [0.045, ht + 0.07], [0.038, ht + 0.07], [0.001, ht + 0.03]], WHITE, 8);
    for (const s of [-1, 1]) { const b = s * 0.56, k = c === 1 ? K('#8a4a3a', SHOP.cloth) : c === 2 ? K('#4a6a5a', SHOP.cloth) : OAK; q.box(-0.2, 0.2, b - 0.19, b + 0.19, 0.43, 0.48, k, 'fblrtu'); q.box(-0.2, 0.2, b + s * 0.19 - 0.02, b + s * 0.19 + 0.02, 0.48, 0.88, k, 'fblrt'); for (const a of [-1, 1]) for (const d of [-1, 1]) q.box(a * 0.17 - 0.012, a * 0.17 + 0.012, b + d * 0.16 - 0.012, b + d * 0.16 + 0.012, 0, 0.43, BLACK, 'fblr'); }
  },
  wall(q, { ha, hb: w, ht, y0, c }, L) { const k = c ? K('#c9cdd0', SHOP.paint, 0.6) : K('#e9e6df', SHOP.paint, 0.75); q.box(-ha, ha, -w, w, y0 || 0, ht, k, 'fblr'); if (!y0) for (const s of [-1, 1]) q.face(-ha, ha, 0, 0.1, s * (w + 0.006), s, c ? L.accent : DARK); },
  header(q, { ha, hb: w, ht, y0, c, sign, brand }, L) {   // the band over the front of a shop, its name in light; over the way into the store room
    if (c) { q.box(-ha, ha, -w, w, y0, ht, K('#c9cdd0', SHOP.paint, 0.6), 'fblru'); q.box(-ha, ha, -w - 0.02, w + 0.02, y0, y0 + 0.14, K('#e8b81c', SHOP.stripe), 'fbu'); q.sign('s:out', 0, y0 + 0.62, 2.6, -w - 0.01, -1, 0.15); q.sign('s:out', 0, y0 + 0.62, 2.6, w + 0.01, 1, 0.15); return; }
    const band = K(FRONTS[sign] || '#2a2f36', SHOP.paint, 0.35), y1 = Math.min(ht, y0 + 0.9), n = reg('s:' + (brand || sign)) ? brand || sign : sign, wide = Math.min(2 * ha - 0.6, 3.6); q.box(-ha, ha, -w, w, y0, y1, band, 'fblru'); if (ht > y1) q.box(-ha, ha, -w + 0.04, w - 0.04, y1, ht, K('#f0eee9', SHOP.paint, 0.8), 'fb'); q.sign('s:' + n, 0, (y0 + y1) / 2, wide, w + 0.012, 1, 0.95); q.box(-ha + 0.05, ha - 0.05, w - 0.05, w - 0.01, y0 - 0.02, y0, LED, 'fu');
    for (const s of [-1, 1]) q.box(s > 0 ? ha - 0.09 : -ha, s > 0 ? ha : -ha + 0.09, -w, w, 0, y0, band, 'fblr'); if (L) q.box(-ha, ha, -w - 0.02, -w, y0 + 0.1, y0 + 0.16, LED, 'bt');
  },
  column(q, { ha, hb: w, ht }) { q.box(-ha, ha, -w, w, 0, ht, WHITE, 'fblr'); q.box(-ha - 0.012, ha + 0.012, -w - 0.012, w + 0.012, 0, 0.9, STEEL, 'fblrt'); },
  kiosk(q, p, L) { DRAW.desk(q, p, L); }, gate() {},
};
// what lies in the high racks, by the number of the rack: goods on shelves, long goods, sacks; the colours of the wrapped pallets
const STOCK = [{ goods: ['paint', 'paint', 'clean'] }, { goods: ['tool', 'tool', 'gadget'] }, { goods: ['home', 'clean', 'box'] }, { sacks: ['#d8d4c8', '#c9a23a', '#a9aeb2', '#b0573c'] }, { goods: ['gadget', 'box', 'tool'] }, { goods: ['home', 'fold', 'home'] }, { sacks: ['#4a7a44', '#6b4a32', '#b9b39f', '#2f6a5a'] }, { long: ['#c9a46c', '#d9c398', '#b98e58', '#e6e2d8'] }];
const WRAP = ['#c9cccb', '#b9a184', '#d9d9d4', '#a88a66', '#9fb0b8', '#c2b39a', '#e2e0da'].map(c => K(c, SHOP.rough, 0));
// a stack of boards seen from its ends and its sides
function planks(q, a0, a1, b0, b1, y0, y1, seed, tones) { const n = Math.max(2, Math.round((b1 - b0) / 0.5)); for (let y = y0, j = 0; y < y1 - 0.05; y += 0.17, j++) for (let i = 0; i < n; i++) { const b = b0 + (b1 - b0) * i / n; q.box(a0 + 0.05 * q.r(seed + j + i), a1 - 0.05 * q.r(seed + j * 3 + i), b + 0.01, b0 + (b1 - b0) * (i + 1) / n - 0.01, y, Math.min(y1, y + 0.155), paint(tones[Math.floor(seed + i) % tones.length], 0.6, SHOP.wood), 'fblrt'); } }
// sacks lying on a pallet, layer over layer
function sacks(q, a0, a1, b0, b1, y0, y1, c) { q.box(a0, a1, b0, b1, 0.01, y0, PINE, 'fblr'); const k = paint(c, 0.1, SHOP.rough), k2 = paint('#eceae2', 0.1, SHOP.rough); for (let y = y0, j = 0; y < y1; y += 0.15, j++) { const e = 0.02 + 0.03 * q.r(j + a0 * 7); q.box(a0 + e, (a0 + a1) / 2 - 0.01, b0 + e, b1 - e, y, y + 0.135, k, 'fblrt'); q.box((a0 + a1) / 2 + 0.01, a1 - e, b0 + e, b1 - e, y, y + 0.135, k, 'fblrt'); for (const [b, s] of [[b1 - e + 0.002, 1], [b0 + e - 0.002, -1]]) q.face(a0 + 0.12, (a0 + a1) / 2 - 0.12, y + 0.03, y + 0.1, b, s, k2); } }
const FRONTS = { fashion: '#17181b', shoes: '#7a4a22', tech: '#12427a', home: '#3a5a4a', toys: '#d8562a', pharmacy: '#1f8a3b', cafe: '#5a3420', books: '#6a2430', sport: '#1c3f8a', beauty: '#a83a72', pets: '#3f7a2c', phones: '#2a2f36', market: '#b0282c' };

function woodShelf(q, ha, w, ht, name, step, lit, k) {
  const f = w - 0.02; q.box(-ha, ha, -w, w, 0, 0.14, DARK, 'flr'); for (const s of [-1, 1]) q.box(s > 0 ? ha - 0.04 : -ha, s > 0 ? ha : -ha + 0.04, -w, w, 0.14, ht, k, 'fblr'); q.box(-ha, ha, -w, w + 0.01, ht - 0.12, ht, k, 'ftu'); q.box(-ha + 0.05, ha - 0.05, f - 0.03, f - 0.01, ht - 0.132, ht - 0.12, LED, 'fu');
  levels(0.14, ht - 0.13, step).forEach(([a, b], j) => { const n = Math.max(1, Math.round(ha / 1.25)); for (let i = 0; i < n; i++) q.goods(name(j + i), q.r(j * 11 + i), -ha + 0.04 + (2 * ha - 0.08) * i / n, -ha + 0.04 + (2 * ha - 0.08) * (i + 1) / n, a + 0.034, b - 0.006, f, 1, 2 * w - 0.12, { back: 0.3, lit }); q.box(-ha + 0.04, ha - 0.04, f - 0.01, f + 0.014, a, a + 0.034, k, 'ft'); });
}
function deliBar(q, { ha, hb: w, ht }) {   // a glazed counter, a slicer and scales on it, the fridge of the assistant behind
  const g = reg('deli', 0), y0 = 0.78, y1 = 0.98, b0 = -0.02, b1 = w - 0.06, n = Math.hypot(b1 - b0, y1 - y0); q.box(-ha, ha, -0.1, w, 0.1, 0.72, WHITE, 'flr'); q.box(-ha + 0.03, ha - 0.03, -0.05, w - 0.06, 0, 0.1, BLACK, 'flr'); q.face(-ha, ha, 0.24, 0.6, w + 0.003, 1, WALNUT); q.box(-ha, ha, w - 0.05, w + 0.01, 0.72, 0.78, STEEL, 'ftb');
  q.quad([[-ha + 0.03, b1, y0], [ha - 0.03, b1, y0], [ha - 0.03, b0, y1], [-ha + 0.03, b0, y1]], [0, (y1 - y0) / n, (b1 - b0) / n], [[0, 0], [2 * ha, 0], [2 * ha, 0.6], [0, 0.6]], { c: [225, 230, 232], i: [SHOP.flat, g.i, 110] }); q.box(-ha, ha, -0.3, 0.12, ht - 0.03, ht, STEEL, 'fblrtu'); q.box(-ha + 0.04, ha - 0.04, 0.04, 0.09, ht - 0.045, ht - 0.03, LED, 'fu');
  q.box(-ha, ha, -0.3, -0.08, 0, 0.98, STEEL, 'blrt'); for (let a = -ha; a <= ha + 0.01; a += ha) { const e = Math.max(-ha + 0.012, Math.min(ha - 0.012, a)); q.box(e - 0.012, e + 0.012, -0.05, 0.02, 0.98, ht - 0.03, STEEL, 'fblr'); q.quad([[e - 0.01, w - 0.02, 0.78], [e + 0.01, w - 0.02, 0.78], [e + 0.01, 0.1, ht - 0.02], [e - 0.01, 0.1, ht - 0.02]], [0, 0.8, 0.6], ZERO, STEEL); }
  if (ha > 0.9) { q.box(-ha * 0.5 - 0.17, -ha * 0.5 + 0.17, -0.26, 0.02, ht, ht + 0.1, WHITE, 'fblrt'); q.box(-ha * 0.5 - 0.02, -ha * 0.5 + 0.02, -0.24, -0.2, ht + 0.1, ht + 0.42, STEEL, 'fblr'); q.box(-ha * 0.5 - 0.13, -ha * 0.5 + 0.13, -0.26, -0.18, ht + 0.42, ht + 0.6, BLACK, 'fblrt'); q.face(-ha * 0.5 - 0.11, -ha * 0.5 + 0.11, ht + 0.45, ht + 0.57, -0.178, 1, LEDC); }
}
function cafeBar(q, { ha, hb: w, ht }) {
  q.box(-ha, ha, -w * 0.2, w, 0, ht - 0.12, WALNUT, 'fblr'); q.box(-ha - 0.02, ha + 0.02, -w * 0.3, w + 0.05, ht - 0.12, ht - 0.07, WHITE, 'fblrtu'); q.face(-ha + 0.1, ha - 0.1, 0.08, 0.12, w + 0.004, 1, LED);
  q.box(-ha + 0.3, -ha + 0.95, -w * 0.15, w * 0.55, ht - 0.07, ht + 0.36, STEEL, 'fblrt'); q.box(-ha + 0.34, -ha + 0.91, w * 0.55, w * 0.62, ht + 0.12, ht + 0.32, BLACK, 'fltru'); if (ha > 1.2) { q.goods('bread', q.r(2), 0, ha - 0.15, ht - 0.05, ht + 0.26, w * 0.6, 1, 0.4, { back: 0.7, lit: 0.8 }); q.box(0, ha - 0.15, -w * 0.1, w * 0.62, ht + 0.26, ht + 0.29, STEEL, 'fblrt'); }
  for (let a = -ha + 0.7, i = 0; a < ha - 0.3; a += 1.25, i++) q.sign(i % 2 ? 'poster' : 'screen', a, 2.3, 1.0, -w + 0.05, 1, 0.8, q.r(i));
}
function cartons(q, a0, a1, b0, b1, y0, y1, seed) { for (let y = y0, j = 0; y < y1 - 0.18 && j < 9; j++) { const h = 0.24 + 0.14 * q.r(seed * 7 + j), t = Math.min(y1, y + h), n = Math.max(1, Math.round((a1 - a0) / (0.36 + 0.2 * q.r(seed + j * 3)))); for (let i = 0; i < n; i++) { const e = 0.012 * q.r(j * 9 + i + seed), a = a0 + (a1 - a0) * i / n + 0.006; q.box(a, a0 + (a1 - a0) * (i + 1) / n - 0.006, b0 + e, b1 - e, y, t - 0.004, CARTON[(i + j + seed) % 3], 'fblrt'); if (q.r(i + j * 5 + seed) < 0.5) q.face(a + 0.05, a + 0.17, y + 0.05, y + 0.13, b1 - e + 0.002, 1, WHITE); } y = t; } }
// clothes on a rail: three leaves of them, one behind another
function coats(q, a0, a1, b0, b1, y0, y1, r) { for (const [i, b] of [b0, (b0 + b1) / 2, b1].entries()) for (const s of [-1, 1]) q.cut('coat', (r + i * 0.31) % 1, a0, a1, y0, y1, b + s * 0.002, s); }
function stacks(q, a0, a1, b0, b1, y, seed) { const n = Math.max(1, Math.floor((a1 - a0) / 0.32)); for (let i = 0; i < n; i++) { const m = 2 + Math.floor(q.r(seed * 5 + i) * 5), c = CLOTHS[Math.floor(q.r(seed * 3 + i * 7) * 10)], a = a0 + (a1 - a0) * (i + 0.5) / n; for (let j = 0; j < m; j++) { const e = 0.008 * q.r(i * 7 + j + seed); q.box(a - 0.135 + e, a + 0.135 - e, b0 + e, b1 - e, y + j * 0.034, y + j * 0.034 + 0.031, paint(j % 3 === 2 ? CLOTHS[(seed + j + i) % 10] : c, 0, SHOP.cloth), j === m - 1 ? 'fblrt' : 'fblr'); } } }
// a tuft of leaves that lean out from (a, b)
function leaves(q, a, b, y, r, n, k, seed = 0) { for (let i = 0; i < n; i++) { const t = 2 * Math.PI * (i + q.r(i + seed * 9)) / n, l = r * (0.75 + 0.5 * q.r(i * 3 + seed)), c = Math.cos(t), s = Math.sin(t), w = 0.17 * l + 0.02, h = l * (0.35 + 0.5 * q.r(i + 7)); for (const d of [1, -1]) quad(q.B, [q.at(a, b, y - 0.1), q.at(a + c * l * 0.55 - s * w, b + s * l * 0.55 + c * w, y + h * 0.8), q.at(a + c * l, b + s * l, y + h * 0.75), q.at(a + c * l * 0.55 + s * w, b + s * l * 0.55 - c * w, y + h * 0.8)], q.dir(-c * 0.5 * d, -s * 0.5 * d, 0.86 * d), [[0, 0], [0.1, 0.1], [0, 0.3], [0.1, 0.2]], k); } }
function mannequin(q, a, b, y, seed) {
  const skin = K('#e6dfd6', SHOP.paint, 0.35), top = K(CLOTHS[Math.floor(q.r(seed) * 10)], SHOP.cloth), low = K(CLOTHS[Math.floor(q.r(seed + 3) * 10)], SHOP.cloth), T = (x, z, P, k, n = 8, sq = 1) => q.turn(a + x, b + z, P.map(([r, h]) => [r, y + h]), k, n, sq);
  for (const s of [-1, 1]) { T(s * 0.085, 0, [[0.05, 0], [0.06, 0.06], [0.055, 0.12]], BLACK); T(s * 0.085, 0, [[0.062, 0.1], [0.07, 0.45], [0.09, 0.82]], low); T(s * 0.215, 0.01, [[0.033, 0.72], [0.045, 1.0], [0.062, 1.36], [0.03, 1.42]], top, 7); T(s * 0.215, 0.02, [[0.02, 0.6], [0.034, 0.68], [0.032, 0.74]], skin, 6); }
  T(0, 0, [[0.16, 0.74], [0.165, 0.88], [0.14, 1.06], [0.185, 1.28], [0.17, 1.4], [0.06, 1.46]], top, 12, 0.62); T(0, 0, [[0.05, 1.44], [0.048, 1.54]], skin); T(0, 0.015, [[0.05, 1.52], [0.082, 1.6], [0.092, 1.68], [0.075, 1.77], [0.03, 1.81], [0.001, 1.815]], skin, 10, 1.12);
}

export { AISLE, DRAW, FRONTS, K, Pen, reg };
