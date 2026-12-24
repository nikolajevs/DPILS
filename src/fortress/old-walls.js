import { hb } from '../core/util.js';
import { COL } from '../world/data.js';
import { terrainH } from '../world/terrain.js';
import { lmW } from '../landmarks/frame.mjs';
import { wallSegment } from '../buildings/roofs.js';
import { KIND, SHUT } from './town-material.js';
import { Wall, patchOf, townDraw } from './town.js';

/* ---------- the walls of the engineers' arsenal, side by side as they stand ----------
   One order runs round the whole building: piers cut into courses, between them three narrow windows in a frame of four
   pilasters, a frieze of triglyphs, a string course and over it a lunette under a double archivolt with a keystone. Since
   the restoration of 2021–2023 the street front is yellow and white again and the west side of the yard clean brick; the
   rest shows two centuries: old brick with what is left of its render, openings cut through for gates, lunettes walled up.
   Which bay holds what, the sizes and the colours are read off street photographs (Mapillary, 2024, only looked at),
   the lie of the walls is that of OSM, their height that of the lidar. Heights over the floor of the building; s along a
   side from its start, which is to the right as seen from outside. */
const H = 9.6, BASE = 0.57, BAND = 0.43, STRING = 5.3, YS = 5.64, R = 1.7, HALF = 2.12, DEEP = 0.14, HOLE = 0.42;

/* The looks: a part of the wall → [colour, kind, wear, the brick under the render]. A wear may depend on the height:
   the render holds longest near the ground. */
const low = (a, b) => y => a + (b - a) * Math.max(0, Math.min(1, (y - 0.6) / 4)), white = ['#e2ded4', KIND.render, 0.05], ZINC = ['#83898c', KIND.plain, 0], GRANITE = ['#8f857c', KIND.plain, 0], STEEL = '#3a3d40';
const old = (plaster, brick, w) => { const o = {}; for (const k in w) o[k] = [plaster, KIND.old, w[k], brick]; return o; };
const clean = (c, kind, wear, parts) => Object.fromEntries(parts.split(' ').map(k => [k, [c, kind, wear]]));
const ALL = 'up core band base pan pil cap fri tri';
const LOOK = {
  lane: { ...old('#c6b083', '#966b5d', { up: 0.86, core: 0.6, band: low(0.3, 0.86), base: 0.28, pan: 0.3, pil: 0.34, cap: 0.4, fri: 0.42, tri: 0.5, str: 0.6, in: 0.1, ar: 0.72, key: 0.8, tym: 0.06 }), win: '#6f7476', grid: 0 },
  pale: { ...old('#c0ac8b', '#bd9782', { up: 0.86, core: 0.4, band: 0.62, base: 0.72, pan: 0.6, pil: 0.72, cap: 0.3, fri: 0.24, tri: 0.2, str: 0.55, in: 0.4, ar: 0.5, key: 0.5, tym: 0.8 }), win: '#6f7476' },
  yard: { ...old('#b5a487', '#815347', { up: 0.92, core: 0.55, band: low(0.62, 0.9), base: 0.62, pan: 0.3, pil: 0.72, cap: 0.6, fri: 0.62, tri: 0.8, tym: 0.05 }), ...clean('#d5cfc2', KIND.render, 0.22, 'str in ar key'), win: '#4a4e50' },
  clean: { ...clean('#c07a58', KIND.brick, 0, ALL), ...clean('#e6e2d9', KIND.render, 0.03, 'str in ar key tym'), win: '#e4e2dc', grid: 1 },
  street: { ...clean('#e4bf7c', KIND.plain, 0, ALL), ...clean('#e6e3da', KIND.plain, 0, 'pil cap tri str in ar key tym'), win: '#dcdad4', grid: 1 }
};

/* The sides by the first corner of their line in houses.mjs (FORT_BLD 'eng', outline): the look and the bays [s, what the
   ground floor holds, what is over it]. Below: w three windows, b with bars, n three blind panels, s a square opening, S one
   with a barred window beside it, g a gate, P the gate with the poster, o the gate of planks, d a door, c a door under a canopy, f a window under
   a fan of voussoirs, e the entrance from the street, m the doors of the museum under the gallery, . nothing. Above: l a
   lunette of glass, p one walled up round a small window, W a white window of three lights, D doors to a landing, n a blind
   one, q a small window alone, . nothing. */
