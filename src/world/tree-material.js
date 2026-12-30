import * as THREE from 'three';
import { std } from '../render/materials.js';
import { loadInto, mkCanvas } from '../render/textures.js';
import { POST, U, renderer, terrUniforms } from '../render/renderer.js';
import { LITE } from '../render/device.js';
import { BAKED } from '../render/world-space.js';
import { THICK } from './tree-models.js';

/* ---------- the materials of the trees ----------
   The models (src/world/tree-models.js) near the eye, matTree with its matTreeDepth for the shadow maps; their pictures
   from afar (bakeImpostors, farMaterial).
   A tree goes from one level of detail to the next, and from the last to its picture, over a band of distance in which
   both are drawn, each by a share of its pixels (a dither, dithGlsl): nothing pops as one walks. TREE_U, for all of them:
   eye — where it stands, x and z, and half its height above the ground (half: from above a tree is a crown, the rest of it
   hides under it); lod — how far the near, the full and the light models go (src/world/trees.js treesNear); soft — the
   least alpha of a leaf's edge that is drawn: with multisampling on, alpha is coverage and edges are smooth, without it a
   pixel is leaf or not. */
const TREE_U = { eye: { value: new THREE.Vector3() }, lod: { value: new THREE.Vector3(1, 2, 3) }, soft: { value: 0.5 } };
/* From this share of its reach on each level gives way. The last one to a picture, whose outline is not quite its own: by a
   share of the pixels each, one saw through the tree. There the picture comes in behind the model over the first half of the
   band (to MID), and the model goes over the second. */
const IN = [0.75, 0.86, 0.88], MID = (IN[2] + 1) / 2;
/* The crowns are drawn twice, the shape and then the colour (src/render/order.js). The leaves of an oak lie five and ten deep:
   on an RTX 3050 the spruces of the square at 1920 × 912 took 4.0 ms of a frame of 15, and 1.4 this way (2026-12-27). A phone
   and the built-in graphics (LITE) count the corners dearer than the points: once there. Nor the pictures of the far trees: a quad each, they gained nothing. */
const TWICE = POST && !LITE, SHAPE_PARS = TWICE ? 'uniform float uShape;\n' : '', SHAPE_STOP = TWICE ? '\n        if (uShape > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, diffuseColor.a); return; }' : '';
const SKYWARD = 1.2;   // how far the light of the sky and the ground takes a leaf to be turned up
// (GLSL) the leaves let the light through: under a crown it is the sky that lights them, not only the ground
const SKYLIT = `geometryNormal = normalize(geometryNormal + ${SKYWARD.toFixed(2)} * (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          #if NUM_HEMI_LIGHTS > 0
            irradiance = getHemisphereLightIrradiance(hemisphereLights[0], geometryNormal);
          #endif`;
// (GLSL) a card of leaves is a little round, the hanging spray of a birch less so: NORMAL of the corner that lies OFFSET from its middle, SIZE the same before it was turned
const PUFF = 'NORMAL = normalize(NORMAL + vec3(OFFSET, 0.0) * ((mod(aCard.w, 4.0) == 2.0 ? 0.2 : 0.55) / max(length(SIZE), 1e-3)));';
/* A card of leaves asks the sun's map once, for its middle: the leaves of a clump turn to the eye, and by its own points the
   shade would run over them as the eye goes. One texel of the map there is a leaf or the gap beside it, and which of the two
   changes with every redraw: so the look-up is spread over as many metres round the middle (sunSoft, src/render/renderer.js) */
const LEAF_SOFT = 0.45;
const DITH = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';
/* c.z is the atlas cell + 1, the same at every corner of a card, yet interpolated it comes out a hair above or below
   the whole number (3.0 as 2.9999998), and mod/floor of 2 − ε pointed the pine needles at a cell off the atlas: a pine
   card, or half of one, vanished and came back with the slightest move of the wind or the camera, and the pine crowns
   flickered (in the shadow map too). Rounded, the cell is exact. */
