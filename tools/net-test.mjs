/* The line of the fight, no browser and no real network: node tools/net-test.mjs (npm test runs it).
   1. The table of the players (server/wire.mjs): a page that gets only the changes has the same table as the server; a
      page of before gets it whole.
   2. The clock of the snapshots (src/game/net-clock.mjs): on an uneven line a body walks evenly, on an even one it is
      drawn no later than before; the picture never goes back.
   3. The even step (server/even.mjs): who walks evenly is seen so — a player, one with a slow phone or an uneven line, a
      bot, a car; the passenger sits in the car as it is told.
   4. The shot (ac-network.mjs lookBack): the target is where the page drew it, whatever the ping; a page that lies about
      it is believed only as far as the server's own measures go.
   5. The shot out of a car on the move (src/game/ride-shot.mjs): each page draws it from the seat where it has the car.
   6. A line slower than the snapshots: they do not queue, the page gets the newest; an even line loses none; a hidden
      page gets one a second; a voice does not go where the snapshots cannot. */
import { wait } from './clock.mjs';
import { createGame } from '../server/game.mjs';
import { PING, lookBack } from '../server/ac-network.mjs';
import { MAX as HELD, evenPath, sentClock } from '../server/even.mjs';
import { makePhysics } from '../server/physics.mjs';
import { FIRST, FRAME, encoder } from '../server/voice.mjs';
import { LATE, snapFlow, tableAfter, tableChanges } from '../server/wire.mjs';
import { seatOf } from '../server/vehicles.mjs';
import { BASE, MAX, createNetClock } from '../src/game/net-clock.mjs';
import { MEET, rideAt, ridePast, rideShift } from '../src/game/ride-shot.mjs';

let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const seeded = s => () => (s = Math.imul(s, 48271) % 2147483647, (s & 0x7fffffff) / 2147483647);
const same = (a, b) => { const flat = t => JSON.stringify(t.map(r => Object.entries(JSON.parse(JSON.stringify(r))).sort()).sort((x, y) => (x + '' < y + '' ? -1 : 1))); return flat(a) === flat(b); };
const flat = () => { const ground = () => 0, buildingAt = () => null; return { ...makePhysics(buildingAt, ground, null), ground, buildingAt, walkable: () => true }; };

/* a page on a line: `way` ms one way, `uneven` ms more by chance, `rate` bytes a second down (Infinity: no queue).
   In order, as TCP brings them. tell: false — a page that answers nothing (hidden) */
function page(g, name, o = {}) {
  const p = { way: 20, uneven: 0, rate: Infinity, net: 1, tell: true, ...o, clock: createNetClock(), table: [], bodies: new Map(), msgs: [], ages: [], bytes: 0, busy: 0, last: 0, seq: 0 }, rnd = seeded(7 + name.length);
  const conn = { lag: 0, close() {}, send(s) {
    if (typeof s !== 'string') { p.voice = (p.voice || 0) + 1; return; }
    const t = Date.now(); p.bytes += s.length; p.busy = Math.max(p.busy, t) + 1000 * s.length / p.rate;
    p.last = Math.max(p.last, p.busy + p.way + p.uneven * rnd()); setTimeout(() => get(JSON.parse(s)), p.last - t);
  } };
  function get(m) {
    const t = Date.now(); p.msgs.push(m);
    if (m.t === 'hello') { p.id = m.id; p.table = m.board; }
    if (m.t === 'board') p.table = tableAfter(p.table, m);
    p.on?.(m);
    if (m.t === 'snap') { p.clock.snap(m.now, t); p.ages.push(t - m.now); for (const [id, x, y, z] of m.p) { const b = p.bodies.get(id) || []; b.push({ t: m.now, x, z }); if (b.length > 12) b.shift(); p.bodies.set(id, b); } }
  }
  p.say = m => { const s = JSON.stringify(m); setTimeout(() => h.message(s), p.way); };
  p.where = id => {   // where the page draws him now (mp.js pose)
    const v = p.clock.view(Date.now()), b = p.bodies.get(id); if (!b) return null;
    let i = b.length - 1; while (i > 0 && b[i - 1].t > v) i--; const c = b[i], a = b[i - 1] || c, k = c.t > a.t ? Math.max(0, Math.min(1, (v - a.t) / (c.t - a.t))) : 1;
    return a.x + (c.x - a.x) * k;
  };
  const h = g.attach(conn); p.h = h; p.conn = conn;
  h.message(JSON.stringify({ t: 'join', name, net: p.net || undefined, x: 0, z: 0, yaw: 0, ...o.at })); p.p = h.player; Object.assign(p.p, o.at);
  p.state = m => { if (p.tell) p.say({ t: 'state', s: p.net ? p.clock.count : undefined, x: p.p.x, y: 1.7, z: p.p.z, yaw: 0, pitch: 0, ...m }); };
  return p;
}

