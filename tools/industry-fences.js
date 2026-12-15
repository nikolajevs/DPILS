/* The fences and walls of the industrial grounds (landuse=industrial) for tools/yards.js --industry.

   Kept: barrier=fence and barrier=wall ways of OpenStreetMap whose middle lies in an industrial ground and not on a
   school ground or in a park. The kind, from the tags and, where the tags say nothing, from street photos of Mapillary
   (PHOTO below, 2020–2025, CC BY-SA), as the industrial fences of the city are on the photos:
   - panel: the Soviet concrete fence panels, 2.5 m, the default of an untagged fence or wall here;
   - brick: a brick wall; sheet: profiled metal sheet; mesh: chain-link with three strands of barbed wire on arms;
   - bars: welded steel bars.
   Openings: at a gate node (barrier=gate, lift_gate, swing_gate, sliding_gate), at a node shared with a road, path or
   railway, and where one of those crosses the line without a node, the line is cut. A gate is
   [x, z, ux, uz, width, type] in YARDS.workGates, type 0 a gate for vehicles, 1 a wicket, 2 a lift gate, 3 a railway
   gate; ux, uz along the fence. The fences are [kind, height, points] in YARDS.works. */
'use strict';
const fs = require('fs');

// way id → kind, from the photos (Mapillary image ids beside them)
const PHOTO = {
  1060315814: 'panel',   // 321003319404726: grey panels 2.5 m along the footway
  868731200: 'panel',    // 2588050374820897: panels by the tram depot
  804454218: 'bars',     // 1567211773485029: light steel bars on the corner
  1081850720: 'bars', 1081850721: 'bars', 1083007526: 'bars',   // Naftas bāze: 4064626260297200, 3225982101052750, 1243899416146186
  368642580: 'bars',     // 135076192484321: blue steel bars and gate
};
const HEIGHT = { panel: 2.5, brick: 2.2, sheet: 2.0, mesh: 2.0, bars: 1.8 };
const GATES = /^(gate|lift_gate|swing_gate|sliding_gate)$/;
const kindOf = (id, t) => {
  if (PHOTO[id]) return PHOTO[id];
  const m = (t.fence_type || t.material || t.wall || '').toLowerCase();
  if (/brick/.test(m)) return 'brick';
  if (/corrugated|sheet|metal_sheet|profil/.test(m)) return 'sheet';
  if (/chain|wire|mesh/.test(m)) return 'mesh';
  if (/bar|metal|railing|steel|iron/.test(m)) return 'bars';
  return 'panel';
};

module.exports = function industry({ cityFile, outFile, ways, nodes, nodeTags, relations, relTags, pip, keep }) {
  const zones = [];
  for (const w of ways.values()) if (w.tags.landuse === 'industrial' && w.refs.every(r => nodes.has(r))) zones.push(w.refs.map(r => nodes.get(r)));
  for (const [id, members] of relations) if (relTags.get(id)?.landuse === 'industrial')
    for (const wid of members) { const w = ways.get(wid); if (w && w.refs.every(r => nodes.has(r))) zones.push(w.refs.map(r => nodes.get(r))); }
  // what passes through a fence: roads, paths and railways, with the width of their opening
  const passes = [], onPass = new Map();
  for (const w of ways.values()) {
    const t = w.tags; let wd = 0;
    if (t.highway) wd = /^(footway|path|steps|pedestrian|cycleway|bridleway)$/.test(t.highway) ? 1.4 : 4.5;
    else if (t.railway === 'rail' || t.railway === 'industrial') wd = 5;
    if (!wd || !w.refs.every(r => nodes.has(r))) continue;
    const type = t.railway ? 3 : wd < 2 ? 1 : 0;
    for (const r of w.refs) if (!onPass.has(r) || onPass.get(r)[0] < wd) onPass.set(r, [wd, type]);
    passes.push({ p: w.refs.map(r => nodes.get(r)), wd, type, refs: new Set(w.refs) });
  }
  const r1 = v => Math.round(v * 10) / 10;
  const works = [], gates = [], stat = {};
  let length = 0;
  for (const [id, w] of ways) {
    const t = w.tags;
    if (t.barrier !== 'fence' && t.barrier !== 'wall') continue;
    if (!w.refs.every(r => nodes.has(r)) || w.refs.length < 2) continue;
    const p = w.refs.map(r => nodes.get(r)), mid = p[p.length >> 1];
    if (!zones.some(z => pip(mid, z)) || !keep(mid)) continue;
    const kind = kindOf(+id, t), tagH = parseFloat(t.height), h = tagH >= 0.8 && tagH <= 4 ? tagH : HEIGHT[kind];
    // the arc length at each point, and the cuts [s, width, type]
    const S = [0]; for (let i = 1; i < p.length; i++) S.push(S[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const cuts = [];
    w.refs.forEach((r, i) => {
      const g = nodeTags.get(r), on = onPass.get(r);
      if (g && GATES.test(g.barrier || '')) cuts.push([S[i], on ? on[0] : g.barrier === 'gate' && /foot|wicket/.test(g.access || g.gate || '') ? 1.4 : 4.5, g.barrier === 'lift_gate' ? 2 : on ? on[1] : 0]);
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
      works.push([kind, h, pts.map(r1)]); length += to - from;
    };
    for (const [s, wd, type] of cuts) {
      const lo = Math.max(0, s - wd / 2), hi = Math.min(S[S.length - 1], s + wd / 2);
      if (hi <= from) continue;
      piece(lo);
      const a = at(Math.max(lo, from)), b = at(hi), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > 1) gates.push([r1((a[0] + b[0]) / 2), r1((a[1] + b[1]) / 2), +((b[0] - a[0]) / L).toFixed(3), +((b[1] - a[1]) / L).toFixed(3), r1(L), type]);
      from = hi;
    }
    piece(S[S.length - 1]);
    stat[kind] = (stat[kind] || 0) + 1;
  }
  const old = {}; new Function('window', fs.readFileSync(outFile, 'utf8'))(old);
  const Y = old.YARDS; Y.works = works; Y.workGates = gates;
  // a fence of a yard district (tools/yards.js --box, --relation) that is one of these is drawn here only
  const n0 = Y.fences.length;
  Y.fences = Y.fences.filter(([, , q]) => { const k = (q.length >> 2) << 1, m = [q[k], q[k + 1]]; return !(zones.some(z => pip(m, z)) && keep(m)); });
  if (n0 > Y.fences.length) console.log(`${n0 - Y.fences.length} fences of the yards left to the industrial grounds`);
  fs.writeFileSync(outFile, '/* The yards of the blocks of flats from OpenStreetMap (© OpenStreetMap contributors, ODbL), built by tools/yards.js */\nwindow.YARDS = ' + JSON.stringify(Y) + ';\n');
  console.log(`${zones.length} industrial grounds: ${works.length} fence runs, ${(length / 1000).toFixed(1)} km, ${gates.length} openings; ways by kind ${JSON.stringify(stat)}`);
};
