/* The fences and walls of OpenStreetMap over the rest of the city, for tools/yards.js --city: YARDS.city and
   YARDS.cityGates, drawn by src/landmarks/industry.js as the fences of the industrial grounds are. Run it after
   --industry: what the industrial grounds take is left to them.

   Kept: barrier=fence and barrier=wall ways inside the square of the city, and the outlines of the dog parks
   (leisure=dog_park with no barrier of its own: each is fenced), every stretch of them (sampled every 0.25 m) that
   nothing draws yet and that stands in the open. The school grounds, the parks and the yards of the blocks of flats
   are no exception since 22.12.2026 (the owner: the body climbs over every fence, so every fence is one the body meets,
   with its gates; schools.js, parks.js and yards.js fences are no longer drawn by src/landmarks/school-grounds.js):
   - not where another fence of the data runs alongside (within 1.5 m and nearly parallel): the industrial grounds and
     the schools (yards.js works, schoolWorks), the low walls of the parks (parks.js lowWall). The front gardens of the
     private houses (fences.js) are not looked at: tools/fences.mjs plans them round these fences;
   - not inside a building, nor along its wall (within 0.8 m and parallel), nor on a road (within its half width and
     parallel);
   - not in the fortress (but in its park: its railings), at Daugavgrīva, nor on the ways that a landmark draws (SKIP);
   - not a plot fence of the private houses (a way mostly within 12 m of a house of the private sector, as
     tools/gardens-page.mjs picks them, within 30 m of a street and on no ground that is nobody's home): those are
     left to the front gardens. That does not hang on fences.js, which tools/fences.mjs plans around these fences. A
     way mostly on a school ground or in a park is no plot fence, whatever houses stand near.
   Stretches of less than 3 m are dropped. The openings as on the industrial grounds (tools/industry-fences.js cutter):
   at a gate, a stile or a bollard of the way, where a road, a path or a railway crosses it; a path that runs along the
   fence over its nodes is no opening.
   The look ([kind, height, colour, pier, plinth], as YARDS.works): the street photos where there are some
   (tools/fence-photos.js), else the tags (fence_type, material, wall, height), else the ground the fence stands at:
   a hospital's welded panels, a church's bars between brick piers, a car park's chain-link, a pitch's tall netting,
   one of the residential fences the photos show most, picked by the way id. YARDS.city [kind, height, points, colour,
   pier, plinth], YARDS.cityGates [x, z, ux, uz, width, type, colour, height, kind, pier]: type 0 a gate for vehicles,
   its leaf rolled back along the fence on the side of ux, uz, 1 an opening without a leaf (a wicket, a stile, a gate
   with no room for its leaf), 2 a lift gate, 3 a railway; the colour, height, kind and pier of the fence it opens.
   A wall of citydata.js (line class 12, a grey wall of src/world/streets.js) that these fences cover for the most part
   is left to them (streets.js asks industry.js worksSkipLine); one they cover in part keeps its grey wall, and no fence
   of ours is drawn on it.
   It also writes tools/private-grounds.json: the grounds that are nobody's home (works, shops, a hospital, churches,
   parks, pitches, car parks) with a house of the private sector in them, where tools/fences.mjs draws no front garden
   and tools/gardens-page.mjs plans no yard (CITY_GROUNDS=1 prints them with their houses).
   CITY_FENCES_DEBUG=<file>: writes [way id, index in YARDS.city, kind, metres] of every run; CITY_FENCES_WHY=<id,…>:
   prints why the stretches of those ways were left out. */
'use strict';
const fs = require('fs'), path = require('path');
const { cutter } = require('./industry-fences.js');
const PHOTO = require('./fence-photos.js'), HEDGE_PHOTO = require('./hedge-photos.js');
const { COVERED, wallCover } = require('../src/landmarks/works-plan.mjs');   // as the page draws them
const { parkWallSkip } = require('../src/world/landmark-fences.mjs');

