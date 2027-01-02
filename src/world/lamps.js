import * as THREE from 'three';
import { wallBottomSet } from '../buildings/roofs.js';
import { LAMPS } from './streets.js';
import { CARROAD, ROAD, inBuilding, inWater } from './data.js';
import { TRAMGRID } from '../transit/transit.js';
import { pip } from '../core/util.js';
import { FORT_TOWN } from '../fortress/fort-circle.mjs';
import { addPole, poleSpot } from './poles.js';
import { glowTex } from '../render/textures.js';
import { bridgeY, terrainH } from './terrain.js';
import { railOffset } from './karklu-profile.mjs';
import { upNoLamp } from './underpass.js';
import { walkH } from './walkgrid.js';
import { addLight, buildLampLight, lampDark, lampLight } from './lamp-light.js';
import { U, scene } from '../render/renderer.js';
import { LITE } from '../render/device.js';
import { nearOnly } from '../render/near.js';
import { FORT_LAMP, lampFar, lampFort, lampNear, lampThin } from './lamp-models.js';
import { lampDepth, lampMaterial } from './lamp-material.js';
import { BAKED } from '../render/world-space.js';
import { drawBaked, onGround } from './bake.js';
import { ADD } from '../render/add-blend.js';
import { STREET_ON, onPuddle } from '../render/street-mirror.js';

/* ---------- street lamps ----------
   The 9 400 lamps of the city, of two kinds as in the street photographs (src/world/lamp-models.js): steel with a flat LED
   head on the main streets, the squares and the car parks, concrete with a rounded head on most of the side streets —
   alike along a street (kindOf). No wires hang between them or to the houses: the cables of the city are buried.
   They and the halos round their glass are instanced meshes, one per square kilometre: a
   single mesh for the whole city could not be culled and drew every lamp (and its shadow) in every frame. Both kinds are
   one geometry of some 130 triangles with one material, so a square kilometre of lamps is one draw call and its shader
   folds away the kind an instance is not. A tile farther than THIN_R draws them as lampThin, a dozen triangles each: a flight
   over the city had 1.1 million triangles of lamps in view, a pixel wide at most. The lamps within NEAR_R of the eye wear the full model of their kind
   over it (lampsNear, two draw calls): the door by the ground, the straps and the bolts, the cooling ribs, the bowl.
   The light itself is not drawn here: each lamp is a light of src/world/lamp-light.js, which every lit material takes
   (the flat additive discs that stood for it lit grass as brightly as asphalt and never touched a wall or a car). At
   night only the glass under the head glows; the housing stays grey metal.
   A touch screen and the built-in Intel graphics (LITE, src/render/device.js) draw the posts only near
   (src/render/near.js: 1.5 × the distance of the detail of the houses), by tiles of 300 m, thin from 120 m on; their halos
   at night stay to the haze.
   Inside the ramparts of the fortress stand the black lamps of its streets instead (lampFort): meshes of their own, one
   model at any distance.
   No lamp stands on a carriageway: one that its street put on the asphalt of another (the mouth of a side street, a
   service road) is slid along its own street to the first spot off it, or left out (src/world/poles.js poleSpot). A
   car bends a lamp or brings it down: it falls, its arm turned flat, its light and halo out, and stands up again
   minutes later (poles.js). */
const LTILE = LITE ? 300 : 1000, LAMP_NEAR = 1.5, NEAR_R = LITE ? 55 : 100, NEAR_N = LITE ? 48 : 128, THIN_R = LITE ? 120 : 350, ARM = 1.4;
const LEVELS = [];   // the tiles of lamps: { b: the box, m: [the far model, the thin one] }
let lampHalos = null, lampMarks = [], matLamp = null;
/* The kind of a lamp (0 steel, 1 concrete, 2 that of the fortress) by the street it stands on: steel by the main streets and wherever there is no
   carriageway of a side street near (squares, car parks, footways); of the side streets three in four have concrete posts,
   all of one street the same */
const FAR_LAMP = { u: 1.37, y: 7.84, h: 8.2 };   // where the light of a lamp is along its arm and over the ground, its height
function kindOf(x, z) {
  if (pip(x, z, FORT_TOWN)) return 2;
  let bd = 14, cls = -1; CARROAD.near(x, z, 14, (id, d) => { d -= CARROAD.s[id * 6 + 4]; if (d < bd) { bd = d; cls = CARROAD.s[id * 6 + 5]; } });
  if (cls !== 3) return 0;
  let nd = 1e9, name = -1; ROAD.near(x, z, 14, (id, d) => { if (d < nd && ROAD.s[id * 6 + 5] >= 0) { nd = d; name = ROAD.s[id * 6 + 5]; } });
  const h = Math.sin(name < 0 ? Math.floor(x / 250) * 12.9 + Math.floor(z / 250) * 78.2 : name * 12.9898 + 4.1) * 43758.5453;
  return h - Math.floor(h) < 0.74 ? 1 : 0;
}

