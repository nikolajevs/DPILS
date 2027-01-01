import { STATE } from '../core/state.js';
import { PERF } from '../game/perf.js';
import { P } from '../game/player.js';
import { ROAD, inWater } from '../world/data.js';
import { $, C, NAMES } from '../core/env.js';
import { SET } from '../game/settings.js';
import { TOUCH } from '../render/device.js';
import { debugPanel } from './debug-panel.js';

/* ---------- HUD ----------
   The street plate over the corner, the compass, the coordinates and the performance line of the status, or the full
   panel in its place (F3: src/ui/debug-panel.js). A touch screen has no room for the status: it shows the frame rate
   of the fight beside the ping, and the panel when it is asked for. */
const elStreet = $('street'), stHead = $('stHead'), stPos = $('stPos'), stPerf = $('stPerf'), mpFps = $('mpFps'); STATE.hudTimer = 0;
const WIND = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
// The map stays north-up. The server numbers the raid sides clockwise from north, just like the heading.
const compass = $('miniCompass');
const points = WIND.map((name, i) => {
  const mark = document.createElement('span');
  mark.textContent = name;
  mark.style.gridArea = name;
  mark.style.setProperty('--bearing', i * 45 + 'deg');
  if (i % 2) mark.className = 'diagonal';
  compass.appendChild(mark);
  return mark;
});
export function markRaidSides(sides) {
  points.forEach((mark, i) => mark.classList.toggle('raid', sides.includes(i)));
}

function updateHud() {
  let best = 1e9, name = -1;
  ROAD.near(P.x, P.z, 38, (id, d) => { const n = ROAD.s[id * 6 + 5]; if (n >= 0 && d < best) { best = d; name = n; } });
  elStreet.textContent = P.fly ? 'Daugavpils' : name >= 0 ? NAMES[name] : inWater(P.x, P.z) ? 'Daugava' : '—';
  const deg = ((-P.yaw * 180 / Math.PI) % 360 + 360) % 360;
  stHead.textContent = 'курс ' + String(Math.round(deg) % 360).padStart(3, '0') + '° ' + WIND[Math.round(deg / 45) % 8];
  const lat = C.lat0 - P.z / C.ky, lon = C.lon0 + P.x / C.kx;
  stPos.textContent = lat.toFixed(4) + '° с. ш., ' + lon.toFixed(4) + '° в. д.';
  mpFps.textContent = PERF.fps + (TOUCH ? ' FPS' : ' кадр/с');
  if (SET.perfHud === 2) debugPanel();
  if (SET.perfHud !== 1) return;
  // the performance line (settings or F3): frame rate, draw calls of the last frame, average CPU and GPU frame time
  stPerf.textContent = PERF.fps + ' кадр/с · ' + PERF.calls + ' вызовов · CPU ' + PERF.cpu.toFixed(1) + ' мс · GPU ' + (PERF.gpuOk && PERF.gpuSeen ? PERF.gpu.toFixed(1) + ' мс' : 'н/д');
}

/* The stack of the event panels at the top of the fight (#evStack: Шторм, Царь горы, Штурм Динабурга, Груз). Its
   height goes to CSS as --evh on :root, and body.ev-on while any of them shows, so the kill feed, the grenade menu, the
   item hint and the banner of a phone step aside from it (style.css, «the event panels»). */
const evStack = $('evStack');
let evBottom = 0;   // the lower edge of the column on the screen while a panel shows, else 0 (for edgePoint)
if (evStack && typeof ResizeObserver === 'function') {
  let evH = -1;
  const evEdge = () => { const r = evStack.getBoundingClientRect(); evBottom = r.height > 0 ? r.bottom : 0; };
  new ResizeObserver(() => {
    evEdge();
    const h = Math.round(evStack.getBoundingClientRect().height);
    if (h === evH) return; evH = h;
    document.documentElement.style.setProperty('--evh', h + 'px');
    document.body.classList.toggle('ev-on', h > 0);
  }).observe(evStack);
  // the column moves without changing its size: to the top in the storm (body.storm), with the window's shape
  new MutationObserver(evEdge).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', evEdge);
}
/* Where a pointer at the screen edge (to the crate: cargo.js, to the hill: holy.js) may stand. The ray from the middle
   of the view towards the target (sx, sy: its place on the screen) ends on a box that keeps the pointer whole on the
   screen (mx, my: half its size and a margin), off the score plate and the column of the event panels at the top and,
   on a touch screen, off the thumbs' buttons: the box's middle stands a little above the screen's, so a pointer to
   the side rises over the arc of the right thumb, and its bottom stays over the weapons and the health. Returns
   [x, y, angle of the ray, k]: k >= 1 when the target itself stands inside the box (holy.js hangs its medallion over
   the crown then). */
const coarse = (() => { try { return matchMedia('(pointer: coarse)'); } catch (e) { return { matches: false }; } })();
function edgePoint(sx, sy, w, h, mx, my) {
  const touch = coarse.matches;
  const T = Math.max(my, Math.max(evBottom, 50) + 30), B = touch ? h - Math.max(150, h * 0.34) : h - my;
  const L = touch ? mx + 60 : mx, R = w - mx;
  const cx = w / 2, cy = Math.min(B - 1, Math.max(T + 1, touch ? h * 0.4 : h / 2));
  const dx = sx - cx, dy = sy - cy;
  const kx = dx > 0 ? (R - cx) / dx : dx < 0 ? (cx - L) / -dx : Infinity;
  const ky = dy > 0 ? (B - cy) / dy : dy < 0 ? (cy - T) / -dy : Infinity;
  const k = Math.max(0, Math.min(kx, ky));
  return [cx + dx * k, cy + dy * k, Math.atan2(dy, dx), k];
}

// the middles of the pointers of the events as they stand now (cargo.js, holy.js), while those show: the arrow to the mark of the map steps aside from them (guide.js)
const spots = { cargo: [0, 0], hill: [0, 0] };

export { updateHud, edgePoint, spots };
