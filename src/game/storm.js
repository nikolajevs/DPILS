import { inStormHeal, stormHealRadius } from '../../server/storm.mjs';
import { STATE } from '../core/state.js';
import { P } from './player.js';
import { camera, scene } from '../render/renderer.js';
import { groundH } from '../fortress/ground-height.js';
import { $, hide, write } from '../core/env.js';
import { fxClear, fxTick, fxWall } from './storm-fx.js';
import { makeStormBeacon } from './storm-beacon.js';
import { makeStormWall, moveStormWall } from './storm-wall.js';
import { NET } from './net-clock.mjs';
import { advanceStorm } from './storm-motion.mjs';

/* ---------- the «Шторм»: the shrinking zone of the last twenty minutes of a match, drawn over the city ----------
   The server owns the circle (server/storm.mjs: it begins beyond the whole field and shrinks in nine stages towards a
   random point of open ground, the burn outside, the last survivor wins the match). The cloud bank at the edge
   of the safe circle lives in storm-wall.js, its lightning, arcs, rain, thunder and hum in storm-fx.js.
   The gold column marks the final point and its healing ring. The HUD keeps the phase, the countdown, the living and the way
   in (an arrow and the distance when you stand outside); the maps (STATE.mapOverlay of mp.js) draw the current circle,
   the next one and the final point. The wall and maps advance together by the server's clock. */

const S = { on: false, phase: 'play', pi: -1, stages: 9, kind: 'hold', from: null, to: null, cur: { x: -1000, z: 500, r: 3200 }, disp: { x: -1000, z: 500, r: 3200 }, dps: 0, final: null, alive: 0, total: 0, left: 0, roundLeft: 0, recvAt: 0, cycle: 0 };
export const stormState = S;
export { stormAudio } from './storm-fx.js';   // mp.js hooks the game's own audio context in (one context, one volume knob)

let wall = null, beacon = null;
let outK = 0, radarT = 0;
const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- the wall and the beacon ---------- */
function build() {
  if (wall) return;
  wall = makeStormWall(); scene.add(wall);
  beacon = makeStormBeacon(); scene.add(beacon.group);
}

/* ---------- the state from the server ---------- */
export function setStorm(m) {
  if (!m) return;
  const first = !S.on || S.cycle !== m.cycle;
  Object.assign(S, { on: true, phase: m.phase, pi: m.pi, stages: m.stages || 9, kind: m.kind, from: m.from, to: m.to, dps: m.dps, final: m.final, alive: m.alive, total: m.total, left: m.left, t1: m.t1, roundLeft: m.roundLeft || 0, cycle: m.cycle, recvAt: performance.now() });
  if (m.cur) S.cur = { x: m.cur.x, z: m.cur.z, r: m.cur.r };
  if (first) { Object.assign(S.disp, S.cur); outK = radarT = 0; }
  build();
  const fight = S.phase === 'play' || S.phase === 'sudden';
  wall.visible = fight && S.cur.r > 0;
  beacon.group.visible = wall.visible && !!S.final;
  const pos = beacon.group.position;
  if (beacon.group.visible && (first || pos.x !== S.final.x || pos.z !== S.final.z)) beacon.place(S.final);
  if (!beacon.group.visible) hide($('stormHeal'));
  $('stormHud').hidden = S.phase === 'end';   // the match is decided: the score chip counts down to the next one (mp.js matchLim), the storm HUD steps aside
  if (S.phase === 'end') { $('stormDist').hidden = true; $('stormHurt').hidden = true; $('stormTint').hidden = true; document.body.classList.remove('storm-out'); }
}
export function clearStorm() {
  S.on = false;
  fxClear();
  if (wall) wall.visible = false;
  if (beacon) beacon.group.visible = false;
  hide($('stormHeal'));
  $('stormHud').hidden = true; $('stormDist').hidden = true; $('stormHurt').hidden = true; $('stormFlash').hidden = true; $('stormTint').hidden = true;
  document.body.classList.remove('storm-out');
}

/* ---------- the frame ---------- */
export function stormTick(dt, now) {
  if (!S.on) return;
  const age = advanceStorm(S, now, NET.count ? NET.server(now) : null);
  const c = S.disp, fight = S.phase === 'play' || S.phase === 'sudden';
  const dx = P.x - c.x, dz = P.z - c.z, dist = Math.hypot(dx, dz), outside = fight && dist >= c.r;
  outK += ((outside ? 1 : 0) - outK) * Math.min(1, dt * 3);
  // the wall follows the circle
  wall.visible = fight && c.r > 0;
  beacon.group.visible = wall.visible && !!S.final;
  moveStormWall(wall, c, dt, outK, S.kind === 'shrink');
  fxTick(dt, now, c, S.phase); fxWall(wall.material.uniforms);
  const ring = beacon.group.visible ? stormHealRadius(c, S.final) : 0;
  const inside = !STATE.mpDead && inStormHeal(P, S.final, ring, groundH);
  if (beacon.group.visible) beacon.tick(dt, ring, inside);
  hide($('stormHeal'), !inside);
  // the HUD: the phase, the countdown, the living
  const left = Math.max(0, S.left - age), roundLeft = Math.max(0, S.roundLeft - age);
  const ph = $('stormPhase');
  const label = S.phase === 'end' ? 'РАУНД ЗАВЕРШЁН' : S.phase === 'sudden' ? (c.r > 0 ? 'ФИНАЛ · ЗОНА ИСЧЕЗАЕТ' : 'ФИНАЛ · ЗОНА ИСЧЕЗЛА') : S.kind === 'shrink' ? 'ЗОНА СУЖАЕТСЯ' : 'ЗОНА СТАБИЛЬНА';
  if (ph.textContent !== label) { ph.textContent = label; ph.dataset.kind = S.phase === 'sudden' ? 'sudden' : S.kind; }
  write($('stormTimer'), fmt(left));
  const sub = S.phase === 'play' ? 'этап ' + (S.pi + 1) + '/' + S.stages + ' · до конца ' + fmt(roundLeft) : S.phase === 'sudden' ? 'последний выживший побеждает' : 'до следующего раунда';
  const subEl = $('stormSub'); if (subEl.textContent !== sub) subEl.textContent = sub;
  const al = $('stormAlive'); if (al.textContent !== String(S.alive)) al.textContent = String(S.alive);
  { const d = $('stormHud').dataset; if (d.phase !== S.phase) d.phase = S.phase; }
  // the way in: the arrow to the middle and the distance to the edge while you stand outside
  const distEl = $('stormDist');
  if (outside && c.r > 0) {
    // Ground bearing, independent of pitch and clipping: straight back points down.
    $('stormArrow').style.transform = 'rotate(' + (Math.atan2(-dx, dz) + camera.rotation.y).toFixed(3) + 'rad)';
    write($('stormDistN'), Math.max(1, Math.round(dist - c.r)) + ' м');
    hide(distEl, false);
  } else hide(distEl);
  hide($('stormHurt'), !outside);
  hide($('stormTint'), !outside);
  document.body.classList.toggle('storm-out', outside);
  // the radar: the whole circle at a glance, the next one, the final point and you
  if ((radarT -= dt) <= 0) { radarT = 0.2; drawRadar(c, outside); }
}