const EDGE = 3480;                      // the square of the city
const FORT = [-2790, -390, 560 + 20];   // the fortress (src/fortress/index.js FORT) draws its walls, ramparts and railings
const GRIVA = [-3460, 30, -2780, 630];  // Daugavgrīva (src/landmarks/griva-fortress.js)
// ways that a landmark draws in its own way
const SKIP = new Set([
  925376948, 925376949, 925376950, 925376957, 925376958,   // the prison's wall (src/landmarks/prison.js)
  893051160,    // the noise wall of the Smilšu overpass (src/world/smilsu-overpass.js)
  1213650027,   // the railing of the Olympic centre (src/landmarks/olympic-center.js)
  837632380, 837632381,   // the walls of the yard of K SENUKAI (src/landmarks/ksenukai-plan.mjs)
  964033964,    // the depot's front: a wall of the building
  1102894321, 1102894322, 1102894323, 1102894324,   // the railings of the bridge of Daugavas iela and its footbridge (src/world/small-bridges.js)
  191626324, 191626325,   // the gates of the yard of Nometņu 29 (src/landmarks/service-plan.mjs)
  1001210101, 1001210103,   // the railing before the Commandant's house in the fortress (src/fortress/arsenals.js fortPolice)
]);
const STEP = 0.25, MIN_RUN = 3;

// the ground a fence stands at, from the area it bounds or crosses: the smallest one wins
const CONTEXT = t =>
  t.leisure === 'pitch' ? 'pitch'
  : t.leisure === 'dog_park' ? 'dog'
  : t.leisure === 'playground' ? 'play'
  : /^(stadium|sports_centre|track)$/.test(t.leisure || '') ? 'sport'
  : /^(hospital|clinic|nursing_home|social_facility)$/.test(t.amenity || '') || t.healthcare ? 'care'
  : /^(school|kindergarten|college|university)$/.test(t.amenity || '') ? 'school'
  : t.amenity === 'place_of_worship' || t.landuse === 'religious' ? 'church'
  : t.landuse === 'cemetery' || t.amenity === 'grave_yard' ? 'cemetery'
  : t.amenity === 'parking' ? 'parking'
  : /^(industrial|garages|railway|construction|military|depot|quarry|landfill|brownfield)$/.test(t.landuse || '') || t.man_made === 'wastewater_plant' || /^(substation|plant)$/.test(t.power || '') ? 'works'
  : /^(commercial|retail)$/.test(t.landuse || '') ? 'retail'
  : /^(park|garden|recreation_ground|beach_resort)$/.test(t.leisure || '') || t.natural === 'beach' || t.landuse === 'recreation_ground' ? 'park'
  : t.landuse === 'allotments' ? 'allot'
  : t.landuse === 'residential' ? 'res'
  : /^(farmyard|farmland|meadow|grass|forest|village_green)$/.test(t.landuse || '') || t.natural === 'wood' ? 'rural'
  : null;
// the look of an untagged fence by its ground, as on the photos of such grounds
const BY_GROUND = {
  care: ['weld', 1.8, '#2f5d3a'], school: ['weld', 1.8, '#2f5d3a'], church: ['bars', 1.6, '#2b2b2b', ['brick']], cemetery: ['bars', 1.4, '#2b2b2b'],
  parking: ['chain', 2.0, '#8a8f8c'], works: ['panel', 2.2], retail: ['bars', 1.8, '#2b2b2b'], pitch: ['chain', 3.0, '#5d6b5a'],
  sport: ['weld', 2.0, '#2f5d3a'], play: ['weld', 1.2, '#2f5d3a'], dog: ['weld', 1.5, '#2f5d3a'], park: ['bars', 1.4, '#2b2b2b'],
  allot: ['chain', 1.5, '#7a7f7a'], rural: ['chain', 1.6, '#7a7f7a'], none: ['chain', 1.6, '#7a7f7a']
};
// a residential ground: the fences its photos show most (profiled sheet, close boards, welded panels, bars, chain-link)
const RESIDENTIAL = [['sheet', 1.8, '#2e2b28'], ['sheet', 1.8, '#5b3424'], ['sheet', 2.0, '#2c5a45'], ['boards', 1.8, '#8d8a80'],
  ['boards', 1.8, '#5b4030'], ['weld', 1.6, '#2f5d3a'], ['bars', 1.6, '#2b2b2b'], ['chain', 1.6, '#8a8f8c']];
