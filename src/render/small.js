import { TOUCH } from './device.js';
import { smallModel } from './small-files.mjs';

/* ---------- which files to ask for ----------
   takesSmall() → a promise of whether the page takes the small files (small-files.mjs): on a touch screen, if the browser
   reads their pictures — AVIF with the colour at every point: Chrome 85, Safari 16, Firefox 113. PROBE is such a picture of
   16 × 16, four squares of one colour, the last of them transparent, from the same encoder as the files; the browser has
   to give the colours back, the matrix of the colours included. One that does not takes the big files, as a computer,
   and cuts them down itself (shrink.js, grain.js). */
const PROBE = 'data:image/avif;base64,AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAAXBtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAADRpbG9jAAAAAERAAAIAAQAAAAABlAABAAAAAAAAADEAAgAAAAABxQABAAAAAAAAABcAAAA4aWluZgAAAAAAAgAAABVpbmZlAgAAAAABAABhdjAxAAAAABVpbmZlAgAAAAACAABhdjAxAAAAAA5waXRtAAAAAAABAAAAr2lwcnAAAACKaXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAABAAAAAQAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQAcAAAAAA5waXhpAAAAAAEIAAAAOGF1eEMAAAAAdXJuOm1wZWc6bXBlZ0I6Y2ljcDpzeXN0ZW1zOmF1eGlsaWFyeTphbHBoYQAAAAAdaXBtYQAAAAAAAAACAAEDgQIDAAIEhAIFhgAAABppcmVmAAAAAAAAAA5hdXhsAAIAAQABAAAAUG1kYXQSAAoIOAz/2kBDQaQyI0TAmMmgADwgAAAQjhK+VuNWcHigDIlNSUk8UiHIQoyMCS6zEgAKBRgM/9hUMgxEkAAAUDaL32EFlMA=';
const WANT = [[4, 4, 230, 40, 30, 255], [12, 4, 30, 200, 60, 255], [4, 12, 40, 50, 220, 255], [12, 12, 0, 0, 0, 0]], OFF = 8;
let takes = null;
const takesSmall = () => (takes ||= (async () => {
  if (!TOUCH) return false;
  try {
    const img = new Image(); img.src = PROBE; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    return WANT.every(([x, y, ...rgba]) => { const p = g.getImageData(x, y, 1, 1).data; return rgba.every((v, i) => Math.abs(v - p[i]) <= OFF); });
  } catch (e) { return false; }
})());
const modelFile = async file => (await takesSmall() ? smallModel(file) : file);   // the address of a model for this page

export { modelFile, takesSmall };
