import { CAFE, COURT_DOOR, DOORS_OUT, PADS, RAMPS, THICK, parapetAt, stepsAt, vaultAt } from './ramps.mjs';
import { FORECOURT } from './yard-plan.mjs';
import { FORT_BLD } from './houses.mjs';
import { fortLatheAx } from './monuments.js';
import { groundH } from './ground-height.js';
import { rampBody, rampSteps } from './ramps.js';
import { standing } from './stand.js';
import { KIND, SHUT } from './town-material.js';
import { Wall, patchOf, townDraw } from './town.js';
import { lmBar, lmBoxL, lmLathe } from '../landmarks/helpers.js';
import { hedge } from '../landmarks/hedges.js';
import { lmW } from '../landmarks/frame.mjs';
import { topSet } from '../buildings/roofs.js';
import { walkSlab } from '../world/walkgrid.js';
import { polyA } from '../core/geometry.js';
import { hash, hb, sh } from '../core/util.js';

/* ---------- round the Mark Rothko Art Centre, the artillery arsenal ----------
   At the end of each wing a low annex under a terrace, up to it a flight of granite steps between two broad parapets under
   blue zinc, a vault below them one walks through (the plan: ramps.mjs, yard-plan.mjs); in the court the platform before
   the doors with a canopy of tilted boards and glass, troughs of juniper, two old guns, the terrace of the café. Sizes by
   the lidar and the aerial photograph of LGIA, the look by street photographs (Mapillary, 2020–2024, only looked at). */
const { f: F, y: FLOOR } = FORT_BLD.find(b => b.key === 'art'), P0 = { x1: F[0], z1: F[1], L: 119 };
const NORTH = { ...P0, tx: F[2], tz: F[3], nx: F[3], nz: -F[2] }, SOUTH = { ...P0, tx: -F[2], tz: -F[3], nx: -F[3], nz: F[2] };   // frames of a wall: s is u and d is −v; s is −u and d is v
const END = [{ ...P0, tx: F[3], tz: -F[2], nx: -F[2], nz: -F[3] }, { ...P0, tx: -F[3], tz: F[2], nx: F[2], nz: F[3] }];   // the free end of an annex: s is −v (v), d is −u (u)
const YELLOW = '#eeb448', WHITE = '#e9e5dc', ZINC = '#596877', GRANITE = '#a0978d', WOOD = '#4a3a31';

