// The puddle sees the same pose from below. Check the actual projection and
// the render state on either side of the pass without a browser or a WebGL context.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { drawSelf, puddleFigure, SELF, selfInWater } from '../src/render/puddle-self.js';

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
  drawSelf(rt, eye, normal, { scene, camera, renderer });
  assert.equal(scene.children, all);
  assert.ok(renderer.shadowMap.needsUpdate && !model.visible && renderer.alpha === 1 && !renderer.target);
  assert.ok(!rt.scissorTest && rt.texture.mipmapsAutoUpdate);
  assert.deepEqual(rt.viewport.toArray(), [0, 0, 700, 200]);
  assert.ok(Math.abs(SELF.uSelf.value.y - ground.y) < 1e-8);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, ground);
  for (const point of [ground.clone().add(v(0.13, up, 0)), ground.clone().add(v(0, up + 1.6, 0.05))]) {
    const reflected = point.clone().addScaledVector(normal, -2 * plane.distanceToPoint(point));
    const surface = eye.clone().lerp(reflected, plane.distanceToPoint(eye) / (plane.distanceToPoint(eye) - plane.distanceToPoint(reflected)));
    const uv = pos => { const q = pos.clone().applyMatrix4(SELF.uSelfM.value); return new THREE.Vector2(q.x, q.y); };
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
console.log('Puddle reflection: feet, head, slope, jump, first person, visibility and render state passed');
