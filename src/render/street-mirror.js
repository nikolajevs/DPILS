import * as THREE from 'three';
import { POST, U, camera, renderer, scene } from './renderer.js';
import { LITE } from './device.js';
import { TURNS } from '../core/turns.mjs';
import { macroTex } from './textures.js';
import { BODIES, drawBodies, pickBodies, selfInWater } from './puddle-self.js';
import { carry } from './street-carry.js';

/* ---------- the wet street as a mirror ----------
   By night the asphalt and the paving are wet, as after an evening's rain, and in them stand the lit windows, the signs,
   the lamps, the trees and whoever walks there: a planar reflection. The city is drawn once more, from the eye mirrored
   under the street, into a picture the ground looks up (src/render/wet.js: sharp in the puddles, drawn out into long
   streaks on the film of water between them).
   - The plane: the street ahead is never quite level, and the picture of a wrong plane comes loose from the feet of what stands in
     it. So it is laid by least squares through the heights of the ground over the next 50 m, and moves softly.
   - The part of the picture: only what lies under the horizon of that plane, a little wider than the screen, for the streaks
     look past its edges and the picture may be a frame old. All of the target is always used (the frustum changes, not
     the viewport), so its mipmaps, which make the streaks, know no border.
   - What is drawn: the city itself, without what a puddle would not miss: the ground (all of it is under renderOrder
     0), grass, kerbs, rails, flowers. Up to FAR metres.
   - What lies under the street stays in the picture: a wall goes on down into the ground, and where the picture has that part of it, the wall itself stands
     between the eye and the water. It used to be cut away by an oblique near plane (Lengyel), but then the depth of a point is its height over the
     street by its distance and changes a thousand times faster up a wall than from a sign to the wall 2 cm behind it: 100 m off the
     two changed places with every step of the eye, and the signs flickered black in the puddles.
   - When: at night and in the rain of the storm (src/game/storm-fx.js) with a hard ground ahead, by day with a puddle ahead; on foot or not far over the
     street, looking at it; every second frame, by day and on foot every third (the lookup is by the matrix the picture was drawn with), two frames running only after a jump or when
     the look has turned by half a screen: past the edges of the picture the water shows the sky for that one frame, and a flick of the mouse used to
     draw it in every frame, when there is the most to do.
   Figures and cars near the water have a part of the picture kept in step with their poses (puddle-self.js).
   Only with the HDR pipeline and at the levels with the mirror of the glass (src/render/mirror.js). */
const ON = POST && !LITE;
const world = { scene, renderer, camera, mirFade: U.mirFade.value };
Object.assign(U, BODIES);
const FAR = 600, NEAR = 0.5, REACH = 62, HIGH = 26;   // metres: how far the mirrored eye sees; how near, by its depth under the street (nothing over the street is nearer); the end of the mirror on the ground (wet.js fades it out before); the height over the street it is gone at
const WIDE = 1.14, LOW = 1.4;   // how far past the edges of the screen the picture goes: sideways, down (of its half)
const BLANK = new THREE.DataTexture(new Uint8Array(4), 1, 1); BLANK.needsUpdate = true;
U.tStreet = { value: BLANK };
U.uStreetM = { value: new THREE.Matrix4() };   // the world → the picture, 0…1
U.uStreetN = { value: new THREE.Vector3(0, 1, 0) };   // the normal of the plane
U.uStreet = { value: new THREE.Vector4(0, 1, 1, 1) };   // how much of the mirror there is (0: none drawn); its size in texels; how much the water ripples
U.uDamp = { value: new THREE.Vector2(0, 0) };   // what the rain of the night has left (0…1): the film on the stones, the water in the hollows
const STAT = { on: 0, calls: 0, tris: 0, ms: 0, size: '', kept: 0, plane: null };   // for the tools: window.__city.street

/* ---------- the plane ---------- */
// ahead and to the side, metres; the pairs are the same on both sides, so the slope across comes out on its own
const AT = [[4, 0], [9, 0], [9, 4], [18, 0], [18, 7], [32, 0], [32, 9], [50, 0]], PLANE = { y: 0, gx: 0, gz: 0, set: false };
function layPlane(ex, ez, fx, fz, terrainH, k) {
  let S = 0, Su = 0, Suu = 0, Sy = 0, Suy = 0, Svv = 0, Svy = 0;
  for (const [u, v] of AT) for (let s = v ? -1 : 1; s <= 1; s += 2) {
    const w = 1 / (1 + u / 12), y = terrainH(ex + fx * u - fz * v * s, ez + fz * u + fx * v * s);
    S += w; Su += w * u; Suu += w * u * u; Sy += w * y; Suy += w * u * y; Svv += w * v * v; Svy += w * v * s * y;
  }
  const lim = v => Math.max(-0.12, Math.min(0.12, v)), b = lim((S * Suy - Su * Sy) / (S * Suu - Su * Su)), c = lim(Svy / Svv), a = (Sy - b * Su) / S, gx = b * fx - c * fz, gz = b * fz + c * fx;
  if (!PLANE.set || Math.abs(a - PLANE.y) > 1.5) k = 1;
  PLANE.y += (a - PLANE.y) * k; PLANE.gx += (gx - PLANE.gx) * k; PLANE.gz += (gz - PLANE.gz) * k; PLANE.set = true;
}
const hardAhead = (ex, ez, fx, fz, hard) => { for (const [u, v] of AT) for (let s = v ? -1 : 1; s <= 1; s += 2) if (hard(ex + fx * u - fz * v * s, ez + fz * u + fx * v * s)) return true; return hard(ex, ez); };

