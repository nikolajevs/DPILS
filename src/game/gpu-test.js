import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { onAway } from '../core/away.js';
import { GPU, U, VIEW, camera, renderer } from '../render/renderer.js';
import { GFX, dayInfo } from '../render/lighting.js';
import { ORDER } from '../render/order.js';
import { OCC } from '../render/occlusion.js';
import { PACE, gpuBehind, gpuOk } from '../render/gputime.js';
import { TOUCH } from '../render/device.js';
import { UNITS } from '../render/units.js';
import { PP } from '../render/post.js';
import { hurry, lazyLeft } from '../landmarks/lazy-tiles.js';
import { PERF } from './perf.js';
import { ask } from './quiet.js';
import { closeSettings } from './settings.js';
import { debugReport } from '../ui/debug-panel.js';

/* ---------- what holds the video card ----------
   A phone does not say how long its video card worked (no timer queries in its browser), only how long the frame took.
   So the page finds it out by leaving things out: it draws the same view without one part, then without another, and the
   time that goes away is the time the part took. Fewer points against all of them tells the work of the points; the same
   calls with one triangle each, the work of the vertices. The light of the street lamps is the dearest thing a point of
   the screen asks for at night, so it has a row of its own; so have the rooms of the houses, drawn whole as before
   (src/render/openings.mjs), and the queue before the card (paceFull, src/render/gputime.js).
   Beside the time of a frame stands how long the card was still at it after the last call (gputime.js): nearly nothing
   says that the processor holds the frame, nearly the whole of it, the card.
   A frame of a phone jumps by a third from one second to the next (the fight, the heat, the city still being built). So
   every part is left out for a few frames only, in several rounds, and is held against the picture drawn as usual in
   the same round; the table says how far the rounds were apart. The first try (one long turn for each part, 2026-12-26)
   had 120 to 242 ms for the very same picture.
   Only drawn frames count: a tick of the screen that passes without one (paceFull) is none. The first table with the
   queue held short took them for frames and said 30 ms for a picture of 95 (2026-12-27).
   The houses near the eye are finished first (settle): their building takes the processor and the bus to the card, and the
   table of a player who had just come was of that, not of the picture.
   A hot phone runs slower, by a third or by half. So each round begins with a fixed piece of work for the processor and one
   for the card (probe): two tables are held against each other by them.
   The server protects the player for that time (quiet.js): the bots shot him before the table was there. The protection
   ends with the table closed, a step or a shot.
   A computer's browser does time the card (gpuOk), and its screen shows no frame sooner than its own tick, so the time from
   frame to frame says nothing there: every part is held against the usual picture by the work of the card and of the
   processor (CARD). Two of its rows put back what the page did before 2026-12-27: the order of the draws, the places of the
   pictures.
   Started from the «Графика» tab (src/game/gfx-panel.js) in a fight; the result is a table to copy or to photograph. */
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const html = document.documentElement;
const css = name => on => html.classList.toggle(name, on);
const without = part => on => { ORDER.without = on ? part : ''; };
// The points: the scene is drawn into a corner of its target, everything else about the frame stays (the calls, the vertices)
const points = k => on => { const t = PP.rt; if (t) t.viewport.set(0, 0, Math.max(1, Math.round(t.width * (on ? k : 1))), Math.max(1, Math.round(t.height * (on ? k : 1)))); };
/* The calls of the city go through here while the page is measured: they are counted, and may go out with one triangle in
   each range (lean). */
