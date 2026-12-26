import { pip } from '../buildings/warehouses.mjs';
import { lmL, lmW } from './frame.mjs';

/* ---------- the hotel «Latgola» from the inside ----------
   Park Hotel Latgola (hotel "Latvija", 1975–85, rebuilt in the 2000s) as one can walk through it: the same plan for the
   page (src/buildings/buildings.js, latgola.js, latgola-in.js) and the game server (server/world.mjs), through
   hand-plans.mjs. The frame is LMF.lat: u into the building from the front of the ground floor, v along it, metres; the
   heights y are over the floor of the ground floor (FLOOR, absolute).

   Measured on the lidar of 2021 (the edges of the roofs, the wave, the podium) and on photographs of Mapillary (the
   storeys, the windows, the ground floor): the podium along Vienības laukums with a terrace before its shop windows, the
   tower of eleven storeys over it, six rooms of 6 m along either side of a corridor, the stairs behind the narrow strips of
   windows of both ends, the lifts and the lounges in the glass volume, the glazed hall under the wave of the roof with
   a balcony, the restaurant PLAZA and the front of the shopping centre. The rooms behind the facade are laid out freely.

   The walls lie along the axes. Each is a run with openings; from it come the solid pieces for the bullets (parts), the
   lines that stop a body (stops: glass stops a body, not a bullet) and what latgola-in.js draws (walls). */
const F = [-1448.3, 1174.1, 0.8528, -0.5223], ID = 4354, PORCH = 9692;   // the records of citydata.js: the hotel, the porch of PLAZA
const FLOOR = 1.3;
const LV = [0, 4.05, 6.9, 9.75, 12.6, 15.45, 18.3, 21.15, 24, 26.85, 29.7, 32.4], TOP = 10, SLAB = 0.25;   // TOP: the storey of the glazed hall; the last: the plant room by the roof
const T = { u0: 5.1, u1: 19.4, v0: -3.5, v1: 49, mid: 40.6 };   // the tower; from mid on, the glass volume
const MOD = 6, V0 = 4.6;   // a room, the first partition between rooms
const COR = [11.35, 13.47], A = { u0: 10.9, u1: 13.9, land: 2.7, foot: 1.3, head: -1.8, end: -3.1 }, Bs = { u0: 11, u1: 14, land: 42.7, foot: 44.1, head: 47.3, end: 48.7 };
const PODIUM = 4.4, PLAZA = 5.5, ANNEX = 3.9, MALL = 11.7, NW_ROOF = 35.5, PLANT = 36.4;
// the upper side of the wave, every metre from v = 5 on
const WAVE = [33.68, 33.65, 33.63, 33.62, 33.65, 33.69, 33.75, 33.84, 33.95, 34.07, 34.22, 34.4, 34.59, 34.78, 34.97, 35.16, 35.36, 35.55, 35.74, 35.9, 36, 36.1, 36.16, 36.17, 36.13, 36.09, 36.04, 35.99, 35.93, 35.86, 35.78, 35.71, 35.6, 35.46, 35.3, 35.14, 35, 34.84, 34.69, 34.58, 34.52, 34.48, 34.51, 34.6, 34.8].map(y => y - FLOOR), WAVE_T = 0.42;
const wave = v => { const t = Math.max(0, Math.min(WAVE.length - 1.001, v - 5)), i = Math.floor(t); return WAVE[i] + (WAVE[i + 1] - WAVE[i]) * (t - i); };
/* The rows of the windows: the sill and the head over the floor. The storey over the podium has low ones: its roof stands
   before them */
const SILL = 0.92, HEAD = 2.36, LOW = [1.25, 2.36], FRAME = [22.6, 34.6, 7, 8];   // FRAME: the framed window of two storeys, v and storeys
// the bays of the shop windows between the slatted piers, and the doors in them
const PIERS = [[-0.1, 0.55], [4.15, 5.05], [10.15, 11.05], [16.15, 17.05], [22.15, 23.05], [28.15, 29.05], [34.15, 35.05], [40.15, 41.05], [46.15, 47.05], [50.9, 51.4]];
const SHOP_DOORS = [[7.0, 8.4], [24.6, 26.8], [43.0, 44.4]], SHOP_HEAD = 3.2, SHOP_SILL = 0.32, DOOR = 2.5;

