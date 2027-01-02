import { STATE } from '../core/state.js';
import { updateHud } from '../ui/hud.js';
import { big, drawMini, mapFrame, mapTick } from '../ui/map.js';
import { guideTick } from '../ui/guide.js';
import { renderFrame, updateLod, updateSun } from '../render/post.js';
import { GFX, dayTick } from '../render/lighting.js';
import { P, step } from './player.js';
import { MP, mpLabels, mpTick, ownSteps, aimPunch } from './mp.js';
import { carCam, carDrive, driving } from './vehicles.js';
import { selfTick } from './mirror-self.js';
import { stormLight } from './storm-fx.js';
import { camShake } from './nades.js';
import { perfSample, perfTick } from './perf.js';
import { updateTags, updateTransit } from '../transit/transit.js';
import { lmTick } from '../landmarks/index.js';
import { borderTick } from '../landmarks/border.js';
import { aheadLeft, lazyTick } from '../landmarks/lazy-tiles.js';
import { ladTick } from '../buildings/ladders.js';
import { detailEye, sky, terrainH } from '../world/terrain.js';
import { U, VIEW, camera, renderer, scene } from '../render/renderer.js';
import { frameSize } from '../render/frame-size.mjs';
import { paceFull, paceMark } from '../render/gputime.js';
import { PART, REC, cardBegin, cardEnd, part } from '../render/parts.js';
import { ORDER } from '../render/order.js';
import { staticTick } from '../render/static-world.js';
import { $, reduceMotion } from '../core/env.js';
import { onBack } from '../core/away.js';
import { begin, turn } from '../core/turns.mjs';
import { streetNext } from '../render/street-mirror.js';

/* ---------- frame loop ---------- */
let seenW = 0, seenH = 0;
function resize(gfx = GFX) {
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight); seenW = w; seenH = h;
  const size = frameSize(w, h, window.devicePixelRatio || 1, gfx.pr, gfx.upscale);
  VIEW.w = size.w; VIEW.h = size.h; VIEW.upscale = size.upscale;
  renderer.setDrawingBufferSize(w, h, size.ratio);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', () => resize()); resize({ pr: 1 });   // before applyGfx
// a phone turned while the page was hidden does not always tell it, and gives the new size a moment later: everybody who listens to the resize hears of it
const sizeAgain = () => { if (window.innerWidth !== seenW || window.innerHeight !== seenH) window.dispatchEvent(new Event('resize')); };
onBack(() => { sizeAgain(); setTimeout(sizeAgain, 400); setTimeout(sizeAgain, 1200); });
/* The near plane cuts away whatever is closer to the eye. Its corners lie farther out than its centre, the more so the
   wider the field of view (up to 100° in the game) and the screen: at 0.3 m they reached 0.5–0.8 m, past the 0.45 m the
   player keeps from a wall (collide in player.js), and a look along a wall or up a wall cut into it and showed the rooms
   and streets behind. So the plane comes in until its farthest corner is 0.22 m from the eye; high in the free camera of
   the dead man (and over the city before the start) it goes out again for the depth precision of the far city. */