console.log('the table:');
{
  const rnd = seeded(5), changes = tableChanges(); let rows = Array.from({ length: 64 }, (_, i) => ({ id: i + 1, name: 'Bot ' + i, kills: 0, deaths: 0, bot: true, char: 'mask', dmg: 0, acc: 0, ping: undefined, alive: true, mark: undefined }));
  let mine = JSON.parse(JSON.stringify(rows)), next = 65, bad = 0, sent = 0; changes(rows);
  for (let n = 0; n < 300; n++) {
    rows = rows.map(r => (rnd() < 0.03 ? { ...r, kills: r.kills + 1, dmg: r.dmg + 40, alive: rnd() < 0.5, mark: rnd() < 0.3 || undefined } : { ...r }));
    if (rnd() < 0.1) rows.splice(Math.floor(rnd() * rows.length), 1); if (rnd() < 0.1) rows.push({ id: next++, name: 'Игрок', kills: 0, deaths: 0, bot: false, char: '', dmg: 0, acc: 0, ping: 40, tag: 'DVN', alive: true });
    const m = changes(rows); if (m) { const s = JSON.stringify(m); sent += s.length; mine = tableAfter(mine, JSON.parse(s)); } if (!same(mine, rows)) bad++;
  }
  ok(!bad, 'after 300 rounds of changes, arrivals and departures the page has the table of the server', bad + ' differ');
  ok(sent / 300 < 0.1 * JSON.stringify(rows).length, 'the changes are under a tenth of the table', Math.round(sent / 300) + ' of ' + JSON.stringify(rows).length);
  ok(changes(rows.map(r => ({ ...r }))) === null, 'nothing changed: nothing goes');
}
{
  const g = createGame({ world: flat(), area: { cx: 0, cz: 0 }, name: 'table' }); for (let i = 0; i < 12; i++) g.addBot('normal');
  const a = page(g, 'new'), old = page(g, 'old', { net: 0 }); await wait(3000);
  const c = page(g, 'third'); await wait(500); g.players.get(c.id).kills = 7; await wait(2500); c.h.close(); await wait(2500);
  const boards = q => q.msgs.filter(m => m.t === 'board'), truth = old.table;
  ok(boards(old).length > 3 && boards(old).every(m => m.board && m.board.length > 10), 'a page of before gets the whole table every time');
  ok(boards(a).length > 0 && boards(a).every(m => !m.board), 'this page has it from its hello, then only the changes');
  ok(a.table.length === truth.length && a.table.every(r => truth.some(q => q.id === r.id && q.name === r.name && q.kills === r.kills && q.deaths === r.deaths)), 'both show the same players', a.table.length + ' and ' + truth.length);
  ok(boards(a).some(m => m.d.some(r => r.id === c.id && r.kills === 7 && r.name === undefined)) && boards(a).some(m => m.x && m.x.includes(c.id)), 'the third came, got his kills and left by the changes');
  g.stop();
}

