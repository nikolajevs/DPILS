/* node tools/shallow-test.mjs: what is made of a mesh or a material to stand for it (src/core/shallow.mjs, twin in
   src/render/world-space.js) reads as it does, and leaves the browser quick at reading the real ones: V8 is asked for the
   shapes of the objects (--allow-natives-syntax). */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const FLAG = '--allow-natives-syntax';
if (!process.execArgv.includes(FLAG)) process.exit(spawnSync(process.execPath, [FLAG, fileURLToPath(import.meta.url)], { stdio: 'inherit' }).status);

const THREE = await import('three'), { shallow } = await import('../src/core/shallow.mjs'), { bakedTwin, batchTwin, twin } = await import('../src/render/world-space.js');
const sameShape = new Function('a', 'b', 'return %HaveSameMap(a, b)');
let passed = 0, failed = 0;
const ok = (what, yes) => { if (yes) passed++; else { failed++; console.log('FAIL', what); } };

{
  const g = new THREE.BufferGeometry(), m = new THREE.MeshBasicMaterial(), make = () => new THREE.Mesh(g, m), a = make(), b = make(), o = new THREE.InstancedMesh(g, m, 3); a.position.set(1, 2, 3); a.castShadow = true;
  const s = shallow(a), i = shallow(o); s.material = null; s.children = [];
  ok('the copy has the fields of the mesh', s instanceof THREE.Mesh && s.isMesh && s.id === a.id && s.position === a.position && s.modelViewMatrix === a.modelViewMatrix && s.geometry === g && s.castShadow && s.layers === a.layers);
  ok('and of a mesh of many', i.isInstancedMesh && i.count === 3 && i.instanceMatrix === o.instanceMatrix);
  ok('what is changed in the copy stays there', a.material === m && a.children !== s.children);
  ok('the mesh keeps the shape of all meshes', sameShape(a, b));
}
{
  const renderer = { properties: new WeakMap() }; renderer.properties.get = o => { let p = WeakMap.prototype.get.call(renderer.properties, o); if (!p) renderer.properties.set(o, p = {}); return p; };
  const make = () => { const m = new THREE.MeshStandardMaterial({ color: 0x204060, alphaTest: 0.5 }); m.onBeforeCompile = () => 7; return m; };
  const a = make(), b = make(), t = twin(a), u = bakedTwin(b), v = batchTwin(bakedTwin(a), false, renderer), all = [t, u, v];
  ok('a twin is a material of its kind', all.every(x => x instanceof THREE.MeshStandardMaterial && x.isMeshStandardMaterial && x.type === 'MeshStandardMaterial' && x.alphaTest === 0.5 && x.onBeforeCompile() === 7));
  ok('under a number of its own', new Set([a, b, ...all].map(x => x.id)).size === 5);
  a.color.set(0xffffff); a.emissiveIntensity = 3; a.map = new THREE.Texture(); a.customProgramCacheKey = () => 'late';
  ok('a change of the material reaches its twins, and the twin of a twin', [t, v].every(x => x.color.r === 1 && x.emissiveIntensity === 3 && x.map === a.map && x.customProgramCacheKey() === 'late') && u.emissiveIntensity === 1);
  const was = a.version; t.needsUpdate = true; ok('the version is counted on the material', a.version === was + 1 && t.version === a.version && v.version === a.version);
  ok('the heights are in the vertices of the baked ones alone', !('TERR_BAKED' in (t.defines || {})) && 'TERR_BAKED' in u.defines && 'TERR_BAKED' in v.defines && u.baked && v.baked && !t.baked && !('TERR_BAKED' in (a.defines || {})));
  ok('a baked one asks for its program by a name of its own', t.uuid === a.uuid && u.uuid !== b.uuid && v.uuid !== bakedTwin(a).uuid);
  ok('a batch’s says that it is one', renderer.properties.get(v).batching === true);
  let freed = 0; t.addEventListener('dispose', () => freed++); a.dispose(); ok('what listens to a twin does not listen to its material', freed === 0);
  ok('all twins are of one shape, and the materials keep theirs', sameShape(twin(a), twin(b)) && sameShape(bakedTwin(a), u) && sameShape(u, v) && sameShape(make(), make()) && sameShape(b, make()));
}
console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
