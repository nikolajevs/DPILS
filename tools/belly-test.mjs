/* The scrape of a car's floor (src/game/car-belly.mjs), no browser needed: node tools/belly-test.mjs (npm test runs it).
   1. The touch: none on a street for any car; the low BMWs scrape an ordinary kerb of 15 cm with the bumper and the sill,
      the "семёрка" and the UAZ do not; off a high ledge the "семёрка" comes down on its floor.
   2. The sound, with an audio context that only takes notes: the metal on stone, the gravel on earth, one thud at the start,
      silence and nothing left playing afterwards; another's car quieter with distance and not heard past 70 m. */
import { CAR_KINDS, CAR_SPEC, driveStep } from '../server/vehicles.mjs';
import { BELLY, bellyFx, bellyInit, bellyTouch, endBelly } from '../src/game/car-belly.mjs';

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== '' ? ' — ' + extra : '')); } };

// the grid the contact shade lays under a car (src/game/car-contact.js): the heights, and the steps between its points
function gridOf(c, ground, step = 0.04) {
  const s = CAR_SPEC[c.kind], m = 0.42, x0 = s.x0 - m, z0 = -s.hw - m, L = s.x1 - s.x0 + 2 * m, W = 2 * (s.hw + m), nx = Math.ceil(L / 0.35), nz = Math.ceil(W / 0.35);
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), at = (x, z) => ground(c.x + fx * x - fz * z, c.z + fz * x + fx * z), gx = i => x0 + i * L / nx, gz = j => z0 + j * W / nz;
  const g = { nx, nz, x0, z0, L, W, lip: 0.02, h: [], across: [], along: [] };
  const edge = (ax, az, bx, bz) => {
    const a = at(ax, az), b = at(bx, bz); if (Math.abs(a - b) < step) return null; let t0 = 0, t1 = 1, h0 = a, h1 = b;
    for (let k = 0; k < 6; k++) { const t = (t0 + t1) / 2, h = at(ax + (bx - ax) * t, az + (bz - az) * t); if (Math.abs(h - h0) > Math.abs(h1 - h)) { t1 = t; h1 = h; } else { t0 = t; h0 = h; } }
    return Math.abs(h1 - h0) < 0.7 * Math.abs(b - a) ? null : [(t0 + t1) / 2, a, b, true];
  };
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    g.h.push(at(gx(i), gz(j)));
    if (i < nx) g.across[j * nx + i] = edge(gx(i), gz(j), gx(i + 1), gz(j));
    if (j < nz) g.along[j * (nx + 1) + i] = edge(gx(i), gz(j), gx(i), gz(j + 1));
  }
  return g;
}
// a drive to −z at v m/s: the touches of its frames
function drive(kind, ground, v, secs, env = {}) {
  const c = { kind, x: 0, y: ground(0, 0), z: 0, yaw: 0, v, pitch: 0, roll: 0 }, out = [];
  for (let i = 0; i < secs * 60; i++) { driveStep(c, { thr: c.v < v ? 0.5 : 0 }, 1 / 60, { ground, ...env }); const T = bellyTouch(c, gridOf(c, ground)); if (T) out.push(T); }
  out.end = c; return out;
}