console.log('the clock of the snapshots:');
{
  // a body walks 6 m/s; the network brings its snapshots by `held`, the page draws frames of `frame` ms. How many frames show it slower than half its speed or faster than one and a half
  const run = ({ way, uneven = 0, frame = 16.7, hitch = 0, stamp }) => {
    const rnd = seeded(11), c = createNetClock(), pk = []; let prev = 0; for (let t = 0; t < 40000; t += 1000 / 15) { prev = Math.max(prev, t + way - uneven * 0.7 * Math.log(1 - rnd())); pk.push([Math.round(t), prev]); }
    let b = [], i = 0, x0 = null, t0 = 0, n = 0, bad = 0, back = 0, late = 0;
    for (let t = 500; t < 39000; t += frame * (0.9 + 0.2 * rnd()) + (rnd() < hitch ? 400 * rnd() : 0)) {
      while (i < pk.length && pk[i][1] <= t) { const now = pk[i++][0]; c.snap(now, t + 9e5); b.push({ t: stamp ? t : now, x: 0.006 * now }); if (b.length > 12) b.shift(); }
      const v = stamp ? t - 120 : c.view(t + 9e5); if (!b.length) continue; while (b.length > 2 && b[1].t <= v) b.shift();
      const a = b[0], q = b[1] || a, k = q.t > a.t ? Math.max(0, Math.min(1, (v - a.t) / (q.t - a.t))) : 1, x = a.x + (q.x - a.x) * k;
      if (x0 !== null && t > 6000) { const s = (x - x0) / (t - t0) / 0.006; n++; if (s < 0.5 || s > 1.5) bad++; if (s < -1e-9) back++; late += t - x / 0.006; } x0 = x; t0 = t;
    }
    return { bad: 100 * bad / n, back, late: late / n, delay: c.delay };
  };
  const even = run({ way: 20 }), phone = run({ way: 83, uneven: 54 }), was = run({ way: 83, uneven: 54, stamp: true }), slow = run({ way: 83, uneven: 5, frame: 143, hitch: 0.05 }), slowWas = run({ way: 83, uneven: 5, frame: 143, hitch: 0.05, stamp: true });
  ok(even.bad === 0 && even.delay === BASE && even.late < 20 + BASE + 5, 'an even line: no jerk, drawn ' + BASE + ' ms after it came', JSON.stringify(even));
  ok(phone.bad < 4 && was.bad > 15, `ping 167, uneven by 54: ${phone.bad.toFixed(1)} % of the frames jerk, ${was.bad.toFixed(1)} % by the time of coming`, JSON.stringify([phone, was]));
  ok(phone.delay > BASE && phone.delay <= MAX, 'there the delay grows to ' + phone.delay + ' ms, no more than ' + MAX);
  ok(slow.bad === 0 && slowWas.bad > 3, `7 frames a second: ${slow.bad.toFixed(1)} % instead of ${slowWas.bad.toFixed(1)} %`, JSON.stringify([slow, slowWas]));
  ok(![even, phone, slow].some(r => r.back), 'nobody walks back');
  const c = createNetClock(); for (let i = 0; i < 30; i++) c.snap(1000 + i * 67, 50 + i * 67); c.view(2000); c.snap(500, 2060);
  ok(Math.abs(c.view(2060) - (500 - BASE)) < 2 && c.count === 31, 'the clock of the server set back: the picture follows, the count goes on', String(c.view(2060)));
}

