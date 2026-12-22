/* The «Горячие небеса» event on the page (server/drones.mjs owns the raid, DRONES in server/combat.mjs its numbers):
   a raid of FPV kamikaze drones. This module draws the drones themselves — the model (models/drone.glb, tools/drone.mjs:
   the frame with the warhead slung under it, four props of its own that spin), placed from the snapshots a little in
   the past as the bodies are (interpolated, 120 ms), turned along their flight and leaning into it: the nose down as
   they speed up, all the way down the dive, banked in a turn — with a faint disc of the spinning blades over each
   motor. It gives the nearest few their whine (sfx.js droneBuzz: louder and brighter close by, higher in the dive and
   with the Doppler of the pass), sounds the siren of the warning, and keeps the event panel in the column of the events
   (the side they come from and the countdown, then the drones in the air and the time left) and the red marks of the
   drones heard round you on the minimap. The blasts are the grenade's (mp.js 'dboom'); the rules are the server's. */
import * as THREE from 'three';
import { P } from './player.js';
import { camera, scene } from '../render/renderer.js';
import { worldSpace } from '../render/world-space.js';
import { $ } from '../core/env.js';
import { markRaidSide } from '../ui/hud.js';
import { prop, onProps } from './props.js';

export const dronesAudio = { buzz: null, siren: null };   // mp.js wires them to the game's own audio
const S = { on: false, phase: '', left: 0, recvAt: 0, from: '', total: 0, air: 0, launched: 0, downs: 0, kills: 0, durMs: 300000, siren: null, id: 0 };
const list = new Map();   // id → { id, group, props, discs, buf: [{ t, x, y, z, h, m }], voice, yaw, pitch, roll, spin, vx, vy, vz, seen }
const DELAY = 120, HEAR = 260, VOICES = 4, SHOW = 450, SIZE = 1.4;   // ms behind the snapshots (as the bodies), metres heard, the voices at once, metres drawn, the model's size (a little over the real half a metre: a target to be seen against the sky; DRONES.hitR is its body)
const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- the drone: the model, or a stand-in of boxes until it comes ---------- */
const DISC_MAT = worldSpace(new THREE.MeshLambertMaterial({ color: 0x15171a, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));   // lit: an unlit disc glowed grey at night
const DISC_GEO = new THREE.CircleGeometry(0.135, 20).rotateX(-Math.PI / 2);
const MOTORS = [[0.177, 0.176], [-0.177, 0.176], [0.177, -0.176], [-0.177, -0.176]];   // the stand-in's motors (the model's own props say where theirs are)
function makeDrone() {
  const g = new THREE.Group(); g.userData.noProbe = true;
  const m = prop('drone');
  let props = [];
  if (m) { g.add(m); for (let k = 0; k < 4; k++) { const p = m.getObjectByName('prop' + k); if (p) props.push(p); } }
  else {
    g.userData.fallback = true;
    const mat = worldSpace(new THREE.MeshLambertMaterial({ color: 0x2a2d30 })), war = worldSpace(new THREE.MeshLambertMaterial({ color: 0x4d5a2c }));
    const arm = new THREE.BoxGeometry(0.5, 0.02, 0.03);
    for (const s of [1, -1]) { const a = new THREE.Mesh(arm, mat); a.rotation.y = s * Math.PI / 4; g.add(a); }
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.55, 8).rotateX(Math.PI / 2), war); w.position.set(0, -0.08, 0.06); g.add(w);
    for (const [x, z] of MOTORS) { const p = new THREE.Object3D(); p.position.set(x, 0.03, z); g.add(p); props.push(p); }
  }
  const discs = props.map(p => { const d = new THREE.Mesh(DISC_GEO, DISC_MAT); d.position.copy(p.position); d.position.y += 0.004; d.userData.noProbe = true; g.add(d); return d; });
  g.rotation.order = 'YXZ'; g.scale.setScalar(SIZE);
  return { group: g, props, discs };
}
// the drone for the warm-up of the page (mp.js loadModels): its shaders compiled at the start, not in the first raid
export function dronesSample() { return makeDrone().group; }

