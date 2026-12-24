import { GB } from '../core/geometry.js';
import { STATE } from '../core/state.js';
import { hb } from '../core/util.js';
import { glazing } from '../buildings/house-draw.js';
import { houseBarriers, houseOpen } from '../buildings/houses.mjs';
import { windowPane } from '../buildings/house-windows.js';
import { topSet, wallSegment } from '../buildings/roofs.js';
import { rect } from '../buildings/warehouses.mjs';
import { floorAdd } from '../buildings/wh-floor.js';
import { lmL, lmW } from '../landmarks/frame.mjs';
import { SPECK, lazyLod, speck } from '../landmarks/lazy-tiles.js';
import { OPEN_R } from '../render/materials.js';
import { COL } from '../world/data.js';
import { terrainH } from '../world/terrain.js';
import { FORM } from './arsenal-bays.mjs';
import { exhibits, pictures } from './exhibits.js';
import { HALL, LAMPS, hallMaterial } from './hall-material.js';
import { K, quad } from './hall-mesh.js';
import { INNER, vaultY } from './hall-plans.mjs';
import { Wall } from './town.js';

/* ---------- the halls inside the two arsenals and the smithy, drawn (the plan: hall-plans.mjs) ----------
   Every hall is drawn from its inside: the walls to the next halls with the round arches in them, the walls of the
   windows up to the vault, the vault, the floor, half of the thickness of each wall in its arches, the embrasures of the
   windows from the glass in; arsenal-walls.js draws the outside of the same openings and leaves them open near the eye.
   The museum of technology is limewashed brick below and bare brick above over grey tiles, the Rothko centre white over
   oak, the smithy as its last tenant left it. Three halls in a row make a tile, built near the eye only (lazy-tiles.js). */
const NEAR = 150, EARLY = 90, KEEP = 170, TILES = []; let MAT = null;
const BLACK = K('#1d1e20', HALL.paint, 0.42), LENS = K('#fff0d8', HALL.lamp, 0.8), STEEL = K('#26282b', HALL.paint, 0.35), OAK = K('#6b4d33', HALL.wood, 0.02), STONE = K('#9a958c', HALL.plaster), GAP = K('#ffffff', HALL.gap), BULB = K('#ffc27a', HALL.lamp, 1), DARK = K('#000000', HALL.paint, 1);
const LOOK = {
  art: [0, 1].map(st => ({ wall: K('#e9e6df', HALL.plaster), vault: K('#eeebe5', HALL.plaster), jamb: K('#e4e1d9', HALL.plaster), floor: K(st ? '#a98a63' : '#9c7c56', HALL.oak), step: K('#8f8b84', HALL.plaster), sill: K('#e8e5de', HALL.paint, 0.5), frame: K('#463a30', HALL.paint, 0.5), lamps: LAMPS.wash, pitch: 2.5 })),
  eng: [{ wall: K('#cdc1ab', HALL.lime, 0.2), vault: K('#c2b59e', HALL.lime, 0.34), jamb: K('#c2b198', HALL.lime, 0.5), floor: K('#6f7072', HALL.tiles), step: K('#7d7c7a', HALL.plaster), sill: K('#d6d2c8', HALL.paint, 0.55), frame: K('#dcdad4', HALL.paint, 0.5), ring: K('#bfae94', HALL.lime, 0.62), lamps: LAMPS.spots, pitch: 2.75, strip: 1 },
    { wall: K('#a47465', HALL.brick), vault: K('#996b5c', HALL.brick, 0.5), jamb: K('#9c6b5b', HALL.brick), floor: K('#6a6b6d', HALL.tiles), step: K('#7d7c7a', HALL.plaster), sill: K('#c9b9a4', HALL.paint, 0.6), frame: K('#dcdad4', HALL.paint, 0.5), ring: K('#935f4f', HALL.brick), lamps: LAMPS.spots, pitch: 2.75, strip: 1 }],
  smi: [{ wall: K('#80655a', HALL.brick, 1), vault: K('#665249', HALL.brick, 1), jamb: K('#785c50', HALL.brick, 1), floor: K('#74685a', HALL.earth), step: K('#77706a', HALL.plaster), sill: K('#7a7268', HALL.plaster), frame: K('#4a4038', HALL.paint, 0.8), ring: K('#6f5347', HALL.brick, 1), lamps: LAMPS.bulbs, pitch: 3.75 }]
};
const TINT = { gold: '#463a30', clean: '#e4e2dc', street: '#dcdad4', chalk: '#5d574e', smoke: '#3d3833' };

/* A hall as it is drawn: at(a, b, y): a point of it, a across the vault, b from window to window; its four walls as those of
   the town (town.js Wall): s along the wall, d into the hall */
