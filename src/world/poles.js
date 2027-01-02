import * as THREE from 'three';
import { COL, POLE_DOWN, POLE_TAG, inBuilding, onCarriage } from './data.js';
import { Fall, POLE_KINDS, poleInCar, strikePole } from './pole-fall.mjs';
import { terrainH } from './terrain.js';
import { shadowsChanged } from '../render/sun-cascades.js';
import { wallBottom } from '../buildings/roofs.js';

/* ---------- the poles by the streets: off the carriageways, bent and felled by a car ----------
   No pole stands on a carriageway (data.js CARROAD: the streets and service roads, line classes 0–4). A street lamp,
   a traffic light, a stop's sign or a tram pole that its rule put on the asphalt — a lamp of one street in the mouth of
   a side street, a span-wire pole on a crossing street — is slid along its own street to the first spot off the
   asphalt (poleSpot); where none is near, it is not put up.

   The poles a car meets are circles in COL with the tag POLE_TAG (addPole). The walk is stopped by them as by any wall.
   A car (src/game/vehicles.js carCollide) strikes them (hitPole) as what they are, steel and concrete let into the ground:
   what the knock takes from the car, when the pole only bends, when it comes down and how — src/world/pole-fall.mjs.
   A bent one still stands (its lamp flickers), one that came down has the tag POLE_DOWN: nothing meets it any more but
   the wheels, which roll over it (poleBump). Every sign, lamp and flagpole of the city falls so: those of the plans and the
   landmarks are drawn through src/world/street-posts.js. A pole added without a way to fall (the tram poles: their span
   wires hang on them; the legs of a tent, of an awning) stands whatever hits it.
   The driver's page sends the knock to the server, which passes it to the others ('knock', server/game.mjs): their
   pages bend or fell the same pole, found by its place (key). A struck pole stands up again RAISE_MS later, once the
   player is RAISE_D away from it. */
const RAISE_MS = 180000, RAISE_D = 60;
const POLES = new Map();   // COL id → { id, ids: all its circles in COL, key, x, z, h, kind, set(pose, dark, down), fall: null | the Fall now }
const BYKEY = new Map();   // key → COL id
const DOWN = new Set();    // the poles bent, falling or lying
const STAT = { poles: 0, knockable: 0, moved: 0, dropped: 0, knocked: 0 };
// the hooks of src/game/vehicles.js: land(p, k) — the pole struck the ground at k m/s; roof(p, k) — it came down on a car; cars() — the cars round the player
const poleFx = { land: null, roof: null, cars: () => [] };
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

/* a pole of radius r at (x, z) in COL with the pole tag; how it falls (null: nothing brings it down): h — its height,
   kind — of POLE_KINDS (pole-fall.mjs), set(pose, dark, down) — draws it in the pose { th: off the upright towards (fx, fz)
   about its foot, the foot moved by (ox, oy, oz) }, dark: its light out, down: it came down. legs: [[x, z], …] — a board on
   several legs: a circle each, (x, z) the middle it falls about */
function addPole(x, z, r, fall = null, legs = null) {
  const id = COL.s.length / 6, at = legs || [[x, z]]; for (const [a, b] of at) COL.add(a, b, a + 0.01, b, r, POLE_TAG); STAT.poles++;
  if (fall) stand(id, x, z, fall, at.length);
  return id;
}
function stand(id, x, z, fall, n = 1) {
  const key = keyOf(x, z), p = { id, ids: Array.from({ length: n }, (_, k) => id + k), key, x, z, h: fall.h, kind: fall.kind, set: fall.set, fall: null, at: 0 };
  for (const i of p.ids) POLES.set(i, p);
  BYKEY.set(key, id); STAT.knockable++;
}
const tagged = (p, tag) => { for (const i of p.ids) COL.s[i * 6 + 5] = tag; };

/* the car c is at pole id. null — clear of it; else { push: [x, z] — the way out of the standing pole (null: it is down, the
   car goes on), hit: null | what strikePole says, key, dx, dz: the way the pole was pushed, px, pz: the point of the body } */
