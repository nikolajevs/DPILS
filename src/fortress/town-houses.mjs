/* ---------- the houses inside the fortress and those of Rīgas, Parādes, Valkas, Saules, Imantas, Krišjāņa Valdemāra, Lāčplēša, Kandavas, Cietokšņa, Viestura, Sporta, Vienības, Stacijas, Smilšu, Jātnieku, Varšavas, Jelgavas, Kauņas and Piekrastes iela, as they stand ----------
   The barracks, the officers' houses and the stores between the ramparts are not drawn by the facade atlas of the city but
   from a description of each (town-data.mjs; those of the streets: src/landmarks/rigas-data.mjs, parades-data.mjs, valkas-data.mjs, saules-data.mjs, imantas-data.mjs, valdemara-data.mjs, lacplesa-data.mjs, kandavas-data.mjs, cietoksna-data.mjs, viestura-data.mjs, sporta-data.mjs, vienibas-data.mjs, stacijas-data.mjs, smilsu-data.mjs, jatnieku-data.mjs, varsavas-data.mjs, jelgavas-data.mjs, kaunas-data.mjs, piekrastes-data.mjs), read off street photographs unrolled into straight pictures of the walls:
   where every window and door is, how high, the cornice, the base, the colours. This module is shared by the page, the
   game server and the tests: it says which record of the data a description belongs to and where on the walls its
   openings are; src/buildings/houses.mjs cuts the same windows and doors into the plan of the inside, src/fortress/town.js
   draws the walls.

   A description (metres; heights over the foot of the wall; u along a side from its left end as seen from the street):
     at      the first corner of the outline in citydata.js, decimetres: finds the record
     floors  [the ground floor over the foot, a storey, storeys], H the top of the wall
     K       the kinds of bays: a letter → its openings [bottom, top, width, options]
     sides   [left end x, z, right end x, z, letters, their middles u, what else stands on the side] */
import { hash } from '../core/hash.mjs';
import { TOWN } from './town-data.mjs';
import { RIGAS } from '../landmarks/rigas-data.mjs';
import { PARADES } from '../landmarks/parades-data.mjs';
import { VALKAS } from '../landmarks/valkas-data.mjs';
import { SAULES } from '../landmarks/saules-data.mjs';
import { IMANTAS } from '../landmarks/imantas-data.mjs';
import { VALDEMARA } from '../landmarks/valdemara-data.mjs';
import { LACPLESA } from '../landmarks/lacplesa-data.mjs';
import { KANDAVAS } from '../landmarks/kandavas-data.mjs';
import { CIETOKSNA } from '../landmarks/cietoksna-data.mjs';
import { SPORTA } from '../landmarks/sporta-data.mjs';
import { VIESTURA } from '../landmarks/viestura-data.mjs';
import { VIENIBAS } from '../landmarks/vienibas-data.mjs';
import { SMILSU } from '../landmarks/smilsu-data.mjs';
import { JATNIEKU } from '../landmarks/jatnieku-data.mjs';
import { STACIJAS } from '../landmarks/stacijas-data.mjs';
import { VARSAVAS } from '../landmarks/varsavas-data.mjs';
import { JELGAVAS } from '../landmarks/jelgavas-data.mjs';
import { KAUNAS } from '../landmarks/kaunas-data.mjs';
import { PIEKRASTES } from '../landmarks/piekrastes-data.mjs';

// a record is known by the first corner of its outline (at), by its first side too where two houses begin at one corner, by two sides where they share that wall
const BY = new Map([...TOWN, ...RIGAS, ...PARADES, ...VALKAS, ...SAULES, ...IMANTAS, ...VALDEMARA, ...LACPLESA, ...KANDAVAS, ...CIETOKSNA, ...VIESTURA, ...SPORTA, ...VIENIBAS, ...STACIJAS, ...SMILSU, ...JATNIEKU, ...VARSAVAS, ...JELGAVAS, ...KAUNAS, ...PIEKRASTES].map(T => [T.at.join(), T]));
const townOf = rec => { const r = rec && rec[7]; return r && r.length ? BY.get(r[0] + ',' + r[1]) || BY.get(r.slice(0, 4).join()) || BY.get(r.slice(0, 6).join()) || null : null; };
// the record as described: a rendered house of its real height, never a shed nor a hall of the industry
function townRecord(rec) {
  const T = townOf(rec); if (!T) return rec;
  const r = rec.slice(); r[0] = 1; r[1] = Math.round(T.H * 10); r[5] = T.floors[2]; r[6] &= ~5; return r;
}

/* One opening round the middle s of its bay: hw half its width, y0–y1, ys the springing of an arched top (sh: rect, round,
   pointed); k: win, door, blind (a shallow niche), cellar, board (a window boarded up or walled up) */
function opening([y0, y1, w, o = {}], s) {
  const hw = w / 2, a = o.a, rise = !a ? 0 : a === 'round' ? Math.min(hw, y1 - y0) : a === 'lun' ? y1 - y0 : a === 'tri' ? Math.min(hw * 1.1, (y1 - y0) / 2) : a === 'seg' ? w * 0.16 : a;
  return { ...o, k: o.k || 'win', s: s - (o.o || 0), hw, y0, y1, ys: y1 - rise, sh: !a ? 'rect' : a === 'tri' ? 'pointed' : 'round' };
}
/* The walls of a described house along its outline (positive area, as the plans and the page turn it): for every edge
   { i, x1, z1, tx, tz, nx, nz, L, open: its openings by s (s runs from the start of the edge: from right to left as seen
   from the street), bays: [s, letter], side: what the description says of it, at(u): s of a point of the side } */