console.log('the even step:');
{
  // a walker (6 m/s) makes a state every `every` ms, his line is uneven by `up`; how evenly the page of another draws him
  const watch = async ({ every = () => 50, up = 0, said = true, car = false }) => {
    const rnd = seeded(23), g = createGame({ world: flat(), area: { cx: 0, cz: 0 }, name: 'step' }), W = page(g, 'walks', { way: 0, at: { x: -60, z: -10, ...(car && { car: 'car_vaz2107' }) } }), A = page(g, 'looks'), v = car ? 20 : 6, x = t => -60 + v * t / 1000;
    if (car) { W.h.message(JSON.stringify({ t: 'park', x: -60, y: 0, z: -8, yaw: 0 })); W.h.message(JSON.stringify({ t: 'enter' })); }
    let next = 0, prev = 0, x0 = null, bad = 0, n = 0, late = 0, before = 0;
    for (let t = 0; t < (car ? 6000 : 16000); t += 10) {
      if (t >= next) { const made = t, m = { t: 'state', n: said ? 5e6 + made : undefined, x: x(made), y: 1.7, z: -10, yaw: 0, pitch: 0, c: car ? [x(made), 0, -8, -Math.PI / 2, 0, 0, v, 0] : undefined }; next += every(rnd); prev = Math.max(prev, t + 20 - up * 0.7 * Math.log(1 - rnd())); setTimeout(() => W.h.message(JSON.stringify(m)), prev - t); }
      if (t % 50 === 0) A.state(); await wait(10);
      if (t % 20 === 0) { const w = A.where(W.id); if (t > 3000 && x0 !== null) { const k = (w - x0) / (v * 0.02); n++; if (k < 0.5 || k > 1.5) bad++; late += t + 10 - (w + 60) / v * 1000; } x0 = w; }
    }
    before = A.msgs.filter(m => m.t === 'snap').slice(-20); const row = before.map(m => [m.p.find(r => r[0] === W.id), m.c?.[0]]), moved = W.p.x; g.stop();
    return { bad: 100 * bad / n, late: Math.round(late / n), row, moved };
  };
  const f60 = rnd => 50 + (rnd() < 0.3 ? 16 : 0), f7 = rnd => 130 + 26 * rnd();
  const even = await watch({ every: f60 }), slow = await watch({ every: f7 }), rough = await watch({ every: f60, up: 54 }), old = await watch({ every: f60, up: 54, said: false });
  ok(!even.bad && even.late < 215, `a player at 60 frames a second walks evenly, ${even.late} ms behind`, JSON.stringify([even.bad, even.late]));
  ok(slow.bad < 1, `one at 7 frames a second too: ${slow.bad.toFixed(1)} % of the frames jerk, ${slow.late} ms behind`);
  ok(rough.bad < 10 && rough.bad < old.bad, `one on a line uneven by 54: ${rough.bad.toFixed(1)} %, a page of before that does not say its time ${old.bad.toFixed(1)} %`);
  const drive = await watch({ car: true }), sits = drive.row.every(([p, c]) => p && c && Math.hypot(...seatOf({ kind: 'car_vaz2107', x: c[1], y: c[2], z: c[3], yaw: c[4], pitch: c[5], roll: c[6] }).map((q, i) => q - p[i + 1])) < 0.03);
  ok(drive.row.length && drive.row.every(([, c]) => c), 'a car on the move is in the snapshots');
  ok(sits, 'and who sits in it is in his seat of the car as it is told', JSON.stringify(drive.row[0]));
  { const s = drive.row.map(([, c]) => c[1]), d = s.slice(1).map((q, i) => q - s[i]); ok(Math.max(...d) / Math.min(...d) < 1.1, 'it goes evenly', Math.min(...d).toFixed(2) + '–' + Math.max(...d).toFixed(2) + ' m a snapshot'); }
  // a page that lies about the time of its states: the server takes no moment to come, and none longer past than HELD
  const c = sentClock(); let out = 0; const rnd = seeded(3); for (let t = 1000; t < 9000; t += 50) { const m = c(t, rnd() * 1e5); if (m > t || m < t - HELD) out++; }
  ok(!out && sentClock()(5000, undefined) === 5000, 'a false time of a state moves nobody by more than ' + HELD + ' ms');
  const p = evenPath([1]); for (let t = 0; t <= 500; t += 50) p.add(t, [t, Math.PI - 0.1 + t / 1000]); const a = p.at(520);
  ok(Math.abs(a[0] - (520 - p.hold)) < 1 && p.at(2000) === null, 'between two states by the time; of who has been silent for long the last place stands'); p.clear(); ok(p.at(520) === null, 'a spawn: nothing leads there from the old place');
}

console.log('the shot:');
{
  const duel = async (o, every = 50, seconds = 8.2) => {   // B (a state every `every` ms) runs along x at 11 m/s 25 m away, A shoots at where his page draws B's chest
    const g = createGame({ world: flat(), area: { cx: 0, cz: 0 }, name: 'duel' }), B = page(g, 'runner', { way: 10, at: { x: -30, z: -25 } }), A = page(g, 'shooter', o);
    A.p.protectUntil = B.p.protectUntil = 0; let hits = 0, shots = 0, x = -30, dir = 1;
    for (let t = 0; t < seconds * 1000; t += 50) {
      x += dir * 0.55; if (Math.abs(x) > 30) dir = -dir; B.p.hp = 100; B.p.protectUntil = 0; if (t % every === 0) B.state({ x, z: -25, n: t }); A.state();
      if (t > 3000 && t % 500 === 0) {
        const tx = A.where(B.p.id), d = [tx - A.p.x, 1.2 - 1.7, -25], l = Math.hypot(...d); A.p.mag[0] = 30; shots++;
        A.say({ t: 'shoot', w: 0, at: o.net === 0 ? undefined : A.clock.drawn, rays: [d.map(v => v / l)] });
      }
      if (t % 1000 === 0) A.say({ t: 'ping', c: 1, rtt: 2 * A.way });
      await wait(50);
    }
    await wait(500); hits = A.msgs.filter(m => m.t === 'hit').length; g.stop(); return hits + '/' + shots;
  };
  const near = await duel({ way: 10 }), far = await duel({ way: 83 }), rough = await duel({ way: 83, uneven: 60 }), before = await duel({ way: 83, net: 0 }), phone = await duel({ way: 83, uneven: 60 }, 150);
  ok(near === '10/10' && far === '10/10', 'a runner at 11 m/s is hit where he is drawn, ping 20 and 167', near + ', ' + far);
  ok(rough === '10/10', 'on an uneven line too', rough); ok(phone === '10/10', 'and a runner whose phone draws 7 frames a second', phone); console.log('       a page of before with ping 167: ' + before);
  const t = 1e6, line = (rtt, spread = 0) => ({ rtt, spread });
  ok(lookBack(t - 310, t, 170, line(167)) === 310, 'the word of the page is taken');
  ok(lookBack(t - 5000, t, 100, line(20)) === PING.view + 20 + PING.frames, 'a page that names a moment long past gets no more than its measured ping allows', String(lookBack(t - 5000, t, 100, line(20))));
  ok(lookBack(t - 5000, t, 100, line(20, 60)) === PING.view + 20 + PING.frames + 60 && lookBack(t - 5000, t, 1000, line(900, 900)) === PING.view + PING.rewind + PING.uneven, 'more only on a line that is uneven by the measure of the server, and never past ' + (PING.view + PING.rewind + PING.uneven) + ' ms');
  ok(lookBack(t + 5000, t, 100, line(20)) === 0 && lookBack('x', t, 100, line(20)) === 170 && lookBack(undefined, t, 60, null) === 150, 'a moment to come is now; without a moment the rule is the old one');
}