const run = (from, step, below, above) => [...below].map((g, i) => [from + step * i, g, above[i]]);
const MID = 64.55, FIRST = 11.39, STEP = 7.594;
const SIDES = {
  '18.9,-43': { look: 'yard', sill: 0.95, bays: [[3.3, 'd', '.'], [8.55, 'P', 'p'], [16.15, 's', 'p'], [21.8, 'd', 'q']], doors: ['#33302c', '#d8d4ca'], pipes: [] },
  '18.5,-18.7': { look: 'clean', sill: 0.9, bays: [4.29, 11.88, 19.47, 27.07, 34.66, 41.15, 46.05, 50.95, 57.44, 65.03, 72.63, 80.22, 87.81, 95.41, 103].map((s, i) => [s, 'wowwwfmfwwwwwww'[i].replace('f', '.'), 'WWWWWqDqWWWWWDW'[i]]), pipes: [0.3, 23.3, 38.35, 53.75, 68.8, 84, 99.2], attic: [38.3, 53.8, '#e6e2d9'] },
  '129.2,-18.1': { look: 'street', bays: run(5.25, 7.6, 'ww', 'WW'), pipes: [0.3, 17.8] },
  '129.1,0': { look: 'street', corner: 2.4, bays: [...run(MID - FIRST - 6 * STEP + 0.4, STEP, 'wwwwwww', 'WWWWWWW').map((b, i) => [i ? b[0] - 0.4 : b[0], b[1], b[2]]), [MID - 4.92, 'f', 'q'], [MID, 'e', 'W'], [MID + 4.92, 'f', 'q'], ...run(MID + FIRST, STEP, 'wwwwwww', 'WWWWWWW').map((b, i) => [i < 6 ? b[0] : b[0] - 0.4, b[1], b[2]])],
    pipes: [0.45, 22.8, 41.8, 56.85, 72.25, 87.3, 106.3, 128.65], attic: [56.9, 72.2, '#e4bf7c'] },
  '0,0': { look: 'lane', turn: ['street', 2.3], bays: [...run(8.9, 7.6, 'nnnnnn', 'pnpnpn')], pipes: [30.2, 53.4] },
  '0.3,-53.8': { look: 'lane', bays: run(4.75, 7.6, 'Sbbbbbbbbbcb', 'ppplllllllll'), pipes: [0.35, 23.75, 46.5, 69.35, 92.8] },
  '81.1,-100.1': { look: 'pale', bays: [[4.95, 'n', 'n'], [12.5, 'n', 'n']], pipes: [0.35, 17.45], vent: [8.6, 1.7] },
  '90.1,-84.7': { look: 'yard', sill: 1.3, bays: run(3.25, 7.6, '.bbbbGbgssg', 'lllllllllpp'), pipes: [22.25, 37.45, 60.25, 82.2] }
};

const semi = (s, hw, y0 = YS) => ({ s, hw, y0, y1: y0 + hw, ys: y0, sh: 'round' }), box = (s, w, y0, y1) => ({ s, hw: w / 2, y0, y1, ys: y1, sh: 'rect' });
const TRI = [[-1.45, 0.58], [0, 0.96], [1.45, 0.58]], INNER = [[-1.12, -0.54], [0.54, 1.12]], OUTER = [[-HALF, -1.78], [1.78, HALF]];

