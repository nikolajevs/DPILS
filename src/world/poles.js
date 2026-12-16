import * as THREE from 'three';
import { COL, POLE_DOWN, POLE_TAG, inBuilding, onCarriage } from './data.js';

/* ---------- the poles by the streets: off the carriageways, knocked down by a car ----------
   No pole stands on a carriageway (data.js CARROAD: the streets and service roads, line classes 0–4). A street lamp,
   a traffic light, a stop's sign or a tram pole that its rule put on the asphalt — a lamp of one street in the mouth of
   a side street, a span-wire pole on a crossing street — is slid along its own street to the first spot off the
   asphalt (poleSpot); where none is near, it is not put up.

   The poles a car meets are circles in COL with the tag POLE_TAG (addPole). The walk is stopped by them as by any wall;
   the car of a player (src/game/vehicles.js carCollide) is not:
   - a pole with a way to fall (the street lamps, the traffic lights, the signs of the stops) is knocked down by a car
     faster than KNOCK_V: its foot, torn off, is shoved ahead of the bumper and slides to a stop (not into a house), and
     it topples away from the car about the foot, the way a rod falls (θ'' = 3g/2h · sin θ, kicked by the car: the
     faster, the quicker, so the car does not run through it standing), and lies on the ground; a lamp turns its arm
     flat as it falls and goes dark. Its circle takes the tag POLE_DOWN, which nothing meets any more. A car slower
     than that is stopped by it as by a wall;
   - a pole without one (the tram poles: their span wires hang on them) lets the car through.
   The driver's page sends the knock to the server, which passes it to the others ('knock', server/game.mjs): their
   pages knock the same pole down, found by its place (key). A knocked pole stands up again RAISE_MS later, once the
   player is RAISE_D away from it. */
const KNOCK_V = 1.5, RAISE_MS = 180000, RAISE_D = 60, G = 9.8, SLIDE = 9;   // SLIDE: how fast the shoved foot stops (m/s²)
const POLES = new Map();   // COL id → { id, key, x, z, h, set(th, fx, fz, s), lie, fall: null | the fall now }
const BYKEY = new Map();   // key → COL id
const DOWN = new Set();    // the poles falling or lying
const STAT = { poles: 0, knockable: 0, moved: 0, dropped: 0, knocked: 0 };
const poleFx = { land: null };   // land(x, z, h): the pole hit the ground (src/game/vehicles.js: the sound)
const keyOf = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10);

/* a spot for a pole of radius r near (x, z) off every carriageway: (x, z) itself, or slid along (ux, uz) either way,
   0.5 m at a time, up to reach metres; ok(x, z) — what else the spot must be (not in a house, not on a tram bed).
   Returns [x, z, moved] or null */
function poleSpot(x, z, r, ux, uz, ok = null, reach = 8) {
  for (let k = 0; k <= reach * 4; k++) {
    const t = (k & 1 ? 1 : -1) * Math.ceil(k / 2) * 0.5, px = x + ux * t, pz = z + uz * t;
    if (!onCarriage(px, pz, r + 0.25) && (!ok || ok(px, pz))) { if (t) STAT.moved++; return [px, pz, t !== 0]; }
  }
  STAT.dropped++; return null;
}

/* a pole of radius r at (x, z) in COL with the pole tag; how it falls (null: the car drives through it): h — its height,
   set(th, fx, fz, s) — turns it th radians off the upright towards (fx, fz) about its foot, the foot moved s metres
   that way (0, 0: standing as built). lie: the angle it lies at */
function addPole(x, z, r, fall = null) {
  const id = COL.s.length / 6; COL.add(x, z, x + 0.01, z, r, POLE_TAG); STAT.poles++;
  if (fall) { const key = keyOf(x, z); POLES.set(id, { id, key, x, z, h: fall.h, set: fall.set, lie: fall.lie || Math.PI / 2 - 0.02, fall: null, at: 0 }); BYKEY.set(key, id); STAT.knockable++; }
  return id;
}

/* the car (going v m/s) met pole id: 'wall' — too slow, the pole stops it, or the key of
   the pole it knocked down now (pushed towards (dx, dz), unit) */
