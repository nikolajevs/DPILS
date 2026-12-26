/* ---------- the breakdowns of the cars on the page (server/breakdown.mjs, server/repair.mjs) ----------
   The lamps of what is worn over the speedometer (yellow, then red), the hint that names the fault and the nearest car
   service; the steam of a holed radiator, the black smoke of a dying engine, the flat tyres that bang, flap and strike sparks
   on the rim, the sounds and the sparks of the repair; the services on the map. The driver's page works out what its own
   knocks, landings and the boiling engine break and tells the server ('worn'); the bullets, the blasts and the repair come
   from the server ('wear'). */
import { CAR_SPEC, toWorld } from '../../server/vehicles.mjs';
import { BRAKES, ENGINE, RADIATOR, STEERING, TANK, TYRE, engineDead, landWear, packWear, readWear, worn, worsen } from '../../server/breakdown.mjs';
import { BODY, REPAIR, estimate, nearestService, serviceAt, serviceStops } from '../../server/repair.mjs';
import { repairCar } from './car-damage.js';
import { ejectSpark } from './impacts.js';
import { playSound } from './sfx.js';

const clamp01 = v => Math.max(0, Math.min(1, v)), rnd = (a, b) => a + Math.random() * (b - a);
const B = { fix: 0, part: -1, cost: 0, k: 0, was: 0, done: '', told: '', sent: 0, hint: '', hintAt: -1e9, bad: 0 };
let A = () => null, spotOf = () => ({ d: 1e9, pan: 0 });
export const breakdownInit = H => { A = () => H.audio(); spotOf = (x, y, z) => H.spot(x, y, z); };
export const repairing = now => now - B.fix < 700;
export { engineDead };

/* ---------- the messages ---------- */
// the wear in a 'car' of the server: as it is there; a car this page drives may know worse already (its report is on the way)
export function wearSync(c, a, mine) { const w = readWear(a); if (mine && w) worsen(c, w); else setWear(c, w); }
function setWear(c, w) { const was = flats(c); c.wear = w; if (!w) c.heat = 0; if (flats(c) !== was) loosen(c, was); }
const flats = c => (c.wear ? c.wear.slice(TYRE).map(v => (v > 0.5 ? 1 : 0)).join('') : '0000');
// a tyre let go or was changed: the bang, and a standing car settles anew
function loosen(c, was) {
  const now = flats(c); if (!c.driver) { c.wy = null; c.settled = false; }
  for (let i = 0; i < 4; i++) if (now[i] === '1' && was[i] !== '1') bang(c, i);
}
/* 'wear' of the server: w — the parts; set — exactly so (the repair), else the car this page drives keeps what is worse;
   fix: the part being mended, cost: so far (Ls), done: the work is over, whole: the body too, nothing is left of the dents */
export function wearMsg(c, m, mine, now) {
  const w = readWear(m.w), was = flats(c);
  if (m.set || !mine) setWear(c, w); else if (worsen(c, w) && flats(c) !== was) loosen(c, was);
  if (m.dmg != null) c.dmg = m.set ? +m.dmg : Math.max(c.dmg || 0, +m.dmg);
  if (m.whole) repairCar(c);
  if (m.fix != null) { c.fixAt = m.done ? 0 : now; c.fixPart = m.fix; if (m.set && c.wear && c.wear[RADIATOR] < 0.1) c.heat = 0; }
  if (!mine || m.fix == null) return;
  B.fix = m.done ? 0 : now; B.part = m.fix; B.cost = m.cost || 0; B.k = m.k || 0; B.was = m.done ? now : 0; B.done = m.whole ? 'Машина как новая' : 'Ремонт прерван'; B.told = JSON.stringify(packWear(c));
}
// the driver's page tells what its own drive broke: a second and a half apart, at once when he gets out (at)
export function tellWear(c, send, now, at = false) {
  if (c.land) { const was = flats(c); if (landWear(c, c.land) && flats(c) !== was) loosen(c, was); c.land = 0; }
  if (c.strike) { const was = flats(c); if (landWear(c, c.strike[1], c.strike[0]) && flats(c) !== was) loosen(c, was); c.strike = null; }   // a kerb
  if (!c.wear || repairing(now) || !(at || now - B.sent > 1500)) return;
  B.sent = now; const w = packWear(c), s = JSON.stringify(w); if (!w || s === B.told) return;
  B.told = s; send({ t: 'worn', w });
}
// the wear of a knock of this page's own is in c already (hurtCar of car-damage.js): only the bang of its tyres
export function tornTyres(c, was) { if (flats(c) !== was) loosen(c, was); }
export { flats };

