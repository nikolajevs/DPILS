import { STATE } from '../core/state.js';
import { PB, hb, offsetRing, pick, rnd, sh } from '../core/util.js';
import { OPENING, OPEN_W, PLINTH } from '../render/plinth-glsl.js';
import { inBuilding, onCarriage } from '../world/data.js';
import { groundSeen } from '../world/ground.js';
import { terrainH } from '../world/terrain.js';
import { walkH } from '../world/walkgrid.js';
import { KIT } from './kit.js';

/* ---------- the plinths ----------
   After the street photographs of the city (Mapillary 2016–2024): grey cement render under the Soviet brick houses,
   panels of gravel concrete under the blocks, painted render with a moulding or field stones under the old town and the
   timber houses, granite slabs under what was built or renovated lately; over it a ledge (sheet iron, cement, a course
   of brick, a board), in it the vents and the windows of the cellar, and along its foot a strip of concrete.
   - The face (plinthFace) is part of the walls: a quad of the facade material (src/render/plinth-glsl.js), so it costs no
     call and no vertex more than the plain one it took the place of.
   - The openings (plinthOpenings) are quads of the same material, their recess drawn by the shader.
   - The ledge (plinthLedge) and the strip (plinthApron) are drawn right round the eye only (near-parts.js), with the
     pen N of kit.js; the strip breaks off at steps, gates, passages, roads and other houses. */
const CEMENT = PB(['#b3afa6', '#a5a198', '#bcb6aa', '#ada79a', '#9d9a92']), CONCRETE = PB(['#b5b0a6', '#a8a49b', '#bdb7ab', '#aca79c']), GRANITE = PB(['#c2bfbc', '#d0c6ba', '#a3a3a7', '#d3b8a8']);
const PAINTED = PB(['#a3b0a7', '#bfab96', '#b0aba1', '#b59d92', '#cec6b6', '#9ca2a6']), STONE = PB(['#e6e0d6', '#d6d0c6', '#efe8dc']);
const SHEET = PB(['#8f9497', '#7b8083', '#6a4636', '#5b5f61', '#8a8d8c']), BOARD = PB(['#6f6353', '#8a8272', '#5c5247']), SLAB = PB(['#a8a49b', '#9b978e', '#b1aca1']);

/* What the plinth of a house is: k — the material, c — its colour, ledge — [kind, how far out, colour] or null, cellar —
   the kind of its windows and the share of the bays that have one, vent — the kind of its vents and one in how many bays,
   apron — the width of the strip or 0. row: the style of the house (src/world/palette.js), series: a standard block */
