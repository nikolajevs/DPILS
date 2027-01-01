import { STATE } from '../core/state.js';
import { polyA } from '../core/geometry.js';
import { hb, sh } from '../core/util.js';
import { wallSegment } from '../buildings/roofs.js';
import { bridgeOf, terrainH } from '../world/terrain.js';
import { lmBar, lmBoxL } from './helpers.js';
import { lmW } from './core.js';

/* ---- The footbridge over the tracks between Stacijas iela and Kandavas iela, south-west of the station ----
   OSM ways 834357814 (the deck), 115889881 (the upper flight), 127382497 and 834357815 (the two lower ones), 115889838 (the
   stairs on the far side). Its axis and heights are read off the lidar of LGIA, its looks off the photos of Mapillary
   (March 2020): from Stacijas iela two short flights climb from either side to one landing, 1.6 m over the ground; from it
   one flight in two goes on to the deck, 7 m over the rails; at the far end the bridge steps down to a second landing,
   turns there and comes down in three more flights. Concrete steps with steel edges, two steel channels for the
   wheels of a pram along them, railings painted light grey, twin concrete columns between the tracks.
   It used to be drawn with each of the four mapped flights climbing the whole height by itself, two of them into the air
   away from the bridge, while the streets laid a second deck on the rails under it. */
const C = [-930.37, 643.86], T = [-876.53, 600.75], F = [-864.32, 610.77];   // the landing at Stacijas iela, the turn, the foot at Kandavas iela
const SE = 5.0, NW = 5.3;                    // how far the feet of the two lower flights lie from the landing
const HALF = 1.65, SIDE = 1.5, RAIL = 0.1;   // half the width: of the bridge, of the lower flights; the railing in from the edge
// the heights along the axis, LGIA lidar, m over the sea: [s, height]; the last is the ground at the foot
const MAIN = [[0, 101.25], [2, 101.25], [6.4, 103.22], [7.9, 103.22], [12.8, 105.41], [64.15, 105.41], [67.5, 103.91], [70.6, 103.91], [74, 102.34], [75.25, 102.34], [78.6, 100.83], [79.9, 100.83], [84.7, null]];
const FLAT_SE = 1.1, FLAT_NW = 1.5, RAILS = 98.4;   // the landing along the lower flights; the lowest ground under the deck
const PIERS = [12.8, 31.5, 48.2, 63];               // between the tracks
const OSM = [-921.2, 635.5, -877, 600.1, -930.6, 643.6, -927.2, 647.3, -934.6, 639.3, -863.6, 611.1];
// a line of the city data that belongs to this bridge or its stairs (drawn and walked by lmStationBridge)
function yardBridgeOnLine(pts) { for (let i = 0; i < pts.length; i += 2) { let on = false; for (let k = 0; k < OSM.length && !on; k += 2) on = Math.hypot(pts[i] - OSM[k], pts[i + 1] - OSM[k + 1]) < 0.6; if (!on) return false; } return true; }
const frameOf = (A, B) => { const l = Math.hypot(B[0] - A[0], B[1] - A[1]); return [A[0], A[1], (B[0] - A[0]) / l, (B[1] - A[1]) / l, l]; };
// the height at s of a line of [s, height]
const along = P => s => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < s) i++; const [a, h] = P[i], [b, k] = P[i + 1]; return h + (k - h) * Math.max(0, Math.min(1, (s - a) / (b - a))); };

