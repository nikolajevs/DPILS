import { levelsOf, packer } from './packer.mjs';

/* The packer beside the page (pack.js): a small WebGL 2 context of its own in a worker. In: a decoded picture; out: its
   blocks, every level, in one buffer. Where the context fails, the picture goes back as it came. The name of the worker:
   the format to take ('' the one the card has), and « sure» after it when an earlier worker of the page has tested the card. */
let gl = null, P = null;
try { gl = new OffscreenCanvas(4, 4).getContext('webgl2', { antialias: false, depth: false, stencil: false, alpha: false, powerPreference: 'high-performance' }); P = gl && packer(gl, ...self.name.split(' ')); } catch (e) { /* no such canvas here */ }
self.postMessage({ ready: !!(P && P.ok), kind: P && P.kind });

const rest = ms => new Promise(r => setTimeout(r, ms));
async function pack({ id, bmp, srgb, normal }) {
  const w = bmp.width, h = bmp.height, o = { w, h, n: levelsOf(w, h), srgb, normal }; let e = null;
  try {
    if (!gl.isContextLost()) {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, o.n, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bmp); gl.generateMipmap(gl.TEXTURE_2D);
      e = P.encode(tex, o); gl.deleteTexture(tex);
      const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
      for (let t = 1; gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED; t = Math.min(8, t + 1)) await rest(t);
      gl.deleteSync(f); const out = new Uint8Array(e.bytes);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, e.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, out); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(e.buf);
      if (!gl.isContextLost() && !gl.getError()) { bmp.close(); self.postMessage({ id, w, h, out, parts: e.parts }, [out.buffer]); return; }
    }
  } catch (err) { console.warn('pack: ' + err.message); }
  self.postMessage({ id, bmp }, [bmp]);
}
let line = Promise.resolve();
self.onmessage = ({ data }) => { line = line.then(() => pack(data)); };
