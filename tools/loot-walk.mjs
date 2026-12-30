/* Walks through the open buildings of the city (server/loot-rooms.mjs) as a player does: for tools/loot-places.mjs and
   tools/loot-test.mjs. */
const ring = r => Array.from({ length: 8 }, (_, i) => [r * Math.cos(i * Math.PI / 4), r * Math.sin(i * Math.PI / 4)]);
const BODY = [[0, 0], ...ring(0.35), ...ring(0.17)];   // what has to be free round one who walks

/* Whether one walks to a place on storey k: from the doors, upstairs from the heads of the stairs. A search by cells of
   CELL, the cell nearest to the place first; the next place goes on from what is walked already */
const CELL = 0.4;
export function walker({ storeyY, buildingAt, floorAt }, h, k) {
  const { b, p } = h, y = k ? storeyY(h, k) : null, known = new Map(), bb = b.bb, starts = [];
  if (k) {
    for (const f of p.flights || []) if (!f.entry && Math.abs(b.wh.floor + f.y1 - y) < 0.3) starts.push([f.cx + f.ux * (f.ha + 0.7), f.cz + f.uz * (f.ha + 0.7)]);
    for (const q of p.posts || []) if (Math.abs(b.wh.floor + q.y - y) < 0.3) starts.push([q.spot.x, q.spot.z]);
  } else {
    for (const d of p.doors) starts.push([d.x - d.nx * 0.9, d.z - d.nz * 0.9]);
    if (p.landmark) for (const d of p.navs || []) starts.push([d.x - d.nx, d.z - d.nz], [d.x + d.nx, d.z + d.nz]);
  }
  const key = (i, j) => (i + 5000) * 10000 + j, cell = (x, z) => [Math.round((x - bb[0]) / CELL), Math.round((z - bb[1]) / CELL)];
  const free = (x, z, y) => BODY.every(([dx, dz]) => !buildingAt(x + dx, z + dz, y + 0.5)) && BODY.every(([dx, dz]) => !buildingAt(x + dx, z + dz, y + 1.6));
  const open = (i, j) => { const c = key(i, j); let v = known.get(c); if (v === undefined) { const x = bb[0] + i * CELL, z = bb[1] + j * CELL; known.set(c, v = x > bb[0] - 2 && z > bb[1] - 2 && x < bb[2] + 2 && z < bb[3] + 2 && free(x, z, y ?? floorAt(x, z))); } return v; };
  const near = (x, z) => { const [i, j] = cell(x, z), out = []; for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) if (open(i + a, j + c)) out.push([i + a, j + c]); return out; };
  const seen = new Set(); let edge = [];
  const push = (i, j) => { const c = key(i, j); if (!seen.has(c) && open(i, j)) { seen.add(c); edge.push([i, j]); } };
  for (const [x, z] of starts) for (const [i, j] of near(x, z)) push(i, j);
  return s => {
    const goal = near(s.x, s.z).map(c => key(...c)), [gi, gj] = cell(s.x, s.z), rows = []; let low = 0;
    const put = c => { const d = Math.abs(c[0] - gi) + Math.abs(c[1] - gj); (rows[d] ||= []).push(c); low = Math.min(low, d); };
    for (;;) {
      for (const c of edge) put(c); edge = [];
      if (goal.some(c => seen.has(c))) { edge = rows.flat(); return true; }
      while (low < rows.length && !rows[low]?.length) low++;
      if (low >= rows.length) return false;
      const [i, j] = rows[low].pop(); push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1);
    }
  };
}
