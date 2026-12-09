import * as THREE from 'three';
import { renderer } from '../render/renderer.js';
import { worldSpace } from '../render/world-space.js';
import { wheelGround } from '../world/road-surface.js';

// Diffuse light is occluded underneath the chassis even on graphics levels without shadow maps.
// The directional silhouette of the car is drawn separately by the sun and street lamps.
let mask;
function contactMask() {
  if (mask) return mask;
  const size = 64, rgba = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = 2 * i / (size - 1) - 1, z = 2 * j / (size - 1) - 1;
    const r = (x ** 4 + z ** 4) ** 0.25;
    rgba[(j * size + i) * 4 + 3] = 255 * (1 - THREE.MathUtils.smoothstep(r, 0.28, 1));
  }
  mask = new THREE.DataTexture(rgba, size, size);
  mask.magFilter = mask.minFilter = THREE.LinearFilter;
  mask.needsUpdate = true;
  return mask;
}

export function makeCarContact(s) {
  const geo = new THREE.PlaneGeometry(s.x1 - s.x0 + 0.32, 2 * s.hw + 0.38, 2, 2);
  geo.rotateX(-Math.PI / 2);
  geo.translate((s.x1 + s.x0) / 2, 0, 0);
  geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const mat = worldSpace(new THREE.MeshBasicMaterial({
    map: contactMask(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'car-contact';
  mesh.userData.noProbe = true;
  mesh.visible = false;
  return mesh;
}

export function placeCarContact(mesh, c, near) {
  if (!near || !c.parts) { mesh.visible = false; return; }
  const angle = c.yaw + Math.PI / 2;
  const cache = mesh.userData;
  if (mesh.position.x !== c.x || mesh.position.z !== c.z || mesh.position.y !== c.y || mesh.rotation.y !== angle || cache.pitch !== c.pitch || cache.roll !== c.roll) {
    const pos = mesh.geometry.attributes.position, cos = Math.cos(angle), sin = Math.sin(angle);
    const pitch = Math.tan(c.pitch), roll = Math.tan(c.roll);
    let clearance = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = wheelGround(c.x + cos * x + sin * z, c.z - sin * x + cos * z, c.y);
      pos.setY(i, h - c.y + 0.012);
      clearance = Math.max(clearance, c.y + x * pitch + z * roll - h);
    }
    pos.needsUpdate = true;
    mesh.position.set(c.x, c.y, c.z);
    mesh.rotation.y = angle;
    cache.pitch = c.pitch; cache.roll = c.roll;
    cache.contact = 1 - THREE.MathUtils.smoothstep(clearance, 0.18, 0.65);
  }
  mesh.material.opacity = (renderer.shadowMap.enabled ? 0.22 : 0.44) * cache.contact;
  mesh.visible = mesh.material.opacity > 0.005;
}
