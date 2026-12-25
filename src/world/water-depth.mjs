/* The depth of the rivers and ponds, as the page and the server both read it. The data has no bed under the water: the
   lidar lays its ground flat on the surface, and the water polygons (src/world/water-mask.mjs) only say where the water
   is. The bed is modelled from the distance to the nearest bank: DEPTH.edge at the outline, a shelf DEPTH.shelf wide that
   falls only DEPTH.beach a metre — the water is drawn some 2 m off the outline, along coves and tongues of the bank
   (waterline, src/world/water.js), and on the bare wet ground before it one walks — then deeper by DEPTH.slope for every
   metre out, down to DEPTH.max: some two metres a swimmer wades over, then deep water. The page
   swims the player and sinks the cars by it (src/world/water-body.js), the server judges a drowned car by it
   (server/world.mjs, game.mjs 'park').
   polys: the water areas [{ rings: [Float32Array of x, z, …] (the outline, then its islands) }] */
export const DEPTH = { edge: 0.04, shelf: 2.5, beach: 0.1, slope: 0.45, max: 4.5 };
const REACH = DEPTH.shelf + (DEPTH.max - DEPTH.edge - DEPTH.shelf * DEPTH.beach) / DEPTH.slope + 0.5;   // farther from a bank than this the bed is at its deepest
const CELL = 16;
const key = (i, j) => (i + 4096) * 8192 + (j + 4096);

// the banks as segments in a grid of CELL metres: every ring of every water area (the islands are banks too)
export function shoreGrid(polys) {
  const seg = [], m = new Map();
  for (const a of polys) for (const r of a.rings) {
    const n = r.length >> 1;
    for (let i = 0, k = n - 1; i < n; k = i++) {
      const x1 = r[2 * k], z1 = r[2 * k + 1], x2 = r[2 * i], z2 = r[2 * i + 1], id = seg.length / 4; seg.push(x1, z1, x2, z2);
      const i0 = Math.floor(Math.min(x1, x2) / CELL), i1 = Math.floor(Math.max(x1, x2) / CELL), j0 = Math.floor(Math.min(z1, z2) / CELL), j1 = Math.floor(Math.max(z1, z2) / CELL);
      for (let a2 = i0; a2 <= i1; a2++) for (let b2 = j0; b2 <= j1; b2++) { const q = key(a2, b2); let l = m.get(q); if (!l) m.set(q, l = []); l.push(id); }
    }
  }
  return { s: Float32Array.from(seg), m };
}
// the distance from (x, z) to the nearest bank, at most REACH
export function shoreDist(G, x, z) {
  const s = G.s; let best = REACH * REACH;
  const i0 = Math.floor((x - REACH) / CELL), i1 = Math.floor((x + REACH) / CELL), j0 = Math.floor((z - REACH) / CELL), j1 = Math.floor((z + REACH) / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const l = G.m.get(key(i, j)); if (!l) continue;
    for (const id of l) {
      const o = id * 4, ax = s[o], az = s[o + 1], dx = s[o + 2] - ax, dz = s[o + 3] - az, l2 = dx * dx + dz * dz;
      const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0, ex = ax + dx * t - x, ez = az + dz * t - z, d2 = ex * ex + ez * ez;
      if (d2 < best) best = d2;
    }
  }
  return Math.sqrt(best);
}
// how far the bed lies under the surface d metres out from the bank
export const bedDepth = d => Math.min(DEPTH.max, DEPTH.edge + DEPTH.beach * Math.min(d, DEPTH.shelf) + DEPTH.slope * Math.max(0, d - DEPTH.shelf));