class Room {
  constructor(plan, r, st, B, panes) {
    Object.assign(this, { plan, r, st, B, panes, look: LOOK[plan.key][st], fh: plan.fh, spring: plan.spring[st], crown: plan.crown[st], Y: st * plan.fh, w: r.a1 - r.a0, l: r.b1 - r.b0, am: (r.a0 + r.a1) / 2, bm: (r.b0 + r.b1) / 2 });
    const { f } = plan, U = [f[2], f[3]], V = [-f[3], f[2]]; [this.da, this.db] = r.ax ? [V, U] : [U, V];
  }
  at(a, b, y) { const [x, z] = this.r.ax ? lmW(this.plan.f, b, a) : lmW(this.plan.f, a, b); return [x, this.Y + y, z]; }
  dir(a, b, y) { const { da, db } = this; return [da[0] * a + db[0] * b, y, da[1] * a + db[1] * b]; }
  // what every vertex of the hall carries for the light in it (hall-material.js); share: how much window at either end
  light(share) {
    const { B, look, plan } = this, c = this.at(this.am, this.bm, 0), t = Math.round((Math.atan2(this.db[1], this.db[0]) / (2 * Math.PI) + 1) * 65536) % 65536, byte = v => Math.max(0, Math.min(255, Math.round(v)));
    B.L.set([c[0], plan.floor + this.Y, c[2]]); B.A.set([byte(this.w * 10), byte(this.l * 10), t >> 8, t & 255, byte(this.crown * 40), byte(this.spring * 40), 16 * byte(share[0] * 15) + byte(share[1] * 15), 32 * look.lamps + byte(look.pitch * 8)]);
  }
  wall(side) {
    const { r, da, db } = this, a = side === 'a1' ? r.a1 : r.a0, b = side === 'b1' ? r.b1 : r.b0, [x1, , z1] = this.at(a, b, 0), t = side[0] === 'a' ? db : da, q = side[1] === '0' ? 1 : -1, n = side[0] === 'a' ? da : db;
    const W = new Wall(this.B, null, { x1, z1, tx: t[0], tz: t[1], nx: n[0] * q, nz: n[1] * q, L: side[0] === 'a' ? this.l : this.w }, side[0] === 'a' ? b : a, 0, 0, 0), Y = this.Y, face = W.face.bind(W);
    W.side = side; W.face = (P, m, k, f) => face(P.map(([s, d, y]) => [s, d, Y + y]), m, k, f); return W;
  }
  // which wall of the hall holds the point (u, v) of the building, and where: [side, s]
  find(u, v) { const { r } = this, [a, b] = r.ax ? [v, u] : [u, v], T = 0.12, ina = a > r.a0 - T && a < r.a1 + T, inb = b > r.b0 - T && b < r.b1 + T; return !ina || !inb ? null : Math.abs(a - r.a0) < T ? ['a0', b - r.b0] : Math.abs(a - r.a1) < T ? ['a1', b - r.b0] : Math.abs(b - r.b0) < T ? ['b0', a - r.a0] : Math.abs(b - r.b1) < T ? ['b1', a - r.a0] : null; }
  // no hall behind that wall
  outer(side) { const { r } = this, m = side[0] === 'a' ? [side === 'a1' ? r.a1 + 1.4 : r.a0 - 1.4, this.bm] : [this.am, side === 'b1' ? r.b1 + 1.4 : r.b0 - 1.4], [u, v] = r.ax ? [m[1], m[0]] : m; return !this.plan.rooms.some(q => { const [a, b] = q.ax ? [v, u] : [u, v]; return a > q.a0 && a < q.a1 && b > q.b0 && b < q.b1; }); }
  // the openings in its walls: an arch or a door as it is, a window by its embrasure, a lunette whole
  openings() {
    const { plan, st, Y } = this, F = FORM[plan.key], base = plan.base, out = { a0: [], a1: [], b0: [], b1: [] };
    for (const o of plan.openings) {
      if (o.st !== st || o.lun) continue;
      for (const [u, v] of o.k === 'arch' ? [[o.u, o.v], [o.u + o.nu * o.t, o.v + o.nv * o.t]] : [[o.u - o.nu * o.t, o.v - o.nv * o.t]]) {
        const w = this.find(u, v); if (!w) continue; out[w[0]].push({ s: w[1], hw: o.hw, y0: o.y0 - Y, ys: o.ys - Y, y1: o.y1 - Y, sh: o.sh, o });
      }
    }
    // a lunette by its two side lights: the middle one, or a door in its place, is halfway between them
    const side = plan.openings.filter(o => o.st === st && o.lun && Math.abs(o.hw - (F.MUL[0] - F.MUL[1])) > 0.02);
    for (let i = 0; i + 1 < side.length; i += 2) {
      const p = side[i], q = side[i + 1], u = (p.u + q.u) / 2, v = (p.v + q.v) / 2, w = this.find(u - p.nu * p.t, v - p.nv * p.t); if (!w) continue;
      out[w[0]].push({ s: w[1], hw: F.R, y0: F.YS - base - Y, ys: F.YC - base - Y, y1: F.YC + F.R - base - Y, sh: 'round', lune: true, o: p, door: plan.high.some(d => Math.hypot(d.u - u, d.v - v) < 0.2) });
    }
    return out;
  }
}