// the look by the tags
function tagLook(t, ground) {
  const m = (t.fence_type || t.material || t.wall || '').toLowerCase();
  if (t.barrier === 'wall') {
    if (/brick/.test(m)) return ['brick', 2.0];
    if (/stone|gabion/.test(m)) return ['stone', /dry_stone/.test(m) ? 1.2 : 1.8];
    if (/noise/.test(m)) return ['slab', 3.0];
    if (/concrete|plaster|render/.test(m)) return ['plaster', 2.0, '#b5b2aa'];
    return ['slab', 2.5];
  }
  if (/chain|wire|mesh/.test(m)) return ground === 'pitch' ? ['chain', 3.0, '#5d6b5a'] : ['chain', ground === 'parking' ? 2.0 : ground === 'dog' ? 1.5 : 1.8, '#8a8f8c'];
  if (/railing/.test(m)) return ['bars', 1.1, '#a9aeae'];
  if (/bar|metal|steel|iron/.test(m)) return ['bars', 1.6, '#2b2b2b'];
  if (/pole|split_rail|^rail/.test(m)) return ['rail', 1.0, '#6b4e36'];
  if (/picket/.test(m)) return ['pickets', 1.4, '#6e4b34'];
  if (/wood|plank|board/.test(m)) return ['boards', 1.7, '#6e4b34'];
  if (/concrete/.test(m)) return ['panel', 2.0];
  if (/corrugat|sheet|profil/.test(m)) return ['sheet', 2.0, '#7a3b2a'];
  if (/brick/.test(m)) return ['brick', 1.8];
  if (/stone/.test(m)) return ['stone', 1.5];
  return null;
}
const hash = id => { let h = (+id) >>> 0; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// a grid of segments [ax, az, bx, bz, r, what], for queries out to pad metres
function SegGrid(cell, pad) {
  const g = new Map(), key = (i, j) => i * 100003 + j;
  return {
    add(ax, az, bx, bz, r, what) {
      const s = [ax, az, bx, bz, r, what], e = r + pad;
      for (let i = Math.floor((Math.min(ax, bx) - e) / cell); i <= Math.floor((Math.max(ax, bx) + e) / cell); i++)
        for (let j = Math.floor((Math.min(az, bz) - e) / cell); j <= Math.floor((Math.max(az, bz) + e) / cell); j++) { const k = key(i, j); if (!g.has(k)) g.set(k, []); g.get(k).push(s); }
    },
    // calls fn(segment, distance, cos of the angle to the direction ux, uz) for the segments nearer than r (≤ pad) + their own r
    near(x, z, r, ux, uz, fn) {
      const l = g.get(key(Math.floor(x / cell), Math.floor(z / cell))); if (!l) return;
      for (const s of l) {
        const dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz, t = L2 ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / L2)) : 0;
        const d = Math.hypot(s[0] + dx * t - x, s[1] + dz * t - z); if (d > r + s[4]) continue;
        fn(s, d, L2 ? Math.abs((dx * ux + dz * uz) / Math.sqrt(L2)) : 0);
      }
    }
  };
}

