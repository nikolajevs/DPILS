import { STATE } from '../core/state.js';
import { SET, onBuild, onChange, onReset, save, showRange } from './settings.js';
import { KNOBS, QUALITY, gfxState, setGfx } from '../render/lighting.js';
import { GPU, POST } from '../render/renderer.js';
import { IGPU, MEM, TOUCH } from '../render/device.js';
import { gpuOk } from '../render/gputime.js';
import { debugReport } from '../ui/debug-panel.js';
import { gpuTest } from './gpu-test.js';
import { recordKey } from './frame-record.js';

/* ---------- the «Графика» tab of the settings ----------
   The level of the graphics («авто» is the device's: src/render/lighting.js says which and why) and, over it, each thing
   the level sets: the resolution, how far the city, the detail of the houses and the tree models go, the sun's shadows
   and the lamps', the antialiasing, the post passes (shade in the corners, glow, the mirror of the water), the city in
   the reflections, the mirror of the glass; and a cap of the frame rate. A change applies at once (setGfx) and is kept
   in the browser; a level picked anew drops the single changes. The sun's shadows switched on or off wait for the next
   load of the page (the shaders of the whole city are compiled with them): the tab says so and offers the reload.
   What this browser cannot draw (no HDR post passes; software WebGL without the city cubes and the mirror) is not
   offered. The measurements under the minimap (F3: none, the performance line, the full panel) are here too;
   a touch screen has the counter of the frame rate for the line. */
const SOFT = /SwiftShader|llvmpipe|Software/i.test(GPU);
const LEVELS = [['auto', 'Авто'], [0, 'Высокая'], [1, 'Средняя'], [2, 'Низкая'], [3, 'Минимум']];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const metres = v => Math.round(v).toLocaleString('ru') + ' м';
const dpr = () => window.devicePixelRatio || 1;
const pxH = v => Math.round(window.innerHeight * Math.min(dpr(), v)) + 'p';   // the rows a resolution draws
const device = auto => (TOUCH ? (auto === 3 ? `сенсорный экран, ${MEM} ГБ памяти` : 'сенсорный экран') : IGPU ? 'встроенная графика Intel' : 'компьютер');

let syncs = [];
function put(k, v) {   // one knob changed: over the same level
  const s = gfxState();
  if (k === 'fps') setGfx(s.level, s.own, v); else { s.own[k] = v; setGfx(s.level, s.own, s.fps); }
  sync();
}
const sync = () => { for (const f of syncs) f(gfxState()); };
const wish = k => (k === 'fps' ? gfxState().fps : gfxState().wish[k]);