function hitPole(id, c) {
  const s = COL.s, x = s[id * 6], z = s[id * 6 + 1], at = poleInCar(c, x, z, s[id * 6 + 4]); if (!at) return null;
  const [d, nx, nz, px, pz] = at, p = POLES.get(id), out = Math.min(d, 0.3);
  const hit = strikePole(c, px, pz, nx, nz, p ? (p.fall ? p.fall.left : POLE_KINDS[p.kind].tear) : Infinity);
  const got = { push: hit?.torn ? null : [nx * out, nz * out], hit, key: p?.key, dx: -nx, dz: -nz, px, pz };
  if (p && hit && (hit.torn || hit.k > 0.8)) { knock(p, got.dx, got.dz, hit.e, hit.torn ? hit.v : -1); if (p.fall.down) got.push = null; }
  else got.key = undefined;
  return got;
}
/* another driver's knock (the server's 'knock'): e — the energy the pole took (kJ), v — the speed the car broke it off with
   (−1: bent only). A page of before sends no e */
function knockByKey(key, dx, dz, v, e) {
  const id = BYKEY.get(String(key)), p = id === undefined ? null : POLES.get(id);
  if (!p || p.fall?.down) return null;
  const l = Math.hypot(dx, dz) || 1; knock(p, dx / l, dz / l, Number.isFinite(e) ? Math.max(0, e) : 1e3, Number.isFinite(e) ? v : Math.max(0, v)); return p;
}
function knock(p, dx, dz, e, v) {
  const f = p.fall ||= new Fall(p.kind, p.h);
  if (v >= 0) f.tear(dx, dz, v); else f.bend(dx, dz, e);
  if (f.down) tagged(p, POLE_DOWN);
  STAT.knocked++; p.at = performance.now(); p.drawn = false; p.foot = footH(p); DOWN.add(p);
}
// each frame: the struck poles shake, fall and lie; they stand up again in time, out of the player's sight (px, pz)
function tickPoles(dt, px, pz) {
  if (!DOWN.size) return;
  const now = performance.now(), h = Math.min(0.05, dt); let cars = null, moved = false;
  for (const p of DOWN) {
    const f = p.fall;
    if (now - p.at > RAISE_MS && Math.hypot(px - p.x, pz - p.z) > RAISE_D) { raise(p); continue; }
    if (f.mode === 'lie' || (f.mode === 'lean' && !f.shake)) { if (!p.drawn) { p.drawn = true; p.set(f, f.down, f.down); shadowsChanged(0); } continue; }
    if (f.mode === 'free' && !cars) cars = poleFx.cars();
    const near = f.mode === 'free' ? cars.filter(o => Math.abs(o.c.x - p.x) < 30 && Math.abs(o.c.z - p.z) < 30).map(o => ({ ...o, y: o.c.y - p.foot })) : null;
    const blow = f.step(h, { x: p.x, z: p.z, house: inBuilding, cars: near });
    if (blow && now - (p.thud || 0) > 120) { p.thud = now; if (poleFx.land) poleFx.land(p, blow); }
    if (f.onCar) { if (now - (p.roof || 0) > 250 && poleFx.roof) { p.roof = now; poleFx.roof(p, f.onCar); } f.onCar = 0; }
    p.set(f, f.down || (f.mode === 'lean' && f.t < 0.9 && Math.sin(f.t * 47) + Math.sin(f.t * 29) > 0.3), f.down);   // the shaken lamp flickers
    moved = true;
  }
  shade = moved ? shade + dt : 0; if (shade > 0.15) { shade = 0; shadowsChanged(0); }   // its shadow goes with it, as that of a falling fence (fence-fall.js)
}
let shade = 0;
const footH = p => { const b = wallBottom(p.id); return Number.isFinite(b) ? b : terrainH(p.x, p.z); };   // the ground at its foot (the deck of a bridge)
function raise(p) { p.fall = null; p.set(UP, false, false); tagged(p, POLE_TAG); DOWN.delete(p); shadowsChanged(0); }
const UP = { th: 0, fx: 1, fz: 0, ox: 0, oy: 0, oz: 0 };
// every struck pole up again (the fight over: src/game/vehicles.js carClear)
function raisePoles() { for (const p of DOWN) raise(p); }
// how high the wheel of radius R at (x, z), on the ground near the height y, rolls over a pole that lies there
function poleBump(x, z, y, R) {
  let h = 0; for (const p of DOWN) if (p.fall.mode === 'lie' && Math.abs(p.x - x) < 25 && Math.abs(p.z - z) < 25 && Math.abs(p.foot - y) < 2.5) h = Math.max(h, p.fall.bump(x - p.x, z - p.z, R));
  return h;
}
const polesDown = () => DOWN.size;

