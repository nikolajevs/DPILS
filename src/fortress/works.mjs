import { obb } from '../buildings/warehouses.mjs';
import { lmL, lmW } from '../landmarks/frame.mjs';
import { FORT_CIRCLE } from './fort-circle.mjs';
import { fortNearBld } from './houses.mjs';
import { KON, konCore, konWing } from './konstantin.mjs';
import { decodeLand, landIndex } from './relief.mjs';

/* ---- the works of the fortress: their heights, their walls and their gates ----
   The ground is that of the lidar (relief.mjs, fortress-relief.js). The page draws it (ground.js, gates.js) and walks on
   it (fortGround in ground-height.js), the server stands its bots on it and leads them round the walls (server/world.mjs):
   both read it here, so nobody online sinks into a rampart or hangs over a moat. Heights are metres over the zero of the
   page (FS.zero above sea level), unless told otherwise. */
const inFort = (x, z, m = 0) => { const dx = x - FORT_CIRCLE.cx, dz = z - FORT_CIRCLE.cz, r = FORT_CIRCLE.R + m; return dx * dx + dz * dz < r * r; };
const fss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/* The outwork at the far end of the bridge of the Nicholas gate (src/fortress/outwork.js), on the lidar: the faces of its
   casemate seen from left to right, [x, z], the wing wall that goes on from the first of them, the wall behind it, the wall
   of the yard towards the moat (quay); lvl: the yard above sea level, h: the faces over it; gate: the middle between its two piers, the way out of it, half the distance
   between the piers; rails: the wooden rails along the edge of the yard. */
const OUTWORK = { lvl: 92.05, h: 4.75, face: [[-2799.6, -50.7], [-2797.1, -61.6], [-2808.9, -64.4]], wing: [[-2799.6, -50.7], [-2793.3, -49.3], [-2791.6, -48.95], [-2789.4, -48.5]], back: [[-2808.9, -64.4], [-2810.2, -63.9], [-2813.2, -53.2]], quay: [[-2796.7, -68.1], [-2790, -64.6], [-2787.1, -63.3]],
  gate: { at: [-2808.2, -68.15], dir: [-0.936, -0.353], half: 1.98, lvl: 92.3 }, rails: [[[-2796.9, -68.2], [-2806.5, -70.5]], [[-2787.2, -62.9], [-2781.4, -60.1]]] };
/* The gates. The passage of each runs along u from the field (u < 0) into the town (u > 0), v across it; the frame f is
   that of the tunnel in OpenStreetMap (the outline whose middle is x, z). Measured on the lidar in that frame:
   a, a2: from the middle to the face towards the field and to the one towards the town; pw: half the width of the
   passage; ys, rise: the springing of its vault over the floor and how much the vault rises over that; W: half the width
   of the portal; h: the height of the portal over the floor; lvl: the floor, [u, metres above sea level], level across;
   cut: behind the town end of a postern, buried in the slope of the rampart, an open cut as far as u. The Nicholas gate has
   a house of its own behind the rampart (house: u from, to, half its width; roof: its ridge and its eaves above sea level)
   and its bridge (deck: the middle of its two ends [u, v], the far one first; rail: half its width; deckLine below); from hall[0] on its
   passage is wider: hall: u, pw, ys, rise. wings: the walls that go on from a portal and curve away as the slope behind
   them falls, [u, v] from the portal outwards. */
