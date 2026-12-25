import { edgeN, offsetRing, pip, triangulate } from '../core/util.js';
import { WALL_T } from '../buildings/warehouses.mjs';
import { terrainH } from '../world/terrain.js';
import { BR, P } from './fuel-brands.js';
import { FK } from './fuel-material.js';
import { K, Pen, level, quad } from './fuel-mesh.js';
import { KERB, PUMP, SHOP } from './fuel-plan.mjs';
import { SG, TOTEM } from './fuel-signs.js';

/* ---------- the parts of a filling station (fuel.js puts them together; the looks: fuel-brands.js) ----------
   canopy, island, shop, wash, stand, fence: what is seen from afar, one mesh for the city; details(): the hoses, the grips,
   the lamps on the walls, the pipes, the bottles, built near the eye only. All of it stands over the level its caller has set
   (fuel-mesh.js level). */
const LENS = K('#ffffff', FK.lamp, 0.9), WHITE = P('#eceeed'), STEEL = K('#a9adb0', FK.metal, 0.35), IRON = P('#7f868b', 0.45), DARK = P('#24272a', 0.5), BLACK = P('#101214', 0.55), RUBBER = P('#17181a', 0.7), CONC = K('#a9a69e', FK.conc), DECK = K('#6e7072', FK.roof), RED = P('#c4161c', 0.35), YELLOW = P('#e3b51c', 0.5), FAR = K('#ffffff', FK.far);
const ringPen = (B, r, i) => { const n = r.length >> 1, j = (i + 1) % n, [nx, nz, L] = edgeN(r, i), q = L || 1; return Object.assign(new Pen(B, r[2 * i], r[2 * i + 1], (r[2 * j] - r[2 * i]) / q, (r[2 * j + 1] - r[2 * i + 1]) / q, nx, nz), { L }); };
// the tightest box round an outline, along one of its edges: { ux, uz (its long side), at(u, v), u0 … v1 }
function boxOf(r) {
  let best = null; const n = r.length >> 1;
  for (let i = 0; i < n; i++) {
    const [nx, nz, len] = edgeN(r, i); if (len < 0.8) continue; const tx = -nz, tz = nx; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (let k = 0; k < n; k++) { const u = r[2 * k] * tx + r[2 * k + 1] * tz, v = r[2 * k] * nx + r[2 * k + 1] * nz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    if (!best || (u1 - u0) * (v1 - v0) < best.A) best = { A: (u1 - u0) * (v1 - v0), ux: tx, uz: tz, vx: nx, vz: nz, u0, u1, v0, v1 };
  }
  const b = best; if (b.v1 - b.v0 > b.u1 - b.u0) [b.ux, b.uz, b.vx, b.vz, b.u0, b.u1, b.v0, b.v1] = [b.vx, b.vz, b.ux, b.uz, b.v0, b.v1, b.u0, b.u1];
  b.at = (u, v) => [b.ux * u + b.vx * v, b.uz * u + b.vz * v]; b.uv = (x, z) => [x * b.ux + z * b.uz, x * b.vx + z * b.vz]; return b;
}
// an outline filled at the height y, facing up or down; the pattern lies in the frame uv(x, z)
function fill(B, ring, y, up, k, uv, holes = []) {
  const { flat, tris } = triangulate([Float32Array.from(ring), ...holes]), v = B.v, n = [0, up ? 1 : -1, 0];
  for (let i = 0; i < flat.length; i += 2) { const [a, b] = uv(flat[i], flat[i + 1]); B.vert(flat[i], y, flat[i + 1], ...n, k.c, a, b, ...k.i); }
  for (let i = 0; i < tris.length; i += 3) B[up ? 'triUp' : 'triDown'](v + tris[i], v + tris[i + 1], v + tris[i + 2]);
}
/* a band round an outline from y0 to y1, standing out o0 at its foot and o1 at its top; turn: the ribs lie level;
   inward: seen from inside the outline */
function hoop(B, ring, y0, y1, o0, o1, k, turn = false, inward = false, on = () => k) {
  const A = o0 ? offsetRing(ring, o0) : ring, C = o1 ? offsetRing(ring, o1) : ring, n = ring.length >> 1, sg = inward ? -1 : 1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [nx, nz, L] = edgeN(ring, i), q = on(i); if (L < 0.03 || !q) continue; const h = Math.hypot(y1 - y0, o1 - o0) || 1, ny = -(o1 - o0) / h, c = (y1 - y0) / h, T = [[0, y0], [L, y0], [L, y1], [0, y1]];
    quad(B, [[A[2 * i], y0, A[2 * i + 1]], [A[2 * j], y0, A[2 * j + 1]], [C[2 * j], y1, C[2 * j + 1]], [C[2 * i], y1, C[2 * i + 1]]], [nx * c * sg, ny * sg, nz * c * sg], turn ? T.map(([a, b]) => [b, a]) : T, q);
  }
}
// a level ring between two offsets of an outline
function rim(B, ring, o0, o1, y, up, k) {
  const A = offsetRing(ring, o0), C = offsetRing(ring, o1), n = ring.length >> 1;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, [, , L] = edgeN(ring, i); if (L < 0.03) continue; quad(B, [[A[2 * i], y, A[2 * i + 1]], [A[2 * j], y, A[2 * j + 1]], [C[2 * j], y, C[2 * j + 1]], [C[2 * i], y, C[2 * i + 1]]], [0, up ? 1 : -1, 0], [[0, o0], [L, o0], [L, o1], [0, o1]], k); }
}

/* ---- the canopy: its edge in the bands of the brand, the name on the free sides, the underside with its lamps, the deck
   behind the parapet ---- */