/* ---------- the lamps and the hint ---------- */
const ICON = {
  [ENGINE]: 'M2 6h2V4.5h5V6h2l1.5 1.5H14v4h-1.5L11 13H5.5L4 11.5H2zM5 3h3',
  [RADIATOR]: 'M7 9V3.2a1.4 1.4 0 0 1 2.8 0V9a2.6 2.6 0 1 1-2.8 0zM12 4h2M12 6.5h2M1.5 13.5q1.6-1.3 3 0M11.5 13.5q1.5-1.3 3 0',
  [STEERING]: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM8 6.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8zM2.2 7.3 6.6 8M13.8 7.3 9.4 8M8 9.4V14',
  [BRAKES]: 'M8 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM3.2 3.4a6.5 6.5 0 0 0 0 9.2M12.8 3.4a6.5 6.5 0 0 1 0 9.2M8 5.8v2.7M8 10v.6',
  [TANK]: 'M3 13.5V3h6v10.5zM4.7 5h2.6M11 9.5c0-1 1.5-2.8 1.5-2.8S14 8.5 14 9.5a1.5 1.5 0 0 1-3 0z',
  [TYRE]: 'M4 12.5C2 9.5 2.3 5.8 4.3 3h7.4c2 2.8 2.3 6.5.3 9.5zM8 5v3.5M8 10.2v.6M3 14h10',
};
const row = document.createElement('span'); row.className = 'car-lamps';
row.innerHTML = Object.entries(ICON).map(([k, d]) => `<svg data-k="${k}" viewBox="0 0 16 16" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/></svg>`).join('');
const lamps = new Map([...row.children].map(e => [+e.dataset.k, e]));
const NAME = { [ENGINE]: 'мотор', [RADIATOR]: 'радиатор', [STEERING]: 'рулевое', [BRAKES]: 'тормоза', [TANK]: 'бак', [BODY]: 'кузов' };
const partName = i => NAME[i] || 'шины';
const DIRS = ['на север', 'на северо-восток', 'на восток', 'на юго-восток', 'на юг', 'на юго-запад', 'на запад', 'на северо-запад'];
const wayTo = c => {
  const s = nearestService(c.x, c.z); if (!s) return '';
  const k = Math.round(Math.atan2(s.x - c.x, -(s.z - c.z)) / (Math.PI / 4)) & 7;
  return ' · ' + s.name + ', ' + (s.d < 1000 ? Math.round(s.d / 10) * 10 + ' м' : (s.d / 1000).toFixed(1).replace('.', ',') + ' км') + ' ' + DIRS[k];
};
const lampOf = (c, k) => { const w = c.wear; if (k === TYRE) return w ? Math.max(...w.slice(TYRE)) : 0; const v = w ? Math.abs(w[k]) : 0; return k === RADIATOR ? Math.max(v, (c.heat || 0) > 0.6 ? c.heat : 0) : v; };
// the worst of it in words, and how bad (0…3)
function fault(c) {
  const w = c.wear; if (!w) return ['', 0];
  const n = w.slice(TYRE).filter(v => v > 0.5).length;
  if (engineDead(c)) return ['Мотор заглох: машина ползёт на стартере', 3];
  if (c.heat >= 1) return ['Мотор кипит: сбросьте газ', 3];
  if (n) return [n > 1 ? 'Пробито шин: ' + n : 'Пробита шина', 2];
  if (w[RADIATOR] > 0.45) return ['Радиатор пробит: мотор скоро закипит', 2];
  if (w[ENGINE] > 0.45) return ['Мотор работает с перебоями', 2];
  if (Math.abs(w[STEERING]) > 0.4) return ['Рулевое погнуто: тянет ' + (w[STEERING] > 0 ? 'влево' : 'вправо'), 2];
  if (w[TANK] > 0.3) return ['Бак течёт', 2];
  if (w[BRAKES] > 0.4) return ['Тормоза слабеют', 2];
  return Math.max(...w.map(Math.abs)) > 0.2 ? ['Машина повреждена', 1] : ['', 0];
}
// the lamps of the driven car for this frame; returns the hint under it (null: nothing to say)
export function wearTick(hud, c, now) {
  if (row.parentNode !== hud) hud.append(row);
  let any = false; const fix = repairing(now), job = fix && B.part >= 0 && B.part < BODY;   // the body has no lamp of its own
  for (const [k, e] of lamps) {
    const v = lampOf(c, k), st = v > 0.65 ? 'bad' : v > 0.15 ? 'mid' : ''; if (st) any = true;
    if (e.dataset.st !== st) e.dataset.st = st;
    e.classList.toggle('fix', fix && (B.part === k || (k === TYRE && B.part >= TYRE && B.part < BODY)));
  }
  row.hidden = !any && !job;
  if (fix) return B.part < 0 ? 'Заезд в бокс: мотор заглушён' : 'Ремонт: ' + partName(B.part) + ' ' + Math.round(100 * B.k) + ' % · ' + B.cost + ' Ls';
  if (now - B.was < 3000) return B.done + ' · ' + B.cost + ' Ls';
  if ((worn(c) || c.dmg > 0.005 || c.dents?.length) && Math.abs(c.v) < 5) {
    const s = serviceAt(c); if (s) return Math.abs(c.v) < REPAIR.still ? s.name + ': мастер идёт…' : s.name + ': остановитесь, ремонт ≈ ' + Math.max(1, estimate(c).cost) + ' Ls';
  }
  const [txt, bad] = fault(c); if (!txt) { B.hint = ''; B.bad = 0; return null; }
  if (txt !== B.hint) { if (bad >= B.bad || now - B.hintAt > 8000) B.hintAt = now; B.hint = txt; B.bad = bad; }   // said when it breaks and again now and then
  return (now - B.hintAt) % (bad > 2 ? 20000 : 45000) < 7000 ? txt + wayTo(c) : null;
}

