/* The autopilot of the measurements (tools/play.mjs): the numbers it makes of the frames, and the road its car takes. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { SCENES, roads, wayByRoad } from './pilot.mjs';
import { against, causes, heavy, moments, summary } from './pilot-stats.mjs';

const raw = o => ({ gap: [], cpu: [], gpu: [], calls: [500, 510], tris: [3e6, 3e6], late: [], long: [], programs: [300, 302], heap: [1, 1048576 * 900], vram: { tex: 1048576 * 1500, buf: 1048576 * 500 }, ...o });
{ // a hundred seconds of even frames with one stop: the mean hardly knows of it, the worst hundredth does
  const gap = Array.from({ length: 1000 }, () => 10); gap[500] = 300; const s = summary(raw({ gap, cpu: gap.map(() => 4), gpu: gap.map(() => 9) }), 1000 / 144, [{ use: 90, clock: 1500, temp: 70, power: 40, mem: 3000 }, { use: 96, clock: 1400, temp: 74, power: 42, mem: 3100 }]);
  assert.equal(s.frames, 1000); assert.ok(s.fps > 96 && s.fps < 98, 'fps ' + s.fps); assert.ok(s.low1 < 30, 'the worst hundredth ' + s.low1); assert.equal(s.longest, 300); assert.equal(s.over100, 1); assert.equal(s.over25, 1);
  assert.equal(s.held, 'видеокарта'); assert.equal(s.screen, 144); assert.equal(s.built, 2); assert.equal(s.heap, 900); assert.equal(s.vram, 2000); assert.deepEqual(s.card, { use: 93, clock: 1450, temp: 74, power: 41, mem: 3100 });
}
{ // who holds the frame
  const of = (g, c, v) => summary(raw({ gap: Array(50).fill(g), cpu: Array(50).fill(c), gpu: Array(50).fill(v) }), 1000 / 60).held;
  assert.equal(of(16.7, 5, 9), 'экран'); assert.equal(of(33, 28, 12), 'процессор'); assert.equal(of(33, 8, 30), 'видеокарта'); assert.equal(of(50, 8, 9), 'вне игры');
  const none = summary(raw({ calls: [], tris: [] }), 7); assert.equal(none.fps, 0); assert.equal(none.card, null);   // a scene without a frame breaks nothing
}
{ // one run against another: the wander of the clock is no change, and less is better of a time, more of a rate
  const s = (fps, cpu, over50) => ({ fps, low1: 40, frame: { p99: 30 }, cpu: { mid: cpu }, gpu: { mid: 10 }, over50, calls: 500, heap: 900 }), r = Object.fromEntries(against(s(60, 10, 0), s(75, 12, 2)).map(x => [x[0], x]));
  assert.equal(r.FPS[4], 1); assert.equal(r.FPS[3], 25); assert.equal(r['процессор, мс'][4], -1); assert.equal(r['видеокарта, мс'][4], 0); assert.equal(r['дольше 50 мс'][4], 0, 'two late frames are chance');
  assert.equal(against(s(60, 10, 0), s(62, 10.5, 9)).find(x => x[0] === 'дольше 50 мс')[4], -1); assert.equal(against(s(60, 10, 0), s(62, 10.5, 0))[0][4], 0);
}
assert.deepEqual(causes([{ ms: 40, doing: 'выстрел, прыжок', built: 0 }, { ms: 90, doing: 'смерть · выстрел', built: 2 }, { ms: 30, doing: '', built: 0 }]), [['выстрел', 2, 90], ['смерть', 1, 90], ['собирались шейдеры', 1, 90], ['прыжок', 1, 40], ['просто в пути', 1, 30]]);
{ // the beginnings of the events: each has its own frames, the first seconds apart
  const gap = [...Array(100).fill(10), 200, ...Array(399).fill(10), ...Array(50).fill(20), 60], m = moments({ gap, marks: [['a', 100, 1], ['b', 500, 5]], dark: { late: [[0.5, 900], [6, 400]] } });
  assert.deepEqual(m.map(x => [x.name, x.longest, x.first, x.over50, x.dark]), [['a', 200, 200, 1, 0], ['b', 60, 60, 1, 400]]); assert.ok(m[1].fps > 45 && m[1].fps < 50); assert.deepEqual(moments({ gap }), []);
}
{ // a trace: the inner work is named, not the wrapping it lies in
  const X = (name, ts, dur, tid = 1) => ({ ph: 'X', pid: 7, tid, name, ts: ts * 1000, dur: dur * 1000 }), t = heavy({ traceEvents: [{ ph: 'M', pid: 7, tid: 1, name: 'thread_name', args: { name: 'CrGpuMain' } }, { ph: 'M', pid: 7, tid: 0, name: 'process_name', args: { name: 'GPU Process' } }, X('RunTask', 0, 400), X('CreatePipeline', 10, 380), X('RunTask', 500, 30), X('small', 600, 5)] });
  assert.deepEqual(t, [['GPU Process CrGpuMain', 'CreatePipeline', 1, 380], ['GPU Process CrGpuMain', 'RunTask', 1, 30]]);
}
{ // the road of the car: a ring without a hole in it, a turn on the spot or a stretch off the streets
  const G = roads(path.resolve(import.meta.dirname, '..')), via = SCENES.drive.via, w = wayByRoad(G, [...via, via[0]]); assert.ok(w, 'the streets are joined');
  let l = 0, far = 0, back = 0; for (let i = 1; i < w.length; i++) { const d = Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1]); l += d; far = Math.max(far, d); if (i > 1) { const a = Math.atan2(w[i][1] - w[i - 1][1], w[i][0] - w[i - 1][0]) - Math.atan2(w[i - 1][1] - w[i - 2][1], w[i - 1][0] - w[i - 2][0]); if (Math.cos(a) < -0.5) back++; } }
  assert.ok(l > 3000 && l < 7000, `the ring is ${Math.round(l)} m`); assert.ok(far < 20, `a hole of ${far.toFixed(1)} m`); assert.equal(back, 0, 'turns on the spot'); assert.ok(Math.hypot(w[0][0] - w.at(-1)[0], w[0][1] - w.at(-1)[1]) < 25, 'the ring is closed');
}
for (const [k, s] of Object.entries(SCENES)) { assert.ok(s.title && s.hour >= 0 && s.hour < 24, k); assert.ok(s.loop || s.via || s.fight, k + ': every scene is on the move'); }
assert.deepEqual(SCENES.events.events, ['cargo', 'holy', 'siege', 'drones', 'storm'], 'the beginning of every event is played');
console.log('the autopilot: its numbers and its road are right');
