import { STATE } from '../core/state.js';
import { onAway } from '../core/away.js';
import { GPU, VIEW, camera, renderer } from '../render/renderer.js';
import { GFX, dayInfo } from '../render/lighting.js';
import { KEPT } from '../render/kept.js';
import { LAMP_SHADOWS } from '../render/lamp-shadows.js';
import { MIRROR_CITY } from '../render/mirror-city.js';
import { NAMES, REC, cardPoll, record } from '../render/parts.js';
import { SUN_MAPS } from '../render/sun-cascades.js';
import { vram } from '../render/vram.js';
import { GRASS } from '../world/grass.js';
import { debugReport } from '../ui/debug-panel.js';
import { report, tickOf } from './frame-report.mjs';
import { probe } from './gpu-test.js';
import { PERF } from './perf.js';
import { closeSettings } from './settings.js';

/* ---------- a record of the fight ----------
   The numbers of F3 are of one second, the check of the video card (gpu-test.js) of a player who stands still, and both said
   nothing of what a player feels: a frame that came late now and then, in the middle of a run. (2026-12-27: the frame had grown a
   quarter lighter on the bench, and the player saw no more frames than before.)
   F4 begins, the player plays on as he likes, F4 again ends it, once more copies the text (a key is a gesture enough for the
   clipboard, the mouse stays with the game). While it runs every frame is written down: when it came, what each part of it took
   (src/render/parts.js), what happened in it that does not happen in every frame. The picture stays whole and the rules of the
   fight stay as they are; it costs the frame some hundredths of a millisecond. The last MOST frames are kept; after LONGEST
   it ends by itself. On a phone: the «Графика» tab, and the line on the screen is a button.
   The text: frame-report.mjs. */
const MOST = 24000, LONGEST = 180, P = NAMES.length;
const box = document.createElement('div'); box.id = 'frameRec'; box.setAttribute('role', 'status'); box.hidden = true; document.body.append(box);
let run = null, text = '', hide = 0, busy = false;
const channel = new MessageChannel();   // a word to oneself after a frame comes once the browser is through with its styles and layers
channel.port1.onmessage = ({ data: i }) => { if (run && i === run.i) run.page[i % MOST] = performance.now() - run.end; };
const junkyard = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(() => { if (run) { run.junk.push((performance.now() - run.t0) / 1000); bait(); } }) : null;
function bait() { junkyard?.register({}, 0); }   // thrown away at once: the next collection of garbage tells of it

