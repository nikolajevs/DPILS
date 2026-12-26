import * as THREE from 'three';
import { loading } from '../ui/loading.js';
import { fortMonuments } from './monuments.js';
import { fortFurnish } from './furnish.js';
import { fortBuildings } from './arsenals.js';
import { fortMagazines } from './magazines.js';
import { fortReduits } from './reduits.js';
import { fortGateModels } from './gates.js';
import { outwork } from './outwork.js';
import { fortDitches, fortEdge, fortField, fortWalls } from './ground.js';
import { cobbles } from './ways.js';
import { fortPaving } from './paving.js';
import { townWalls } from './town.js';
import { fortAtlas, fortPhoto, fortTex } from './textures.js';
import { FORT } from './index.js';
import { LMM, lmStd } from '../landmarks/index.js';
import { LMB } from '../landmarks/core.js';
import { scene } from '../render/renderer.js';
import { rest } from '../core/pause.js';
import { GB } from '../core/geometry.js';

/* The photograph of the fieldstone repeats every 5.2 m, and a wall of 100 m shows it: the same picture 4.7 times as large
   lightens and darkens it by patches of some metres. */
const RUBBLE = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  diffuseColor.rgb *= mix(0.62, 1.38, smoothstep(0.12, 0.52, texture2D(map, vMapUv * 0.213 + 0.37, 1.5).g)) * vec3(0.74, 0.74, 0.76);`); };

async function buildFortress() {
  if (!FORT.ok) return;
  await rest();
  const [dt, ct] = fortAtlas(), TX4 = [null]; for (let k = 1; k < 7; k++) { await rest(); TX4.push(fortTex(k)); }
  const M = {
    rub: lmStd({ vertexColors: true, ...fortPhoto('fort_stone'), roughness: 0.92, metalness: 0 }, 'ft-rub', RUBBLE), gra: lmStd({ vertexColors: true, map: TX4[1], roughness: 0.8, metalness: 0 }, 'ft-gra'),
    snd: lmStd({ vertexColors: true, map: TX4[2], roughness: 0.9, metalness: 0 }, 'ft-snd'), wood: lmStd({ vertexColors: true, map: TX4[3], roughness: 0.85, metalness: 0 }, 'ft-wood'),
    det: lmStd({ vertexColors: true, map: dt, roughness: 0.8, metalness: 0 }, 'ft-det'), rus: lmStd({ vertexColors: true, map: TX4[5], roughness: 0.9, metalness: 0 }, 'ft-rus'),
    roof: lmStd({ vertexColors: true, map: TX4[4], roughness: 0.62, metalness: 0.12 }, 'ft-roof'), pla: lmStd({ vertexColors: true, map: TX4[6], roughness: 0.93, metalness: 0 }, 'ft-pla'), brk: lmStd({ vertexColors: true, color: new THREE.Color(0.50, 0.64, 0.82), ...fortPhoto('fort_brick', false), roughness: 0.9, metalness: 0 }, 'ft-brk'),
    ash: lmStd({ vertexColors: true, ...fortPhoto('fort_ashlar'), roughness: 0.88, metalness: 0 }, 'ft-ash'), plk: lmStd({ vertexColors: true, ...fortPhoto('fort_planks', false), roughness: 0.82, metalness: 0 }, 'ft-plk'), cut: lmStd({ vertexColors: true, map: ct, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0 }, 'ft-cut')
  };
  const K = { rub: new LMB(), ash: new LMB(), plk: new LMB(), cob: new LMB(), gra: new LMB(), snd: new LMB(), wood: new LMB(), brk: new LMB(), ren: new LMB(), det: new LMB(), cut: new LMB(), cnc: new LMB(), rus: new LMB(), roof: new LMB(), pla: new LMB(), cap2b: new LMB(), cap: new GB(false), cap2: new GB(false), lip: new GB(false) };
  // a part at a time, with a pause between them when the slice is used up (src/core/pause.js)
  await rest(); await fortField(); let n = 0; const did = () => loading.did(`№ ${++n}`);   // how long each part takes, by its place in the list
  loading.did('краски и поле');
  for (const f of [fortEdge, () => fortWalls(K), fortDitches, () => fortGateModels(K), () => outwork(K), () => fortBuildings(K), () => fortMagazines(K), () => fortReduits(K), () => fortMonuments(K), () => fortFurnish(K)]) { await rest(); f(); did(); }
  await rest(); await fortPaving(); await townWalls(); loading.did('мостовые и стены');
  await rest();
  K.rub.mesh(M.rub); K.gra.mesh(M.gra); K.snd.mesh(M.snd); K.wood.mesh(M.wood); K.det.mesh(M.det); K.cut.mesh(M.cut, false); K.cnc.mesh(M.gra); K.rus.mesh(M.rus); K.roof.mesh(M.roof); K.pla.mesh(M.pla); K.cap2b.mesh(LMM.plain);
  K.brk.mesh(M.brk); K.ash.mesh(M.ash); K.plk.mesh(M.plk); K.cob.mesh(cobbles(), false); K.ren.mesh(LMM.ren);
  for (const b of [K.cap, K.cap2, K.lip]) { const m = b.mesh(LMM.plain); if (m) { m.castShadow = m.receiveShadow = true; scene.add(m); } }
}
export { buildFortress };
