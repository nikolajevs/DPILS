/* ---------- the halls inside the two arsenals and the smithy ----------
   All three are built alike: a wall across the house at every pier of its front, a barrel vault from wall to wall over each
   bay, its open ends at the windows, and a round arch in every wall, one behind another down the whole house. The
   arsenals have the same again upstairs. The arches, the vaults and the brick are as on photographs of the museum of
   technology (Wikimedia Commons, 2022, only looked at); no plan of any of the houses is published, so where the walls
   stand follows from the bays (arsenal-bays.mjs), the stairs and the doors between the wings are guessed.

   hallPlan(key) is a plan as those of the houses (src/buildings/houses.mjs), hand: drawn by halls.js, not by
   house-draw.js. Its rooms: rectangles of the frame of the building, ax: the axis they follow one another along (0: u, 1: v),
   a0–a1 along it, from wall to wall, b0–b1 across, from window to window. openings: everything one sees or walks through,
   { st: the storey, k: arch, win, door, shut (closed for good, seen from inside); u, v: its middle on the near face of the wall, nu, nv: the way out of it, t: how
   thick the wall is there; hw, y0, ys, y1, sh: as in arsenal-walls.js }. Heights over the floor of the building. */
import { area2, bboxOf, rect } from '../buildings/warehouses.mjs';
import { lmL, lmW } from '../landmarks/frame.mjs';
import { FORM, SIDES, TERRACE, WIDE, box } from './arsenal-bays.mjs';
import { standing } from './exhibits.mjs';
import { FORT_BLD } from './houses.mjs';

const OUT = 1.1, W = 0.9, SLAB = 0.42;   // the outer walls, the walls between the halls, the floor over the crown of a vault
const strip = (ax, lines, b0, b1, own = {}) => lines.slice(1).map((l, i) => ({ ax, a0: lines[i] + (i ? W / 2 : 0), a1: l - (i + 2 < lines.length ? W / 2 : 0), b0: own[i] ?? b0, b1 }));
/* id: the house in citydata.js; fh: the storey; spring, crown: of the vaults of each storey over its floor; line: the
   walls between the halls of each strip of rooms [the axis, where, the arches [the middle, half the width, the
   springing] of the ground floor and of the upper one]; stairs: [u0, u1, v at the foot, v at the head, the free side];
   steps: before a door of the upper floor, on the landing outside [u0, u1, v0, v1, the top]; doors: which entrances are open, by the letters of SIDES; ground: the level before a door that has steps inside */
