import * as THREE from 'three';
import { U, camera, renderer } from './renderer.js';
import { LITE } from './device.js';
import { LAMP_MAP_AIR } from './lamp-shadows.js';
import { LAMP_GLSL, lampTable, lampsRound } from '../world/lamp-light.js';
import { CAR_FAN, CAR_PARS } from '../game/car-lights.js';
import { MAX_TORCH, TORCH_FAN, TORCH_PARS } from './torch-light.js';

/* ---------- the light in the night air ----------
   The air of a street at night is not empty: a little haze shows the light on its way. Under every street lamp near the
   eye hangs a dome of light, the crowns and the walls cut shafts out of it, the headlights and the flashlights of others
   draw their beams. Single scattering, as for the shafts of the sun (post.js), but the lights are near and many:
   - a quarter of the picture's width and height; first a pass over all of it for the beams (three cars, three torches at
     most), which also leaves the depth of each pixel in the alpha, then one draw call with a box round every lamp in
     view within RANGE metres: a pixel pays for the lamps its own ray passes, nothing walks a list;
   - along the ray through a lamp's dome the light goes as 1/d², so the few steps are taken evenly in the angle seen from the lamp
     (the "equi-angular" steps of Kulla and Fajardo): most of them fall where the light is, and the bright heart has no
     grain. Each step asks what the asphalt asks: the depth map of the lamp, if it is one of the nearest, or the walls
     round it (lamp-light.js, lamp-shadows.js), so the shafts end where the light on the ground does;
   - the grain of the steps is smoothed by two short passes that keep to the depth, and the last pass of the picture (FINAL_FRAG)
     takes the light with the depth in mind: a trunk before a lit street keeps its edge.
   The pass runs while the lamps burn or a headlight or a torch is on: by day it costs nothing. */
const RANGE = 130, MOST = 72, STEPS = 9;
const R0 = 15, R1 = 8;   // metres round the head where the air is lit: a street lamp, a globe
const AIR = 0.005;   // how much of the light a metre of the air throws aside
const CONE = 0.24, TORCH_FAR = 24;   // a torch: the tangent of the angle its beam is seen in, how far it is seen in the air

const f = (v, n = 4) => v.toFixed(n);
const HEAD = `
varying vec3 vWay; varying vec4 vHead; varying vec4 vOf;   // the way of the ray; the lamp and its height over the ground; its kind, its number, how much of it is seen, the slot of its map
varying vec4 vArm;`;
const VERT = `
attribute vec2 aLamp;
${LAMP_GLSL}${HEAD}
void main() {
  int li = int( aLamp.x + 0.5 ); uvec4 lt = lampT( li ); vec3 head = uintBitsToFloat( lt.xyz );
  float foot = float( ( lt.w >> 18u ) & 511u ) * 0.1, globe = float( lt.w & 3u ), r = globe > 0.5 ? ${R1.toFixed(1)} : ${R0.toFixed(1)};
  vHead = vec4( head, foot ); vOf = vec4( globe, float( li ), aLamp.y, float( int( lt.w >> 28u ) - 1 ) );
  vArm = vec4( vec2( int( lt.w << 22u ) >> 24, int( lt.w << 14u ) >> 24 ) * ${(1 / 127).toFixed(8)}, ( lt.w & ${1 << 27}u ) == 0u ? 1.0 : 0.0, r );
  float up = globe > 0.5 ? r : 0.3, down = min( r, foot + 3.0 );   // the box: no light over a street lamp, and the ground is its end
  vec3 p = head + vec3( position.x * r, position.y > 0.0 ? up : - down, position.z * r );
  vWay = p - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`;
