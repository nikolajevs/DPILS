import { STATE } from '../core/state.js';
import { GB } from '../core/geometry.js';
import { LAY } from '../core/paving.js';
import { STUFF } from '../core/stuff.mjs';
import { area2, hb, reversed, sh, triangulate } from '../core/util.js';
import { bench } from '../landmarks/bench.js';
import { LM_TREES, lmW } from '../landmarks/core.js';
import { Ink } from '../petera/shapes.js';
import { plantFlowers } from '../landmarks/unity-square.js';
import { lmFlag } from '../landmarks/university.js';
import { scene } from '../render/renderer.js';
import { M_PAVE } from '../world/data.js';
import { groundSurf } from '../world/ground.js';
import { addLight } from '../world/lamp-light.js';
import { TERR, subTris, terrainH } from '../world/terrain.js';
import { F } from './plan.mjs';
import { ARC, CABIN, COOLER, FENCE, FENCE_TOP, FLAGS, GATES, LAMPS, POTS, ROUND, SUB, TANK, TOWERS, TREE } from './yard-plan.mjs';
import { standPost } from '../world/street-posts.js';

/* ---------- the square before the ice hall and the yard behind it ----------
   What yard-plan.mjs lays out, drawn, by the orthophoto of LGIA and photographs: the square of block paving with the round of
   three towers of flowers, the striped steps to the hall, the bands of dark and red blocks along the curved glass, the car park
   and the walks at both long sides; tubs of flowers, slim lamps of two posts, six flagpoles; the concrete yard with its fence of
   red beams, the cabins and the cooling frame in it. */
