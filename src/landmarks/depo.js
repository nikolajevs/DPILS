import { STATE } from '../core/state.js';
import { GB, box, polyA } from '../core/geometry.js';
import { hb, rnd, sh, triangulate } from '../core/util.js';
import { topSet, wallSegment } from '../buildings/roofs.js';

import { scene } from '../render/renderer.js';
import { M_ASPH } from '../world/data.js';
import { addLight } from '../world/lamp-light.js';
import { TERR, subTris, terrainH } from '../world/terrain.js';
import { LMWHITE } from './core.js';
import { FRAME, MESH, MESH_H, WALL_H, depoAt as at, depoWorld } from './depo-plan.mjs';
import { record } from './fuel.js';
import { level } from './fuel-mesh.js';
import { lmBar, lmBoxW, lmLathe, lmWF, lmWall } from './helpers.js';

/* ---------- the builders' store Depo, Stacijas iela 129K ----------
   After street photographs (Mapillary, 2020–2025) and an aerial photograph. The front to the car park: a middle part with
   the name in red letters beside the little house of the sign, a ribbon of glass and a red band under it, shop windows at the
   ground; the wings either side lower, a red board with the words of the chain along their top, a canopy on posts; the
   western wing ends in a block all red. West of it the white hall with its loading bay: ribbed steel below, a gap closed by
   beige laths, smooth panels over it. Behind the house the yard within a white steel wall that carries the name twice.
   What stands where: depo-plan.mjs. What is inside: src/buildings/shop-diy.mjs, shop-draw.js.
   The lines of the frame (u, v): depo-plan.mjs. */
const RED = hb('#cf222b'), WHITE = hb('#eceeee'), GREY = hb('#a4a9ad'), DARK = hb('#3a4046'), CONC = hb('#b3ab9a'), STEEL = hb('#8b9298'), GREEN = hb('#0f7f62');
const HALL = 9.6, WING = 10.8, MID = 12.4, HEAD = 4.4;   // the tops of the walls, the underside of the canopies

// the frames of the walls: s runs from the first point, out of the wall is −d (helpers.js lmWF)
const north = (u0, u1, v) => lmWF(at(u0, v), at(u1, v)), south = (u0, u1, v) => lmWF(at(u1, v), at(u0, v)), west = (u, v0, v1) => lmWF(at(u, v1), at(u, v0)), east = (u, v0, v1) => lmWF(at(u, v0), at(u, v1));