const LEAF_GLSL = `vec4 leafTex(vec3 c) { float cell = max(floor(c.z - 0.5), 0.0); return texture2D(uLeaf, (vec2(mod(cell, 4.0), floor(cell * 0.25)) + clamp(vec2(c.x, 1.0 - c.y), 0.02, 0.98)) * vec2(0.25, 0.5)); }\n`;
/* Every tree its own shape: a point of a model wanders up to w metres (aBend.x) along slow waves whose phases come from c,
   the way the tree is turned — limbs and leaves alike, so they stay together. One clump in nine (its number: aBend.y) is
   missing, its leaves and twigs folded into a point. The 1.94 spreads them: one or two of a crown's 11 to 16, far from each
   other (with 7.31 half of the birches lost none and a quarter four or five in a row, a crown bitten through). */
const BEND_GLSL = `
vec3 treeBend(vec3 p, float w, vec2 c) {
  vec4 f = vec4(5.1 * c.x + 2.3 * c.y, 4.7 * c.y - 3.1 * c.x, 6.7 * c.x * c.y + 1.9, 3.3 * c.x - 5.9 * c.y);
  return p + w * vec3(0.66 * sin(0.62 * p.y + 0.45 * p.z + f.x) + 0.34 * sin(1.35 * p.z - 0.8 * p.y + f.y),
    0.5 * sin(0.95 * p.x + 0.7 * p.z + f.z), 0.66 * sin(0.57 * p.y - 0.5 * p.x + f.w) + 0.34 * sin(1.4 * p.x + 0.85 * p.y + f.z));
}
float treeGone(float n, vec2 c) { return n > 0.001 && fract(n * 1.94 + dot(c, vec2(1.9, 2.7)) + 5.0) < 0.11 ? 1.0 : 0.0; }
`;
/* The turn of a tree and its scales across (tSc) and up (tSy) from its matrix, its bend: at <begin_vertex>, so that its
   shadow coordinates go with it. A model is stretched to the measured height and width of a tree; its wood is as thick as
   the mean of the two makes it (the crowns the lidar found wide have no wider trunks; TRUNK_R of src/game/solids.js goes by
   the same rule), and its sprays are as large as the crown as a whole is, or a wide one would be bare. */
const TREE_BEGIN = `#include <begin_vertex>
  #ifdef USE_INSTANCING
    vec2 tTurn = normalize(instanceMatrix[0].xz); float tSc = length(instanceMatrix[0].xyz), tSy = length(instanceMatrix[1].xyz);
  #else
    vec2 tTurn = vec2(1.0, 0.0); float tSc = 1.0, tSy = 1.0;
  #endif
  float tGone = treeGone(aBend.y, tTurn), tLeaf = clamp(pow(tSc * tSc * tSy, 0.3333), 0.8 * tSy, 1.6 * tSy);
  transformed = (tGone > 0.5 ? vec3(0.0, 1.0, 0.0) : treeBend(transformed, aBend.x, tTurn)) - normal * (aBend.w * ${THICK.toFixed(2)} * (1.0 - sqrt(tSy / tSc)));`;
/* replaces <project_vertex>: wind sway (slow: a period of 7-14 s for the trunk, 7 s for the leaf cards), then the card corner is pushed out in view space.
   STILL: no wind, for the shadow maps. The sun's are kept between frames and drawn anew a few times a second (src/render/sun-cascades.js),
   and a leaf asks them for the place it has without the wind (worldPosition). A crown drawn there as the wind held it that moment stood up
   to 15 cm off, three times the bias: a clump lay in its own shade or did not, and with every redraw clumps all over a crown lit up and went out. */
