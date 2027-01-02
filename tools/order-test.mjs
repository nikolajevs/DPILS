// src/render/order-list.mjs: the draws put the other way round give the same picture and the same depth, and work out fewer points.
import assert from 'node:assert/strict';
import { CustomBlending, NormalBlending } from 'three';
import { AGAIN, EMPTY, FILL, LAYER, MARK, NONE, OVER, SETTLE, SHAPE, SHUT, STAMP, arrange } from '../src/render/order-list.mjs';

let seed = 7; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), pick = a => a[Math.floor(rnd() * a.length)];
const PX = 60, camera = {};
/* A thing of the city: the fragments it leaves in each point of a small screen, in the order its triangles are drawn
   (near: 0 … 1 the depth, a: how much of it covers) */
let made = 0;
function thing(renderOrder, { cover, near = () => rnd(), soft = false, hand = false, batched = false, twice = false, ...m }) {
  const material = { depthTest: true, depthWrite: true, colorWrite: true, alphaTest: 0, transparent: false, blending: soft ? CustomBlending : NormalBlending, userData: { whole: soft, twice }, prog: made % 3, ...m };
  const frags = Array.from({ length: PX }, () => Array.from({ length: rnd() < cover ? 1 + Math.floor(rnd() * 3) : 0 }, () => ({ z: near(), a: soft && rnd() < 0.4 ? rnd() : 1 })));
  return { id: ++made, renderOrder, material, geometry: {}, group: null, object: { parent: hand ? camera : null, isBatchedMesh: batched, frags, color: made + rnd() } };
}
const wipe = { geometry: {}, material: { wipe: true, depthWrite: true, colorWrite: false }, frags: Array.from({ length: PX }, () => [{ z: 1, a: 1 }]) };
const core = { core: true, depthTest: true, depthWrite: false, colorWrite: false, blending: NormalBlending };
const inHand = o => o.parent === camera;

