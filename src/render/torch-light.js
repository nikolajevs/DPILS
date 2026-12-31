import * as THREE from 'three';
import { U } from './renderer.js';
import { LITE } from './device.js';
import { COL } from '../world/data.js';
import { wallBottom, wallTop } from '../buildings/roofs.js';

/* ---------- the flashlights of the players ----------
   The light of a torch is a few uniforms every lit material reads, as the beams of the cars are
   (src/game/car-lights.js joins the two into one loop with one answer of the material): turning one on costs no light of
   three, so no shader is compiled anew, and an unlit night pays one branch. A round hot spot, a dim spill round it.
   It lights the rooms too, where the street lamps do not reach (RECEIVE_STREET_LAMPS).
   The own torch sits by the eye: what it cannot reach cannot be seen, so nothing is asked about walls. The torch of
   another throws a fan of level rays at the walls that stop the body, as a car does, and lights no farther. */
const MAX = LITE ? 1 : 3, RAYS = 16, WIDE = 0.55, FAR = 48;
const spots = Array.from({ length: MAX * 2 }, () => new THREE.Vector4()), walls = new Float32Array(MAX * RAYS).fill(FAR * 2);
U.uLampTorch = { value: spots };   // two for each: the place and the power; the way it looks, 1 for the own one
U.uLampTorchCount = { value: 0 };
U.uLampTorchWalls = { value: walls };

function fan(slot, T) {
  const at = slot * RAYS, l = Math.hypot(T.dx, T.dz); walls.fill(FAR * 2, at, at + RAYS);
  if (T.own || l < 0.3) return;   // straight up or down: the ground is its end
  const s = COL.s, fx = T.dx / l, fz = T.dz / l, rise = T.dy / l, step = 2 * WIDE / (RAYS - 1);
  COL.near(T.x + fx * FAR / 2, T.z + fz * FAR / 2, FAR / 2 + 6, id => {
    const k = id * 6; if (s[k + 5] !== 0) return;
    const ax = s[k] - T.x, az = s[k + 1] - T.z, bx = s[k + 2] - T.x, bz = s[k + 3] - T.z, x0 = ax * fx + az * fz, x1 = bx * fx + bz * fz;
    if (Math.max(x0, x1) < 0 || Math.min(x0, x1) > FAR) return;
    const z0 = az * fx - ax * fz, dx = x1 - x0, dz = bz * fx - bx * fz - z0; if (dx * dx + dz * dz < 0.04) return;
    const lo = wallBottom(id), hi = wallTop(id);
    for (let j = 0; j < RAYS; j++) {
      const slope = j * step - WIDE, den = dz - slope * dx; if (Math.abs(den) < 1e-6) continue;
      const t = (slope * x0 - z0) / den; if (t < 0 || t > 1) continue;
      const d = x0 + t * dx, y = T.y + rise * d;
      if (d >= 0 && d < walls[at + j] && y > lo && y < hi) walls[at + j] = d;
    }
  });
}
/* list: { x, y, z — the lamp; dx, dy, dz — its look, a unit vector; power; own }, the most important first */
export function setTorches(list) {
  const n = Math.min(MAX, list.length);
  for (let i = 0; i < n; i++) { const T = list[i]; spots[2 * i].set(T.x, T.y, T.z, T.power); spots[2 * i + 1].set(T.dx, T.dy, T.dz, T.own ? 1 : 0); fan(i, T); }
  U.uLampTorchCount.value = n;
}

export const MAX_TORCH = MAX, TORCH_FAN = { RAYS, WIDE };
export const TORCH_PARS = `
uniform vec4 uLampTorch[ ${MAX * 2} ];
uniform int uLampTorchCount;
uniform vec4 uLampTorchWalls[ ${MAX * RAYS / 4} ];
float torchWall( int j, float d ) { float hit = uLampTorchWalls[ j >> 2 ][ j & 3 ]; return 1.0 - smoothstep( hit + 0.15, hit + 0.5, d ); }`;
// The light of torch i at the point world, in directLight; passed over with continue where it does not reach
export const TORCH = `
    vec4 lamp = uLampTorch[ 2 * i ]; vec3 look = uLampTorch[ 2 * i + 1 ].xyz, ray = world - lamp.xyz;
    float ahead = dot( ray, look );
    if ( ahead < 0.05 || ahead > ${FAR.toFixed(1)} ) continue;
    float wide = length( ray - look * ahead ) / ahead;   // the tangent of the angle off the axis
    if ( wide > 0.5 ) continue;
    float flat_ = length( look.xz ), vis = 1.0;
    if ( flat_ > 0.3 ) {
      vec2 way = look.xz / flat_; float along = dot( ray.xz, way );
      if ( along > 0.1 ) {
        float j = clamp( ( way.x * ray.z - way.y * ray.x ) / along + ${WIDE}, 0.0, ${(2 * WIDE - 0.001).toFixed(3)} ) * ${((RAYS - 1) / (2 * WIDE)).toFixed(4)};
        int k = i * ${RAYS} + min( int( j ), ${RAYS - 2} );
        vis = mix( torchWall( k, along ), torchWall( k + 1, along ), fract( j ) );
      }
    }
    float shape = 0.9 * exp2( - 46.0 * wide * wide ) + 0.17 * ( 1.0 - smoothstep( 0.36, 0.5, wide ) );
    float power = lamp.w * vis * shape * ( 1.0 - smoothstep( ${(FAR * 0.55).toFixed(1)}, ${FAR.toFixed(1)}, ahead ) ) * ahead * ahead / ( ( ahead * ahead + 9.0 ) * ( 1.0 + 0.006 * ahead * ahead ) );   // held back close by: a wall at arm's length is lit, not burnt white
    if ( power < 0.001 ) continue;
    vec3 tint = vec3( 1.0, 0.95, 0.85 );
    reflectedLight.indirectDiffuse += tint * ( 2.0 * power ) * BRDF_Lambert( material.diffuseColor );   // what the lit spot throws back at the faces turned aside
    directLight.visible = true;
    directLight.direction = mat3( viewMatrix ) * normalize( - ray );
    directLight.color = tint * ( 34.0 * power );`;