function canopy(B, c, A, st, lamp) {
  const r = Float32Array.from(c.ring), n = r.length >> 1, { H, T } = c, lean = c.gas ? 0 : A.lean || 0, E = boxOf(r), sign = c.gas ? ['autogaze', '#1f9e47', 0.26, 0.4, 0.03] : A.sign, sides = [];
  for (let i = 0; i < n; i++) { const W = ringPen(B, r, i), [mx, , mz] = W.p(W.L / 2, 1.4, 0), free = !st.shops.some(p => pip(mx, mz, p.outer)); sides.push({ i, W, len: W.L, long: Math.abs(W.ux * E.ux + W.uz * E.uz) > 0.7, free }); }
  const named = sides.filter(e => e.free && e.len > (c.gas ? 3 : 5)).sort((a, b) => b.len - a.len).slice(0, c.gas ? 2 : 4); for (const e of named) e.sign = true;
  const rows = sides.map(e => A.fascia(e)), cuts = [...new Set(rows.flatMap(q => q.flatMap(([a, b]) => [a, b])))].sort((a, b) => a - b);
  for (let m = 0; m + 1 < cuts.length; m++) { const mid = (cuts[m] + cuts[m + 1]) / 2, of = i => rows[i].find(q => q[0] < mid && q[1] > mid), turn = !!of(0)?.[3]; hoop(B, r, H + T * cuts[m], H + T * cuts[m + 1], lean * cuts[m], lean * cuts[m + 1], WHITE, turn, false, i => of(i)?.[2]); }
  const cap = P('#c3c6c7', 0.4); rim(B, r, lean, lean - 0.16, H + T, true, cap); hoop(B, r, H + T * 0.6, H + T, lean - 0.16, lean - 0.16, cap, false, true); fill(B, offsetRing(r, lean - 0.16), H + T * 0.6, true, DECK, E.uv); fill(B, r, H, false, A.soffit, E.uv);
  if (sign) {
    const [name, tint, h, mid, deep, over] = sign;
    for (const e of named) { const hh = Math.min(h, (e.len - 0.8) / SG[name].a), y = H + T * mid, v = lean * mid; e.W.sign(name, e.len / 2, y - hh / 2, y + hh / 2, v, 1, { tint, glow: 0.9, deep }); if (over) for (const q of [-0.3, 0, 0.3]) e.W.box(e.len / 2 + q * hh * SG[name].a - 0.03, e.len / 2 + q * hh * SG[name].a + 0.03, -0.3, 0.02, H + T, y + hh * 0.2, DARK, 'fblr'); }
    if (name === 'viada' && A.fascia === BR.viada.fascia) for (const e of sides) if (!e.sign && e.len > 2.5) for (let k = 0; k < 3; k++) { const s = 0.7 + k * 0.42; e.W.face([[s, 0.012, H + 0.3], [s + 0.2, 0.012, H + 0.3], [s + 0.42, 0.012, H + T - 0.12], [s + 0.22, 0.012, H + T - 0.12]], [0, 1, 0], P('#cc1720', 0.35, 0.42)); }
  }
  // the lamps: flat squares let into the underside; every other one lights the ground (src/world/lamp-light.js)
  const nu = Math.max(1, Math.round((E.u1 - E.u0) / (c.gas ? 3.4 : 3.6))), nv = Math.max(1, Math.round((E.v1 - E.v0) / (c.gas ? 2.7 : 3.4))), W = new Pen(B, 0, 0, E.ux, E.uz, E.vx, E.vz), inner = offsetRing(r, -0.55);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const u = E.u0 + (E.u1 - E.u0) * (i + 0.5) / nu, v = E.v0 + (E.v1 - E.v0) * (j + 0.5) / nv, [x, z] = E.at(u, v); if (!pip(x, z, inner)) continue;
    const a = 0.3; W.box(u - a - 0.05, u + a + 0.05, v - a - 0.05, v + a + 0.05, H - 0.035, H, WHITE, 'fblrd'); W.face([[u - a, v - a, H - 0.04], [u + a, v - a, H - 0.04], [u + a, v + a, H - 0.04], [u - a, v + a, H - 0.04]], [0, 0, -1], LENS); if ((i + j) % 2 === 0) lamp(x, H - 0.1, z);
  }
}

