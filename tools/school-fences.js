/* The fences round the school grounds (schools.js) and the kindergartens (amenity=kindergarten areas of OSM) for
   tools/yards.js --schools, as the street photos of Mapillary show them (SPEC and KINDER below, image ids beside each
   ground, 2016–2025, CC BY-SA).

   Kinds, drawn by src/landmarks/industry.js in the colour given here:
   - weld: welded wire panels with the V-bends (the new fences of most schools, green, 1.6–2 m);
   - bars: steel bars between rails (the old fences, low 1.2–1.3 m along the streets or 1.8–2 m on a plinth);
   - chain: chain-link in welded frames, without barbed wire.
   A ground the photos show open (the buildings on the street line, or no fence at all) is null and gets none; a ground
   with no photos near it gets the most common look, the green welded panel (marked «no photos»), and so does a
   kindergarten that KINDER does not name. A kindergarten that is a ground of schools.js too is the school's.

   The fences of OSM (barrier=fence, wall) that run along the outline of a ground take the kind of the ground and are
   cut at their openings as in tools/industry-fences.js. The rest of the outline is fenced where it is free: not on or
   by a house, not along a road or a footway, water, another fence (the yards' and the private gardens' ones too). Where
   a road, a service road or a gate node of OSM crosses the outline between two runs there is a gate for vehicles; where
   a footway crosses it, a wicket. Out: YARDS.schoolWorks [kind, height, points, colour] and YARDS.schoolGates
   [x, z, ux, uz, width, type, colour, height] (type 0 gate, 1 wicket). A fence of the yards (YARDS.fences, from
   --box) that is one of these is taken out of them: run this after the yards. */
'use strict';
const fs = require('fs'), path = require('path');
const { cutter } = require('./industry-fences.js');
const { byHand } = require('./school-hand.js');

