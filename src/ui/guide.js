/* The arrow to the mark of the map, on the screen of the fight.
   A place chosen on the map (map.js, its golden mark) gets a slim golden arrow over the city once the map is closed. While the
   place is in view the arrow hangs over it, its point down, with the name and the distance over it. When it is not, the
   arrow rides the edge of the view and points the way to turn: along the sides, and under the crosshair for what is straight
   behind (onScreen, map-nav.mjs). The words always stand at its tail, on the side of the middle, so they are whole at any edge.
   It keeps out of the way: pale under the crosshair, gone over the sights, for the dead and behind the open map; it steps aside
   from the pointers of the events (spots, hud.js) and from the corners with the minimap and the feed. Who comes to the place is
   told so, and the arrow goes: the mark stays on the map, and a place chosen anew brings the arrow back. */
import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { $, hide, reduceMotion, write } from '../core/env.js';
import { camera } from '../render/renderer.js';
import { terrainH } from '../world/terrain.js';
import { P } from '../game/player.js';
import { MP } from '../game/mp.js';
import { edgePoint, spots } from './hud.js';
import { onScreen, stride } from './map-nav.mjs';
import { big, target } from './map.js';

const NEAR = 12, TOLD = 1800, FADE = 400;   // come: this close, m; how long it is told, and how long the arrow takes to fade, ms
const SIDE = 46, TAIL = 24;   // from the edge of the screen to the middle of the arrow, from there to the words, px
const EVENTS = [['cargoPoint', 'cargo', 30, 28], ['holyPoint', 'hill', 50, 57]];   // the pointers of the events, half the width and the height of each, px
const DOWN = Math.PI / 2;
const box = $('guide'), dart = $('guideDart'), words = $('guideWords'), name = $('guideName'), dist = $('guideDist');
const V = new THREE.Vector3(), W = { w: 60, h: 16 };   // W: the size of the words
let mark = null, ground = 0, near = NEAR, cameAt = 0, offAt = 0, textT = 0, corner = 0;
let over = false, angle = DOWN, shiftX = 0, shiftY = 0, fresh = true;   // over: it hangs over the place; shift: what it has stepped aside by

if (typeof ResizeObserver === 'function') {
  new ResizeObserver(() => { if (words.offsetWidth) { W.w = words.offsetWidth; W.h = words.offsetHeight; } }).observe(words);
}
window.addEventListener('resize', () => { corner = 0; });
// how high the arrow may ride at the sides: under the minimap with the lines below it, measured when the arrow appears
const cornerEnd = h => corner || (corner = Math.min(h * 0.5, 22 + Math.max(...['mini', 'street', 'status', 'mpSys'].map(id => $(id)?.getBoundingClientRect().bottom || 0))));

const turnTo = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function choose() {
  mark = target; cameAt = 0; fresh = true; if (!mark) return;
  ground = terrainH(mark.x, mark.z);
  near = Math.min(NEAR, Math.hypot(mark.x - P.x, mark.z - P.z) / 2);   // a place chosen a few steps away still gets its arrow
  write(name, mark.name || ''); hide(name, !mark.name); textT = 0;
}

function guideTick(dt) {
  if (target !== mark) choose();
  const now = performance.now(), d = mark ? Math.hypot(mark.x - P.x, mark.z - P.z) : 0;
  const fight = MP.on && MP.started && !STATE.mpDead && big.hidden;
  if (mark && fight && !cameAt && d <= near) { cameAt = now; write(dist, 'Вы на месте'); }
  const on = !!mark && fight && !(cameAt && now - cameAt > TOLD) && !MP.scope && !MP.glAim;
  if (on) { offAt = 0; if (box.hidden) { hide(box, false); fresh = true; corner = 0; box.getBoundingClientRect(); } }   // measured: it fades in from nothing
  else if (!box.hidden) { offAt ||= now; if (!mark || !fight || now - offAt > FADE) { hide(box); box.classList.remove('on'); } }
  if (box.hidden || !mark) return;

  // where it stands: the point of the arrow is over the roofs of the place from afar, just over a man's head beside it
  const w = window.innerWidth, h = window.innerHeight, f = camera.projectionMatrix.elements[5] * h / 2;
  V.set(mark.x, ground + 3.5 + d * 0.06, mark.z).applyMatrix4(camera.matrixWorldInverse);
  const s = onScreen(V.x, V.y, V.z, f), inset = Math.min(150, h * 0.17);
  let [x, y, way, k] = edgePoint(w / 2 + s.x, h / 2 + s.y - (s.ahead ? 20 : 0), w, h, SIDE, inset);
  over = s.ahead && k >= (over ? 0.96 : 1.02);
  if (k >= 1) { x = w / 2 + s.x; y = h / 2 + s.y - 20; }

  // aside from the pointers of the events and, at the edge, from the corners
  const side = !over && (x < SIDE * 3 || x > w - SIDE * 3); let ax = 0, ay = 0;
  if (!over && y < cornerEnd(h) && (x < w * 0.25 || x > w * 0.75)) ay = cornerEnd(h) - y;
  for (const [id, key, hw, hh] of EVENTS) {
    const [px, py] = spots[key], cx = hw + 42, cy = hh + (side ? 18 : 45);
    if ($(id).hidden || Math.abs(x - px) > cx || Math.abs(y + ay - py) > cy) continue;
    if (over) ay = py - cy - y;
    else if (side) ay = (py - cy > cornerEnd(h) - 8 ? py - cy : py + cy) - y;
    else ax = px + (px < w / 2 ? cx : -cx) - x;
  }
  const step = fresh ? 1 : 1 - Math.exp(-dt * 10);
  shiftX += (ax - shiftX) * step; shiftY += (ay - shiftY) * step;
  angle = turnTo(angle, over ? DOWN : way, step); fresh = false;
  x += shiftX; y += shiftY;

  if (!cameAt && (textT -= dt) <= 0) { textT = 0.2; write(dist, stride(Math.max(1, d))); }
  const c = Math.cos(angle), n = Math.sin(angle), r = TAIL + Math.abs(c) * W.w / 2 + Math.abs(n) * W.h / 2;
  dart.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + angle.toFixed(3) + 'rad)';
  words.style.transform = 'translate(-50%,-50%) translate(' + clamp(x - c * r, W.w / 2 + 8, w - W.w / 2 - 8).toFixed(1) + 'px,' + (y - n * r).toFixed(1) + 'px)';
  const aimed = Math.hypot(x - w / 2, y - h / 2) < 34;   // it must not cover the man in the crosshair
  box.classList.toggle('on', on); box.classList.toggle('pale', aimed); box.classList.toggle('edge', !over); box.classList.toggle('came', !!cameAt);
}
if (reduceMotion) box.classList.add('still');

export { guideTick };