const islandPen = (B, o) => new Pen(B, o.cx, o.cz, o.ux, o.uz);
/* ---- an island: the kerb with its round ends, the columns up to the canopy, the bodies of the pumps, the bin, the hoops ---- */
function island(B, o, A, no, c) {
  const F = islandPen(B, o), R = o.w, e = o.h - R, cap = []; for (const q of [1, -1]) for (let j = 0; j <= 8; j++) { const a = (j / 8 - 0.5) * Math.PI + (q > 0 ? 0 : Math.PI); cap.push([q * e + Math.cos(a) * R, Math.sin(a) * R]); }
  F.prism(cap, -0.7, KERB, K(A.kerb, FK.conc, 0.4), K('#b4b1a9', FK.conc)); const top = c.base + c.H - o.base, cols = o.items.filter(i => i.k === 'col'), pumps = o.items.filter(i => i.k === 'pump');
  for (const it of cols) {
    const { round, square, k, flare } = A.col, s = it.s;
    if (round) { F.lathe(s, 0, [[round + 0.07, KERB], [round + 0.07, KERB + 0.05], [round, KERB + 0.06], [round, top - (flare ? 0.34 : 0)], ...(flare ? [[round * 2.3, top - 0.05], [round * 2.3, top]] : [])], k, 18); if (flare) F.box(s - 0.55, s + 0.55, -0.55, 0.55, top - 0.05, top, WHITE, 'fblrd'); }
    else { F.box(s - square, s + square, -square, square, KERB, top, k, 'fblr'); F.box(s - square - 0.05, s + square + 0.05, -square - 0.05, square + 0.05, KERB, KERB + 0.05, IRON); }
    if (A.col.stay) for (const q of [-1, 1]) F.rod([s, q * 0.1, top - 1.3], [s, q * 1.5, top + 0.02], 0.055, k, 8);
    for (const q of [-1, 1]) { const w = round ? 0.13 : square * 0.8, v = (round || square) + 0.006; F.face([[s - w, q * v, 2.0], [s + w, q * v, 2.0], [s + w, q * v, 2.32], [s - w, q * v, 2.32]], [0, q, 0], A.cap); F.sign('n' + ((no - 1) % 8 + 1), s, 2.05, 2.27, q * (v + 0.002), q, { glow: 0.3 }); }
  }
  if (A.portal && cols.length > 1) {   // a flat frame along the island, its corners rounded, the brand of the fuel in the middle
    const [a, b] = [cols[0].s, cols[cols.length - 1].s].sort((p, q) => p - q), y1 = 3.95, w = 0.3, rr = 0.55, t = 0.11, arc = (r, sg) => Array.from({ length: 7 }, (_, i) => { const q = Math.PI / 2 * i / 6; return [(sg < 0 ? a : b) + sg * (-rr + w + Math.sin(sg < 0 ? Math.PI / 2 - q : q) * r), y1 - rr + Math.cos(sg < 0 ? Math.PI / 2 - q : q) * r]; });
    const O = [[a - w, KERB], ...arc(rr, -1), ...arc(rr, 1), [b + w, KERB]], I = [[a + w, KERB], ...arc(rr - 0.5, -1).map(([s, y]) => [Math.max(s, a + w), Math.min(y, y1 - 0.5)]), ...arc(rr - 0.5, 1).map(([s, y]) => [Math.min(s, b - w), Math.min(y, y1 - 0.5)]), [b - w, KERB]];
    for (let i = 0; i + 1 < O.length; i++) { for (const q of [-1, 1]) F.face([[O[i][0], q * t, O[i][1]], [O[i + 1][0], q * t, O[i + 1][1]], [I[i + 1][0], q * t, I[i + 1][1]], [I[i][0], q * t, I[i][1]]], [0, q, 0], A.portal); for (const [L, g] of [[O, 1], [I, -1]]) { const [p, q] = [L[i], L[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > 1e-3) F.face([[p[0], -t, p[1]], [q[0], -t, q[1]], [q[0], t, q[1]], [p[0], t, p[1]]], [-(q[1] - p[1]) / l * g, 0, (q[0] - p[0]) / l * g], A.portal); } }
    for (const q of [-1, 1]) F.sign('neste', (a + b) / 2, y1 - 0.4, y1 - 0.1, q * t, q, { glow: 0.7 });
  }
  for (const it of pumps) {
    const s = it.s, { ha, hb, ht } = it, y = KERB, side = q => q * (hb + 0.004), T = ht + KERB; it.no = no;
    F.box(s - ha + 0.03, s + ha - 0.03, -hb + 0.03, hb - 0.03, y, y + 0.09, BLACK, 'fblr'); F.box(s - ha, s + ha, -hb, hb, y + 0.09, y + 0.98, A.cab); F.box(s - ha, s + 0.06, -hb + 0.02, hb - 0.02, y + 0.98, T - 0.16, A.cab, 'fblr'); F.box(s + 0.06, s + ha, -hb + 0.07, hb - 0.07, y + 0.98, T - 0.16, DARK, 'fblr'); F.box(s - ha - 0.02, s + ha + 0.02, -hb - 0.02, hb + 0.02, T - 0.16, T, A.cap, 'fblrtd');
    for (const q of [-1, 1]) { F.sign(it.gas ? 'air' : A.plate, s - ha * 0.47, y + 0.22, y + 0.22 + (it.gas ? 0.5 : 0.6) * ha / 0.58, side(q), q, { glow: 0.25, w: it.gas ? 0.36 : 0 }); F.sign('eye', s - ha * 0.47, y + 1.42, y + 1.42 + 0.24 * ha / 0.58, side(q) - q * 0.02, q, { glow: 0.7, rough: 0.15 }); F.sign('grades', s + ha * 0.55, y + 1.72, y + 1.82, q * (hb - 0.065), q, { glow: 0.3 }); }
    if (A.over === 'num') for (const q of [-1, 1]) { F.box(s - 0.24, s + 0.24, -0.09, 0.09, T, T + 0.42, A.cap, q < 0 ? 'flrt' : 'b'); F.sign('n' + ((no - 1) % 8 + 1), s, T + 0.06, T + 0.36, q * 0.091, q, { glow: 0.8 }); }
    if (A.over === 'miles') { const x = cols[0] ? cols[0].s : s, y1 = 3.35, a = Math.min(x, s) - 0.1, b = Math.max(x, s) + 0.62; F.box(a, b, -0.09, 0.09, y1 - 0.5, y1, P('#ee7a14', 0.35, 0.4), 'fblrtd'); for (const q of [-1, 1]) F.sign('miles', (a + b) / 2, y1 - 0.45, y1 - 0.05, q * 0.092, q, { glow: 0.5 }); }
    if (A.over === 'gaze') { const x = cols[0] ? cols[0].s : s, y1 = 3.2, a = Math.min(x, s) - 0.35, b = Math.max(x, s) + 0.5; F.box(a, b, -0.16, 0.16, y1 - 0.5, y1, P('#1c4ba4', 0.35, 0.4), 'fblrtd'); for (const q of [-1, 1]) F.sign('gaze', (a + b) / 2, y1 - 0.44, y1 - 0.06, q * 0.162, q, { glow: 0.6, tint: '#ff5a3c' }); }
    if (A.over === 'prod' && !cols.length) F.box(s - 0.3, s + 0.3, -0.1, 0.1, T, T + 0.4, A.cap);
  }
  for (const it of o.items) {
    if (it.k === 'bin') { F.box(it.s - 0.2, it.s + 0.2, -0.2, 0.2, KERB, KERB + 0.86, A.bin, 'fblr'); F.box(it.s - 0.21, it.s + 0.21, -0.21, 0.21, KERB + 0.86, KERB + 1.05, DARK, 'fblrtd'); }
    if (it.k === 'hoop') { const pts = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return [it.s, -Math.cos(a) * 0.4, KERB + 0.5 + Math.sin(a) * 0.28]; }), k = i => (i % 2 ? WHITE : RED); F.rod([it.s, -0.4, 0], pts[0], 0.038, WHITE); F.rod([it.s, 0.4, 0], pts[8], 0.038, WHITE); for (let i = 0; i < 8; i++) F.rod(pts[i], pts[i + 1], 0.038, k(i >> 1)); }
  }
}
// the small things of an island: the grips in their holsters, the hoses, the terminal; the bucket, the extinguisher
const GRIPS = ['#1c9a48', '#0c6b34', '#17191c', '#1a4fa3'].map(c => P(c, 0.5));
function islandDetails(B, o, A) {
  const F = islandPen(B, o), cols = o.items.filter(i => i.k === 'col');
  for (const it of o.items) {
    if (it.k === 'pump') {
      const { s, ha, hb, ht } = it, y = KERB, n = it.gas ? 1 : 4, T = y + ht;
      for (const q of [-1, 1]) {
        const v = d => q * (hb + d);
        for (let i = 0; i < n; i++) {
          const x = s + 0.06 + (ha - 0.06) * (i + 0.5) / n, w = 0.045;
          F.box(x - w, x + w, ...(q < 0 ? [v(0), v(-0.08)] : [v(-0.08), v(0)]), y + 1.02, y + 1.12, GRIPS[i], q < 0 ? 'flrt' : 'blrt'); F.box(x - 0.02, x + 0.02, ...(q < 0 ? [v(0.05), v(-0.07)] : [v(-0.07), v(0.05)]), y + 1.12, y + 1.46, GRIPS[i]); F.rod([x, v(0.01), y + 1.44], [x, v(-0.075), y + 1.56], 0.016, STEEL, 6); F.rod([x, v(0.075), y + 1.15], [x, v(0.075), y + 1.38], 0.009, BLACK, 5); F.rod([x, v(0.075), y + 1.38], [x, v(0.02), y + 1.42], 0.009, BLACK, 5);
          const dx = 0.02 * (i - 1.5), P0 = [x, v(-0.04), T - 0.17], sag = 0.34 + 0.05 * ((i * 7) % 3); F.path([P0, [x + dx, v(0.12), T - 0.22], [x + dx * 2, v(0.2), y + 1.5], [x + dx * 3, v(0.2), y + 0.8], [x + dx * 3, v(0.17), y + sag], [x + dx * 2, v(0.12), y + sag - 0.05], [x + dx, v(0.075), y + sag + 0.08], [x, v(0.06), y + 0.8], [x, v(0.045), y + 1.13]], 0.0135, RUBBER, 6);
        }
        const a = s - ha * 0.86, b = s - ha * 0.1, f = q < 0 ? [v(0.05), v(-0.03)] : [v(-0.03), v(0.05)]; F.box(a, b, ...f, y + 1.06, y + 1.36, DARK, q < 0 ? 'flrtd' : 'blrtd'); const m = (a + b) / 2;
        F.face([[a + 0.03, v(0.052), y + 1.18], [m - 0.02, v(0.052), y + 1.18], [m - 0.02, v(0.052), y + 1.33], [a + 0.03, v(0.052), y + 1.33]], [0, q, 0], K('#9fd8e8', FK.paint, 0.1, 0.8)); for (let i = 0; i < 12; i++) { const kx = m + 0.03 + (i % 3) * 0.05, ky = y + 1.3 - Math.floor(i / 3) * 0.05; F.face([[kx, v(0.053), ky - 0.036], [kx + 0.036, v(0.053), ky - 0.036], [kx + 0.036, v(0.053), ky], [kx, v(0.053), ky]], [0, q, 0], i === 9 ? RED : i === 11 ? GRIPS[0] : STEEL); }
        F.box(a + 0.04, a + 0.2, ...f, y + 1.09, y + 1.13, STEEL, q < 0 ? 'f' : 'b'); F.sign('nofire', s + ha * 0.55, y + 0.62, y + 0.8, q * (hb + 0.004), q, { glow: 0.1 });
      }
    } else if (it.k === 'bin') {
      const { s } = it, y = KERB + 1.05; F.box(s - 0.1, s + 0.1, -0.19, 0.19, y - 0.1, y + 0.002, BLACK, 't'); for (const q of [-1, 1]) { F.box(s - 0.13, s + 0.13, q < 0 ? -0.225 : 0.21, q < 0 ? -0.21 : 0.225, y - 0.16, y - 0.05, BLACK, q < 0 ? 'f' : 'b'); F.rod([s + 0.05 * q, 0.1 * q, y - 0.1], [s + 0.14 * q, 0.16 * q, y + 0.42], 0.011, YELLOW, 6); F.box(s + 0.14 * q - 0.012, s + 0.14 * q + 0.012, 0.16 * q - 0.11, 0.16 * q + 0.11, y + 0.41, y + 0.45, BLACK); }
    }
  }
  if (cols.length && !o.items.some(i => i.gas)) { const s = cols[0].s, r = A.col.round || A.col.square; F.rod([s, r + 0.09, KERB + 0.75], [s, r + 0.09, KERB + 1.2], 0.075, RED, 12, true); F.rod([s, r + 0.09, KERB + 1.2], [s, r + 0.09, KERB + 1.28], 0.025, BLACK, 6, true); F.path([[s, r + 0.09, KERB + 1.26], [s + 0.09, r + 0.1, KERB + 1.18], [s + 0.1, r + 0.1, KERB + 0.85]], 0.012, BLACK); F.box(s - 0.09, s + 0.09, r, r + 0.02, KERB + 0.8, KERB + 1.45, RED, 'blrt'); }
}

