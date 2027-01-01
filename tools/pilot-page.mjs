/* What tools/pilot.mjs runs in the page. Each function is sent there as its text: nothing from outside it. */

/* The hands of the autopilot: the keys and the mouse of a player, through the very handlers of the game (src/game/input.js,
   mp.js, vehicles.js). It never touches P: the body runs, brakes, climbs and hits the walls by the physics of the game, and the
   server sees an ordinary player. tools/pilot.mjs tells ten times a second where to go and whom to shoot at (__pilot.set); what
   the hands do with it is decided here, every frame:
     set({ path: [[x, z], …], aim: { x, y, z, vx, vz } | null, car: bool, look: bool, sprint: bool })
     doing(ms)   what he did lately, for the list of the late frames
     n           what he has done so far: shots, grenades, jumps, metres, radians of the turns; struck, taken: how often he was hit and the health it cost */
export function hands() {
  const C = window.__city, P = C.P, MP = C.MP, S = C.STATE, view = document.getElementById('view'), cam = C.camera;
  window.__pilot?.stop();
  const down = new Map(), n = { way: 0, turn: 0, jumps: 0, triggers: 0, nades: 0, reloads: 0, aimed: 0, stuck: 0, keys: 0, struck: 0, taken: 0 }, log = [];
  let on = true, O = { path: [], aim: null }, seenAim = 0, last = 0, rx = 0, ry = 0, fire = false, sight = false, busy = 0, at = 0, slow = 0, back = 0, side = 1, flick = 0, from = 0, was = 0, head = null, px = P.x, pz = P.z, nade = null, nextNade = 0, nextJump = 0, nextSight = 0, hp = MP.hp;
  const note = w => { log.push([performance.now(), w]); if (log.length > 60) log.shift(); };
  const key = (code, v) => window.dispatchEvent(new KeyboardEvent(v ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true }));
  // held down or let go; a real key held repeats itself, and so the game has it again after the window lost the focus
  const hold = (code, v) => { const t = performance.now(), d = down.get(code); if (v && (d === undefined || t - d > 400)) { if (d === undefined) n.keys++; down.set(code, t); key(code, true); } else if (!v && d !== undefined) { down.delete(code); key(code, false); } };
  const tap = (code, w) => { key(code, true); setTimeout(() => key(code, false), 60); n.keys++; if (w) note(w); };
  const button = (b, v) => view.dispatchEvent(new MouseEvent(v ? 'mousedown' : 'mouseup', { button: b, buttons: v ? 1 << b : 0, bubbles: true, cancelable: true }));
  const trigger = v => { if (v === fire) return; fire = v; button(0, v); if (v) { n.triggers++; note('выстрел'); } };
  const sights = v => { if (v === sight) return; sight = v; button(2, v); if (v) { n.aimed++; note('прицел'); } };
  const turn = a => Math.atan2(Math.sin(a), Math.cos(a));
  // the mouse: so many radians, in whole points as the system gives them, the rest kept for the next frame
  function mouse(dyaw, dpitch) {
    const k = 0.0023 * cam.fov / 66 * (S.aimK || 1), x = -dyaw / k + rx, y = -dpitch / k + ry, mx = Math.round(x), my = Math.round(y); rx = x - mx; ry = y - my; n.turn += Math.abs(dyaw);
    if (mx || my) view.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', isPrimary: true, movementX: mx, movementY: my, bubbles: true, cancelable: true }));
  }
  const allUp = () => { for (const c of [...down.keys()]) hold(c, false); trigger(false); sights(false); };
  // the points behind him are dropped; the one he goes to
  function next(reach) { const p = O.path; while (p.length > 1 && Math.hypot(p[0][0] - P.x, p[0][1] - P.z) < reach) p.shift(); return p[0]; }

  function walk(t, dt) {
    const to = next(1.6), dist = to ? Math.hypot(to[0] - P.x, to[1] - P.z) : 0, dir = to && dist > 0.8 ? Math.atan2(P.x - to[0], P.z - to[1]) : null;
    const A = O.aim && t - seenAim < 500 ? O.aim : null, lead = (t - seenAim) / 1000 + 0.05;
    // the view: on the foe, else along the way, thrown about as in a fight: a flick of 90 to 180° every 1.3 s
    let yaw = P.yaw, pitch = 0, err = 9, far = 0, rate = 12;
    if (nade) { yaw = nade.yaw; pitch = nade.pitch; } else if (A) {
      const ax = A.x + A.vx * lead - P.x, az = A.z + A.vz * lead - P.z, ay = A.y - P.y; far = Math.hypot(ax, az); yaw = Math.atan2(-ax, -az) + 0.012 * Math.sin(t / 170); pitch = Math.atan2(ay, far) + 0.01 * Math.sin(t / 230); rate = 20;
    } else if (dir !== null || head !== null) {
      if (dir !== null) head = dir; const turns = [0, 2.2, -1.6, 3.14, 0.4, -2.6, 1.5], k = Math.floor((t - at) / 1300), to1 = O.look === false ? 0 : turns[k % turns.length]; if (k !== flick) { flick = k; from = was; }
      const f = Math.min(1, ((t - at) / 1300 - k) * 1300 / 200); was = from + (to1 - from) * f * f * (3 - 2 * f); yaw = head + was + 0.2 * Math.sin(t / 200); pitch = 0.08 * Math.sin(t / 330); rate = 24;
    }
    const dy = turn(yaw - P.yaw), dp = pitch - P.pitch, max = rate * dt, g = 1 - Math.exp(-dt * 22); err = Math.hypot(dy, dp);
    mouse(Math.max(-max, Math.min(max, dy * g)), Math.max(-max, Math.min(max, dp * g)));
    // the legs: the keys that carry him along the way, whichever way he looks; face to face he goes round the foe
    const close = A && far < 9; let go = dir; if (A && (dir === null || close)) go = Math.atan2(P.x - A.x, P.z - A.z) + (Math.floor(t / 900) % 2 ? 1.4 : -1.4);
    if (slow > 0.5) { go = (go ?? P.yaw) + side * 1.2; if (slow > 1.3) { side = -side; slow = 0; n.stuck++; } }
    const r = go === null ? null : turn(go - P.yaw), f = r === null ? 0 : Math.cos(r), s = r === null ? 0 : -Math.sin(r);   // s: to the right
    hold('KeyW', f > 0.38); hold('KeyS', f < -0.38); hold('KeyD', s > 0.38); hold('KeyA', s < -0.38); hold('ShiftLeft', go !== null && O.sprint !== false && !sight);
    const v = Math.hypot(P.vx || 0, P.vz || 0); slow = go !== null && !P.vault && v < 1.2 ? slow + dt : Math.max(0, slow - dt * 2);
    if (go !== null && t > nextJump && (slow > 0.25 || v > 5)) { nextJump = t + (slow > 0.25 ? 500 : 3500 + 3000 * Math.random()); tap('Space', 'прыжок'); n.jumps++; }
    if (!O.fight) { trigger(false); return; }
    // the hands
    if (nade) {   // G, the look up at the arc, the button held, let go
      const q = t - nade.t; if (!nade.took) { nade.took = true; trigger(false); sights(false); tap(nade.key, 'граната в руке'); } else if (q > 450 && !nade.wound) { nade.wound = true; button(0, true); } else if (q > 450 + nade.ms) { button(0, false); note('бросок'); n.nades++; nade = null; nextNade = t + 6000 + 4000 * Math.random(); busy = t + 700; }
      return;
    }
    const w = MP.weapon, left = MP.ammo[w], dry = left <= 0 && !(MP.reserve[w] > 0);
    if (A && far > 14 && far < 42 && t > nextNade && t > busy && MP.nades + MP.smokes + MP.napalms > 0) { nade = { t, key: MP.nades ? 'KeyG' : MP.smokes ? 'KeyB' : 'KeyN', yaw: P.yaw + dy, pitch: 0.35, ms: 250 + far * 14 }; return; }
    if (A && far > 22 && t > nextSight && !sight) { sights(true); nextSight = t + 4000; } else if (sight && (!A || t > nextSight - 1500)) sights(false);
    if (t < busy || MP.reloadAt) { trigger(false); return; }
    if (dry) { trigger(false); const o = MP.loadout.find(i => i != null && i !== w && MP.ammo[i] + MP.reserve[i] > 0); if (o !== undefined) { tap('Digit' + (o + 1), 'смена оружия'); busy = t + 900; } return; }
    if (left <= 0 || !A && left < 12) { trigger(false); tap('KeyR', 'перезарядка'); n.reloads++; busy = t + 400; return; }
    const auto = ![1, 2, 3].includes(w); trigger(!!A && far < 110 && err < 0.05 + 0.5 / Math.max(4, far) && (auto ? t % 1100 < 800 : t % 320 < 90));
  }

  function drive(t, dt) {
    const v = Math.hypot(P.x - px, P.z - pz) / Math.max(dt, 1e-3); O.v = O.v === undefined ? v : O.v + (v - O.v) * Math.min(1, dt * 8);
    if (O.v > 1.5 && Math.hypot(P.x - px, P.z - pz) > 0.01) { const a = Math.atan2(px - P.x, pz - P.z) + (back > t ? Math.PI : 0); head = head === null ? a : head + turn(a - head) * Math.min(1, dt * 12); }
    if (head === null) head = P.yaw;
    const ahead = Math.max(5, O.v * 0.75), to = next(ahead) || [P.x, P.z], e = turn(Math.atan2(P.x - to[0], P.z - to[1]) - head);   // to the left is positive
    // how the road bends over the way the brakes need: the sharper, the slower
    let bend = 0, l = 0, a0 = head, q = [P.x, P.z]; for (const w of O.path) { const d = Math.hypot(w[0] - q[0], w[1] - q[1]); if (d > 1) { const a = Math.atan2(q[0] - w[0], q[1] - w[1]); bend += Math.abs(turn(a - a0)); a0 = a; } l += d; q = w; if (l > 12 + O.v * 1.8) break; }
    const most = O.path.length < 2 ? 0 : Math.max(5, Math.min(O.fast || 24, 27 / (0.55 + bend * 1.5)));
    if (back > t) { hold('KeyW', false); hold('KeyS', true); hold('KeyA', e < 0); hold('KeyD', e > 0); } else {
      const k = Math.min(1, Math.abs(e) * 3.2), on1 = k > 0.12 && (t % 120) / 120 < k;   // the wheel by taps, as a key allows
      hold('KeyS', O.v > most + 3); hold('KeyW', O.v < most && !(O.v > most + 3)); hold('KeyA', on1 && e > 0); hold('KeyD', on1 && e < 0);
      slow = O.v < 0.8 && most > 0 ? slow + dt : 0; if (slow > 1.6) { slow = 0; back = t + 1300; n.stuck++; note('сдаёт назад'); if (n.stuck % 3 === 0) tap('KeyR', 'выручает машину'); }
    }
    hold('ShiftLeft', false); const k = Math.floor((t - at) / 2600), to1 = O.look === false ? 0 : [0, 0, 1.2, 0, -1.4, 0][k % 6]; if (k !== flick) { flick = k; if (to1) mouse(to1, 0); }   // a look aside now and then: the camera comes back by itself
  }

  const step = () => {
    if (!on) return; requestAnimationFrame(step); const t = performance.now(), dt = Math.min(0.1, (t - last) / 1000); last = t; if (!dt) return;
    if (S.mpDead || MP.dead) { if (hp > 0) { n.taken += hp; hp = 0; n.struck++; } if (down.size || fire || sight) allUp(); nade = null; slow = 0; head = null; px = P.x; pz = P.z; nextNade = t + 4000; return; }
    const d = Math.hypot(P.x - px, P.z - pz); if (d < 5) n.way += d; if (MP.hp < hp) { n.struck++; n.taken += hp - MP.hp; note('попали в игрока'); } hp = MP.hp;
    (O.car ? drive : walk)(t, dt); px = P.x; pz = P.z;
  };
  const back0 = () => { for (const c of down.keys()) down.set(c, 0); }; window.addEventListener('focus', back0);
  at = last = performance.now(); nextJump = at + 2500; nextNade = at + 3500; nextSight = at + 2000;
  window.__pilot = { n, set(o) { if (o.car !== O.car) { allUp(); head = null; slow = 0; } O = { ...O, ...o }; if (o.aim) seenAim = performance.now(); }, doing(ms = 350) { const t = performance.now(); return [...new Set(log.filter(l => t - l[0] < ms).map(l => l[1]))].join(', '); }, note, stop() { on = false; allUp(); window.removeEventListener('focus', back0); } };
  requestAnimationFrame(step);
}

