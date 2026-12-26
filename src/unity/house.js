import { STATE } from '../core/state.js';
import { GB } from '../core/geometry.js';
import { topSet, wallSegment } from '../buildings/roofs.js';
import { glazing } from '../buildings/house-draw.js';
import { OPEN_R } from '../render/materials.js';
import { levelled } from '../world/terrain.js';
import { SPECK, lazyLod, speck } from '../landmarks/lazy-tiles.js';
import { lmW } from '../landmarks/frame.mjs';
import { F, FRONT, doors, holds, ramps, rooms, stops, stuff, treads, wins, world } from './plan.mjs';
import { LAMP, door1, lightOf, pictures, shell, steps, window1 } from './draw.js';
import { BANDS, EXTRA, NOTE, few, flight, posts, theatre } from './grand.js';
import { DRAW, furnishing } from './furniture.js';
import { Pen } from './pen.js';
import { roomMaterial } from './surface.js';

/* ---------- Vienības nams open on the page ----------
   Its plan (plan.mjs) taken by the walk, the shots and the drawing: b its record in BLD (src/landmarks/open-hand.js). The rooms
   are drawn near the eye only (lazy-tiles.js), by the parts of the house: their walls, windows and lamps as far as the
   glass of the facade is open (OPEN_R), what stands in them nearer. */
const FIT = 75, TILES = { shells: [], things: [] }; let MAT = null;
const at = (r, u, v, y) => y > r.y0 - 0.6 && y < r.y1 && r.parts.some(a => holds(a, u, v)), roomAt = (u, v, y) => { for (const r of rooms.values()) if (at(r, u, v, y)) return r; return null; };
// the parts of the house, each a tile: the portico with its foyers, the theatre, the wing of the concert hall, and so on round the courtyard
const partOf = r => { const a = r.parts[0], u = (a.u0 + a.u1) / 2, v = (a.v0 + a.v1) / 2; return u < 12.7 || r.id === 'stN' || r.id === 'stS' ? 0 : u < 57 && v > -3 && v < 30.9 && (u < 48 || v > 2) && r.id !== 'dress' && r.id !== 'dress2' ? 1 : v < 2 ? u < 49 ? 2 : 3 : u > 73 ? 4 : u < 39.5 && v > 31 ? 6 : 5; };
const middle = o => (o.u != null && o.v != null ? [o.u, o.v, o.y ?? o.y0] : o.ring ? [(o.ring[0][0] + o.ring[2][0]) / 2, o.ring[0][1] + 0.4, o.y1] : o.P ? [o.P[0][0] - 0.3, o.P[0][1] + 0.05, o.y1 - 0.4] : o.spans ? [36.5, 15, o.y0] : o.at ? [o.at, (o.a + o.b) / 2, o.y0] : [((o.u0 ?? o.u) + (o.u1 ?? o.u)) / 2, ((o.v0 ?? o.v) + (o.v1 ?? o.v)) / 2, o.y0 ?? o.y]);
const ROOM = { curtain: 'stage', fly: 'stage', balcony: 'hall', forestage: 'hall', truss: 'media', gallery: 'concert', column: 'concert', ochre: 'concert', barre: 'dance' };

