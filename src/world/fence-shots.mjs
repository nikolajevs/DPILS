/* ---------- the fences of the city for the bullets and the eyes ----------
   Every fence the page draws, as the lines of its infill and the piers that stand in it, with what each does to a
   bullet and to a look. One module for the game server (server/world.mjs gives it to server/physics.mjs) and the page
   (src/game/impacts.js: the mark where a bullet stopped, the holes where it went through), built from the same data:
   - the front fences of the private houses (fences.js; the finish of the house, src/landmarks/fence-finish.mjs, as
     src/landmarks/fences.js draws it) and their gates (src/landmarks/fence-gates.mjs);
   - the fences of the works, the school grounds and the rest of the city (YARDS.works, schoolWorks, city) and their
     gates (src/landmarks/works-plan.mjs worksGate), as src/landmarks/industry.js draws them;
   - the low stone walls of the parks (src/landmarks/parks.js) and the railing before the Olympic centre
     (src/landmarks/olympic-center.js), as src/world/landmark-fences.mjs describes them; the fence of the vacant lot at
     Rīgas iela 57 (src/landmarks/rigas-street.mjs lotWalls);
   - the grey walls of OpenStreetMap (citydata.js lines of class 12, 2 m) that src/world/streets.js draws: not in the
     fortress, not on the ramparts of Daugavgrīva, not where the fences of yards.js or the low walls of the parks cover them.
   What a crossing does (the owner's rule of 19.12.2026): concrete, brick, stone and render stop a bullet — the panels,
   the cast sections, the walls, the plinths and the piers are cover; profiled sheet, close boards and spaced slats are
   punched at a cost of the weapon's budget (server/combat.mjs pen: metres of wall, as the chord of a building), the
   bullet flies on slower; wire, welded mesh, bars, pickets, rails and the hedges let it pass. The eye: what stops a
   bullet and the close sheet and boards hide what is behind; slats, pickets, bars and wire are seen through.
   The heights are those drawn, over the ground at the crossing: the infill from its foot to its top, a plinth under
   it, a pier a little higher than the infill.
   A grenade (nade below, server/physics.mjs subStep: the server, the page's copy, the aim arc, the bots' throws) meets
   every fence, the wire, the bars, the pickets and the rails too, the fences of the dog parks (src/landmarks/parks.js)
   and the hedges of the city (YARDS.hedges, src/landmarks/hedges.js): a solid one throws it back as a wall does, a
   wire mesh gives (a weak spring, the slide along it caught), the leaves of a hedge catch it. It flies over a fence
   lower than its arc, lies on the top of a wall, a pier or a hedge and is tipped off the thin edge of the infill.
   A bay that a car broke (src/world/fence-break.mjs) is a gap: cut(x, z) opens the one whose middle is there, mend(x, z)
   and mendAll() close them. The city is shared by the games of a server, the gaps are not: own() is the same index with
   gaps of its own. */
import { finish } from '../landmarks/fence-finish.mjs';
import { GATE, gatePlan } from '../landmarks/fence-gates.mjs';
import { gfWallSkip } from '../landmarks/griva-outline.mjs';
import { onDepoWall } from '../landmarks/depo-plan.mjs';
import { onKsWall } from '../landmarks/ksenukai-plan.mjs';
import { COVERED, MASONRY, onWorks, wallCover, worksGate } from '../landmarks/works-plan.mjs';
import { FORT_CIRCLE } from '../fortress/fort-circle.mjs';
import { SegGrid } from '../core/seg-grid.mjs';
import { bayEnergy } from './fence-break.mjs';
import { OC_RAIL, OC_RAIL_H, PARK_WALL, parkWallSkip, parkWalls } from './landmark-fences.mjs';
import { LOT_FOOT, lotWalls } from '../landmarks/rigas-street.mjs';
import { fortYardWalls } from '../fortress/yard-plan.mjs';
import { padStrips, rampStrips } from '../fortress/ramps.mjs';

/* What the infill of a kind does: stops, or is punched at a cost of the budget (m); opaque: it hides what is behind.
   mat: what a hit throws up on the page (impacts.js): concrete dust, brick dust, sparks, splinters. The kinds not
   here (mesh, chain, weld, bars, pickets, rail, frame) let a bullet and a look through. */