/* The halo: a soft glow round the glass, facing the camera — the haze of the night air round a bright lamp. It shows
   on every quality level (the bloom of the post-processing is off on the lower ones). The glass faces down, so seen
   from above the halo dims; far away it keeps a few pixels on the screen and dims as it grows.
   In the picture of the wet street (src/render/street-mirror.js) it is the lamp as well. Seen from under the street the glass is a
   strip lower than a texel of that picture: as the eye moved it met one sample of them, or two, or none, and at the wheel
   the streaks and the spots of the lamps on the asphalt flared up and went out from frame to frame. So the glass is dark there, and its light
   comes from a soft spot in the middle of the halo, never less than SPOT texels in radius: as much light as the glass throws
   that way (GLASS_L · GLASS_A · the sine of the angle it is seen at), however it falls on the texels.
   That picture is carried on from frame to frame by its depths (src/render/street-carry.js), and a light that leaves no depth would go with the
   wall or the sky behind it. So after the halos their depth is drawn there, without colour (mark), as far as they are brighter than MARK. */
const MARK = 0.05, SPOT = 2.5, GLASS_L = 30, GLASS_A = 0.1, TEXEL = { value: 0 };   // GLASS_L: five times the glass of the scene — a lamp is some hundred times brighter than the street it lights, the glass there only as bright as the picture can bear; GLASS_A: m²; TEXEL: the angle of a texel, 0 in every other pass
function haloMaterial(mark = false) {
  return new THREE.ShaderMaterial({
    uniforms: { tGlow: { value: glowTex() }, uAir: U.air, uTexel: TEXEL },
    vertexShader: `#include <common>
      varying vec2 vUv; varying float vA; varying vec3 vSpot; uniform float uAir; uniform float uTexel;
      void main() {
        vec4 c = modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
        ${BAKED ? '' : 'c.y += terrainH( c.xz );'}
        vec3 e = cameraPosition - c.xyz; float d = length( e );
        float s = max( 1.0, d * 0.0025 );
        vA = ( 0.2 + 0.8 * smoothstep( -0.05, 0.35, - e.y / d ) ) * smoothstep( 1.5, 4.0, d ) / ( s * s ) * ( 1.0 - 0.7 * uAir * smoothstep( 125.0, 85.0, d ) );   // near the eye the lit air draws it (src/render/air.js)
        float size = 1.7 * s, r = max( 0.28, ${SPOT.toFixed(1)} * uTexel * d ), full = uTexel > 0.0 ? max( size, 2.0 * r ) : size;
        vSpot = vec3( position.xy * full / r, uTexel > 0.0 ? ${(GLASS_L * GLASS_A).toFixed(2)} * ( 0.1 + 0.9 * max( - e.y / d, 0.0 ) ) * 3.0 / ( PI * r * r ) : 0.0 );   // 3 / π r²: one over the sum of (1 − x²)² over the disc
        vec4 mv = viewMatrix * c; mv.xy += position.xy * full; mv.xyz *= 1.0 - min( 1.2 / d, 0.3 );   // towards the eye, off its own head, and in the same place of the picture
        vUv = 0.5 + position.xy * full / size; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D tGlow; varying vec2 vUv; varying float vA; varying vec3 vSpot;
      void main() {
        float g = texture2D( tGlow, vUv ).a, k = max( 0.0, 1.0 - dot( vSpot.xy, vSpot.xy ) );
        gl_FragColor = vec4( vec3( 1.0, 0.72, 0.42 ) * ( g * g * 0.5 * vA ) + vec3( 1.0, 0.8, 0.55 ) * ( k * k * vSpot.z ), 1.0 );${mark ? `
        if ( gl_FragColor.r < ${MARK.toFixed(2)} ) discard;` : ''}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, ...(mark ? { depthWrite: true, colorWrite: false } : { depthWrite: false, ...ADD }), fog: false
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
  const far = lampFar(), thin = lampThin(), old = lampFort(), depth = lampDepth(), kind = new Float32Array(n);   // kindOf, and the shade of its own in the fraction
  for (const i of ok) { const x = LAMPS[3 * i], z = LAMPS[3 * i + 1], h = Math.sin(x * 3.71 + z * 9.13) * 43758.5453; kind[i] = kindOf(x, z) + 0.9 * (h - Math.floor(h)); }
  const halo = new THREE.PlaneGeometry(1, 1);
  matLamp = lampMaterial();
  const matHalo = haloMaterial(), matMark = STREET_ON ? haloMaterial(true) : null;
  // the lamps by square tiles of `size` metres (their indices)
  const tilesOf = size => { const m = new Map(); for (const i of ok) { const k = Math.floor(LAMPS[3 * i] / size) * 1000 + Math.floor(LAMPS[3 * i + 1] / size); let t = m.get(k); if (!t) m.set(k, t = []); t.push(i); } return m; };
  const centre = list => { let cx = 0, cz = 0; for (const i of list) { cx += LAMPS[3 * i]; cz += LAMPS[3 * i + 1]; } return [cx / list.length, cz / list.length]; };
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), q0 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), S1 = new THREE.Vector3(1, 1, 1), bx = new THREE.Box3(), bp = new THREE.Vector3();
  const foot = new Float32Array(LAMPS.length / 3);   // per lamp: the height of its foot (a bridge deck, a walkway)
  const haloOf = new Array(LAMPS.length / 3);   // per lamp: [the halos of its tile, its instance]
  // the culling box of a tile round (cx, cz): the poles reach 8.2 m up; the shaders lift all by the terrain
  const grow = (x, z, cx, cz, by) => { const y = by + terrainH(x, z); bx.expandByPoint(bp.set(x - cx - 3, y - 1, z - cz - 3)); bx.expandByPoint(bp.set(x - cx + 3, y + 10, z - cz + 3)); };
  // the posts with their heads, and the lights under the glass, by tiles of LTILE
  for (const all of tilesOf(LTILE).values()) for (const fort of [false, true]) {
    const list = all.filter(i => kind[i] >= 2 === fort); if (!list.length) continue;
    const [cx, cz] = centre(list), lg = new THREE.BufferGeometry(), own = new Float32Array(list.length), g = fort ? old : far, at = fort ? FORT_LAMP : FAR_LAMP;
    for (const a in g.attributes) lg.setAttribute(a, g.attributes[a]); lg.setIndex(g.index); lg.setAttribute('iKind', new THREE.InstancedBufferAttribute(own, 1));   // the same buffers in every tile, the kinds its own
    const lamps = new THREE.InstancedMesh(lg, matLamp, list.length); lamps.customDepthMaterial = depth;
    bx.makeEmpty();
    list.forEach((i, k) => {
      const x = LAMPS[3 * i], z = LAMPS[3 * i + 1], a = LAMPS[3 * i + 2]; q.setFromAxisAngle(up, a);
      const ld = [Math.sin(a), Math.cos(a)], by = foot[i] = bridgeY(x, z, ld[0], ld[1]) + walkH(x, z);   // ld: along the road (the arm is across it)
      M.compose(bp.set(x - cx, by, z - cz), q, S1); onGround(M.elements, 0, x, z, ARM); lamps.setMatrixAt(k, M); own[k] = kind[i]; if (!fort) put3(i, x, z, lamps, k, kind[i]);
      const hx = x + Math.cos(-a) * at.u, hz = z + Math.sin(-a) * at.u;
      const j = addLight(hx, by + at.y, hz, 0, -a, at.y + walkH(x, z));   // the light under the glass, its arm towards the road
      grow(x, z, cx, cz, by);
      const id = addPole(x, z, 0.15, lampFall(['steel', 'concrete', 'iron'][Math.floor(kind[i])], lamps, k, x - cx, by, z - cz, a, at.h, () => j, () => haloOf[i], i));
      if (by > 0) wallBottomSet(id, terrainH(x, z) + by);
    });
    lamps.position.set(cx, 0, cz); lamps.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); lamps.instanceMatrix.needsUpdate = true; lamps.castShadow = lamps.receiveShadow = true; if (BAKED) drawBaked(lamps); scene.add(lamps);
    const at3 = bx.clone().translate(bp.set(cx, 0, cz)); let light = null;
    if (!fort) {   // the same lamps, their matrices and kinds shared: one that a car fells falls in both
      const tg = new THREE.BufferGeometry(); for (const a in thin.attributes) tg.setAttribute(a, thin.attributes[a]); tg.setIndex(thin.index); tg.setAttribute('iKind', lg.attributes.iKind);
      const m = new THREE.InstancedMesh(tg, matLamp, 0); m.instanceMatrix = lamps.instanceMatrix; m.count = list.length; m.customDepthMaterial = depth; m.boundingSphere = lamps.boundingSphere;
      m.position.copy(lamps.position); m.castShadow = m.receiveShadow = true; m.visible = false; if (BAKED) drawBaked(m); scene.add(m); light = m; if (!LITE) LEVELS.push({ b: at3, m: [lamps, m] });
    }
    nearOnly(lamps, LAMP_NEAR, at3, light, THIN_R);
  }
  // the halos round the glass, lit at night, by tiles of two kilometres: as far as the haze on a touch screen too (two
  // triangles each and seen from everywhere, by tiles of one kilometre they were ~25 draw calls of every night frame)
  lampHalos = [];
  for (const list of tilesOf(2000).values()) {
    const [cx, cz] = centre(list), halos = new THREE.InstancedMesh(halo, matHalo, list.length);
    bx.makeEmpty();
    list.forEach((i, k) => {
      const x = LAMPS[3 * i], z = LAMPS[3 * i + 1], a = LAMPS[3 * i + 2], by = foot[i];
      const at = kind[i] >= 2 ? FORT_LAMP : FAR_LAMP, hx = x + Math.cos(-a) * at.u, hz = z + Math.sin(-a) * at.u;
      M.compose(bp.set(hx - cx, by + at.y + 0.02, hz - cz), q0, S1); onGround(M.elements, 0, hx, hz); halos.setMatrixAt(k, M);
      grow(x, z, cx, cz, by); haloOf[i] = [halos, k];
    });
    halos.position.set(cx, 0, cz); halos.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); halos.instanceMatrix.needsUpdate = true; scene.add(halos);
    halos.visible = false; halos.renderOrder = 5; halos.userData.noProbe = true;
    lampHalos.push(halos); if (!matMark) continue;
    const marks = new THREE.InstancedMesh(halo, matMark, 0); marks.instanceMatrix = halos.instanceMatrix; marks.count = list.length; marks.boundingSphere = halos.boundingSphere; marks.position.copy(halos.position);
    marks.visible = false; marks.renderOrder = 6; marks.userData.noProbe = true; scene.add(marks); lampMarks.push(marks);   // seen in the picture of the street alone
  }
  nearMeshes();
  await buildLampLight();   // the park lamps and the lamps of the landmarks are registered by now (buildLandmarks)
  return ok.length;
}
/* lamp k of the tile `lamps`, h high, its foot at (x, by, z) in the tile's frame, its arm at angle a: struck by a car
   (src/world/poles.js) it turns th off the upright towards (fx, fz) about its foot (moved by ox, oy, oz), its arm
   turning flat on the way (along the axis it falls about, the nearer way round; kept to that side as the fall turns);
   dark: its light and its halo are out. light(): the index of its light, halo(): [the halos of its tile, its instance]; id: the lamp */
function lampFall(kind, lamps, k, x, by, z, a, h, light, halo, id) {
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), qf = new THREE.Quaternion(), qy = new THREE.Quaternion(), ax = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  let dark = false, grown = false, turn = 0;
  return { h, kind, set(pose, out) {
    const { th, fx, fz, ox, oy, oz } = pose; if (th < 0.05) turn = 0;
    const e = Math.atan2(fx, fz) - a, d = turn = e + Math.PI * Math.round((turn - e) / Math.PI);
    const t = Math.min(1, th / 1.2), yaw = a + d * t * t * (3 - 2 * t);
    qf.setFromAxisAngle(ax.set(fz, 0, -fx).normalize(), th); qy.setFromAxisAngle(up, yaw); q.multiplyQuaternions(qf, qy);
    M.compose(p.set(x + ox, by + oy, z + oz), q, S); onGround(M.elements, 0, x + lamps.position.x, z + lamps.position.z, ARM); lamps.setMatrixAt(k, M);
    lamps.instanceMatrix.addUpdateRange(k * 16, 16); lamps.instanceMatrix.needsUpdate = true; nearMoved(id);
    if (!grown && th > 0) { grown = true; const bs = lamps.boundingSphere, r = p.set(x, by, z).distanceTo(bs.center) + 40; if (r > bs.radius) bs.radius = r; }
    if (dark !== out) {
      dark = out; lampDark(light(), dark);
      const hl = halo(); if (hl) { const [m, i] = hl; if (dark) { m.getMatrixAt(i, M); hl.m = M.clone(); M.makeScale(0, 0, 0); } else M.copy(hl.m); m.setMatrixAt(i, M); m.instanceMatrix.needsUpdate = true; }
    }
  } };
}
/* ---------- the lamps round the eye ----------
   Their full models, two instanced meshes at the origin of the city: filled again from the matrices of the tiles when the
   eye has moved a few metres (lampsNear, from updateLod in src/render/post.js). They throw no shadow of their own: the far
   model inside each does. */
const NG = 64, NCELLS = new Map(), NEAR = { m: [], x: NaN, z: NaN, at: new Map() }, NM = new THREE.Matrix4(), NP = new THREE.Vector3();
function put3(i, x, z, lamps, k, kind) { const c = Math.floor(x / NG) * 4096 + Math.floor(z / NG); let l = NCELLS.get(c); if (!l) NCELLS.set(c, l = []); l.push({ i, x, z, lamps, k, kind, d: 0 }); }
function nearMeshes() {
  for (const k of [0, 1]) {
    const g = lampNear(k), m = new THREE.InstancedMesh(g, matLamp, NEAR_N);
    g.setAttribute('iKind', new THREE.InstancedBufferAttribute(new Float32Array(NEAR_N), 1).setUsage(THREE.DynamicDrawUsage));
    m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.boundingSphere = new THREE.Sphere(); m.receiveShadow = true; m.userData.noProbe = true; if (BAKED) drawBaked(m); scene.add(m); NEAR.m.push(m);
  }
}
// the matrix of a lamp over the city, from its tile
function nearMatrix(e) { e.lamps.getMatrixAt(e.k, NM); NM.elements[12] += e.lamps.position.x; NM.elements[14] += e.lamps.position.z; return NM; }
function lampsNear(x, z, y = 0) {
  if (LEVELS.length) { NP.set(x, terrainH(x, z) + y, z); for (const { b, m } of LEVELS) { const thin = b.distanceToPoint(NP) > THIN_R; m[0].visible = !thin; m[1].visible = thin; } }
  if (!NEAR.m.length || Math.hypot(x - NEAR.x, z - NEAR.z) < 5) return;
  NEAR.x = x; NEAR.z = z; NEAR.at.clear();
  const pick = [[], []], i0 = Math.floor((x - NEAR_R) / NG), i1 = Math.floor((x + NEAR_R) / NG), j0 = Math.floor((z - NEAR_R) / NG), j1 = Math.floor((z + NEAR_R) / NG);
  if (y < NEAR_R) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const e of NCELLS.get(i * 4096 + j) || []) { e.d = Math.hypot(e.x - x, e.z - z); if (e.d < NEAR_R) pick[Math.floor(e.kind)].push(e); }
  for (const k of [0, 1]) {
    const m = NEAR.m[k], P = pick[k], K = m.geometry.attributes.iKind; if (P.length > NEAR_N) P.sort((a, b) => a.d - b.d).length = NEAR_N;
    P.forEach((e, j) => { m.setMatrixAt(j, nearMatrix(e)); K.array[j] = e.kind; NEAR.at.set(e.i, [m, j, e]); });
    m.count = P.length; m.boundingSphere.center.set(x, terrainH(x, z) + 4, z); m.boundingSphere.radius = NEAR_R + 40;
    if (P.length) { for (const [a, w] of [[m.instanceMatrix, 16], [K, 1]]) { a.clearUpdateRanges(); a.addUpdateRange(0, P.length * w); a.needsUpdate = true; } }
  }
}
// lamp i moved in its tile (knocked down, standing up): its full model goes with it
function nearMoved(i) { const s = NEAR.at.get(i); if (!s) return; const [m, j, e] = s; m.setMatrixAt(j, nearMatrix(e)); m.instanceMatrix.addUpdateRange(j * 16, 16); m.instanceMatrix.needsUpdate = true; }
// k: the strength of the lamps — 0 by day, 1 at night (less in the evening, while the sky is still light)
function lampsOn(k) {
  lampLight(k);
  if (!matLamp) return;
  matLamp.emissiveIntensity = k > 0 ? 6 : 0;   // the glass: as bright as the plain colour (1, 0.8, 0.55) × 6 it was
  for (const m of lampHalos) m.visible = k > 0;
}
// the wet street draws its picture: the glass gives its light to the halo (haloMaterial)
let lampWas = 0;
onPuddle((on, texel) => { if (!matLamp) return; for (let i = 0; i < lampMarks.length; i++) lampMarks[i].visible = on && lampHalos[i].visible; if (on) { lampWas = matLamp.emissiveIntensity; matLamp.emissiveIntensity = 0; TEXEL.value = texel; } else { matLamp.emissiveIntensity = lampWas; TEXEL.value = 0; } });

export { buildLamps, lampsNear, lampsOn };
