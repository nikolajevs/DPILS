import * as THREE from 'three';

/* The city can keep a picture for two or three frames, a running figure or a
   moving car cannot. Beside it are three squares: our own, the closest other
   subject, then four smaller views. Each is shot from under its own patch of
   street. No extra sampler on the ground, even with everyone in one puddle. */
const COUNT = 6;
const views = Array.from({ length: COUNT }, () => new THREE.Matrix4());
const positions = Array.from({ length: COUNT }, () => new THREE.Vector4(0, 0, 0, 0));
const tiles = Array.from({ length: COUNT }, () => new THREE.Vector4());
const SELF = {
  uBodies: { value: positions }, uBodyM: { value: views }, uTiles: { value: tiles }, uBodyCount: { value: 0 },
  uSelf: { value: positions[0] }, uSelfM: { value: views[0] }
};
const view = new THREE.PerspectiveCamera(), centre = new THREE.Vector3(), floor = new THREE.Vector3(), right = new THREE.Vector3();
const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), bounds = new THREE.Sphere(new THREE.Vector3(), 1.35);
const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const children = [], clear = new THREE.Color();
let body = null;
function puddleFigure(actor) { body = actor; }

// From the reflected feet to the reflected head, test a strip wide enough
// for a stride and its waves. In first person it is right under the eye.
function strip(eye, normal, at, mid, up, height, radius, width, poolAt, level, hard) {
  const h = normal.dot(eye) - normal.dot(at);
  if (h < 0.15 || h > 12) return false;
  bounds.radius = radius;
  bounds.center.copy(mid).addScaledVector(normal, -2 * (normal.dot(mid) - normal.dot(at)));
  if (!frustum.intersectsSphere(bounds)) return false;
  const dx = eye.x - at.x, dz = eye.z - at.z, r = Math.hypot(dx, dz);
  const l = up / (up + h), u = (up + height) / (up + height + h);
  const a = r > 0.1 ? -width * dz / r : width, b = r > 0.1 ? width * dx / r : 0;
  const start = Math.max(-width, l * r - width), end = u * r + width;
  const n = Math.ceil((end - start) / (radius > 1.5 ? 0.8 : 0.55));
  for (let i = 0; i <= n; i++) {
    const t = (start + (end - start) * i / n) / width;
    const x = at.x + b * t, z = at.z - a * t;
    if (Math.max(poolAt(x, z), poolAt(x + a, z + b), poolAt(x - a, z - b)) > level - 0.035 && hard(x, z)) return true;
  }
  return false;
}
function selfInWater(camera, eye, normal, poolAt, level, hard) {
  if (!body || !body.onFoot()) return false;
  const p = body.player;
  floor.set(p.x, p.y - p.eye - p.up, p.z);
  centre.set(p.x, p.y - p.eye * 0.48, p.z);
  frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return strip(eye, normal, floor, centre, p.up, 2, 1.35, 0.46, poolAt, level, hard);
}

const close = [], kept = new Set(), seats = [], entries = new WeakMap();
const base = new THREE.Vector3(), middle = new THREE.Vector3();
function place(o, ground) {
  const { x, y, z } = o.position, car = o.userData.puddleCar;
  base.set(x, ground(x, z, y), z);
  middle.set(x, y + (car ? car.h * 0.5 : 0.88 * o.scale.y), z);
}
// Choose on the same frame the city is redrawn: a figure can never be in
// both pictures, or disappear between them. The rest stay with the street.
function pickBodies(all, camera, eye, normal, poolAt, level, by) {
  frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  close.length = seats.length = 0;
  for (const o of all) {
    if (!o.visible) continue;
    const u = o.userData, car = u.puddleCar;
    if (u.puddleSeat) { seats.push(o); continue; }
    if (!u.puddleWalker && !car) continue;
    const { x, y, z } = o.position, d2 = (x - eye.x) ** 2 + (z - eye.z) ** 2;
    if (d2 > 26 * 26) continue;
    const radius = car ? Math.hypot(Math.max(-car.x0, car.x1), car.hw, car.h * 0.5) + 0.12 : 1.35;
    if (by.occ.on && by.hiddenBox(x - radius, z - radius, x + radius, z + radius, y + 2.6)) continue;
    place(o, by.wheelGround);
    const lift = y - base.y;
    if (lift < -0.5 || lift > 3) continue;
    const width = car ? Math.max(car.hw, 0.65 * radius) : 0.46;
    if (!strip(eye, normal, base, middle, Math.max(lift, 0), car ? Math.max(2, car.h) : 2, radius, width, poolAt, level, by.hard)) continue;
    let entry = entries.get(o);
    if (!entry) { entry = { o, radius, distance: 0 }; entries.set(o, entry); }
    // A little hysteresis keeps neighbours from swapping resolutions every step.
    entry.distance = Math.sqrt(d2) - radius - (kept.has(o) ? 0.4 : 0);
    close.push(entry);
  }
  close.sort((a, b) => a.distance - b.distance);
  if (close.length >= COUNT) close.length = COUNT - 1;
  kept.clear();
  for (const entry of close) kept.add(entry.o);
  return kept;
}

