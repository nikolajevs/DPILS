#!/usr/bin/env node
// Search, sectors and bearings on the city map. Same stops as in the driving simulation.
import assert from 'node:assert/strict';
import { bearing, distance, findPlaces, fitPoint, onScreen, searchIndex, sector, streetsOf, stride } from '../src/ui/map-nav.mjs';
import { PLACES } from '../src/ui/places.mjs';
import { fuelStops } from '../server/petrol.mjs';
import { serviceStops } from '../server/repair.mjs';

const here = { x: -1487, z: 1263 };
const cell = (x, z) => sector(x, z, 3500, 3500);
assert.equal(cell(here.x, here.z), 'C5');
assert.equal(cell(-3500, -3500), 'A1');
assert.equal(cell(3500, 3500), 'G7');
assert.equal(cell(-2500, -2500), 'B2');
assert.equal(cell(0, 0), 'D4');
assert.equal(cell(3501, 0), '');
assert.equal(bearing(0, -1), 'С 000°');
assert.equal(bearing(100, 0), 'В 090°');
assert.equal(bearing(1, 1), 'ЮВ 135°');
assert.equal(bearing(-1, 0), 'З 270°');
assert.equal(bearing(0, 1), 'Ю 180°');
assert.equal(distance(1234), '1,2 км');
assert.equal(distance(17.5), '18 м');

// On the inner rim, preserving the slope. The large map has the player away from the centre.
const edge = fitPoint(150, 100, 100, 100, 10);
assert.equal(edge.edge, true);
assert.equal(edge.x, 90); assert.equal(edge.y, 70);
const offset = fitPoint(-60, 120, 100, 100, 10, 40, 20);
assert.equal(offset.x, 10); assert.equal(offset.y, 50);
const inside = fitPoint(40, 42, 100, 100, 10);
assert.equal(inside.edge, false); assert.equal(inside.x, 40); assert.equal(inside.y, 42);

// The arrow of the fight: the picture of the mark ahead, the side to turn to past the shoulder, under the crosshair for
// what is straight behind, and no jump anywhere on the way round.
assert.deepEqual(onScreen(10, 5, -100, 800), { x: 80, y: -40, ahead: true });
const behind = onScreen(0, 2, 100, 800);
assert.equal(behind.ahead, false); assert.ok(Math.abs(behind.x) < 1e-6); assert.ok(behind.y > 1e4);
assert.ok(onScreen(50, 2, 20, 800).x > 1e4); assert.ok(onScreen(-50, 2, 20, 800).x < -1e4);
let before = null;
for (let a = 0; a <= 360; a += 0.25) {
  const t = a * Math.PI / 180, p = onScreen(300 * Math.sin(t), 6, -300 * Math.cos(t), 800);
  const way = Math.atan2(p.y, p.x);
  if (before !== null && Math.hypot(p.x, p.y) > 400) assert.ok(Math.abs(Math.atan2(Math.sin(way - before), Math.cos(way - before))) < 0.05, `the arrow jumps at ${a}°`);
  before = way;
}
assert.equal(stride(17.4), '17 м'); assert.equal(stride(243), '245 м'); assert.equal(stride(994), '995 м'); assert.equal(stride(998), '998 м'); assert.equal(stride(1234), '1,2 км');

const streets = streetsOf([
  { cls: 5, name: 0, pts: [0, 0, 2, 0] },
  { cls: 3, name: 0, pts: [0, 0, 0, 0, 10, 0, 10, 30] },
  { cls: 4, name: -1, pts: [1, 2, 3, 4] },
  { cls: 8, name: 1, pts: [4, 5, 6, 7] },
], ['Rīgas iela', 'Rail'], 3500, 3500);
assert.equal(streets.length, 1);
assert.deepEqual([streets[0].x, streets[0].z], [10, 10]);

const index = searchIndex([
  ...PLACES.map(([name, detail, x, z]) => ({ name, detail, x, z, kind: 'place' })),
  ...fuelStops().map(s => ({ ...s, kind: 'fuel' })),
  ...serviceStops().map(s => ({ ...s, kind: 'service' })),
  ...streets,
]);
const find = (q, kind = 'place') => findPlaces(index, q, kind, here);
assert.equal(find('  rIGAS   iela ')[0].it.name, 'Rīgas iela');
assert.equal(find('ПЕТРА')[0].it.name, 'Костёл Святого Петра');
assert.equal(find('костел святого')[0].it.name, 'Костёл Святого Петра');
assert.equal(find('vienibas laukums')[0].d, 0);
assert.equal(find('автовокзал', 'fuel')[0].it.name, 'Автовокзал');
assert.equal(find('несуществующее').length, 0);
for (const [kind, size] of [['place', PLACES.length], ['fuel', fuelStops().length], ['service', serviceStops().length]]) {
  const hits = find('', kind);
  assert.equal(hits.length, size);
  for (const [i, hit] of hits.entries()) {
    assert.ok(cell(hit.it.x, hit.it.z)); assert.equal(hit.it.kind, kind);
    if (i) assert.ok(hit.d >= hits[i - 1].d);
  }
}
console.log('map: sectors, distance, direction, edge arrows, street geometry and search OK');
