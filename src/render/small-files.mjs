/* ---------- the files a phone takes instead of the big ones ----------
   A touch screen draws the pictures of the models at 512 points of a side at most (shrink.js) and the grain of the ground
   and the walls at half of each side (grain.js). Both are made so beforehand, by tools/small-files.mjs: the phone
   downloads less and never unpacks the big pictures. A computer takes the files as they were.
     models/<name>.glb            → models/small/<name>.glb     the geometry byte for byte, every picture over SMALL_SIDE cut
     textures/grain.webp, _n.webp → textures/small/grain.avif   the four channels of uGrain, ready: no picture of colour
   npm test (tools/small-test.mjs) fails when a file has no small one, or has one of an older version of itself: run
   node tools/small-files.mjs after a change of a model or of the grain. The page and the tools both read this module. */
const SMALL_SIDE = 512;   // the longer side of a picture of a model, points; after a change: node tools/small-files.mjs all
const GRAIN_FILES = ['textures/grain.webp', 'textures/grain_n.webp'], SMALL_GRAIN = 'textures/small/grain.avif';
// the address of the small version of a model; the flowers of models/ez-tree have none, their pictures are small as they are
const smallModel = file => file.replace(/^models\/([^/]+\.glb)$/, 'models/small/$1');

export { GRAIN_FILES, SMALL_GRAIN, SMALL_SIDE, smallModel };