const GATES = [
  { kind: 'nik', x: -2754.9, z: -115.2, turn: true, a: 6.3, a2: 14.6, pw: 1.75, ys: 2.8, rise: 1.75, W: 10, h: 6.9, hall: [-2.9, 2.6, 3, 2.4], house: [5, 14.6, 9.8], roof: [98.8, 97.4], deck: [[-59, -1.15], [-6.4, -0.05]], rail: 3.45, lvl: [[-64, 92.13], [14.6, 92.1], [22, 92]] },
  { kind: 'mih', x: -2552.7, z: -97.3, a: 10.3, a2: 11.2, pw: 1.6, ys: 2.4, rise: 1.6, W: 4, h: 7, wings: [[[11.2, 3.4], [11.2, 5.7], [11.7, 7], [12.6, 7.9], [13.7, 8.4], [15.2, 8.9]], [[11.2, -3.4], [11.2, -5.9], [11.8, -7.2], [12.7, -8.3], [13.8, -9.4], [15.2, -11]]], lvl: [[-14, 92.38], [-10, 92.38], [11.2, 92.2], [16, 92.2]] },
  { kind: 'ale', x: -2468.4, z: -484.5, a: 10.4, a2: 10.8, pw: 1.7, ys: 2.5, rise: 1.7, W: 3.9, h: 7.1, wings: [[[10.8, -3.4], [10.8, -6.3], [11.4, -7.4], [12.5, -8.2], [14.6, -9]], [[-10.4, 3.4], [-10.4, 6.4]]], lvl: [[-14, 92.88], [-10, 92.88], [10.8, 92.4], [16, 92.38]] },
  { kind: 'pst', x: -2505.7, z: -114.9, a: 10.6, a2: 11.1, pw: 1.3, ys: 2.1, rise: 1.3, W: 2.6, h: 4.4, cut: 17, lvl: [[-14, 91.4], [-10.6, 91.5], [11.1, 92.75], [18, 92.6]] },
  { kind: 'pst', x: -2419.6, z: -180.4, a: 8.1, a2: 13, pw: 1.3, ys: 2.1, rise: 1.3, W: 2.6, h: 4.4, cut: 17.5, lvl: [[-12, 91.25], [-8.1, 91.3], [13, 92.45], [18.5, 92.3]] },
  { kind: 'pst', x: -2401.0, z: -272.8, a: 11, a2: 8.4, pw: 1.3, ys: 2.1, rise: 1.3, W: 2.6, h: 4.4, cut: 12.6, lvl: [[-15, 91], [-11, 91.1], [8.4, 92.5], [13.5, 92.35]] }
];
function gatesOf(FT) {
  const FG = [];
  for (const [, ring] of FT.tunnels) {
    const o = obb(ring); if (!o) continue;
    const k = GATES.find(q => Math.hypot(q.x - o.cx, q.z - o.cz) < 6); if (!k) continue;
    let ux = o.ux, uz = o.uz; if (k.turn) { ux = -o.uz; uz = o.ux; }          // the Nicholas gate is crossed along its short side
    if ((FORT_CIRCLE.cx - o.cx) * ux + (FORT_CIRCLE.cz - o.cz) * uz < 0) { ux = -ux; uz = -uz; }
    const g = { ...k, f: [o.cx, o.cz, ux, uz], far: Math.max(k.a, k.a2, k.deck ? -k.deck[0][0] : 0, k.W) + 8 }; FG.push(g);
    if (k.deck) g.quay = OUTWORK.quay.map(p => deckAt(g, ...lmL(g.f, ...p))).sort((a, b) => a[1] - b[1]);
  }
  return FG;
}
// the floor of a gate at u, metres above sea level
function gateLevel(g, u) { const L = g.lvl; if (u <= L[0][0]) return L[0][1]; for (let i = 1; i < L.length; i++) if (u <= L[i][0]) return L[i - 1][1] + (L[i][1] - L[i - 1][1]) * (u - L[i - 1][0]) / (L[i][0] - L[i - 1][0]); return L[L.length - 1][1]; }
// half the width of its passage at u, and its vault at v over the floor
const gateHalf = (g, u) => g.hall && u > g.hall[0] ? g.hall[1] : g.pw;
const gateVault = (g, u, v) => { const [pw, ys, rise] = g.hall && u > g.hall[0] ? g.hall.slice(1) : [g.pw, g.ys, g.rise]; return ys + rise * Math.sqrt(Math.max(0, 1 - (v / pw) ** 2)); };
/* The bridge of the Nicholas gate, along its axis: s from the middle of its far end towards the gate, d to the right of one
   who walks there. It lands on the yard of the outwork, whose edge (quay) runs aslant 2–3.6 m before s = 0, behind a sill
   of flagstones SILL wide, LIP over the planks; from s = TURN on its left side spreads to the corner of the yard (the photographs of 2020; the
   outline in OpenStreetMap). Between the edge of the yard and a deck cut off square at s = 0 the wheels fell in. On both
   sides a walk WALK wide lies STEP over the planks of the middle. */
