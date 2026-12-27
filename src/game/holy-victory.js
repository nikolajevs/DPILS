/* Finale of «Царь горы». The first four bell strokes light the temples. The second peal sounds as the
   four streams reach the crown. The last note opens a rose in the sky and a shower of falling stars.
   All times are seconds since the server ended the event. No simulation or per-particle JS updates. */
import * as THREE from 'three';
import { U } from '../render/renderer.js';
import { LITE } from '../render/device.js';
import { reduceMotion } from '../core/env.js';
import { LIGHT_BASE, LIGHT_FS, lightMesh, strips } from './holy-light.js';

export const firstNote = i => i * 0.22;
export const lastNote = i => 1.3 + i * 0.16;
const BLOOM = lastNote(3);
const smooth = (from, to, t) => THREE.MathUtils.smoothstep(t, from, to);

// A travelling halo, seen edge-on from across town and as a rose window from the streets below.
const HALO_VS = LIGHT_BASE + `
varying vec2 vP;
void main() {
  float t = clamp(uTime / 2.45,0.0,1.0);
  float r = 18.0 + 123.0 * (1.0 - pow(1.0-t,3.0));
  vP = position.xy * 1.16;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vP.x*r,6.0+15.0*t,vP.y*r,1.0);
}`;
const HALO_FS = LIGHT_FS + `
varying vec2 vP;
void main() {
  float r = length(vP);
  float aa = clamp(0.35*length(fwidth(vP)),0.0007,0.009);
  if (r > 1.15 || r < 0.12) discard;
  float a = atan(vP.y,vP.x) + 0.1*uTime;
  float phi = mod(a + TAU/16.0,TAU/8.0) - TAU/16.0;
  vec2 p = vec2(cos(phi),abs(sin(phi)))*r;
  float ray = (p.x + 2.4*p.y - 1.08)*0.4;
  float petal = length(p - vec2(0.58,0.24))-0.33;
  float lace = glow(ray/(0.003+aa)) + 0.53*glow((ray+0.035)/(0.0016+aa));
  lace += 0.77*glow(petal/(0.002+aa));
  float rim = glow((r-1.0)/(0.005+aa)) + 0.73*glow((r-0.965)/(0.002+aa));
  float beads = pow(abs(cos(a*48.0-uTime*4.0)),10.0)*glow((r-0.925)*58.0);
  float star = glow((abs(p.x-0.984)+p.y-0.045)/(0.004+aa));
  float wire = 1.26*rim + beads + 1.55*star + lace;
  float aura = 0.77*glow((r-0.98)*19.0) + 0.32*glow(ray*27.0);
  float fade = smoothstep(0.12,0.4,r)*(1.0-smoothstep(1.04,1.15,r));
  vec3 c = mix(uColor,vec3(1.0,0.96,0.79),0.34);
  light(c*wire + jewel(uColor)*aura, wire*0.68+aura*0.53, uPower*fade*(1.0-smoothstep(0.28,2.4,uTime)));
}`;

// A sheaf of ballistic trails in three tiers. The first two open out like a crown, the innermost jets
// reach higher. Each has a star at its head. The shorter lived embers drift in between the ribbons.
const COUNT = LITE ? 32 : 64;
const SHOWER_VS = LIGHT_BASE + `
const float N = ${COUNT}.0;
varying vec2 vQ;
varying vec3 vLight;
void main() {
  float k = position.z;
  bool tail = k < N;
  bool dust = k >= N*2.0;
  bool sun = k == N*2.0;
  float i = tail ? k : k-N;
  float f = fract(i*0.618034), g = fract(i*0.31831);
  float tier = mod(i,4.0);
  float a = TAU*(4.0*floor(i*0.25)+tier*0.79)/N;
  float delay = 0.16*tier + 0.11*f;
  float speed = 67.0 + 18.0*g - 13.0*tier;
  float lift = 42.0 + tier*17.0 + 19.0*f;
  if (dust) {
    a = TAU*f;
    delay = 0.93*g;
    speed = 12.0+fract(i*0.723)*59.0;
    lift = 11.0+fract(i*0.491)*78.0;
  }
  float age = uTime-delay;
  float t = max(0.0, age-(tail ? position.y*(0.92+0.46*g) : 0.0));
  float twist = (mod(i,2.0)-0.5)*0.49;
  a += twist*t;
  vec3 radial = vec3(cos(a),0.0,sin(a));
  float r = speed * (1.0-exp(-0.54*t))/0.54;
  float y = 6.0 + t*(lift-21.0*t);
  vec3 p = radial*r + vec3(0.0,y,0.0);
  float life = smoothstep(0.0,0.14,t)*(1.0-smoothstep(2.1,3.58+0.49*f,age))*smoothstep(-50.0,2.0,y);
  float size = 0.66+0.76*f;
  if (sun) {
    p = vec3(0.0,6.0,0.0);
    size = 72.0;
    life = 1.55*smoothstep(-0.52,0.0,uTime)*(1.0-smoothstep(0.0,0.79,uTime));
  }
  vec4 mv = modelViewMatrix*vec4(p,1.0);
  float wide = 1.0+0.0015*length(mv.xyz);
  vQ = vec2(position.x,position.y*2.0-1.0);
  if (tail) {
    vec3 velocity = radial*(speed*exp(-0.54*t)) + vec3(-radial.z,0.0,radial.x)*r*twist;
    velocity.y = lift-42.0*t;
    vec3 across = cross(mv.xyz,mat3(modelViewMatrix)*velocity);
    mv.xyz += across/max(length(across),0.001) * position.x * wide * size * 2.4;
    life *= (1.0-position.y)*(1.0-position.y);
  } else {
    if (!sun) {
      size *= dust ? 2.5 : 6.7;
      life *= dust ? 0.6+0.4*cos(t*7.0+i*1.6) : 1.0;
    }
    if (life > 0.0) mv.xy += vQ * size * wide;
  }
  vLight = vec3(tail ? 0.0 : (sun ? 2.0 : 1.0),life,g);
  gl_Position = projectionMatrix*mv;
}`;

