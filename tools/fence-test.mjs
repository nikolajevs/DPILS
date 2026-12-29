/* The fences a car goes through (src/world/fence-break.mjs, src/world/fence-shots.mjs, server/fences.mjs), no browser:
     node tools/fence-test.mjs
   Checked: what breaks each kind and what it takes from the car, that a fence that holds is a wall, that every piece ends flat on
   the ground, that a gap lets the bullets, the looks and the grenades through in its own game only, that the server takes a
   bay only from a car beside it, tells the others and mends it. And the data of the city: every bay has a name that finds it. */
import fs from 'node:fs';
import vm from 'node:vm';
import { CAR_SPEC, bodyBox, driveStep, ladenMass } from '../server/vehicles.mjs';
import { MEND_MS, brokenFences } from '../server/fences.mjs';
import { createGame } from '../server/game.mjs';
import { makePhysics } from '../server/physics.mjs';
import { finish } from '../src/landmarks/fence-finish.mjs';
import { GATE } from '../src/landmarks/fence-gates.mjs';
import { FENCE_KINDS, SKIN, bayEnergy, bayKey, inBox, pieces, pose, strikeBay } from '../src/world/fence-break.mjs';
import { fenceIndex } from '../src/world/fence-shots.mjs';

let n = 0, bad = 0;
const ok = (what, cond, got) => { n++; if (!cond) { bad++; console.log('FAIL', what, got ?? ''); } };

// the car drives at v m/s, turned by yaw, into a row of bays of the kind along x at z = 0 (the page's own order: the fences, then the wall)
function run(kind, v, { car = 'car_gaz24', yaw = 0, T = 2, thr = 0, from = 0 } = {}) {
  const c = { kind: car, x: 0.3, y: 0, z: 0, yaw, v, crew: 1, gear: v > 20 ? 3 : v > 10 ? 2 : 0 }; c.x += Math.sin(yaw) * 5; c.z = Math.cos(yaw) * 5 + 0.4 + from;
  const bays = Array.from({ length: 12 }, (_, i) => ({ x0: (i - 6) * 2.5, x1: (i - 5) * 2.5, e: FENCE_KINDS[kind].e, took: 0, at: -1 })), R = { c, bays, broken: 0, first: null }; let t = 0;
  const collide = () => {
    const B = bodyBox(c); let px = 0, pz = 0;
    for (const [i, b] of bays.entries()) {
      if (b.down) continue; const h = strikeBay(c, B, b.x0, 0, b.x1, 0, 0.09, b.e - b.took, [!i || !!bays[i - 1].down, i === 11 || !!bays[i + 1].down]);
      if (h && h.torn) { b.down = true; R.broken++; R.first ??= { v, after: Math.hypot(c.v, c.vl || 0), e: h.e }; continue; }
      if (h && h.k > 1.2 && t - b.at > 0.3) { b.took = Math.min(0.85 * b.e, b.took + 0.6 * h.e); b.at = t; }
      if (inBox(c, B, b.x0, 0, b.x1, 0, 0.09 + SKIN)) { const S = CAR_SPEC[car], deep = S.x1 * Math.cos(yaw) + S.hw * Math.abs(Math.sin(yaw)) + 0.09 + SKIN - c.z; if (deep > 0) pz = Math.max(pz, deep); }
    }
    if (!pz) return null; c.z += pz; return [px, pz];
  };
  for (; t < T; t += 1 / 60) driveStep(c, { thr, str: 0 }, 1 / 60, { ground: () => 0, road: () => 1, collide });
  return R;
}
for (const kind of Object.keys(FENCE_KINDS)) {
  const m = ladenMass({ kind: 'car_gaz24', crew: 1 }), at = Math.sqrt(2000 * FENCE_KINDS[kind].e / m), slow = run(kind, at * 0.6), fast = run(kind, at * 2.4);
  ok(kind + ': a slow car is stopped', slow.broken === 0 && slow.c.z > 1.8, [slow.broken, slow.c.z]);
  ok(kind + ': a fast one goes through', fast.broken > 0 && fast.c.z < 0, [fast.broken, fast.c.z]);
  ok(kind + ': no more bays fall than it meets', fast.broken <= 2, fast.broken);
  ok(kind + ': the first takes its energy', Math.abs(0.5 * m * (fast.first.v ** 2 - fast.first.after ** 2) / 1000 - fast.first.e) < 0.35 * fast.first.e + 1, fast.first);
}
{ const held = []; for (let from = 0; from < 0.3; from += 0.02) if (!run('boards', 12, { from }).broken) held.push(from.toFixed(2)); ok('it breaks wherever the step of the car ends before it', !held.length, held); }   // a wall is met SKIN before the body
{ const a = run('boards', 14), b = run('bars', 14); ok('boards at 50 km/h cost little speed', a.first.after > 12.8, a.first); ok('bars far more', b.first.after < 11.5, b.first); }
{ const r = run('boards', 12, { yaw: 1.45, T: 1.5 }); ok('along the fence it is scraped, not cut', r.broken === 0, r.broken); }
{ const c = { kind: 'car_gaz24', x: 20, y: 0, z: 0.3, yaw: Math.PI / 2, v: 14 }, B = bodyBox(c); c.x = 10 + CAR_SPEC.car_gaz24.x1 - 0.2; const h = strikeBay(c, B, 7.5, 0, 10, 0, 0.09, 11), v = c.v; ok('into its end it breaks too, for more', h?.torn && h.e === 16.5 && h.dx < -0.99, h); ok('not where the next bay goes on', !strikeBay({ ...c, v: 14 }, B, 7.5, 0, 10, 0, 0.09, 11, [true, false]), v); }
{ const r = run('pickets', 2.2, { T: 7, thr: 1 }); ok('pushed from a standstill it holds or gives, the car never sticks in it', Number.isFinite(r.c.v) && (r.c.z > 1.8 || r.broken > 0), [r.c.z, r.broken]); }
ok('masonry holds', !bayEnergy('panel') && !bayEnergy('brick') && !bayEnergy('slab') && !bayEnergy('sheet', true)); ok('a leaf takes more than a bay', bayEnergy('boards', false, true) > bayEnergy('boards'));