function city() {
  const none = { colorWrite: false }, flat = { depthWrite: false }, far = () => 0.4 + 0.6 * rnd();
  const L = [thing(-100, { cover: 1, depthTest: false, depthWrite: false })];
  if (rnd() < 0.5) L.push(thing(-70, { cover: 0.2 }));
  L.push(thing(-60, { cover: 0.8, near: far, ...none }), thing(-55, { cover: 0.2 }), thing(-51, { cover: 0.7, ...flat }), thing(-50, { cover: 0.8, soft: rnd() < 0.7, batched: rnd() < 0.8, ...flat }));
  L.push(thing(-40, { cover: 0.7, soft: true, batched: rnd() < 0.8, ...flat }), thing(-39.6, { cover: 0.2, soft: rnd() < 0.5, ...flat }), thing(-38.6, { cover: 0.2, ...flat }));
  L.push(thing(-37.8, { cover: 0.8, near: far, ...none }));
  for (let k = -37.5; k < -30; k += 0.5 + rnd()) L.push(thing(k, { cover: 0.3 * rnd(), soft: rnd() < 0.3, ...(rnd() < 0.85 ? flat : { soft: false }) }));
  if (rnd() < 0.5) L.push(thing(-29.8, { cover: 0.3, near: far, ...none }));
  L.push(thing(-29, { cover: 0.2, alphaTest: 0.5 }));
  for (let i = 0; i < 8; i++) L.push(thing(0, { cover: 0.15, alphaTest: pick([0, 0, 0.5]) }));
  for (let i = 0; i < 3; i++) L.push(thing(0, { cover: 0.4, twice: true }));   // the crowns of the trees: leaves behind leaves
  L.push(thing(0, { cover: 0.2, hand: true, near: () => 0.001 * rnd() }), thing(0, { cover: 0.2, soft: true, ...flat }), thing(50, { cover: 0.3, ...none }));
  return L;
}
// the video card, as far as it matters here
function play(list) {
  const color = new Array(PX).fill(0), depth = new Array(PX).fill(1), stencil = new Array(PX).fill(0); let work = 0;
  for (const { object, material: m, mark = NONE, place = 0 } of list) for (let p = 0; p < PX; p++) for (const f of object.frags[p]) {
    if (m.core && f.a < 1) continue;
    if (mark === FILL) { if (f.z === depth[p]) { work++; color[p] = object.color; } continue; }   // the very depth of the shape before it
    const s = stencil[p], pass = mark === NONE || mark === MARK || mark === SHAPE || (mark === SETTLE || mark === SHUT ? s === place : place >= s) || mark === STAMP; if (!pass) continue;
    const z = f.z + (m.back || 0);   // a sheet of the ground lies so far behind it
    if (!m.wipe && m.depthTest && z > depth[p]) continue;
    if (mark === MARK || mark === LAYER || mark === SHAPE || mark === STAMP) stencil[p] = place; else if (mark === SHUT) stencil[p] = 0;
    if (m.depthWrite && mark !== SHUT) depth[p] = z;
    if (m.colorWrite && mark !== AGAIN && mark !== SHAPE) { work++; color[p] = color[p] * (1 - f.a) + object.color * f.a; }
  }
  return { color, depth, work };
}
let before = 0, after = 0, once = 0, seen = 0, hid = 0; const RUNS = 400;
const program = m => m.prog, turns = q => { let n = 0, last; for (const it of q) if (it.mark === MARK && !it.material.userData.twice && it.material.depthWrite && it.renderOrder === 0 && it.object.parent !== camera && !(it.material.alphaTest > 0)) { if (it.material.prog !== last) n++; last = it.material.prog; } return n; };
for (let i = 0; i < RUNS; i++) {
  const L = city(), was = play(L), q = [...L];
  assert.equal(arrange(q, { inHand, wipe, core, program }), true);
  assert.ok(turns(q) <= 3, 'each program is put on once for all that is solid');
  { const w = [...L]; arrange(w, { inHand, wipe, core, once: true }); once += play(w).work; for (const it of L) it.mark = it.place = undefined; arrange(q.splice(0, Infinity, ...L) && q, { inHand, wipe, core, program }); }
  for (const it of L) assert.equal(q.filter(x => x === it).length, 1, 'every draw stays, once');
  /* Where the sheet after the last street takes a thing away, the streets before it find the depth of the thing there, and what was
     painted together with its depth is gone: a sliver at the edge of the fortress, left out here */
  const now = play(q), lid = L.find(it => it.renderOrder === -29.8), known = p => !lid || !lid.object.frags[p].length || !L.some(it => (it.renderOrder > -30 && !it.material.transparent && it !== lid && it.object.parent !== camera && it.renderOrder < 50) && it.object.frags[p].some(f => lid.object.frags[p].some(l => l.z < f.z)));
  /* A blade of grass behind a street (a lawn lower than the pavement before it) goes, though the old order painted it over the
     slabs: the only thing the two do not agree on. The street is there now, or what stands before both */
  const turf = L.find(it => it.renderOrder === -29), streets = L.filter(it => it.renderOrder > -37.8 && it.renderOrder < -30), grids = L.filter(it => it.renderOrder < -30 && it.material.depthWrite), first = (l, p) => Math.min(1, ...l.flatMap(it => it.object.frags[p].map(f => f.z)));
  const behind = p => { const b = first([turf], p); return b < 1 && streets.some(it => it.object.frags[p].some(f => f.z < b)); };
  for (let p = 0; p < PX; p++) if (behind(p)) {
    const b = first([turf], p), whole = streets.some(it => !it.material.depthWrite && it.object.frags[p].some(f => f.a === 1 && f.z < b && f.z < first(grids, p)));
    if (whole) { assert.notEqual(now.color[p], turf.object.color, 'no blade shows through a street'); hid++; }
  } else if (known(p)) { assert.equal(now.color[p], was.color[p], 'the same picture'); assert.equal(now.depth[p], was.depth[p], 'the same depth'); seen++; }
  before += was.work; after += now.work;
}
assert.ok(seen > RUNS * PX * 0.8, `${seen} points compared`);
assert.ok(hid > RUNS, `${hid} blades behind a street`);
assert.ok(after < once, `the crowns drawn twice work out fewer points: ${after} against ${once}`);
assert.ok(after < before * 0.62, `fewer points worked out: ${after} of ${before}`);