/* The name: outlines one high, x to the right; the second ring of a letter is its hole */
const arc = (cx, cy, rx, ry, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const NAME = [
  { c: 'g', r: [[[0.08, 0], [0.88, 0], [0.88, 0.27], [0.08, 0.27]]] }, { c: 'g', r: [[[0.08, 0.34], [0.88, 0.34], [0.88, 0.61], [0.08, 0.61]]] }, { c: 'g', r: [[[0.08, 0.68], [0.88, 0.68], [0.88, 0.95], [0.08, 0.95]]] },
  { c: 'r', r: [[[-0.06, 1.02], [1.02, 1.02], [0.48, 1.46]]] },
  { c: 'r', x: 1.32, r: [[[0, 0], ...arc(0.46, 0.5, 0.48, 0.5, -90, 90), [0, 1]], [[0.3, 0.25], ...arc(0.44, 0.5, 0.2, 0.25, -90, 90), [0.3, 0.75]]] },
  { c: 'r', x: 2.35, r: [[[0, 0], [0.76, 0], [0.76, 0.24], [0.3, 0.24], [0.3, 0.385], [0.7, 0.385], [0.7, 0.615], [0.3, 0.615], [0.3, 0.76], [0.76, 0.76], [0.76, 1], [0, 1]]] },
  { c: 'r', x: 3.2, r: [[[0, 0], [0.3, 0], [0.3, 0.32], ...arc(0.5, 0.66, 0.36, 0.34, -90, 90), [0, 1]], [[0.3, 0.55], ...arc(0.47, 0.665, 0.1, 0.115, -90, 90), [0.3, 0.78]]] },
  { c: 'r', x: 4.12, r: [arc(0.5, 0.5, 0.5, 0.5, 0, 345, 23), arc(0.5, 0.5, 0.2, 0.26, 0, 345, 23)] },
];
const NAME_W = 5.12;   // its length for letters one high
/* The name on the wall F, its left end (of who looks at it) at s, its foot at y, the letters h high; d: how far out its back stands */
function name({ K, KS, CT }, F, s, y, h, d = 0.05) {
  const G = K.plain, T = 0.16, N = [F.nx, 0, F.nz];
  for (const { c, x = 0, r } of NAME) {
    const P = ([a, b], e) => F.at(s - (a + x) * h, y + b * h, e), t = CT[c === 'r' ? 'depoR' : 'depoG'], mu = (t.u0 + t.u1) / 2, mv = (t.v0 + t.v1) / 2, uv = [mu, mv, mu, mv, mu, mv, mu, mv];
    const { flat, tris } = triangulate(r.map(q => q.flat())), p = i => P([flat[2 * i], flat[2 * i + 1]], -d - T);
    for (let i = 0; i < tris.length; i += 3) { const [A, B, C] = [p(tris[i]), p(tris[i + 1]), p(tris[i + 2])], M = A.map((a, k) => (a + C[k]) / 2); KS.det.q(A, B, C, M, N, uv, LMWHITE, 1); }
    r.forEach((ring, hole) => {   // the edges of the letter
      let A2 = 0; ring.forEach(([a, b], i) => { const [a2, b2] = ring[(i + 1) % ring.length]; A2 += a * b2 - a2 * b; }); const side = (A2 > 0 ? 1 : -1) * (hole ? -1 : 1);
      ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], nx = (b[1] - a[1]) * side, ny = -(b[0] - a[0]) * side; polyA(G, [P(a, -d), P(b, -d), P(b, -d - T), P(a, -d - T)], sh(c === 'r' ? RED : GREEN, 0.8), -F.tx * nx, ny, -F.tz * nx); });
    });
  }
}

/* What the walls are made of. T: { K, KS, CT, flat } of shops.js */
function pens(T) {
  const { K, KS, CT, flat } = T, G = K.plain;
  // a tile of the atlas over s0…s1, y0…y1, repeated both ways
  const tiled = (F, t, s0, s1, y0, y1, d = 0) => { for (let y = y0; y < y1 - 0.01; y += t.h) { const yb = Math.min(y1, y + t.h), v1 = t.v0 + (yb - y) / t.h * (t.v1 - t.v0); for (let s = s0; s < s1 - 0.01; s += t.w) { const b = Math.min(s1, s + t.w), ub = t.u1 - (b - s) / t.w * (t.u1 - t.u0); KS.det.q(F.at(s, y, d), F.at(b, y, d), F.at(b, yb, d), F.at(s, yb, d), [F.nx, 0, F.nz], [t.u1, t.v0, ub, t.v0, ub, v1, t.u1, v1], LMWHITE, 0); } } };
  const rib = (F, s0, s1, y0, y1, d) => tiled(F, CT.ribW, s0, s1, y0, y1, d);
  const panel = (F, y0, y1, col = WHITE, s0 = 0, s1 = F.L) => { const a = F.at(s0, 0, 0), b = F.at(s1, 0, 0); lmWall(K, [a[0], a[2]], [b[0], b[2]], y0, y1, [], { tex: 5, col }); };
  const foot = F => lmBoxW(G, F, 0, F.L, 0, 0.42, -0.05, 0, CONC);
  const cope = (F, y, s0 = -0.1, s1 = F.L + 0.1, back = 0.3) => lmBoxW(G, F, s0, s1, y - 0.14, y, -0.1, back, GREY);
  // the inner side of a wall that stands over the roof
  const back = (F, y0, y1, d = 0.3, s0 = 0, s1 = F.L) => polyA(G, [F.at(s0, y0, d), F.at(s1, y0, d), F.at(s1, y1, d), F.at(s0, y1, d)], GREY, -F.nx, 0, -F.nz);
  // the walls of the western hall: ribbed steel, laths, panels
  const hall = F => { foot(F); rib(F, 0, F.L, 0.42, 6.3); tiled(F, CT.lath, 0, F.L, 6.3, 7.1, 0.1); for (const [y, q] of [[6.3, 1], [7.1, -1]]) polyA(G, [F.at(0, y, 0), F.at(F.L, y, 0), F.at(F.L, y, 0.1), F.at(0, y, 0.1)], GREY, 0, q, 0); panel(F, 7.1, HALL); cope(F, HALL); };
  // shop windows of three metres from u-steps S (s of their starts) between y0 and y1
  const windows = (F, S, y1) => { lmBoxW(G, F, S[0], S[S.length - 1] + 3, 0, 0.3, -0.05, 0, DARK); for (const s of S) flat(F, s, s + 3, 0.3, y1, -0.02, CT.glass); lmBoxW(G, F, S[0], S[S.length - 1] + 3, y1, y1 + 0.12, -0.08, 0, DARK); };
  return { G, tiled, rib, panel, foot, cope, back, hall, windows };
}

