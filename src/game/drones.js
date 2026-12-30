/* The «Горячие небеса» event on the page (server/drones.mjs owns the raid, DRONES in server/combat.mjs its numbers):
   a raid of FPV kamikaze drones. This module draws the drones themselves — the model (models/drone.glb, tools/drone.mjs:
   the frame with the warhead slung under it, four props of its own that spin), placed from the snapshots a little in
   the past as the bodies are (interpolated, net-clock.mjs), turned along their flight and leaning into it: the nose down as
   they speed up, all the way down the dive, banked in a turn; one that searches a house (mode 3) faces its windows — with a faint disc of the spinning blades over each
   motor. The nearest few are the model; the rest — a raid brings up to two hundred — are one small mesh drawn in one call
   for all of them, with the discs and the lamps in two more. The kinds (DRONE_KINDS, server/combat.mjs) differ by size,
   tint, the colour of the lamp under the frame, the pitch of the whine and the mark on the minimap.
   It gives the nearest few their whine (sfx.js droneBuzz: louder and brighter close by, higher in the dive and
   with the Doppler of the pass), sounds the siren of the warning, and keeps the event panel in the column of the events
   (the side they come from and the countdown, then the drones in the air and the time left) and the red marks of the
   drones heard round you on the minimap. The blasts are the grenade's (mp.js 'dboom'); the rules are the server's. */
import * as THREE from 'three';
import { P } from './player.js';
import { camera, scene } from '../render/renderer.js';
import { worldSpace } from '../render/world-space.js';
import { $ } from '../core/env.js';
import { markRaidSides } from '../ui/hud.js';
import { NET } from './net-clock.mjs';
import { prop } from './props.js';
import { DRONE_KINDS } from '../../server/combat.mjs';

export const dronesAudio = { buzz: null, siren: null };   // mp.js wires them to the game's own audio
const S = { on: false, phase: '', left: 0, recvAt: 0, from: '', name: '', hint: '', wave: null, total: 0, air: 0, launched: 0, downs: 0, kills: 0, durMs: 300000, siren: null, id: 0 };
const list = new Map();   // id → { id, kind, K, body: the model while it is one of the nearest, buf: [{ t, x, y, z, m }], voice, yaw, pitch, roll, spin, vx, vy, vz, seen }
const NEAR = 10, NEAR_R = 70, MANY = 200;   // the drones drawn by the model (the nearest, within so many metres; a scope brings them closer), the most in the small mesh
const HEAR = 260, VOICES = 4, SHOW = 450, SIZE = 1.4;   // metres heard, the voices at once, metres drawn, the model's size (a little over the real half a metre: a target to be seen against the sky; DRONES.hitR is its body)
const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- the drone: the model, or a stand-in of boxes until it comes ---------- */
const DISC_MAT = worldSpace(new THREE.MeshLambertMaterial({ color: 0x15171a, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));   // lit: an unlit disc glowed grey at night
const DISC_GEO = new THREE.CircleGeometry(0.135, 20).rotateX(-Math.PI / 2);
const MOTORS = [[0.177, 0.176], [-0.177, 0.176], [0.177, -0.176], [-0.177, -0.176]];   // the stand-in's motors (the model's own props say where theirs are)
const PITCH = [1, 1.3, 0.6, 1.12], LAMP = [0xff3020, 0xff8a1e, 0xff1010, 0x4aa8ff];   // by the kind: the pitch of the whine, the lamp
const BOX_MAT = worldSpace(new THREE.MeshLambertMaterial({ color: 0xffffff }));   // the small mesh and the stand-in: the colour is in the vertices and the instance
BOX_MAT.vertexColors = true;
// the drone of boxes: the cross of the arms, the motors, the battery on top, the warhead slung under it (164 triangles against the 24 thousand of the model)
const BOX_GEO = (() => {
  const P = [], N = [], C = [], c = new THREE.Color();
  const add = (g, hex) => { const q = g.index ? g.toNonIndexed() : g; P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); c.setHex(hex); for (let i = 0; i < q.attributes.position.count; i++) C.push(c.r, c.g, c.b); };
  for (const s of [1, -1]) add(new THREE.BoxGeometry(0.5, 0.02, 0.03).rotateY(s * Math.PI / 4), 0x2a2d30);
  for (const [x, z] of MOTORS) add(new THREE.CylinderGeometry(0.02, 0.02, 0.035, 6).translate(x, 0.015, z), 0x3a3d40);
  add(new THREE.BoxGeometry(0.09, 0.05, 0.17).translate(0, 0.04, 0), 0x1d2024);
  add(new THREE.CylinderGeometry(0.035, 0.045, 0.55, 8).rotateX(Math.PI / 2).translate(0, -0.08, 0.06), 0x4d5a2c);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
})();
const LAMP_GEO = new THREE.OctahedronGeometry(0.028, 1).translate(0, 0.02, -0.17), LAMP_MAT = worldSpace(new THREE.MeshBasicMaterial({ color: 0xffffff }));
const TINTED = new Map();   // the model's material in the colour of a kind: one for all the drones of it
function tint(m, k) {
  if (!k) return;
  m.traverse(o => { if (!o.isMesh) return; const key = o.material.uuid + k; if (!TINTED.has(key)) { const q = worldSpace(o.material.clone()); q.color.multiply(new THREE.Color(DRONE_KINDS[k].tint)); TINTED.set(key, q); } o.material = TINTED.get(key); });
}
function makeDrone(kind) {
  const m = prop('drone'); if (!m) return null;   // not loaded (yet): the small mesh stands in
  const g = new THREE.Group(), props = []; g.userData.noProbe = true;
  tint(m, kind); g.add(m); for (let k = 0; k < 4; k++) { const p = m.getObjectByName('prop' + k); if (p) props.push(p); }
  for (const p of props) { const d = new THREE.Mesh(DISC_GEO, DISC_MAT); d.position.copy(p.position); d.position.y += 0.004; d.userData.noProbe = true; g.add(d); }
  g.rotation.order = 'YXZ'; g.scale.setScalar(SIZE * DRONE_KINDS[kind].size); g.visible = false;
  return { group: g, props, kind };
}
/* The swarm: all the drones beyond the nearest few in one mesh, the discs of their blades in another, the lamps of all in a third. */
const swarm = { box: pool(BOX_GEO, BOX_MAT, MANY), disc: pool(DISC_GEO, DISC_MAT, MANY * 4), lamp: pool(LAMP_GEO, LAMP_MAT, MANY) };
function pool(geo, mat, max) {
  const m = new THREE.InstancedMesh(geo, mat, max); m.count = 0; m.visible = false; m.frustumCulled = false; m.userData.noProbe = true;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (mat !== DISC_MAT) m.setColorAt(0, new THREE.Color(1, 1, 1));
  scene.add(m); return m;
}
// the drones for the warm-up of the page (mp.js loadModels): their shaders compiled at the start, not in the first raid
export function dronesSample() {
  const g = new THREE.Group(), d = makeDrone(0); if (d) { d.group.visible = true; g.add(d.group); }
  for (const p of Object.values(swarm)) { const m = new THREE.InstancedMesh(p.geometry, p.material, 1); m.setMatrixAt(0, new THREE.Matrix4()); if (p.instanceColor) m.setColorAt(0, new THREE.Color(1, 1, 1)); g.add(m); }
  return g;
}

