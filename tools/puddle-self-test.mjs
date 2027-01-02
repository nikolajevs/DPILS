// The puddle sees the same pose from below. Check the actual projection and
// the render state on either side of the pass without a browser or a WebGL context.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BODIES, COUNT, drawBodies, pickBodies, puddleFigure, selfInWater } from '../src/render/puddle-self.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const camera = new THREE.PerspectiveCamera(66, 1.7, 0.1, 200);
const scene = new THREE.Scene(), lamp = new THREE.DirectionalLight(), model = new THREE.Group();
scene.add(lamp, model, new THREE.Group());
const p = { x: -1380, y: 2.6, z: 1226, eye: 1.7, up: 0 };
const ground = v(p.x, 0.9, p.z), eye = camera.position, all = scene.children;
const rt = new THREE.WebGLRenderTarget(1300, 200);
rt.viewport.z = 700;
const renderer = {
  shadowMap: { needsUpdate: true }, getClearAlpha: () => 1, getClearColor: c => c.set(0x123456),
  setClearColor(c, a) { this.alpha = a; }, setRenderTarget(t) { this.target = t; }, clear() {},
  render(s, cam) {
    assert.ok(cam.isPerspectiveCamera && s === scene && this.target === rt);
    assert.deepEqual(s.children.map(o => o.id), [lamp.id, model.id]);
    assert.deepEqual(rt.viewport.toArray(), [700, 0, 200, 200]);
    assert.ok(rt.scissorTest && !rt.texture.mipmapsAutoUpdate && !this.shadowMap.needsUpdate);
    assert.ok(model.visible);
  }
};
const world = { scene, camera, renderer, mirFade: new THREE.Vector2() };
const { uBodyCount, uBodies, uBodyM } = BODIES;
let foot = true;
puddleFigure({ player: p, onFoot: () => foot, show() { model.visible = true; return model; }, hide() { model.visible = false; } });
const face = (x, y, z) => {
  eye.copy(ground).add(v(x, y, z)); camera.lookAt(ground); camera.updateMatrixWorld();
};
const flat = v(0, 1, 0);
const visible = (normal = flat, pool = () => 1) => selfInWater(camera, eye, normal, pool, 0.8, () => true);
function check(normal, up) {
  p.up = up; p.y = ground.y + p.eye + up;
  assert.ok(visible(normal));
  drawBodies(rt, eye, normal, world, true);
  assert.equal(uBodyCount.value, 1);
  assert.equal(scene.children, all);
  assert.ok(renderer.shadowMap.needsUpdate && !model.visible && renderer.alpha === 1 && !renderer.target);
  assert.ok(!rt.scissorTest && rt.texture.mipmapsAutoUpdate);
  assert.deepEqual(rt.viewport.toArray(), [0, 0, 700, 200]);
  assert.ok(Math.abs(uBodies.value[0].y - ground.y) < 1e-8);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, ground);
  for (const point of [ground.clone().add(v(0.13, up, 0)), ground.clone().add(v(0, up + 1.6, 0.05))]) {
    const reflected = point.clone().addScaledVector(normal, -2 * plane.distanceToPoint(point));
    const surface = eye.clone().lerp(reflected, plane.distanceToPoint(eye) / (plane.distanceToPoint(eye) - plane.distanceToPoint(reflected)));
    const uv = pos => { const q = pos.clone().applyMatrix4(uBodyM.value[0]); return new THREE.Vector2(q.x, q.y); };
    const q = uv(point);
    assert.ok(q.x > 0 && q.x < 1 && q.y > 0 && q.y < 1);
    assert.ok(q.distanceTo(uv(surface)) < 1e-8, 'flat water joins the visible point to its image');
  }
}
face(-3, 2.1, 2.3); check(flat, 0); check(v(0.02, 1, 0.015).normalize(), 0.85);
face(0, 1.7, 0); check(flat, 0);
assert.ok(!visible(flat, () => 0));
foot = false; assert.ok(!visible()); foot = true;
camera.lookAt(eye.clone().add(v(0, 1, 0))); camera.updateMatrixWorld();
assert.ok(!visible());

// Remote players and bots use the same group. A passenger shares the car's
// depth buffer. The faster pass must track movement even between city draws.
face(0, 1.8, 5);
const make = (dx, dz, flags = { puddleWalker: true }) => {
  const o = new THREE.Group();
  o.position.copy(ground).add(v(dx, 0, dz)); o.userData = flags; scene.add(o); return o;
};
const remote = make(-0.7, 0), bot = make(0.7, -0.5);
const car = make(0, -2, { puddleCar: { x0: -2.2, x1: 2, h: 1.5, hw: 0.9 } });
const rider = make(0, -2, { puddleWalker: true, puddleSeat: car });
const behind = make(0, 10), far = make(0, -30);
const by = { hard: () => true, occ: { on: false }, hiddenBox: () => true, wheelGround: () => ground.y };
const pick = (water = 1) => pickBodies(all, camera, eye, flat, () => water, 0.8, by);
const draws = [];
renderer.render = function (s, cam) {
  const [light, o, ...crew] = s.children;
  assert.equal(light, lamp);
  assert.deepEqual(crew.map(c => c.id), o === car ? [rider.id] : []);
  assert.ok(world.mirFade.y > 30 && this.alpha === 0, 'alpha holds coverage, including the car');
  assert.ok(Math.abs(cam.position.y - (2 * ground.y - eye.y)) < 1e-8);
  assert.ok(rt.scissorTest && rt.scissor.equals(rt.viewport));
  const [x, y, w, h] = rt.viewport.toArray();
  assert.ok(w === h && x >= 700 && x + w <= rt.width && y >= 0 && y + h <= rt.height);
  for (const d of draws) assert.ok(x >= d.x + d.w || x + w <= d.x || y >= d.y + d.w || y + h <= d.y);
  draws.push({ o, x, y, w });
};
function frame(self = false) {
  draws.length = 0;
  if (self) assert.ok(visible());
  drawBodies(rt, eye, flat, world, self, by.wheelGround);
  assert.equal(uBodyCount.value, draws.length);
  assert.equal(scene.children, all);
  assert.ok(!world.mirFade.y && renderer.shadowMap.needsUpdate && !renderer.target);
  return draws.map(d => d.o);
}
assert.equal(pick(0).size, 0);
by.occ.on = true; assert.equal(pick().size, 0); by.occ.on = false;
const chosen = pick();
assert.ok(chosen.has(remote) && chosen.has(bot) && chosen.has(car));
assert.ok(!chosen.has(behind) && !chosen.has(far) && !chosen.has(rider));
assert.equal(frame().length, 3);
assert.ok(draws.every(d => d.w === 200));
remote.position.x += 0.2; bot.visible = false;
const active = frame();
assert.equal(active.length, 2);
assert.equal(uBodies.value[active.indexOf(remote)].x, remote.position.x);
scene.remove(remote); car.visible = rider.visible = false;
assert.equal(frame().length, 0, 'no silhouette left after departure');
bot.visible = car.visible = rider.visible = true;
for (let i = 0; i < COUNT; i++) make(0, -4 - i);
assert.equal(pick().size, COUNT - 1);
assert.equal(frame(true).length, COUNT);
assert.equal(draws[0].o, model);
assert.equal(draws.filter(d => d.w === 100).length, 4);
assert.equal(pick(0).size, 0); assert.equal(frame().length, 0);
console.log('Puddle reflections: poses, slope, jump, visibility, traffic, crew, crowd limit and render state passed');
