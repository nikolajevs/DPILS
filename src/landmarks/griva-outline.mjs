/* The rampart crests of the Daugavgrīva fortress (Grīva, left bank; src/landmarks/griva-fortress.js), outer and inner,
   closed, metres in the city frame: the page carves the ground round them, and a grey OSM wall (class 12) along them
   is the rampart's, not a wall of its own — src/world/streets.js does not draw it, and the bullets do not meet it
   (src/world/fence-shots.mjs). */
const OUTER = [-3037, 572.1, -3331.2, 384.3, -3395.4, 304, -3321.6, 147.8, -3320, 148.7, -3299.6, 105.5, -3296.5, 107, -3286.4, 84.4, -3133.4, 139.9, -2852, 326.5, -2872.7, 355.4, -2868.1, 359.8, -2875.4, 371.9, -2876.7, 371, -2886, 382.5, -2939.2, 461.6, -2982.1, 520.4, -3017.9, 563.1, -3020.9, 564.2, -3026.3, 568.3];
const INNER = [-3287.5, 111.2, -3282, 98.1, -3139.3, 150, -2868, 330.5, -2890, 360.7, -2883.1, 366.2, -2944.3, 457, -3027.1, 561.1, -3034.9, 561.9, -3306.8, 388.1, -3379.2, 304.2, -3307.7, 154.5];

// the distance from (x, z) to the edges of the ring p
function dRing(x, z, p) {
  const n = p.length >> 1; let best = 1e9;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x1 = p[2 * i], z1 = p[2 * i + 1], dx = p[2 * j] - x1, dz = p[2 * j + 1] - z1;
    const l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2));
    best = Math.min(best, Math.hypot(x - x1 - dx * t, z - z1 - dz * t));
  }
  return best;
}
// a grey wall line (flat x, z) that has a point within 2.5 m of a crest
function gfWallSkip(pts) {
  for (let i = 0; i < pts.length; i += 2) if (dRing(pts[i], pts[i + 1], OUTER) < 2.5 || dRing(pts[i], pts[i + 1], INNER) < 2.5) return true;
  return false;
}

export { INNER, OUTER, gfWallSkip };