const SHOWER_FS = LIGHT_FS + `
varying vec2 vQ;
varying vec3 vLight;
void main() {
  vec2 q = abs(vQ);
  float core, haze;
  if (vLight.x < 0.5) {
    core = 1.94*glow(q.x*14.0);
    haze = 0.83*glow(q.x*3.8);
  } else {
    float r = length(q);
    if (r > 1.0) discard;
    float rays = glow(q.x*64.0)*glow(q.y*4.3)+glow(q.y*64.0)*glow(q.x*4.3);
    core = 3.2*glow(r*15.0) + 1.24*rays;
    haze = 0.98*glow(r*4.4);
    if (vLight.x > 1.5) {
      core += 2.1*glow(q.y*140.0)*exp(-q.x*2.3)+glow((q.x-q.y)*68.0)*exp(-r*4.0);
      haze += 0.81*glow(r*2.7);
    }
    float fade = 1.0-smoothstep(0.66,1.0,r);
    core *= fade;
    haze *= fade;
  }
  vec3 c = mix(uColor,vec3(1.0,0.97,0.81),0.18+vLight.z*0.63);
  light(c*core+jewel(uColor)*haze,core*0.65+haze*0.74,uPower*vLight.y);
}`;

// Included in holySample so the first victory doesn't have to compile shaders on the winning frame.
export function makeVictory(color) {
  const root = new THREE.Group();
  Object.assign(root.userData, { noProbe: true, round: 215, rise: 60 });
  const u = { uTime: { value: -BLOOM }, uPower: { value: 1 }, uNight: U.night, uColor: { value: color } };
  const halo = lightMesh(new THREE.PlaneGeometry(2, 2), u, HALO_VS, HALO_FS, 27);
  const shower = lightMesh(strips(COUNT, LITE ? 12 : 20, COUNT + 1 + (LITE ? 112 : 320)), u, SHOWER_VS, SHOWER_FS, 28);
  root.add(halo, shower);
  return {
    root,
    tick(t) {
      u.uTime.value = t;
      u.uPower.value = 1 - smooth(3.0, 4.18, t);
      halo.visible = t >= 0 && t < 2.4;
      shower.visible = t > -0.52;
    },
  };
}

// The server releases points and buffs at once. Only these light meshes live on past holyEnd.
export function victoryLights(points, center, color, start) {
  const sky = reduceMotion ? null : makeVictory(color);
  if (sky) sky.root.position.copy(center.crown.position);
  const roots = [center.crown, ...center.arcs, ...points.map(p => p.vis.group)];
  if (sky) roots.push(sky.root);
  const end = { age: 0, power: 1, lift: 0, flash: 0 };
  return {
    roots, sky: sky?.root, glow: 0,
    tick(dt, now, player) {
      const age = (now - start) / 1000, t = age - BLOOM;
      if (age >= (reduceMotion ? 1.4 : BLOOM + 4.18)) return false;
      sky?.tick(t);
      end.age = age;
      end.power = reduceMotion ? 1 - smooth(0.1, 1.4, age) : 1 - smooth(1.0, 3.65, t);
      if (!reduceMotion) {
        end.lift = 6 * smooth(0, BLOOM, age) + 32 * smooth(0, 3.8, t);
        end.flash = 0.94 * smooth(-0.45, 0, t) * (1 - smooth(0, 0.77, t));
        const { x, z } = center.crown.position;
        this.glow = 0.36 * end.flash * (1 - smooth(160, 410, Math.hypot(x - player.x, z - player.z)));
      }
      for (const pt of points) {
        const { vis, i } = pt;
        const beat = age - firstNote(i);
        const power = reduceMotion ? end.power : 1 - smooth(0.72, 2.44, beat);
        if (!power) { vis.group.visible = false; continue; }
        vis.wave = reduceMotion ? 0 : Math.max(0, beat * 0.55);
        vis.burst = Math.max(0, 1 - Math.abs(beat));
        vis.col.copy(color);
        const d = Math.hypot(pt.x - player.x, pt.z - player.z);
        vis.column.tick(dt, d, 10, vis, null, true, power);
      }
      center.tick(dt, points, color, 1, 4, end);
      return true;
    },
  };
}
