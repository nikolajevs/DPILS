/* ---------- how much memory of the video card the page has asked for ----------
   WebGL tells no number, so the calls that take the memory and give it back are counted: the pictures with their mip
   levels, the buffers of the geometry, the targets the frame is drawn into. It is the size of what was asked for (≈):
   the driver adds its own paddings, and the canvas itself is not in it. Only the calls that allocate are wrapped, none
   of the drawing; which texture or buffer they are about is asked from the context, and the browser answers that
   without the video card. Shown by the panel of F3 (src/ui/debug-panel.js).

   countMemory(gl): from now on; called right after a renderer is made — the city's, the lobby's and the garage's have a
   context each. A lost context (the lobby gives its own away for the time of a fight) holds nothing.
   vram(): { tex, buf, peak }, bytes of all the contexts; peak: the most of both at once since the page opened. */
const BPP = {   // bytes a pixel, by the internal format; 4 for the rest
  0x8229: 1, 0x8232: 1, 0x8231: 1, 0x1909: 1, 0x1906: 1, 0x1903: 1,   // R8, R8UI, R8I; luminance, alpha, red
  0x822B: 2, 0x822D: 2, 0x8D62: 2, 0x8056: 2, 0x8057: 2, 0x81A5: 2, 0x8234: 2, 0x8233: 2,   // RG8, R16F, 565, 4444, 5551, DEPTH16, R16UI, R16I
  0x881A: 8, 0x881B: 8, 0x8230: 8, 0x8CAD: 8, 0x8D76: 8, 0x8D88: 8, 0x823C: 8, 0x823B: 8,   // RGBA16F, RGB16F, RG32F, DEPTH32F_STENCIL8, RGBA16UI, RGBA16I, RG32UI, RG32I
  0x8814: 16, 0x8815: 16, 0x8D70: 16, 0x8D82: 16,   // RGBA32F, RGB32F, RGBA32UI, RGBA32I
  0x83F0: 0.5, 0x83F1: 0.5, 0x8C4C: 0.5, 0x8C4D: 0.5, 0x83F2: 1, 0x83F3: 1, 0x8C4E: 1, 0x8C4F: 1,   // DXT1; DXT3, DXT5
  0x8DBB: 0.5, 0x8DBC: 0.5, 0x8DBD: 1, 0x8DBE: 1, 0x8E8C: 1, 0x8E8D: 1, 0x8E8E: 1, 0x8E8F: 1,   // RGTC; BPTC (BC6H, BC7)
  0x9270: 0.5, 0x9271: 0.5, 0x9272: 1, 0x9273: 1, 0x9274: 0.5, 0x9275: 0.5, 0x9276: 0.5, 0x9277: 0.5, 0x9278: 1, 0x9279: 1,   // EAC, ETC2
  0x93B0: 1, 0x93D0: 1   // ASTC 4×4
};
const TEX_BIND = { 0x0DE1: 0x8069, 0x8513: 0x8514, 0x8C1A: 0x8C1D, 0x806F: 0x806A };   // 2D, cube, 2D array, 3D → what is bound there
const BUF_BIND = { 0x8892: 0x8894, 0x8893: 0x8895, 0x8A11: 0x8A28, 0x88EB: 0x88ED, 0x88EC: 0x88EF, 0x8C8E: 0x8C8F, 0x8F36: 0x8F36, 0x8F37: 0x8F37 };
const isFace = t => t >= 0x8515 && t <= 0x851A;   // one side of a cube
const pixels = (fmt, w, h, d = 1) => w * h * d * (BPP[fmt] ?? 4);
const all = [];
let peak = 0;

