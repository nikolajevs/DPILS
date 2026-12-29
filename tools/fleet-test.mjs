/* The public transport: the runs of the days of the timetable are dealt out to the vehicles without one of them being in
   two places (src/transit/blocks.mjs), the boards have a row for every route and its last stop, and the models of
   models/transit are what the page expects of them (src/transit/fleet.js, made by tools/transit/build.mjs). */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { assign } from '../src/transit/blocks.mjs';
import { FLEET, KINDS, LIVERY, NUMBERS } from '../src/transit/fleet.mjs';

const ROOT = path.resolve(import.meta.dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f)), bad = [];
const ok = (c, t) => { if (!c) bad.push(t); };
const page = { window: {} }; for (const f of ['transit.js', 'intercity.js', 'trains.js']) vm.runInNewContext(read(f).toString(), page);
const { TRANSIT, INTERCITY, TRAINS } = page.window, src = read('src/transit/fleet-material.js').toString(), ROWS = +/ROWS = (\d+)/.exec(src)[1], LIVERIES = +/LIVERIES = (\d+)/.exec(src)[1];

// a week of runs: nobody is in two places, and nobody changes the end of the line in no time but where all the cars are out
for (const [T, coach] of [[TRANSIT, false], [INTERCITY, true]]) {
  const days = [...new Set(T.services.flat())].sort((a, b) => a - b).slice(0, 7);
  for (const day of days) {
    const pools = {};
    T.trips.forEach(([p, start, svc], id) => {
      if (!T.services[svc].includes(day)) return;
      const P = T.patterns[p], k = coach ? 'coach' : T.routes[P[0]][2] === 0 ? 'tram' : 'bus', a = T.stops[P[3][0]], b = T.stops[P[3].at(-1)];
      (pools[k] ||= []).push({ id, start, end: start + Math.max(P[5].at(-1), P[6].at(-1)), from: [a[1] / 10, a[2] / 10], to: [b[1] / 10, b[2] / 10] });
    });
    for (const k in pools) {
      const m = assign(pools[k], FLEET[k].length, day), last = new Map();
      ok(m.size === pools[k].length, `day ${day}: ${k}: ${m.size} of ${pools[k].length} runs have a vehicle`);
      for (const r of pools[k].sort((a, b) => a.start - b.start)) { const car = m.get(r.id), q = last.get(car); ok(car >= 0 && car < FLEET[k].length, `run ${r.id}: no such ${k}`); ok(!q || q.end <= r.start, `day ${day}: ${k} ${FLEET[k][car]?.no}: runs ${q?.id} and ${r.id} at once`); last.set(car, r); }
      ok(JSON.stringify([...assign(pools[k], FLEET[k].length, day)]) === JSON.stringify([...m]), `${k}: another answer the second time`);
    }
  }
}
// the boards (src/transit/transit.js boardRow): the first row is the dark one
const rows = new Set(['|']);
for (const p of TRANSIT.patterns) rows.add(TRANSIT.routes[p[0]][0] + '|' + (TRANSIT.stops[p[3].at(-1)][0] || TRANSIT.heads[p[2]].split(/ [-–] /).pop()));
for (const p of INTERCITY.patterns) rows.add('|' + INTERCITY.heads[p[2]]);
for (const t of TRAINS.trips) rows.add('|' + t[1]);
ok(rows.size <= ROWS, `${rows.size} different boards, room for ${ROWS}`); ok(NUMBERS.length <= 128, `${NUMBERS.length} numbers, room for 128`); ok(LIVERY.length <= LIVERIES, 'too many liveries');

// the models: the names, the attributes, the size
function glb(f) { const b = read(f); ok(b.readUInt32LE(0) === 0x46546C67, f + ' is not a GLB'); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); }
const box = (g, name) => { const n = g.nodes.find(q => q.name === name); if (!n) return null; const p = g.meshes[n.mesh].primitives[0], a = g.accessors[p.attributes.POSITION], k = n.scale ? n.scale[0] : 1; return { attr: Object.keys(p.attributes), tris: g.accessors[p.indices].count / 3, lo: a.min.map(v => v * k), hi: a.max.map(v => v * k) }; };
const far = glb('models/transit/far.glb'), models = new Map(Object.values(KINDS).flatMap(k => k.secs.map(s => [s[0], [s[1], k.hw]])));
for (const [k, [L, hw]] of models) {
  const g = glb(`models/transit/${k}.glb`);
  for (const [what, q, most] of [['near', box(g, 'near'), 62000], ['glass', box(g, 'glass'), 2500], ['far', box(far, k), 3600]]) {
    if (!q) { bad.push(`${k}: no ${what}`); continue; }
    for (const a of ['NORMAL', 'COLOR_0', '_SURF', '_PART']) ok(q.attr.includes(a), `${k} ${what}: no ${a}`);
    ok(q.tris <= most, `${k} ${what}: ${q.tris} triangles, at most ${most}`);
    if (what === 'glass') continue;
    ok(q.lo[1] > -0.05 && q.lo[1] < 0.2, `${k} ${what}: its wheels end at ${q.lo[1].toFixed(2)}`);
    ok(q.hi[2] - q.lo[2] > L * 0.93 && q.hi[2] - q.lo[2] < L + 1.7, `${k} ${what}: ${(q.hi[2] - q.lo[2]).toFixed(1)} m long, not ${L}`);
    ok(q.hi[0] > hw * 0.9 && q.hi[0] < hw + 0.5, `${k} ${what}: half ${q.hi[0].toFixed(2)} m wide, not ${hw}`);
  }
}
if (bad.length) { console.error([...new Set(bad)].slice(0, 30).join('\n')); process.exit(1); }
console.log(`fleet: ${models.size} models, ${rows.size} boards of ${ROWS}, the runs of a week dealt out to ${FLEET.tram.length} trams, ${FLEET.bus.length} buses and ${FLEET.coach.length} coaches`);
