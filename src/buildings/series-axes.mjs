/* ---------- the standard series of the Soviet blocks: their sections and the axes of their façades ----------
   Shared by the page (src/buildings/series.js draws the façades from them) and the plans of the hollow blocks
   (src/buildings/houses.mjs: the doors, the windows and the stair cages of a block stand where its façade draws them).
   W: the section (m), yb: the plinth, cells: the atlas cells of the façades (A the side of the entrances, B balconies,
   C plain, E the ends), the axes [fraction of the section, kind]: K a kitchen window, R a room window, S the stairs
   (the entrance on the ground, the landing windows between the storeys), B a balcony door with its window, L a loggia. */
const SER = {
  k5: { W: 16.1, yb: 1.0, wall: 'brick', cells: { A: 0, B: 3, C: 6, E: 9 }, end: [[0.2, 'K']],
    A: [[0.08, 'K'], [0.25, 'R'], [0.5, 'S'], [0.75, 'R'], [0.92, 'K']], B: [[0.083, 'R'], [0.25, 'B'], [0.417, 'K'], [0.583, 'K'], [0.75, 'B'], [0.917, 'R']],
    C: [[0.083, 'L'], [0.25, 'K'], [0.417, 'R'], [0.583, 'R'], [0.75, 'K'], [0.917, 'L']], bal: [0.25, 0.75],
    pal: ['#d8cfbf', '#cfc4b0', '#c9bba3', '#d6cbb5', '#c4b49b', '#cdb999', '#bfa47f', '#dcd6ca'] },
  p5: { W: 12.9, yb: 0.9, wall: 'panel', cells: { A: 10, B: 13, E: 16 }, end: [[0.25, 'K']],
    A: [[0.12, 'K'], [0.33, 'R'], [0.5, 'S'], [0.67, 'R'], [0.88, 'K']], B: [[0.125, 'R'], [0.375, 'B'], [0.625, 'R'], [0.875, 'B']],
    pal: ['#bdbab2', '#c4c1b8', '#b2b0a9', '#c9c4b8'] },
  t9: { W: 19, yb: 1.0, wall: 'brick', cells: { A: 17, B: 20, E: 23 }, end: [[0.22, 'K'], [0.78, 'K']],
    A: [[0.07, 'K'], [0.21, 'R'], [0.36, 'K'], [0.5, 'S'], [0.64, 'K'], [0.79, 'R'], [0.93, 'K']], B: [[0.1, 'B'], [0.3, 'R'], [0.5, 'K'], [0.7, 'R'], [0.9, 'B']], bal: [0.1, 0.9],
    pal: ['#d6cfc2', '#cbc2b2', '#d2c6b0', '#c8bfb0'] },
  n9: { W: 25.9, yb: 1.0, wall: 'panel', pj: 8, cells: { A: 24, B: 27, E: 30 }, end: [[0.22, 'K'], [0.78, 'K']],
    A: [[0.07, 'K'], [0.19, 'R'], [0.32, 'R'], [0.5, 'S'], [0.68, 'R'], [0.81, 'R'], [0.93, 'K']],
    B: [[0.0625, 'R'], [0.1875, 'B'], [0.3125, 'R'], [0.4375, 'K'], [0.5625, 'K'], [0.6875, 'R'], [0.8125, 'B'], [0.9375, 'R']], lg: [0.1875, 0.8125],
    pal: ['#c9c7c1', '#d1cdc4', '#bfc0bc', '#cfcac0', '#c3c6c6'] }
};

// the series of a block of fl storeys, L × D m; tall blocks whose length is a whole number of 25.9 m sections are the
// panel series, the rest are brick
function serType(fl, L, Dp) {
  const n26 = L / SER.n9.W, tall = fl >= 8 && Dp >= 11 && Dp <= 17.5 && L >= 18 && L <= 140;
  return fl === 5 && Dp >= 10.3 && Dp < 12.7 && L >= 30 ? 'k5' : fl === 5 && Dp >= 12.7 && Dp <= 17.5 && L >= 30 ? 'p5' : tall && n26 > 0.9 && Math.abs(n26 - Math.round(n26)) < 0.15 ? 'n9' : tall ? 't9' : null;
}

// A short wing can have a single entrance. The openings, stairs and facade
// must use the same section count, even for a five-storey block.
function serSections(length, type, floors, wing) {
  return Math.max(wing || floors >= 8 ? 1 : 2, Math.round(length / SER[type].W));
}

export { SER, serSections, serType };