const ART = -10.65, ENG = -9.05, SMI = -6.55, one = (m, hw, ys) => [[m, hw, ys]], three = (m, d, hw, ys) => [[m, hw, ys], [m - d, hw, ys], [m + d, hw, ys]];
const upArt = [[ART, 1.25, 1.45], [ART - 5.2, 1, 1.6], [ART + 5.2, 1, 1.6]], upEng = [[ENG, 1.2, 1.3], [ENG - 4.9, 1, 1.45], [ENG + 4.9, 1, 1.45]];
const HALLS = {
  art: { id: 270, fh: 4.92, spring: [3.1, 2.75], crown: [4.5, 3.95], doors: 'EhT', ground: {}, fill: [[17.7, 17.9, -20.2, -16.9], [101.1, 101.4, -20.2, -16.9]],
    rooms: [
      ...strip(0, [OUT, 9.5, 17.45, 25.35, 33.3, 41.2, 49.2, 56.85, 62.15, 69.8, 77.8, 85.75, 93.65, 101.55, 109.5, 119 - OUT], -20.2, -OUT, { 0: -16.9, 1: -16.9, 13: -16.9, 14: -16.9 }),
      ...strip(1, [-42.4 + OUT, -33.2, -25.25, -17.8], OUT, 18.8 - OUT), ...strip(1, [-42.5 + OUT, -33.2, -25.25, -17.8], 100.3 + OUT, 118.9 - OUT)],
    walls: [
      ...[9.5, 17.45, 101.55, 109.5].map(u => [0, u, -16.9, -OUT, one(ART, 1.5, 1.55), one(ART, 1.25, 1.45)]),
      ...[25.35, 33.3, 41.2, 77.8, 85.75, 93.65].map(u => [0, u, -20.2, -OUT, one(ART, 1.5, 1.55), upArt]),
      ...[49.2, 69.8].map(u => [0, u, -20.2, -OUT, one(ART, 1.5, 1.55), upArt.slice(0, 2)]),
      ...[56.85, 62.15].map(u => [0, u, -20.2, -OUT, three(ART, 6, 1.95, 1.1), three(ART, 6, 1.6, 1.1)]),
      ...[-33.2, -25.25].flatMap(v => [[1, v, OUT, 18.8 - OUT, one(9.4, 1.5, 1.55), three(9.4, 4.9, 1.05, 1.55)], [1, v, 100.3 + OUT, 118.9 - OUT, one(109.6, 1.5, 1.55), three(109.6, 4.9, 1.05, 1.55)]]),
      [1, -17.35, OUT, 18.8 - OUT, [[5.1, 1.5, 1.55], [13.5, 1.5, 1.55]], [[5.1, 1.25, 1.45], [13.5, 1.25, 1.45]]], [1, -17.35, 100.3 + OUT, 118.9 - OUT, [[105.5, 1.5, 1.55], [113.9, 1.5, 1.55]], [[105.5, 1.25, 1.45], [113.9, 1.25, 1.45]]]],
    stairs: [[49.65, 51.85, -8.9, -2.7, 1], [67.15, 69.35, -8.9, -2.7, -1]] },
  eng: { id: 248, fh: 5.3, spring: [3.3, 2.55], crown: [4.88, 3.75], doors: 'emU', ground: { e: -0.6, m: -0.25 },
    rooms: strip(0, [OUT, 11.6, 19, 26.6, 34.2, 41.8, 49.4, 56.9, 62.1, 67, 72.2, 79.7, 87.3, 94.9, 102.5, 110.1, 117.6, 129.1 - OUT], -17, -OUT),
    walls: [
      ...[19, 26.6, 34.2, 41.8, 49.4, 56.9, 72.2, 79.7, 87.3, 94.9, 102.5, 110.1].map(u => [0, u, -17, -OUT, one(ENG, 1.55, 1.6), upEng]),
      ...[62.1, 67].map(u => [0, u, -17, -OUT, three(ENG, 5.2, 1.7, 1.4), three(ENG, 5.2, 1.5, 1.05)]),
      ...[11.6, 117.6].map(u => [0, u, -17, -OUT, one(-14.5, 1.4, 1.6), one(-14.5, 1.2, 1.3)])],
    stairs: [[9.1, 11.15, -12.6, -4.3, -1], [118.05, 120.1, -12.6, -4.3, 1]], steps: [[62.65, 66.45, -18.9, -18.35, 5.29], [62.35, 66.75, -19.25, -18.35, 5.07]] },
  smi: { id: 11, floor: -0.12, spring: [3.2], crown: [4.75], doors: 'Oi', ground: { O: -0.5, i: -0.24 },
    rooms: strip(0, [2.7 + OUT, 7.2, 14.5, 21.8, 29.1, 36.4, 43.7, 51, 62.8 - OUT], -13.1 + OUT, -OUT),
    walls: [7.2, 14.5, 21.8, 29.1, 36.4, 43.7, 51].map(u => [0, u, -13.1 + OUT, -OUT, one(SMI, 1.5, 1.6)]), stairs: [] }
};

/* What a bay of the front holds, by its two letters (arsenal-bays.mjs): [the middle off that of the bay, half the width,
   the sill, the springing, the top, the shape, how deep behind the wall its glass is, the sashes across, what it is] */