// the light thrown towards the eye by the angle between its way and the ray (mu 1: into the eye): haze throws most of it onwards
const PHASE = `
float phase( float mu ) { return 0.4 + 0.384 / pow( 1.36 - 1.2 * mu, 1.5 ); }   // Henyey and Greenstein's, g = 0.6, and two fifths evenly round
float grain() { return fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); }`;
const lampFrag = depth => `${depth}
${LAMP_GLSL}${LAMP_MAP_AIR}${HEAD}${PHASE}
uniform vec2 uPx; uniform float uAir;
void main() {
  vec2 uv = gl_FragCoord.xy * uPx; vec3 dir = normalize( vWay ), lamp = vHead.xyz - cameraPosition;
  float far = zAt( uv ) * length( vec3( ( uv * 2.0 - 1.0 ) * uProj.zw, 1.0 ) ), r = vArm.w;
  // the part of the ray in the dome: the ball round the head, under it if it is a street lamp, down to what is seen
  float mid = dot( lamp, dir ), off2 = max( dot( lamp, lamp ) - mid * mid, 0.0 ), half_ = r * r - off2;
  if ( half_ <= 0.0 ) discard;
  half_ = sqrt( half_ ); float t0 = max( mid - half_, 0.0 ), t1 = min( mid + half_, far );
  bool globe = vOf.x > 0.5;
  if ( ! globe ) { float t = lamp.y / dir.y; if ( dir.y > 1e-4 ) t1 = min( t1, t ); else if ( dir.y < - 1e-4 ) t0 = max( t0, t ); else if ( lamp.y < 0.0 ) discard; }
  if ( t1 <= t0 ) discard;
  int li = int( vOf.y + 0.5 ), slot = int( floor( vOf.w + 0.5 ) );
  float soft = globe ? 0.7 : 1.6, h = sqrt( off2 + soft ), a0 = atan( ( t0 - mid ) / h ), a1 = atan( ( t1 - mid ) / h ), step_ = ( a1 - a0 ) / ${STEPS.toFixed(1)}, jit = grain(), sum = 0.0;
  for ( int i = 0; i < ${STEPS}; i ++ ) {
    float t = mid + h * tan( a0 + ( float( i ) + jit ) * step_ );
    vec3 d = dir * t - lamp; float d2 = dot( d, d ), len = sqrt( d2 ); vec3 lw = - d / max( len, 1e-3 );   // towards the lamp
    float I, q = d2 / ( r * r ), win = max( 1.0 - q, 0.0 );
    if ( globe ) I = 60.0 * ( 0.3 + 0.7 * smoothstep( - 0.5, 0.4, lw.y ) );
    else I = 240.0 * ( 1.0 + 1.5 * smoothstep( 1.0, 0.45, lw.y ) ) * smoothstep( 0.1, 0.55, lw.y ) * ( 1.0 - 0.35 * dot( lw.xz, vArm.xy ) );
    float vis = 1.0, m = 0.0;
    if ( slot >= 0 ) vis = lampMapAir( slot, d, vHead.w, m );
    if ( m < 1.0 ) vis = mix( vArm.z > 0.5 ? lampVis( li, d.xz, d.y ) : 1.0, vis, m );
    sum += I * win * win * vis * phase( dot( lw, dir ) );
  }
  float g = globe ? 0.8 : 0.78;
  gl_FragColor = vec4( vec3( 1.0, g, 2.0 * g - 1.02 ) * ( sum * step_ / h * ${(1 / (4 * Math.PI)).toFixed(6)} * uAir * uLampOn.x * vOf.z ), 0.0 );
}`;
// the beams of the cars and the torches, and the depth for the passes after this one
const beamFrag = depth => `${depth}
${CAR_PARS}${TORCH_PARS}${PHASE}
uniform mat3 uEyeWay; uniform vec3 uEye; uniform float uAir;
varying vec2 vUv;
// the part [ t0, t1 ] of the ray on the good side of a plane: a + b t >= 0
void cut( float a, float b, inout float t0, inout float t1 ) { if ( abs( b ) < 1e-5 ) { if ( a < 0.0 ) t1 = - 1.0; } else if ( b > 0.0 ) t0 = max( t0, - a / b ); else t1 = min( t1, - a / b ); }
void main() {
  float z = zAt( vUv ); vec3 way = vec3( ( vUv * 2.0 - 1.0 ) * uProj.zw, - 1.0 ), sum = vec3( 0.0 ); float len = length( way ), far = z * len, jit = grain(); vec3 dir = uEyeWay * ( way / len );
  for ( int i = 0; i < ${CAR_FAN.MAX}; i ++ ) {
    if ( i >= uLampCarCount ) break;
    mat4 car = uLampCars[ i ]; vec3 e = ( uEye - car[ 3 ].xyz ) * mat3( car ), v = dir * mat3( car ); float gap = car[ 0 ].w, t0 = 0.0, t1 = far;
    cut( e.x, v.x, t0, t1 ); cut( 34.0 - e.x, - v.x, t0, t1 );   // ahead of the lamps
    cut( gap + 0.3 + 0.4 * e.x - e.z, 0.4 * v.x - v.z, t0, t1 ); cut( gap + 0.3 + 0.4 * e.x + e.z, 0.4 * v.x + v.z, t0, t1 );   // left, right
    cut( 0.22 + 0.12 * e.x - e.y, 0.12 * v.x - v.y, t0, t1 ); cut( 0.12 + 0.3 * e.x + e.y, 0.3 * v.x + v.y, t0, t1 );   // up, down
    if ( t1 <= t0 ) continue;
    float s = ( t1 - t0 ) / 10.0, got = 0.0;
    for ( int k = 0; k < 10; k ++ ) {
      vec3 p = e + v * ( t0 + ( float( k ) + jit ) * s ); float d = max( p.x, 0.02 ), slope = p.z / ( 2.0 + d );
      float top = - 0.012 * d + 0.042 * d * smoothstep( 0.0, 0.4 + 0.18 * d, p.z ), blur = 0.1 + 0.05 * d;
      float high = ( 1.0 - smoothstep( top - blur, top + blur, p.y ) ) * smoothstep( - 0.1 - d * 0.3, - 0.04 - d * 0.1, p.y );
      float j = clamp( ( slope + ${f(CAR_FAN.SLOPE)} ) * ${f((CAR_FAN.RAYS - 1) / (2 * CAR_FAN.SLOPE))}, 0.0, ${f(CAR_FAN.RAYS - 1.001)} ); int w = i * ${CAR_FAN.RAYS} + int( j );
      vec2 side = ( p.z - vec2( - gap, gap ) - 0.018 * d ) / ( 0.12 + d * 0.15 ), lobes = exp2( - 1.65 * side * side ) * clamp( 1.0 + vec2( - car[ 3 ].w, car[ 3 ].w ), 0.0, 1.0 );
      got += ( lobes.x + lobes.y ) * high * mix( carWall( w, d ), carWall( w + 1, d ), fract( j ) ) * ( 1.0 - smoothstep( 14.0, 34.0, d ) ) / ( 0.25 + 0.012 * d * d + 0.16 * d );
    }
    sum += mix( vec3( 1.0, 0.78, 0.48 ), vec3( 0.82, 0.92, 1.0 ), car[ 1 ].w ) * ( got * s * car[ 2 ].w * min( phase( - v.x ), 3.0 ) * 14.0 );
  }
  for ( int i = 0; i < ${MAX_TORCH}; i ++ ) {
    if ( i >= uLampTorchCount ) break;
    vec4 lamp = uLampTorch[ 2 * i ], look = uLampTorch[ 2 * i + 1 ]; vec3 o = uEye - lamp.xyz; float oa = dot( o, look.xyz ), da = dot( dir, look.xyz ), t0 = 0.0, t1 = far;
    // the part of the ray in the cone: | o + dir t |² < ( 1 + k² ) ( oa + da t )², before the lamp
    float K = ${f(1 + CONE * CONE)}, A = 1.0 - K * da * da, B = dot( o, dir ) - K * oa * da, C = dot( o, o ) - K * oa * oa, D = B * B - A * C;
    cut( oa - 0.04, da, t0, t1 ); cut( ${f(TORCH_FAR)} - oa, - da, t0, t1 );
    if ( D > 0.0 ) { D = sqrt( D ); float r0 = ( - B - D ) / A, r1 = ( - B + D ) / A; if ( A > 0.0 ) { t0 = max( t0, r0 ); t1 = min( t1, r1 ); } else if ( da > 0.0 ) t0 = max( t0, max( r0, r1 ) ); else t1 = min( t1, min( r0, r1 ) ); }
    else if ( A > 0.0 ) continue;
    if ( t1 <= t0 ) continue;
    // the steps by the square of the way: closer together where the eye is by the lamp
    float s = ( t1 - t0 ) / 10.0, got = 0.0, flat_ = length( look.xz );
    for ( int k = 0; k < 10; k ++ ) {
      vec3 ray = o + dir * ( t0 + ( float( k ) + jit ) * s ); float ahead = max( dot( ray, look.xyz ), 0.04 ), wide = length( ray - look.xyz * ahead ) / ahead, vis = 1.0;
      if ( flat_ > 0.3 ) { vec2 on = look.xz / flat_; float along = dot( ray.xz, on );
        if ( along > 0.1 ) { float j = clamp( ( on.x * ray.z - on.y * ray.x ) / along + ${f(TORCH_FAN.WIDE)}, 0.0, ${f(2 * TORCH_FAN.WIDE - 0.001)} ) * ${f((TORCH_FAN.RAYS - 1) / (2 * TORCH_FAN.WIDE))}; int w = i * ${TORCH_FAN.RAYS} + int( j ); vis = mix( torchWall( w, along ), torchWall( w + 1, along ), fract( j ) ); } }
      got += exp2( - 110.0 * wide * wide ) * vis * ( 1.0 - smoothstep( ${f(TORCH_FAR * 0.4)}, ${f(TORCH_FAR)}, ahead ) ) / ( ahead * ahead + 0.5 * ahead + 0.2 );
    }
    sum += vec3( 1.0, 0.95, 0.85 ) * ( got * s * lamp.w * phase( - da ) * ( look.w > 0.5 ? 6.0 : 600.0 ) );   // the own one: next to the eye its light comes back weaker
  }
  gl_FragColor = vec4( sum * uAir, z );
}`;
// the grain of the steps smoothed along one side, no farther than the depth lets it
const BLUR = `
uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() {
  vec4 c = textureLod( tSrc, vUv, 0.0 ); vec3 s = c.rgb * 0.3; float w = 0.3;
  for ( int i = 1; i <= 3; i ++ ) for ( int k = - 1; k <= 1; k += 2 ) {
    vec4 t = textureLod( tSrc, vUv + uDir * float( i * k ), 0.0 ); float d = ( t.a - c.a ) / ( 0.06 * c.a + 0.3 ), q = ( i == 1 ? 0.24 : i == 2 ? 0.14 : 0.06 ) / ( 1.0 + d * d * 4.0 ); s += t.rgb * q; w += q;
  }
  gl_FragColor = vec4( s / w, c.a );
}`;
// for the last pass: the light of the air before a surface z metres away
const AIR_GLSL = `
uniform sampler2D tAir; uniform vec3 uAirPx;   // the size of its texel; 1 while the pass runs
vec3 airLight( float z ) {
  vec2 g = vUv / uAirPx.xy - 0.5, b = floor( g ), f = g - b; vec3 s = vec3( 0.0 ); float w = 0.0;
  for ( int j = 0; j < 2; j ++ ) for ( int i = 0; i < 2; i ++ ) {
    vec4 t = textureLod( tAir, ( b + vec2( float( i ), float( j ) ) + 0.5 ) * uAirPx.xy, 0.0 ); float d = ( t.a - z ) / ( 0.05 * z + 0.25 );
    float k = ( ( i == 0 ? 1.0 - f.x : f.x ) * ( j == 0 ? 1.0 - f.y : f.y ) + 0.02 ) / ( 1.0 + d * d * 8.0 ); s += t.rgb * k; w += k;
  }
  return s / w;
}`;

