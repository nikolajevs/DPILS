import { renderer } from './renderer.js';
import { places } from './texture-places.mjs';

/* ---------- a picture stays where it was put ----------
   A video card has 16 places for pictures. For each draw three fills them from the first on, in the order the program
   names its samplers, so the same picture stands on place 2 for one material and on place 5 for the next: the glow of the
   lamps, the reflections of the city and the table of the shine, which every lit material reads, were put down anew at
   almost every one of the 160 draws of a frame. Half of all the calls to WebGL of a frame were that (860 of 1630 by
   Unity Square, 2026-12-27), and on a phone the calls hold the frame (docs/mobile/findings.md, «Пятый замер»).

   Here each picture that many materials share has a place of its own (HOME, src/render/texture-places.mjs), the same in every program; the others take
   what is free from the first place on. three asks for a place through one function (allocateTextureUnit), so it is told
   the place there, and all else goes on as before: a picture that already stands on its place is not put down again.
   The numbers of the places are written into a program once, at its first draw. A program whose pictures do not fit so
   stays as three has it.

   An array of numbers (the beam of a car's lamps, src/game/car-lights.js) three sends to every program every time: here
   only when it has changed since that program got it.
   __city.UNITS.off = true: three's own way (to compare). */
const UNITS = { off: false };
const SAMPLERS = new Set([0x8b5e, 0x8b5f, 0x8b60, 0x8b62, 0x8d66, 0x8dc1, 0x8dc4, 0x8dc5, 0x8dca, 0x8dcb, 0x8dcc, 0x8dcf, 0x8dd2, 0x8dd3, 0x8dd4, 0x8dd7]);
const FLOATS = new Set([0x1406, 0x8b50, 0x8b51, 0x8b52, 0x8b5c]);   // float, vec2 … vec4, mat4

let at = -1, textures = null;   // the next place to give out (−1: three counts itself); three's textures, told by us
function listen(t) { const count = t.allocateTextureUnit; t.allocateTextureUnit = () => (at < 0 ? count() : at++); textures = t; }
function put(gl, v, t) {
  if (UNITS.off) { this.own(gl, v, t); return; }
  if (t !== textures) listen(t);   // a new one after the picture was lost (context-loss.js)
  at = this.unit; try { this.own(gl, v, t); } finally { at = -1; }
}
// the numbers of an array of matrices, of vectors, a plain array: a loop for each kind, quick because it sees one kind only
function sendMatrices(gl, v, t) {
  const { sent } = this; let k = 0, same = !UNITS.off;
  for (let j = 0; j < v.length; j++) { const e = v[j].elements; for (let i = 0; i < e.length; i++, k++) if (sent[k] !== e[i]) { sent[k] = e[i]; same = false; } }
  if (!same) this.own(gl, v, t);
}
function sendVectors(gl, v, t) {
  const { sent } = this; let k = 0, same = !UNITS.off;
  for (let j = 0; j < v.length; j++, k += 4) {
    const { x, y, z = 0, w = 0 } = v[j];
    if (sent[k] !== x || sent[k + 1] !== y || sent[k + 2] !== z || sent[k + 3] !== w) { sent[k] = x; sent[k + 1] = y; sent[k + 2] = z; sent[k + 3] = w; same = false; }
  }
  if (!same) this.own(gl, v, t);
}
function sendNumbers(gl, v, t) {
  const { sent } = this; let same = !UNITS.off;
  for (let k = 0; k < v.length; k++) if (sent[k] !== v[k]) { sent[k] = v[k]; same = false; }
  if (!same) this.own(gl, v, t);
}
// which of them is known at its first value; what is neither (colours) three sends as before
function send(gl, v, t) {
  const a = v[0], n = typeof a === 'number' ? v.length : !a ? 0 : a.elements ? v.length * a.elements.length : a.x !== undefined ? 4 * v.length : 0;
  this.sent = new Float64Array(n).fill(NaN);
  this.setValue = !n ? this.own : typeof a === 'number' ? sendNumbers : a.elements ? sendMatrices : sendVectors;
  this.setValue(gl, v, t);
}
const flat = seq => seq.flatMap(u => (u.seq ? flat(u.seq) : [u]));
function settle(uniforms) {
  const all = flat(uniforms.seq), P = places(all.filter(u => SAMPLERS.has(u.type)), renderer.capabilities.maxTextures);
  if (P) for (const [u, unit] of P) { u.unit = unit; u.own = u.setValue; u.setValue = put; }
  for (const u of all) if (u.size && FLOATS.has(u.type)) { u.own = u.setValue; u.setValue = send; }
}
// before a frame: the programs that have come since the last one are met at their first use, which is when three reads what they hold
const met = new WeakSet();
function unitsFrame() {
  for (const p of renderer.info.programs) {
    if (met.has(p)) continue; met.add(p); const read = p.getUniforms;
    p.getUniforms = function () { const u = read.call(p); p.getUniforms = read; settle(u); return u; };
  }
}

export { UNITS, unitsFrame };
