/* The poles struck by the cars (src/world/pole-fall.mjs) with the drive of server/vehicles.mjs, no browser and no server:
     node tools/pole-test.mjs [--table]
   Checked: how much of the speed each pole takes, when it bends, stays bent, comes down or breaks off, that the energy
   adds up, that a corner turns the car, that the fall ends on the ground near its foot and never rides away on a roof. */
import { CAR_SPEC, carVel, driveStep, ladenMass } from '../server/vehicles.mjs';
import { Fall, POLE_KINDS, poleInCar, strikePole } from '../src/world/pole-fall.mjs';

let n = 0, bad = 0;
const ok = (what, cond, got) => { n++; if (!cond) { bad++; console.log('FAIL', what, got ?? ''); } };
const H = { steel: 8.2, concrete: 8.2, iron: 6.5, signal: 4, sign: 2.95, plate: 2.35, park: 4.5, flag: 9, stub: 0.95 };

// the car `kind` drives at v m/s, `off` metres beside its middle, onto a pole; T seconds of it
function run(kind, pole, v, off = 0, T = 6, steer = 0) {
  const c = { kind, x: 0, y: 0, z: 0, yaw: 0, v, crew: 1, gear: v > 20 ? 3 : v > 10 ? 2 : 0 }, p = { x: off, z: -(CAR_SPEC[kind].x1 + 1 + v * 0.1) }, f = new Fall(pole, H[pole]), R = { hits: [], c, f, low: 0, turn: 0 };
  const collide = () => {
    const at = !f.down && poleInCar(c, p.x, p.z, 0.15); if (!at) return null;
    const [d, nx, nz, px, pz] = at, hit = strikePole(c, px, pz, nx, nz, f.left);
    if (hit && hit.k > 0.8) { R.hits.push(hit); if (hit.torn) f.tear(-nx, -nz, hit.v); else f.bend(-nx, -nz, hit.e); }
    if (!f.down) { c.x += nx * Math.min(d, 0.3); c.z += nz * Math.min(d, 0.3); }
    return null;
  };
  const env = { ground: (x, z) => f.bump(x - p.x, z - p.z, 0.32), road: () => 1, collide };
  for (let t = 0; t < T; t += 1 / 60) {
    driveStep(c, { thr: 0, str: steer }, 1 / 60, env);
    if (R.hits.length && R.after == null) R.after = Math.hypot(c.v, c.vl);
    if (R.hits.length) R.turn = Math.max(R.turn, Math.abs(c.r));
    const [vx, vz] = carVel(c), was = f.mode; f.step(1 / 60, { x: p.x, z: p.z, cars: [{ c, vx, vz, y: c.y }] });
    if (was !== 'lie' && f.mode === 'lie') R.lies = t - 0.1;
    if (f.mode === 'free') { R.low = Math.min(R.low, f.oy, f.oy + H[pole] * Math.cos(f.th)); }
    if (![c.x, c.z, c.v, f.th, f.ox, f.oy].every(Number.isFinite)) { R.nan = true; break; }
  }
  R.far = Math.hypot(f.ox, f.oz); return R;
}
if (process.argv.includes('--table')) {
  const rows = [];
  for (const k of ['car_vaz2107', 'car_gaz24', 'car_outlander']) for (const p of Object.keys(H)) for (const v of [4, 8, 12, 16, 22, 30]) { const r = run(k, p, v, 0.2); rows.push({ k, p, kmh: Math.round(v * 3.6), after: Math.round(r.after * 3.6), mode: r.f.mode, torn: r.hits.some(h => h.torn), lean: Math.round(r.f.th * 57.3), lies: r.lies?.toFixed(1), far: r.far.toFixed(1) }); }
  console.table(rows); process.exit(0);
}