let PLAN = null;
function build() {
  const parts = [], stops = [], wins = [], walls = [], rooms = [], furn = [], slabs = [], flights = [], entries = [], rails = [], navs = [], posts = [];
  const U = [F[2], F[3]], V = [-F[3], F[2]], ring = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => lmW(F, u, v));
  const boxed = (u0, u1, v0, v1) => { const [cx, cz] = lmW(F, (u0 + u1) / 2, (v0 + v1) / 2), along = u1 - u0 >= v1 - v0, d = along ? U : V; return { cx, cz, ux: d[0], uz: d[1], ha: (along ? u1 - u0 : v1 - v0) / 2, hb: (along ? v1 - v0 : u1 - u0) / 2 }; };
  // solid for the bullets; the bodies are stopped by the lines (door: houseBarriers leaves it out)
  const part = (u0, u1, v0, v1, y0, y1) => { if (u1 - u0 > 0.01 && v1 - v0 > 0.01 && y1 - y0 > 0.01) parts.push({ ...boxed(u0, u1, v0, v1), y0, y1, door: true }); };
  const stop = (ua, va, ub, vb, y0, y1, hb = 0) => stops.push({ r: [...lmW(F, ua, va), ...lmW(F, ub, vb)], hb, y0, y1 });
  const block = (u0, u1, v0, v1, y0, y1) => { part(u0, u1, v0, v1, y0, y1); stop(u0, v0, u1, v0, y0, y1); stop(u1, v0, u1, v1, y0, y1); stop(u1, v1, u0, v1, y0, y1); stop(u0, v1, u0, v0, y0, y1); };
  /* A wall: ax 'v' along v at u = at, 'u' along u at v = at; t half its thickness; from a to b, y0 to y1. ops: the
     openings { a, b, y0, y1, pass: a way through, win: glass { panes, tint, … }}. out: the side of the street, −1 or 1 */
  const wall = (k, ax, at, t, a, b, y0, y1, ops = [], out = 0) => {
    ops = ops.slice().sort((p, q) => p.a - q.a); const v = ax === 'v', put = (s0, s1, lo, hi) => v ? part(at - t, at + t, s0, s1, lo, hi) : part(s0, s1, at - t, at + t, lo, hi);
    let s = a; for (const o of ops) { put(s, o.a, y0, y1); put(o.a, o.b, y0, o.y0); put(o.a, o.b, o.y1, y1); s = o.b; } put(s, b, y0, y1);
    const line = (p, q) => { const e = Math.min(t, (q - p) / 2 - 0.01); if (q - p < 0.03) return; if (v) stop(at, p + e, at, q - e, y0, y1, t); else stop(p + e, at, q - e, at, y0, y1, t); };
    s = a; for (const o of ops) if (o.pass) { line(s, o.a); s = o.b; } line(s, b);
    for (const o of ops) if (o.win) {   // seen from the street t runs to the left, as along the outline of a house
      const n = v ? [U[0] * out, U[1] * out] : [V[0] * out, V[1] * out], m = (o.a + o.b) / 2, [x1, z1] = v ? lmW(F, at + out * t, m) : lmW(F, m, at + out * t), h = (o.b - o.a) / 2;
      wins.push(o.w = { x1, z1, tx: -n[1], tz: n[0], nx: n[0], nz: n[1], s0: -h, s1: h, y0: o.y0, y1: o.y1, wt: 2 * t, k, ...o.win });
    }
    const w = { k, ax, at, t, a, b, y0, y1, ops, out }; walls.push(w); return w;
  };
  const room = (k, u0, v0, u1, v1, kind, o = {}) => { const r = { k, q: [u0, v0, u1, v1], y: LV[k], ch: (LV[k + 1] ?? NW_ROOF - 0.4 + SLAB) - SLAB - LV[k], kind, ...o }; rooms.push(r); return r; };
  const thing = (k, kind, u0, u1, v0, v1, ht, o = {}) => furn.push({ ...boxed(u0, u1, v0, v1), y0: LV[k] + (o.up || 0), ht, kind, k, q: [u0, u1, v0, v1], ...o });
  const door = (a, w = 1.15, k = 0, h = 2.12) => ({ a, b: a + w, y0: LV[k], y1: LV[k] + h, pass: true, leaf: true });
  const gap = (a, b, k = 0, h = 2.5) => ({ a, b, y0: LV[k], y1: LV[k] + h, pass: true });
  const pane = (a, b, y0, y1, win = {}) => ({ a, b, y0, y1, win: { panes: 1, ...win } });
  const hash = (a, b = 0) => { let h = Math.imul(a * 73856093 ^ b * 19349663 ^ 0x5bd1e995, 0x27d4eb2d); h ^= h >>> 15; return (h >>> 0) / 4294967296; };

  // ---- the slabs, each over its own outline: the storeys of the tower, the roofs
  const holeA = ring(A.u0, A.u1, A.end, A.foot), holeB = ring(Bs.u0, Bs.u1, Bs.foot, Bs.end);
  const slab = (u0, u1, v0, v1, y0, y, holes = null) => slabs.push({ y0, y, ring: ring(u0, u1, v0, v1), holes });
  for (let k = 1; k <= TOP; k++) slab(T.u0, T.u1, T.v0, T.v1, LV[k] - SLAB, LV[k], [holeA, holeB, ...(k === FRAME[3] ? [ring(5.4, 8.6, FRAME[0] + 0.1, FRAME[1] - 0.1)] : [])]);
  slab(4.05, T.u0, V0 + 0.3, T.mid, LV[TOP] - SLAB, LV[TOP]);   // the balcony
  slab(T.u0, T.u1, T.v0, 5.1, LV[11] - SLAB, LV[11], [holeA]);
  slab(T.u0, T.u1, T.v0, 5.1, NW_ROOF - 0.4, NW_ROOF);
  slab(-0.85, T.u0, -0.1, 51.4, 3.9, PODIUM); slab(-0.05, 5.25, 51.4, 59.6, 3.9, PLAZA); slab(-0.4, 5.25, 59.6, 63.8, 3.2, ANNEX); slab(5.25, T.u1, T.v1, 69, 3.9, MALL);
  for (let v = 5; v < T.v1; v += 2) {   // the wave: a chain of ramps one can walk over
    const v1 = Math.min(T.v1, v + 2), [cx, cz] = lmW(F, (T.u0 + T.u1) / 2, (v + v1) / 2);
    flights.push({ ring: ring(4.05, T.u1, v, v1), cx, cz, ux: V[0], uz: V[1], ha: (v1 - v) / 2, hb: 7.7, y0: wave(v), y1: wave(v1), th: WAVE_T, roof: true });
  }
  block(T.u0, 11.4, 41, T.v1, 33.0, PLANT);   // the box of the lifts over the roof

  // ---- the stairs: two flights a storey round a half landing; dir: the way the first one goes
  const stairs = (S, top) => {
    const dir = Math.sign(S.head - S.foot), m = (S.u0 + S.u1) / 2, half = [Math.min(S.head, S.end), Math.max(S.head, S.end)], run = Math.abs(S.head - S.foot) / 2, mv = (S.head + S.foot) / 2;
    for (let k = 0; k < top; k++) {
      const y0 = LV[k], y1 = LV[k + 1], y = (y0 + y1) / 2;
      slab(S.u0, S.u1, half[0], half[1], y - 0.2, y);
      for (const [u0, u1, d, a, b] of [[m + 0.05, S.u1, dir, y0, y], [S.u0, m - 0.05, -dir, y, y1]]) {
        const [cx, cz] = lmW(F, (u0 + u1) / 2, mv);
        flights.push({ ring: ring(u0, u1, Math.min(S.foot, S.head), Math.max(S.foot, S.head)), cx, cz, ux: V[0] * d, uz: V[1] * d, ha: run, hb: (u1 - u0) / 2, y0: a, y1: b, th: 0.22, k, stair: true });
      }
    }
    stop(m, S.foot, m, S.head, 0, LV[top] + 1, 0.05);
    stop(m, S.foot, S.u1, S.foot, LV[top], LV[top] + 1.05, 0.03); rails.push({ q: [m, S.foot, S.u1, S.foot], y: LV[top], top: true });   // the rail over the last flight
    wall(0, 'u', S.foot - dir * -0.06, 0.06, S.u0, m - 0.05, 0, 3.7);   // the cupboard under the second flight
  };
  stairs(A, 11); stairs(Bs, TOP);

  // ---- the walls round the cages, the shafts of the lifts
  const cages = (k, y1 = LV[k + 1]) => {
    const y0 = LV[k];
    wall(k, 'v', A.u0 - 0.1, 0.1, T.v0 + 0.3, A.land, y0, y1, [door(1.42, 1.15, k)]); wall(k, 'v', A.u1 + 0.1, 0.1, T.v0 + 0.3, V0, y0, y1, [door(3.05, 1.15, k)]);
    wall(k, 'u', A.land + 0.05, 0.05, A.u0, A.u1, y0, y1, [gap(11.5, 13.3, k, 2.3)]);
    room(k, A.u0, A.end, A.u1, A.land, 'cage', { from: A.foot }); room(k, A.u0, A.land + 0.1, A.u1, V0, 'cor');
  };
  const lifts = (k, y1) => {
    const y0 = LV[k];
    wall(k, 'v', Bs.u0 - 0.06, 0.06, Bs.land - 0.1, Bs.end + 0.1, y0, y1); wall(k, 'u', Bs.land - 0.05, 0.05, Bs.u0, Bs.u1, y0, y1, [gap(11.55, 13.3, k, 2.3)]);
    wall(k, 'v', Bs.u1 + 0.08, 0.08, Bs.land - 0.1, Bs.end + 0.1, y0, y1); wall(k, 'u', 43.4, 0.1, Bs.u1 + 0.16, T.u1 - 0.3, y0, y1).lifts = [[14.7, 15.8], [16.9, 18]];
    room(k, Bs.u0, Bs.land, Bs.u1, Bs.end, 'cage', { from: Bs.foot });
  };
  block(Bs.u1 + 0.16, T.u1 - 0.3, 43.5, T.v1 - 0.3, 0, LV[TOP] + 3.6);

  // ---- the outer walls of the tower
  const NAVY = [225, 229, 226], TEAL = [38, 66, 68];
  const ends = (k, y1) => {
    const y = LV[k], half = (y + (LV[k + 1] ?? y1)) / 2, ops = [];
    const strip = (a, b, lo, hi) => { const up = k && (LV[k - 1] + y) / 2 + hi, l = []; if (up > y + 0.2) l.push(pane(a, b, y, up, { panes: 1, tint: NAVY })); if (k < 11) l.push(pane(a, b, half + lo, Math.min(half + hi, y1), { panes: 1, tint: NAVY })); return l; };   // a window of a half landing goes on over the level of the storey
    ops.push(...strip(11.8, 13, 0.75, 2.15));
    wall(k, 'u', T.v0 + 0.15, 0.15, T.u0, T.u1, y, y1, k ? ops : [...ops, { ...door(6.4, 1.2), out: true }], -1);
    if (k > 10) return;
    wall(k, 'u', T.v1 - 0.15, 0.15, T.u0, T.u1, y, y1, k < 5 ? [] : strip(11.9, 13.1, 0.6, 2.1).filter(o => o.y0 < LV[TOP]), 1);   // (the front of the shopping centre stands before the lower ones)
  };
  const facade = (k, y1) => {
    const y = LV[k], [lo, hi] = k === 1 ? LOW : [SILL, HEAD], ops = [pane(-0.2, 1.15, y + 0.85, y + 2.2, { panes: 1, tint: NAVY, sq: true, col: 7 })];
    for (let g = 0; g < 6; g++) {
      if ((k === FRAME[2] || k === FRAME[3]) && (g === 3 || g === 4)) continue;
      for (let i = 0; i < 3; i++) { const a = V0 + g * MOD + 0.75 + i * 1.5; ops.push(k === 1 && g === 2 && i === 2 ? { ...door(a + 0.15, 1.15, k), out: true } : pane(a + 0.06, a + 1.44, y + lo, y + hi, { panes: 1, tint: NAVY, col: g, row: i })); }
    }
    if (k === FRAME[2]) for (let i = 0; i < 6; i++) ops.push(pane(FRAME[0] + 1.2 + i * 1.6, FRAME[0] + 2.8 + i * 1.6, y + 0.5, y1, { panes: 1, tint: TEAL }));
    if (k === FRAME[3]) for (let i = 0; i < 6; i++) ops.push(pane(FRAME[0] + 1.2 + i * 1.6, FRAME[0] + 2.8 + i * 1.6, y, y + 2.1, { panes: 1, tint: TEAL }));
    for (let i = 0; i < 7; i++) ops.push(pane(T.mid + 0.2 + i * 1.18, T.mid + 1.38 + i * 1.18 - 0.05, y + 0.12, y + 2.5, { panes: 1, tint: TEAL, col: 8 }));
    wall(k, 'v', T.u0 + 0.15, 0.15, T.v0 + 0.3, T.v1 - 0.3, y, y1, ops, -1);
  };
  const back = (k, y1) => {   // the four lower storeys stand against the shopping centre
    const y = LV[k], ops = []; if (k > 4) for (let g = 0; g < 6; g++) for (let i = 0; i < 3; i++) { const a = V0 + g * MOD + 0.45 + i * 1.75; ops.push(pane(a, a + 1.6, y + SILL, y + HEAD, { panes: 2, tint: NAVY, col: 10 + g })); }
    wall(k, 'v', T.u1 - 0.15, 0.15, T.v0 + 0.3, T.v1 - 0.3, y, y1, ops, 1);
  };

  // ---- the storeys with the rooms
  const bedroom = (k, side, g, plain) => {   // side −1: over the square, 1: over the yard; the bathroom by the corridor, on the left or the right of the door
    const n = k * 100 + g * 10 + (side > 0 ? 5 : 0), flip = (g + (side > 0 ? 1 : 0)) % 2 === 1, a = V0 + g * MOD + 0.07, b = a + MOD - 0.14, w = side < 0 ? T.u0 + 0.3 : T.u1 - 0.3, c = side < 0 ? COR[0] - 0.07 : COR[1] + 0.07;
    const at = (d0, d1) => side < 0 ? [w + d0, w + d1] : [w - d1, w - d0], vs = (s0, s1) => flip ? [b - s1, b - s0] : [a + s0, a + s1], D = Math.abs(c - w);
    const R = room(k, Math.min(w, c), a, Math.max(w, c), b, plain ? 'office' : 'bed', { n, side });
    const put = (kind, d0, d1, s0, s1, ht, o) => thing(k, kind, ...at(d0, d1), ...vs(s0, s1), ht, { side, flip, ...o });
    if (plain) { put('desk', 1.6, 2.35, 1.2, 2.8, 0.75); put('desk', 1.6, 2.35, 3.6, 5.2, 0.75); put('shelf', D - 0.42, D - 0.02, 2.6, 5.4, 2.0); return; }
    const [p0, p1] = vs(1.9, 4.2), y0 = LV[k], y1 = LV[k + 1], pu = side < 0 ? c - 2.2 : c + 2.2;   // the bathroom
    wall(k, 'u', flip ? p1 : p0, 0.05, Math.min(pu, c), Math.max(pu, c), y0, y1, [door(Math.min(pu, c) + 0.55, 1.05, k)]); wall(k, 'u', flip ? p0 : p1, 0.05, Math.min(pu, c), Math.max(pu, c), y0, y1); wall(k, 'v', pu, 0.05, p0, p1, y0, y1);
    room(k, Math.min(pu, c) + (side < 0 ? 0.05 : 0), p0 + 0.05, Math.max(pu, c) - (side > 0 ? 0.05 : 0), p1 - 0.05, 'bath', { pri: 2, n, over: R });
    put('wc', D - 0.66, D - 0.02, 3.3, 3.7, 0.42); put('basin', D - 2.1, D - 1.55, 3.62, 4.12, 0.86); 
    const twin = hash(n, 1) < 0.5;
    if (twin) { put('bed', 1.0, 1.9, 3.75, 5.8, 0.52); put('bed', 2.55, 3.45, 3.75, 5.8, 0.52); put('stand', 2.0, 2.45, 5.35, 5.8, 0.5); } else { put('bed', 1.1, 2.75, 3.75, 5.8, 0.52); put('stand', 0.6, 1.02, 5.38, 5.8, 0.5); put('stand', 2.83, 3.25, 5.38, 5.8, 0.5); }
    put('desk', 1.3, 2.7, 0.03, 0.55, 0.75); put('chair', 0.35, 1.05, 0.8, 1.5, 0.82); put('wardrobe', D - 1.3, D - 0.05, 4.3, 4.85, 2.1);
  };
  for (let k = 1; k < TOP; k++) {
    const y0 = LV[k], y1 = LV[k + 1], plus = k === FRAME[2] || k === FRAME[3];
    ends(k, y1); facade(k, y1); back(k, y1); cages(k); lifts(k, y1);
    const L = [], Q = [];   // the doors of the corridor
    for (let g = 0; g < 6; g++) {
      const a = V0 + g * MOD; Q.push(g < 6 ? door((g + 1) % 2 ? a + MOD - 1.6 : a + 0.45, 1.15, k) : null);
      if (k === 1) { if (g === 1 || g === 4) L.push(gap(a + 2, a + 4, k, 2.3)); } else if (plus && (g === 3 || g === 4)) L.push(gap(a + 1.5, a + 4.5, k, 2.4)); else L.push(door(g % 2 ? a + MOD - 1.6 : a + 0.45, 1.15, k));
    }
    L.push(gap(40.95, 42.45, k, 2.4)); Q.push(gap(40.95, 42.45, k, 2.4));
    wall(k, 'v', COR[0], 0.07, V0 - 0.05, Bs.land - 0.1, y0, y1, L.filter(Boolean)); wall(k, 'v', COR[1], 0.07, V0, 43.4, y0, y1, Q.filter(Boolean));
    room(k, COR[0] + 0.07, V0, COR[1] - 0.07, Bs.land - 0.1, 'cor'); room(k, COR[1] + 0.07, T.mid + 0.07, T.u1 - 0.3, 43.3, 'lift');
    for (let g = 0; g <= 6; g++) {
      const v = V0 + g * MOD, hall = k === 1 && g !== 0 && g !== 3 && g !== 6 || plus && g === 4;
      if (g && !hall) wall(k, 'u', v, 0.07, T.u0 + 0.3, COR[0] - 0.07, y0, y1); wall(k, 'u', v, 0.07, COR[1] + 0.07, T.u1 - 0.3, y0, y1);
      if (!g) wall(k, 'u', v, 0.07, T.u0 + 0.3, A.u0 - 0.2, y0, y1);
      if (g < 6) { if (k > 1 && !(plus && (g === 3 || g === 4))) bedroom(k, -1, g); bedroom(k, 1, g, k < 5); }
    }
    room(k, T.u0 + 0.3, T.v0 + 0.3, A.u0 - 0.2, V0 - 0.07, 'suite'); thing(k, 'bed', 6.6, 8.3, -3.15, -1.1, 0.52, { side: -1, flip: true }); thing(k, 'sofa', 7.2, 9.2, 3.7, 4.5, 0.8, { face: 'v-' }); thing(k, 'wardrobe', 10.05, 10.65, -2.9, -1.5, 2.1);
    room(k, A.u1 + 0.2, T.v0 + 0.3, T.u1 - 0.3, V0 - 0.07, 'store'); thing(k, 'shelf', 18.65, 19.08, -2.8, 3.8, 2.0); thing(k, 'shelf', 14.5, 18, -3.15, -2.75, 2.0);
    // the lounge behind the glass by the lifts
    room(k, T.u0 + 0.3, T.mid + 0.07, COR[0] - 0.07, Bs.land - 0.1, 'lounge', { n: k }); room(k, T.u0 + 0.3, Bs.land - 0.1, Bs.u0 - 0.12, T.v1 - 0.3, 'lounge', { n: k }); thing(k, 'sofa', 9.9, 10.75, 43.4, 45.6, 0.8, { face: 'u-' }); thing(k, 'sofa', 7.4, 9.4, 47.8, 48.6, 0.8, { face: 'v-' }); thing(k, 'table', 7.9, 8.9, 44.6, 45.4, 0.45); thing(k, 'plant', 5.75, 6.25, 47.9, 48.4, 1.5);
    if (k === 1) {   // the conference hall and the breakfast room, a door onto the roof of the podium
      room(k, T.u0 + 0.3, V0 + 0.07, COR[0] - 0.07, FRAME[0] - 0.07, 'meet'); room(k, T.u0 + 0.3, FRAME[0] + 0.07, COR[0] - 0.07, T.mid - 0.07, 'dine');
      thing(k, 'counter', 6.4, 10.2, 5.4, 6.1, 1.05, { face: 'v+' }); for (let i = 0; i < 5; i++) for (const [u, u1] of [[5.6, 7.5], [8.7, 10.1]]) thing(k, 'bench', u, u1, 8.6 + i * 1.9, 9.05 + i * 1.9, 0.46, { face: 'v-', back: true });
      thing(k, 'counter', 10.6, 11.25, 32.6, 37.6, 1.0, { face: 'u-' }); for (let i = 0; i < 5; i++) for (const u of [6.4, 8.7]) if (u < 8 || i < 3) thing(k, 'table', u, u + 0.9, 24.4 + i * 3.1, 25.3 + i * 3.1, 0.75, { chairs: true });
    }
    if (plus) {
      const up = k === FRAME[3]; room(k, up ? 8.6 : T.u0 + 0.3, FRAME[0] + 0.07, COR[0] - 0.07, FRAME[1] - 0.07, 'club', { over2: !up, n: 7 });
      if (up) { stop(8.62, FRAME[0] + 0.07, 8.62, FRAME[1] - 0.07, y0 - 0.2, y0 + 1.05, 0.03); rails.push({ q: [8.62, FRAME[0] + 0.07, 8.62, FRAME[1] - 0.07], y: y0 }); thing(k, 'table', 9.5, 10.4, 25, 25.9, 0.75, { chairs: true }); thing(k, 'table', 9.5, 10.4, 31.4, 32.3, 0.75, { chairs: true }); }
      else { thing(k, 'sofa', 8.2, 9.05, 24.2, 26.4, 0.8, { face: 'u-' }); thing(k, 'sofa', 8.2, 9.05, 30.8, 33, 0.8, { face: 'u-' }); thing(k, 'table', 6.5, 7.4, 24.9, 25.7, 0.45); thing(k, 'table', 6.5, 7.4, 31.5, 32.3, 0.45); thing(k, 'counter', 7.2, 7.85, 27.2, 30, 1.1, { face: 'u-' }); }
    }
  }

  // ---- the glazed hall under the wave, its balcony, the plant room beside the roof
  {
    const k = TOP, y = LV[k], under = v => wave(v) - WAVE_T;
    ends(k, LV[11]); cages(k); lifts(k, 33.2);
    wall(k, 'v', T.u0 + 0.15, 0.15, T.v0 + 0.3, 5.05, y, LV[11], [pane(-0.2, 1.15, y + 0.85, y + 2.2, { tint: NAVY, sq: true })], -1); wall(k, 'v', T.u1 - 0.15, 0.15, T.v0 + 0.3, 5.05, y, LV[11], [], 1);
    wall(k, 'u', 4.95, 0.1, T.u0, T.u1 - 0.3, y, LV[11], [gap(11.6, 13.2, k, 2.2)]);   // to the stairs
    const bay = (at, a, b, y1, ops, out, t = 0.08) => wall(k, 'v', at, t, a, b, y, y1, ops, out);
    for (let v = 5.05, i = 0; v < T.mid - 0.05; i++) {   // the glass front behind the balcony: bays of some 2 m
      const v1 = i === 17 ? T.mid : v + 2.09, y1 = Math.max(under(v), under(v1)) + 0.05, h = Math.min(under(v), under(v1)) - 0.12;
      const way = i === 3 || i === 10 || i === 15; bay(6.6, v, v1, y1, way ? [{ a: v + 0.3, b: v1 - 0.3, y0: y, y1: Math.min(h, y + 2.3), pass: true, out: true }] : [pane(v + 0.05, v1 - 0.05, y + 0.12, h, { panes: 1, tint: TEAL })], -1);
      v = v1;
    }
    for (let v = 5.05, i = 0; v < T.v1 - 0.4; i++) {
      const v1 = i === 21 ? T.v1 - 0.3 : v + 2, y1 = Math.max(under(v), under(v1)) + 0.05; if (v > 43) { bay(T.u1 - 0.15, v, v1, y1, [], 1, 0.15); v = v1; continue; }
      bay(T.u1 - 0.15, v, v1, y1, [pane(v + 0.06, v1 - 0.06, y + 0.85, Math.min(under(v), under(v1)) - 0.15, { panes: 1, tint: TEAL })], 1, 0.15); v = v1;
    }
    wall(k, 'u', T.mid, 0.08, T.u0, 6.6, y, under(T.mid) + 0.05, [{ a: 5.4, b: 6.45, y0: y, y1: y + 2.2, pass: true, out: true }], -1);
    { const ops = []; for (let i = 0; i < 7; i++) ops.push(pane(T.mid + 0.2 + i * 1.18, T.mid + 1.33 + i * 1.18, y + 0.12, y + 2.5, { panes: 1, tint: TEAL })); wall(k, 'v', T.u0 + 0.15, 0.15, T.mid + 0.08, T.v1 - 0.3, y, 33.35, ops, -1); }
    // the ends over the storey: up to the wave
    wall(11, 'u', T.v1 - 0.15, 0.15, T.u0, T.u1, LV[11], 33.3, [], 1);
    for (const [u, v, u2, v2] of [[4.15, 5.05, 4.15, T.mid], [4.15, 5.05, T.u0, 5.05], [4.15, T.mid, T.u0, T.mid]]) { stop(u, v, u2, v2, y - SLAB, y + 1.05, 0.03); rails.push({ q: [u, v, u2, v2], y, glass: true }); }
    room(k, 6.68, 5.05, T.u1 - 0.3, Bs.land - 0.1, 'sky', { wave: true }); room(k, T.u0 + 0.3, Bs.land - 0.1, Bs.u0 - 0.12, T.v1 - 0.3, 'sky', { wave: true }); room(k, T.u0 + 0.3, T.mid + 0.08, 6.68, Bs.land - 0.1, 'sky', { wave: true }); room(k, 4.2, 5.05, 6.52, T.mid - 0.08, 'balcony', { out: true });
    room(k, Bs.u1 + 0.16, Bs.land - 0.1, T.u1 - 0.3, 43.3, 'sky', { wave: true });
    room(k, T.u0 + 0.3, T.v0 + 0.3, A.u0 - 0.2, 4.85, 'store'); room(k, A.u1 + 0.2, T.v0 + 0.3, T.u1 - 0.3, 4.85, 'store'); room(k, A.u0 - 0.2, 4.6, A.u1 + 0.2, 4.85, 'cor');
    thing(k, 'counter', 14.2, 14.9, 14, 21, 1.1, { face: 'u-', bar: true }); thing(k, 'shelf', 18.55, 19.05, 14, 21, 0.8);
    for (let i = 0; i < 7; i++) thing(k, 'table', 8.2, 9.1, 8 + i * 4.6, 8.9 + i * 4.6, 0.75, { chairs: true }); for (let i = 0; i < 3; i++) thing(k, 'table', 11.8, 12.7, 24.6 + i * 4.6, 25.5 + i * 4.6, 0.75, { chairs: true });
    for (let i = 0; i < 3; i++) thing(k, 'sofa', 17.9, 18.75, 24.5 + i * 5, 26.7 + i * 5, 0.8, { face: 'u-' }); thing(k, 'plant', 7, 7.6, 41.6, 42.2, 1.7); thing(k, 'plant', 18.2, 18.8, 8, 8.6, 1.7);
    // the plant room: from the stairs out onto the wave
    const p = 11, top = NW_ROOF - 0.4;
    ends(p, top); wall(p, 'v', T.u0 + 0.15, 0.15, T.v0 + 0.3, 4.8, LV[p], top, [pane(-0.2, 1.15, LV[p] + 0.85, LV[p] + 2.2, { tint: NAVY, sq: true })], -1); wall(p, 'v', T.u1 - 0.15, 0.15, T.v0 + 0.3, 4.8, LV[p], top, [], 1);
    wall(p, 'u', 4.95, 0.15, T.u0, T.u1, LV[p], top, [{ ...door(11.7, 1.3, p), out: true }], 1);
    wall(p, 'v', A.u0 - 0.1, 0.1, T.v0 + 0.3, A.land, LV[p], top, [door(1.42, 1.15, p)]); wall(p, 'v', A.u1 + 0.1, 0.1, T.v0 + 0.3, 4.8, LV[p], top, [door(3.05, 1.15, p)]); wall(p, 'u', A.land + 0.05, 0.05, A.u0, A.u1, LV[p], top, [gap(11.5, 13.3, p, 2.3)]);
    room(p, A.u0, A.end, A.u1, A.land, 'cage', { from: A.foot }); room(p, A.u0, A.land + 0.1, A.u1, 4.8, 'cor'); room(p, T.u0 + 0.3, T.v0 + 0.3, A.u0 - 0.2, 4.8, 'plant'); room(p, A.u1 + 0.2, T.v0 + 0.3, T.u1 - 0.3, 4.8, 'plant');
    thing(p, 'unit', 6.4, 8.6, -2.4, -1, 1.7); thing(p, 'unit', 6.4, 8.6, 1.4, 2.8, 1.7); thing(p, 'unit', 15.4, 18.2, -2.2, -0.6, 1.9);
  }

  // ---- the ground floor
  {
    const H = 3.9, k = 0, ops = [], glass = { panes: 1, tint: TEAL };
    for (let i = 0; i + 1 < PIERS.length; i++) {   // the shop windows, a door in three of them
      const a = PIERS[i][1], b = PIERS[i + 1][0], d = SHOP_DOORS.find(d => d[0] > a && d[1] < b), n = Math.max(1, Math.round((b - a) / 1.7)), run = (s0, s1, m) => { for (let j = 0; j < m; j++) ops.push(pane(s0 + (s1 - s0) * j / m + 0.03, s0 + (s1 - s0) * (j + 1) / m - 0.03, SHOP_SILL, SHOP_HEAD, glass)); };
      if (!d) { run(a, b, n); continue; }
      run(a, d[0] - 0.08, Math.max(1, Math.round((d[0] - a) / 1.7))); run(d[1] + 0.08, b, Math.max(1, Math.round((b - d[1]) / 1.7))); ops.push({ a: d[0], b: d[1], y0: 0, y1: DOOR, pass: true, out: true, glass: true });
    }
    wall(k, 'v', 0.15, 0.15, -0.1, 51.4, 0, H, ops, -1); wall(k, 'u', 0.05, 0.15, 0.3, T.u0, 0, H, [], -1);
    wall(k, 'v', 0.1, 0.15, 51.4, 59.6, 0, H, [{ a: 54.6, b: 57.2, y0: 0, y1: 2.6, pass: true, out: true, glass: true }], -1);
    ends(k, LV[1]); wall(k, 'v', T.u1 - 0.15, 0.15, T.v0 + 0.3, T.v1, 0, H, [], 1);
    wall(k, 'v', T.u0 + 0.15, 0.15, T.v0 + 0.3, -0.1, 0, H, [], -1); wall(k, 'v', T.u0 + 0.15, 0.15, -0.1, 2.75, 0, H);
    // the front of the shopping centre: the corner of glass, the way into it
    const corner = []; for (let i = 0; i < 3; i++) corner.push(i === 1 ? { a: 65.7, b: 67.1, y0: 0, y1: DOOR, pass: true, out: true, glass: true } : pane(i ? 67.2 : 64.1, i ? 68.6 : 65.6, SHOP_SILL, SHOP_HEAD, glass));
    wall(k, 'v', 5.4, 0.15, T.v1, 68.7, 0, H, [{ a: 52.2, b: 58.6, y0: 0, y1: 3, pass: true }, ...corner], -1);
    const se = []; for (let i = 0; i < 4; i++) se.push(pane(5.75 + i * 1.6, 7.3 + i * 1.6, SHOP_SILL, SHOP_HEAD, glass)); se.push({ a: 12.6, b: 14.8, y0: 0, y1: DOOR, pass: true, out: true, glass: true });
    wall(k, 'u', 68.85, 0.15, 5.25, T.u1, 0, H, se, 1); wall(k, 'v', T.u1 - 0.15, 0.15, T.v1, 68.7, 0, H, [{ a: 61.6, b: 64.2, y0: 0, y1: 2.8, pass: true }], 0);
    // the kitchen of PLAZA in the porch beside it
    wall(k, 'v', -0.25, 0.15, 59.6, 63.8, 0, 3.4, [], -1); wall(k, 'u', 63.65, 0.15, -0.1, 5.25, 0, 3.4, [], 1); wall(k, 'u', 59.5, 0.1, -0.4, 5.25, 0, H, [door(2, 1.2)]);
    // the walls inside
    wall(k, 'u', A.land + 0.05, 0.07, T.u0, A.u0, 0, H); wall(k, 'v', A.u0 - 0.1, 0.1, T.v0 + 0.3, A.land, 0, H, [door(1.42)]); wall(k, 'u', A.land + 0.05, 0.05, A.u0, A.u1, 0, H, [gap(11.5, 13.3)]); wall(k, 'v', A.u1 + 0.1, 0.1, T.v0 + 0.3, V0, 0, H, [door(3.05)]);
    wall(k, 'v', COR[0], 0.07, A.land + 0.1, 10.6, 0, H, [door(5.6, 1.3)]); wall(k, 'u', 10.6, 0.1, 0.3, COR[1], 0, H, [gap(11.55, 13.25)]);
    wall(k, 'v', COR[1], 0.07, V0, 43.4, 0, H, [door(7), door(29.4), door(36), gap(40.95, 42.45)]); wall(k, 'u', V0, 0.07, A.u1, T.u1 - 0.3, 0, H); wall(k, 'u', 16.6, 0.07, COR[1], T.u1 - 0.3, 0, H); wall(k, 'u', 34.6, 0.07, COR[1], T.u1 - 0.3, 0, H); wall(k, 'u', T.mid, 0.07, COR[1], T.u1 - 0.3, 0, H);
    wall(k, 'u', 34.6, 0.1, 0.3, COR[1], 0, H, [door(7.6, 1.5), gap(11.55, 13.25)]); wall(k, 'v', COR[0], 0.07, 34.7, Bs.land - 0.1, 0, H, [door(38, 1.3)]); lifts(k, H);
    wall(k, 'u', 51.4, 0.1, 0.3, 5.25, 0, H, [door(2.2, 1.4)]); wall(k, 'u', 59.6, 0.1, 5.55, T.u1 - 0.3, 0, H, [gap(8.6, 11.4)]);
    for (let g = 0; g < 8; g++) if (g !== 0) block(5.05, 5.55, V0 + g * MOD - 0.25, V0 + g * MOD + 0.25, 0, H);
    // rooms
    room(k, A.u0, A.end, A.u1, A.land, 'cage', { from: A.foot }); room(k, COR[0] + 0.07, A.land + 0.1, A.u1, V0, 'cor'); room(k, COR[0] + 0.07, V0, COR[1] - 0.07, 10.5, 'cor');
    room(k, T.u0 + 0.3, T.v0 + 0.3, A.u0 - 0.2, A.land - 0.02, 'store'); thing(k, 'shelf', 8.4, 10.6, -3.15, -2.75, 2); thing(k, 'table', 6.2, 7.6, 0.9, 1.7, 0.75);
    room(k, 0.3, 0.2, 5.1, 2.7, 'salon', { n: 6 }); room(k, 0.3, 2.7, COR[0] - 0.07, 10.5, 'salon', { n: 6 }); for (let i = 0; i < 3; i++) thing(k, 'barber', 7 + i * 1.5, 7.7 + i * 1.5, 3.9, 4.6, 1.05, { face: 'v-' }); thing(k, 'counter', 3.6, 5.6, 4.6, 5.2, 1.05, { face: 'v+' }); thing(k, 'sofa', 3, 5, 9.6, 10.4, 0.8, { face: 'v-' }); thing(k, 'shelf', 8.2, 10.8, 10.08, 10.46, 1.9);
    room(k, 0.3, 10.7, COR[1] - 0.07, 34.5, 'lobby'); thing(k, 'counter', 11.1, 11.8, 17.6, 24.4, 1.1, { face: 'u-', desk: true });
    for (const v of [13, 30.4]) { thing(k, 'sofa', 2.2, 3.05, v, v + 2.2, 0.8, { face: 'u+' }); thing(k, 'sofa', 5.9, 6.75, v, v + 2.2, 0.8, { face: 'u-' }); thing(k, 'table', 4, 4.8, v + 0.6, v + 1.6, 0.45); } thing(k, 'plant', 0.8, 1.4, 17.2, 17.8, 1.7); thing(k, 'plant', 0.8, 1.4, 33.3, 33.9, 1.7); thing(k, 'stand', 8, 8.5, 11, 12.4, 1.5);
    room(k, COR[1] + 0.07, V0 + 0.07, T.u1 - 0.3, 16.53, 'store', { n: 1 }); thing(k, 'shelf', 18.65, 19.08, 5.4, 16, 2); thing(k, 'unit', 15.2, 16.2, 11.5, 15.5, 1.1);
    room(k, COR[1] + 0.07, 16.67, T.u1 - 0.3, 34.53, 'office'); thing(k, 'desk', 16, 16.8, 19, 20.8, 0.75); thing(k, 'desk', 16, 16.8, 23, 24.8, 0.75); thing(k, 'shelf', 18.65, 19.08, 18, 32, 2);
    room(k, COR[1] + 0.07, 34.67, T.u1 - 0.3, T.mid - 0.07, 'store', { n: 2 }); thing(k, 'shelf', 18.65, 19.08, 35, 40.2, 2); thing(k, 'counter', 15.6, 16.4, 36, 39.2, 0.9, { face: 'u-' });
    room(k, COR[0] + 0.07, 34.7, COR[1] - 0.07, Bs.land - 0.1, 'cor'); room(k, COR[1] + 0.07, T.mid + 0.07, T.u1 - 0.3, 43.3, 'lift');
    room(k, 0.3, 34.7, COR[0] - 0.07, Bs.land - 0.1, 'pub', { n: 5 }); room(k, 0.3, Bs.land - 0.1, Bs.u0 - 0.12, T.v1 - 0.3, 'pub', { n: 5 }); room(k, 0.3, T.v1 - 0.3, 5.1, 51.3, 'pub', { n: 5 }); thing(k, 'counter', 7.6, 8.3, 41.6, 47.4, 1.12, { face: 'u-', bar: true }); thing(k, 'shelf', 10.45, 10.85, 42.8, 47.6, 2);
    for (let i = 0; i < 4; i++) thing(k, 'table', 1.4, 2.3, 36 + i * (i > 1 ? 4 : 2.6), 36.9 + i * (i > 1 ? 4 : 2.6), 0.75, { chairs: true }); thing(k, 'table', 6.4, 7.3, 36.2, 37.1, 0.75, { chairs: true }); thing(k, 'sofa', 8.4, 10.6, 34.9, 35.7, 0.8, { face: 'v+' });
    room(k, 0.25, 51.5, 5.25, 59.4, 'plaza', { n: 8 }); room(k, 5.25, T.v1, T.u1 - 0.3, 59.5, 'plaza', { n: 8 }); for (const [u, v] of [[8.2, 50.6], [12, 50.6], [15.8, 50.6], [8.2, 57.4], [12.6, 57.4], [16.2, 57.4], [2.2, 52.6]]) thing(k, 'table', u, u + 1, v, v + 1, 0.75, { chairs: true }); thing(k, 'counter', 17.4, 18.1, 52.4, 56, 1.1, { face: 'u-', bar: true });
    room(k, -0.1, 59.6, 5.25, 63.5, 'kitchen'); thing(k, 'range', 0.05, 0.75, 60.1, 63.2, 0.9); thing(k, 'range', 1.7, 3.3, 61.5, 62.3, 0.9); thing(k, 'shelf', 4.75, 5.2, 60.6, 63.2, 1.9);
    room(k, 5.55, 59.7, T.u1 - 0.3, 68.7, 'cafe'); for (const [u, v] of [[6.6, 60.7], [6.6, 62.6], [9.4, 66.8], [16.8, 66.6]]) thing(k, 'table', u, u + 0.8, v, v + 0.8, 0.75, { chairs: true }); thing(k, 'counter', 13.4, 17, 60.3, 61, 1.1, { face: 'v+', bar: true }); thing(k, 'plant', 18.2, 18.8, 67.8, 68.4, 1.6);
  }

  // ---- before the house: the terrace with its rail, the steps
  const step = (u0, u1, v0, v1, d, y0) => { const along = d[0] ? u1 - u0 : v1 - v0, [cx, cz] = lmW(F, (u0 + u1) / 2, (v0 + v1) / 2); entries.push({ ring: ring(u0, u1, v0, v1), cx, cz, ux: U[0] * d[0] + V[0] * d[1], uz: U[1] * d[0] + V[1] * d[1], ha: along / 2, hb: (d[0] ? v1 - v0 : u1 - u0) / 2, y0, y1: 0, q: [u0, u1, v0, v1], d }); };
  step(-1.75, -0.1, -2.5, -0.1, [0, 1], -1.36); step(7.6, 10.7, -4.8, -3.5, [-1, 0], -1.34); step(-1.7, -0.4, 64.9, 67.6, [1, 0], -0.5); step(12, 15.4, 69, 70.4, [0, -1], -0.56);
  const wallAt = (ua, va, ub, vb, y0, y1, hb) => stop(ua, va, ub, vb, y0, y1, hb), rail = (u, v, u2, v2, o = {}) => { stop(u, v, u2, v2, -1.6, 1, 0.05); rails.push({ q: [u, v, u2, v2], y: 0, yard: true, ...o }); };
  rail(-3.35, -0.1, -3.35, 48); rail(-3.35, -0.1, -1.8, -0.1); wallAt(-1.8, -2.5, -1.8, -0.1, -1.6, 0.9, 0.05); wallAt(-0.05, -2.5, -0.05, -0.1, -1.6, 0.9, 0.05);
  rail(5.55, -4.75, 10.7, -4.75, { ramp: [7.6, 10.7] }); rail(5.55, -4.75, 5.55, -3.5); rail(-0.35, 63.9, -0.35, 64.9); rail(-0.35, 67.6, -0.35, 69); rail(-0.35, 68.95, 5.2, 68.95);

  /* ---- the ways of the bots through the ground floor: a line of 5 m either way through each point (tight: a step to the
     next cell must not cross a wall; server/bots.mjs) */
  const way = (u, v, du, dv, w = 2) => { const [x, z] = lmW(F, u, v); navs.push({ x, z, nx: U[0] * du + V[0] * dv, nz: U[1] * du + V[1] * dv, w, tight: true }); };
  for (let v = 3.5; v < 58; v += 7) way(-1.7, v, 0, 1); way(-1, -1.4, 0, 1, 1.5); way(-3.2, 55.9, 1, 0, 3); way(0.15, 7.7, 1, 0, 1.4); way(0.15, 25.7, 1, 0); way(0.15, 43.7, 1, 0, 1.4); way(0.15, 55.9, 1, 0, 2.6); way(9.4, 55.9, 1, 0, 3); way(10, 59.6, 0, 1, 2.6); way(5.4, 66.4, 1, 0, 1.4); way(-2.4, 66.4, 1, 0, 2.6); way(13.7, 68.85, 0, 1, 2.2); way(19.25, 62.9, 1, 0, 2.4);
  way(7, 25.7, 1, 0); for (const v of [9, 15, 28, 34.6, 40]) way(12.4, v, 0, 1); way(8.35, 34.6, 0, 1, 1.5); way(5.4, 40.6, 0, 1, 2);
  // a marksman goes up to a window of a room, another out onto the wave of the roof
  const climb = (pre, top, post, spot) => {
    const path = pre.concat([[12.4, 9, 0], [12.4, 2.05, 0]]); for (let k = 0; k < top; k++) { const y0 = LV[k], y1 = LV[k + 1], y = (y0 + y1) / 2; path.push([13.15, 1.9, y0], [13.15, A.foot, y0], [13.15, A.head, y], [13.15, -2.4, y], [11.6, -2.4, y], [11.6, A.head, y], [11.6, A.foot, y1], [11.6, 2, y1]); }
    const all = path.concat(post), [u, v, y, yaw] = spot, [x, z] = lmW(F, u, v), d = [U[0] * yaw[0] + V[0] * yaw[1], U[1] * yaw[0] + V[1] * yaw[1]];
    posts.push({ path: all.concat([[u, v, y]]).map(([a, b, h]) => [...lmW(F, a, b), h]), y, spot: { x, z, yaw: Math.atan2(-d[0], -d[1]) } });
  };
  const lobby = [[-1.3, 25.7, 0], [0, 25.7, 0], [9, 25.7, 0], [9.6, 16, 0], [12.4, 13.4, 0]];
  climb(lobby, 4, [[12.4, 3.5, LV[4]], [12.4, V0 + 1.02, LV[4]], [10.4, V0 + 1.02, LV[4]], [8.4, V0 + 1.05, LV[4]], [6.6, V0 + 2, LV[4]]], [6.15, V0 + 3, LV[4], [-1, 0]]);
  climb(lobby, 11, [[12.4, 2.6, LV[11]], [12.4, 4.9, LV[11]], [12.4, 6, wave(6)], [6.4, 14, wave(14)]], [5.6, 24, wave(24), [-1, 0]]);

  const outer = [[-3.4, -0.15], [-1.8, -0.15], [-1.8, -2.5], [-0.05, -2.5], [-0.05, -0.1], [5.1, -0.1], [5.1, -3.5], [5.5, -3.5], [5.5, -4.8], [10.7, -4.8], [10.7, -3.5], [19.4, -3.5], [19.4, 69], [15.4, 69], [15.4, 70.4], [12, 70.4], [12, 69], [-0.4, 69], [-0.4, 67.6], [-1.7, 67.6], [-1.7, 64.9], [-0.4, 64.9], [-0.4, 60], [-3.4, 60]].flatMap(([u, v]) => lmW(F, u, v));
  const roofs = [[T.u0, T.u1, T.v0, 5, () => NW_ROOF], [T.u0, 11.4, 41, T.v1, () => PLANT], [4.05, T.u1, 5, T.v1, wave], [5.25, T.u1, T.v1, 69, () => MALL], [-0.05, 5.25, 51.4, 59.6, () => PLAZA], [-0.4, 5.25, 59.6, 63.8, () => ANNEX], [-0.85, T.u0, -0.1, 51.4, () => PODIUM]];
  return {
    id: ID, key: 'latgola', house: true, hand: true, landmark: true, bare: true, tight: true, f: F, floor: FLOOR, yb: 0, lv: LV, floors: LV.length, fh: 2.85, slab: SLAB, h: PLANT, ceil: 60, outer, inner: outer, drop: [PORCH],
    doors: [], gaps: [], wins, parts, stops, furn, rails: [], bars: rails, flights, entries, pits: entries.map(e => e.ring), slabs, holes: LV.map(() => []), navs, posts, rooms, plan: walls,
    botWalls: () => stops.filter(s => s.y0 < 0.3 && s.y1 > 0.5).map(s => s.r),
    // the height of the roof over (x, z), absolute, or null: the terrace and the steps lie under the sky
    roof(x, z) { const [u, v] = lmL(F, x, z); for (const [u0, u1, v0, v1, y] of roofs) if (u >= u0 && u <= u1 && v >= v0 && v <= v1) return FLOOR + y(v); return null; }
  };
}
// the plan for the drawing: what stands in the town is the business of latgolaPlan
const latgola = () => PLAN ||= build();
// the plan of the hotel; null when the data no longer has it under its number
function latgolaPlan(records, dec) {
  const r = records[ID]?.[7] && dec(records[ID][7]), [x, z] = lmW(F, 10, 30); if (!r || !pip(x, z, r)) return null;
  return latgola();
}

export { A as STAIR_A, ANNEX, Bs as STAIR_B, COR, F as LAT_FRAME, FLOOR, FRAME, HEAD, LOW, LV, MALL, MOD, NW_ROOF, PIERS, PLANT, PLAZA, PODIUM, SHOP_DOORS, SHOP_HEAD, SHOP_SILL, SILL, SLAB, T as TOWER, TOP, V0, WAVE_T, latgola, latgolaPlan, wave };