function holesOf(H, F, S, g, a) {
  const out = [], sill = S.sill || F.SILL, win = (x, w, y0, y1, d, n, more) => out.push({ x, hw: w / 2, y0, ys: y1, y1, sh: 'rect', deep: d, n, k: 'win', ...more });
  const door = (w, y0, y1, d, more) => win(0, w, y0, y1, d, 2, { k: 'door', g, ...more });
  if ('wb.'.includes(g) && !(g === '.' && 'q.TQ'.includes(a))) for (const [x, w] of F.TRI) win(x, w, sill, sill + F.TALL, F.HOLE, w > 0.8 ? 2 : 1);
  else if (g === 'f') { const [hw, y0, ys] = F.FAN; win(0, 2 * hw, y0, ys, 0.36, 2, { y1: ys + hw, sh: 'round' }); }
  else if (g === 'z') win(0, 0.42, F.SILL, 4, F.HOLE, 1);
  else if (g === 'E') { door(2.42, 0, 2.52, F.DEEP + 0.3); win(0, 2.42, 2.6, 3.22, F.DEEP + 0.3, 3); }
  else if (g === 'h') door(2.3, 0, 3.1, 0.35); else if (g === 'e') door(2.6, H.ground.e, H.ground.e + 3.3, F.HOLE); else if (g === 'm') door(2.4, H.ground.m, H.ground.m + 2.6, F.HOLE);
  else if (g === 'O') door(4.5, H.ground.O, 2.6, 0.26); else if (g === 'i') door(1.1, H.ground.i, 2.4, F.HOLE);
  else if ('kj'.includes(g)) for (const [x, w] of F.TRI) win(x, w, sill, sill + F.TALL, 0.3, 1, { k: 'shut' }); else if (g === 'o') win(0, 2.55, -0.12, 2.9, F.HOLE, 2, { k: 'shut' }); else if (g === 'd') win(0, 1.24, 0, 2.2, F.HOLE, 1, { k: 'shut' });
  if (!H.fh) return out;
  const lights = sort => { for (const [x, hw, top] of [[0, F.MUL[0] - F.MUL[1], 0.98], [-1, 0, 0], [1, 0, 0]]) { const p = F.MUL[0] + F.MUL[1], q = F.R - 0.12, c = x * (p + q) / 2, h = hw || (q - p) / 2, y = top ? F.YC + F.R * top - 0.12 : F.YC + Math.sqrt(F.R ** 2 - ((p + q) / 2) ** 2) - 0.1; if (x || !sort) win(c, 2 * h, F.YS, y, 0.3, 1, { lun: 1 }); } };
  if (a === 'W') lights();
  else if (a === 'C') win(0, 1.38, F.YS + 0.02, F.YS + 1.48, 0.41, 2, { ys: F.YS + 1.2, sh: 'round' });
  else if (a === 'q') win(0, F.SMALL[0], F.SMALL[1], F.SMALL[2], 0.24, 2);
  else if (a === 'T' || a === 'U') { lights(a); door(1.64, a === 'T' ? TERRACE : F.STRING, F.YC + F.R - 0.14, 0.3, { g: a, st: 1 }); }
  else if (a === 'D') win(0, 2 * F.R, F.YS, F.YC + F.R, 0.3, 4, { k: 'shut', ys: F.YC, sh: 'round', st: 1 });
  return out;
}

// the underside of the vault of the storey st over the room r, a across it: an arc from wall to wall, over the floor of the storey
function vaultY(H, st, r, a) { const s = H.spring[st], q = (r.a1 - r.a0) / 2, k = H.crown[st] - s, R = (q * q + k * k) / (2 * k), d = Math.min(q, Math.abs(a - (r.a0 + r.a1) / 2)); return s + Math.sqrt(R * R - d * d) - (R - k); }

