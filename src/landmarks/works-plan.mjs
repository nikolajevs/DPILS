/* The fences of the grounds (YARDS.works, schoolWorks, city of yards.js) as src/landmarks/industry.js draws them and
   the game server's bots walk round them (src/buildings/houses.mjs yardObstacles): the piers of an opening and the
   leaf of a gate parked beside it, the cover of a grey OSM wall (src/world/streets.js) by these fences. The bullets
   meet them by the same plan (src/world/fence-shots.mjs). */

// the masonry: a wall of its own material, its openings between piers of it and a steel gate
const MASONRY = new Set(['panel', 'slab', 'euro', 'plaster', 'brick', 'block', 'stone']);

/* An opening of YARDS.workGates, schoolGates or cityGates [x, z, ux, uz, width, type, colour, height, kind, pier]: the
   piers each side [x, z] and their half size pr; leaf: the sliding leaf of a gate for vehicles (type 0), parked 0.3 m
   in front of the fence beyond the pier on the side of ux, uz [x0, z0, x1, z1], or null. A works gate has concrete
   piers, a school gate steel posts in its colour, a gate of the city piers as its fence has them. */
function worksGate(g) {
  const [x, z, tx, tz, w, type, colour, , kind, pier] = g, hw = w / 2;
  const pr = kind ? (pier || MASONRY.has(kind) ? 0.2 : 0.06) : colour ? 0.06 : 0.15;
  const posts = type === 3 ? [] : [-1, 1].map(s => [x + tx * (hw + pr) * s, z + tz * (hw + pr) * s]);
  const leaf = type === 0 ? [x + tx * (hw + 0.3) - tz * 0.3, z + tz * (hw + 0.3) + tx * 0.3, x + tx * (w + hw + 0.3) - tz * 0.3, z + tz * (w + hw + 0.3) + tx * 0.3] : null;
  return { posts, pr, leaf };
}

/* The part of the wall line q (flat x, z) that hit(x, z) finds covered by these fences, sampled every 2 m: a grey wall
   of citydata.js covered for COVERED of it is left to them (tools/city-fences.js decides the same). */
const COVERED = 0.6;
function wallCover(q, hit) {
  let n = 0, c = 0;
  for (let i = 0; i + 3 < q.length; i += 2) {
    const L = Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]), m = Math.max(1, Math.round(L / 2));
    for (let k = 0; k < m; k++) { n++; if (hit(q[i] + (q[i + 2] - q[i]) * (k + 0.5) / m, q[i + 1] + (q[i + 3] - q[i + 1]) * (k + 0.5) / m)) c++; }
  }
  return n ? c / n : 0;
}

// is (x, z) on one of the fences W (within 1 m)? schools.js keeps the OSM fences of the school grounds that we draw
function onWorks(x, z, W) {
  if (!W) return false;
  for (const [, , p] of W) for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 1) return true;
  }
  return false;
}

export { COVERED, MASONRY, onWorks, wallCover, worksGate };
