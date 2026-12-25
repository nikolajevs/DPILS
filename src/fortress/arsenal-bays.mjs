/* ---------- the two arsenals and the smithy, bay by bay ----------
   Where the windows and the doors of the three houses are and how high, off the street photographs: arsenal-walls.js draws
   the walls by it, hall-plans.mjs opens the halls behind them, on the page and on the server alike. */

/* The forms, from the floor and from the middle of a bay. H: the eaves; BASE, BAND: the first course and the eleven over
   it; STRING, YS: the string course; YC, R: the middle and the radius of a lunette, RINGS: the bands of its archivolt,
   KEY: the keystone [half its width below, above, its wings: how far off, half their width below, above]; HALF, DEEP: half
   the width of a bay, how far it stands back, HOLE: its windows behind the wall; SILL, TALL, TRI: the three windows
   [the middle, the width]; INNER, OUTER: the pilasters beside them, TAPER: what they lose going up; CAP: the capital in
   two steps, where it ends; FRIEZE: the fillet, the triglyphs from and to, their step, or LINTEL: the moulding;
   MUL: the mullions of a lunette [how far off, half the width, their face], BARS: its glazing bars [across the middle light, the side
   lights, the height]; SMALL: a small window over the string course [width, from, to]; FAN: a round-headed one [half
   the width, the sill, the springing]; PLINTH: the top of the socle, where it is level */
const FORM = {
  eng: { H: 9.6, BASE: 0.57, BAND: 0.43, STRING: 5.3, YS: 5.64, YC: 5.64, R: 1.7, RINGS: [0.3, 0.26, 0.075], KEY: [0.2, 0.25, 0.38, 0.17, 0.19], HALF: 2.12, DEEP: 0.14, HOLE: 0.42, SILL: 0.62, TALL: 1.95, TRI: [[-1.45, 0.58], [0, 0.96], [1.45, 0.58]],
    INNER: [0.54, 1.12], OUTER: [1.78, 2.12], TAPER: 0, CAP: [4.14, 4.3, 4.44], FRIEZE: [4.46, 4.62, 5.2, 0.81], MUL: [0.68, 0.14, -0.1], BARS: [[0.27], [0.98, 1.2], [0.32, 0.7, 1.08]], CORNICE: 1, SMALL: [0.86, 6.05, 7.25], FAN: [0.47, 0.98, 2.72] },
  art: { H: 9.4, BASE: 0.75, BAND: 0.448, STRING: 5.68, YS: 6.02, YC: 5.72, R: 1.95, RINGS: [0.3, 0.38, 0.09], KEY: [0.28, 0.4, 0.52, 0.17, 0.2], HALF: 2.3, DEEP: 0.2, HOLE: 0.5, SILL: 0.85, TALL: 2.23, TRI: [[-1.76, 0.5], [0, 0.86], [1.76, 0.5]],
    INNER: [0.58, 1.4], OUTER: [2.08, 2.3], TAPER: 0.06, CAP: [4.52, 4.68, 4.86], FRIEZE: [4.96, 5.1, 5.6, 0.97], MUL: [0.92, 0.1, -0.22], BARS: [[0.41], [1.27, 1.56], [0.62, 0.95, 1.28, 1.6]], CORNICE: 0.55, SMALL: [0.94, 6.1, 7.6], FAN: [0.44, 0.75, 3.08], PLINTH: 0 },
  smi: { H: 9, BASE: 0.6, BAND: 0.42, STRING: 5.22, YS: 5.52, YC: 5.25, R: 2, RINGS: [0.22, 0.34, 0.1], KEY: [0.26, 0.36, 0.5, 0.15, 0.18], HALF: 2.32, DEEP: 0.16, HOLE: 0.4, SILL: 0.6, TALL: 2, TRI: [[-1.8, 0.74], [0, 1.04], [1.8, 0.74]],
    INNER: [0.54, 1.41], LINTEL: 2.6, CORNICE: 0.62, SMALL: [1, 5.95, 7.6], PLINTH: 0 }
};

/* The sides by the first corner of their line in houses.mjs (FORT_BLD, outline): the look and the bays [s, what the
   ground floor holds, what is over it]. Below: w three windows, b with bars, k three windows boarded up, j with new
   boards, n three blind panels, s a square opening, S one with a barred window beside it, g G gates, P the gate with the
   poster, o the gate of planks, O one as wide as the bay, d a door in a pier, i one in the middle of a bay, c a door under
   a canopy, f a window under a fan of voussoirs, e E the entrances from the street, h the one from the court in a smooth
   pier, m the doors of the museum under the gallery, z a smooth stretch with a slit and a round window, . nothing. Above:
   l a lunette of glass, p one walled up round a small window, b one boarded up, W a window of three lights, C one light
   between white pilasters, N a small window at the back of a niche, D doors to a landing, U those that stand open, T one to
   a terrace with its shutters open, n a blind one, q a small window alone, Q one boarded up, . nothing. bars: all windows below have them;
   plain: a smooth return without a string course */
