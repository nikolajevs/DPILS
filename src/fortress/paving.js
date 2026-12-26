import * as THREE from 'three';
import { FORT, FT } from './index.js';
import { LITE } from '../render/device.js';
import { PAVING, REACH, setPaving } from '../render/fort-paving.js';
import { releaseData } from '../render/release.js';
import { std } from '../render/materials.js';
import { scene } from '../render/renderer.js';
import { GB } from '../core/geometry.js';
import { due, pause } from '../core/pause.js';
import { hb, pip } from '../core/util.js';
import { FORECOURT, YARD } from './yard-plan.mjs';
import { lmW } from '../landmarks/frame.mjs';
import { streetTags } from '../world/street-tags.js';

/* ---- what the streets, the squares and the walks of the fortress are paved with ----
   A map of distances for the ground shaders (src/render/fort-paving.js), painted in order, what comes later over what came
   before: the walks of OpenStreetMap with their surfaces (FORTRESS.ways), the squares, yards and car parks traced on the
   orthophoto of the state land survey and named by street photographs (YARDS), the lawns between them (FORTRESS.lawns).
   The carriageways are a map of their own: each point takes the kind of the street nearest to it. */
const SETT = 0, COB = 1, PAV = 2, MIX = 3, RED = 4, GRAV = 5, NONE = 6, TURN = 7;   // TURN: the channel that says which way the courses lie
const OF = { sett: SETT, cob: COB, pav: PAV, conc: PAV, brk: RED, grav: GRAV };
// streets whose surface OSM leaves out, by photographs and the orthophoto: where they begin
const OWN = [[-2907.2, -415.9, 'pav'], [-2882, -517.7, 'pav']], ownOf = p => OWN.find(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 1.5)?.[2];
/* [kind, 1: over the carriageways too, x, z, …]; 2: bays as well, a row of pavers between each and the next (bayLines) */
const MUSEUM = [-2506, -385.5, -2506.1, -387.1, -2507.4, -388.6, -2508.7, -389.1, -2509.9, -388.3, -2554.2, -332.6, -2556.5, -328.7, -2556.6, -325.7, -2554.5, -323.7, -2550.2, -322.5, -2526.1, -319.2, -2521.3, -319.2, -2517.6, -320.8, -2515.1, -324, -2513.7, -328.6, -2514.3, -333, -2515.8, -338.3, -2517.1, -343, -2517, -347.5, -2514.8, -351.8, -2511.5, -356.4, -2509.1, -363.1];   // the pavers in the middle of the yard of the engineers' arsenal
const YARDS = [
  // the street along the arsenal and the car park of the police: concrete blocks of three colours and four lengths
  [MIX, 1, -2744.2, -146.4, -2739.8, -156.1, -2728.1, -154.2, -2727, -147.8, -2723.1, -144.2, -2695.3, -128.7, -2690.3, -127.8, -2687, -131.1, -2650.9, -110.9, -2651.8, -107.2, -2650.3, -103.9, -2624.2, -88.3, -2616.4, -88, -2611.2, -93.9, -2595.3, -125.6, -2589.8, -135.6, -2583.1, -131.7, -2584.2, -124.4, -2589.2, -108.9, -2596.4, -104.7, -2602.9, -92.2, -2602, -89.8, -2599, -88.9, -2599, -81.1, -2605.3, -80.6, -2624.8, -79.7, -2633.7, -79.2, -2647, -81.1, -2648.3, -80, -2648.3, -35, -2666.4, -35, -2666.4, -56, -2665.6, -74.1, -2661.4, -75, -2660.9, -79.4, -2657.6, -83.9, -2654.2, -85.6, -2646.4, -86.3, -2644.4, -88.9, -2645.1, -91.7, -2648.7, -93.9, -2660.9, -100.9, -2673.6, -109.2, -2680.5, -112.2, -2688, -116, -2697.8, -121.5, -2720.9, -133.3, -2736.4, -141.7],
  // the pavement round the arsenal, its yards and its forecourt
  [PAV, 0, -2727, -147.8, -2723.1, -144.2, -2695.3, -128.7, -2690.3, -127.8, -2687, -131.1, -2650.9, -110.9, -2651.8, -107.2, -2650.3, -103.9, -2624.2, -88.3, -2616.4, -88, -2611.2, -93.9, -2595.3, -125.6, -2592, -139, -2600, -141, -2640, -125, -2690, -152, -2722, -156],
  [COB, 0, -2702.6, -144.7, -2694.2, -161.7, -2677.6, -151.7, -2685.3, -136.1], [COB, 0, -2639.2, -131.7, -2646.4, -113.3, -2638.7, -108.9, -2624.8, -124.4],
  // the square of the Nicholas gate, the terrace below the rampart beside it and the walk down to the south
  [COB, 1, -2753.9, -135, -2750.1, -135.3, -2747.3, -143.3, -2744.2, -146.4, -2736.4, -141.7, -2720.9, -133.3, -2726.1, -125, -2729.2, -121.1, -2737.6, -119.8, -2754.4, -130.3],
  [COB, 1, -2720.9, -133.3, -2697.8, -121.5, -2688, -116, -2680.5, -112.2, -2673.6, -109.2, -2660.9, -100.9, -2648.7, -93.9, -2645.1, -91.7, -2644.4, -88.9, -2646.4, -86.3, -2647.6, -88.5, -2655, -93.5, -2666.9, -99.6, -2665.9, -74.4, -2665.1, -50, -2664.9, -35, -2667.4, -35, -2667.8, -56, -2668.7, -80, -2669.6, -93.3, -2676.1, -97.5, -2680.6, -95, -2687.7, -100.3, -2700.7, -108.9, -2703.6, -107, -2704.9, -111.3, -2713.7, -116.9, -2726.1, -125],
  // the yard at the far end of the bridge
  [COB, 0, -2815.6, -71.6, -2808, -70.4, -2796.8, -68.4, -2790, -64.8, -2787.6, -63.6, -2780.4, -60, -2782.4, -56, -2786, -48.4, -2799.2, -51.2, -2797.4, -61.6, -2808.8, -64.4, -2816.8, -66.6],
  // between the visitor centre and the barracks: a walk of setts and the fieldstones along the barracks
  [SETT, 0, -2776, -173.6, -2739.6, -154.6, -2741.4, -151.2, -2777.8, -170.2], [COB, 0, -2774.6, -176.6, -2738, -157.4, -2739.6, -154.6, -2776, -173.6],
  // round the white horse: fieldstones under it and along the barracks, setts between it and the visitor centre
  [COB, 0, -2794.5, -193.5, -2774.6, -182.4, -2760, -174.3, -2759, -171.3, -2773.4, -179, -2793.5, -190],
  [SETT, 0, -2797, -186, -2793.5, -190, -2773.4, -179, -2759, -171.3, -2762, -165.5, -2770, -169.5, -2771, -152.5, -2786, -152.5, -2790.5, -161.5, -2783, -177.5, -2782.3, -180],
  [COB, 0, -2797, -186, -2782.3, -180, -2783, -177.5, -2790.5, -161.5, -2786, -152.5, -2795, -150, -2804.5, -154.5, -2800.5, -162.5, -2795.3, -171.3, -2797, -176.5, -2801.3, -176.8],
  // the Michael gate, the Alexander gate
  [COB, 1, -2570, -113.7, -2561, -116.3, -2559.4, -111.2, -2565.6, -109, -2572.5, -104.6, -2570.4, -111],
  [PAV, 0, -2496, -461.5, -2490.5, -466, -2487.5, -463, -2491.5, -458.5], [COB, 1, -2488, -463.2, -2480, -470.4, -2479.7, -473.7, -2481.1, -478, -2485.1, -474.4, -2491.6, -470.1, -2492.3, -467.2, -2490.8, -465.4],
  [RED, 0, -2538.5, -466.1, -2534.9, -464.7, -2525.5, -458.2, -2520.4, -457.8, -2510.3, -458.5, -2510.7, -456, -2515.4, -454.9, -2521.1, -454.6, -2525.5, -455.6, -2539.2, -465], [RED, 0, -2496.3, -460.3, -2494.3, -459.8, -2498.2, -454.6, -2509, -440, -2510, -442],
  // the car park behind the engineers' arsenal
  [PAV, 1, -2923.5, -364.2, -2918.5, -373.6, -2915.2, -378.2, -2817.2, -324.2, -2819.9, -318.5, -2816.7, -317.5, -2820.4, -315.3, -2824.9, -308, -2831.3, -297.1, -2839.9, -293.9, -2885.8, -319.4, -2923.3, -340, -2927.5, -348.9],
  [COB, 2, -2915.2, -378.2, -2866.7, -352.1, -2869.3, -347.5, -2918.5, -373.6], [COB, 2, -2864.7, -349.4, -2817.2, -324.2, -2819.9, -318.9, -2867.2, -345.3], [COB, 2, -2909.9, -360, -2874.5, -340.7, -2879.3, -330.9, -2914.9, -350.7],
  [COB, 2, -2871.7, -339.4, -2835.4, -319.2, -2839.9, -309.1, -2877.2, -328.9], [COB, 2, -2920.4, -344.5, -2883.1, -324.4, -2885.8, -319.4, -2923.3, -340], [COB, 2, -2879.5, -321.6, -2837.6, -298.9, -2839.9, -293.9, -2882.2, -316.6],
  [COB, 2, -2923.1, -363, -2917.2, -361.2, -2922.2, -348, -2927.5, -348.9], [COB, 2, -2831.7, -311.6, -2824.9, -308.5, -2831.3, -297.1, -2835.4, -300.7], [COB, 1, -2869.3, -348, -2866.3, -346, -2881.3, -315.7, -2885.4, -317.8],
  // the yard of the engineers' arsenal: fieldstones along the walls and round the tram, a band of red bricks round the pavers in the middle
  [COB, 0, -2490.9, -387.6, -2511.1, -403.9, -2581.7, -315, -2502.3, -304.3],
  [RED, 0, -2503.4, -384.8, -2503.8, -388, -2506.4, -391.1, -2509.1, -392.1, -2511.4, -390.6, -2558.5, -331.4, -2561, -327.2, -2561.1, -323.9, -2558.8, -321.7, -2554, -320.4, -2524.9, -316.4, -2519.6, -316.5, -2515.6, -318.2, -2512.8, -321.6, -2511.4, -326.7, -2511.5, -332.1, -2513, -337.4, -2514.5, -342.7, -2514.4, -346.7, -2512.4, -350.4, -2509.2, -355, -2506.7, -361.7],
  [MIX, 0, ...MUSEUM],
  // red bricks along its street front, grey ones before the door
  [RED, 0, -2594.2, -326.9, -2514.2, -428.6, -2516.5, -430.4, -2596.4, -328.6], [PAV, 0, -2555.4, -376.2, -2552.8, -379.5, -2555.1, -381.2, -2557.6, -378],
  // the walk of fieldstones along the arsenal and the pavers beside it
  [COB, 0, -2909.9, -388, -2811.3, -333.7, -2813.5, -329.1, -2913.8, -384.8], [PAV, 0, -2909.4, -389, -2810.7, -334.8, -2811.3, -333.7, -2909.9, -388],
];

