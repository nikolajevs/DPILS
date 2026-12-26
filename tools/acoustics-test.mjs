import assert from 'node:assert/strict';
import { bearing, floorSurface, neighbourhood, roomProfile, transitNear } from '../src/game/acoustics.mjs';
import { SegGrid } from '../src/core/seg-grid.mjs';

const walls = d => Array.from({ length: 8 }, (_, ray) => ({ ray, d }));
const field = roomProfile([], false), awning = roomProfile([], true);
const room = roomProfile(walls(3), true), hall = roomProfile(walls(18), true), street = roomProfile(walls(18), false);
assert.equal(field.outside, 1);
assert.ok(room.outside < awning.outside && awning.outside < field.outside);
assert.ok(room.cutoff < 1500 && awning.cutoff > 8000);
assert.ok(room.short > room.late && room.late < hall.late);
assert.ok(street.late > field.late && street.short < hall.short);
assert.equal(street.inside, 0);

// Identical topography on both sides, only the water outline is on the east.
const roads = new SegGrid(40), bank = x => x > 3, open = () => false;
roads.add(-3, -60, -3, 60, 1);   // a path through the park
const listen = x => neighbourhood(x, 0, open, bank, roads);
const park = listen(0);
assert.equal(park.road, 0);
assert.equal(listen(-60).water, 0);
assert.equal(listen(10).water, 1);
assert.ok(park.water > 0 && park.wx > 0);
assert.ok(bearing(park.wx, park.wz, 1, 0) > 0.8);
assert.ok(bearing(park.wx, park.wz, -1, 0) < -0.8);
assert.equal(bearing(0, 0, 1, 0), 0);
roads.add(-5, -50, -5, 50, 3.5);
assert.ok(listen(0).road > listen(12).road && listen(12).road > 0);
assert.equal(listen(60).road, 0);
assert.ok(listen(0).rx < 0);

const tram = { x: 25, y: 0, z: 2, k: 0, hl: 6, v: 12, fx: -1, fz: 0 };
const hear = (...boxes) => transitNear(boxes, 0, 1.7, 0, 1, 0);
const [arriving, bus] = hear(tram, { ...tram, x: -18, k: 1 });
assert.ok(arriving.pan > 0 && bus.pan < 0);
assert.ok(arriving.doppler > 1 && bus.doppler < 1);
assert.equal(hear({ ...tram, v: 0 })[0], null);
assert.equal(hear({ ...tram, x: 120 })[0], null);
assert.ok(hear({ ...tram, x: 120, k: 2 })[0].train);
assert.deepEqual(hear(tram, { ...tram, x: 60 })[0], arriving);
assert.equal(hear({ ...tram, x: 3 })[0].pan, 0);

// Rotated house: parquet below the kitchen, bathroom and stair cage override the flat.
const plan = {
  o: { cx: 5, cz: 10, ux: 0, uz: 1 }, floors: 2,
  rooms: [{ q: [-4, -4, 4, 4], f0: 0, use: 'flat', kd: ['bed', 'kitchen'], bath: [2, 1, 4, 4] }],
  cages: [{ q: [-3, -3, -1, -1], f0: 0 }],
};
const floor = (x, y, z) => floorSurface({ plan, floor: 1, fh: 3, ceil: 6.8 }, x, y, z);
assert.equal(floor(5, 2.7, 10), 'wood');
assert.equal(floor(5, 5.7, 10), 'tile');
assert.equal(floor(3, 2.7, 13), 'tile');
assert.equal(floor(7, 2.7, 8), 'tile');
assert.equal(floor(5, 8.7, 10), 'concrete');
assert.equal(floorSurface(null, 0, 0, 0), 'concrete');
console.log('acoustics: room size, water and roads, transit, camera bearing and floor materials OK');
