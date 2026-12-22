import * as THREE from 'three';
import { wallBottomSet } from '../buildings/roofs.js';
import { LAMPS } from './streets.js';
import { inBuilding, inWater, matPlain } from './data.js';
import { TRAMGRID } from '../transit/transit.js';
import { addPole, poleSpot } from './poles.js';
import { glowTex } from '../render/textures.js';
import { bridgeY, terrainH } from './terrain.js';
import { railOffset } from './karklu-profile.mjs';
import { upNoLamp } from './underpass.js';
import { walkH } from './walkgrid.js';
import { addLight, buildLampLight, lampDark, lampLight } from './lamp-light.js';
import { scene } from '../render/renderer.js';
import { LITE } from '../render/device.js';
import { nearOnly } from '../render/near.js';
import { std } from '../render/materials.js';
import { GB, box, lathe, polyA } from '../core/geometry.js';
import { hb, lin } from '../core/util.js';

/* ---------- street lamps ----------
   The lamps and the halos round their glass are instanced meshes, one per square kilometre: a single mesh for the whole
   city could not be culled and drew all its 17 000 lamps (and their shadows) in every frame. A lamp — the pole with its
   arm, the head and the glass under it — is one geometry with one material, so a square kilometre of lamps is one draw
   call (the pole, the head and the glass were three, the largest group of calls of the city after the houses). Its
   vertices carry their roughness and whether they glow at night (aRL): matte grey pole, satin head, glossy glass.
   The light itself is not drawn here: each lamp is a light of src/world/lamp-light.js, which every lit material takes
   (the flat additive discs that stood for it lit grass as brightly as asphalt and never touched a wall or a car). At
   night only the glass under the head glows; the housing stays grey metal.
   A touch screen and the built-in Intel graphics (LITE, src/render/device.js) draw the posts only near
   (src/render/near.js: 1.5 × the distance of the detail of the houses), by tiles of 300 m; their halos at night stay to
   the haze.
   No lamp stands on a carriageway: one that its street put on the asphalt of another (the mouth of a side street, a
   service road) is slid along its own street to the first spot off it, or left out (src/world/poles.js poleSpot). A
   car knocks a lamp down: it falls away from the car, its arm turned flat, its light and halo out, and stands up
   again minutes later (poles.js). */
const LTILE = LITE ? 300 : 1000, LAMP_NEAR = 1.5;
let lampHalos = null, matLamp = null;
// a byte colour that the vertex shader (pow 2.2, src/render/materials.js) turns into the exact linear colour of hex
const vcol = hex => { const c = lin(hex); return [c.r, c.g, c.b].map(v => Math.round(255 * Math.pow(v, 1 / 2.2))); };
// a closed box, the same colour on every face (box() of src/core/geometry.js has no bottom and shades its sides)
function cube(b, x0, x1, y0, y1, z0, z1, col) {
  const P = (x, y, z) => [x, y, z];
  polyA(b, [P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)], col, 0, 0, -1); polyA(b, [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], col, 0, 0, 1);
  polyA(b, [P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)], col, -1, 0, 0); polyA(b, [P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0)], col, 1, 0, 0);
  polyA(b, [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], col, 0, -1, 0); polyA(b, [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], col, 0, 1, 0);
}
function lampMaterial() {
  return std({ vertexColors: true, roughness: 1, metalness: 0, emissive: new THREE.Color(1.0, 0.8, 0.55), emissiveIntensity: 0 }, 'lamp', s => {
    // a knocked lamp (src/world/poles.js) is tilted: its glass is dark (the instance's up no longer up)
    s.vertexShader = 'attribute vec2 aRL; varying vec2 vRL;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRL = aRL;\n#ifdef USE_INSTANCING\nvRL.y *= step( 0.95, instanceMatrix[ 1 ][ 1 ] );\n#endif');
    s.fragmentShader = 'varying vec2 vRL;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRL.x;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vRL.y;');
  });
}

/* The halo: a soft glow round the glass, facing the camera — the haze of the night air round a bright lamp. It shows
   on every quality level (the bloom of the post-processing is off on the lower ones). The glass faces down, so seen
   from above the halo dims; far away it keeps a few pixels on the screen and dims as it grows. */
function haloMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { tGlow: { value: glowTex() } },
    vertexShader: `#include <common>
      varying vec2 vUv; varying float vA;
      void main() {
        vec4 c = modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
        c.y += terrainH( c.xz );
        vec3 e = cameraPosition - c.xyz; float d = length( e );
        float s = max( 1.0, d * 0.0025 );
        vA = ( 0.2 + 0.8 * smoothstep( -0.05, 0.35, - e.y / d ) ) * smoothstep( 1.5, 4.0, d ) / ( s * s );
        vec4 mv = viewMatrix * c; mv.xy += position.xy * 1.7 * s; mv.z += min( 1.2, d * 0.3 );   // towards the eye, off its own head
        vUv = uv; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D tGlow; varying vec2 vUv; varying float vA;
      void main() {
        float g = texture2D( tGlow, vUv ).a;
        gl_FragColor = vec4( vec3( 1.0, 0.72, 0.42 ) * ( g * g * 0.5 * vA ), 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false
  });
}

async function buildLamps() {
  const n = LAMPS.length / 3, ok = [], near = new Map(), cell = (x, z) => Math.floor(x / 6) * 100000 + Math.floor(z / 6);
  const free = (x, z) => !inBuilding(x, z) && !inWater(x, z) && !upNoLamp(x, z)
    && Math.hypot(x + 1049.95, z + 398.35) > 8
    && (Math.abs(z + 590) > 17 || Math.abs(railOffset(x, z)) > 5);   // keep lamp arms clear of both rail decks
  const tram = (x, z) => { let t = false; TRAMGRID.near(x, z, 2.2, () => { t = true; }); return t; };
  const put = (x, z, i) => { const k = cell(x, z); (near.get(k) || near.set(k, []).get(k)).push([x, z, i]); };
  const drop = (x, z, i) => { const l = near.get(cell(x, z)), k = l ? l.findIndex(e => e[2] === i) : -1; if (k >= 0) l.splice(k, 1); };
  // a lamp moved off a carriageway: not within 5 m of another, not on a tram bed
  const alone = (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [qx, qz] of near.get(cell(x, z) + i * 100000 + j) || []) if (Math.hypot(qx - x, qz - z) < 5) return false; return true; };
  for (let i = 0; i < n; i++) { const x = LAMPS[3 * i], z = LAMPS[3 * i + 1]; if (free(x, z)) put(x, z, i); }
  for (let i = 0; i < n; i++) {
    const x = LAMPS[3 * i], z = LAMPS[3 * i + 1], a = LAMPS[3 * i + 2]; if (!free(x, z)) continue;
    drop(x, z, i);
    const s = poleSpot(x, z, 0.11, Math.sin(a), Math.cos(a), (px, pz) => free(px, pz) && (px === x && pz === z || (!tram(px, pz) && alone(px, pz))), 10);   // along its street (the arm is across it)
    if (!s) continue;
    LAMPS[3 * i] = s[0]; LAMPS[3 * i + 1] = s[1]; put(s[0], s[1], i);
    ok.push(i);
  }
  // the lamp: the pole with its arm (plain grey, roughness 0.85 as matPlain), the head, the glass under it (the glow at night)
  const lamp = new GB(false), PC = hb('#55595c');
  lathe(lamp, 0, 0, 0, [[0.11, 0], [0.08, 7.6], [0.06, 8.2]], 6, 0, PC); box(lamp, 0.7, 0, 1, 0, 0.75, 0.04, 8.05, 8.15, PC);
  const nPole = lamp.v; cube(lamp, 1.0, 1.7, 7.9, 8.06, -0.16, 0.16, vcol('#c9cccd'));
  const nHead = lamp.v; cube(lamp, 1.08, 1.66, 7.875, 7.905, -0.12, 0.12, vcol('#e6e8e4'));   // the glass under the head
  const nAll = lamp.v, lg = lamp.mesh(matPlain).geometry, rl = new Uint8Array(nAll * 2);
  for (let i = 0; i < nAll; i++) { rl[2 * i] = Math.round(255 * (i < nPole ? 0.85 : i < nHead ? 0.4 : 0.15)); rl[2 * i + 1] = i < nHead ? 0 : 255; }
  lg.setAttribute('aRL', new THREE.BufferAttribute(rl, 2, true));
  const halo = new THREE.PlaneGeometry(1, 1);
  matLamp = lampMaterial();
  const matHalo = haloMaterial();
  // the lamps by square tiles of `size` metres (their indices)
  const tilesOf = size => { const m = new Map(); for (const i of ok) { const k = Math.floor(LAMPS[3 * i] / size) * 1000 + Math.floor(LAMPS[3 * i + 1] / size); let t = m.get(k); if (!t) m.set(k, t = []); t.push(i); } return m; };
  const centre = list => { let cx = 0, cz = 0; for (const i of list) { cx += LAMPS[3 * i]; cz += LAMPS[3 * i + 1]; } return [cx / list.length, cz / list.length]; };
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), q0 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), S1 = new THREE.Vector3(1, 1, 1), bx = new THREE.Box3(), bp = new THREE.Vector3();
  const foot = new Float32Array(LAMPS.length / 3);   // per lamp: the height of its foot (a bridge deck, a walkway)
  const haloOf = new Array(LAMPS.length / 3);   // per lamp: [the halos of its tile, its instance]
  // the culling box of a tile round (cx, cz): the poles reach 8.2 m up; the shaders lift all by the terrain
  const grow = (x, z, cx, cz, by) => { const y = by + terrainH(x, z); bx.expandByPoint(bp.set(x - cx - 3, y - 1, z - cz - 3)); bx.expandByPoint(bp.set(x - cx + 3, y + 10, z - cz + 3)); };
  // the posts with their heads, and the lights under the glass, by tiles of LTILE
  for (const list of tilesOf(LTILE).values()) {
    const [cx, cz] = centre(list), lamps = new THREE.InstancedMesh(lg, matLamp, list.length);
    bx.makeEmpty();
    list.forEach((i, k) => {
      const x = LAMPS[3 * i], z = LAMPS[3 * i + 1], a = LAMPS[3 * i + 2]; q.setFromAxisAngle(up, a);
      const ld = [Math.sin(a), Math.cos(a)], by = foot[i] = bridgeY(x, z, ld[0], ld[1]) + walkH(x, z);   // ld: along the road (the arm is across it)
      M.compose(bp.set(x - cx, by, z - cz), q, S1); lamps.setMatrixAt(k, M);
      const hx = x + Math.cos(-a) * 1.37, hz = z + Math.sin(-a) * 1.37;
      const j = addLight(hx, by + 7.84, hz, 0, -a, 7.84 + walkH(x, z));   // the light under the glass, its arm towards the road
      grow(x, z, cx, cz, by);
      const id = addPole(x, z, 0.15, lampFall(lamps, k, x - cx, by, z - cz, a, () => j, () => haloOf[i]));
      if (by > 0) wallBottomSet(id, terrainH(x, z) + by);
    });
    lamps.position.set(cx, 0, cz); lamps.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); lamps.instanceMatrix.needsUpdate = true; lamps.castShadow = true; scene.add(lamps);
    nearOnly(lamps, LAMP_NEAR, bx.clone().translate(bp.set(cx, 0, cz)));
  }
  // the halos round the glass, lit at night, by tiles of two kilometres: as far as the haze on a touch screen too (two
  // triangles each and seen from everywhere, by tiles of one kilometre they were ~25 draw calls of every night frame)
  lampHalos = [];
  for (const list of tilesOf(2000).values()) {
    const [cx, cz] = centre(list), halos = new THREE.InstancedMesh(halo, matHalo, list.length);
    bx.makeEmpty();
    list.forEach((i, k) => {
      const x = LAMPS[3 * i], z = LAMPS[3 * i + 1], a = LAMPS[3 * i + 2], by = foot[i];
      const hx = x + Math.cos(-a) * 1.37, hz = z + Math.sin(-a) * 1.37;
      M.compose(bp.set(hx - cx, by + 7.86, hz - cz), q0, S1); halos.setMatrixAt(k, M);
      grow(x, z, cx, cz, by); haloOf[i] = [halos, k];
    });
    halos.position.set(cx, 0, cz); halos.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); halos.instanceMatrix.needsUpdate = true; scene.add(halos);
    halos.visible = false; halos.renderOrder = 5; halos.userData.noProbe = true;
    lampHalos.push(halos);
  }
  await buildLampLight();   // the park lamps and the lamps of the landmarks are registered by now (buildLandmarks)
  return ok.length;
}
/* lamp k of the tile `lamps`, its foot at (x, by, z) in the tile's frame, its arm at angle a: knocked down
   (src/world/poles.js) it turns th off the upright towards (fx, fz) about its foot (moved s metres that way), its arm
   turning flat on the way (along the axis it falls about, the nearer way round); off the upright its light and its
   halo are out. light(): the index of its light, halo(): [the halos of its tile, its instance] */
function lampFall(lamps, k, x, by, z, a, light, halo) {
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), qf = new THREE.Quaternion(), qy = new THREE.Quaternion(), ax = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  let dark = false, grown = false;
  return { h: 8.2, set(th, fx, fz, s = 0) {
    let d = Math.atan2(fx, fz) - a; d = Math.atan2(Math.sin(d), Math.cos(d)); if (d > Math.PI / 2) d -= Math.PI; else if (d < -Math.PI / 2) d += Math.PI;
    const t = Math.min(1, th / 1.2), yaw = a + d * t * t * (3 - 2 * t);
    qf.setFromAxisAngle(ax.set(fz, 0, -fx).normalize(), th); qy.setFromAxisAngle(up, yaw); q.multiplyQuaternions(qf, qy);
    M.compose(p.set(x + fx * s, by + 0.11 * Math.sin(th), z + fz * s), q, S); lamps.setMatrixAt(k, M);
    lamps.instanceMatrix.addUpdateRange(k * 16, 16); lamps.instanceMatrix.needsUpdate = true;
    if (!grown && th > 0) { grown = true; const bs = lamps.boundingSphere, r = p.set(x, by, z).distanceTo(bs.center) + 26; if (r > bs.radius) bs.radius = r; }
    if (dark !== th > 0) {
      dark = th > 0; lampDark(light(), dark);
      const hl = halo(); if (hl) { const [m, i] = hl; if (dark) { m.getMatrixAt(i, M); hl.m = M.clone(); M.makeScale(0, 0, 0); } else M.copy(hl.m); m.setMatrixAt(i, M); m.instanceMatrix.needsUpdate = true; }
    }
  } };
}
// k: the strength of the lamps — 0 by day, 1 at night (less in the evening, while the sky is still light)
function lampsOn(k) {
  lampLight(k);
  if (!matLamp) return;
  matLamp.emissiveIntensity = k > 0 ? 6 : 0;   // the glass: as bright as the plain colour (1, 0.8, 0.55) × 6 it was
  for (const m of lampHalos) m.visible = k > 0;
}

export { buildLamps, lampsOn };