let seed = 1999; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const level = (x, z) => { const b = terrainH(x, z); return (X, y, Z) => b - terrainH(X, Z); };
// draws at (u, v) of the hall with heights over the ground there
const stand = (u, v, draw) => { const [x, z] = lmW(F, u, v), was = STATE.GBC; STATE.GBC = TERR.on ? level(x, z) : null; try { draw(x, z); } finally { STATE.GBC = was; } };
const SAND = '#a59d90', DARK = '#6d6c6c', ROSE = '#96716a', WALK = '#97938b', CONC = '#a19e96', DISC = '#77787a';
const polar = (r, a) => [ARC.u - r * Math.cos(a), ARC.v + r * Math.sin(a)], on = (r, a) => [ROUND.u + r * Math.cos(a), ROUND.v + r * Math.sin(a)];
const arcs = (at, r0, r1, a0, a1, n = Math.max(3, Math.ceil(Math.abs(a1 - a0) * Math.max(r0, r1) / 1.6))) => [...Array.from({ length: n + 1 }, (_, i) => at(r0, a0 + (a1 - a0) * i / n)), ...Array.from({ length: n + 1 }, (_, i) => at(r1, a1 + (a0 - a1) * i / n))];
const disc = r => Array.from({ length: 48 }, (_, i) => on(r, i * Math.PI / 24)), hoop = (r0, r1) => [0, 1, 2, 3].map(q => arcs(on, r0, r1, q * Math.PI / 2, (q + 1) * Math.PI / 2));
const A0 = -0.94, A1 = 0.62;   // the bands along the glass: from the north to the south
// the paving, in the order it is laid: [the colour, the pattern, the outlines in the frame of the hall]
const PAVES = [
  [WALK, 'SETT', [[[-12, -33.8], [77, -33.8], [77, -27.4], [-12, -27.4]], [[-9, 23.9], [91, 23.9], [91, 27.2], [-4, 27.2]], [[74, 17.8], [80.4, 17.8], [80.4, 24], [74, 24]], [[74.9, -28], [80.6, -28], [80.6, -20.3], [74.9, -20.3]]]],
  [CONC, 'FLAT', [[[70.6, -20.3], [80.4, -20.3], [83.7, -13.2], [85.6, -6], [86, -2], [85.4, 6], [82.9, 14], [79.9, 17.8], [70.6, 17.8]]]],
  [SAND, 'SLAB', [
    [[-66, -51], [-47, -51], [-36, -47.5], [-28, -43.5], [-21, -38.5], [-13, -33.8], [-8, -33.8], [-8, -27], [-20, -14], [-25.3, -7], [-31, -7], [-33, -13], [-36, -19.5], [-42, -26.5], [-50, -30.5], [-56, -31.5], [-56, -22], [-52, -16], [-58, -14], [-61, -22], [-64, -38]],
    arcs(polar, 27.2, 36.2, A0, A1), [[-20.5, 14], [-12.3, 16], [-6, 16.8], [0, 20], [0, 24], [-10, 27.2], [-16, 23.5]], [[-16, -28], [-6, -30], [1, -30], [1, -20], [-6, -16.8], [-13, -16]], disc(ROUND.r), [[-35.5, -7], [-24.4, -7], [-24.4, 5.6], [-35.5, 5.6]], [[-33, 5.4], [-24.4, 5.4], [-23, 11], [-20.6, 14.6], [-26.6, 22], [-32.5, 26.4], [-40.2, 17.2], [-36, 13.8], [-33.3, 10.2]]
  ]],
  [ROSE, 'BRICK', [[[-31, -7], [-25.3, -7], [-26.3, -11.5], [-29.4, -17.6], [-33.4, -23], [-36.2, -20.2], [-33.2, -13.8]], [[-32.6, 5.6], [-26.2, 5.6], [-28.4, 11.4], [-32, 16.4], [-36.6, 21], [-40.2, 17.2], [-36, 13.8], [-33.3, 10.2]], ...hoop(5.2, 5.9), ...hoop(16.4, 17), arcs(polar, 28.2, 29, A0, A1), arcs(polar, 34.7, 35.6, A0, A1)]],
  [DARK, 'BRICK', [...[17.3, 19.5, 21.6, 23.6, 25.4].map(r => arcs(on, r - 0.1, r + 0.9, -Math.asin(5.8 / r), Math.asin(6.7 / r))), ...hoop(10.4, 11.5), ...[30.1, 31.5, 32.9].map(r => arcs(polar, r, r + 0.65, A0, A1)),
    // the bands go on over the car park; the net on the southern slope
    ...[[[-50, -31], [-42, -28.4], [-35, -24], [-29, -18.5], [-25.2, -12]], [[-47, -41.5], [-36, -38.3], [-27, -32.4], [-20.4, -26]]].map(L => [...L, ...L.slice().reverse().map(([u, v]) => [u + 0.3, v - 0.42])]), ...[0, 1, 2, 3].map(i => { const u = -24.6 - 0.3 * i, v = 7.4 + 4.4 * i; return [[u + 2 * (i > 1 ? 0.3 : 0), v], [u - 7.2 - 0.6 * i, v + 2.1 - 0.9 * i + 1.6 * (i > 1 ? 1 : 0)], [u - 7.3 - 0.6 * i, v + 2.35 - 0.9 * i + 1.6 * (i > 1 ? 1 : 0)], [u + 2 * (i > 1 ? 0.3 : 0), v + 0.25]]; })]],
  [DISC, 'FIELD', [disc(5.2)]]
];
// a sheet laid on the ground as it is drawn (groundSurf), all the outlines of one colour together
function sheets(rings, mat, col, order, kind) {
  const b = new GB(false); b.layKind = kind;
  for (const ring of rings) {
    let r = Float32Array.from(ring.flatMap(([u, v]) => lmW(F, u, v))); if (area2(r) < 0) r = reversed(r); const t = triangulate([r]), { flat, tris } = TERR.on ? subTris(t.flat, t.tris, 0.05) : t; b.ensure(flat.length / 2); const v = b.v;
    for (let i = 0; i < flat.length; i += 2) b.vert(flat[i], TERR.on ? Math.max(0, groundSurf(flat[i], flat[i + 1]) - terrainH(flat[i], flat[i + 1])) : 0, flat[i + 1], 0, 1, 0, col); for (let i = 0; i < tris.length; i += 3) b.triUp(v + tris[i], v + tris[i + 1], v + tris[i + 2]);
  }
  const m = b.mesh(mat); if (m) { m.renderOrder = order; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
}

const RED = hb('#6a2325'), IRON = hb('#45484b'), ZINC = hb('#b9bcbd'), WHITE = hb('#d8dad9'), STONE = hb('#9f9b92'), LEAF = hb('#3d5a2a');
// what the pen P draws while draw runs goes into a post that a car knocks down (src/world/street-posts.js)
const post = (P, x, z, o, draw) => standPost(x, z, o, ({ plain }) => { const was = P.B; P.B = plain; try { draw(); } finally { P.B = was; } });
const of = (P, kind, draw) => { const was = P.B.stuff; P.B.stuff = STUFF[kind]; draw(); P.B.stuff = was; };
// a ring of stones round (u, v)
const ringOf = (P, u, v, r0, r1, h, k) => P.turn(u, v, -0.1, [[r1, 0], [r1, h + 0.1], [r0, h + 0.1], [r0, 0]], 24, k);

function square(P, flowers) {
  const plant = (kind, u, v, y, s) => { const [x, z] = lmW(F, u, v); flowers.push([kind, x, y, z, s]); };
  stand(ROUND.u, ROUND.v, () => ringOf(P, ROUND.u, ROUND.v, 5.15, 5.35, 0.1, STONE));
  // the towers: five tubs one over another, geraniums hanging over their rims
  for (const [u, v] of TOWERS) stand(u, v, () => {
    P.turn(u, v, 0, [[0.95, -0.1], [0.95, 0.12], [0.9, 0.12]], 10, hb('#6f7275')); for (let i = 0; i < 5; i++) { const r = 0.86 - 0.15 * i, y = 0.1 + 0.42 * i; P.turn(u, v, y, [[r * 0.82, 0], [r, 0.3], [r - 0.05, 0.3], [0, 0.26]], 10, hb('#7c8083')); P.turn(u, v, y + 0.1, [[r * 0.95, 0], [r + 0.1, 0.12], [r + 0.06, 0.26], [r * 0.5, 0.34]], 9, sh(LEAF, 0.85 + 0.06 * i)); const n = Math.round(15 * r) + 3; for (let j = 0; j < 2 * n; j++) { const a = (j + rnd() * 0.7) * Math.PI / n, q = r * (j % 2 ? 1.02 : 0.72); plant(rnd() < 0.72 ? 5 : 0, u + q * Math.cos(a), v + q * Math.sin(a), y + (j % 2 ? 0.16 : 0.26), 0.95 + rnd() * 0.5); } }
  });
  for (const [u, v] of POTS) stand(u, v, () => { of(P, 'plastic', () => P.turn(u, v, 0, [[0.3, 0], [0.42, 0.68], [0.47, 0.7], [0.47, 0.82], [0.41, 0.82], [0.4, 0.74], [0, 0.72]], 16, WHITE)); for (let j = 0; j < 13; j++) { const a = j * 2.4, q = 0.34 * Math.sqrt((j + 0.5) / 13); plant(j % 3 ? 3 : 0, u + q * Math.cos(a), v + q * Math.sin(a), 0.72, 0.9 + rnd() * 0.4); } });
  for (const [u, v] of LAMPS) stand(u, v, (x, z) => post(P, x, z, { kind: 'park', h: 3.32, r: 0.12 }, () => { of(P, 'paint', () => { P.box(u - 0.14, u + 0.14, v - 0.2, v + 0.2, 0, 0.03, IRON); for (const s of [-1, 1]) { P.bar([u, v + 0.1 * s, 0], [u, v + 0.07 * s, 1.7], 0.075, IRON); P.bar([u, v + 0.07 * s, 1.7], [u, v + 0.11 * s, 3.05], 0.075, IRON); } for (const y of [0.55, 1.6, 2.5]) P.box(u - 0.03, u + 0.03, v - 0.09, v + 0.09, y, y + 0.05, IRON); P.prism([[u - 0.16, v - 0.12], [u + 0.16, v - 0.12], [u + 0.16, v + 0.12], [u - 0.16, v + 0.12]], 3.05, 3.1, IRON); P.box(u - 0.24, u + 0.24, v - 0.22, v + 0.22, 3.26, 3.32, IRON); }); P.turn(u, v, 3.1, [[0.14, 0], [0.24, 0.16]], 4, hb('#e9e6da')); addLight(x, 3.2, z, 1); }));
  // the flags: of Latvia, of Europe, of Latvia again; three bare poles
  FLAGS.forEach(([u, v], i) => stand(u, v, (x, z) => post(P, x, z, { kind: 'flag', h: 9.15, r: 0.08 }, () => { const d = [0.85, 0.53], G = P.B; if (i % 2 === 0 && i < 4) { lmFlag(G, x, z, 0, 9, d, 1.9); return; } of(P, 'zinc', () => P.turn(u, v, 0, [[0.07, 0], [0.045, 9], [0.06, 9.03], [0, 9.12]], 7, ZINC)); if (i === 1) { const q = s => { const [a, b] = lmW([0, 0, F[2], -F[3]], d[0] * s, d[1] * s); return [u + a, v + b]; }, [e, f] = q(1.9), n = [-(f - v) / 1.9, (e - u) / 1.9]; for (const m of [1, -1]) { P.face([[u, v, 7.85], [e, f, 7.8], [e, f, 8.85], [u, v, 8.9]], [n[0] * m, n[1] * m, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], hb('#1f3d8c')); for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, t = 0.95 + 0.3 * Math.cos(a), y = 8.35 + 0.3 * Math.sin(a), [g, h] = q(t), o = 0.012 * m; P.face([[g - 0.03 * (e - u) / 1.9 + n[0] * o, h - 0.03 * (f - v) / 1.9 + n[1] * o, y], [g + n[0] * o, h + n[1] * o, y - 0.035], [g + 0.03 * (e - u) / 1.9 + n[0] * o, h + 0.03 * (f - v) / 1.9 + n[1] * o, y], [g + n[0] * o, h + n[1] * o, y + 0.035]], [n[0] * m, n[1] * m, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], hb('#e8c33a')); } } } })));
  stand(...TREE, () => ringOf(P, ...TREE, 1.05, 1.25, 0.28, STONE));
  for (const [u, v, a] of [[-53.5, 14.4, 0], [-49.4, 14.6, 0], [-40.2, 10.6, -0.75]]) stand(u, v, (x, z) => bench(x, z, a + Math.atan2(F[3], F[2]), { wood: '#8a5a38' }));
}

