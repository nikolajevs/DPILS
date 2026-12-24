import { hb } from '../core/util.js';
import { terrainH } from '../world/terrain.js';
import { lmW } from '../landmarks/frame.mjs';
import { wallSegment } from '../buildings/roofs.js';
import { FORM, GAP, SIDES, TERRACE, WIDE, box, two } from './arsenal-bays.mjs';
import { hallPlan } from './hall-plans.mjs';
import { wayStops } from './halls.js';
import { KIND, SHUT } from './town-material.js';
import { Wall, patchOf, townDraw } from './town.js';

/* ---------- the walls of the two arsenals and of the smithy, side by side as they stand ----------
   One order runs round all three houses: piers cut into courses, between them three narrow windows in a frame of
   pilasters, a string course and over it a lunette under a broad archivolt with a keystone. Between pilasters and string
   course the arsenals have a frieze of triglyphs, the smithy a moulding over the windows alone. The arsenal of the
   artillery has been the Rothko centre since 2013, clean yellow and white; that of the engineers got its street front
   and the west side of its yard back in 2021–2023, the rest of it and the smithy show two centuries: old brick with what
   is left of its render, openings cut through for gates, lunettes walled or boarded up.
   Which bay holds what, the sizes and the colours are read off street photographs (Mapillary, 2020–2024, only looked
   at), the lie of the walls is that of OSM, their height that of the lidar. Heights over the floor of the building; s
   along a side from its start, which is to the right as seen from outside. */

/* The looks: a part of the wall → [colour, kind, wear, the brick under the render]. A wear may depend on the height:
   the render holds longest near the ground. */
const low = (a, b) => y => a + (b - a) * Math.max(0, Math.min(1, (y - 0.6) / 4)), white = ['#e2ded4', KIND.render, 0.05], ZINC = ['#83898c', KIND.plain, 0], GRANITE = ['#8f857c', KIND.plain, 0], BLOCKS = ['#928b85', KIND.stone, 0.1], STEEL = '#3a3d40';
const old = (plaster, brick, w) => { const o = {}; for (const k in w) o[k] = [plaster, KIND.old, w[k], brick]; return o; };
const clean = (c, kind, wear, parts) => Object.fromEntries(parts.split(' ').map(k => [k, [c, kind, wear]]));
const ALL = 'up core band base pan pil cap fri tri';
const LOOK = {
  lane: { ...old('#c6b083', '#966b5d', { up: 0.86, core: 0.6, band: low(0.3, 0.86), base: 0.28, pan: 0.3, pil: 0.34, cap: 0.4, fri: 0.42, tri: 0.5, str: 0.6, in: 0.1, ar: 0.72, key: 0.8, tym: 0.06 }), win: '#6f7476', grid: 0 },
  pale: { ...old('#c0ac8b', '#bd9782', { up: 0.86, core: 0.4, band: 0.62, base: 0.72, pan: 0.6, pil: 0.72, cap: 0.3, fri: 0.24, tri: 0.2, str: 0.55, in: 0.4, ar: 0.5, key: 0.5, tym: 0.8 }), win: '#6f7476' },
  yard: { ...old('#b5a487', '#815347', { up: 0.92, core: 0.55, band: low(0.62, 0.9), base: 0.62, pan: 0.3, pil: 0.72, cap: 0.6, fri: 0.62, tri: 0.8, tym: 0.05 }), ...clean('#d5cfc2', KIND.render, 0.22, 'str in ar key'), win: '#4a4e50' },
  clean: { ...clean('#c07a58', KIND.brick, 0, ALL), ...clean('#e6e2d9', KIND.render, 0.03, 'str in ar key tym mul'), win: '#e4e2dc', grid: 1 },
  street: { ...clean('#e4bf7c', KIND.plain, 0, ALL), ...clean('#e6e3da', KIND.plain, 0, 'pil cap tri str in ar key tym mul'), win: '#dcdad4', grid: 1 },
  gold: { ...clean('#eeb448', KIND.plain, 0, ALL + ' tym'), ...clean('#e9e5dc', KIND.plain, 0, 'pil cap fri tri str in ar key cor'), ...clean('#42362c', KIND.plain, 0, 'mul'), win: '#463a30', lit: 0.6, grid: 1, niche: 'pan', blind: 'in' },
  smoke: { ...old('#bfa484', '#86604f', { up: 0.5, core: 0.42, band: low(0.36, 0.5), base: 0.72, pan: 0.52, pil: 0.5, cap: 0.4, str: 0.3, in: 0.3, ar: 0.3, key: 0.2, cor: 0.45 }), osb: ['#9c8864', KIND.render, 0.3], win: '#3d3833', lit: 0 },
  chalk: { ...old('#d3cab6', '#a5705c', { up: 0.2, core: 0.22, band: low(0.5, 0.16), base: 0.62, pan: 0.16, pil: 0.36, cap: 0.3, str: 0.24, in: 0.2, ar: 0.22, key: 0.16, cor: 0.5 }), osb: ['#a08d6c', KIND.render, 0.25], win: '#5d574e', lit: 0 }
};

