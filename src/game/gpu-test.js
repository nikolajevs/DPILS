import { STATE } from '../core/state.js';
import { onAway } from '../core/away.js';
import { GPU, U, VIEW, camera, renderer } from '../render/renderer.js';
import { GFX, dayInfo } from '../render/lighting.js';
import { ORDER } from '../render/order.js';
import { OCC } from '../render/occlusion.js';
import { PACE, gpuBehind } from '../render/gputime.js';
import { PP } from '../render/post.js';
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
   The server protects the player for that time (quiet.js): the bots shot him before the table was there. The protection
   ends with the table closed, a step or a shot.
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
const PARTS = [
  ['без интерфейса', css('gpu-bare')],
  ['в 4 раза меньше точек', points(0.5)],
  ['вызовы без треугольников', on => { lean = on; }],
  ['очередь кадров, как раньше', on => { PACE.off = on; }],
  ['все комнаты домов', on => { OCC.whole = on; }],
  ['без света фонарей', noLamps],
  ['без домов и деревьев', without('solid')],
  ['без листвы и решёток', without('pierced')],
  ['без земли', without('ground')],
  ['без рук и оружия', without('hand')],
  ['пустой город', without('all')],
  ['кадр не рисуется', on => { STATE.still = on; }]
];
const ROUNDS = 3, EVERY = 3;                     // the usual picture before every third part and at the end of a round
const SKIP = 3, TAKE = 8, SPAN = 600;            // frames under way that pass; frames taken, and for so many ms at least
let running = false, stop = null;
onAway(() => { if (stop) stop(); });

const mid = a => { const b = [...a].sort((x, y) => x - y), n = b.length; return n ? (b[(n - 1) >> 1] + b[n >> 1]) / 2 : 0; };
/* The mean without the longest eighth (a hitch is no part of the picture). Not the middle one: a screen shows a frame
   after 50 or after 67 ms and never between, so the middle frame said 17 ms or nothing of every part. */
const mean = a => { const b = [...a].sort((x, y) => x - y), n = b.length - (b.length >> 3); let s = 0; for (let i = 0; i < n; i++) s += b[i]; return n ? s / n : 0; };
// the frames drawn now: the time from one to the next and the work of the processor in each
const measure = () => new Promise(done => {
  let seen = 0, from = 0, last = 0; const ms = [], cpu = [], gpu = []; gpuBehind(v => { if (from) gpu.push(v); });
  const step = now => {
    if (++seen > SKIP) { if (from) { ms.push(now - last); cpu.push(PERF.last); } else from = now; last = now; }
    if (running && (ms.length < TAKE || now - from < SPAN)) requestAnimationFrame(step); else { gpuBehind(null); done({ ms: mean(ms), cpu: mean(cpu), gpu: mean(gpu), frames: seen }); }
  };
  requestAnimationFrame(step);
});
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
  const box = el('div'), usual = [], parts = PARTS.map(([name]) => ({ name, ms: [], cpu: [], gpu: [], off: [] })); box.id = 'gpuTest'; box.setAttribute('role', 'status'); document.body.append(box);
  let undo = null, whole = true, scene = null; stop = () => { whole = false; running = false; };
  box.textContent = 'Проверка видеокарты: включаю защиту';
  const safe = await ask(true);
  if (safe && !safe.on) { running = false; stop = null; say(box, (NO[safe.why] || NO.event)(safe.left || 0)); return; }
  const fell = () => document.body.classList.contains('dead');
  let unwatch = null;
  try {
    unwatch = watch();
    for (let r = 0; r < ROUNDS && running; r++) {
      const same = [], took = [];
      for (let i = 0; i <= PARTS.length && running; i++) {
        box.textContent = `Проверка видеокарты: круг ${r + 1} из ${ROUNDS}, ${i + 1} из ${PARTS.length + 1}. Стойте на месте`;
        if (i % EVERY === 0 || i === PARTS.length) { ranges = 0; const m = await measure(); same.push(m); if (!scene) scene = `${PERF.calls} вызовов, ${Math.round(ranges / m.frames)} участков, ${Math.round(PERF.tris / 1000)} тыс. треугольников`; }
        if (i === PARTS.length || !running) break;
        if (fell()) { running = false; whole = false; break; }
        undo = PARTS[i][1]; undo(true); const m = await measure(); undo(false); undo = null; took.push(m);
      }
      if (!running) break;
      const base = mid(same.map(m => m.ms)); usual.push(...same);
      took.forEach((m, i) => { parts[i].ms.push(m.ms); parts[i].cpu.push(m.cpu); parts[i].gpu.push(m.gpu); parts[i].off.push(m.ms - base); });
    }
  } finally { if (undo) undo(false); if (unwatch) unwatch(); running = false; stop = null; }
  if (whole) show(box, { usual, parts, scene, report }); else { ask(false); say(box, fell() ? 'Проверка прервана: вас убили. Встаньте в укрытие и запустите её ещё раз.' : 'Проверка прервана: страница была скрыта. Запустите её ещё раз.'); }
}
const round = v => (Math.abs(v) < 20 ? v.toFixed(1) : Math.round(v)) + '', signed = v => (v > 0 ? '+' : '−') + round(Math.abs(v));
function table({ usual, parts }) {
  const all = usual.map(m => m.ms), rows = [['как в игре', round(mid(all)) + ' мс', `от ${round(Math.min(...all))} до ${round(Math.max(...all))}, процессор ${round(mid(usual.map(m => m.cpu)))}, видеокарта после него ещё ${round(mid(usual.map(m => m.gpu)))}`]];
  for (const p of parts) rows.push([p.name, signed(mid(p.off)) + ' мс', `круги ${p.off.map(signed).join(', ')}; кадр ${round(mid(p.ms))}, процессор ${round(mid(p.cpu))} и ещё ${round(mid(p.gpu))}`]);
  return rows;
}
const closer = (box, then) => { const b = el('button', 'btn', 'Закрыть'); b.type = 'button'; b.onclick = () => { box.remove(); then?.(); }; return b; };
function say(box, text) { box.className = 'done'; box.textContent = ''; box.append(el('p', null, text), closer(box)); }
function show(box, out) {
  box.className = 'done'; box.textContent = '';
  const close = closer(box, () => ask(false));
  const rows = table(out), p = camera.position, deg = ((-camera.rotation.y * 180 / Math.PI) % 360 + 360) % 360, day = dayInfo();
  const head = `${GPU.replace(/^ANGLE \((.*)\)$/, '$1')} · ${VIEW.w}×${VIEW.h} · ${GFX.name} · x ${p.x.toFixed(0)} z ${p.z.toFixed(0)} курс ${deg.toFixed(0)}° · ${day.clock || day.name || ''} · ${out.scene}`;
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

export { gpuTest };
