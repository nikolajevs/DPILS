import { facadePhotos, paintFacades } from './facade-atlas.mjs';
import { paintRoofs } from './roof-atlas.mjs';
import { paintSeries } from '../buildings/series-atlas.mjs';

/* The atlases as plain numbers (src/render/atlases.js), painted by a helper beside the page (src/core/helper-worker.mjs)
   or, where that fails, by the page itself. base: the address the files of the page are counted from. */
const picture = base => async file => { try { const r = await fetch(new URL(file, base).href); return r.ok ? await createImageBitmap(await r.blob()) : null; } catch (e) { return null; } };
const read = cv => cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
// canvases of one size as the layers of an array of textures, each from its bottom row up, as the video card wants them
function layers(cvs) {
  const { width: w, height: h } = cvs[0], row = 4 * w, px = new Uint8Array(row * h * cvs.length);
  cvs.forEach((cv, l) => { const d = read(cv); cv.width = cv.height = 1; for (let y = 0; y < h; y++) px.set(d.subarray(y * row, (y + 1) * row), ((l + 1) * h - 1 - y) * row); });
  return { w, h, n: cvs.length, px };
}
async function atlasWork({ atlas, base, seed, size }) {
  if (atlas === 'roofs') return { pics: (await paintRoofs(size, () => {})).map(cv => ({ w: cv.width, h: cv.height, px: read(cv) })) };
  const { layers: cvs, ...more } = atlas === 'series' ? paintSeries(seed) : paintFacades(await facadePhotos(picture(base)));
  return { ...layers(cvs), ...more };
}

export { atlasWork };
