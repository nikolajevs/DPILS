/* The fences and walls of the industrial grounds (landuse=industrial) for tools/yards.js --industry.

   Kept: barrier=fence and barrier=wall ways of OpenStreetMap that run for the most part in an industrial ground or on
   its edge (within 3 m: the fence of a ground is mapped on its boundary), inside the square of the city and not on a
   school ground or in a park. The look [kind, height, colour, pier, plinth] from the street photos of Mapillary
   (tools/fence-photos.js), else from the tags, as the industrial fences of the city are on the photos:
   - panel: the Soviet concrete fence panels, 2.5 m, the default of an untagged fence or wall here;
   - brick: a brick wall; sheet: profiled metal sheet; mesh: chain-link with three strands of barbed wire on arms;
   - bars: welded steel bars (a railing: 1.1 m); and the other kinds of the photos (tools/fence-photos.js).
   Openings: at a gate node (barrier=gate, lift_gate, swing_gate, sliding_gate), at a node shared with a road, path or
   railway, and where one of those crosses the line without a node, the line is cut. A gate is
   [x, z, ux, uz, width, type] in YARDS.workGates, type 0 a gate for vehicles, 1 a wicket, 2 a lift gate, 3 a railway
   gate; ux, uz along the fence. The fences are [kind, height, points, colour, pier, plinth] in YARDS.works.
   Where OSM has no fence, one is drawn along the outline of the ground (below, «The outlines»), its look picked by the
   id of the ground: the same at every build. */
'use strict';
const fs = require('fs');

// way id → [kind, height, colour, pier, plinth], from the photos (tools/fence-photos.js, Mapillary image ids beside them)
const PHOTO = require('./fence-photos.js');
const HEIGHT = { panel: 2.5, brick: 2.2, sheet: 2.0, mesh: 2.0, bars: 1.8 };
const GATES = /^(gate|lift_gate|swing_gate|sliding_gate)$/;
// the look [kind, height, colour, pier, plinth] of a way: the photos, else the tags (a railing: low bars)
const lookOf = (id, t) => {
  if (PHOTO[id]) return PHOTO[id];
  const m = (t.fence_type || t.material || t.wall || '').toLowerCase(), tagH = parseFloat(t.height), h = k => (tagH >= 0.8 && tagH <= 4 ? tagH : HEIGHT[k]);
  if (/brick/.test(m)) return ['brick', h('brick')];
  if (/corrugated|sheet|metal_sheet|profil/.test(m)) return ['sheet', h('sheet')];
  if (/chain|wire|mesh/.test(m)) return ['mesh', h('mesh')];
  if (/railing/.test(m)) return ['bars', tagH >= 0.8 && tagH <= 4 ? tagH : 1.1, '#a9aeae'];
  if (/bar|metal|steel|iron/.test(m)) return ['bars', h('bars')];
  return ['panel', h('panel')];
};
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };

/* Cuts the OSM fence or wall way w at its openings: at a gate node, at a node shared with a road, path or railway,
   and where one of those crosses it without a node. Calls piece(points) for each run of fence and gate(entry) for
   each opening ([x, z, ux, uz, width, type] as in YARDS.workGates); returns the length of fence. Also used for the
   school grounds (tools/school-fences.js) and the rest of the city (tools/city-fences.js), with
   - along: a node shared with a road or path that runs along the fence (it has the next or the last node of the fence
     too) is no opening;
   - more: a stile, a turnstile, a kissing gate, a bollard, a cycle barrier or an entrance of the way is an opening for
     walkers, a wicket. */