function walls(T) {
  const { K, CT, flat } = T, { G, tiled, rib, panel, foot, cope, back, hall, windows } = pens(T);
  // the western hall and its loading bay
  hall(west(-0.1, -54.2, 0)); hall(lmWF(at(-0.2, -54.2), at(14.9, -78.2))); hall(north(14.9, 18.9, -78.2)); hall(north(29.4, 48, -78.2));
  for (const F of [lmWF(at(18.9, -78.2), at(18.8, -73.1)), north(18.8, 29.4, -73.1), lmWF(at(29.4, -73.1), at(29.4, -78.2))]) { foot(F); rib(F, 0, F.L, 0.42, HALL); cope(F, HALL); }
  { const F = north(18.8, 29.4, -78.2); lmBoxW(G, F, 0, F.L, 7.1, HALL, 0, 0.35, WHITE); for (const s of [0.25, F.L - 0.25]) lmBoxW(G, F, s - 0.25, s + 0.25, 0, 7.1, 0, 0.4, GREY); addLight(...F.at(F.L / 2, 6.4, 2), 2); }
  // the wings: [the wall, the top, where the red board runs, the windows, the canopy]
  for (const [F, b0, b1, W, c0, c1, mid] of [[north(48, 101.9, -90.2), 10.6, 40, [[13, 16, 19, 22], [34, 37, 40, 43, 46]], 10.6, 53.9, 25.5], [north(150.4, 192.3, -90.2), 0, 41.9, [[2.1, 5.1, 8.1, 11.1, 14.1]], 0, 19, 18]]) {
    foot(F); panel(F, 0.42, WING); cope(F, WING); back(F, HALL - 0.5, WING); for (const S of W) windows(F, S, 3.6);
    lmBoxW(G, F, b0, b1, 8.7, WING - 0.14, -0.1, 0, RED); { const t = CT.depoWords, w = 14.5, h = w * t.h / t.w; flat(F, mid - w / 2, mid + w / 2, 9.65 - h / 2, 9.65 + h / 2, -0.115, t); }
    lmBoxW(G, F, c0, c1, HEAD, HEAD + 0.36, -6.2, 0, hb('#c9cdcf')); for (let s = c0 + 3.5; s < c1; s += 7) { const [x, , z] = F.at(s, 0, -3.1); box(G, x, z, F.tx, F.tz, 0.6, 0.12, HEAD - 0.05, HEAD, hb('#fff6e0')); addLight(...F.at(s, HEAD - 0.1, -3.1), 2); }
  }
  { const F = north(48, 58.6, -90.2), S = lmWF(at(48, -78.2), at(47.9, -90.2)); lmBoxW(G, F, -0.08, F.L, 0.42, WING, -0.1, 0, RED); lmBoxW(G, S, 0, S.L + 0.1, 0.42, WING, -0.08, 0, RED); foot(S); cope(S, WING); back(S, HALL - 0.5, WING);   // the red block with its ladder
    for (const s of [4.2, 4.75]) lmBar(G, S.at(s, 2.6, -0.32), S.at(s, WING + 0.9, -0.32), 0.05, STEEL); for (let y = 2.8; y < WING + 0.2; y += 0.32) lmBar(G, S.at(4.2, y, -0.32), S.at(4.75, y, -0.32), 0.03, STEEL); for (const y of [3, 6, 9]) for (const s of [4.2, 4.75]) lmBar(G, S.at(s, y, -0.32), S.at(s, y, 0), 0.04, STEEL);
    const E = lmWF(at(48.4, -89.8), at(48.4, -40)); back(E, HALL - 0.5, HALL - 0.1); }
  // the middle part
  const M = north(101.9, 150.3, -96.5); windows(M, Array.from({ length: 16 }, (_, k) => 0.3 + 3 * k), 3.9); lmBoxW(G, M, 0, 0.3, 0, 4.3, -0.05, 0, RED); lmBoxW(G, M, 48.3, M.L, 0, 4.3, -0.05, 0, RED); lmBoxW(G, M, 0, M.L, 4.02, 4.3, -0.05, 0, GREY);
  lmBoxW(G, M, 0, M.L, 4.3, 5.9, -0.08, 0, RED); for (let s = 0; s < M.L - 0.1; s += M.L / 24) flat(M, s, s + M.L / 24, 5.9, 7.3, -0.02, CT.dark); panel(M, 7.3, MID);
  for (const F of [lmWF(at(101.9, -90.2), at(101.9, -96.5)), lmWF(at(150.35, -96.5), at(150.35, -90.2))]) { foot(F); lmBoxW(G, F, 0, F.L, 0.42, 4.3, 0, 0.02, hb('#d9dcdd')); lmBoxW(G, F, -0.02, F.L + 0.02, 4.3, MID, -0.06, 0, RED); }
  lmBoxW(G, M, 0, M.L, MID - 0.14, MID, -0.12, 1.1, GREY); back(M, HALL - 0.5, MID, 1.1);
  { const h = 3.5; name(T, M, M.L / 2 + NAME_W * h / 2, 8.0, h, 0.02); }
  for (const u of [108, 144]) { const F = u < 120 ? lmWF(at(101.9, -90.2), at(101.9, -96.5)) : lmWF(at(150.35, -96.5), at(150.35, -90.2)); addLight(...F.at(3.1, 4.1, -1.6), 2); }
  // the blank walls: to the east and to the yard, there under a narrow roof
  { const F = lmWF(at(192.3, -90.2), at(192.3, 0)); foot(F); rib(F, 0, F.L, 0.42, 7.1); panel(F, 7.1, HALL); lmBoxW(G, F, 0, 69, HALL, WING, 0, 0.3, WHITE); cope(F, HALL, 69, F.L); lmBoxW(G, F, 0, 69, WING, WING + 0.02, -0.1, 0.3, GREY); }
  { const F = south(0, 192.3, 0); foot(F); rib(F, 0, F.L, 0.42, 7.1); panel(F, 7.1, HALL); cope(F, HALL); lmBoxW(G, F, 0, F.L, 6.5, 6.62, -1.7, 0, STEEL); for (let s = 3; s < F.L; s += 6.2) lmBar(G, F.at(s, 5.6, -0.02), F.at(s, 6.5, -1.5), 0.06, STEEL); for (let s = 12; s < F.L; s += 28) addLight(...F.at(s, 6.3, -1.2), 2); }
}

