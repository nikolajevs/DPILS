import { area2, bboxOf as bbox, pip } from '../buildings/warehouses.mjs';
import { lmW } from '../landmarks/frame.mjs';

/* The buildings of the fortress modelled by hand: where they stand and their sizes (the models themselves: arsenals.js,
   magazines.js, reduits.js). The earthworks keep the town level round them (works.mjs), on the page and on the server
   alike, so this module takes nothing of the page. */

/* ---- buildings of the fortress: the arsenals ----
   Both arsenals share one order: a ground floor scored into rustication with groups of three tall windows between
   white pilasters, a white frieze of dentils above them, and over each group a lunette under a broad white
   archivolt with a keystone; between the groups, plain rusticated piers; a white cornice and a low hipped roof of
   standing-seam steel with small round dormers. Measured on photographs (Wikimedia Commons, categories "Artillery
   arsenal (Daugavpils fortress)" and "Engineering Arsenal (Daugavpils Fortress)") against the OSM outlines.
   Each building is given in a local frame (u, v) as rectangular wings, the sides that show with their number of
   bays, and extras (ramps, annexes, the entrance canopy). */
const FORT_BLD = [
  { // Artillery arsenal (1830s), since 2013 the Mark Rothko Art Centre: a U open to the north with ramps to the upper floor
    key: 'art', f: [-2595.3, -131.3, -0.8713, -0.4907], H: 9.0, col: [252, 198, 92],
    wings: [[0, 119, -21.3, 0], [0, 18.8, -42.4, 0], [100.3, 118.9, -42.5, 0]],
    sides: [[0, 0, 119, 0, 15], [18.8, -21.3, 100.3, -21.3, 11, 5], [0, -42.4, 0, 0, 6], [18.8, -42.4, 18.8, -21.3, 3], [0, -42.4, 18.8, -42.4, 2],
      [100.3, -42.5, 100.3, -21.3, 3], [118.9, -42.5, 118.9, 0, 6], [100.3, -42.5, 118.9, -42.5, 2]],
    annex: [[0.7, 17.0, -46.7, -42.4], [101.2, 117.7, -47.4, -42.4]],
    ramps: [[33.1, 17.0, -46.75, -41.1], [84.8, 101.2, -47.35, -41.0]],
    canopy: [56.9, 62.1, -27.2, -21.3], planters: [[46.4, 56.4, -27.5, -25.4], [62.3, 72.2, -27.3, -25.1]],
    flags: [[30, -34], [36, -34.5], [42, -35], [48, -35.5], [54, -36]]
  },
  { // Engineering arsenal (1830s, restored 2023, now a centre of technology and design): two wings in a V meeting in a
    // head block on Aleksandra iela; the street fronts in yellow render, the fronts to the courtyard in red brick.
    // Frame: origin at the north corner, u along the wing on Imperatora iela, v towards the courtyard (negative)
    key: 'eng', f: [-2514.2, -428.6, -0.6176, 0.7865], H: 9.5, col: [252, 214, 124],
    outline: [[18.9, -43.0], [18.5, -18.7], [129.2, -18.1], [129.1, 0], [0, 0], [0, -0.9], [-4.7, -0.9], [-4.7, -1.8], [0, -1.8], [0.3, -53.8], [81.1, -100.1], [90.1, -84.7]],
    brick: [[18.9, -43.0], [18.5, -18.7], [129.2, -18.1], [90.1, -84.7]],   // first corners of the courtyard sides
    entrance: [[129.1, 0], [0, 0], 13],   // side and bay of the main door, counted from its first corner
    wings: [[0, 129.2, -18.5, 0], [0, 18.7, -53.8, -18.5]],
    roofs: [[null, 0, 129.2, -18.5, 0, 1], [null, 0, 18.7, -53.8, -18.5, 0], [[-2472.1, -395.1, -0.1440, 0.9896], 0, 93.1, 0, 18, 1]]
  },
  { // the artillery smithy, Imperatora iela 2 (Wikimedia Commons, "Eka Imperatora iela 2.jpg"): the same order on a
    // single long block, pale ochre, brick chimneys along the roof. Frame and size from its outline, the eaves the lidar
    key: 'smi', f: [-2621.7, -291.2, -0.6219, 0.7831], H: 9.4, col: [236, 214, 168],
    outline: [[0, 0], [62.7, 0], [62.7, -13.1], [0, -13.1]], wings: [[0, 62.7, -13.1, 0]],
    roofs: [[null, 0, 62.7, -13.1, 0, 1]]
  }
];

