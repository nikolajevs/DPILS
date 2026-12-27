/* The finish of the front fence of a private house (fences.js of tools/fences.mjs), picked by the house id: what fills
   the bays and how high, the paint, what stands between the bays and what they stand on. Each kind is picked as often
   as the street photos of the private sector show it (Mapillary, 2019–2025): profiled sheet on a third of the houses,
   then close boards, iron bars (most of them between piers of brick or blocks), the old pickets and spaced boards, cast
   concrete sections, chain-link in a frame and welded wire panels. A solid fence stays under 1.9 m, the height the body
   climbs over (src/game/player.js VAULT). The page draws the fences from it (src/landmarks/fences.js); the game server
   takes the kind of a fence from here as well.
   { kind, h, colour, post, pier, every, plinth, leaf }:
   kind    pickets, slats (spaced horizontal boards), bars (iron bars), sheet (profiled sheet), boards (close upright
           boards), euro (cast concrete sections), chain (chain-link in a steel frame), weld (welded wire panels)
   h       the height of the infill over the ground, metres
   colour  the paint of the infill
   post    the posts between the bays: wood, steel or conc (the grooved concrete posts of the sections)
   pier    [material, colour] of the piers: brick, block or plain (a plastered pier of one colour); null: none
   every   a pier at every post; otherwise at the ends of a run only
   plinth  [height, material, colour] of the wall under the infill (material as a pier's, or conc), or null
   leaf    [kind, colour] of the leaves of its gate: the infill of the fence, a steel one in a fence of concrete */

// a stable number in [0, 1) for a house and a key (rnd of src/core/util.js)
function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }
const rnd = (i, k) => hash(i * 7919 + k * 104729 + 13);
const pick = (arr, i, k) => arr[Math.floor(rnd(i, k) * arr.length) % arr.length];

// the kinds, by how many houses of a hundred have them
const KINDS = [['sheet', 34], ['boards', 15], ['bars', 11], ['pickets', 10], ['slats', 6], ['euro', 8], ['chain', 9], ['weld', 7]];
const TOTAL = KINDS.reduce((a, [, n]) => a + n, 0);
// the paints the photos show (brown 8017 most of the profiled sheet, then green 6005, graphite, wine red, blue,
// bare zinc and ivory)
const PAINT = {
  sheet: ['#5b3b2a', '#5b3b2a', '#5b3b2a', '#2f5a3d', '#2f5a3d', '#3b3f43', '#6b2b2b', '#2f4d70', '#9fa4a3', '#c7b68a'],
  boards: ['#7a5a40', '#8c6844', '#6b5442', '#958a78', '#4d6a48', '#7a4130', '#a58a62'],
  pickets: ['#b28b60', '#996544', '#8e9883', '#874533', '#d2c4a4', '#856149', '#809393'],
  slats: ['#b28b60', '#996544', '#8e9883', '#874533', '#d2c4a4', '#856149', '#809393'],
  bars: ['#4d595b', '#40594c', '#574942', '#41484f', '#2b2b2b'],
  euro: ['#ffffff', '#ffffff', '#ffffff', '#f0e6d0', '#e4d8c2', '#dfe2da'],
  chain: ['#a8adad', '#a8adad', '#4b7a52'],
  weld: ['#2f5a3d', '#2f5a3d', '#3b3f43', '#4a3a2e']
};
const STONE = ['#a9a599', '#b6a384', '#a8a39c'];   // plain piers, plastered and painted
const BRICK = ['#a0503a', '#a0503a', '#8f4632', '#d8d2c4', '#cfa76a'];   // red, red, dark red, sand-lime, yellow
const BLOCK = ['#cbbfa9', '#b3a28c', '#b0644c', '#d6d2c8'];   // split-face blocks
// the height of the infill: the least and the spread
const HEIGHT = { sheet: [1.72, 0.14], boards: [1.62, 0.2], bars: [1.42, 0.2], pickets: [1.25, 0.2], slats: [1.45, 0.18], euro: [1.55, 0.3], chain: [1.45, 0.12], weld: [1.53, 0.2] };

/* The fences of Valkas iela the pictures show (Mapillary 2020–2024), by the house: [kind, h, colour, pier, plinth]; a pier stands
   at every post */