/* ---------- is there a puddle to draw it for ----------
   By a dry day the picture is wanted only for the few puddles that are left. Where they lie is the noise of the shader
   (streetWater, src/render/wet.js), read here from the same picture. */
const LEVEL = 0.72, DRY = 0.3;   // the share of the street that lies dry between the puddles of a wet night; how far that goes up as they dry
let noise = null;
function channel(u, v, c) {
  const S = noise.width, d = noise.data, x = (u - Math.floor(u)) * S - 0.5, y = (v - Math.floor(v)) * S - 0.5, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, at = (a, b) => d[4 * (((b + S) % S) * S + (a + S) % S) + c];
  return ((at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g) / 255;
}
const W2 = 0.28, SPREAD = 1 / Math.hypot(W2, 1 - W2);
function poolAt(x, z) {   // over the level: a puddle, if the ground is hard and flat
  noise ||= macroTex().image;
  const n = channel(x * 0.0147 + 0.37, z * 0.0147 + 0.37, 1) * (1 - W2) + channel((0.8 * x - 0.6 * z) * 0.0061, (0.6 * x + 0.8 * z) * 0.0061, 0) * W2;
  return Math.max(0, Math.min(1, (n - 0.5) * SPREAD + 0.5)) + 0.1 * (channel(x * 0.11, z * 0.11, 2) - 0.5);
}
function poolAhead(ex, ez, fx, fz, half, level, hard) {   // within REACH, in the look and some way to its sides
  const mid = Math.atan2(fz, fx);
  for (let r = 1.5; r < REACH; r += 1 + 0.06 * r) for (let k = Math.ceil(half * r / (1 + 0.06 * r)), i = -k; i <= k; i++) {
    const a = mid + half * i / k, x = ex + Math.cos(a) * r, z = ez + Math.sin(a) * r;
    if (poolAt(x, z) > level && hard(x, z)) return true;
  }
  return false;
}

/* ---------- what is drawn ---------- */
const NOT = /grass|litter|skid|flower|kerb|\brail$|seat|spray|jets|bench|ladder/, known = new WeakMap(), list = [];
function wanted(o) {
  if (o.userData.inPuddle) return false;   // never leave the old pose in the slower picture of the street
  let k = known.get(o);
  if (k === undefined) {
    const m = o.material ? (Array.isArray(o.material) ? o.material[0] : o.material) : null;
    k = o.isLight || o !== camera && !(o.renderOrder < 0) && !NOT.test(o.name + ' ' + (m ? m.name || m.userData.key || '' : ''));
    known.set(o, k);
  }
  return k;
}

/* ---------- the pass ---------- */
const vcam = new THREE.PerspectiveCamera(), WAS = new THREE.Vector3(); let rt = null, city = null, speed = 0, last = 0, frame = 0, drawn = -9, look = 0, hardOn = false, day = true;
const Z0 = new THREE.Vector3(), E = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3(), Q = new THREE.Vector3();
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const hooks = [], onPuddle = f => { hooks.push(f); };   // f(true, the angle of its texel, the picture) before the picture is drawn, f(false) after
const extra = [], inPicture = o => { extra.push(o); };   // drawn into the picture alone, over all of it (src/render/puddles.js: the waves, in its alpha)
function target(w, h, samples) {   // → true: a new one, nothing in it yet
  if (rt && rt.viewport.z === w && rt.height === h && rt.samples === samples) return false;
  if (rt) { rt.dispose(); city.dispose(); }
  const side = Math.min(h, samples ? 288 : 192);
  rt = new THREE.WebGLRenderTarget(w + 3 * side, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true, stencilBuffer: false, samples });
  rt.viewport.z = w;   // three squares at the right take the near reflections
  city = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true, stencilBuffer: false, samples });
  city.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  return true;
}
/* By day the water shows the sky and the walls; the rooms behind the glass were a fifth of the calls and a third of the triangles of the picture, for
   windows some centimetres high. Farther than INDOORS metres they stay out of it; by night a lit shop is what the street shines with, and they are in. */