// one side, or a part of it: its bays from left to right, everything over the level gb
function side(B, G, e, D, S, m0, m1, gb) {
  const W = new Wall(B, G, e, D.off, m0, m1, H), L = e.L, LK = LOOK[D.look], memo = new Map();
  const k = (part, y = 0) => { const [c, kind, w, brick] = LK[part], wear = typeof w === 'function' ? w(y) : w, id = part + wear; let v = memo.get(id); if (!v) memo.set(id, v = W.look(hb(c), kind, wear, brick ? patchOf({ patch: brick }) : 0)); return v; };
  const plain = ([c, kind, wear]) => W.look(hb(c), kind, wear), zinc = plain(ZINC), granite = plain(GRANITE), steel = hb(STEEL), glass = hb(LK.win), sill = S.sill || 0.62, tall = sill + 1.95;
  const ground = s => terrainH(e.x1 + e.tx * s, e.z1 + e.tz * s) - gb; let foot = 0, plinth = -Infinity; for (let i = 0; i <= 20; i++) { const g = ground(L * i / 20); foot = Math.min(foot, g); plinth = Math.max(plinth, g); } foot -= 0.4; plinth = Math.min(0.3, plinth + 0.42);
  const bays = D.bays, groups = bays.filter(b => !'fd.'.includes(b[1]) || (b[1] === '.' && !'q.'.includes(b[2])));
  const o = (id, more = {}) => ({ id: D.id * 40 + id, lit: 0, ...more });

  /* what closes an opening on the plane d: a face set back in its reveal */
  const shut = (h, d0, d1, what, c, more, look = k('pan')) => { W.reveal(h, d0, d1, look); W.shut(h, d1, what, c, more); };

  /* ---- over the string course ---- */
  const above = [];
  bays.forEach(([s, , a], i) => { if (a === 'q') above.push(box(s, 0.86, 6.05, 7.25)); else if (a !== '.') above.push(semi(s, R)); if (a === 'q') above[above.length - 1].i = i; });
  W.plane(0, L, STRING, H, 0, above, k('up'));
  bays.forEach(([s, , a], i) => {
    if (a === '.') return;
    if (a === 'q') { const h = box(s, 0.86, 6.05, 7.25); shut(h, 0, -0.24, SHUT.window, glass, o(i, { n: 2 }), k('up')); W.box(s - 0.5, s + 0.5, 0, 0.07, 5.97, 6.05, zinc, 'ftb'); return; }
    const h = semi(s, R), lun = -0.3;
    W.arc(semi(s, R), 0.3, 0, 0.045, k('in')); W.arc(semi(s, R + 0.3), 0.26, 0, 0.12, k('ar')); W.arc(semi(s, R + 0.56), 0.075, 0, 0.17, k('ar'));
    W.wedge(s, YS + R - 0.06, 0.2, 0.25, H - 1 - YS - R + 0.1, 0, 0.24, k('key')); for (const q of [-1, 1]) W.wedge(s + q * 0.38, YS + R - 0.02, 0.17, 0.19, H - 1.12 - YS - R, 0, 0.185, k('key'));
    if (a === 'l') shut(h, 0, lun, SHUT.mesh, glass, o(i, { n: 3 }), k('in'));
    else if (a === 'D') shut(h, 0, lun, SHUT.door, hb('#6d4d33'), o(i, { n: 4 }), k('in'));
    else if (a === 'p') { const w = box(s, 1.12, 5.98, 7.02), d = -0.11; W.reveal(h, 0, d, k('in')); W.plane(s - R, s + R, YS, YS + R, d, [w], k('tym')); shut(w, d, d - 0.3, SHUT.mesh, steel, o(i, { n: 1 }), k('tym')); }
    else if (a === 'n') {   // blind, as its windows would be: two mullions and an arch before a panel
      const d = -0.1; W.reveal(h, 0, d, k('in')); W.plane(s - R, s + R, YS, YS + R, d, [], k('tym'));
      for (const q of [-1, 1]) W.box(s + q * 0.7 - 0.15, s + q * 0.7 + 0.15, d, -0.02, YS, YS + Math.sqrt(R * R - 0.72) - 0.02, k('up'), 'flr'); W.arc(semi(s, R - 0.26), 0.26, d, 0.08, k('in'));
    } else {   // three lights between white mullions
      shut(h, 0, lun, SHUT.window, glass, o(i, { n: 1, lit: 0.35 }), k('in')); W.arc(semi(s, R - 0.16), 0.16, lun, 0.16, k('tym'));
      for (const q of [-1, 1]) { const a0 = q * 0.68, y = YS + Math.sqrt(R * R - 0.85 * 0.85) - 0.03; W.box(s + a0 - 0.14, s + a0 + 0.14, lun, -0.1, YS, y, k('tym'), 'flr'); }
      const bar = (x0, x1, y0, y1) => W.rect(s + x0, s + x1, y0, y1, lun + 0.035, k('tym')), top = x => YS + Math.sqrt(Math.max(0, (R - 0.14) ** 2 - x * x));
      for (const x of [-0.27, 0, 0.27]) bar(x - (x ? 0.014 : 0.035), x + (x ? 0.014 : 0.035), YS, top(x)); for (const x of [0.98, 1.2]) for (const q of [-1, 1]) bar(q * x - 0.014, q * x + 0.014, YS, top(x));
      for (const y of [0.32, 0.7, 1.08]) { const x = Math.sqrt(Math.max(0, (R - 0.14) ** 2 - y * y)); bar(-0.54, 0.54, YS + y - 0.014, YS + y + 0.014); if (x > 0.85) for (const q of [-1, 1]) bar(Math.min(q * 0.82, q * x), Math.max(q * 0.82, q * x), YS + y - 0.014, YS + y + 0.014); }
    }
  });

  /* ---- the piers: courses of 0.43 m with a groove between them, on a base without ---- */
  const edges = [0, ...groups.flatMap(b => [b[0] - HALF, b[0] + HALF]), L], out = 0.07;
  const cut = [];   // what interrupts a pier: a door in it, a window under a fan
  bays.forEach(([s, g], i) => { if (g === 'd') cut.push({ ...box(s, 1.24, ground(s), ground(s) + 2.55), g, i }); else if (g === 'f') cut.push({ s, hw: 0.47, y0: 0.98, ys: 2.72, y1: 3.19, sh: 'round', g, i }); });
  if (S.vent) cut.push({ ...box(S.vent[0], 0.26, S.vent[1], S.vent[1] + 0.28), g: 'v' });
  const parts = (a, b, y0, y1) => {   // the stretches of a course that the openings leave
    let list = [[a, b]];
    for (const h of cut) { if (h.y0 >= y1 - 0.02) continue; const ym = Math.max(y0, h.ys || 0), rim = h.g === 'f' && y1 > h.ys ? Math.sqrt(Math.max(0, 1.02 * 1.02 - Math.max(0, ym - h.ys) ** 2)) : h.y1 > y0 + 0.02 ? h.hw : 0; if (rim > 0.05) list = list.flatMap(([p, q]) => (h.s + rim <= p || h.s - rim >= q ? [[p, q]] : [[p, h.s - rim], [h.s + rim, q]].filter(t => t[1] - t[0] > 0.03))); }
    return list;
  };
  for (let i = 0; i < edges.length; i += 2) {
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
  const pilaster = (c, r, face, y0 = foot) => { at(c, r, -DEEP, face, y0, 4.14, k('pil', y0), 'flr'); at(c, [r[0] - 0.04, r[1] + 0.04], -DEEP, face + 0.05, 4.14, 4.3, k('cap')); at(c, [r[0] - 0.09, r[1] + 0.09], -DEEP, face + 0.1, 4.3, 4.44, k('cap')); };
  bays.forEach(([c, g], i) => {
    if (!groups.includes(bays[i])) return;
    const holes = [], y0 = ground(c);
    if ('wbn.'.includes(g)) for (const [x, w] of TRI) holes.push(box(c + x, w, sill, tall));
    else if (g === 'S') { holes.push(box(c + 1.45, 0.58, sill, tall), box(c - 0.55, 2.3, sill, sill + 2.1)); }
    else if (g === 's') holes.push(box(c, 2.35, sill, sill + 1.9));
    else if (g === 'g') holes.push(box(c, 2.1, y0, y0 + 2.8)); else if (g === 'G') holes.push(box(c, 3, y0, y0 + 3.05)); else if (g === 'P') holes.push(box(c, 2.6, y0, y0 + 2.9));
    else if (g === 'o') holes.push(box(c, 2.55, y0, y0 + 3.05)); else if (g === 'e') holes.push(box(c, 2.6, y0, y0 + 3.3)); else if (g === 'm') holes.push(box(c, 2.4, y0, y0 + 2.6));
    else if (g === 'c') holes.push(box(c + 1.1, 1.3, y0 + 0.36, y0 + 2.75), box(c - 1.45, 0.58, sill, tall));
    W.plane(c - HALF, c + HALF, foot, STRING, -DEEP, holes, k('pan')); W.reveal({ s: c, hw: HALF, y0: foot, y1: STRING, ys: STRING, sh: 'rect' }, 0, -DEEP, k('core'), foot, STRING, false);
    const open = 'sgGPoem'.includes(g);
    for (const r of OUTER) pilaster(c, g === 'e' ? [r[0] + (r[0] < 0 ? 0 : -0.12), r[1] + (r[0] < 0 ? 0.12 : 0)] : r, -0.02); if (!open) for (const r of INNER) if (g !== 'S' || r[0] > 0) if (g !== 'c' || r[0] < 0) pilaster(c, r, 0);
    // the frieze: a fillet over the capitals, five triglyphs under the string course
    at(c, [-HALF, HALF], -DEEP, g === 'e' ? 0.1 : -0.03, 4.46, 4.56, k(g === 'e' ? 'cap' : 'fri'), 'ftb');
    if (g !== 'e') for (let t = -2; t <= 2; t++) { at(c, [t * 0.81 - 0.13, t * 0.81 + 0.13], -DEEP, -0.05, 4.62, 5.2, k('tri'), 'flrb'); for (const x of [-0.045, 0.045]) at(c, [t * 0.81 + x - 0.012, t * 0.81 + x + 0.012], -0.05, -0.045, 4.7, 5.14, k('core'), 'f'); at(c, [t * 0.81 - 0.17, t * 0.81 + 0.17], -DEEP, 0.03, 5.18, 5.3, k('tri'), 'flrb'); }
    holes.forEach((h, j) => {
      const d1 = -HOLE, id = i * 3 + j;
      if (g === 'n') { W.reveal(h, -DEEP, -DEEP - 0.07, k('pan')); W.plane(h.s - h.hw, h.s + h.hw, h.y0, h.y1, -DEEP - 0.07, [], k('pil')); }
      else if ('sGgSPm'.includes(g) && h.hw > 0.5) { shut(h, -DEEP, d1, SHUT.mesh, steel, o(id, { n: 2 })); }
      else if ('oe'.includes(g)) shut(h, -DEEP, d1, SHUT.door, hb(g === 'o' ? '#54402f' : '#6b4a2e'), o(id, { n: 2 }));
      else if (g === 'c' && j === 0) shut(h, -DEEP, d1, SHUT.door, hb('#4d4c48'), o(id, { n: 1 }));
      else { const barred = 'bSc'.includes(g); shut(h, -DEEP, d1, SHUT.window, barred ? hb('#4b4a46') : glass, o(id, { n: h.hw > 0.4 ? 2 : 1, lit: barred ? 0 : 0.35 })); if (barred || D.look === 'street') W.shut(h, -DEEP - 0.05, SHUT.bars, hb('#262423'), o(id)); }
      if ('wbnScs.'.includes(g) && h.y0 > 0.4) W.box(h.s - h.hw - 0.05, h.s + h.hw + 0.05, -DEEP, -0.03, h.y0 - 0.15, h.y0, LK.grid ? zinc : k('str'));
    });
    if (g === 'c') canopy(W, c + 1.1, y0); if (g === 'e') entrance(W, G, c, y0, k, o(i)); if (g === 'P') { W.rect(c - 1.15, c + 1.15, y0 + 0.35, y0 + 2.6, -DEEP - 0.12, W.look(hb('#a8442f'), KIND.plain)); W.box(c - 1.22, c + 1.22, -DEEP - 0.2, -DEEP - 0.121, y0 + 0.28, y0 + 2.67, W.look(hb('#d9d5cb'), KIND.plain), 'flrtb'); for (const [y, w] of [[2.05, 1.5], [1.72, 1.8], [1.38, 1.8], [1.05, 1.3]]) W.rect(c - w / 2, c + w / 2, y0 + y - 0.09, y0 + y + 0.09, -DEEP - 0.115, W.look(hb('#dcd4c6'), KIND.plain)); }
  });
  for (const h of cut) {
    if (h.g === 'v') { W.reveal(h, 0.06, -0.2, k('band', 1)); W.rect(h.s - h.hw, h.s + h.hw, h.y0, h.y1, -0.2, W.look(hb('#1c1b1a'), KIND.plain)); continue; }
    if (h.g === 'd') { const c = (S.doors || ['#4d4c48'])[bays.filter(b => b[1] === 'd').findIndex(b => b[0] === h.s)]; W.reveal(h, 0.06, -HOLE, k('pan')); W.shut(h, -HOLE, SHUT.door, hb(c), o(h.i, { n: 1 })); for (let q = 0; q < 2; q++) W.box(h.s - 0.95 - 0.3 * q, h.s + 0.95 + 0.3 * q, 0, 1 - 0.0 + 0.34 * q, foot, h.y0 - 0.02 - 0.15 * q, granite); continue; }
    // a round-headed window under a fan of nine voussoirs
    W.reveal(h, 0, -0.36, k('str')); W.shut(h, -0.36, SHUT.window, glass, o(h.i, { n: 2, lit: 0.35 })); W.shut(h, -0.1, SHUT.bars, hb('#262423'), o(h.i)); W.box(h.s - 0.66, h.s + 0.66, 0, 0.17, h.y0 - 0.14, h.y0, k('str')); for (const q of [-0.5, 0.5]) W.box(h.s + q - 0.08, h.s + q + 0.08, 0, 0.12, h.y0 - 0.34, h.y0 - 0.14, k('str'));
    W.arc({ ...h, y1: h.ys + h.hw }, 0.08, 0, 0.05, k('str'));
    for (let n = 0; n < 9; n++) { const a = Math.PI * (n + 0.05) / 9, b = Math.PI * (n + 0.95) / 9, r0 = h.hw + 0.08, r1 = n === 4 ? 1.2 : 1.0, d = n === 4 ? 0.16 : 0.1, P = (r, t, z) => [h.s - Math.cos(t) * r, z, h.ys + Math.sin(t) * r];
      const lk = k('str'); W.face([P(r0, a, d), P(r0, b, d), P(r1, b, d), P(r1, a, d)], [0, 1, 0], lk); W.face([P(r1, a, 0), P(r1, b, 0), P(r1, b, d), P(r1, a, d)], [-Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)], lk, 0.95); for (const [t, q] of [[a, -1], [b, 1]]) W.face([P(r0, t, 0), P(r1, t, 0), P(r1, t, d), P(r0, t, d)], [q * Math.sin(t), 0, q * Math.cos(t)], lk, 0.85); }
  }

  /* ---- round the building: the socle of granite, the string course, the cornice, the pipes ---- */
  const gaps = [...bays.filter(b => 'gGPoem'.includes(b[1])).map(b => { const w = { g: 1.05, G: 1.5, P: 1.3, o: 1.275, e: 1.3, m: 1.2 }[b[1]]; return [b[0] - w, b[0] + w]; }), ...cut.filter(h => h.g === 'd').map(h => [h.s - h.hw, h.s + h.hw])].sort((a, b) => a[0] - b[0]);
  const wide = S.corner && !D.part ? 0.12 : 0; W.mould([[0.1 + wide, foot], [0.1 + wide, plinth], [0, plinth + 0.03]], granite, gaps);
  W.mould([[0, STRING - 0.02], [0.07, STRING + 0.02], [0.13, STRING + 0.1], [0.14, STRING + 0.24], [0, YS - 0.01]], k('str'));
  const C = plain(white); W.mould([[0, H - 1], [0.07, H - 0.97], [0.09, H - 0.72], [0.2, H - 0.62], [0.24, H - 0.5], [0.42, H - 0.42], [0.44, H - 0.1], [0.5, H - 0.08]], C); W.mould([[0.5, H - 0.08], [0.56, H - 0.02], [0.56, H + 0.05], [0.44, H + 0.08]], zinc);
  for (const s of S.pipes || []) if (s >= D.from - 0.01 && s <= D.from + L + 0.01) pipe(W, s - D.from, foot + 0.35, zinc);
  if (S.attic && !D.part) { const [a, b, c] = S.attic, look = W.look(hb(c), KIND.render, 0.04); W.box(a, b, -0.3, 0.12, H, H + 0.72, look); W.box(a - 0.07, b + 0.07, -0.37, 0.2, H + 0.72, H + 0.8, zinc); }
}
// a pipe with its hopper under the gutter, bent at the foot
function pipe(W, s, y, k) {
  W.box(s - 0.13, s + 0.13, 0.4, 0.66, H - 0.42, H - 0.06, k); W.box(s - 0.08, s + 0.08, 0.46, 0.6, H - 0.55, H - 0.42, k, 'flr');
  for (const q of [-1, 1]) W.face([[s + q * 0.065, 0.46, H - 0.55], [s + q * 0.065, 0.59, H - 0.55], [s + q * 0.065, 0.27, H - 1.15], [s + q * 0.065, 0.14, H - 1.15]], [q, 0, 0], k, 0.95); W.face([[s - 0.065, 0.59, H - 0.55], [s + 0.065, 0.59, H - 0.55], [s + 0.065, 0.27, H - 1.15], [s - 0.065, 0.27, H - 1.15]], [0, 0.85, -0.5], k);
  W.box(s - 0.065, s + 0.065, 0.14, 0.27, y, H - 1.15, k, 'flr'); W.box(s - 0.065, s + 0.065, 0.14, 0.42, y - 0.12, y, k); for (let h = y + 1; h < H - 1.3; h += 1.9) W.box(s - 0.085, s + 0.085, 0, 0.29, h, h + 0.05, k);
}
// a door up two steps under a slab of concrete on two walls
function canopy(W, c, y) {
  const k = W.look(hb('#8b877e'), KIND.plain), S = W.look(hb('#55585a'), KIND.plain); W.box(c - 1.5, c + 1.5, -0.1, 1.5, y - 0.4, y + 0.18, k); W.box(c - 1.75, c + 1.75, -0.1, 1.85, y - 0.4, y + 0.02, k); W.box(c - 1.6, c + 1.6, -0.1, 1.6, y + 2.95, y + 3.1, k);
  for (const q of [-1, 1]) { W.box(c + q * 1.42 - 0.04, c + q * 1.42 + 0.04, 1.4, 1.48, y + 0.18, y + 2.95, S, 'flr'); W.box(c + q * 1.42 - 0.05, c + q * 1.42 + 0.05, -0.05, 0.12, y + 0.18, y + 2.95, k, 'flr'); }
}
// the entrance on Imperatora iela: oak doors with pyramids in their panels, a broken keystone, the name on a ribbon
function entrance(W, G, c, y, k) {
  const wh = k('str'), oak = W.look(hb('#7a5534'), KIND.plain), dark = W.look(hb('#4b3422'), KIND.plain), d = -HOLE + 0.03, Y = y + 3.3;
  for (const q of [-1, 1]) for (let i = 0; i < 2; i++) for (let j = 0; j < 6; j++) {   // two leaves, each 2 × 6 panels
    const s = c + q * (0.36 + 0.6 * i), h = y + 0.36 + j * 0.51, a = 0.235, b = 0.19; W.box(s - a, s + a, d, d + 0.03, h - b, h + b, dark, 'flrtb');
    const T = [s, d + 0.13, h], P = [[s - a + 0.03, d + 0.03, h - b + 0.03], [s + a - 0.03, d + 0.03, h - b + 0.03], [s + a - 0.03, d + 0.03, h + b - 0.03], [s - a + 0.03, d + 0.03, h + b - 0.03]];
    [[0, 0.85, -0.5], [0.5, 0.85, 0], [0, 0.85, 0.5], [-0.5, 0.85, 0]].forEach((n, t) => W.face([P[t], P[(t + 1) % 4], T], n, oak));
  }
  W.wedge(c, Y - 0.16, 0.17, 0.24, 4.44 - Y + 0.16, -DEEP, 0.2, wh); for (const q of [-1, 1]) W.wedge(c + q * 0.36, Y - 0.02, 0.15, 0.2, 4.44 - Y + 0.02, -DEEP, 0.14, wh);
  // the ribbon with its tails; the letters are of black metal
  W.box(c - 1.75, c + 1.75, -DEEP, 0.02, 4.72, 5.12, wh); for (const q of [-1, 1]) W.face([[c + q * 1.75, 0, 4.72], [c + q * 2.02, 0, 4.64], [c + q * 1.93, 0, 4.92], [c + q * 2.02, 0, 5.2], [c + q * 1.75, 0, 5.12]], [0, 1, 0], wh);
}