const WICKETS = /^(stile|turnstile|full-height_turnstile|kissing_gate|bollard|cycle_barrier|entrance|hampshire_gate)$/;
function cutter({ ways, nodes, nodeTags }, { along = false, more = false } = {}) {
  // what passes through a fence: roads, paths and railways, with the width of their opening
  const passes = [], onPass = new Map(), passesAt = new Map();
  for (const w of ways.values()) {
    const t = w.tags; let wd = 0;
    if (t.highway) wd = /^(footway|path|steps|pedestrian|cycleway|bridleway)$/.test(t.highway) ? 1.4 : 4.5;
    else if (t.railway === 'rail' || t.railway === 'industrial') wd = 5;
    if (!wd || !w.refs.every(r => nodes.has(r))) continue;
    const type = t.railway ? 3 : wd < 2 ? 1 : 0, q = { p: w.refs.map(r => nodes.get(r)), wd, type, refs: new Set(w.refs) };
    for (const r of w.refs) { if (!onPass.has(r) || onPass.get(r)[0] < wd) onPass.set(r, [wd, type]); if (!passesAt.has(r)) passesAt.set(r, []); passesAt.get(r).push(q); }
    passes.push(q);
  }
  const r1 = v => Math.round(v * 10) / 10;
  return (w, piece0, gate) => {
    const p = w.refs.map(r => nodes.get(r));
    let length = 0;
    // the arc length at each point, and the cuts [s, width, type]
    const S = [0]; for (let i = 1; i < p.length; i++) S.push(S[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const cuts = [];
    w.refs.forEach((r, i) => {
      const g = nodeTags.get(r);
      let on = onPass.get(r);
      if (on && along && passesAt.get(r).every(q => q.refs.has(w.refs[i - 1]) || q.refs.has(w.refs[i + 1]))) on = null;   // a path along the fence
      if (g && GATES.test(g.barrier || '')) cuts.push([S[i], on ? on[0] : g.barrier === 'gate' && /foot|wicket/.test(g.access || g.gate || '') ? 1.4 : 4.5, g.barrier === 'lift_gate' ? 2 : on ? on[1] : 0]);
      else if (g && more && WICKETS.test(g.barrier || '')) cuts.push([S[i], on ? on[0] : 1.4, on ? on[1] : 1]);
      else if (on) cuts.push([S[i], on[0], on[1]]);
    });
    for (const q of passes) for (let i = 0; i + 1 < p.length; i++) for (let j = 0; j + 1 < q.p.length; j++) {
      if (q.refs.has(w.refs[i]) || q.refs.has(w.refs[i + 1])) continue;   // met at a node, counted above
      const [ax, az] = p[i], [bx, bz] = p[i + 1], [cx, cz] = q.p[j], [dx, dz] = q.p[j + 1];
      const den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(den) < 1e-9) continue;
      const u = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den, v = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den;
      if (u > 0 && u < 1 && v >= 0 && v <= 1) cuts.push([S[i] + u * (S[i + 1] - S[i]), q.wd, q.type]);
    }
    cuts.sort((a, b) => a[0] - b[0]);
    const at = s => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const f = (s - S[i - 1]) / (S[i] - S[i - 1] || 1);
      return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f, i]; };
    let from = 0;
    const piece = to => {
      if (to - from < 0.5) return;
      const a = at(from), b = at(to), pts = [a[0], a[1]];
      for (let i = a[2]; i < b[2]; i++) pts.push(p[i][0], p[i][1]);
      pts.push(b[0], b[1]);
      piece0(pts.map(r1)); length += to - from;
    };
    for (const [s, wd, type] of cuts) {
      const lo = Math.max(0, s - wd / 2), hi = Math.min(S[S.length - 1], s + wd / 2);
      if (hi <= from) continue;
      piece(lo);
      const a = at(Math.max(lo, from)), b = at(hi), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > 1) gate([r1((a[0] + b[0]) / 2), r1((a[1] + b[1]) / 2), +((b[0] - a[0]) / L).toFixed(3), +((b[1] - a[1]) / L).toFixed(3), r1(L), type]);
      from = hi;
    }
    piece(S[S.length - 1]);
    return length;
  };
}