const TREE_VERT = `
  vec4 mvPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition;
  #endif
  vec4 tWorld = modelMatrix * mvPosition; ${BAKED ? '' : 'mvPosition.y += terrainH(tWorld.xz);'}
  #ifndef STILL
  mvPosition.xz += vec2(0.8, 0.45) * ((sin(uTime * 0.45 + tWorld.x * 0.05 + tWorld.z * 0.07) + 0.5 * sin(uTime * 0.9 + tWorld.x * 0.13)) * max(transformed.y - 1.2, 0.0) * 0.006 * tSy);
  #endif
  mvPosition = modelViewMatrix * mvPosition;
  vCard = vec3(0.5, 0.5, 0.0); vBark = aCard.w > 0.5 ? vec3(0.0) : aCard.xyz;
  if (aCard.w > 0.5) {
    float tA = aCard.z;
    #ifndef STILL
    tA += sin(uTime * 0.9 + aCard.z * 40.0 + tWorld.x * 0.3 + tWorld.z * 0.3) * 0.04;
    #endif
    vec2 tC = aCard.xy * tLeaf * (1.0 - tGone);
    vec2 tO = vec2(tC.x * cos(tA) - tC.y * sin(tA), tC.x * sin(tA) + tC.y * cos(tA));
    mvPosition.xy += tO;
    vCard = vec3(sign(aCard.xy) * 0.5 + 0.5, aCard.w);
    /*NORMAL*/
  }
  gl_Position = projectionMatrix * mvPosition;`;
/* how much of the model is drawn at its distance, by its level (aBend.z): all of it (1), a share of its pixels, or, under 0,
   what the level before it leaves of them; nothing (0, −1): the whole model behind the eye */
const TREE_DIST = `
  vec3 tFoot = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float tD = length(vec3(tFoot.xz - uTreeEye.xy, uTreeEye.z)), tLod = aBend.z * 3.0, tIn = smoothstep(${IN[1].toFixed(2)}, 1.0, tD / uTreeLod.y);`;
const TREE_FADE = `${TREE_DIST}
  vFade = tLod < 0.5 ? 1.0 - smoothstep(${IN[0].toFixed(2)}, 1.0, tD / uTreeLod.x) : tLod < 1.5 ? 1.0 - tIn : tIn < 1.0 ? tIn - 1.0 : 1.0 - smoothstep(${MID.toFixed(2)}, 1.0, tD / uTreeLod.z);
  if (vFade == 0.0 || vFade <= -1.0) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);`;
/* The same share for the shadow maps, where the full model gives way to the light one. Both threw their whole shadow over
   the band, each on the other: a tree went dark in two steps as the eye passed, a third of its clumps at a time */
const SHADE_FADE = `${TREE_DIST}
  vFade = tLod < 1.5 ? 1.0 - tIn : tLod < 2.5 && tIn < 1.0 ? tIn - 1.0 : 1.0;
  if (vFade == 0.0 || vFade <= -1.0) gl_Position = vec4(0.0, 0.0, -2.0, 1.0);`;
