import * as THREE from 'three';
import { turn } from '../core/turns.mjs';
import { BGRID, BLD } from '../world/data.js';
import { ROOM_LIGHT_GLSL, SAMPLE_GLSL, std } from './materials.js';
import { U, camera, renderer, scene } from './renderer.js';
import { MU, mirrorShow, onMirror, onStreet } from './mirror.js';

/* ---------- the houses in the glass ----------
   The mirror of the glass (src/render/mirror.js) draws what moves — you, the players, the trams — every frame. The
   houses themselves are merged into tiles of 800 m, millions of triangles: a second pass of them would double the
   frame (+12–20 ms measured when they took ~1000 draw calls; batched now, src/render/batch.js, the triangles stay). In the glass they are a simple model instead: the walls of every house within R of the eye, extruded from its
   footprint (src/world/data.js BLD) from under its ground to its height, in the colour of its walls, with a grid of
   dark windows by its storeys that light up at night as the windows of the city do, and a disc of ground under them.
   Its heights are over the ground, as the city's are: the shaders lift every vertex by the terrain under it.
   One draw call, rebuilt when the eye has moved MOVE metres.
   Seen dimly in a pane, it puts the street where it is — the houses across it, their parallax as you walk — and hides
   what moves behind a house; past R, and over the roofs, the city cubes show as before.
   The same model makes the street cube: shot at the eye, it gives every pane in view the houses across from it, not
   the one wall the mirror takes (see GLASS_GLSL in mirror.js). */
const R = 120, MOVE = 25, MAXW = 9000, DEF = [217, 210, 196];
// the ground: a disc of the grey of a street, GR metres round, in DISC sectors and two rings (the inner one at GR1:
// the terrain lifts each vertex, the ring keeps the near ground on it)
const DISC = 40, GR1 = 30, GR = R + 50, GROUND = [112, 113, 106];
const NV = MAXW * 4 + DISC * 2 + 1;
const pos = new Float32Array(NV * 3), nrm = new Float32Array(NV * 3), col = new Float32Array(NV * 3), wal = new Float32Array(NV * 3), idx = new Uint32Array(MAXW * 6 + DISC * 9);
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aWall', new THREE.BufferAttribute(wal, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
geo.setDrawRange(0, 0);
// aWall: metres along the wall, metres up it, the storey height of the house (the window grid); the ground: (0, −1, 3),
// no windows. uDist: the centre of the street cube and 1 while it is shot — the alpha is then the distance from it
const uDist = { value: new THREE.Vector4(0, 0, 0, 0) };
const DITHER = '#include <dithering_fragment>';
if (!THREE.ShaderChunk.meshphysical_frag.includes(DITHER)) throw new Error('mirror-city: the end of the standard fragment shader changed (three.js update?)');
const mat = std({ vertexColors: true, roughness: 0.9, metalness: 0 }, 'mirror-city', s => {
  s.uniforms.uNight = U.night; s.uniforms.uLit = U.lit; s.uniforms.uDist = uDist;
  s.vertexShader = 'attribute vec3 aWall; varying vec3 vWall; varying vec3 vSw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall;')
    .replace('#include <project_vertex>', `#include <project_vertex>
#if defined( TERR_WORLD ) && !defined( USE_INSTANCING )
vSw = terrWorld.xyz;
#else
vec4 sw = modelMatrix * vec4(transformed, 1.0); sw.y += terrainH(sw.xz); vSw = sw.xyz;
#endif
`);   // where it stands, lifted as project_vertex lifts it: its terrWorld (src/world/terrain.js)
  s.fragmentShader = 'uniform float uNight; uniform float uLit; uniform vec4 uDist; varying vec3 vWall; varying vec3 vSw;\n' + SAMPLE_GLSL + ROOM_LIGHT_GLSL + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    vec2 wc = vec2(vWall.x / 3.2, vWall.y / vWall.z), wf = fract(wc), wi = floor(wc);
    float win = step(0.24, wf.x) * step(wf.x, 0.76) * step(0.3, wf.y) * step(wf.y, 0.82) * step(0.5, vWall.y);
    vec2 room = wi + vec2(floor(vWall.z * 100.0 + 0.5) * 0.37, 0.0);
    float wl = smoothstep(1.0 - uLit, 1.025 - uLit, h12(room));   // the lit windows of the evening (the storey height in whole cm: an interpolated constant drifts by an ulp, and the hash would speckle)
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.04, 0.05), win);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.12, win);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += win * wl * uNight * roomLight(h12(room + 7.0), h12(room + 17.0)) * 0.66;')
    .replace(DITHER, DITHER + '\nif (uDist.w > 0.5) gl_FragColor.a = max(distance(vSw, uDist.xyz), 2.0);');   // the street cube: how far, not how opaque (from 2: 1 and less is the sky, see SKY)
});
const mesh = new THREE.Mesh(geo, mat);
mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.userData.noProbe = true;
/* Never in the frame itself: its walls and its grey disc of ground would cover the city's textured streets round the
   eye. Shown only inside its own passes — the mirror (onMirror below) and the faces of the street cube (shootFace) —
   and hidden again after each. In the scene all the same, hidden: the warm-up of the shaders (src/render/post.js
   warmUp) finds it by scene.traverse, and renderer.compile prepares the materials of hidden meshes too. */
