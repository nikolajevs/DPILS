import * as THREE from 'three';

/* The street can hold its picture for two or three frames. The figure standing
   in the water cannot: at a run even a frame of delay detaches it from the feet.
   The square beside the street holds just that figure, at every frame, from
   the eye mirrored across the water under it. No extra sampler on the ground. */
const SELF = { uSelf: { value: new THREE.Vector4(0, 0, 0, 0) }, uSelfM: { value: new THREE.Matrix4() } };
const view = new THREE.PerspectiveCamera(), centre = new THREE.Vector3(), floor = new THREE.Vector3(), right = new THREE.Vector3();
const frustum = new THREE.Frustum(), bounds = new THREE.Sphere(new THREE.Vector3(), 1.35);
const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const children = [], clear = new THREE.Color();
let body = null;
function puddleFigure(actor) { body = actor; }

// From the reflected feet to the reflected head, test a strip wide enough
// for a stride and its waves. In first person it is right under the eye,
// nearer than the first test for the distant city.
function selfInWater(camera, eye, normal, poolAt, level, hard) {
  if (!body || !body.onFoot()) return false;
  const p = body.player;
  floor.set(p.x, p.y - p.eye - p.up, p.z);
  const h = normal.dot(eye) - normal.dot(floor);
  if (h < 0.15 || h > 12) return false;
  centre.set(p.x, p.y - p.eye * 0.48, p.z);
  bounds.center.copy(centre).addScaledVector(normal, -2 * (normal.dot(centre) - normal.dot(floor)));
  frustum.setFromProjectionMatrix(SELF.uSelfM.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  if (!frustum.intersectsSphere(bounds)) return false;
  const dx = eye.x - p.x, dz = eye.z - p.z, r = Math.hypot(dx, dz);
  const l = p.up / (p.up + h), u = (p.up + 2) / (p.up + 2 + h);
  const n = Math.max(1, Math.ceil(r * (u - l) / 0.5));
  const a = r > 0.1 ? -0.46 * dz / r : 0.46, b = r > 0.1 ? 0.46 * dx / r : 0;
  if (r <= 0.1 && Math.max(poolAt(p.x, p.z + 0.4), poolAt(p.x, p.z - 0.4)) > level - 0.035 && hard(p.x, p.z)) return true;
  for (let i = 0; i <= n; i++) {
    const t = l + (u - l) * i / n, x = p.x + t * dx, z = p.z + t * dz;
    if (Math.max(poolAt(x, z), poolAt(x + a, z + b), poolAt(x - a, z - b)) > level - 0.035 && hard(x, z)) return true;
  }
  return false;
}

function drawSelf(rt, eye, normal, { scene, renderer, camera }) {
  const o = body.show();
  if (!o) return;
  const w = rt.viewport.z, side = rt.width - w, all = scene.children;
  const shade = renderer.shadowMap.needsUpdate, alpha = renderer.getClearAlpha();
  renderer.getClearColor(clear);
  try {
    view.position.copy(eye).addScaledVector(normal, -2 * (normal.dot(eye) - normal.dot(floor)));
    const depth = view.position.distanceTo(centre);
    // Keep the frame stable even looking straight down.
    view.up.subVectors(view.position, centre).cross(right.setFromMatrixColumn(camera.matrixWorld, 0)).normalize();
    view.lookAt(centre); view.fov = 2 * Math.atan(1.45 / Math.max(0.7, depth - 0.6)) * 180 / Math.PI;
    view.updateProjectionMatrix(); view.updateMatrixWorld();
    SELF.uSelfM.value.copy(bias).multiply(view.projectionMatrix).multiply(view.matrixWorldInverse);
    SELF.uSelf.value.set(floor.x, floor.y, floor.z, depth);   // zero depth switches it off
    // Only the actor and the same lights as the main frame. Leave the city's
    // mip chain alone: the actor is read at level zero, the streaks use the city.
    children.length = 0;
    for (const light of all) if (light.isLight) children.push(light);
    children.push(o); scene.children = children; renderer.shadowMap.needsUpdate = false;
    rt.viewport.set(w, 0, side, side); rt.scissor.copy(rt.viewport); rt.scissorTest = true;
    rt.texture.mipmapsAutoUpdate = false;
    renderer.setClearColor(0, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, view);
  } finally {
    rt.viewport.set(0, 0, w, rt.height); rt.scissorTest = false; rt.texture.mipmapsAutoUpdate = true;
    renderer.setRenderTarget(null); renderer.setClearColor(clear, alpha); renderer.shadowMap.needsUpdate = shade;
    scene.children = all; body.hide();
  }
}

export { SELF, drawSelf, puddleFigure, selfInWater };