function plinthOf(id, row, floors, tint, small = false) {
  const r = q => rnd(id, 600 + q), old = row <= 1, P = { id, k: PLINTH.cement, c: pick(CEMENT, id, 601), ledge: null, cellar: null, vent: null, apron: 0, slab: pick(SLAB, id, 602) };
  if (small) return P;
  const iron = ['iron', 0.05, pick(SHEET, id, 603)], cement = () => ['cement', 0.045, sh(P.c, 1.04)];
  if (old) {
    const t = r(4);
    if (row === 1 && t < 0.4 || row === 0 && t < 0.12) { P.k = PLINTH.stone; P.c = pick(STONE, id, 605); P.ledge = r(6) < 0.5 ? ['brick', 0.04, row === 1 ? tint : hb('#a5614c')] : cement(); }
    else if (row === 1 && t < 0.6) { P.k = PLINTH.red; P.c = sh(tint, 0.92); P.ledge = ['brick', 0.05, tint]; }
    else { if (t < 0.85) P.c = pick(PAINTED, id, 605); P.ledge = r(6) < 0.7 ? ['mould', 0.07, sh(P.c, 1.08)] : iron; }
    if (r(7) < 0.55) P.cellar = [r(8) < 0.5 ? OPENING.window : r(8) < 0.8 ? OPENING.bars : OPENING.cover, 0.75]; else P.vent = [OPENING.louvre, 2];
    if (r(9) < 0.3) P.apron = 0.6;
  } else if (row === 5) {
    const t = r(4);
    if (t < 0.38) { P.k = PLINTH.stone; P.c = pick(STONE, id, 605); } else if (t < 0.52) { P.k = r(5) < 0.5 ? PLINTH.red : PLINTH.white; P.c = P.k === PLINTH.red ? hb('#c07a62') : hb('#d2cdc2'); }
    P.ledge = r(6) < 0.7 ? ['board', 0.07, pick(BOARD, id, 606)] : iron; P.vent = [r(8) < 0.5 ? OPENING.holes : OPENING.louvre, 2];
    if (r(9) < 0.4) P.apron = 0.5;
  } else if (row === 4) {
    const t = r(4);
    if (t < 0.45) { P.k = PLINTH.slabs; P.c = pick(GRANITE, id, 605); } else if (t < 0.8) P.c = pick(PAINTED, id, 605);
    P.ledge = r(6) < 0.8 ? iron : null; if (r(7) < 0.35) P.cellar = [OPENING.window, 0.4]; else P.vent = [OPENING.louvre, 3];
    if (r(9) < 0.75) P.apron = 0.6;
  } else if (row === 6) { P.k = PLINTH.panel; P.c = pick(CONCRETE, id, 605); P.ledge = r(6) < 0.3 ? cement() : null; if (r(9) < 0.5) P.apron = 0.8; }
  else {   // Soviet brick (2) and panels (3), the sheds of blocks (7)
    if (row === 3) { P.k = PLINTH.panel; P.c = pick(CONCRETE, id, 605); }
    P.ledge = row === 3 ? cement() : r(6) < 0.4 ? ['brick', 0.035, tint] : r(6) < 0.75 ? iron : cement();
    if (floors >= 3 && r(7) < 0.45) P.cellar = [r(8) < 0.45 ? OPENING.window : r(8) < 0.7 ? OPENING.bars : OPENING.cover, 0.5]; else P.vent = [r(8) < 0.6 ? OPENING.louvre : OPENING.holes, 2];
    if (floors >= 2 && r(9) < 0.9 || r(9) < 0.4) P.apron = 0.7 + 0.25 * r(10);
  }
  return P;
}
// the height of a vertex of a house over the ground there (STATE.GBC lifts it: src/core/geometry.js)
const over = (x, y, z) => y + (STATE.GBC ? STATE.GBC(x, y, z) : 0);
const level = g => g && ((x, y, z) => g(x, 1, z));   // GBC of what stands on the house even where it hangs under its level

/* A wall of the plinth, from (x1, z1) to (x2, z2) at its foot and from (X1, Z1) to (X2, Z2) at the height y1; s0: how far
   along the wall it begins, m; sd: the seed of the house, 0…255 */
function plinthFace(b, P, sd, x1, z1, x2, z2, X1, Z1, X2, Z2, y1, nx, nz, s0 = 0, y0 = 0) {
  if (b.sink) return;
  const s1 = s0 + Math.hypot(x2 - x1, z2 - z1), v1 = over(x1, y0, z1) - over(x1, y1, z1), v2 = over(x2, y0, z2) - over(x2, y1, z2);
  const A = b.vert(x1, y0, z1, nx, 0, nz, P.c, s0, v1, P.k, sd, 0), B = b.vert(x2, y0, z2, nx, 0, nz, P.c, s1, v2, P.k, sd, 0);
  const C = b.vert(X2, y1, Z2, nx, 0, nz, P.c, s1, 0, P.k, sd, 0), D = b.vert(X1, y1, Z1, nx, 0, nz, P.c, s0, 0, P.k, sd, 0);
  if ((z1 - z2) * nx + (x2 - x1) * nz > 0) { b.tri(A, B, C); b.tri(A, C, D); } else { b.tri(A, C, B); b.tri(A, D, C); }
}
/* The openings of a wall in n bays: gaps — [from, to] along it where there is a door; wo — how far the wall over the
   plinth sank. The higher the plinth stands over the ground there, the taller the window; none where it would be cut. */