// the models: made once for the nearest few, handed from drone to drone of the same kind
const spare = [];
function takeBody(d) {
  const i = spare.findIndex(b => b.kind === d.kind), b = i >= 0 ? spare.splice(i, 1)[0] : makeDrone(d.kind);
  if (b && i < 0) scene.add(b.group);
  return b;
}
function freeBody(d) { if (!d.body) return; d.body.group.visible = false; spare.push(d.body); d.body = null; }
function addDrone(id, kind) {
  const d = { id, kind, K: DRONE_KINDS[kind], body: null, buf: [], voice: null, yaw: 0, pitch: 0, roll: 0, spin: Math.random() * 6, vx: 0, vy: 0, vz: 0, seen: 0, mode: 0, p: null, dist: 0 };
  list.set(id, d);
  return d;
}
function dropDrone(d) {
  freeBody(d);
  if (d.voice) { d.voice.stop(); d.voice = null; }
  list.delete(d.id);
}

/* ---------- the messages ---------- */
export function setDrones(m) {
  const was = S.on, phase0 = S.phase, wave0 = S.wave ? S.wave.i : 0;
  Object.assign(S, { on: true, id: m.id, phase: m.phase, left: m.left, recvAt: performance.now(), from: m.from, name: m.name, hint: m.hint, wave: m.wave || null, total: m.total, air: m.air, launched: m.launched, downs: m.downs, kills: m.kills, durMs: m.durMs || S.durMs });
  document.body.classList.add('drones');
  $('droneHud').hidden = false;
  markRaidSides(m.phase === 'warn' || m.phase === 'raid' ? m.sides : []);
  if (m.phase === 'warn' && (!was || phase0 !== 'warn') && dronesAudio.siren) { if (S.siren) S.siren.stop(); S.siren = dronesAudio.siren(); }   // the siren: once, at the call
  paint();
  return { fresh: !was, phase: m.phase, changed: phase0 !== m.phase, wave: m.phase === 'raid' && m.wave && m.wave.i !== wave0 ? m.wave : null };
}
export function dronesSnap(arr, at) {   // at: the moment of the snapshot by the server's clock
  const t = performance.now(), seen = new Set();
  if (arr) for (const [id, x, y, z, h, m, k] of arr) {
    seen.add(id);
    const d = list.get(id) || addDrone(id, DRONE_KINDS[k] ? k : 0);
    d.buf.push({ t: at, x, y, z, h, m }); if (d.buf.length > 10) d.buf.shift();
    d.seen = t;
  }
  for (const d of [...list.values()]) if (!seen.has(d.id) && t - d.seen > 600) dropDrone(d);   // gone without a blast: flown out of the city
}
// a drone went off (or was shot down): the blast itself is mp.js's
export function droneGone(id) { const d = list.get(id); if (d) dropDrone(d); }
export function clearDrones() {
  for (const d of [...list.values()]) dropDrone(d);
  if (S.siren) { S.siren.stop(); S.siren = null; }
  S.on = false; S.phase = ''; S.wave = null; drawSwarm();
  $('droneHud').hidden = true;
  markRaidSides([]);
  document.body.classList.remove('drones');
}
export const dronesState = S;