function sort() {
  const parts = Array.from({ length: 7 }, () => []), of = new Map([...rooms.values()].map(r => [r.id, { r, wins: [], doors: [], notes: [], things: [], ramps: [], few: [] }]));
  for (const r of rooms.values()) parts[partOf(r)].push(of.get(r.id)); for (const w of wins) if (w.room) of.get(w.room).wins.push(w);
  for (const d of doors) { const X = s => (d.ax === 'u' ? [s, d.c] : [d.c, s]), q = d.out > 0 ? null : roomAt(...X(d.hi + 0.1), d.y0 + 1), p = d.out < 0 ? null : roomAt(...X(d.lo - 0.1), d.y0 + 1), own = p || q; if (own) of.get(own.id).doors.push({ d, p, q }); }
  for (const o of stuff) { const id = o.type === 'parapet' ? (o.look === 'theatre' ? 'hall' : 'concert') : ROOM[o.type], r = id ? rooms.get(id) : roomAt(...middle(o).map((x, i) => (i === 2 ? x + 0.3 : x))); if (r) of.get(r.id)[DRAW[o.type] || o.type === 'seats' ? 'things' : 'notes'].push(o); else if (o.type !== 'forestage' && !(o.y > 11)) console.warn('Vienības nams: nowhere to put', o.type, o.u, o.v); }
  for (const s of ramps) if (s.steps && !s.stair) of.get(roomAt((s.u0 + s.u1) / 2, (s.v0 + s.v1) / 2, s.y0 + 0.5).id).ramps.push(s);
  for (const t of few) { const r = roomAt((t.u0 + t.u1) / 2, (t.v0 + t.v1) / 2, t.y0 + 0.5); if (r) of.get(r.id).few.push(t); }
  for (const list of parts) {
    const P = list.flatMap(e => e.r.parts.flatMap(a => a.ring.map(([u, v]) => lmW(F, u, v)))), x = P.map(p => p[0]), z = P.map(p => p[1]), x0 = Math.min(...x), z0 = Math.min(...z), s = Math.max(Math.max(...x) - x0, Math.max(...z) - z0);
    TILES.shells.push({ x0, z0, s, list, m: null }); TILES.things.push({ x0, z0, s, list, m: null });
  }
}
const LIGHTS = new Map(), light = r => { let l = LIGHTS.get(r.id); if (!l) LIGHTS.set(r.id, l = lightOf(r, EXTRA[r.id])); return l; };
const PIECE = 24000, meshOf = B => { const m = B.take(MAT); if (m) { m.name = 'unity-room'; m.castShadow = m.receiveShadow = true; m.userData.noProbe = true; } return m; };
// goes on with the drawing it in steps, the ground taken out of the heights: a step leaves STATE.GBC as it found it
const LEVEL = levelled(0);
function* within(it) { for (;;) { const was = STATE.GBC; STATE.GBC = LEVEL; let d; try { d = it.next(); } finally { STATE.GBC = was; } if (d.done) return; yield; } }
function* drawShell(P, panes, e) {
  const { r } = e, l = light(r), hall = r.id === 'hall'; yield* shell(P, r, l, { bands: BANDS[r.id], noFloor: hall, bare: hall || r.id === 'stage' });
  if (hall) { theatre(P, l); yield; }
  for (const w of e.wins) { window1(P, panes, r, l, w); yield; }
  for (const { d, p, q } of e.doors) { door1(P, panes, d, s => light(s > 0 ? q || p : p || q)); yield; }
  if (r.stairs) { steps(P, r, l); yield; } P.room(l); for (const s of e.ramps) flight(P, s); posts(P, l, e.few); yield;
  for (const o of e.notes) { NOTE[o.type](P, l, o); P.free(); yield; }
  P.room(l); P.free(); for (const q of l.lamps) if (q.kind) { P.small(q.p[0], q.p[1], q.p[2] - 0.6, 1); P.cube = P.cube.map(([a, b]) => [a, Math.min(b, 1.6) + 0.5]); LAMP[q.kind](P, ...q.p, q.top, q); P.free(); } yield;
}
function* drawThings(P, panes, e) { const l = light(e.r); let n = 0; P.room(l); yield* pictures(P, e.r, l); P.room(l); for (const o of e.things) { P.light = l; P.B.A[2] = l.warm; furnishing(P, o); if (++n % 4 === 0) yield; } }
const drawn = draw => function* (t) {
  const B = new GB(true, true), panes = new GB(true, true), P = new Pen(B);
  for (const e of t.list) for (const it = within(draw(P, panes, e)); !it.next().done;) { if (B.v > PIECE) yield meshOf(B); else yield; }
  yield meshOf(B); yield glazing(panes);
};
const build = { shells: drawn(drawShell), things: drawn(drawThings) };
function unityLod(x, z, y) {
  if (!TILES.shells.length) return;
  lazyLod(TILES.shells, x, z, y, OPEN_R + 8, build.shells, { soon: OPEN_R, margin: 60, keep: 80, reach: 0 }); lazyLod(TILES.things, x, z, y, FIT, build.things, { soon: 40, margin: 40, keep: 80, reach: 0 });
}

function openUnity(plan, b) {
  b.wh = plan.wh(); b.top = plan.h;
  for (const s of stops()) wallSegment(...s);
  // the stairs of the portico and the steps before the doors
  const r = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => lmW(F, u, v));
  for (let k = 0; k < FRONT.n; k++) topSet(r(FRONT.u0 + FRONT.run * k, 0.02, FRONT.v0, FRONT.v1), FRONT.rise * (k + 1));
  for (const t of treads) topSet(world(t.ring), t.y);
  sort();
}
// with the load: a speck of the material, so that its programs are there before the first room
function finishUnity() {
  MAT = roomMaterial(); if (!TILES.shells.length) return; const B = new GB(true, true), was = STATE.GBC; STATE.GBC = null; const v = SPECK.map(p => B.vert(...p, 0, 1, 0, [128, 128, 128], 0, 0, 0, 0, 0)); B.tri(v[0], v[2], v[1]); B.tri(v[0], v[3], v[2]); speck(meshOf(B)); STATE.GBC = was;
}

export { TILES, build, finishUnity, openUnity, unityLod };
