import { lmDisc } from './university.js';
import { lmBar, lmBoxL } from './helpers.js';
import { LMT } from './tiles.js';
import { redLights } from './red-lights.js';
import { LMF, LMWHITE, lmW } from './core.js';
import * as THREE from 'three';
import { BGRID, BLD, COL } from '../world/data.js';
import { terrainH } from '../world/terrain.js';
import { polyA } from '../core/geometry.js';
import { STATE } from '../core/state.js';
import { STUFF } from '../core/stuff.mjs';
import { topSet, wallSegment } from '../buildings/roofs.js';
import { ladderAdd } from '../buildings/ladders.js';
import { BIG, CABLES, DECK, FOOT, LADDERS, MAST_R, PLATE, PROFILE, RAIL, REDR, SHAFT, TIP, TOPR, clip, decks, edges, halfWidth, legR, octagon, redAt, tvWorld, uv } from './tv-tower-plan.mjs';
import { area2, bbox, hash, hb, reversed, sh } from '../core/util.js';

/* ---- Radio and TV tower, Drujas iela (LVRTC, 1957) ----
   A free-standing steel lattice tower, 204 m, on a 20 m square base. The measures, the ladders and the decks are in
   tv-tower-plan.mjs, with the photographs they come from; here it is drawn and given to the walk. Seven bands of red and
   white. Four tubular legs with flanges at every joint; up to 48.8 m crosses of tubes 16 m tall with a strut through the
   middle, then thin ties up to 81 m, crosses of tubes again in the white band, thin ties over it. The bundle of cables up
   the middle, the ladder in its cage inside one leg with a landing every 16–24 m, grey catwalks along the faces, a red
   bracket out of one face at 74 m, the gallery of the radio relay dishes at 89 m, the eight-sided deck on struts at
   148.6 m. Over it a slender shaft with the rows of dipoles and four stacks of panels, the red deck at 181 m, the mast
   with the panels of the television and the platform on the very top with its railing, red lights and the rod. */
