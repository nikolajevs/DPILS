import { NoBlending, NormalBlending } from 'three';

/* The order of the draws of src/render/order.js: takes the list of what is opaque as three sorted it (by renderOrder,
   the ground from the lowest layer up, then the houses), puts it the other way round where it stands and tells each draw
   what to do with the stencil. No WebGL here: tools/order-test.mjs plays the list through both ways. */
const NONE = 0;    // nothing
const MARK = 1;    // leaves its place there
const LAYER = 2;   // a layer of the ground: over what had a place before it, and leaves its own
const EMPTY = 3;   // the sky: where nobody left any (or a street was only announced: STAMP)
const AGAIN = 4;   // depth alone, once more, where nothing stands that had a place after this one
const OVER = 5;    // a layer blended over what is there: as LAYER, but it leaves nothing, all that comes after it lay over it before too
const SHUT = 6;    // depth alone: where a thing of this very place stands behind it, that thing and its place go
const SHAPE = 7;   // a crown: the depth and the place of its nearest leaves, no colour
const FILL = 8;    // and its colour, only where that depth is its own
const STAMP = 9;   // the place alone: a street is what is seen of the ground here
const SETTLE = 10; // depth alone, where that very place is

const TAKEN = 255, FIRST = 2, STREET = 1;                     // the places: the ground 2 … 254 (the grass between the fields and the streets, where there are any), all that comes after it 255; STREET: only till the ground is painted
const UPPER = -37.85, GROUND = -29.5, LAST = 49;  // renderOrder: the upper depth grid and what is tested against it from UPPER, the end of the ground, the helpers of the later passes (the depth of the water)
const MOST = [-50, -40];                          // the ground between the areas of the map and the areas (src/world/ground.js): each covers most of what lies under it

const hand = [], deep = [], upper = [], solid = [], pierced = [], blades = [], streets = [], fields = [], softStreets = [], softFields = [], cores = [], lids = [], late = [], crowns = [], grass = [];
const ALL = [hand, deep, upper, solid, pierced, blades, streets, fields, softStreets, softFields, cores, lids, late, crowns];
const extra = []; let n = 0, more = 0;
const blends = m => m.transparent || m.blending !== NormalBlending && m.blending !== NoBlending;
function put(q, object, geometry, material, group, mark, place) {   // one more draw than three asked for
  const c = extra[more++] ||= {}; c.object = object; c.geometry = geometry; c.material = material; c.group = group; c.mark = mark; c.place = place; q[n++] = c;
}
const again = (q, list, place) => { for (const it of list) put(q, it.object, it.geometry, it.material, it.group, AGAIN, place); };

/* A program put on again costs the processor twice what another material of the same one does (21 and 10 µs a call, 3 the same
   material once more: three hands the program the camera, the lights and every picture anew), and three sorts by the number of the material: the
   flowers of a park went out as twenty changes among four programs. What is solid may go in any order, the depth sorts it
   out: the programs go in the order they first come, each with all it draws. */
const ranks = new Map();
function byProgram(a, program) {
  ranks.clear(); let last = null, rank = 0, sorted = true;
  for (const it of a) {
    if (it.material !== last) { last = it.material; const p = program(last), r = ranks.get(p); if (r === undefined) ranks.set(p, rank = ranks.size); else { if (r < rank) sorted = false; rank = r; } }
    it.rank = rank;
  }
  if (!sorted) a.sort((x, y) => x.rank - y.rank);
}

/* q: the list; inHand(object): the arms and the gun; wipe: the mesh that puts the farthest depth on the whole screen;
   core: the material that draws a layer only where it is whole (userData.whole); program(material): what it is drawn with now; without: a part to leave out ('hand', 'solid',
   'pierced' (the leaves, the lattices and the blades of grass alone), 'ground', 'sky', 'all').
   The crowns of the trees (userData.twice): leaves behind leaves, in no order, each worked out whole only to be covered by
   the next. They go twice: first the shape of them all (SHAPE), then the colour of what is left in front (FILL).
   The blades of grass stand on the fields, and the streets lie on those: a finger or, a pavement, a hand over them. A
   lawn that falls away behind a pavement is hidden by it, but the upper grid of depth runs a fifth of a metre under the
   ground, and the blades at the foot of the pavement showed right through its slabs. So a blade takes a place over the
   fields and under the streets: a street that is nearer than the blade is painted over it, one behind it is not.
   A sheet of depth alone after the last street (the edge of the fortress, the mouths of the tunnel) hides the things
   behind it, and the streets were painted without asking it: it is put down after the things and takes away what it hides
   (SHUT). Before them it would cut the streets that lie a finger under it.
   sheets ({ stamp, near, far }, materials; src/render/order.js): the ground seen from the eye hides what stands behind it. The
   upper grid runs a fifth of a metre and more under the ground, so the top of every crest let through what stood behind
   it: the foot of a wall, trunks, the river. Before the things come, the layers of the ground themselves put down their
   depth, moved a little away from the eye along its look (near). A field may stand over a street that lies on it, so first
   the streets say where they are what is seen (STAMP), and each kind puts its sheet only there (SETTLE). The fields,
   painted without depth, showed each other through a crest the same way: where the depth was wiped for them their sheets
   come again, farther behind (far), and at the end the near ones, for the water and all that is drawn late.
   → false: something in the ground this order does not know, the list is as it was. */