function addDrone(id) {
  const { group, props, discs } = makeDrone();
  group.visible = false; scene.add(group);
  const d = { id, group, props, discs, buf: [], voice: null, yaw: 0, pitch: 0, roll: 0, spin: Math.random() * 6, vx: 0, vy: 0, vz: 0, seen: 0, mode: 0 };
  list.set(id, d);
  if (group.userData.fallback) onProps(() => {   // the model came after the drone: swap the stand-in
    if (!list.has(id) || !d.group.userData.fallback || !prop('drone')) return;
    const fresh = makeDrone(); scene.remove(d.group); fresh.group.visible = false; scene.add(fresh.group);
    Object.assign(d, { group: fresh.group, props: fresh.props, discs: fresh.discs });
  });
  return d;
}
function dropDrone(d) {
  scene.remove(d.group);
  if (d.voice) { d.voice.stop(); d.voice = null; }
  list.delete(d.id);
}

/* ---------- the messages ---------- */
export function setDrones(m) {
  const was = S.on, phase0 = S.phase;
  Object.assign(S, { on: true, id: m.id, phase: m.phase, left: m.left, recvAt: performance.now(), from: m.from, total: m.total, air: m.air, launched: m.launched, downs: m.downs, kills: m.kills, durMs: m.durMs || S.durMs });
  document.body.classList.add('drones');
  $('droneHud').hidden = false;
  markRaidSide(m.phase === 'warn' || m.phase === 'raid' ? m.side : null);
  if (m.phase === 'warn' && (!was || phase0 !== 'warn') && dronesAudio.siren) { if (S.siren) S.siren.stop(); S.siren = dronesAudio.siren(); }   // the siren: once, at the call
  paint();
  return { fresh: !was, phase: m.phase, changed: phase0 !== m.phase };
}
export function dronesSnap(arr) {
  const t = performance.now(), seen = new Set();
  if (arr) for (const [id, x, y, z, h, m] of arr) {
    seen.add(id);
    const d = list.get(id) || addDrone(id);
    d.buf.push({ t, x, y, z, h, m }); if (d.buf.length > 10) d.buf.shift();
    d.seen = t;
  }
  for (const d of [...list.values()]) if (!seen.has(d.id) && t - d.seen > 600) dropDrone(d);   // gone without a blast: flown out of the city
}
// a drone went off (or was shot down): the blast itself is mp.js's
export function droneGone(id) { const d = list.get(id); if (d) dropDrone(d); }
export function clearDrones() {
  for (const d of [...list.values()]) dropDrone(d);
  if (S.siren) { S.siren.stop(); S.siren = null; }
  S.on = false; S.phase = '';
  $('droneHud').hidden = true;
  markRaidSide(null);
  document.body.classList.remove('drones');
}
export const dronesState = S;

/* ---------- the panel ---------- */
function paint() {
  const warn = S.phase === 'warn', raid = S.phase === 'raid';
  const sub = warn ? 'FPV-дроны камикадзе с ' + S.from : raid ? 'налёт с ' + S.from + ' · в воздухе ' + S.air : 'отбой тревоги';
  const sEl = $('droneSub'); if (sEl.textContent !== sub) sEl.textContent = sub;
  const note = warn ? 'Уходите под крышу и держитесь подальше от окон' : raid ? 'Сбито ' + S.downs + ' из ' + (S.total || S.launched) + ' · дрон сбивается выстрелом' : 'Сбито дронов: ' + S.downs;
  const nEl = $('droneNote'); if (nEl.textContent !== note) nEl.textContent = note;
  $('droneHud').dataset.phase = S.phase;
}

