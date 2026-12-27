import * as THREE from 'three';
import { ERRORS } from '../core/errors.js';
import { $ } from '../core/env.js';
import { KEPT } from '../core/phone-cache.js';
import { loading } from './loading.js';
import { MEM, TOUCH } from '../render/device.js';
import { GPU, VIEW, camera, renderer } from '../render/renderer.js';
import { SHADERS, SHADER_LOG } from '../render/programs.js';
import { GFX, QUALITY, dayInfo, gfxState } from '../render/lighting.js';
import { vram } from '../render/vram.js';
import { buildingAt, waterAt } from '../world/data.js';
import { carAt } from '../world/car-hit.js';
import { pageFences } from '../world/fence-index.js';
import { groundH } from '../fortress/ground-height.js';
import { lazyLeft } from '../landmarks/lazy-tiles.js';
import { PERF, bottleneck, minutes } from '../game/perf.js';
import { P } from '../game/player.js';
import { NET } from '../game/net-clock.mjs';
import { MP, fighters } from '../game/mp.js';
import { carNow, driving, rideSpeed } from '../game/vehicles.js';
import { stormState } from '../game/storm.js';
import { CARS } from '../../server/combat.mjs';

/* ---------- the panel of F3 ----------
   What a screenshot has to tell so that a bug can be found from it without asking: what holds the frame rate, the
   memory, the settings of the graphics and the machine, where the camera stands and what is in the crosshair (the two
   make the same view again: tools/shots.js takes them), the state of the player and of the round, the connection, how
   long the page loaded and on what, the version of the page and its errors. Drawn four times a second with the rest of
   the HUD (hud.js), only while it is on (SET.perfHud 2: F3 or the «Графика» tab). Points are decimal, as the coordinates of the city are written in the code. */
const box = $('stFull'), rows = new Map();
function put(name, text, bad = false) {   // an empty text hides the row
  let r = rows.get(name);
  if (!r) {
    r = { k: document.createElement('b'), v: document.createElement('span'), text: null }; r.k.textContent = name; rows.set(name, r);
    box.append(r.k, r.v);
  }
  if (r.text === text) return;
  r.text = text; r.v.textContent = text; r.k.hidden = r.v.hidden = !text; r.v.classList.toggle('bad', bad);
}
const line = (...parts) => parts.filter(Boolean).map(s => s.replace(/ /g, '\u00a0')).join('\u00a0· ');   // a row breaks between its parts, not inside one
const size = b => (b >= 1e9 ? (b / 1073741824).toFixed(1) + ' ГБ' : Math.round(b / 1048576) + ' МБ');
const point = (x, y, z) => `x ${x.toFixed(1)}  z ${z.toFixed(1)}  y ${y.toFixed(1)}`;
const count = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + ' млн' : Math.round(n / 1000) + ' тыс.');

// «ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Laptop GPU (0x000025A2) Direct3D11 vs_5_0 ps_5_0, D3D11)» → the card and what draws on it
function cardName(s) {
  const m = /^ANGLE \([^,]*, (.*)\)$/.exec(s), t = (m ? m[1] : s).replace(/ \(0x[0-9a-f]+\)/i, '').replace(/^ANGLE Metal Renderer: /, 'Metal ');
  return t.replace(/ (Direct3D\d+)\b.*$/, ' ($1)').replace(/, (Unspecified Version|OpenGL.*|D3D.*)$/, '').slice(0, 70);
}
function browserName(ua = navigator.userAgent) {
  for (const [key, name] of [['YaBrowser', 'Яндекс'], ['Edg', 'Edge'], ['OPR', 'Opera'], ['Firefox', 'Firefox'], ['Chrome', 'Chrome'], ['Version', 'Safari']]) {
    const m = new RegExp(key + '/(\\d+)').exec(ua); if (m) return name + ' ' + m[1];
  }
  return '';
}
const machine = line(cardName(GPU), browserName(), navigator.hardwareConcurrency ? 'потоков CPU ' + navigator.hardwareConcurrency : '', MEM ? 'ОЗУ ' + (MEM >= 8 ? 'от 8' : MEM) + ' ГБ' : '');
// the version of the page: written into index.html by the build (vite.config.mjs) — the commit, its pull request, its time
const build = (() => {
  const m = document.querySelector('meta[name="build"]'), [commit, pr, at] = m ? m.content.split(' ') : [];
  if (!commit) return 'без сборки';
  return line(pr !== '-' ? 'PR ' + pr : '', commit, new Date(at * 1000).toLocaleString('ru', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }));
})();