/* One hall of one storey into B, its glass into panes. A generator: it gives way after every wall */
function* drawRoom(R) {
  const { B, plan, r, st, look, spring, crown, w, l } = R, H = R.openings(), sum = q => Math.min(1, q.filter(h => h.o.k !== 'arch' && h.o.k !== 'shut').reduce((s, h) => s + 2 * h.hw * (h.y1 - Math.max(0, h.y0)) * (h.lune ? 0.8 : 1), 0) / 4.6);
  R.light([sum(H.b0), sum(H.b1)]);
  const vy = a => vaultY(plan, st, r, a), T = 0.32;   // T: how far the ring of bricks round an arch reaches
  for (const side of ['a0', 'a1', 'b0', 'b1']) {
    const W = R.wall(side), L = W.e.L, holes = H[side].slice().sort((p, q) => p.y0 - q.y0), flat = holes.map(h => (h.y0 < 0 ? { ...h, y0: 0 } : h));
    W.plane(0, L, 0, spring, 0, flat, look.wall);
    if (side[0] === 'b') {   // the end of the vault over it
      const n = 14, xs = [...new Set([...Array.from({ length: n + 1 }, (_, i) => w * i / n), ...holes.filter(h => h.y1 > spring).flatMap(h => [h.s - h.hw, h.s + h.hw])])].sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i++) { const a = xs[i], b = xs[i + 1], m = (a + b) / 2, y0 = Math.max(spring, ...holes.filter(h => Math.abs(m - h.s) < h.hw && h.y1 > spring).map(h => h.y1)); W.face([[a, 0, y0], [b, 0, y0], [b, 0, Math.max(y0, vy(r.a0 + b))], [a, 0, Math.max(y0, vy(r.a0 + a))]], [0, 1, 0], look.wall); }
    }
    for (const h of holes) { if (h.o.k === 'arch') archway(R, W, h, look); else opening(R, W, h, look); }
    if (side[0] === 'a' && plan.key !== 'smi') pictures(R, W, holes, plan.key === 'art'); if (R.outer(side)) core(R, W, holes); yield;
  }
  /* the vault: strips from window to window, smooth; open over the stairs */
  const well = st ? null : plan.holes[1]?.map(q => { const c = [0, 2, 4, 6].map(i => { const [u, v] = lmL(plan.f, q[i], q[i + 1]); return r.ax ? [v, u] : [u, v]; }); return [Math.min(...c.map(p => p[0])), Math.max(...c.map(p => p[0])), Math.min(...c.map(p => p[1])), Math.max(...c.map(p => p[1]))]; }).find(q => q[1] > r.a0 + 0.1 && q[0] < r.a1 - 0.1 && q[3] > r.b0 && q[2] < r.b1);
  const q = w / 2, k = crown - spring, rad = (q * q + k * k) / (2 * k), phi = Math.asin(q / rad), N = 14, cuts = Array.from({ length: N + 1 }, (_, i) => R.am + rad * Math.sin(-phi + 2 * phi * i / N));
  if (well) for (const a of [well[0], well[1]]) if (a > r.a0 + 0.05 && a < r.a1 - 0.05) cuts.push(a);
  cuts.sort((a, b) => a - b); const nrm = a => { const s = (a - R.am) / rad; return R.dir(-s, 0, -Math.sqrt(1 - s * s)); }, arc = a => rad * Math.asin((a - R.am) / rad);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i], b = cuts[i + 1], m = (a + b) / 2, over = well && m > well[0] && m < well[1]; if (b - a < 1e-3) continue;
    for (const [p, s] of over ? [[r.b0, well[2]], [well[3], r.b1]] : [[r.b0, r.b1]]) quad(B, [R.at(a, p, vy(a)), R.at(b, p, vy(b)), R.at(b, s, vy(b)), R.at(a, s, vy(a))], [nrm(a), nrm(b), nrm(b), nrm(a)], [[p, arc(a)], [p, arc(b)], [s, arc(b)], [s, arc(a)]], look.vault);
    if (over) for (const [b0, e] of [[well[2], 1], [well[3], -1]]) quad(B, [R.at(a, b0, vy(a)), R.at(b, b0, vy(b)), R.at(b, b0, R.fh), R.at(a, b0, R.fh)], R.dir(0, e, 0), [[a, vy(a)], [b, vy(b)], [b, R.fh], [a, R.fh]], look.jamb);
  }
  if (well) for (const [a, e] of [[well[0], 1], [well[1], -1]]) { const edge = a < r.a0 + 0.05 ? r.a0 : a > r.a1 - 0.05 ? r.a1 : a, y = Math.max(spring, vy(edge)); quad(B, [R.at(edge, well[2], y), R.at(edge, well[3], y), R.at(edge, well[3], R.fh), R.at(edge, well[2], R.fh)], R.dir(e, 0, 0), [[well[2], y], [well[3], y], [well[3], R.fh], [well[2], R.fh]], look.jamb); }
  yield;
  floor(R, r.a0, r.a1, r.b0, r.b1, st ? stairWell(plan, r) : null); lamps(R); yield;
  yield* exhibits(R, plan.rooms.indexOf(r)); for (const s of plan.flights) { if (!r.ax && s.u0 > r.a0 - 0.1 && s.u1 < r.a1 + 0.1) { if (st) railing(R, s); else stairs(R, s); yield; } }
}
/* A black sheet within an outer wall, seen by nobody: the faces of a wall are cut round its openings, and between the cuts a
   lit hall would glitter on the street through cracks a hair wide, or the day in a dark one */
