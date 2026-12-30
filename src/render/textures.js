import * as THREE from 'three';
import { ANISO } from './renderer.js';
import { picture, uploaded } from './picture.js';
import { READ, fbm, mkCanvas, valueNoise } from './paint.mjs';

/* ---------- procedural textures ----------
   The atlases of the facades and the roofs: src/render/atlases.js. */
function toTex(cv, srgb, repeat) {
  const t = new THREE.CanvasTexture(cv); t.anisotropy = ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* The photograph `file` into the texture `tex`, in place of its stand-in (a pixel, a noise), once it has come: the texture
   object stays, so the materials keep it. Its copy on the video card is let go first: three keeps the storage it
   allocated for the stand-in and uploads a new picture of the same source into it (texSubImage2D), so a stand-in drawn
   before the file came — a slow network, a material compiled anew — took a picture larger than itself: the warning
   «GL_INVALID_VALUE: glTexSubImage2D: Offset overflows texture dimensions» and the stand-in for good. A texture not
   uploaded yet has nothing to let go. A request that fails (a dropped connection, the server restarting) is asked
   again after 2, 6 and 18 s: it used to leave the stand-in for the whole session — once the lawn of every park lay in
   the white pixel of its photograph, a pale mint field (docs/city-places.md). After the last try it warns and the
   stand-in stays (the ground photographs stand in with their average colour, groundTex). */
function loadInto(file, tex, tries = 3, wait = 2000) {
  picture(file).then(im => { tex.dispose(); tex.image = im; tex.needsUpdate = true; uploaded(tex); }, () => {
    if (tries > 0) setTimeout(() => loadInto(file, tex, tries - 1, wait * 3), wait);
    else console.warn(`${file} did not load: its stand-in stays`);
  });
  return tex;
}
/* The photographs of the ground (CC0, textures/): the lawns, the earth of the parks' yards. One texture for all that ask for
   it. A pixel of its average colour (its mean in linear light, as the sampler reads it) stands in until the file has come, so
   the ground is never black and has its colour at once; the texture object itself is kept, only its image swaps. The
   stand-in was white: the lawn multiplies its colour by the photograph (× 1.7), and where the file did not come (a failed
   request) every park lay pale mint in the sun, a shadow on it the only green */
const grounds = new Map();
function groundTex(url, mean) {
  if (grounds.has(url)) return grounds.get(url);
  const c = document.createElement('canvas'); c.width = c.height = 1;
  const g = c.getContext('2d'); g.fillStyle = mean; g.fillRect(0, 0, 1, 1);
  const t = new THREE.Texture(c);   // a plain Texture: both the canvas and the loaded image upload as TexImageSource (a DataTexture would not take the image)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  grounds.set(url, t); return loadInto(url, t);   // the pixel's storage let go first, if it was drawn already
}
/* What a ground looks like near the eye, by its kind: 0 grass, 1 asphalt, 2 paving, 3 gravel, 4 earth. The grass and the
   gravel are photographs (ambientCG CC0, textures/detail_*.webp, grey ≈ 128 means "no change"): the procedural noise below
   stands in until the photograph has come; the texture object is kept, only its image swaps. One texture per kind is shared
   by all materials. The hard ones have no picture of their own, only a mark (userData.hard): their grain comes from the
   array of src/render/grain.js. */
const DETAIL_FILES = { 0: 'grass', 3: 'gravel' }, HARD = { 1: 'asph', 2: 'pave', 4: 'earth' }, detailCache = [];
function detailTex(kind) {
  if (detailCache[kind]) return detailCache[kind];
  if (HARD[kind]) return detailCache[kind] = { userData: { hard: HARD[kind] } };
  return detailCache[kind] = loadInto(`textures/detail_${DETAIL_FILES[kind]}.webp`, detailNoise(kind));
}
function detailNoise(kind) {
  const S = 256, cv = mkCanvas(S, S), g = cv.getContext('2d'), id = g.createImageData(S, S), d = id.data;
  const n1 = fbm(S, [4, 8, 16, 32], kind * 17 + 3), n2 = valueNoise(S, 64, kind * 5 + 1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, r = Math.random(); let v;
    if (kind === 0) v = 128 + (n1[i] - 0.5) * 70 + (r - 0.5) * 34 + (n2[i] - 0.5) * 20;   // grass / soil
    else v = 128 + (r - 0.5) * 90 + (n1[i] - 0.5) * 30;                                    // gravel ballast
    v = Math.max(0, Math.min(255, v)); d[4 * i] = d[4 * i + 1] = d[4 * i + 2] = v; d[4 * i + 3] = 255;
  }
  g.putImageData(id, 0, 0); return toTex(cv, false, true);
}
/* The macro field of the ground (src/render/materials.js MACRO_GLSL): four tileable noises of different grain in the
   four channels of one 256² picture, each flattened to an even spread over 0…1 (rank by rank), so a threshold of 0.8
   in the shader is a fifth of the ground. R ≈ 4 blobs across the picture, G 8, B 16, A 64 (with a little grain).
   Made at start (≈ 40 ms), no file; one texture shared by every ground material. A DataTexture, not a canvas: a canvas
   keeps its colour premultiplied by the alpha, and the fourth noise in the alpha would eat the other three. */
let macroCache = null;
function macroTex() {
  if (macroCache) return macroCache;
  const S = 256, ch = [fbm(S, [4, 8, 16], 501), fbm(S, [8, 16, 32], 517), fbm(S, [16, 32, 64], 533), fbm(S, [64, 128], 549)];
  const d = new Uint8Array(S * S * 4), ord = new Uint32Array(S * S);
  ch.forEach((n, c) => {
    for (let i = 0; i < ord.length; i++) ord[i] = i;
    ord.sort((a, b) => n[a] - n[b]);
    for (let r = 0; r < ord.length; r++) d[4 * ord[r] + c] = Math.min(255, Math.floor(r * 256 / ord.length));
  });
  const t = macroCache = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO;
  t.needsUpdate = true;
  return t;
}
function glowTex() { const cv = mkCanvas(128, 128), g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return toTex(cv, false, false); }

export { READ, detailTex, fbm, glowTex, groundTex, loadInto, macroTex, mkCanvas, toTex, valueNoise };