const BRIDGE = { SILL: 0.55, TURN: 2.2, SPREAD: 0.685, WALK: 1.1, STEP: 0.14, LIP: 0.045 };
function deckAt(g, u, v) { const [[u0, v0], [u1, v1]] = g.deck, du = u1 - u0, dv = v1 - v0, l = Math.hypot(du, dv); return [((u - u0) * du + (v - v0) * dv) / l, ((v - v0) * du - (u - u0) * dv) / l]; }
const deckUV = (g, s, d) => { const [[u0, v0], [u1, v1]] = g.deck, l = Math.hypot(u1 - u0, v1 - v0), a = (u1 - u0) / l, b = (v1 - v0) / l; return [u0 + a * s - b * d, v0 + b * s + a * d]; };   // back into the frame of the gate
// the edge of the yard at d, and the left edge of the deck at s
const quayAt = (g, d) => { const Q = g.quay, k = Q.length > 2 && d > Q[1][1] ? 1 : 0, [a, b] = [Q[k], Q[k + 1]]; return a[0] + (b[0] - a[0]) * (d - a[1]) / (b[1] - a[1]); };
const deckLeft = (g, s) => -g.rail - Math.max(0, BRIDGE.TURN - s) * BRIDGE.SPREAD;
// the rails of the bridge, [s, d] from one end to the other; they meet those of the yard (OUTWORK.rails)
const deckRails = g => { const l = Math.hypot(g.deck[1][0] - g.deck[0][0], g.deck[1][1] - g.deck[0][1]), q = quayAt(g, g.quay[0][1]); return [[[g.quay[2][0] - 0.4, g.rail], [l, g.rail]], [[q, deckLeft(g, q)], [BRIDGE.TURN, -g.rail]], [[BRIDGE.TURN, -g.rail], [l, -g.rail]]]; };
// what the deck and its sill carry at (u, v), metres over the page's zero; NaN beside them
function deckY(g, u, v) {
  const [s, d] = deckAt(g, u, v), L = deckLeft(g, s); if (d > g.rail + 0.1 || d < L - 0.1) return NaN;
  const q = quayAt(g, d); if (s < q - BRIDGE.SILL) return NaN;
  const walk = s > q && (d > g.rail - BRIDGE.WALK || d < L + BRIDGE.WALK * (s < BRIDGE.TURN ? Math.hypot(1, BRIDGE.SPREAD) : 1));
  return gateLevel(g, u) - FS.zero + (walk ? BRIDGE.STEP : s < q ? BRIDGE.LIP : 0);
}
// a point on the deck, asked from the height y (a wheel, a foot)
const onBridge = (x, z, y) => FS.gates.some(g => { if (!g.deck) return false; const [u, v] = lmL(g.f, x, z); return u < -g.a && Math.abs(y - deckY(g, u, v)) < 0.6; });

/* What the cadastre and OpenStreetMap have as houses and the page builds in another way: the blocks of the gates, the
   buildings modelled by hand (houses.mjs) and the casemates — vaults under the earth of the works, whose tops are ground
   and whose sides are walls in the relief. The casemates by the middles of their outlines, x, z */
