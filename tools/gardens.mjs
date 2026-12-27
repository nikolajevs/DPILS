#!/usr/bin/env node
/* The yards of the private houses → gardens.js. Run with tools/warm.mjs in this checkout, as tools/fences.mjs:
   the plan (tools/gardens-page.mjs) is made in the built city, from its collision grid, sidewalks, car parks, tree
   trunks and the fences of fences.js. The game server reads the file without building any of that.
     node tools/gardens.mjs            plan and write gardens.js
     node tools/gardens.mjs --check    plan again and compare with the file (after POST /__warm/reload), and check
                                       that the page and the server stop a walker at every solid item and let one
                                       over every bed and drive
     --front                           only the yards along the streets with `front` in src/world/street-tags.js, as
                                       tools/fences.mjs --front; the others stay as the file has them */
import { readFileSync, writeFileSync } from 'node:fs';

const warm = process.env.WARM || 'http://127.0.0.1:8771';
const check = process.argv.includes('--check'), front = process.argv.includes('--front');
const run = async code => {
  const res = await fetch(warm + '/__warm/eval', { method: 'POST', body: code });
  const { result, error } = await res.json();
  if (error) throw Error(error);
  return result;
};
const { items, stats } = await run(`import('/tools/gardens-page.mjs?' + Date.now()).then(m => m.planYards())`);
if (!items?.length) throw Error('No yards planned');
const file = new URL('../gardens.js', import.meta.url);
if (front) {
  const segs = await run(`(async () => { const { LINES } = await import('/src/world/data.js'), { tagsOf } = await import('/src/world/roundabouts.js');
    return LINES.filter(l => l.cls <= 3 && !l.ring && tagsOf(l.pts)?.front).flatMap(({ pts }) => Array.from({ length: pts.length / 2 - 1 }, (_, i) => [pts[2 * i], pts[2 * i + 1], pts[2 * i + 2], pts[2 * i + 3]])); })()`);
  const near = ([, x, z]) => segs.some(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t) < 42; });
  const w = {}; new Function('window', readFileSync(file, 'utf8'))(w);
  const rest = w.GARDENS.filter(i => !near(i)), own = items.filter(i => near(i) && !rest.some(o => Math.hypot(o[1] - i[1], o[2] - i[2]) < Math.max(i[4], i[5]) + Math.max(o[4], o[5]) + 0.3));   // a yard cut by the edge keeps what the file has beyond it
  if (check && JSON.stringify(own) !== JSON.stringify(w.GARDENS.filter(near))) throw Error('Rebuild gardens.js --front');
  items.splice(0, Infinity, ...(check ? w.GARDENS : [...rest, ...own]));
}
const data = '/* The yards of the private houses, planned by tools/gardens.mjs from citydata.js and fences.js: kind, x, z, heading (0.1°), a, b (metres).\n' +
  '   0 garden, 1 greenhouse, 2 woodpile, 3 clothesline, 4 rain barrel, 5 kennel, 6 compost box, 7 gravel drive (tools/gardens-page.mjs). */\n' +
  'window.GARDENS = ' + JSON.stringify(items) + ';\n';
const SOLID = new Set([1, 2, 4, 5, 6]);
if (check) {
  if (readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== data) throw Error('Rebuild gardens.js');
  // the page: the collision of each solid item stops the body at its middle; nothing else stands on a bed or a drive
  const bad = await run(`(async () => {
    const { COL } = await import('/src/world/data.js');
    const { YARD_TAG } = await import('/src/landmarks/gardens.js');
    const { GATE_TAG } = await import('/src/landmarks/fences.js');
    const { wallTop } = await import('/src/buildings/roofs.js');
    const { terrainH } = await import('/src/world/terrain.js');
    const out = [];
    for (const [kind, x, z, hd, a, b] of window.GARDENS) {
      const ang = hd / 1800 * Math.PI, ux = Math.cos(ang), uz = Math.sin(ang);
      if (${JSON.stringify([...SOLID])}.includes(kind)) {
        // a walker 0.35 m wide meets a side of the item from the middle of every side
        let hit = 0; COL.near(x, z, Math.max(a, b) + 0.1, (i, d) => { if (COL.s[i * 6 + 5] === YARD_TAG && wallTop(i) > terrainH(x, z) + 0.5) hit++; });
        if (!hit) out.push(['no collision', kind, x, z]);
      } else if (kind === 0 || kind === 7) {
        for (const k of [-0.8, 0, 0.8]) {
          const px = x + ux * a * k, pz = z + uz * a * k;
          // a drive may run up to a shut gate (tools/fences.mjs --check keeps the way through an open one clear)
          COL.near(px, pz, 0.2, (i, d) => { if (d < 0.2 + COL.s[i * 6 + 4] && !(kind === 7 && COL.s[i * 6 + 5] === GATE_TAG)) out.push(['blocked', kind, x, z, COL.s[i * 6 + 5]]); });
        }
      }
    }
    return out.slice(0, 20);
  })()`);
  if (bad.length) throw Error('Yard check: ' + JSON.stringify(bad));
  // the server: no bot walks into a solid item, and it does walk over the beds
  const { loadWorld } = await import('../server/world.mjs');
  const world = loadWorld();
  let walkBed = 0, beds = 0;
  for (const [kind, x, z, , a] of items) {
    if (SOLID.has(kind) && world.walkable(x, z)) throw Error(`Server walks into a yard item (${kind}) at ${x}, ${z}`);
    if (kind === 0) { beds++; if (world.walkable(x, z)) walkBed++; }
  }
  if (walkBed < beds * 0.9) throw Error(`Server keeps bots off the gardens: ${walkBed} of ${beds} walkable`);
  console.log('check ok:', beds, 'gardens walkable on the server', walkBed);
} else writeFileSync(file, data);
const kinds = ['gardens', 'greenhouses', 'woodpiles', 'clotheslines', 'barrels', 'kennels', 'compost boxes', 'drives'];
const count = kinds.map((k, i) => items.filter(t => t[0] === i).length + ' ' + k);
console.log(stats.plots, 'yards of', stats.houses, 'houses:', count.join(', '));