const INFILL = {
  panel: { stop: true, mat: 'conc' }, slab: { stop: true, mat: 'conc' }, euro: { stop: true, mat: 'conc' }, concrete: { stop: true, mat: 'conc' },
  plaster: { stop: true, mat: 'conc' }, block: { stop: true, mat: 'conc' }, stone: { stop: true, mat: 'conc' }, brick: { stop: true, mat: 'brick' },
  steel: { stop: true, mat: 'metal' }, sheet: { cost: 0.03, opaque: true, mat: 'metal' }, boards: { cost: 0.06, opaque: true, mat: 'wood' }, slats: { cost: 0.04, opaque: false, mat: 'wood' }
};
const masonryMat = m => m === 'brick' ? 'brick' : 'conc';   // a pier or a plinth of brick, blocks, stone, render or concrete
/* How a fence of a kind takes a grenade: m the sound of the touch on the page (src/game/sfx.js nadeBounce), g how it
   gives (server/physics.mjs FENCE_TOUCH): 0 solid, 1 a wire mesh, 2 the leaves of a hedge. */
const NADE_MAT = { panel: 'conc', slab: 'conc', euro: 'conc', concrete: 'conc', plaster: 'conc', block: 'conc', stone: 'conc', brick: 'brick',
  steel: 'metal', sheet: 'metal', bars: 'metal', weld: 'metal', rail: 'metal', frame: 'metal', boards: 'wood', pickets: 'wood', slats: 'wood', mesh: 'mesh', chain: 'mesh', hedge: 'hedge' };
const nadeOf = kind => { const m = NADE_MAT[kind] || 'metal'; return { g: m === 'mesh' ? 1 : m === 'hedge' ? 2 : 0, m }; };
const LINTEL = 1;   // m: a line that begins higher is walked under (a fence's own gap over the ground, some centimetres, lets no grenade through)
const THIN = 0.02;   // m: the half thickness a grenade meets in an infill drawn as a plane (the sheet, the mesh, the boards)

// the infill of a kind of fences.js: its foot (as src/landmarks/fences.js look)
const PRIVATE_FOOT = { bars: 0.11, euro: -0.05, sheet: 0.06, weld: 0.06 };
// industry.js: metres between the posts of a kind
const SPAN = { panel: 3, brick: 4, sheet: 2.5, mesh: 2.6, bars: 2.5, weld: 2.5, slab: 3, plaster: 4, stone: 3, boards: 2.5, pickets: 2.5, slats: 2.5, rail: 2.5, euro: 2, block: 3, frame: 2.4 };
const CELL = 8;   // metres: the grid the lines and the piers are kept in

/* The grey walls (class 12) that src/world/streets.js draws: lines of citydata.js L ([cls, name, deltas, flags]) not
   within FORT_CIRCLE.R + 40 m of the fortress, not along the crests of Daugavgrīva, not on a fence of the works or the
   school grounds, and not covered by the fences of yards.js or the low walls of the parks (PARKS) for COVERED of their
   length. dec: the ring decoder. */
function greyWalls(L, Y, dec, PARKS = null) {
  const out = [], { cx, cz, R } = FORT_CIRCLE, park = parkWallSkip(PARKS);
  let cover = null;
  for (const l of L || []) {
    if (l[0] !== 12) continue;
    const pts = dec(l[2]), k = (pts.length >> 2) << 1;
    let fort = false; for (let i = 0; i < pts.length; i += 2) if (Math.hypot(pts[i] - cx, pts[i + 1] - cz) < R + 40) { fort = true; break; }
    if (fort || gfWallSkip(pts) || park(pts) || onDepoWall(pts) || onKsWall(pts)) continue;
    if (onWorks(pts[k], pts[k + 1], Y?.works) || onWorks(pts[k], pts[k + 1], Y?.schoolWorks)) continue;
    if (Y?.city?.length) {
      if (!cover) { cover = new SegGrid(10); for (const [, , p] of (Y.works || []).concat(Y.schoolWorks || [], Y.city)) for (let i = 0; i + 3 < p.length; i += 2) cover.add(p[i], p[i + 1], p[i + 2], p[i + 3], 0, 0); }
      if (wallCover(pts, (x, z) => { let hit = false; cover.near(x, z, 1, () => { hit = true; }); return hit; }) >= COVERED) continue;
    }
    out.push(pts);
  }
  return out;
}