const TAN = ['brick', '#cfa76a'], RED = ['brick', '#a0503a'], FIELD = [0.4, 'plain', '#8f8a82'];
const SEEN = new Map(Object.entries({
  14328: ['sheet', 1.86, '#2f4a38', RED], 14775: ['boards', 1.6, '#8a7f70'], 13582: ['chain', 1.5, '#a8adad'], 3771: ['pickets', 1.5, '#5a4030', TAN, [0.3, ...TAN]], 3772: ['slats', 1.6, '#9a958c'],
  6857: ['sheet', 1.86, '#4a3428'], 3778: ['pickets', 1.35, '#3f3a36', null, [0.25, 'conc', null]], 3776: ['boards', 1.6, '#857a6c'], 3777: ['boards', 1.55, '#9a958c'], 3775: ['sheet', 1.86, '#43302a'],
  13345: ['pickets', 1.5, '#2f4a38', RED, FIELD], 1760: ['boards', 1.6, '#5a4030', TAN, FIELD], 1769: ['boards', 1.6, '#5e4433'], 1753: ['sheet', 1.8, '#4a3428'], 1746: ['sheet', 1.8, '#2f5a3d'],
  15389: ['pickets', 1.5, '#5a4030', ['block', '#b3a28c']], 1684: ['sheet', 1.8, '#1f5a48'], 1704: ['sheet', 1.7, '#1f5a48', ['block', '#e6e4dc'], [0.45, 'block', '#e6e4dc']], 5561: ['boards', 1.7, '#4a3428'],
  1669: ['sheet', 1.8, '#2f5a3d'], 1619: ['sheet', 1.8, '#8e3030', RED], 1019: ['bars', 1.6, '#2b2b2b'], 1631: ['sheet', 1.8, '#2f6a45'], 1606: ['sheet', 1.8, '#2f6a45'],
}).map(([id, [kind, h, colour, pier = null, plinth = null]]) => [+id, { kind, h, colour, post: /^(sheet|bars|chain)$/.test(kind) ? 'steel' : 'wood', pier, every: !!pier, plinth, leaf: [kind === 'chain' ? 'sheet' : kind, kind === 'chain' ? '#5b3b2a' : colour] }]));

function finish(id) {
  if (SEEN.has(id)) return SEEN.get(id);
  let w = rnd(id, 1) * TOTAL, kind = KINDS[0][0];
  for (const [k, n] of KINDS) { if (w < n) { kind = k; break; } w -= n; }
  const [h0, dh] = HEIGHT[kind], colour = pick(PAINT[kind], id, 2), r = rnd(id, 7);
  let h = h0 + dh * rnd(id, 4);
  if (kind === 'weld') h = rnd(id, 4) < 0.6 ? 1.53 : 1.73;   // the panels come in these two heights
  const brick = () => ['brick', pick(BRICK, id, 3)], block = () => ['block', pick(BLOCK, id, 3)], plain = ['plain', pick(STONE, id, 3)];
  let post = 'wood', pier = plain, every = false, plinth = null;
  if (kind === 'sheet') {
    post = 'steel'; pier = null;
    if (r < 0.4) { pier = rnd(id, 8) < 0.6 ? brick() : block(); every = true; if (rnd(id, 9) < 0.5) plinth = [0.25 + 0.1 * rnd(id, 10), ...pier]; }
  } else if (kind === 'boards') {
    if (r < 0.2) { pier = brick(); every = true; }
  } else if (kind === 'bars') {
    post = 'steel'; plinth = [0.17, 'conc', null];
    if (r < 0.65) {
      pier = rnd(id, 8) < 0.55 ? brick() : rnd(id, 8) < 0.8 ? block() : plain; every = true;
      if (pier[0] !== 'plain' && rnd(id, 9) < 0.6) { plinth = [0.35 + 0.2 * rnd(id, 10), ...pier]; h += 0.15; }
    }
  } else if (kind === 'euro') { post = 'conc'; pier = null; }
  else if (kind === 'chain' || kind === 'weld') { post = 'steel'; pier = null; }
  const leaf = kind === 'euro' ? ['sheet', pick(PAINT.sheet, id, 5)] : [kind, colour];
  return { kind, h: Math.min(h, 1.86), colour, post, pier, every, plinth, leaf };
}

export { finish };