function core(R, W, holes) {
  const { L } = W.e, g = 0.03, D = -0.45, top = R.st ? R.crown + 0.3 : R.fh, H = holes.map(h => ({ a: h.s - h.hw - g, b: h.s + h.hw + g, y0: h.y0 - g, y1: s => (h.sh === 'round' ? h.ys + Math.sqrt(Math.max(0, (h.hw + g) ** 2 - (s - h.s) ** 2)) : h.y1 + g), n: h.sh === 'round' ? 8 : 1 })).sort((p, q) => p.y0 - q.y0);
  const xs = [...new Set([0, L, ...H.flatMap(h => Array.from({ length: h.n + 1 }, (_, i) => h.a + (h.b - h.a) * i / h.n))])].filter(s => s >= 0 && s <= L).sort((a, b) => a - b);
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i], b = xs[i + 1], put = (y0, y1) => { if (y1 - y0 > 0.01) for (const q of [-1, 1]) W.face([[a, D, y0], [b, D, y0], [b, D, y1], [a, D, y1]], [0, q, 0], DARK); }; let y = -0.6;
    if (b - a < 1e-3) continue; for (const h of H) if ((a + b) / 2 > h.a && (a + b) / 2 < h.b) { put(y, Math.min(h.y0, top)); y = Math.max(y, h.y1(a), h.y1(b)); } put(y, top);
  }
}
const stairWell = (plan, r) => { const s = r.ax ? null : plan.flights.find(s => s.u0 > r.a0 - 0.1 && s.u1 < r.a1 + 0.1); return s && [s.u0, s.u1, Math.min(s.foot, s.head), Math.max(s.foot, s.head)]; };
// the floor from a0 to a1, b0 to b1, less the well of the stairs; its tiles lie in one net through the whole house
function floor(R, a0, a1, b0, b1, well, y = 0, k = R.look.floor) {
  const put = (p, q, s, t) => { if (q - p > 0.01 && t - s > 0.01) quad(R.B, [R.at(p, s, y), R.at(q, s, y), R.at(q, t, y), R.at(p, t, y)], [0, 1, 0], [[p, s], [q, s], [q, t], [p, t]].map(([a, b]) => (R.look.floor.i[0] === HALL.oak ? [b, a] : [a, b])), k); };
  if (!well) { put(a0, a1, b0, b1); return; }
  put(a0, well[0], b0, b1); put(well[1], a1, b0, b1); const p = Math.max(a0, well[0]), q = Math.min(a1, well[1]); put(p, q, b0, well[2]); put(p, q, well[3], b1);
}
// half of the way through a wall: its jambs and its soffit, the ring of bricks round it, a strip of light at its foot
function archway(R, W, h, look) {
  const D = -INNER / 2, n = 14, P = (t, r = h.hw) => [h.s - r * Math.cos(Math.PI * t), h.ys + r * Math.sin(Math.PI * t)], lit = look.strip ? 0.62 : 0, w3 = (s, d, y) => { const { e } = W; return [e.x1 + e.tx * s + e.nx * d, R.Y + y, e.z1 + e.tz * s + e.nz * d]; }, nw = (s, d, y) => [W.e.tx * s + W.e.nx * d, y, W.e.tz * s + W.e.nz * d];
  for (const q of [-1, 1]) { const s = h.s + q * h.hw, y1 = h.ys * 0.45; for (const [a, b, g0, g1] of [[0, y1, lit, lit * 0.45], [y1, h.ys, lit * 0.45, lit * 0.14]]) quad(R.B, [w3(s, 0, a), w3(s, D, a), w3(s, D, b), w3(s, 0, b)], nw(-q, 0, 0), [[0, a], [D, a], [D, b], [0, b]], look.jamb, [g0 * 0.55, g0, g1, g1 * 0.7]); }
  for (let i = 0; i < n; i++) {
    const [a, ya] = P(i / n), [b, yb] = P((i + 1) / n), g = t => lit * 0.14 * Math.abs(Math.cos(Math.PI * t)), c = t => nw(Math.cos(Math.PI * t), 0, -Math.sin(Math.PI * t)), u = t => h.ys + Math.PI * h.hw * t;
    quad(R.B, [w3(a, 0, ya), w3(b, 0, yb), w3(b, D, yb), w3(a, D, ya)], [c(i / n), c((i + 1) / n), c((i + 1) / n), c(i / n)], [[0, u(i / n)], [0, u((i + 1) / n)], [D, u((i + 1) / n)], [D, u(i / n)]], look.jamb, [g(i / n), g((i + 1) / n), g((i + 1) / n), g(i / n)]);
    if (look.ring) { const O = 0.3, [c0, yc] = P((i + 1) / n, h.hw + O), [d0, yd] = P(i / n, h.hw + O), top = R.spring - 0.005; if (Math.min(yc, yd) < top) quad(R.B, [w3(a, 0.006, ya), w3(b, 0.006, yb), w3(c0, 0.006, Math.min(top, yc)), w3(d0, 0.006, Math.min(top, yd))], nw(0, 1, 0), [[0, u(i / n)], [0, u((i + 1) / n)], [O, u((i + 1) / n)], [O, u(i / n)]], look.ring); }
  }
  // the floor of the way, and the strip of light along either jamb
  const [p, q] = [h.s - h.hw, h.s + h.hw]; quad(R.B, [w3(p, 0, 0), w3(q, 0, 0), w3(q, D, 0), w3(p, D, 0)], [0, 1, 0], [[p, 0], [q, 0], [q, D], [p, D]].map(([s, d]) => { const { r } = R, e = r[W.side] + (W.side[1] === '0' ? d : -d), [a, b] = W.side[0] === 'a' ? [e, r.b0 + s] : [r.a0 + s, e]; return look.floor.i[0] === HALL.oak ? [b, a] : [a, b]; }), look.floor);
  if (look.strip) for (const e of [-1, 1]) W.box(h.s + e * h.hw - (e > 0 ? 0.05 : 0), h.s + e * h.hw + (e > 0 ? 0 : 0.05), D, -0.1, 0, 0.025, LENS, 'flrt');
}
/* A window, a lunette, a door from its inside: the embrasure from the glass to the face of the hall, the sill, the sashes'
   bars that the glass does not bring itself, iron bars; planks before one that is boarded up */