function slider(label, k, step, show, opt = {}) {
  const row = el('label', 'set-row'), i = el('input'), v = el('b');
  const [lo, hi] = opt.range || KNOBS[k];
  i.type = 'range'; i.min = lo; i.max = hi; i.step = step; i.value = Math.min(hi, wish(k)); i.name = k;
  v.setAttribute('aria-hidden', 'true');
  showRange(i, v, show);
  i.oninput = () => { showRange(i, v, show); if (!opt.onRelease) put(k, +i.value); };
  i.onchange = () => put(k, +i.value);
  row.append(el('span', null, label), i, v);
  if (opt.off) syncs.push(s => { const off = opt.off(s); i.disabled = off; row.classList.toggle('off', off); });
  return row;
}
function seg(label, k, opts, off) {
  const row = el('div', 'set-row swatches'), box = el('div', 'set-seg');
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', label);
  const mark = s => { const cur = k === 'fps' ? s.fps : s.wish[k]; for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(cur))); };
  for (const [v, name] of opts) {
    const b = el('button', null, name); b.type = 'button'; b.dataset.v = String(v);
    b.onclick = () => put(k, v);
    box.append(b);
  }
  syncs.push(s => { mark(s); if (off) { const o = off(s); row.classList.toggle('off', o); for (const b of box.children) b.disabled = o; } });
  row.append(el('span', null, label), box);
  return row;
}
function flag(label, k) {
  const row = el('label', 'set-row check'), c = el('input'); c.type = 'checkbox';
  c.onchange = () => put(k, c.checked ? 1 : 0);
  syncs.push(s => { c.checked = !!s.wish[k]; });
  row.append(c, el('span', null, label));
  return row;
}
let perfSync = () => {};   // F3 changes it too while the tab is built
onChange(() => perfSync());
function perfSeg() {
  const row = el('div', 'set-row swatches'), box = el('div', 'set-seg'), label = 'Замеры на экране' + (TOUCH ? '' : ' (F3)');
  box.setAttribute('role', 'group'); box.setAttribute('aria-label', label);
  for (const [v, name] of [[0, 'Нет'], [1, TOUCH ? 'FPS' : 'Строка'], [2, 'Подробно']]) {
    const b = el('button', null, name); b.type = 'button'; b.dataset.v = String(v);
    b.onclick = () => { SET.perfHud = v; save(); };
    box.append(b);
  }
  perfSync = () => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(SET.perfHud))); };
  perfSync(); row.append(el('span', null, label), box);
  return row;
}
// Clipboard access can be unavailable in an embedded browser. Keep a selectable copy in the dialog.
function copyMeasurements() {
  const block = el('div', 'set-measures'), button = el('button', 'btn', 'Скопировать замеры');
  const status = el('p', 'set-hint'), field = el('textarea');
  button.type = 'button'; status.setAttribute('role', 'status');
  field.hidden = true; field.readOnly = true; field.rows = 5; field.setAttribute('aria-label', 'Текст замеров');
  button.onclick = async () => {
    const report = debugReport();
    field.hidden = true; button.disabled = true; status.textContent = '';
    try {
      await navigator.clipboard.writeText(report);
      status.textContent = 'Замеры скопированы.';
    } catch (e) {
      status.textContent = 'Выделите и скопируйте текст ниже.';
      field.value = report; field.hidden = false; field.focus(); field.select();
    } finally { button.disabled = false; }
  };
  block.append(button, status, field);
  return block;
}
// what holds the video card (gpu-test.js); not on a computer whose browser does not time it
function gpuButton() {
  if (!TOUCH && !gpuOk) return null;
  const block = el('div', 'set-measures'), button = el('button', 'btn', 'Проверить видеокарту'), status = el('p', 'set-hint'); button.type = 'button'; status.setAttribute('role', 'status');
  button.onclick = () => { if (STATE.started) { status.textContent = ''; gpuTest(); } else status.textContent = 'Проверка идёт в бою: войдите в бой и откройте настройки там.'; };
  block.append(button, status, el('p', 'set-hint', 'В бою, около минуты: игра три раза по кругу убирает части картинки и показывает, сколько времени ' + (TOUCH ? '' : 'видеокарты ') + 'берёт каждая. Встаньте там, где тормозит. Пока вы стоите и не стреляете, вас не могут ранить.'));
  return block;
}
// what every frame of the fight took (frame-record.js)
function recordButton() {
  const block = el('div', 'set-measures'), key = TOUCH ? '' : ' (F4)', button = el('button', 'btn', 'Записать бой' + key), status = el('p', 'set-hint'); button.type = 'button'; status.setAttribute('role', 'status');
  button.onclick = () => { if (STATE.started) { status.textContent = ''; recordKey(); } else status.textContent = 'Запись идёт в бою: войдите в бой и откройте настройки там.'; };
  block.append(button, status, el('p', 'set-hint', `Играйте как обычно. Когда игра дёрнется или пройдёт полминуты, ${TOUCH ? 'коснитесь строки записи вверху экрана' : 'нажмите F4'}: в записи будет каждый кадр и то, на что он ушёл. ${TOUCH ? 'Ещё одно касание' : 'Ещё раз F4'} — скопировать.`));
  return block;
}
const group = (...rows) => { const g = el('div', 'set-group'); g.append(...rows.filter(Boolean)); return g; };

