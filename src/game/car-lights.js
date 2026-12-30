/* Dipped beams and brake lights of the drivable cars. Local axes of the GLBs: +X forward, +Y up, +Z right. */
import * as THREE from 'three';
import { U, camera } from '../render/renderer.js';
import { worldSpace } from '../render/world-space.js';
import { LITE, TOUCH } from '../render/device.js';
import { oneLight } from '../render/one-light.js';
import { MAX_TORCH, TORCH, TORCH_PARS } from '../render/torch-light.js';   // the flashlights of the players: turns of the same loop
import '../render/lamp-shadows.js';   // its line of the sun first
import { reduceMotion } from '../core/env.js';
import { COL } from '../world/data.js';
import { wallBottom, wallTop } from '../buildings/roofs.js';
import { WATER_CAR } from '../../server/vehicles.mjs';

// Centres measured on the glass, half-width, half-height, sweep towards the wing and slope with height.
// The BMWs have a second, dimmer ring next to the projector, the Quattro and the quad a second lamp (twin) as bright as
// the first; the tail lamps of the quad are round. The older cars have warm halogen light. strobe: its headlights flash
// while it stands (strobeSide).
const LAMPS = {
  car_vaz2107: { front: [1.777, 0.656, 0.48, 0.108, 0.059, 0.08, 0.12], back: [-2.228, 0.694, 0.49, 0.164, 0.06, 0.03, -0.13], square: true },
  car_gaz24:   { front: [2.096, 0.77, 0.723, 0.084, 0.084], back: [-2.55, 0.805, 0.766, 0.05, 0.043, 0, 0.16] },
  car_uaz469:  { front: [1.734, 0.977, 0.54, 0.082, 0.082, 0, 0.14], back: [-1.88, 0.815, 0.684, 0.039, 0.081, 0, -0.1] },
  car_niva:    { front: [1.668, 0.69, 0.567, 0.09, 0.09], back: [-1.876, 0.7, 0.45, 0.108, 0.056], square: false },
  car_niva1600: { front: [1.647, 0.714, 0.582, 0.079, 0.079], back: [-1.874, 0.724, 0.464, 0.15, 0.056], square: false },
  car_quattro: { front: [2.006, 0.668, 0.618, 0.066, 0.042], twin: [2.036, 0.668, 0.443, 0.062, 0.042], back: [-2.12, 0.708, 0.665, 0.07, 0.036, 0.3, 0.12], square: true, cool: 0.1 },
  car_impreza: { front: [1.953, 0.642, 0.562, 0.09, 0.05, 0.42, -0.3], back: [-2.05, 0.766, 0.57, 0.15, 0.05, 0.36], square: true, cool: 0.2 },
  car_outlander: { front: [0.982, 0.757, 0.367, 0.044, 0.044, 0.38, -0.06], twin: [1.04, 0.726, 0.245, 0.028, 0.028, 0.38, -0.06], back: [-1.075, 0.757, 0.41, 0.044, 0.044, 0.18], round: true, cool: 0.6 },
  car_e39:     { front: [2.121, 0.61, 0.597, 0.052, 0.052, 0.34, -0.13], ring: [2.165, 0.61, 0.442, 0.057, 0.057, 0.25, -0.13], back: [-2.382, 0.765, 0.602, 0.14, 0.05, 0.22], cool: 0.7 },
  car_m3:      { front: [1.9, 0.582, 0.638, 0.046, 0.046, 0.2], ring: [1.942, 0.573, 0.514, 0.049, 0.049], back: [-2.275, 0.802, 0.61, 0.1, 0.048, 0.37, 0.08], cool: 0.9, strobe: true },
  car_e60:     { front: [2.062, 0.65, 0.664, 0.052, 0.05, 0.53, -0.43], ring: [2.119, 0.65, 0.542, 0.045, 0.044, 0.48, -0.43], back: [-2.393, 0.825, 0.65, 0.097, 0.052, 0.42, 0.2], cool: 1 },
};
const warm = new THREE.Color(1, 0.78, 0.48), cool = new THREE.Color(0.82, 0.92, 1);
const red = new THREE.Color(1, 0.015, 0.006);