const RED = hb('#aa392e'), WHITE = hb('#e9e8e3'), DARK = hb('#2a2c2e'), GREY = hb('#8d9093'), GRATE = hb('#8b8e8b'), DECKS = { [DECK.big]: hb('#9b9d99'), [DECK.red]: hb('#87443c'), [DECK.top]: hb('#87443c') }, PANEL = hb('#ecd9d2');
const tone = y => redAt(y) ? RED : WHITE;
function lmTVTower(K) {
  const f = LMF.tv, base = terrainH(f[0], f[1]), was = STATE.GBC; STATE.GBC = (x, y, z) => base - terrainH(x, z);   // it stands plumb on ground that falls half a metre: all its heights are over the middle of its base
  const G = K.plain, at = (u, v, y) => { const w = lmW(f, u, v); return [w[0], y, w[1]]; }, rt = (r, t, y) => at(...uv(r, t), y);
  const SIDES = [[1, 1], [-1, 1], [-1, -1], [1, -1]], leg = (k, y, o = 0) => { const h = y > 146 ? SHAFT : halfWidth(y); return at(SIDES[k][0] * (h + o), SIDES[k][1] * (h + o), y); };
  /* a round tube between two points, n faces round it, its light smooth; r1: the radius at B */
  const tube = (A, B, r, col, n = 6, r1 = r) => {
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(...d); if (L < 1e-4) return; d.forEach((v, i) => { d[i] = v / L; });
    const p = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let e = x(d, p); const l = Math.hypot(...e); e = e.map(v => v / l); const g = x(d, e), k = [], was = G.stuff; G.stuff = was || STUFF.paint;
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), N = [e[0] * c + g[0] * s, e[1] * c + g[1] * s, e[2] * c + g[2] * s];
      k.push(G.vert(A[0] + N[0] * r, A[1] + N[1] * r, A[2] + N[2] * r, N[0], N[1], N[2], col), G.vert(B[0] + N[0] * r1, B[1] + N[1] * r1, B[2] + N[2] * r1, N[0], N[1], N[2], col)); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = k[2 * i], b = k[2 * i + 1], c = k[2 * j], h = k[2 * j + 1]; G.tri(a, c, h); G.tri(a, h, b); }
    G.stuff = was;
  };
  // a flat convex outline P [[u, v], …] as a plate from y0 to y1
  const plate = (P, y0, y1, col, rim = true) => {
    const was = G.stuff; G.stuff = was || STUFF.zinc;
    for (let i = 1; i + 1 < P.length; i++) { polyA(G, [at(...P[0], y1), at(...P[i], y1), at(...P[i + 1], y1)], col, 0, 1, 0); polyA(G, [at(...P[0], y0), at(...P[i], y0), at(...P[i + 1], y0)], sh(col, 0.8), 0, -1, 0); }
    if (rim) { const c = P.reduce((s, q) => [s[0] + q[0] / P.length, s[1] + q[1] / P.length], [0, 0]), C = at(...c, y0);
      for (const [a, b] of edges(P)) { const A = at(...a, y0), B = at(...b, y0); polyA(G, [A, B, at(...b, y1), at(...a, y1)], col, (A[0] + B[0]) / 2 - C[0], 0, (A[2] + B[2]) / 2 - C[2]); } }
    G.stuff = was;
  };
  // the floor of a deck: sheets 0.62 m wide with a gap between them, none quite the shade of the next, over a plate
  const sheets = (P, y, col) => {
    plate(P, y - PLATE, y - 0.012, sh(col, 0.72)); const was = G.stuff; G.stuff = STUFF.zinc; const d = P.map(([u, v]) => (v - u) / Math.SQRT2), a = 1 / Math.SQRT2;
    for (let i = Math.floor(Math.min(...d) / 0.62); i * 0.62 < Math.max(...d); i++) { const Q = clip(clip(P, -a, a, (i + 1) * 0.62 - 0.014), a, -a, -i * 0.62), c = sh(col, 0.93 + 0.14 * hash(i * 31 + Math.round(y * 7)));
      for (let k = 1; k + 1 < Q.length; k++) polyA(G, [at(...Q[0], y), at(...Q[k], y), at(...Q[k + 1], y)], c, 0, 1, 0); }
    G.stuff = was;
  };
  // a railing from a to b [u, v] on the floor y: posts, three rails, the toe board
  const rail = (a, b, y, col, h = RAIL) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.4)), q = (t, z) => at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z);
    for (let i = 0; i <= n; i++) tube(q(i / n, y - 0.1), q(i / n, y + h), 0.022, col, 5);
    tube(q(0, y + h), q(1, y + h), 0.026, col, 5); tube(q(0, y + h * 0.66), q(1, y + h * 0.66), 0.014, col, 4); tube(q(0, y + h * 0.34), q(1, y + h * 0.34), 0.014, col, 4);
    lmBar(G, q(0, y + 0.06), q(1, y + 0.06), 0.05, col);
  };

  // ---- the lattice: levels of struts; X: how each panel between two levels is braced (the radius of its tubes)
  const face = (k, y, s) => { const A = leg(k, y), B = leg((k + 1) % 4, y); return [A[0] + (B[0] - A[0]) * s, y, A[2] + (B[2] - A[2]) * s]; };   // a point of the face k, s from leg to leg
  const cross = (y0, y1, r, n = 6) => { for (let k = 0; k < 4; k++) { const j = (k + 1) % 4, c = tone((y0 + y1) / 2); tube(leg(k, y0), leg(j, y1), r, c, n); tube(leg(j, y0), leg(k, y1), r, c, n); } };
  const ring = (y, r, n = 6) => { for (let k = 0; k < 4; k++) tube(leg(k, y), leg((k + 1) % 4, y), r, tone(y - 0.1), n); };
  const levels = [0];
  for (const [y0, y1] of [[0, 16.3], [16.3, 32.5], [32.5, 48.8]]) {   // a cross over two levels, the strut through its middle, hangers from it
    const a = halfWidth(y0), b = halfWidth(y1), m = y0 + (y1 - y0) * a / (a + b); cross(y0, y1, 0.1, 8); ring(m, 0.075); ring(y1, 0.1, 8); levels.push(m, y1);
    for (let k = 0; k < 4; k++) { tube(face(k, m, 0.5), face(k, y1, 0.5), 0.035, tone(m), 5); if (y0) tube(face(k, m, 0.5), face(k, y0, 0.5), 0.035, tone(m), 5);
      const A = face(k, m, 0.5), t = face(k, m, 0.52), d = [(t[0] - A[0]), (t[2] - A[2])], l = Math.hypot(...d), e = [d[0] / l * 0.3, d[1] / l * 0.3], N = [-d[1] / l, 0, d[0] / l];   // the gusset in the middle
      for (const s of [-1, 1]) polyA(G, [[A[0] - e[0] + N[0] * 0.03 * s, m - 0.3, A[2] - e[1] + N[2] * 0.03 * s], [A[0] + e[0] + N[0] * 0.03 * s, m - 0.3, A[2] + e[1] + N[2] * 0.03 * s], [A[0] + e[0] + N[0] * 0.03 * s, m + 0.3, A[2] + e[1] + N[2] * 0.03 * s], [A[0] - e[0] + N[0] * 0.03 * s, m + 0.3, A[2] - e[1] + N[2] * 0.03 * s]], tone(m), N[0] * s, 0, N[2] * s); }
  }
  for (let y = 48.8; y < 80.9; y += 8.05) { cross(y, y + 8.05, 0.022, 4); ring(y + 8.05, 0.085); levels.push(y + 8.05); }
  for (let y = 81; y < 112.9; y += 8) { cross(y, y + 8, 0.065); ring(y + 8, 0.075); levels.push(y + 8); }
  for (let y = 113; y < 145.9; y += 4.125) { cross(y, y + 4.125, 0.018, 4); ring(y + 4.125, 0.05); levels.push(y + 4.125); }
  for (let i = 1; i < levels.length; i++) for (let k = 0; k < 4; k++) {   // the legs, a flange at each joint
    const y0 = levels[i - 1], y1 = levels[i], r = legR(y0), c = tone((y0 + y1) / 2), A = leg(k, y0), B = leg(k, y1); tube(A, B, r, c, 10, legR(y1));
    if (y0 && y0 < 113) { const t = 0.12 / (y1 - y0); tube([A[0] - (B[0] - A[0]) * t, y0 - 0.12, A[2] - (B[2] - A[2]) * t], [A[0] + (B[0] - A[0]) * t, y0 + 0.12, A[2] + (B[2] - A[2]) * t], r + 0.09, c, 10);
      for (const s of [-1, 1]) { const y = y0 + 0.12 * s, R = r + 0.09, P = Array.from({ length: 10 }, (_, q) => [A[0] + R * Math.cos(q * Math.PI / 5), y, A[2] + R * Math.sin(q * Math.PI / 5)]); for (let q = 1; q < 9; q++) polyA(G, [P[0], P[q], P[q + 1]], c, 0, s, 0); } }
  }
  for (const [a, b] of SIDES) { const c = PROFILE[0][1], h = FOOT.half;   // the feet of concrete, the shoe of the leg with its bolts
    lmBoxL(K.stone, f, a * c - h, a * c + h, b * c - h, b * c + h, -2, FOOT.top, hb('#9a9893')); lmBoxL(G, f, a * c - 0.5, a * c + 0.5, b * c - 0.5, b * c + 0.5, FOOT.top, FOOT.top + 0.06, RED);
    for (const [i, j] of SIDES) tube(at(a * c + i * 0.4, b * c + j * 0.4, FOOT.top), at(a * c + i * 0.4, b * c + j * 0.4, FOOT.top + 0.16), 0.035, GREY, 6); }

  // ---- the shaft of the cables up the middle: four posts, hoops, the black feeders and two light pipes
  const top = DECK.big - PLATE, W = CABLES - 0.06;
  for (const [y0, y1] of [[0, 16.3], [16.3, 48.8], [48.8, 81], [81, 113], [113, top]]) for (const [a, b] of SIDES) tube(rt(a * W, b * W, y0), rt(a * W, b * W, y1), 0.04, tone(y0), 5);
  for (let y = 2; y < top; y += 2.04) for (const [a, b] of edges(SIDES)) tube(rt(a[0] * W, a[1] * W, y), rt(b[0] * W, b[1] * W, y), 0.02, tone(y), 4);
  for (const [r, t, q] of [[-0.3, -0.3, 0.07], [-0.3, -0.1, 0.055], [-0.3, 0.12, 0.07], [-0.3, 0.32, 0.045], [-0.05, -0.34, 0.06], [-0.05, 0.34, 0.06], [0.05, 0, 0.05], [0.2, -0.2, 0.045]]) tube(rt(r, t, 0), rt(r, t, top), q, DARK, 6);
  tube(rt(0.24, 0.22, 0), rt(0.24, 0.22, top), 0.06, hb('#b9bbb8'), 6);

  // ---- the decks: the plate with the openings for the ladders, the beams under it, the railings
  for (const d of decks()) {
    const rc = tone(d.y - 0.5); for (const P of d.floor) sheets(P, d.y, DECKS[d.y] || GRATE);
    for (const [a, b] of d.rails) rail(a, b, d.y, rc);
    if (d.eight) for (const [a, b] of edges(octagon(d.eight - 0.04))) lmBar(G, at(...a, d.y - 0.16), at(...b, d.y - 0.16), 0.16, rc);
    else for (const P of d.shape) for (const [a, b] of edges(P)) lmBar(G, at(...a, d.y - 0.14), at(...b, d.y - 0.14), 0.1, rc);
  }
  // the struts of the three eight-sided decks: from the legs to the corners, as an umbrella
  const umbrella = (R, y, from, y0, r, c) => octagon(R - 0.15).forEach((p, i) => { const k = Math.floor(((i + 7) % 8) / 2), q = [0, 1, 2, 3].reduce((b, j) => Math.hypot(SIDES[j][0] * from - p[0], SIDES[j][1] * from - p[1]) < Math.hypot(SIDES[b][0] * from - p[0], SIDES[b][1] * from - p[1]) ? j : b, k % 4); tube(at(SIDES[q][0] * from, SIDES[q][1] * from, y0), at(...p, y - 0.2), r, c); });
  umbrella(BIG, DECK.big, halfWidth(144.6), 144.6, 0.07, WHITE);
  for (let k = 0; k < 4; k++) tube(at(SIDES[k][0] * SHAFT, SIDES[k][1] * SHAFT, DECK.big - 0.2), at(SIDES[(k + 2) % 4][0] * BIG * 0.7, SIDES[(k + 2) % 4][1] * BIG * 0.7, DECK.big - 0.2), 0.06, WHITE);   // the beams under the plate

  // ---- what holds the ladder: yokes round its cage to the leg
  LADDERS.slice(0, 6).forEach(L => { for (let y = L.g + 1.6; y < L.y - 0.8; y += 3.6) { const r = L.r + 0.1, D = halfWidth(y) * Math.SQRT2 - legR(y) * 0.5, c = tone(y); tube(rt(r, -0.75, y), rt(r, 0.75, y), 0.03, c, 5);
    for (const q of [-1, 1]) { tube(rt(r, q * 0.75, y), rt(D, 0, y), 0.03, c, 5); tube(rt(r, q * 0.25, y), rt(r + 0.1, q * 0.25, y), 0.018, c, 4); } } });
  for (let y = DECK.e + 2; y < DECK.big; y += 2.6) for (const s of [-0.25, 0.25]) tube(rt(CABLES - 0.05, s, y), rt(LADDERS[6].r + 0.2, s, y), 0.018, tone(y), 4);
  for (let y = DECK.big + 1.5; y < DECK.red; y += 2.6) for (const s of [-0.25, 0.25]) tube(rt(-SHAFT * Math.SQRT2, s * 0.3, y), rt(LADDERS[7].r + 0.2, s, y), 0.02, tone(y), 4);
  for (let y = DECK.red + 1.5; y < DECK.top; y += 2.6) for (const s of [-0.25, 0.25]) tube(rt(s, MAST_R * 0.8, y), rt(s, LADDERS[8].t + 0.2, y), 0.02, tone(y), 4);

  // ---- the grey catwalks along the faces, as the photograph from below shows them, and the red bracket at 74 m
  const walk = (k, y, c) => { const w = halfWidth(y), q = (s, d) => [[s, w - d], [-(w - d), s], [-s, -(w - d)], [w - d, -s]][k], A = -w + (k === 3 ? 2 : 0.4), B = w - (k ? 0.4 : 2);   // short of the ladder
   
    plate([q(A, 0.1), q(B, 0.1), q(B, 0.95), q(A, 0.95)], y - 0.08, y, GRATE); rail(q(A, 0.1), q(B, 0.1), y, c, 1); rail(q(A, 0.95), q(B, 0.95), y, c, 1); };
  walk(3, levels[3], WHITE); walk(0, levels[5], WHITE); walk(3, 56.85, RED); walk(1, 72.95, RED); walk(2, 105, WHITE); walk(1, 125.375, RED);
  { const y = 72.95, w = halfWidth(y), u0 = -2.6, u1 = 1.2, o = w + 3.6, um = (u0 + u1) / 2, vm = w + 2.1;   // a frame with an opening in the middle, on two struts
    for (const P of [[[u0, w], [um - 0.8, w], [um - 0.8, o], [u0, o]], [[um + 0.8, w], [u1, w], [u1, o], [um + 0.8, o]], [[um - 0.8, w], [um + 0.8, w], [um + 0.8, vm - 0.8], [um - 0.8, vm - 0.8]], [[um - 0.8, vm + 0.8], [um + 0.8, vm + 0.8], [um + 0.8, o], [um - 0.8, o]]]) plate(P, y - 0.16, y, RED);
    for (const [a, b] of [[[u0, w], [u0, o]], [[u0, o], [u1, o]], [[u1, o], [u1, w]]]) { lmBar(G, at(...a, y - 0.2), at(...b, y - 0.2), 0.22, RED); rail(a, b, y, RED, 1); }
    for (const u of [u0, u1]) tube(at(u, o - 0.2, y - 0.2), at(u, halfWidth(y - 8), y - 8), 0.07, RED); }

  // ---- the antennas
  const nrm = (a, b) => { const l = Math.hypot(a, b); return [(a * f[2] - b * f[3]) / l, (a * f[3] + b * f[2]) / l]; };
  const dish = (u, v, y, a, b, r, arm = 0.5) => {   // a drum with a white radome, its back to (u, v), looking along (a, b) of the frame
    const [nx, nz] = nrm(a, b), P = at(u, v, y), q = d => [P[0] + nx * d, y, P[2] + nz * d], ax = [-nz, 0, nx], up = [0, 1, 0], D = r * 0.55;
    tube(q(0), q(arm + 0.1), 0.05, GREY, 6); tube(q(arm), q(arm + D), r, hb('#eceae4'), 18); lmDisc(G, q(arm + D), r, ax, up, hb('#f4f3ef'), [nx, 0, nz]); lmDisc(G, q(arm), r, ax, up, hb('#b9bab7'), [-nx, 0, -nz]);
  };
  const box = (u, v, y0, y1, a, b, w, d, col) => {   // a flat panel antenna looking along (a, b)
    const [nx, nz] = nrm(a, b), P = at(u, v, 0), tx = -nz, tz = nx, p = (s, e, y) => [P[0] + tx * s * w / 2 + nx * e, y, P[2] + tz * s * w / 2 + nz * e], was = G.stuff; G.stuff = STUFF.plastic;
    polyA(G, [p(-1, d, y0), p(1, d, y0), p(1, d, y1), p(-1, d, y1)], col, nx, 0, nz); polyA(G, [p(-1, 0, y0), p(1, 0, y0), p(1, 0, y1), p(-1, 0, y1)], sh(col, 0.8), -nx, 0, -nz);
    for (const s of [-1, 1]) polyA(G, [p(s, 0, y0), p(s, d, y0), p(s, d, y1), p(s, 0, y1)], sh(col, 0.92), tx * s, 0, tz * s);
    polyA(G, [p(-1, 0, y1), p(1, 0, y1), p(1, d, y1), p(-1, d, y1)], sh(col, 1.05), 0, 1, 0); polyA(G, [p(-1, 0, y0), p(1, 0, y0), p(1, d, y0), p(-1, d, y0)], sh(col, 0.7), 0, -1, 0); G.stuff = was;
  };
  const gal = halfWidth(DECK.ring) + 1.4;   // the relay dishes on the gallery at 89 m, over and under its railing
  for (const [u, v, y, a, b, r] of [[-gal, 2.2, 90.9, -1, 0.2, 0.95], [-gal, -2.6, 88.1, -1, 0, 0.9], [-gal, -0.4, 91.1, -1, -0.3, 0.6], [gal, -2.4, 90.7, 1, -0.2, 0.75], [gal, -4.2, 88.2, 1, 0, 0.6], [-1.6, -gal, 90.9, 0, -1, 1.1], [2.4, -gal, 88, 0.2, -1, 0.6], [-2.8, gal, 90.8, -0.2, 1, 0.9]]) dish(u, v, y, a, b, r, 0.35);
  for (const [k, y, a, b, r] of [[2, 80.2, -1, -0.3, 1.0], [1, 79, -1, 0.5, 0.55], [2, 93.2, -0.4, -1, 0.9], [3, 74.5, 1, -0.6, 1.1], [1, 41.3, -1, 1, 0.45], [3, 58.2, 1, -0.3, 0.45], [2, 24.9, -1, -1, 0.5], [3, 97.4, 1, 0, 0.5]]) { const h = halfWidth(y); dish(SIDES[k][0] * h, SIDES[k][1] * h, y, a, b, r); }
  for (const [y, h] of [[41.2, 1.9], [58.4, 1.5], [83.5, 2], [101.5, 2.2], [121, 1.6]]) for (const k of [1, 2, 3]) { const w = halfWidth(y) + 0.42; box(SIDES[k][0] * w, SIDES[k][1] * w, y, y + h, SIDES[k][0], SIDES[k][1], 0.28, 0.14, hb('#f0f0ec')); for (const q of [y + 0.3, y + h - 0.3]) tube(leg(k, q), at(SIDES[k][0] * w, SIDES[k][1] * w, q), 0.03, GREY, 5); }
  for (let y = 124.6; y < 145; y += 2.9) { const A = leg(2, y), w = halfWidth(y) + 1.1, B = at(-w, -w, y); tube(A, B, 0.022, GREY, 5); tube([B[0], y - 0.55, B[2]], [B[0], y + 0.55, B[2]], 0.05, hb('#f2f2ef'), 6); }   // the column of dipoles of the radio
  for (const [k, h] of [[1, 2.4], [3, 2.1], [5, 2.6], [6, 1.8]]) { const p = octagon(BIG + 0.12)[k]; tube(at(...p, DECK.big - 0.3), at(...p, DECK.big + h), 0.03, GREY, 5); box(p[0], p[1], DECK.big + h - 1.5, DECK.big + h, p[0], p[1], 0.26, 0.13, hb('#f0f0ec')); }
  dish(-BIG, 1.1, DECK.big + 1.9, -1, 0.3, 0.55, 0.15); dish(1.2, -BIG, DECK.big + 2, 0.2, -1, 0.45, 0.15);

  // ---- the slender shaft over the big deck: open at its foot, so that one walks in to the ladder; dipoles, panels
  const S = [DECK.big, 151.4, 154.3, 157.2, 160.1, 163, 165.9, 168.8, 171.7, 175, 178.1, DECK.red - PLATE];
  for (let i = 1; i < S.length; i++) { const c = tone((S[i - 1] + S[i]) / 2); for (let k = 0; k < 4; k++) { tube(leg(k, S[i - 1] + 0.01), leg(k, S[i]), legR(150), c, 8); if (i < S.length - 1) tube(leg(k, S[i]), leg((k + 1) % 4, S[i]), 0.045, c, 5); if (i > 1) { tube(leg(k, S[i - 1]), leg((k + 1) % 4, S[i]), 0.025, c, 4); tube(leg((k + 1) % 4, S[i - 1]), leg(k, S[i]), 0.025, c, 4); } } }
  for (let k = 0; k < 4; k++) { const [a, b] = [[0, 1], [-1, 0], [0, -1], [1, 0]][k], q = (s, d, y) => at(a * (SHAFT + d) - b * s, b * (SHAFT + d) + a * s, y);
    for (let y = 164; y < 174.6; y += 1.05) { for (const s of [-0.95, 0.95]) { tube(q(s, 0, y), q(s, 0.42, y), 0.02, GREY, 4); tube(q(s - 0.42, 0.42, y), q(s + 0.42, 0.42, y), 0.03, hb('#d8d6ce'), 5); } }
    for (let y = 163.9; y < 174; y += 1.72) { const P = [a * (SHAFT + 0.45), b * (SHAFT + 0.45)]; box(P[0], P[1], y, y + 1.64, a, b, 0.62, 0.5, WHITE); tube(at(a * SHAFT, b * SHAFT, y + 0.8), at(P[0], P[1], y + 0.8), 0.04, GREY, 5); } }
  umbrella(REDR, DECK.red, SHAFT, 177.4, 0.06, RED);

  // ---- the mast: the tube with its flanges, the ring of small antennas, the panels of the television on three sides
  const M = y => rt(0, 0, y), end = DECK.top - PLATE;
  tube(M(175), M(end), MAST_R, RED, 16); for (const y of [DECK.red + 0.1, 184, 187, 197.4, 199.6, end - 0.15]) tube(M(y - 0.07), M(y + 0.07), MAST_R + 0.1, RED, 16);
  const ly = 185.2, arc = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1.19 + 1.62 * i / 12); return [1.4 * Math.cos(a), 1.4 * Math.sin(a)]; });   // open where the ladder passes (+t)
  for (let i = 1; i < arc.length; i++) for (const y of [ly, ly + 0.5]) tube(rt(...arc[i - 1], y), rt(...arc[i], y), 0.035, RED, 5);
  for (let i = 0; i < arc.length; i += 3) { tube(rt(0, 0, ly - 0.5), rt(...arc[i], ly), 0.035, RED, 5); const [u, v] = uv(...arc[i]); box(u, v, ly - 0.2, ly + 1, u, v, 0.24, 0.16, hb('#55585a')); }
  for (let y = 187.6, i = 0; y < 196.8; y += 0.94, i++) for (const [r, t] of [[1, 0], [0, -1], [-1, 0]]) { const [u, v] = uv(r * (MAST_R + 0.06), t * (MAST_R + 0.06)), [a, b] = uv(r, t); box(u, v, y, y + 0.84, a, b, 0.86, 0.34, i % 5 === 2 ? sh(PANEL, 0.9) : PANEL); }
  for (const [u, v] of octagon(TOPR - 0.1)) { const l = Math.hypot(u, v); tube(at(u / l * MAST_R, v / l * MAST_R, DECK.top - 1.5), at(u, v, DECK.top - 0.18), 0.04, RED, 5); }   // the brackets of the platform
  // on the platform: two radio relays on its railing, the rod (the mast for the flag) on a corner
  const C = octagon(TOPR + 0.02); { const [u, v] = C[4]; tube(at(u, v, DECK.top - 0.3), at(u, v, TIP), 0.035, GREY, 6, 0.012); }
  for (const k of [2, 6]) { const [u, v] = C[k]; box(u * 1.02, v * 1.02, DECK.top + 0.5, DECK.top + 1.1, u, v, 0.34, 0.18, hb('#efece4')); }

  // ---- obstruction lights: the lamps on the railings and the larger ones under the decks and on the legs, each with its glow
  const glows = [];
  const t = LMT.tvRed, T8 = Array.from({ length: 9 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]), PROF = [[-1, 0.8], [-0.4, 1], [0.2, 0.95], [0.7, 0.6], [1, 0.05]], tuv = [t.u0, t.v0, t.u1, t.v0, t.u1, t.v1, t.u0, t.v1];
  const light = (P, s, h = s) => { for (let j = 1; j < PROF.length; j++) for (let i = 0; i < 8; i++) {   // a dome of red glass
    const [y0, r0] = PROF[j - 1], [y1, r1] = PROF[j], a = T8[i], b = T8[i + 1], q = (c, r, y) => [P[0] + c[0] * r * s, P[1] + y * h, P[2] + c[1] * r * s], n = [(a[0] + b[0]) / 2, (r0 - r1) / (y1 - y0) * s / h, (a[1] + b[1]) / 2], l = Math.hypot(...n);
    K.det.q(q(a, r0, y0), q(b, r0, y0), q(b, r1, y1), q(a, r1, y1), n.map(v => v / l), tuv, LMWHITE, 1); } };
  const lamp = (u, v, y) => { tube(at(u, v, y), at(u, v, y + 0.14), 0.05, DARK, 6); light(at(u, v, y + 0.24), 0.085, 0.1); glows.push([at(u, v, y + 0.24), 0.45]); };
  const big = (P, s, h) => { light(P, s, h); glows.push([P, 1.5]); };
  for (const [R, y, ks] of [[TOPR, DECK.top, [0, 3, 5, 7]], [REDR, DECK.red, [1, 3, 5, 7]], [BIG, DECK.big, [0, 2, 4, 7]]]) for (const k of ks) lamp(...octagon(R)[k], y + RAIL);
  for (const [r, q] of [[0.95, 0], [-0.95, 0], [0, -0.95]]) big(rt(r, q, DECK.top - 1.1), 0.34, 0.45);
  for (let k = 0; k < 4; k++) { const [a, b] = octagon(BIG - 0.5)[2 * k]; big(at(a, b, DECK.big - 0.75), 0.3); for (const y of [50, 98]) if (k) big(leg(k, y, 0.55), 0.3); }
  redLights(glows);

  // ---- for the walk, the bullets and the climb
  STATE.GBC = was;
  const T = tvWorld(base);
  for (const p of T.plates) { const id = BLD.push(p) - 1, bb = p.bb; for (let i = Math.floor(bb[0] / 60); i <= Math.floor(bb[2] / 60); i++) for (let j = Math.floor(bb[1] / 60); j <= Math.floor(bb[3] / 60); j++) { const k = (i + 2000) * 4096 + j + 2000; let l = BGRID.get(k); if (!l) BGRID.set(k, l = []); l.push(id); } }
  for (const o of T.floors) topSet(o.ring, o.y, o.y0);
  for (const w of T.walls) wallSegment(...w);
  const paint = c => new THREE.Color(...c.map(v => (v / 255) ** 2.2)), red = paint(RED), white = paint(WHITE);   // as the builder's colours come out
  for (const L of T.ladders) ladderAdd({ ...L, col: redAt(L.g - base + 1) ? red : white, paint: y => redAt(y - base + 0.4) ? red : white });
}

