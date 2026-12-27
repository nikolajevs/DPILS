#!/usr/bin/env node
/* The walls the page stops a body at and the game server does not know of: the porches of the series of houses, the shelters
   of the stops, the landmarks (the culture palace, the station, the stadium, the Griva fortress), the rails of the junction
   and of the overpasses. Their models put them up on the page alone (COL), and the bots of the server walked through them.
   This tool reads them off the loaded page, leaves out what the server has anyway and writes the rest to
   server/page-walls.json; server/world.mjs lays them in the way of the bots (not of the bullets).

   Run after a landmark, a stop or a porch was put up or moved:
     WARM_PORT=8772 node tools/warm.mjs &      the whole city, without AREA; on a machine without a video card 4–5 minutes
     WARM_PORT=8772 node tools/page-walls.mjs

   The file: { source: [x0, z0, x1, z1, half width, …] } in centimetres; a point has both ends in one place. source is the
   module that put the wall up on the page, only to tell what it is. */
import fs from 'node:fs';
import path from 'node:path';
import { loadWorld } from '../server/world.mjs';

const PORT = +(process.env.WARM_PORT || 8771), OUT = path.resolve(import.meta.dirname, '../server/page-walls.json');
const LOW = 0.6, HIGH = 1.6;   // a wall lower than the one is stepped over, one that begins above the other is walked under
const ask = async js => { const r = await (await fetch(`http://127.0.0.1:${PORT}/__warm/eval`, { method: 'POST', body: js })).json(); if (r.error) throw new Error(r.error); return r.result; };

// every segment of the page's walls whose height is that of a body: its ends, its half width
const got = await ask(`(async () => {
  const { COL } = await import('/src/world/data.js'), { wallTop, wallBottom } = await import('/src/buildings/roofs.js'), { terrainH } = await import('/src/world/terrain.js');
  const S = COL.s, out = []; let all = 0;
  for (let o = 0; o < S.length; o += 6) {
    const id = o / 6, g = terrainH((S[o] + S[o + 2]) / 2, (S[o + 1] + S[o + 3]) / 2); all++;
    if (wallTop(id) - g < ${LOW} || wallBottom(id) - g > ${HIGH}) continue;
    out.push(S[o], S[o + 1], S[o + 2], S[o + 3], S[o + 4], S[o + 5]);
  }
  return { all, out: out.map(v => Math.round(v * 100)) };
})()`);
const tags = await ask(`(async () => { const T = await import('/src/world/climb-tags.mjs'); return Object.fromEntries(Object.entries(T).filter(([, v]) => typeof v === 'number')); })()`);
if (got.all < 4e5) throw new Error(`only ${got.all} walls on the page: it stands with a part of the city (AREA)`);

const W = loadWorld({ pageWalls: false }), keep = []; let metres = 0, points = 0;
for (let o = 0; o < got.out.length; o += 6) {
  const [x0, z0, x1, z1, half] = got.out.slice(o, o + 5).map(v => v / 100), L = Math.hypot(x1 - x0, z1 - z0), point = L < 0.3, n = Math.max(1, Math.ceil(L / 0.5));
  const nx = point ? 0.6 : -(z1 - z0) / L * 0.6, nz = point ? 0 : (x1 - x0) / L * 0.6; let open = 0;   // half a step to each side
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    if (W.walkable(x, z) && !W.waterAt(x, z) && W.walkable(x - nx, z - nz) && W.walkable(x + nx, z + nz) && W.clearLine(x - nx, z - nz, x + nx, z + nz)) open++;
  }
  if (!open) continue; keep.push(...got.out.slice(o, o + 5)); if (point) points++; else metres += L;
}
fs.writeFileSync(OUT, JSON.stringify(keep) + '\n');
console.log(`${got.all} walls on the page, ${keep.length / 5} the server does not know: ${metres.toFixed(0)} m and ${points} posts → ${path.relative(process.cwd(), OUT)}, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`, tags);
process.exit(0);