// A thin luminous surface fitted to each reflector. Single-sided so the bonnet and the cabin see no
// light source. Only bloom spreads beyond the lens. One shared mesh geometry per end of each model.
function lensGeometry(spec, front, sides = [-1, 1]) {
  const pos = [], col = [], idx = [], n = 24;
  function pair([x, y, z, w, h, sweep = 0, slope = 0], square, profile) {
    for (const side of sides) {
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
    if (spec.twin) pair(spec.twin, spec.square, [[0, 5], [0.42, 3.2], [0.84, 1.3], [1, 0.25]]);
    if (spec.ring) pair(spec.ring, false, [[0.75, 0], [0.87, 1.7], [1, 0.35]]);
  } else pair(spec.back, !spec.round, [[0, 1.6], [0.75, 1], [1, 0.28]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function lens(c, geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.renderOrder = 5; c.g.add(m);
  return m;
}
// head: one mesh for both headlights, or the left and the right one of a car that strobes them
function lamps(c, spec) {
  spec.headGeo ??= spec.strobe ? [lensGeometry(spec, true, [-1]), lensGeometry(spec, true, [1])] : [lensGeometry(spec, true)];
  spec.tailGeo ??= lensGeometry(spec, false);
  const tone = warm.clone().lerp(cool, spec.cool || 0), light = lensMaterial(tone.clone());
  return { tone, head: spec.headGeo.map(g => lens(c, g, light)), tail: lens(c, spec.tailGeo, lensMaterial(red)), spec };
}
export function lensMaterial(color) {
  return worldSpace(new THREE.MeshBasicMaterial({
    vertexColors: true, color, depthWrite: false, transparent: true,
    // Preserve the destination alpha: the contact shadow pass reads it as the surface's shadow weight.
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  }));
}
// a lit lens for the warm-up of the shaders (vehicles.js carSample), kept for good: the lamps of a car go with it, and the program with the last of them
export const lensSample = () => new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)).setAttribute('color', new THREE.BufferAttribute(new Float32Array(9), 3)), lensMaterial(red));

export function disposeCarLights(c) {
  if (!c.lamps) return;
  c.lamps.head[0].material.dispose();
  c.lamps.tail.material.dispose();
}

// Fixed shader budget, even in a full match. terrUniforms supplies the uLamp* group to lit materials.
// Each matrix holds the rotated axes and the midpoint of the two lenses. The bottom row is free for
// the half-spacing, colour mix, power and side (-1 the left lamp alone, 1 the right one, 0 both). No extra texture units or shadow passes.
const MAX_CARS = LITE ? 1 : 3;
const beams = Array.from({ length: MAX_CARS }, () => new THREE.Matrix4());
U.uLampCars = { value: beams };
U.uLampCarCount = { value: 0 };
// A fan of horizontal rays from a virtual point 2 m behind the lamps covers both beams. Intersect
// the same wall segments that stop the car (including gaps at passages). Only the first wall in
// each direction is needed. The shader blends adjacent rays, so corners have a soft penumbra.
const RAYS = LITE ? 24 : 48, SLOPE = 0.55;
const limits = new Float32Array(RAYS * MAX_CARS);
U.uLampCarWalls = { value: limits };
function wallLimits(slot, c, origin) {
  const start = slot * RAYS, s = COL.s, fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  const pitch = Math.sin(c.pitch), step = 2 * SLOPE / (RAYS - 1);
  limits.fill(66, start, start + RAYS);
  COL.near(origin.x + fx * 42, origin.z + fz * 42, 44, id => {
    const k = id * 6;
    if (s[k + 5] !== 0) return;   // skip posts and the special barriers on different bridge levels
    const ax = s[k] - origin.x, az = s[k + 1] - origin.z, bx = s[k + 2] - origin.x, bz = s[k + 3] - origin.z;
    const x0 = ax * fx + az * fz, x1 = bx * fx + bz * fz;
    if (Math.max(x0, x1) < 0 || Math.min(x0, x1) > 65) return;
    const z0 = az * fx - ax * fz, z1 = bz * fx - bx * fz;
    const dx = x1 - x0, dz = z1 - z0;
    if (dx * dx + dz * dz < 0.04) return;
    const lo = wallBottom(id), hi = wallTop(id);
    for (let j = 0; j < RAYS; j++) {
      const slope = j * step - SLOPE, den = dz - slope * dx;
      if (Math.abs(den) < 1e-6) continue;
      const t = (slope * (x0 + 2) - z0) / den;
      if (t < 0 || t > 1) continue;
      const d = x0 + t * dx, y = origin.y + pitch * d;
      if (d >= 0 && d < limits[start + j] && y > lo && y < hi) limits[start + j] = d;
    }
  });
}

const candidates = [], origin = new THREE.Vector3();
const nearer = (a, b) => a.lamps.distance - b.lamps.distance;
export function beamOff() { U.uLampCarCount.value = 0; }

// The strobe of a standing car (the owner's wish, 2026-12-30): a few short flashes of the left headlight, a pause, as many
// of the right one. Day and night, with a driver or without; the car moves off and the headlights are the usual ones again.
// Milliseconds. For those who asked their system for less motion: one slow blink a side, no flicker.
const STROBE = reduceMotion ? { flashes: 1, on: 500, off: 250, pause: 250 } : { flashes: 3, on: 50, off: 50, pause: 90 };
const STOOD = 700, STILL = 0.3;   // it has stood so long, slower than so many m/s: a change from forward to reverse is not a stop
// a flash to the dipped beam: on the road and the walls (one lamp for two), and the glass itself by day, when it must outshine the sun on the car, and by night
const STROBE_POWER = 1.6, FLASH_DAY = 20, FLASH_NIGHT = 4;
// -1 the left one is lit, 1 the right one, 0 neither
function strobeSide(t) {
  const { flashes, on, off, pause } = STROBE, beat = on + off, side = flashes * beat + pause, at = t % (2 * side), k = at % side;
  return k < flashes * beat && k % beat < on ? (at < side ? -1 : 1) : 0;
}

// Run after place() for every car, including the first frame after taking the wheel.
export function carLights(cars, own) {
  const now = performance.now();
  const night = THREE.MathUtils.smoothstep(U.night.value, 0.25, 0.6);
  candidates.length = 0;
  for (const c of cars.values()) {
    const spec = LAMPS[c.kind] || LAMPS.car_vaz2107, dry = !(c.sub > WATER_CAR.stall);
    const on = c.driver && dry;
    const brake = on && (c === own ? c.brakePedal > 0.05 : !!c.brakeSlip);
    const lit = on ? night : 0;
    if (spec.strobe && Math.hypot(c.v || 0, c.vl || 0) > STILL) c.rolledAt = now;
    const strobe = spec.strobe && dry && !(now - c.rolledAt < STOOD), side = strobe ? strobeSide(now) : 0;
    if (!c.lamps && !brake && !lit && !strobe) continue;
    const l = c.lamps ??= lamps(c, spec);
    l.head.forEach((m, k) => { m.visible = strobe ? side === 2 * k - 1 : lit > 0; });
    l.head[0].material.opacity = strobe ? 1 : lit;
    if (spec.strobe) l.head[0].material.color.copy(l.tone).multiplyScalar(strobe ? THREE.MathUtils.lerp(FLASH_DAY, FLASH_NIGHT, night) : 1);
    l.tail.visible = brake || lit > 0;
    l.tail.material.opacity = brake ? 1 : 0.32 * lit;
    // between two flashes the car keeps its place among the nearest, with no power: another's beams do not blink in its stead
    l.side = side; l.power = strobe ? side && STROBE_POWER * night : lit;
    if (strobe ? !night : !lit) continue;
    l.distance = c === own ? 0 : c.g.position.distanceTo(camera.position);
    if (l.distance < 130) candidates.push(c);
  }
  candidates.sort(nearer);
  const count = Math.min(MAX_CARS, candidates.length);
  for (let i = 0; i < count; i++) {
    const c = candidates[i], { spec, distance, power, side } = c.lamps, [x, y, z] = spec.front;
    origin.set(x, y, 0).applyQuaternion(c.g.quaternion).add(c.g.position);
    wallLimits(i, c, origin);
    const m = beams[i].makeRotationFromQuaternion(c.g.quaternion).setPosition(origin);
    m.elements[3] = z;
    m.elements[7] = spec.cool || 0;
    m.elements[11] = power * (1 - THREE.MathUtils.smoothstep(distance, 85, 130));
    m.elements[15] = side;
  }
  U.uLampCarCount.value = count;
}

// the beams as a shader has them; the lit air asks for them too (src/render/air.js)
export const CAR_FAN = { MAX: MAX_CARS, RAYS, SLOPE }, CAR_PARS = `
uniform mat4 uLampCars[ ${MAX_CARS} ];
uniform int uLampCarCount;
uniform vec4 uLampCarWalls[ ${MAX_CARS * RAYS / 4} ];
float carWall( int j, float d ) {
  float hit = uLampCarWalls[ j >> 2 ][ j & 3 ];
  return 1.0 - smoothstep( hit + 0.18, hit + 0.6, d );
}`;
THREE.ShaderChunk.lights_pars_begin += `
#ifndef NO_LAMPS${CAR_PARS}${TORCH_PARS}
#endif
`;
// The light of car i at this point: the tint and the way to the lamps in directLight, the diffuse bounce at grazing angles added here.
// Passed over with continue (every caller is a loop) where the beam does not reach.
const BEAM = `
    mat4 car = uLampCars[ i ];
    vec3 ray = world - car[3].xyz, local = ray * mat3( car );
    float d = local.x, gap = car[0].w;
    if ( d < 0.02 || d > 65.0 ) continue;
    float slope = local.z / ( 2.0 + d );
    if ( abs( slope ) >= ${SLOPE} ) continue;
    // Low on the oncoming side, a little higher towards the right shoulder. Blur the cut-off
    // over the apparent size of the lens so a wall close to the car still has a soft edge.
    float top = -0.012 * d + 0.042 * d * smoothstep( 0.0, 0.4 + 0.18 * d, local.z );
    float blur = 0.1 + 0.023 * d;
    float height = ( 1.0 - smoothstep( top - blur, top + blur, local.y ) )
      * smoothstep( -0.15 - d * 0.52, -0.05 - d * 0.16, local.y );
    if ( height <= 0.0 ) continue;
    float j = ( slope + ${SLOPE} ) * ${(RAYS - 1) / (2 * SLOPE)};
    int k = i * ${RAYS} + min( int( j ), ${RAYS - 2} );
    float vis = mix( carWall( k, d ), carWall( k + 1, d ), fract( j ) );
    if ( vis <= 0.0 ) continue;
    vis *= 1.0 - smoothstep( 0.31, ${SLOPE}, abs( slope ) );
    // Two hot spots widen and merge down the lane. A broader, dimmer fringe picks up the kerbs.
    vec2 side = local.z - vec2( -gap, gap ) - 0.018 * d;
    vec2 core = side / ( 0.18 + d * 0.18 );
    vec2 edge = side / ( 0.33 + d * 0.50 );
    vec2 lobes = 0.78 * exp2( -1.65 * core * core ) + 0.22 * exp2( -2.8 * edge * edge );
    lobes *= clamp( 1.0 + vec2( -car[3].w, car[3].w ), 0.0, 1.0 );
    float sum = lobes.x + lobes.y;
    float power = min( sum, 1.45 ) * height * vis * car[2].w * ( 1.0 - smoothstep( 24.0, 65.0, d ) ) / ( 1.0 + 0.0015 * d * d );
    if ( power < 0.001 ) continue;
    // A single material response, directed towards the brighter lens, plus diffuse bounce at grazing angles.
    vec3 tint = mix( vec3( 1.0, 0.78, 0.48 ), vec3( 0.82, 0.92, 1.0 ), car[1].w );
    vec3 toLamp = car[2].xyz * ( gap * ( lobes.y - lobes.x ) / sum ) - ray;
    float up = max( dot( geometryNormal, mat3( viewMatrix ) * car[1].xyz ), 0.0 );
    reflectedLight.indirectDiffuse += tint * ( ( 0.45 + 4.0 * up ) * power ) * BRDF_Lambert( material.diffuseColor );
    directLight.visible = true;
    directLight.direction = mat3( viewMatrix ) * normalize( toLamp );
    directLight.color = tint * ( 7.0 * power );`;
const LIT = `
#ifndef RECEIVE_STREET_LAMPS
  #define RECEIVE_STREET_LAMPS true
#endif`;
// a phone: the one car it draws the beams of and the one flashlight are turns of the loop over all lights (src/render/one-light.js)
if (TOUCH) THREE.ShaderChunk.lights_fragment_begin = oneLight(THREE.ShaderChunk.lights_fragment_begin, `#ifdef NO_LAMPS
    continue;
    #else${LIT}
    const int i = 0; vec3 world = cameraPosition - vViewPosition * mat3( viewMatrix );
    if ( turn == NUM_POINT_LIGHTS + 1 ) {
    if ( uLampCarCount < 1 || ! ( RECEIVE_STREET_LAMPS ) ) continue;${BEAM}
    } else {
    if ( uLampTorchCount < 1 ) continue;${TORCH}
    }
    #endif`);
THREE.ShaderChunk.lights_fragment_begin += `
#if defined( RE_Direct ) && ! defined( NO_LAMPS ) && ! defined( ONE_LIGHT )${LIT}
if ( uLampCarCount + uLampTorchCount > 0 ) {
  vec3 world = cameraPosition - vViewPosition * mat3( viewMatrix );
  for ( int n = 0; n < ${MAX_TORCH + MAX_CARS}; n++ ) {
    if ( n < ${MAX_TORCH} ) {
    int i = n; if ( i >= uLampTorchCount ) continue;${TORCH}
    } else {
    int i = n - ${MAX_TORCH}; if ( i >= uLampCarCount || ! ( RECEIVE_STREET_LAMPS ) ) break;${BEAM}
    }
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }
}
#endif
`;