function plinthOpenings(b, P, wall, x1, z1, x2, z2, nx, nz, y1, n, gaps = null, wo = 0) {
  if (b.sink || !P.cellar && !P.vent) return;
  const L = Math.hypot(x2 - x1, z2 - z1), tx = (x2 - x1) / L, tz = (z2 - z1) / L, turn = tx * nz - tz * nx < 0 ? -1 : 1;   // +1: from the first corner to the second runs to the right as one looks at the wall
  if (L < 2.2) return;
  const g0 = STATE.GBC; STATE.GBC = level(g0);
  for (let k = 0; k < n; k++) {
    const r = rnd(P.id, 700 + wall * 37 + k), s = L * (k + 0.5) / n, x = x1 + tx * s, z = z1 + tz * s, high = over(x, y1, z);   // the top of the plinth over the ground
    let kind = 0, h = 0;
    if (P.cellar && r < P.cellar[1] && high > 0.6 && L / n > 1.5) { kind = P.cellar[0]; h = Math.min(kind === OPENING.window || kind === OPENING.bars ? 0.52 : 0.46, high - 0.22); }
    else if (P.vent ? (k + (P.id + wall) % P.vent[1]) % P.vent[1] === 0 : r > 0.85) { kind = P.vent ? P.vent[0] : OPENING.louvre; h = Math.min(kind === OPENING.holes ? 0.2 : 0.27, high - 0.16); if (h < 0.13) continue; }
    if (!kind) continue;
    const w = OPEN_W[kind - OPENING.window] / 2; if (s < w + 0.25 || s > L - w - 0.25 || gaps && gaps.some(([a, e]) => s + w > a - 0.7 && s - w < e + 0.7)) continue;
    const yT = y1 - (h > 0.3 ? 0.1 : 0.12), yB = yT - h, foot = Math.min(y1 - 0.1, y1 - high - 0.25), at = y => 0.012 - wo * Math.max(0, (y - foot) / (y1 - foot));   // out of the face, which leans back to the wall
    const c = P.k === PLINTH.stone ? hb('#9a958b') : P.k === PLINTH.slabs ? hb('#6f6d6a') : P.c, sd = Math.floor(rnd(P.id, 900 + wall * 31 + k) * 255), hc = Math.round(h * 100);
    const v = (u, y) => b.vert(x + tx * (u - w) * turn + nx * at(y), y, z + tz * (u - w) * turn + nz * at(y), nx, 0, nz, c, u, y - yB, kind, sd, hc);
    const A = v(0, yB), B = v(2 * w, yB), C = v(2 * w, yT), D = v(0, yT); b.tri(A, B, C); b.tri(A, C, D);
  }
  STATE.GBC = g0;
}
/* The ledge along a wall, over the parts [from, to] of it: d — where the wall over it stands (behind the outline: negative),
   e0, e1 — whether its first and its second end is an outer corner, where it runs on to meet the next one */