const NEAR_REACH = 0.22;
function nearPlane() {
  const t = Math.tan(camera.fov * Math.PI / 360), corner = Math.sqrt(1 + t * t * (1 + camera.aspect * camera.aspect));
  const n = Math.min(0.3, NEAR_REACH / corner);
  return P.fly || !STATE.started ? Math.max(n, Math.min(1, (P.y - terrainH(P.x, P.z)) * 0.01)) : n;
}
let last = performance.now(), clock = 0, hiddenFor = 0, due = 0;
const view = $('view');
function frame(now, loop = true) {
  if (loop) requestAnimationFrame(frame);
  /* The cap of the frame rate (the «Графика» tab, GFX.fps): a frame of the screen before its time is skipped whole —
     the 120 Hz screen of a phone drew every frame twice as often as a 60 cap needs, for its battery and its heat. due:
     the time the next frame may be drawn, kept on the cap's own grid, so the mean rate is the cap and not the nearest
     divisor of the screen's rate (a 144 Hz screen draws 60, not 72 or 48); 2 ms early still counts (the timestamps of
     the frames jitter); a whole slot missed starts the grid anew from this frame.
     Before it, on a phone: a tick while the video card still has frames enough is skipped too (paceFull). */
  if (paceFull()) return;
  if (GFX.fps) {
    const iv = 1000 / GFX.fps;
    if (now < due - 2) return;
    due = (now - due > iv ? now : due) + iv;
  }
  const t0 = performance.now();   // CPU frame time: everything below, up to perfSample
  begin(streetNext(), STATE.warmView || STATE.cityHidden);   // the large works that come now and then share the frames out (src/core/turns.mjs)
  if (REC.on) { REC.frame(now); part(PART.game); }   // a record of the fight (frame-record.js)
  const dt = Math.min(0.05, (now - last) / 1000); perfTick(Math.min(5, (now - last) / 1000), now); last = now; clock += dt;
  if (STATE.started) { if ($('start').hidden && big.hidden && !(MP.on && MP.dead)) { if (driving()) carDrive(dt); else step(dt); } }   // at the wheel the car moves the player (vehicles.js)
  else if (!STATE.warmView) { STATE.introT += reduceMotion ? 0 : dt; P.yaw = 0.6 + STATE.introT * 0.05; P.x = -1350 + Math.sin(P.yaw) * 420; P.z = 1250 + Math.cos(P.yaw) * 420; P.y = 150 + terrainH(P.x, P.z); P.pitch = -0.33; }
  mpTick(dt);
  const avatar = selfTick();
  if (MP.on) ownSteps(dt, avatar);   // after the pose, so the water meets the planted boot
  updateTransit(dt);
  lmTick(); borderTick(dt, camera.position); ladTick(); dayTick();   // dayTick: the sun and the light of the running day (lighting.js)
  stormLight();   // the storm's flashes and its dark over the day's own light (storm-fx.js): after dayTick, which rewrites it
  if (!reduceMotion) U.time.value = clock;
  staticTick(now);   // the frozen matrices of the built city: one that moved gets its own back (src/render/static-world.js)
  // the full map covers the city: outside the game the 3D picture is not drawn while it is open (the last frame stays)
  if (!big.hidden) { mapFrame(); if (!STATE.mp) return; }
  /* Outside a fight the city canvas is faded out behind the start card and the lobby (src/ui/startfx.js): the whole
     city at the top quality was drawn there every frame for no one, beside the card's own grid and the lobby's
     figure. It is not drawn once it has been hidden for longer than its fade (the first frames after the build are
     drawn all the same: the shadow maps and the uploads are done before the fight). perf.js leaves these frames out. */
  hiddenFor = view.classList.contains('shown') ? 0 : hiddenFor + dt;
  STATE.cityHidden = hiddenFor > 1.5 && !STATE.warmView;   // the place of the spawn is drawn behind the card before the fight (mp.js enterFight)
  if (STATE.cityHidden) {   // but the place the player will come to is built meanwhile (lookAhead, src/landmarks/lazy-tiles.js)
    if (aheadLeft()) { if ((STATE.lodTimer -= dt) <= 0) { STATE.lodTimer = 0.3; updateLod(); } lazyTick(); }
    return;
  }
  const bob = (!P.fly && STATE.started && !reduceMotion) ? Math.sin(P.walked * 2.1) * 0.035 : 0;
  if (!carCam(camera, dt)) {
    const view = MP.footCam;
    if (view) { camera.position.set(view.x, view.y, view.z); camera.rotation.set(view.pitch, P.yaw, 0); }
    else { camera.position.set(P.x, P.y + bob - (reduceMotion ? 0 : P.land), P.z); camera.rotation.set(P.pitch, P.yaw, 0); }
  }
  aimPunch(camera); camShake(camera);
  const far = GFX.far + Math.max(0, P.y - 2) * 9; scene.fog.far = far;
  const near = nearPlane();
  if (Math.abs(camera.far - (far + 100)) > 20 || Math.abs(camera.near - near) > near * 0.05) { camera.far = far + 100; camera.near = near; camera.updateProjectionMatrix(); }
  sky.position.copy(camera.position); detailEye(camera.position);   // the 1 m detail of the ground fades out far from the eye (src/world/terrain.js)
  updateSun();
  const b0 = performance.now(); part(PART.build);
  if ((STATE.lodTimer -= dt) <= 0 && turn('lod')) { STATE.lodTimer = 0.3; updateLod(); REC.lod = true; }
  lazyTick();   // the yards and the fences near the eye, a few milliseconds a frame (src/landmarks/lazy-tiles.js)
  // STATE.still: only the tools set it (tools/quick.mjs), a frame then costs seconds and is drawn when a picture is asked for
  const gpuMeasure = STATE.started;   // GPU frame time (gputime.js): only while the HUD is live — during the build and the intro three streams textures, and the counter is hidden anyway
  part(PART.prep); if (gpuMeasure) cardBegin();
  const d0 = performance.now();
  try { if (!STATE.still) renderFrame(); } finally { if (gpuMeasure) cardEnd(); }
  const drawMs = performance.now() - d0; part(PART.screen);
  camera.updateMatrixWorld(); updateTags(); mpLabels(); guideTick(dt);
  if (STATE.started) { if ((STATE.hudTimer -= dt) <= 0) { STATE.hudTimer = 0.25; updateHud(); } if ((STATE.mapTimer -= dt) <= 0 && turn('map', 5)) { STATE.mapTimer = 0.15; drawMini(); } if (big.hidden) mapTick(2); }
  if (!STATE.still) paceMark(performance.now() - t0);
  perfSample(performance.now() - t0, drawMs, Math.max(0, ORDER.chosen - d0), d0 - b0);
  if (REC.on) { part(-1); REC.done(performance.now() - t0); }
}

export { clock, frame, resize };