function opening(R, W, h, look) {
  const { o } = h, F = FORM[R.plan.key], D = -(o.t - o.deep), B = R.B;
  if (o.k === 'door') {
    const y0 = Math.min(0, h.y0), n = Math.max(1, Math.round(-y0 / 0.16)), L = o.t + 0.1; W.reveal({ ...h, y0 }, 0, D, look.jamb, y0, h.y1, false);
    if (R.st) { W.face([[h.s - h.hw, 0.02, 0.001], [h.s + h.hw, 0.02, 0.001], [h.s + h.hw, -o.t - 0.02, 0.001], [h.s - h.hw, -o.t - 0.02, 0.001]], [0, 0, 1], look.step); W.reveal({ ...h, y0: 0 }, D, -o.t + 0.02, look.jamb, 0, h.y1, false); }
    else for (let i = 0; i < n; i++) {   // the steps in the thickness of the wall, or the threshold
      const a = 0.05 - L * i / n, b = 0.05 - L * (i + 1) / n, y = y0 * (i + (y0 < 0 ? 0.5 : 0)) / n; W.face([[h.s - h.hw, a, y], [h.s + h.hw, a, y], [h.s + h.hw, b, y], [h.s - h.hw, b, y]], [0, 0, 1], look.step);
      W.face([[h.s - h.hw, b, y], [h.s + h.hw, b, y], [h.s + h.hw, b, Math.min(y0, y + y0 / n)], [h.s - h.hw, b, Math.min(y0, y + y0 / n)]], [0, -1, 0], look.step);
    }
    leaves(R, W, h, D, look); return;
  }
  if (h.lune) {
    const x = Math.sqrt(Math.max(0, F.R ** 2 - (h.ys - h.y0) ** 2)), door = h.door ? 0.82 : 0, [mx, mw] = F.MUL, k = look.frame, YC = h.ys, YS = h.y0, top = (s, g) => YC + Math.sqrt(Math.max(0, (F.R - g) ** 2 - s * s)), fr = 0.07;
    W.reveal(h, 0, D, look.jamb, YS, h.y1, false); for (const [a, b] of door ? [[-x, -door], [door, x]] : [[-x, x]]) W.face([[h.s + a, 0, YS], [h.s + b, 0, YS], [h.s + b, D, YS], [h.s + a, D, YS]], [0, 0, 1], look.jamb);
    W.arc({ s: h.s, hw: F.R - 0.16, y0: YS, ys: YC, y1: YC + F.R - 0.16, sh: 'round' }, 0.16, D, fr, k, YS - YC); for (const q of [-1, 1]) W.box(h.s + q * mx - mw, h.s + q * mx + mw, D, D + 0.1, YS, top(mx + mw, 0) - 0.02, k, 'flr'); if (!door) W.box(h.s - x, h.s + x, D, D + fr, YS, YS + 0.07, k, 'ft');
    const [mid, sides, rows] = F.BARS, bar = (a, b, y0, y1) => W.rect(h.s + a, h.s + b, y0, y1, D + 0.02, k), x0 = mx - mw, x1 = mx + mw, s14 = 0.014;
    for (const s of [...mid.map(m => -m), 0, ...mid]) if (!door) bar(s - s14 * (s ? 1 : 2), s + s14 * (s ? 1 : 2), YS, top(s, 0.14)); for (const s of sides) for (const q of [-1, 1]) bar(q * s - s14, q * s + s14, YS, top(s, 0.14));
    for (const y of rows) { const e = Math.sqrt(Math.max(0, (F.R - 0.14) ** 2 - y * y)); if (!door) bar(-x0, x0, YC + y - s14, YC + y + s14); if (e > x1 + 0.03) for (const q of [-1, 1]) bar(Math.min(q * x1, q * e), Math.max(q * x1, q * e), YC + y - s14, YC + y + s14); }
    return;
  }
  W.reveal(h, 0, D, look.jamb, h.y0, h.y1, false);
  if (h.y0 > 0.2) W.box(h.s - h.hw, h.s + h.hw, D, 0.035, h.y0 - 0.045, h.y0 + 0.004, look.sill, 'ftb');
  if (o.k === 'shut') { boarded(R, W, h, D); return; }
  if (barred(R.plan, o)) for (let s = h.s - h.hw + 0.075; s < h.s + h.hw; s += 0.15) W.rect(s - 0.009, s + 0.009, h.y0, h.y1, D - 0.12, STEEL);
}
const barred = (plan, o) => plan.key !== 'smi' && o.st === 0 && (plan.key === 'art' ? o.nv > 0.5 || Math.abs(o.nu) > 0.5 && (o.u < 1 || o.u > 118) : o.nv > 0.5 || o.u > 128);
// what a boarded window lets through, or a gate and a door that stay shut
function boarded(R, W, h, D) {
  const { o } = h, a = h.s - h.hw, b = h.s + h.hw, rnd = i => { const v = Math.sin((i + 1) * 91.7 + (o.u * 3.1 + o.v * 7.7)) * 4375.5; return v - Math.floor(v); };
  if (o.g === 'k' || o.g === 'j') {   // planks nailed over the frame, the day between them
    W.rect(a, b, h.y0, h.y1, D, GAP); let y = h.y0; const k = i => K(['#5d4b39', '#6b5a45', '#4e4033', '#7a6547'][Math.floor(rnd(i) * 4)], HALL.wood, rnd(i + 40));
    for (let i = 0; y < h.y1; i++) { const t = 0.16 + 0.07 * rnd(i), g = 0.004 + 0.022 * rnd(i + 9) ** 3, e = 0.012 * (rnd(i + 20) - 0.5), top = Math.min(h.y1, y + t); W.face([[a, D + 0.03, y + e], [b, D + 0.03, y - e], [b, D + 0.03, top - g - e], [a, D + 0.03, top - g + e]], [0, 1, 0], k(i)); y += t; }
    return;
  }
  const n = o.g === 'd' ? 1 : 2, k = o.g === 'd' ? K('#4a3b30', HALL.wood, 0.3) : K('#7d6549', HALL.wood, 0.5), d = K(o.g === 'd' ? '#3b2f27' : '#5e4a35', HALL.wood, 0.7), Y0 = Math.max(0, h.y0);
  if (h.sh === 'round') { const m = 12, P = Array.from({ length: m + 1 }, (_, i) => { const s = h.s - h.hw + 2 * h.hw * i / m; return [s, D, Math.max(Y0, h.ys + Math.sqrt(Math.max(0, h.hw ** 2 - (s - h.s) ** 2)))]; }); W.face([[a, D, Y0], [b, D, Y0], ...P.reverse()], [0, 1, 0], k); for (const s of [-0.8, 0, 0.8]) W.box(h.s + s - 0.05, h.s + s + 0.05, D, D + 0.05, Y0, h.ys + Math.sqrt(h.hw ** 2 - s * s) - 0.05, d, 'flr'); return; }
  W.rect(a, b, Y0, h.y1, D, k); for (let i = 0; i < n; i++) { const p = a + (b - a) * i / n + 0.03, q = a + (b - a) * (i + 1) / n - 0.03; for (const y of [0.18, 0.52, 0.86]) W.box(p, q, D, D + 0.05, Y0 + (h.y1 - Y0) * y - 0.07, Y0 + (h.y1 - Y0) * y + 0.07, d, 'ftb'); }
}
// the two leaves of a door that stands open, turned in against the jambs
function leaves(R, W, h, D, look) {
  const { o } = h, w = h.hw - 0.02, steel = o.g === 'm', y0 = Math.min(0, h.y0) + 0.03, T = o.g === 'T' || o.g === 'U', k = steel ? STEEL : o.g === 'e' ? K('#6b4a2e', HALL.wood, 0.1) : o.g === 'h' ? K('#37322e', HALL.wood, 0.2) : T ? look.frame : o.g === 'O' || o.g === 'i' ? K('#5b5347', HALL.wood, 0.6) : K('#4b3b31', HALL.wood, 0.3), y1 = h.y1 - 0.02, d0 = D, d1 = D + w;
  for (const q of [-1, 1]) {
    const s = h.s + q * (h.hw - 0.035), x = [s - 0.03, s + 0.03];
    if (steel || T) { for (const [a, b, c, e] of [[d0, d1, y0, y0 + 0.12], [d0, d1, y1 - 0.1, y1], [d0, d1, y0 + 0.95, y0 + 1.02], [d0, d0 + 0.09, y0, y1], [d1 - 0.09, d1, y0, y1]]) W.box(x[0], x[1], a, b, c, e, k); continue; }
    W.box(x[0], x[1], d0, d1, y0, y1, k); const n = o.g === 'e' ? 5 : 3, H = (y1 - y0 - 0.16) / n, dark = K('#33261b', HALL.wood, 0.15);
    for (let i = 0; i < n; i++) for (const c of [0, 1]) { const a = d0 + 0.08 + (w - 0.12) * c / 2, b = a + (w - 0.2) / 2, y = y0 + 0.1 + H * i; W.box(s - 0.036, s + 0.036, a, b, y, y + H - 0.08, dark, 'lr'); }
    W.box(s - 0.06, s + 0.06, d1 - 0.16, d1 - 0.12, y0 + 0.95, y0 + 1.15, K('#a98a4e', HALL.metal, 0.3));
  }
}
// a track under the crown, a pair of spots every few metres, one to either wall
function lamps(R) {
  const { look, r, crown } = R; if (!look.lamps) return; if (look.lamps === LAMPS.bulbs) { bulbs(R); return; } const p = look.pitch, half = R.l / 2 - 1.2, n = Math.floor(half / p + 1e-6), y = crown - 0.32, rod = (a, b, w, y0, y1, l) => slab(R, a, b, w, l, y0, y1, BLACK);
  rod(R.am, R.bm, 0.017, y, y + 0.035, n * p + 0.5); for (const e of [-1, 0, 1]) rod(R.am, R.bm + e * (n * p + 0.2), 0.008, y + 0.035, crown + 0.02, 0.008);
  for (let i = -n; i <= n; i++) for (const q of [-1, 1]) spot(R, R.am, R.bm + i * p + q * 0.16, y - 0.02, Math.atan2(R.w / 2, crown - 1.7) * q);
}
// bare bulbs on their wires, down the middle of the hall
function bulbs(R) {
  const p = R.look.pitch, n = Math.floor((R.l / 2 - 1.2) / p + 1e-6), y = R.crown - 1.05, m = 8, prof = [[0.012, 0.075], [0.016, 0.05], [0.03, 0.01], [0.032, -0.012], [0.022, -0.034], [0.001, -0.042]];
  for (let i = -n; i <= n; i++) {
    const b = R.bm + i * p, at = (q, r, h) => { const t = 2 * Math.PI * q / m; return R.at(R.am + r * Math.cos(t), b + r * Math.sin(t), y + h); }; slab(R, R.am, b, 0.004, 0.004, y + 0.13, R.crown, BLACK, false); slab(R, R.am, b, 0.018, 0.018, y + 0.07, y + 0.13, BLACK);
    for (let k = 0; k + 1 < prof.length; k++) for (let q = 0; q < m; q++) quad(R.B, [at(q, ...prof[k]), at(q + 1, ...prof[k]), at(q + 1, ...prof[k + 1]), at(q, ...prof[k + 1])], [q, q + 1, q + 1, q].map(j => R.dir(Math.cos(2 * Math.PI * j / m), 0.01, Math.sin(2 * Math.PI * j / m))), [[0, 0], [0, 0], [0, 0], [0, 0]], BULB);
  }
  if (n) slab(R, R.am, R.bm, 0.004, p * n, R.crown - 0.03, R.crown - 0.022, BLACK);
}
// an upright box, w and l its halves along a and b
function slab(R, a, b, w, l, y0, y1, k, top = true) {
  const P = (i, j, y) => R.at(a + i * w, b + j * l, y);
  for (const q of [-1, 1]) { quad(R.B, [P(q, -1, y0), P(q, 1, y0), P(q, 1, y1), P(q, -1, y1)], R.dir(q, 0, 0), [[-l, y0], [l, y0], [l, y1], [-l, y1]], k); quad(R.B, [P(-1, q, y0), P(1, q, y0), P(1, q, y1), P(-1, q, y1)], R.dir(0, q, 0), [[-w, y0], [w, y0], [w, y1], [-w, y1]], k); }
  if (top) for (const [y, q] of [[y1, 1], [y0, -1]]) if (q > 0 || y0 > 0.02) quad(R.B, [P(-1, -1, y), P(1, -1, y), P(1, 1, y), P(-1, 1, y)], [0, q, 0], [[-l, -w], [-l, w], [l, w], [l, -w]], k);
}
// a spot: a black barrel on a stalk, turned out by t from straight down across the hall
function spot(R, a, b, y, t) {
  const n = 7, r = 0.045, L = 0.17, d = [Math.sin(t), -Math.cos(t)], e = [Math.cos(t), Math.sin(t)], o = [a + 0.05 * Math.sign(t), y - 0.03];
  const P = (i, h, q = r) => { const f = 2 * Math.PI * i / n, x = Math.cos(f) * q, z = Math.sin(f) * q; return R.at(o[0] + d[0] * h + e[0] * x, b + z, o[1] + d[1] * h + e[1] * x); }, N = i => { const f = 2 * Math.PI * i / n; return R.dir(e[0] * Math.cos(f), Math.sin(f), e[1] * Math.cos(f)); }, T = [[0, 0], [0, 0], [0, 0], [0, 0]];
  for (let i = 0; i < n; i++) quad(R.B, [P(i, 0), P(i + 1, 0), P(i + 1, L), P(i, L)], [N(i), N(i + 1), N(i + 1), N(i)], T, BLACK);
  const cap = h => Array.from({ length: n }, (_, i) => P(i, h, h > 0.1 ? r * 0.82 : r)), Z = Array(n).fill([0, 0]); quad(R.B, cap(0), R.dir(-d[0], 0, -d[1]), Z, BLACK); quad(R.B, cap(L - 0.012), R.dir(d[0], 0, d[1]), Z, LENS); slab(R, a, b, 0.012, 0.012, y - 0.04, y + 0.03, BLACK, false);
}
/* The stairs: one flight of stone along the wall, open to the hall on one side */
function stairs(R, s) {
  const { B, look, fh } = R, n = s.steps, q = Math.sign(s.head - s.foot), dr = Math.abs(s.head - s.foot) / n, h = fh / n, free = s.side > 0 ? s.u1 : s.u0, P = (a, b, y) => R.at(a, b, y);
  for (let i = 0; i < n; i++) {
    const b0 = s.foot + q * dr * i, b1 = b0 + q * dr, y = h * (i + 1), g = 0.012;
    quad(B, [P(s.u0, b0, y), P(s.u1, b0, y), P(s.u1, b1, y), P(s.u0, b1, y)], [0, 1, 0], [[s.u0, b0], [s.u1, b0], [s.u1, b1], [s.u0, b1]], look.step); quad(B, [P(s.u0, b0, y - h), P(s.u1, b0, y - h), P(s.u1, b0, y), P(s.u0, b0, y)], R.dir(0, -q, 0), [[s.u0, y - h], [s.u1, y - h], [s.u1, y], [s.u0, y]], look.step);
    quad(B, [P(free, b0, 0), P(free, b1, 0), P(free, b1, y), P(free, b0, y)], R.dir(s.side, 0, 0), [[b0, 0], [b1, 0], [b1, y], [b0, y]], look.wall); quad(B, [P(free - s.side * 0.05, b0, y + 0.003), P(free, b0, y + 0.003), P(free, b0 + q * g * 3, y + 0.003), P(free - s.side * 0.05, b0 + q * g * 3, y + 0.003)], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], look.step);
  }
  quad(B, [P(s.u0, s.head, 0), P(s.u1, s.head, 0), P(s.u1, s.head, R.spring), P(s.u0, s.head, R.spring)], R.dir(0, q, 0), [[s.u0, 0], [s.u1, 0], [s.u1, R.spring], [s.u0, R.spring]], look.wall);
  handrail(R, free - s.side * 0.06, t => [s.foot + (s.head - s.foot) * t, fh * t], Math.ceil(Math.abs(s.head - s.foot) / 1.1));
}
function railing(R, s) { const free = s.side > 0 ? s.u1 : s.u0; handrail(R, free + s.side * 0.06, t => [s.foot + (s.head - s.foot) * t, 0], 6); const n = 2, a = t => s.u0 + (s.u1 - s.u0) * t; for (let i = 0; i <= n; i++) slab(R, a(i / n), s.foot, 0.02, 0.02, 0, 0.96, STEEL); for (const y of [0.3, 0.52, 0.74, 0.96]) slab(R, (s.u0 + s.u1) / 2, s.foot, (s.u1 - s.u0) / 2, y > 0.9 ? 0.025 : 0.007, y, y + (y > 0.9 ? 0.03 : 0.014), STEEL); }
// posts and four rails along at(t): [b, y over the floor], at a
function handrail(R, a, at, n) {
  const { B } = R; for (let i = 0; i <= n; i++) { const [b, y] = at(i / n); slab(R, a, b, 0.018, 0.018, y, y + 0.96, STEEL, false); }
  const [b0, y0] = at(0), [b1, y1] = at(1); for (const [h, w, t] of [[0.94, 0.025, 0.035], [0.72, 0.007, 0.014], [0.5, 0.007, 0.014], [0.28, 0.007, 0.014]]) {
    const P = (i, j, k) => R.at(a + i * w, j ? b1 : b0, (j ? y1 : y0) + h + k * t), Z = [[0, 0], [0, 0], [0, 0], [0, 0]]; for (const q of [-1, 1]) quad(B, [P(q, 0, 0), P(q, 1, 0), P(q, 1, 1), P(q, 0, 1)], R.dir(q, 0, 0), Z, STEEL); quad(B, [P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1)], [0, 1, 0], Z, STEEL);
  }
}