/* ---------- the smoke, the flat tyres, the sounds ---------- */
const STEAM = [[0.84, 0.84, 0.83], [0.72, 0.72, 0.72]], SOOT = [[0.2, 0.2, 0.21], [0.34, 0.34, 0.35]];
function smoke(c, dt, puff) {
  if ((c.sub || 0) > 0.4) return;
  const E = c.wear ? c.wear[ENGINE] : 0, R = c.wear ? c.wear[RADIATOR] : 0, heat = c.heat || 0, on = c.driver && !engineDead(c);
  const black = E > 0.65, k = black ? (on ? 9 + 20 * (E - 0.65) : 4) : Math.max(on && R > 0.15 ? 1.5 + 8 * R : 0, 16 * Math.max(0, heat - 0.5)); if (!k) return;
  const S = CAR_SPEC[c.kind]; c.smokeN = (c.smokeN || 0) + dt * k;
  while (c.smokeN >= 1) {
    c.smokeN--;
    const [x, z] = toWorld(c, S.x1 - 0.75 + rnd(-0.25, 0.25), rnd(-0.3, 0.3)), y = c.y + S.belt + 0.05, col = black ? SOOT : STEAM;
    puff({ x, y, z, vx: rnd(-0.3, 0.3), vy: rnd(0.8, 1.6), vz: rnd(-0.3, 0.3), drag: 1.1, rise: black ? 0.7 : 0.5, wind: 1,
      life: rnd(1.6, 2.6) * (black ? 1.3 : 1), s0: 0.3, s1: rnd(1.6, 2.6) * (black ? 1.4 : 1), grow: 2, roll: rnd(0, 6.28), spin: rnd(-0.5, 0.5), c0: col[0], c1: col[1],
      op: black ? 0.5 : 0.28, fin: 0.06, fout: 0.4, frame: (Math.random() * 3) | 0, floor: y });
  }
}
// a car near this frame: its smoke, its flat tyres, the work on it in the bay
export function wearFx(c, dt, puff, now) {
  if (!c.g.visible) return;
  smoke(c, dt, puff);
  if (now - (c.fixAt || -1e9) < 700) bayFx(c, now);
  const w = c.wear, sp = Math.abs(c.v || 0); if (!w || sp < 1.2 || c.air) return;
  for (let i = 0; i < 4; i++) {
    if (w[TYRE + i] < 0.5) continue;
    const S = CAR_SPEC[c.kind], f = c.flap ??= [0, 0, 0, 0]; f[i] += sp * dt;
    const at = () => toWorld(c, (i < 2 ? 0.5 : -0.5) * S.wb, (i % 2 ? 0.5 : -0.5) * S.track);
    if (f[i] >= 2 * Math.PI * S.wheelR) {   // once a turn the torn rubber slaps the road
      f[i] = 0; const [x, z] = at(); sound(c, 'car-thud', { vol: Math.min(0.2, 0.05 + sp * 0.01), rate: 1.3 + rnd(0, 0.3), lp: 700 + sp * 40 }, 40, x, z);
    }
    if (sp > 9 && (c.paved ?? 1) > 0.5 && Math.random() < dt * Math.min(26, sp)) { const [x, z] = at(), fx = Math.sin(c.yaw) * Math.sign(c.v), fz = Math.cos(c.yaw) * Math.sign(c.v); ejectSpark(x, (c.wy ? c.wy[i] : c.y) + 0.05, z, fx * sp * 0.25 + rnd(-1, 1), rnd(0.6, 2.2), fz * sp * 0.25 + rnd(-1, 1)); }
  }
}
function sound(c, name, o, far, x = c.x, z = c.z) {
  const a = A(); if (!a) return false; const s = spotOf(x, c.y + 0.5, z); if (s.d > far) return false;
  try { return playSound(a.ctx, a.out, name, { ...o, vol: o.vol * (1 - s.d / far) ** 2, pan: s.pan }); } catch (e) { return false; }
}
// a burst of noise through a band: the bang of a tyre, the hiss of its air, the rattle of the wrench
let noise = null;
function burst(x, y, z, far, { f, q = 0.8, vol, dec, t0 = 0, rate = 1 }) {
  const a = A(); if (!a) return; const s = spotOf(x, y, z); if (s.d > far) return;
  try {
    const ctx = a.ctx, t = ctx.currentTime + t0;
    if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
    n.buffer = noise; n.playbackRate.value = rate; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; p.pan.value = Math.max(-1, Math.min(1, s.pan));
    g.gain.setValueAtTime(vol * (1 - s.d / far) ** 2, t); g.gain.exponentialRampToValueAtTime(0.0004, t + dec);
    n.connect(b); b.connect(g); g.connect(p); p.connect(a.out); n.start(t, Math.random() * 0.4); n.stop(t + dec + 0.05);
  } catch (e) {}
}
function bang(c, i) {
  const S = CAR_SPEC[c.kind], [x, z] = toWorld(c, (i < 2 ? 0.5 : -0.5) * S.wb, (i % 2 ? 0.5 : -0.5) * S.track);
  burst(x, c.y + 0.3, z, 90, { f: 520, vol: 0.9, dec: 0.09 }); burst(x, c.y + 0.3, z, 40, { f: 4200, q: 1.5, vol: 0.12, dec: 0.9, t0: 0.05 });
}
// the work in the bay: the rattle of the air wrench on the wheels, the taps under the bonnet, the sparks and the blows on the body
function bayFx(c, now) {
  const i = c.fixPart; if (i == null || i < 0 || now < (c.fixNext || 0)) return;
  const S = CAR_SPEC[c.kind];
  if (i >= TYRE && i < BODY) {
    const k = i - TYRE, [x, z] = toWorld(c, (k < 2 ? 0.5 : -0.5) * S.wb, (k % 2 ? 0.5 : -0.5) * S.track);
    for (let n = 0; n < 14; n++) burst(x, c.y + 0.4, z, 45, { f: 2300, q: 3, vol: 0.16, dec: 0.022, t0: n * 0.026 });
    c.fixNext = now + rnd(420, 620);
  } else if (i === BODY) {
    const lx = rnd(S.x0 + 0.2, S.x1 - 0.2), sd = Math.random() < 0.5 ? -1 : 1, [x, z] = toWorld(c, lx, sd * S.hw), y = c.y + rnd(0.4, S.belt);
    sound(c, 'car-knock', { vol: 0.14, rate: rnd(1.3, 1.7) }, 45, x, z);
    for (let n = 0; n < 7; n++) ejectSpark(x, y, z, rnd(-2.2, 2.2), rnd(0.5, 3), rnd(-2.2, 2.2));
    c.fixNext = now + rnd(180, 420);
  } else {
    const lx = i === TANK ? S.x0 + 0.5 : i === BRAKES ? 0 : S.x1 - 0.6, [x, z] = toWorld(c, lx, 0);
    for (let n = 0; n < 4; n++) burst(x, c.y + 0.7, z, 40, { f: 3100, q: 9, vol: 0.13, dec: 0.05, t0: n * 0.09 });   // the ratchet
    if (Math.random() < 0.4) burst(x, c.y + 0.7, z, 40, { f: 1700, q: 14, vol: 0.4, dec: 0.18, t0: 0.42 });   // a key dropped on the steel
    c.fixNext = now + rnd(480, 800);
  }
}