module.exports = function industry({ cityFile, outFile, ways, nodes, nodeTags, relations, relTags, pip, keep }) {
  const closed = refs => refs.length > 3 && refs[0] === refs[refs.length - 1];
  // the grounds: the closed ways, and the outer members of the relations joined into rings; id: the way or relation
  const zones = [], zoneAt = [], ZONES = new Map(), zkey = (i, j) => i * 100003 + j;
  const addZone = (id, p) => {
    if (p.length < 4) return;
    const bb = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, z] of p) { bb[0] = Math.min(bb[0], x); bb[1] = Math.min(bb[1], z); bb[2] = Math.max(bb[2], x); bb[3] = Math.max(bb[3], z); }
    zones.push(p); zoneAt.push(id); const o = { p, bb };
    for (let i = Math.floor((bb[0] - 3) / 50); i <= Math.floor((bb[2] + 3) / 50); i++) for (let j = Math.floor((bb[1] - 3) / 50); j <= Math.floor((bb[3] + 3) / 50); j++) { const k = zkey(i, j); if (!ZONES.has(k)) ZONES.set(k, []); ZONES.get(k).push(o); }
  };
  for (const [id, w] of ways) if (w.tags.landuse === 'industrial' && closed(w.refs) && w.refs.every(r => nodes.has(r))) addZone('w' + id, w.refs.map(r => nodes.get(r)));
  for (const [id, members] of relations) if (relTags.get(id)?.landuse === 'industrial') {
    const segs = members.map(m => ways.get(m)).filter(w => w && w.refs.every(r => nodes.has(r))).map(w => w.refs.slice());
    let k = 0;
    while (segs.length) {
      let cur = segs.shift();
      for (let j; cur[0] !== cur[cur.length - 1] && (j = segs.findIndex(s => s[0] === cur[cur.length - 1] || s[s.length - 1] === cur[cur.length - 1])) >= 0;) {
        const s = segs.splice(j, 1)[0]; cur = cur.concat(s[0] === cur[cur.length - 1] ? s.slice(1) : s.slice().reverse().slice(1));
      }
      if (closed(cur)) addZone('r' + id + '.' + k++, cur.map(r => nodes.get(r)));
    }
  }
  // in a ground, or on its edge (within 3 m): a fence along the boundary of a ground is its fence
  const ringDist = (x, z, p) => { let d = 1e9; for (let i = 0; i + 1 < p.length; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); d = Math.min(d, Math.hypot(ax + dx * t - x, az + dz * t - z)); } return d; };
  const onGround = (x, z) => (ZONES.get(zkey(Math.floor(x / 50), Math.floor(z / 50))) || []).some(o => x > o.bb[0] - 3 && x < o.bb[2] + 3 && z > o.bb[1] - 3 && z < o.bb[3] + 3 && (pip([x, z], o.p) || ringDist(x, z, o.p) < 3));
  const inCity = ([x, z]) => Math.abs(x) <= 3480 && Math.abs(z) <= 3480;
  const cut = cutter({ ways, nodes, nodeTags });
  const r1 = v => Math.round(v * 10) / 10;
  const works = [], gates = [], stat = {};
  let length = 0;
  for (const [id, w] of ways) {
    const t = w.tags;
    if (t.barrier !== 'fence' && t.barrier !== 'wall') continue;
    if (!w.refs.every(r => nodes.has(r)) || w.refs.length < 2) continue;
    const p = w.refs.map(r => nodes.get(r)), mid = p[p.length >> 1];
    // most of it in or on the edge of a ground: sampled every 2 m
    let n = 0, on = 0;
    for (let i = 0; i + 1 < p.length; i++) {
      const L = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]), m = Math.max(1, Math.round(L / 2));
      for (let k = 0; k < m; k++) { n++; if (onGround(p[i][0] + (p[i + 1][0] - p[i][0]) * (k + 0.5) / m, p[i][1] + (p[i + 1][1] - p[i][1]) * (k + 0.5) / m)) on++; }
    }
    if (on < 0.5 * n || !keep(mid)) continue;
    const [kind, h, colour = null, pier = null, plinth = null] = lookOf(+id, t);
    const entry = q => { const e = [kind, h, q, colour, pier, plinth]; while (e[e.length - 1] === null) e.pop(); return e; };
    length += cut(w, q => { if (inCity([q[(q.length >> 2) << 1], q[((q.length >> 2) << 1) + 1]])) works.push(entry(q)); }, g => { if (inCity(g)) gates.push(g); });
    stat[kind] = (stat[kind] || 0) + 1;
  }
  // The outlines of the grounds that OSM gives no fence: a fence of concrete panels (or chain-link or bars, one kind to a
  // ground) along the outline, at least 6 m at a time, not on or by a house, a road, a path, a railway, water, another
  // fence or a school ground or park. A road that crosses the outline between two such runs gets a gate.
  const cell = 20, grid = new Map(), keyOf = (i, j) => i * 100003 + j;
  const addSeg = (ax, az, bx, bz, r, why) => {
    for (let i = Math.floor((Math.min(ax, bx) - r) / cell); i <= Math.floor((Math.max(ax, bx) + r) / cell); i++)
      for (let j = Math.floor((Math.min(az, bz) - r) / cell); j <= Math.floor((Math.max(az, bz) + r) / cell); j++) {
        const k = keyOf(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([ax, az, bx, bz, r, why]);
      }
  };
  const segDist = (x, z, [ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); return Math.hypot(ax + dx * t - x, az + dz * t - z); };
  const blockedBy = (x, z) => { const l = grid.get(keyOf(Math.floor(x / cell), Math.floor(z / cell))); if (!l) return null;
    let why = null; for (const g of l) if (segDist(x, z, g) < g[4]) { if (g[5] !== 'road') return g[5]; why = 'road'; } return why; };
  const polys = [], polyGrid = new Map();
  const addPoly = p => { const bb = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, z] of p) { bb[0] = Math.min(bb[0], x); bb[1] = Math.min(bb[1], z); bb[2] = Math.max(bb[2], x); bb[3] = Math.max(bb[3], z); }
    const o = { p, bb }; for (let i = Math.floor(bb[0] / cell); i <= Math.floor(bb[2] / cell); i++) for (let j = Math.floor(bb[1] / cell); j <= Math.floor(bb[3] / cell); j++) { const k = keyOf(i, j); if (!polyGrid.has(k)) polyGrid.set(k, []); polyGrid.get(k).push(o); } };
  const inPoly = (x, z) => (polyGrid.get(keyOf(Math.floor(x / cell), Math.floor(z / cell))) || []).some(o => x >= o.bb[0] && x <= o.bb[2] && z >= o.bb[1] && z <= o.bb[3] && pip([x, z], o.p));
  const ROADW = { motorway: 8, trunk: 8, primary: 7, secondary: 6.5, tertiary: 5.5, residential: 4.5, unclassified: 4.5, living_street: 4, service: 3, track: 2.5 };
  for (const w of ways.values()) {
    const t = w.tags; if (!w.refs.every(r => nodes.has(r))) continue;
    const p = w.refs.map(r => nodes.get(r)); let r = 0, why = 'other';
    if (t.building || t['building:part']) { r = 1; if (closed(w.refs)) addPoly(p); }
    else if (t.highway) { r = ROADW[t.highway] || 1.6; why = ROADW[t.highway] ? 'road' : 'path'; }
    else if (t.railway === 'rail' || t.railway === 'industrial' || t.railway === 'tram') r = 3;
    else if (t.barrier) r = 3;
    else if (t.natural === 'water' || t.waterway === 'riverbank' || t.waterway) { r = t.waterway && !closed(w.refs) ? 3 : 1; if (closed(w.refs) && !t.waterway?.match(/^(river|stream|canal|ditch|drain)$/)) addPoly(p); }
    if (!r) continue;
    for (let i = 0; i + 1 < p.length; i++) addSeg(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], r, why);
  }
  for (const [, , q] of works) for (let i = 0; i + 3 < q.length; i += 2) addSeg(q[i], q[i + 1], q[i + 2], q[i + 3], 4, 'other');
  const area = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return Math.abs(a / 2); };
  const LOOKS = ['panel', 'panel', 'panel', 'panel', 'panel', 'panel', 'mesh', 'mesh', 'bars', 'panel'];
  // the stretches of an outline that a photo shows: [x, z on it, look]
  const SEEN = [[52, -1287.7, ['chain', 1.7, '#e4e6e4', ['block', '#e4e6e4']]]];   // 497630974617030 (2020): Višķu 15, white frames of chain-link between white posts along the street
  let outline = 0, outRuns = 0, outGates = 0;
  zones.forEach((z, zi) => {
    if (z.length < 4 || area(z) < 2000) return;
    const kind = LOOKS[Math.floor(hash(zoneAt[zi]) * LOOKS.length)];   // one look to a ground, the same at every build
    // the outline every metre: [x, z, vertex, why blocked]
    const S = [];
    for (let i = 0; i + 1 < z.length; i++) {
      const [ax, az] = z[i], [bx, bz] = z[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L));
      for (let k = 0; k < n; k++) { const x = ax + (bx - ax) * k / n, y = az + (bz - az) * k / n;
        const out = Math.abs(x) > 3480 || Math.abs(y) > 3480 || !keep([x, y]);
        S.push([x, y, k === 0, out ? 'other' : blockedBy(x, y) || (inPoly(x, y) ? 'other' : null)]); }
    }
    // start at a blocked point, so that no run wraps over the end of the ring
    const b0 = S.findIndex(s => s[3]); const R = b0 < 0 ? S.concat([S[0]]) : S.slice(b0).concat(S.slice(0, b0));
    const runs = []; let cur = null, gap = null;
    for (let i = 0; i < R.length; i++) {
      const s = R[i];
      if (!s[3]) { if (!cur) cur = { pts: [], gap }; if (s[2] || !cur.pts.length || i + 1 === R.length || R[i + 1][3]) cur.pts.push(s); }
      else { if (cur) { runs.push(cur); cur = null; gap = []; } if (gap) gap.push(s); }
    }
    if (cur) runs.push(cur);
    let prev = null;
    for (const run of runs) {
      let L = 0; for (let i = 1; i < run.pts.length; i++) L += Math.hypot(run.pts[i][0] - run.pts[i - 1][0], run.pts[i][1] - run.pts[i - 1][1]);
      if (L < 6) { prev = null; continue; }
      const seen = run.pts.slice(1).map((s, i) => SEEN.find(([x, z]) => segDist(x, z, [run.pts[i][0], run.pts[i][1], s[0], s[1]]) < 1.5)?.[2]);
      for (let i = 0, j; i < seen.length; i = j) { for (j = i + 1; j < seen.length && seen[j] === seen[i];) j++; const [k, h, ...more] = seen[i] || [kind, HEIGHT[kind]]; works.push([k, h, run.pts.slice(i, j + 1).flatMap(s => [r1(s[0]), r1(s[1])]), ...more]); }
      outline += L; outRuns++;
      // a gate across a road between this run and the last one
      const g = run.gap;
      if (prev && g && g.length >= 3 && g.length <= 14 && g.some(s => s[3] === 'road') && g.every(s => s[3] === 'road' || s[3] === 'path')) {
        const a = prev.pts[prev.pts.length - 1], b = run.pts[0], D = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (D > 2.5 && D < 15) { gates.push([r1((a[0] + b[0]) / 2), r1((a[1] + b[1]) / 2), +((b[0] - a[0]) / D).toFixed(3), +((b[1] - a[1]) / D).toFixed(3), r1(D - 0.6), 0]); outGates++; }
      }
      prev = run;
    }
    for (const s of S) if (!s[3]) addSeg(s[0], s[1], s[0], s[1], 2, 'other');   // a neighbour's shared edge is fenced once
  });
  console.log(`outlines: ${outRuns} runs, ${(outline / 1000).toFixed(1)} km, ${outGates} gates`);
  const old = {}; new Function('window', fs.readFileSync(outFile, 'utf8'))(old);
  const Y = old.YARDS; Y.works = works; Y.workGates = gates;
  // a fence of a yard district (tools/yards.js --box, --relation) that is one of these is drawn here only
  const n0 = Y.fences.length;
  Y.fences = Y.fences.filter(([, , q]) => { const k = (q.length >> 2) << 1, m = [q[k], q[k + 1]]; return !(zones.some(z => pip(m, z)) && keep(m)); });
  if (n0 > Y.fences.length) console.log(`${n0 - Y.fences.length} fences of the yards left to the industrial grounds`);
  fs.writeFileSync(outFile, '/* The yards of the blocks of flats from OpenStreetMap (© OpenStreetMap contributors, ODbL), built by tools/yards.js */\nwindow.YARDS = ' + JSON.stringify(Y) + ';\n');
  console.log(`${zones.length} industrial grounds: ${works.length} fence runs, ${(length / 1000).toFixed(1)} km, ${gates.length} openings; ways by kind ${JSON.stringify(stat)}`);
};
module.exports.cutter = cutter;