// one side, or a part of it: its bays from left to right, everything over the level gb
function side(B, G, e, D, S, F, m0, m1, gb) {
  const { H, R, YC, YS, HALF, DEEP, STRING, BASE, BAND } = F, W = new Wall(B, G, e, D.off, m0, m1, H), L = e.L, LK = LOOK[D.look], memo = new Map(), eaves = H - F.CORNICE;
  const k = (part, y = 0) => { const [c, kind, w, brick] = LK[part], wear = typeof w === 'function' ? w(y) : w, id = part + wear; let v = memo.get(id); if (!v) memo.set(id, v = W.look(hb(c), kind, wear, brick ? patchOf({ patch: brick }) : 0)); return v; };
  const plain = ([c, kind, wear]) => W.look(hb(c), kind, wear), zinc = plain(ZINC), granite = plain(F.PLINTH === undefined ? GRANITE : BLOCKS), black = plain(['#1c1b1a', KIND.plain, 0]), steel = hb(STEEL), glass = hb(LK.win), sill = S.sill || F.SILL, tall = sill + F.TALL;
  const semi = (s, hw) => ({ s, hw, y0: YS, y1: YC + hw, ys: YC, sh: 'round' }), ring = (s, hw, w, d, out, look) => W.arc(semi(s, hw), w, d, out, look, YS - YC);
  const ground = s => terrainH(e.x1 + e.tx * s, e.z1 + e.tz * s) - gb; let foot = 0, plinth = -Infinity; for (let i = 0; i <= 20; i++) { const g = ground(L * i / 20); foot = Math.min(foot, g); plinth = Math.max(plinth, g); } foot -= 0.4; plinth = F.PLINTH ?? Math.min(0.3, plinth + 0.42);
  const bays = D.bays, half = b => WIDE[b[1]] ?? HALF, groups = bays.filter(b => !'fd.'.includes(b[1]) || (b[1] === '.' && !'q.TQ'.includes(b[2])));
  const o = (id, more = {}) => ({ id: D.id * 40 + id, lit: 0, ...more });
  // near the eye the glass and the doors of the halls are those of halls.js: what closes them here is left out then
  const real = D.plan.openings.flatMap(q => { const [x, z] = lmW(D.plan.f, q.u, q.v), dx = x - e.x1, dz = z - e.z1; return (q.k === 'win' || q.k === 'door') && Math.abs(dx * e.nx + dz * e.nz) < 0.3 ? [{ s: dx * e.tx + dz * e.tz, y0: q.y0 + D.plan.base, y1: q.y1 + D.plan.base }] : []; }), hang = W.shut.bind(W);
  W.shut = (h, d, what, c, more) => hang(h, d, what, c, what !== SHUT.bars && real.some(q => Math.abs(q.s - h.s) < h.hw && q.y1 > h.y0 + 0.1 && q.y0 < h.y1 - 0.1) ? { ...more, open: true } : more);

  /* what closes an opening on the plane d: a face set back in its reveal */
  const shut = (h, d0, d1, what, c, more, look = k('pan')) => { W.reveal(h, d0, d1, look); W.shut(h, d1, what, c, more); };

  /* ---- over the string course ---- */
  const small = s => box(s, ...F.SMALL), sorties = bays.filter(b => 'TU'.includes(b[2])).map(b => box(b[0], 1.64, b[2] === 'T' ? TERRACE : STRING, YS));
  W.plane(0, L, STRING, H, 0, [...bays.filter(b => b[2] !== '.').map(([s, , a]) => ('qQ'.includes(a) ? small(s) : semi(s, a === 'C' ? 1.85 : R))), ...sorties], k('up'));
  bays.forEach(([s, , a], i) => {
    if (a === '.') return;
    if ('qQ'.includes(a)) { const h = small(s); shut(h, 0, -0.24, a === 'q' ? SHUT.window : SHUT.boards, a === 'q' ? glass : hb('#a08d6c'), o(i, { n: 2 }), k('up')); W.box(s - h.hw - 0.07, s + h.hw + 0.07, 0, 0.07, h.y0 - 0.08, h.y0, zinc, 'ftb'); return; }
    const rad = a === 'C' ? 1.85 : R, h = semi(s, rad), crown = YC + rad, lun = -0.3, [w0, w1, off, w2, w3] = F.KEY; let r = rad;
    (a === 'C' ? [0.22, 0.29, 0.08] : F.RINGS).forEach((w, j) => { ring(s, r, w, 0, [0.045, 0.12, 0.17][j], k(j ? 'ar' : 'in')); r += w; });
    W.wedge(s, crown - 0.06, w0, w1, eaves - crown + 0.1, 0, 0.24, k('key')); for (const q of [-1, 1]) W.wedge(s + q * off, crown - 0.02, w2, w3, eaves - 0.12 - crown, 0, 0.185, k('key'));
    const back = (d, holes, look) => { W.reveal(h, 0, d, k('in')); W.plane(s - rad, s + rad, YS, crown, d, holes, look); };
    if (a === 'l') shut(h, 0, lun, SHUT.mesh, glass, o(i, { n: 3 }), k('in'));
    else if (a === 'D') shut(h, 0, lun, SHUT.door, hb('#6d4d33'), o(i, { n: 4 }), k('in'));
    else if (a === 'p') { const w = box(s, 1.12, YS + 0.34, YS + 1.38), d = -0.11; back(d, [w], k('tym')); shut(w, d, d - 0.3, SHUT.mesh, steel, o(i, { n: 1 }), k('tym')); }
    else if (a === 'b') { const d = -0.12; back(d, [], k('osb')); for (const x of [-0.66, 0.58]) W.rect(s + x - 0.012, s + x + 0.012, YS, YC + Math.sqrt(R * R - x * x) - 0.01, d + 0.01, black); }
    else if (a === 'N') { const w = box(s, 0.9, YS + 0.1, YS + 1.55), d = -1.1; back(d, [w], k('up')); shut(w, d, d - 0.2, SHUT.window, glass, o(i, { n: 2 }), k('up')); }
    else if (a === 'C') {   // yellow fields either side of a window between two white pilasters
      const w = { s, hw: 0.69, y0: YS + 0.02, ys: YS + 1.2, y1: YS + 1.48, sh: 'round' }, d = -0.16; back(d, [w], k('up')); shut(w, d, d - 0.25, SHUT.window, glass, o(i, { n: 2, lit: LK.lit ?? 0.35 }), k('up'));
      for (const q of [-1, 1]) W.box(s + q * 0.87 - 0.17, s + q * 0.87 + 0.17, d, -0.02, YS, YC + Math.sqrt(rad * rad - 1.04 * 1.04) - 0.02, k('in'), 'flr');
    } else if (a === 'n') {   // blind, as its windows would be: two mullions and an arch before a panel
      const d = -0.1, m = Math.round(41 * R) / 100; back(d, [], k('tym'));
      for (const q of [-1, 1]) W.box(s + q * m - 0.15, s + q * m + 0.15, d, -0.02, YS, YC + Math.sqrt(R * R - (m + 0.15) ** 2) - 0.02, k(LK.blind || 'up'), 'flr'); ring(s, R - 0.26, 0.26, d, 0.08, k('in'));
    } else {   // three lights between mullions
      const [mx, mw, md] = F.MUL, [mid, sides, rows] = F.BARS, x0 = mx - mw, x1 = mx + mw, top = (x, g = 0.14) => YC + Math.sqrt(Math.max(0, (R - g) ** 2 - x * x));
      shut(h, 0, lun, SHUT.window, glass, o(i, { n: 1, lit: LK.lit ?? 0.35 }), k('in')); ring(s, R - 0.16, 0.16, lun, (md - lun) * 0.8, k('mul'));
      for (const q of [-1, 1]) W.box(s + q * mx - mw, s + q * mx + mw, lun, md, YS, top(x1 + 0.03, 0) - 0.03, k('mul'), 'flr');
      const bar = (a, b, y0, y1) => W.rect(s + a, s + b, y0, y1, lun + 0.035, k('mul'));
      for (const x of [...mid.map(x => -x), 0, ...mid]) bar(x - (x ? 0.014 : 0.035), x + (x ? 0.014 : 0.035), YS, top(x)); for (const x of sides) for (const q of [-1, 1]) bar(q * x - 0.014, q * x + 0.014, YS, top(x));
      for (const y of rows) { const x = Math.sqrt(Math.max(0, (R - 0.14) ** 2 - y * y)); bar(-x0, x0, YC + y - 0.014, YC + y + 0.014); if (x > x1 + 0.03) for (const q of [-1, 1]) bar(Math.min(q * x1, q * x), Math.max(q * x1, q * x), YC + y - 0.014, YC + y + 0.014); }
      if ('TU'.includes(a)) sortie(W, s, sorties.find(q => q.s === s), R, YC, shut, glass, o(i, { n: 2 }), k('up'), zinc, a === 'T');
    }
  });

  /* ---- the piers: courses with a groove between them, on a higher one ---- */
  const edges = [0, ...groups.flatMap(b => [b[0] - half(b), b[0] + half(b)]), L], out = 0.07;
  const cut = sorties.filter(h => h.y0 < STRING).map(h => ({ ...h, g: 'T' }));   // what interrupts a pier: a door in it, a window under a fan
  bays.forEach(([s, g], i) => { if (g === 'd') cut.push({ ...box(s, 1.24, ground(s), ground(s) + 2.55), g, i }); else if (g === 'f') { const [hw, y0, ys] = F.FAN; cut.push({ s, hw, y0, ys, y1: ys + hw, sh: 'round', g, i }); } });
  if (S.vent) cut.push({ ...box(S.vent[0], 0.26, S.vent[1], S.vent[1] + 0.28), g: 'v' });
  const parts = (a, b, y0, y1) => {   // the stretches of a course that the openings leave
    let list = [[a, b]];
    for (const h of cut) { if (h.y0 >= y1 - 0.02) continue; const ym = Math.max(y0, h.ys || 0), rim = h.g === 'f' && y1 > h.ys ? Math.sqrt(Math.max(0, 1.02 * 1.02 - Math.max(0, ym - h.ys) ** 2)) : h.y1 > y0 + 0.02 ? h.hw : 0; if (rim > 0.05) list = list.flatMap(([p, q]) => (h.s + rim <= p || h.s - rim >= q ? [[p, q]] : [[p, h.s - rim], [h.s + rim, q]].filter(t => t[1] - t[0] > 0.03))); }
    return list;
  };
  if (S.plain) W.plane(0, L, foot, STRING, 0, [], k('up'));
  else for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i], b = edges[i + 1]; if (b - a < 0.05) continue; const first = a === 0, last = b === L;
    W.plane(a, b, foot, STRING, 0, cut.filter(h => h.s > a && h.s < b), k('core'));
    const course = (p, q, y0, y1, d, part) => { const l = first && p === 0, r = last && q === L; W.box(l ? -W.m0 * d : p, r ? L + W.m1 * d : q, 0, d, y0, y1, k(part, y0), 'ftb' + (l ? '' : 'l') + (r ? '' : 'r')); };
    const wide = S.corner && !D.part, step = (p, q, y0, y1, part) => { for (const [s0, s1] of parts(p, q, y0, y1)) course(s0, s1, y0, y1, out, part); };
    for (let n = -1; n < 11; n++) {
      const y0 = n < 0 ? foot : BASE + n * BAND, y1 = n < 0 ? BASE - 0.055 : y0 + BAND - 0.055, part = n < 0 ? 'base' : 'band';
      if (wide && first) { course(0, S.corner, y0, y1, 0.17, part); step(S.corner, b, y0, y1, part); } else if (wide && last) { course(L - S.corner, L, y0, y1, 0.17, part); step(a, L - S.corner, y0, y1, part); } else step(a, b, y0, y1, part);
    }
  }

  /* ---- between the piers ---- */
  const at = (c, [p, q], d0, d1, y0, y1, look, faces = 'flrtb') => W.box(c + p, c + q, d0, d1, y0, y1, look, faces);
  const pilaster = (c, r, face, y0 = foot) => {
    if (F.LINTEL) { at(c, r, -DEEP, face, sill - 0.04, F.LINTEL, k('pil'), 'flrb'); return; }
    const [y1, y2, y3] = F.CAP; if (F.TAPER && r[1] - r[0] > 0.5) { W.wedge(c + (r[0] + r[1]) / 2, y0, (r[1] - r[0]) / 2, (r[1] - r[0]) / 2 - F.TAPER, y1 - y0, -DEEP, DEEP + face, k('pil', y0)); at(c, [r[0] - 0.05, r[1] + 0.05], -DEEP, face + 0.05, 0, 0.2, k('pil')); } else at(c, r, -DEEP, face, y0, y1, k('pil', y0), 'flr');
    at(c, [r[0] - 0.04, r[1] + 0.04], -DEEP, face + 0.05, y1, y2, k('cap')); at(c, [r[0] - 0.09, r[1] + 0.09], -DEEP, face + 0.1, y2, y3, k('cap'));
  };
  bays.forEach((b, i) => {
    if (!groups.includes(b)) return; const [c, g] = b, y0 = ground(c), holes = [];
    if (g === 'z') { const w = box(c, 0.42, F.SILL, 4); W.plane(c - 2.1, c + 2.1, foot, STRING, 0, [w], k('band')); shut(w, 0, -F.HOLE, SHUT.window, glass, o(i * 3, { n: 1 }), k('band')); W.shut(w, -0.1, SHUT.bars, hb('#262423'), o(i * 3)); eye(W, c, 7.1, 0.32, k('core'), glass); return; }
    if (g === 'h') { const w = box(c, 2.3, 0, 3.1); W.plane(c - half(b), c + half(b), foot, STRING, out, [w], k('band')); at(c, [-half(b), half(b)], 0, out, foot, STRING, k('band'), 'lr'); shut(w, out, -0.35, SHUT.door, hb('#37322e'), o(i * 3, { n: 2 }), k('band')); return; }
    if (g === 'E') { W.reveal({ s: c, hw: 1.9, y0: foot, y1: STRING, ys: STRING, sh: 'rect' }, out, -DEEP, k('core'), foot, STRING, false); streetDoor(W, c, foot, STRING, -DEEP, k, granite, shut, id => o(i * 3 + id)); return; }
    if ('wbn.kj'.includes(g)) for (const [x, w] of F.TRI) holes.push(box(c + x, w, sill, tall));
    else if (g === 'S') { holes.push(box(c + 1.45, 0.58, sill, tall), box(c - 0.55, 2.3, sill, sill + 2.1)); }
    else if (g === 's') holes.push(box(c, 2.35, sill, sill + 1.9));
    else if (g === 'g') holes.push(box(c, 2.1, y0, y0 + 2.8)); else if (g === 'G') holes.push(box(c, 3, y0, y0 + 3.05)); else if (g === 'P') holes.push(box(c, 2.6, y0, y0 + 2.9));
    else if (g === 'o') holes.push(box(c, 2.55, y0, y0 + 3.05)); else if (g === 'e') holes.push(box(c, 2.6, y0, y0 + 3.3)); else if (g === 'm') holes.push(box(c, 2.4, y0, y0 + 2.6)); else if (g === 'O') holes.push(box(c, 4.5, y0, 2.6)); else if (g === 'i') holes.push(box(c, 1.1, y0, 2.4));
    else if (g === 'c') holes.push(box(c + 1.1, 1.3, y0 + 0.36, y0 + 2.75), box(c - 1.45, 0.58, sill, tall));
    W.plane(c - HALF, c + HALF, foot, STRING, -DEEP, holes, k('pan')); W.reveal({ s: c, hw: HALF, y0: foot, y1: STRING, ys: STRING, sh: 'rect' }, 0, -DEEP, k('core'), foot, STRING, false);
    const open = 'sgGPoemOi'.includes(g);
    for (const r of two(F.OUTER)) pilaster(c, g === 'e' ? [r[0] + (r[0] < 0 ? 0 : -0.12), r[1] + (r[0] < 0 ? 0.12 : 0)] : r, -0.02); if (!open) for (const r of two(F.INNER)) if (g !== 'S' || r[0] > 0) if (g !== 'c' || r[0] < 0) pilaster(c, r, 0);
    if (F.FRIEZE) {   // a fillet over the capitals, five triglyphs under the string course
      const [f0, t0, t1, st] = F.FRIEZE; at(c, [-HALF, HALF], -DEEP, g === 'e' ? 0.1 : -0.03, f0, f0 + 0.1, k(g === 'e' ? 'cap' : 'fri'), 'ftb');
      if (g !== 'e') for (let t = -2; t <= 2; t++) { const m = t * st; at(c, [m - 0.13, m + 0.13], -DEEP, -0.05, t0, t1, k('tri'), 'flrb'); for (const x of [-0.045, 0.045]) at(c, [m + x - 0.012, m + x + 0.012], -0.05, -0.045, t0 + 0.08, t1 - 0.06, k('core'), 'f'); at(c, [m - 0.17, m + 0.17], -DEEP, 0.03, t1 - 0.02, STRING, k('tri'), 'flrb'); }
    } else if (!open) for (const [x, d, y1, y2] of [[2.2, 0, 0, 0.16], [2.27, 0.07, 0.16, 0.3], [0.8, 0.07, 0.3, 0.45]]) at(c, [-x, x], -DEEP, d, F.LINTEL + y1, F.LINTEL + y2, k('cap'));
    holes.forEach((h, j) => {
      const d1 = -F.HOLE, id = i * 3 + j;
      if (g === 'n') { W.reveal(h, -DEEP, -DEEP - 0.07, k('pan')); W.plane(h.s - h.hw, h.s + h.hw, h.y0, h.y1, -DEEP - 0.07, [], k(LK.niche || 'pil')); }
      else if ('sGgSPm'.includes(g) && h.hw > 0.5) { shut(h, -DEEP, d1, SHUT.mesh, steel, o(id, { n: 2 })); }
      else if ('oe'.includes(g)) shut(h, -DEEP, d1, SHUT.door, hb(g === 'o' ? '#54402f' : '#6b4a2e'), o(id, { n: 2 }));
      else if ('kj'.includes(g)) shut(h, -DEEP, -DEEP - 0.14, SHUT.boards, g === 'k' ? glass : hb('#a06c3c'), o(id));
      else if (g === 'O') shut(h, -DEEP, -DEEP - 0.1, SHUT.boards, hb('#6c6963'), o(id)); else if (g === 'i') shut(h, -DEEP, d1, SHUT.boards, hb('#77716a'), o(id));
      else if (g === 'c' && j === 0) shut(h, -DEEP, d1, SHUT.door, hb('#4d4c48'), o(id, { n: 1 }));
      else { const barred = 'bSc'.includes(g); shut(h, -DEEP, d1, SHUT.window, barred ? hb('#4b4a46') : glass, o(id, { n: h.hw > 0.4 ? 2 : 1, lit: barred ? 0 : LK.lit ?? 0.35 })); if (barred || S.bars) W.shut(h, -DEEP - 0.05, SHUT.bars, hb('#262423'), o(id)); }
      if ('wbnScs.kj'.includes(g) && h.y0 > 0.4) W.box(h.s - h.hw - 0.05, h.s + h.hw + 0.05, -DEEP, -0.03, h.y0 - 0.15, h.y0, LK.grid ? zinc : k('str'));
    });
    if (g === 'c') canopy(W, c + 1.1, y0); if (g === 'e') entrance(W, G, c, y0, k, o(i)); if (g === 'P') { W.rect(c - 1.15, c + 1.15, y0 + 0.35, y0 + 2.6, -DEEP - 0.12, W.look(hb('#a8442f'), KIND.plain)); W.box(c - 1.22, c + 1.22, -DEEP - 0.2, -DEEP - 0.121, y0 + 0.28, y0 + 2.67, W.look(hb('#d9d5cb'), KIND.plain), 'flrtb'); for (const [y, w] of [[2.05, 1.5], [1.72, 1.8], [1.38, 1.8], [1.05, 1.3]]) W.rect(c - w / 2, c + w / 2, y0 + y - 0.09, y0 + y + 0.09, -DEEP - 0.115, W.look(hb('#dcd4c6'), KIND.plain)); }
  });
  for (const h of cut) {
    if (h.g === 'T') continue;
    if (h.g === 'v') { W.reveal(h, 0.06, -0.2, k('band', 1)); W.rect(h.s - h.hw, h.s + h.hw, h.y0, h.y1, -0.2, black); continue; }
    if (h.g === 'd') { const c = (S.doors || ['#4d4c48'])[bays.filter(b => b[1] === 'd').findIndex(b => b[0] === h.s)]; W.reveal(h, 0.06, -F.HOLE, k('pan')); W.shut(h, -F.HOLE, SHUT.door, hb(c), o(h.i, { n: 1 })); for (let q = 0; q < 2; q++) W.box(h.s - 0.95 - 0.3 * q, h.s + 0.95 + 0.3 * q, 0, 1 - 0.0 + 0.34 * q, foot, h.y0 - 0.02 - 0.15 * q, granite); continue; }
    // a round-headed window under a fan of nine voussoirs
    W.reveal(h, 0, -0.36, k('str')); W.shut(h, -0.36, SHUT.window, glass, o(h.i, { n: 2, lit: LK.lit ?? 0.35 })); W.shut(h, -0.1, SHUT.bars, hb('#262423'), o(h.i)); W.box(h.s - h.hw - 0.19, h.s + h.hw + 0.19, 0, 0.17, h.y0 - 0.14, h.y0, k('str')); for (const q of [-1, 1]) W.box(h.s + q * (h.hw + 0.03) - 0.08, h.s + q * (h.hw + 0.03) + 0.08, 0, 0.12, h.y0 - 0.34, h.y0 - 0.14, k('str'));
    W.arc({ ...h, y1: h.ys + h.hw }, 0.08, 0, 0.05, k('str'));
    for (let n = 0; n < 9; n++) { const a = Math.PI * (n + 0.05) / 9, b = Math.PI * (n + 0.95) / 9, r0 = h.hw + 0.08, r1 = n === 4 ? 1.2 : 1.0, d = n === 4 ? 0.16 : 0.1, P = (r, t, z) => [h.s - Math.cos(t) * r, z, h.ys + Math.sin(t) * r];
      const lk = k('str'); W.face([P(r0, a, d), P(r0, b, d), P(r1, b, d), P(r1, a, d)], [0, 1, 0], lk); W.face([P(r1, a, 0), P(r1, b, 0), P(r1, b, d), P(r1, a, d)], [-Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)], lk, 0.95); for (const [t, q] of [[a, -1], [b, 1]]) W.face([P(r0, t, 0), P(r1, t, 0), P(r1, t, d), P(r0, t, d)], [q * Math.sin(t), 0, q * Math.cos(t)], lk, 0.85); }
  }
  for (const s of S.banners || []) banner(W, s, 0.72, HALF, s < L / 2);

  /* ---- round the building: the socle of granite, the string course, the cornice, the pipes ---- */
  const gaps = [...bays.filter(b => GAP[b[1]]).map(b => [b[0] - GAP[b[1]], b[0] + GAP[b[1]]]), ...cut.filter(h => h.g === 'd').map(h => [h.s - h.hw, h.s + h.hw])].sort((a, b) => a[0] - b[0]);
  const wide = S.corner && !D.part ? 0.12 : 0;
  if (LK.grid && F.PLINTH !== undefined) { W.mould([[0.16, foot], [0.16, -0.05]], granite, gaps); W.mould([[0.19, -0.06], [0.19, -0.03], [0.05, 0.05]], zinc, gaps); } else W.mould([[0.1 + wide, foot], [0.1 + wide, plinth], [0, plinth + 0.03]], granite, gaps);
  if (!S.plain) W.mould([[0, STRING - 0.02], [0.07, STRING + 0.02], [0.13, STRING + 0.1], [0.14, STRING + 0.24], [0, YS - 0.01]], k('str'), [...bays.filter(b => b[1] === 'z').map(([s]) => [s < 2.2 ? -1 : s - 2.1, s > L - 2.2 ? L + 1 : s + 2.1]), ...sorties.map(h => [h.s - h.hw, h.s + h.hw])].sort((a, b) => a[0] - b[0]));
  W.mould([[0, 1], [0.07, 0.97], [0.09, 0.72], [0.2, 0.62], [0.24, 0.5], [0.42, 0.42], [0.44, 0.1], [0.5, 0.08]].map(([d, y]) => [d, H - F.CORNICE * y]), LK.cor ? k('cor') : plain(white)); W.mould([[0.5, H - 0.08 * F.CORNICE], [0.56, H - 0.02], [0.56, H + 0.05], [0.44, H + 0.08]], zinc);
  for (const s of S.pipes || []) if (s >= D.from - 0.01 && s <= D.from + L + 0.01) pipe(W, H, s - D.from, foot + 0.35, zinc);
  if (S.attic && !D.part) { const [a, b, c] = S.attic, look = W.look(hb(c), KIND.render, 0.04); W.box(a, b, -0.3, 0.12, H, H + 0.72, look); W.box(a - 0.07, b + 0.07, -0.37, 0.2, H + 0.72, H + 0.8, zinc); }
}
// a pipe with its hopper under the gutter, bent at the foot
function pipe(W, H, s, y, k) {
  W.box(s - 0.13, s + 0.13, 0.4, 0.66, H - 0.42, H - 0.06, k); W.box(s - 0.08, s + 0.08, 0.46, 0.6, H - 0.55, H - 0.42, k, 'flr');
  for (const q of [-1, 1]) W.face([[s + q * 0.065, 0.46, H - 0.55], [s + q * 0.065, 0.59, H - 0.55], [s + q * 0.065, 0.27, H - 1.15], [s + q * 0.065, 0.14, H - 1.15]], [q, 0, 0], k, 0.95); W.face([[s - 0.065, 0.59, H - 0.55], [s + 0.065, 0.59, H - 0.55], [s + 0.065, 0.27, H - 1.15], [s - 0.065, 0.27, H - 1.15]], [0, 0.85, -0.5], k);
  W.box(s - 0.065, s + 0.065, 0.14, 0.27, y, H - 1.15, k, 'flr'); W.box(s - 0.065, s + 0.065, 0.14, 0.42, y - 0.12, y, k); for (let h = y + 1; h < H - 1.3; h += 1.9) W.box(s - 0.085, s + 0.085, 0, 0.29, h, h + 0.05, k);
}
// a round window: a dark pane in a ring of the wall, seen flat
function eye(W, s, y, r, k, c) {
  const P = (q, d) => Array.from({ length: 16 }, (_, i) => [s + Math.cos(Math.PI * i / 8) * q, d, y + Math.sin(Math.PI * i / 8) * q]), pane = W.look(c.map(v => v * 0.45), KIND.plain), bar = W.look(c, KIND.plain);
  W.face(P(r + 0.09, 0.006), [0, 1, 0], k, 0.72); W.face(P(r, 0.012), [0, 1, 0], pane); for (const [a, b] of [[0.02, r * 0.97], [r * 0.97, 0.02]]) W.rect(s - a, s + a, y - b, y + b, 0.018, bar);
}
// the door to a terrace under its lunette, the two plank shutters of the arch swung out of the wall
function sortie(W, s, h, R, YC, shut, glass, o, look, zinc, shutters) {
  shut(h, 0, -0.3, SHUT.window, glass, o, look); if (!shutters) return; W.box(h.s - h.hw - 0.3, h.s + h.hw + 0.3, 0, 0.5, h.y0 - 0.2, h.y0, zinc);
  const plank = W.look(hb('#4f3f34'), KIND.boards), n = 7;
  for (const q of [-1, 1]) for (const f of [-1, 1]) {   // a quarter of a disc, hinged at the edge of the opening: seen from either side
    const at = (r, y) => [s + q * (R + 0.34 * r / R + 0.02), 0.06 + 0.94 * r + 0.02 * f, y], P = [at(0, YC + 0.32), at(R, YC + 0.32)];
    for (let i = 1; i <= n; i++) { const a = Math.PI / 2 * i / n; P.push(at(R - R * Math.sin(a), YC + 0.32 + (R - 0.32) * Math.sin(a) * 0.98)); }
    W.face([P[0], ...P.slice(1).reverse()], [q * 0.94 * f, -0.34 * f, 0], plank);
  }
}
/* The door on Mihaila iela, in a shallow recess: two piers under a white band, a flat arch in a fan of nine voussoirs, a
   blank ribbon, five blocks under the string course; oval steps of granite */