function countMemory(gl) {
  const M = { gl, tex: 0, buf: 0 }; all.push(M);
  let had = new WeakMap();   // the texture, buffer or renderbuffer → its bytes: a number, or of a texture given level by level a Map
  const sum = v => { if (typeof v === 'number') return v; let s = 0; if (v) for (const n of v.values()) s += n; return s; };
  const wrap = (name, after) => { const f = gl[name]; if (typeof f === 'function') gl[name] = function (...a) { const r = f.apply(gl, a); try { after(...a); vram(); } catch (e) { /* a count, no more */ } return r; }; };
  const whole = (o, kind, bytes) => { if (!o) return; M[kind] += bytes - sum(had.get(o)); had.set(o, bytes); };
  const boundTex = t => gl.getParameter(TEX_BIND[isFace(t) ? 0x8513 : t]);
  const storage = (t, levels, fmt, w, h, d) => {   // every level at once; an array keeps its layers down the levels, a volume does not
    let s = 0; for (let l = 0; l < levels; l++) s += pixels(fmt, Math.max(1, w >> l), Math.max(1, h >> l), t === 0x806F ? Math.max(1, d >> l) : d);
    whole(boundTex(t), 'tex', s * (t === 0x8513 ? 6 : 1));
  };
  const level = (t, l, bytes) => {
    const o = boundTex(t); if (!o) return;
    let m = had.get(o); if (!(m instanceof Map)) { M.tex -= sum(m); m = new Map(); had.set(o, m); }
    const k = t * 32 + l; M.tex += bytes - (m.get(k) || 0); m.set(k, bytes);
  };
  const drop = kind => o => { if (!o) return; M[kind] -= sum(had.get(o)); had.delete(o); };
  wrap('texStorage2D', (t, n, fmt, w, h) => storage(t, n, fmt, w, h, 1));
  wrap('texStorage3D', storage);
  wrap('texImage2D', (t, l, fmt, ...a) => { const s = a.length < 5 ? a[2] : null; level(t, l, s ? pixels(fmt, s.videoWidth || s.width || 0, s.videoHeight || s.height || 0) : pixels(fmt, a[0], a[1])); });
  wrap('texImage3D', (t, l, fmt, w, h, d) => level(t, l, pixels(fmt, w, h, d)));
  wrap('compressedTexImage2D', (t, l, fmt, w, h) => level(t, l, pixels(fmt, w, h)));
  wrap('compressedTexImage3D', (t, l, fmt, w, h, d) => level(t, l, pixels(fmt, w, h, d)));
  wrap('generateMipmap', t => {   // of a texture given by texImage2D: a third over its first level (texStorage counted them); whole bytes, or the sum would depend on the order the pictures come in (tools/ready.mjs compares it between two pages)
    const m = had.get(boundTex(t)); if (!(m instanceof Map)) return;
    for (const [k, v] of [...m]) if (k % 32 === 0) { const third = Math.round(v / 3); M.tex += third - (m.get(k + 1) || 0); m.set(k + 1, third); }
  });
  wrap('renderbufferStorage', (t, fmt, w, h) => whole(gl.getParameter(gl.RENDERBUFFER_BINDING), 'tex', pixels(fmt, w, h)));
  wrap('renderbufferStorageMultisample', (t, n, fmt, w, h) => whole(gl.getParameter(gl.RENDERBUFFER_BINDING), 'tex', pixels(fmt, w, h) * Math.max(1, n)));
  wrap('bufferData', (t, d, use, from = 0, len = 0) => whole(gl.getParameter(BUF_BIND[t]), 'buf', typeof d === 'number' ? d : !d ? 0 : len ? len * (d.BYTES_PER_ELEMENT || 1) : d.byteLength - from * (d.BYTES_PER_ELEMENT || 1)));
  wrap('deleteTexture', drop('tex')); wrap('deleteRenderbuffer', drop('tex')); wrap('deleteBuffer', drop('buf'));
  gl.canvas.addEventListener('webglcontextlost', () => { M.tex = M.buf = 0; had = new WeakMap(); });
}
function vram() {
  let tex = 0, buf = 0;
  for (const M of all) if (!M.gl.isContextLost()) { tex += M.tex; buf += M.buf; }
  peak = Math.max(peak, tex + buf); return { tex, buf, peak };
}

export { countMemory, vram };