/* On the roof: the edge of the higher part, the vaults of light over the western hall and along the yard, the small lights, vents */
function roof({ K }) {
  const G = K.plain, y = HALL - 0.45, put = (u, v, a, b, y0, y1, c) => { const [x, z] = at(u, v); box(G, x, z, ...FRAME.u, a, b, y0, y1, c); };
  put(47, -51, 0.15, 30, y, y + 0.4, GREY); put(119.5, -21, 72.6, 0.15, y, y + 0.4, GREY);
  const GLASS = hb('#a9b8bb');
  for (const [u, v] of [[23.6, -61.5], [23.4, -48], [23.3, -31.5], [23.2, -14], [159.7, -11.5], [172.2, -11.5], [184.3, -11.5]]) {
    const P = (a, b, c) => { const q = at(u + a, v + b); return [q[0], y + c, q[1]]; }, R = 2.1, L = 6.4, n = 8, p = k => { const t = Math.PI * k / n; return [-Math.cos(t) * R, 0.3 + Math.sin(t) * 1.1]; }; put(u, v, R + 0.1, L + 0.1, y, y + 0.3, GREY);
    for (let k = 0; k < n; k++) { const [a0, c0] = p(k), [a1, c1] = p(k + 1), m = (a0 + a1) / 2 / R; polyA(G, [P(a0, -L, c0), P(a1, -L, c1), P(a1, L, c1), P(a0, L, c0)], GLASS, FRAME.u[0] * m, 0.8, FRAME.u[1] * m); for (const s of [-1, 1]) polyA(G, [P(a0, s * L, 0.3), P(a1, s * L, 0.3), P(a1, s * L, c1), P(a0, s * L, c0)], sh(GLASS, 0.9), FRAME.v[0] * s, 0, FRAME.v[1] * s); }
  }
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { put(57 + i * 15.8, -80 + j * 16, 0.75, 0.75, y, y + 0.35, GREY); put(57 + i * 15.8, -80 + j * 16, 0.62, 0.62, y + 0.35, y + 0.5, GLASS); }
  for (const [u, v] of [[118, -88], [122, -88], [127, -87], [131, -88], [70, -50], [96, -36], [152, -60], [176, -40]]) put(u, v, 0.9, 0.6, y, y + 1.15, hb('#aab0b4'));
}

