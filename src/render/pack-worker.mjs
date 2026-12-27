import { levelsOf, packer } from './packer.mjs';

/* The packer beside the page (pack.js): a small WebGL 2 context of its own in a worker. In: a decoded picture; out: its
   blocks, every level, in one buffer. Where the context fails, the picture goes back as it came. The name of the worker:
   the format to take ('' the one the card has), and « sure» after it when an earlier worker of the page has tested the card. */
let gl = null, P = null;
try { gl = new OffscreenCanvas(4, 4).getContext('webgl2', { antialias: false, depth: false, stencil: false, alpha: false, powerPreference: 'high-performance' }); P = gl && packer(gl, ...self.name.split(' ')); } catch (e) { /* no such canvas here */ }
self.postMessage({ ready: !!(P && P.ok), kind: P && P.kind });

const rest = ms => new Promise(r => setTimeout(r, ms));
// until the video card is through with all that was asked of it, without holding it
async function through() {
  const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  for (let t = 1; gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED; t = Math.min(8, t + 1)) await rest(t);
  gl.deleteSync(f);
}
/* calm: somebody is playing. All contexts of the browser share one process at the video card: a picture of 2048 × 2048 sent
   whole and packed whole kept it for 35 + 35 ms, and the game stood; a car has ten of them (RTX 3050, 2026-12-27). So then it
   goes in strips of ROWS rows and is packed PIECE blocks at a time, and the card is let go after each. */
const ROWS = 256, PIECE = 32768;
async function pack({ id, bmp, srgb, normal, calm }) {
  const w = bmp.width, h = bmp.height, o = { w, h, n: levelsOf(w, h), srgb, normal }; let e = null;
  try {
    if (!gl.isContextLost()) {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, o.n, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h);
      if (calm && h > ROWS) for (let y = 0; y < h; y += ROWS) {
        const k = Math.min(ROWS, h - y), strip = await self.createImageBitmap(bmp, 0, y, w, k, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, k, gl.RGBA, gl.UNSIGNED_BYTE, strip); strip.close(); await through();
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (calm) { await through(); const g = P.encoding(tex, o, PIECE); for (let r = g.next(); ; r = g.next()) { if (r.done) { e = r.value; break; } await through(); } } else e = P.encode(tex, o);
      gl.deleteTexture(tex); await through(); const out = new Uint8Array(e.bytes);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, e.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(e.buf);
      if (!gl.isContextLost() && !gl.getError()) { bmp.close(); self.postMessage({ id, w, h, out, parts: e.parts }, [out.buffer]); return; }
    }
  } catch (err) { console.warn('pack: ' + err.message); }
  self.postMessage({ id, bmp }, [bmp]);
}
let line = Promise.resolve();
self.onmessage = ({ data }) => { line = line.then(() => pack(data)); };