/* the services on the maps (STATE.mapOverlay of mp.js): on the full map always, on the minimap at the wheel; the nearest
   one of a broken car stays at the edge */
export function serviceMap(ctx, cx, cz, ppm, w, h, c) {
  const full = w > 400; if (!full && !c) return;
  const bad = c && fault(c)[1] > 1, near = bad ? nearestService(c.x, c.z) : null, blink = bad && performance.now() % 900 < 450;
  for (const s of serviceStops()) {
    let x = w / 2 + (s.x - cx) * ppm, y = h / 2 + (s.z - cz) * ppm; const own = near && s.x === near.x && s.z === near.z;
    if (own && !full) { const dx = x - w / 2, dy = y - h / 2, d = Math.hypot(dx, dy), R = w / 2 - 12; if (d > R) { x = w / 2 + dx / d * R; y = h / 2 + dy / d * R; } }
    if (x < 6 || y < 6 || x > w - 6 || y > h - 6) continue;
    ctx.fillStyle = own && blink ? '#ffb347' : '#2b5fa8'; ctx.strokeStyle = 'rgba(255, 255, 255, .9)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x - 6, y - 6, 12, 12, 3); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 3, y + 3); ctx.lineTo(x + 0.6, y - 0.6); ctx.stroke();   // a spanner
    ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x + 2, y - 2, 2.1, -0.2, Math.PI * 1.5 + 0.2); ctx.stroke(); ctx.lineCap = 'butt';
  }
}
