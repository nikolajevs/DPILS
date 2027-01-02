import { lmW } from '../src/landmarks/frame.mjs';
import { SPW_AXIS } from '../src/landmarks/speedway-axis.mjs';

/* The fences round the stadium «Lokomotīve», set by hand for tools/school-hand.js (they go to YARDS.schoolWorks of yards.js),
   in the frame of the track: u along it to Puškina iela, v across it to Jelgavas iela. By Mapillary (2019–2023) and the
   orthophoto of LGIA: along Jelgavas iela a wall of yellow split blocks with a railing at both ends, between them grey bars
   between piers of the same blocks; the same bars along the street in the north; a rendered wall along Puškina iela, panels of
   concrete along Arodu iela and between the paddock and the yards behind it. The gates of blue sheet are drawn with the
   stadium (src/speedway/yard.js). */
const F = SPW_AXIS.f, r1 = v => Math.round(v * 10) / 10, W = pts => { const o = []; for (let i = 0; i < pts.length; i += 2) o.push(...lmW(F, pts[i], pts[i + 1]).map(r1)); return o; };
const GREY = '#a9aeae', YEL = '#d2ae6a', PIER = ['block', YEL, 0.24], FOOT = [0.35, 'plaster', '#98948b'], RENDER = '#a89f93';
const RUNS = [
  // Jelgavas iela: the wall at the left end, the bars with the main entrance set back between them, the wall to the house of the jury
  ['bars', 2.6, [-113.9, 68.2, -46.6, 68.2], GREY, PIER, [2.05, 'block', YEL]],
  ['bars', 2.3, [-46.4, 68.2, -7.4, 68.1, -6.6, 66.1, -4.8, 66.1], GREY, PIER, FOOT], ['bars', 2.3, [-0.5, 66.1, 1.3, 66.1, 2.1, 68.1, 55.6, 68.1], GREY, PIER, FOOT],
  ['bars', 2.6, [64.9, 67.4, 88, 66.4, 88.1, 64.2], GREY, PIER, [2.05, 'block', YEL]],
  // Puškina iela: from the house of the jury to the gate, to the entrance, past the transformer to the corner in the north
  ['plaster', 2.2, [101.4, 28.6, 103.2, 28.4, 103.2, -10.3], RENDER], ['plaster', 2.2, [103.2, -15.5, 103.2, -20.6], RENDER], ['plaster', 2.2, [103.2, -29.6, 103.1, -42.3], RENDER],
  ['bars', 2.2, [103.2, -20.8, 103.2, -23.2], GREY], ['bars', 2.2, [103.2, -27, 103.2, -29.4], GREY],
  ['slab', 2.4, [103.2, -47.5, 103.4, -91.7, 84.6, -91.9]], ['slab', 2.4, [103.2, -58.3, 57.9, -59.1]],
  // the street in the north, before the car park behind stand B
  ['bars', 2.3, [-63, -92.6, -46, -92.6], GREY, PIER, FOOT], ['bars', 2.3, [-39.5, -92.6, 58, -92.4, 84.4, -92], GREY, PIER, FOOT],
  // Arodu iela and the paddock
  ['slab', 2.5, [-114.1, 68, -114.1, 44.7]], ['slab', 2.5, [-114.1, 37.7, -113.9, -24.2, -102.6, -23.5]], ['slab', 2.4, [-97.8, -23.1, -88.8, -22.2, -66.6, -42, -63.9, -42.4, -64.1, -60.4, -62.3, -60.4, -63, -92.4]]
].map(([k, h, pts, ...o]) => [k, h, W(pts), ...o]);
// the runs and the gates of the generator that go for them (YARDS.city, YARDS.cityGates): those whose every point lies on the site
const inside = (x, z) => { const u = (x - F[0]) * F[2] + (z - F[1]) * F[3], v = -(x - F[0]) * F[3] + (z - F[1]) * F[2]; return u > -117 && u < 106 && v > -94.5 && v < 70.5; };
const KEPT = new Set(['weld']);   // the green mesh between the yard of stand A and the paddock stays
const spwOutRun = e => !KEPT.has(e[0]) && e[2].every((_, i) => i % 2 || inside(e[2][i], e[2][i + 1])), spwOutGate = g => !KEPT.has(g[8]) && inside(g[0], g[1]);
// what opens in them: a wicket by the main entrance's gate, the sliding gate of the car park, the gate between the paddock and the yards
const gate = (u, v, du, dv, w, type, colour, h, kind, pier) => { const L = Math.hypot(du, dv), o = lmW(F, 0, 0), e = lmW(F, du / L, dv / L), [x, z] = lmW(F, u, v); return [r1(x), r1(z), +(e[0] - o[0]).toFixed(3), +(e[1] - o[1]).toFixed(3), w, type, colour, h, kind, pier]; };
const SPW_GATES_CITY = [gate(-42.7, -92.6, 1, 0, 6, 0, GREY, 2.2, 'bars', PIER), gate(-100.2, -23.3, 1, 0.08, 4.4, 0, null, 2.4, 'slab', null), gate(-2.65, 66.1, 1, 0, 3.9, 1, GREY, 2.3, 'bars', PIER)];
const spwFences = () => RUNS;

export { SPW_GATES_CITY, spwFences, spwOutGate, spwOutRun };