const FADED = `if (vFade < 0.0 ? ${DITH} < -vFade : ${DITH} >= vFade) discard;`;
const TREE_ATTR = 'attribute vec4 aCard; attribute vec4 aBend; uniform float uTime; varying vec3 vCard; varying vec3 vBark;\n' + BEND_GLSL;
let matTree = null, matTreeDepth = null;
// the bark photographs, tileable and neutral: birch white with black lenticels (tools/gen-birch-bark.py),
// pine plates and spruce scales in grey (tools/gen-bark.py) so the trunk's vertex colour tints them.
// A white pixel stands in until the file has come. Made once, with the material, not in its onBeforeCompile: that runs
// at every compile of the program (a change of the graphics level recompiles the city), and there each compile made three
// new textures and loads — the white pixel drawn at once, the photograph then pushed into its 1 × 1 storage («Offset
// overflows texture dimensions» three times on «высокая» → «низкая», white bark after it), the old ones never let go.
function barkTex(file) {
  const c = mkCanvas(1, 1), g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1, 1);
  const t = new THREE.Texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return loadInto(file, t);
}
// the relief of the bark without a normal map of its own: its brightness taken as height (fissures and lenticels dark,
// so deep), differenced along the screen like three's bump map, and the normal bent by it (two more reads, on the bark only)
const BARK_GLSL = `vec3 barkCol(float sp, vec2 uv) { return sp < 1.5 ? texture2D(uBark, uv).rgb : sp < 2.5 ? texture2D(uBarkPine, uv).rgb : sp < 3.5 ? texture2D(uBarkSpruce, uv).rgb : texture2D(uBarkBroad, uv).rgb; }
vec3 barkBump(vec3 pos, vec3 n, vec2 dH, float face) {
  vec3 sx = normalize(dFdx(pos)), sy = normalize(dFdy(pos)), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * face;
  return normalize(abs(det) * n - sign(det) * (dH.x * r1 + dH.y * r2));
}
`;
function treeMaterials(leaf) {
  const bark = { uBark: { value: barkTex('textures/bark_birch.webp') }, uBarkPine: { value: barkTex('textures/bark_pine.webp') }, uBarkSpruce: { value: barkTex('textures/bark_spruce.webp') }, uBarkBroad: { value: barkTex('textures/bark_broad.webp') } };
  matTree = std({ vertexColors: true, roughness: 0.78, metalness: 0, side: THREE.DoubleSide }, 'tree', s => {   // both sides: the boughs of the spruce (strip)
    Object.assign(s.uniforms, bark);
    s.uniforms.uLeaf = { value: leaf }; s.uniforms.uTime = U.time; s.uniforms.uTreeEye = TREE_U.eye; s.uniforms.uTreeLod = TREE_U.lod; s.uniforms.uSoft = TREE_U.soft; s.uniforms.uShape = U.shape; s.uniforms.uSunW = U.sunDir; s.uniforms.uSunC = U.sunCol;
    s.vertexShader = 'uniform vec3 uTreeEye; uniform vec3 uTreeLod; varying float vFade;\n' + TREE_ATTR + s.vertexShader.replace('#include <begin_vertex>', TREE_BEGIN).replace('#include <project_vertex>', TREE_VERT.replace('/*NORMAL*/', PUFF.replace(/NORMAL/g, 'vNormal').replace('OFFSET', 'tO').replace('SIZE', 'tC')) + '\n#ifdef USE_INSTANCING' + TREE_FADE + '\n#else\n  vFade = 1.0;\n#endif');
    s.fragmentShader = SHAPE_PARS + '#undef OPAQUE\n#define SUN_SOFT sunSoft\nfloat sunSoft = 0.0;\nvarying float vFade; uniform float uSoft; uniform sampler2D uLeaf; uniform sampler2D uBark; uniform sampler2D uBarkPine; uniform sampler2D uBarkSpruce; uniform sampler2D uBarkBroad; uniform vec3 uSunW; uniform vec3 uSunC; varying vec3 vCard; varying vec3 vBark;\n' + LEAF_GLSL + BARK_GLSL + s.fragmentShader.replace('#include <map_fragment>', `
        vec2 barkDH = vec2(0.0); float barkCut = 1.0, barkSp = 0.0;
        vec4 lt = leafTex(vCard); float isLeaf = step(0.5, vCard.z);
        if (isLeaf > 0.5) {
          sunSoft = ${LEAF_SOFT.toFixed(2)};
          float cut = mix(0.45, 0.2, smoothstep(30.0, 220.0, length(vViewPosition)));
          diffuseColor.rgb *= pow(lt.rgb, vec3(2.2));
          diffuseColor.a = clamp((lt.a - cut) / max(fwidth(lt.a), 1e-3) + 0.5, 0.0, 1.0);
          if (diffuseColor.a < uSoft) discard;
        } else if (vBark.z > 0.5) {
          float sp = floor(vBark.z + 0.5);   // rounded: interpolated, the species code must not land on a neighbour (as the leaf cell once did)
          vec2 dx = dFdx(vBark.xy), dy = dFdy(vBark.xy);
          vec3 bk = barkCol(sp, vBark.xy);
          diffuseColor.rgb *= min(bk * 1.25, vec3(1.0));   // the bark photograph over the vertex colour: plates and fissures, the tint stays the trunk's
          float h = dot(bk, vec3(0.333)), fade = 1.0 - smoothstep(12.0, 40.0, length(vViewPosition));   // no relief beyond 40 m: too fine to see, and it shimmers
          if (fade > 0.0) {
            float k = (sp < 1.5 ? 0.6 : sp < 3.5 ? 1.6 : 1.3) * fade;   // the birch's paper bark nearly flat, the deep fissures of the pine the most
            barkDH = k * vec2(dot(barkCol(sp, vBark.xy + dx), vec3(0.333)) - h, dot(barkCol(sp, vBark.xy + dy), vec3(0.333)) - h);
          }
          barkCut = h; barkSp = sp;
        }
        ${FADED}   // after the reads: they take their mip levels from the pixels beside${SHAPE_STOP}
        `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        if (barkSp > 0.5) roughnessFactor = barkSp < 1.5 ? mix(0.95, 0.55, smoothstep(0.45, 0.8, barkCut)) : mix(1.0, 0.86, barkCut);   // the birch's white bark has a dull sheen, its lenticels and the rough bark none
        `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (barkSp > 0.5) {
          normal = barkBump(-vViewPosition, normal, barkDH, faceDirection);
          diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.08, 0.4, barkCut));   // the depths of the fissures in their own shadow
        }
        `).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (isLeaf > 0.5) {   // sunlight shining through the leaves when looking towards the sun
          float tr = pow(max(dot(-normalize(vViewPosition), (viewMatrix * vec4(uSunW, 0.0)).xyz), 0.0), 3.0);
          totalEmissiveRadiance += diffuseColor.rgb * uSunC * vec3(1.0, 1.15, 0.45) * (tr * 0.3);
        }`).replace('#include <lights_fragment_maps>', `
        if (isLeaf > 0.5) {
          ${SKYLIT}
        }
        #include <lights_fragment_maps>`).replace('reflectedLight.directSpecular + reflectedLight.indirectSpecular', '(reflectedLight.directSpecular + reflectedLight.indirectSpecular) * (1.0 - 0.88 * isLeaf)');
  });
  matTree.extensions = { derivatives: true }; matTree.shadowSide = THREE.DoubleSide; matTree.userData.sways = true; matTree.userData.twice = TWICE;   // its shader moves the crowns: src/render/culling.js
  matTreeDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  matTreeDepth.onBeforeCompile = s => { terrUniforms(s);
    s.uniforms.uLeaf = { value: leaf }; s.uniforms.uTreeEye = TREE_U.eye; s.uniforms.uTreeLod = TREE_U.lod;
    s.vertexShader = '#define STILL\nuniform vec3 uTreeEye; uniform vec3 uTreeLod; varying float vFade;\n' + TREE_ATTR + s.vertexShader.replace('#include <begin_vertex>', TREE_BEGIN).replace('#include <project_vertex>', TREE_VERT + '\n#ifdef USE_INSTANCING' + SHADE_FADE + '\n#else\n  vFade = 1.0;\n#endif');
    s.fragmentShader = 'uniform sampler2D uLeaf; varying vec3 vCard; varying float vFade;\n' + LEAF_GLSL + s.fragmentShader.replace('#include <map_fragment>', `float la = leafTex(vCard).a; if (vCard.z > 0.5 && la < 0.4) discard; ${FADED}`);
  };
}
/* Pictures of each kind for the far trees: of VARIANTS trees turned and so bent their own ways — a tree of the variation v
   (trees.js) takes the one nearest to its own turn — and each from TILTS heights over the horizon, TILT apart: from the
   side, from 30° and 60° above, from right above. A kind has a column of the atlas, a variant TILTS rows of it. A picture
   is as wide as the tree is high, and as high as the tree looks from there (tall). Until December 2026 there were two, one
   upright and one lying flat in the crown: from a roof or a hill the crowns were plates on sticks.
   With the colours go the normals (x to the right of the picture, y up, z to the eye), at half the size: so the sun falls on
   a picture as on the model, on one side of every clump of leaves; lit as one ball it was pale and flat beside the models */