/* ---- the openings in the wall i of a shop: along the wall from the start of its outline (from: where the inner face
   starts), { a, b, y0, y1, door, gate } ---- */
const holesOf = (p, i, from = 0) => [...p.doors.filter(d => d.edge === i).map(d => ({ a: d.s - d.w / 2 - from, b: d.s + d.w / 2 - from, y0: 0, y1: d.ht, door: !d.gate, gate: d.gate, d })), ...p.wins.filter(w => w.edge === i).map(w => ({ a: w.s0 - from, b: w.s1 - from, y0: w.y0, y1: w.y1, w }))].sort((p, q) => p.a - q.a);
// the stretches of a wall under one frame: the panes and the door side by side, [from, to, up to]
function glassRuns(H) { const out = []; for (const h of H) { if (h.gate) continue; const l = out[out.length - 1]; if (l && h.a - l[1] < 0.13) { l[1] = Math.max(l[1], h.b); l[2] = Math.max(l[2], h.y1); l[3] = l[3] && h.y0 < 0.3; } else out.push([h.a, h.b, h.y1, h.y0 < 0.3]); } return out; }
/* a face of a wall on the plane v = 0 of the pen, open at the holes H; look(s, y): what it is there. All its pieces share
   their corners, so no light comes through between them */
function wallFace(W, L, y0, y1, H, look, extra = [], q = 1) {
  const S = [...new Set([0, L, ...extra, ...H.flatMap(h => [h.a, h.b])].map(s => +s.toFixed(4)))].filter(s => s >= 0 && s <= +L.toFixed(4)).sort((a, b) => a - b), Y = [...new Set([y0, y1, ...H.flatMap(h => [h.y0, h.y1])])].filter(y => y >= y0 && y <= y1).sort((a, b) => a - b);
  for (let i = 0; i + 1 < S.length; i++) for (let j = 0; j + 1 < Y.length; j++) {
    const a = S[i], b = S[i + 1], c = Y[j], d = Y[j + 1], s = (a + b) / 2, y = (c + d) / 2; if (b - a < 1e-3 || H.some(h => s > h.a && s < h.b && y > h.y0 && y < h.y1)) continue;
    W.face([[a, 0, c], [b, 0, c], [b, 0, d], [a, 0, d]], [0, q, 0], look(s, y), [[a, c], [b, c], [b, d], [a, d]]);
  }
}
// the faces of a hole through the thickness of the wall, from d0 to d1 along v
function reveal(W, h, d0, d1, k, sill = k) {
  for (const [s, q] of [[h.a, 1], [h.b, -1]]) W.face([[s, d0, h.y0], [s, d1, h.y0], [s, d1, h.y1], [s, d0, h.y1]], [q, 0, 0], k, [[d0, h.y0], [d1, h.y0], [d1, h.y1], [d0, h.y1]]);
  W.face([[h.a, d0, h.y1], [h.b, d0, h.y1], [h.b, d1, h.y1], [h.a, d1, h.y1]], [0, 0, -1], k, [[h.a, d0], [h.b, d0], [h.b, d1], [h.a, d1]]); if (sill && h.y0 > 0) W.face([[h.a, d0, h.y0], [h.b, d0, h.y0], [h.b, d1, h.y0], [h.a, d1, h.y0]], [0, 0, 1], sill, [[h.a, d0], [h.b, d0], [h.b, d1], [h.a, d1]]);
}
const GLASS_IN = 0.12;   // how deep the panes stand in the wall (deep: fuel-plan.mjs)

