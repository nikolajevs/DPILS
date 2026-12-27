import { gpuBegin, gpuEnd } from './gputime.js';
import { renderer } from './renderer.js';

/* ---------- a frame by its parts ----------
   For the record of a fight (src/game/frame-record.js, F4): what each part of the frame costs the processor and the card, and
   how many calls and triangles go into it. The frame says part(PART.x) where a new part of it begins (src/game/loop.js,
   post.js, lamp-shadows.js, order.js); the time till the next word belongs to that part. Nothing is counted while no record runs:
   part() is one test then.
   The card: every SPLIT-th frame of a record has a timer of its own for each part in place of the one round the whole
   frame (gputime.js: two may not lie within one another), so the frames between are timed as always, whole. The parts lie over one another
   on the card a little, so their sum may be some tenths of a millisecond off the whole. */
const LIST = [   // [the word of the code, the name in the report]
  ['game', 'игра и бой'], ['build', 'достройка рядом'], ['prep', 'подготовка'], ['mirror', 'зеркала'], ['pick', 'отбор видимого'],
  ['sun', 'тени солнца или луны'], ['lamps', 'тени фонарей'], ['movers', 'тени движущегося'],
  ['hand', 'руки и оружие'], ['city', 'дома и улица'], ['near', 'детали рядом'], ['rooms', 'комнаты и витрины'], ['people', 'бойцы'], ['cars', 'машины'], ['items', 'предметы'],
  ['trees', 'деревья'], ['grass', 'трава'], ['ground', 'земля'], ['sky', 'небо'], ['clear', 'прозрачное'],
  ['resolve', 'сглаживание'], ['effects', 'эффекты картинки'], ['screen', 'интерфейс']
];
const PART = Object.fromEntries(LIST.map(([k], i) => [k, i])), NAMES = LIST.map(l => l[1]), N = LIST.length, SPLIT = 4;
const gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
/* cpu, calls, tris: of the frame under way, by part; gpu: ms of all the split frames whose timers have answered (cards of
   them). frame, done: the record's own, called where a frame begins and ends; told: ms the messages of the server took since the
   last frame; lod: the LOD was worked out in this frame */
const REC = { on: false, able: !!ext, cpu: new Float64Array(N), calls: new Float64Array(N), tris: new Float64Array(N), gpu: new Float64Array(N), cards: 0, frame: null, done: null, told: 0, lod: false };
let cur = -1, since = 0, calls0 = 0, tris0 = 0, split = false, query = null, turn = 0;
const free = [], wait = [];   // wait: [query, part], or null: the end of a frame
function time(i) { query = free.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, query); wait.push([query, i]); }
function part(i) {
  if (!REC.on || i === cur) return;
  const t = performance.now(), r = renderer.info.render;
  if (cur >= 0) { REC.cpu[cur] += t - since; REC.calls[cur] += r.calls < calls0 ? r.calls : r.calls - calls0; REC.tris[cur] += r.triangles < tris0 ? r.triangles : r.triangles - tris0; }   // fewer: info was set to nothing meanwhile
  cur = i; since = t; calls0 = r.calls; tris0 = r.triangles;
  if (split && query) { gl.endQuery(ext.TIME_ELAPSED_EXT); query = null; if (i >= 0) time(i); }
}
// the timer of the frame (src/game/loop.js): one round the whole, or, now and then while a record runs, one for each part
function cardBegin() { split = REC.on && !!ext && ++turn % SPLIT === 0 && wait.length < 400; if (split) time(Math.max(0, cur)); else gpuBegin(); }
function cardEnd() { if (!split) { gpuEnd(); return; } if (query) { gl.endQuery(ext.TIME_ELAPSED_EXT); query = null; } split = false; wait.push(null); }
// the timers that have answered → whether any is still awaited
function cardPoll() {
  while (wait.length) {
    const w = wait[0]; if (!w) { wait.shift(); REC.cards++; continue; }
    if (!gl.getQueryParameter(w[0], gl.QUERY_RESULT_AVAILABLE)) return true;
    const ms = gl.getQueryParameter(w[0], gl.QUERY_RESULT) / 1e6; wait.shift(); free.push(w[0]); if (ms < 200) REC.gpu[w[1]] += ms;   // more: the driver has set its clock back meanwhile
  }
  return false;
}
function record(on) {
  if (on) {
    // the four samples of a pixel are made one within three's render, after the last draw: its only word there is this call
    const { blitFramebuffer } = gl; gl.blitFramebuffer = function (...a) { if (cur >= PART.hand && cur <= PART.clear) part(PART.resolve); blitFramebuffer.apply(gl, a); };
    REC.cpu.fill(0); REC.calls.fill(0); REC.tris.fill(0); REC.gpu.fill(0); REC.cards = 0; REC.told = 0; cur = -1; }
  else { part(-1); delete gl.blitFramebuffer; for (const q of free) gl.deleteQuery(q); free.length = 0; }
  REC.on = on;
}

/* What a draw of the city belongs to. The answer for an object is kept: it asks the way up to the scene */
const kinds = new WeakMap(), ROOMS = new Set(['inside', 'shop-in']);
function kindOf(o, m, eye) {
  let k = kinds.get(o); if (k !== undefined) return k;
  let top = o, key = ''; while (top.parent && !top.parent.isScene && top !== eye) top = top.parent;
  try { key = m.customProgramCacheKey(); } catch (e) { /* none of ours */ }
  const u = top.userData;
  k = top === eye ? PART.hand : o.renderOrder < -99 ? PART.sky : o.renderOrder < -29.5 ? PART.ground : /^grass/.test(o.name) ? PART.grass : m.userData.sways ? PART.trees : m.transparent ? PART.clear
    : u.item !== undefined ? PART.items : u.placed ? PART.cars : u.moverR !== undefined ? PART.people : ROOMS.has(key) ? PART.rooms : u.spread ? PART.near : PART.city;
  kinds.set(o, k); return k;
}

export { NAMES, PART, REC, cardBegin, cardEnd, cardPoll, kindOf, part, record };