/* What the middle of the screen looks at: a house, a fence, a parked car, water, the ground — and where. The look is
   followed in steps that grow with the distance, the last one is halved down to centimetres. Trees, people and small
   things are not known to it. */
const D = new THREE.Vector3(), FAR = 1500, NAMES = ['земля', 'дом', 'машина'];
function aim() {
  camera.getWorldDirection(D); const o = camera.position;
  const at = t => {   // −1: the way is free
    const x = o.x + D.x * t, y = o.y + D.y * t, z = o.z + D.z * t, g = groundH(x, z, y); if (y < g) return 0;
    const b = buildingAt(x, z, y); if (b && y < (b.y ?? g + (b.top || 12))) return 1;
    return t < 200 && carAt(x, y, z) ? 2 : -1;
  };
  let a = 0.3, t = 0.3, hit = at(t);
  while (hit < 0 && t < FAR) { a = t; t += 0.25 + t * 0.012; hit = at(t); }
  if (hit >= 0) for (let i = 0; i < 8; i++) { const m = (a + t) / 2, h = at(m); if (h >= 0) { t = m; hit = h; } else a = m; }
  const fence = pageFences().hits([o.x, o.y, o.z], [D.x, D.y, D.z], Math.min(t, FAR))[0];
  if (fence) t = fence.t; else if (hit < 0) return 'небо';
  const x = o.x + D.x * t, y = o.y + D.y * t, z = o.z + D.z * t;
  return `${fence ? 'забор' : hit === 0 && waterAt(x, z) ? 'вода' : NAMES[hit]} в ${t.toFixed(1)} м: ${point(x, y, z)}`;
}
function doing() {
  if (MP.dead) return MP.specMode === 2 ? 'убит, свободный полёт' : 'убит, смотрит ' + (MP.specMode ? 'из-за спины' : 'глазами') + ' другого';
  if (driving()) {
    const c = carNow(), v = c ? c.v : rideSpeed() || 0;
    return line(c ? 'за рулём: ' + (CARS.find(k => k.key === c.kind) || { name: c.kind }).name : 'пассажир', Math.round(Math.abs(v) * 3.6) + ' км/ч');
  }
  return (P.swim ? 'плывёт' : P.lad ? 'на лестнице' : P.crouch ? 'присел' : 'пешком') + ' ' + Math.hypot(P.vx, P.vz).toFixed(1) + ' м/с';
}
const PX = new THREE.Vector2();
function minuteLine(detail = false) {
  const show = m => {
    const fps = minutes.fps(m);
    if (fps === null) return MP.started ? '…' : 'нет замера';
    const mode = ['', 'выкл.', 'вкл.', 'менялось'][m.modes];
    return fps.toFixed(1) + (detail ? ' FPS (увеличение ' + mode + ')' : '');
  };
  return line('1-я мин ' + show(minutes.first), '5-я мин ' + show(minutes.fifth));
}
function debugPanel() {
  const p = PERF, g = gfxState(), v = vram(), js = performance.memory && performance.memory.usedJSHeapSize, c = camera.position, day = dayInfo();
  put('Кадр', line(p.fps + ' кадр/с', p.ms.toFixed(1) + ' мс', 'худший ' + Math.round(p.worst) + ' мс', `рывков ${p.slow} за 10 с`), p.slow > 0);
  if (minutes) put('FPS', minuteLine());
  put('Упор', line(bottleneck(p, GFX.fps) || 'не процессор', 'GPU ' + (p.gpuSeen ? p.gpu.toFixed(1) + ' мс' : 'н/д'), `CPU ${p.cpu.toFixed(1)} мс (рисование ${p.draw.toFixed(1)}${p.pick ? ', из них отбор ' + p.pick.toFixed(1) : ''}; достройка ${p.build.toFixed(1)})`));
  put('Сцена', line(p.calls + ' вызовов', count(p.tris) + ' треугольников', lazyLeft() ? 'достраивается ' + lazyLeft() : ''));
  put('Память', line(`видео ≈ ${size(v.tex + v.buf)} (картинки ${size(v.tex)})`, js ? 'вкладка ≈ ' + size(js) : ''));
  renderer.getDrawingBufferSize(PX);
  const own = Object.entries(g.own).map(([k, w]) => k + '=' + w).join(' ');
  const resolution = (VIEW.upscale ? `${VIEW.w}×${VIEW.h} → ` : '') + `${PX.x}×${PX.y}`;
  put('Графика', line(QUALITY[g.qi].name + (own ? ` (${own})` : ''), resolution, GFX.msaa ? `MSAA ${GFX.msaa}×` : 'без MSAA', GFX.shadow ? 'тени ' + GFX.shadow : 'без теней', `видно ${Math.round(GFX.far)} м`));
  put('Устройство', machine);
  const deg = ((-camera.rotation.y * 180 / Math.PI) % 360 + 360) % 360;
  put('Камера', line(point(c.x, c.y, c.z), (c.y - groundH(c.x, c.z, c.y)).toFixed(1) + ' м над землёй', `курс ${deg.toFixed(0)}° наклон ${(camera.rotation.x * 180 / Math.PI).toFixed(0)}°`, `обзор ${camera.fov.toFixed(0)}°`));
  put('Прицел', aim());
  const f = fighters();
  put('Игра', line(day.clock || day.name, stormState.on ? 'шторм' : '', doing(), `людей ${f.people}, ботов ${f.bots}, видно ${f.seen}`));
  const spread = MP.rtts.length ? Math.round(Math.max(...MP.rtts) - Math.min(...MP.rtts)) : 0;
  put('Сеть', line(MP.server, `пинг ${MP.rtt} мс (разброс ${spread})`, `${p.snaps} снимков/с`, `пауза до ${Math.round(p.gap)} мс`, NET.delay ? `другие с задержкой ${NET.delay} мс` : '', p.kbs.toFixed(0) + ' КБ/с'));
  const load = loading.times(), sec = ms => (ms / 1000).toFixed(1);
  put('Загрузка', load.whole ? line(sec(load.whole) + ' с', ...[...load.steps].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, ms]) => `${name} ${sec(ms)}`), KEPT.asked ? `из памяти телефона ${KEPT.given} из ${KEPT.asked} первых файлов` : '') : '');
  if (TOUCH && load.whole) put('Шейдеры', line(`${SHADERS.early} из ${SHADERS.all} собраны во время стройки`, SHADERS.left ? `${SHADERS.left} ждали очереди` : '', `страница стояла ${sec(SHADERS.wait)} с`));
  put('Версия', line(build, `открыта ${Math.round(performance.now() / 60000)} мин`));
  put('Ошибки', ERRORS.n ? ERRORS.n + ', последняя: ' + ERRORS.last : '', true);
}