const GREEN = '#2f5d3a', DARK = '#33393a';
// school name → one entry per ring of schools.js: [kind, height, colour] or null; the Mapillary images it is from
const SPEC = {
  '6. vidusskola': [['bars', 1.3, '#3f6b45']],   // 1284707646621508, 2630130047161960, 1215488653228682: low green bars
  'Daugavpils 11. pamatskola': [['weld', 2.0, GREEN]],   // 221754559393747, 318217363018427: tall green panels by the stadium
  'Daugavpils 4. speciālā pamatskola': [null],   // 490736678933380: pines, no fence
  'Daugavpils 8. pamatskola': [['weld', 1.6, GREEN]],   // no photos
  'Daugavpils Būvniecības tehnikums': [['bars', 2.0, '#9ba1a1']],   // 2920337544901401, 4325403914201994: galvanised bars
  'Daugavpils Centra vidusskola': [['bars', 1.2, DARK]],   // 413069451551062, 1558959077997760: low dark bars along the street
  'Daugavpils Draudzīgā aicinājuma vidusskola': [
    ['weld', 2.0, GREEN],   // 854548991866438: green panels
    ['weld', 1.6, GREEN],   // 928856721234763: green panels behind the hedge
    null,                   // 472271580499121, 139399244841413: open to the yards
    ['chain', 1.5, '#b4652f'],   // 299087498538641: orange chain-link in frames
    ['bars', 1.2, '#3f6b45'],    // 234692231790253, 513054313372812: low green bars under the trees
  ],
  'Daugavpils Iespēju vidusskola': [
    ['bars', 1.8, DARK],    // 185888043291870, 992110027991410: dark bars with spikes on a stone plinth
    ['weld', 1.6, GREEN],   // 1817712871743815: green panels
    ['weld', 1.6, GREEN],   // 559957728322566: green panels behind the hedge
  ],
  'Daugavpils Logopēdiskā internātpamatskola - Attīstības centrs': [null],   // 877201454265866: forest, no fence
  'Daugavpils Saskaņas pamatskola': [['bars', 1.2, DARK]],   // 438281942298804, 926962757847690
  'Daugavpils Stropu pamatskola - attīstības centrs': [['weld', 1.6, GREEN]],   // 3823916484517935: low panels among the pines
  'Daugavpils Tehnoloģiju un tūrisma tehnikums': [
    null,                   // 519827119016833, 4022280901224073, 817913469146224: the buildings on the street line
    ['weld', 2.0, GREEN],   // 583310332675005: green panels by the field
  ],
  'Daugavpils Tehnoloģiju vidusskola - licejs': [['bars', 1.5, '#2c3130']],   // 864270714436770: dark bars between concrete posts
  'Daugavpils Tirdzniecības profesionālā vidusskola': [null],   // drawn by src/landmarks/miera57.js
  'Daugavpils Valsts ģimnāzija': [null],   // 1016253250692993, 970946890381881: the buildings on the street line
  'Daugavpils Valstspilsētas vidusskola': [
    ['bars', 1.3, DARK],    // 1356134208177782: old bars between concrete posts
    ['weld', 1.6, GREEN],   // no photos
    ['weld', 1.8, GREEN],   // 4997915120285841, 227251348737010: green panels
    ['bars', 1.8, DARK],    // 718435822798143: bars between brick piers
    ['weld', 1.6, GREEN],   // no photos
  ],
  'Daugavpils Vienības pamatskola': [null],   // 1288609479364483, 1002989361596012: the building on the street line
  'Daugavpils Zinātņu vidusskola': [['bars', 2.0, DARK]],   // 920062732168220, 324515012580395, 1541897186153885: tall bars on a plinth
  'Juzefa Pilsudska Daugavpils valsts poļu ģimnāzija': [['weld', 1.2, '#b9bdbd']],   // 1206171033159663: low grey panels
  'Saules skola': [null],   // 853523066199566, 940134303416302: walls and the building
};
// kindergarten way id → [kind, height, colour] or null, the Mapillary images it is from
const KINDER = {
  367773485: ['bars', 1.5, '#4aa3b5'],    // 32. PII: 363602702350720, 4092935917643545: painted light blue and pink bars on a concrete foot
  706224278: ['weld', 1.6, GREEN],        // 12. PII: no photos
  957931127: ['weld', 1.6, GREEN],        // 14. PII: 584325282548413, no fence on it
  970941542: ['weld', 1.5, GREEN],        // Pasaciņa: 313664096838377, 513495639844665: green panels between white posts
  970941543: ['weld', 1.8, GREEN],        // Rūķītis: 488908945495105, 312986790204071: green panels along the street
  987713270: null,                        // the yards of tools/yards.js --box draw its fence (way 987713271)
  994884440: ['bars', 1.3, '#3f6b45'],    // 196179422328104: low green bars
  1057577790: ['chain', 1.5, '#5d6b5a'],  // 1. PII: 473286957239059, 300634934866605: chain-link between brick piers
  801794267: ['weld', 1.6, GREEN],        // 153568280066987, 909970979560737: the neighbours' walls only
  809194216: ['chain', 1.8, '#6e7a6e'],   // Mana Mārīte: 1146690612460741: chain-link on old steel frames
  366852815: ['weld', 1.8, '#a7adad'],    // Rozīte: 1735233336679459: galvanised panels
  367566968: ['weld', 1.6, GREEN],        // Liesmiņa: 934996693929132 …: no fence on the photos
  367566970: ['bars', 1.8, '#9ba1a1'],    // Zīļuks: 938464893608491, 1261723320896338: galvanised bars, as at the tehnikums next door
  368390300: ['weld', 1.5, '#c9cccc'],    // Ruģeļu PII: 1019565402036295, 745150330026712: light panels between yellow brick piers
  798958905: ['chain', 1.5, '#7a5a3e'],   // 20. PII: 286402293163445: rusty chain-link in frames
};
const ROADW = { motorway: 8, trunk: 8, primary: 7, secondary: 6.5, tertiary: 5.5, residential: 4.5, unclassified: 4.5, living_street: 4, service: 3, track: 2.5 };
const GATES = /^(gate|lift_gate|swing_gate|sliding_gate)$/;