console.log('the shot out of a car:');
{
  // A drives along x at v, B beside him fires to the right; how far from the seat of B on each page the server's shot begins
  const ride = async (way, v) => {
    const g = createGame({ world: flat(), area: { cx: 0, cz: 0 }, name: 'ride' }), kind = 'car_vaz2107', A = page(g, 'drives', { way, at: { x: -90, z: -10, car: kind } }), B = page(g, 'fires', { way, at: { x: -90, z: -10 } }), C = page(g, 'looks', { way });
    A.h.message(JSON.stringify({ t: 'park', x: -90, y: 0, z: -8, yaw: 0 })); A.h.message(JSON.stringify({ t: 'enter' })); B.h.message(JSON.stringify({ t: 'enter', id: A.p.id, s: 1 }));
    const t0 = Date.now(), x = () => -90 + v * (Date.now() - t0) / 1000, seat = () => seatOf({ kind, x: x(), y: 0, z: -8, yaw: -Math.PI / 2 }, 1), far = { A: [], C: [], B: [] };
    let aimed = null;
    B.on = m => { if (m.t === 'shot') far.B.push(m.o[0] - aimed); };
    A.on = m => { if (m.t === 'shot') far.A.push([m.o, seat(), m.rays[0]]); };
    C.on = m => { if (m.t === 'shot') far.C.push(m.o[0] - C.where(B.p.id)); };
    for (let t = 0; t < 6000; t += 50) {
      A.state({ n: t, x: x(), z: -10, h: 1.1, c: [x(), 0, -8, -Math.PI / 2, 0, 0, v, 0] }); B.state({ n: t, h: 1.1 }); C.state();
      if (t > 3000 && t % 500 === 0) { aimed = B.where(B.p.id); B.p.mag[0] = 30; B.say({ t: 'shoot', w: 0, at: B.clock.drawn, rays: [[0, 0, 1]] }); }
      if (t % 1000 === 0) for (const p of [A, B, C]) p.say({ t: 'ping', c: 1, rtt: 2 * way });
      await wait(50);
    }
    await wait(500); g.stop(); return far;
  };
  const far = await ride(40, 17), len = a => Math.hypot(...a), shift = far.A.map(([o, seat]) => rideShift(o, seat)), most = Math.max(...shift.map(len));
  ok(far.B.length === 5 && far.B.every(d => Math.abs(d) < 0.3), 'the server fires from where the passenger saw himself', JSON.stringify(far.B));
  ok(far.A.length === 5 && Math.min(...shift.map(len)) > 3, `at 60 km/h and a ping of 80 that is ${most.toFixed(1)} m behind the car of its driver, ${Math.max(...far.C.map(d => -d)).toFixed(1)} m behind the one a bystander sees`);
  ok(far.A.every(([o, seat], i) => len(rideAt(o, shift[i], 0, MEET).map((q, k) => q - seat[k])) < 1e-9 && len(rideAt([o[0], o[1], o[2] + MEET], shift[i], MEET, MEET).map((q, k) => q - [o[0], o[1], o[2] + MEET][k])) < 1e-9), 'the streak leaves his seat and is on the true way ' + MEET + ' m on');
  const still = await ride(40, 0); ok(still.A.length === 5 && still.A.every(([o, seat]) => len(rideShift(o, seat)) < 0.02), 'in a standing car it is moved nowhere');
  ok(len(rideShift([0, 0, 0], [90, 0, 0])) === 0 && ridePast([8, 0, 0], [1, 0, 0], 5) && !ridePast([8, 0, 0], [1, 0, 0], 40) && !ridePast([8, 0, 0], [0, 0, 1], 5), 'a car whose place has not come moves nothing; past the end of the way no streak is drawn');
}

