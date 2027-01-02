/* The «Штурм Динабурга» event on the page (server/game.mjs owns the rules, SIEGE in server/combat.mjs): the
   reconstruction of the 1812 siege. The protective dome over the fortress while the garrison prepares — a geodesic
   shield of glass plates that lets nobody across, its rise and its fall — is src/game/siege-dome.js. This module draws
   the altar marker at the cannon fountain in the garden (a light column, a capture ring that fills as the attackers
   hold it, the world label), the event HUD (the phase clock, the two side buttons of the registration, the altar
   progress of the assault), the minimap picture and the flash of the prize. The rules, the phases, the balance and
   the loot are the server's — this is the picture. */
import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { P } from './player.js';
import { PAD, padKey } from './pad-hint.js';
import { camera, scene } from '../render/renderer.js';
import { $, hide, reduceMotion, write } from '../core/env.js';
import { SIEGE } from '../../server/combat.mjs';
import { domeClear, domeFall, domeFallAge, domeShow, domeTick, domeUp } from './siege-dome.js';
import { ADD } from '../render/add-blend.js';
export { siegeAudio, domeHit, domeCross } from './siege-dome.js';

const S = { on: false, id: 0, phase: 'reg', left: 0, recvAt: 0, counts: { a: 0, d: 0 }, prog: 0, contest: null, holdMs: SIEGE.holdMs, capR: SIEGE.capR, altar: { ...SIEGE.altar, gy: 0 }, area: { cx: SIEGE.cx, cz: SIEGE.cz, r: SIEGE.r }, dome: null, lastDome: null, names: { ...SIEGE.names }, mySide: null };
export const siegeNet = { join: null };   // mp.js wires it to the socket: the registration buttons send through it
const ATK = new THREE.Color('#3f7fd6'), DEF = new THREE.Color('#d84331'), NEUTRAL = new THREE.Color('#ffd27a');
const sideColor = s => s === 'a' ? ATK : s === 'd' ? DEF : NEUTRAL;
const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- the altar: the cannon fountain in the garden ---------- */
const BEAM_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const BEAM_FS = [
  'uniform vec3 uColor; uniform float uTime; uniform float uOpacity; varying vec2 vUv;',
  'void main(){ float fall = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.25); float shimmer = 0.78 + 0.22 * sin(uTime * 2.2 + vUv.y * 9.0); gl_FragColor = vec4(uColor, uOpacity * fall * shimmer); }',
].join('\n');
const RING_FS = [
  'uniform vec3 uColor; uniform float uProg; uniform float uTime; uniform float uContest; uniform float uOwner; uniform float uCapR; varying vec2 vUv;',
  'void main(){',
  '  vec2 p = (vUv - 0.5) * 2.0; float r = length(p) * (uCapR + 1.0);',
  '  float ring = smoothstep(0.55, 0.0, abs(r - uCapR) - 0.32);',
  '  float a01 = fract(atan(p.y, p.x) / 6.28318 + 0.25);',
  '  float arc = smoothstep(0.5, 0.0, abs(r - (uCapR - 1.35)) - 0.3) * step(a01, uProg);',
  '  float pulse = 0.62 + 0.38 * sin(uTime * 3.0);',
  '  float alpha = ring * (uOwner > 0.5 ? 0.72 : 0.42) * pulse + arc * 0.9;',
  '  alpha *= uContest > 0.5 ? (0.55 + 0.45 * sin(uTime * 13.0)) : 1.0;',
  '  if (alpha < 0.01) discard;',
  '  gl_FragColor = vec4(uColor, alpha);',
  '}',
].join('\n');
let altarVis = null;
function altarMeshes() {
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 2.2, 90, 16, 1, true), new THREE.ShaderMaterial({
    uniforms: { uColor: { value: NEUTRAL.clone() }, uTime: { value: 0 }, uOpacity: { value: 0.3 } },
    vertexShader: BEAM_VS, fragmentShader: BEAM_FS, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...ADD,
  }));
  beam.position.y = 45; beam.renderOrder = 20; beam.frustumCulled = false; beam.userData.noProbe = true;
  const ring = new THREE.Mesh(new THREE.PlaneGeometry((S.capR + 1) * 2, (S.capR + 1) * 2), new THREE.ShaderMaterial({
    uniforms: { uColor: { value: NEUTRAL.clone() }, uProg: { value: 0 }, uTime: { value: 0 }, uContest: { value: 0 }, uOwner: { value: 0 }, uCapR: { value: S.capR } },
    vertexShader: BEAM_VS, fragmentShader: RING_FS, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.24; ring.renderOrder = 3; ring.userData.noProbe = true;
  return { beam, ring };
}
/* For the warm-up of the fight (mp.js): the programs of the altar. They were not in it, and the browser made them when the player had just been
   carried to the fortress: 0.8 s of a standing picture at a first visit (tools/play.mjs siege --cold --trace, 2027-01-01) */
export const siegeSample = () => { const { beam, ring } = altarMeshes(); return new THREE.Group().add(beam, ring); };
function buildAltar() {
  if (altarVis) return;
  const a = S.altar, g = new THREE.Group(), { beam, ring } = altarMeshes(); g.position.set(a.x, a.gy, a.z); g.userData.noProbe = true;
  g.add(beam, ring); scene.add(g);
  const label = document.createElement('div'); label.className = 'siege-label'; label.hidden = true; $('mpTags').append(label);
  altarVis = { group: g, beam, ring, label, col: NEUTRAL.clone(), dispProg: 0 };
}
function clearAltar() {
  if (!altarVis) return;
  scene.remove(altarVis.group);
  altarVis.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  altarVis.label.remove(); altarVis = null;
}

/* ---------- the state from the server ---------- */
export function setSiege(m, mySide) {
  if (!m) return;
  const first = !S.on, prevPhase = S.phase;
  S.on = true; S.id = m.id; S.phase = m.phase; S.left = m.left; S.recvAt = performance.now();
  S.counts = m.counts || { a: 0, d: 0 }; S.prog = m.prog || 0; S.contest = m.contest || null;
  S.holdMs = m.holdMs; S.capR = m.capR; S.names = m.names || S.names;
  if (m.altar) S.altar = m.altar;
  if (m.area) S.area = m.area;
  const prevDome = S.dome;
  S.dome = m.dome || null;
  if (mySide !== undefined) S.mySide = mySide;
  const wantDome = m.dome;
  if (wantDome && !domeUp()) domeShow(wantDome);   // the prep: the shield goes up (a late joiner sees the rise where it stands)
  if (!wantDome && domeUp()) {
    if (prevPhase === 'prep') { S.lastDome = { ...(prevDome || {}) }; domeFall(); }   // the assault: the dome falls
    else domeClear();
  }
  if (m.phase === 'prep' || m.phase === 'assault') buildAltar();
  document.body.classList.add('siege');
  if (m.phase === 'reg' && (first || prevPhase !== 'reg') && !S.mySide) regArm();   // the sides wake in turn, then the light ping-pongs for F
  else if (m.phase !== 'reg') regStop();
  paintHud(first || prevPhase !== m.phase);
  return { first, prevPhase };
}
export function siegeYou(m) {
  S.mySide = m.side || null;
  if (S.mySide) regStop();
  else if (S.phase === 'reg' && !regLit && !regTimers.length) regArm(true);   // the application withdrawn: the light comes back for F at once
  paintHud(false);
}
export function siegeMySide() { return S.mySide; }
// a touch screen has no F: the note asks for a tap on a side (the F badge is hidden there by style.css)
function touchScreen() { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
function paintHud(phaseChanged) {
  const reg = S.phase === 'reg', prep = S.phase === 'prep', assault = S.phase === 'assault';
  // the registration window stays with the fighters only: once the registration is over, whoever did not sign up
  // (or has left the siege) no longer sees the panel — the dome and the altar on the minimap remain for everyone
  $('siegeHud').hidden = !(reg || S.mySide);
  // a side is taken: the choice is made, so the panel shrinks and leaves the middle for the minimap's side (style.css,
  // .signed); an application withdrawn brings the full panel back
  $('siegeHud').classList.toggle('signed', !!S.mySide);
  const sub = !S.mySide ? 'регистрация сторон · 1812' : reg ? 'до телепорта' : prep ? 'оружие на замке' : S.mySide === 'a' ? 'удержите алтарь' : 'защитите алтарь';
  const subEl = $('siegeSub'); if (subEl.textContent !== sub) subEl.textContent = sub;
  const ba = $('siegeJoinA'), bd = $('siegeJoinD');
  ba.disabled = !reg || ba.classList.contains('wait'); bd.disabled = !reg || bd.classList.contains('wait');   // the entrance wakes them in turn
  ba.classList.toggle('mine', S.mySide === 'a'); bd.classList.toggle('mine', S.mySide === 'd');
  ba.title = reg ? (S.mySide === 'a' ? 'Вы записаны — нажмите, чтобы отказаться' : 'Записаться в штурмующие') : S.names.a;
  bd.title = reg ? (S.mySide === 'd' ? 'Вы записаны — нажмите, чтобы отказаться' : 'Записаться в гарнизон') : S.names.d;
  $('siegeCountA').textContent = S.counts.a; $('siegeCountD').textContent = S.counts.d;
  $('siegeAltar').hidden = !assault;
  const note = $('siegeNote');   // the full panel's only: what the sides do and how to sign up
  const nt = reg && !S.mySide ? 'Выберите сторону: штурмующие берут алтарь, гарнизон выставляет оборону. ' + (touchScreen() ? 'Нажмите на сторону, чтобы записаться.' : (PAD.on ? padKey('light') : 'F') + ' — записаться в подсвеченную.') : '';
  if (note.textContent !== nt) note.textContent = nt;
  if (assault) {
    const fill = $('siegeProgFill');
    fill.style.width = (S.prog * 100).toFixed(1) + '%';
    fill.style.background = '#' + sideColor(S.contest).getHexString();
    const at = $('siegeAltarT');
    const txt = Math.round(S.prog * 100) + '% · ' + (S.contest === 'd' ? 'гарнизон отбивает' : S.contest === 'a' ? 'штурмующие держат' : 'удержание ' + fmt(S.holdMs));
    if (at.textContent !== txt) at.textContent = txt;
  }
}

/* ---------- the fall and the prize ---------- */
export function siegeOut() { S.mySide = null; paintHud(false); }
export function siegeWin(m) {
  if (!reduceMotion) {
    const f = $('siegeFlash');
    f.style.background = m.side === 'a' ? 'radial-gradient(ellipse at center, rgba(120,170,255,.5), rgba(63,127,214,.26) 58%, transparent 82%)' : 'radial-gradient(ellipse at center, rgba(255,150,120,.5), rgba(216,67,49,.26) 58%, transparent 82%)';
    f.hidden = false; f.style.opacity = '0.55'; setTimeout(() => { f.style.opacity = '0'; setTimeout(() => { f.hidden = true; }, 400); }, 280);
  }
}
export function clearSiege() {
  regStop(); domeClear(); clearAltar();
  S.on = false; S.mySide = null; S.prog = 0; S.contest = null; S.dome = null; S.lastDome = null;
  $('siegeHud').hidden = true; $('siegeFlash').hidden = true;
  document.body.classList.remove('siege');
}

/* ---------- the frame ---------- */
const V = new THREE.Vector3();
export function siegeTick(dt) {
  if (!S.on) return;
  const now = performance.now(), t = now / 1000;
  write($('siegeTimer'), fmt(Math.max(0, S.left - (now - S.recvAt))));
  if (S.phase === 'assault') {
    const fill = $('siegeProgFill');
    fill.style.width = (S.prog * 100).toFixed(1) + '%';
    fill.style.background = '#' + sideColor(S.contest).getHexString();
  }
  domeTick(dt);   // the dome: rises on the prep, falls when the assault begins
  // the altar marker
  if (altarVis) {
    const target = S.phase === 'assault' ? sideColor(S.contest) : NEUTRAL;
    altarVis.col.lerp(target, Math.min(1, dt * 4));
    altarVis.dispProg += ((S.phase === 'assault' ? S.prog : 0) - altarVis.dispProg) * Math.min(1, dt * 8);
    const bu = altarVis.beam.material.uniforms;
    bu.uColor.value.copy(altarVis.col); bu.uTime.value = t; bu.uOpacity.value = S.phase === 'assault' ? 0.4 : 0.26;
    const ru = altarVis.ring.material.uniforms;
    ru.uColor.value.copy(altarVis.col); ru.uTime.value = t; ru.uProg.value = altarVis.dispProg; ru.uOwner.value = S.prog > 0.01 ? 1 : 0;
    ru.uContest.value = S.contest === 'd' ? 1 : 0;
    const a = S.altar, d = Math.hypot(a.x - P.x, a.z - P.z);
    V.set(a.x, a.gy + 8.5, a.z).project(camera);
    const w = window.innerWidth, h = window.innerHeight;
    if (V.z < 1 && Math.abs(V.x) < 1.1 && Math.abs(V.y) < 1.1 && d < 320 && !STATE.mpDead) {
      hide(altarVis.label, false);
      const txt = 'АЛТАРЬ · ПУШКА ДИНАБУРГА' + (S.phase === 'assault' ? ' · ' + Math.round(S.prog * 100) + '%' : '');
      if (altarVis.label.textContent !== txt) altarVis.label.textContent = txt;
      altarVis.label.style.borderColor = '#' + altarVis.col.getHexString();
      altarVis.label.style.transform = 'translate(-50%,-100%) translate(' + ((V.x + 1) / 2 * w).toFixed(0) + 'px,' + ((1 - V.y) / 2 * h).toFixed(0) + 'px)';
    } else hide(altarVis.label);
  }
}

/* ---------- the minimap (mp.js draws it into STATE.mapOverlay) ---------- */
export function siegeMap(ctx, cx, cz, ppm, w, h) {
  if (!S.on) return;
  ctx.save();
  if (S.phase === 'prep' && S.dome) {
    const x = w / 2 + (S.dome.cx - cx) * ppm, y = h / 2 + (S.dome.cz - cz) * ppm, r = S.dome.r * ppm;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283);
    ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(87,200,255,.85)'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(87,200,255,.06)'; ctx.fill();
  }
  const fallAge = domeFallAge();
  if (S.phase === 'assault' && S.lastDome && S.lastDome.r && fallAge >= 0) {   // the fall: the ring flashes hot and dissolves outward
    const age = fallAge;
    if (age < 1.6) {
      const k = age / 1.6, x = w / 2 + (S.lastDome.cx - cx) * ppm, y = h / 2 + (S.lastDome.cz - cz) * ppm, r = S.lastDome.r * ppm * (1 + k * 0.12);
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283);
      ctx.strokeStyle = 'rgba(255,' + Math.round(230 - 120 * k) + ',' + Math.round(180 - 100 * k) + ',' + (0.9 * (1 - k)).toFixed(2) + ')';
      ctx.lineWidth = 2.5 * (1 - k) + 0.5; ctx.stroke();
    }
  }
  if (S.phase === 'assault' || S.phase === 'prep') {
    const a = S.altar, x = w / 2 + (a.x - cx) * ppm, y = h / 2 + (a.z - cz) * ppm;
    if (x > -14 && y > -14 && x < w + 14 && y < h + 14) {
      const col = '#' + sideColor(S.contest).getHexString();
      if (S.prog > 0.01) { ctx.beginPath(); ctx.arc(x, y, 11, -Math.PI / 2, -Math.PI / 2 + S.prog * 6.283); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(x, y, 6.5, 0, 6.283); ctx.fillStyle = S.phase === 'assault' ? col : '#ffd27a'; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 3.4, y + 2.6); ctx.lineTo(x + 3.4, y - 2.6); ctx.moveTo(x - 1, y - 3.4); ctx.lineTo(x + 2.6, y + 1);   // a little cannon
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.3; ctx.stroke();
    }
  }
  ctx.restore();
}
/* ---------- the registration without the mouse ----------
   The two sides wake in turn: a beat after the window opens the attackers light up, a beat later the garrison, and
   then the light ping-pongs between them until a side is taken. F signs up for whichever side holds the light — the
   chip on the button shows the key. The light dies the moment a side is chosen (or the window closes); the mouse
   keeps its old click-to-toggle. F is free in the fight (it only turns the dead man's camera), so it never fights the
   chat's Enter or the walk's keys, and it stands down while typing or in a panel. */
const REG = { first: 450, step: 1050, dwell: 1500 };   // ms: the pause before the first side, the beat between the two, the ping-pong dwell
let regTimers = [], regLoop = null, regLit = null;
function regStop() {
  regTimers.forEach(clearTimeout); regTimers = [];
  if (regLoop) { clearInterval(regLoop); regLoop = null; }
  regLit = null;
  $('siegeJoinA').classList.remove('kbd', 'wait'); $('siegeJoinD').classList.remove('kbd', 'wait');
}
function regPaint() {
  const key = PAD.on ? padKey('light') : 'F'; for (const k of document.querySelectorAll('.siege-kbd')) if (k.textContent !== key) k.textContent = key;   // a gamepad signs up with the button of the torch (src/game/gamepad.js)
  $('siegeJoinA').classList.toggle('kbd', regLit === 'a');
  $('siegeJoinD').classList.toggle('kbd', regLit === 'd');
}
function regArm(quick = false) {
  regStop();
  const ba = $('siegeJoinA'), bd = $('siegeJoinD');
  if (quick) {   // the sides are already awake (a withdrawn application): only the ping-pong of the light starts again
    regLit = 'a'; regPaint();
    regLoop = setInterval(() => { if (S.mySide) { regStop(); return; } regLit = regLit === 'a' ? 'd' : 'a'; regPaint(); }, REG.dwell);
    return;
  }
  ba.classList.add('wait'); bd.classList.add('wait');
  regTimers.push(setTimeout(() => { ba.classList.remove('wait'); ba.disabled = S.phase !== 'reg'; regLit = 'a'; regPaint(); }, REG.first));
  regTimers.push(setTimeout(() => {
    bd.classList.remove('wait'); bd.disabled = S.phase !== 'reg'; regLit = 'd'; regPaint();
    regLoop = setInterval(() => { if (S.mySide) { regStop(); return; } regLit = regLit === 'a' ? 'd' : 'a'; regPaint(); }, REG.dwell);
  }, REG.first + REG.step));
}
window.addEventListener('keydown', e => {
  if (e.code !== 'KeyF' || e.repeat || S.phase !== 'reg' || $('siegeHud').hidden || STATE.mpDead || STATE.mapOpen) return;
  const ae = document.activeElement;
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'SELECT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return;
  for (const id of ['mpInv', 'mpSet', 'mpHelp', 'mpLeaders', 'mpStats', 'teamPanel']) if (!$(id).hidden) return;
  const lit = regLit === 'a' ? $('siegeJoinA') : regLit === 'd' ? $('siegeJoinD') : null;
  if (!lit || lit.disabled) return;
  e.preventDefault();
  if (siegeNet.join) siegeNet.join(regLit);
});
// the registration buttons: a click on your own side withdraws the application
$('siegeJoinA').addEventListener('click', () => { if (siegeNet.join) siegeNet.join(S.mySide === 'a' ? null : 'a'); });
$('siegeJoinD').addEventListener('click', () => { if (siegeNet.join) siegeNet.join(S.mySide === 'd' ? null : 'd'); });
export { S as siegeState, clearSiege as siegeClear };