// the pieces
for (const kind of Object.keys(FENCE_KINDS)) for (const v of [2, 7, 16, 40]) for (let k = 0; k < 6; k++) {
  const o = {}, L = pieces(kind, 2.5, 1.8, v, (k - 3) * 0.4); let u = 0; for (const p of L) u += (p.u1 - p.u0) * (p.v1 - p.v0);
  ok(kind + ': the pieces make the whole bay', Math.abs(u - 1) < 1e-9, u);
  for (const p of L) {
    let t = 0, low = 9, far = 0; while (!pose(p, t, o) && t < 9) { t += 1 / 30; low = Math.min(low, o.y - (p.half || 0) * Math.abs(Math.cos(o.th))); far = Math.max(far, o.s); }
    ok(kind + ': each ends flat', t < 4 && Math.abs(Math.cos(o.th)) < 0.03 && o.y < 0.09, [v, t, o]); ok(kind + ': none under the ground', low > -1e-9, low); ok(kind + ': nor out of the street', far < 32, far);
  }
}

// the gaps
const dec = p => p, city = [['boards', 2, [0, 0, 10, 0], '#888888', null, null], ['mesh', 2, [0, 5, 10, 5], null, null, null], ['slab', 2, [0, 9, 9, 9], null, null, null], ['sheet', 2, [0, 13, 10, 13], '#888888', ['brick', null], null]];
const F = fenceIndex({ YARDS: { city }, lines: [], dec }, () => 0), G = F.own(), over = (I, x, z = 0) => I.hits([x, 1, z - 3], [0, 0, 1], 6).length, nade = (I, x, z) => !!I.nade(x, 1, z - 0.3, x, 1, z + 0.3);
ok('it stands', over(F, 1) === 1 && nade(F, 1, 0) && nade(F, 1, 5)); ok('cut once', F.cut(1.25, 0) && !F.cut(1.25, 0)); ok('a bullet passes, beside the gap not', over(F, 1) === 0 && over(F, 2.4) === 0 && over(F, 2.6) === 1);
ok('a grenade too', !nade(F, 1, 0) && nade(F, 4, 0)); ok('the wire', F.cut(1.25, 5) && !nade(F, 1, 5) && nade(F, 3.5, 5)); ok('another game has its own', over(G, 1) === 1 && nade(G, 1, 5));
ok('no gap in a slab, nor between piers', !F.cut(1.5, 9) && !F.cut(1.25, 13)); ok('nor beside a fence', !F.cut(1.25, 0.6) && !F.cut(2.5, 0)); ok('mended', F.mend(1.25, 0) && over(F, 1) === 1 && !F.mend(1.25, 0)); F.mendAll(); ok('all mended', nade(F, 1, 5));

// the server's list
{
  let T = 0; const ppl = new Map([[1, { x: 0, z: 0 }]]), W = { fences: F.own() }, B = brokenFences(W, ppl, () => T), car = [{ x: 3, z: 3 }];
  ok('not without a car', B.hit(bayKey(0, 0, 2.5, 0), []) === null); ok('nor from afar', B.hit(bayKey(0, 0, 2.5, 0), [{ x: 60, z: 0 }]) === null); ok('nor nonsense', B.hit('a,b', car) === null && B.hit('12', car) === null && B.hit(bayKey(0, 9, 3, 9), car) === null);
  ok('taken', B.hit(bayKey(0, 0, 2.5, 0), car)?.length === 0 && over(W.fences, 1) === 0); ok('not twice', B.hit(bayKey(0, 0, 2.5, 0), car) === null); ok('listed', B.list().join() === bayKey(0, 0, 2.5, 0));
  T = MEND_MS + 1; ok('it waits for him to go', B.tick().length === 0); ppl.get(1).x = 500; ok('and stands again', B.tick().join() === bayKey(0, 0, 2.5, 0) && over(W.fences, 1) === 1 && !B.list().length);
  B.hit(bayKey(0, 0, 2.5, 0), car); B.clear(); ok('a new round', !B.list().length && over(W.fences, 1) === 1);
}

