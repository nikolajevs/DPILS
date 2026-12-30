/* ---------- the files a phone takes instead of the big ones ----------
   A touch screen draws the pictures of the models at 512 points of a side at most (shrink.js) and the grain of the ground
   and the walls at half of each side (grain.js). Both are made so beforehand, by tools/small-files.mjs: the phone
   downloads less and never unpacks the big pictures. A computer takes the files as they were.
     models/<name>.glb            → models/small/<name>.glb     the geometry byte for byte, every picture over SMALL_SIDE cut
     textures/grain.webp, _n.webp → textures/small/grain.avif   the four channels of uGrain, ready: no picture of colour
     models/fp_*, item_*.glb      → textures/small/pics/<key>.webp   the pictures of the inventory (src/game/inv-icons.js), shot
                                    beforehand by tools/pics.mjs: shooting them took a phone seventeen shader programs more
   npm test (tools/small-test.mjs) fails when a file has no small one, or has one of an older version of itself: run
   node tools/small-files.mjs after a change of a model or of the grain, node tools/pics.mjs after one of a gun or an item.
   The page and the tools both read this module. */
const SMALL_SIDE = 512;   // the longer side of a picture of a model, points; after a change: node tools/small-files.mjs all
const GRAIN_FILES = ['textures/grain.webp', 'textures/grain_n.webp'], SMALL_GRAIN = 'textures/small/grain.avif';
// the address of the small version of a model; the flowers of models/ez-tree have none, their pictures are small as they are
const smallModel = file => file.replace(/^models\/([^/]+\.glb)$/, 'models/small/$1');
// a picture of the inventory → the model on it; its address. g0…g8: the guns in the order of WEAPONS (src/game/mp.js), g20…g23: the knives (KNIVES of server/combat.mjs)
const PICS = Object.fromEntries([...['ak47', 'shotgun', 'sniper', 'pistol', 'mg', 'm4', 'scar', 'ar15', 'rg6'].map((n, i) => ['g' + i, `models/fp_${n}.glb`]),
  ...[0, 1, 2, 3].map(i => ['g2' + i, `models/item_knife${i}.glb`]),
  ...['nade', 'smoke', 'napalm', 'med', 'sight', 'mro', 'optic', 'ammo'].map(k => [k, `models/item_${k}.glb`])]);
const picFile = key => `textures/small/pics/${key}.webp`;

export { GRAIN_FILES, SMALL_GRAIN, SMALL_SIDE, PICS, picFile, smallModel };
