import { renderer } from './renderer.js';

/* ---------- a program is told only what has changed ----------
   At each change of program three goes through all the uniforms of the material, 35 to 65 of them, down to every colour of
   every lamp, and holds each against what the program got last. Nearly none has changed: the terrain, the fog, the lamps, the
   sun and its shadow maps are the same for the whole city, and most of them for many frames. It was a third of what the draws
   cost the processor (1.5 ms of 4.2, Unity Square at 1920 × 912, 2026-12-27).

   What the whole city shares (SHARED, by the name in the shader) is held against its last values once for each picture, not
   once for each program: a value that has changed gets the next number (stamp), and a program that has that number already
   is passed by. The pictures (samplers) go on as before, for another program may have put its own in their place, and so do
   the few numbers of the material itself.
   three keeps the list of the uniforms of a material (uniformsList) and calls setValue of each: here the list is one thing
   that does it all. When three makes the list anew, for another program, it is met again before the next picture; till
   then three does it its own way, which only sends more.
   Of the lit materials only. What is SHARED may change between two pictures or while the shadows of one are drawn, but not
   between two draws: then it has no place here. __city.UPLOADS.off = true: three's own way (to compare). */
const UPLOADS = { off: false, lists: 0, values: 0, sent: 0 };
// three fills one array of each for all the materials, and each material holds it in a holder of its own; the others have one holder (U, src/render/renderer.js)
const LIGHTS = new Set(['sunLights', 'sunLightShadows', 'pointLights', 'hemisphereLights', 'ambientLightColor', 'sunShadowMatrix', 'sunShadowCascade']);
const SHARED = new Set([...LIGHTS,
  'uLampGrid', 'uLampOn', 'uLampSec', 'uLampCars', 'uLampCarCount', 'uLampCarWalls', 'uLampTorch', 'uLampTorchCount', 'uLampTorchWalls', 'uShFade', 'uShCam', 'uShSunM', 'uShSun', 'uFogGlow', 'uFogSun', 'uMirFade', 'uSmoke',
  'uTerrA', 'uTerrB', 'uPatchS', 'uDetA', 'uDetB', 'uDetC', 'uDetE', 'uWet', 'uRainCover', 'uRainCoverY', ...Array.from({ length: 10 }, (_, i) => ['uPatchA' + i, 'uPatchB' + i]).flat()]);
const NUMBER = new Set([0x1406, 0x8b50, 0x8b51, 0x8b52, 0x8b5a, 0x8b5b, 0x8b5c, 0x1404, 0x8b53, 0x8b54, 0x8b55, 0x8b56, 0x1405]);   // float, vec2 … vec4, mat2 … mat4, int, ivec2 … ivec4, bool, uint
const numbers = u => (u.seq ? u.seq.every(numbers) : NUMBER.has(u.type));

/* a value of the city: v — what holds it, an object of its own or (the lights) the array three fills for all; was — its
   numbers, one after another; stamp — how often it has changed */
class Value {
  constructor(holder, v) { this.holder = holder; this.v = v; this.was = new Float64Array(16).fill(NaN); this.n = 0; this.stamp = 0; }
  look() { this.n = 0; this.new = false; this.walk(this.holder ? this.holder.value : this.v); if (this.new) this.stamp++; }
  num(x) { if (this.n === this.was.length) { const w = new Float64Array(2 * this.n).fill(NaN); w.set(this.was); this.was = w; } if (this.was[this.n] !== x) { this.was[this.n] = x; this.new = true; } this.n++; }
  walk(v) {
    if (typeof v !== 'object' || v === null) { this.num(+v); return; }
    if (v.elements) { for (const x of v.elements) this.num(x); return; }
    if (v.isColor) { this.num(v.r); this.num(v.g); this.num(v.b); return; }
    if (v.x !== undefined) { this.num(v.x); this.num(v.y); if (v.z !== undefined) this.num(v.z); if (v.w !== undefined) this.num(v.w); return; }
    if (Array.isArray(v) || ArrayBuffer.isView(v)) { this.num(v.length); for (let i = 0; i < v.length; i++) this.walk(v[i]); return; }
    for (const k in v) this.walk(v[k]);
  }
}
const values = [], known = new Map(), got = new WeakMap(); let looked = -1;   // got: a uniform of a program → what it was told last; looked: the picture the values were held against last
function valueOf(name, holder) {
  const light = LIGHTS.has(name), k = light ? holder.value : holder; let v = known.get(k);
  if (!v) { known.set(k, v = light ? new Value(null, k) : new Value(holder, null)); values.push(v); v.look(); UPLOADS.values++; }
  return v;
}
function gotOf(u) { let g = got.get(u); if (!g) got.set(u, g = { value: null, stamp: 0 }); return g; }

class All {   // in place of the whole list of a material
  constructor(list, uniforms) {
    this.id = list.find(u => uniforms[u.id].needsUpdate === undefined).id;   // three asks the holder of this one whether there is anything to send
    this.rest = []; this.holds = []; this.city = []; this.of = []; this.got = [];
    for (const u of list) { const h = uniforms[u.id]; if (SHARED.has(u.id) && numbers(u) && h.value !== null) { this.city.push(u); this.of.push(valueOf(u.id, h)); this.got.push(gotOf(u)); } else { this.rest.push(u); this.holds.push(h); } }
  }
  setValue(gl, _, textures) {
    const { rest, holds, city, of, got } = this, picture = renderer.info.render.frame;
    for (let i = 0; i < rest.length; i++) { const h = holds[i]; if (h.needsUpdate !== false) rest[i].setValue(gl, h.value, textures); }
    if (looked !== picture) { looked = picture; for (const v of values) v.look(); }
    for (let i = 0; i < city.length; i++) {
      const v = of[i], g = got[i]; if (g.value === v && g.stamp === v.stamp) continue;
      city[i].setValue(gl, v.holder ? v.holder.value : v.v, textures); g.value = v; g.stamp = v.stamp; UPLOADS.sent++;
    }
  }
}

// before the draws of a picture: the lists three has made since the last one. list: its draws
function meet(list) {
  let last = null;
  for (const it of list) {
    const m = it.material; if (m === last) continue; last = m; const p = renderer.properties.get(m), l = p.uniformsList;
    if (UPLOADS.off) { if (l && l[0] instanceof All) p.uniformsList = null; continue; }
    if (!l || !p.needsLights || l[0] instanceof All) continue;
    p.uniformsList = [new All(l, p.uniforms)]; UPLOADS.lists++;
  }
}

export { UPLOADS, meet };
