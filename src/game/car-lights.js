/* Dipped beams and brake lights of the drivable cars. Local axes of the GLBs: +X forward, +Y up, +Z right. */
import * as THREE from 'three';
import { U, camera } from '../render/renderer.js';
import { worldSpace } from '../render/world-space.js';
import { LITE } from '../render/device.js';
import { WATER_CAR } from '../../server/vehicles.mjs';

// Centres measured on the glass, half-width, half-height, sweep towards the wing and slope with height.
// The BMWs have a second, dimmer ring next to the projector. The older cars have warm halogen light.
const LAMPS = {
  car_vaz2107: { front: [1.777, 0.656, 0.48, 0.108, 0.059, 0.08, 0.12], back: [-2.228, 0.694, 0.49, 0.164, 0.06, 0.03, -0.13], square: true },
  car_gaz24:   { front: [2.096, 0.77, 0.723, 0.084, 0.084], back: [-2.55, 0.805, 0.766, 0.05, 0.043, 0, 0.16] },
  car_uaz469:  { front: [1.734, 0.977, 0.54, 0.082, 0.082, 0, 0.14], back: [-1.88, 0.815, 0.684, 0.039, 0.081, 0, -0.1] },
  car_e39:     { front: [2.121, 0.61, 0.597, 0.052, 0.052, 0.34, -0.13], ring: [2.165, 0.61, 0.442, 0.057, 0.057, 0.25, -0.13], back: [-2.382, 0.765, 0.602, 0.14, 0.05, 0.22], cool: 0.7 },
  car_e60:     { front: [2.062, 0.65, 0.664, 0.052, 0.05, 0.53, -0.43], ring: [2.119, 0.65, 0.542, 0.045, 0.044, 0.48, -0.43], back: [-2.393, 0.825, 0.65, 0.097, 0.052, 0.42, 0.2], cool: 1 },
};
const warm = new THREE.Color(1, 0.78, 0.48), cool = new THREE.Color(0.82, 0.92, 1);
const red = new THREE.Color(1, 0.015, 0.006);