/* ---- a shop from outside ---- */
function shop(B, FARS, p, A) {
  const Q = A.shop, r = Float32Array.from(p.outer), n = r.length >> 1, wall = K(...Q.wall), plinth = K('#6f6d69', FK.conc), top = SHOP.h, main = p.doors[0], E = p.frame, uv = (x, z) => [(x - E.A[0]) * E.ux + (z - E.A[1]) * E.uz, (x - E.A[0]) * E.vx + (z - E.A[1]) * E.vz];
  for (let i = 0; i < n; i++) {
    const W = ringPen(B, r, i); if (W.L < 0.03) continue; const H = holesOf(p, i), runs = glassRuns(H), wide = runs.filter(q => q[3]), extra = runs.flatMap(([a, b]) => [a - 0.08, b + 0.08]);
    wallFace(W, W.L, -1.2, top, H, (s, y) => (runs.some(([a, b, t, low]) => s > a - 0.09 && s < b + 0.09 && y < t + 0.01 && (low || y > 0.3) && y > (low ? 0 : 0.4)) ? Q.frame : y < 0 ? plinth : wall), extra);
    for (const h of H) { reveal(W, h, 0, -GLASS_IN, Q.frame, h.w && h.y0 > 0.3 ? Q.frame : null); const f = new Pen(FARS, W.x, W.z, W.ux, W.uz, W.vx, W.vz); f.face([[h.a, -GLASS_IN + 0.02, h.y0], [h.b, -GLASS_IN + 0.02, h.y0], [h.b, -GLASS_IN + 0.02, h.y1], [h.a, -GLASS_IN + 0.02, h.y1]], [0, 1, 0], FAR, [[h.a, h.y0], [h.b, h.y0], [h.b, h.y1], [h.a, h.y1]]); if (h.d && !h.gate) W.face([[h.a, 0, 0.001], [h.b, 0, 0.001], [h.b, -GLASS_IN, 0.001], [h.a, -GLASS_IN, 0.001]], [0, 0, 1], CONC); if (h.gate) W.face([[h.a, 0, 0.001], [h.b, 0, 0.001], [h.b, -WALL_T, 0.001], [h.a, -WALL_T, 0.001]], [0, 0, 1], CONC, [[h.a, 0], [h.b, 0], [h.b, 0.4], [h.a, 0.4]]); }
    for (const [a, b, t] of wide) W.box(Math.max(0, a - 0.1), Math.min(W.L, b + 0.1), 0, 0.03, t, t + 0.07, Q.frame, 'blrtd');
    for (const h of H) if (h.gate) {
      for (const s of [h.a - 0.12, h.b]) W.box(s, s + 0.12, 0, 0.05, 0, 1.1, YELLOW, 'blrt'); W.box(h.a - 0.12, h.b + 0.12, 0, 0.05, h.y1, h.y1 + 0.1, IRON, 'blrtd');
      W.sign(Math.abs(W.vx * E.vx + W.vz * E.vz) > 0.7 && W.vx * E.vx + W.vz * E.vz < 0 ? 'gate' : 'gatein', (h.a + h.b) / 2, h.y1 + 0.2, h.y1 + 0.95, 0.03, 1, { glow: 0.8 });
    }
    // the posters: in the middle of the widest stretches of bare wall
    const bare = []; { let s = 0; for (const h of [...H, { a: W.L, b: W.L }]) { if (h.a - s > 2.1) bare.push([s, h.a]); s = Math.max(s, h.b); } }
    const back = W.vx * E.vx + W.vz * E.vz > 0.7; if (!back && Q.posters) for (const [a, b] of bare.slice(0, 2)) { const m = Math.min(3, Math.floor((b - a) / 1.9)); for (let k = 0; k < m; k++) { const s = a + (b - a) * (k + 1) / (m + 1), nm = 'p_' + Q.posters[(i + k + p.key.length) % Q.posters.length]; W.box(s - 0.68, s + 0.68, 0, 0.06, 0.82, 2.72, Q.frame, 'blrtd'); W.sign(nm, s, 0.88, 2.66, 0.058, 1, { w: 1.24, glow: 0.7 }); } }
  }
  // the band with the name, the edge of the roof or a hipped roof over it
  const o = Q.out || 0.16; if (Q.band) { for (const [a, b, k, turn] of Q.band) hoop(B, r, a, b, o, o, k, turn); const a = Q.band[0][0], b = Q.band[Q.band.length - 1][1]; rim(B, r, 0, o, a, false, P('#cfd2d1', 0.5)); rim(B, r, o, -0.05, b, true, P('#b9bcbc', 0.5)); }
  if (Q.hip) hipped(B, p, Q, uv); else {
    const ek = Q.eave || P('#bfc2c3', 0.4), eo = Q.eave ? 0.34 : 0.1; hoop(B, r, top - 0.14, top + 0.15, eo, eo, ek, true); rim(B, r, 0, eo, top - 0.14, false, ek); rim(B, r, eo, -0.24, top + 0.15, true, ek); hoop(B, r, top, top + 0.15, -0.24, -0.24, ek, false, true); fill(B, offsetRing(r, -0.24), top, true, DECK, uv);
    const [cx, cz] = [(E.A[0] + E.ux * E.L * 0.6 + E.vx * E.dep * 0.6), (E.A[1] + E.uz * E.L * 0.6 + E.vz * E.dep * 0.6)]; if (pip(cx, cz, r)) { const F = new Pen(B, cx, cz, E.ux, E.uz, E.vx, E.vz); F.box(-0.75, 0.75, -0.45, 0.45, top + 0.12, top + 0.95, P('#c5c9ca', 0.45)); F.lathe(0, 0, [[0.36, top + 0.95], [0.36, top + 1.0], [0.05, top + 1.01]], DARK, 16); F.rod([-1.7, 0.4, top], [-1.7, 0.4, top + 0.8], 0.12, STEEL, 10, true); }
  }
  const W = ringPen(B, r, main.edge), H = holesOf(p, main.edge); if (Q.sign) { const [name, tint, h, y, deep] = Q.sign, w = h * SG[name].a, s = Math.max(w / 2 + 0.3, Math.min(W.L - w / 2 - 0.3, main.s)); W.sign(name, s, y - h / 2, y + h / 2, Q.band ? o : 0, 1, { tint, glow: 0.9, deep }); }
  if (Q.sign?.[0] !== 'dalas') { const g = H.find(h => h.w && h.y0 < 0.3 && h.b - h.a > 1.2); if (g) W.sign('open', (g.a + g.b) / 2, 2.3, 2.6, -GLASS_IN + 0.03, 1, { glow: 1, tint: '#ff4a30' }); }
  aprons(B, p, Q);
  for (const [wl, m] of p.sp.board || []) { const e = { L: [E.ux, E.uz, -1], R: [E.ux, E.uz, 1] }[wl]; for (let i = 0; i < n; i++) { const V = ringPen(B, r, i); if ((V.vx * e[0] + V.vz * e[1]) * e[2] > 0.9) board(V, m, A); } }
}
// a hipped roof over the box of the outline, its eaves reaching over the walls
function hipped(B, p, Q, uv) {
  let s0 = 1e9, s1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < p.outer.length; i += 2) { const [s, v] = uv(p.outer[i], p.outer[i + 1]); s0 = Math.min(s0, s); s1 = Math.max(s1, s); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const o = Q.out + 0.12; s0 -= o; s1 += o; v0 -= o; v1 += o; const E = p.frame, F = new Pen(B, E.A[0], E.A[1], E.ux, E.uz, E.vx, E.vz), y0 = Q.hipY, h = Math.min(s1 - s0, v1 - v0) / 2, rise = Math.min(2.4, h * 0.46), y1 = y0 + rise, l = Math.hypot(h, rise), c = rise / l, d = h / l, long = s1 - s0 >= v1 - v0, k = Q.hip;
  const R0 = long ? [s0 + h, v0 + h] : [s0 + h, v0 + h], R1 = long ? [s1 - h, v0 + h] : [s0 + h, v1 - h], side = (a, b, r1, r0, nn) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = q => ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / L; const P4 = [[...a, y0], [...b, y0], [...r1, y1], [...r0, y1]], T = [[0, 0], [L, 0], [t(r1), l], [t(r0), l]]; if (Math.hypot(r1[0] - r0[0], r1[1] - r0[1]) < 0.01) { P4.pop(); T.pop(); } F.face(P4, [nn[0] * c, nn[1] * c, d], k, T); };
  const A = [s0, v0], Bq = [s1, v0], C = [s1, v1], D = [s0, v1];
  if (long) { side(A, Bq, R1, R0, [0, -1]); side(C, D, R0, R1, [0, 1]); side(D, A, R0, R0, [-1, 0]); side(Bq, C, R1, R1, [1, 0]); } else { side(D, A, R0, R1, [-1, 0]); side(Bq, C, R1, R0, [1, 0]); side(A, Bq, R0, R0, [0, -1]); side(C, D, R1, R1, [0, 1]); }
  F.box(s0, s1, v0, v1, y0 - 0.1, y0, WHITE, 'fblrd'); F.rod([...R0, y1 + 0.02], [...R1, y1 + 0.02], 0.07, k, 8, true); F.box(s0 + h * 0.9, s0 + h * 0.9 + 0.5, v0 + h * 1.25, v0 + h * 1.25 + 0.5, y0 + rise * 0.4, y1 + 0.5, K('#8c5a48', FK.brick));
}
// the pavement before the doors and the ramps of the gates (fuel.js walks on the same)
function aprons(B, p, Q) {
  const fa = p.floor;
  for (const a of p.aprons) {
    const { d, s0, s1, dep, ramp } = a, W = new Pen(B, d.x, d.z, d.tx, d.tz, d.nx, d.nz), n = Math.max(1, Math.ceil((s1 - s0) / 2.4)), V = ramp ? [0, dep] : [0, 0.3, dep], k = ramp ? CONC : K('#a5a19a', FK.pave), edge = K(Q.trim ? '#d9b22a' : '#b3b0a8', FK.conc, 0.4);
    for (let i = 0; i < n; i++) { const p0 = s0 + (s1 - s0) * i / n, p1 = s0 + (s1 - s0) * (i + 1) / n, y = (s, v) => a.y(s, v) - fa + 0.004; for (let j = 0; j + 1 < V.length; j++) W.face([[p0, V[j], y(p0, V[j])], [p1, V[j], y(p1, V[j])], [p1, V[j + 1], y(p1, V[j + 1])], [p0, V[j + 1], y(p0, V[j + 1])]], [0, 0, 1], k, [[p0, V[j]], [p1, V[j]], [p1, V[j + 1]], [p0, V[j + 1]]]); if (!ramp) { W.face([[p0, dep, -1.6], [p1, dep, -1.6], [p1, dep, y(p1, dep)], [p0, dep, y(p0, dep)]], [0, 1, 0], edge, [[p0, 0], [p1, 0], [p1, 0.2], [p0, 0.2]]); W.face([[p0, dep - 0.12, y(p0, dep - 0.12) + 0.003], [p1, dep - 0.12, y(p1, dep - 0.12) + 0.003], [p1, dep, y(p1, dep) + 0.003], [p0, dep, y(p0, dep) + 0.003]], [0, 0, 1], edge, [[p0, 0], [p1, 0], [p1, 0.12], [p0, 0.12]]); } }
    for (const [s, q] of [[s0, -1], [s1, 1]]) W.face([...V.map(v => [s, v, a.y(s, v) - fa + 0.004]), [s, dep, -1.6], [s, 0, -1.6]], [q, 0, 0], edge, [...V.map(v => [v, 0]), [dep, -1.6], [0, -1.6]]);
  }
}

