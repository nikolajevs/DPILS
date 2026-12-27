/* Every kind of material in the models of the cars is among those made while the city loads (src/game/car-looks.mjs): one that is not
   is compiled in the middle of a fight. Run: node tools/car-looks-test.mjs */
import assert from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { BODY, SHEER, lookOf } from '../src/game/car-looks.mjs';

const dir = new URL('../models/', import.meta.url), seen = { body: new Set(), sheer: new Set() }; let files = 0;
for (const f of readdirSync(dir).filter(f => /^car_.*\.glb$/.test(f))) {
  const b = readFileSync(new URL(f, dir)), glb = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))); files++;
  for (const mesh of glb.meshes) for (const p of mesh.primitives) {
    const { look, sheer } = lookOf(glb.materials[p.material]); seen[sheer ? 'sheer' : 'body'].add(look);
    assert.ok((sheer ? SHEER : BODY).includes(look), `${f}: a material «${look}»${sheer ? ' (glass)' : ''} is not in src/game/car-looks.mjs`);
    assert.ok(p.attributes.NORMAL !== undefined && !p.attributes.TANGENT && !p.attributes.COLOR_0, `${f}: no normals, tangents or colours of its own make another program`);
  }
}
assert.ok(files >= 9, 'the models are found');
assert.deepStrictEqual(BODY.filter(l => !seen.body.has(l)), [], 'no kind that no car has');
assert.deepStrictEqual(SHEER.filter(l => !seen.sheer.has(l)), [], 'no kind of glass that no car has');
console.log(`car looks: ok (${files} models, ${seen.body.size} kinds and ${seen.sheer.size} of glass)`);