// heights over the floor of the house as the ground lifts what the builder draws: the same few points come again and again
const lift = gb => { let x0 = NaN, z0 = 0, t = 0; return (x, y, z) => { if (x !== x0 || z !== z0) { x0 = x; z0 = z; t = terrainH(x, z); } return gb - t; }; };
const inHall = B => { const m = B.take(MAT); if (m) { m.name = 'fort-hall'; m.castShadow = m.receiveShadow = true; m.userData.noProbe = true; } return m; };
function* build(t) {
  const B = new GB(true, true), panes = new GB(true, true), { plan } = t, gbc = lift(plan.floor);
  for (const r of t.rooms) for (let st = 0; st < plan.floors; st++) {
    const R = new Room(plan, r, st, B, panes), it = drawRoom(R); let done = false; while (!done) { const was = STATE.GBC; STATE.GBC = gbc; try { done = it.next().done; } finally { STATE.GBC = was; } yield; }
    { const was = STATE.GBC; STATE.GBC = gbc; for (const w of plan.wins) if (w.st === st && R.find(w.u - w.nu * w.wt, w.v - w.nv * w.wt)) windowPane(panes, plan, w, null); STATE.GBC = was; }
  }
  yield inHall(B); yield glazing(panes);
}
function hallLod(x, z, y) { if (TILES.length) lazyLod(TILES, x, z, y, NEAR, build, { soon: OPEN_R, margin: EARLY, keep: KEEP, reach: 0 }); }