// The same gold diamond on the radar and both maps. At close zoom trace the real healing radius.
function markBeacon(ctx, x, y, ppm) {
  const radius = stormHealRadius(S.disp, S.final) * ppm;
  ctx.save();
  ctx.translate(x, y);
  if (radius > 8) {
    ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 190, 45, .19)'; ctx.fill();
    ctx.lineWidth = 1.6; ctx.strokeStyle = '#ffcd54'; ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(7, 0); ctx.lineTo(0, 7); ctx.lineTo(-7, 0); ctx.closePath();
  ctx.fillStyle = '#ffd25b'; ctx.fill();
  ctx.lineWidth = 1.35; ctx.strokeStyle = '#40290b'; ctx.stroke();
  ctx.fillStyle = '#40290b'; ctx.fillRect(-1, -3.5, 2, 7); ctx.fillRect(-3.5, -1, 7, 2);
  ctx.restore();
}

function drawRadar(c, outside) {
  const cv = $('stormRadar'); if (!cv) return;
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, mx = W / 2, my = H / 2;
  g.clearRect(0, 0, W, H);
  const sc = 52 / Math.max(20, c.r);
  // the danger beyond the edge
  g.save();
  g.beginPath(); g.rect(0, 0, W, H); if (c.r > 0) g.arc(mx, my, c.r * sc, 0, 6.2832, true);
  g.fillStyle = 'rgba(40, 54, 130, .30)'; g.fill('evenodd');
  g.restore();
  if (c.r > 0) {
    g.beginPath(); g.arc(mx, my, c.r * sc, 0, 6.2832);
    g.lineWidth = 1.6; g.strokeStyle = 'rgba(87, 200, 255, .95)'; g.stroke();
  }
  if (S.phase === 'play' && S.to) {   // the next circle
    g.beginPath(); g.arc(mx + (S.to.x - c.x) * sc, my + (S.to.z - c.z) * sc, Math.max(1.5, S.to.r * sc), 0, 6.2832);
    g.setLineDash([3, 3]); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.8)'; g.stroke(); g.setLineDash([]);
  }
  if (c.r > 0 && S.final) markBeacon(g, mx + (S.final.x - c.x) * sc, my + (S.final.z - c.z) * sc, sc);
  // you: the dot inside, or pressed to the rim with the true bearing
  let px = (P.x - c.x) * sc, pz = (P.z - c.z) * sc; const pl = Math.hypot(px, pz);
  if (pl > 56) { px *= 56 / pl; pz *= 56 / pl; }
  g.beginPath(); g.arc(mx + px, my + pz, 3, 0, 6.2832);
  g.fillStyle = outside ? '#ff5a4d' : '#fff'; g.fill();
  g.lineWidth = 1; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke();
}

/* ---------- the circles on the city maps (the minimap and the full map, STATE.mapOverlay of mp.js) ---------- */
export function stormMapOverlay(ctx, cx, cz, ppm, w, h) {
  if (!S.on || S.phase === 'end') return;
  const c = S.disp, x = w / 2 + (c.x - cx) * ppm, y = h / 2 + (c.z - cz) * ppm, r = Math.max(1, c.r * ppm);
  ctx.save();
  if (c.r <= 0) {
    ctx.fillStyle = 'rgba(38, 52, 128, .20)'; ctx.fillRect(0, 0, w, h);
    ctx.restore(); return;
  }
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.arc(x, y, r, 0, 6.2832, true);
  ctx.fillStyle = 'rgba(38, 52, 128, .20)'; ctx.fill('evenodd');   // the storm beyond the edge
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832);
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(87, 200, 255, .95)'; ctx.stroke();
  if (S.phase === 'play' && S.to) {   // the next circle: where the run goes
    const nx = w / 2 + (S.to.x - cx) * ppm, ny = h / 2 + (S.to.z - cz) * ppm, nr = Math.max(1, S.to.r * ppm);
    ctx.beginPath(); ctx.arc(nx, ny, nr, 0, 6.2832);
    ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke(); ctx.setLineDash([]);
  }
  if (S.final) markBeacon(ctx, w / 2 + (S.final.x - cx) * ppm, h / 2 + (S.final.z - cz) * ppm, ppm);
  ctx.restore();
}
