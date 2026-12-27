import assert from 'node:assert/strict';
import { soundOcclusion } from '../src/game/occlusion.mjs';
import { whAt, whOpen } from '../src/buildings/warehouses.mjs';

const flat = () => 0, sky = () => Infinity, empty = () => null;
const hear = (a, b, wall = empty, ground = flat, ceiling = sky) =>
  soundOcclusion(...a, ...b, wall, ground, ceiling);
const ear = [0, 1.65, 0], other = [8, 1.65, 0];
assert.equal(hear(ear, ear), 0);
assert.equal(hear(ear, other), 0);
assert.equal(hear(ear, other, x => x >= 8 && { top: 3 }), 0);   // strike on the near face
assert.equal(hear(ear, other, () => ({ y: 1.5 })), 0);   // above a roof
assert.equal(hear(ear, other, empty, x => x >= 1 && x < 6 ? 4 : 0), 1);   // over a hill

// Use the city's actual door and wall lookup. At the jamb one route still passes
// through the opening. Over the lintel only the wall is heard.
const hall = { wh: whOpen({
  inner: [4.4, -4, 12, -4, 12, 4, 4.4, 4],
  doors: [{ x: 4, z: 0, tx: 0, tz: 1, nx: -1, nz: 0, w: 1.4, ht: 2.3 }], props: [],
}, 0, 5) };
const wall = (x, z, y) => x >= 4 ? whAt(hall, x, z, y) : null;
const across = (z, y = 1.65) => hear([0, y, z], [8, y, z], wall);
const jamb = across(0.9), solid = across(2.5);
assert.equal(across(0), 0);
assert.ok(jamb > 0 && jamb < solid && solid < 1);
assert.equal(across(-0.9), jamb);
assert.equal(across(0, 3.2), solid);
assert.equal(across(0, 5.2), 0);
assert.ok(hear(ear, other, x => x >= 3 && x <= 6 && { top: 4 }) > solid);
assert.ok(hear(ear, [2, 1.65, 0], x => x > 0.96 && x < 1.08 && { prop: true, y: 3 }) > 0);

// A floor, a vertical stair opening, and a sloping path through the opening after
// starting under the slab. Only material at the actual crossing should count.
const floor = { slab: true, y: 3 };
const slab = (x, z, y) => x < 1 && y >= 2.78 && y < floor.y ? floor : null;
const ceiling = x => x < 1 ? 2.78 : Infinity;
const upstairs = [0, 4.65, 0];
const above = hear(ear, upstairs, slab, flat, ceiling);
assert.ok(above > solid);
assert.equal(hear(upstairs, ear, slab, flat, ceiling), above);
assert.equal(hear([2, 1.65, 0], [2, 4.65, 0], slab, flat, ceiling), 0);
assert.equal(hear(ear, [6, 4.65, 0], slab, flat, ceiling), 0);
const thin = (x, z, y) => y >= 2.78 && y < 2.82 ? floor : null;
assert.ok(hear(ear, upstairs, thin, flat, ceiling) > solid);   // falls between two samples

// Bounded work even for a long ray grazing a narrow chimney. A clear ray never
// launches the two side traces.
let probes = 0;
const far = [400, 1.65, 0], counted = () => { probes++; return 0; };
assert.equal(hear(ear, far, empty, counted), 0);
assert.ok(probes <= 96);
probes = 0;
const shadow = hear(ear, far, (x, z) => x > 1 && x < 1.3 && Math.abs(z) < 0.2 && { top: 4 }, counted);
assert.ok(shadow > 0 && shadow < solid);
assert.ok(probes <= 3 * 96);
console.log('occlusion: openings, corners, floors, terrain and ray budget OK');