/* Every frame from now on, into window.__rec, until take() is called: when it came after the one before, the work of the processor and of
   the card, the calls; of the late ones what was going on. A frame counts when the game has drawn it: a tick of the screen may pass without one */
export function recorder(limit) {
  const C = window.__city, F = C.PERF, S = C.STATE, gap = [], cpu = [], gpu = [], calls = [], tris = [], late = [], long = [], marks = [], dark = { frames: 0, longest: 0, late: [] }, cover = document.getElementById('mpCover'); let on = true, no = F.frames, told = F.cards, last = 0, progs = C.renderer.info.programs.length, mark = '', before = '';
  const t0 = performance.now(), p0 = progs, heap0 = performance.memory?.usedJSHeapSize || 0; let heap = heap0;
  let watch = null; try { watch = new PerformanceObserver(l => { for (const e of l.getEntries()) { const s = [...(e.scripts || [])].sort((a, b) => b.duration - a.duration)[0]; long.push({ at: +((e.startTime - t0) / 1000).toFixed(2), ms: Math.round(e.duration), block: Math.round(e.blockingDuration || 0), by: s ? `${s.invoker || s.sourceFunctionName || ''} ${Math.round(s.duration)}` : '' }); } }); watch.observe({ type: 'long-animation-frame' }); } catch (e) { /* not in this browser */ }
  const over = () => (cover && !cover.hidden && !cover.classList.contains('out') ? 'темно' : S.mpDead ? 'смерть' : '');
  const step = now => {
    if (!on) return; requestAnimationFrame(step); if (told !== F.cards) { told = F.cards; gpu.push(F.card); } if (no === F.frames) return; no = F.frames;
    const d = last ? now - last : 0, o = over(), n = C.renderer.info.programs.length, doing = window.__pilot?.doing(Math.max(350, d + 100)) || ''; last = now; if (!d) return;
    if (o === 'темно' || before === 'темно') { dark.frames++; dark.longest = Math.max(dark.longest, Math.round(d)); if (d > limit) dark.late.push([+((now - t0) / 1000).toFixed(1), Math.round(d)]); } else { gap.push(+d.toFixed(2)); cpu.push(+F.last.toFixed(2)); calls.push(F.calls); tris.push(F.tris); }
    if (d > limit) late.push({ at: +((now - t0) / 1000).toFixed(2), ms: Math.round(d), cpu: Math.round(F.last), built: n - progs, x: Math.round(C.P.x), z: Math.round(C.P.z), doing: [mark, o || (before && 'после: ' + before), doing].filter(Boolean).join(' · ') });
    progs = n; before = o; if (!(gap.length % 60)) heap = Math.max(heap, performance.memory?.usedJSHeapSize || 0);
  }; requestAnimationFrame(step);
  window.__rec = { mark(m) { mark = m; marks.push([m, gap.length, +((performance.now() - t0) / 1000).toFixed(1)]); }, take() { on = false; watch?.disconnect(); return { began: Math.round(performance.timeOrigin + t0), sec: +((performance.now() - t0) / 1000).toFixed(1), gap, cpu, gpu, calls, tris, late, long, marks, dark, programs: [p0, C.renderer.info.programs.length], heap: [heap0, heap], vram: C.vram?.() || null, level: C.GFX.name, clock: C.dayInfo().clock, size: [C.renderer.domElement.width, C.renderer.domElement.height], dpr: devicePixelRatio, hidden: document.hidden }; } };
}

/* The time between two ticks of the screen with nothing drawn: what the frames are held against */
export async function tick() {
  const S = window.__city.STATE, was = S.still, gaps = []; let last = 0; S.still = true;
  try { for (let i = 0; i < 30; i++) { const now = await new Promise(requestAnimationFrame); if (i > 6) gaps.push(now - last); last = now; } } finally { S.still = was; }
  return gaps.sort((a, b) => a - b)[gaps.length >> 1];
}