/* The Commandant's house (Komandanta iela 7): two storeys, 107 m long, with a three-storey centre that steps forward;
   pale khaki render, the ground floor scored into rustication with white keystones over the windows, the upper
   windows in white surrounds under small cornices, an arcade of five round arches in the centre with the door in the
   middle one and a gun on each side of the steps (photographs: Wikimedia Commons, "Commandant's House (Daugavpils
   Fortress)"). Frame: origin at the east front corner, u along the front to the west, v out of the front. */
const FORT_CLASSIC = [
  { key: 'kom', f: [-2804.8, -352.4, -0.8720, -0.4895], H: 9.2, col: [220, 204, 146],
    wings: [[0, 106.7, -17.3, 0], [44.9, 67.4, -17.3, 0.9]],
    sides: [[0, 0, 44.9, 0, 11], [67.4, 0, 106.7, 0, 10], [44.9, 0.9, 67.4, 0.9, 5, { H: 13.2, floors: 3, arcade: 2 }],
      [44.9, 0, 44.9, 0.9, 0, { H: 13.2 }], [67.4, 0, 67.4, 0.9, 0, { H: 13.2 }],
      [0, -17.3, 44.9, -17.3, 11], [67.4, -17.3, 106.7, -17.3, 10], [44.9, -17.3, 67.4, -17.3, 5, { H: 13.2, floors: 3 }],
      [0, -17.3, 0, 0, 4], [106.7, -17.3, 106.7, 0, 4], [44.9, -17.3, 44.9, 0, 0, { H: 13.2, y0: 9.2 }], [67.4, -17.3, 67.4, 0, 0, { H: 13.2, y0: 9.2 }]],
    roofs: [[0, 106.7, -17.3, 0, 9.2], [44.9, 67.4, -17.3, 0.9, 13.2]], steps: [53.1, 59.2, 0.9, 3.2] },
  // officers' houses and the officers' club in the same order (Wikimedia Commons, categories "1st Oficieru iela",
  // "2nd Oficieru iela", "Konstantīna iela (Daugavpils)", "Hekeļa iela (Daugavpils)"): a rusticated ground floor with a
  // keystone over each window, rendered upper floors with white surrounds, a white band and cornice, a hipped roof.
  // Frames and sizes are the outlines in citydata.js (from OSM), the eaves the LGIA lidar (src/buildings/lidar.js)
  ...[
    ['of2', [-2786.6, -341.9, -0.4897, 0.8719], 68.8, 19.0, 10.2, [222, 168, 124]],                                   // 1. Oficieru iela 2
    ['of4', [-2767.7, -342.3, 0.4923, -0.8704], 53.4, 17.0, 9.7, [224, 152, 118], { floors: 3, gz: 3.5, fh: 2.95 }],   // 1. Oficieru iela 4: three storeys, salmon
    ['of6', [-2730.7, -407.6, 0.4973, -0.8676], 54.3, 16.3, 9.4, [226, 160, 120]],                                    // 1. Oficieru iela 6, the district engineering office
    ['of8', [-2695.8, -460.2, 0.4858, -0.8741], 69.8, 21.7, 10.6, [222, 190, 126], { plain: 1 }],                      // 1. Oficieru iela 8: plain render, rusticated quoins
    ['o21', [-2911.7, -423.0, 0.4915, -0.8709], 53.5, 16.8, 9.4, [228, 178, 120]],                                    // 2. Oficieru iela 1
    ['o23', [-2862.7, -543.8, -0.4900, 0.8717], 54.5, 16.5, 9.2, [230, 174, 120]],                                    // 2. Oficieru iela 3
    ['ko8', [-2930.4, -518.8, 0.8832, 0.4689], 39.0, 22.0, 9.0, [242, 220, 148]],                                     // Konstantīna iela 8, restored in yellow
    ['he4', [-2967.4, -540.2, 0.4936, -0.8697], 54.5, 21.3, 9.3, [224, 178, 110]],                                    // Hekeļa iela 4, the officers' club
    ['he6', [-2940.0, -597.9, 0.4888, -0.8724], 70.4, 17.1, 9.2, [222, 170, 118]]                                     // Hekeļa iela 6
  ].map(([key, f, L, W, H, col, o = {}]) => {
    const nL = Math.round(L / 3.4), nW = Math.round(W / 3.4), door = Math.floor(nL / 2);
    return Object.assign({ key, f, H, col, wings: [[0, L, -W, 0]], roofs: [[0, L, -W, 0, H]],
      sides: [[0, 0, L, 0, nL, { door }], [0, -W, L, -W, nL, { door }], [0, -W, 0, 0, nW], [L, -W, L, 0, nW]] }, o);
  })
];
// the powder magazine of the 7th bastion (magazines.js)
const FORT_MAG = [
  { key: 'b7', f: [-2646.2, -78.4, 0.0248, 0.9997], L: 64.5, W: 15.3, H: 4.4, pitch: 0.55, n: 15, wings: [[0, 64.5, -15.3, 0]] }
];
// the reduits of the lunettes (reduits.js)
function reverseRing(r) { const o = []; for (let i = r.length - 2; i >= 0; i -= 2) o.push(r[i], r[i + 1]); return o; }
const FORT_RED = [
  { key: 'r2', H: 5.3, top: 6.7, r: [-3119.4, -754.9, -3117.4, -751.9, -3108.9, -739.4, -3092.7, -750.5, -3099, -759.8, -3103.2, -765.9, -3092.3, -773.4, -3094.7, -775.9, -3097.3, -777.5, -3100.3, -778.4, -3103.6, -778.5, -3107.2, -777.9, -3111.4, -776.5, -3115.7, -774.3, -3120.5, -771.3, -3125.2, -767.8, -3128.9, -764.5, -3131.7, -761.2, -3133.5, -758.1, -3134.5, -755.1, -3134.6, -752.1, -3133.7, -749.2, -3131.9, -746.3] },
  { key: 'r5', H: 5.7, top: 6.9, r: [-2306.1, -278.9, -2306.4, -259.5, -2291, -258.3, -2292.2, -243.8, -2285.3, -245, -2279.4, -251.4, -2274.6, -259.5, -2273.4, -273.7, -2274.2, -283.1, -2278.7, -289.5, -2285.1, -294.5, -2290.5, -295.7, -2291, -278.6] },
  { key: 'r6', H: 5.9, top: 7.4, r: [-2474.7, -24.8, -2468, -12.5, -2481.5, -4.1, -2477.5, 1.5, -2463.2, 4.6, -2448.8, -1.3, -2437.7, -8.9, -2433.3, -16.5, -2434.9, -26, -2445.3, -19.2, -2454.8, -34.8] },
  { key: 'r1', H: 3.2, ruin: 1, r: [-3255.2, -446.9, -3258.5, -468.7, -3266.4, -468.7, -3274.3, -478.6, -3281.9, -475.1, -3283.2, -465.9, -3281.1, -451.7, -3276.8, -440.3, -3271, -434.5, -3263.1, -437, -3262.6, -445.1] }
].map(B => {
  const r = area2(B.r) < 0 ? reverseRing(B.r) : B.r.slice(), outline = [];   // outer rings run with a positive area
  for (let i = 0; i < r.length; i += 2) outline.push([r[i], r[i + 1]]);
  return Object.assign(B, { r, f: [0, 0, 1, 0], outline, wings: [] });       // f and outline: a hull for fortBldHulls
});

