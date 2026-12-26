import * as THREE from 'three';
import { ask } from '../core/helpers.js';
import { rest } from '../core/pause.js';
import { SER_COLS, SER_DRAWS, SER_ROWS, WX, paintSeries } from '../buildings/series-atlas.mjs';
import { lrGive } from '../landmarks/tiles.js';
import { canvasArray } from './array-texture.js';
import { atlasWork } from './atlas-work.mjs';
import { LITE, TOUCH } from './device.js';
import { ATLAS_ROWS, facadePhotos, paintFacades } from './facade-atlas.mjs';
import { ANISO } from './renderer.js';
import { paintRoofs } from './roof-atlas.mjs';
import { toTex } from './textures.js';

/* ---------- the atlases of the facades, the standard blocks and the roofs ----------
   Painted anew at every visit (facade-atlas.mjs, series-atlas.mjs, roof-atlas.mjs). A computer paints them at the start of
   the build. On a phone it took seconds of the page, so there a helper beside the page paints them (src/core/helpers.js):
   the materials get their textures empty, and the pixels come while the city is built. Nothing draws the city before its
   pictures are packed (packCity, src/main.js), so atlasesHere() waits for them only there, and that step sends them to the
   video card one after another: till then they lie in the page, and the card has no copy of them.
   Where there is no helper, or it cannot paint, the page does the same work.

   tools/ready.mjs compares two loads of the page variable by variable: there the page paints, whichever came first. */
const BESIDE = TOUCH && !window.__tool?.ready, SIZE = LITE ? 256 : 512;   // the side of a roof tile, pixels (roof-atlas.mjs)
const numbers = m => { m = { do: 'atlas', base: document.baseURI, ...m }; return ask(m).then(r => r.out, () => atlasWork(m)); };
let first = null, later = [], here = [];   // the facades asked for ahead; the atlases still to ask for; those on their way to their places
const coming = p => { p.catch(() => {}); here.push(p); };   // whoever waits for it hears of the error
const loadImg = url => new Promise(res => new THREE.ImageLoader().load(url, res, undefined, () => res(null)));

// an array of textures without its layers yet; they go from the page once the video card has them
function arrayOf(w, h, n) {
  const t = new THREE.DataArrayTexture(null, w, h, n); Object.assign(t, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: ANISO });
  t.onUpdate = () => { t.image.data = null; }; return t;
}
const filled = (t, px) => { t.image.data = px; t.needsUpdate = true; };

/* The facades take the longest: a phone asks for them at once, while the page reads the heights and the helpers have little
   else to do. The others wait till the ground is cut, for which the page waits. */
function askFacades() { if (BESIDE) { first = numbers({ atlas: 'facades' }); first.catch(() => {}); } }
function askAtlases() { for (const go of later) coming(go()); later = []; }
// → atlas: the array of textures (colour, mask, PBR, normals); panes, wins: the glass and the openings of its cells
async function facadeAtlas(into) {
  if (!BESIDE) { const f = paintFacades(await facadePhotos(loadImg)); into.facAtlas = canvasArray(f.layers); into.facPanes = f.panes; into.facWins = f.wins; return; }
  const t = into.facAtlas = arrayOf(1024, 256 * ATLAS_ROWS, 4), wins = into.facWins = new Float32Array(ATLAS_ROWS * 4 * 2 * 4); into.facPanes = [];
  coming((first || numbers({ atlas: 'facades' })).then(f => { filled(t, f.px); wins.set(f.wins); into.facPanes = f.panes; })); first = null;
}
function seriesAtlas(into) {
  const seed = lrGive(SER_DRAWS), wins = into.serWins = new THREE.DataTexture(null, WX, SER_COLS * SER_ROWS * 2, THREE.RGBAFormat, THREE.FloatType);   // nearest, no mips: read by texelFetch
  if (!BESIDE) { const f = paintSeries(seed); into.serAtlas = canvasArray(f.layers); filled(wins, f.wins); return; }
  const t = into.serAtlas = arrayOf(1024 * SER_COLS, 128 * SER_ROWS, 4);
  later.push(() => numbers({ atlas: 'series', seed }).then(f => { filled(t, f.px); filled(wins, f.wins); }));
}
async function roofAtlas(into) {
  if (!BESIDE) { const [c, n] = await paintRoofs(SIZE, rest); [into.roofTex, into.roofNrm] = [c, n].map(cv => toTex(cv, false, false)); return; }
  const ts = [into.roofTex, into.roofNrm] = [0, 1].map(() => { const t = new THREE.Texture(); t.anisotropy = ANISO; t.onUpdate = () => { const { width, height } = t.image; t.image = { width, height }; }; return t; });
  later.push(() => numbers({ atlas: 'roofs', size: SIZE }).then(r => r.pics.forEach(({ w, h, px }, i) => { ts[i].image = new ImageData(px, w, h); ts[i].needsUpdate = true; })));
}
// before anything draws the city
async function atlasesHere() { askAtlases(); await Promise.all(here); here = []; }

export { askAtlases, askFacades, atlasesHere, facadeAtlas, roofAtlas, seriesAtlas };