// a game: he drives through, the other hears, a third who comes later too
{
  const conn = () => { const msgs = []; return { msgs, send: m => msgs.push(JSON.parse(m)), close() {}, last: t => [...msgs].reverse().find(m => m.t === t) }; };
  const base = { ground: () => 0, buildingAt: () => null, walkable: () => true }, W = I => ({ ...base, ...makePhysics(() => null, () => 0, null, I), fences: I }), world = { ...W(F), own: () => W(F.own()) };
  const mk = () => createGame({ world, area: { cx: 0, cz: 4 }, name: 'fences', dac: false }), g = mk(), g2 = mk(), sit = q => { const c = conn(); c.handle = g.attach(c); c.handle.message(JSON.stringify({ t: 'join', name: q, x: 2, z: 4, yaw: 0, car: 'car_vaz2107' })); return c; }, msg = (c, m) => c.handle.message(JSON.stringify(m));
  const A = sit('Водитель'), B = sit('Друг'), a = A.handle.player; Object.assign(a, { x: 2, z: 4, y: 1.7, alive: true, car: 'car_vaz2107' }); const k = bayKey(0, 0, 2.5, 0);
  msg(A, { t: 'fence', k, dx: 0, dz: -1, v: 9, at: 0.2 }); ok('nothing from one on foot', !B.last('fence'));
  msg(A, { t: 'park', x: 1.5, y: 0, z: 4, yaw: 0 }); msg(A, { t: 'enter' }); ok('at the wheel', g.cars.get(a.id)?.driver === a.id);
  msg(A, { t: 'fence', k, dx: 0, dz: -1, v: 9, at: 0.2 }); const h = B.last('fence'); ok('the other sees it fall', h?.k === k && h.v === 9 && h.dz === -1, h); ok('he himself is not told', !A.last('fence'));
  ok('the bullets pass in this game', g.world.sightPath([1, 1, 3], [0, 0, -1], 6) === 6 && g2.world.sightPath([1, 1, 3], [0, 0, -1], 6) < 6, [g.world.sightPath([1, 1, 3], [0, 0, -1], 6), g2.world.sightPath([1, 1, 3], [0, 0, -1], 6)]);
  ok('who comes later is told', sit('Поздний').last('hello')?.fences?.join() === k); for (const q of [g, g2]) { q.stop?.(); q.close?.(); }
}

// the city: the names of the bays as the page gives them (src/landmarks/fences.js, industry.js) open them on the server
{
  const load = (f, v) => { const w = {}; vm.runInNewContext(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8') + `;w.v = typeof ${v} === 'undefined' ? w.${v} || window.${v} : ${v}`, { w, window: w }); return w.v; };
  const FENCES = load('fences.js', 'FENCES'), YARDS = load('yards.js', 'YARDS'), I = fenceIndex({ FENCES, YARDS, lines: [], dec }, () => 0); let bays = 0, lost = 0, held = 0; const names = new Set();
  const at = (kind, solid, x0, z0, x1, z1) => { const [x, z] = bayKey(x0, z0, x1, z1).split(',').map(v => v / 10), e = bayEnergy(kind, solid), got = I.cut(x, z); if (!e) { held++; return; } bays++; const k = x + ',' + z; if (!got && !names.has(k)) lost++; names.add(k); };
  for (const [id, ax, az, bx, bz, side] of FENCES) if (side !== GATE) { const f = finish(id), c = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.5)); for (let i = 0; i < c; i++) at(f.kind, f.every || !!f.plinth, ax + (bx - ax) * i / c, az + (bz - az) * i / c, ax + (bx - ax) * (i + 1) / c, az + (bz - az) * (i + 1) / c); }
  const SPAN = { mesh: 2.6, chain: 2.6, euro: 2, block: 3, slab: 3, panel: 3, brick: 4, plaster: 4, stone: 3, frame: 2.4 };
  for (const [kind, , p, , pr, pl] of (YARDS.works || []).concat(YARDS.schoolWorks || [], YARDS.city || [])) for (let i = 0; i + 3 < p.length; i += 2) {
    const [ax, az, bx, bz] = p.slice(i, i + 4), len = Math.hypot(bx - ax, bz - az); if (len < 0.05) continue; const c = Math.max(1, Math.round(len / (SPAN[kind] || 2.5)));
    for (let j = 0; j < c; j++) at(kind, !!(pr || pl), ax + (bx - ax) * j / c, az + (bz - az) * j / c, ax + (bx - ax) * (j + 1) / c, az + (bz - az) * (j + 1) / c);
  }
  ok('nearly every bay of the city is found by its name', bays > 20000 && lost / bays < 0.005, { bays, lost, held }); console.log(`the city: ${bays} bays that a car breaks, ${held} that hold`);
}
console.log(`fences: ${n - bad} of ${n} checks passed`);
process.exit(bad ? 1 : 0);