const ROOMS = /^(inside|shop-in|unity-room|petera-room|ledus-room|spw-room|fort-hall|service room)$/, INDOORS = 25;
function room(o) {   // one of those, and far
  if (!ROOMS.test(o.name)) return false; const s = o.geometry.boundingSphere; return !!s && s.center.distanceTo(E) - s.radius > INDOORS;
}
const every = () => (day && speed < 12 && !TURNS.off && !extra.some(o => o.visible) ? 2 : 1);   // by day and on foot every third frame will do: the picture is looked up from where it was drawn, only what moves in it is a little behind (and the waves of a wheel, which come with it: extra)
// whether the frame to come draws it: the other large works keep out of that frame (src/core/turns.mjs)
const streetNext = () => STAT.on > 0 && frame + 1 - drawn > every();
function off(free) { U.uStreet.value.x = 0; STAT.on = 0; if (free && rt) { rt.dispose(); city.dispose(); rt = city = null; U.tStreet.value = BLANK; } }
/* q: the mirror settings of the quality level ({ scale } or 0: none); w, h: the size the scene is drawn at; live: the game is on; wet, pools: of
   the hour (the keys of src/render/lighting.js); by: the city, from post.js (this module stays below its modules): sky (its dome stands round the eye), terrainH (the ground),
   hard(x, z) (asphalt or paving there), awake (what of the scene may draw at all), occ (what the houses hide: src/render/occlusion.js) */