let FB_HULLS = null;   // world outlines of the wings and annexes, for dropping cadastre buildings, trees and terrain cuts
function fortBldHulls() {
  if (FB_HULLS) return FB_HULLS; FB_HULLS = [];
  for (const B of [...FORT_BLD, ...FORT_CLASSIC, ...FORT_MAG, ...FORT_RED]) {
    if (B.outline) { const r = []; for (const [u, v] of B.outline) r.push(...lmW(B.f, u, v)); FB_HULLS.push({ r, bb: bbox(r) }); continue; }
    for (const [u0, u1, v0, v1] of [...B.wings, ...(B.annex || []), ...(B.ramps || []).map(r => [Math.min(r[0], r[1]), Math.max(r[0], r[1]), r[2], r[3]])]) {
      const r = []; for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) r.push(...lmW(B.f, u, v)); FB_HULLS.push({ r, bb: bbox(r) });
    }
  }
  return FB_HULLS;
}
function fortNearBld(x, z, m) {
  for (const h of fortBldHulls()) {
    if (x < h.bb[0] - m || x > h.bb[2] + m || z < h.bb[1] - m || z > h.bb[3] + m) continue; if (pip(x, z, h.r)) return true;
    const r = h.r, n = r.length >> 1; for (let i = 0; i < n; i++) { const j = (i + 1) % n, x1 = r[2 * i], z1 = r[2 * i + 1], dx = r[2 * j] - x1, dz = r[2 * j + 1] - z1, l2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2));
      if (Math.hypot(x - x1 - t * dx, z - z1 - t * dz) < m) return true; }
  }
  return false;
}

export { FORT_BLD, FORT_CLASSIC, FORT_MAG, FORT_RED, fortBldHulls, fortNearBld };