// the face of a totem on the plane v of the pen: the picture, its digits over it
function face(W, name, s, y0, y1, w, v, q) {
  W.sign('t_' + name, s, y0, y1, v, q, { w, glow: 0.62, rough: 0.25 }); const mir = W.ux * W.vz - W.uz * W.vx < 0 !== q < 0, h = y1 - y0;   // the digits sit to the right of the reader
  (TOTEM.rows[name] || []).forEach((r, i) => { if (!r) return; const m = (TOTEM.x + TOTEM.w / 2 - 0.5) * w * (mir ? -1 : 1), y = y1 - (TOTEM.y + i * TOTEM.step) * h, hh = TOTEM.h * h / 2; W.sign(r, s + m, y - hh * 0.92, y + hh * 0.92, v + q * 0.006, q, { w: TOTEM.w * w * 0.94, glow: 1 }); });
}
const board = (W, m, A) => { const w = 1.5, h = 3.1; W.box(m - w / 2 - 0.05, m + w / 2 + 0.05, 0, 0.08, 0.85, 0.95 + h, P(A.totem[1], 0.35, 0.3), 'blrtd'); face(W, A.totem[0], m, 0.9, 0.9 + h, w * 0.98, 0.072, 1); };

/* ---- what stands by itself: the totem, the flagpole, the air post, the gas tank, the container, the cage ---- */
function stand(B, o, A) {
  const F = new Pen(B, o.cx, o.cz, o.ux, o.uz), { ha, hb, ht } = o;
  if (o.k === 'totem') {
    const [nm, c] = o.kind === 'hes' ? ['hes', '#ffffff'] : o.kind === 'gas' ? ['lpg', '#f1f2ef'] : A.totem, k = P(c, 0.35, 0.35); F.box(-ha - 0.2, ha + 0.2, -hb - 0.2, hb + 0.2, -1, 0.12, CONC); F.box(-ha + 0.08, ha - 0.08, -hb + 0.05, hb - 0.05, 0.1, 0.42, DARK, 'fblr');
    F.box(-ha, ha, -hb, hb, 0.4, ht, k, 'fblrtd'); for (const q of [-1, 1]) face(F, nm, 0, 0.46, ht - 0.05, 2 * ha - 0.06, q * hb, q);
  } else if (o.k === 'flag') { F.rod([0, 0, 0], [0, 0, ht], 0.055, WHITE, 10, false, 0.035); F.lathe(0, 0, [[0.001, ht], [0.06, ht + 0.05], [0.05, ht + 0.11], [0.001, ht + 0.14]], STEEL, 10); F.box(-0.16, 0.16, -0.16, 0.16, -0.5, 0.06, CONC); }
  else if (o.k === 'air') { F.box(-ha, ha, -hb, hb, -0.3, 1.2, P('#1f56a8', 0.4), 'fblr'); F.box(-ha - 0.02, ha + 0.02, -hb - 0.02, hb + 0.02, 1.2, ht, WHITE, 'fblrtd'); for (const q of [-1, 1]) F.sign('air', 0, 0.5, 1.0, q * hb, q, { glow: 0.3 }); }
  else if (o.k === 'tank') {
    const R = o.r, y = 0.45 + R, l = ha - R * 0.45, prof = [[-ha, 0.02], [-ha + R * 0.08, R * 0.55], [-l - R * 0.12, R * 0.86], [-l, R], [l, R], [l + R * 0.12, R * 0.86], [ha - R * 0.08, R * 0.55], [ha, 0.02]], n = 20, k = P('#eceeed', 0.3);
    for (let i = 0; i + 1 < prof.length; i++) { const [s0, r0] = prof[i], [s1, r1] = prof[i + 1], m = Math.hypot(s1 - s0, r1 - r0), ns = (r0 - r1) / m, nr = (s1 - s0) / m; for (let j = 0; j < n; j++) { const a = 2 * Math.PI * j / n, b = 2 * Math.PI * (j + 1) / n, V = (s, r, t) => [s, Math.cos(t) * r, y + Math.sin(t) * r], N = t => [ns, Math.cos(t) * nr, Math.sin(t) * nr]; F.face([V(s0, r0, a), V(s0, r0, b), V(s1, r1, b), V(s1, r1, a)], [N(a), N(b), N(b), N(a)], k, [[s0, a], [s0, b], [s1, b], [s1, a]]); } }
    for (const s of [-ha * 0.55, ha * 0.55]) F.box(s - 0.12, s + 0.12, -R * 0.75, R * 0.75, -0.6, 0.45 + R * 0.35, CONC); for (const q of [-1, 1]) if (ha > 2.4) F.sign('lpg', 0, y - 0.18, y + 0.18, q * (R + 0.005), q, { tint: '#1f9e47', glow: 0 });
  } else if (o.k === 'box') { const k = K({ blue: '#1f5fb0', white: '#e6e8e7', red: '#bf1c22' }[o.kind] || '#8c9296', FK.rib); F.box(-ha, ha, -hb, hb, 0.08, ht - 0.12, k, 'fblr'); F.box(-ha - 0.05, ha + 0.05, -hb - 0.05, hb + 0.05, ht - 0.12, ht, IRON, 'fblrtd'); F.box(-ha + 0.05, ha - 0.05, -hb + 0.05, hb - 0.05, -0.4, 0.1, CONC, 'fblr'); }
  else if (o.k === 'cage') {
    const m = K('#d5d9db', FK.mesh, 0.03), top = P('#c4161c', 0.4, 0.2); F.box(-ha, ha, -hb, hb, -0.3, 0.1, CONC); F.box(-ha, ha, -hb, hb, ht - 0.42, ht, top, 'fblrtd'); for (const q of [-1, 1]) F.sign('baloni', 0, ht - 0.34, ht - 0.08, q * hb, q, { glow: 0.4 });
    for (const s of [-ha + 0.03, -0.0, ha - 0.03]) for (const v of [-hb + 0.03, hb - 0.03]) F.box(s - 0.03, s + 0.03, v - 0.03, v + 0.03, 0.1, ht - 0.42, IRON, 'fblr'); for (const v of [-hb + 0.02, hb - 0.02]) for (const q of [-1, 1]) F.face([[-ha, v, 0.1], [ha, v, 0.1], [ha, v, ht - 0.42], [-ha, v, ht - 0.42]], [0, q, 0], m, [[-ha, 0], [ha, 0], [ha, ht], [-ha, ht]]); for (const s of [-ha + 0.02, ha - 0.02]) for (const q of [-1, 1]) F.face([[s, -hb, 0.1], [s, hb, 0.1], [s, hb, ht - 0.42], [s, -hb, ht - 0.42]], [q, 0, 0], m, [[-hb, 0], [hb, 0], [hb, ht], [-hb, ht]]);
  }
}
function standDetails(B, o) {
  const F = new Pen(B, o.cx, o.cz, o.ux, o.uz), { ha, hb, ht } = o;
  if (o.k === 'cage') for (let i = 0; i < 6; i++) for (const q of [-1, 1]) { const s = -ha + 0.2 + i * (2 * ha - 0.4) / 5, v = q * 0.2, k = P(['#c4161c', '#2b62a8', '#c4161c', '#c9572a'][(i * 3 + (q > 0 ? 1 : 0)) % 4], 0.4); F.lathe(s, v, [[0.1, 0.12], [0.15, 0.2], [0.15, 0.78], [0.09, 0.92], [0.03, 0.95], [0.03, 1.02], [0.001, 1.03]], k, 10); }
  else if (o.k === 'tank') { const y = 0.45 + 2 * o.r; F.box(-0.35, 0.35, -0.25, 0.25, y - 0.12, y + 0.24, IRON); for (const s of [-0.9, 0.9]) { F.rod([s, 0, y - 0.1], [s, 0, y + 0.3], 0.05, RED, 8, true); F.lathe(s, 0, [[0.11, y + 0.3], [0.11, y + 0.33], [0.001, y + 0.33]], RED, 10); } F.path([[0.3, 0.1, y + 0.1], [ha * 0.75, o.r * 0.5, y + 0.05], [ha * 0.75, o.r + 0.12, y - o.r], [ha * 0.75, o.r + 0.12, 0]], 0.03, YELLOW, 7); }
  else if (o.k === 'box') { for (let i = 0; i < 3; i++) for (const q of [-1, 1]) F.box(-ha + 0.3 + i * (2 * ha - 0.9) / 2, -ha + 0.6 + i * (2 * ha - 0.9) / 2, q < 0 ? -hb - 0.02 : hb, q < 0 ? -hb : hb + 0.02, ht - 0.5, ht - 0.28, DARK, q < 0 ? 'flrtd' : 'blrtd'); for (const s of [-ha * 0.3, ha * 0.3]) F.rod([s, -hb - 0.03, 0.2], [s, -hb - 0.03, ht - 0.2], 0.015, STEEL, 6); }
  else if (o.k === 'air') { F.path([[0, hb + 0.02, 1.1], [0.02, hb + 0.14, 0.9], [0.06, hb + 0.16, 0.4], [-0.02, hb + 0.14, 0.18], [-0.08, hb + 0.1, 0.4], [-0.08, hb + 0.03, 0.85]], 0.014, RUBBER, 6); F.lathe(0, 0, [[0.1, ht], [0.1, ht + 0.08], [0.001, ht + 0.1]], STEEL, 12); }
}