/* ---------- the frame ---------- */
const V = new THREE.Vector3(), C = new THREE.Vector3();
function pose(d, t) {
  const b = d.buf; if (!b.length) return null;
  if (t >= b[b.length - 1].t) {   // past the last snapshot: on along its speed, a little
    const a = b[b.length - 1], s = Math.min(0.25, (t - a.t) / 1000);
    return { x: a.x + d.vx * s, y: a.y + d.vy * s, z: a.z + d.vz * s, m: a.m };
  }
  if (t <= b[0].t) return { x: b[0].x, y: b[0].y, z: b[0].z, m: b[0].m };
  for (let i = b.length - 1; i > 0; i--) if (b[i - 1].t <= t) {
    const a = b[i - 1], c = b[i], k = (t - a.t) / Math.max(1, c.t - a.t);
    return { x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, z: a.z + (c.z - a.z) * k, m: c.m };
  }
  return null;
}
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function dronesTick(dt) {
  if (S.on) {
    const left = Math.max(0, S.left - (performance.now() - S.recvAt));
    const tm = $('droneTimer'), txt = S.phase === 'end' ? '' : fmt(left); if (tm.textContent !== txt) tm.textContent = txt;
  }
  if (!list.size) return;
  const now = performance.now(), t = now - DELAY;
  camera.getWorldPosition(C);
  const heard = [];
  for (const d of list.values()) {
    const p = pose(d, t); if (!p) continue;
    // the speed from the last two snapshots: the lean, the heading, the Doppler
    const b = d.buf; if (b.length >= 2) { const a = b[b.length - 2], c = b[b.length - 1], s = Math.max(0.03, (c.t - a.t) / 1000); const k = Math.min(1, dt * 6); d.vx += ((c.x - a.x) / s - d.vx) * k; d.vy += ((c.y - a.y) / s - d.vy) * k; d.vz += ((c.z - a.z) / s - d.vz) * k; }
    const hs = Math.hypot(d.vx, d.vz), sp = Math.hypot(hs, d.vy);
    const yaw = hs > 1 ? Math.atan2(d.vx, d.vz) : d.yaw, dyaw = wrap(yaw - d.yaw);
    d.yaw = wrap(d.yaw + dyaw * Math.min(1, dt * 8));
    const lean = 0.42 * Math.min(1, hs / 24), dive = p.m === 1 ? Math.atan2(-d.vy, Math.max(1, hs)) : 0.3 * Math.atan2(-d.vy, Math.max(4, hs));
    const pitch = Math.max(-0.5, Math.min(1.5, lean + dive)), roll = Math.max(-0.7, Math.min(0.7, -dyaw / Math.max(dt, 1e-3) * 0.12));
    d.pitch += (pitch - d.pitch) * Math.min(1, dt * 5); d.roll += (roll - d.roll) * Math.min(1, dt * 4);
    d.mode = p.m;
    const g = d.group, dist = Math.hypot(p.x - C.x, p.y - C.y, p.z - C.z);
    g.visible = dist < SHOW;
    g.position.set(p.x, p.y, p.z); g.rotation.set(d.pitch, d.yaw, d.roll);
    if (g.visible) {
      d.spin += dt * (p.m === 1 ? 95 : 70);
      for (let k = 0; k < d.props.length; k++) d.props[k].rotation.y = (k === 0 || k === 3 ? 1 : -1) * d.spin + k;   // the diagonal pairs turn against each other
    }
    if (dist < HEAR) heard.push([dist, d, p, sp]);
  }
  // the voices: the nearest few drones whine, the rest are silent (far ones are lost in the city's noise anyway)
  heard.sort((a, b) => a[0] - b[0]);
  const keep = new Set(heard.slice(0, VOICES).map(h => h[1]));
  for (const d of list.values()) if (d.voice && !keep.has(d)) { d.voice.stop(); d.voice = null; }
  for (const [dist, d, p] of heard.slice(0, VOICES)) {
    if (!d.voice && dronesAudio.buzz) d.voice = dronesAudio.buzz();
    if (!d.voice) continue;
    V.set(p.x, p.y, p.z).applyMatrix4(camera.matrixWorldInverse);
    const pan = dist > 0.5 ? 0.85 * V.x / Math.max(0.5, Math.hypot(V.x, V.z)) : 0;
    const ux = (C.x - p.x) / Math.max(1, dist), uy = (C.y - p.y) / Math.max(1, dist), uz = (C.z - p.z) / Math.max(1, dist);
    const vr = d.vx * ux + d.vy * uy + d.vz * uz;   // the speed towards the ear: the pitch of the pass
    const rate = (d.mode === 1 ? 1.32 : 1) * 343 / Math.max(250, 343 - vr);
    const vol = Math.min(1.1, 3.4 / (1 + dist / 22)) * (1 - dist / HEAR);   // over the city's hum from some 100 m, filling the ear close by
    d.voice.set(vol, pan, rate, Math.max(0, 1 - dist / 200));
  }
}

/* ---------- the minimap: the drones heard round you (mp.js draws it into STATE.mapOverlay) ---------- */
export function dronesMap(ctx, cx, cz, ppm, w, h) {
  if (!list.size) return;
  const t = performance.now() - DELAY;
  ctx.save();
  for (const d of list.values()) {
    const p = pose(d, t); if (!p || Math.hypot(p.x - P.x, p.z - P.z) > HEAR) continue;
    const x = w / 2 + (p.x - cx) * ppm, y = h / 2 + (p.z - cz) * ppm; if (x < 4 || y < 4 || x > w - 4 || y > h - 4) continue;
    const r = p.m === 1 ? 5 : 3.8;
    ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);   // a little ✕ of a quad
    ctx.strokeStyle = p.m === 1 ? '#ff3b2a' : '#ff8a5c'; ctx.lineWidth = 2.2; ctx.stroke();
  }
  ctx.restore();
}