const LOOK = {   // the goods in the yard: the colours of a stack, what it is
  timber: ['#a5814f', '#b59667', '#937040'], brown: ['#8c6d48', '#7a5e3f', '#99805c'], yellow: ['#a98d3c', '#9c8135', '#b7a25c'], grey: ['#83878a', '#979b9c', '#6f7273'], red: ['#96443c', '#8a3933', '#a3605a'], blue: ['#3f5c85', '#54708f', '#a3a8ac'], white: ['#b9b9b4', '#abaca8', '#c6c6c1'], brick: ['#87483a', '#793c2e', '#935646'], garden: ['#4c7a45', '#7c5a3c', '#3c6a52'],
};
function yard(T, W) {
  const { K } = T, G = K.plain, { G: G2, rib } = pens(T);
  for (const o of W.solids) {
    record({ ring: Float32Array.from(o.ring), bb: o.bb, kind: 5, top: o.ht, y: o.y, base: 0, prop: true });
    const e = Math.max(0.005, o.ha - o.hb); wallSegment(o.cx - o.ux * e, o.cz - o.uz * e, o.cx + o.ux * e, o.cz + o.uz * e, o.hb, o.y); if (o.k === 'stack' || o.k === 'shed') topSet(o.ring, o.y);
    const a = Math.abs(o.ux * FRAME.u[0] + o.uz * FRAME.u[1]) > 0.7 ? o.ha : o.hb, b = a === o.ha ? o.hb : o.ha, put = (u, v, p, q, y0, y1, c) => { const [x, z] = at(o.u + u, o.v + v); box(G, x, z, ...FRAME.u, p, q, y0, y1, c); }, r = k => rnd(o.no * 131 + 7, k);
    level(o.base, () => {
      if (o.k === 'post') put(0, 0, a, b, 0, o.ht, STEEL);
      else if (o.k === 'wall') {
        const F = o.v > 20 ? [south(o.u - a, o.u + a, o.v + b), north(o.u - a, o.u + a, o.v - b)] : [west(o.u - a, o.v - b, o.v + b), east(o.u + a, o.v - b, o.v + b)];
        for (const f of F) { lmBoxW(G2, f, 0, f.L, 0, 0.42, -0.06, 0, CONC); rib(f, 0, f.L, 0.42, WALL_H); } lmBoxW(G2, F[0], -0.05, F[0].L + 0.05, WALL_H, WALL_H + 0.1, -0.05, 2 * Math.min(a, b) + 0.05, WHITE);
        if (o.v > 20) name(T, F[0], F[0].L - 29, 2.0, 2.7, 0.01); else name(T, F[0], F[0].L - 2.4, 1.9, 2.5, 0.01);
      } else if (o.k === 'shed') shed(put, a, b, o, r); else if (o.look === 'plant') plants(put, a, b, o.ht, r, G, o); else if (o.look === 'coil') coils(G, o, a, b);
      else {   // pallets side by side, each its own height
        const m = Math.max(1, Math.round(2 * a / 1.25)), n = Math.max(1, Math.round(2 * b / 1.05)), C = LOOK[o.look].map(c => hb(c));
        for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
          const k = i * 7 + j, u = -a + (2 * i + 1) * a / m, v = -b + (2 * j + 1) * b / n, p = a / m - 0.05, q = b / n - 0.04, h = o.ht * (0.7 + 0.3 * r(k)), c = C[Math.floor(r(k + 50) * 3)]; put(u, v, p, q, 0, 0.13, hb('#a98a5e'));
          const l = Math.max(2, Math.round((h - 0.13) / 0.26)); for (let y = 0; y < l; y++) put(u, v, p - (y % 2) * 0.025, q - (y % 2) * 0.02, 0.13 + (h - 0.13) * y / l, 0.13 + (h - 0.13) * (y + 1) / l - 0.012, sh(c, 0.94 + 0.1 * r(k * 5 + y)));
        }
      }
    });
  }
  // the fences of welded mesh, each span on its own ground
  for (const [u0, v0, u1, v1] of MESH) {
    const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(L / 2.5)), P = k => at(u0 + (u1 - u0) * k / n, v0 + (v1 - v0) * k / n);
    for (let k = 0; k < n; k++) {
      const [ax, az] = P(k), [bx, bz] = P(k + 1), y = Math.max(terrainH(ax, az), terrainH(bx, bz)), w = 2.5 / 9; wallSegment(ax, az, bx, bz, 0.05, y + MESH_H);
      level(y, () => {
        const Q = (t, h) => [ax + (bx - ax) * t, h, az + (bz - az) * t]; lmBar(G, Q(0, 0), Q(0, MESH_H + 0.05), 0.07, STEEL); if (k === n - 1) lmBar(G, Q(1, 0), Q(1, MESH_H + 0.05), 0.07, STEEL);
        for (let h = 0.12; h < MESH_H; h += 0.24) lmBar(G, Q(0, h), Q(1, h), 0.014, STEEL); for (let t = w / 2.5; t < 0.99; t += w / 2.5) lmBar(G, Q(t, 0.08), Q(t, MESH_H - 0.05), 0.011, STEEL);
      });
    }
  }
}
// a rack under its own roof: steel posts, three shelves, a sheet of ribbed steel over it
function shed(put, a, b, o, r) {
  const n = Math.max(2, Math.round(a / 1.4)), TOP = hb('#7f95a3'), BEAM = hb('#d8691e'), S = o.look === 'garden' ? [0.1, 1.25, 2.2] : [0.1, 1.45, 2.8], sag = o.ht - 0.12;
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) put(-a + 0.06 + (2 * a - 0.12) * i / n, s * (b - 0.06), 0.05, 0.05, 0, sag, STEEL);
  put(0, 0, a + 0.15, b + 0.25, sag, o.ht, TOP); for (let u = -a; u <= a; u += 0.5) put(u, 0, 0.05, b + 0.26, o.ht, o.ht + 0.04, sh(TOP, 1.12));
  for (const y of S.slice(1)) for (const s of [-1, 1]) put(0, s * (b - 0.06), a, 0.03, y - 0.12, y, BEAM);
  S.forEach((y, j) => { for (let i = 0; i < n; i++) {
    const u = -a + (2 * i + 1) * a / n, w = a / n - 0.1, h = (S[1] - 0.35) * (0.6 + 0.4 * r(i * 3 + j));
    if (o.look === 'garden') { const C = LOOK[['garden', 'brown', 'grey', 'yellow'][Math.floor(r(i + j * 9) * 4)]]; for (let k = 0; k < 3; k++) put(u - w + w * (2 * k + 1) / 3, 0, w / 3 - 0.03, b - 0.12, y, y + h * (0.6 + 0.4 * r(i + k * 5 + j)), hb(C[k])); }
    else { const C = o.look === 'pipe' ? ['#d9702c', '#cf6322', '#e08444'] : ['#c39a62', '#d2b07c', '#b0884f'], m = 5, l = Math.max(2, Math.round(h / 0.17)); for (let q = 0; q < l; q++) for (let k = 0; k < m; k++) put(u, -b + 0.14 + (2 * b - 0.28) * (k + 0.5) / m, a / n - 0.02, (b - 0.14) / m - 0.02, y + q * 0.17, y + q * 0.17 + 0.15, hb(C[(q + k + i) % 3])); }
  } });
}
// tables of the garden store: pots with something green
function plants(put, a, b, h, r, G, o) { put(0, 0, a, b, h - 0.42, h - 0.34, STEEL); for (const s of [-1, 1]) for (const q of [-1, 1]) put(s * (a - 0.1), q * (b - 0.1), 0.04, 0.04, 0, h - 0.42, STEEL); for (let u = -a + 0.25, k = 0; u < a - 0.1; u += 0.42) for (const v of [-0.5, 0, 0.5]) { k++; const [x, z] = at(o.u + u, o.v + v), s = 0.13 + 0.07 * r(k), t = 0.16 + 0.22 * r(k + 90), y = h - 0.14; lmLathe(G, x, z, h - 0.34, [[0.07, 0], [0.11, 0.2]], 7, hb('#7a4630')); lmLathe(G, x, z, y, [[0.05, 0], [s, t * 0.35], [s * 0.8, t * 0.75], [0.01, t]], 7, hb(['#3f6b30', '#345c2b', '#567c3b', '#94424f'][Math.floor(r(k + 40) * 4)])); } }
// coils of black pipe, lying one on another
function coils(G, o, a, b) { const c = hb('#26282a'); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const [x, z] = at(o.u - a + (2 * i + 1) * a / 4, o.v - b + (2 * j + 1) * b / 2), n = 3 + (i + j) % 3; for (let k = 0; k < n; k++) lmLathe(G, x, z, k * 0.36, [[0.42, 0.02], [0.78, 0], [0.84, 0.17], [0.78, 0.34], [0.42, 0.32], [0.38, 0.17], [0.42, 0.02]], 14, sh(c, 0.9 + 0.25 * (k % 2))); } }