const run = (from, step, below, above) => [...below].map((g, i) => [from + step * i, g, above[i]]);
const MID = 64.55, FIRST = 11.39, STEP = 7.594;
const SIDES = {
  eng: {
    '18.9,-43': { look: 'yard', sill: 0.95, bays: [[3.3, 'd', '.'], [8.55, 'P', 'p'], [16.15, 's', 'p'], [21.8, 'd', 'q']], doors: ['#33302c', '#d8d4ca'], pipes: [] },
    '18.5,-18.7': { look: 'clean', sill: 0.9, bays: [4.29, 11.88, 19.47, 27.07, 34.66, 41.15, 46.05, 50.95, 57.44, 65.03, 72.63, 80.22, 87.81, 95.41, 103].map((s, i) => [s, 'wowwwfmfwwwwwww'[i].replace('f', '.'), 'WWWWWqUqWWWWWDW'[i]]), pipes: [0.3, 23.3, 38.35, 53.75, 68.8, 84, 99.2], attic: [38.3, 53.8, '#e6e2d9'] },
    '129.2,-18.1': { look: 'street', bars: 1, bays: run(5.25, 7.6, 'ww', 'WW'), pipes: [0.3, 17.8] },
    '129.1,0': { look: 'street', bars: 1, corner: 2.4, bays: [...run(MID - FIRST - 6 * STEP + 0.4, STEP, 'wwwwwww', 'WWWWWWW').map((b, i) => [i ? b[0] - 0.4 : b[0], b[1], b[2]]), [MID - 4.92, 'f', 'q'], [MID, 'e', 'W'], [MID + 4.92, 'f', 'q'], ...run(MID + FIRST, STEP, 'wwwwwww', 'WWWWWWW').map((b, i) => [i < 6 ? b[0] : b[0] - 0.4, b[1], b[2]])],
      pipes: [0.45, 22.8, 41.8, 56.85, 72.25, 87.3, 106.3, 128.65], attic: [56.9, 72.2, '#e4bf7c'] },
    '0,0': { look: 'lane', turn: ['street', 2.3], bays: [...run(8.9, 7.6, 'nnnnnn', 'pnpnpn')], pipes: [30.2, 53.4] },
    '0.3,-53.8': { look: 'lane', bays: run(4.75, 7.6, 'Sbbbbbbbbbcb', 'ppplllllllll'), pipes: [0.35, 23.75, 46.5, 69.35, 92.8] },
    '81.1,-100.1': { look: 'pale', bays: [[4.95, 'n', 'n'], [12.5, 'n', 'n']], pipes: [0.35, 17.45], vent: [8.6, 1.7] },
    '90.1,-84.7': { look: 'yard', sill: 1.3, bays: run(3.25, 7.6, '.bbbbGbgssg', 'lllllllllpp'), pipes: [22.25, 37.45, 60.25, 82.2] }
  },
  art: {   // the middle of the street front stands 0.2 m forward, its ends are smooth
    '119,0': { look: 'gold', bars: 1, bays: run(5.55, 7.95, 'wwwwww', 'WWWWWW'), pipes: [0.4, 33.3, 48.75] },
    '69.95,0': { look: 'gold', plain: 1, bays: [] }, '49.05,0.2': { look: 'gold', plain: 1, bays: [] },
    '69.95,0.2': { look: 'gold', bars: 1, bays: [[2.1, 'z', '.'], [6.55, 'f', 'q'], [10.45, 'E', 'C'], [14.35, 'f', 'q'], [18.8, 'z', '.']] },
    '49.05,0': { look: 'gold', bars: 1, bays: run(3.75, 7.95, 'wwwwww', 'WWWWWW'), pipes: [0.3, 15.75, 48.65] },
    '0,0': { look: 'gold', bars: 1, bays: run(5.5, 7.9, 'nnwww', 'nnWWW'), pipes: [0.4, 17.2, 25.1, 42] },
    '0,-42.4': { look: 'gold', bays: [[9.4, '.', 'T']], pipes: [0.4, 18.4] },
    '18.8,-42.4': { look: 'gold', bays: [...run(5.3, 7.9, 'ww', 'WW'), [18.1, 'd', 'q']], pipes: [1.6, 20.75], doors: ['#4a3b30'] },
    '18.8,-21.3': { look: 'gold', bays: [...run(2.57, 7.87, 'wwwww', 'WWWWW'), [40.7, 'h', 'N'], ...run(47.35, 7.87, 'wwwww', 'WWWWW')], pipes: [6.5, 22.2, 30.1, 51.3, 59.2, 74.9], banners: [34.05, 47.35] },
    '100.3,-21.3': { look: 'gold', bays: [[3, 'd', 'q'], ...run(7.9, 7.9, 'ww', 'WW')], pipes: [0.35, 19.5], doors: ['#4a3b30'] },
    '100.3,-42.5': { look: 'gold', bays: [[9.3, '.', 'T']], pipes: [0.4, 18.2] },
    '118.9,-42.5': { look: 'gold', bars: 1, bays: run(5.4, 7.9, 'wwwnn', 'WWWnn'), pipes: [0.5, 17.4, 25.3, 42.1] }
  },
  smi: {
    '2.7,0': { look: 'smoke', bays: run(8.15, 7.3, 'Okkkkkk', 'bbbbbbb'), pipes: [40.95] },
    '62.8,0': { look: 'smoke', bays: [] },
    '62.8,-13.1': { look: 'chalk', bays: [...run(8.15, 7.3, 'kkjikkw', 'bbbbbbb'), [56.4, '.', 'Q']], pipes: [] },
    '2.7,-13.1': { look: 'chalk', bays: [] }
  }
};

const box = (s, w, y0, y1) => ({ s, hw: w / 2, y0, y1, ys: y1, sh: 'rect' }), two = r => (r ? [[-r[1], -r[0]], r] : []);
const GAP = { g: 1.05, G: 1.5, P: 1.3, o: 1.275, e: 1.3, m: 1.2, O: 2.25, i: 0.55 }, WIDE = { E: 1.9, z: 2.1, h: 4.28 }, TERRACE = 4.92;   // half the width of a gate, of a bay unlike the others; the sill of a door to a terrace

export { FORM, GAP, SIDES, TERRACE, WIDE, box, two };