function plinthLedge(N, P, x1, z1, x2, z2, nx, nz, y, d, parts, e0, e1) {
  if (N.off || !P.ledge) return;
  const [kind, out, c] = P.ledge, L = Math.hypot(x2 - x1, z2 - z1), flip = (x2 - x1) * nz - (z2 - z1) * nx < 0, g0 = STATE.GBC; STATE.GBC = level(g0);
  if (flip) N.on(x2, z2, nx, nz); else N.on(x1, z1, nx, nz);
  for (const [a, b] of parts) {
    const c0 = a < 0.01, c1 = b > L - 0.01, p = a - (c0 && e0 ? out : 0), q = b + (c1 && e1 ? out : 0), s0 = flip ? L - q : p, s1 = flip ? L - p : q;
    const ends = [[flip ? !c1 : !c0, s0, 'left'], [flip ? !c0 : !c1, s1, 'right']];
    const drip = (o, yT, yF, h) => {   // a sloping top from the wall at yT to the edge at yF, the edge h high, the underside
      N.quad([s0, o, yF], [s1, o, yF], [s1, d, yT], [s0, d, yT], [0, 0.35, 0.94], [s0 * 0.5, s1 * 0.5, 0, 0.1]); N.front(s0, s1, yF - h, yF, o, s0 * 0.5, s1 * 0.5, 0.3, 0.3 + h); N.under(s0, s1, Math.min(d, -0.02), o, yF - h, s0 * 0.5, s1 * 0.5, 0.2, 0.25);
      for (const [open, s, side] of ends) if (open) N[side](d, o, yF - h, yF, s, 0, 0.05, 0.3, 0.3 + h);
    };
    if (kind === 'iron') { N.plain(c, 0.45, 0.4); drip(out, y + 0.035, y + 0.004, 0.028); }
    else if (kind === 'board') { N.plain(c, 0.8); drip(out, y + 0.045, y + 0.012, 0.03); }
    else if (kind === 'cement') { N.use(KIT.conc, c); drip(out, y + 0.03, y, 0.06); }
    else if (kind === 'brick') { N.use(KIT.brick, sh(c, 0.88)).box(s0, s1, d, out, y - 0.07, y + 0.004, 'FTD', [2, 1], 0.1, 0.07); for (const [open, s, side] of ends) if (open) N[side](d, out, y - 0.07, y + 0.004, s, 0, 0.05, 0.07, 0.14); }
    else { N.plain(c, 0.88); drip(out, y + 0.06, y + 0.015, 0.045); N.plain(sh(c, 0.93), 0.9); N.front(s0, s1, y - 0.075, y - 0.03, out * 0.55); N.under(s0, s1, -0.01, out * 0.55, y - 0.075); }
  }
  STATE.GBC = g0;
}
/* The strip of concrete along the foot of the walls of a ring: the edges it runs along, m pieces to each, in the frame
   of the wall seen from outside (s from its second corner, as the pen counts; o0, o1: where the outer edge begins and
   ends in it). */
function apronEdges(P, ring) {
  const q = offsetRing(ring, P.apron), n = ring.length >> 1, out = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = ring[2 * i], az = ring[2 * i + 1], bx = ring[2 * j], bz = ring[2 * j + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.4) continue;
    const nx = (bz - az) / L, nz = -(bx - ax) / L, S = (x, z) => (x - bx) * nz - (z - bz) * nx, o1 = S(q[2 * i], q[2 * i + 1]), o0 = S(q[2 * j], q[2 * j + 1]);
    if (o1 - o0 >= 0.3) out.push({ i, L, x: bx, z: bz, nx, nz, o0, o1, m: Math.max(1, Math.ceil(L / 2.8)) });   // else an inner corner took it all
  }
  return out;
}
/* How far under the heights of the terrain the ground is drawn at the ends of its pieces, cm: its triangles are coarser
   and lie up to 0.35 m off them, and a strip on the heights stood over the grass like a kerb. Known while the city is being
   built only (groundSeen), so the house keeps them for plinthApron. */
function apronFeet(P, ring) {
  const out = [];
  for (const { x, z, nx, nz, o0, o1, m } of apronEdges(P, ring)) for (let k = 0; k <= m; k++) {
    const o = o0 + (o1 - o0) * k / m, X = x + nz * o + nx * P.apron, Z = z - nx * o + nz * P.apron; out.push(Math.max(-35, Math.min(35, Math.round((groundSeen(X, Z) - terrainH(X, Z)) * 100))));
  }
  return Int8Array.from(out);
}
/* The strip itself. shut(i, s0, s1): whether there is none between s0 and s1 of the edge i (a gate, a passage). It
   follows the ground, a few centimetres over it; by a sidewalk that comes up to the wall or passes within half a metre of
   it, it lies on the level of that one and reaches to its edge: the ground between the two is drawn up to 0.2 m higher than
   the sidewalk, and a strip on it hung over the paving. Its edge ends at the ground: that one writes no depth, and what
   goes on under it shows through down to the depth grid (ground.js). */