// A thin luminous surface fitted to each reflector. Single-sided so the bonnet and the cabin see no
// light source. Only bloom spreads beyond the lens. One shared mesh geometry per end of each model.
function lensGeometry(spec, front) {
  const pos = [], col = [], idx = [], n = 24;
  function pair([x, y, z, w, h, sweep = 0, slope = 0], square, profile) {
    for (const side of [-1, 1]) {
      const start = pos.length / 3;
      for (const [radius, intensity] of profile) for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n, u = Math.cos(a), v = Math.sin(a);
        const scale = square ? radius / (u ** 6 + v ** 6) ** (1 / 6) : radius;
        const dy = h * v * scale, dz = w * u * scale;
        pos.push(x - Math.sign(x) * sweep * dz + slope * dy, y + dy, side * (z + dz));
        col.push(intensity, intensity, intensity);
      }
      for (let j = 1; j < profile.length; j++) for (let i = 0; i < n; i++) {
        const a = start + (j - 1) * n + i, b = start + (j - 1) * n + (i + 1) % n;
        if ((side > 0) === front) idx.push(a, b, a + n, b, b + n, a + n);
        else idx.push(a, a + n, b, b, a + n, b + n);
      }
    }
  }
  if (front) {
    pair(spec.front, spec.square, [[0, 5], [0.42, 3.2], [0.84, 1.3], [1, 0.25]]);
    if (spec.ring) pair(spec.ring, false, [[0.75, 0], [0.87, 1.7], [1, 0.35]]);
  } else pair(spec.back, true, [[0, 1.6], [0.75, 1], [1, 0.28]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function lens(c, spec, front) {
  const geometry = front ? (spec.headGeo ??= lensGeometry(spec, true)) : (spec.tailGeo ??= lensGeometry(spec, false));
  const color = front ? warm.clone().lerp(cool, spec.cool || 0) : red;
  const material = worldSpace(new THREE.MeshBasicMaterial({
    vertexColors: true, color, depthWrite: false, transparent: true,
    // Preserve the destination alpha: the contact shadow pass reads it as the surface's shadow weight.
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  }));
  const m = new THREE.Mesh(geometry, material);
  m.renderOrder = 5; c.g.add(m);
  return m;
}

export function disposeCarLights(c) {
  if (!c.lamps) return;
  c.lamps.head.material.dispose();
  c.lamps.tail.material.dispose();
}

// Fixed shader budget, even in a full match. terrUniforms supplies the uLamp* group to lit materials.
// Each matrix holds the rotated axes and the midpoint of the two lenses. The bottom row is free for
// the half-spacing, colour mix and power. No extra texture units or shadow passes.
const MAX_CARS = LITE ? 1 : 3;
const beams = Array.from({ length: MAX_CARS }, () => new THREE.Matrix4());
U.uLampCars = { value: beams };
U.uLampCarCount = { value: 0 };
const candidates = [], origin = new THREE.Vector3();
const nearer = (a, b) => a.lamps.distance - b.lamps.distance;
export function beamOff() { U.uLampCarCount.value = 0; }

// Run after place() for every car, including the first frame after taking the wheel.
export function carLights(cars, own) {
  const night = THREE.MathUtils.smoothstep(U.night.value, 0.25, 0.6);
  candidates.length = 0;
  for (const c of cars.values()) {
    const on = c.driver && !(c.sub > WATER_CAR.stall);
    const brake = on && (c === own ? c.brakePedal > 0.05 : !!c.brakeSlip);
    const lit = on ? night : 0;
    if (!c.lamps && !brake && !lit) continue;
    const spec = LAMPS[c.kind] || LAMPS.car_vaz2107;
    const l = c.lamps ??= { head: lens(c, spec, true), tail: lens(c, spec, false), spec };
    l.head.visible = lit > 0;
    l.head.material.opacity = lit;
    l.tail.visible = brake || lit > 0;
    l.tail.material.opacity = brake ? 1 : 0.32 * lit;
    if (!lit) continue;
    l.distance = c === own ? 0 : c.g.position.distanceTo(camera.position);
    if (l.distance < 130) candidates.push(c);
  }
  candidates.sort(nearer);
  const count = Math.min(MAX_CARS, candidates.length);
  for (let i = 0; i < count; i++) {
    const c = candidates[i], { spec, distance } = c.lamps, [x, y, z] = spec.front;
    origin.set(x, y, 0).applyQuaternion(c.g.quaternion).add(c.g.position);
    const m = beams[i].makeRotationFromQuaternion(c.g.quaternion).setPosition(origin);
    m.elements[3] = z;
    m.elements[7] = spec.cool || 0;
    m.elements[11] = night * (1 - THREE.MathUtils.smoothstep(distance, 85, 130));
  }
  U.uLampCarCount.value = count;
}

THREE.ShaderChunk.lights_pars_begin += `
#ifndef NO_LAMPS
uniform mat4 uLampCars[ ${MAX_CARS} ];
uniform int uLampCarCount;
#endif
`;
THREE.ShaderChunk.lights_fragment_begin += `
#if defined( RE_Direct ) && ! defined( NO_LAMPS )
#ifndef RECEIVE_STREET_LAMPS
  #define RECEIVE_STREET_LAMPS true
#endif
if ( uLampCarCount > 0 && RECEIVE_STREET_LAMPS ) {
  vec3 world = cameraPosition - vViewPosition * mat3( viewMatrix );
  for ( int i = 0; i < ${MAX_CARS}; i++ ) {
    if ( i >= uLampCarCount ) break;
    mat4 car = uLampCars[ i ];
    vec3 ray = world - car[3].xyz, local = ray * mat3( car );
    float d = local.x, gap = car[0].w;
    if ( d < 0.02 || d > 65.0 || abs( local.z ) > gap + 0.4 + 0.55 * d ) continue;
    // Low on the oncoming side, a little higher towards the right shoulder. Blur the cut-off
    // over the apparent size of the lens so a wall close to the car still has a soft edge.
    float top = -0.012 * d + 0.042 * d * smoothstep( 0.0, 0.4 + 0.18 * d, local.z );
    float blur = 0.1 + 0.023 * d;
    float height = ( 1.0 - smoothstep( top - blur, top + blur, local.y ) )
      * smoothstep( -0.15 - d * 0.52, -0.05 - d * 0.16, local.y );
    if ( height <= 0.0 ) continue;
    // Two hot spots widen and merge down the lane. A broader, dimmer fringe picks up the kerbs.
    vec2 side = local.z - vec2( -gap, gap ) - 0.018 * d;
    vec2 core = side / ( 0.18 + d * 0.158 );
    vec2 edge = side / ( 0.33 + d * 0.47 );
    vec2 lobes = 0.78 * exp2( -1.65 * core * core ) + 0.22 * exp2( -2.8 * edge * edge );
    float sum = lobes.x + lobes.y;
    float power = min( sum, 1.45 ) * height * car[2].w * ( 1.0 - smoothstep( 24.0, 65.0, d ) ) / ( 1.0 + 0.0015 * d * d );
    if ( power < 0.001 ) continue;
    // A single material response, directed towards the brighter lens, plus diffuse bounce at grazing angles.
    vec3 tint = mix( vec3( 1.0, 0.78, 0.48 ), vec3( 0.82, 0.92, 1.0 ), car[1].w );
    vec3 toLamp = car[2].xyz * ( gap * ( lobes.y - lobes.x ) / sum ) - ray;
    IncidentLight headlights;
    headlights.visible = true;
    headlights.direction = mat3( viewMatrix ) * normalize( toLamp );
    headlights.color = tint * ( 11.0 * power );
    RE_Direct( headlights, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    reflectedLight.indirectDiffuse += tint * ( 2.4 * power ) * BRDF_Lambert( material.diffuseColor );
  }
}
#endif
`;
