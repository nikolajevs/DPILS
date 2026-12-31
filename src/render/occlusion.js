import { camera, renderer } from './renderer.js';
import { OPEN_R } from './materials.js';
import { BINS, NEAR_EYE, SLICES, seenBox } from './horizon.mjs';
import { BLD } from '../world/data.js';
import { detAmp } from '../world/terrain.js';

/* ---------- what stands behind the houses is not drawn ----------
   On foot the city is what the nearest rows of houses leave of it, yet every frame went out with all that lay in the
   direction of the look, to the haze: of the 3 million triangles of a view at «низкая» and the 6 at «высокая» more than
   half stood wholly behind houses. The video card worked out the place of each of their corners (the lift by the terrain
   too) only to find every pixel taken: on the built-in Intel graphics that was a third of the frame.

   The houses hide by the rule of src/render/horizon.mjs, strictly: a thing is left out only when no eye within a metre or
   four of the one asked about could see any of its box. So nothing pops up late and nothing is missing, however fast the
   player turns; what the rule cannot tell is drawn. The sums (5–10 ms an eye) run in a Web Worker:
   – addBoxes, while the city is put together: the boxes of all that stands still, in world metres with every lift the
     terrain may give (src/world/lift-range.js) → where they begin in the answer (OCC.hidden: a byte a box, 1: hidden);
   – openOcclusion, once the city is built: the houses and the boxes go to the worker;
   – occFrame, before the scene is drawn: whether the last answer holds for the eye as it stands (OCC.on), and a new
     question in good time before it stops to — about the place where the eye will be, as it moves now. After a jump
     (a respawn) there is no answer for a frame or three, and all is drawn, as before.
   hiddenBox tells the same of any other box — of what moves, of what was built later — from the horizons the answer
   brings along.

   Only the picture of the eye itself leaves things out: a house hidden from the player still throws its shadow, stands
   in the glass and in the city cubes. OCC.main is on while the scene is drawn for the eye (renderCity,
   src/render/post.js) and off in the shadow passes within, where OCC.shadow is. OCC.under is on while the wet street is
   given its picture (src/render/street-mirror.js): the eye mirrored under the ground sees less over the houses than the eye itself, so what
   is hidden from the one is hidden from the other.

   What hides: every house drawn from its outline (the roof record rf, src/buildings/roofs.js: not those the landmarks,
   the schools and the shops draw, nor one with a passage through it), closed all round (shut: not raised on posts, not
   a shed of the detail tiles), up to its eaves; not an open hall. The homes are hollow and near the eye their glass and
   doors stand open (OPEN_R, src/render/materials.js), so a home hides only from farther than that.
   localStorage 'dpils-nohorizon' set to 1, or __city.OCC.off = true, draws all (to compare); OCC.whole = true all of the
   rooms (openings.mjs). */
const OCC = { on: false, main: false, under: false, shadow: false, off: false, whole: false, hidden: null, stamp: 0, boxes: 0, houses: 0, asked: 0, ms: 0, open: 0, held: 0, frames: 0 };   // stamp: the number of the answer; held: the frames it held for
try { OCC.off = localStorage.getItem('dpils-nohorizon') === '1'; } catch (e) {}

const lists = []; let count = 0, sealed = false;
function addBoxes(b) { if (sealed) return -1; const at = count; lists.push(b); count += b.length / 6; return at; }

/* The margins an eye is asked for: the houses shrunk by so much in plan and in height. SLACK of it covers the facades,
   drawn up to a hand's breadth inside the outline (facadeSink, src/buildings/buildings.js); the rest is how far the eye
   may go before the answer no longer holds. The wide one is for the wheel. */
const SLACK = 0.25, MARGINS = [[2, 1.5], [4, 1.8]], FAST = 9;   // metres; metres a second
let worker = null, houses = null, ready = false, busy = false, spare = null, cur = null, sent = 0, lag = 40;
let px = 0, pz = 0, py = 0, pt = 0, vx = 0, vz = 0;