function lmStationBridge(K) {
  const G = K.plain, CON = hb('#928e87'), DECK = hb('#77736d'), STEP = hb('#877d73'), EDGE = hb('#4c423c'), RUST = hb('#54423a'), PAINT = hb('#93a1ab');
  const f0 = frameOf(C, T), f1 = frameOf(T, F), LT = f0[4], L = LT + f1[4];
  let low = 1e9; for (let u = 13; u <= 64; u += 1) low = Math.min(low, terrainH(...lmW(f0, u, 0)));
  const H = h => h - RAILS + low, g = p => terrainH(p[0], p[1]);
  const main = MAIN.map(([s, h]) => h === null ? [L, g(F) + 0.02] : [s, H(h)]), top = H(MAIN[0][1]), feet = [lmW(f0, 0, -NW), lmW(f0, 0, SE)];
  // the lower flights as one line across the landing, from the north-west foot to the south-east one
  const fs = [...feet[0], -f0[3], f0[2], NW + SE], side = [[0, g(feet[0]) + 0.02], [NW - FLAT_NW, top], [NW + FLAT_SE, top], [NW + SE, g(feet[1]) + 0.02]];
  const hm = along(main), hs = along(side);
  // heights over the ground are given absolute, feet at y = 0 stay on the ground
  STATE.GBC = (x, y, z) => y > 0.05 ? -terrainH(x, z) : 0;
  const at = (f, u, v, y) => { const w = lmW(f, u, v); return [w[0], y, w[1]]; };
  // a slab from u0 to u1 whose top goes from y0 to y1; m0, m1: its ends skewed by so much per metre across (the mitre of the turn)
  const slab = (f, u0, u1, v0, v1, y0, y1, t, col, m0 = 0, m1 = 0) => { const p = (e, v, d) => at(f, (e ? u1 + v * m1 : u0 + v * m0), v, (e ? y1 : y0) - d), k = Math.hypot(u1 - u0, y1 - y0), nx = -(y1 - y0) / k, ny = (u1 - u0) / k;
    polyA(G, [p(0, v0, 0), p(1, v0, 0), p(1, v1, 0), p(0, v1, 0)], sh(col, 1.05), f[2] * nx, ny, f[3] * nx); polyA(G, [p(0, v0, t), p(1, v0, t), p(1, v1, t), p(0, v1, t)], sh(col, 0.72), -f[2] * nx, -ny, -f[3] * nx);
    polyA(G, [p(0, v0, t), p(1, v0, t), p(1, v0, 0), p(0, v0, 0)], col, f[3], 0, -f[2]); polyA(G, [p(0, v1, t), p(1, v1, t), p(1, v1, 0), p(0, v1, 0)], col, -f[3], 0, f[2]);
    polyA(G, [p(0, v0, t), p(0, v1, t), p(0, v1, 0), p(0, v0, 0)], sh(col, 0.92), -f[2], 0, -f[3]); polyA(G, [p(1, v0, t), p(1, v1, t), p(1, v1, 0), p(1, v0, 0)], sh(col, 0.92), f[2], 0, f[3]); };
  // a flight between u0 and u1: treads with a steel edge on a sloping slab; wheels: where across it the two channels lie
  const flight = (f, u0, u1, y0, y1, hw, wheels) => { const n = Math.max(2, Math.round(Math.abs(y1 - y0) / 0.152)), du = (u1 - u0) / n, dy = (y1 - y0) / n, up = dy > 0;
    slab(f, u0, u1, -hw + 0.12, hw - 0.12, y0 - 0.17, y1 - 0.17, 0.2, CON);
    for (let k = 0; k < n; k++) { const a = u0 + k * du, b = a + du, y = up ? y0 + (k + 1) * dy : y0 + k * dy, e = up ? a : b;
      lmBoxL(G, f, a - (up ? 0.02 : 0), b + (up ? 0 : 0.02), -hw, hw, y - Math.abs(dy) - 0.03, y, STEP);
      lmBoxL(G, f, e - 0.03, e + 0.03, -hw, hw, y - 0.045, y + 0.004, EDGE); }
    for (const v of wheels) for (const [a, b, h] of [[-0.09, 0.09, 0.02], [-0.09, -0.07, 0.07], [0.07, 0.09, 0.07]]) { const r = Math.abs(dy) * 0.55; slab(f, u0, u1, v + a, v + b, y0 + r + h, y1 + r + h, h, RUST); } };
  // ---- the deck, the landings and the flights
  for (let i = 0; i + 1 < main.length; i++) { const [a, y0] = main[i], [b, y1] = main[i + 1], w = [-1.12, -0.74];
    if (Math.abs(y1 - y0) > 0.1) { const far = a >= LT; flight(far ? f1 : f0, far ? a - LT : a, far ? b - LT : b, y0, y1, HALF, w); continue; }
    if (a < LT && b > LT) {   // the landing at the turn, mitred
      const c = f0[2] * f1[2] + f0[3] * f1[3], m = Math.tan(Math.acos(c) / 2); slab(f0, a, LT, -HALF, HALF, y0, y0, 0.3, CON, 0, -m); slab(f1, 0, b - LT, -HALF, HALF, y0, y0, 0.3, CON, m, 0);
      slab(f0, a + 0.05, LT, -HALF + 0.2, HALF - 0.2, y0 + 0.012, y0 + 0.012, 0.03, DECK, 0, -m); slab(f1, 0, b - LT - 0.05, -HALF + 0.2, HALF - 0.2, y0 + 0.012, y0 + 0.012, 0.03, DECK, m, 0); continue; }
    const f = a >= LT ? f1 : f0, o = a >= LT ? LT : 0;
    if (b - a > 10) { slab(f, a, b, -HALF, HALF, y0 - 0.02, y0 - 0.02, 0.2, CON); slab(f, a, b, -HALF + 0.2, HALF - 0.2, y0, y0, 0.03, DECK); for (const v of [-1.15, 0.8]) slab(f, a, b, v, v + 0.35, y0 - 0.2, y0 - 0.2, 0.62, sh(CON, 0.95)); }
    else if (a > 0) { slab(f, a - o, b - o, -HALF, HALF, y0, y0, 0.3, CON); slab(f, a - o + 0.05, b - o - 0.05, -HALF + 0.2, HALF - 0.2, y0 + 0.012, y0 + 0.012, 0.03, DECK); } }
  lmBoxL(G, f0, -SIDE, main[1][0], -FLAT_NW, FLAT_SE, top - 0.25, top, CON); lmBoxL(G, f0, -SIDE + 0.2, main[1][0] - 0.05, -FLAT_NW + 0.05, FLAT_SE - 0.05, top - 0.02, top + 0.012, DECK);   // the landing at Stacijas iela
  if (FLAT_SE < HALF) lmBoxL(G, f0, SIDE, main[1][0], FLAT_SE, HALF, top - 0.25, top, CON); if (FLAT_NW < HALF) lmBoxL(G, f0, SIDE, main[1][0], -HALF, -FLAT_NW, top - 0.25, top, CON);
  flight(fs, 0, side[1][0], side[0][1], top, SIDE, [-1.05, -0.67]); flight(fs, side[2][0], side[3][0], top, side[3][1], SIDE, []);
  // ---- the columns: pairs under a cap beam between the tracks and at the turn, one under each landing of the stairs
  const post = (f, u, v, w, y) => { lmBoxL(G, f, u - w, u + w, v - w, v + w, 0, y, CON); const p = lmW(f, u, v); wallSegment(p[0], p[1], p[0] + 0.01, p[1], w, y); };
  const pier = (f, u, y) => { lmBoxL(G, f, u - 0.28, u + 0.28, -1.5, 1.5, y - 0.35, y, sh(CON, 0.93)); for (const v of [-0.95, 0.95]) post(f, u, v, 0.18, y - 0.35); };
  for (const s of PIERS) pier(f0, s + (s === PIERS[0] ? 0.4 : 0), hm(20) - 0.82);
  pier(f0, LT, hm(LT) - 0.3); pier(f0, 7.15, hm(7.15) - 0.3); for (const s of [74.6, 79.25]) pier(f1, s - LT, hm(s) - 0.3);
  for (const v of [-0.9, 0.7]) lmBoxL(G, f0, -0.9, 0.9, v - 0.2, v + 0.2, 0, top - 0.25, sh(CON, 0.95));
  // ---- the railings: along the outer side of the lower flights; round each corner of the landing, up and over to the far foot
  const line = (f, h, s0, s1, v, o = 0, cuts = []) => { const l = [s0, ...cuts.map(c => c[0]).filter(s => s > Math.min(s0, s1) + 0.05 && s < Math.max(s0, s1) - 0.05), s1]; l.sort((a, b) => s0 < s1 ? a - b : b - a); return l.map(s => { const w = lmW(f, s - o, v); return [w[0], h(s), w[1]]; }); };
  const r = HALF - RAIL, q = SIDE - RAIL, m = Math.tan(Math.acos(f0[2] * f1[2] + f0[3] * f1[3]) / 2) * r;
  const over = sd => [...line(f0, hm, q, LT - sd * m, sd * r, 0, main), ...line(f1, hm, LT + sd * m, L, sd * r, LT, main).slice(1)];   // the turn is to the right: its inner corner before it, the outer one past it
  const RUNS = [line(fs, hs, 0, NW + SE, q, 0, side), [...line(fs, hs, 0, NW - r, -q, 0, side), ...over(-1).slice(1)], [...line(fs, hs, NW + SE, NW + r, -q, 0, side), ...over(1).slice(1)]];
  const up = (p, h) => [p[0], p[1] + h, p[2]], mix = (a, b, t) => [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t);
  for (const R of RUNS) for (let i = 0; i + 1 < R.length; i++) { const a = R[i], b = R[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (l < 0.02) continue;
    lmBar(G, up(a, 1.1), up(b, 1.1), 0.08, PAINT); lmBar(G, up(a, 0.95), up(b, 0.95), 0.04, PAINT); lmBar(G, up(a, 0.12), up(b, 0.12), 0.04, PAINT);
    const n = Math.max(1, Math.round(l / 1.9)), c = Math.max(1, Math.round(l / n / 0.17));
    for (let k = 0; k < n; k++) { const p = mix(a, b, k / n); lmBar(G, up(p, -0.12), up(p, 1.1), 0.07, PAINT); for (let j = 1; j < c; j++) { const e = mix(a, b, (k + j / c) / n); lmBar(G, up(e, 0.12), up(e, 0.95), 0.018, PAINT); } }
    if (i === R.length - 2) lmBar(G, up(b, -0.12), up(b, 1.1), 0.07, PAINT);
    // the body: held in by the railing above, kept out from under a flight too low to stand up under
    const w = Math.abs(b[1] - a[1]) < 0.05 ? 1 : Math.ceil(l / 0.7);
    for (let k = 0; k < w; k++) { const p = mix(a, b, k / w), e = mix(a, b, (k + 1) / w); wallSegment(p[0], p[2], e[0], e[2], 0.05, Math.max(p[1], e[1]) + 1.1, Math.min(p[1], e[1]) - 0.4); } }
  STATE.GBC = null;
  // across a low flight or landing: nobody comes up through it from below
  const under = (f, h, s0, s1, hw, o = 0) => { for (let s = s0; s <= s1; s += 0.5) { const a = lmW(f, s - o, -hw), b = lmW(f, s - o, hw), y = h(s); if (y - Math.min(g(a), g(b)) < 2.6) wallSegment(a[0], a[1], b[0], b[1], 0.05, y - 0.5, y - 0.55); } };
  under(f0, hm, 0, 12.5, r); under(f1, hm, 70, L, r, LT); under(fs, hs, 0, NW + SE, q);
  // walking: the bridge from the landing to the far foot, the lower flights through the landing. A deck is walked to a
  // metre past its half width (bridgeY): here it ends at its edge
  const walk = (pts, hw, h) => { const B = bridgeOf(pts.flat(), hw - 1); B.prof = h; B.H0 = h(0); B.H1 = h(B.L); };
  walk([C, T, F], HALF, hm); walk(feet, SIDE, hs);
}

export { lmStationBridge, yardBridgeOnLine };