console.log('the touch:');
{
  ok(CAR_KINDS.every(k => BELLY[k]?.length === 4), 'every car of the garage has its floor measured');
  const loud = CAR_KINDS.filter(k => drive(k, () => 0, 14, 6, { bumps: true, road: () => 1 }).length);
  ok(!loud.length, 'no car touches the asphalt of a street at 50 km/h', loud.join());
  // a pavement 2.5 m wide, 15 cm over the road on both its sides, met square
  const kerb = (x, z) => (z < -6 && z > -8.5 ? 0.15 : 0), T = Object.fromEntries(CAR_KINDS.map(k => [k, drive(k, kerb, 2.5, 6)]));
  ok(T.car_m3.some(t => t.x > 1.5) && T.car_m3.some(t => Math.abs(t.x) < 1.2), 'the M3 scrapes an ordinary kerb with its bumper, then with its floor', T.car_m3.length + ' frames');
  ok(T.car_m3.every(t => t.deep < 0.12) && T.car_m3.filter(t => t.step).length > T.car_m3.length * 0.7, 'by a few centimetres, mostly on the edge', Math.max(...T.car_m3.map(t => t.deep)));
  ok(!T.car_vaz2107.length && !T.car_uaz469.length && !T.car_outlander.length, 'the "семёрка", the UAZ and the quad clear it');
  const ledge = drive('car_vaz2107', (x, z) => (z < -6 ? -0.4 : 0), 2, 5);
  ok(ledge.some(t => t.step && Math.abs(t.x) < 1.2), 'off a ledge of 40 cm the "семёрка" comes down on its floor', ledge.length + ' frames, at z ' + ledge.end.z.toFixed(1));
  const side = { kind: 'car_m3', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  ok(!bellyTouch(side, gridOf(side, x => (x > 0.95 ? 0.15 : 0))), 'a kerb beside the car is not a touch');
  ok(!bellyTouch(side, gridOf(side, x => (x > 0.6 ? 2 : 0))), 'nor is a wall');
}

console.log('the sound:');
{
  let now = 0; const loops = [], thuds = [];
  const node = () => ({ connect() {}, disconnect() { this.off = true; }, frequency: param(), Q: param(), pan: param() }), param = () => ({ value: 0, setTargetAtTime(v) { this.value = v; } });
  const ctx = { get currentTime() { return now; }, createBiquadFilter: node, createStereoPanner: node };
  let mine = true, dist = 0, stone = 1;
  bellyInit({ audio: () => ({ ctx, out: null }), own: () => mine, seal: () => 0, spot: () => ({ d: dist, pan: 0.3 }), thud: v => thuds.push(v),
    loop: (_, name) => { const l = { name, s: { playbackRate: param(), stop() { l.stopped = true; } }, g: { gain: param() } }; loops.push(l); return l; } });
  const car = v => ({ kind: 'car_m3', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, v, vl: 0, r: 0, g: { visible: true } });
  const bump = z => (Math.abs(z) < 0.6 ? 0.18 : 0), run = (c, h, secs) => { for (let i = 0; i < secs * 60; i++) { now += 1 / 60; bellyFx(c, gridOf(c, (x, z) => h(z)), () => stone); } };
  let c = car(4); run(c, bump, 0.5); const at4 = loops[0]?.g.gain.value, high = loops[0]?.s.playbackRate.value;
  ok(loops.length === 1 && loops[0].name === 'car-scrape' && at4 > 0.2, 'the metal over a kerb: one loop of the scrape', JSON.stringify(loops.map(l => [l.name, l.g.gain.value])));
  ok(thuds.length === 1, 'one thud as it comes down', thuds.length);
  c.v = 1; run(c, bump, 0.1); ok(loops[0].g.gain.value < at4 * 0.7 && loops[0].s.playbackRate.value < high, 'slower: quieter and lower');
  c.v = 8; run(c, bump, 0.1); ok(Math.abs(loops[0].g.gain.value - at4) < 0.01 && loops[0].s.playbackRate.value > high, 'faster than at 14 km/h: higher, but no louder', loops[0].g.gain.value);
  c.v = 0; run(c, bump, 0.1); ok(loops[0].g.gain.value === 0, 'a car hung on it and standing is silent');
  c.v = 4; run(c, bump, 0.1); run(c, () => 0, 0.2); ok(loops[0].g.gain.value === 0 && !loops[0].stopped, 'off the kerb: silent at once');
  run(c, () => 0, 1); ok(loops[0].stopped && !c.belly, 'and a moment later nothing is left playing');
  loops.length = 0; stone = 0; run(c, z => 0.2 - 0.02 * Math.abs(z), 0.2); ok(loops.length === 1 && loops[0].name === 'car-gravel', 'on the crest of a rampart it is the earth that rustles', loops.map(l => l.name).join());
  endBelly(c); ok(loops[0].stopped, 'a car taken away falls silent');
  mine = false; stone = 1; const far = [5, 30, 80].map(d => { loops.length = 0; dist = d; c = car(4); run(c, bump, 0.1); return loops[0]?.g.gain.value ?? 0; });
  ok(far[0] > far[1] && far[1] > 0 && far[2] === 0, 'another\'s car: quieter with distance, silent past 70 m', far.map(v => v.toFixed(2)).join());
  c = car(4); c.roll = 2; loops.length = 0; run(c, bump, 0.1); ok(!loops.length, 'a car on its roof has a scrape of its own (car-roll.js)');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