function streetDoor(W, c, foot, top, d, k, granite, shut, o) {
  const wh = k('in'), oak = hb('#4b3b31'), door = box(c, 2.42, 0, 2.52), light = box(c, 2.42, 2.6, 3.22), dark = W.look(oak, KIND.plain);
  W.plane(c - 1.9, c + 1.9, foot, top, d, [box(c, 2.42, 0, 3.22)], k('pan')); W.box(c - 1.21, c + 1.21, d - 0.3, d - 0.2, 2.52, 2.6, dark, 'ftb'); shut(door, d, d - 0.3, SHUT.door, oak, { ...o(0), n: 2 }); shut(light, d, d - 0.3, SHUT.window, oak, { ...o(1), n: 5, lit: 1 });
  for (const q of [-1, 1]) { const [a, b] = q < 0 ? [c - 1.9, c - 1.27] : [c + 1.27, c + 1.9]; W.box(a, b, d, -0.02, foot, 3.36, k('band'), 'flr'); W.box(a - 0.02, b + 0.05, d, 0.05, 3.36, 3.44, wh); W.box(a - 0.02, b + 0.1, d, 0.1, 3.44, 3.54, wh); }
  for (let i = -4; i <= 4; i++) { const g = 0.012, y = 3.28, t = y + [1, 0.82, 0.68, 0.55, 0.42][Math.abs(i)], a = c + (i - 0.5) * 0.3 + g, b = c + (i + 0.5) * 0.3 - g, D = d + (i ? 0.09 : 0.15), s = (t - y) * 0.16 * i, r = 0.02 * (t - y); W.face([[a, D, y], [b, D, y], [b + s + r, D, t], [a + s - r, D, t]], [0, 1, 0], wh); W.face([[a + s - r, d, t], [b + s + r, d, t], [b + s + r, D, t], [a + s - r, D, t]], [0, 0, 1], wh); for (const [p, q] of [[a, -1], [b, 1]]) W.face([[p, d, y], [p, D, y], [p + s + q * r, D, t], [p + s + q * r, d, t]], [q, 0, 0], wh, 0.85); }
  W.box(c - 1.28, c + 1.28, d, d + 0.08, 4.5, 5.08, wh); for (const q of [-1, 1]) W.face([[c + q * 1.28, d + 0.06, 4.5], [c + q * 1.5, d + 0.06, 4.42], [c + q * 1.42, d + 0.06, 4.79], [c + q * 1.5, d + 0.06, 5.16], [c + q * 1.28, d + 0.06, 5.08]], [0, 1, 0], wh);
  for (let i = -2; i <= 2; i++) W.box(c + i * 0.78 - 0.16, c + i * 0.78 + 0.16, d, 0.1, top - 0.24, top, wh, 'flrb');
  for (const [a, b, y] of [[1.75, 1.15, -0.02], [2.05, 1.45, -0.19], [2.35, 1.75, -0.36]]) {
    const n = 14, P = (i, y) => [c + Math.cos(Math.PI * i / n) * a, Math.sin(Math.PI * i / n) * b, y]; W.face(Array.from({ length: n + 1 }, (_, i) => P(i, y)), [0, 0, 1], granite);
    for (let i = 0; i < n; i++) { const t = Math.PI * (i + 0.5) / n; W.face([P(i, foot), P(i + 1, foot), P(i + 1, y), P(i, y)], [Math.cos(t), Math.sin(t), 0], granite, 0.9); }
  }
}
// what hangs before the three windows beside the entrance from the court: a list of dates and a field of colour, of no real show
function banner(W, c, y, half, left) {
  const P = c => W.look(hb(c), KIND.plain), d = 0.09, a = c - half + 0.28, b = c + half - 0.28, t = y + 3.75, m = a + 1.15, F = (s0, s1, y0, y1, col, z = 0.004) => W.rect(s0, s1, y0, y1, d + z, P(col));
  W.box(a, b, -0.05, d, y, t, P('#dedad0')); F(a, m, y, t, left ? '#7c2f3b' : '#29456b');
  for (let i = 0; i < 11; i++) F(a + 0.14, a + 0.14 + 0.45 + 0.4 * ((i * 37) % 11) / 11, t - 0.62 - i * 0.26, t - 0.55 - i * 0.26, '#e4dfd4', 0.008); F(a + 0.14, a + 0.62, t - 0.32, t - 0.18, '#e4dfd4', 0.008);
  const S = left ? [['#5d8f4a', 0, 1], ['#86ac5c', 0.12, 0.42], ['#3f6d3c', 0.55, 0.62], ['#c9c26a', 0.7, 0.9]] : [['#b9c1c6', 0, 1], ['#d9d6cb', 0.08, 0.5], ['#d8b65a', 0.2, 0.38], ['#7d8a94', 0.62, 0.94]];
  S.forEach(([col, p, q], i) => { const s = i * 0.13; F(m + s, b - (i ? 0.18 + s * 0.6 : 0), y + 3.75 * p, y + 3.75 * q, col, 0.005 + 0.003 * i); });
}
// a door up two steps under a slab of concrete on two walls
function canopy(W, c, y) {
  const k = W.look(hb('#8b877e'), KIND.plain), S = W.look(hb('#55585a'), KIND.plain); W.box(c - 1.5, c + 1.5, -0.1, 1.5, y - 0.4, y + 0.18, k); W.box(c - 1.75, c + 1.75, -0.1, 1.85, y - 0.4, y + 0.02, k); W.box(c - 1.6, c + 1.6, -0.1, 1.6, y + 2.95, y + 3.1, k);
  for (const q of [-1, 1]) { W.box(c + q * 1.42 - 0.04, c + q * 1.42 + 0.04, 1.4, 1.48, y + 0.18, y + 2.95, S, 'flr'); W.box(c + q * 1.42 - 0.05, c + q * 1.42 + 0.05, -0.05, 0.12, y + 0.18, y + 2.95, k, 'flr'); }
}
// the entrance on Imperatora iela: a broken keystone, the name on a ribbon
function entrance(W, G, c, y, k) {
  const { DEEP } = FORM.eng, wh = k('str'), Y = y + 3.3;
  W.wedge(c, Y - 0.16, 0.17, 0.24, 4.44 - Y + 0.16, -DEEP, 0.2, wh); for (const q of [-1, 1]) W.wedge(c + q * 0.36, Y - 0.02, 0.15, 0.2, 4.44 - Y + 0.02, -DEEP, 0.14, wh);
  // the ribbon with its tails; the letters are of black metal
  W.box(c - 1.75, c + 1.75, -DEEP, 0.02, 4.72, 5.12, wh); for (const q of [-1, 1]) W.face([[c + q * 1.75, 0, 4.72], [c + q * 2.02, 0, 4.64], [c + q * 1.93, 0, 4.92], [c + q * 2.02, 0, 5.2], [c + q * 1.75, 0, 5.12]], [0, 1, 0], wh);
}

