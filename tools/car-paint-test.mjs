/* The colours of the cars of the city (src/game/car-paints.mjs), no browser needed: node tools/car-paint-test.mjs */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { CARS } from '../server/combat.mjs';
import { KINDS, cityPlaces } from '../server/city-cars.mjs';
import { CITY_ID } from '../server/vehicles.mjs';
import { PAINTS, paintOf, tintOf } from '../src/game/car-paints.mjs';
import { farWork } from '../src/game/far-work.mjs';

const finder = readFileSync(new URL('./city-cars-page.mjs', import.meta.url), 'utf8').match(/export const KINDS = (\[[^\]]*\])/)[1];
assert.deepStrictEqual(KINDS, JSON.parse(finder.replaceAll("'", '"')), 'the server and the finder of the places number the kinds alike');
assert.deepStrictEqual([...KINDS].sort(), Object.keys(PAINTS).sort(), 'every kind of the city has its colours');
for (const kind of KINDS) {
  // what of the model is paint is told by its file (tools/car-paint.mjs)
  const b = readFileSync(new URL('../' + CARS.find(c => c.key === kind).file, import.meta.url)), glb = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
  const m = glb.materials.filter(m => m.extras?.paint); assert.equal(m.length, 1, `${kind}: one material bears the paint: node tools/car-paint.mjs`);
  const p = m[0].pbrMetallicRoughness, base = m[0].extras.paint;
  assert.ok(p.baseColorTexture && p.metallicRoughnessTexture && !m[0].occlusionTexture && !p.baseColorFactor && (p.metallicFactor ?? 1) === 1, `${kind}: its red channel is the paint's alone, the material itself is white`);
  PAINTS[kind].forEach(([, to], i) => { if (!to) return; const { tint, metal } = tintOf(kind, i, base); assert.ok(tint.every(v => v > 0 && v < 150) && metal >= 0 && metal <= 1, `${kind} ${to}`); assert.ok(tint.some(v => Math.abs(v - 1) > 0.02), 'white would be taken for the model itself'); });
}
const met = {}; cityPlaces().forEach((c, i) => { const s = met[c.kind] ||= new Map(), k = paintOf(CITY_ID + i, c.kind); s.set(k, (s.get(k) || 0) + 1); });
for (const kind of KINDS) { const n = [...met[kind].values()], all = n.reduce((a, b) => a + b); assert.ok(n.length >= Math.min(6, PAINTS[kind].length) && Math.max(...n) < all * 0.45, `${kind}: many colours, none over all: ${n}`); }
assert.equal(paintOf(7, 'car_vaz2107'), -1, 'a car of a garage keeps the colour of its model'); assert.equal(paintOf(CITY_ID + 3, 'car_e60'), -1);

// the far models of the light page know the share of paint in a vertex
const map = (r, g, b) => ({ d: Uint8Array.from([r, g, b, 255]), size: 1, uv: 'uv', m: [1, 0, 0, 0, 1, 0, 0, 0, 1] }), I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const part = paint => ({ p: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0), n: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1), m: I, nm: [1, 0, 0, 0, 1, 0, 0, 0, 1], index: null, uv: { uv: new Float32Array(6) }, maps: { c: map(80, 80, 80), r: map(255, 90, 40) }, col: [1, 1, 1], glow: [0, 0, 0], rough: 1, metal: 1, spec: 1, ao: 1, rm: true, mm: true, paint, cut: 0, opacity: 1, bone: -1 });
for (const [paint, want] of [[true, 127], [false, 0]]) { const [a] = farWork({ cells: [0.1], unit: 1, skinned: false, parts: [part(paint)] }); assert.deepStrictEqual([a.normal[3], a.normal[7], a.normal[11]], [want, want, want]); }
console.log('car paint: ok, ' + KINDS.map(k => `${met[k].size} colours of ${k.slice(4)}`).join(', '));