/* a pole drawn into the geometry of a mesh: the vertices [v0, v1) of each part turned about its foot (x, y0, z) — the
   y of the geometry, before the shaders lift it by the terrain, so a pole lying on a slope lies along it. nrm: turn
   the normals too (not where they carry other data: the lenses of the traffic lights). glass: the globe of a lamp, it
   breaks when the lamp comes down. parts may be a function that gives them: asked at the first knock. The mesh must not be
   batched (userData.moves: src/render/batch.js copies the geometry of a still mesh into its batch and lets the arrays go) */
function rangeFall(kind, parts, x, y0, z, h) {
  const Q = new THREE.Quaternion(), A = new THREE.Vector3(), V = new THREE.Vector3();
  let orig = null;
  return { h, kind, set({ th, fx, fz, ox, oy, oz }, dark = false, down = false) {
    if (!orig && typeof parts === 'function') parts = parts();
    if (!orig) orig = parts.map(p => ({ pos: p.geo.attributes.position.array.slice(p.v0 * 3, p.v1 * 3), nrm: p.nrm ? p.geo.attributes.normal.array.slice(p.v0 * 3, p.v1 * 3) : null }));
    Q.setFromAxisAngle(A.set(fz, 0, -fx).normalize(), th);   // the top goes towards (fx, fz)
    parts.forEach((p, k) => {
      const pa = p.geo.attributes.position, P = pa.array, O = orig[k].pos;
      if (p.glass && down) for (let i = 0; i < O.length; i += 3) { P[p.v0 * 3 + i] = x; P[p.v0 * 3 + i + 1] = y0 - 1; P[p.v0 * 3 + i + 2] = z; }   // gone: all in one point under the ground
      else for (let i = 0; i < O.length; i += 3) { V.set(O[i] - x, O[i + 1] - y0, O[i + 2] - z).applyQuaternion(Q); P[p.v0 * 3 + i] = V.x + x + ox; P[p.v0 * 3 + i + 1] = V.y + y0 + oy; P[p.v0 * 3 + i + 2] = V.z + z + oz; }
      pa.addUpdateRange(p.v0 * 3, O.length); pa.needsUpdate = true;
      if (orig[k].nrm) {
        const na = p.geo.attributes.normal, N = na.array, NO = orig[k].nrm, n = na.normalized ? Math.round : v => v;
        for (let i = 0; i < NO.length; i += 3) { V.set(NO[i], NO[i + 1], NO[i + 2]).applyQuaternion(Q); N[p.v0 * 3 + i] = n(V.x); N[p.v0 * 3 + i + 1] = n(V.y); N[p.v0 * 3 + i + 2] = n(V.z); }
        na.addUpdateRange(p.v0 * 3, NO.length); na.needsUpdate = true;
      }
      const bs = p.geo.boundingSphere; if (bs && th > 0) { const d = Math.hypot(x - bs.center.x, y0 - bs.center.y, z - bs.center.z) + h + 40; if (d > bs.radius) bs.radius = d; }
    });
  } };
}

export { STAT as POLE_STAT, addPole, stand as standPole, hitPole, knockByKey, poleBump, poleFx, poleSpot, polesDown, raisePoles, rangeFall, tickPoles };