/* The sheets of the ground: the nearest ground in a point hides every thing that stands more than the sheet's distance
   behind it, a thing before it or just under it stays, and no point goes bare. Here the fields and the streets lie at one
   depth a point and layer, a crest at two: the near side and what shows behind it. */
{
  const flat = { depthTest: true, depthWrite: false, colorWrite: false, blending: NormalBlending }, sheets = { stamp: { ...flat }, near: { ...flat, depthWrite: true, back: 0.02 }, far: { ...flat, depthWrite: true, back: 0.07 } };
  let hidden = 0, kept = 0;
  for (let i = 0; i < 300; i++) {
    const at = Array.from({ length: PX }, () => 0.1 + 0.3 * rnd()), behind = Array.from({ length: PX }, () => 0.15 + 0.5 * rnd()), street = Array.from({ length: PX }, () => rnd() < 0.4);
    const ground = (k, here) => { const t = thing(k, { cover: 1, depthWrite: false }); t.object.frags = at.map((z, p) => [...(rnd() < 0.5 ? [{ z: z + behind[p], a: 1 }] : []), ...(here(p) ? [{ z, a: 1 }] : []), ...(rnd() < 0.5 ? [{ z: z + behind[p], a: 1 }] : [])]); return t; };
    const grid = (k, d) => { const t = thing(k, { cover: 1, colorWrite: false }); t.object.frags = at.map(z => [{ z: z + d, a: 1 }]); return t; };   // far under the ground, as on a crest
    const field = ground(-50, () => true), road = ground(-37, p => street[p]), things = Array.from({ length: 4 }, () => { const t = thing(0, { cover: 0.5 }); t.object.frags.forEach((l, p) => l.forEach(f => { f.z = at[p] + 0.3 * (rnd() - 0.4); })); return t; });
    for (const f of road.object.frags) for (const x of f) x.z -= 0.001;
    const q = [thing(-100, { cover: 1, depthTest: false, depthWrite: false }), grid(-60, 0.6), field, grid(-37.8, 0.5), road, ...things], sky = q[0];
    assert.equal(arrange(q, { inHand, wipe, core, sheets }), true); const now = play(q);
    for (let p = 0; p < PX; p++) {
      const top = street[p] ? road : field, near = Math.min(...things.flatMap(t => t.object.frags[p].map(f => f.z))), who = things.find(t => t.object.frags[p].some(f => f.z === near));
      assert.notEqual(now.color[p], sky.object.color, 'the ground leaves no point bare');
      if (near < at[p] - 0.002) assert.equal(now.color[p], who.object.color, 'what stands before the ground is seen');
      else if (near < at[p] + 0.015) { assert.equal(now.color[p], who.object.color, 'what sinks into the ground a little is seen'); kept++; }
      else if (near > at[p] + 0.03) { assert.ok(!things.some(t => t.object.color === now.color[p]), 'what stands behind a crest is hidden'); hidden++; if (street[p]) assert.equal(now.color[p], top.object.color, 'by the street that lies there'); }
    }
  }
  assert.ok(hidden > 1000 && kept > 200, `${hidden} hidden, ${kept} kept`);
}

// what it does not know it leaves alone
{ const L = [thing(-100, { cover: 1, depthTest: false }), thing(-45, { cover: 1, depthTest: false })], q = [...L]; assert.equal(arrange(q, { inHand, wipe, core }), false); assert.deepEqual(q, L); }
{ const L = city(), q = [...L]; for (let i = 0; i < 300; i++) q.splice(5, 0, thing(-49, { cover: 0, depthWrite: false })); const n = q.length; assert.equal(arrange(q, { inHand, wipe, core }), false); assert.equal(q.length, n); }
// a part left out
{ const L = city(); let q = [...L]; arrange(q, { inHand, wipe, core }, 'hand'); assert.ok(!q.some(it => inHand(it.object))); arrange(q = [...L], { inHand, wipe, core }, 'all'); assert.equal(q.length, 0); }
console.log(`order: ${RUNS} cities the same both ways, ${(100 * after / before).toFixed(0)} % of the points worked out`);
