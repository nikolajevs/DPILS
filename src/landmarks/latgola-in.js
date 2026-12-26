import { cut, lateInside } from '../buildings/house-draw.js';
import { SURF as S, rectMinus, setRoom } from '../buildings/house-rooms.js';
import { windowPane } from '../buildings/house-windows.js';
import { houseBarriers, houseOpen } from '../buildings/houses.mjs';
import { wallSegment } from '../buildings/roofs.js';
import { floorAdd } from '../buildings/wh-floor.js';
import { box, lathe, polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { lmW } from './core.js';
import { lmBar } from './helpers.js';
import { litOf } from './latgola.js';
import { COR, FLOOR, FRAME, LAT_FRAME as F, LV, SLAB, STAIR_A, STAIR_B, TOP, TOWER, WAVE_T, wave } from './latgola-plan.mjs';

/* ---------- the inside of the hotel «Latgola» ----------
   What its plan (latgola-plan.mjs) says, drawn: the inner faces of the walls round every window and door, the floors and
   the ceilings, the two stairs, the doors, the lifts, the furniture. It goes into the cells of the insides
   (src/buildings/house-draw.js lateInside), so it stands only while the eye is near; behind the glass of the hotel one
   sees its rooms, not a picture. Every room is a region of the shader of the insides (house-rooms.js setRoom): what its
   walls and its floor are made of, its lamp, the wall its daylight comes from. The heights are absolute. */
const U = [F[2], F[3]], V = [-F[3], F[2]], Y = y => y + FLOOR, C = o => Object.fromEntries(Object.entries(o).map(([k, c]) => [k, hb(c)]));
const PAL = C({ ceil: '#ecebe6', white: '#eeece4', reveal: '#e4e2da', wood: '#8a5f3d', dark: '#4a3225', leaf: '#94683f', steel: '#a9afb1', black: '#24282b', brass: '#b08a4a', linen: '#f3f1ea', red: '#7b2f30', navy: '#33455f', green: '#4d6e58', sand: '#c8b490', china: '#f4f5f2', shade: '#f6eed8', stone: '#cfc8ba', mirror: '#b9c7cc', screen: '#16191c' });
const GOODS = ['#c8423a', '#e0b23a', '#3d7fb8', '#5aa05a', '#e8e2d0', '#8a5a9a', '#d7763a'].map(hb), BOTTLES = ['#3f5c34', '#7a4a22', '#d8c27a', '#9c2f2c', '#c9d6d2', '#24432f'].map(hb), LEAVES = ['#3f7a3f', '#56904a', '#2f6a3c'].map(hb);
/* What a kind of room is made of: [surface, colour] of the walls and the floor, the ceiling, the lamp. even: it is lit all
   over, not from its middle; full: its walls go on up to the next storey */
const LOOK = {
  bed: { wall: [[S.wash, '#dccfb4'], [S.wash, '#cdd6cb'], [S.wash, '#d9c9bd']], floor: [[S.parq, '#a8774c'], [S.parq, '#8f6442']], lamp: 'dome', profile: 2 },
  bath: { wall: [[S.tile, '#e6e9e4'], [S.tile, '#d9e2dd']], floor: [[S.ftile, '#aab1ac']], lamp: 'dome' },
  cor: { wall: [[S.wash, '#f2e6cb']], floor: [[S.plain, '#9a4a45']], lamp: 'spots', even: true }, lift: { wall: [[S.wash, '#f2e6cb']], floor: [[S.terr, '#c6baa4']], lamp: 'spots', even: true },
  cage: { wall: [[S.paint, '#8ea691']], floor: [[S.terr, '#aba698']], lamp: 'dome', even: true, full: true }, lounge: { wall: [[S.wash, '#dfe2d6']], floor: [[S.parq, '#9a6e48']], lamp: 'spots', profile: 2 },
  office: { wall: [[S.wash, '#dedfd8']], floor: [[S.lino, '#8d8f88']], ceil: S.grid, lamp: 'strip' }, store: { wall: [[S.paint, '#a9b1ac']], floor: [[S.lino, '#8f8a7c']], lamp: 'strip' },
  meet: { wall: [[S.wash, '#dcd6c4']], floor: [[S.plain, '#4c5b70']], ceil: S.grid, lamp: 'strip', even: true }, dine: { wall: [[S.wash, '#ecd9ae']], floor: [[S.parq, '#b58653']], lamp: 'pend', even: true, profile: 2 },
  club: { wall: [[S.wash, '#c9b592']], floor: [[S.parq, '#8a5c3b']], lamp: 'pend', even: true, full: true, profile: 1 }, sky: { wall: [[S.wash, '#e2e2da']], floor: [[S.parq, '#93694a']], lamp: 'pend', even: true, full: true, profile: 2 },
  plant: { wall: [[S.wash, '#b9bcb8']], floor: [[S.terr, '#96948c']], lamp: 'strip' }, lobby: { wall: [[S.wash, '#e9dfc6']], floor: [[S.ftile, '#cbbfa6']], ceil: S.grid, lamp: 'panel', even: true },
  salon: { wall: [[S.wash, '#f0e4e2']], floor: [[S.ftile, '#dad6ce']], lamp: 'panel', even: true }, pub: { wall: [[S.paper, '#8d5636']], floor: [[S.parq, '#7b5234']], lamp: 'pend', even: true, profile: 1 },
  plaza: { wall: [[S.wash, '#f1d48c']], floor: [[S.ftile, '#c08a62']], lamp: 'pend', even: true }, kitchen: { wall: [[S.tile, '#eceeea']], floor: [[S.ftile, '#a9a49a']], lamp: 'strip', even: true }, cafe: { wall: [[S.wash, '#ece4d2']], floor: [[S.parq, '#bb9062']], lamp: 'pend', even: true, profile: 2 }
};
LOOK.suite = LOOK.bed;
const hash = (a, b = 0) => { let h = Math.imul(a * 73856093 ^ b * 19349663 ^ 0x5bd1e995, 0x27d4eb2d); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
const byte = x => Math.max(0, Math.min(255, Math.round(x)));

/* The regions, by storey: what setRoom takes. win: the first window of each room, for its daylight and its lamp */
function regions(plan) {
  const by = LV.map(() => []);
  plan.rooms.forEach((r, i) => {
    if (r.out) return; const L = LOOK[r.kind], n = r.n ?? i, pick = (A, s) => { const [f, c] = A[Math.floor(hash(n, s) * A.length)]; return [f, hb(c)]; };
    const ch = r.kind === 'kitchen' ? 3.2 : r.ch; by[r.k].push(Object.assign(r, { i, ch, L, wall: pick(L.wall, 11), floor: pick(L.floor, 12), profile: L.profile || 0, seed: byte(hash(n, 13) * 255), win: null }));
  });
  for (const l of by) l.sort((p, q) => (q.pri || 0) - (p.pri || 0));
  // the room of (u, v) on the storey k: the one that holds it, else the nearest
  const at = (k, u, v) => { let best = null, bd = 1e9; for (const r of by[k]) { const q = r.kind === 'club' ? [TOWER.u0 + 0.3, r.q[1], r.q[2], r.q[3]] : r.q, d = Math.max(q[0] - u, 0, u - q[2]) + Math.max(q[1] - v, 0, v - q[3]); if (d < 0.005) return r; if (d < bd) { bd = d; best = r; } } return best; };
  for (const w of plan.plan) for (const o of w.ops) if (o.win && w.out) { const c = (o.a + o.b) / 2, s = w.at - w.out * (w.t + 0.3), r = w.ax === 'v' ? at(w.k, s, c) : at(w.k, c, s); o.room = r; if (!r.win) r.win = { w, o }; }
  for (const l of by) for (const r of l) {
    const q = r.q, u = (q[0] + q[2]) / 2, v = (q[1] + q[3]) / 2, [lx, lz] = lmW(F, u, v); let n = U, wd = 0, fl = 2, occ = 1;
    if (r.win) { const { w, o } = r.win, e = -w.out; n = w.ax === 'v' ? [U[0] * e, U[1] * e] : [V[0] * e, V[1] * e]; wd = Math.abs((w.ax === 'v' ? u : v) - w.at) - w.t; fl = 0; if (o.w.col != null) occ = litOf(o.w) > 0.55 ? 1 : 0; }
    const a = Math.round(((Math.atan2(n[1], n[0]) / (2 * Math.PI)) % 1 + 1) % 1 * 65536) % 65536;
    Object.assign(r, { lx, lz, ly: Y(r.y), occ: occ * 255, tone: byte(hash(r.n ?? r.i, 14) * 200), ah: a >> 8, al: a & 255, wd: byte(Math.max(0, wd) * 10), fl, lh: r.L.even ? 0 : Math.max(1, Math.min(15, Math.round((r.ch - 0.12 - 1.5) / 0.2))) });
  }
  for (const l of by) for (const r of l) if (r.over) Object.assign(r, { occ: r.over.occ, ah: r.over.ah, al: r.over.al });
  return { by, at };
}

function openLatgola(plan, b) {
  const fa = plan.floor; for (const w of plan.wins) w.deep = 0.1;
  b.wh = Object.assign(houseOpen(plan, fa, fa), { wins: plan.wins, gb: fa, ser: true }); b.top = plan.h;
  houseBarriers(plan, fa, wallSegment); floorAdd(plan.inner, fa, [], 0, fa, b.wh.ways);
  let rg = null;
  const [x, z] = lmW(F, 10, 25); lateInside(x, z, (B, panes) => draw(plan, B, panes, rg ||= regions(plan)), 0);
}

function* draw(plan, B, panes, rg) {
  const at = (u, v, y) => { const w = lmW(F, u, v); return [w[0], y, w[1]]; };
  const room = (r, s = S.plain) => setRoom(B, r, s);
  const flat = (q, y, c, down) => polyA(B, [at(q[0], q[1], y), at(q[2], q[1], y), at(q[2], q[3], y), at(q[0], q[3], y)], c, 0, down ? -1 : 1, 0);
  const bx = (u0, u1, v0, v1, y0, y1, c, top = true) => { const w = lmW(F, (u0 + u1) / 2, (v0 + v1) / 2); box(B, w[0], w[1], U[0], U[1], (u1 - u0) / 2, (v1 - v0) / 2, y0, y1, c, top); };
  const turned = (u0, u1, v0, v1, y0, y1, c) => { bx(u0, u1, v0, v1, y0, y1, c); flat([u0, v0, u1, v1], y0, sh(c, 0.72), true); };   // with its underside
  const pole = (u, v, y, prof, n, c) => { const w = lmW(F, u, v); lathe(B, w[0], w[1], y, prof, n, 0.3, c); };
  const bar = (a, b, w, c) => lmBar(B, at(...a), at(...b), w, c);

  // ---- the floors and the ceilings, room by room; under them, where the walls stand, the slab of the whole storey
  const holeA = [STAIR_A.u0, STAIR_A.end, STAIR_A.u1, STAIR_A.foot], holeB = [STAIR_B.u0, STAIR_B.foot, STAIR_B.u1, STAIR_B.end], voids = [5.4, FRAME[0] + 0.1, 8.6, FRAME[1] - 0.1];
  const T = [TOWER.u0 + 0.3, TOWER.v0 + 0.3, TOWER.u1 - 0.3, TOWER.v1 - 0.3], NW = [T[0], T[1], T[2], 5];
  for (let k = 0; k < LV.length; k++) {
    const y = Y(LV[k]), holes = !k ? [] : k <= TOP ? [holeA, holeB, ...(k === FRAME[3] ? [voids] : [])] : [holeA];
    room(rg.by[k].find(r => r.kind === 'cor'), S.plain);
    for (const q of k ? [k > TOP ? NW : T] : [[0.3, 0.2, 5.4, 51.4], [5.1, T[1], T[2], 68.7], [-0.1, 51.4, 5.4, 63.5]]) for (const p of rectMinus(q, holes)) flat(p, y - 0.012, PAL.stone, false);
    if (k) for (const p of rectMinus(k > TOP ? NW : T, holes)) flat(p, y - SLAB + 0.004, PAL.ceil, true);
    if (k) for (const h of holes) {   // the edges of the slab round the holes
      const e = h === voids ? null : h; if (!e) { turned(8.59, 8.62, h[1], h[3], y - SLAB, y + 0.01, PAL.white); continue; }
      const v = h === holeA ? h[3] : h[1], n = h === holeA ? -1 : 1; polyA(B, [at(h[0], v, y - SLAB), at(h[2], v, y - SLAB), at(h[2], v, y), at(h[0], v, y)], PAL.stone, V[0] * n, 0, V[1] * n);
    }
    yield;
  }
  setRoom(B, null); for (const q of [[-0.6, -0.05, 5.4, 51.4], [5.2, TOWER.v1 - 0.1, TOWER.u1, 69], [-0.4, 51.3, 5.4, 63.8]]) flat(q, Y(3.83), PAL.stone, true);   // the roofs of the ground floor keep the sun off its walls
  for (const l of rg.by) for (const r of l) {
    const q = r.q, y = Y(r.y), cage = r.kind === 'cage', S0 = cage && (q[1] < 0 ? STAIR_A : STAIR_B), top = cage && (S0 === STAIR_A ? r.k === 11 : r.k === TOP);
    const land = cage ? S0 === STAIR_A ? [q[0], S0.foot, q[2], S0.land] : [q[0], S0.land, q[2], S0.foot] : q, over = l.filter(o => (o.pri || 0) > (r.pri || 0)).map(o => o.q);
    room(r, r.floor[0]); for (const p of rectMinus(cage && r.k ? land : q, over)) flat(p, y, r.floor[1], false);
    if (r.kind === 'cor' && q[3] - q[1] > 12) { room(r); for (const u of [q[0] + 0.12, q[2] - 0.2]) flat([u, q[1], u + 0.08, q[3]], y + 0.004, PAL.sand, false); }
    room(r, r.L.ceil ?? S.wash);
    if (r.wave) for (let v = Math.max(5, q[1]); v < q[3] - 0.01;) { const v1 = Math.min(q[3], Math.floor(v + 1.001)), h = x => Y(wave(x) - WAVE_T + 0.01); polyA(B, [at(q[0], v, h(v)), at(q[2], v, h(v)), at(q[2], v1, h(v1)), at(q[0], v1, h(v1))], PAL.ceil, 0, -1, 0); v = v1; }
    else { const c = r.kind === 'club' ? r.k === FRAME[2] ? [8.6, q[1], q[2], q[3]] : [T[0], q[1], q[2], q[3]] : top ? q : cage ? land : q; for (const p of rectMinus(c, over)) flat(p, top && r.k === TOP ? Y(33.15) : y + r.ch, PAL.ceil, true); }
    yield;
  }

  // ---- the walls: both faces of each but the one towards the street (latgola.js), the reveals, the doors
  for (const w of plan.plan) {
    const v = w.ax === 'v', P = (s, d, y) => v ? at(w.at + d, s, y) : at(s, w.at + d, y), N = v ? U : V, D = v ? V : U, look = (s, e) => v ? rg.at(w.k, w.at + e * (w.t + 0.12), s) : rg.at(w.k, s, w.at + e * (w.t + 0.12));
    const L = w.b - w.a; if (L < 0.02) continue; const holes = w.ops.map(o => [o.a - w.a, o.b - w.a, Y(o.y0), Y(o.y1)]);
    if (w.out) { const d = w.out * (w.t - 0.1); setRoom(B, null); for (const [s0, s1, y0, y1] of cut(L, Y(w.y0) - 0.12, Y(w.y1) + (w.k === TOP - 1 ? -0.02 : 0.12), holes)) polyA(B, [P(w.a + s0, d, y0), P(w.a + s1, d, y0), P(w.a + s1, d, y1), P(w.a + s0, d, y1)], PAL.reveal, -N[0] * w.out, 0, -N[1] * w.out); }   // a leaf within the wall: the facade shows its outer side only and would let the sun through
    for (const e of [-1, 1]) {
      if (e === w.out) continue;
      const brk = rg.by[w.k].flatMap(r => { const q = r.q, d = w.at + e * (w.t + 0.12), on = v ? d > q[0] - 0.02 && d < q[2] + 0.02 : d > q[1] - 0.02 && d < q[3] + 0.02; return on ? (v ? [q[1], q[3]] : [q[0], q[2]]).map(s => s - w.a) : []; });
      for (const [s0, s1, y0, y1] of cut(L, Y(w.y0), Y(w.y1), holes, brk)) {
        const r = look(w.a + (s0 + s1) / 2, e), hi = r.L.full ? y1 : Math.min(y1, r.ly + r.ch); if (hi < y0 + 0.01) continue;
        room(r, r.wall[0]); polyA(B, [P(w.a + s0, e * w.t, y0), P(w.a + s1, e * w.t, y0), P(w.a + s1, e * w.t, hi), P(w.a + s0, e * w.t, hi)], r.wall[1], N[0] * e, 0, N[1] * e);
        if (y0 < Y(w.y0) + 0.01 && r.kind !== 'bath' && !(r.kind === 'club' && w.k === FRAME[3] && (v ? w.at : w.a + s0) < 8.5)) { room(r); const h = y0 + 0.09, d = e * (w.t + 0.015); polyA(B, [P(w.a + s0, d, y0), P(w.a + s1, d, y0), P(w.a + s1, d, h), P(w.a + s0, d, h)], r.kind === 'pub' || r.kind === 'club' ? PAL.dark : PAL.wood, N[0] * e, 0, N[1] * e); }
      }
    }
    for (const [s, e] of [[w.a, -1], [w.b, 1]]) { const r = look(s + e * 0.1, w.out ? -w.out : 1); room(r); if (!w.out) polyA(B, [P(s, -w.t, Y(w.y0)), P(s, w.t, Y(w.y0)), P(s, w.t, Math.min(Y(w.y1), r.ly + r.ch)), P(s, -w.t, Math.min(Y(w.y1), r.ly + r.ch))], r.wall[1], D[0] * e, 0, D[1] * e); }
    yield;
    for (const o of w.ops) {
      const r = o.room || look((o.a + o.b) / 2, w.out ? -w.out : 1), d0 = w.out ? w.out * (w.t - (o.win ? 0.1 : 0.14)) : -w.t, d1 = w.out ? -w.out * w.t : w.t, lo = Y(o.y0), hi = Y(o.y1), cage = r.kind === 'cage', c = o.leaf && !w.out ? PAL.wood : PAL.reveal; room(r);
      polyA(B, [P(o.a, d0, lo), P(o.a, d1, lo), P(o.a, d1, hi), P(o.a, d0, hi)], c, D[0], 0, D[1]); polyA(B, [P(o.b, d0, lo), P(o.b, d1, lo), P(o.b, d1, hi), P(o.b, d0, hi)], c, -D[0], 0, -D[1]);
      if (!(cage && o.y1 >= w.y1 - 0.01)) polyA(B, [P(o.a, d0, hi), P(o.b, d0, hi), P(o.b, d1, hi), P(o.a, d1, hi)], c, 0, -1, 0);
      if (!(cage && o.win && o.y0 <= w.y0 + 0.01)) polyA(B, [P(o.a, d0, lo), P(o.b, d0, lo), P(o.b, d1, lo), P(o.a, d1, lo)], o.win ? PAL.white : PAL.stone, 0, 1, 0);
      if (o.win) { windowPane(panes, plan, { ...o.w, y0: lo, y1: hi }, r); if (o.y0 > w.y0 + 0.5 && !w.lifts) { const e = -w.out; polyA(B, [P(o.a - 0.05, e * (w.t + 0.07), lo), P(o.b + 0.05, e * (w.t + 0.07), lo), P(o.b + 0.05, e * w.t, lo), P(o.a - 0.05, e * w.t, lo)], PAL.white, 0, 1, 0); polyA(B, [P(o.a - 0.05, e * (w.t + 0.07), lo - 0.04), P(o.b + 0.05, e * (w.t + 0.07), lo - 0.04), P(o.b + 0.05, e * (w.t + 0.07), lo), P(o.a - 0.05, e * (w.t + 0.07), lo)], PAL.white, N[0] * e, 0, N[1] * e); } }
      else door(w, o, r, { P, N, D, look, lo, hi });
    }
    if (w.lifts) for (const [a, b] of w.lifts) {   // the doors of a lift, its button, the number of the storey over it
      const u = (a + b) / 2, y = Y(w.y0), f = w.at - w.t; room(look(u, -1)); bx(a - 0.1, b + 0.1, f - 0.03, f + 0.02, y, y + 2.25, PAL.steel); for (const e of [-1, 1]) bx(Math.min(u + e * 0.01, u + e * 0.55), Math.max(u + e * 0.01, u + e * 0.55), f - 0.045, f - 0.02, y, y + 2.12, sh(PAL.steel, 1.12)); bx(b + 0.2, b + 0.3, f - 0.02, f + 0.01, y + 1, y + 1.22, PAL.black); room(look(u, -1), S.shade); bx(u - 0.12, u + 0.12, f - 0.05, f - 0.02, y + 2.14, y + 2.23, PAL.red);
    }
    yield;
  }
  /* a way through a wall: its casing, the leaf open into the room (not into the corridor), the glass doors of the street
     slid aside behind the panes beside them */
  function door(w, o, r, { P, N, D, look, lo, hi }) {
    for (const e of [-1, 1]) {
      if (e === w.out) continue; const q = look((o.a + o.b) / 2, e); room(q); const c = o.glass ? PAL.black : PAL.wood, d = e * (w.t + 0.02), f = 0.08;
      for (const [a, b, y0, y1] of [[o.a - f, o.a, lo, hi], [o.b, o.b + f, lo, hi], [o.a - f, o.b + f, hi, hi + f]]) polyA(B, [P(a, d, y0), P(b, d, y0), P(b, d, y1), P(a, d, y1)], c, N[0] * e, 0, N[1] * e);
    }
    if (o.glass) { const e = -w.out, h = (o.b - o.a) / 2; for (const m of [o.a - h / 2, o.b + h / 2]) { const p = P(m, e * (w.t + 0.05), 0); windowPane(panes, { ser: true }, { x1: p[0], z1: p[2], tx: -N[1] * w.out, tz: N[0] * w.out, nx: N[0] * w.out, nz: N[1] * w.out, s0: -h / 2, s1: h / 2, y0: lo + 0.02, y1: hi, panes: 1, deep: 0, tint: [40, 46, 48] }, r); } return; }
    if (!o.leaf) return;
    const pub = q => ['cor', 'cage', 'lobby', 'sky', 'lift'].includes(q.kind), m = (o.a + o.b) / 2, in1 = look(m, 1), e = w.out ? -w.out : in1.kind === 'bath' || pub(in1) && !pub(look(m, -1)) ? -1 : 1, q = look(m, e), [q0, q1] = w.ax === 'v' ? [q.q[1], q.q[3]] : [q.q[0], q.q[2]], s = o.a - q0 < q1 - o.b ? o.a : o.b, k = s === o.a ? 1 : -1, W = o.b - o.a - 0.06;
    const wood = r.kind === 'plant' || r.kind === 'store' || q.kind === 'store' || w.out ? hb('#7e8a86') : PAL.leaf, p = (d, a, h0, h1, ha, hd, c) => { const g = P(s + k * a, e * (w.t + d), 0); box(B, g[0], g[2], N[0], N[1], ha, hd, h0, h1, c); };
    room(q); p(W / 2, 0.02, lo + 0.01, hi - 0.02, W / 2, 0.02, wood); for (const [h0, h1] of [[0.18, 0.92], [1.08, 1.98]]) p(W / 2, 0.02, lo + h0, lo + h1, W / 2 - 0.13, 0.026, sh(wood, 0.9)); p(W - 0.08, 0.02, lo + 0.98, lo + 1.03, 0.05, 0.07, PAL.steel);
    if (r.n && !w.out && look(m, -e).kind === 'cor') { room(look(m, -e)); const g = P(s - k * 0.22, -e * (w.t + 0.012), 0); box(B, g[0], g[2], D[0], D[1], 0.08, 0.012, lo + 1.5, lo + 1.6, PAL.brass); }   // the plate with the number of the room
  }

  // ---- the stairs: the steps, their underside, the half landings, the rail between the flights
  for (const f of plan.flights) {
    if (!f.stair) continue; const r = rg.by[f.k].find(q => q.kind === 'cage' && (q.q[1] < 0) === (lmV(f.cx, f.cz) < 20)), n = Math.max(6, Math.round((f.y1 - f.y0) / 0.17)), d = 2 * f.ha / n, h = (f.y1 - f.y0) / n; room(r, S.terr);
    const P = (a, s, y) => [f.cx + f.ux * a - f.uz * s * f.hb, Y(y), f.cz + f.uz * a + f.ux * s * f.hb], c = [r.floor[1], sh(r.floor[1], 1.06)];
    for (let i = 0; i < n; i++) {
      const a = -f.ha + i * d, b = a + d, y = f.y0 + i * h, y1 = y + h; polyA(B, [P(a, -1, y1), P(b, -1, y1), P(b, 1, y1), P(a, 1, y1)], c[i & 1], 0, 1, 0); polyA(B, [P(a, -1, y), P(a, 1, y), P(a, 1, y1), P(a, -1, y1)], sh(c[0], 0.88), -f.ux, 0, -f.uz);
      for (const s of [-1, 1]) polyA(B, [P(a, s, y - 0.17), P(b, s, y1 - 0.17), P(b, s, y1), P(a, s, y1)], sh(c[0], 0.94), -f.uz * s, 0, f.ux * s);
    }
    polyA(B, [P(-f.ha, -1, f.y0 - 0.17), P(f.ha, -1, f.y1 - 0.17), P(f.ha, 1, f.y1 - 0.17), P(-f.ha, 1, f.y0 - 0.17)], PAL.white, 0, -1, 0);
    yield;
  }
  for (const [S0, top] of [[STAIR_A, 11], [STAIR_B, TOP]]) for (let k = 0; k < top; k++) {
    const r = rg.by[k].find(q => q.kind === 'cage' && (q.q[1] < 0) === (S0 === STAIR_A)), y0 = LV[k], y1 = LV[k + 1], y = Y((y0 + y1) / 2), m = (S0.u0 + S0.u1) / 2, [a, b] = [Math.min(S0.head, S0.end), Math.max(S0.head, S0.end)], n = S0 === STAIR_A ? 1 : -1;
    room(r, S.terr); flat([S0.u0, a - 0.1, S0.u1, b + 0.1], y, r.floor[1], false); room(r, S.wash); flat([S0.u0, a - 0.1, S0.u1, b + 0.1], y - 0.2, PAL.ceil, true); polyA(B, [at(S0.u0, S0.head, y - 0.2), at(S0.u1, S0.head, y - 0.2), at(S0.u1, S0.head, y), at(S0.u0, S0.head, y)], PAL.stone, V[0] * n, 0, V[1] * n);
    room(r); const f = S0.foot, h = S0.head;
    for (const [e, ya, yb] of [[0.03, Y(y0), y], [-0.03, Y(y1), y]]) { for (const g of [0.92, 0.55]) bar([m + e, f, ya + g], [m + e, h, yb + g], g > 0.9 ? 0.055 : 0.025, g > 0.9 ? PAL.wood : PAL.steel); for (let i = 0; i <= 3; i++) { const t = i / 3, yy = ya + (yb - ya) * t; bar([m + e, f + (h - f) * t, yy], [m + e, f + (h - f) * t, yy + 0.92], 0.03, PAL.steel); } }
    room(r, S.shade); pole(m, (a + b) / 2, y + 2, [[0, 0], [0.13, 0.02], [0.17, 0.1]], 8, PAL.shade);
    yield;
  }
  for (const { q, y, top, glass, yard } of plan.bars) {
    if (glass || yard) continue; const L = Math.hypot(q[2] - q[0], q[3] - q[1]), n = Math.max(1, Math.round(L / 1.1)), c = top ? PAL.wood : PAL.brass; room(rg.at(LV.findIndex(h => Math.abs(h - y) < 0.01), (q[0] + q[2]) / 2 + 0.3, (q[1] + q[3]) / 2));
    for (const h of [0.35, 0.65, 0.98]) bar([q[0], q[1], Y(y) + h], [q[2], q[3], Y(y) + h], h > 0.9 ? 0.06 : 0.03, h > 0.9 ? c : PAL.steel); for (let i = 0; i <= n; i++) { const u = q[0] + (q[2] - q[0]) * i / n, v = q[1] + (q[3] - q[1]) * i / n; bar([u, v, Y(y)], [u, v, Y(y) + 0.98], 0.035, PAL.steel); }
  }
  for (let g = 1; g < 8; g++) { const v = 4.6 + g * 6, r = rg.at(0, 4.9, v); room(r); bx(5.05, 5.55, v - 0.25, v + 0.25, Y(0), Y(3.9), r.kind === 'pub' ? PAL.dark : PAL.stone, false); }   // the columns under the front of the tower
  yield;

  // ---- the furniture
  for (const f of plan.furn) { const r = rg.at(f.k, (f.q[0] + f.q[1]) / 2, (f.q[2] + f.q[3]) / 2); room(r); thing(f, r); yield; }
  /* f.q in the frame of the hotel; put(d0, d1, s0, s1, y0, y1, c): d from its back to its face, s along it, both from a corner */
  function thing(f, r) {
    const [u0, u1, v0, v1] = f.q, y = Y(f.y0), W = u1 - u0, H = v1 - v0, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, id = Math.round(u0 * 31 + v0 * 57 + f.k * 911), rnd = i => hash(id, i);
    const side = f.side, face = f.face || { bed: f.flip ? 'v+' : 'v-', desk: f.flip ? 'v-' : 'v+', chair: f.flip ? 'v-' : 'v+', wardrobe: 'v-', basin: f.flip ? 'v+' : 'v-', stand: f.flip ? 'v+' : 'v-', wc: side < 0 ? 'u-' : 'u+' }[f.kind] || (W < H ? um > 12.4 ? 'u-' : um > 10 ? 'u-' : 'u+' : 'v+');
    const al = face[0] === 'u', neg = face[1] === '-', D = al ? W : H, L = al ? H : W;
    const put = (d0, d1, s0, s1, a, b, c, top) => { const p = al ? neg ? u1 - d1 : u0 + d0 : neg ? v1 - d1 : v0 + d0, q = p + d1 - d0; if (al) bx(p, q, v0 + s0, v0 + s1, y + a, y + b, c, top); else bx(u0 + s0, u0 + s1, p, q, y + a, y + b, c, top); };
    const spot = (d, s) => al ? [neg ? u1 - d : u0 + d, v0 + s] : [u0 + s, neg ? v1 - d : v0 + d];
    const chair = (u, v, du, dv, c = PAL.wood) => { bx(u - 0.21, u + 0.21, v - 0.21, v + 0.21, y + 0.42, y + 0.47, c); for (const a of [-0.18, 0.18]) for (const b of [-0.18, 0.18]) bx(u + a - 0.018, u + a + 0.018, v + b - 0.018, v + b + 0.018, y, y + 0.42, PAL.dark, false); const e = du ? [u + du * 0.2 - 0.02, u + du * 0.2 + 0.02, v - 0.2, v + 0.2] : [u - 0.2, u + 0.2, v + dv * 0.2 - 0.02, v + dv * 0.2 + 0.02]; bx(...e, y + 0.47, y + 0.92, c); };
    const lamp = (d, s, h) => { room(r, S.shade); const [u, v] = spot(d, s); pole(u, v, y + h + 0.16, [[0.11, 0], [0.075, 0.17]], 8, PAL.shade); room(r); pole(u, v, y + h, [[0.05, 0], [0.012, 0.03], [0.012, 0.18]], 6, PAL.brass); };
    if (f.kind === 'bed') {
      const c = [PAL.red, PAL.navy, PAL.green][Math.floor(hash(r.n ?? r.k, 3) * 3)]; put(0.05, D, 0.04, L - 0.04, 0.08, 0.3, PAL.dark); put(0.05, D, 0, L, 0.3, 0.5, PAL.linen); put(D * 0.62, D + 0.012, -0.012, L + 0.012, 0.27, 0.525, c); put(0.02, 0.07, -0.08, L + 0.08, 0, 1.05, PAL.wood);
      for (let i = 0, n = L > 1.2 ? 2 : 1; i < n; i++) put(0.12, 0.5, 0.08 + i * L / n, (i + 1) * L / n - 0.08, 0.5, 0.62, PAL.white); put(0.0, 0.02, L * 0.2, L * 0.8, 1.35, 1.95, PAL.brass); put(0.0, 0.03, L * 0.2 + 0.04, L * 0.8 - 0.04, 1.39, 1.91, [PAL.sand, PAL.green, PAL.navy][id % 3]);
    } else if (f.kind === 'stand') { put(0, D, 0, L, 0, f.ht, PAL.wood); put(D, D + 0.01, 0.04, L - 0.04, f.ht * 0.55, f.ht * 0.92, PAL.dark); if (f.ht < 0.7) lamp(D / 2, L / 2, f.ht); }
    else if (f.kind === 'desk') {
      put(0, D, 0, L, f.ht - 0.04, f.ht, PAL.wood); put(0.02, D - 0.04, 0.02, 0.06, 0, f.ht - 0.04, PAL.wood); put(0.02, D - 0.04, L - 0.5, L - 0.02, 0, f.ht - 0.04, sh(PAL.wood, 0.94));
      if (r.kind === 'bed') { put(0, 0.05, L * 0.15, L * 0.85, 1.05, 1.6, PAL.screen); put(D + 0.1, D + 0.5, 0.2, 0.62, 0.4, 0.46, PAL.navy); put(D + 0.46, D + 0.5, 0.2, 0.62, 0.46, 0.9, PAL.navy); lamp(D * 0.45, L - 0.25, f.ht); } else { put(D * 0.3, D * 0.36, L * 0.3, L * 0.62, f.ht + 0.1, f.ht + 0.44, PAL.screen); put(D * 0.55, D * 0.75, L * 0.28, L * 0.64, f.ht, f.ht + 0.02, PAL.black); put(D * 0.2, D * 0.7, L * 0.74, L * 0.94, f.ht, f.ht + 0.09, PAL.white); const [u, v] = spot(D + 0.45, L * 0.45); chair(u, v, al ? (neg ? -1 : 1) : 0, al ? 0 : neg ? -1 : 1, PAL.black); }
    } else if (f.kind === 'chair') { const c = [PAL.green, PAL.red, PAL.navy][id % 3]; put(0.05, D, 0.02, L - 0.02, 0.1, 0.42, c); put(0, 0.17, 0.02, L - 0.02, 0.1, 0.85, sh(c, 0.94)); for (const s of [0, L - 0.12]) put(0, D - 0.04, s, s + 0.12, 0.1, 0.6, sh(c, 0.9)); }
    else if (f.kind === 'sofa') { const c = r.kind === 'pub' ? PAL.dark : [PAL.green, PAL.red, PAL.navy, PAL.sand][id % 4], n = Math.max(1, Math.round(L / 0.8)); put(0.05, D, 0.02, L - 0.02, 0.08, 0.26, sh(c, 0.8)); for (let i = 0; i < n; i++) { put(0.2, D + 0.01, 0.14 + i * (L - 0.28) / n, 0.13 + (i + 1) * (L - 0.28) / n, 0.26, 0.44, c); put(0.08, 0.26, 0.14 + i * (L - 0.28) / n, 0.13 + (i + 1) * (L - 0.28) / n, 0.44, 0.84, sh(c, 1.05)); } put(0, 0.1, 0, L, 0.08, 0.8, sh(c, 0.86)); for (const s of [0, L - 0.14]) put(0, D, s, s + 0.14, 0.08, 0.62, sh(c, 0.92)); }
    else if (f.kind === 'wardrobe') { put(0, D, 0, L, 0, f.ht, PAL.wood); put(D, D + 0.012, 0.03, L / 2 - 0.01, 0.06, f.ht - 0.04, sh(PAL.wood, 1.1)); put(D, D + 0.012, L / 2 + 0.01, L - 0.03, 0.06, f.ht - 0.04, sh(PAL.wood, 1.1)); for (const s of [-0.05, 0.035]) put(D + 0.01, D + 0.03, L / 2 + s, L / 2 + s + 0.015, 0.95, 1.2, PAL.steel); }
    else if (f.kind === 'wc') { put(0, 0.18, 0, L, 0.36, 0.8, PAL.china); put(0.12, 0.42, 0.09, L - 0.09, 0, 0.36, sh(PAL.china, 0.95)); const [u, v] = spot(0.38, L / 2); pole(u, v, y + 0.2, [[0.12, 0], [0.19, 0.18], [0.2, 0.22], [0, 0.23]], 12, PAL.china); }
    else if (f.kind === 'basin') { put(0, D, 0, L, 0.42, 0.8, PAL.wood); put(0, D + 0.02, -0.02, L + 0.02, 0.8, 0.86, PAL.china); const [u, v] = spot(D * 0.55, L / 2); pole(u, v, y + 0.862, [[0.17, 0.001], [0.0, 0.002]], 12, sh(PAL.china, 0.82)); put(0.04, 0.16, L / 2 - 0.015, L / 2 + 0.015, 0.86, 1.02, PAL.steel); put(0, 0.02, 0.02, L - 0.02, 1.1, 1.85, PAL.mirror); }
    else if (f.kind === 'table') {
      const c = r.kind === 'dine' || r.kind === 'sky' || r.kind === 'plaza' ? PAL.linen : PAL.wood; put(0, D, 0, L, f.ht - 0.04, f.ht, c); if (c === PAL.linen) put(0.02, D - 0.02, 0.02, L - 0.02, f.ht - 0.22, f.ht - 0.04, sh(c, 0.95), false); bx(um - 0.05, um + 0.05, vm - 0.05, vm + 0.05, y, y + f.ht - 0.04, PAL.dark, false); bx(um - 0.25, um + 0.25, vm - 0.25, vm + 0.25, y, y + 0.03, PAL.dark);
      if (f.chairs) { const a = c === PAL.linen ? PAL.red : PAL.dark; chair(um, v0 - 0.22, 0, -1, a); chair(um, v1 + 0.22, 0, 1, a); if (id % 3) { chair(u0 - 0.22, vm, -1, 0, a); chair(u1 + 0.22, vm, 1, 0, a); } pole(um + 0.1, vm + 0.05, y + f.ht, [[0.035, 0], [0.03, 0.11], [0, 0.112]], 7, GOODS[id % 7]); for (const e of [-0.24, 0.24]) pole(um, vm + e, y + f.ht, [[0.11, 0.004], [0, 0.005]], 10, PAL.china); }
    } else if (f.kind === 'plant') { const h = f.ht; pole(um, vm, y, [[0.17, 0], [0.24, 0.42], [0.2, 0.42], [0, 0.4]], 10, PAL.stone); for (let i = 0; i < 11; i++) { const a = i * 2.4, e = 0.22 + rnd(i) * 0.24, t = 0.4 + (h - 0.4) * (0.55 + 0.45 * rnd(i + 20)), c = LEAVES[i % 3], du = Math.cos(a), dv = Math.sin(a), A = at(um, vm, y + 0.38), M1 = at(um + du * e * 0.5 - dv * 0.07, vm + dv * e * 0.5 + du * 0.07, y + 0.38 + (t - 0.38) * 0.75), M2 = at(um + du * e * 0.5 + dv * 0.07, vm + dv * e * 0.5 - du * 0.07, y + 0.38 + (t - 0.38) * 0.75), E = at(um + du * e, vm + dv * e, y + t); for (const s of [1, -1]) polyA(B, [A, M1, E, M2], c, du * s, 0.5 * s, dv * s); } }
    else if (f.kind === 'shelf') {
      const bottles = f.k === TOP || r.kind === 'pub', n = Math.max(2, Math.round(f.ht / 0.42)), m = Math.max(1, Math.round(L / 1.2)); for (let i = 0; i <= m; i++) put(0, D, Math.min(L - 0.03, i * L / m), Math.min(L, i * L / m + 0.03), 0, f.ht, bottles ? PAL.dark : PAL.steel); put(0, 0.02, 0, L, 0, f.ht, bottles ? PAL.dark : sh(PAL.steel, 0.9));
      for (let j = 0; j < n; j++) { const h = 0.08 + j * (f.ht - 0.1) / n; put(0, D, 0, L, h - 0.03, h, bottles ? PAL.wood : PAL.steel); for (let i = 0; i < m * (bottles ? 5 : 2); i++) { const g = rnd(j * 40 + i); if (g < 0.2) continue; const w = L / (m * (bottles ? 5 : 2)), s = (i + 0.5) * w; if (bottles) { const [u, v] = spot(D * 0.6, s); pole(u, v, y + h, [[0.036, 0], [0.036, 0.17], [0.013, 0.22], [0.013, 0.28], [0, 0.28]], 6, BOTTLES[Math.floor(g * 37) % 6]); } else put(0.05, D - 0.05, s - w * 0.4, s + w * 0.35, h, h + 0.12 + g * 0.18, r.kind === 'store' || r.kind === 'office' ? [PAL.sand, PAL.stone, PAL.white, PAL.navy][Math.floor(g * 37) % 4] : GOODS[Math.floor(g * 37) % 7]); } }
    } else if (f.kind === 'counter') {
      const c = r.kind === 'lobby' || r.kind === 'pub' || r.kind === 'plaza' || r.kind === 'club' ? PAL.dark : PAL.wood, n = Math.round(L / 0.3); put(0.06, D - 0.05, 0.02, L - 0.02, 0, f.ht - 0.05, c); put(0, D, 0, L, f.ht - 0.05, f.ht, f.desk ? PAL.stone : sh(PAL.wood, 1.1)); for (let i = 0; i < n; i++) put(D - 0.05, D - 0.025, i * L / n + 0.03, (i + 1) * L / n - 0.03, 0.1, f.ht - 0.1, sh(c, 1.18));
      if (f.bar) { for (let i = 0, k = Math.floor(L / 0.9); i < k; i++) { const [u, v] = spot(D + 0.35, (i + 0.5) * L / k); pole(u, v, y, [[0.19, 0], [0.19, 0.02], [0.025, 0.04], [0.025, 0.7], [0.17, 0.71], [0.17, 0.77], [0, 0.78]], 10, i % 2 ? PAL.red : sh(PAL.red, 0.9)); } const [u, v] = spot(D * 0.4, L * 0.35); for (const e of [-0.15, 0, 0.15]) pole(al ? u : u + e, al ? v + e : v, y + f.ht, [[0.03, 0], [0.03, 0.3], [0.045, 0.32], [0.02, 0.42], [0, 0.42]], 7, PAL.brass); }
      if (f.desk) { for (const s of [0.2, 0.62]) { put(D * 0.25, D * 0.3, L * s, L * s + 0.5, f.ht, f.ht + 0.36, PAL.screen); } put(D * 0.6, D * 0.85, L * 0.48, L * 0.53, f.ht, f.ht + 0.12, PAL.white); room(r, S.shade); put(D - 0.02, D - 0.015, 0.1, L - 0.1, 0.05, 0.08, PAL.shade); room(r); for (let i = 0; i < 24; i++) bx(COR[1] - 0.12, COR[1] - 0.075, v0 - 0.6 + i * 0.34, v0 - 0.6 + i * 0.34 + 0.2, y + 0.1, y + 3, i % 2 ? PAL.wood : sh(PAL.wood, 0.9)); for (let i = 0; i < 3; i++) { bx(COR[1] - 0.16, COR[1] - 0.12, vm - 1.9 + i * 1.6, vm - 1.4 + i * 1.6, y + 2, y + 2.5, PAL.white); bx(COR[1] - 0.17, COR[1] - 0.16, vm - 1.66 + i * 1.6, vm - 1.64 + i * 1.6, y + 2.24, y + 2.44, PAL.black); bx(COR[1] - 0.17, COR[1] - 0.16, vm - 1.66 + i * 1.6, vm - 1.5 + i * 1.6, y + 2.24, y + 2.26, PAL.black); } }
      if (!f.bar && !f.desk) for (let i = 0; i < 4; i++) put(D * 0.2, D * 0.6, L * (0.1 + i * 0.22), L * (0.1 + i * 0.22) + 0.3, f.ht, f.ht + 0.06 + rnd(i) * 0.2, i % 2 ? PAL.china : GOODS[Math.floor(rnd(i + 5) * 7)]);
    } else if (f.kind === 'bench') { const n = Math.round(L / 0.55); for (let i = 0; i < n; i++) { put(0, D, i * L / n + 0.03, (i + 1) * L / n - 0.03, f.ht - 0.07, f.ht, PAL.navy); put(0, 0.05, i * L / n + 0.03, (i + 1) * L / n - 0.03, f.ht + 0.05, 0.92, PAL.navy); for (const d of [0.04, D - 0.07]) put(d, d + 0.03, i * L / n + 0.06, i * L / n + 0.09, 0, f.ht - 0.07, PAL.steel, false); } }
    else if (f.kind === 'barber') { put(0.12, D, 0.06, L - 0.06, 0.4, 0.55, PAL.black); put(0.04, 0.16, 0.08, L - 0.08, 0.5, 1.12, PAL.black); for (const s of [0, L - 0.08]) put(0.12, D - 0.1, s, s + 0.08, 0.6, 0.68, PAL.steel); pole(um, vm, y, [[0.26, 0], [0.26, 0.03], [0.06, 0.05], [0.06, 0.4]], 12, PAL.steel); bx(u0 - 0.1, u1 + 0.1, 2.83, 2.85, y + 0.9, y + 2.1, PAL.mirror); bx(u0 - 0.2, u1 + 0.2, 2.83, 3.12, y + 0.78, y + 0.82, PAL.white); }
    else if (f.kind === 'range') { put(0, D, 0, L, 0.08, f.ht, PAL.steel); put(0, D, 0, L, f.ht, f.ht + 0.02, sh(PAL.steel, 1.15)); for (let i = 0, n = Math.max(2, Math.round(L / 0.7)); i < n; i++) { const [u, v] = spot(D * 0.5, (i + 0.5) * L / n); pole(u, v, y + f.ht + 0.02, i % 3 ? [[0.13, 0], [0.13, 0.02], [0, 0.021]] : [[0.13, 0], [0.13, 0.18], [0.12, 0.18], [0, 0.1]], 10, i % 3 ? PAL.black : sh(PAL.steel, 0.9)); } turned(u0 - 0.05, u1 + 0.05, v0, v1, y + 1.95, y + 2.35, sh(PAL.steel, 1.05)); }
    else if (f.kind === 'unit') { put(0, D, 0, L, 0.1, f.ht, hb('#9aa5a3')); for (let i = 0; i < 6; i++) put(D, D + 0.02, 0.15, L * 0.6, 0.4 + i * 0.14, 0.48 + i * 0.14, PAL.black); put(D, D + 0.03, L * 0.72, L * 0.92, 0.7, 1.2, PAL.navy); pole(um, vm, y + f.ht, [[0.14, 0], [0.14, 0.5], [0, 0.5]], 10, PAL.steel); }
  }

  // ---- the lamps under the ceilings; the curtains of the rooms
  for (const l of rg.by) for (const r of l) {
    const q = r.q, W = q[2] - q[0], H = q[3] - q[1], y = r.ly + r.ch, um = (q[0] + q[2]) / 2, vm = (q[1] + q[3]) / 2, nu = s => Math.max(1, Math.round(W / s)), nv = s => Math.max(1, Math.round(H / s)), L = r.L.lamp;
    const grid = (su, sv, fn) => { for (let i = 0, n = nu(su); i < n; i++) for (let j = 0, m = nv(sv); j < m; j++) fn(q[0] + (i + 0.5) * W / n, q[1] + (j + 0.5) * H / m); };
    room(r, S.shade);
    if (r.kind === 'cage') continue;
    if (L === 'dome') pole(um, vm, y - 0.1, [[0, 0], [0.13, 0.015], [0.19, 0.1]], 10, PAL.shade);
    else if (L === 'spots') grid(2.2, 3, (u, v) => turned(u - 0.09, u + 0.09, v - 0.09, v + 0.09, y - 0.015, y, PAL.shade));
    else if (L === 'panel') grid(3, 3.2, (u, v) => turned(u - 0.29, u + 0.29, v - 0.29, v + 0.29, y - 0.02, y, PAL.shade));
    else if (L === 'strip') grid(3, 3.4, (u, v) => turned(u - 0.07, u + 0.07, v - 0.6, v + 0.6, y - 0.07, y, PAL.shade));
    else if (r.kind !== 'club' || r.k === FRAME[3]) grid(r.wave ? 4.4 : 3.4, r.wave ? 4.6 : 3.4, (u, v) => { const t = r.wave ? Y(wave(v) - WAVE_T) : y, h = r.ly + (r.wave ? 2.7 : r.kind === 'club' ? 2.05 : 2.35); if (t < h + 0.2 || v < 5.2 && r.wave) return; room(r, S.shade); pole(u, v, h, [[0, 0], [0.2, 0.02], [0.23, 0.09], [0.06, 0.24]], 10, r.kind === 'pub' ? hb('#d9a45a') : PAL.shade); room(r); bar([u, v, h + 0.22], [u, v, t], 0.012, PAL.black); });
    if (r.kind === 'cor' && r.k && H > 12) for (let v = q[1] + 2.6, i = 0; v < q[3] - 1; v += 3, i++) for (const [u, e] of [[q[0], 1], [q[2], -1]]) {   // lamps on the walls of a corridor, pictures between them, where no door is
      if (plan.plan.some(w => w.k === r.k && w.ax === 'v' && Math.abs(w.at - u) < 0.2 && w.ops.some(o => o.a < v + 0.6 && o.b > v - 0.6))) continue;
      const [a, b] = e > 0 ? [u, u + 0.1] : [u - 0.1, u]; if ((i + (e > 0)) % 2) { room(r, S.shade); turned(a, b, v - 0.09, v + 0.09, r.ly + 1.62, r.ly + 1.9, PAL.shade); room(r); turned(Math.min(u, u + e * 0.03), Math.max(u, u + e * 0.03), v - 0.05, v + 0.05, r.ly + 1.52, r.ly + 1.62, PAL.brass); }
      else { room(r); const c = [PAL.green, PAL.navy, PAL.sand][(i + r.k) % 3]; for (const [d, h, k] of [[0.025, 0, PAL.dark], [0.032, 0.05, PAL.linen], [0.036, 0.13, c]]) turned(Math.min(u, u + e * d), Math.max(u, u + e * d), v - 0.4 + h, v + 0.4 - h, r.ly + 1.25 + h, r.ly + 1.85 - h, k); }
    }
    if (r.kind === 'bed' && r.win) {
      const w = r.win.w.at - r.win.w.out * (r.win.w.t + 0.1), c = [hb('#3d4d73'), hb('#475a84'), hb('#8d9ab0')][Math.floor(hash(r.n, 21) * 3)]; room(r);
      const w0 = 0.7 + hash(r.n, 22) * 1.1, w1 = 0.7 + hash(r.n, 23) * 1.1;   // never quite shut: one sees who is inside
      for (const [a, b] of [[q[1] + 0.08, q[1] + 0.08 + w0], [q[3] - 0.08 - w1, q[3] - 0.08]]) for (let i = 0, n = Math.round((b - a) / 0.11); i < n; i++) { const v0 = a + (b - a) * i / n, v1 = a + (b - a) * (i + 1) / n, d = i % 2 ? 0.035 : -0.035; for (const e of [-1, 1]) polyA(B, [at(w + d, v0, r.ly + 0.04), at(w - d, v1, r.ly + 0.04), at(w - d, v1, y - 0.06), at(w + d, v0, y - 0.06)], i % 2 ? c : sh(c, 0.92), U[0] * e, 0, U[1] * e); }
      turned(w - 0.05, w + 0.05, q[1] + 0.05, q[3] - 0.05, y - 0.06, y - 0.03, PAL.wood);
    }
    yield;
  }
}
const lmV = (x, z) => -(x - F[0]) * F[3] + (z - F[1]) * F[2];

export { openLatgola };