/* ---- a self-service wash: the roof with its band, the walls between the bays ---- */
function wash(B, w, A, lamp) {
  const Q = A.wash || BR.plain.wash, { H, T } = w, r = Float32Array.from(w.ring), F = new Pen(B, 0, 0, w.tx, w.tz, w.nx, w.nz), uv = (x, z) => [x * w.tx + z * w.tz, x * w.nx + z * w.nz], n = r.length >> 1, cap = P('#c3c6c7', 0.4);
  hoop(B, r, H, H + T, 0, 0, Q.band); rim(B, r, 0, -0.12, H + T, true, cap); hoop(B, r, H + T - 0.25, H + T, -0.12, -0.12, cap, false, true); fill(B, offsetRing(r, -0.12), H + T - 0.25, true, DECK, uv); fill(B, r, H, false, PLANKS_IN, uv);
  for (let i = 0; i < n; i++) { const W = ringPen(B, r, i); if (W.L < 5.5) continue; const m = Math.max(1, Math.floor(W.L / 9)), h = 0.46; for (let k = 0; k < m; k++) W.sign(Q.name, W.L * (k + 0.5) / m, H + T / 2 - h / 2, H + T / 2 + h / 2, 0, 1, { tint: Q.ink, glow: 0.7 }); }
  for (const o of w.walls) {
    const G = new Pen(B, o.cx, o.cz, o.ux, o.uz), { ha, hb, ht } = o; G.box(-ha, ha, -hb, hb, 0.12, ht, WET, 'fblrt'); G.box(-ha - 0.02, ha + 0.02, -hb - 0.02, hb + 0.02, -0.8, 0.14, CONC);
    for (const s of [-ha, ha]) G.box(s - 0.07, s + 0.07, -0.07, 0.07, -0.2, H, Q.post, 'fblr'); if (ht < H - 0.1) G.box(-ha, ha, -0.05, 0.05, ht, ht + 0.06, STEEL, 'fbt');
  }
  for (let k = 0; k < w.bays; k++) for (const q of [0.28, 0.72]) { const u = w.u0 + 0.15 + w.step * (k + 0.5), v = w.v0 + (w.v1 - w.v0) * q, [x, z] = w.at(u, v); F.box(u - 0.6, u + 0.6, v - 0.09, v + 0.09, H - 0.06, H - 0.001, WHITE, 'fblr'); F.face([[u - 0.6, v - 0.09, H - 0.061], [u + 0.6, v - 0.09, H - 0.061], [u + 0.6, v + 0.09, H - 0.061], [u - 0.6, v + 0.09, H - 0.061]], [0, 0, -1], LENS); if (k % 2 === (q > 0.5 ? 1 : 0)) lamp(x, H - 0.12, z); }
}
const PLANKS_IN = K('#dfe2e1', FK.soffit, 0, 0.25), WET = K('#e4e8e9', FK.panel, 0.4);
// the box with the coins on the wall of each bay, the lance on its hose from a turning arm
function washDetails(B, w, A) {
  const Q = A.wash || BR.plain.wash;
  w.walls.slice(0, -1).forEach((o, i) => {
    const G = new Pen(B, o.cx, o.cz, o.ux, o.uz), v = o.hb, a = -o.ha + 0.9, sd = Math.sign((w.walls[i + 1].cx - o.cx) * G.vx + (w.walls[i + 1].cz - o.cz) * G.vz) || 1, V = d => sd * (v + d), bx = (s0, s1, d0, d1, y0, y1, k) => G.box(s0, s1, Math.min(V(d0), V(d1)), Math.max(V(d0), V(d1)), y0, y1, k, 'fblrtd');
    bx(a - 0.28, a + 0.28, 0, 0.16, 0.95, 1.85, Q.band); G.sign('p_wash', a - 0.06, 1.2, 1.78, V(0.16), sd, { glow: 0.4, w: 0.36 }); bx(a + 0.17, a + 0.24, 0.16, 0.19, 1.5, 1.62, STEEL); for (let k = 0; k < 4; k++) bx(a + 0.16, a + 0.25, 0.16, 0.175, 1.38 - k * 0.09, 1.44 - k * 0.09, [RED, YELLOW, GRIPS[0], GRIPS[3]][k]);
    for (const [s, k] of [[1.0, STEEL], [1.35, YELLOW]]) { const x = a + s; G.rod([x, V(0.06), 0.6], [x, V(0.06), 1.55], 0.016, k, 7); G.rod([x, V(0.06), 0.35], [x, V(0.06), 0.6], 0.024, BLACK, 7); bx(x - 0.05, x + 0.05, 0, 0.1, 0.42, 0.5, IRON); G.path([[x, V(0.06), 0.35], [x + 0.12, V(0.2), 0.16], [x + 0.3, V(0.4), 0.3], [x + 0.24, V(0.8), 1.6], [x + 0.1, V(1.4), 2.9], [x, V(1.6), w.H - 0.24]], 0.014, RUBBER, 6); G.rod([x, V(1.6), w.H - 0.24], [x, V(2.3), w.H - 0.2], 0.022, STEEL, 7); G.rod([x, V(2.3), w.H - 0.2], [x, V(2.3), w.H], 0.03, STEEL, 7); }
  });
  for (let k = 0; k < w.bays; k++) { const u = w.u0 + 0.15 + w.step * (k + 0.5), v = (w.v0 + w.v1) / 2, F = new Pen(B, 0, 0, w.tx, w.tz, w.nx, w.nz); ground(F, u - 0.25, u + 0.25, v - 1.6, v + 1.6, K('#565a5d', FK.lid, 0.1)); }
}
// a flat thing on the ground itself: every corner on the land under it
function ground(F, s0, s1, v0, v1, k, y = 0.03) { const g = (s, v) => { const [x, , z] = F.p(s, v, 0); return terrainH(x, z); }, C = [[s0, v0], [s1, v0], [s1, v1], [s0, v1]]; level(0, () => F.face(C.map(([s, v]) => [s, v, g(s, v) + y]), [0, 0, 1], k, C)); }