function streetMirror(q, w, h, live, wet, pools, by) {
  if (!ON) return;
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; frame++;
  U.uDamp.value.set(q ? wet : 0, q ? pools : 0);
  U.uBodyCount.value = 0;
  if (!q || !live) { off(true); return; }
  camera.updateMatrixWorld(); E.setFromMatrixPosition(camera.matrixWorld); camera.matrixWorld.extractBasis(X, Y, Z);
  // at the wheel a ripple of half a metre passes under the look within two or three frames: the lights in the puddles shook instead of swaying, so the water lies still then
  const way = E.distanceTo(WAS), jump = way > 40 * dt + 3;   // jump: farther than a car goes within a frame (as in occlusion.js)
  if (dt > 0) speed += (Math.min(40, way / dt) - speed) * (1 - Math.exp(-dt / 0.3)); WAS.copy(E);
  U.uStreet.value.w = 1 - THREE.MathUtils.smoothstep(speed, 4, 10);
  const s = U.uWet.value, storm = s.w > 0.05 && Math.hypot(E.x - s.x, E.z - s.y) > s.z - REACH;   // the wet ground beyond the wall of the storm
  const level = LEVEL + DRY * (1 - (storm ? 1 : pools));
  let go = wet > 0.01 || pools > 0.01 || storm, top = -9, self = false; day = !(wet > 0.01 || storm);
  if (go) {
    const fl = Math.hypot(Z.x, Z.z), fx = fl > 0.05 ? -Z.x / fl : -Y.x, fz = fl > 0.05 ? -Z.z / fl : -Y.z;   // where it looks, on the ground
    if (now > look) {
      look = now + 100;
      if (wet > 0.01 || storm) hardOn = hardAhead(E.x, E.z, fx, fz, by.hard);
      else hardOn = poolAhead(E.x, E.z, fx, fz, Math.min(3, Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + 0.7), LEVEL + DRY * (1 - pools), by.hard);
    }
    layPlane(E.x, E.z, fx, fz, by.terrainH, 1 - Math.exp(-dt / 0.12));
    N.set(-PLANE.gx, 1, -PLANE.gz).normalize();
    // the horizon of the plane on the screen: over it none of the ground is seen
    const ty = Math.tan(camera.fov * Math.PI / 360), tx = ty * camera.aspect, un = Y.dot(N), fn = -Z.dot(N), xn = Math.abs(X.dot(N)) * tx * WIDE;
    top = un > 0.05 ? Math.min(1, (xn - fn) / (ty * un) + 0.015) : 1;
    if (top > -1 && (pools > 0 || storm)) self = selfInWater(camera, E, N, poolAt, level, by.hard);
    go = (hardOn || self) && top > -1 && E.y - PLANE.y < HIGH && E.y - PLANE.y > 0.15;
  } else PLANE.set = false;
  if (!go) { off(frame - drawn > 3600); return; }
  STAT.on = U.uStreet.value.x = 1 - THREE.MathUtils.smoothstep(E.y - PLANE.y, HIGH * 0.6, HIGH);
  if (target(Math.max(64, Math.round(w * q.scale * WIDE)), Math.max(64, Math.round(h * q.scale * 0.62)), q.scale >= 0.5 ? 4 : 0) || frame - drawn > every() || jump || Z.dot(Z0) < (TURNS.off ? 0.985 : 0.82)) { drawn = frame; Z0.copy(Z); draw(w, h, top, by, level); }
  lay();
  drawBodies(rt, E, U.uStreetN.value, world, self, by.wheelGround);
}
const depthOfPlane = () => N.y * PLANE.y + N.x * E.x + N.z * E.z;   // the plane goes through the ground under the eye
const under = d => Q.copy(E).addScaledVector(N, -2 * (N.dot(E) - d));   // the eye mirrored under it (three's Reflector)
// the picture as the eye of this frame has it (./street-carry.js), and the way the ground looks it up: from the place of the eye now, by the look and the lens it was drawn with
const SEEN = new THREE.Vector3(), POSE = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), BACK = new THREE.Quaternion();
function lay() {
  under(depthOfPlane());
  carry(city, rt, vcam.projectionMatrix, T.subVectors(Q, SEEN).applyQuaternion(BACK.copy(vcam.quaternion).invert()), drawn !== frame);
  U.uStreetM.value.copy(BIAS).multiply(vcam.projectionMatrix).multiply(POSE.compose(Q, vcam.quaternion, ONE).invert()); U.uStreetN.value.copy(N);
  U.tStreet.value = rt.texture; U.uStreet.value.y = rt.viewport.z; U.uStreet.value.z = rt.height;
}
function draw(w, h, top, by, level) {
  const { sky, awake, occ } = by;
  const t0 = performance.now(), d = depthOfPlane();
  SEEN.copy(under(d));
  T.copy(E).sub(Z); T.addScaledVector(N, -2 * (N.dot(T) - d));
  vcam.position.copy(Q); vcam.up.copy(Y).reflect(N); vcam.lookAt(T);
  vcam.fov = camera.fov; vcam.aspect = camera.aspect; vcam.near = NEAR * Math.max(0.2, N.dot(E) - d); vcam.far = FAR; vcam.clearViewOffset(); vcam.updateMatrixWorld();
  vcam.setViewOffset(w, h, (1 - WIDE) / 2 * w, (1 - top) / 2 * h, WIDE * w, (top + LOW) / 2 * h);
  // the scene of the picture; all that it changes is put back before the frame
  const all = scene.children, nu = renderer.shadowMap.needsUpdate, sx = sky.position.x, sy = sky.position.y, sz = sky.position.z;
  const ty = Math.tan(camera.fov * Math.PI / 360), texel = Math.max(ty * (top + LOW) / rt.height, 2 * ty * camera.aspect * WIDE / rt.viewport.z);
  for (const f of hooks) f(true, texel, rt);
  const active = awake(all), close = pickBodies(active, camera, E, N, poolAt, level, by);
  list.length = 0;
  for (const o of active) {
    if (o !== sky && !(o.visible && wanted(o))) continue;
    if (close.has(o.userData.puddleSeat || o)) continue;
    if (day && !TURNS.off && o.userData.spread) { for (const c of o.children) if (c.visible && !room(c)) list.push(c); }
    else list.push(o);
  }
  for (const o of extra) if (o.visible) list.push(o);
  renderer.shadowMap.needsUpdate = false; U.tStreet.value = BLANK; sky.position.copy(Q);
  // where everything stands the frame before has worked out, and the one after this picture does anew: a quarter of its time went into doing it twice
  const auto = scene.matrixWorldAutoUpdate; if (!TURNS.off) { scene.matrixWorldAutoUpdate = false; sky.updateMatrixWorld(); for (const o of extra) if (o.visible) o.updateMatrixWorld(); }
  const c0 = renderer.info.render.calls, r0 = renderer.info.render.triangles;
  try { scene.children = list; occ.under = true; renderer.setRenderTarget(city); renderer.clear(); renderer.render(scene, vcam); }
  finally {
    scene.matrixWorldAutoUpdate = auto; scene.children = all; occ.under = false; renderer.setRenderTarget(null); sky.position.set(sx, sy, sz); renderer.shadowMap.needsUpdate = nu;
    for (const f of hooks) f(false);
  }
  STAT.kept = list.length; STAT.calls = renderer.info.render.calls - c0; STAT.tris = renderer.info.render.triangles - r0; STAT.ms = +(performance.now() - t0).toFixed(2); STAT.size = rt.width + '×' + rt.height; STAT.plane = [+PLANE.y.toFixed(2), +PLANE.gx.toFixed(3), +PLANE.gz.toFixed(3)];
}

Object.defineProperty(STAT, 'cam', { value: vcam }); Object.defineProperty(STAT, 'list', { value: list });   // for the tools (not enumerable: the stats stay plain)
export { DRY, LEVEL, ON as STREET_ON, REACH, STAT as STREET, inPicture, onPuddle, poolAt, streetMirror, streetNext };
