/* ---------- the fences of the city for the bullets and the eyes ----------
   Every fence the page draws, as the lines of its infill and the piers that stand in it, with what each does to a
   bullet and to a look. One module for the game server (server/world.mjs gives it to server/physics.mjs) and the page
   (src/game/impacts.js: the mark where a bullet stopped, the holes where it went through), built from the same data:
   - the front fences of the private houses (fences.js; the finish of the house, src/landmarks/fence-finish.mjs, as
     src/landmarks/fences.js draws it) and their gates (src/landmarks/fence-gates.mjs);
   - the fences of the works, the school grounds and the rest of the city (YARDS.works, schoolWorks, city) and their
     gates (src/landmarks/works-plan.mjs worksGate), as src/landmarks/industry.js draws them;
   - the fences of the parks, the schools and the yards of Ķīmija that src/landmarks/school-grounds.js draws, the low
     stone walls of the parks (src/landmarks/parks.js);
   - the grey walls of OpenStreetMap (citydata.js lines of class 12, 2 m) that src/world/streets.js draws: not in the
     fortress, not on the ramparts of Daugavgrīva, not where the fences of yards.js cover them.
   What a crossing does (the owner's rule of 19.12.2026): concrete, brick, stone and render stop a bullet — the panels,
   the cast sections, the walls, the plinths and the piers are cover; profiled sheet, close boards and spaced slats are
   punched at a cost of the weapon's budget (server/combat.mjs pen: metres of wall, as the chord of a building), the
   bullet flies on slower; wire, welded mesh, bars, pickets, rails and the hedges let it pass. The eye: what stops a
   bullet and the close sheet and boards hide what is behind; slats, pickets, bars and wire are seen through.
   The heights are those drawn, over the ground at the crossing: the infill from its foot to its top, a plinth under
   it, a pier a little higher than the infill. */
import { finish } from '../landmarks/fence-finish.mjs';
import { GATE, gatePlan } from '../landmarks/fence-gates.mjs';
import { gfWallSkip } from '../landmarks/griva-outline.mjs';
import { COVERED, MASONRY, onWorks, wallCover, worksGate } from '../landmarks/works-plan.mjs';
import { FORT_CIRCLE } from '../fortress/fort-circle.mjs';
import { SegGrid } from '../core/seg-grid.mjs';

/* What the infill of a kind does: stops, or is punched at a cost of the budget (m); opaque: it hides what is behind.
   mat: what a hit throws up on the page (impacts.js): concrete dust, brick dust, sparks, splinters. The kinds not
   here (mesh, chain, weld, bars, pickets, rail) let a bullet and a look through. */
const INFILL = {
  panel: { stop: true, mat: 'conc' }, slab: { stop: true, mat: 'conc' }, euro: { stop: true, mat: 'conc' }, concrete: { stop: true, mat: 'conc' },
  plaster: { stop: true, mat: 'conc' }, block: { stop: true, mat: 'conc' }, stone: { stop: true, mat: 'conc' }, brick: { stop: true, mat: 'brick' },
  sheet: { cost: 0.03, opaque: true, mat: 'metal' }, boards: { cost: 0.06, opaque: true, mat: 'wood' }, slats: { cost: 0.04, opaque: false, mat: 'wood' }
};
const masonryMat = m => m === 'brick' ? 'brick' : 'conc';   // a pier or a plinth of brick, blocks, stone, render or concrete

// the kind src/landmarks/school-grounds.js draws an OSM fence of the parks, the schools and the yards as
function fenceKind(t) { if (/wire|chain|mesh/.test(t)) return 'chain'; if (/wood/.test(t)) return 'boards'; if (/concrete/.test(t)) return 'concrete'; return 'bars'; }
const GROUND_H = { chain: 2.0, bars: 1.6, boards: 1.6, concrete: 2.0 };   // its height when OSM gives none
// the infill of a kind of fences.js: its foot (as src/landmarks/fences.js look)
const PRIVATE_FOOT = { bars: 0.11, euro: -0.05, sheet: 0.06, weld: 0.06 };
// industry.js: metres between the posts of a kind
const SPAN = { panel: 3, brick: 4, sheet: 2.5, mesh: 2.6, bars: 2.5, weld: 2.5, slab: 3, plaster: 4, stone: 3, boards: 2.5, pickets: 2.5, slats: 2.5, rail: 2.5, euro: 2, block: 3 };
const CELL = 8;   // metres: the grid the lines and the piers are kept in

/* The grey walls (class 12) that src/world/streets.js draws: lines of citydata.js L ([cls, name, deltas, flags]) not
   within FORT_CIRCLE.R + 40 m of the fortress, not along the crests of Daugavgrīva, not on a fence of the works or the
   school grounds, and not covered by the fences of yards.js for COVERED of their length. dec: the ring decoder. */