module.exports = function city({ cityFile, outFile, ways, nodes, nodeTags, relations, relTags, pip }) {
  const dir = path.dirname(cityFile);
  const load = (file, key) => { const f = path.join(dir, file); if (!fs.existsSync(f)) return null; const w = {}; new Function('window', fs.readFileSync(f, 'utf8'))(w); return w[key]; };
  const C = load(path.basename(cityFile), 'CITY'), S = load('schools.js', 'SCHOOLS'), P = load('parks.js', 'PARKS');
  const old = {}; new Function('window', fs.readFileSync(outFile, 'utf8'))(old); const Y = old.YARDS;
  const dec = a => { const o = []; let x = 0, z = 0; for (let i = 0; i + 1 < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push([x / 10, z / 10]); } return o; };
  const ringPts = a => { const o = []; for (let i = 0; i + 1 < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };

  // what is drawn already: the fences of the data, alongside which ours would stand twice
  const drawn = SegGrid(10, 1.5);
  const addLine = (p, r, what, grid = drawn) => { for (let i = 0; i + 3 < p.length; i += 2) grid.add(p[i], p[i + 1], p[i + 2], p[i + 3], r, what); };
  for (const [, , p] of (Y.works || []).concat(Y.schoolWorks || [])) addLine(p, 0, 'works');
  for (const [kind, , p] of P ? P.fences : []) if (kind === 'wall') addLine(p, 0, 'parks');   // src/landmarks/parks.js lowWall
  // the school grounds and the parks: a fence mostly in them is no plot fence of the private houses
  const grounds = [], parkRings = P ? P.parks.map(p => ringPts(p[2])) : [];
  if (S) for (const s of S.schools) for (const r of s[2]) grounds.push(ringPts(r));
  grounds.push(...parkRings);
  // the buildings (not the canopies on posts, style 12), their walls
  const walls = SegGrid(20, 0.8), bgrid = new Map(), bkey = (i, j) => i * 100003 + j, rings = [];
  const houses = SegGrid(30, 12);
  C.b.forEach((rec, id) => {
    if (!rec) return;
    for (let k = 7; k < rec.length; k++) {
      if (!rec[k] || rec[k].length < 6) continue;
      const r = dec(rec[k]), bb = [Infinity, Infinity, -Infinity, -Infinity];
      for (const [x, z] of r) { bb[0] = Math.min(bb[0], x); bb[1] = Math.min(bb[1], z); bb[2] = Math.max(bb[2], x); bb[3] = Math.max(bb[3], z); }
      for (let i = 0; i < r.length; i++) {
        const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
        if (rec[0] !== 12) walls.add(ax, az, bx, bz, 0, id);
      }
      if (k !== 7 || rec[0] === 12) continue;   // a courtyard (an inner ring) is open
      const o = { r, bb }; rings.push(o);
      for (let i = Math.floor(bb[0] / 20); i <= Math.floor(bb[2] / 20); i++) for (let j = Math.floor(bb[1] / 20); j <= Math.floor(bb[3] / 20); j++) { const kk = bkey(i, j); if (!bgrid.has(kk)) bgrid.set(kk, []); bgrid.get(kk).push(o); }
    }
  });
  const inBuilding = (x, z) => (bgrid.get(bkey(Math.floor(x / 20), Math.floor(z / 20))) || []).some(o => x > o.bb[0] && x < o.bb[2] && z > o.bb[1] && z < o.bb[3] && pip([x, z], o.r));
  // the roads (a half width over the line, as src/world/streets.js draws them) and the paths
  const HALF = { motorway: 6, trunk: 5, primary: 4.5, secondary: 4, tertiary: 3.5, residential: 2.8, unclassified: 2.8, living_street: 2.5, service: 1.7, track: 1.3, pedestrian: 2, footway: 0.7, path: 0.6, cycleway: 0.9, steps: 0.8 };
  const roads = SegGrid(20, 6);
  for (const w of ways.values()) {
    const hw = HALF[w.tags.highway]; if (!hw || w.tags.tunnel || w.tags.bridge || w.tags.layer > 0 || w.tags.area === 'yes') continue;   // the outline of a square is no road
    const p = w.refs.map(r => nodes.get(r)); if (p.some(q => !q)) continue;
    for (let i = 0; i + 1 < p.length; i++) roads.add(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], 0, hw);
  }
  // the grounds that tell the look of a fence: the areas with a CONTEXT, closed ways and the outer rings of relations
  const areas = [], agrid = new Map();
  const area = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return Math.abs(a / 2); };
  const addArea = (p, ctx, t) => {
    const bb = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, z] of p) { bb[0] = Math.min(bb[0], x); bb[1] = Math.min(bb[1], z); bb[2] = Math.max(bb[2], x); bb[3] = Math.max(bb[3], z); }
    if (bb[2] < -EDGE - 500 || bb[0] > EDGE + 500 || bb[3] < -EDGE - 500 || bb[1] > EDGE + 500) return;
    const o = { p, bb, ctx, t, a: area(p) }; areas.push(o);
    for (let i = Math.floor(bb[0] / 50); i <= Math.floor(bb[2] / 50); i++) for (let j = Math.floor(bb[1] / 50); j <= Math.floor(bb[3] / 50); j++) { const k = bkey(i, j); if (!agrid.has(k)) agrid.set(k, []); agrid.get(k).push(o); }
  };
  for (const w of ways.values()) { const ctx = CONTEXT(w.tags); if (!ctx || w.refs.length < 4 || w.refs[0] !== w.refs[w.refs.length - 1]) continue; const p = w.refs.map(r => nodes.get(r)); if (!p.some(q => !q)) addArea(p, ctx, w.tags); }
  for (const [id, members] of relations) {
    const ctx = CONTEXT(relTags.get(id) || {}); if (!ctx) continue;
    // join the outer members into rings
    const segs = members.map(m => ways.get(m)).filter(w => w && w.refs.every(r => nodes.has(r))).map(w => w.refs.slice());
    while (segs.length) {
      let cur = segs.shift();
      for (let k; cur[0] !== cur[cur.length - 1] && (k = segs.findIndex(s => s[0] === cur[cur.length - 1] || s[s.length - 1] === cur[cur.length - 1])) >= 0;) {
        const s = segs.splice(k, 1)[0]; cur = cur.concat(s[0] === cur[cur.length - 1] ? s.slice(1) : s.slice().reverse().slice(1));
      }
      if (cur.length >= 4 && cur[0] === cur[cur.length - 1]) addArea(cur.map(r => nodes.get(r)), ctx, relTags.get(id));
    }
  }
  const groundAt = (x, z) => { let best = null; for (const o of agrid.get(bkey(Math.floor(x / 50), Math.floor(z / 50))) || []) if (x > o.bb[0] && x < o.bb[2] && z > o.bb[1] && z < o.bb[3] && (!best || o.a < best.a) && pip([x, z], o.p)) best = o; return best; };
  // the grounds that are nobody's home (a hospital, a works, a shop, a church, a park, a pitch…) with a house of the
  // private sector in them (as tools/gardens-page.mjs picks the houses): tools/fences.mjs gives such a house no front
  // garden, tools/gardens-page.mjs no yard. tools/private-grounds.json [context, ring], for the tools only
  const HOMES = new Set(['res', 'rural', 'allot']), held = new Map();
  // the streets a front garden of tools/fences.mjs looks at (line classes 0–3 of citydata.js, primary to residential)
  const streets = SegGrid(30, 30);
  for (const l of C.l) if (l[0] <= 3) { const p = dec(l[2]); for (let i = 0; i + 1 < p.length; i++) streets.add(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], 0, 0); }
  C.b.forEach((rec, id) => {
    if (!rec || rec[0] > 5 || rec[3] >= 0 || !(rec[4] & 16) || rec[5] > 2 || (rec[6] & 6) || rec.length !== 8) return;
    const r = dec(rec[7]), a = area(r); if (a < 40 || a > 260) return;
    let x = 0, z = 0; for (const [px, pz] of r) { x += px; z += pz; }
    const g = groundAt(x / r.length, z / r.length);
    if (g && !HOMES.has(g.ctx) && Math.abs(x / r.length) < EDGE && Math.abs(z / r.length) < EDGE) { if (!held.has(g)) held.set(g, []); held.get(g).push(id); return; }
    // a house of the private sector on a street: the fences of its plot are left to its front garden
    let street = false; streets.near(x / r.length, z / r.length, 30, 1, 0, () => { street = true; });
    if (street) for (let i = 0; i < r.length; i++) houses.add(r[i][0], r[i][1], r[(i + 1) % r.length][0], r[(i + 1) % r.length][1], 0, id);
  });
  if (process.env.CITY_GROUNDS) for (const [g, ids] of held) console.log(g.ctx, JSON.stringify(g.t).slice(0, 90), ids.length, ids.slice(0, 6).join(' '), Math.round(g.p[0][0]), Math.round(g.p[0][1]));
  const homeless = [...held.keys()].map(g => [g.ctx, g.p.flatMap(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10])]);

  // why a sample of a fence along ux, uz is not ours: null when it is
  const why = (x, z, ux, uz) => {
    if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) return 'edge';
    if (Math.hypot(x - FORT[0], z - FORT[1]) < FORT[2] && !parkRings.some(g => pip([x, z], g))) return 'fortress';   // its park is ours
    if (x > GRIVA[0] && x < GRIVA[2] && z > GRIVA[1] && z < GRIVA[3]) return 'griva';
    let r = null;
    drawn.near(x, z, 1.5, ux, uz, (s, d, c) => { if (c > 0.8) r = s[5]; });
    if (r) return r;
    walls.near(x, z, 0.8, ux, uz, (s, d, c) => { if (c > 0.9) r = 'wall'; });
    if (r) return r;
    if (inBuilding(x, z)) { let edge = 1e9; walls.near(x, z, 0.3, ux, uz, (s, d) => { edge = Math.min(edge, d); }); if (edge > 0.3) return 'building'; }
    roads.near(x, z, 6, ux, uz, (s, d, c) => { if (c > 0.8 && d < s[5] - 0.3) r = 'road'; });
    return r;
  };

  const cut = cutter({ ways, nodes, nodeTags }, { along: true, more: true });
  const r1 = v => Math.round(v * 10) / 10;
  // the stretches of the piece q (flat x, z) that are ours: samples every STEP metres, test(x, z, ux, uz) null where a
  // sample is ours, else why not (told to left); runs of at least min metres pushed to out as { pts, s0, s1, L }
  const runsOf = (q, min, test, left, out) => {
    const S = [0]; for (let i = 2; i < q.length; i += 2) S.push(S[S.length - 1] + Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]));
    const at = s => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const f = (s - S[i - 1]) / (S[i] - S[i - 1] || 1), ux = (q[2 * i] - q[2 * i - 2]) / (S[i] - S[i - 1] || 1), uz = (q[2 * i + 1] - q[2 * i - 1]) / (S[i] - S[i - 1] || 1);
      return [q[2 * i - 2] + (q[2 * i] - q[2 * i - 2]) * f, q[2 * i - 1] + (q[2 * i + 1] - q[2 * i - 1]) * f, i, ux, uz]; };
    const total = S[S.length - 1], n = Math.max(1, Math.round(total / STEP));
    let from = null;
    const close = to => {
      if (from !== null && to - from >= min) {
        const a = at(from), b = at(to), pts = [a[0], a[1]];
        for (let i = a[2]; i < b[2]; i++) pts.push(q[2 * i], q[2 * i + 1]);
        pts.push(b[0], b[1]); out.push({ pts: pts.map(r1), s0: from, s1: to, L: to - from });
      }
      from = null;
    };
    for (let k = 0; k <= n; k++) {
      const s = total * k / n, [x, z, , ux, uz] = at(s), y = test(x, z, ux, uz);
      if (y) { left(y); close(Math.max(0, s - STEP / 2)); }
      else if (from === null) from = k ? s - STEP / 2 : 0;
    }
    close(total);
  };
  const fences = [], gates = [], stat = { ways: 0, km: 0, kinds: {}, why: {}, looks: { photo: 0, tags: 0, ground: 0 }, private: 0 };
  const debug = [], WHY = new Set((process.env.CITY_FENCES_WHY || '').split(',')), WHYS = {};
  for (const [id, w] of ways) {
    const t = w.tags, dog = t.leisure === 'dog_park' && !t.barrier && w.refs.length > 3 && w.refs[0] === w.refs[w.refs.length - 1];   // a dog park: fenced
    if (t.barrier !== 'fence' && t.barrier !== 'wall' && !dog) continue;
    if (SKIP.has(+id) || w.refs.length < 2 || !w.refs.every(r => nodes.has(r))) continue;
    const p = w.refs.map(r => nodes.get(r));
    // a plot fence of the private houses: left to the gardens (not on a school ground nor in a park)
    let all = 0, priv = 0, onGround = 0;
    for (let i = 0; i + 1 < p.length; i++) {
      const L = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]), n = Math.max(1, Math.ceil(L / 2));
      for (let k = 0; k < n; k++) {
        const x = p[i][0] + (p[i + 1][0] - p[i][0]) * k / n, z = p[i][1] + (p[i + 1][1] - p[i][1]) * k / n; all++;
        let hit = false; houses.near(x, z, 12, 1, 0, () => { hit = true; }); if (hit) priv++;
        if (grounds.some(g => pip([x, z], g))) onGround++;
      }
    }
    if (WHY.has(id)) console.log('way', id, 'private', priv, 'of', all, 'on a ground', onGround);
    if (priv > 0.3 * all && onGround <= 0.5 * all) { stat.private++; continue; }
    // the pieces between the openings, and the openings
    const pieces = [], opens = [];
    cut(w, q => pieces.push(q), g => opens.push(g));
    const runs = [];
    for (const q of pieces) runsOf(q, MIN_RUN, (x, z, ux, uz) => why(x, z, ux, uz), y => {
      stat.why[y] = (stat.why[y] || 0) + STEP;
      if (WHY.has(id)) { WHYS[id] = WHYS[id] || {}; WHYS[id][y] = (WHYS[id][y] || 0) + STEP; }
    }, runs);
    if (!runs.length) continue;
    // the look: the photos, the tags, the ground
    const mid = runs.reduce((a, b) => (b.L > a.L ? b : a)).pts, mk = (mid.length >> 2) << 1, mx = mid[mk], mz = mid[mk + 1];
    const ex = mid[Math.min(mk + 2, mid.length - 2)] - mid[Math.max(mk - 2, 0)], ez = mid[Math.min(mk + 3, mid.length - 1)] - mid[Math.max(mk - 1, 1)], el = Math.hypot(ex, ez) || 1;
    let gr = null;
    for (const s of [1.5, -1.5]) { const o = groundAt(mx - ez / el * s, mz + ex / el * s); if (o && (!gr || o.a < gr.a)) gr = o; }
    const ground = gr ? gr.ctx : 'none';
    let look = PHOTO[id] ? (stat.looks.photo++, PHOTO[id]) : null;
    if (!look) { look = tagLook(t, ground); if (look) stat.looks.tags++; }
    if (!look) { look = ground === 'res' ? RESIDENTIAL[Math.floor(hash(id) * RESIDENTIAL.length)] : BY_GROUND[ground] || BY_GROUND.none; stat.looks.ground++; }
    const tagH = parseFloat(t.height), [kind, h0, colour = null, pier = null, plinth = null] = look;
    const h = !PHOTO[id] && tagH >= 0.5 && tagH <= 4 ? tagH : h0;
    const entry = (pts) => { const e = [kind, h, pts, colour, pier, plinth]; while (e[e.length - 1] === null) e.pop(); return e; };
    for (const run of runs) { fences.push(entry(run.pts)); debug.push([+id, fences.length - 1, kind, Math.round(run.L)]); stat.km += run.L / 1000; }
    stat.ways++; stat.kinds[kind] = (stat.kinds[kind] || 0) + 1;
    // the openings that a run of ours ends at; a vehicle gate's leaf rolls back beside the longer run
    for (const g of opens) {
      const [gx, gz, ux, uz, gw, type] = g, a = [gx - ux * gw / 2, gz - uz * gw / 2], b = [gx + ux * gw / 2, gz + uz * gw / 2];
      const end = (P, Q) => Math.hypot(P[0] - Q[0], P[1] - Q[1]) < 0.6;
      let before = null, after = null;
      for (const run of runs) { const q = run.pts, s = [q[0], q[1]], e = [q[q.length - 2], q[q.length - 1]];
        if (end(e, a) || end(s, a)) before = run; if (end(s, b) || end(e, b)) after = run; }
      if (!before && !after) continue;
      let o = [gx, gz, ux, uz, gw, type];
      if (type === 0) {
        if (after && after.L >= gw + 0.6) o = [gx, gz, ux, uz, gw, 0];
        else if (before && before.L >= gw + 0.6) o = [gx, gz, -ux, -uz, gw, 0];
        else o = [gx, gz, ux, uz, gw, 1];
      }
      gates.push([...o, colour, h, kind, pier]);
    }
  }
  // the grey walls of citydata.js that these fences cover for the most part are left to them; where they cover one in
  // part, ours give way to it (as src/landmarks/industry.js worksSkipLine decides: the middle of the wall on a fence of
  // the works or the schools, or COVERED of it under these fences and those). Not the grey walls on the low walls of the
  // parks: the page does not draw them (src/world/landmark-fences.mjs parkWallSkip)
  const others = SegGrid(10, 1), drop = new Set();
  for (const [, , q] of (Y.works || []).concat(Y.schoolWorks || [])) addLine(q, 0, -1, others);
  const parkWall = parkWallSkip(P);
  const greys = C.l.filter(l => l[0] === 12).map(l => dec(l[2]).flat()).filter(q => Math.hypot(q[0] - FORT[0], q[1] - FORT[1]) > FORT[2] + 40 && !parkWall(q));
  let kept = 0, given = 0;
  for (let pass = 0; pass < 4; pass++) {
    const ours = SegGrid(10, 1); let more = false; kept = 0; given = 0;
    fences.forEach(([, , q], k) => { if (!drop.has(k)) addLine(q, 0, k, ours); });
    for (const q of greys) {
      const k = (q.length >> 2) << 1; let mid = false;
      others.near(q[k], q[k + 1], 1, 0, 0, () => { mid = true; });
      if (mid) continue;
      const cover = wallCover(q, (x, z) => { let hit = false; ours.near(x, z, 1, 0, 0, () => { hit = true; }); if (!hit) others.near(x, z, 1, 0, 0, () => { hit = true; }); return hit; });
      if (cover >= COVERED) { kept++; continue; }
      if (cover === 0) continue;
      given++;
      for (let i = 0; i + 3 < q.length; i += 2) {
        const m = Math.max(1, Math.ceil(Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1])));
        for (let j = 0; j <= m; j++) ours.near(q[i] + (q[i + 2] - q[i]) * j / m, q[i + 1] + (q[i + 3] - q[i + 1]) * j / m, 1, 0, 0, sg => { if (!drop.has(sg[5])) { drop.add(sg[5]); more = true; } });
      }
    }
    if (!more) break;
  }
  /* the hedges (barrier=hedge, no more tags on any of them): every one in the square of the city, those of the parks
     and of the fortress too (src/landmarks/hedges.js draws them all, src/landmarks/parks.js no longer does). Not
     inside a building nor against its wall, not on a road; open where a road, a path or a railway crosses or meets
     it (the cutter, as for the fences: a path that runs along it over its nodes is no opening). The look: the street
     photos (tools/hedge-photos.js), else clipped, 1.1 m high (1.05 m in a park) and 0.8 m wide.
     YARDS.hedges [kind, height, points, width] */
  const hedges = [], hs = { ways: 0, km: 0, photo: 0, kinds: {}, why: {} };
  const hwhy = (x, z, ux, uz, half) => {
    if (Math.abs(x) > EDGE || Math.abs(z) > EDGE) return 'edge';
    if (x > GRIVA[0] && x < GRIVA[2] && z > GRIVA[1] && z < GRIVA[3]) return 'griva';
    if (inBuilding(x, z)) return 'building';
    let r = null;
    walls.near(x, z, Math.min(half, 0.8), ux, uz, (s, d, c) => { if (c > 0.9) r = 'wall'; });
    if (r) return r;
    roads.near(x, z, 6, ux, uz, (s, d, c) => { if (c > 0.8 && d < s[5] + half - 0.3) r = 'road'; });
    return r;
  };
  for (const [id, w] of ways) {
    if (w.tags.barrier !== 'hedge' || w.refs.length < 2 || !w.refs.every(r => nodes.has(r))) continue;
    const p = w.refs.map(r => nodes.get(r)), mid = p[p.length >> 1];
    if (p.every(([x, z]) => Math.abs(x) > EDGE || Math.abs(z) > EDGE)) continue;
    const photo = HEDGE_PHOTO[id], [kind, h, wd] = photo || ['clip', parkRings.some(g => pip(mid, g)) ? 1.05 : 1.1, 0.8];
    const pieces = [], runs = [];
    cut(w, q => pieces.push(q), () => {});
    for (const q of pieces) runsOf(q, 1.5, (x, z, ux, uz) => hwhy(x, z, ux, uz, wd / 2), y => { hs.why[y] = (hs.why[y] || 0) + STEP; }, runs);
    if (!runs.length) continue;
    for (const run of runs) { hedges.push([kind, h, run.pts, wd]); hs.km += run.L / 1000; }
    hs.ways++; if (photo) hs.photo++; hs.kinds[kind] = (hs.kinds[kind] || 0) + 1;
  }
  Y.hedges = hedges; require('./school-hand.js').byHand(Y);   // Parādes iela: its hedges are set by hand
  const city = [], cityDebug = [];
  fences.forEach((f, k) => { if (!drop.has(k)) { city.push(f); cityDebug.push([debug[k][0], city.length - 1, debug[k][2], debug[k][3]]); } });
  Y.city = city; Y.cityGates = gates.filter(g => city.some(([, , q]) => { for (let i = 0; i + 1 < q.length; i += 2) if (Math.hypot(q[i] - g[0], q[i + 1] - g[1]) < g[4] / 2 + 0.7) return true; return false; }));
  fs.writeFileSync(outFile, '/* The yards of the blocks of flats from OpenStreetMap (© OpenStreetMap contributors, ODbL), built by tools/yards.js */\nwindow.YARDS = ' + JSON.stringify(Y) + ';\n');
  fs.writeFileSync(path.join(__dirname, 'private-grounds.json'), '[\n' + homeless.map(g => JSON.stringify(g)).join(',\n') + '\n]\n');
  if (WHY.size > 1) console.log(WHYS);
  if (process.env.CITY_FENCES_DEBUG) fs.writeFileSync(process.env.CITY_FENCES_DEBUG, JSON.stringify(cityDebug));
  const whyKm = Object.fromEntries(Object.entries(stat.why).map(([k, v]) => [k, +(v / 1000).toFixed(1)]));
  console.log(`city fences: ${stat.ways} ways, ${city.length} runs, ${(city.reduce((a, [, , q]) => { for (let i = 0; i + 3 < q.length; i += 2) a += Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]); return a; }, 0) / 1000).toFixed(1)} km, ${Y.cityGates.length} openings;`
    + ` looks ${JSON.stringify(stat.looks)}, kinds ${JSON.stringify(stat.kinds)}; left out (km) ${JSON.stringify(whyKm)}, ${stat.private} plot fences of the private houses;`
    + ` grey walls left to the fences ${kept}, kept where the fences cover them in part ${given} (${drop.size} runs given way);`
    + ` ${homeless.length} grounds that are nobody's home hold ${[...held.values()].reduce((a, l) => a + l.length, 0)} houses (tools/private-grounds.json)`
    + `; hedges: ${hs.ways} ways, ${hedges.length} runs, ${hs.km.toFixed(2)} km, looks of the photos ${hs.photo}, kinds ${JSON.stringify(hs.kinds)}, left out (m) ${JSON.stringify(Object.fromEntries(Object.entries(hs.why).map(([k, v]) => [k, Math.round(v)])))}`);
};
