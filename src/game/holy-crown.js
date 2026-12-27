/* The crown of Church Hill. The curling streams meet at its lower rim. From the streets the underside is
   the most visible part, so the crown has a rose of its own, with an eight-pointed star and a hanging jewel. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U } from '../render/renderer.js';
import { LITE } from '../render/device.js';
import { reduceMotion } from '../core/env.js';
import { firstNote, lastNote } from './holy-victory.js';
import { ARC_H, LIGHT_BASE, LIGHT_FS, STAR_FS, lightMesh, strips, waveHeight } from './holy-light.js';

const CREST = `
uniform float uFill, uFlash;
float radius(float h) { return 16.8 + (h + 4.0) * (0.18 + 0.01 * (h + 4.0)); }
`;
const BAND_VS = CREST + `
varying vec2 vBand;
void main() {
  float h = mix(-6.0, 17.0, uv.y);
  vec3 p = vec3(position.x * radius(h), h, position.z * radius(h));
  vBand = vec2(uv.x * 12.0, h);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
}`;

// Alternate tall and short points, with a pierced arch and a bezel in each. All distances in metres.
// Widen the threads by a fraction of a pixel on the horizon. Keep the far side dim behind the openwork.
const BAND_FS = LIGHT_FS + CREST + `
varying vec2 vBand;
void main() {
  float i = floor(vBand.x + 0.5), h = vBand.y;
  float x = 2.0 * abs(vBand.x - i);
  float aa = clamp(0.35 * length(fwidth(vBand) * vec2(9.0,1.0)), 0.03, 0.55);
  float high = 1.0 - mod(i,2.0), height = 8.0 + high * 5.2;
  float y = (h - 0.4) / height;
  float arch = (1.0 - x) * (1.0 - x) - y;
  float slope = (1.0 - x) * height * 0.43;
  float edge = arch * height * inversesqrt(1.0 + slope*slope);
  float eye = (x * 1.75 + abs(y - 0.18) * 2.65 - 0.61) * 3.2;
  float d = min(h + 4.15, max(-h, min(edge,eye)));
  if (d < -1.85) discard;
  float metal = smoothstep(-aa,aa,d);
  float rim = glow(d / (0.15 + aa));
  float lace = glow((d-0.56)/(0.055+aa)) * metal;
  float waist = abs(h + 2.05);
  float fillet = glow((waist - 1.28)/(0.09+aa));
  float braid = glow((waist - abs(cos(x*4.7124))*0.84)/(0.065+aa));
  float setting = x*4.4 + waist*0.68;
  float stud = glow((setting-1.23)/(0.085+aa)) + 1.7*glow(setting*2.7);
  float belt = 0.93*fillet + 0.5*braid*smoothstep(1.1,1.5,setting) + stud;
  float glint = pow(0.5 + 0.5*cos(vBand.x*TAU/4.0 - uTime*1.6 + h*0.3), 9.0);
  float fill = uFill * 18.0 - 4.4 - h;
  float hot = smoothstep(-0.2,0.2,fill);
  float line = glow(fill*2.8) * smoothstep(0.0,0.03,uFill);
  float wire = 1.55*rim + lace*0.45 + 0.79*belt + line*metal;
  float glass = metal * (0.1 + 0.23*x*x + glint*0.25 + 0.41*hot);
  float aura = 0.15*glow(d*1.4) + 0.11*glow(waist*0.65);
  vec3 gold = jewel(uColor)*vec3(1.0,0.64,0.49);
  vec3 rgb = gold*(glass + aura) + mix(uColor,vec3(1.0,0.94,0.78),0.09+0.47*glint)*wire;
  float power = uPower*(gl_FrontFacing ? 0.92 : 0.27)*(1.0+0.44*glint+uFlash*0.52);
  power *= smoothstep(-1.85,-0.45,d);
  light(rgb, (0.91+1.6*uNight)*metal + wire*0.44 + aura*0.6, power);
}`;

const ROSE_VS = `
varying vec2 vP;
void main() {
  vP = 20.0 * position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vP.x,-4.08,vP.y,1.0);
}`;
const ROSE_FS = LIGHT_FS + CREST + `
varying vec2 vP;
void main() {
  float r = length(vP);
  float aa = clamp(length(fwidth(vP))*0.32, 0.025, 0.41);
  if (r > 19.9) discard;
  float theta = atan(vP.y,vP.x);
  float phi = mod(theta + TAU/16.0, TAU/8.0) - TAU/16.0;
  vec2 p = vec2(cos(phi),abs(sin(phi))) * r;
  float blade = (p.x + 3.3*p.y - 15.55)*0.29;
  float petals = length(p - vec2(7.7,3.2))-5.65;
  float wheel = glow((r-16.5)/(0.13+aa)) + 0.57*glow((r-15.6)/(0.06+aa));
  float ring = glow((r-12.5)/(0.078+aa)) + glow((r-5.0)/(0.09+aa));
  float ticks = glow((r-17.35)*1.6)*pow(abs(cos(theta*32.0+uTime*2.0)),14.0);
  float star = glow(blade/(0.12+aa)) + 0.52*glow((blade+0.52)/(0.064+aa));
  float silk = (1.0 - smoothstep(-aa,aa,blade)) * (0.15 + 0.55*glow(p.y*1.45));
  float orbit = glow((r - 16.5 + 14.0*fract(uTime*0.32))*1.6);
  float wire = 1.05*star + wheel + 0.7*ring + 0.73*glow(petals/(0.085+aa)) + ticks;
  float aura = 1.3*glow(r*0.31) + silk + 0.22*glow((r-16.5)*0.8);
  vec3 col = jewel(uColor)*aura + mix(uColor,vec3(1.0,0.97,0.83),0.25)*wire;
  float fade = 1.0 - smoothstep(17.6,19.9,r);
  light(col, 0.62*wire + 0.9*silk + 0.3*aura, fade*uPower*(0.55 + 0.12*uFill + 0.37*orbit + uFlash));
}`;

// Faceted drops on the points and a larger pendant below the centre.
function jewels() {
  const gems = [];
  for (let i = 0; i <= 12; i++) {
    const gem = new THREE.OctahedronGeometry();
    gem.setAttribute('aTip', new THREE.Float32BufferAttribute(new Float32Array(gem.attributes.position.count).fill(i), 1));
    gems.push(gem);
  }
  return mergeGeometries(gems);
}
const TIPS = CREST + `
vec3 tip(float k) {
  if (k > 11.5) return vec3(0.0,-5.7,0.0);
  float a = k*(TAU/12.0), h = 14.8 - 5.2*mod(k,2.0);
  return vec3(sin(a)*radius(h),h,cos(a)*radius(h));
}
`;
const GEM_VS = LIGHT_BASE + TIPS + `
attribute float aTip;
varying vec3 vFacet;
void main() {
  float scale = aTip > 11.5 ? 2.85 : 1.35 - mod(aTip,2.0)*0.43;
  vec3 p = tip(aTip) + scale * position * vec3(1.0,1.93,1.0);
  vec3 n = normalize(normalMatrix * (normal*vec3(1.0,0.52,1.0)));
  vFacet = vec3(position.y, dot(n,vec3(-0.4,0.65,0.63)), abs(n.z));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
}`;
const GEM_FS = LIGHT_FS + CREST + `
varying vec3 vFacet;
void main() {
  float shine = pow(max(0.0,vFacet.y),5.0);
  float fire = glow(vFacet.x*16.0)*0.46 + glow(vFacet.z*8.0) + 1.4*shine;
  vec3 stone = jewel(uColor)*vec3(1.0,0.59,0.6);
  vec3 col = stone*(0.62 + vFacet.y*0.6 + abs(vFacet.x)) + vec3(1.0,0.9,0.72)*fire;
  light(col, 1.0+3.0*uNight, uPower*(1.0 + uFlash));
}`;

const GLINT_VS = LIGHT_BASE + TIPS + `
varying vec2 vQ, vStar;
void main() {
  float k = position.z, power, size;
  vec3 p;
  if (k < 12.5) {
    p = tip(k);
    p.y += 0.82 * (1.0 - mod(k,2.0)*0.32);
    float twinkle = pow(0.5+0.5*cos(uTime*2.35 + k*4.3),6.0);
    power = 0.12+twinkle*0.75+uFlash;
    size = 6.9+twinkle*4.0;
    if (k > 11.5) { power = 0.41+1.6*uFlash; size = 21.0; }
  } else {
    float a = k*1.853 - uTime*0.17;
    float t = fract(k*0.618 + uTime*(0.1+0.06*fract(k*0.316)));
    float r = 16.0 + 8.0*t + 7.0*sin(k*7.7);
    p = vec3(sin(a)*r,-13.0+37.0*t,cos(a)*r);
    power = sin(t*TAU*0.5)*(0.53+0.4*cos(k*8.6+uTime*4.0));
    size = 0.48+fract(0.705*k)*1.44;
  }
  vQ = vec2(position.x,position.y*2.0-1.0);
  vStar = vec2(step(k,12.5),power);
  vec4 mv = modelViewMatrix * vec4(p,1.0);
  mv.xy += vQ * size * (1.0 + 0.0016*length(mv.xyz));
  gl_Position = projectionMatrix * mv;
}`;

// A stream is one draw. Its heart, two revolving filaments and the embers all follow the same arch.
// Positions are relative to its midpoint, so no temple coordinates are baked into shaders or geometry.
const ARC_VS = LIGHT_BASE + `
uniform vec3 uDelta;
uniform float uLift, uBob, uHead;
varying vec2 vQ;
varying vec3 vRay;
void main() {
  float k = position.z, s = position.y;
  float seed = fract(k*0.61803);
  if (k > 2.5) {
    // The first four stars are the bell front, its socket, and two glints on the crests of the flow.
    if (k < 3.5) s = clamp(uHead,0.0,1.0);
    else if (k < 4.5) s = 1.0;
    else if (k < 6.5) s = min(1.0, (k-5.0+fract(uTime*0.66-0.05))/1.65);
    else s = fract(seed + uTime*(0.24+0.27*fract(k*0.291)));
  }
  float bow = 4.0*s*(1.0-s);
  vec3 p = (s-0.5)*uDelta;
  p.y += bow*uLift + s*uBob;
  vec3 tangent = normalize(uDelta + vec3(0.0,(4.0-8.0*s)*uLift+uBob,0.0));
  vec3 side = normalize(vec3(tangent.z,0.0,-tangent.x));
  vec3 up = cross(tangent,side);
  float phase = (s*(1.05+length(uDelta)*0.009)-uTime*0.32)*TAU + k*3.14159;
  float rad = (2.9 + 1.09*sin(3.9*s+uTime*0.9)) * bow;
  if (k > 6.5) rad = (1.3+4.4*seed)*(0.4+0.6*bow);
  if (k > 0.5 && (k < 2.5 || k > 6.5)) p += (side*cos(phase) + up*sin(phase))*rad;
  vec4 mv = modelViewMatrix * vec4(p,1.0);
  float wide = 1.0 + 0.0025*length(mv.xyz);
  vQ = vec2(position.x,position.y*2.0-1.0);
  if (k < 2.5) {
    vec3 dir = mat3(modelViewMatrix)*tangent;
    vec3 across = cross(mv.xyz,dir);
    float width = k < 0.5 ? 5.3 : 1.45;
    mv.xyz += across / max(0.01,length(across)) * vQ.x * width * wide;
  } else {
    float size = k < 4.5 ? 11.5 : (k < 6.5 ? 7.9 : 0.65 + 1.48*seed);
    mv.xy += vQ * size * wide;
  }
  vRay = vec3(s,k,seed);
  gl_Position = projectionMatrix * mv;
}`;

const ARC_FS = LIGHT_FS + `
uniform float uHead, uGather;
varying vec2 vQ;
varying vec3 vRay;
void main() {
  float s = vRay.x, k = vRay.y;
  float lead = uHead-s;
  float lit = max(uGather, smoothstep(-0.02,0.025,lead));
  float fade = lit;
  float wave = glow(lead*11.0);
  float tail = fract(uTime*0.66 - s*1.65 + 0.07);
  float flow = glow((tail-0.12) * (tail < 0.12 ? 43.0 : 7.0));
  float core, haze;
  if (k < 2.5) {
    float q = abs(vQ.x);
    float thread = k < 0.5 ? 1.0 : 0.53;
    float current = 0.8+0.18*cos(38.0*s-uTime*8.0+q*7.0);
    float w = 1.0 + 0.76*flow + wave;
    core = glow(q*22.0/w) * (1.03+1.42*flow+wave) * thread;
    haze = (glow(q*6.7/w)*0.7 + glow(q*2.4)*0.26) * current * w * thread;
    fade *= 1.0 - smoothstep(0.63,1.0,q);
  } else {
    vec2 q = abs(vQ);
    float r = length(q);
    float star = glow(q.x*51.0)*glow(q.y*3.5) + glow(q.y*61.0)*glow(q.x*3.8);
    core = star + 2.8*glow(r*14.0);
    haze = 0.68*glow(r*3.8);
    fade = 1.0 - smoothstep(0.62,1.0,r);
    if (k < 3.5) fade *= wave*smoothstep(-0.08,0.0,uHead);
    else if (k < 4.5) fade *= smoothstep(0.92,1.02,uHead)*(0.53+flow);
    else {
      fade *= lit*sin(s*TAU*0.5);
      fade *= k < 6.5 ? 1.2 : 0.63+0.37*sin(vRay.z*53.0+uTime*4.2);
    }
  }
  vec3 col = mix(uColor,vec3(1.0,0.97,0.8),0.38)*core + jewel(uColor)*haze;
  // At victory the existing stream is gathered into the crown behind the moving star.
  fade *= 1.0 - uGather * smoothstep(0.01,0.44,lead);
  light(col, 0.72*core + haze*0.86, uPower*fade);
}`;

function makeStream(pt, center, neutral) {
  const { vis, x, z } = pt;
  const start = new THREE.Vector3(x, vis.gy + vis.top + ARC_H, z);
  const end = new THREE.Vector3(x - center.x, 0, z - center.z).setLength(17.2).add(center);
  end.y -= 2.05;
  const delta = end.clone().sub(start);
  const u = {
    uDelta: { value: delta }, uLift: { value: 8 + 0.079 * delta.length() }, uBob: { value: 0 },
    uPower: { value: 0 }, uHead: { value: 2 }, uGather: { value: 0 }, uTime: { value: pt.i * 1.73 }, uNight: U.night,
    uColor: { value: neutral.clone() },
  };
  const arc = lightMesh(strips(3, LITE ? 48 : 80, LITE ? 26 : 58), u, ARC_VS, ARC_FS, 22);
  arc.position.lerpVectors(start, end, 0.5);
  arc.userData.round = delta.length() * 0.5 + 32;
  return arc;
}

function tickStream(arc, dt, bob, pt, full, end) {
  const { wave, bellColor, col } = pt.vis, u = arc.material.uniforms;
  // Continue the rising wave from the middle rose. The bell can precede the owner update by a second.
  let head = bellColor && !reduceMotion ? (waveHeight(wave) - ARC_H) / 250 : 2;
  const gather = end && !reduceMotion;
  if (gather) {
    const start = firstNote(pt.i) + 0.33;
    head = (end.age - start) / (lastNote(pt.i) - start);
  }
  u.uGather.value = gather ? 1 : 0;
  u.uHead.value = head;
  u.uBob.value = bob;
  u.uColor.value.copy(bellColor || col);
  u.uTime.value += dt * (reduceMotion ? 0.1 : 1);
  const power = pt.owner || bellColor ? (full ? 1 : 0.86) : 0;
  u.uPower.value += (power - u.uPower.value) * Math.min(1, dt * 5);
  if (end) u.uPower.value = end.power;
  if (arc.userData.ready) arc.visible = gather ? head < 1.44 : u.uPower.value > 0.004 && head > -0.08;
  return Math.max(0, 1 - Math.abs(1 - head) * 3.6);
}

export function makeCrown(x, y, z, points, neutral) {
  const crown = new THREE.Group();
  crown.position.set(x, y, z);
  Object.assign(crown.userData, { noProbe: true, round: 45 });
  const tint = { value: neutral.clone() };
  const u = {
    uColor: tint, uThread: tint,
    uTime: { value: 0 }, uNight: U.night, uPower: { value: 1 }, uFill: { value: 0 }, uFlash: { value: 0 },
  };
  const band = lightMesh(new THREE.CylinderGeometry(1, 1, 1, LITE ? 96 : 168, 8, true), u, BAND_VS, BAND_FS, 24);
  band.material.forceSinglePass = false;
  const stones = lightMesh(jewels(), u, GEM_VS, GEM_FS, 25);
  stones.material.side = THREE.FrontSide;
  crown.add(
    lightMesh(new THREE.PlaneGeometry(2, 2), u, ROSE_VS, ROSE_FS, 23),
    band, stones,
    lightMesh(strips(13 + (LITE ? 38 : 86), 1), u, GLINT_VS, STAR_FS, 26),
  );
  const streams = new Map(points.map(pt => [pt.i, makeStream(pt, crown.position, neutral)]));
  return {
    crown, arcs: [...streams.values()],
    tick(dt, current, color, fill, held, end = null) {
      const k = Math.min(1, dt * 3), full = fill !== null;
      const step = dt * (reduceMotion ? 0.1 : 1);
      u.uTime.value += step;
      u.uColor.value.lerp(color, k);
      u.uFill.value += ((fill ?? 0) - u.uFill.value) * k;
      u.uPower.value += ((full ? 1.04 : 0.84 + 0.04 * held) - u.uPower.value) * k;
      if (end) u.uPower.value = end.power;
      crown.rotation.y += step * (full ? 0.25 : 0.12) + step * (end?.flash || 0) * 0.65;
      const bob = reduceMotion ? 0 : Math.sin(u.uTime.value * 0.8) * 1.2 + (end?.lift || 0);
      crown.position.y = y + bob;
      let flash = end?.flash || 0;
      for (const pt of current) {
        const arc = streams.get(pt.i);
        if (arc && pt.vis) flash = Math.max(flash, tickStream(arc, dt, bob, pt, full, end));
      }
      u.uFlash.value = flash;
    },
  };
}