/* ---------- the panel ---------- */
function paint() {
  const warn = S.phase === 'warn', raid = S.phase === 'raid';
  const sub = warn ? '«' + S.name + '» · ' + S.from : raid ? (S.wave ? 'Волна ' + S.wave.i + ' из ' + S.wave.of : '«' + S.name + '»') + ' · ' + S.from : 'отбой тревоги';
  const sEl = $('droneSub'); if (sEl.textContent !== sub) sEl.textContent = sub;
  const note = warn ? S.hint[0].toUpperCase() + S.hint.slice(1) + '. Уходите под крышу и держитесь подальше от окон' : raid ? 'В воздухе ' + S.air + ' · сбито ' + S.downs + ' из ' + (S.total || S.launched) + ' · сбивается выстрелом, отвлекается гранатой, дымом и напалмом' : 'Сбито дронов: ' + S.downs;
  const nEl = $('droneNote'); if (nEl.textContent !== note) nEl.textContent = note;
  $('droneHud').dataset.phase = S.phase;
}

/* ---------- the frame ---------- */
const V = new THREE.Vector3(), C = new THREE.Vector3();
function pose(d, t) {
  const b = d.buf; if (!b.length) return null;
  if (t >= b[b.length - 1].t) {   // past the last snapshot: on along its speed, a little
    const a = b[b.length - 1], s = Math.min(0.25, (t - a.t) / 1000);
    return { x: a.x + d.vx * s, y: a.y + d.vy * s, z: a.z + d.vz * s, h: a.h, m: a.m };
  }
  if (t <= b[0].t) return { x: b[0].x, y: b[0].y, z: b[0].z, h: b[0].h, m: b[0].m };
  for (let i = b.length - 1; i > 0; i--) if (b[i - 1].t <= t) {
    const a = b[i - 1], c = b[i], k = (t - a.t) / Math.max(1, c.t - a.t);
    return { x: a.x + (c.x - a.x) * k, y: a.y + (c.y - a.y) * k, z: a.z + (c.z - a.z) * k, h: c.h, m: c.m };
  }
  return null;
}
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function dronesTick(dt) {
  if (S.on) {
    const left = Math.max(0, S.left - (performance.now() - S.recvAt));
    const tm = $('droneTimer'), txt = S.phase === 'end' ? '' : fmt(left); if (tm.textContent !== txt) tm.textContent = txt;
  }
  if (!list.size) { if (swarm.box.visible || swarm.lamp.visible) drawSwarm(); return; }
  const now = performance.now(), t = NET.view(now), zoom = Math.tan(camera.fov * Math.PI / 360) / 0.7;   // a scope brings the far ones near: what counts is how large they are seen
  camera.getWorldPosition(C);
  const heard = [], seen = [];
  for (const d of list.values()) {
    const p = d.p = pose(d, t); if (!p) continue;
    // the speed from the last two snapshots: the lean, the heading, the Doppler
    const b = d.buf; if (b.length >= 2) { const a = b[b.length - 2], c = b[b.length - 1], s = Math.max(0.03, (c.t - a.t) / 1000); const k = Math.min(1, dt * 6); d.vx += ((c.x - a.x) / s - d.vx) * k; d.vy += ((c.y - a.y) / s - d.vy) * k; d.vz += ((c.z - a.z) / s - d.vz) * k; }
    const hs = Math.hypot(d.vx, d.vz), sp = Math.hypot(hs, d.vy);
    const yaw = p.m === 3 ? p.h : hs > 1 ? Math.atan2(d.vx, d.vz) : d.yaw, dyaw = wrap(yaw - d.yaw);
    d.yaw = wrap(d.yaw + dyaw * Math.min(1, dt * 8));
    const lean = 0.42 * Math.min(1, hs / 24), dive = p.m === 1 ? Math.atan2(-d.vy, Math.max(1, hs)) : 0.3 * Math.atan2(-d.vy, Math.max(4, hs));
    const pitch = Math.max(-0.5, Math.min(1.5, lean + dive)), roll = Math.max(-0.7, Math.min(0.7, -dyaw / Math.max(dt, 1e-3) * 0.12));
    d.pitch += (pitch - d.pitch) * Math.min(1, dt * 5); d.roll += (roll - d.roll) * Math.min(1, dt * 4);
    d.mode = p.m; d.dist = Math.hypot(p.x - C.x, p.y - C.y, p.z - C.z);
    d.spin += dt * (p.m === 1 ? 95 : 70);
    if (d.dist < SHOW) seen.push(d); else freeBody(d);
    if (d.dist < HEAR) heard.push([d.dist, d, p, sp]);
  }
  // the nearest few are the model, the rest the small mesh (the ones that have the model keep it a little longer: no swapping to and fro)
  seen.sort((a, b) => a.dist - b.dist);
  seen.forEach((d, i) => { if (d.body && (i >= NEAR || d.dist * zoom * 0.85 > NEAR_R)) freeBody(d); });
  for (let i = 0; i < seen.length && i < NEAR; i++) {
    const d = seen[i]; if (!d.body && d.dist * zoom < NEAR_R) d.body = takeBody(d); if (!d.body) continue;
    const g = d.body.group; g.visible = true; g.position.set(d.p.x, d.p.y, d.p.z); g.rotation.set(d.pitch, d.yaw, d.roll);
    for (let k = 0; k < d.body.props.length; k++) d.body.props[k].rotation.y = (k === 0 || k === 3 ? 1 : -1) * d.spin + k;   // the diagonal pairs turn against each other
  }
  drawSwarm(seen, now);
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
    const rate = PITCH[d.kind] * (d.mode === 1 ? 1.32 : 1) * 343 / Math.max(250, 343 - vr);
    const vol = Math.min(1.1, 3.4 / (1 + dist / 22)) * (1 - dist / HEAR);   // over the city's hum from some 100 m, filling the ear close by
    d.voice.set(vol, pan, rate, Math.max(0, 1 - dist / 200));
  }
}