/* ---- the yard: the fence, its open gates, what stands there ---- */
function yard(P) {
  const beams = (p, q, foot) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l], N = 6, h = (FENCE_TOP - foot - 0.12) / N; for (let i = 0; i < N; i++) { const y = foot + 0.12 + h * i, k = sh(RED, i % 2 ? 0.92 : 1.06); for (const s of [-1, 1]) for (const [d, y0, y1, c] of [[0.1, y + 0.02, y + h * 0.3, 1.05], [0.03, y + h * 0.3, y + h * 0.7, 0.72], [0.1, y + h * 0.7, y + h - 0.02, 1.05]]) P.face([[p[0] + n[0] * d * s, p[1] + n[1] * d * s, y0], [q[0] + n[0] * d * s, q[1] + n[1] * d * s, y0], [q[0] + n[0] * d * s, q[1] + n[1] * d * s, y1], [p[0] + n[0] * d * s, p[1] + n[1] * d * s, y1]], [n[0] * s, n[1] * s, 0], [[0, 0], [l, 0], [l, h], [0, h]], sh(k, c)); P.face([[p[0] - n[0] * 0.1, p[1] - n[1] * 0.1, y + h - 0.02], [q[0] - n[0] * 0.1, q[1] - n[1] * 0.1, y + h - 0.02], [q[0] + n[0] * 0.1, q[1] + n[1] * 0.1, y + h - 0.02], [p[0] + n[0] * 0.1, p[1] + n[1] * 0.1, y + h - 0.02]], [0, 0, 1], [[0, 0], [l, 0], [l, 1], [0, 1]], k); } };
  const foot = (u, v) => terrainH(...lmW(F, u, v)), was = STATE.GBC; STATE.GBC = TERR.on ? (x, y, z) => -terrainH(x, z) : null;   // heights absolute
  try {
    of(P, 'paint', () => {
      for (const L of FENCE) for (let i = 0; i < L.length; i++) { const [u, v] = L[i]; P.box(u - 0.11, u + 0.11, v - 0.11, v + 0.11, foot(u, v) - 0.2, FENCE_TOP + 0.05, sh(RED, 0.8)); if (i) beams(L[i - 1], L[i], Math.min(foot(u, v), foot(...L[i - 1]))); }
      // the gates, folded back into the yard along their posts
      for (const [u0, v0, u1, v1] of GATES) { const s = v0 < 0 ? 1 : -1; for (const [u, e] of [[u0, 1], [u1, -1]]) { const y = foot(u, v0) + 0.12, v2 = v0 + 2.55 * s; for (let j = 0; j < 9; j++) { const t = v0 + (v2 - v0) * j / 8; P.bar([u + 0.14 * e, t, y], [u + 0.14 * e, t, y + 1.95], 0.05, RED); } for (const h of [0.03, 0.95, 1.95]) P.bar([u + 0.14 * e, v0, y + h], [u + 0.14 * e, v2, y + h], 0.07, RED); } void v1; }
    });
    const cab = ({ at: [u0, u1, v0, v1], y }, k, roof, rib = 0.5) => { const y0 = foot((u0 + u1) / 2, (v0 + v1) / 2) - 0.15; P.box(u0, u1, v0, v1, y0, y, k); P.box(u0 - 0.08, u1 + 0.08, v0 - 0.08, v1 + 0.08, y - 0.02, y + 0.1, roof); for (let v = v0 + rib / 2; v < v1; v += rib) for (const [a, b] of [[u0 - 0.02, u0], [u1, u1 + 0.02]]) P.box(a, b, v, v + 0.04, y0, y, sh(k, 0.85)); return y0 + 0.15; };
    of(P, 'paint', () => {
      { const y = cab(CABIN, hb('#a9aaa6'), hb('#5d6062')), [u0, u1, v0, v1] = CABIN.at; P.box(u1, u1 + 0.03, v0 + 0.5, v0 + 1.35, y, y + 2.05, hb('#6b6e70')); void u0; void v1; }
      // the frame of the coolers: a box of louvres, two fans on top
      { const y = cab(COOLER, hb('#c9cccc'), hb('#8f9496'), 0.9), [u0, u1, v0, v1] = COOLER.at; for (let h = y + 0.5; h < COOLER.y - 0.3; h += 0.2) for (const u of [u0 - 0.03, u1 + 0.03]) P.box(u - 0.01, u + 0.01, v0 + 0.15, v1 - 0.15, h, h + 0.1, hb('#7c8183')); for (let i = 0; i < 4; i++) P.turn((u0 + u1) / 2, v0 + (v1 - v0) * (i + 0.5) / 4, COOLER.y + 0.08, [[0.8, 0], [0.8, 0.28], [0.74, 0.28], [0.74, 0.1], [0, 0.1]], 16, hb('#6d7274')); }
      cab(TANK, hb('#33587a'), hb('#2b4b69'), 0.28);
      { const y = cab(SUB, hb('#c3c7c9'), hb('#b0b4b6'), 9), [u0, u1, v0, v1] = SUB.at; for (const [v, n] of [[v0, -1], [v1, 1]]) for (const u of [u0 + 0.75, u0 + 1.8, u0 + 2.85]) { const e = v + 0.02 * n; P.box(u - 0.46, u + 0.46, Math.min(v, e), Math.max(v, e), y + 0.15, y + 2.1, hb('#b6bbbe')); P.box(u - 0.07, u + 0.07, Math.min(v, e + 0.01 * n), Math.max(v, e + 0.01 * n), y + 1.5, y + 1.64, hb('#d9b02c')); P.bar([u + 0.38, e + 0.02 * n, y + 1], [u + 0.38, e + 0.02 * n, y + 1.18], 0.03, IRON); } void u1; }
    });
  } finally { STATE.GBC = was; }
}