mesh.visible = false;
scene.add(mesh); mirrorShow(mesh);
const STAT = { walls: 0, at: null, ms: 0, cube: null };   // for window.__city.mirrorCity (ms: the last build)
let cx = 1e9, cz = 1e9;
function build(x, z) {
  const t0 = performance.now();
  cx = x; cz = z; let n = 0, v = 0, ix = 0;
  // the ground first, facing up: the centre, the inner ring (1…DISC), the outer one (DISC+1…2·DISC)
  const gc = GROUND.map(c => c / 255);
  for (let k = 0; k <= 2 * DISC; k++) {
    const a = (k - 1) % DISC / DISC * Math.PI * 2, r = k === 0 ? 0 : k <= DISC ? GR1 : GR, o = k * 3;
    pos.set([x + Math.cos(a) * r, 0, z + Math.sin(a) * r], o); nrm.set([0, 1, 0], o); col.set(gc, o); wal.set([0, -1, 3], o);
  }
  for (let k = 0; k < DISC; k++) {
    const i1 = 1 + k, j1 = 1 + (k + 1) % DISC, i2 = i1 + DISC, j2 = j1 + DISC;
    idx.set([0, j1, i1, i1, j2, i2, i1, j1, j2], ix); ix += 9;
  }
  v = 2 * DISC + 1;
  const seen = new Set(), c0 = Math.floor((x - R) / 60), c1 = Math.floor((x + R) / 60), r0 = Math.floor((z - R) / 60), r1 = Math.floor((z + R) / 60);
  for (let i = c0; i <= c1; i++) for (let j = r0; j <= r1; j++) {
    const l = BGRID.get((i + 2000) * 4096 + j + 2000); if (!l) continue;
    for (const b of l) {
      if (seen.has(b)) continue; seen.add(b);
      const B = BLD[b], bb = B.bb; if (!Number.isFinite(B.top) || B.base > 0 || bb[2] < x - R || bb[0] > x + R || bb[3] < z - R || bb[1] > z + R) continue;   // landmark outlines without a height and open canopies have no wall to reflect
      const r = B.ring, m = r.length >> 1, t = B.tint || DEF, top = B.top, fh = Math.max(2.6, Math.min(4.5, B.fh || 3.2));
      const y0 = -4;   // from under its ground: the disc between its vertices may lie a little lower
      for (let k = 0; k < m && n < MAXW; k++) {
        const k2 = (k + 1) % m, x1 = r[2 * k], z1 = r[2 * k + 1], x2 = r[2 * k2], z2 = r[2 * k2 + 1], dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz);
        if (L < 0.3) continue;
        const nx = dz / L, nz = -dx / L, o = v * 3;
        // a (x1, y0), c (x2, y0), d (x2, top), e (x1, top): the winding of wallQuad (src/buildings/walls.js)
        pos.set([x1, y0, z1, x2, y0, z2, x2, top, z2, x1, top, z1], o);
        for (let q = 0; q < 4; q++) { nrm[o + q * 3] = nx; nrm[o + q * 3 + 1] = 0; nrm[o + q * 3 + 2] = nz; col[o + q * 3] = t[0] / 255; col[o + q * 3 + 1] = t[1] / 255; col[o + q * 3 + 2] = t[2] / 255; }
        wal.set([0, y0, fh, L, y0, fh, L, top, fh, 0, top, fh], o);
        idx.set([v + 1, v, v + 3, v + 1, v + 3, v + 2], ix); ix += 6;
        v += 4; n++;
      }
    }
  }
  for (const a of [geo.attributes.position, geo.attributes.normal, geo.attributes.color, geo.attributes.aWall]) { a.clearUpdateRanges(); a.addUpdateRange(0, v * 3); a.needsUpdate = true; }
  geo.index.clearUpdateRanges(); geo.index.addUpdateRange(0, ix); geo.index.needsUpdate = true;
  geo.setDrawRange(0, ix);
  STAT.walls = n; STAT.at = [Math.round(x), Math.round(z)]; STAT.ms = +(performance.now() - t0).toFixed(2);
}
onMirror(on => {
  if (!on) { mesh.visible = false; return; }
  const p = camera.position; if (Math.hypot(p.x - cx, p.z - cz) > MOVE) build(p.x, p.z);
  mesh.visible = true;
});

