import * as THREE from 'three';
import { STATE } from '../core/state.js';
import { loading } from '../ui/loading.js';
import { rest } from '../core/pause.js';
import { lmSchools } from './schools.js';
import { lmChurchHill } from './church-hill.js';
import { lmPetera } from '../petera/church.js';
import { lmPeteraSquare } from '../petera/square.js';
import { lmLedus } from '../ledus/hall.js';
import { lmLedusYard } from '../ledus/yard.js';
import { lmShops } from './shops.js';
import { lmParking, parkTick } from './parking.js';
import { lmYards } from './yards.js';
import { lmFences } from './fences.js';
import { lmWorks } from './industry.js';
import { lmHedges } from './hedges.js';
import { lmGardens } from './gardens.js';
import { serLamps } from '../buildings/series.js';
import { lmCourtyardNorth } from './courtyard-north.js';
import { lmDarba } from './darba.js';
import { gubTick, lmGubisce } from './gubisce.js';
import { lmSubstation, SS_POOLS } from './substation.js';
import { lmHospital } from './hospital.js';
import { lmPrison } from './prison.js';
import { lmVarpa } from './varpa.js';
import { lmGriva } from './griva-fortress.js';
import { lmParks, parksNight } from './parks.js';
import { TX, rigaNow } from '../transit/transit.js';
import { lmGrounds, lmSquare } from './unity-square.js';
import { lmVienibasRigas } from './vienibas-rigas.js';
import { lmAirBridge } from './air-bridge.js';
import { lmRailBridge } from './railway-bridge.js';
import { lmJunction } from './junction.js';
import { lmGuardRails } from './guard-rails.js';
import { lmBorder } from './border.js';
import { lmVidzemesTunnel } from './vidzemes-tunnel.js';
import { lmSC } from './heat-plant.js';
import { lmKP } from './culture-palace.js';
import { lmFuel } from './fuel.js';
import { lmServices } from './service.js';
import { SPW, lmSpeedway } from './speedway.js';
import { lmStation } from './station.js';
import { lmStationBridge } from './station-bridge.js';
import { lmStationYard } from './station-yard.js';
import { lmAutoosta } from './autoosta.js';
import { lmTVTower } from './tv-tower.js';
import { redLightsNight } from './red-lights.js';
import { lmVesma } from './vesma.js';
import { lmOlympic, ocLedTick } from './olympic-center.js';
import { lmParades } from './parades.js';
import { lmRigas } from './rigas.js';
import { lmValkas } from './valkas.js';
import { lmSaules } from './saules.js';
import { lmImantas } from './imantas.js';
import { lmValdemara } from './valdemara.js';
import { lmLacplesa } from './lacplesa.js';
import { lmKandavas } from './kandavas.js';
import { lmCietoksna } from './cietoksna.js';
import { lmSporta } from './sporta.js';
import { lmSmilsuIela } from './smilsu.js';
import { lmJatniekuIela } from './jatnieku.js';
import { lmKaunasIela } from './kaunas.js';
import { lmVarsavasIela } from './varsavas.js';
import { lmJelgavasIela } from './jelgavas.js';
import { lmPiekrastesIela } from './piekrastes.js';
import { lmVienibasIela } from './vienibas.js';
import { lmStacijasIela } from './stacijas.js';
import { lmViestura } from './viestura.js';
import { lmRenesanse } from './renesanse.js';
import { lmDUMain } from './du-main.js';
import { lmDUParades } from './du-parades.js';
import { lmDULab } from './university.js';
import { lmLatgola } from './latgola.js';
import { builders, mark, openFronts } from './carve.js';
import { SHOPS, farPatch } from '../buildings/shop-draw.js';
import { lmUnityHouse } from './unity-house.js';
import { lmRigasArch } from './rigas-arch.js';
import { LMWS, lmOCFacade, lmSigns, lmTiles, lmWallTex } from './tiles.js';
import { LMB } from './core.js';
import { lmTramWires, lmVienibas } from '../world/tram-wires.js';
import { lmUnderpass } from '../world/underpass.js';
import { lmOverpass } from '../world/overpass.js';
import { lmSmilsu } from '../world/smilsu-overpass.js';
import { allMats, std } from '../render/materials.js';
import { bricked, skinned } from '../render/wall-grain.js';
import { LAYER } from '../render/grain.js';
import { PU } from '../render/cityprobe.js';
import { GLASS_GLSL, MU, glassLights } from '../render/mirror.js';
import { BRK, BRK_GLSL, BRK_POINT } from '../render/broken-glass.js';
import { mkCanvas, toTex } from '../render/textures.js';
import { TERR, terrainH, vbComp } from '../world/terrain.js';
import { U, hook, scene } from '../render/renderer.js';
import { GB } from '../core/geometry.js';
import { ROOM_AT, ROOM_GLSL, TRUE_GLASS } from './glass-paint.js';