module.exports = function schools({ cityFile, outFile, ways, nodes, nodeTags, pip }) {
  const load = (file, key) => { const w = {}; new Function('window', fs.readFileSync(path.join(path.dirname(cityFile), file), 'utf8'))(w); return w[key]; };
  const S = load('schools.js', 'SCHOOLS'), F = load('fences.js', 'FENCES') || [];
  const old = {}; new Function('window', fs.readFileSync(outFile, 'utf8'))(old); const Y = old.YARDS;
  const r1 = v => Math.round(v * 10) / 10;
  const rings = [];
  for (const [name, , rs] of S.schools) {
    const spec = SPEC[name]; if (!spec) { console.error('no SPEC for', name); process.exit(1); }
    rs.forEach((r, i) => { const p = []; for (let k = 0; k + 1 < r.length; k += 2) p.push([r[k], r[k + 1]]); rings.push({ name, p, look: spec[i], school: true }); });
  }
  // the kindergartens: closed ways of OSM, unless a school ground holds them
  const closed0 = refs => refs.length > 3 && refs[0] === refs[refs.length - 1];
  let kinder = 0;
  for (const [id, w] of ways) {
    if (w.tags.amenity !== 'kindergarten' || !closed0(w.refs) || !w.refs.every(r => nodes.has(r))) continue;
    const p = w.refs.map(r => nodes.get(r)), n = p.length - 1, c = [p.slice(1).reduce((a, q) => a + q[0], 0) / n, p.slice(1).reduce((a, q) => a + q[1], 0) / n];
    if (Math.abs(c[0]) > 3480 || Math.abs(c[1]) > 3480 || rings.some(g => g.school && pip(c, g.p))) continue;
    rings.push({ name: w.tags.name || 'kindergarten ' + id, p, look: id in KINDER ? KINDER[id] : ['weld', 1.6, GREEN] }); kinder++;
  }
  const onLine = ([x, z], W) => (W || []).some(([, , q]) => { for (let i = 0; i + 3 < q.length; i += 2) if (segDist(x, z, q[i], q[i + 1], q[i + 2], q[i + 3]) < 1) return true; return false; });
  const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); return Math.hypot(ax + dx * t - x, az + dz * t - z); };
  const ringDist = (x, z, p) => { let d = Infinity; for (let i = 0; i + 1 < p.length; i++) d = Math.min(d, segDist(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1])); return d; };
  const works = [], gates = [];
  let osmLen = 0, outLen = 0;
  // the fences of OSM along an outline: every point within 4 m of it
  const cut = cutter({ ways, nodes, nodeTags }), taken = new Set();
  for (const [id, w] of ways) {
    const t = w.tags;
    if ((t.barrier !== 'fence' && t.barrier !== 'wall') || w.refs.length < 2 || !w.refs.every(r => nodes.has(r))) continue;
    const p = w.refs.map(r => nodes.get(r));
    const ring = rings.find(g => p.every(([x, z]) => ringDist(x, z, g.p) < 4));
    if (!ring) continue;
    const m = p[p.length >> 1];   // drawn already: a fence of the works
    if (onLine(m, Y.works)) continue;
    taken.add(id);
    if (!ring.look) continue;
    const [kind, h, col] = ring.look;
    osmLen += cut(w, q => works.push([kind, h, q, col]), g => gates.push(g.concat([col, h])));
  }
  // what blocks the outline: [ax, az, bx, bz, r, why, parallel r]; why road and path open gates and wickets when they cross
  const cell = 20, grid = new Map(), keyOf = (i, j) => i * 100003 + j;
  const addSeg = (ax, az, bx, bz, r, why, rPar = r) => {
    for (let i = Math.floor((Math.min(ax, bx) - r) / cell); i <= Math.floor((Math.max(ax, bx) + r) / cell); i++)
      for (let j = Math.floor((Math.min(az, bz) - r) / cell); j <= Math.floor((Math.max(az, bz) + r) / cell); j++) {
        const k = keyOf(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([ax, az, bx, bz, r, why, rPar]);
      }
  };
  const houses = [];
  const closed = refs => refs.length > 3 && refs[0] === refs[refs.length - 1];
  for (const [id, w] of ways) {
    const t = w.tags; if (!w.refs.every(r => nodes.has(r))) continue;
    const p = w.refs.map(r => nodes.get(r)); let r = 0, rPar, why = 'other';
    if (t.building || t['building:part']) { r = 1; if (closed(w.refs)) houses.push(p); }
    else if (t.highway && ROADW[t.highway]) { r = ROADW[t.highway]; rPar = r * 0.8; why = 'road'; }
    else if (t.highway) { r = 1.6; rPar = 0.9; why = 'path'; }
    else if (t.railway === 'rail' || t.railway === 'tram') r = 3;
    else if (t.barrier && !taken.has(id)) r = 1.5;
    else if (t.natural === 'water' || t.waterway) r = 2;
    if (!r) continue;
    for (let i = 0; i + 1 < p.length; i++) addSeg(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], r, why, rPar);
  }
  for (const [id, t] of nodeTags) if (GATES.test(t.barrier || '') && nodes.has(id)) {
    const [x, z] = nodes.get(id), foot = /foot|wicket/.test((t.access || '') + (t.gate || '') + (t.highway || ''));
    addSeg(x, z, x, z, foot ? 0.8 : 2.2, foot ? 'path' : 'road');
  }
  for (const [, , q] of works) for (let i = 0; i + 3 < q.length; i += 2) addSeg(q[i], q[i + 1], q[i + 2], q[i + 3], 2, 'other');
  for (const [, , q] of Y.works || []) for (let i = 0; i + 3 < q.length; i += 2) addSeg(q[i], q[i + 1], q[i + 2], q[i + 3], 1.5, 'other');
  // a fence of the yards (tools/yards.js --box) that is one of these is drawn here only
  const n0 = Y.fences.length;
  Y.fences = Y.fences.filter(([, , q]) => { const k = (q.length >> 2) << 1; return !onLine([q[k], q[k + 1]], works); });
  if (n0 > Y.fences.length) console.log(`${n0 - Y.fences.length} fences of the yards left to the schools and kindergartens`);
  for (const [, , q] of Y.fences || []) for (let i = 0; i + 3 < q.length; i += 2) addSeg(q[i], q[i + 1], q[i + 2], q[i + 3], 1.5, 'other');
  for (const f of F) addSeg(f[1], f[2], f[3], f[4], 1.5, 'other');
  // blocked at (x, z) with the outline running along (ux, uz)? a road or path along the outline blocks only nearer, and
  // then the fence steps inside the ground, off the pavement (why 'along')
  const blockedBy = (x, z, ux, uz) => {
    const l = grid.get(keyOf(Math.floor(x / cell), Math.floor(z / cell))); let why = null;
    for (const [ax, az, bx, bz, r, w, rPar] of l || []) {
      const L = Math.hypot(bx - ax, bz - az), along = L > 0.01 && Math.abs(((bx - ax) * ux + (bz - az) * uz) / L) > 0.8;
      if (segDist(x, z, ax, az, bx, bz) >= (along ? rPar : r)) continue;
      if (w === 'other') return 'other';
      if (along) { why = 'along'; continue; }
      if (why !== 'along' && (w === 'road' || !why)) why = w;
    }
    if (!why && houses.some(h => pip([x, z], h))) return 'other';
    return why;
  };
  let runs0 = 0, gates0 = 0, wickets = 0;
  for (const ring of rings) {
    if (!ring.look) continue;
    const [kind, h, col] = ring.look, z = ring.p;
    let A = 0; for (let i = 0; i + 1 < z.length; i++) A += (z[i + 1][0] - z[i][0]) * (z[i + 1][1] + z[i][1]);
    const side = A > 0 ? -1 : 1;   // (−uz, ux)·side points into the ground
    const S = [];   // the outline every metre: [x, z, a corner of the fence, why blocked]
    let lastOff = 0;
    for (let i = 0; i + 1 < z.length; i++) {
      const [ax, az] = z[i], [bx, bz] = z[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L)), ux = (bx - ax) / (L || 1), uz = (bz - az) / (L || 1);
      for (let k = 0; k < n; k++) {
        let x = ax + (bx - ax) * k / n, y = az + (bz - az) * k / n, why = blockedBy(x, y, ux, uz), off = 0;
        for (const o of [1, 2, 3]) {
          if (why !== 'along') break;
          const x1 = x - uz * o * side, y1 = y + ux * o * side, w1 = blockedBy(x1, y1, ux, uz);
          if (w1 !== 'along') { why = w1; if (!w1) { x = x1; y = y1; off = o; } }
        }
        S.push([x, y, k === 0 || off !== lastOff, why === 'along' ? 'other' : why]); lastOff = off;
      }
    }
    const b0 = S.findIndex(s => s[3]); const R = b0 < 0 ? S.concat([S[0]]) : S.slice(b0).concat(S.slice(0, b0)).concat([S[b0]]);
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
      if (L < 3) { prev = null; continue; }
      works.push([kind, h, run.pts.flatMap(s => [r1(s[0]), r1(s[1])]), col]); outLen += L; runs0++;
      // a gate or a wicket across a road or a footway between this run and the last one
      const g = run.gap;
      if (prev && g && g.length <= 14 && g.every(s => s[3] === 'road' || s[3] === 'path')) {
        const a = prev.pts[prev.pts.length - 1], b = run.pts[0], D = Math.hypot(b[0] - a[0], b[1] - a[1]), road = g.some(s => s[3] === 'road');
        if (D > (road ? 2.5 : 1) && D < 15) {
          gates.push([r1((a[0] + b[0]) / 2), r1((a[1] + b[1]) / 2), +((b[0] - a[0]) / D).toFixed(3), +((b[1] - a[1]) / D).toFixed(3), r1(D - 0.6), road ? 0 : 1, col, h]);
          if (road) gates0++; else wickets++;
        }
      }
      prev = run;
    }
  }
  Y.schoolWorks = works; Y.schoolGates = gates; byHand(Y);
  fs.writeFileSync(outFile, '/* The yards of the blocks of flats from OpenStreetMap (© OpenStreetMap contributors, ODbL), built by tools/yards.js */\nwindow.YARDS = ' + JSON.stringify(Y) + ';\n');
  console.log(`${rings.filter(r => r.look).length} of ${rings.length} grounds fenced (${kinder} kindergartens): OSM ${(osmLen / 1000).toFixed(2)} km, outline ${runs0} runs ${(outLen / 1000).toFixed(2)} km, ${gates0} gates, ${wickets} wickets, ${gates.length - gates0 - wickets} OSM openings`);
};