function lmLedusYard(K) {
  const was = STATE.GBC; STATE.GBC = null; let order = -36.5; for (const [col, kind, rings] of PAVES) sheets(rings, M_PAVE, hb(col), order += 0.02, LAY[kind]);
  const P = new Ink(K.plain, F), flowers = []; square(P, flowers); yard(P); plantFlowers(flowers, rnd); STATE.GBC = was;
}
// the clipped bushes by the long walls, between the stairs; the shrubs at the flags (kind 4: a bush)
for (const [u, v, h, r] of [[21, -22.9, 1.3, 1], [23.4, -23, 1.2, 0.95], [38.6, -22.9, 1.3, 1], [41.2, -22.9, 1.2, 0.9], [57, -23, 1.3, 1], [1.4, -22.7, 1.1, 0.9], [21.4, 22.9, 1.4, 1.1], [23.6, 22.9, 1.3, 1], [38.8, 22.9, 1.3, 1.05], [41, 22.9, 1.2, 0.95], [57.4, 22.9, 1.3, 1], [60, 22.9, 1.2, 0.9], [-33.2, 21.4, 1.5, 1.6], [-36.5, 24.6, 1.4, 1.5]]) { const [x, z] = lmW(F, u, v); LM_TREES.push([x, z, 4, h, r]); }

export { lmLedusYard };
