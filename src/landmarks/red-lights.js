import * as THREE from 'three';
import { ADD } from '../render/add-blend.js';
import { scene, U } from '../render/renderer.js';
import { glowTex } from '../render/textures.js';

/* The glow of the red obstruction lights on a tall landmark (the TV tower). The lamp itself is a dome of 0.1–0.3 m:
   from half a kilometre it is thinner than a pixel, and the tower stood dark in the night. So round each one hangs a soft
   red disc that faces the camera, as round the street lamps (haloMaterial in src/world/lamps.js); far away it keeps
   a few pixels on the screen and dims only slowly. One draw call for all the lights of a landmark, none by day. */
const LIGHTS = [];
let mat = null;
function redLights(list) {   // [[[x, y, z], r], …]: the place of a light in the city, the radius of its glow close by
  mat ||= new THREE.ShaderMaterial({
    uniforms: { tGlow: { value: glowTex() }, uNight: U.night },
    vertexShader: `varying vec2 vUv; varying float vA; uniform float uNight;
      void main() {
        vec4 c = modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ); float d = length( cameraPosition - c.xyz ), r = length( instanceMatrix[ 0 ].xyz ), s = max( r, d * 0.0042 );
        vA = uNight * mix( 0.5, 1.0, smoothstep( 20.0, 300.0, d ) ) * smoothstep( 0.6, 2.5, d ) * pow( r / s, 0.35 );
        vec4 mv = viewMatrix * c; mv.xy += position.xy * 2.0 * s; mv.xyz *= 1.0 - min( 1.2 / d, 0.3 );   // towards the eye, off the steel next to it
        vUv = 0.5 + position.xy; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D tGlow; varying vec2 vUv; varying float vA;
      void main() {
        float g = texture2D( tGlow, vUv ).a;
        gl_FragColor = vec4( vec3( 1.0, 0.05, 0.03 ) * ( g * g * 2.6 * vA ), 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, ...ADD, fog: false
  });
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, list.length), M = new THREE.Matrix4(), box = new THREE.Box3(), [ox, oy, oz] = list[0][0], p = new THREE.Vector3();
  list.forEach(([[x, y, z], r], i) => { p.set(x - ox, y - oy, z - oz); box.expandByPoint(p); m.setMatrixAt(i, M.makeScale(r, r, r).setPosition(p)); });
  m.position.set(ox, oy, oz); m.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); m.boundingSphere.radius += 30;
  m.visible = U.night.value > 0; m.renderOrder = 5; m.userData.noProbe = true; scene.add(m); LIGHTS.push(m);
}
const redLightsNight = n => { for (const m of LIGHTS) m.visible = n > 0; };

export { redLights, redLightsNight };