// the long parts of the steps, so that a report from a phone tells what to shorten next
function insides() {
  const by = new Map(); for (const [step, part, ms] of loading.times().parts) if (ms >= 400) by.set(step, [...by.get(step) || [], `${part} ${(ms / 1000).toFixed(1)}`]);
  const slow = [...SHADER_LOG.list].sort((a, b) => b[1] - a[1]).filter(e => e[1] >= 400).slice(0, 12), out = !SHADER_LOG.busy ? [] : [line(`Очередь шейдеров — занята ${(SHADER_LOG.busy / 1000).toFixed(1)} с, дольше всего`, ...slow.map(([n, ms]) => `${n} ${(ms / 1000).toFixed(1)}`))];
  return by.size ? ['Внутри шагов, с — ' + [...by].map(([step, l]) => `${step}: ${l.join(', ')}`).join(' · '), ...out] : out;
}

// Refresh even if F3 is off. Keep raw error messages (which can include URLs) on the player's screen.
function debugReport() {
  debugPanel();
  const out = [MP.started ? 'DPILS · бой' : 'DPILS · лобби'];
  for (const [name, row] of rows) {
    if (!row.text) continue;
    if (name === 'FPS') out.push((MP.started ? 'Бой' : 'Последний бой') + ' — ' + minuteLine(true));
    else if (name === 'Ошибки') out.push('Ошибки — ' + ERRORS.n);
    else out.push(name + ' — ' + row.text);
    if (name === 'Загрузка') out.push('Шаги загрузки, с (в скобках паузы) — ' + loading.times().steps.map(([step, ms, aside]) => `${step} ${(ms / 1000).toFixed(1)}` + (aside > 100 ? ` (${(aside / 1000).toFixed(1)})` : '')).join(' · '), ...insides());
  }
  return out.join('\n').replace(/\u00a0/g, ' ');
}

export { debugPanel, debugReport };
