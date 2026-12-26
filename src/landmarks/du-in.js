import { cut, lateInside } from '../buildings/house-draw.js';
import { SURF as S, setRoom } from '../buildings/house-rooms.js';
import { windowPane } from '../buildings/house-windows.js';
import { houseBarriers, houseOpen } from '../buildings/houses.mjs';
import { wallSegment } from '../buildings/roofs.js';
import { bboxOf, edgeDist, pip } from '../buildings/warehouses.mjs';
import { flatPlain } from '../buildings/walls.js';
import { floorAdd } from '../buildings/wh-floor.js';
import { box, lathe, polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { thingOf } from './du-things.js';
import { lmBar } from './helpers.js';

/* ---------- the insides of the two buildings of the university ----------
   What their plans say (du-main-plan.mjs, du-parades-plan.mjs, written with plan-kit.mjs), drawn: the faces of the walls
   towards the rooms round every window and door, floors, ceilings, lamps, stairs, doors, furniture (du-things.js). It goes
   into the cells of the insides (src/buildings/house-draw.js lateInside), a part of the building into each, so it stands
   only while the eye is near; behind the glass one sees the rooms, not a picture. Every room is a region of the shader of
   the insides (house-rooms.js setRoom). The heights handed to it are absolute, as the building stands level. */
const C = o => Object.fromEntries(Object.entries(o).map(([k, c]) => [k, hb(c)]));
const PAL = C({ ceil: '#eeeeea', reveal: '#e6e5df', white: '#efefea', stone: '#c9c5bb', oak: '#8a5a35', dark: '#4b3021', steel: '#a4a9ab', green: '#3f7d62', teal: '#2f6f74', rust: '#8c4431', black: '#24282b', blue: '#3b5f86', shade: '#f7f1e2', brick: '#a5583f', orange: '#d98a3a', plate: '#2f5876' });
const BRICK = 3;   // the finish that lays the plain surface in bricks (render/materials.js insideSurf)
/* What a kind of room is made of: [surface, colour] of the walls and of the floor, the lamps; ceil: a grid of panels,
   even: lit all over, not from its middle; brick: its walls are of brick; dado: a band of colour along the walls */
const LOOKS = {
  p1: {
    lobby: { wall: [[S.plain, '#a5583f']], brick: true, floor: [[S.terr, '#b9b4a8']], lamp: 'panel', even: true }, foyer: { wall: [[S.wash, '#e9e6dc']], floor: [[S.terr, '#b9b4a8']], lamp: 'panel', even: true }, cor: { wall: [[S.wash, '#ecebe3']], floor: [[S.lino, '#a9a393']], lamp: 'strip', even: true, ceil: true, dado: '#c9d6cf' },
    cage: { wall: [[S.wash, '#e8e8e0']], floor: [[S.terr, '#a9a598']], lamp: 'dome', even: true }, class: { wall: [[S.wash, '#ece7d6'], [S.wash, '#dfe6e0'], [S.wash, '#e9dfcf']], floor: [[S.lino, '#a58f6d'], [S.lino, '#9a9c93']], lamp: 'strip' }, office: { wall: [[S.wash, '#e8e3d4'], [S.wash, '#dbe2e4']], floor: [[S.lino, '#9d8a6c']], lamp: 'strip' },
    pc: { wall: [[S.wash, '#dde5ea']], floor: [[S.lino, '#8b949a']], lamp: 'strip', ceil: true }, lab: { wall: [[S.wash, '#e6ebe6']], floor: [[S.lino, '#a0a59c']], lamp: 'strip' }, wc: { wall: [[S.tile, '#e5eaea'], [S.tile, '#dfe7e0']], floor: [[S.ftile, '#a7adac']], lamp: 'dome' }, store: { wall: [[S.wash, '#d9d8d0']], floor: [[S.lino, '#96938a']], lamp: 'strip' },
    cloak: { wall: [[S.wash, '#e6e0d2']], floor: [[S.lino, '#8f8c82']], lamp: 'strip' }, shop: { wall: [[S.wash, '#f0e2c6']], floor: [[S.ftile, '#c2bbab']], lamp: 'panel' }, gate: { wall: [[S.wash, '#ecebe3']], floor: [[S.lino, '#a9a393']], lamp: 'panel' }, pass: { wall: [[S.wash, '#ecebe3']], floor: [[S.lino, '#a9a393']], lamp: 'strip' },
    lib: { wall: [[S.wash, '#efece2']], floor: [[S.parq, '#b78f62']], lamp: 'panel', even: true, profile: 2 }, hall: { wall: [[S.wash, '#e9e2d2']], floor: [[S.parq, '#a37a50']], lamp: 'panel', even: true }, aula: { wall: [[S.wash, '#d9c7a4']], floor: [[S.parq, '#8f6440']], lamp: 'panel', even: true, profile: 1 }, stage: { wall: [[S.wash, '#8b8076']], floor: [[S.parq, '#7a5637']], lamp: 'strip', even: true },
    cafe: { wall: [[S.wash, '#f3dfb4']], floor: [[S.ftile, '#c49a72']], lamp: 'pend', even: true }, kitchen: { wall: [[S.tile, '#eceeea']], floor: [[S.ftile, '#a9a49a']], lamp: 'strip', even: true }, ent: { wall: [[S.wash, '#e6e4da']], floor: [[S.ftile, '#a9a598']], lamp: 'panel', even: true }, change: { wall: [[S.paint, '#7fa3b4']], floor: [[S.ftile, '#9fa6a6']], lamp: 'strip' },
    gym: { wall: [[S.wash, '#e4dcc4']], floor: [[S.parq, '#c08c55']], lamp: 'panel', even: true, profile: 2 }, obs: { wall: [[S.wash, '#d6dce4']], floor: [[S.lino, '#6d7682']], lamp: 'panel', even: true }
  },
  du: {
    cor: { wall: [[S.wash, '#ecebe6']], floor: [[S.terr, '#a5a49f']], lamp: 'strip', even: true, band: true }, grand: { wall: [[S.wash, '#ece9e0']], floor: [[S.terr, '#a5a49f']], lamp: 'panel', even: true, band: true }, vest: { wall: [[S.wash, '#e9e4d6']], floor: [[S.terr, '#b3aea4']], lamp: 'pend', even: true }, cage: { wall: [[S.wash, '#e9e6dc']], floor: [[S.terr, '#a5a49f']], lamp: 'dome', even: true },
    class: { wall: [[S.wash, '#efe6cf'], [S.wash, '#dfe5de'], [S.wash, '#e9ddcd']], floor: [[S.parq, '#a9794d'], [S.parq, '#96683f']], lamp: 'pend' }, office: { wall: [[S.wash, '#e9e2cf'], [S.wash, '#d9dfe0']], floor: [[S.parq, '#9c6f45'], [S.lino, '#93846c']], lamp: 'dome' }, pc: { wall: [[S.wash, '#dde5ea']], floor: [[S.lino, '#8b949a']], lamp: 'strip' }, lab: { wall: [[S.wash, '#e6ebe6']], floor: [[S.lino, '#a0a59c']], lamp: 'strip' },
    wc: { wall: [[S.tile, '#71697a']], floor: [[S.ftile, '#6b6468']], lamp: 'dome' }, store: { wall: [[S.wash, '#d9d8d0']], floor: [[S.lino, '#96938a']], lamp: 'dome' }, cloak: { wall: [[S.wash, '#e6e0d2']], floor: [[S.terr, '#a5a49f']], lamp: 'strip' }, shop: { wall: [[S.wash, '#f0e2c6']], floor: [[S.ftile, '#c2bbab']], lamp: 'pend' }, gate: { wall: [[S.wash, '#e4dccb']], floor: [[S.parq, '#a9794d']], lamp: 'pend', even: true },
    lib: { wall: [[S.wash, '#efe8d6']], floor: [[S.parq, '#a9794d']], lamp: 'pend', even: true }, great: { wall: [[S.wash, '#efe2c4']], floor: [[S.parq, '#9c6b40']], lamp: 'pend', even: true, profile: 1 }
  }
};
const hash = (a, b = 0) => { let h = Math.imul(a * 73856093 ^ b * 19349663 ^ 0x5bd1e995, 0x27d4eb2d); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
const byte = x => Math.max(0, Math.min(255, Math.round(x)));

/* The rooms of a plan as regions, by storey, and at(k, x, z): the one that holds the point, else the nearest within reach.
   Made once a plan: the facade asks which windows are lit (roomOf) */
const MADE = new Map();
function regions(plan) {
  if (MADE.has(plan)) return MADE.get(plan);
  const looks = LOOKS[plan.key], by = plan.lv.map(() => []);
  plan.rooms.forEach((r, i) => {
    const L = looks[r.kind] || looks.cor, n = r.n ?? i, pick = (A, s) => { const [f, c] = A[Math.floor(hash(n, s) * A.length)]; return [f, hb(c)]; };
    by[r.k].push(Object.assign(r, { i, L, bb: bboxOf(r.ring), wall: pick(L.wall, 11), floor: pick(L.floor, 12), profile: L.profile || 0, seed: byte(hash(n, 13) * 255), win: null, top: r.y + (r.full ? plan.lv[r.k + 1] - r.y : r.ch) }));
  });
  const at = (k, x, z, reach = 0.4, y = null) => {
    let best = null, bd = reach;
    for (const r of by[k] || []) {
      const b = r.bb; if (x < b[0] - bd || x > b[2] + bd || z < b[1] - bd || z > b[3] + bd || y != null && (y > r.top + 0.01 || y < r.y - 0.4)) continue;
      if (pip(x, z, r.ring)) return r; const d = edgeDist(r.ring, x, z); if (d < bd) { bd = d; best = r; }
    }
    return best;
  };
  const storey = y => { let k = 0; while (k + 1 < plan.lv.length && y >= plan.lv[k + 1] - 0.3) k++; return k; };
  for (const w of plan.plan) if (w.ext) for (const o of w.ops) if (o.win) {
    const s = (o.a + o.b) / 2, d = -2 * w.t - 0.25, x = w.A[0] + w.ux * s + w.nx * d, z = w.A[1] + w.uz * s + w.nz * d, k = storey(o.y0);
    o.room = at(k, x, z, 0.6, o.y0 + 0.2) || at(Math.max(0, k - 1), x, z, 0.6); if (o.room && !o.room.win) o.room.win = { w, o };
  }
  for (const l of by) for (const r of l) {
    // fl 1 with wd 0: light everywhere alike (the lamps of the halls and corridors burn by day too), 2: a room without a window
    const n = r.pts.length; let x = 0, z = 0, A = 0;   // the middle of its area
    for (let i = 0, j = n - 1; i < n; j = i++) { const a = r.ring, q = a[2 * j] * a[2 * i + 1] - a[2 * i] * a[2 * j + 1]; A += q; x += (a[2 * j] + a[2 * i]) * q; z += (a[2 * j + 1] + a[2 * i + 1]) * q; }
    x /= 3 * A; z /= 3 * A; r.area = Math.abs(A) / 2;
    let e = 0, L0 = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, L = Math.hypot(r.ring[2 * j] - r.ring[2 * i], r.ring[2 * j + 1] - r.ring[2 * i + 1]); if (L > L0) { L0 = L; e = Math.atan2(r.ring[2 * j + 1] - r.ring[2 * i + 1], r.ring[2 * j] - r.ring[2 * i]); } }
    let ang = e, wd = 0, fl = r.L.even ? 1 : 2; if (r.win) { const { w } = r.win; ang = Math.atan2(-w.nz, -w.nx); fl = r.L.even && r.area > 150 ? 1 : 0; wd = fl ? 0 : Math.abs((x - w.A[0]) * w.nx + (z - w.A[1]) * w.nz); }
    const a = ((Math.round(ang / (2 * Math.PI) * 65536) % 65536) + 65536) % 65536, even = r.L.even || r.area > 70, h = r.top - r.y;
    Object.assign(r, { lx: x, lz: z, ax: Math.cos(e), az: Math.sin(e), ly: plan.floor + r.y, occ: even || hash(r.n ?? r.i, 14) > 0.4 ? 255 : 0, tone: byte(120 + hash(r.n ?? r.i, 15) * 100), ah: a >> 8, al: a & 255, wd: byte(wd * 10), fl, lh: even ? 0 : Math.max(1, Math.min(15, Math.round((h - 1.6) / 0.2))) });
  }
  const out = { by, at, storey }; MADE.set(plan, out); return out;
}
const litOp = (plan, o) => { regions(plan); return !!(o.room && o.room.occ); };   // whether the lamp behind the window o burns at night

/* The page: the open parts for the bullets, the floors and the walls for the body, the inside drawn near.
   zones: the parts of the building [x, z], each drawn into the cell of its place */
function openDU(plan, b, zones) {
  const fa = plan.floor;
  b.wh = Object.assign(houseOpen(plan, fa, fa), { wins: plan.wins, gb: fa, ser: true }); b.top = plan.h;
  houseBarriers(plan, fa, wallSegment);
  for (const q of plan.lows || []) floorAdd(q.ring, fa + q.y, [], 0, fa);
  floorAdd(plan.inner, fa, [], 0, fa, b.wh.ways);
  for (const [i, [x, z]] of zones.entries()) lateInside(x, z, (B, panes) => draw(plan, B, panes, (px, pz) => { let k = 0, d = 1e9; zones.forEach((q, j) => { const e = Math.hypot(q[0] - px, q[1] - pz); if (e < d) { d = e; k = j; } }); return k === i; }), 0, -Infinity);   // its own level all the way down: the gym lies under the street
}

function* draw(plan, B, panes, here) {
  const rg = regions(plan), FL = plan.floor, Y = y => y + FL, LV = plan.lv, n = LV.length;
  const room = (r, s = S.plain, style = null) => setRoom(B, style == null || !r ? r : { ...r, profile: style }, s);
  const quad = (P, c, nx, ny, nz) => polyA(B, P, c, nx, ny, nz), bx = (x, z, ux, uz, ha, hb2, y0, y1, c, top = true) => box(B, x, z, ux, uz, ha, hb2, y0, y1, c, top);
  const flat = (rings, y, c, down) => flatPlain(B, rings, y, c, down), ccw = r => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; if (a > 0) return Float32Array.from(r); const q = []; for (let i = r.length - 2; i >= 0; i -= 2) q.push(r[i], r[i + 1]); return Float32Array.from(q); };
  const bar = (a, b, w, c) => lmBar(B, a, b, w, c), wallOf = r => (r.L.brick ? [S.plain, BRICK] : [r.wall[0], null]);
  let steps = 0;

  // ---- the floors, the ceilings and the lamps, room by room
  for (const l of rg.by) for (const r of l) {
    if (!here(r.lx, r.lz) || r.bare) continue; const y = Y(r.y), land = r.land && ccw(r.land.flat()), ring = ccw(r.ring);
    room(r, r.floor[0]); flat([r.land && (r.k || r.down) ? land : ring, ...(r.well ? [holeOf(r.well)] : [])], y, r.floor[1], false);
    room(r, r.L.ceil && r.area < 400 ? S.grid : S.wash); flat([r.full ? land : ring, ...(r.up ? [holeOf(r.up)] : [])], y + r.ch, PAL.ceil, true);
    if (r.land && (r.k || r.down)) { room(r); const [p, q] = r.land; quad([[p[0], y - 0.25, p[1]], [q[0], y - 0.25, q[1]], [q[0], y, q[1]], [p[0], y, p[1]]], PAL.stone, p[0] - r.lx, 0, p[1] - r.lz); }
    if (!r.land) lamps(r, y + r.ch); else { room(r, S.shade); const [p, , q] = r.land, m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; lathe(B, m[0], m[1], y + r.ch - 0.12, [[0, 0], [0.13, 0.02], [0.17, 0.12]], 8, 0, PAL.shade); }
    if (++steps % 6 === 0) yield;
  }
  function lamps(r, y) {
    const { ax, az, lx, lz } = r, kind = r.L.lamp, gap = kind === 'strip' && r.area < 60 ? 2.6 : 3.2; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let i = 0; i < r.ring.length; i += 2) { const dx = r.ring[i] - lx, dz = r.ring[i + 1] - lz, a = dx * ax + dz * az, b = dz * ax - dx * az; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const na = Math.max(1, Math.round((a1 - a0) / gap)), nb = Math.max(1, Math.round((b1 - b0) / 2.9)); room(r, S.shade);
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
      const a = a0 + (i + 0.5) * (a1 - a0) / na, b = b0 + (j + 0.5) * (b1 - b0) / nb, x = lx + ax * a - az * b, z = lz + az * a + ax * b; if (!pip(x, z, r.ring) || edgeDist(r.ring, x, z) < 0.55 || r.up && pip(x, z, r.up)) continue;
      if (kind === 'dome') lathe(B, x, z, y - 0.12, [[0, 0], [0.13, 0.02], [0.17, 0.12]], 8, 0, PAL.shade);
      else if (kind === 'pend') { lathe(B, x, z, y - 0.95, [[0.19, 0], [0.12, 0.13], [0.03, 0.2]], 9, 0, PAL.shade); room(r); bar([x, y - 0.76, z], [x, y, z], 0.015, PAL.black); room(r, S.shade); }
      else bx(x, z, ax, az, kind === 'strip' ? 0.62 : 0.3, kind === 'strip' ? 0.09 : 0.3, y - (kind === 'strip' ? 0.07 : 0.02), y, PAL.shade, false), quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => { const h = kind === 'strip' ? [0.62, 0.09, 0.07] : [0.3, 0.3, 0.02]; return [x + ax * p * h[0] - az * q * h[1], y - h[2], z + az * p * h[0] + ax * q * h[1]]; }), PAL.shade, 0, -1, 0);
    }
  }

  // ---- the walls: the faces towards the rooms, the reveals, the glass, the doors
  for (const w of plan.plan) {
    if (!here(w.A[0] + w.ux * w.L / 2, w.A[1] + w.uz * w.L / 2) || w.attic === 'out') continue;
    const { A, ux, uz, nx, nz, t, L } = w, P = (s, d, y) => [A[0] + ux * s + nx * d, y, A[1] + uz * s + nz * d];
    // d of its two faces: an outer wall stands inside its line, one inside has its middle on it
    const faces = w.ext ? [[-2 * t, -1]] : [[t, 1], [-t, -1]], s0 = Math.min(0, w.s0), s1 = Math.max(L, w.s1), holes = w.ops.map(o => [o.a - s0, o.b - s0, o.y0, o.y1]);
    if (w.ext) { setRoom(B, null); for (const [a, b, y0, y1] of cut(s1 - s0, w.y0, w.y1, holes)) quad([P(s0 + a, -0.14, Y(y0)), P(s0 + b, -0.14, Y(y0)), P(s0 + b, -0.14, Y(y1)), P(s0 + a, -0.14, Y(y1))], PAL.reveal, -nx, 0, -nz); }   // a leaf within the wall keeps the sun out: the facade shows its outer side only
    for (const [d, e] of faces) for (let k = 0; k < n; k++) {
      const lo = Math.max(w.y0, k ? LV[k] : -9), hi = Math.min(w.y1, LV[k] + 8); if (hi < lo + 0.05 || !rg.by[k].length) continue;
      const ox = A[0] + nx * (d + e * 0.12), oz = A[1] + nz * (d + e * 0.12), br = [];
      for (const r of rg.by[k]) { if (r.top < w.y0 || r.y > w.y1) continue; for (let i = 0, j = r.ring.length - 2; i < r.ring.length; j = i, i += 2) { const px = r.ring[j] - ox, pz = r.ring[j + 1] - oz, qx = r.ring[i] - ox, qz = r.ring[i + 1] - oz, a = px * nx + pz * nz, b = qx * nx + qz * nz; if (a > 0 !== b > 0) { const f = a / (a - b), s = (px + (qx - px) * f) * ux + (pz + (qz - pz) * f) * uz; if (s > s0 && s < s1) br.push(s - s0); } } }
      for (const [a, b, y0, y1] of cut(s1 - s0, lo, hi, holes, br).flatMap(q => (q[2] < -0.05 && q[3] > 0.05 ? [[q[0], q[1], q[2], 0], [q[0], q[1], 0, q[3]]] : [q]))) {   // a wall that goes down under the ground floor: both parts
        const m = s0 + (a + b) / 2, r = rg.at(k, ox + ux * m, oz + uz * m, 0.12, y1 < 0.01 ? Math.min(-0.1, y1) : Math.max(y0, lo) + 0.03); if (!r || r.ghost) continue;
        const p = Math.max(y0, r.y - 0.02), q = Math.min(y1, r.top); if (q < p + 0.01) continue; const c0 = s0 + a, c1 = s0 + b, face = (h0, h1, c, off = 0) => quad([P(c0, d + e * off, Y(h0)), P(c1, d + e * off, Y(h0)), P(c1, d + e * off, Y(h1)), P(c0, d + e * off, Y(h1))], c, nx * e, 0, nz * e);
        const oak = w.skin === 'oak', [sf, st] = oak ? [S.plain, null] : wallOf(r); room(r, sf, st); face(p, q, oak ? PAL.oak : r.wall[1]);
        if (p < r.y + 0.01 && !['wc', 'kitchen'].includes(r.kind)) { room(r); face(p, Math.min(q, p + 0.1), r.L.brick ? PAL.dark : PAL.oak, 0.012); if (r.L.dado && q > r.y + 1.2) face(r.y + 0.86, r.y + 0.98, PAL.oak, 0.014); if (r.L.band && q > r.y + 1.5) chevrons(P, c0, c1, d, e, Y(r.y + 1.02), nx, nz); }
      }
    }
    if (!w.ext && w.y0 > 0.3 && !LV.some(y => Math.abs(y - w.y0) < 0.1)) { const r = rg.at(rg.storey(w.y0 - 0.5), ...at2(P(L / 2, 0, 0)), 1); if (r) { room(r); quad([P(0, -t, Y(w.y0)), P(L, -t, Y(w.y0)), P(L, t, Y(w.y0)), P(0, t, Y(w.y0))], PAL.ceil, 0, -1, 0); } }   // the underside of a wall that starts over an opening
    // the ends of a wall that stands free, the upper side of a low one
    if (!w.ext) for (const [s, e] of [[0, -1], [L, 1]]) { const k = rg.storey(Math.max(0, w.y0)), r = rg.at(k, ...at2(P(s + e * 0.12, 0, 0)), 0.05, w.y0 + 0.5); if (!r) continue; const [sf, st] = wallOf(r); room(r, sf, st); quad([P(s, -t, Y(w.y0)), P(s, t, Y(w.y0)), P(s, t, Y(Math.min(w.y1, r.top))), P(s, -t, Y(Math.min(w.y1, r.top)))], r.wall[1], ux * e, 0, uz * e); }
    for (const o of w.ops) {
      const c = (o.a + o.b) / 2, k = o.win ? rg.storey(o.y0) : rg.storey(o.y0 + 0.4), look = e => rg.at(k, ...at2(P(c, e > 0 ? t + 0.2 : (w.ext ? -2 * t : -t) - 0.2, 0)), 0.5), r = o.room || look(-1) || look(1); if (!r) continue; room(r);
      const d0 = w.ext ? -0.14 : t, d1 = w.ext ? -2 * t : -t, lo = Y(o.y0), hi = Y(o.y1), col = w.skin === 'oak' || o.leaf === 'oak' && !w.ext ? PAL.oak : PAL.reveal;
      quad([P(o.a, d0, lo), P(o.a, d1, lo), P(o.a, d1, hi), P(o.a, d0, hi)], col, ux, 0, uz); quad([P(o.b, d0, lo), P(o.b, d1, lo), P(o.b, d1, hi), P(o.b, d0, hi)], col, -ux, 0, -uz); quad([P(o.a, d0, hi), P(o.b, d0, hi), P(o.b, d1, hi), P(o.a, d1, hi)], col, 0, -1, 0);
      quad([P(o.a, d0, lo), P(o.b, d0, lo), P(o.b, d1, lo), P(o.a, d1, lo)], o.pass ? PAL.stone : PAL.white, 0, 1, 0);
      if (o.win) { for (const q of o.w) windowPane(panes, plan, { ...q, y0: lo, y1: hi, tint: q.tint || (q.dark ? [58, 64, 68] : w.skin === 'oak' ? [138, 90, 53] : [238, 238, 234]) }, r); if (w.ext && o.y0 > r.y + 0.4) bx(...at2(P(c, d1 - 0.06, 0)), ux, uz, (o.b - o.a) / 2 + 0.06, 0.09, lo - 0.045, lo + 0.005, PAL.white); }
      else if (o.pass) door(w, o, r, { P, look, lo, hi });
      else bx(...at2(P(c, 0, 0)), ux, uz, (o.b - o.a) / 2, t + 0.12, lo - 0.05, lo + 0.01, PAL.oak);   // the ledge of a hatch
    }
    if (++steps % 5 === 0) yield;
  }
  function at2(p) { return [p[0], p[2]]; }
  // the band of orange chevrons along the corridors of the main building
  function chevrons(P, c0, c1, d, e, y, nx, nz) {
    const q = (a, b, o, c) => quad([P(a, d + e * o, y), P(b, d + e * o, y), P(b, d + e * o, y + 0.26), P(a, d + e * o, y + 0.26)], c, nx * e, 0, nz * e), step = 0.52, w = 0.05; if (c1 - c0 < 0.05) return; q(c0, c1, 0.006, PAL.orange);
    for (let s = Math.ceil(c0 / step) * step; s + step <= c1; s += step) for (const [a, b] of [[s, s + step / 2], [s + step, s + step / 2]]) quad([P(a, d + e * 0.01, y), P(a + (b > a ? w : -w), d + e * 0.01, y), P(b + (b > a ? w : -w) * 0.2, d + e * 0.01, y + 0.26), P(b - (b > a ? w : -w) * 0.8, d + e * 0.01, y + 0.26)], PAL.white, nx * e, 0, nz * e);
  }
  function holeOf(r) { const q = ccw(r), o = []; for (let i = q.length - 2; i >= 0; i -= 2) o.push(q[i], q[i + 1]); return Float32Array.from(o); }
  /* a way through a wall: its casing, the leaves open into the room (not into the corridor); the glass ones stand open too */
  function door(w, o, r, { P, look, lo, hi }) {
    const { ux, uz, nx, nz, t } = w, W = o.b - o.a, wood = o.leaf === 'oak' ? PAL.oak : o.leaf === 'out' ? PAL.black : o.leaf === 'glass' ? PAL.dark : PAL.white;
    if (!o.leaf) return;
    for (const e of w.ext ? [-1] : [1, -1]) { const q = look(e); if (!q) continue; room(q); const d = e > 0 ? t + 0.015 : (w.ext ? -2 * t : -t) - 0.015, f = 0.09; for (const [a, b, y0, y1] of [[o.a - f, o.a, lo, hi], [o.b, o.b + f, lo, hi], [o.a - f, o.b + f, hi, hi + f]]) quad([P(a, d, y0), P(b, d, y0), P(b, d, y1), P(a, d, y1)], wood, nx * e, 0, nz * e); }
    const open = q => !q || ['cor', 'cage', 'lobby', 'foyer', 'ent', 'grand'].includes(q.kind), e = w.ext ? -1 : open(look(-1)) && !open(look(1)) ? 1 : -1, q = look(e) || r, d = e > 0 ? t : w.ext ? -2 * t : -t, two = W > 1.3, h = two ? W / 2 : W;
    for (const s of two ? [-1, 1] : [hash(r.i, 5) > 0.5 ? 1 : -1]) {   // hinged at the side s, turned back by 95°
      const x = s < 0 ? o.a + 0.02 : o.b - 0.02, m = e * (h / 2), [cx, cz] = at2(P(x, d + m, 0)); room(q);
      if (o.leaf === 'glass') { for (const [y0, y1] of [[lo + 0.01, lo + 0.22], [hi - 0.14, hi - 0.02]]) bx(cx, cz, nx, nz, h / 2 - 0.01, 0.022, y0, y1, wood); for (const g of [0.02, h - 0.02]) { const [gx, gz] = at2(P(x, d + e * g, 0)); bx(gx, gz, nx, nz, 0.035, 0.022, lo + 0.01, hi - 0.02, wood); } const [px, pz] = at2(P(x, d + e * (h / 2), 0)); windowPane(panes, { ser: true }, { x1: px, z1: pz, tx: nx, tz: nz, nx: nz, nz: -nx, s0: -h / 2 + 0.03, s1: h / 2 - 0.03, y0: lo + 0.2, y1: hi - 0.12, panes: 1, bar: 2, deep: 0 }, q); }
      else { bx(cx, cz, nx, nz, h / 2 - 0.01, 0.022, lo + 0.01, hi - 0.02, o.leaf === 'plain' ? PAL.white : wood); for (const [y0, y1] of [[0.2, 0.9], [1.06, Math.min(hi - lo - 0.2, 2.1)], ...(hi - lo > 2.8 ? [[2.24, hi - lo - 0.16]] : [])]) bx(cx, cz, nx, nz, h / 2 - 0.13, 0.028, lo + y0, lo + y1, sh(o.leaf === 'plain' ? PAL.white : wood, o.leaf === 'out' ? 1.25 : 0.9)); }
      const [gx, gz] = at2(P(x, d + e * (h - 0.09), 0)); bx(gx, gz, nx, nz, 0.05, 0.065, lo + 0.98, lo + 1.02, PAL.steel);
    }
    if (r.n && !w.ext && !open(look(e)) && look(-e)) { const s = o.b + 0.32, [px, pz] = at2(P(s, -e * (t + 0.012), 0)); room(look(-e)); bx(px, pz, ux, uz, 0.13, 0.012, lo + 1.5, lo + 1.68, PAL.plate); }   // the plate with its number
  }

  // ---- the raised floors, the edges of the slabs
  for (const d of plan.decks || []) {
    const bb = bboxOf(d.ring), cx = (bb[0] + bb[2]) / 2, cz = (bb[1] + bb[3]) / 2; if (!here(cx, cz)) continue;
    const r = rg.at(rg.storey(d.y0), cx, cz, 3); room(r, S.parq); flat([ccw(d.ring)], Y(d.y), r.floor[1], false); room(r); const q = ccw(d.ring); for (let i = 0; i < q.length; i += 2) { const j = (i + 2) % q.length; quad([[q[i], Y(d.y0), q[i + 1]], [q[j], Y(d.y0), q[j + 1]], [q[j], Y(d.y), q[j + 1]], [q[i], Y(d.y), q[i + 1]]], PAL.oak, q[j + 1] - q[i + 1], 0, q[i] - q[j]); }
  }
  for (const { r: [x0, z0, x1, z1], y0, y1, look, w } of plan.trims || []) { const m = [(x0 + x1) / 2, (z0 + z1) / 2]; if (!here(...m)) continue; const L = Math.hypot(x1 - x0, z1 - z0), r = rg.at(rg.storey(Math.max(0, y0 - 0.5)), ...m, 3); room(r); bx(...m, (x1 - x0) / L, (z1 - z0) / L, L / 2, w / 2, Y(y0), Y(y1), PAL[look]); quad([[x0, Y(y0), z0], [x1, Y(y0), z1], [x1 + (z1 - z0) / L * w / 2, Y(y0), z1 - (x1 - x0) / L * w / 2], [x0 + (z1 - z0) / L * w / 2, Y(y0), z0 - (x1 - x0) / L * w / 2]], PAL[look], 0, -1, 0); }
  yield;

  // ---- the stairs: the steps, their underside, the half landings, the rails; a raked floor of a hall
  for (const f of [...plan.flights, ...plan.entries.filter(e => e.inside)]) {
    if (!here(f.cx, f.cz) || f.style === 'steel') continue; const k = rg.storey(f.y0 + 0.1), r = rg.at(k, f.cx, f.cz, 2, f.y0 + 0.3) || rg.at(Math.max(0, k - 1), f.cx, f.cz, 2); if (!r) continue;
    const Pt = (a, s, y) => [f.cx + f.ux * a - f.uz * s * f.hb, Y(y), f.cz + f.uz * a + f.ux * s * f.hb];
    if (f.rake) { room(r, S.parq); quad([Pt(-f.ha, -1, f.y0), Pt(f.ha, -1, f.y1), Pt(f.ha, 1, f.y1), Pt(-f.ha, 1, f.y0)], r.floor[1], 0, 1, 0); room(r); for (const s of [-1, 1]) quad([Pt(-f.ha, s, 0), Pt(f.ha, s, 0), Pt(f.ha, s, f.y1), Pt(-f.ha, s, f.y0)], PAL.oak, -f.uz * s, 0, f.ux * s); quad([Pt(f.ha, -1, 0), Pt(f.ha, 1, 0), Pt(f.ha, 1, f.y1), Pt(f.ha, -1, f.y1)], PAL.oak, f.ux, 0, f.uz); continue; }
    const rise = f.y1 - f.y0, m = Math.max(3, Math.round(rise / 0.165)), d = 2 * f.ha / m, h = rise / m, wood = f.style === 'wood', th = f.th || 0.2, solid = f.full || !f.th, c = wood ? [PAL.oak, sh(PAL.oak, 1.08)] : f.style === 'white' ? [hb('#d9d5cb'), hb('#e2ded4')] : [hb('#a9a598'), hb('#b3afa2')], base = Math.min(f.y0, solid ? 0 : f.y0); room(r, wood ? S.plain : S.terr);
    for (let i = 0; i < m; i++) {
      const a = -f.ha + i * d, b = a + d, y = f.y0 + i * h, y1 = y + h; quad([Pt(a, -1, y1), Pt(b, -1, y1), Pt(b, 1, y1), Pt(a, 1, y1)], c[i & 1], 0, 1, 0); quad([Pt(a, -1, y), Pt(a, 1, y), Pt(a, 1, y1), Pt(a, -1, y1)], sh(c[0], 0.86), -f.ux, 0, -f.uz);
      for (const s of [-1, 1]) quad([Pt(a, s, solid ? base : y - th), Pt(b, s, solid ? base : y1 - th), Pt(b, s, y1), Pt(a, s, y1)], f.style === 'brick' ? PAL.brick : sh(c[0], 0.95), -f.uz * s, 0, f.ux * s);
    }
    if (!solid) { room(r); quad([Pt(-f.ha, -1, f.y0 - th), Pt(f.ha, -1, f.y1 - th), Pt(f.ha, 1, f.y1 - th), Pt(-f.ha, 1, f.y0 - th)], PAL.white, 0, -1, 0); }
    if (++steps % 6 === 0) yield;
  }
  for (const s of plan.halves || []) {   // the half landings
    const b = bboxOf(s.ring), x = (b[0] + b[2]) / 2, z = (b[1] + b[3]) / 2; if (!here(x, z)) continue; const r = rg.at(rg.storey(s.y - 1), x, z, 2) || rg.at(rg.storey(s.y), x, z, 2); if (!r) continue;
    const th = s.th || 0.2; room(r, s.wood ? r.floor[0] : S.terr); flat([ccw(s.ring)], Y(s.y), r.floor[1], false); room(r, S.wash); flat([ccw(s.ring)], Y(s.y - th), PAL.ceil, true); room(r); const [p, q] = s.edge; quad([[p[0], Y(s.y - th), p[1]], [q[0], Y(s.y - th), q[1]], [q[0], Y(s.y), q[1]], [p[0], Y(s.y), p[1]]], PAL.stone, p[0] - x, 0, p[1] - z);
  }
  yield;
  const RAIL = { green: [PAL.oak, PAL.green, 0.32], brick: [PAL.oak, PAL.rust, 0.3], white: [PAL.oak, PAL.white, 0.2] };
  for (const q of plan.bars) {
    const look = RAIL[q.style]; if (!look) continue; const [p0, p1] = q.slope || [[q.r[0], q.r[1]], [q.r[2], q.r[3]]], ya = Y(q.ya ?? q.y), yb = Y(q.yb ?? q.y), mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2; if (!here(mx, mz)) continue;
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), m = Math.max(2, Math.round(L / look[2])), k = rg.storey(q.ya ?? q.y), r = rg.at(k, mx, mz, 1.5) || rg.at(Math.max(0, k - 1), mx, mz, 1.5), at = t => [p0[0] + (p1[0] - p0[0]) * t, ya + (yb - ya) * t, p0[1] + (p1[1] - p0[1]) * t], up = (p, h) => [p[0], p[1] + h, p[2]]; if (!r) continue; room(r);
    bar(up(at(0), 0.95), up(at(1), 0.95), 0.065, look[0]); bar(up(at(0), 0.12), up(at(1), 0.12), 0.035, look[1]); for (let i = 0; i <= m; i++) { const p = at(i / m), post = i % 5 === 0 || i === m; bar(up(p, post ? 0 : 0.12), up(p, 0.93), post ? 0.05 : q.style === 'white' ? 0.045 : 0.022, look[1]); }
    if (++steps % 6 === 0) yield;
  }
  yield;

  // ---- the furniture
  const T = thingOf(B, { room, bar, S, PAL, hash, Y });
  for (const [i, f] of plan.furn.entries()) { if (f.out || !here(f.cx, f.cz)) continue; const r = rg.at(f.k, f.cx, f.cz, 2, f.y0 > 0 ? null : f.y0 + 0.2) || rg.by[f.k][0]; T(f, r, i); if (++steps % 12 === 0) yield; }
}

export { PAL, litOp, openDU, regions };