// the small meshes: a matrix for every drone without the model, one for each disc of it, one for every lamp (it blinks, faster in the dive)
const M = new THREE.Matrix4(), MD = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), AT = new THREE.Vector3(), SC = new THREE.Vector3(), COL = new THREE.Color();
function drawSwarm(seen = [], now = 0) {
  const { box, disc, lamp } = swarm; let n = 0, k = 0, l = 0;
  for (const d of seen) {
    if (l >= MANY) break;
    M.compose(AT.set(d.p.x, d.p.y, d.p.z), Q.setFromEuler(E.set(d.pitch, d.yaw, d.roll, 'YXZ')), SC.setScalar(SIZE * d.K.size));
    if ((now / (d.mode === 1 ? 160 : 700) + d.id * 0.37) % 1 < 0.6) { lamp.setMatrixAt(l, M); lamp.setColorAt(l++, COL.setHex(LAMP[d.kind])); }
    if (d.body) continue;
    box.setMatrixAt(n, M); box.setColorAt(n++, COL.setHex(d.K.tint));
    for (const [x, z] of MOTORS) disc.setMatrixAt(k++, MD.copy(M).multiply(LIFT.makeTranslation(x, 0.036, z)));
  }
  for (const [m, c] of [[box, n], [disc, k], [lamp, l]]) { m.count = c; m.visible = c > 0; if (c) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
}
const LIFT = new THREE.Matrix4();

/* ---------- the minimap: the drones heard round you (mp.js draws it into STATE.mapOverlay) ---------- */
export function dronesMap(ctx, cx, cz, ppm, w, h) {
  if (!list.size) return;
  const t = NET.view(performance.now());
  ctx.save();
  for (const d of list.values()) {
    const p = pose(d, t); if (!p || Math.hypot(p.x - P.x, p.z - P.z) > HEAR) continue;
    const x = w / 2 + (p.x - cx) * ppm, y = h / 2 + (p.z - cz) * ppm; if (x < 4 || y < 4 || x > w - 4 || y > h - 4) continue;
    const r = (p.m === 1 ? 5 : 3.8) * (d.kind === 2 ? 1.5 : d.kind === 1 ? 0.8 : 1);
    if (d.kind === 3) { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.strokeStyle = '#7fc4ff'; ctx.lineWidth = 2; ctx.stroke(); continue; }   // the scout: a blue ring, it does not strike
    ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);   // a little ✕ of a quad
    ctx.strokeStyle = p.m === 1 ? '#ff3b2a' : '#ff8a5c'; ctx.lineWidth = 2.2; ctx.stroke();
  }
  ctx.restore();
}
