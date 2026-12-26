import * as THREE from 'three';

/* ---------- the pictures of the page, unpacked off its thread ----------
   A picture that comes as an <img> is unpacked by the thread of the page in the middle of the frame that sends it to the
   video card: 180 ms for each of the two pictures of the grain, 125 for the railings and gates, about a second for all of
   them. A bitmap made of the file is unpacked by the browser beside the page. It is turned over as it is made (WebGL does
   not turn a bitmap), its pixels as they are in the file: not multiplied by their alpha, no change of colour.

   A bitmap keeps its pixels in the memory of the page, 8 MB for 2048 × 1024, an <img> only its file. So once the picture
   is on the video card, uploaded(texture) puts the <img> of the same file in its place: should three send the picture
   again, it unpacks that one, as before. */
const RAW = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
const FILE = new WeakMap();   // a bitmap → the <img> of its file
let turns = null;
// does this browser turn a bitmap over as it is asked to? tried once, on a red pixel over a blue one
const canTurn = () => (turns ||= (async () => {
  try {
    const b = await window.createImageBitmap(new window.ImageData(new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255]), 1, 2), RAW);
    const c = document.createElement('canvas'); c.width = 1; c.height = 2; const g = c.getContext('2d'); g.drawImage(b, 0, 0); b.close();
    const d = g.getImageData(0, 0, 1, 1).data; return d[2] > 200 && d[0] < 50;
  } catch (e) { return false; }
})());
const image = url => new Promise((ok, no) => new THREE.ImageLoader().load(url, ok, undefined, () => no(new Error(`${url} did not load`))));

/* The picture of a file for a texture, the right way up → a promise of an ImageBitmap, or of an <img> where the browser
   cannot make it so. half: at half its size */
async function picture(file, half = false) {
  if (!await canTurn()) return image(file);
  const r = await fetch(file); if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  const blob = await r.blob(), url = URL.createObjectURL(blob);
  try {
    const img = await image(url), size = half ? { resizeWidth: img.width >> 1, resizeHeight: img.height >> 1, resizeQuality: 'high' } : {};
    try { const b = await window.createImageBitmap(blob, { ...RAW, ...size }); if (!half) FILE.set(b, img); return b; } catch (e) { return img; }
  } finally { URL.revokeObjectURL(url); }
}
// the pixels of the picture of t go as soon as they are on the video card
function uploaded(t) {
  const b = t.image, img = FILE.get(b); if (!img) return;
  t.onUpdate = () => { t.onUpdate = null; if (t.image === b) t.image = img; b.close(); };
}

export { picture, uploaded };