const CASEMATES = [-2378.4, -84.3, -2311.9, -165.4, -2805.2, -57.3, -2501.3, 23.1, -2562, 16.6, -2982.9, -240.3, -2509.3, 15.5, -2504.8, 12.5, -2580.4, -40.3, -3186.8, -682, -2364.1, -513.3, -2804.4, -125.9, -3167.6, -465.6, -3172.9, -373, -2411.4, -473.7, -3183.1, -556];
const isCasemate = (cx, cz) => { for (let i = 0; i < CASEMATES.length; i += 2) if (Math.abs(CASEMATES[i] - cx) < 0.3 && Math.abs(CASEMATES[i + 1] - cz) < 0.3) return true; return false; };
const isGate = (gates, cx, cz) => konCore(cx, cz) || gates.some(g => { const [u, v] = lmL(g.f, cx, cz); return u > -g.a - 2 && u < g.a2 + 2 && Math.abs(v) < g.W + 4; });
// an outline with its middle there is no house: OpenStreetMap draws a gate or a casemate, and the works say what stands there
const isCanopy = (x, z) => Math.hypot(x + 2659.1, z + 139.3) < 0.5;   // before the doors of the art centre, drawn by rothko.js (house 7157, CANOPY_SKIP of warehouses.mjs); the middle of the centre itself lies 1.3 m off
const noHouse = (gates, cx, cz) => inFort(cx, cz) && (isGate(gates, cx, cz) || isCasemate(cx, cz) || isCanopy(cx, cz));
function dropsOf(gates, ring, bb) {
  const cx = (bb[0] + bb[2]) / 2, cz = (bb[1] + bb[3]) / 2; if (!inFort(cx, cz)) return false;
  if (noHouse(gates, cx, cz)) return true;
  // most of its corners on or by a modelled building (the outline of a U has its centre in the courtyard)
  const n = ring.length >> 1; let k = 0; for (let i = 0; i < n; i++) if (fortNearBld(ring[2 * i], ring[2 * i + 1], 2.5)) k++; return k >= n * 0.6;
}
// the ponds OpenStreetMap draws in the moats: the water there is that of the lidar, at its own level (fortress-relief.js)
const fortPond = ring => { const n = ring.length >> 1; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += ring[2 * i] / n; z += ring[2 * i + 1] / n; } return Math.hypot(x + 2703, z + 898) < 14 || Math.hypot(x + 3126, z + 779) < 10; };

/* ---- the ground ---- */
const FS = { land: null, zero: 0, gates: [] };
// LAND: window.FORT_LAND; zero: the zero of the page above sea level
function fortPrep(LAND, gates, zero) {
  const L = decodeLand(LAND);
  // the edge of the yard under the end of the bridge lies up to 0.15 m over its planks: down under them and the sill
  for (const g of gates) if (g.deck) { const top = gateLevel(g, g.deck[0][0]) - 0.07; for (let k = 0; k < L.nv; k++) { if (L.H[k] <= top || L.H[k] > top + 0.4 || Math.hypot(L.X[k] - g.f[0], L.Z[k] - g.f[1]) > g.far) continue; const [s, d] = deckAt(g, ...lmL(g.f, L.X[k], L.Z[k])); if (s < g.quay[2][0] + 3 && s > quayAt(g, d) - BRIDGE.SILL && d < g.rail + 0.3 && d > deckLeft(g, s) - 0.3) L.H[k] = top; } }
  Object.assign(FS, { land: landIndex(L), zero, gates });
}
// the relief itself, without the passages under it and the bridge over it; NaN where the ground of the city goes on
const landY = (x, z) => FS.land ? FS.land.at(x, z) - FS.zero : NaN;
/* What bears a body at (x, z), NaN where the ground of the city does. In the passage of a gate and under the bridge there
   are two such heights, one over the other: y, the height one asks from, tells which; without it the floor and the deck */
function fortY(x, z, y = null) {
  const L = FS.land; if (!L || x < L.x0 || x > L.x1 || z < L.z0 || z > L.z1) return NaN;
  for (const g of FS.gates) {
    const dx = x - g.f[0], dz = z - g.f[1]; if (dx * dx + dz * dz > g.far * g.far) continue;
    const u = dx * g.f[2] + dz * g.f[3], v = dz * g.f[2] - dx * g.f[3], s = Math.abs(v);
    if (u >= -g.a && u <= g.a2) {
      if (s < gateHalf(g, u)) { const h = gateLevel(g, u) - FS.zero; if (y == null || y < h + gateVault(g, u, v)) return h; }
      if (g.house && u > g.house[0] && s < g.house[2]) return g.roof[0] - (g.roof[0] - g.roof[1]) * s / g.house[2] - FS.zero;
    } else if (g.deck && u < 0) { const h = deckY(g, u, v); if (h === h && (y == null || y > h - 0.6)) return h; }
  }
  return L.at(x, z) - FS.zero;
}

/* ---- the walls ----
   The retaining walls in pieces of 3 m or so: ax, az, bx, bz, the line; la, lb its foot and ha, hb its top at the two ends;
   nx, nz the unit normal to the low side; s: how far along its wall the piece begins; kon: how far along a wing of the
   Konstantin gate (0 … 1), else null. The openings of the gates are left out: portal, of the pieces beside one, the gate. */