// the buttress at the north corner: a wall across the end of the street front, falling from under the string course to the pavement
function buttress(f, gb) {
  const [x1, z1] = lmW(f, 0, -0.9), e = { x1, z1, tx: -f[2], tz: -f[3], nx: -f[3], nz: f[2], L: 4.7 }, W0 = 0.9, y0 = 6.75, y1 = 0.35;
  townDraw(x1, z1, gb, (B, G) => {
    const W = new Wall(B, G, e, 3, 0, 0, H), k = W.look(hb('#a9a7a1'), KIND.render, 0.08), z = W.look(hb(ZINC[0]), KIND.plain), n = [0.81, 0, 0.59], foot = terrainH(x1, z1) - gb - 0.5;
    for (const [d, q] of [[0, 1], [-W0, -1]]) W.face([[0, d, foot], [e.L, d, foot], [e.L, d, y1], [0, d, y0]], [0, q, 0], k); W.face([[e.L, 0, foot], [e.L, -W0, foot], [e.L, -W0, y1], [e.L, 0, y1]], [1, 0, 0], k);
    for (let i = 0; i < 11; i++) { const s0 = e.L * i / 11, s1 = e.L * (i + 1) / 11, y = s => y0 + (y1 - y0) * s / e.L + 0.05; W.face([[s0, 0.07, y(s0)], [s1, 0.07, y(s1)], [s1, -W0 - 0.07, y(s1)], [s0, -W0 - 0.07, y(s0)]], n, z); for (const [d, q] of [[0.07, 1], [-W0 - 0.07, -1]]) W.face([[s0, d, y(s0) - 0.1], [s1, d, y(s1) - 0.1], [s1, d, y(s1)], [s0, d, y(s0)]], [0, q, 0], z, 0.9); W.box(s0 - 0.015, s0 + 0.015, -W0 - 0.07, 0.07, y(s0), y(s0) + 0.03, z, 'flrt'); }
    W.box(-0.2, 0.05, -W0 - 0.08, 0.08, y0 - 0.1, y0 + 0.12, z); W.box(0, e.L + 0.12, -W0 - 0.12, 0.12, foot, foot + 0.9, W.look(hb(GRANITE[0]), KIND.plain), 'flrt');
  });
  for (let i = 0; i < 3; i++) wallSegment(...lmW(f, -4.7 * i / 3, -1.35), ...lmW(f, -4.7 * (i + 1) / 3, -1.35), 0.45, gb + y0 + (y1 - y0) * (i + 0.5) / 3);
}