/* a landmark missing from citydata.js registers its own outline (local points): collisions, the map, no trees inside */
function lmRegisterOutline(f, pts, kind = 2, col = true) {   // col: false when the caller sets its own collisions
  let ring = []; for (const [u, v] of pts) ring.push(...lmW(f, u, v)); ring = new Float32Array(ring); if (area2(ring) < 0) ring = reversed(ring);
  const bb = bbox(ring); BLD.push({ ring, bb, kind }); const bid = BLD.length - 1;
  for (let i = Math.floor(bb[0] / 60); i <= Math.floor(bb[2] / 60); i++) for (let j = Math.floor(bb[1] / 60); j <= Math.floor(bb[3] / 60); j++) { const k = (i + 2000) * 4096 + j + 2000; let l = BGRID.get(k); if (!l) BGRID.set(k, l = []); l.push(bid); }
  if (col) { const n = ring.length >> 1; for (let i = 0; i < n; i++) { const j = (i + 1) % n; COL.add(ring[2 * i], ring[2 * i + 1], ring[2 * j], ring[2 * j + 1], 0, 0); } }
}
// hipped roof over a rectangle of the local frame, ridge along its longer side
function lmHip(G, f, u0, u1, v0, v1, y, rise, col, ov = 0.4) {
  u0 -= ov; u1 += ov; v0 -= ov; v1 += ov;
  const at = (u, v, h) => { const w = lmW(f, u, v); return [w[0], h, w[1]]; }, du = u1 - u0, dv = v1 - v0, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, Y = y + rise;
  const ex = [f[2], 0, f[3]], ev = [-f[3], 0, f[2]];
  if (du >= dv) { const h = dv / 2, r0 = at(u0 + h, vm, Y), r1 = at(u1 - h, vm, Y);
    polyA(G, [at(u0, v0, y), at(u1, v0, y), r1, r0], sh(col, 0.95), -ev[0], 1, -ev[2]); polyA(G, [at(u1, v1, y), at(u0, v1, y), r0, r1], sh(col, 1.02), ev[0], 1, ev[2]);
    polyA(G, [at(u0, v1, y), at(u0, v0, y), r0], sh(col, 0.9), -ex[0], 1, -ex[2]); polyA(G, [at(u1, v0, y), at(u1, v1, y), r1], sh(col, 1.05), ex[0], 1, ex[2]); }
  else { const h = du / 2, r0 = at(um, v0 + h, Y), r1 = at(um, v1 - h, Y);
    polyA(G, [at(u0, v1, y), at(u0, v0, y), r0, r1], sh(col, 0.9), -ex[0], 1, -ex[2]); polyA(G, [at(u1, v0, y), at(u1, v1, y), r1, r0], sh(col, 1.05), ex[0], 1, ex[2]);
    polyA(G, [at(u0, v0, y), at(u1, v0, y), r0], sh(col, 0.95), -ev[0], 1, -ev[2]); polyA(G, [at(u1, v1, y), at(u0, v1, y), r1], sh(col, 1.02), ev[0], 1, ev[2]); }
}

export { lmHip, lmRegisterOutline, lmTVTower };