/* The signed distance to a polygon or to the ribbon round a line, metres, inside positive, written by put(k, s) for the
   cells of the map within REACH of it */
function field(M, put) {
  const { x0, z0, N, cell } = M, at = v => Math.floor(v / cell), box = (x1, z1, x2, z2, m, fn) => { const i0 = Math.max(0, at(x1 - m - x0)), i1 = Math.min(N - 1, at(x2 + m - x0)), j0 = Math.max(0, at(z1 - m - z0)), j1 = Math.min(N - 1, at(z2 + m - z0)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * N + i, x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell); };
  const seg = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
  return {
    line(p, hw) { for (let i = 0; i + 3 < p.length; i += 2) { const [ax, az, bx, bz] = [p[i], p[i + 1], p[i + 2], p[i + 3]]; box(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), hw + REACH, (k, x, z) => { const s = hw - seg(x, z, ax, az, bx, bz); if (s > -REACH) put(k, s, ax, az, bx, bz); }); } },
    area(p) {
      const xs = p.filter((_, i) => !(i & 1)), zs = p.filter((_, i) => i & 1), n = xs.length;
      box(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), REACH, (k, x, z) => {
        let d = 1e9, on = false; for (let i = 0, j = n - 1; i < n; j = i++) { d = Math.min(d, seg(x, z, xs[j], zs[j], xs[i], zs[i])); if ((zs[i] > z) !== (zs[j] > z) && x < (xs[j] - xs[i]) * (z - zs[i]) / (zs[j] - zs[i]) + xs[i]) on = !on; }
        const s = on ? d : -d; if (s > -REACH) put(k, s); });
    } };
}
async function pavingMap() {
  const R = 375, N = Math.round(2 * R / (LITE ? 1.25 : 0.8)), M = { x0: FORT.cx - R, z0: FORT.cz - R, N, cell: 2 * R / N }, D = new Uint8Array(N * N * 12), q = s => Math.max(0, Math.min(255, Math.round(127.5 + s * 127.5 / REACH)));
  // kind over the others: the union with its own field, the rest cut back. at: the first of the channels, n: how many
  const paint = (kind, at, n) => (k, s) => { const a = q(s), b = q(-s); for (let e = 0; e < n; e++) { const i = (e < 4 ? 0 : N * N * 4) + k * 4 + (e & 3) + at; if (e === kind) { if (a > D[i]) D[i] = a; } else if (b < D[i]) D[i] = b; } };
  const ways = FT.ways || [];
  for (const [w, , , , p] of ways) { const t = w === 'street' && streetTags(p); if (t && t.gravel) field(M, paint(GRAV, 0, 6)).line(p, t.hw + 0.25); }   // the unpaved lanes: the gravel runs out a little past the strip that streets.js lays
  for (const kind of [GRAV, PAV, RED, SETT, COB]) for (const [w, surf, wide, flags, p] of ways) {
    if (w !== 'path' || OF[surf] !== kind || /[btxw]/.test(flags)) continue; if (due()) await pause();
    if (/a/.test(flags)) field(M, paint(kind, 0, 6)).area(p.slice(0, -2)); else field(M, paint(kind, 0, 6)).line(p, (wide || (kind === COB ? 2.8 : kind === SETT ? 3 : 1.8)) / 2);
  }
  /* The carriageways: the nearest street of each kind against the nearest of any other; and the way the nearest of all runs,
     across which the courses lie */
  const near = Array.from({ length: 5 }, () => new Float32Array(N * N).fill(1e3)), best = new Float32Array(N * N).fill(1e3), dir = new Uint8Array(N * N);
  for (const [w, surf, wide, flags, p] of ways) {
    if ((w !== 'street' && w !== 'path') || /[bt]/.test(flags)) continue; const k0 = OF[surf || w === 'street' && ownOf(p)], kind = k0 === undefined || k0 > MIX ? 4 : k0, hw = wide / 2 || (w === 'street' ? 3 : 1), F = near[kind]; if (due()) await pause();
    field(M, (k, s, ax, az, bx, bz) => { if (w === 'street' && -s < F[k]) F[k] = -s; if (bx !== undefined && -s < best[k]) { best[k] = -s; const dx = bx - ax, dz = bz - az; dir[k] = Math.abs(dx * 0.4909 - dz * 0.8712) < Math.abs(dx * 0.8712 + dz * 0.4909) ? 255 : 0; } }).line(p, hw + 2);
  }
  const L2 = N * N * 8; for (let k = 0; k < N * N; k++) { for (let e = 0; e < 4; e++) { let o = 9; for (let j = 0; j < 5; j++) if (j !== e) o = Math.min(o, near[j][k]); D[L2 + k * 4 + e] = q(Math.min(REACH, (o - near[e][k]) / 2)); } D[N * N * 4 + k * 4 + 3] = dir[k]; }
  for (const [kind, over, ...p] of YARDS) { if (due()) await pause(); field(M, paint(kind, 0, 6)).area(p); if (over) field(M, paint(kind, N * N * 8, 4)).area(p); }
  for (const p of FT.lawns || []) field(M, paint(NONE, 0, 6)).area(p.slice(0, -2));
  const t = new THREE.DataArrayTexture(D, N, N, 3); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  PAVING.uPavMap.value = releaseData(t); return M;
}
/* The bays of the car park: a row of pavers every 2.6 m across each row of bays, and along the middle of a double one */
function bayLines() {
  const g = new GB(false), col = hb('#b3aa9c'), GREY = hb('#8b8880'), quad = (ax, az, bx, bz, w = 0.06, c = col) => { const l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l * w, nz = (bx - ax) / l * w, n = Math.ceil(l / 5); for (let i = 0; i < n; i++) { const p = i / n, q = (i + 1) / n, v = [[p, 1], [q, 1], [q, -1], [p, -1]].map(([t, s]) => g.vert(ax + (bx - ax) * t + nx * s, 0, az + (bz - az) * t + nz * s, 0, 1, 0, c)); g.triUp(v[0], v[1], v[2]); g.triUp(v[0], v[2], v[3]); } };
  for (const [, over, ...p] of YARDS) {
    if (over !== 2) continue; const at = i => [p[2 * (i & 3)], p[2 * (i & 3) + 1]], len = i => { const [a, b] = [at(i), at(i + 1)]; return Math.hypot(b[0] - a[0], b[1] - a[1]); }, e = len(0) > len(1) ? 0 : 1, mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const A = at(e), B = at(e + 1), C = at(e + 2), D = at(e + 3), n = Math.round(len(e) / 2.6); for (let i = 1; i < n; i++) quad(...mid(A, B, i / n), ...mid(D, C, i / n));   // A → B and D → C: the long sides
    if (len(e + 1) > 8) quad(...mid(A, D, 0.5), ...mid(B, C, 0.5));
  }
  // the yard of the museum: strips of grey setts cut its pavers into squares of 6 m, as far as they reach
  const inside = (u, v) => pip(...lmW(YARD, u, v), MUSEUM);
  for (const along of [true, false]) for (let k = 0; k < 14; k++) {
    const c = (along ? 36 : 12) + 6 * k, P = t => along ? [t, c] : [c, t]; let from = null;
    for (let t = 0; t < 110; t += 0.25) { const ok = inside(...P(t)); if (ok && from === null) from = t; if (!ok && from !== null) { if (t - from > 1) quad(...lmW(YARD, ...P(from)), ...lmW(YARD, ...P(t - 0.25)), 0.16, GREY); from = null; } }
  }
  // the court of the artillery arsenal: bands of dark setts one round the other before the steps to its doors [the far side, from, to, where the sides begin]
  const C = (u, v) => lmW(FORECOURT.f, u, v), SETTS = hb('#4b4e53'); for (const [v, u0, u1, v0] of [[-31.1, 52.7, 65.5, -28.4], [-33.1, 50.6, 67.6, -27.5], [-35.1, 48.6, 69.6, -27.5], [-37.1, 46.6, 71.6, -27.5], [-41, 42.8, 75.8, -24.6]]) for (const [a, b, c, d] of [[u0, v0, u0, v], [u0, v, u1, v], [u1, v, u1, v0]]) quad(...C(a, b), ...C(c, d), 0.11, SETTS);
  const m = g.mesh(std({ vertexColors: true, roughness: 0.95, metalness: 0, depthWrite: false }, 'fort-bay')); if (m) { m.renderOrder = -34.3; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); }
}
const picture = (file, tries = 3, wait = 2000) => new Promise(ok => new THREE.ImageLoader().load(file, ok, undefined, () => { if (tries > 0) setTimeout(() => picture(file, tries - 1, wait * 3).then(ok), wait); else { console.warn(`${file} did not load: the streets of the fortress stay as they are`); ok(null); } }));
async function fortPaving() {
  const M = await pavingMap(); bayLines();
  // the pictures come when they come: until then the ground stays as the city draws it
  Promise.all([picture('textures/fort_paving.webp'), picture('textures/fort_paving_n.webp')]).then(([a, b]) => { if (!a || !b) return; setPaving(a, b, LITE ? 384 : 768); const w = M.N * M.cell; PAVING.uPavBox.value.set(M.x0, M.z0, 1 / w, 1 / w); });
}

export { fortPaving };