let lean = false, ranges = 0, ones = new Int32Array(0);
function watch() {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_multi_draw'), own = gl.drawElements; if (!ext) return () => {};
  const many = ext.multiDrawElementsWEBGL, put = value => Object.defineProperty(ext, 'multiDrawElementsWEBGL', { value, configurable: true, writable: true });
  put(function (mode, counts, from, type, starts, at, n) {
    ranges += n;
    if (!lean) return many.call(ext, mode, counts, from, type, starts, at, n);
    if (ones.length < n) ones = new Int32Array(n + 1024).fill(3);
    many.call(ext, mode, ones, 0, type, starts, at, n);
  });
  gl.drawElements = function (mode, count, type, at) { own.call(gl, mode, lean ? Math.min(count, 3) : count, type, at); };
  return () => { delete gl.drawElements; put(many); lean = false; };
}
// The light of the street lamps, by its strength (src/world/lamp-light.js); by day it is 0 and the row says nothing
let lamps = 0;
const noLamps = on => { const v = U.uLampOn.value; if (on) { lamps = v.x; v.x = 0; } else v.x = lamps; };
const CARD = gpuOk && !TOUCH;
const PARTS = [
  ['без интерфейса', css('gpu-bare')],
  ['в 4 раза меньше точек', points(0.5)],
  ['вызовы без треугольников', on => { lean = on; }],
  ...(CARD ? [['порядок кадра, как раньше', on => { ORDER.off = on; }], ['текстуры на местах, как раньше', on => { UNITS.off = on; }]] :
    [['очередь кадров, как раньше', on => { PACE.off = on; }], ['все комнаты домов', on => { OCC.whole = on; }]]),
  ['без света фонарей', noLamps],
  ['без домов и деревьев', without('solid')],
  ['без листвы и решёток', without('pierced')],
  ['без земли', without('ground')],
  ['без рук и оружия', without('hand')],
  ['пустой город', without('all')],
  ['кадр не рисуется', on => { STATE.still = on; }]
];
const ROUNDS = 3, EVERY = 3;                     // the usual picture before every third part and at the end of a round
const SKIP = CARD ? 8 : 3, TAKE = 8, SPAN = 600;            // frames under way that pass (what the card says of a frame comes some frames later); frames taken, and for so many ms at least
let running = false, stop = null;
onAway(() => { if (stop) stop(); });

const mid = a => { const b = [...a].sort((x, y) => x - y), n = b.length; return n ? (b[(n - 1) >> 1] + b[n >> 1]) / 2 : 0; };
/* The mean without the longest eighth (a hitch is no part of the picture). Not the middle one: a screen shows a frame
   after 50 or after 67 ms and never between, so the middle frame said 17 ms or nothing of every part. */
const mean = a => { const b = [...a].sort((x, y) => x - y), n = b.length - (b.length >> 3); let s = 0; for (let i = 0; i < n; i++) s += b[i]; return n ? s / n : 0; };
// the frames drawn now: the time from one to the next, the work of the processor in each and of the card (CARD: all of it, else what was left after the processor)
const measure = () => new Promise(done => {
  let seen = 0, from = 0, last = 0, no = PERF.frames, at = performance.now(); const ms = [], cpu = [], gpu = []; let told = PERF.cards; if (!CARD) gpuBehind(v => { if (from) gpu.push(v); });
  const step = now => {
    if (told !== PERF.cards) { told = PERF.cards; if (CARD && from) gpu.push(PERF.card); }
    if (no !== PERF.frames) { no = PERF.frames; at = now; if (++seen > SKIP) { if (from) { ms.push(now - last); cpu.push(PERF.last); } else from = now; last = now; } }
    else if (now - at > 5000) stop?.();   // nothing is drawn (the map is open)
    if (running && (ms.length < TAKE || now - from < SPAN)) requestAnimationFrame(step); else { gpuBehind(null); done({ ms: mean(ms), cpu: mean(cpu), gpu: mean(gpu), frames: seen }); }
  };
  requestAnimationFrame(step);
});
// the houses near the eye, as fast as they go, for WAIT ms at most: the protection does not last for ever
const WAIT = 25000;
async function settle(box) {
  const until = performance.now() + WAIT; hurry(true);
  try { for (let calm = 0; running && calm < 5 && performance.now() < until;) { const n = lazyLeft(); calm = n ? 0 : calm + 1; box.textContent = `Проверка видеокарты: достраиваю дома рядом${n ? `, осталось ${n}` : ''}. Стойте на месте`; await new Promise(r => setTimeout(r, 100)); } }
  finally { hurry(false); }
}
/* The same work each time: → [ms of the processor, ms of the card]. The processor counts to a number; the card fills a small
   picture with a long sum, and a point of it is read back: the page waits until it is there. */