function plinthApron(N, P, ring, feet, shut = null) {
  if (N.off || !P.apron) return;
  const g0 = STATE.GBC, a = P.apron, n = ring.length >> 1, E = new Map(); STATE.GBC = null; let f = 0;
  for (const e of apronEdges(P, ring)) {
    const { i, L, x, z, nx, nz, o0, o1, m } = e, at = (s, d) => [x + nz * s + nx * d, z - nx * s + nz * d];
    const Q = [], H = [], U = [], D = [];   // the ends of the pieces, their heights; of the pieces: the sidewalk by it (null: no strip), how far out it reaches
    for (let k = 0; k <= m; k++) { Q.push([L * k / m, o0 + (o1 - o0) * k / m]); H.push(feet[f++] / 100); }
    for (let k = 0; k < m; k++) {
      const s0 = Q[k][0], s1 = Q[k + 1][0], s = (s0 + s1) / 2, by = Math.max(walkH(...at(s, a + 0.25)), walkH(...at(s, a + 0.5))), h = Math.max(by, walkH(...at(s, 0.15 * a)), walkH(...at(s, 0.6 * a)));
      const no = shut && shut(i, L - s1, L - s0) || h > 0.2 || onCarriage(...at(s, 1.1 * a)) || inBuilding(...at(s, 0.6 * a)) || inBuilding(...at(s, 1.1 * a));
      let d = a; if (!no && by > 0) while (d < a + 0.5 && walkH(...at(s, d)) === 0) d += 0.05;
      U.push(no ? null : h); D.push(d);
    }
    for (let k = 0; k <= m; k++) H[k] = U[k] || U[k - 1] || H[k];   // an end belongs to both its pieces
    E.set(i, { ...e, Q, H, U, W: H.map((_, k) => Math.max(D[k] || a, D[k - 1] || a)) });
  }
  // where the strips of two walls meet: d out of the wall e and as far out of its neighbour o as that one reaches (null: a corner too flat or too sharp for it)
  const meet = (e, o, d, end) => {
    if (!o) return null;
    const ms = o.nx * e.nz - o.nz * e.nx, md = o.nx * e.nx + o.nz * e.nz; return Math.abs(ms) < 0.2 || md < -0.65 ? null : (o.W[end ? 0 : o.m] - md * d) / ms;
  };
  for (const e of E.values()) {
    const { i, L, Q, H, U, W, m, o0, o1 } = e, c0 = meet(e, E.get((i + 1) % n), W[0], 0), c1 = meet(e, E.get((i + n - 1) % n), W[m], 1);
    if (c0 !== null) Q[0][1] = c0; if (c1 !== null) Q[m][1] = L + c1;
    N.on(e.x, e.z, e.nx, e.nz);
    for (let k = 0; k < m; k++) {
      if (U[k] === null) continue;
      const [s0, p0] = Q[k], [s1, p1] = Q[k + 1], a0 = W[k], a1 = W[k + 1], h0 = H[k], h1 = H[k + 1], i0 = h0 + 0.085, i1 = h1 + 0.085, y0 = h0 + 0.045, y1 = h1 + 0.045, u0 = s0 / 2, u1 = s1 / 2;
      N.use(KIT.conc, sh(P.slab, 0.94 + 0.12 * rnd(P.id, 800 + i * 13 + k)));
      N.quad([p0, a0, y0], [p1, a1, y1], [s1, -0.02, i1], [s0, -0.02, i0], [0, 0.05, 1], [u0, u1, 0.05, 0.05 + a]);
      N.quad([p0, a0, h0 - 0.02], [p1, a1, h1 - 0.02], [p1, a1, y1], [p0, a0, y0], [0, 1, 0], [u0, u1, 0, 0.07]);
      if (k === 0 ? o0 >= -0.01 : U[k - 1] === null) N.quad([s0, -0.02, h0 - 0.02], [p0, a0, h0 - 0.02], [p0, a0, y0], [s0, -0.02, i0], [-1, 0, 0], [0, a / 2, 0, 0.07]);
      if (k === m - 1 ? o1 <= L + 0.01 : U[k + 1] === null) N.quad([p1, a1, h1 - 0.02], [s1, -0.02, h1 - 0.02], [s1, -0.02, i1], [p1, a1, y1], [1, 0, 0], [0, a / 2, 0, 0.07]);
    }
  }
  STATE.GBC = g0;
}

export { apronFeet, plinthApron, plinthFace, plinthLedge, plinthOf, plinthOpenings };