// a piece whose top falls under its foot before its end: there it is a wall of the other side, as a piece of its own
function uncross(p) {
  const a = p.ha - p.la, b = p.hb - p.lb; if (a * b >= 0 || Math.min(a, b) > -0.1) return [p];
  const t = a / (a - b), x = p.ax + (p.bx - p.ax) * t, z = p.az + (p.bz - p.az) * t, h = p.la + (p.lb - p.la) * t, one = { ...p, bx: x, bz: z, lb: h, hb: h, len: p.len * t }, two = { ...p, ax: x, az: z, la: h, ha: h, len: p.len * (1 - t) };
  const turned = q => ({ ...q, ax: q.bx, az: q.bz, bx: q.ax, bz: q.az, la: q.hb, lb: q.ha, ha: q.lb, hb: q.la, nx: -q.nx, nz: -q.nz });
  return a < 0 ? [turned(one), two] : [one, turned(two)];
}
function fortWallPieces() {
  const out = [], from = new Map(), key = (x, z) => Math.round(x * 16) * 1e6 + Math.round(z * 16);
  for (const w of FS.land.walls) {
    const mx = (w.ax + w.bx) / 2, mz = (w.az + w.bz) / 2; let portal = null, open = false;
    for (const g of FS.gates) { const [u, v] = lmL(g.f, mx, mz), s = Math.abs(v), out = Math.abs(u + g.a) < 0.4, inn = Math.abs(u - g.a2) < 0.4; if ((out || inn) && s < g.W + 0.6) { portal = g; if (s < g.pw + 0.1) open = true; } }
    if (open) continue;
    const q = konWing(mx, mz), p = { ax: w.ax, az: w.az, bx: w.bx, bz: w.bz, la: w.la - FS.zero, lb: w.lb - FS.zero, ha: w.ha - FS.zero, hb: w.hb - FS.zero, nx: w.nx, nz: w.nz, len: Math.hypot(w.bx - w.ax, w.bz - w.az), s: -1, kon: q ? q.t : null, portal };
    for (const w of uncross(p)) { out.push(w); const k = key(w.ax, w.az); if (!from.has(k)) from.set(k, []); from.get(k).push(w); }
  }
  const next = p => (from.get(key(p.bx, p.bz)) || []).find(q => q.s < 0 && q.nx * p.nx + q.nz * p.nz > 0.5), has = new Set();
  for (const p of out) for (const q of from.get(key(p.bx, p.bz)) || []) if (q.nx * p.nx + q.nz * p.nz > 0.5) has.add(q);
  for (const heads of [true, false]) for (let p of out) { if (p.s >= 0 || (heads && has.has(p))) continue; let s = 0; for (; p; p = next(p)) { p.s = s; s += p.len; } }
  return out;
}
/* What stops a body at the works: [x1, z1, x2, z2, half its thickness, its top, its foot]. A body whose feet are over the
   top passes (off the edge of a rampart one falls), one whose head is under the foot does too (under the bridge). The
   retaining walls too tall to step up; of a gate the sides of its passage; the house of the Nicholas gate and the rails of
   its bridge; the walls of the Konstantin cut */