const VARIANTS = LITE ? 2 : 4, TILTS = 4, TILT = Math.PI / 6;
const variantOf = v => Math.min(VARIANTS - 1, Math.floor(v * VARIANTS));
const EDGE = 1.05;   // the pictures from above keep clear of their neighbours in the atlas by so much
const tall = (H, R, k) => (k ? EDGE : 1) * (H / 2 * Math.cos(k * TILT) + R * Math.sin(k * TILT));   // half its height
function bakeImpostors(geos, leaf) {
  const target = CS => new THREE.WebGLRenderTarget(CS * geos.length, CS * TILTS * VARIANTS, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
  const turn = { value: new THREE.Vector2() }, what = { value: 0 }, mat = new THREE.ShaderMaterial({
    vertexColors: true, uniforms: { uLeaf: { value: leaf }, uTurn: turn, uNormals: what },
    side: THREE.DoubleSide, vertexShader: `attribute vec4 aCard; attribute vec4 aBend; uniform vec2 uTurn; varying vec3 vCard; varying vec3 vCol; varying vec3 vN;
      ${BEND_GLSL}
      void main() { float gone = treeGone(aBend.y, uTurn); vec4 mv = modelViewMatrix * vec4(gone > 0.5 ? vec3(0.0, 1.0, 0.0) : treeBend(position, aBend.x, uTurn), 1.0); vCard = vec3(0.5, 0.5, 0.0); vN = normalMatrix * normal;
        if (aCard.w > 0.5) { float a = aCard.z; vec2 k = aCard.xy * (1.0 - gone), o = vec2(k.x * cos(a) - k.y * sin(a), k.x * sin(a) + k.y * cos(a)); mv.xy += o; vCard = vec3(sign(aCard.xy) * 0.5 + 0.5, aCard.w); ${PUFF.replace(/NORMAL/g, 'vN').replace('OFFSET', 'o').replace('SIZE', 'k')} }
        vCol = color * (aCard.w > 0.5 || aCard.z < 0.5 ? 1.0 : aCard.z < 1.5 ? 0.91 : aCard.z < 2.5 ? 0.755 : 0.715);   // the mean of its bark's photograph
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform sampler2D uLeaf; uniform float uNormals; varying vec3 vCard; varying vec3 vCol; varying vec3 vN;\n' + LEAF_GLSL + `void main() { vec4 lt = leafTex(vCard); vec3 c = vCol; if (vCard.z > 0.5) { if (lt.a < 0.4) discard; c *= lt.rgb; }
        gl_FragColor = vec4(uNormals > 0.5 ? normalize(vN) * (gl_FrontFacing ? 0.5 : -0.5) + 0.5 : c, 1.0); }`
  });
  const sc = new THREE.Scene(), old = new THREE.Color(), oldA = renderer.getClearAlpha(); renderer.getClearColor(old); renderer.setClearColor(0x000000, 0);
  const shots = [256, 128].map((CS, pass) => {
    const rt = target(CS); what.value = pass;
    renderer.setRenderTarget(rt); renderer.clear(); renderer.autoClear = false; rt.scissorTest = true;
    geos.forEach((g, t) => {
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; sc.add(m);
      const { H, R } = g.userData;
      for (let row = 0; row < TILTS * VARIANTS; row++) {
        const k = row % TILTS, a = (Math.floor(row / TILTS) + 0.5) / VARIANTS * Math.PI * 2; m.rotation.y = a; turn.value.set(Math.cos(a), -Math.sin(a));
        const h = tall(H, R, k), cam = new THREE.OrthographicCamera(-H / 2, H / 2, h, -h, 0.1, 200);
        cam.position.set(0, H / 2 + 100 * Math.sin(k * TILT), 100 * Math.cos(k * TILT)); cam.up.set(0, Math.cos(k * TILT), -Math.sin(k * TILT)); cam.lookAt(0, H / 2, 0);
        rt.viewport.set(t * CS, row * CS, CS, CS); rt.scissor.set(t * CS, row * CS, CS, CS);
        renderer.setRenderTarget(rt); renderer.render(sc, cam);
      }
      sc.remove(m);
    });
    renderer.autoClear = true; return rt.texture;
  });
  renderer.setRenderTarget(null); renderer.setClearColor(old, oldA); mat.dispose();
  return { col: shots[0], nrm: shots[1] };
}
/* A far tree: a quad about the middle of the tree that turns to the eye, upright for one on the ground and leaning back
   for one above, with the picture taken from about there: between two of them the one gives way to the other. aType: the
   kind + 8 × the variant. Within the reach of the models it is a point.
   A picture throws no shadow on itself, as the models beside it do where the sun has shadow maps. There its light, not that
   of the lamps, leaves the far side of the crown dark and loses SELF of itself on the near one (SUN_LINE: where the shadows
   of the movers come in, src/render/lamp-shadows.js; three compiles it with the shadow maps only). */
const SELF = 0.3, SUN_LINE = 'directLight.color *= receiveShadow ? sunMoving() : 1.0;';
function farQuad() {
  const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  F('position', [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3); F('normal', [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3); F('uv', [0, 0, 1, 0, 1, 1, 0, 1], 2);
  g.setIndex([0, 1, 2, 0, 2, 3]); return g;
}
function farMaterial({ col, nrm }, hi) {
  const m = std({ roughness: 0.85, metalness: 0 }, 'treefar', s => {
    s.uniforms.uImp = { value: col }; s.uniforms.uImpN = { value: nrm }; s.uniforms.uImpFar = U.impFar; s.uniforms.uWide = { value: hi.map(g => g.userData.R / (g.userData.H / 2)) };
    s.uniforms.uTreeEye = TREE_U.eye; s.uniforms.uTreeLod = TREE_U.lod; s.uniforms.uSoft = TREE_U.soft; s.uniforms.uSunW = U.sunDir; s.uniforms.uSunC = U.sunCol;
    s.vertexShader = 'attribute float aType; uniform float uWide[' + hi.length + ']; uniform vec3 uTreeEye; uniform vec3 uTreeLod; varying vec4 vImp; varying vec3 vImpUp; varying vec3 vCrown; varying float vFade;\n' + `
      float treeTall(float h, float r, float k) { return (k > 0.5 ? ${EDGE.toFixed(2)} : 1.0) * (h * cos(k * ${TILT.toFixed(5)}) + r * sin(k * ${TILT.toFixed(5)})); }
      ` + s.vertexShader.replace('#include <project_vertex>', `
      vec3 iC = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz; ${BAKED ? '' : 'iC.y += terrainH(iC.xz);'} float iW = instanceMatrix[0].x, iH = 0.5 * instanceMatrix[1].y;   // half the width and the height of the tree
      vFade = smoothstep(${IN[2].toFixed(2)}, ${MID.toFixed(2)}, length(vec3(iC.xz - uTreeEye.xy, uTreeEye.z)) / uTreeLod.z); if (vFade == 0.0) { iW = 0.0; iH = 0.0; }
      iC.y += iH; vec3 iTo = cameraPosition - iC; iTo = normalize(vec3(iTo.x + 1e-4, max(iTo.y, 0.0), iTo.z));
      vec3 iR = normalize(vec3(iTo.z, 0.0, -iTo.x)), iU = cross(iTo, iR);
      float iA = asin(min(iTo.y, 1.0)) / ${TILT.toFixed(5)}, iK = min(floor(iA), ${(TILTS - 2).toFixed(1)}), iS = smoothstep(0.3, 0.7, iA - iK), iRc = uWide[int(mod(aType, 8.0) + 0.5)] * iW;
      vec3 iP = iC + iR * (position.x * iW) + iU * (position.y * mix(treeTall(iH, iRc, iK), treeTall(iH, iRc, iK + 1.0), iS));
      vCrown = iR * (position.x * 0.9) + iTo * mix(0.55, 1.0, iTo.y) + iU * (position.y * 0.65 + 0.3 * (1.0 - iTo.y));   // the way the crown as a whole faces there: it is round
      vNormal = (viewMatrix * vec4(iR, 0.0)).xyz; vImpUp = (viewMatrix * vec4(iU, 0.0)).xyz;
      vImp = vec4(uv, aType, iK + iS);
      vec4 mvPosition = viewMatrix * vec4(iP, 1.0);
      gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = '#undef OPAQUE\nuniform sampler2D uImp; uniform sampler2D uImpN; uniform float uImpFar; uniform float uSoft; uniform vec3 uSunW; uniform vec3 uSunC; varying vec4 vImp; varying vec3 vImpUp; varying vec3 vCrown; varying float vFade;\n' + `
      vec4 impTex(sampler2D t, float row) { float k = floor(vImp.z + 0.5), v = floor(k / 8.0); return texture2D(t, (vec2(k - 8.0 * v, v * ${TILTS.toFixed(1)} + row) + clamp(vImp.xy, 0.01, 0.99)) * vec2(${(1 / hi.length).toFixed(6)}, ${(1 / TILTS / VARIANTS).toFixed(6)})); }
      ` + s.fragmentShader.replace('#include <map_fragment>', `
      float iRow = floor(vImp.w + 0.001), iS = clamp(vImp.w - iRow, 0.0, 1.0); vec4 it4 = impTex(uImp, iRow), in4 = impTex(uImpN, iRow);
      if (iS > 0.0) { it4 = mix(it4, impTex(uImp, iRow + 1.0), iS); in4 = mix(in4, impTex(uImpN, iRow + 1.0), iS); }
      float icut = mix(0.4, 0.14, smoothstep(250.0, 1400.0, length(vViewPosition)));
      diffuseColor.rgb *= pow(it4.rgb / max(it4.a, 0.02), vec3(2.2));   // a picture's colour fades to black together with its alpha: divided, its edges are not dark
      diffuseColor.a = clamp((it4.a - icut) / max(fwidth(it4.a), 1e-3) + 0.5, 0.0, 1.0);
      diffuseColor.a *= 1.0 - smoothstep(uImpFar - 500.0, uImpFar, length(vViewPosition));   // fade into the haze before the tile stops drawing (updateLod)
      if (diffuseColor.a < uSoft || ${DITH} < 1.0 - vFade) discard;`).replace('#include <normal_fragment_maps>', `
      { vec3 iN = in4.xyz / max(in4.a, 0.02) * 2.0 - 1.0; normal = normalize(vNormal * iN.x + vImpUp * iN.y + cross(vNormal, vImpUp) * (iN.z + 0.02)); }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * uSunC * vec3(1.0, 1.15, 0.45) * (0.3 * pow(max(dot(-normalize(vViewPosition), (viewMatrix * vec4(uSunW, 0.0)).xyz), 0.0), 3.0));   // as the leaves of the models`)
        .replace('#include <lights_fragment_begin>', () => THREE.ShaderChunk.lights_fragment_begin.replaceAll(SUN_LINE, `directLight.color *= ${(1 - SELF).toFixed(2)} * smoothstep(-0.25, 0.35, dot(normalize(vCrown), uSunW));`))
        .replace('#include <lights_fragment_maps>', `
      ${SKYLIT}
      #include <lights_fragment_maps>`).replace('reflectedLight.directSpecular + reflectedLight.indirectSpecular', '(reflectedLight.directSpecular + reflectedLight.indirectSpecular) * 0.12');
  });
  m.extensions = { derivatives: true }; m.userData.sways = true; return m;
}

export { TREE_U, bakeImpostors, farMaterial, farQuad, matTree, matTreeDepth, treeMaterials, variantOf };