// the ways in: { x, z on the outer face, hw, t: the wall, y0, y1: from and to over the floor (from the ground up: −Infinity), up: from a terrace }
const waysOf = plan => [...plan.doors.map(d => ({ ...d, hw: d.w / 2, y0: -Infinity, y1: d.ht })), ...plan.high.map(d => ({ ...d, hw: (d.s1 - d.s0) / 2, t: d.wt, up: true }))];
/* What stops the body along a face of the wall { x1, z1, tx, tz, L }, the ways in left open: from the ground to the sky
   beside them, over and under each. in: the face of the halls; the outer one is as thick as its pilasters, but not at a door */
function wayStops(plan, { x1, z1, tx, tz, L }, inside) {
  const fa = plan.floor, P = (s, d = 0) => [x1 + tx * s - tz * d, z1 + tz * s + tx * d], ways = waysOf(plan).map(d => { const k = inside ? d.t : 0, x = d.x - d.nx * k - x1, z = d.z - d.nz * k - z1; return { ...d, s: x * tx + z * tz, off: Math.abs(x * tz - z * tx) }; }).filter(d => d.off < 0.3 && d.s > 0 && d.s < L);
  const cuts = [...new Set([0, L, ...ways.flatMap(d => [d.s - d.hw, d.s + d.hw])])].sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const p = cuts[i], q = cuts[i + 1], on = ways.filter(d => Math.abs((p + q) / 2 - d.s) < d.hw).sort((a, b) => a.y0 - b.y0); let y = -Infinity; if (q - p < 1e-3) continue;
    if (!on.length) { COL.add(...P(p), ...P(q), 0, 0); const a = p + (p > 0 ? 0.2 : 0), b = q - (q < L ? 0.2 : 0); if (!inside && b > a) COL.add(...P(a, 0.05), ...P(b, 0.05), 0.2, 0); continue; }
    for (const d of on) { if (d.y0 > y) wallSegment(...P(p), ...P(q), 0, fa + d.y0 - 0.35, fa + y); y = d.y1 + 0.06; }   // (the door to the gallery is just as high as a body, and one goes up a step at its sill)
    wallSegment(...P(p), ...P(q), 0, Infinity, fa + y);
  }
}