function annex(K, i) {
  const r = RAMPS[i], { out, inn, wide, wall, brow, far, side, head, end, up, high, low, vault: [m, w, ys, crown] } = r, s = Math.sign(head - end), base = groundH(...lmW(F, r.foot, (r.v0 + r.v1) / 2)) + 0.02, FL = FLOOR - base, foot = -0.6;
  standing(base, () => rampSteps(K, r), false); rampBody(r, base);
  townDraw(...lmW(F, brow, out), base, (B, G) => {
    const W = new Wall(B, G, NORTH, 200 * i, 0, 0, 7), O = new Wall(B, G, SOUTH, 200 * i + 130, 0, 0, 7), E = new Wall(B, G, END[i], 200 * i + 60, 0, 0, 7), k = (c, kind = KIND.plain, wear = 0, under) => W.look(hb(c), kind, wear, under ? patchOf({ patch: under }) : 0);
    const wallK = k(YELLOW, KIND.old, 0.05, '#a87a62'), clean = k(YELLOW), white = k(WHITE), zinc = k(ZINC), seam = k('#475461'), stone = k('#928b85', KIND.stone, 0.1), dim = k('#8d8069', KIND.render, 0.2), wood = k(WOOD, KIND.boards), groove = k('#2c211b'), D = -wide, V = -out, Y = up + high;
    const top = u => ((u - head) * s >= 0 ? Y : parapetAt(r, u)), deck = u => ((u - head) * s >= 0 ? up : stepsAt(r, u)) - 0.3, arch = u => Math.abs(u - m) < w - 1e-6, N = 14, samples = Array.from({ length: N + 1 }, (_, j) => m - w * Math.cos(Math.PI * j / N));
    const cuts = (a, b, more) => [...new Set([Math.min(a, b), Math.max(a, b), ...more.filter(u => u > Math.min(a, b) && u < Math.max(a, b))])].sort((p, q) => p - q);
    // a wall along the ramp from a to b on the plane d, q: the way it looks along it, between two heights
    const run = (a, b, d, q, lo, hi, look) => { const C = cuts(a, b, [head, ...samples]); for (let j = 0; j + 1 < C.length; j++) { const p = C[j], t = C[j + 1], v = arch((p + t) / 2) && lo === under, L = u => (v ? Math.max(ys, vaultAt(r, u)) : lo(u)); W.face([[p, d, L(p)], [t, d, L(t)], [t, d, hi(t)], [p, d, hi(p)]], [0, q, 0], look); } }, under = () => foot;
    // the faces: of the ramp, of the annex over 4.2 m, of the parapets to the steps and to the court, their ends at the foot
    run(end, brow, V, 1, under, top, wallK); run(brow, far, D, 1, () => 4.2, top, clean); run(end, far - s * THICK, V - THICK, -1, deck, top, clean); run(end, side, THICK - inn, 1, deck, top, clean); run(end, side, -inn, -1, under, top, wallK);
    const across = (u, q, d0, d1, y0, y1, look) => W.face([[u, d0, y0], [u, d1, y0], [u, d1, y1], [u, d0, y1]], [q, 0, 0], look);
    across(brow, -s, V, D, foot, top(brow), clean); across(far - s * THICK, -s, -wall, V - THICK, up - 0.1, Y, clean); for (const [d0, d1] of [[V - THICK, V], [-inn, THICK - inn]]) across(end, -s, d0, d1, foot, low, stone);
    { const q = i ? 1 : -1, a = i ? wide : -wall, b = i ? wall : -wide; E.plane(a, b, foot, Y, q * far, [], clean); rails(E, a, b, q * far, () => Y); E.box(a, b, q * far, q * far + 0.06, foot, FL, stone, 'ft'); E.box(a, b, q * far, q * far + 0.025, FL, 1.05, clean, 'ft'); E.box(i ? a : b - 0.3, i ? a + 0.3 : b, q * far, q * far + 0.06, Y - 0.85, Y - 0.34, white, 'flr'); }
    /* the white mouldings under the zinc, parallel to it: a band and, at the level of the terrace, a cornice of two steps */
    function rails(w0, a, b, d, t) {
      for (const [y0, y1, o] of [[-0.36, -0.14, 0.05], [-1.07, -0.93, 0.07], [-0.93, -0.82, 0.14]]) {
        w0.face([[a, d + o, t(a) + y0], [b, d + o, t(b) + y0], [b, d + o, t(b) + y1], [a, d + o, t(a) + y1]], [0, 1, 0], white); w0.face([[a, d, t(a) + y1], [b, d, t(b) + y1], [b, d + o, t(b) + y1], [a, d + o, t(a) + y1]], [0, 0, 1], white); w0.face([[a, d, t(a) + y0], [b, d, t(b) + y0], [b, d + o, t(b) + y0], [a, d + o, t(a) + y0]], [0, 0, -1], white, 0.75);
        for (const [x, n] of [[a, -1], [b, 1]]) w0.face([[x, d, t(x) + y0], [x, d + o, t(x) + y0], [x, d + o, t(x) + y1], [x, d, t(x) + y1]], [n, 0, 0], white, 0.9); }
    }
    for (const [a, b] of [[Math.min(brow, head), Math.max(brow, head)], [Math.min(head, far), Math.max(head, far)]]) rails(W, a, b, D, top);
    for (const u of [far - s * 0.15, (far + head) / 2, head - s * 0.15]) W.box(u - 0.15, u + 0.15, D, D + 0.06, Y - 0.85, Y - 0.34, white, 'flr');
    // the socle of granite, the wall a little thicker over it up to the sills
    const { door } = DOORS_OUT[i], hw = i ? 1.3 : 1.45, tall = i ? 3.5 : 3.35, lo = Math.min(brow, far), hi = Math.max(brow, far), wins = [-5.4, 5.4].map(q => door + q);
    for (const [a, b] of [[lo, door - hw], [door + hw, hi]]) { W.box(a, b, D, D + 0.06, foot, FL, stone, 'flrt'); }
    for (const [a, b, d, q] of [[Math.min(end, brow), Math.max(end, brow), V, 1], [Math.min(end, side), Math.max(end, side), -inn, -1]]) for (const [p, t] of [[a, Math.min(b, m - w)], [Math.max(a, m + w), b]]) if (t > p) { if (q > 0) W.box(p, t, d, d + 0.06, foot, FL, stone, 'flrt'); else O.box(-t, -p, inn, inn + 0.06, foot, FL, stone, 'flrt'); }
    const holes = [{ s: door, hw, y0: FL, y1: FL + tall, ys: FL + tall, sh: 'rect' }, ...wins.map(u => ({ s: u, hw: 0.28, y0: FL + 0.4, y1: FL + 2.9, ys: FL + 2.9, sh: 'rect' }))]; W.plane(lo, hi, foot, 4.2, D, holes, wallK);
    for (const [a, b] of [[lo, wins[0] - 0.28], [wins[0] + 0.28, door - hw], [door + hw, wins[1] - 0.28], [wins[1] + 0.28, hi]]) W.box(a, b, D, D + 0.025, FL, 1.05, clean, 'ft');
    holes.forEach((h, j) => {
      W.reveal(h, D, D - 0.32, clean); if (j) { W.shut(h, D - 0.32, SHUT.window, hb('#463a30'), { id: 900 + i * 4 + j, n: 1, lit: 0.3 }); W.shut(h, D - 0.06, SHUT.bars, hb('#262423'), { id: 900 }); W.box(h.s - 0.34, h.s + 0.34, D, D + 0.07, h.y0 - 0.07, h.y0, zinc); }
      else if (i) { W.shut(h, D - 0.2, SHUT.boards, hb(WOOD), { id: 900 + i * 4 }); for (const y of [0.45, 2.75]) for (const q of [-1, 1]) W.box(h.s + q * 0.72 - 0.55, h.s + q * 0.72 + 0.55, D - 0.2, D - 0.17, FL + y, FL + y + 0.09, groove, 'ftb'); }
      else W.shut(h, D - 0.3, SHUT.window, hb('#3a2e28'), { id: 900, n: 3, lit: 1 });
    });
    if (!i) for (const q of [-1, 1]) {   // the two leaves of the café's gate, open flat on the wall, their planks aslant
      const a = q < 0 ? door - hw - 1.46 : door + hw + 0.04, b = a + 1.42, y0 = FL + 0.02, y1 = FL + tall, z = D + 0.1; W.box(a, b, D, z, y0, y1, k(WOOD));
      for (let c = -3.2; c < 1.42; c += 0.21) { const s0 = Math.max(0, c), s1 = Math.min(1.42, c + 3.32), Q = t => (q < 0 ? y1 - (t - c) : y0 + (t - c)); if (s1 - s0 > 0.03) W.face([[a + s0, z + 0.004, Q(s0)], [a + s1, z + 0.004, Q(s1)], [a + s1, z + 0.004, Q(s1) + 0.022], [a + s0, z + 0.004, Q(s0) + 0.022]].map(([p, d, y]) => [p, d, Math.max(y0, Math.min(y1, y))]), [0, 1, 0], groove); }
    }
    {   // the canopy: glass on five brackets, falling away from the wall
      const glass = k('#8fa9a0'), steel = k('#3a3d40'), y1 = FL + 4.1, y0 = FL + 3.55, h = 1.85, d1 = D + 1.6; for (const [o, n] of [[0, 1], [-0.03, -1]]) W.face([[door - h, D, y1 + o], [door + h, D, y1 + o], [door + h, d1, y0 + o], [door - h, d1, y0 + o]], [0, n * 0.33, n * 0.94], glass, n < 0 ? 0.8 : 1);
      for (let j = 0; j < 5; j++) { const u = door - h + 0.05 + (2 * h - 0.1) * j / 4; for (const q of [-1, 1]) W.face([[u + q * 0.02, D, y1 - 0.42], [u + q * 0.02, d1 - 0.1, y0 - 0.03], [u + q * 0.02, D, y1 - 0.03]], [q, 0, 0], j % 4 ? steel : glass); W.box(u - 0.025, u + 0.025, D, D + 0.05, y1 - 0.5, y1, steel); }
      W.box(door - h, door + h, d1 - 0.04, d1, y0 - 0.05, y0 + 0.01, steel);
    }
    // the vault, an archivolt and three keystones on either face
    const h = { s: m, hw: w, y0: foot, y1: crown, ys, sh: 'round' }; W.reveal(h, V, -inn, dim, foot, crown, false);
    for (const [X, c, d] of [[W, m, V], [O, -m, inn]]) { X.arc({ ...h, s: c }, 0.44, d, 0.07, white); X.wedge(c, crown - 0.05, 0.3, 0.42, 0.78, d, 0.15, white); for (const q of [-1, 1]) X.wedge(c + q * 0.56, crown - 0.07, 0.17, 0.22, 0.62, d, 0.11, white); }
    /* the zinc: flat sheets of 0.6 m over the parapets, a seam between them, a drip to either side */
    const cap = (a, b, d0, d1) => { const n = Math.max(1, Math.round(Math.abs(b - a) / 0.6)); for (let j = 0; j < n; j++) {
      const p = a + (b - a) * j / n, t = a + (b - a) * (j + 1) / n, y = u => top(u) + 0.05, sl = (y(p) - y(t)) / (t - p), l = Math.hypot(sl, 1); W.face([[p, d0, y(p)], [t, d0, y(t)], [t, d1, y(t)], [p, d1, y(p)]], [sl / l, 0, 1 / l], zinc, 0.97 + 0.06 * hash(j + a));
      for (const [d, q] of [[d0, -1], [d1, 1]]) W.face([[p, d, y(p) - 0.12], [t, d, y(t) - 0.12], [t, d, y(t)], [p, d, y(p)]], [0, q, 0], zinc, 0.9); W.box(p - 0.013, p + 0.013, d0, d1, y(p) - 0.01, y(p) + 0.03, seam, 'flrt');
    } }, tip = (u, q, d0, d1) => across(u, q, d0, d1, top(u) - 0.07, top(u) + 0.05, zinc);
    const o = 0.06, foot0 = end - s * o, last = far + s * o; cap(foot0, brow, V - THICK - o, V + o); cap(brow - s * o, head, V - THICK - o, D + o); cap(head, last, V - THICK - o, D + o); cap(foot0, side, -inn - o, THICK - inn + o); tip(foot0, -s, V - THICK - o, V + o); tip(foot0, -s, -inn - o, THICK - inn + o); tip(last, s, -wall, D + o); tip(brow - s * o, -s, V, D + o);
    { const a = Math.min(last, far - s * (THICK + o)), b = Math.max(last, far - s * (THICK + o)), y = Y + 0.05; W.rectTop(a, b, -wall, V - THICK - o, y, zinc); tip(far - s * (THICK + o), -s, -wall, V - THICK - o); for (let d = -wall + 0.6; d < V - THICK; d += 0.6) W.box(a, b, d - 0.013, d + 0.013, y, y + 0.03, seam, 'fbt'); }
    // the floor of the terrace, a mat before the doors to it
    const T = k('#a49a8c', KIND.stone, 0.05); W.rectTop(Math.min(head, far - s * THICK), Math.max(head, far - s * THICK), -wall, V - THICK, up, T); across(head, -s, -wall, V - THICK, up - 0.35, up, T); { const u = i ? 109.6 : 9.4; W.box(u - 0.8, u + 0.8, 0.35 - wall, 1.4 - wall, up, up + 0.02, k('#2e2c2a')); }
  });
}