const PLANS = new Map();
function hallPlan(key) {
  if (PLANS.has(key)) return PLANS.get(key);
  const H = HALLS[key], B = FORT_BLD.find(b => b.key === key), F = FORM[key], f = B.f, base = H.floor || 0, fh = H.fh || 0, floors = fh ? 2 : 1, openings = [], XZ = (u, v) => lmW(f, u, v);
  const dir = (u, v) => [f[2] * u - f[3] * v, f[3] * u + f[2] * v], inside = (u, v) => H.rooms.some(r => { const [a, b] = r.ax ? [v, u] : [u, v]; return a > r.a0 && a < r.a1 && b > r.b0 && b < r.b1; });
  const doors = [], wins = [], gaps = [], parts = [], navs = [], high = [];
  // the outer walls: the outline runs with its inside to the left or to the right, as its area tells
  const O = B.outline, ring = O.flatMap(([u, v]) => XZ(u, v)), turned = area2(ring) < 0, outer = turned ? O.slice().reverse().flatMap(([u, v]) => XZ(u, v)) : ring;
  O.forEach((p, i) => {
    const S = SIDES[key][p.join(',')], q = O[(i + 1) % O.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), du = (q[0] - p[0]) / L, dv = (q[1] - p[1]) / L; if (!S) return;
    const nu = turned ? -dv : dv, nv = turned ? du : -du, [tx, tz] = dir(turned ? -du : du, turned ? -dv : dv), [nx, nz] = dir(nu, nv), [x1, z1] = turned ? XZ(...q) : XZ(...p);
    for (const [s, g, a] of S.bays) for (const h of holesOf(H, F, S, g, a)) {
      const c = turned ? L - s - h.x : s + h.x, u = p[0] + du * (turned ? L - c : c), v = p[1] + dv * (turned ? L - c : c); if (!inside(u - nu * 2.2, v - nv * 2.2)) continue;
      if (h.k === 'door' && !H.doors.includes(h.g)) continue;
      const y0 = h.y0 - base, y1 = h.y1 - base, ys = h.ys - base, st = h.st ?? (fh && y0 > fh - 0.1 ? 1 : 0), [x, z] = XZ(u, v), edge = { x1, z1, tx, tz, nx, nz };
      let t = OUT; while (!inside(u - nu * (t + 0.02), v - nv * (t + 0.02)) && t < 2.2) t += 0.02;   // to the face of the hall
      openings.push({ st, k: h.k, g: h.g, a, lun: h.lun, u, v, nu, nv, t, hw: h.hw, y0, ys, y1, sh: h.sh, deep: h.deep, n: h.n }); if (h.k === 'shut') continue;
      const o = { ...edge, u, v, nu, nv, look: S.look, s0: c - h.hw, s1: c + h.hw, y0, y1: h.sh === 'round' ? ys + (y1 - ys) * 0.6 : y1, wt: t };
      if (h.k === 'win') { wins.push({ ...o, y1, st, deep: h.deep, panes: h.n, rail: 0, bar: h.lun ? 2 : 0 }); gaps.push(o); }
      else if (st) { high.push({ ...o, x, z }); gaps.push(o); }
      else { doors.push({ x, z, tx, tz, nx, nz, w: 2 * h.hw, ht: y1, lo: Math.min(0, y0), t, s: c, g: h.g }); }
    }
  });
  // the walls between the halls, in upright pieces that follow the arches by steps
  for (const [ax, at, b0, b1, ...storeys] of H.walls) storeys.forEach((arches, st) => {
    const y = st * fh, top = st ? fh + H.crown[1] : H.crown[0], P = (b, d = 0) => (ax ? XZ(b, at + d) : XZ(at + d, b)), [ux, uz] = ax ? dir(1, 0) : dir(0, 1);
    const piece = (p, q, lo) => { const [cx, cz] = P((p + q) / 2); parts.push({ cx, cz, ux, uz, ha: (q - p) / 2, hb: W / 2, y0: y + lo, y1: top }); };
    let b = b0; for (const [m, hw, ys] of arches.slice().sort((p, q) => p[0] - q[0])) {
      piece(b, m - hw, 0); b = m + hw; const cut = [-1, -0.82, -0.45, 0.45, 0.82, 1]; for (let i = 0; i < 5; i++) { const e = Math.max(Math.abs(cut[i]), Math.abs(cut[i + 1])); piece(m + hw * cut[i], m + hw * cut[i + 1], ys + hw * Math.sqrt(1 - e * e)); }
      openings.push({ st, k: 'arch', ...(ax ? { u: m, v: at - W / 2, nu: 0, nv: 1 } : { u: at - W / 2, v: m, nu: 1, nv: 0 }), t: W, hw, y0: y, ys: y + ys, y1: y + ys + hw, sh: 'round' });
      if (!st) { const [x, z] = P(m), [nx, nz] = ax ? dir(0, 1) : dir(1, 0); navs.push({ x, z, nx, nz, w: 1.6 * hw }); }
    }
    piece(b, b1, 0);
  });
  for (const [u0, u1, v0, v1] of H.fill || []) { const [cx, cz] = XZ((u0 + u1) / 2, (v0 + v1) / 2), [ux, uz] = dir(0, 1); for (const st of [0, 1]) parts.push({ cx, cz, ux, uz, ha: (v1 - v0) / 2, hb: (u1 - u0) / 2, y0: st * fh, y1: st ? fh + H.crown[1] : H.crown[0] }); }
  /* the stairs: one flight along a wall, a well over it, a rail round the well */
  const flights = [], holes = [[], []], rails = [];
  H.stairs.forEach(([u0, u1, foot, head, side]) => {
    const [cx, cz] = XZ((u0 + u1) / 2, (foot + head) / 2), [ux, uz] = dir(0, Math.sign(head - foot)), ha = Math.abs(head - foot) / 2, hb = (u1 - u0) / 2, s = { cx, cz, ux, uz, ha, hb, y0: 0, y1: fh, steps: Math.round(fh / 0.165), u0, u1, foot, head, side };
    s.ring = rect(cx, cz, ux, uz, ha, hb); flights.push(s); const free = side > 0 ? u1 : u0, w = 0.06 * side, a = Math.min(foot, head), b = Math.max(foot, head);
    holes[1].push([[u0 - 0.02, a], [u1 + 0.02, a], [u1 + 0.02, b], [u0 - 0.02, b]].flatMap(([u, v]) => XZ(u, v)));
    rails.push({ r: [...XZ(free + w, foot), ...XZ(free + w, head)], y: fh, divider: true }, { r: [...XZ(u0, foot), ...XZ(u1, foot)], y: fh });
  });
  const hull = r => (r.ax ? [r.b0, r.b1, r.a0, r.a1] : [r.a0, r.a1, r.b0, r.b1]), in0 = key === 'art' ? [[OUT, -OUT], [OUT, -42.4 + OUT], [18.8 - OUT, -42.4 + OUT], [18.8 - OUT, -20.2], [100.3 + OUT, -20.2], [100.3 + OUT, -42.5 + OUT], [118.9 - OUT, -42.5 + OUT], [119 - OUT, -OUT]]
    : (([a, c, d, e]) => [[a, d], [c, d], [c, e], [a, e]])(H.rooms.map(hull).reduce((p, q) => [Math.min(p[0], q[0]), Math.max(p[1], q[1]), Math.min(p[2], q[2]), Math.max(p[3], q[3])]));
  let inner = in0.flatMap(([u, v]) => XZ(u, v)); if (area2(inner) < 0) inner = in0.slice().reverse().flatMap(([u, v]) => XZ(u, v));
  /* the ways in: steps or a slope in the thickness of the wall, from the ground up to the floor */
  const pits = [], entries = doors.map(d => { const L = d.t + 0.16, cx = d.x - d.nx * (d.t - 0.04) / 2, cz = d.z - d.nz * (d.t - 0.04) / 2, ring = rect(cx, cz, -d.nx, -d.nz, L / 2, d.w / 2); return { ring, bb: bboxOf(ring), cx, cz, ux: -d.nx, uz: -d.nz, ha: L / 2, hb: d.w / 2, y0: d.lo, y1: 0, d }; });
  /* whether the masonry of a vault fills the point (x, z), h over the floor: the rooms come one after another, so the one it is in is soon found */
  const wells = H.stairs.map(([u0, u1, a, b]) => [u0, u1, Math.min(a, b), Math.max(a, b)]);
  const vault = (x, z, h) => {
    const st = fh && h >= fh ? 1 : 0, y = h - st * fh; if (y < H.spring[st]) return false; const [u, v] = lmL(f, x, z);
    for (const r of H.rooms) { const a = r.ax ? v : u, b = r.ax ? u : v; if (a > r.a0 && a < r.a1 && b > r.b0 && b < r.b1) return y > vaultY(H, st, r, a) && !(fh && !st && wells.some(w => u > w[0] && u < w[1] && v > w[2] && v < w[3])); }
    return false;
  };
  // what stands in the halls
  const things = standing(key, H.rooms), furn = things.map(t => { const [cx, cz] = XZ(t.u, t.v), [ux, uz] = dir(t.du, t.dv); return { cx, cz, ux, uz, ha: t.ha, hb: t.hb, y0: t.st * fh, ht: t.ht }; });
  const plan = { id: H.id, key, house: true, hand: true, f, floor: B.y + base, base, outer, inner, floors, fh: fh || H.crown[0] + SLAB, slab: SLAB, ceil: fh ? fh + H.crown[1] : H.crown[0], h: B.H - base, yb: 0, wt: OUT, vault,
    spring: H.spring, crown: H.crown, rooms: H.rooms, walls: H.walls, openings, doors, wins, gaps, high, parts, furn, things, flights, holes, rails, pits, entries, navs, steps: H.steps || [] };
  PLANS.set(key, plan); return plan;
}
const HAND = new Map(Object.entries(HALLS).map(([key, h]) => [h.id, key]));
// the plans of the three houses, by their number in citydata.js; rec: whether the data still has the house of that number there
function handPlans(records, dec) {
  const out = new Map();
  for (const [id, key] of HAND) { const r = records[id] && records[id][7] && dec(records[id][7]), p = hallPlan(key); if (!r) continue; const bb = bboxOf(p.outer); if (r[0] > bb[0] - 9 && r[0] < bb[2] + 9 && r[1] > bb[1] - 9 && r[1] < bb[3] + 9) out.set(id, p); }
  return out;
}

export { OUT, SLAB, W as INNER, handPlans, hallPlan, vaultY };