function greyWalls(L, Y, dec) {
  const out = [], { cx, cz, R } = FORT_CIRCLE;
  let cover = null;
  for (const l of L || []) {
    if (l[0] !== 12) continue;
    const pts = dec(l[2]), k = (pts.length >> 2) << 1;
    let fort = false; for (let i = 0; i < pts.length; i += 2) if (Math.hypot(pts[i] - cx, pts[i + 1] - cz) < R + 40) { fort = true; break; }
    if (fort || gfWallSkip(pts)) continue;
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
   plinth: [top, mat, half thickness] or null } and piers { x, z, r, top, mat }, kept in cells of CELL metres. A thick
   one (a wall, a plinth) is met at its face, not at its middle line. data: { FENCES, YARDS, PARKS, SCHOOLS, lines (the
   citydata.js lines), dec }; ground(x, z, y): the ground under a crossing (the same the caller's bullets fly over). */
function fenceIndex(data, ground) {
  const { FENCES, YARDS: Y, PARKS, SCHOOLS, lines: CL, dec } = data;
  const lines = [], piers = [], cells = new Map();
  const cellKey = (i, j) => (i + 4096) * 8192 + (j + 4096);
  const put = (x0, z0, x1, z1, id) => {
    const i0 = Math.floor(Math.min(x0, x1) / CELL), i1 = Math.floor(Math.max(x0, x1) / CELL), j0 = Math.floor(Math.min(z0, z1) / CELL), j1 = Math.floor(Math.max(z0, z1) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = cellKey(i, j); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(id); }
  };
  // a line of infill from (ax, az) to (bx, bz): what it is (inf), from foot to top over the ground, th its half
  // thickness, a plinth under it ([top, mat, half thickness])
  const line = (ax, az, bx, bz, inf, foot, top, plinth = null, th = 0) => {
    if (!inf && !plinth) return;
    const L = Math.hypot(bx - ax, bz - az); if (L < 0.02) return;
    lines.push({ x1: ax, z1: az, x2: bx, z2: bz, L, tx: (bx - ax) / L, tz: (bz - az) / L, foot, top, inf, plinth, th });
    put(ax, az, bx, bz, lines.length - 1);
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
      for (const [hx, hz, ex, ez] of leaves) line(hx, hz, ex, ez, leaf, 0.1, K.f.h + 0.04);
      continue;
    }
    const length = Math.hypot(bx - ax, bz - az), ox = length ? (bz - az) / length * K.o : 0, oz = length ? -(bx - ax) / length * K.o : 0;
    line(ax + ox, az + oz, bx + ox, bz + oz, K.inf, K.foot, K.f.h, K.plinth);
    if (!P) continue;
    const count = Math.max(1, Math.round(length / 2.5));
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
      line(ax, az, bx, bz, inf, foot, h, plinth);
      if (!pr) continue;
      const n = Math.max(1, Math.round(len / (SPAN[kind] || 2.5))), M = masonryMat(pr[0]);
      for (let j = 0; j < n; j++) pier(ax + (bx - ax) * j / n, az + (bz - az) * j / n, 0.19, h + 0.12, M);
      if (i + 4 >= p.length) pier(bx, bz, 0.19, h + 0.12, M);
    }
  }
  for (const g of (Y?.workGates || []).concat((Y?.schoolGates || []).map(q => q.slice(0, 8)), Y?.cityGates || [])) {
    const [, , , , , type, colour, fh, kind, pr] = g; if (type === 3) continue;   // a siding: the line just ends
    const { posts, pr: r, leaf } = worksGate(g), city = !!kind;
    if (city ? pr || MASONRY.has(kind) : !colour)   // the piers of the city's masonry, the concrete piers of the works; a school's are steel posts
      for (const [x, z] of posts) pier(x, z, r, city ? fh + 0.12 : 2.3, city ? masonryMat(pr ? pr[0] : kind) : 'conc');
    if (leaf && city && !MASONRY.has(kind)) line(...leaf, INFILL[kind === 'chain' ? 'mesh' : kind] || null, 0.12, Math.min(fh, 2.2));
  }

  // the OSM fences school-grounds.js draws (the parks but their hedges and walls, the schools, the yards), as it does:
  // not those the school grounds' fences of yards.js already are; the low walls of the parks (0.6 m of stone)
  const grounds = [...(PARKS?.fences || []).filter(f => f[0] !== 'hedge' && f[0] !== 'wall'), ...(SCHOOLS?.fences || []), ...(Y?.fences || [])];
  for (const [type, hTag, p] of grounds) {
    const k2 = (p.length >> 2) << 1; if (onWorks(p[k2], p[k2 + 1], Y?.schoolWorks)) continue;
    const kind = fenceKind(type), inf = INFILL[kind]; if (!inf) continue;
    for (let i = 0; i + 3 < p.length; i += 2) line(p[i], p[i + 1], p[i + 2], p[i + 3], inf, 0, hTag || GROUND_H[kind]);
  }
  for (const [kind, , p] of PARKS?.fences || []) {
    if (kind !== 'wall') continue;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
      const ux = (bx - ax) / L * 0.15, uz = (bz - az) / L * 0.15;   // parks.js lowWall: 0.15 m past each end
      line(ax - ux, az - uz, bx + ux, bz + uz, INFILL.stone, 0, 0.6, null, 0.2);
    }
  }
  // the grey walls of OSM: 2 m
  for (const pts of greyWalls(CL, Y, dec)) for (let i = 0; i + 3 < pts.length; i += 2) line(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], INFILL.stone, 0, 2, null, 0.2);

  const seen = new Uint32Array(lines.length + piers.length + 1); let stamp = 0;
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
        const e = lines[id], den = dx * e.tz - dz * e.tx; if (Math.abs(den) < 1e-9) return;
        const wx = e.x1 - ox, wz = e.z1 - oz, t = (wx * e.tz - wz * e.tx) / den, s = (wx * dz - wz * dx) / den;
        if (t < 0 || t > len || s < 0 || s > e.L) return;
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
  return { hits, lines: lines.length, piers: piers.length };
}

export { INFILL, fenceIndex, fenceKind, greyWalls };