function arrange(q, { inHand, wipe, core, program = null, once = false, sheets = null }, without = '') {
  for (const a of ALL) a.length = 0;
  let sky = null, place = FIRST, floor = 0, turf = 0;   // turf: the place of the blades
  for (const it of q) {
    const m = it.material, k = it.renderOrder, soft = blends(m);
    it.mark = MARK; it.place = TAKEN;
    if (k < -99 && !m.depthTest) { if (sky) return false; sky = it; it.mark = EMPTY; it.place = STREET; continue; }
    if (k < GROUND) {
      if (!m.depthTest || place === TAKEN || soft && m.depthWrite) return false;
      const low = k < UPPER; if (!low && !turf) turf = place++;
      if (!m.colorWrite) it.mark = NONE; else it.place = place++;
      if (!low && upper.length && m.depthWrite && !m.colorWrite) { lids.push(it); continue; }
      if (lids.length) { for (const l of lids) upper.push(l); lids.length = 0; }   // a street comes after them: not the last
      if (m.depthWrite) { (low ? deep : upper).push(it); if (low && m.colorWrite) floor = it.place; continue; }
      it.mark = soft ? OVER : LAYER; (low ? soft ? softFields : fields : soft ? softStreets : streets).push(it);
      if (m.userData.whole && MOST.includes(k) && it.object.isBatchedMesh) cores.push(it);
    } else if (k >= LAST || soft || !m.colorWrite) { it.mark = NONE; late.push(it); }
    else if (inHand(it.object)) hand.push(it);
    else if (k < 0) { it.place = turf ||= place; blades.push(it); }
    else if (m.userData.twice && !once) crowns.push(it);
    else if (m.alphaTest > 0 || !m.depthWrite) pierced.push(it);
    else solid.push(it);
  }
  if (without === 'all') { q.length = 0; return true; }
  if (without === 'hand') hand.length = 0;
  if (without === 'solid') solid.length = pierced.length = blades.length = crowns.length = 0;
  if (without === 'pierced') pierced.length = blades.length = crowns.length = 0;
  if (without === 'ground') { streets.length = fields.length = softStreets.length = softFields.length = cores.length = 0; }
  if (without === 'sky') sky = null;
  if (program) byProgram(solid, program);
  n = more = 0;
  const all = a => { for (const it of a) q[n++] = it; }, down = a => { for (let i = a.length; i--;) q[n++] = a[i]; };
  const lay = (list, material, mark, place) => { for (const it of list) if (!it.object.isInstancedMesh) put(q, it.object, it.geometry, material, it.group, mark, place); };
  grass.length = 0; for (const l of [fields, softFields]) for (const it of l) if (it.renderOrder >= MOST[0]) grass.push(it);   // not the plain round the city: it runs under it, in triangles of 1.5 km, over the roads in the cuttings
  let top = 0; for (const it of grass) top = Math.max(top, it.place);
  all(hand); all(deep); all(upper);
  if (sheets) {
    lay(grass, sheets.far, SETTLE, 0);   // a street behind a hill is not what is seen
    for (const l of [streets, softStreets]) lay(l, sheets.stamp, STAMP, STREET);
    for (const l of [streets, softStreets]) lay(l, sheets.near, SETTLE, STREET);
    lay(grass, sheets.near, SETTLE, 0);
  }
  all(solid); all(pierced);
  for (const it of crowns) { it.mark = SHAPE; q[n++] = it; }
  for (const it of crowns) put(q, it.object, it.geometry, it.material, it.group, FILL, TAKEN);
  all(blades);
  for (const it of lids) { it.mark = SHUT; it.place = TAKEN; q[n++] = it; if (blades.length) put(q, it.object, it.geometry, it.material, it.group, SHUT, turf); }
  down(streets);
  const low = fields.length + softFields.length > 0;
  if (low) {
    put(q, wipe, wipe.geometry, wipe.material, null, AGAIN, floor); again(q, deep, floor); if (sheets) lay(grass, sheets.far, AGAIN, floor);
    for (let i = cores.length; i--;) { const it = cores[i]; put(q, it.object, it.geometry, core, it.group, LAYER, it.place); }
    down(fields);
  }
  if (sky) q[n++] = sky;
  if (low) { all(softFields); again(q, upper, TAKEN); }
  all(softStreets); if (sheets && low) lay(grass, sheets.near, AGAIN, top);
  again(q, lids, TAKEN); all(late);
  q.length = n;
  return true;
}

export { AGAIN, EMPTY, FILL, LAYER, MARK, NONE, OVER, SETTLE, SHAPE, SHUT, STAMP, arrange };
