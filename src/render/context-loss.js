import { renderer } from './renderer.js';
import { RELEASE } from './release.js';
import { onBack } from '../core/away.js';
import { showOver } from '../ui/over-panel.js';

/* ---------- the video card took the picture away ----------
   A phone short of memory takes the WebGL context of a hidden page, and sometimes of a visible one. The arrays and the
   canvases of the city are gone by then (src/render/release.js), so it cannot be sent again: the page is loaded anew.
   Not while the page is hidden: the city is built when somebody waits for it. And not without end: a phone that has no
   room for the city would lose it again after every loading, so after two times within ten minutes the page asks first.
   'dpils-picture-lost' tells the others (mp.js leaves the fight, start.js comes back to the lobby after the loading). */
const TIMES = 2, WITHIN = 600000, WAIT = 4000, KEY = 'dpils.gl';   // WAIT: how long the browser is given to bring the context back; a page loaded anew gets a new one in any case
const cv = renderer.domElement;
let lost = false, timer = 0;
const past = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]').filter(t => Date.now() - t < WITHIN); } catch (e) { return []; } };
function reload() { try { sessionStorage.setItem(KEY, JSON.stringify([...past(), Date.now()])); } catch (e) { /* no storage */ } location.reload(); }
function plan(wait) {
  if (!lost || document.hidden) return;
  clearTimeout(timer);
  const often = past().length >= TIMES;
  showOver({ top: true, kick: 'Графика', title: 'Игра потеряла картинку', main: { label: 'Загрузить заново', run: reload },
    text: often ? 'Видеопамяти не хватает уже не первый раз подряд. Закройте другие приложения и вкладки, потом загрузите игру заново.' : 'Устройство освободило видеопамять игры. Город сейчас загрузится заново.' });
  if (!often) timer = setTimeout(reload, wait);
}
cv.addEventListener('webglcontextlost', () => {
  if (lost || (!RELEASE.attrs && !RELEASE.canvases)) return;   // nothing let go yet: three sends everything again by itself
  lost = true; console.warn('context-loss: the WebGL context is gone, the city has to be built again');
  window.dispatchEvent(new Event('dpils-picture-lost')); plan(WAIT);
});
cv.addEventListener('webglcontextrestored', () => plan(1500));
onBack(() => plan(1500));
