import { balcony, balconyStyle, tenant } from './balconies.js';
import { KIT, NOPEN, Pen, h12 } from './kit.js';
import { nearParts } from './near-parts.js';
import { hb, pick, rnd, sh } from '../core/util.js';

/* ---------- the balconies and loggias of the standard blocks ----------
   The columns of balconies of the brick blocks (k5, t9), the loggias along a whole side of the five-storey panel block
   (p5) and between side walls in the nine-storey one (n9), at the doors their facade has (series-axes.mjs). Each as
   its tenant left it (balconies.js); the blocks of Ķīmija and Miera keep the colours photographed there (own).
   w: the wing (series.js serWing): o its rectangle, S its series, bs the side of the balconies (±1), sd the seed of its
   facade (0…31), open a hollow block. */
const FH = 2.8, CONC = hb('#c4c1b8');
const SIZE = { k5: [1.2, 0.9, 0.12], t9: [1.15, 1.05, 0.12], p5: [0, 1.2, 0.14], n9: [1.45, 1.2, 0.14] };   // half width, depth, the slab

function styleOf({ id, type, tint, own, mode }) {
  const st = balconyStyle(id, type === 'k5' ? 'sixties' : 'panel', tint), [, dep, th] = SIZE[type], r = rnd(id, 330);
  if (type === 't9' && r < 0.5) { st.rail = KIT.flat; st.paint = hb('#8a4334'); }                                      // the brown sheets of the brick towers
  if (type === 'p5') { st.rail = r < 0.4 ? KIT.brick : r < 0.7 ? KIT.conc : KIT.flat; st.paint = r < 0.4 ? hb('#a9563f') : pick(P5, id, 331); st.clad = 0; }
  if (own) { st.rail = mode === 2 ? KIT.pebble : r < 0.5 ? KIT.flat : KIT.sheet; st.clad = 0; }
  return { ...st, dep, th, slab: CONC };
}
const P5 = ['#c9c5bb', '#bdb8ad', '#b9a793', '#c4c0b6'].map(hb);

function serBalconies(set, w) {
  const { o, type, S, nSec, secW, yb, fl, bs, id, tint, own, open, sd } = w, { a, b } = o, nx = -o.uz * bs, nz = o.ux * bs, x = o.cx + nx * b, z = o.cz + nz * b;
  const [hw0, dep, th] = SIZE[type], H = yb + fl * FH, st = styleOf(w), first = type === 'p5' ? 1 : 2;
  const at = u => bs * (u - a), front = (col, f) => own ? hb(own[Math.floor(rnd(id * 7 + col * 3, f + 11) * own.length)]) : null;
  // the columns: the middle of each along the wall, its number, and which window of its section is behind it
  const cols = [];
  for (let k = 0; k < nSec; k++) for (let j = 0; j < 2; j++) {
    const fr = type === 'p5' ? [0.375, 0.875][j] : (S.bal || S.lg)[j];
    cols.push({ k, col: k * 2 + j, s: at((k + (type === 'p5' ? 0.25 + 0.5 * j : fr)) * secW), win: S.B.findIndex(q => q[0] === fr) + 1 });
  }
  const hw = type === 'p5' ? secW / 4 - 0.06 : hw0, sides = type === 'k5' || type === 't9', wall = sh(tint, 0.92);
  const draw = (K, N) => {
    K.on(x, z, nx, nz); N.on(x, z, nx, nz);
    for (const { k, col, s, win } of cols) for (let f = first; f <= fl; f++) {
      const u = q => rnd(id * 29 + col * 131 + f, 340 + q);
      // the lamp of the room behind, as the facade lights it (seriesMaterial, series.js)
      const lamp = Math.round(255 * h12(k + win * 1.37 + 5, f - 1 + Math.floor(sd / 31 * 13.1)));
      balcony(K, N, { s, hw, y: yb + (f - 1) * FH, h: FH, st, t: tenant(st, u, front(col, f)), u, lamp, open, sides, last: sides && f === fl });
    }
    if (sides || K.off) return;
    // the walls between the loggias, up through all the storeys, and the slab over the top ones
    K.use(KIT.conc, wall);
    if (type === 'p5') { for (let k = 0; k <= nSec * 2; k++) { const s = at(k * secW / 2); K.box(s - 0.06, s + 0.06, 0, dep, yb - th, H - th, 'FLRD', [2, 1], k * 0.37, 0.1); } }
    else for (const { s } of cols) for (const e of [-1, 1]) K.box(s + e * (hw + 0.07) - 0.08, s + e * (hw + 0.07) + 0.08, 0, dep, yb + FH - th, H, 'FLRD', [2, 1], s, 0.1);
    K.use(KIT.conc, st.slab);
    if (type === 'p5') K.box(-a - 0.06, a + 0.06, 0, dep, H - th, H, 'FLRTD', [2, 1]); else for (const { s } of cols) K.box(s - hw - 0.15, s + hw + 0.15, 0, dep, H - th, H, 'FLRTD', [2, 1], s);
  };
  draw(new Pen(set.kit), NOPEN);
  const ex = Math.abs(o.ux) * a + Math.abs(o.uz) * (b + dep), ez = Math.abs(o.uz) * a + Math.abs(o.ux) * (b + dep);
  nearParts([o.cx - ex, o.cz - ez, o.cx + ex, o.cz + ez], N => draw(NOPEN, N));
}

export { serBalconies };