for (const pole of Object.keys(H)) {
  const m = ladenMass({ kind: 'car_gaz24', crew: 1 }), at = Math.sqrt(2000 * POLE_KINDS[pole].tear / m);   // the speed that breaks it off
  const slow = run('car_gaz24', pole, at * 0.35), mid = run('car_gaz24', pole, at * 0.93), fast = run('car_gaz24', pole, at * 1.5);
  ok(pole + ': a slow knock leaves it standing, bent', slow.f.mode === 'lean' && slow.f.th > 0.01, [slow.f.mode, slow.f.th]);
  ok(pole + ': and stops the car', slow.after < 1.2, slow.after);
  ok(pole + ': a harder one brings it down about its foot', mid.f.mode === 'lie' && mid.far < 0.1 && mid.after < 2, [mid.f.mode, mid.far, mid.after]);
  ok(pole + ': it takes its time', mid.lies > 0.55 + 0.05 * H[pole], mid.lies);
  ok(pole + ': a hard one breaks it off', fast.hits.length === 1 && fast.hits[0].torn);
  const e = 0.5 * m * (at * 1.5) ** 2 / 1000 - POLE_KINDS[pole].tear, v2 = Math.sqrt(2000 * e / m);
  ok(pole + ': the car goes on with the energy left', Math.abs(fast.after - v2) < 0.6, [fast.after, v2]);
  for (const r of [slow, mid, fast]) ok(pole + ': finite', !r.nan);
  for (const v of [at * 1.05, at * 1.3, 20, 30]) for (const off of [0, 0.3, -0.7]) {
    const r = run('car_gaz24', pole, Math.max(v, at * 1.05), off); if (!r.hits.some(h => h.torn)) continue;
    ok(`${pole} at ${v.toFixed(0)} m/s, ${off} m aside: lies in the end`, r.f.mode === 'lie' && Math.abs(Math.cos(r.f.th)) < 0.1, [r.f.mode, r.f.th]);
    ok(`${pole} at ${v.toFixed(0)} m/s, ${off} m aside: not carried away`, r.far < (H[pole] > 3 ? 35 : 40), r.far);
    ok(`${pole} at ${v.toFixed(0)} m/s, ${off} m aside: not under the ground`, r.low > -0.35, r.low);
  }
}
// two weak knocks do the work of one: the foot remembers
{
  const f = new Fall('steel', 8.2); f.bend(0, -1, 25); ok('bent once, it stands', f.mode === 'lean'); f.bend(0, -1, 25); ok('bent twice, it falls', f.mode === 'hinge'); ok('what is left of its foot', Math.abs(f.left - 50) < 1e-9);
  const g = new Fall('steel', 8.2); g.bend(0, -1, 25); g.bend(0, 1, 25); ok('bent back, it stands', g.mode === 'lean' && g.th0 < 0.02, g.th0);
}
// a corner turns the car and gives less of its mass to the knock
{
  const mid = run('car_vaz2107', 'steel', 10, 0, 1), corner = run('car_vaz2107', 'steel', 10, 0.7, 1);
  ok('a corner turns the car', corner.turn > 1 && mid.turn < 0.05, [mid.turn, corner.turn]);
  ok('a corner bends the pole less', corner.hits[0].e < 0.8 * mid.hits[0].e, [mid.hits[0].e, corner.hits[0].e]);
}
// the heavier car keeps more of its speed; the quad is stopped by a lamp
ok('the BMW goes on faster than the VAZ', run('car_e60', 'steel', 16).after > run('car_vaz2107', 'steel', 16).after + 1);
ok('a lamp stops the quad', run('car_outlander', 'steel', 18).after < 3);
// a pole of the tram wires: nothing breaks it
{ const c = { kind: 'car_gaz24', x: 0, z: 0, yaw: 0, v: 30, vl: 0, r: 0 }, h = strikePole(c, 0, -2.2, 0, 1, Infinity); ok('a tram pole stands', !h.torn && c.v < 0, c.v); }
// the wheels over a lying pole
{ const r = run('car_gaz24', 'steel', 11, 0, 5), f = r.f, x = f.ox + f.fx * 3, z = f.oz + f.fz * 3; ok('a lying pole lifts the wheel', f.bump(x, z, 0.32) > 0.1 && f.bump(x, z, 0.32) < 0.2, f.bump(x, z, 0.32)); ok('and only on it', f.bump(x + f.fz * 0.6, z - f.fx * 0.6, 0.32) === 0); }
console.log(`${n - bad} of ${n} checks passed`);
process.exit(bad ? 1 : 0);