function portrait(i, o, at, mid, radius, rt, eye, normal, world, lights, w) {
  const { scene, renderer, camera } = world;
  view.position.copy(eye).addScaledVector(normal, -2 * (normal.dot(eye) - normal.dot(at)));
  const depth = view.position.distanceTo(mid);
  view.up.subVectors(view.position, mid).cross(right.setFromMatrixColumn(camera.matrixWorld, 0)).normalize();
  view.lookAt(mid);
  const reach = Math.max(1.45, radius);
  view.fov = 2 * Math.atan(reach / Math.max(0.6, depth - 0.42 * reach)) * 180 / Math.PI;
  view.updateProjectionMatrix(); view.updateMatrixWorld();
  views[i].copy(bias).multiply(view.projectionMatrix).multiply(view.matrixWorldInverse);
  positions[i].set(at.x, at.y, at.z, depth);
  const side = (rt.width - w) / 3, small = Math.floor(side / 2);
  const size = i < 2 ? side : small, x = i < 2 ? w + i * side : w + 2 * side + (i % 2) * small;
  const y = i < 2 ? 0 : (i - 2 >> 1) * small;
  tiles[i].set(x, y, size, reach);
  children.length = lights; children.push(o);
  if (o.userData.puddleCar) for (const s of seats) if (s.visible && s.userData.puddleSeat === o) children.push(s);
  rt.viewport.set(x, y, size, size); rt.scissor.copy(rt.viewport);
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, view);
}

function drawSelf(rt, eye, normal, world, self = true, ground) {
  const { scene, renderer } = world;
  const o = self && body.show();
  if (!o && !close.length) return;
  const w = rt.viewport.z, all = scene.children;
  const shade = renderer.shadowMap.needsUpdate, alpha = renderer.getClearAlpha();
  renderer.getClearColor(clear);
  try {
    children.length = 0;
    for (const light of all) if (light.isLight) children.push(light);
    const lights = children.length;
    scene.children = children; renderer.shadowMap.needsUpdate = false;
    rt.scissorTest = true; rt.texture.mipmapsAutoUpdate = false;
    renderer.setClearColor(0, 0);
    if (o) portrait(0, o, floor, centre, 1.35, rt, eye, normal, world, lights, w);
    let count = o ? 1 : 0;
    for (let j = 0; j < close.length; j++) {
      const entry = close[j], g = entry.o;
      if (!g.visible || g.parent !== scene || g.userData.puddleSeat) { positions[j + 1].w = 0; continue; }
      place(g, ground);
      portrait(j + 1, g, base, middle, entry.radius, rt, eye, normal, world, lights, w);
      count = j + 2;
    }
    SELF.uBodyCount.value = count;
  } finally {
    rt.viewport.set(0, 0, w, rt.height); rt.scissorTest = false; rt.texture.mipmapsAutoUpdate = true;
    renderer.setRenderTarget(null); renderer.setClearColor(clear, alpha); renderer.shadowMap.needsUpdate = shade;
    scene.children = all; if (o) body.hide();
  }
}

export { COUNT, SELF, drawSelf, pickBodies, puddleFigure, selfInWater };
