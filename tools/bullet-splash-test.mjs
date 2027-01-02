// The same shallow-water response is used for local and remote tracers.
// Use a level test street and keep the trajectories for the landing checks.
import assert from 'node:assert/strict';
import { bulletSplash } from '../src/game/bullet-splash.mjs';

const vertical = [0, -1, 0], glance = [0.96, -0.28, 0];
function hit({ dir = vertical, speed = 820, distance = 6, pellet = false, floor = 1, n = [0, 1, 0], ...street } = {}) {
  const crests = [], waves = [], drops = [], blots = [];
  const H = {
    reach: 62, pool: () => 1, ground: () => floor, paved: () => true,
    shotRipple: (...a) => crests.push(a), stir: (...a) => waves.push(a),
    spray: p => drops.push(p), blot: (...a) => blots.push(a), ...street
  };
  const k = bulletSplash(H, { x: 0, y: 1, z: 0, n }, dir, speed, pellet, distance);
  return { k, crests, waves, drops, blots };
}

for (const opts of [{ pool: () => 0 }, { floor: 2 }, { floor: 0 }, { n: [1, 0, 0] }, { dir: [0, 1, 0] }, { distance: 63 }]) {
  const a = hit(opts);
  assert.equal(a.k + a.drops.length + a.waves.length + a.crests.length + a.blots.length, 0);
}
const full = hit(), skim = hit({ dir: glance }), calm = hit({ calm: true });
assert.ok(full.waves[0][5] > skim.waves[0][5]);
assert.equal(full.waves[0][2], 0);
assert.ok(skim.waves[0][2] > 0 && skim.waves[0][3] === 0, 'a glancing shot carries water forward');
assert.ok(full.k > hit({ speed: 315 }).k && full.k > hit({ pool: () => 0.1 }).k);
assert.equal(full.crests.length, 1);
assert.deepEqual(full.crests[0], [0, 0, full.k]);
assert.ok(calm.crests[0][2] < full.k && calm.waves.length === 1 && calm.drops.length === 0);

for (const a of [full, skim]) {
  assert.ok(a.drops.length > 10 && a.drops.length <= 36);
  assert.ok(a.waves.length > 1 && a.blots.length === 0);
  for (const p of a.drops) {
    assert.ok(p.frame >= 0 && p.frame < 9 && Number.isInteger(p.frame));
    assert.ok(p.drop && p.grav < 0 && p.vy > 0 && p.life > 0 && p.life < 1);
    assert.ok(p.y - p.vy ** 2 / (2 * p.grav) - p.floor < 1.1, 'a shallow crown');
  }
  for (const [x, z, , , , , , t] of a.waves.slice(1)) {
    assert.ok(t > 0 && t < 1);
    assert.ok(a.drops.some(p => p.frame === 4 && p.life >= t &&
      Math.hypot(p.x + p.vx * t - x, p.z + p.vz * t - z,
        p.y + p.vy * t + 0.5 * p.grav * t * t - p.floor) < 1e-8), 'each delayed ring meets a falling drop');
  }
}
const edge = (x, z) => x === 0 && z === 0 ? 1 : 0;
const rim = hit({ pool: edge });
assert.ok(rim.waves.length === 1 && rim.blots.length > 0);
assert.equal(hit({ pool: edge, paved: () => false }).blots.length, 0);
assert.equal(hit({ ground: (x, z) => edge(x, z) ? 1 : 1.15 }).waves.length, 1);
const small = hit({ pellet: true, speed: 400 });
assert.ok(small.k < full.k / 3 && small.drops.length * 8 < 80);
assert.ok(hit({ distance: 25 }).drops.length < full.drops.length);
console.log('Bullet splashes: dry, raised, rim, angle, speed, pellets, ring timing and reduced motion passed');