/* The outline of the arsenal, side after side, handed to the walls of the town; what stops the body stands with it */
function oldWalls(BD, gb) {
  buttress(BD.f, gb);
  const O = BD.outline.filter(p => !(p[0] < 0.01 && p[1] < 0 && p[1] > -2)), n = O.length, E = [];   // without the buttress at the north corner
  for (let i = 0; i < n; i++) {   // from every corner to the one before it: the outside is then to the left
    const a = lmW(BD.f, ...O[i]), b = lmW(BD.f, ...O[(i + 1) % n]), L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
    E.push({ key: O[i].join(','), a, b, L, tx, tz });
  }
  // the ring runs with its inside to one hand: which one its area tells
  let A = 0; for (const e of E) A += e.a[0] * e.b[1] - e.b[0] * e.a[1];
  if (A < 0) { for (const e of E) { [e.a, e.b] = [e.b, e.a]; e.tx = -e.tx; e.tz = -e.tz; e.flip = true; } E.reverse(); }
  const m = E.length, turn = (p, q) => { const cr = p.tx * q.tz - p.tz * q.tx, dt = p.tx * q.tx + p.tz * q.tz; return Math.max(-2, Math.min(2, cr / (1 + dt + 1e-6))); };
  let off = 0;
  E.forEach((e, i) => {
    const S = SIDES[e.key]; if (!S) return; const p = E[(i + m - 1) % m], q = E[(i + 1) % m], f = e.flip ? s => e.L - s : s => s;
    const part = (from, to, look, bays, k) => {
      const F = { x1: e.a[0] + e.tx * from, z1: e.a[1] + e.tz * from, tx: e.tx, tz: e.tz, nx: e.tz, nz: -e.tx, L: to - from };
      const D = { look, bays, from, off: off + from, id: i * 2 + k, part: from > 0 || to < e.L }, m0 = from > 0 ? 0 : turn(p, e), m1 = to < e.L ? 0 : turn(e, q), SS = { ...S, pipes: (S.pipes || []).map(f), vent: S.vent && [f(S.vent[0]) - from, S.vent[1]], attic: S.attic && [Math.min(f(S.attic[0]), f(S.attic[1])), Math.max(f(S.attic[0]), f(S.attic[1])), S.attic[2]] };
      townDraw(F.x1 + e.tx * F.L / 2, F.z1 + e.tz * F.L / 2, gb, (B, G) => side(B, G, F, D, SS, m0, m1, gb));
    };
    const bays = S.bays.map(b => [f(b[0]), b[1], b[2]]).sort((a, b) => a[0] - b[0]); if (S.doors && e.flip) S.doors.reverse();
    if (S.turn) { const c = f(S.turn[1]); if (e.flip) { part(0, c, S.look, bays, 0); part(c, e.L, S.turn[0], [], 1); } else { part(0, c, S.turn[0], [], 0); part(c, e.L, S.look, bays.map(b => [b[0] - c, b[1], b[2]]), 1); } }
    else part(0, e.L, S.look, bays, 0);
    off += e.L; COL.add(e.a[0] - e.tz * 0.05, e.a[1] + e.tx * 0.05, e.b[0] - e.tz * 0.05, e.b[1] + e.tx * 0.05, 0.2, 0);
  });
}

export { oldWalls };
