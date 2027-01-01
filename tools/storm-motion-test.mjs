import assert from 'node:assert/strict';
import { stageCircle, stormPlan } from '../server/storm.mjs';
import { advanceStorm } from '../src/game/storm-motion.mjs';

const plan = stormPlan({ x: 0, z: 0 }, { x: -1240, z: 860 }, 1700000000000, 3, 5050);
const disp = { ...plan[0].from };
function check(c) {
  for (const k of ['x', 'z', 'r']) assert.ok(Math.abs(disp[k] - c[k]) < 1e-8, `${k}: ${disp[k]} vs ${c[k]}`);
}

for (const ph of plan) {
  const packet = t => ({ disp, kind: t < ph.tShrink ? 'hold' : 'shrink', t1: ph.tEnd,
    left: ph.tEnd - t, cur: stageCircle(ph, t), to: ph.to, recvAt: 100 });
  advanceStorm(packet(ph.t0), 300, ph.tShrink - 1);
  check(ph.from);
  // The wall keeps pace even before the next heartbeat, when it arrives late, and when several are missed.
  let s = packet(ph.tShrink);
  for (const ms of [0, 16, 50, 900, 1999, 2150, 2151, 9800, ph.shrinkMs, ph.shrinkMs + 500]) {
    if (ms === 2150) s = packet(ph.tShrink + 2000);
    advanceStorm(s, ms + 100, ph.tShrink + ms);
    check(stageCircle(ph, ph.tShrink + ms));
  }
}

// Rejoin halfway through sudden death, before the clock has seen a snapshot.
const cur = { ...disp, r: 11 }, to = { ...cur, r: 0 };
const s = { disp, kind: 'shrink', cur, to, recvAt: 90, left: 1000, t1: 5000 };
assert.equal(advanceStorm(s, 590, null), 500);
check({ ...cur, r: 5.5 });
advanceStorm(s, 596, 4490);   // clock adjustment
check({ ...cur, r: 5.5 });
advanceStorm(s, 1800, 5700);
check(to);
advanceStorm({ ...s, cur: to, left: 0 }, 1900, 5800);
check(to);
console.log('Storm wall matches all stages, delayed snapshots and sudden death');