const SUMS = 6e6, SIDE = 256;
let kit = null;
function probe() {
  if (!kit) {
    const mat = new THREE.ShaderMaterial({ uniforms: { n: { value: 1200 } }, depthTest: false, depthWrite: false, vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: 'uniform int n; void main() { vec4 v = gl_FragCoord.xyxy * 0.01; for ( int i = 0; i < n; i ++ ) v = fract( v.yzwx * v + vec4( 0.13, 0.29, 0.41, 0.57 ) ); gl_FragColor = v; }' });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; kit = { mat, quad, scene: new THREE.Scene().add(quad), eye: new THREE.Camera(), to: new THREE.WebGLRenderTarget(SIDE, SIDE, { depthBuffer: false }), out: new Uint8Array(4) };
  }
  const { scene, eye, to, out } = kit, was = renderer.getRenderTarget(), auto = renderer.info.autoReset, draw = () => { renderer.setRenderTarget(to); renderer.render(scene, eye); renderer.readRenderTargetPixels(to, 0, 0, 1, 1, out); };
  let t = performance.now(), s = 1; for (let i = 0; i < SUMS; i++) s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + i | 0;
  const cpu = performance.now() - t + (s === 1 ? 1e-9 : 0);   // s is used, or the browser would leave the loop out
  renderer.info.autoReset = false; try { draw(); t = performance.now(); draw(); } finally { renderer.setRenderTarget(was); renderer.info.autoReset = auto; }   // the first one waits for the frames before it and builds the program
  return [cpu, performance.now() - t];
}
const drop = () => { if (kit) { kit.to.dispose(); kit.mat.dispose(); kit.quad.geometry.dispose(); kit = null; } };
// why the server does not protect him now
const sec = ms => Math.max(1, Math.ceil(ms / 1000)) + ' с', NO = {
  hurt: left => `Вы недавно стреляли или были ранены. Переждите в укрытии ${sec(left)} и запустите проверку снова.`,
  again: left => `Защита на время проверки даётся не чаще раза в три минуты. Запустите проверку через ${sec(left)}.`,
  car: () => 'Выйдите из машины и запустите проверку стоя на месте.',
  event: () => 'Во время шторма и штурма проверка не работает: на это время защиты от выстрелов нет.'
};
async function gpuTest() {
  if (running || !STATE.started) return;
  const report = debugReport();   // of the fight before the check: at its end the numbers of the last second are those of the emptied pictures
  running = true; closeSettings();
  const box = el('div'), usual = [], parts = PARTS.map(([name]) => ({ name, ms: [], cpu: [], gpu: [], off: [], more: [] })); box.id = 'gpuTest'; box.setAttribute('role', 'status'); document.body.append(box);
  let undo = null, whole = true, scene = null; const probes = []; stop = () => { whole = false; running = false; };
  box.textContent = 'Проверка видеокарты: включаю защиту';
  const safe = await ask(true);
  if (safe && !safe.on) { running = false; stop = null; say(box, (NO[safe.why] || NO.event)(safe.left || 0)); return; }
  const fell = () => document.body.classList.contains('dead');
  let unwatch = null;
  try {
    await settle(box); unwatch = watch();
    for (let r = 0; r < ROUNDS && running; r++) {
      probes.push(probe());
      const same = [], took = [];
      for (let i = 0; i <= PARTS.length && running; i++) {
        box.textContent = `Проверка видеокарты: круг ${r + 1} из ${ROUNDS}, ${i + 1} из ${PARTS.length + 1}. Стойте на месте`;
        if (i % EVERY === 0 || i === PARTS.length) { ranges = 0; const m = await measure(); same.push(m); if (!scene) scene = `${PERF.calls} вызовов, ${Math.round(ranges / m.frames)} участков, ${Math.round(PERF.tris / 1000)} тыс. треугольников`; }
        if (i === PARTS.length || !running) break;
        if (fell()) { running = false; whole = false; break; }
        undo = PARTS[i][1]; undo(true); const m = await measure(); undo(false); undo = null; took.push(m);
      }
      if (!running) break;
      const base = mid(same.map(m => (CARD ? m.gpu : m.ms))), work = mid(same.map(m => m.cpu)); usual.push(...same);
      took.forEach((m, i) => { parts[i].ms.push(m.ms); parts[i].cpu.push(m.cpu); parts[i].gpu.push(m.gpu); parts[i].off.push((CARD ? m.gpu : m.ms) - base); parts[i].more.push(m.cpu - work); });
    }
  } finally { if (undo) undo(false); if (unwatch) unwatch(); drop(); running = false; stop = null; }
  if (whole) show(box, { usual, parts, scene, report, probes }); else { ask(false); say(box, fell() ? 'Проверка прервана: вас убили. Встаньте в укрытие и запустите её ещё раз.' : 'Проверка прервана: страница была скрыта. Запустите её ещё раз.'); }
}
const round = v => (Math.abs(v) < 20 ? v.toFixed(1) : Math.round(v)) + '', signed = v => (v > 0 ? '+' : '−') + round(Math.abs(v));
function table({ usual, parts }) {
  if (CARD) {
    const card = usual.map(m => m.gpu), ms = mid(usual.map(m => m.ms));
    return [['как в игре', round(mid(card)) + ' мс', `видеокарта, от ${round(Math.min(...card))} до ${round(Math.max(...card))}; процессор ${round(mid(usual.map(m => m.cpu)))}, кадр ${round(ms)} (${Math.round(1000 / Math.max(ms, 0.1))} FPS)`],
      ...parts.map(p => [p.name, signed(mid(p.off)) + ' мс', `круги ${p.off.map(signed).join(', ')}; процессор ${signed(mid(p.more))}, кадр ${round(mid(p.ms))}`])];
  }
  const all = usual.map(m => m.ms), rows = [['как в игре', round(mid(all)) + ' мс', `от ${round(Math.min(...all))} до ${round(Math.max(...all))}, процессор ${round(mid(usual.map(m => m.cpu)))}, видеокарта после него ещё ${round(mid(usual.map(m => m.gpu)))}`]];
  for (const p of parts) rows.push([p.name, signed(mid(p.off)) + ' мс', `круги ${p.off.map(signed).join(', ')}; кадр ${round(mid(p.ms))}, процессор ${round(mid(p.cpu))} и ещё ${round(mid(p.gpu))}`]);
  return rows;
}
const closer = (box, then) => { const b = el('button', 'btn', 'Закрыть'); b.type = 'button'; b.onclick = () => { box.remove(); then?.(); }; return b; };
const free = () => { if (document.pointerLockElement) document.exitPointerLock(); };   // the mouse, for the buttons
function say(box, text) { free(); box.className = 'done'; box.textContent = ''; box.append(el('p', null, text), closer(box)); }
function show(box, out) {
  free(); box.className = 'done'; box.textContent = '';
  const close = closer(box, () => ask(false));
  const rows = table(out), p = camera.position, deg = ((-camera.rotation.y * 180 / Math.PI) % 360 + 360) % 360, day = dayInfo();
  const head = `${GPU.replace(/^ANGLE \((.*)\)$/, '$1')} · ${VIEW.w}×${VIEW.h} · ${GFX.name} · x ${p.x.toFixed(0)} z ${p.z.toFixed(0)} курс ${deg.toFixed(0)}° · ${day.clock || day.name || ''} · ${out.scene}${lazyLeft() ? `, не достроено ${lazyLeft()}` : ''} · проба: процессор ${round(mid(out.probes.map(p => p[0])))} мс, видеокарта ${round(mid(out.probes.map(p => p[1])))} мс`;
  const list = el('dl'); for (const [a, b, c] of rows) { const r = el('div'); r.append(el('dt', null, a), el('dd', null, b), el('dd', null, c)); list.append(r); }
  const copy = el('button', 'btn', 'Скопировать'), field = el('textarea'); copy.type = 'button'; field.readOnly = true; field.hidden = true; field.rows = 3; field.setAttribute('aria-label', 'Текст проверки');
  const text = ['DPILS · проверка видеокарты', head, ...rows.map(r => `${r[0]}: ${r[1]} (${r[2]})`), '', out.report].join('\n');
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(text); copy.textContent = 'Скопировано'; }
    catch (e) { field.value = text; field.hidden = false; field.focus(); field.select(); }   // no clipboard in this browser: a text to select
  };
  const bar = el('div', 'gpu-end'); bar.append(copy, close);
  box.append(el('b', null, 'Проверка видеокарты'), el('p', null, head), list, field, bar);
}

export { gpuTest, probe };