/* ---------- the street cube ----------
   The mirror takes one plane; the other walls in view — the far side of the street, the facades along it seen
   aslant, where glass mirrors the most — had the city cubes, shot once from three far points, or only the sky:
   every pane of a facade showed the same picture, and none showed the houses across. The model above is shot into a
   cube at the eye instead, the colour as the scene lights it and in alpha the distance from the eye (the sky: SKY); the
   glass marches its own reflected ray through it (streetHit in mirror.js), so each pane sees the houses across from
   it with its own parallax. Shot anew when the eye has moved STEP metres or EVERY seconds have passed (the light
   moves with the running day): one face a frame into a second cube, which the glass takes when all six are there — the
   six at once stood out as a frame of 1.5–4 ms on the CPU every two seconds. The shadow maps are kept as they are.
   Off with the mirror (q: its settings, on «высокая» and «средняя»), and high over the city. */
/* SKY: the alpha of the sky in the cube. Far beyond any wall, so that at the edge of a roof against the sky the
   filtered distance stays far too, and the ray passes over the roof: with 0 there the edge would read as a wall half
   as far, a dark outline round every house in the glass. A GPU that clamped the clear to 1 still works: the glass
   takes an alpha under 1.5 for the sky (streetGap in mirror.js), the walls write 2 at least. */
const SIZE = 192, STEP = 2.5, EVERY = 2, SKY = 6e4;
const C = new THREE.Vector3(), CC = new THREE.Color(), AT = new THREE.Vector3();   // AT: where the cube being shot stands
// for window.__city.mirrorCity.cube: where the glass's cube stands, shots, the dearest frame of the last one (ms)
const SC = { at: new THREE.Vector3(1e9, 0, 0), t: 0, on: 0, shots: 0, ms: 0, face: -1, off: false };
let rts = null, cam = null, front = 1, ms = 0;
const list = [], noop = () => {};
function begin(p, now) {
  if (!rts) {
    const mk = () => new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    rts = [mk(), mk()]; cam = new THREE.CubeCamera(0.3, GR + 40, rts[0]);
  }
  if (cam.coordinateSystem !== renderer.coordinateSystem) { cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem(); }
  if (Math.hypot(p.x - cx, p.z - cz) > MOVE || !STAT.at) build(p.x, p.z);
  AT.copy(p); cam.position.copy(p); cam.updateMatrixWorld();
  SC.face = 0; SC.t = now; ms = 0;
}
// face f of the cube being shot: only the lights and the model in the scene for it
function shootFace(f) {
  const t0 = performance.now(), rt = rts[front ^ 1];
  const nu = renderer.shadowMap.needsUpdate, cc = renderer.getClearColor(CC), ca = renderer.getClearAlpha(), all = scene.children, obr = scene.onBeforeRender;
  const tgt = renderer.getRenderTarget(), tf = renderer.getActiveCubeFace(), tm = renderer.getActiveMipmapLevel();
  list.length = 0; for (const o of all) if (o.isLight) list.push(o);
  list.push(mesh);
  renderer.shadowMap.needsUpdate = false;
  try {
    scene.children = list; scene.onBeforeRender = noop;   // batch.js shows and hides the city's batched parts before a render: none in this one
    mesh.visible = true; uDist.value.set(AT.x, AT.y, AT.z, 1);
    renderer.setClearColor(0x000000, SKY);
    renderer.setRenderTarget(rt, f); renderer.render(scene, cam.children[f]);
  } finally {
    renderer.setRenderTarget(tgt, tf, tm);
    scene.children = all; scene.onBeforeRender = obr; mesh.visible = false; uDist.value.w = 0;   // hidden, not as it was: the frame never sees it (the mirror shows it for its own pass)
    renderer.setClearColor(cc, ca); renderer.shadowMap.needsUpdate = nu;
  }
  ms = Math.max(ms, performance.now() - t0);
}
onStreet((q, live, terrainH, dt) => {
  const S = MU.uStreetC.value;
  if (!q || !live || SC.off) { S.w = 0; SC.on = 0; SC.face = -1; return; }   // off: for the tools, to compare
  camera.updateMatrixWorld(); C.setFromMatrixPosition(camera.matrixWorld);
  const low = C.y - terrainH(C.x, C.z) < 60, now = performance.now();   // high over the city no wall is near enough
  if (low && SC.face < 0 && (C.distanceTo(SC.at) > STEP || now - SC.t > EVERY * 1000)) begin(C, now);
  if (SC.face >= 0 && turn('cube')) {
    shootFace(SC.face);
    if (++SC.face === 6) {   // all six: the glass takes it, the old one is shot next
      front ^= 1; MU.uStreetCube.value = rts[front].texture; SC.at.copy(AT);
      SC.face = -1; SC.shots++; SC.ms = +ms.toFixed(2);
    }
  }
  SC.on = low && SC.shots ? Math.min(1, SC.on + dt / 0.4) : Math.max(0, SC.on - dt / 0.4);
  S.set(SC.at.x, SC.at.y, SC.at.z, SC.on);
});
STAT.cube = SC;
Object.defineProperty(SC, 'rt', { get: () => SC.shots ? rts[front] : null });   // the cube the glass takes, for the tools (not enumerable: the stats stay plain JSON)

export { STAT as MIRROR_CITY };
