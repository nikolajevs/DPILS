// The same contacts as the page, against a level test street. No city or WebGL.
import assert from 'node:assert/strict';
import { boots, footSplash, soleAt, stepSide } from '../src/game/foot-splash.mjs';

function street(pool = () => 1) {
  const h = { pool, paved: () => 1, ground: () => 0, events: {} };
  for (const kind of ['stir', 'ripple', 'spray', 'blot', 'print']) {
    h.events[kind] = [];
    h[kind] = (...args) => h.events[kind].push(args);
  }
  return h;
}
const sole = side => ({ x: side * 0.12, y: 0, z: 0, dx: 0, dz: -1 });
const step = { sole, side: -1, vx: 0, vz: -6, low: false, fall: 0 };
const press = (h, props, b = boots(), now = 1000) => footSplash(h, b, { ...step, ...props }, now);

// Neither the distance clock nor an idle animation can repeat a stationary step.
{
  const b = boots();
  assert.equal(stepSide(b, 0, false, false, 1), 0);
  assert.equal(stepSide(b, 2.2, false, false, 0), 0);
  assert.equal(stepSide(b, 0.1, false, false, -1), -1);
  assert.equal(stepSide(b, 0.1, false, false, 0), 0);
  const first = boots();
  assert.equal(stepSide(first, 2.2, false, false), -1);
  assert.equal(stepSide(first, 2.2, true, false), 0);
  assert.equal(stepSide(first, 0.9, true, false), 1);
  const p = { x: 1, y: 3.1, z: 5, eye: 1.1, yaw: Math.PI / 2 };
  const l = soleAt(p, -1, -3, 0, 0), r = soleAt(p, 1, -3, 0, 0);
  assert.ok(l.x < p.x && r.z < p.z && l.z > p.z && l.y === 2);
  assert.deepEqual(soleAt(p, 1, 0, 0, 0, { sole }), { ...sole(1), y: 2 });
}
// The distance beat and the visible plant need not coincide. In the water
// there is only one sound per plant, even when their rates drift apart.
{
  const h = street(), b = boots();
  function advance(moved, plant) {
    const side = stepSide(b, moved, false, false, plant);
    if (side) press(h, { side }, b);
    return b.beat;
  }
  assert.equal(advance(1.7, -1), true);
  assert.equal(advance(2.2, 0), false);
  assert.equal(advance(0.1, 1), true);
  h.pool = () => 0;
  assert.equal(advance(1.65, -1), true);
  assert.equal(advance(0.46, 0), false);
  assert.equal(advance(1.65, 0), true);
  h.pool = () => 1;
  assert.equal(advance(0.1, 1), false);
  assert.equal(h.events.ripple.length, 3);
}
{
  const dry = street(() => 0), air = street(), crouch = street(), walk = street(), run = street(), land = street();
  assert.equal(press(dry), 0);
  assert.equal(press(air, { sole: side => ({ ...sole(side), y: 0.5 }) }), 0);
  for (const h of [dry, air]) assert.equal(Object.values(h.events).flat().length, 0);
  const a = press(crouch, { low: true }), b = press(walk), c = press(run, { vz: -11 }), d = press(land, { fall: 1 });
  assert.ok(a > 0 && a < b && b < c && c < d);
  assert.equal(crouch.events.spray.length, 0);
  assert.ok(run.events.spray.length > walk.events.spray.length);
  assert.deepEqual(land.events.ripple.map(r => r[0]), [-0.12, 0.12]);
  assert.equal(land.events.stir.filter(r => !r[7]).length, 2);
  assert.ok(run.events.stir.some(r => r[7] > 0.1), 'returning drops ring the water later');
  for (const [o] of run.events.spray) assert.ok(o.grav < 0 && o.vy > 0 && o.vy < 3 && o.drop && o.floor === 0);
  const calm = street(); calm.calm = true;
  assert.equal(press(calm), b);
  assert.equal(calm.events.ripple.length, 1);
  assert.equal(calm.events.spray.length, 0);
  const edge = street((x, z) => +(z < -0.07));
  assert.ok(press(edge) < b && edge.events.ripple[0][1] < -0.07, 'only the toe touches the water');
}
{
  const b = boots(), h = street(x => +(x < 0));
  press(h, { fall: 1 }, b);
  assert.equal(h.events.ripple.length, 1);
  h.pool = () => 0;
  press(h, { side: 1 }, b);
  assert.equal(h.events.print.length, 0, 'right sole stayed dry');
  for (let i = 0; i < 6; i++) press(h, {}, b, 1300 + i * 500);
  const marks = h.events.print;
  assert.ok(marks.length >= 2 && marks.length < 6);
  assert.ok(marks.every((m, i) => m[5] === -1 && (!i || m[6] < marks[i - 1][6])));
  for (const ground of ['grass', 'kerb', 'wait']) {
    const h = street(), b = boots(); press(h, {}, b);
    h.pool = () => 0;
    if (ground === 'grass') h.paved = () => 0;
    if (ground === 'kerb') h.ground = (x, z) => z < 0 ? 0.13 : 0;
    press(h, {}, b, ground === 'wait' ? 31000 : 1500);
    assert.equal(h.events.print.length, 0, ground);
  }
}
console.log('Boot contacts, rim, drop flight, reduced motion and drying sole prints passed');
