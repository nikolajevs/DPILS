import { LAY } from '../core/paving.js';
import { STUFF } from '../core/stuff.mjs';
import { hb, sh } from '../core/util.js';
import { WH } from '../world/walkgrid.js';
import { lmBar } from './helpers.js';
import { BLACK, solidThings, streetThings } from './street-things.js';
import { streetPatches } from './street-patches.js';
import { BINS, CABINETS, CONTAINERS, ISLANDS, K, KIOSK, RAIL_H, REFUGES, SIGNS, kuSolids, railAt, rails } from './kaunas-street.mjs';

/* ---------- Kauņas iela ----------
   Its houses are described in src/landmarks/kaunas-data.mjs and built with the houses of the city (src/fortress/town.js). The street is
   laid by src/world/streets.js after the plan of src/landmarks/kaunas-street.mjs. Here is what stands on it: the signs, the cabinets of
   the cables, the bins, the two containers, the railings at the kerb, the islands at Užvaldes iela, the kiosk before Arodu iela. */
const STONE = '#8f8a7e', RED = '#9a5f4e', TUBE = hb('#959a9c');
// a railing of galvanised tube behind the kerb of the side g from s0 to s1: frames of some 2 m, a rail half way up
function railing(G, [g, s0, s1]) {
  const n = Math.max(1, Math.round((s1 - s0) / 2.1)), at = (s, y) => { const [x, z] = K.at(s, railAt(g, s)); return [x, y, z]; };
  for (let i = 0; i < n; i++) { const p = s0 + (s1 - s0) * i / n + 0.06, q = s0 + (s1 - s0) * (i + 1) / n - 0.06; for (const s of [p, q]) lmBar(G, at(s, 0), at(s, RAIL_H), 0.05, TUBE); for (const y of [RAIL_H - 0.02, 0.5]) lmBar(G, at(p, y), at(q, y), 0.045, TUBE); }
}
// the kiosk: a white cabin with a flat roof, towards the street a grey door and a poster
function kiosk(box) {
  const [s, d, a, b, h] = KIOSK, f = d + b + 0.02, WHITE = hb('#dfe1e2');
  box(s, d, a, b, 0.12, h, WHITE); box(s, d, a - 0.1, b - 0.1, 0, 0.12, BLACK); box(s, d, a + 0.08, b + 0.08, h, h + 0.1, hb('#b9bdbf'));
  box(s - 1.5, f, 0.48, 0.02, 0.18, 2.2, hb('#8d9498')); box(s + 0.95, f, 1.25, 0.02, 0.75, 1.9, hb('#8a2f2b')); box(s + 0.95, f + 0.015, 1.1, 0.02, 1.25, 1.75, hb('#e9e6df'));
}
function lmKaunasIela(Q) {
  const G = Q.plain, { box, sign, cabinet, bin } = streetThings(G, K);
  for (const q of SIGNS) sign(...q); for (const q of CABINETS) cabinet(...q); for (const q of BINS) bin(...q);
  G.stuff = STUFF.paint;
  for (const [s, d, c] of CONTAINERS) { const col = hb(c); box(s, d, 0.64, 0.5, 0.14, 1.12, col); box(s, d, 0.69, 0.55, 1.12, 1.22, sh(col, 0.8)); box(s, d, 0.5, 0.4, 0, 0.14, BLACK); }
  kiosk(box); for (const q of rails()) railing(G, q);
  G.stuff = STUFF.stone;
  const { patch, done } = streetPatches();
  for (const [s0, s1, d0, d1, e0, e1] of ISLANDS) patch(K.at, s0, s1, d0, d1, STONE, LAY.FIELD, WH, undefined, false, e0, e1);
  for (const [s0, s1, d0, d1] of REFUGES) patch(K.at, s0, s1, d0, d1, RED, LAY.BRICK ?? LAY.FLAT, 0.02);
  done(); solidThings(kuSolids());
}

export { lmKaunasIela };
