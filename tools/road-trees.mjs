// Run with a full tools/warm.mjs city. Check the collision cylinders against the
// rendered carriageway, including the rounded corners missed by the street axes.
async function checkTrees() {
  const { treeTiles } = await import('/src/world/trees.js');
  const { trunkR } = await import('/src/game/solids.js');
  const { roadHeightAt } = await import('/src/world/road-surface.js');
  const { terrainH, walkLift } = await import('/src/world/terrain.js');
  const { walkH } = await import('/src/world/walkgrid.js');
  const { PARKING_ISLANDS } = await import('/src/landmarks/parking.js');
  const rim = Array.from({ length: 24 }, (_, i) => [Math.cos(i * Math.PI / 12), Math.sin(i * Math.PI / 12)]);
  const road = (x, z) => roadHeightAt(x, z) !== null && walkH(x, z) <= 0 &&
    roadHeightAt(x, z, walkLift(x, z, terrainH(x, z) + 1)) !== null;
  const overlaps = (x, z, r) => road(x, z) || rim.some(([a, b]) => road(x + a * r, z + b * r));
  const onIsland = (x, z, r) => PARKING_ISLANDS.some(([u, v, radius]) => Math.hypot(u - x, v - z) + r <= radius);
  // The crossing of Viestura and Saules also guards against an empty asphalt index.
  if (!road(-1032.5, 1138.08)) throw Error('Missing carriageway at Viestura / Saules');
  let trunks = 0, islands = 0;
  const hits = [];
  for (const { list } of treeTiles.values()) for (let i = 0; i < list.length; i += 6) {
    const x = list[i], z = list[i + 1], r = trunkR(list[i + 2], list[i + 3], list[i + 5]);
    if (!r) continue;
    trunks++;
    // tools/poles.cjs records the centre in decimetres and the radius in centimetres.
    const sx = Math.round(x * 10) / 10, sz = Math.round(z * 10) / 10, sr = Math.round(r * 100) / 100;
    const client = overlaps(x, z, r), server = overlaps(sx, sz, sr);
    if (!client && !server) continue;
    if ((!client || onIsland(x, z, r)) && (!server || onIsland(sx, sz, sr))) { islands++; continue; }
    hits.push({ x, z, r, client, server });
  }
  return { trunks, islands, hits };
}

const warm = process.env.WARM || 'http://127.0.0.1:8771';
const status = await (await fetch(warm + '/__warm/status')).json();
if (!status.ready || status.areas) throw Error('Load the full city with tools/warm.mjs without AREA');
const response = await fetch(warm + '/__warm/eval', { method: 'POST', body: '(' + checkTrees.toString() + ')()' });
const { result, error } = await response.json();
if (!response.ok || !result?.trunks) throw Error(error || 'No tree trunks');
console.log(result);
if (result.hits.length) throw Error(result.hits.length + ' tree trunks overlap the carriageway');