console.log('a slow line:');
{
  const g = createGame({ world: flat(), area: { cx: 0, cz: 0 }, name: 'slow' }); for (let i = 0; i < 20; i++) g.addBot('normal');
  const quick = page(g, 'quick', { way: 80, uneven: 50 }), slow = page(g, 'slow', { way: 80, rate: 6000 }), old = page(g, 'old', { way: 80, rate: 6000, net: 0 }), hidden = page(g, 'hidden', { way: 20 });
  for (let t = 0; t < 20000; t += 50) { for (const p of [quick, slow, old]) p.state(); if (t < 1000) hidden.state(); await wait(50); }
  const age = p => Math.max(...p.ages.slice(-10)), n = p => p.ages.length, need = quick.bytes / 20;
  ok(need > 9000, 'the line of 6 KB/s is slower than the ' + (need / 1000).toFixed(1) + ' KB/s of this fight');
  ok(n(quick) > 290, 'an uneven but wide line loses no snapshot', n(quick) + ' in 20 s');
  { const late = slow.ages.slice(-60).sort((a, b) => a - b), mid = late[30], most = late[59]; ok(mid < 1000 && most < 2500, `on the slow one a snapshot is ${Math.round(mid)} ms old after 20 s, ${Math.round(most)} at most`); } ok(age(old) > 5000, `without the count it would be ${(age(old) / 1000).toFixed(1)} s old`);
  ok(n(slow) > 60, 'and it still gets ' + (n(slow) / 20).toFixed(1) + ' a second'); ok(same(slow.table.map(r => ({ id: r.id, name: r.name })), quick.table.map(r => ({ id: r.id, name: r.name }))), 'the table is whole there: only snapshots are left out');
  const h0 = n(hidden); await wait(5000); ok(n(hidden) - h0 >= 4 && n(hidden) - h0 <= 6, 'a page that stopped counting gets one a second', String(n(hidden) - h0));
  hidden.state(); await wait(200); const h1 = n(hidden); for (let i = 0; i < 20; i++) { hidden.state(); await wait(50); }
  ok(n(hidden) - h1 >= 13, 'back again, it gets them all at once', String(n(hidden) - h1));
  g.stop();
}
{
  const f = snapFlow(true); f.sent(0); f.got(5, 10); ok(f.ready(99999), 'a count of more than was sent is not taken');
  // the line becomes longer for good (Wi-Fi to a weak mobile one), and is wide: after a while all go again
  const q = snapFlow(), back = []; let n = 0, skipped = 0;
  for (let t = 0; t < 40000; t += 1) { while (back[0] <= t) { back.shift(); q.got(++n, t); } if (t % 67 === 0) { if (q.ready(t)) { q.sent(t); back.push(t + (t < 10000 ? 60 : 500)); } else if (t > 25000) skipped++; } }
  ok(!skipped, 'a line that has become longer, not narrower, loses nothing after a while', skipped + ' left out');
  const g = createGame({ world: flat(), area: { cx: 0, cz: 0 }, name: 'voice' }), a = page(g, 'talks'), b = page(g, 'hears'), c = page(g, 'behind'), code = encoder(), frame = () => a.h.voice(Buffer.from(code(new Float32Array(FRAME), FIRST)));
  for (let i = 0; i < 10; i++) { b.state(); c.state(); await wait(50); } c.tell = false; for (let i = 0; i < 20; i++) { b.state(); await wait(50); }
  frame(); ok(b.voice === 1 && !c.voice, 'a voice goes to who keeps up, not to who is behind', b.voice + ', ' + c.voice); g.stop();
}
console.log(`\n${pass} ok, ${fail} failed`); process.exit(fail ? 1 : 0);