function outlines() {
  const pts = [], at = [0], ring = [0], top = [], open = [], ridge = [];
  for (const b of BLD) {
    const r = b.rf; if (!b.shut || !r || !Number.isFinite(r.lo) || b.wh && !b.wh.house) continue;
    for (const q of [b.ring, ...(b.holes || [])]) { for (let i = 0; i < q.length; i++) pts.push(q[i]); at.push(pts.length / 2); }
    ring.push(at.length - 1); open.push(b.wh ? OPEN_R : 0);
    top.push(r.lo - detAmp(b.bb[0], b.bb[1], b.bb[2], b.bb[3]));   // far from the eye the house stands on the ground without its fine detail
    ridge.push(Math.max(r.y, r.wt));
  }
  return { n: top.length, pts: Float32Array.from(pts), at: Int32Array.from(at), ring: Int32Array.from(ring), top: Float32Array.from(top), open: Float32Array.from(open), ridge: Float32Array.from(ridge) };
}
function openOcclusion() {
  sealed = true; const boxes = new Float32Array(6 * count); let o = 0; for (const l of lists) { boxes.set(l, o); o += l.length; } lists.length = 0;
  if (OCC.off || typeof Worker === 'undefined' || !count) return;
  try {
    houses = outlines(); if (!houses.n) return;
    worker = new Worker(new URL('./occlusion-worker.mjs', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: m }) => { if (m.ready) { ready = true; return; } answer(m); };
    worker.onerror = worker.onmessageerror = e => { if (e.preventDefault) e.preventDefault(); console.warn('occlusion: the worker failed, all of the city is drawn: ' + (e.message || 'it did not start')); worker.terminate(); worker = cur = null; ready = false; };
    worker.postMessage({ houses, boxes, margins: MARGINS }, [boxes.buffer]);
    OCC.boxes = count; OCC.houses = houses.n;
  } catch (e) { console.warn('occlusion: no worker, all of the city is drawn: ' + e.message); worker = null; }
}
function answer(m) {
  busy = false; OCC.ms = performance.now() - sent; lag += (OCC.ms - lag) * 0.2;
  if (cur) spare = cur; cur = m; OCC.stamp++;
}
function ask(x, y, z, m) {
  const s = spare || { hidden: new Uint8Array(count), slices: new Float32Array(SLICES.length * BINS) }; spare = null;
  busy = true; sent = performance.now(); OCC.asked++;
  worker.postMessage({ x, y, z, m, hidden: s.hidden, slices: s.slices }, [s.hidden.buffer, s.slices.buffer]);
}
// whether the eye stands in the house h, or so near to it that the near plane may cut into its wall
function inside(h, x, y, z, r) {
  if (y > houses.ridge[h] + r) return false;
  const P = houses.pts, r0 = houses.ring[h]; let c = false, o = false;
  for (let k = r0; k < houses.ring[h + 1]; k++) for (let a = houses.at[k], b = houses.at[k + 1], i = a, j = b - 1; i < b; j = i++) {
    const ax = P[2 * j], az = P[2 * j + 1], dx = P[2 * i] - ax, dz = P[2 * i + 1] - az;
    if ((az > z) !== (az + dz > z) && x < dx * (z - az) / dz + ax) { if (k === r0) c = !c; else o = !o; }
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), ex = x - ax - t * dx, ez = z - az - t * dz;
    if (ex * ex + ez * ez < r * r) return true;
  }
  return c && !o;
}
function holds(x, y, z) {
  if (!cur) return false;
  const [e, ey] = MARGINS[cur.m], d = Math.hypot(x - cur.x, z - cur.z); if (d > e - SLACK || Math.abs(y - cur.y) > ey - 0.1) return false;
  const t = Math.tan(camera.fov * Math.PI / 360), reach = camera.near * Math.sqrt(1 + t * t * (1 + camera.aspect * camera.aspect));   // the farthest corner of the near plane
  if (reach > NEAR_EYE) return false;
  for (const h of cur.near) if (inside(h, x, y, z, reach)) return false;
  return true;
}
// before anything of the frame is drawn for the eye
function occFrame() {
  OCC.on = false; if (!ready || OCC.off) return;
  const { x, y, z } = camera.position, now = performance.now(), dt = (now - pt) / 1000;
  if (dt > 0) { const k = Math.min(1, dt / 0.15), j = Math.hypot(x - px, z - pz) > 40 * dt + 3; vx += ((j ? 0 : (x - px) / dt) - vx) * k; vz += ((j ? 0 : (z - pz) / dt) - vz) * k; }   // j: a jump, no speed
  px = x; py = y; pz = z; pt = now;
  OCC.on = holds(x, y, z); OCC.hidden = OCC.on ? cur.hidden : null; OCC.frames++; if (OCC.on) OCC.held++;
  if (busy) return;
  const v = Math.hypot(vx, vz), m = v > FAST ? 1 : 0, wait = Math.max(0.03, 2 * lag / 1000);
  if (OCC.on && (cur.m === m || v > 1)) {   // still good when the next one comes? (the wide margins are given up for the narrow ones once the eye stands)
    const nx = x + vx * wait, nz = z + vz * wait, [e, ey] = MARGINS[cur.m];
    if (Math.hypot(nx - cur.x, nz - cur.z) < (e - SLACK) * 0.8 && Math.abs(y - cur.y) < (ey - 0.1) * 0.6) return;
  }
  // about a place ahead: where the eye will be when the answer comes, and as far on as half a second takes it — or a
  // little more than half the margin, so that the answer holds from the start
  const lead = lag / 1000 + (v > 0.5 ? Math.min(0.5, (MARGINS[m][0] - SLACK) * 0.6 / v) : 0);
  ask(x + vx * lead, y, z + vz * lead, m);
}
// whether the box (world metres) is hidden from the eye: only while OCC.on
function hiddenBox(x0, z0, x1, z1, y1) { return !seenBox(cur.slices, cur.x, cur.y, cur.z, x0, z0, x1, z1, y1); }

// the shadow passes within the picture of the eye leave nothing out
{ const sm = renderer.shadowMap, draw = sm.render; sm.render = function (...a) { const { main, shadow } = OCC; OCC.main = false; OCC.shadow = true; try { return draw.apply(this, a); } finally { OCC.main = main; OCC.shadow = shadow; } }; }

export { OCC, addBoxes, hiddenBox, occFrame, openOcclusion };
