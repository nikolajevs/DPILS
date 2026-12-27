/* The runs of triangles that face one way (src/render/facing.mjs). Run by npm test. */
import assert from 'node:assert/strict';
import { FACE_RUN, faceRuns, facesAway } from '../src/render/facing.mjs';

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, span = (a, b) => a + (b - a) * rnd();
// a house turned by a: boxes from its one end to the other, as a builder draws them, and round things
function house(boxes, balls) {
  const P = [], ix = [], a = span(0, 6.3), c = Math.cos(a), s = Math.sin(a), at = (x, y, z) => { P.push(1200 + x * c - z * s, 90 + y, -700 + x * s + z * c); return P.length / 3 - 1; };
  const quad = (...q) => { const [i, j, k, l] = q.map(p => at(...p)); ix.push(i, j, k, i, k, l); };
  for (let n = 0; n < boxes; n++) {
    const x = -20 + 40 * (n + rnd()) / boxes, y = span(0, 12), z = span(-8, 8), X = x + span(0.1, 3), Y = y + span(0.1, 2), Z = z + span(0.1, 3);
    quad([x, y, z], [x, Y, z], [X, Y, z], [X, y, z]); quad([x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]); quad([x, y, z], [x, y, Z], [x, Y, Z], [x, Y, z]);
    quad([X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]); quad([x, Y, z], [x, Y, Z], [X, Y, Z], [X, Y, z]); quad([x, y, z], [X, y, z], [X, y, Z], [x, y, Z]);
  }
  for (let n = 0; n < balls; n++) {
    const x = span(-20, 20), y = span(0, 12), z = span(-8, 8), r = span(0.05, 0.6), p = (i, j) => [x + r * Math.sin(i * Math.PI / 6) * Math.cos(j * Math.PI / 5), y + r * Math.cos(i * Math.PI / 6), z + r * Math.sin(i * Math.PI / 6) * Math.sin(j * Math.PI / 5)];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 10; j++) quad(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j));   // at the poles: triangles of no size
  }
  return [Float32Array.from(P), Uint16Array.from(ix)];
}
// how far the eye stands before the plane of the triangle at j, metres
function before(P, ix, j, [x, y, z]) {
  const [a, b, c] = [0, 1, 2].map(e => [0, 1, 2].map(k => P[3 * ix[j + e] + k])), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
  return l < 1e-9 ? -1 : ((x - a[0]) * n[0] + (y - a[1]) * n[1] + (z - a[2]) * n[2]) / l;
}
const triples = ix => { const o = []; for (let j = 0; j < ix.length; j += 3) o.push(ix[j] + ' ' + ix[j + 1] + ' ' + ix[j + 2]); return o; };

let all = 0, front = 0, drawn = 0, wide = 0;
for (let n = 0; n < 30; n++) {
  const [P, ix] = house(120, 6), was = triples(ix), { at, cone } = faceRuns(P, ix), now = triples(ix);
  assert.deepEqual([...now].sort(), [...was].sort(), 'the same triangles, each with its corners in their order');
  assert.equal(at[0], 0); assert.equal(at[at.length - 1], ix.length); assert.equal(cone.length, 9 * (at.length - 1));
  for (let r = 1; r < at.length; r++) assert.ok(at[r] > at[r - 1] && at[r] - at[r - 1] <= 3 * FACE_RUN && at[r] % 3 === 0);
  const twice = ix.slice(); faceRuns(P, twice); assert.deepEqual(twice, ix, 'what is in order stays as it is');
  for (let e = 0; e < 40; e++) {
    const eye = e < 10 ? [1200 + span(-15, 15), 90 + span(0, 12), -700 + span(-15, 15)] : [1200 + span(-150, 150), 90 + span(-3, 30), -700 + span(-150, 150)];
    for (let r = 0; r + 1 < at.length; r++) {
      const away = facesAway(cone, 9 * r, ...eye), near = eye.map(() => span(-0.4, 0.4)), about = facesAway(cone, 9 * r, ...eye.map((v, k) => v + near[k]), 0.75);   // about: asked of an eye less than 0.75 m from this one (src/render/kept.js)
      if (about) wide += (at[r + 1] - at[r]) / 3;
      for (let j = at[r]; j < at[r + 1]; j += 3) { const d = before(P, ix, j, eye); all++; if (d > 0) front++; if (!away) drawn++; else assert.ok(d < 0.001, 'a triangle that shows its front was left out: ' + d); if (about) assert.ok(d < 0.001, 'left out for an eye near by, but it shows its front: ' + d); }
    }
  }
}
assert.ok(drawn < 0.75 * all, `what faces away is mostly left out: ${drawn} of ${all} drawn, ${front} show their front`);
assert.ok(all - wide < 1.1 * drawn, `and nearly as much for all the eyes round one: ${all - wide} drawn, ${drawn} for one`);
console.log(`facing: ok (${Math.round(100 * front / all)} % show their front, ${Math.round(100 * drawn / all)} % drawn)`);