/* the low platforms: granite steps and floors, the boards of the café's terrace; what stands on them and beside them */
function court(K) {
  const { f, beds, h: BED, walls, wall, guns, posts } = FORECOURT, G = K.cap, mid = lmW(f, 59.5, -26), lie = groundH(...mid), { top: [A, B0] } = COURT_DOOR;
  for (const [fr, a, b, c, d, y] of PADS) topSet([[a, c], [b, c], [b, d], [a, d]].flatMap(([u, v]) => lmW(fr, u, v)), y);
  for (const [a, b, c, d] of beds) walkSlab([[a, c], [b, c], [b, d], [a, d]].flatMap(([u, v]) => lmW(f, u, v)), BED);
  townDraw(...mid, FLOOR, (B, Gl) => {
    const W = new Wall(B, Gl, NORTH, 500, 0, 0, 7), k = (c, kind = KIND.plain, wear = 0) => W.look(hb(c), kind, wear), foot = lie - FLOOR - 0.4, granite = k(GRANITE), pale = k('#a0968b', KIND.stone, 0.05), conc = k('#b3aea2', KIND.render, 0.1), boards = k('#6f6a63', KIND.boards);
    for (const [, a, b, c, d, y] of PADS) { const cafe = a === CAFE[0] && c === CAFE[2]; W.box(a, b, -d, -c, foot, y - FLOOR, cafe ? boards : granite, 'flrt'); }
    const gy = lie - FLOOR; for (const [a, b, c, d] of beds) { W.box(a, b, -d, -c, foot, gy + BED, pale, 'flrb'); W.ring(a, b, -d, -c, 0.22, gy + BED, pale); W.rectTop(a + 0.22, b - 0.22, 0.22 - d, -c - 0.22, gy + BED - 0.08, k('#4b4136', KIND.render, 0.4)); }
    for (const [a, b, c, d] of walls) { W.box(a, b, -d, -c, foot, gy + wall, conc); W.box(a - 0.03, b + 0.03, -d - 0.04, -c + 0.04, gy + wall, gy + wall + 0.06, pale); }
  });
  // junipers over the edge of the troughs
  for (const [a, b, c, d] of beds) { const long = b - a > d - c, m = long ? (c + d) / 2 : (a + b) / 2, pts = long ? [[a + 0.7, m], [b - 0.7, m]] : [[m, c + 0.7], [m, d - 0.7]]; hedge(pts.flatMap(([u, v]) => lmW(f, u, v)), (long ? d - c : b - a) - 0.1, 0.6, { kind: 'free', green: 'conifer', y: BED - 0.12 }); }
  standing(lie, () => {
    const P = (u, v, y) => { const w = lmW(f, u, v); return [w[0], y, w[1]]; }, IRON = hb('#2b2d2e'), CONC = hb('#aaa69b'), n = (u, v, y) => [f[2] * u - f[3] * v, y, f[3] * u + f[2] * v];
    for (const [u, v, q] of guns) {   // an iron gun on a stand of concrete
      const a = 0.13, D = n(q * Math.cos(a), 0, Math.sin(a)), O = P(u - q * 0.95, v, 0.86); lmBoxL(G, [...lmW(f, u, v), f[2], f[3]], -0.6, 0.6, -0.28, 0.28, 0, 0.62, CONC); lmBoxL(G, [...lmW(f, u + q * 0.35, v), f[2], f[3]], -0.2, 0.2, -0.28, 0.28, 0.62, 0.86, CONC);
      fortLatheAx(G, O, D, [[0, -0.22], [0.075, -0.18], [0.08, -0.1], [0.04, -0.05], [0.19, 0], [0.225, 0.02], [0.225, 0.1], [0.205, 0.12], [0.195, 0.62], [0.21, 0.64], [0.21, 0.7], [0.18, 0.72], [0.165, 1.25], [0.18, 1.27], [0.18, 1.31], [0.15, 1.33], [0.115, 2.35], [0.125, 2.37], [0.155, 2.52], [0.15, 2.58], [0.07, 2.58], [0.065, 2.2]], 14, IRON);
      const C = [O[0] + D[0] * 1.02, O[1] + D[1] * 1.02, O[2] + D[2] * 1.02], S = n(0, 1, 0); lmBar(G, [C[0] - S[0] * 0.3, C[1], C[2] - S[2] * 0.3], [C[0] + S[0] * 0.3, C[1], C[2] + S[2] * 0.3], 0.13, IRON);
    }
    /* the canopy: two beams on six posts, rising away from the wall; over them seven boards tilted against it with the sky between them, a sheet of glass on each */
    const DARK = hb('#33302d'), BOARD = hb('#94694c'), GLASS = hb('#a3b3ae'), beam = v => 4.35 + (-21.5 - v) * 0.17;
    for (const [u, v] of posts) { lmBar(G, P(u, v, 0), P(u, v, beam(v) - 0.1), 0.15, DARK); lmBar(G, P(u, v, beam(v) - 0.9), P(u, v - 0.7, beam(v - 0.7) - 0.1), 0.07, DARK); }
    for (const u of [57, 62.5]) for (const y of [0, -0.22]) lmBar(G, P(u, -21.4, beam(-21.4) + y), P(u, -27.1, beam(-27.1) + y), y ? 0.09 : 0.13, DARK);
    for (let j = 0; j < 7; j++) {
      const v = -21.75 - 0.84 * j, y = beam(v) + 0.1, [u0, u1] = [A + 0.55, B0 - 0.5], sheet = (o, e, w, col) => { const c = Math.cos(0.5) * w, h = Math.sin(0.5) * w, Q = [P(u0 - e, v, y + o), P(u1 + e, v, y + o), P(u1 + e, v - c, y + h + o), P(u0 - e, v - c, y + h + o)]; polyA(G, Q, col, ...n(0, h, c)); polyA(G, Q.map(p => [p[0], p[1] - 0.035, p[2]]), col, ...n(0, -h, -c)); const e0 = [P(u0 - e, v - c, y + h + o), P(u1 + e, v - c, y + h + o)]; polyA(G, [...e0, [e0[1][0], e0[1][1] - 0.035, e0[1][2]], [e0[0][0], e0[0][1] - 0.035, e0[0][2]]], sh(col, 0.85), ...n(0, -1, 0)); };
      sheet(0, 0, 0.62, BOARD); sheet(0.09, 0.18, 0.98, GLASS); const c = Math.cos(0.5) * 0.98, h = Math.sin(0.5) * 0.98; for (const u of [57, 59.75, 62.5]) lmBar(G, P(u, v - 0.02, y + 0.02), P(u, v - c, y + h + 0.03), 0.06, DARK);
    }
    for (const u of [57, 62.5]) for (const v of [-26.8, -24.5]) lmBoxL(G, [...lmW(f, u, v - 0.13), f[2], f[3]], -0.06, 0.06, -0.05, 0.05, 2.5, 2.72, hb('#d9d7cf'));   // the lamps on the posts
  });
  cafe(G);
}
// three umbrellas of the café in the court, two tables with benches under each
function cafe(G) {
  const STEEL = hb('#9da0a0'), CLOTH = hb('#9aa6b2'), WICKER = hb('#4a4038'), y0 = PADS.find(p => p[1] === CAFE[0] && p[3] === CAFE[2])[5];
  for (const v of [-26, -30.2, -34.4]) {
    const c = lmW(F, 27.6, v), f = [...c, F[2], F[3]], P = (u, w, y) => { const q = lmW(f, u, w); return [q[0], y, q[1]]; };
    standing(y0, () => {
      lmBar(G, P(0, 0, 0), P(0, 0, 3.15), 0.08, STEEL); lmBoxL(G, f, -0.45, 0.45, -0.45, 0.45, 0, 0.1, hb('#8f8b83'), false); const H = 2.0;
      for (const [a, b] of [[[-H, -H], [H, -H]], [[H, -H], [H, H]], [[H, H], [-H, H]], [[-H, H], [-H, -H]]]) {
        const nu = (a[0] + b[0]) / 2 / H, nv = (a[1] + b[1]) / 2 / H, w = (s, y) => [s * (nu * f[2] - nv * f[3]), y, s * (nu * f[3] + nv * f[2])], T = [P(a[0], a[1], 2.45), P(b[0], b[1], 2.45), P(0, 0, 3.2)], S = [P(a[0], a[1], 2.27), P(b[0], b[1], 2.27), P(b[0], b[1], 2.45), P(a[0], a[1], 2.45)];
        polyA(G, T, CLOTH, ...w(0.35, 0.94)); polyA(G, T, CLOTH, ...w(-0.35, -0.94)); polyA(G, S, CLOTH, ...w(1, 0)); polyA(G, S, CLOTH, ...w(-1, 0)); lmBar(G, P(a[0], a[1], 2.43), P(0, 0, 3.16), 0.03, STEEL);
      }
      for (const u of [-1.15, 1.15]) {
        lmLathe(G, ...lmW(f, u, 0), 0, [[0.22, 0], [0.03, 0.04], [0.03, 0.7], [0.42, 0.71], [0.42, 0.74], [0, 0.74]], 12, WICKER);
        for (const s of [-1, 1]) { lmBoxL(G, f, u - 0.27, u + 0.27, s * 0.8 - 0.25, s * 0.8 + 0.25, 0.1, 0.44, WICKER); lmBoxL(G, f, u - 0.27, u + 0.27, s * 1.02 - 0.04, s * 1.02 + 0.04, 0.44, 0.82, WICKER); }
      }
    }, false);
  }
}
function rothko(K) { annex(K, 0); annex(K, 1); court(K); }

export { rothko };