/* A house opened (src/buildings/buildings.js, with its record b in BLD): the walk, the shots, the tiles of its halls */
function openHalls(plan, b) {
  const fa = plan.floor, { inner } = plan, n = inner.length >> 1; for (const w of plan.wins) w.tint = hb(TINT[w.look] || '#dcdad4');
  b.wh = Object.assign(houseOpen(plan, fa, fa), { wins: plan.wins, gb: fa, ser: true }); b.top = plan.h;
  houseBarriers(plan, fa, wallSegment); floorAdd(inner, fa, [], 0, fa, b.wh.ways);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x1 = inner[2 * i], z1 = inner[2 * i + 1], L = Math.hypot(inner[2 * j] - x1, inner[2 * j + 1] - z1), tx = (inner[2 * j] - x1) / L, tz = (inner[2 * j + 1] - z1) / L;
    wayStops(plan, { x1, z1, tx, tz, L }, true);
  }
  for (const d of waysOf(plan)) {
    for (const q of [-1, 1]) { const x = d.x + d.tx * q * d.hw, z = d.z + d.tz * q * d.hw; wallSegment(x, z, x - d.nx * d.t, z - d.nz * d.t, 0, d.up ? fa + d.y1 + 0.3 : Infinity, d.up ? fa + d.y0 - 0.6 : -Infinity); }
    if (d.up) topSet(rect(d.x - d.nx * d.t / 2, d.z - d.nz * d.t / 2, d.tx, d.tz, d.hw, d.t / 2 + 0.12), fa + d.y0);
  }
  for (const [u0, u1, v0, v1, y] of plan.steps) topSet([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => lmW(plan.f, u, v)), fa + y);
  for (let i = 0; i < plan.rooms.length;) {
    const ax = plan.rooms[i].ax, rooms = []; while (rooms.length < 3 && i < plan.rooms.length && plan.rooms[i].ax === ax && (!rooms.length || Math.abs(plan.rooms[i].a0 - rooms[rooms.length - 1].a1) < 1.5)) rooms.push(plan.rooms[i++]);
    const C = rooms.flatMap(r => [[r.a0, r.b0], [r.a1, r.b0], [r.a1, r.b1], [r.a0, r.b1]].map(([a, b]) => (r.ax ? lmW(plan.f, b, a) : lmW(plan.f, a, b)))), x = C.map(p => p[0]), z = C.map(p => p[1]), x0 = Math.min(...x), z0 = Math.min(...z);
    TILES.push({ x0, z0, s: Math.max(Math.max(...x) - x0, Math.max(...z) - z0), plan, rooms, m: null });
  }
}
// with the load: a speck of the material, so that its programs are there before the first hall
function finishHalls() { MAT = hallMaterial(); const B = new GB(true, true), was = STATE.GBC; STATE.GBC = null; quad(B, SPECK, [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], STONE); speck(inHall(B)); STATE.GBC = was; }

export { finishHalls, hallLod, openHalls, wayStops };