function fence(B, ring, A) {
  const r = Float32Array.from(ring), n = r.length >> 1, blue = A.totem[0] === 'intergaz', k = P(blue ? '#1c4ba4' : '#8c9196', 0.45), m = K(blue ? '#2a5db8' : '#a9aeb1', FK.mesh, 0.0275);
  for (let i = 0; i < n; i++) {
    const W = ringPen(B, r, i), c = Math.max(1, Math.round(W.L / 2.4)); for (let j = 0; j <= c; j++) { const s = W.L * j / c; W.box(s - 0.035, s + 0.035, -0.035, 0.035, -0.8, 2.08, k); } for (const y of [0.12, 1.98]) W.box(0, W.L, -0.02, 0.02, y, y + 0.04, k, 'fbtd');
    for (const q of [-1, 1]) W.face([[0, 0, 0.12], [W.L, 0, 0.12], [W.L, 0, 1.98], [0, 0, 1.98]], [0, q, 0], m, [[0, 0], [W.L, 0], [W.L, 1.9], [0, 1.9]]);
    if (blue && i === 0) { W.box(0, W.L, -0.08, 0.08, 2.3, 2.85, K('#1c4ba4', FK.rib, 0, 0.25), 'fblrtd'); for (const s of [0.05, W.L - 0.05]) W.box(s - 0.06, s + 0.06, -0.06, 0.06, 2, 2.85, k); for (const q of [-1, 1]) W.sign('stacija', W.L / 2, 2.38, 2.77, q * 0.08, q, { glow: 0.6, w: Math.min(W.L * 0.92, 4.4) }); }
  }
}

/* ---- everything small, near the eye: a generator that rests between the pieces (lazy-tiles.js) ---- */
function* details(B, st, A) {
  for (const o of st.islands) { level(o.base, () => islandDetails(B, o, A)); yield; } for (const g of st.gas) { level(g.island.base, () => islandDetails(B, g.island, BR.lpg)); yield; }
  for (const o of st.stands) { level(o.base, () => standDetails(B, o)); yield; } for (const w of st.washes) { level(w.base, () => washDetails(B, w, st.S.wb ? BR[st.S.wb] : A)); yield; }
  for (const l of st.lids) { const F = new Pen(B, l.cx, l.cz, l.ux, l.uz); ground(F, -0.42, 0.42, -0.42, 0.42, K('#6d7072', FK.lid, 0.1)); ground(F, -0.3, 0.3, -0.3, 0.3, K(['#3f6fae', '#4b8a52', '#8c3b36', '#7d8184'][Math.abs(Math.round(l.cx)) % 4], FK.lid, 0.1), 0.036); } yield;
  for (const p of st.shops) { level(p.floor, () => shopDetails(B, p, p.brand)); yield; }
}
function shopDetails(B, p, A) {
  const r = Float32Array.from(p.outer), n = r.length >> 1, Q = A.shop, E = p.frame;
  for (let i = 0; i < n; i++) {
    const W = ringPen(B, r, i); if (W.L < 1.2) continue; const H = holesOf(p, i), front = W.vx * E.vx + W.vz * E.vz < -0.7, clear = s => !H.some(h => s > h.a - 0.2 && s < h.b + 0.2), out = Q.out || 0.16;
    if (clear(0.12) && !front) { const y = (Q.band ? Q.band[0][0] : SHOP.h - 0.15); W.rod([0.12, 0.07, -0.05], [0.12, 0.07, y], 0.045, WHITE, 9); W.path([[0.12, 0.07, 0.02], [0.12, 0.22, -0.02]], 0.045, WHITE, 9); for (const yy of [0.6, 2.2]) W.box(0.06, 0.18, 0, 0.06, yy, yy + 0.03, IRON, 'blrtd'); }
    // the lamps under the band or on arms, over the front and the doors
    for (let s = 1.2; s < W.L - 0.6; s += 3.1) if (front) { W.box(s - 0.13, s + 0.13, 0, Math.max(0.1, out - 0.02), 3.0, 3.06, IRON, 'blrtd'); W.face([[s - 0.1, 0.02, 2.998], [s + 0.1, 0.02, 2.998], [s + 0.1, 0.09, 2.998], [s - 0.1, 0.09, 2.998]], [0, 0, -1], LENS); }
    for (const h of H) if (h.d && !h.gate) {
      const steel = !h.d.main; if (steel) { const w = h.b - h.a, a = clear(h.b + w * 0.6) && h.b + w < W.L ? h.b + 0.04 : h.a - w - 0.04; if (a > 0 && a + w < W.L) { const k = P('#9aa0a3', 0.42); W.box(a, a + w - 0.04, 0.05, 0.1, 0.03, 2.3, k, 'fblrtd'); W.rod([a + (a > h.a ? w - 0.18 : 0.14), 0.13, 1.02], [a + (a > h.a ? w - 0.3 : 0.26), 0.13, 1.02], 0.012, BLACK, 6); } W.box(h.a - 0.06, h.a, 0, 0.02, 0, 2.4, k0, 'blrt'); W.box(h.b, h.b + 0.06, 0, 0.02, 0, 2.4, k0, 'blrt'); W.box(h.a - 0.06, h.b + 0.06, 0, 0.02, 2.35, 2.42, k0, 'blrtd'); W.box((h.a + h.b) / 2 - 0.12, (h.a + h.b) / 2 + 0.12, 0, 0.12, 2.52, 2.62, IRON, 'blrt'); W.face([[(h.a + h.b) / 2 - 0.1, 0.02, 2.519], [(h.a + h.b) / 2 + 0.1, 0.02, 2.519], [(h.a + h.b) / 2 + 0.1, 0.1, 2.519], [(h.a + h.b) / 2 - 0.1, 0.1, 2.519]], [0, 0, -1], LENS); }
      else { W.box(h.a - 0.1, h.a - 0.04, 0.005, 0.03, 0.9, 1.3, P(Q.accent, 0.4), 'blrtd'); W.sign('nofire', h.a - 0.35, 1.7, 1.92, -GLASS_IN + 0.02, 1, { glow: 0.1 }); }
    }
    if (!front && W.L > 5 && !H.length) { const s = W.L * 0.3; W.box(s - 0.42, s + 0.42, 0.12, 0.42, 2.5, 3.0, P('#dfe2e2', 0.4), 'fblrtd'); W.lathe(0, 0, [], IRON); for (let j = 0; j < 7; j++) W.box(s - 0.36, s + 0.2, 0.42, 0.425, 2.56 + j * 0.055, 2.58 + j * 0.055, DARK, 'b'); W.path([[s + 0.44, 0.2, 2.6], [s + 0.6, 0.05, 2.5], [s + 0.6, 0.05, 0.4]], 0.02, WHITE, 6); const e = W.L * 0.62; W.box(e - 0.28, e + 0.28, 0, 0.14, 0.9, 1.65, P('#8f979b', 0.45), 'blrtd'); W.sign('own', e, 1.42, 1.56, 0.14, 1, { w: 0.14 }); }
  }
}
const k0 = P('#8a9195', 0.42);

export { GLASS_IN, aprons, board, boxOf, canopy, details, fence, fill, glassRuns, holesOf, hoop, island, reveal, rim, ringPen, shop, stand, wallFace, wash };