// the buttress at the north corner: a wall across the end of the street front, falling from under the string course to the pavement
function buttress(f, gb) {
  const [x1, z1] = lmW(f, 0, -0.9), e = { x1, z1, tx: -f[2], tz: -f[3], nx: -f[3], nz: f[2], L: 4.7 }, W0 = 0.9, y0 = 6.75, y1 = 0.35;
  townDraw(x1, z1, gb, (B, G) => {
    const W = new Wall(B, G, e, 3, 0, 0, FORM.eng.H), k = W.look(hb('#a9a7a1'), KIND.render, 0.08), z = W.look(hb(ZINC[0]), KIND.plain), n = [0.81, 0, 0.59], foot = terrainH(x1, z1) - gb - 0.5;
    for (const [d, q] of [[0, 1], [-W0, -1]]) W.face([[0, d, foot], [e.L, d, foot], [e.L, d, y1], [0, d, y0]], [0, q, 0], k); W.face([[e.L, 0, foot], [e.L, -W0, foot], [e.L, -W0, y1], [e.L, 0, y1]], [1, 0, 0], k);
    for (let i = 0; i < 11; i++) { const s0 = e.L * i / 11, s1 = e.L * (i + 1) / 11, y = s => y0 + (y1 - y0) * s / e.L + 0.05; W.face([[s0, 0.07, y(s0)], [s1, 0.07, y(s1)], [s1, -W0 - 0.07, y(s1)], [s0, -W0 - 0.07, y(s0)]], n, z); for (const [d, q] of [[0.07, 1], [-W0 - 0.07, -1]]) W.face([[s0, d, y(s0) - 0.1], [s1, d, y(s1) - 0.1], [s1, d, y(s1)], [s0, d, y(s0)]], [0, q, 0], z, 0.9); W.box(s0 - 0.015, s0 + 0.015, -W0 - 0.07, 0.07, y(s0), y(s0) + 0.03, z, 'flrt'); }
    W.box(-0.2, 0.05, -W0 - 0.08, 0.08, y0 - 0.1, y0 + 0.12, z); W.box(0, e.L + 0.12, -W0 - 0.12, 0.12, foot, foot + 0.9, W.look(hb(GRANITE[0]), KIND.plain), 'flrt');
  });
  for (let i = 0; i < 3; i++) wallSegment(...lmW(f, -4.7 * i / 3, -1.35), ...lmW(f, -4.7 * (i + 1) / 3, -1.35), 0.45, gb + y0 + (y1 - y0) * (i + 0.5) / 3);
}

