#!/usr/bin/env node
/* server/loot-places.json: the places for loot in the landmarks and in the houses with a part one cannot come to
   (server/loot-rooms.mjs). Goes through every open building of the city, looks at a clear place every 1.2 m of each storey
   and walks to it (loot-walk.mjs); where the way to one is closed, the house gets a list of places that are open.
   node tools/loot-places.mjs — two or three minutes, JOBS processes (4). Run it after the plans of buildings changed and
   tools/loot-test.mjs named houses. */
import { fork } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../server/loot-places.json', import.meta.url)), JOBS = Math.max(1, +process.env.JOBS || 4);
if (process.send) await part(+process.argv[2]);
else {
  const all = {};
  await Promise.all(Array.from({ length: JOBS }, (_, i) => new Promise((done, no) => {
    const p = fork(fileURLToPath(import.meta.url), [String(i)], { env: { ...process.env, JOBS: String(JOBS) } });
    p.on('message', m => Object.assign(all, m)); p.on('close', c => (c ? no(new Error('exit ' + c)) : done()));
  })));
  const ids = Object.keys(all).sort((a, b) => a - b);
  fs.writeFileSync(FILE, '{\n' + ids.map(id => `"${id}": ${JSON.stringify(all[id])}`).join(',\n') + '\n}\n');
  console.log(`${ids.length} buildings, ${fs.statSync(FILE).size} bytes`);
}

async function part(n) {
  const { loadWorld } = await import('./city-world.mjs'), { walker } = await import('./loot-walk.mjs'), R = loadWorld().lootRooms(), out = {};
  let seed = 11; const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2 ** 32;
  for (const [i, h] of R.list.entries()) {
    if (i % JOBS !== n) continue;
    const bb = h.b.wh.ib; let shut = h.kind === 'landmark'; const storeys = [];
    for (let k = 0; k < h.floors; k++) {
      const way = walker(R, h, k), good = [];
      for (let x = bb[0] + 0.6; x < bb[2]; x += 1.2) for (let z = bb[1] + 0.6; z < bb[3]; z += 1.2) { const s = R.place(h, k, +x.toFixed(2), +z.toFixed(2)); if (!s) continue; if (way(s)) good.push(s); else shut = true; }
      // of the places open as many as a round may need and some more, apart from each other
      const l = []; for (let t = 0; t < 400 && l.length < 2 * R.wanted(h) && good.length; t++) { const s = good[Math.floor(rand() * good.length)]; if (!l.some(q => Math.hypot(q.x - s.x, q.z - s.z) < 2.5)) l.push(s); }
      storeys.push(l.flatMap(s => [s.x, s.z]));
    }
    if (shut) out[h.id] = storeys;
  }
  process.send(out, () => process.disconnect());
}
