import { STATE } from '../core/state.js';
import { onAway } from '../core/away.js';
import { GPU, U, VIEW, camera } from '../render/renderer.js';
import { GFX, dayInfo } from '../render/lighting.js';
import { ORDER } from '../render/order.js';
import { PP } from '../render/post.js';
import { PERF } from './perf.js';
import { closeSettings } from './settings.js';
import { debugReport } from '../ui/debug-panel.js';

/* ---------- what holds the video card ----------
   A phone does not say how long its video card worked (no timer queries in its browser), only how long the frame took.
   So the page finds it out by leaving things out: it draws the same view for a second and a half without one part, then
   without another, and the time that goes away is the time the part took. A quarter of the points against all of them
   tells the work of the points from that of the vertices and the calls; the view drawn as usual comes round again every
   few steps, so a phone that slows down from the heat on the way does not pass for a finding.
   Started from the «Графика» tab (src/game/gfx-panel.js) in a fight; the result is a table to copy or to photograph. */
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const html = document.documentElement;
const css = name => on => html.classList.toggle(name, on);
const without = part => on => { ORDER.without = on ? part : ''; };
// The points: the scene is drawn into a corner of its target, everything else about the frame stays (the calls, the vertices)
const points = k => on => { const t = PP.rt; if (t) t.viewport.set(0, 0, Math.max(1, Math.round(t.width * (on ? k : 1))), Math.max(1, Math.round(t.height * (on ? k : 1)))); };
let most = 0;
const lamps = on => { const v = U.uLampOn.value; if (on) { most = v.y; v.y = 0; } else if (most) v.y = most; };
const SAME = ['как в игре', null];
const STEPS = [
  SAME,
  ['без интерфейса', css('gpu-bare')],
  ['без размытия под кнопками', css('gpu-noblur')],
  ['в 4 раза меньше точек', points(0.5)],
  ['почти без точек', points(0.02)],
  SAME,
  ['без света фонарей', lamps],
  ['без рук и оружия', without('hand')],
  ['без домов и деревьев', without('solid')],
  ['без земли', without('ground')],
  SAME,
  ['без неба', without('sky')],
  ['прежний порядок', on => { ORDER.off = on; }],
  ['пустой город', without('all')],
  ['кадр не рисуется', on => { STATE.still = on; }],
  SAME
];
const SETTLE = 450, SPAN = 1100, LEAST = 6, LONGEST = 4000;   // ms: the frames under way pass; then the measure, of so many frames at least
let running = false, stop = null;
onAway(() => { if (stop) stop(); });

const frames = f => new Promise(done => { const step = now => (f(now) ? requestAnimationFrame(step) : done()); requestAnimationFrame(step); });
async function measure() {
  let t0 = 0, seen = 0, from = 0, last = 0, n = 0, cpu = 0;
  await frames(now => { if (!t0) t0 = now; return running && (now - t0 < SETTLE || ++seen < 3); });
  await frames(now => {
    if (!from) from = now; else { n++; cpu += PERF.last; }
    last = now; return running && now - from < LONGEST && (now - from < SPAN || n < LEAST);
  });
  return { ms: n ? (last - from) / n : 0, cpu: n ? cpu / n : 0 };
}
async function gpuTest() {
  if (running || !STATE.started) return;
  running = true; closeSettings();
  const box = el('div'), out = []; box.id = 'gpuTest'; box.setAttribute('role', 'status'); document.body.append(box);
  let off = null, whole = true; stop = () => { whole = false; running = false; };
  try {
    for (const [i, [name, set]] of STEPS.entries()) {
      box.textContent = `Проверка видеокарты: ${i + 1} из ${STEPS.length}. Стойте на месте`;
      off = set; if (set) set(true);
      const m = await measure();
      if (set) set(false); off = null;
      if (!running) break;
      out.push({ name, same: !set, ...m });
    }
  } finally { if (off) off(false); running = false; stop = null; }
  show(box, whole ? out : null);
}
const round = v => (v < 20 ? v.toFixed(1) : Math.round(v)) + '';
function table(out) {
  const same = out.filter(o => o.same), mean = same.reduce((s, o) => s + o.ms, 0) / same.length;
  const rows = [['как в игре', round(mean) + ' мс', `процессор ${round(same.reduce((s, o) => s + o.cpu, 0) / same.length)}, замеры ${same.map(o => round(o.ms)).join(', ')}`]];
  for (const o of out) if (!o.same) { const d = o.ms - mean; rows.push([o.name, round(o.ms) + ' мс', (d > 0 ? '+' : '−') + round(Math.abs(d)) + `, процессор ${round(o.cpu)}`]); }
  return rows;
}
function show(box, out) {
  box.className = 'done'; box.textContent = '';
  const close = el('button', 'btn', 'Закрыть'); close.type = 'button'; close.onclick = () => box.remove();
  if (!out) { box.append(el('p', null, 'Проверка прервана: страница была скрыта. Запустите её ещё раз.'), close); return; }
  const rows = table(out), p = camera.position, deg = ((-camera.rotation.y * 180 / Math.PI) % 360 + 360) % 360, day = dayInfo();
  const head = `${GPU.replace(/^ANGLE \((.*)\)$/, '$1')} · ${VIEW.w}×${VIEW.h} · ${GFX.name} · x ${p.x.toFixed(0)} z ${p.z.toFixed(0)} курс ${deg.toFixed(0)}° · ${day.clock || day.name || ''}`;
  const list = el('dl'); for (const [a, b, c] of rows) { const r = el('div'); r.append(el('dt', null, a), el('dd', null, b), el('dd', null, c)); list.append(r); }
  const copy = el('button', 'btn', 'Скопировать'), field = el('textarea'); copy.type = 'button'; field.readOnly = true; field.hidden = true; field.rows = 3; field.setAttribute('aria-label', 'Текст проверки');
  const text = ['DPILS · проверка видеокарты', head, ...rows.map(r => `${r[0]}: ${r[1]} (${r[2]})`), '', debugReport()].join('\n');
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(text); copy.textContent = 'Скопировано'; }
    catch (e) { field.value = text; field.hidden = false; field.focus(); field.select(); }   // no clipboard in this browser: a text to select
  };
  const bar = el('div', 'gpu-end'); bar.append(copy, close);
  box.append(el('b', null, 'Проверка видеокарты'), el('p', null, head), list, field, bar);
}

export { gpuTest };