/* The outline of a house, side after side, handed to the walls of the town; what stops the body stands with it */
function arsenalWalls(BD, gb) {
  const F = FORM[BD.key], eng = BD.key === 'eng'; if (eng) buttress(BD.f, gb);
  const O = BD.outline.filter(p => !(eng && p[0] < 0.01 && p[1] < 0 && p[1] > -2)), n = O.length, E = [];   // without the buttress at the north corner of the engineers'
  for (let i = 0; i < n; i++) {   // from every corner to the one before it: the outside is then to the left
    const a = lmW(BD.f, ...O[i]), b = lmW(BD.f, ...O[(i + 1) % n]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
    E.push({ key: O[i].join(','), a, b, L, tx, tz });
  }
  // the ring runs with its inside to one hand: which one its area tells
  let A = 0; for (const e of E) A += e.a[0] * e.b[1] - e.b[0] * e.a[1];
  if (A < 0) { for (const e of E) { [e.a, e.b] = [e.b, e.a]; e.tx = -e.tx; e.tz = -e.tz; e.flip = true; } E.reverse(); }
  const m = E.length, turn = (p, q) => { const cr = p.tx * q.tz - p.tz * q.tx, dt = p.tx * q.tx + p.tz * q.tz; return Math.max(-2, Math.min(2, cr / (1 + dt + 1e-6))); };
  let off = 0; const plan = hallPlan(BD.key);
  E.forEach((e, i) => {
    const S = SIDES[BD.key][e.key]; if (!S) return; const p = E[(i + m - 1) % m], q = E[(i + 1) % m], f = e.flip ? s => e.L - s : s => s;
    const part = (from, to, look, bays, k) => {
      const P = { x1: e.a[0] + e.tx * from, z1: e.a[1] + e.tz * from, tx: e.tx, tz: e.tz, nx: e.tz, nz: -e.tx, L: to - from };
      const D = { look, bays, from, off: off + from, id: i * 2 + k, part: from > 0 || to < e.L, plan }, m0 = from > 0 ? 0 : turn(p, e), m1 = to < e.L ? 0 : turn(e, q), SS = { ...S, pipes: (S.pipes || []).map(f), banners: (S.banners || []).map(f), vent: S.vent && [f(S.vent[0]) - from, S.vent[1]], attic: S.attic && [Math.min(f(S.attic[0]), f(S.attic[1])), Math.max(f(S.attic[0]), f(S.attic[1])), S.attic[2]] };
      townDraw(P.x1 + e.tx * P.L / 2, P.z1 + e.tz * P.L / 2, gb, (B, G) => side(B, G, P, D, SS, F, m0, m1, gb));
    };
    const bays = S.bays.map(b => [f(b[0]), b[1], b[2]]).sort((a, b) => a[0] - b[0]); if (S.doors && e.flip) S.doors.reverse();
    if (S.turn) { const c = f(S.turn[1]); if (e.flip) { part(0, c, S.look, bays, 0); part(c, e.L, S.turn[0], [], 1); } else { part(0, c, S.turn[0], [], 0); part(c, e.L, S.look, bays.map(b => [b[0] - c, b[1], b[2]]), 1); } }
    else part(0, e.L, S.look, bays, 0);
    off += e.L; wayStops(plan, { x1: e.a[0], z1: e.a[1], tx: e.tx, tz: e.tz, L: e.L });
  });
}

export { arsenalWalls };