function townSides(T, ring) {
  const n = ring.length >> 1, E = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x1 = ring[2 * i], z1 = ring[2 * i + 1], dx = ring[2 * j] - x1, dz = ring[2 * j + 1] - z1, L = Math.hypot(dx, dz) || 1e-9;
    E.push({ i, x1, z1, tx: dx / L, tz: dz / L, nx: dz / L, nz: -dx / L, L, open: [], bays: [], side: null, at: null });
  }
  for (const [xl, zl, xr, zr, letters, us, more = {}] of T.sides) {
    const len = Math.hypot(xr - xl, zr - zl) || 1, dx = (xr - xl) / len, dz = (zr - zl) / len;
    const on = u => {   // the edge a point of the side lies on, and where
      const x = xl + dx * u, z = zl + dz * u; let best = null;
      for (const e of E) {
        if (e.tx * dx + e.tz * dz > -0.94) continue;
        const s = (x - e.x1) * e.tx + (z - e.z1) * e.tz, d = Math.abs((x - e.x1) * e.nx + (z - e.z1) * e.nz);
        if (d < 1.5 && s > -0.4 && s < e.L + 0.4 && (!best || d < best.d)) best = { e, s, d };
      }
      return best;
    };
    const mid = on(len / 2); if (mid) { mid.e.side = more; mid.e.at = u => mid.s + len / 2 - u; }
    us.forEach((u, k) => { const q = on(u); if (!q) return; q.e.bays.push([q.s, letters[k]]); for (const o of T.K[letters[k]] || []) q.e.open.push(opening(o, q.s)); });
  }
  for (const e of E) { e.open.sort((a, b) => a.s - b.s); e.bays.sort((a, b) => a[0] - b[0]); }
  return E;
}
/* A driveway through a described house (pass: [from u, to u, height, depth] on its first side): straight across to the opposite wall, or as deep as said (a house with a wing). Its four corners,
   out metres past both faces, the first two on the first side from left to right; null without one */
function townPass(T, ring, out = 0) {
  if (!T || !T.pass) return null; const [xl, zl, xr, zr] = T.sides[0], L = Math.hypot(xr - xl, zr - zl), dx = (xr - xl) / L, dz = (zr - zl) / L, [a, b] = T.pass;
  let D = T.pass[3] || 0; if (!D) for (let i = 0; i < ring.length; i += 2) D = Math.max(D, Math.abs((ring[i] - xl) * dz - (ring[i + 1] - zl) * dx));
  const cx = ring.reduce((s, v, i) => (i % 2 ? s : s + v), 0) / (ring.length / 2), cz = ring.reduce((s, v, i) => (i % 2 ? s + v : s), 0) / (ring.length / 2), g = (cx - xl) * dz - (cz - zl) * dx > 0 ? 1 : -1, nx = dz * g, nz = -dx * g;   // into the house
  const P = (u, d) => [xl + dx * u + nx * d, zl + dz * u + nz * d]; return { P: [P(a, -out), P(b, -out), P(b, D + out), P(a, D + out)], D, h: T.pass[2] };
}
const PASSES = [...BY.values()].filter(T => T.pass);
// the described house with a driveway whose outline is ring
const passHouse = ring => {   // both ends of the side the driveway begins at: a neighbour may share one corner
  const has = (x, z) => { for (let i = 0; i < ring.length; i += 2) if (Math.abs(ring[i] - x) < 0.15 && Math.abs(ring[i + 1] - z) < 0.15) return true; return false; };
  return PASSES.find(({ sides: [[xl, zl, xr, zr]] }) => has(xl, zl) && has(xr, zr)) || null;
};
// the sashes a window has across, as the panes near the eye and the broken ones count them (house-windows.js, glass.js)
const panesOf = (T, o) => Math.max(1, Math.min(3, o.p || o.shop && Math.round(o.hw / 0.8) || (2 * o.hw < 0.8 ? 1 : 2 * o.hw > 2.6 ? 3 : (T.win && T.win.p) || 2)));
// a thin bar across the lower sashes, as the old windows of two sashes have it; 2: the glass of a shop front alone, its frame is drawn with the wall
// whether the lamps over the goods burn all night in the shops of the house id: in three houses of four
const shopLit = id => hash(id * 7919 + 77) < 0.75;
const barsOf = (T, o) => (o.shop ? 2 : (o.b ?? (T.win && T.win.b) ?? 1) && o.y1 - o.y0 > 1.45 ? 1 : 0);
const TOWN_DEEP = 0.2;   // how far the sashes stand back from the face of the wall

export { CIETOKSNA, IMANTAS, JATNIEKU, JELGAVAS, KANDAVAS, KAUNAS, LACPLESA, PARADES, PIEKRASTES, RIGAS, SAULES, SMILSU, SPORTA, STACIJAS, TOWN, VALDEMARA, VALKAS, VARSAVAS, VIENIBAS, VIESTURA, TOWN_DEEP, barsOf, panesOf, passHouse, shopLit, townOf, townPass, townRecord, townSides };