/* The index: lines { x1, z1, x2, z2, L, tx, tz, foot, top, inf (INFILL entry or null), th (its half thickness),
   plinth: [top, mat, half thickness] or null, shot (it does something to a bullet), g, gm (nadeOf: how it takes a
   grenade) } and piers { x, z, r, top, mat }, kept in cells of CELL metres (a line in every cell its thickness reaches).
   A thick one (a wall, a plinth) is met at its face, not at its middle line. data: { FENCES, YARDS, PARKS, lines (the
   citydata.js lines), dec }; ground(x, z, y): the ground under a crossing (the same the caller's bullets and grenades
   fly over). */
function fenceIndex(data, ground) {
  const { FENCES, YARDS: Y, PARKS, lines: CL, dec } = data;
  const lines = [], piers = [], cells = new Map();
  const cellKey = (i, j) => (i + 4096) * 8192 + (j + 4096);
  const put = (x0, z0, x1, z1, id, pad = 0) => {
    const i0 = Math.floor((Math.min(x0, x1) - pad) / CELL), i1 = Math.floor((Math.max(x0, x1) + pad) / CELL), j0 = Math.floor((Math.min(z0, z1) - pad) / CELL), j1 = Math.floor((Math.max(z0, z1) + pad) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = cellKey(i, j); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(id); }
  };
  // a line of infill from (ax, az) to (bx, bz): what it is (inf), from foot to top over the ground, th its half
  // thickness, a plinth under it ([top, mat, half thickness])
  // kind: what it is to a grenade (NADE_MAT); bays: how many of them a car may break (0: none)
  const line = (ax, az, bx, bz, inf, foot, top, plinth = null, th = 0, kind = null, bays = 0) => {
    const L = Math.hypot(bx - ax, bz - az); if (L < 0.02) return;
    const nd = nadeOf(kind);
    lines.push({ x1: ax, z1: az, x2: bx, z2: bz, L, tx: (bx - ax) / L, tz: (bz - az) / L, foot, top, inf: inf || null, plinth, th, shot: !!(inf || plinth), g: nd.g, gm: nd.m, bays });
    put(ax, az, bx, bz, lines.length - 1, Math.max(th, plinth ? plinth[2] : 0));
  };
  const pier = (x, z, r, top, mat) => { piers.push({ x, z, r, top, mat }); put(x - r, z - r, x + r, z + r, -piers.length); };

  // the front fences of the private houses: the bays of a run (a post every 2.5 m or so), the piers where the finish
  // has them (at the ends of a run, or at every post), the plinth; the gates: their piers and leaves
  const looks = new Map();
  const look = id => {
    let K = looks.get(id); if (K) return K;
    const f = finish(id), masonry = f.pier && f.pier[0] !== 'plain';
    // sheet and close boards hang on the street face of the posts (fences.js bay): o off the line, towards the street
    const post = f.post === 'conc' ? 0.075 : f.post === 'steel' ? (f.kind === 'bars' ? 0.05 : 0.03) : 0.065;
    K = { f, inf: INFILL[f.kind] || null, foot: f.plinth ? f.plinth[0] : PRIVATE_FOOT[f.kind] ?? 0.055,
      o: (f.kind === 'sheet' || f.kind === 'boards') && !f.every ? post + 0.015 : 0,
      plinth: f.plinth ? [f.plinth[0], masonryMat(f.plinth[1]), f.plinth[1] === 'conc' ? 0.075 : 0.12] : null,
      pier: f.pier ? { r: masonry ? (f.pier[0] === 'brick' ? 0.19 : 0.2) : 0.115, top: f.h + (masonry ? 0.1 : 0.055), mat: masonryMat(f.pier[0]) } : null };
    looks.set(id, K); return K;
  };
  for (const g of FENCES || []) {
    const [id, ax, az, bx, bz, side] = g, K = look(id), P = K.pier;
    if (side === GATE) {
      const { posts, leaves } = gatePlan(g), leaf = INFILL[K.f.leaf[0]] || null;
      if (P) for (const [x, z] of posts) pier(x, z, P.r, P.top, P.mat);
      for (const [hx, hz, ex, ez] of leaves) line(hx, hz, ex, ez, leaf, 0.1, K.f.h + 0.04, null, 0, K.f.leaf[0], bayEnergy(K.f.leaf[0]) ? 1 : 0);
      continue;
    }
    const length = Math.hypot(bx - ax, bz - az), ox = length ? (bz - az) / length * K.o : 0, oz = length ? -(bx - ax) / length * K.o : 0;
    const count = Math.max(1, Math.round(length / 2.5));
    line(ax + ox, az + oz, bx + ox, bz + oz, K.inf, K.foot, K.f.h, K.plinth, 0, K.f.kind, bayEnergy(K.f.kind, K.f.every || K.plinth) ? count : 0);
    if (!P) continue;
    for (let i = side === 1 ? 1 : 0; i <= count; i++) if (i === 0 || i === count || K.f.every) pier(ax + (bx - ax) * i / count, az + (bz - az) * i / count, P.r, P.top, P.mat);
  }

  // the fences of the works, the school grounds and the city: the infill of every bay, the plinth, the piers at the
  // posts where the photos show them; the gates: their piers (of the fence's masonry, or concrete at the works) and
  // the leaf parked beside the opening (the infill of its fence)
  for (const [kind0, h, p, , pr, pl] of (Y?.works || []).concat(Y?.schoolWorks || [], Y?.city || [])) {
    const kind = kind0 === 'chain' ? 'mesh' : kind0, inf = INFILL[kind] || null, plinth = pl ? [pl[0], masonryMat(pl[1]), 0.14] : null;
    const foot = plinth ? plinth[0] : MASONRY.has(kind) || kind === 'rail' ? -0.5 : /^(sheet|boards|slats)$/.test(kind) ? 0.05 : 0.08;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], len = Math.hypot(bx - ax, bz - az); if (len < 0.05) continue;
      const n = Math.max(1, Math.round(len / (SPAN[kind] || 2.5)));
      line(ax, az, bx, bz, inf, foot, h, plinth, 0, kind, bayEnergy(kind, pr || pl) ? n : 0);
      if (!pr) continue;
      const M = masonryMat(pr[0]), r = pr[2] || 0.19;
      for (let j = 0; j < n; j++) pier(ax + (bx - ax) * j / n, az + (bz - az) * j / n, r, h + 0.12, M);
      if (i + 4 >= p.length) pier(bx, bz, r, h + 0.12, M);
    }
  }
  for (const g of (Y?.workGates || []).concat((Y?.schoolGates || []).map(q => q.slice(0, 8)), Y?.cityGates || [])) {
    const [, , , , , type, colour, fh, kind, pr] = g; if (type === 3) continue;   // a siding: the line just ends
    const { posts, pr: r, leaf } = worksGate(g), city = !!kind;
    if (city ? pr || MASONRY.has(kind) : !colour)   // the piers of the city's masonry, the concrete piers of the works; a school's are steel posts
      for (const [x, z] of posts) pier(x, z, r, city ? fh + 0.12 : 2.3, city ? masonryMat(pr ? pr[0] : kind) : 'conc');
    if (leaf && city && !MASONRY.has(kind)) line(...leaf, INFILL[kind === 'chain' ? 'mesh' : kind] || null, 0.12, Math.min(fh, 2.2), null, 0, kind, bayEnergy(kind) ? 1 : 0);
  }

  // the low walls of the parks (0.6 m of stone, parks.js). Their fences, those of the schools, the yards and the dog
  // parks are YARDS.city (above) since 22.12.2026
  for (const [ax, az, bx, bz] of parkWalls(PARKS)) line(ax, az, bx, bz, INFILL.stone, 0, PARK_WALL.h, null, PARK_WALL.half, 'stone');
  // the railing of steel frames before the Olympic centre (olympic-center.js): bullets and looks pass it, a grenade does not
  line(...OC_RAIL, null, 0, OC_RAIL_H, null, 0, 'rail');
  // the painted boards and the wall of blocks round the vacant lot of Rīgas iela 57 (src/landmarks/rigas-lot.js); the stubs of the house under the boards
  for (const [ax, az, bx, bz, half, h, kind] of lotWalls()) { const brd = kind === 'boards'; line(ax, az, bx, bz, INFILL[kind], brd ? LOT_FOOT : 0, h, brd ? [LOT_FOOT, 'conc', 0.12] : null, brd ? 0 : half, kind); }
  // the tram, the crane truck, the horse and the like in the yards of the fortress (src/fortress/yard-plan.mjs)
  for (const [ax, az, bx, bz, h, half, kind, foot = 0] of fortYardWalls()) line(ax, az, bx, bz, INFILL[kind], foot, h, null, half, kind);
  // the steps and the terraces of its arsenals (src/fortress/ramps.mjs): they hold a grenade, a bullet meets their walls
  for (const [ax, az, bx, bz, h, half, foot, x, z] of rampStrips()) { const d = ground(x, z, 0) - ground((ax + bx) / 2, (az + bz) / 2, 0); line(ax, az, bx, bz, null, foot && foot + d, h + d, null, half, 'stone'); }
  for (const [ax, az, bx, bz, y, half] of padStrips()) line(ax, az, bx, bz, null, 0, y - ground((ax + bx) / 2, (az + bz) / 2, 0), null, half, 'stone');
  // the grey walls of OSM: 2 m
  for (const pts of greyWalls(CL, Y, dec, PARKS)) for (let i = 0; i + 3 < pts.length; i += 2) line(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], INFILL.stone, 0, 2, null, 0.2, 'stone');
  // the hedges (grenades only: a bullet and a look pass the leaves): the middle line, its half width, its height as
  // drawn (src/landmarks/hedges.js: the leaves round it, a grown hedge's top rising and falling about it), so a grenade
  // that comes down on it lies in the top of the leaves
  for (const [, h, p, w] of Y?.hedges || []) for (let i = 0; i + 3 < p.length; i += 2) line(p[i], p[i + 1], p[i + 2], p[i + 3], null, 0, h, null, w / 2, 'hedge');

  const seen = new Uint32Array(lines.length + piers.length + 1); let stamp = 0;
  // the bay whose middle is at (x, z): [its line, its number along it], or null (a sheet hangs a little off its posts)
  function bayAt(x, z) {
    for (const id of cells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))) || []) {
      const e = id >= 0 ? lines[id] : null; if (!e || !e.bays) continue;
      const wx = x - e.x1, wz = z - e.z1, s = wx * e.tx + wz * e.tz, w = e.L / e.bays, j = Math.floor(s / w);
      if (j >= 0 && j < e.bays && Math.abs(wx * e.tz - wz * e.tx) < 0.2 && Math.abs(s - (j + 0.5) * w) < 0.12) return [id, j];
    }
    return null;
  }
  const own = () => {   // the index with gaps of its own
    const cuts = new Map();   // the line → the numbers of its broken bays
    const gone = (id, s) => { const g = cuts.get(id); return g !== undefined && g.has(Math.min(lines[id].bays - 1, Math.floor(s / lines[id].L * lines[id].bays))); };
    const cut = (x, z) => { const b = bayAt(x, z); if (!b) return false; let g = cuts.get(b[0]); if (!g) cuts.set(b[0], g = new Set()); if (g.has(b[1])) return false; g.add(b[1]); return true; };
    const mend = (x, z) => { const b = bayAt(x, z), g = b && cuts.get(b[0]); if (!g || !g.delete(b[1])) return false; if (!g.size) cuts.delete(b[0]); return true; };
    /* Every crossing of the path from o along d (unit, 3D) to len that does something, sorted by t (metres along d):
       { t, stop, cost, opaque, mat, nx, nz } — nx, nz: the face met, towards the shooter. yAt(t): the height of the path at
       t (the bullet's arc; the straight line when absent). The cells along the path are walked in order (a DDA). */
    function hits(o, d, len, yAt = null) {
      const out = [], ox = o[0], oz = o[2], dx = d[0], dz = d[2], h2 = dx * dx + dz * dz;
      if (h2 < 1e-10 || !(len > 0)) return out;
      if (++stamp >= 0xffffffff) { seen.fill(0); stamp = 1; }
      const h = Math.sqrt(h2);
      const at = (t, nx, nz, el) => {   // what stands at the crossing, at the height of the path there
        const x = ox + dx * t, z = oz + dz * t, y = yAt ? yAt(t) : o[1] + d[1] * t, g = ground(x, z, y), yr = y - g;
        if (yr < -0.3) return;   // under the ground: the ground stops it
        if (el.r != null) { if (yr < el.top) out.push({ t, stop: true, cost: 0, opaque: true, mat: el.mat, nx, nz }); return; }
        const face = th => th ? Math.max(0, t - th / (Math.max(0.2, Math.abs(nx * dx + nz * dz) / h) * h)) : t;   // back from the middle line to the face
        if (el.plinth && yr < el.plinth[0]) { out.push({ t: face(el.plinth[2]), stop: true, cost: 0, opaque: true, mat: el.plinth[1], nx, nz }); return; }
        const f = el.inf; if (!f || yr < el.foot || yr >= el.top) return;
        out.push({ t: face(el.th), stop: !!f.stop, cost: f.cost || 0, opaque: !!(f.stop || f.opaque), mat: f.mat, nx, nz });
      };
      const test = id => {
        if (id >= 0) {   // a line: where the path crosses it
          const e = lines[id]; if (!e.shot) return;   // the wire, the bars, the hedge: nothing to a bullet
          const den = dx * e.tz - dz * e.tx; if (Math.abs(den) < 1e-9) return;
          const wx = e.x1 - ox, wz = e.z1 - oz, t = (wx * e.tz - wz * e.tx) / den, s = (wx * dz - wz * dx) / den;
          if (t < 0 || t > len || s < 0 || s > e.L || cuts.size && gone(id, s)) return;
          let nx = e.tz, nz = -e.tx; if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
          at(t, nx, nz, e);
        } else {   // a pier: where the path enters its circle
          const e = piers[-id - 1], fx = e.x - ox, fz = e.z - oz, tc = (fx * dx + fz * dz) / h2, qx = fx - dx * tc, qz = fz - dz * tc, q2 = qx * qx + qz * qz;
          if (q2 >= e.r * e.r) return;
          const t = Math.max(0, tc - Math.sqrt((e.r * e.r - q2) / h2)); if (t > len) return;
          const px = ox + dx * t - e.x, pz = oz + dz * t - e.z, pl = Math.hypot(px, pz) || 1;
          at(t, px / pl, pz / pl, e);
        }
      };
      // the cells from o to the end of the path, in order
      const ex = ox + dx * len, ez = oz + dz * len;
      let i = Math.floor(ox / CELL), j = Math.floor(oz / CELL);
      const i1 = Math.floor(ex / CELL), j1 = Math.floor(ez / CELL), si = Math.sign(dx), sj = Math.sign(dz);
      const tdx = si ? CELL / Math.abs(dx) : Infinity, tdz = sj ? CELL / Math.abs(dz) : Infinity;
      let tx = si > 0 ? ((i + 1) * CELL - ox) / dx : si < 0 ? (i * CELL - ox) / dx : Infinity;
      let tz = sj > 0 ? ((j + 1) * CELL - oz) / dz : sj < 0 ? (j * CELL - oz) / dz : Infinity;
      for (let guard = 0; guard < 4000; guard++) {
        const c = cells.get(cellKey(i, j));
        if (c) for (const id of c) { const q = id >= 0 ? id : lines.length - id; if (seen[q] === stamp) continue; seen[q] = stamp; test(id); }
        if (i === i1 && j === j1) break;
        if (tx < tz) { if (tx > len) break; i += si; tx += tdx; } else { if (tz > len) break; j += sj; tz += tdz; }
      }
      return out.sort((a, b) => a.t - b.t);
    }

    /* The first fence a grenade (a ball of radius r) meets on a sub-step from (x0, y0, z0) to (x1, y1, z1):
       { t (the share of the step), x, y, z (its centre at the touch), nx, ny, nz (out of the fence), g, mat, top (it lies
       on the top) } or null. A line is a slab of its half thickness (an infill drawn as a plane: THIN), a pier a column,
       from under the ground to the top over the ground at the touch: the step meets a face (the normal across it, round
       the ends), the top edge in passing (tilted up by how far over the edge the ball goes) or, coming down onto it, the
       top — a wall, a plinth, a pier or a hedge holds it (up), the thin edge of an infill tips it off to the side it came
       down on (45°). What begins over a man's head (LINTEL: the wall over an arch, the landing of the gallery in the fortress)
       lets it pass below and meets it with its underside. A step that starts inside one (a throw from against it, a top rising with the slope) is set out by
       the nearer of the side and the top. */
    function nade(x0, y0, z0, x1, y1, z1, r = 0.1) {
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      let best = null;
      // one slab: from (ax, az) along (tx, tz) for L (0: a column), th its half thickness, top its height over the
      // ground; thick: what comes down on it lies there; foot: the height it begins at, 0: at the ground
      const slab = (ax, az, tx, tz, L, th, top, thick, g, mat, foot = 0, id = -1) => {
        const W = th + r, wx = x0 - ax, wz = z0 - az;
        const q0 = wx * tz - wz * tx, dq = dx * tz - dz * tx;
        if ((q0 > W && q0 + dq > W) || (q0 < -W && q0 + dq < -W)) return;   // the step stays to one side
        const s0 = wx * tx + wz * tz, ds = dx * tx + dz * tz;
        if ((s0 < -W && s0 + ds < -W) || (s0 > L + W && s0 + ds > L + W)) return;   // or past an end
        // the centre's offset across from the nearest point of the middle line at t of the step (ox, oz; od long)
        let ox = 0, oz = 0, od = 0;
        const off = t => { const s = s0 + ds * t, q = q0 + dq * t, e = s < 0 ? s : s > L ? s - L : 0; ox = e * tx + q * tz; oz = e * tz - q * tx; return (od = Math.hypot(ox, oz)); };
        let t, y, yt, onTop = false, out = false, under = false;
        if (off(0) < W) {   // the start is within the band
          yt = ground(x0, z0, y0) + top;
          const yu = yt - top + foot - r;   // where its centre is when it touches the underside
          if (foot && y0 <= yu + 0.02) {   // below: up against the underside within the step, or not at all
            if (y1 <= yu) return;
            t = dy > 0 ? Math.min(1, Math.max(0, (yu - y0) / dy)) : 0; if (off(t) >= W) return;
            under = true;
          } else if (y0 >= yt + r - 0.02) {   // over the top: comes down onto it within the step, or not at all
            if (y1 >= yt + r) return;
            t = dy < 0 ? Math.min(1, Math.max(0, (y0 - yt - r) / -dy)) : 0;
            if (off(t) >= W) return;   // out of the band before it came down
            onTop = true;
          } else if (yt + r - y0 < W - od) { t = 0; onTop = true; }   // inside, nearer the top: up onto it
          else { t = 0; out = true; }   // inside: out by the side
        } else {   // the entry into the band: a long face, else the round of an end
          let te = 2;
          if (q0 > W && dq < 0) { const u = (W - q0) / dq, s = s0 + ds * u; if (u <= 1 && s >= 0 && s <= L) te = u; }
          else if (q0 < -W && dq > 0) { const u = (-W - q0) / dq, s = s0 + ds * u; if (u <= 1 && s >= 0 && s <= L) te = u; }
          const a = ds * ds + dq * dq;
          if (te > 1 && a > 1e-12) for (let k = 0; k < (L > 0 ? 2 : 1); k++) {
            const cs = s0 - (k ? L : 0), b = cs * ds + q0 * dq, c = cs * cs + q0 * q0 - W * W, disc = b * b - a * c;
            if (c <= 0 || disc < 0) continue;
            const u = (-b - Math.sqrt(disc)) / a; if (u >= 0 && u <= 1 && u < te) te = u;
          }
          if (te > 1) return;
          off(te); const ye = y0 + dy * te; yt = ground(x0 + dx * te, z0 + dz * te, ye) + top;
          if (foot && ye + r <= yt - top + foot) return;   // in under it
          if (ye < yt + r) t = te;   // a face, or the top edge in passing
          else {   // over it as it comes in: comes down onto the top later in the step, or not at all
            if (y1 >= yt + r) return;
            t = (y0 - yt - r) / -dy; if (t > 1 || off(t) >= W) return;
            onTop = true;
          }
        }
        if (best && t >= best.t || id >= 0 && gone(id, Math.max(0, Math.min(L, s0 + ds * t)))) return;   // through a broken bay
        // the way out across: from the middle line to the centre (straight back along the step on the line itself)
        let ux, uz;
        if (od > 1e-6) { ux = ox / od; uz = oz / od; }
        else { const l = Math.hypot(dx, dz); if (l > 1e-9) { ux = -dx / l; uz = -dz / l; } else { ux = tz; uz = -tx; } }
        let x = x0 + dx * t, z = z0 + dz * t, nx, ny, nz;
        y = y0 + dy * t;
        if (onTop) {
          y = yt + r;
          if (!thick) { nx = ux * Math.SQRT1_2; ny = Math.SQRT1_2; nz = uz * Math.SQRT1_2; }   // the thin edge of an infill: off to the side
          else if (od <= th) { nx = 0; ny = 1; nz = 0; }   // on the top
          else { const k = Math.min(r, od - th), v = Math.sqrt(r * r - k * k); nx = ux * k / r; ny = v / r; nz = uz * k / r; }   // over its rounded edge
        } else if (under) { y = yt - top + foot - r; nx = nz = 0; ny = -1;
        } else if (out) {   // set out to the face
          x = x0 - ox + ux * W; z = z0 - oz + uz * W; nx = ux; ny = 0; nz = uz;
        } else if (y > yt) {   // the top edge in passing: tilted up by how far over it
          const k = y - yt, l = Math.hypot(r, k); nx = ux * r / l; ny = k / l; nz = uz * r / l;
        } else { nx = ux; ny = 0; nz = uz; }   // the face
        best = { t, x: x + nx * 0.002, y: y + ny * 0.002, z: z + nz * 0.002, nx, ny, nz, g, mat, top: onTop && ny > 0.7 };
      };
      if (++stamp >= 0xffffffff) { seen.fill(0); stamp = 1; }
      const i0 = Math.floor((Math.min(x0, x1) - r) / CELL), i1 = Math.floor((Math.max(x0, x1) + r) / CELL);
      const j0 = Math.floor((Math.min(z0, z1) - r) / CELL), j1 = Math.floor((Math.max(z0, z1) + r) / CELL);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const c = cells.get(cellKey(i, j)); if (!c) continue;
        for (const id of c) {
          const q = id >= 0 ? id : lines.length - id; if (seen[q] === stamp) continue; seen[q] = stamp;
          if (id >= 0) {
            const e = lines[id];
            slab(e.x1, e.z1, e.tx, e.tz, e.L, e.th || THIN, e.top, e.th >= 0.1, e.g, e.gm, e.foot > LINTEL ? e.foot : 0, cuts.size && e.bays ? id : -1);
            if (e.plinth) slab(e.x1, e.z1, e.tx, e.tz, e.L, e.plinth[2], e.plinth[0], e.plinth[2] >= 0.1, 0, e.plinth[1]);
          } else { const e = piers[-id - 1]; slab(e.x, e.z, 1, 0, 0, e.r, e.top, true, 0, e.mat); }
        }
      }
      return best;
    }
    return { hits, nade, cut, mend, mendAll: () => cuts.clear(), own, lines: lines.length, piers: piers.length };
  };
  return own();
}

export { INFILL, NADE_MAT, fenceIndex, greyWalls };