const ON = !LITE;   // the light page has another table, and no passes to spare
let geo = null, mat = null, beams = null, blur = null, mesh = null;
const FR = new THREE.Frustum(), M = new THREE.Matrix4(), BALL = new THREE.Sphere();
const airScene = new THREE.Scene();
const eye = new THREE.PerspectiveCamera(); eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;   // the camera of the picture under another name: for that one the maps of the shadows would be drawn again (lamp-shadows.js)
// the materials, made with the other passes (post.js): depth, how a pass reads the depth; pass(mat): a material of a full-screen pass
function airMaterials(depth, proj, pass) {
  if (!ON) return [];
  geo = new THREE.InstancedBufferGeometry(); const box = new THREE.BoxGeometry(2, 2, 2);
  geo.setAttribute('position', box.getAttribute('position')); geo.setIndex(box.getIndex()); geo.instanceCount = 0;
  geo.setAttribute('aLamp', new THREE.InstancedBufferAttribute(new Float32Array(2 * MOST), 2).setUsage(THREE.DynamicDrawUsage));
  mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: lampFrag(depth), side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,   // the depth in the alpha stays
    uniforms: { tDepth: { value: null }, uProj: { value: proj }, uPx: { value: new THREE.Vector2() }, uAir: { value: AIR }, tLamp: U.tLamp, uLampSec: U.uLampSec, uLampOn: U.uLampOn, uLampGrid: U.uLampGrid, tShAtlas: U.tShAtlas, uShFade: U.uShFade, uShCam: U.uShCam }
  });
  mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; airScene.add(mesh);
  beams = pass(beamFrag(depth), { tDepth: { value: null }, uProj: { value: proj }, uAir: { value: 0 }, uEyeWay: { value: new THREE.Matrix3() }, uEye: { value: new THREE.Vector3() },
    uLampCars: U.uLampCars, uLampCarCount: U.uLampCarCount, uLampCarWalls: U.uLampCarWalls, uLampTorch: U.uLampTorch, uLampTorchCount: U.uLampTorchCount, uLampTorchWalls: U.uLampTorchWalls });
  blur = pass(BLUR, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
  return [beams, blur];
}
// the lamps whose air is drawn this frame: the nearest in view; the last of them fade in and out with the distance
const near = []; let count = 0;
function choose() {
  count = 0; const tab = lampTable(); if (!tab || !(U.uLampOn.value.x > 0)) return;
  const c = camera.position, a = geo.getAttribute('aLamp'), { F, T } = tab;
  FR.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); near.length = 0;
  lampsRound(c.x, c.z, RANGE, (j, dx, dz) => {
    const y = F[4 * j + 1]; BALL.center.set(c.x + dx, y - 3, c.z + dz); BALL.radius = (T[4 * j + 3] & 3) ? R1 + 3 : R0;
    if (y > -1e3 && FR.intersectsSphere(BALL)) near.push([Math.hypot(dx, dz, (y - c.y) * 0.7), j]);
  });
  near.sort((p, q) => p[0] - q[0]);
  const end = near.length > MOST ? Math.min(RANGE, near[MOST][0]) : RANGE;
  for (const [d, j] of near) { const k = Math.min(1, (end - d) / (0.3 * end)); if (count >= MOST || k <= 0) break; a.setXY(count++, j, k * k * (3 - 2 * k)); }
  if (count) { a.clearUpdateRanges(); a.addUpdateRange(0, 2 * count); a.needsUpdate = true; }
}
const airOff = () => { U.air.value = 0; return false; };   // no light in the air; the glow is turned off in the settings
/* depth: of the picture; to, spare: two targets of a quarter; draw(mat, target): a full-screen pass. → whether there is any light */
function airPass(depth, to, spare, draw, density) {
  if (!ON) return false;
  const dark = THREE.MathUtils.smoothstep(U.night.value, 0.25, 0.6);   // by day a beam is not seen in the air
  choose(); if (!count && !(dark > 0 && U.uLampCarCount.value + U.uLampTorchCount.value)) return airOff();
  U.air.value = 1; mat.uniforms.uAir.value = AIR * density;
  const b = beams.uniforms; b.uAir.value = AIR * density * dark; b.tDepth.value = depth; b.uEyeWay.value.setFromMatrix4(camera.matrixWorld); b.uEye.value.setFromMatrixPosition(camera.matrixWorld);
  draw(beams, to);
  if (count) {
    const auto = renderer.autoClear; geo.instanceCount = count; mat.uniforms.tDepth.value = depth; mat.uniforms.uPx.value.set(1 / to.width, 1 / to.height);
    renderer.autoClear = false; eye.matrixWorld.copy(camera.matrixWorld); eye.matrixWorldInverse.copy(camera.matrixWorldInverse); eye.projectionMatrix.copy(camera.projectionMatrix); eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse); eye.coordinateSystem = camera.coordinateSystem;
    renderer.setRenderTarget(to); renderer.render(airScene, eye); renderer.autoClear = auto;
  }
  airSmooth(to, spare, draw);
  return true;
}
// the grain of a target of a quarter smoothed away, the depth of its alpha in mind
function airSmooth(to, spare, draw) {
  const u = blur.uniforms;
  u.tSrc.value = to.texture; u.uDir.value.set(1 / to.width, 0); draw(blur, spare);
  u.tSrc.value = spare.texture; u.uDir.value.set(0, 1 / to.height); draw(blur, to);
}
const airCompile = target => { if (!ON) return; renderer.setRenderTarget(target); renderer.compile(airScene, eye); renderer.setRenderTarget(null); };

export { AIR_GLSL, ON as AIR_ON, airCompile, airMaterials, airOff, airPass, airSmooth };