function fortStops() {
  const out = [], add = (f, u0, v0, u1, v1, r, top, foot = -Infinity) => out.push([...lmW(f, u0, v0), ...lmW(f, u1, v1), r, top, foot]);
  for (const w of fortWallPieces()) if (Math.max(w.ha - w.la, w.hb - w.lb) > 1) out.push([w.ax - w.nx * 0.12, w.az - w.nz * 0.12, w.bx - w.nx * 0.12, w.bz - w.nz * 0.12, 0.2, Math.min(w.ha, w.hb) - 0.25, -Infinity]);
  const over = (f, u, v) => landY(...lmW(f, u, v)) - 0.4;   // the ground over the side of a passage
  for (const g of FS.gates) for (const s of [-1, 1]) {
    const f = g.f, u1 = g.house ? g.house[0] : g.a2, U = [-g.a, ...(g.hall ? [g.hall[0]] : []), u1];
    for (let i = 0; i + 1 < U.length; i++) { const w = s * gateHalf(g, U[i] + 0.1), n = Math.ceil((U[i + 1] - U[i]) / 3); for (let k = 0; k < n; k++) { const a = U[i] + (U[i + 1] - U[i]) * k / n, b = U[i] + (U[i + 1] - U[i]) * (k + 1) / n; add(f, a, w, b, w, 0.1, over(f, (a + b) / 2, w + s * 0.3)); } }
    if (g.hall) add(f, g.hall[0], s * g.pw, g.hall[0], s * g.hall[1], 0.1, over(f, g.hall[0], s * g.pw));
    if (!g.house) continue;
    const eaves = g.roof[1] - FS.zero - 0.2, [h0, h1, hw] = g.house;
    const w = gateHalf(g, h1); add(f, h0, s * w, h1, s * w, 0.1, eaves); add(f, h1 - 0.1, s * w, h1 - 0.1, s * hw, 0.2, eaves); add(f, h0, s * (hw - 0.1), h1, s * (hw - 0.1), 0.2, eaves);
  }
  for (const g of FS.gates) if (g.deck) { const dy = gateLevel(g, 0) - FS.zero; for (const [a, b] of deckRails(g)) add(g.f, ...deckUV(g, ...a), ...deckUV(g, ...b), 0.15, dy + 1.2, dy - 0.4); }
  { const { at, dir: [ux, uz], half, lvl } = OUTWORK.gate, y = lvl - FS.zero, P = (u, v) => [at[0] + ux * u - uz * v, at[1] + uz * u + ux * v];   // the piers and the open leaves of the yard at the end of the bridge, its rails
    for (const q of [-1, 1]) { out.push([...P(-0.05, q * half), ...P(0.05, q * half), 0.74, y + 4.4, -Infinity], [...P(0.6, q * (half - 0.86)), ...P(1.7, q * (half - 0.86)), 0.06, y + 2.5, -Infinity]); }
    for (const R of OUTWORK.rails) for (let i = 0; i + 1 < R.length; i++) out.push([...R[i], ...R[i + 1], 0.1, landY(...R[i]) + 1.2, -Infinity]); }
  for (const { sg, uo, ui } of KON.sides) for (let k = 0; k < 7; k++) { const a = uo + (ui - uo) * k / 7, b = uo + (ui - uo) * (k + 1) / 7; add(KON.f, a, sg * (KON.pw + 0.1), b, sg * (KON.pw + 0.1), 0.2, over(KON.f, (a + b) / 2, sg * (KON.pw + 0.4))); }
  return out;
}
// a point within the house of a gate, beside the passage: masonry
const inGateHouse = (x, z) => FS.gates.some(g => { if (!g.house) return false; const [u, v] = lmL(g.f, x, z), s = Math.abs(v); return u > g.house[0] && u < g.house[1] && s > gateHalf(g, u) && s < g.house[2]; });
/* the ways through the gates for the routes of the bots, whose cells of 4 m are too coarse for a passage: points along the
   axis with its direction, from the far end of the causeway or the bridge over the moat into the town */
function gateWays() {
  const out = [], line = (f, u0, v0, u1, v1, w) => { const L = Math.hypot(u1 - u0, v1 - v0), n = Math.ceil(L / 7), A = lmW(f, u0, v0), B = lmW(f, u1, v1), nx = (B[0] - A[0]) / L, nz = (B[1] - A[1]) / L; for (let k = 0; k <= n; k++) out.push({ x: A[0] + (B[0] - A[0]) * k / n, z: A[1] + (B[1] - A[1]) * k / n, nx, nz, w }); };
  for (const g of FS.gates) {
    if (g.deck) { const [[d0, e0], [d1, e1]] = g.deck; line(g.f, d0 - 4, e0, d1, e1, 2 * g.pw); line(g.f, d1 + 4, 0, g.a2 + 5, 0, 2 * g.pw); }
    else line(g.f, -g.a - 8, 0, (g.cut || g.a2) + 5, 0, 2 * g.pw);
  }
  line(KON.f, KON.sides[1].uo - 5, 0, KON.sides[0].ui + 5, 0, 2 * KON.pw);
  return out;
}

export { BRIDGE, FS, OUTWORK, deckAt, deckLeft, deckRails, dropsOf, fortPond, fortPrep, fortStops, fortWallPieces, fortY, fss, gateLevel, gateWays, gatesOf, inFort, inGateHouse, isCasemate, isGate, landY, noHouse, onBridge, quayAt };