function hitPole(id, dx, dz, v) {
  const p = POLES.get(id); if (!p) return 'wall';   // a pole of the tram wires (not knocked down): steel, it stops the car as it stops the walker
  if (v < KNOCK_V) return 'wall';
  knock(p, dx, dz, v); return p.key;
}
// another driver knocked the pole at key down (the server's 'knock')
function knockByKey(key, dx, dz, v) {
  const id = BYKEY.get(String(key)), p = id === undefined ? null : POLES.get(id);
  if (!p || p.fall) return false;
  const l = Math.hypot(dx, dz) || 1; knock(p, dx / l, dz / l, Math.max(KNOCK_V, Math.min(60, +v || 0))); return true;
}
function knock(p, dx, dz, v) {
  COL.s[p.id * 6 + 5] = POLE_DOWN; STAT.knocked++;
  // the kick of the bumper at its foot: the faster the car, the quicker it goes over and the farther ahead the foot
  // is shoved (a slow push only starts it)
  p.fall = { fx: dx, fz: dz, th: 0.03, w: Math.min(3, 0.25 + v * 0.16), s: 0, u: Math.min(16, v * 1.2), rest: false, landed: false };
  p.at = performance.now(); DOWN.add(p);
}
// each frame: the falling poles fall on; the knocked ones stand up again in time, out of the player's sight (px, pz)
function tickPoles(dt, px, pz) {
  if (!DOWN.size) return;
  const now = performance.now(), h = Math.min(0.05, dt);
  for (const p of DOWN) {
    const f = p.fall;
    if (!f.rest || f.u > 0) {
      if (f.u > 0) { const s = f.s + f.u * h; if (inBuilding(p.x + f.fx * s, p.z + f.fz * s)) f.u = 0; else { f.s = s; f.u = Math.max(0, f.u - SLIDE * h); } }
      if (!f.rest) { f.w += 1.5 * G / p.h * Math.sin(f.th) * h; f.th += f.w * h; }
      if (f.th >= p.lie) {   // on the ground: a little bounce, then it lies
        f.th = p.lie;
        if (!f.landed) { f.landed = true; if (poleFx.land) poleFx.land(p.x + f.fx * p.h * 0.6, p.z + f.fz * p.h * 0.6, Math.min(1, f.w / 3)); }
        f.w = -f.w * 0.22; if (Math.abs(f.w) < 0.25) { f.w = 0; f.rest = true; }
      }
      p.set(f.th, f.fx, f.fz, f.s);
    } else if (now - p.at > RAISE_MS && Math.hypot(px - p.x, pz - p.z) > RAISE_D) {
      p.set(0, f.fx, f.fz, 0); p.fall = null; COL.s[p.id * 6 + 5] = POLE_TAG; DOWN.delete(p);
    }
  }
}
// every knocked pole up again (the fight over: src/game/vehicles.js carClear)
function raisePoles() {
  for (const p of DOWN) { p.set(0, p.fall.fx, p.fall.fz, 0); p.fall = null; COL.s[p.id * 6 + 5] = POLE_TAG; }
  DOWN.clear();
}

/* a pole drawn into the geometry of a mesh: the vertices [v0, v1) of each part turned about its foot (x, y0, z) — the
   y of the geometry, before the shaders lift it by the terrain, so a pole lying on a slope lies along it. nrm: turn
   the normals too (not where they carry other data: the lenses of the traffic lights). The mesh must not be batched
   (userData.moves: src/render/batch.js copies the geometry of a still mesh into its batch and lets the arrays go) */
function rangeFall(parts, x, y0, z, h, r = 0.08) {
  const Q = new THREE.Quaternion(), A = new THREE.Vector3(), V = new THREE.Vector3();
  let orig = null;
  return { h, set(th, fx, fz, s = 0) {
    if (!orig) orig = parts.map(p => ({ pos: p.geo.attributes.position.array.slice(p.v0 * 3, p.v1 * 3), nrm: p.nrm ? p.geo.attributes.normal.array.slice(p.v0 * 3, p.v1 * 3) : null }));
    Q.setFromAxisAngle(A.set(fz, 0, -fx).normalize(), th);   // the top goes towards (fx, fz)
    const lift = r * Math.sin(th);   // lying, its side rests on the ground instead of half in it
    parts.forEach((p, k) => {
      const pa = p.geo.attributes.position, P = pa.array, O = orig[k].pos;
      for (let i = 0; i < O.length; i += 3) { V.set(O[i] - x, O[i + 1] - y0, O[i + 2] - z).applyQuaternion(Q); P[p.v0 * 3 + i] = V.x + x + fx * s; P[p.v0 * 3 + i + 1] = V.y + y0 + lift; P[p.v0 * 3 + i + 2] = V.z + z + fz * s; }
      pa.addUpdateRange(p.v0 * 3, O.length); pa.needsUpdate = true;
      if (orig[k].nrm) {
        const na = p.geo.attributes.normal, N = na.array, NO = orig[k].nrm;
        for (let i = 0; i < NO.length; i += 3) { V.set(NO[i], NO[i + 1], NO[i + 2]).applyQuaternion(Q); N[p.v0 * 3 + i] = Math.round(V.x); N[p.v0 * 3 + i + 1] = Math.round(V.y); N[p.v0 * 3 + i + 2] = Math.round(V.z); }
        na.addUpdateRange(p.v0 * 3, NO.length); na.needsUpdate = true;
      }
      const bs = p.geo.boundingSphere; if (bs && th > 0) { const d = Math.hypot(x - bs.center.x, y0 - bs.center.y, z - bs.center.z) + h + 17; if (d > bs.radius) bs.radius = d; }
    });
  } };
}

export { STAT as POLE_STAT, addPole, hitPole, knockByKey, poleFx, poleSpot, raisePoles, rangeFall, tickPoles };