// the asphalt of the yard, the lighter paving along the front
function ground() {
  const B = new GB(false), lay = (ring, col) => { const t0 = triangulate([ring.flatMap(([u, v]) => at(u, v))]), { flat, tris } = TERR.on ? subTris(t0.flat, t0.tris, 0.25) : t0, v = B.v; B.ensure(flat.length / 2); for (let i = 0; i < flat.length; i += 2) B.vert(flat[i], 0, flat[i + 1], 0, 1, 0, hb(col)); for (let i = 0; i < tris.length; i += 3) B.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]); };
  lay([[-0.5, -1], [193, -1], [195, 29.6], [108.4, 29.6], [108.4, 26.7], [-0.5, 26.7]], '#626160');
  lay([[18.5, -72], [47.5, -72], [47.5, -88], [193, -88], [198, -105], [40, -105.5], [18.5, -84]], '#8f8b84');
  const m = B.mesh(M_ASPH); if (m) { m.name = 'depo ground'; m.renderOrder = -37.4; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
}

/* T: { K, KS, CT, flat }: the builders of the landmarks and the atlas of shops.js; part: the building it claimed */
function depoStore(T, part) {
  STATE.GBC = part.gbc; walls(T); roof(T); STATE.GBC = null;
  yard(T, depoWorld(TERR.on ? terrainH : () => 0)); ground(); STATE.GBC = null;
}

export { depoStore };