function show(words, how = '', ms = 0) { box.hidden = !words; box.className = how; box.textContent = words; clearTimeout(hide); if (ms) hide = setTimeout(() => { box.hidden = true; }, ms); }
// the ticks of the screen while nothing is drawn: a seventh of a second in which the picture stands
async function ticks() {
  const gaps = []; let last = 0; const was = STATE.still; STATE.still = true;
  try { for (let i = 0; i < 18; i++) { const now = await new Promise(requestAnimationFrame); if (i > 3) gaps.push(now - last); last = now; } } finally { STATE.still = was; }
  return tickOf(gaps);
}
const counters = () => [SUN_MAPS.near, SUN_MAPS.far, LAMP_SHADOWS.still, KEPT.asked, GRASS.draws, 0, MIRROR_CITY.cube ? MIRROR_CITY.cube.shots : 0];
async function begin() {
  if (busy || run || !STATE.started) return; busy = true; closeSettings(); text = '';
  try {
    show('Запись начинается'); const tick = await ticks(), F = () => new Float32Array(MOST);
    run = { tick, i: -1, t0: performance.now(), last: 0, end: 0, gap: F(), cpu: F(), page: F(), told: F(), calls: F(), tris: F(), at: F(), sent: F(), progs: new Uint8Array(MOST), ev: new Uint8Array(MOST), parts: new Float32Array(MOST * P),
      sumCalls: new Float64Array(P), sumTris: new Float64Array(P), all: 0, card: [], cards: 0, seen: null, prog: 0, mem: 0, long: [], junk: [], path: [], pathAt: 0, way: 0, turn: 0, from: null, eye: null };
    REC.frame = began; REC.done = ended; bait();
    try { run.watch = new PerformanceObserver(l => { for (const e of l.getEntries()) run?.long.push({ at: (e.startTime - run.t0) / 1000, ms: e.duration, text: script(e) }); }); run.watch.observe({ type: 'long-animation-frame' }); } catch (e) { /* not in this browser */ }
    await new Promise(r => setTimeout(r, 500)); run.t0 = performance.now(); run.junk.length = run.long.length = 0;   // the start itself is a jerk: not of the fight
    run.cards = PERF.cards; run.seen = counters(); run.prog = renderer.info.programs.length; { const v = vram(); run.mem = v.tex + v.buf; }
    record(true); show('● Запись боя. F4 — закончить', 'on');
  } finally { busy = false; }
}
// what ran the longest in a frame the browser calls long, when it was not the frame of the game itself
function script(e) {
  const s = [...(e.scripts || [])].sort((a, b) => b.duration - a.duration)[0]; if (!s || s.duration < 15) return '';
  const by = s.invoker || '', name = s.sourceFunctionName || ''; if (/FrameRequestCallback|requestAnimationFrame/.test(by) || /frame$/.test(name)) return '';   // the frame itself: its parts are told already
  return `${by || name} ${Math.round(s.duration)} мс${s.sourceCharPosition >= 0 ? ` (${name || '?'} @${s.sourceCharPosition})` : ''}`;   // on the site the names are one letter long: the place in the file tells which it is
}
function began(now) {
  const r = run, k = ++r.i % MOST; r.gap[k] = r.last ? now - r.last : r.tick; r.last = now; r.at[k] = (performance.now() - r.t0) / 1000; r.told[k] = REC.told; REC.told = 0; r.page[k] = 0; r.start = performance.now();
  if (r.at[k] > LONGEST) setTimeout(finish);
}
function ended(ms) {
  const r = run, k = r.i % MOST; r.cpu[k] = ms; r.calls[k] = PERF.calls; r.tris[k] = PERF.tris; r.all++;
  r.parts.set(REC.cpu, k * P); for (let p = 0; p < P; p++) { r.sumCalls[p] += REC.calls[p]; r.sumTris[p] += REC.tris[p]; } REC.cpu.fill(0); REC.calls.fill(0); REC.tris.fill(0);
  const c = counters(); let ev = REC.lod ? 32 : 0; REC.lod = false; for (let e = 0; e < c.length; e++) if (c[e] !== r.seen[e]) ev |= 1 << e; r.ev[k] = ev; r.seen = c;
  const n = renderer.info.programs.length, v = vram(), mem = v.tex + v.buf; r.progs[k] = Math.max(0, Math.min(255, n - r.prog)); r.prog = n; r.sent[k] = Math.max(0, mem - r.mem); r.mem = mem;
  if (PERF.cards !== r.cards) { r.cards = PERF.cards; r.card.push(PERF.card); } cardPoll();
  const p = camera.position, yaw = camera.rotation.y; r.from ||= [p.x, p.z]; if (r.eye) { r.way += Math.min(5, Math.hypot(p.x - r.eye[0], p.z - r.eye[1])); const d = Math.abs(yaw - r.eye[2]) % (2 * Math.PI); r.turn += Math.min(d, 2 * Math.PI - d); } r.eye = [p.x, p.z, yaw];
  if (r.at[k] >= r.pathAt) { r.pathAt += 2; r.path.push(`${p.x.toFixed(0)},${p.z.toFixed(0)},${course(yaw)}`); }
  r.end = performance.now(); channel.port2.postMessage(r.i);
}
const course = yaw => (((-yaw * 180 / Math.PI) % 360 + 360) % 360).toFixed(0);
// the frames in the order they came, when more of them came than are kept
function straight(a, r, w = 1) { const n = Math.min(r.all, MOST), from = r.all > MOST ? (r.i + 1) % MOST : 0; if (!from) return a.subarray(0, n * w); const out = new a.constructor(a.length); out.set(a.subarray(from * w)); out.set(a.subarray(0, from * w), a.length - from * w); return out; }
async function finish() {
  if (busy || !run) return; busy = true; const r = run;
  try {
    record(false); REC.frame = REC.done = null; r.watch?.disconnect(); show('Считаю запись');
    for (let i = 0; i < 40 && cardPoll(); i++) await new Promise(requestAnimationFrame);   // the last timers of the card
    run = null; let tests = null; try { tests = [probe(), probe(), probe()].sort((a, b) => a[0] - b[0])[1]; } catch (e) { /* the card is lost */ }
    const S = (a, w) => straight(a, r, w), sec = Math.max(1, r.at[r.i % MOST]), day = dayInfo();
    text = report({ tick: r.tick, n: Math.min(r.all, MOST), gap: S(r.gap), cpu: S(r.cpu), page: S(r.page), told: S(r.told), calls: S(r.calls), tris: S(r.tris), ev: S(r.ev), progs: S(r.progs), sent: S(r.sent), at: S(r.at), parts: S(r.parts, P), names: NAMES,
      sumCalls: r.sumCalls.map(v => v * Math.min(r.all, MOST) / r.all), sumTris: r.sumTris.map(v => v * Math.min(r.all, MOST) / r.all), gpu: REC.gpu, cards: REC.cards, card: r.card, long: r.long, junk: r.junk, probe: tests,
      head: [`${GPU.replace(/^ANGLE \((.*)\)$/, '$1')} · ${VIEW.w}×${VIEW.h} · ${GFX.name} · ${day.clock || day.name || ''} · прошёл ${r.way.toFixed(0)} м, поворот ${(r.turn / sec * 180 / Math.PI).toFixed(0)}° в секунду`,
        `Путь (x,z,курс каждые 2 с): ${r.path.slice(-60).join(' ')}`, '', debugReport()] });
    const n = Math.min(r.all, MOST), c = [...S(r.cpu)].sort((a, b) => a - b)[n >> 1] || 0, g = [...r.card].sort((a, b) => a - b)[r.card.length >> 1], worst = Math.max(0, ...S(r.gap));
    show(`Запись готова: ${Math.round(n / S(r.gap).reduce((s, v) => s + v / 1000, 0))} FPS, процессор ${c.toFixed(1)} мс${g ? `, видеокарта ${g.toFixed(1)} мс` : ''}, худший кадр ${Math.round(worst)} мс. F4 — скопировать`, 'done');
  } catch (e) { console.error(e); run = null; show('Запись не получилась. Начните её ещё раз.', '', 5000); } finally { busy = false; }
}
async function copy() {
  try { await navigator.clipboard.writeText(text); text = ''; show('Скопировано. Вставьте текст в чат', '', 4000); }
  catch (e) {   // no clipboard in this browser: a text to select
    if (document.pointerLockElement) document.exitPointerLock(); const f = document.createElement('textarea'); f.readOnly = true; f.rows = 8; f.value = text; f.setAttribute('aria-label', 'Текст записи'); show('Выделите и скопируйте текст', 'done'); box.append(f); f.focus(); f.select(); text = '';
  }
}
const recordKey = () => { if (busy) return; if (run) finish(); else if (text) copy(); else begin(); };
window.addEventListener('keydown', e => { if (e.code !== 'F4' || e.altKey || e.ctrlKey || e.metaKey) return; if (!STATE.started && !text) return; e.preventDefault(); if (!e.repeat) recordKey(); });
box.addEventListener('click', e => { if (e.target.localName !== 'textarea' && (run || text)) recordKey(); });
onAway(() => { if (run) finish(); });   // a hidden page draws nothing

export { recordKey };