function fill(p) {
  p.textContent = ''; syncs = [];
  const st = gfxState();
  // the level: «авто» or one of the four; a level picked drops the single changes
  const lv = el('div', 'set-seg'); lv.setAttribute('role', 'group'); lv.setAttribute('aria-label', 'Уровень графики');
  for (const [v, name] of LEVELS) {
    const b = el('button', null, name); b.type = 'button'; b.dataset.v = String(v);
    b.setAttribute('aria-pressed', String(st.level === v));
    b.onclick = () => { setGfx(v, {}, gfxState().fps); fill(p); p.querySelector('[aria-pressed="true"]').focus({ preventScroll: true }); };
    lv.append(b);
  }
  const lvRow = el('div', 'set-row swatches'); lvRow.append(el('span', null, 'Качество графики'), lv);
  const about = el('p', 'set-hint'), back = el('button', 'btn set-sub-reset', 'Вернуть настройки уровня');
  back.type = 'button'; back.onclick = () => { const s = gfxState(); setGfx(s.level, {}, s.fps); fill(p); };
  const warn = el('p', 'set-hint bad');
  syncs.push(s => {
    const n = Object.keys(s.own).length, name = `«${QUALITY[s.qi].name}»`;
    about.textContent = (s.level === 'auto' ? `Авто для этого устройства (${device(s.auto)}) — ${name}` + (s.prAuto ? `, разрешение ${pxH(s.prAuto)}.` : '.') : `Уровень ${name}.`) +
      (n ? ` Изменено параметров — ${n}.` : '');
    back.hidden = !n;
    warn.hidden = !(TOUCH && (s.qi <= 1 || s.wish.shadow > 0));
  });
  warn.textContent = 'Для теней, высокого и среднего качества на телефоне может не хватить памяти. Если игра вылетает, верните «Авто».';
  // the sun's shadows switched on or off: after a reload
  const reload = el('div', 'set-reload'), rText = el('p', 'set-hint bad'), rBtn = el('button', 'btn', 'Перезагрузить страницу');
  rBtn.type = 'button'; rBtn.onclick = () => location.reload();
  reload.append(rText, rBtn);
  syncs.push(s => {
    reload.hidden = !s.reload;
    rText.textContent = `Тени солнца ${s.wish.shadow > 0 ? 'включатся' : 'выключатся'} после перезагрузки страницы.` + (STATE.mp ? ' Текущий бой при этом прервётся.' : '');
  });
  const prMax = Math.max(1, Math.min(KNOBS.pr[1], dpr()));
  const post = POST, glass = POST && !SOFT;
  const top = el('div', 'set-quality'), picture = el('div', 'set-col'), light = el('div', 'set-col');
  top.append(lvRow, about, back, warn, reload);
  picture.append(
    el('h3', null, 'Изображение'),
    group(
      slider('Разрешение', 'pr', 0.05, pxH, { range: [KNOBS.pr[0], prMax], onRelease: true }),
      KNOBS.upscale && flag('Умное увеличение кадра', 'upscale'),
      post && seg('Сглаживание', 'msaa', [[0, 'Нет'], [2, '2×'], [4, '4×']]),
      post && flag('Чёткость и гладкие края', 'edge'),
      post && flag('Мягкие тени в углах (AO)', 'ao'),
      post && flag('Свечение и лучи солнца', 'bloom'),
      seg('Лимит FPS', 'fps', [[0, 'Нет'], [60, '60'], [30, '30']])),
    el('p', 'set-hint', (KNOBS.upscale ? 'Увеличение делает края чётче, когда разрешение игры ниже разрешения экрана. ' : '') +
      'Снизьте разрешение, чтобы повысить частоту кадров. Ограничение FPS снижает нагрев и расход батареи.'),
    el('h3', null, 'Дальность'),
    group(
      slider('Дальность видимости', 'far', 100, metres),
      slider('Детали домов', 'det', 10, metres),
      slider('Объёмные деревья', 'tree', 10, metres),
      post && slider('Объёмная трава', 'grass', 2, v => (v ? metres(v) : 'нет'))),
    el('p', 'set-hint', 'За пределами этих расстояний город скрыт дымкой, дома теряют мелкие детали, деревья становятся плоскими, а трава — рисунком на земле.'));
  light.append(...[
    el('h3', null, 'Свет и тени'),
    group(
      seg('Тени солнца', 'shadow', KNOBS.shadow.map(v => [v, v ? String(v) : 'Нет'])),
      slider('Тени от фонарей', 'lampSh', 1, v => (v ? String(v) : 'нет'), { off: s => !(s.wish.shadow > 0) }),
      slider('Фонари на одну точку', 'lamps', 1, v => String(v))),
    el('p', 'set-hint', 'Чем выше разрешение теней солнца, тем чётче их края. Тени от ближайших фонарей работают только вместе с ними.'),
    glass || post ? el('h3', null, 'Отражения') : null,
    group(
      post && flag('Отражения в воде (SSR)', 'ssr'),
      glass && flag('Город в отражениях воды и стёкол', 'probes'),
      glass && seg('Зеркальные стёкла', 'mirror', [[0, 'Нет'], [1, 'Средние'], [2, 'Высокие']])),
    post ? null : el('p', 'set-hint', 'В этом браузере недоступны сглаживание, мягкие тени в углах, свечение и отражения.'),
    glass ? el('p', 'set-hint', 'Первая загрузка отражений города занимает несколько секунд. Зеркальные стёкла отражают улицу в ближайших витринах.') : null,
    el('h3', null, 'Производительность'),
    group(perfSeg()),
    copyMeasurements(),
    recordButton(), gpuButton(),
    el('p', 'set-hint', TOUCH ? '«Подробно» показывает средний FPS за первую и пятую минуты боя. Замеры можно скопировать и после боя, даже если панель была выключена.' :
      '«Строка» показывает под картой города FPS, число вызовов отрисовки и время кадра для процессора и видеокарты. «Подробно» добавляет память, настройки графики, место, сеть и ошибки.')].filter(Boolean));
  p.append(top, picture, light);
  sync();
}
onBuild(panes => fill(panes.video));
onReset(() => setGfx('auto', {}, gfxState().fpsAuto));   // «Сбросить всё»: the graphics of the device again (a phone's cap of 60 too)