/* ---- materials, night lights, the hotel clock ---- */
const LMM = {}; let lmClk = null;
function lmNight(n) {
  if (!LMM.det) return;
  LMM.det.emissiveIntensity = LMM.detFar.emissiveIntensity = n * 1.7; LMM.txt.emissiveIntensity = n * 1.5; if (LMM.ocF) LMM.ocF.emissiveIntensity = n * 2.0; if (LMM.ocB) LMM.ocB.emissiveIntensity = n * 2.6; LMM.ash.emissiveIntensity = n * 0.16; LMM.duw.emissiveIntensity = n * 0.06; LMM.stone.emissiveIntensity = n * 0.13; LMM.globe.emissiveIntensity = n * 3.2; LMM.clk.emissiveIntensity = 0.9 + n * 1.3;
  if (LMM.spwLamp) LMM.spwLamp.emissiveIntensity = n * 3.4; if (LMM.spwSheet) LMM.spwSheet.emissiveIntensity = 0.32 * (1 - n); if (SPW.pools) SPW.pools.visible = n > 0.5;   // the speedway: lamps, roof sheets
  if (LMM.schDet) LMM.schDet.emissiveIntensity = n * 1.7;   // schools: the lit windows
  if (LMM.m57) LMM.m57.emissiveIntensity = n * 0.7;   // Miera 57: the shop fascia under the canopy
  if (LMM.chDet) LMM.chDet.emissiveIntensity = n * 1.7;   // Church Hill: the lit windows
  if (LMM.shDet) LMM.shDet.emissiveIntensity = LMM.shFar.emissiveIntensity = n * 1.05;   // supermarkets: shop windows and boards
  parksNight(n);   // the parks: the light under the lamps, the lit fountains
  redLightsNight(n);   // the TV tower: the glow of its obstruction lights
  if (SS_POOLS) SS_POOLS.visible = n > 0.5;   // the 330 kV switchyard: floodlight spill on the gravel
}
function lmTick() {
  const now = TX.ok ? TX : rigaNow(); parkTick(now.day, now.sec); gubTick();   // the cars in the car parks by the time of day, the reeds of Gubiščes ezers by the distance
  if (LMM.ocB) ocLedTick(LMM.ocB, now.sec);   // the LED dots of the Olympic centre change colour
  if (!lmClk) return;
  const m = Math.floor(now.sec / 60) % 1440; if (m === lmClk.m) return; lmClk.m = m;
  const g = lmClk.g, W = lmClk.cv.width, H = lmClk.cv.height;
  g.fillStyle = '#111213'; g.fillRect(0, 0, W, H); g.font = '700 50px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#2a1210'; g.fillText('88:88', W / 2, H / 2 + 2); g.fillStyle = '#ff3a22'; g.fillText(Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'), W / 2, H / 2 + 2);
  lmClk.tex.needsUpdate = true;
}
if (!THREE.ShaderLib.physical.fragmentShader.includes('#include <opaque_fragment>')) console.warn('three.js: the landmark materials lost their NaN guard (no opaque_fragment)');
// NaN / ±Inf by the bits of the exponent: isnan()/isinf() may be dropped by ANGLE's D3D compiler (X3577, src/render/post.js)
const LM_SAFE = s => { s.fragmentShader = 'bool lmBadV(vec3 v) { uvec3 b = floatBitsToUint(v) & 0x7f800000u; return any(equal(b, uvec3(0x7f800000u))); }\n' + s.fragmentShader.replace('#include <opaque_fragment>',
  'if (lmBadV(outgoingLight)) outgoingLight = diffuseColor.rgb * 0.3;\noutgoingLight = min( outgoingLight, vec3( 40.0 ) );\n#include <opaque_fragment>'); };
// the glass of the detail atlases (roughness 0.10–0.13 in their ORM, src/landmarks/tiles.js) mirrors the city cubes and
// the wall in view like the glass of the houses (src/render/mirror.js), and breaks as it does (src/render/broken-glass.js)
// room: the size of the atlas (rows, points to a metre) where its tiles tell of the rooms behind the glass (roomUp, glass-paint.js). A number of
// the material, not of the shader: the atlases share one program
const LM_GLASS = (s, room = [0, 1]) => { Object.assign(s.uniforms, PU, MU, BRK, { uRoomAt: { value: new THREE.Vector2(...room) } }); s.fragmentShader = GLASS_GLSL + BRK_GLSL + ROOM_GLSL + s.fragmentShader
  .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
    ${BRK_POINT}
    if (roughnessFactor < 0.2 && uBrk.z > 0.0) {
      vec2 brk = brokenGlass(brkP, brkN, brkFw);
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.012, 0.011, 0.01), brk.x), vec3(0.6, 0.67, 0.67), brk.y);
      roughnessFactor = mix(roughnessFactor, 1.0, max(brk.x, 0.85 * brk.y)); metalnessFactor *= 1.0 - max(brk.x, brk.y);
    }`)
  .replace('#include <emissivemap_fragment>', !TRUE_GLASS ? '#include <emissivemap_fragment>' : `#include <emissivemap_fragment>
    if (roughnessFactor < 0.2 && uRoomAt.x > 0.0) {   // the room behind the glass${ROOM_AT}
      vec4 rm = lmRoom(hall, up, brkP, brkN, brkFw);
      totalEmissiveRadiance *= 0.42 * rm.rgb + 0.6 * rm.a; diffuseColor.rgb *= mix(0.55 + 0.9 * rm.rgb, vec3(1.0), metalnessFactor);
    }`)
  .replace('#include <lights_fragment_maps>', glassLights('1.0 - smoothstep(0.16, 0.24, roughnessFactor)', 'brkTilt')); };
const plastered = s => skinned(s, LAYER.plaster, 2.6, 0.7);   // the rendered walls of the landmarks near the eye
const mixed = s => skinned(s, LAYER.plaster, 2.6, 0.7, true);   // and what has no picture: plaster too, or what its vertices say (src/core/stuff.mjs)
function lmStd({ room, ...opts }, key, patch) {
  const all = s => { LM_SAFE(s); if (opts.roughnessMap) LM_GLASS(s, room); if (patch) patch(s); }; all.key = patch ? patch.key || key : 'lm';   // (one shader for all without a patch: std)
  return std(opts, key, all);
}
plastered.key = 'lm-plastered'; mixed.key = 'lm-mixed';
async function buildLandmarks() {
  const [dc, dorm, dglow] = lmTiles(); await rest(); const [sc, sglow] = lmSigns(), WT = []; const [ocf, ocg] = lmOCFacade();
  for (let k = 0; k < 8; k++) { await rest(); WT.push(lmWallTex(k)); }
  const ashT = WT[0], renT = WT[1];
  const litPatch = s => {
    s.vertexShader = 'attribute float aLit; varying float vLit;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;');
    s.fragmentShader = 'varying float vLit;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vLit;');
  };
  litPatch.key = 'lm-lit';
  LMM.ash = lmStd({ vertexColors: true, map: ashT, roughness: 0.92, metalness: 0, emissive: new THREE.Color(1, 0.84, 0.64), emissiveMap: ashT, emissiveIntensity: 0 }, 'lm-ash', plastered);
  LMM.ren = lmStd({ vertexColors: true, map: renT, roughness: 0.9, metalness: 0 }, 'lm-ren', plastered);
  LMM.duw = lmStd({ vertexColors: true, map: WT[2], roughness: 0.9, metalness: 0, emissive: new THREE.Color(1, 0.84, 0.64), emissiveMap: WT[2], emissiveIntensity: 0 }, 'lm-duw', plastered);
  LMM.dim = lmStd({ vertexColors: true, map: ashT, roughness: 0.92, metalness: 0 }, 'lm-ren', plastered);
  LMM.brick = lmStd({ vertexColors: true, map: WT[3], roughness: 0.88, metalness: 0 }, 'lm-brick', s => bricked(s, [140, 82, 66], 0, LMWS[3]));
  LMM.tile = lmStd({ vertexColors: true, map: WT[4], roughness: 0.55, metalness: 0 }, 'lm-tile');
  LMM.panel = lmStd({ vertexColors: true, map: WT[5], roughness: 0.7, metalness: 0 }, 'lm-panel');
  LMM.buff = lmStd({ vertexColors: true, map: WT[6], roughness: 0.88, metalness: 0 }, 'lm-buff', s => bricked(s, [178, 152, 118], 0.4, LMWS[6]));
  LMM.sil = lmStd({ vertexColors: true, map: WT[7], roughness: 0.9, metalness: 0 }, 'lm-sil', s => bricked(s, [208, 203, 191], 1, LMWS[7]));
  const room = [2048, 56];   // lmTiles
  LMM.det = lmStd({ room, vertexColors: true, map: dc, roughnessMap: dorm, metalnessMap: dorm, roughness: 1, metalness: 1, emissive: new THREE.Color(1, 1, 1), emissiveMap: dglow, emissiveIntensity: 0 }, 'lm-det', litPatch);
  LMM.detFar = lmStd({ room, vertexColors: true, map: dc, roughnessMap: dorm, metalnessMap: dorm, roughness: 1, metalness: 1, emissive: new THREE.Color(1, 1, 1), emissiveMap: dglow, emissiveIntensity: 0 }, 'lm-det-far', s => { litPatch(s); farPatch(s); });   // the glass of a shop that stands open near the eye (carve.js)
  LMM.txt = lmStd({ vertexColors: true, map: sc, alphaTest: 0.5, roughness: 0.35, metalness: 0.45, emissive: new THREE.Color(1, 1, 1), emissiveMap: sglow, emissiveIntensity: 0 }, 'lm-txt', litPatch);
  LMM.globe = lmStd({ vertexColors: true, roughness: 0.3, metalness: 0, emissive: new THREE.Color(1, 0.82, 0.58), emissiveIntensity: 0 }, 'lm-globe');
  // the Olympic centre facade: its own atlas (glass bays, LED dots, the name letters), lit bays/dots/letters glow at night
  LMM.ocF = lmStd({ vertexColors: true, map: ocf, alphaTest: 0.5, roughness: 0.25, metalness: 0.35, emissive: new THREE.Color(1, 1, 1), emissiveMap: ocg, emissiveIntensity: 0 }, 'lm-ocf', litPatch);
  // its aluminium wave: the same atlas, brushed metal, the LED dots glowing in the colour of the moment (ocLedTick)
  LMM.ocB = lmStd({ vertexColors: true, map: ocf, roughness: 0.42, metalness: 0.45, emissive: new THREE.Color(1, 0.1, 0.08), emissiveMap: ocg, emissiveIntensity: 0 }, 'lm-ocb', litPatch);
  LMM.plain = lmStd({ vertexColors: true, roughness: 0.85, metalness: 0 }, 'lm-plain', mixed);
  LMM.stone = lmStd({ vertexColors: true, roughness: 0.85, metalness: 0, emissive: new THREE.Color(1, 0.84, 0.64), emissiveIntensity: 0 }, 'lm-stone', mixed);
  const ccv = mkCanvas(256, 80); lmClk = { cv: ccv, g: ccv.getContext('2d'), m: -1, tex: toTex(ccv, true, false) };
  LMM.clk = hook(new THREE.MeshStandardMaterial({ map: lmClk.tex, emissive: new THREE.Color(1, 1, 1), emissiveMap: lmClk.tex, roughness: 0.5, metalness: 0 }), 'lm-clk', LM_SAFE); allMats.push(LMM.clk); lmTick();
  const K = { far: new LMB(), ash: new LMB(), ren: new LMB(), det: new LMB(), txt: new LMB(), ocF: new LMB(), ocB: new LMB(), clk: new LMB(), plain: new GB(false), stone: new GB(false), globe: new GB(false), ground: TERR.on ? terrainH : null };
  K.walls = [K.ash, K.ren, new LMB(), new LMB(), new LMB(), new LMB(), new LMB(), new LMB(), new LMB()];
  // one landmark at a time, with a pause between them when the slice is used up (src/core/pause.js)
  const solo = builders(K), was = mark(solo); let n = 0; const did = () => { for (const b of [K.plain, K.stone]) b.stuff = b.base = 0; loading.did(`№ ${++n}`); };   // how long each takes, by its place in the lists below
  loading.did('краски');
  for (const f of [lmLatgola, lmUnityHouse, lmSquare, lmGrounds, lmVienibasRigas, lmDUMain, lmDUParades, lmDULab, lmRenesanse, lmRigas, lmParades, lmValkas, lmSaules, lmImantas, lmValdemara, lmLacplesa, lmKandavas, lmCietoksna, lmViestura, lmSporta, lmVienibasIela, lmStacijasIela, lmSmilsuIela, lmJatniekuIela, lmVarsavasIela, lmJelgavasIela, lmKaunasIela, lmPiekrastesIela, lmRigasArch, lmVesma, lmTVTower, lmStation, lmStationYard, lmStationBridge, lmAutoosta, lmSpeedway, lmKP, lmSC]) { await rest(); f(K); if (f === lmLatgola) openFronts(solo, was, SHOPS.values(), new Map([[K.det, K.far]])); did(); }
  for (const f of [lmFuel, lmServices, lmOverpass, lmSmilsu, lmTramWires, lmAirBridge, lmRailBridge, lmJunction, lmSchools, lmChurchHill, lmPetera, lmPeteraSquare, lmLedus, lmLedusYard, lmShops, lmOlympic]) { await rest(); f(K, litPatch); did(); }
  await rest(); STATE.GBC = TERR.on ? vbComp : null; lmVienibas(K); STATE.GBC = null; did();
  for (const f of [lmParking, lmYards, lmCourtyardNorth, lmDarba, lmFences, lmWorks, lmHedges, lmGardens, lmGubisce, lmSubstation, lmHospital, lmPrison, lmVarpa, lmGriva, lmParks, lmUnderpass, lmGuardRails, lmVidzemesTunnel, lmBorder]) { await rest(); await f(K); did(); }
  await rest();
  [LMM.ash, LMM.ren, LMM.duw, LMM.brick, LMM.tile, LMM.panel, LMM.buff, LMM.sil, LMM.dim].forEach((m, k) => K.walls[k].mesh(m)); K.det.mesh(LMM.det); K.far.mesh(LMM.detFar, false); K.txt.mesh(LMM.txt, false); K.ocF.mesh(LMM.ocF); K.ocB.mesh(LMM.ocB); K.clk.mesh(LMM.clk, false);
  for (const [b, m] of [[K.plain, LMM.plain], [K.stone, LMM.stone]]) { const pm = b.mesh(m); if (pm) { pm.castShadow = pm.receiveShadow = true; scene.add(pm); } }
  serLamps(K.globe);   // the glass of the lit entrance lamps of the standard blocks (src/buildings/series.js)
  const gm = K.globe.mesh(LMM.globe); if (gm) { gm.receiveShadow = true; scene.add(gm); }
  lmNight(U.night.value); loading.did('сетки');
}

export { LMM, LM_SAFE, buildLandmarks, lmNight, lmStd, lmTick };
