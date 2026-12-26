/* ---------- the kind of device, read once ----------
   A touch screen (the primary pointer is coarse: a phone or a tablet) gets the lighter page: the graphics at «низкая»
   (src/render/lighting.js), smaller pictures of the models and of the big canvases (src/render/shrink.js), the fight
   buttons and the full screen (src/game/mobile.js). Nothing here imports anything: any module may read it while it is
   evaluated. MEM: the memory the browser admits to, GB (navigator.deviceMemory: Chrome on Android, rounded down to a
   power of two and at most 8; 0 when it says nothing, as Safari).

   IGPU: a computer whose WebGL draws on Intel's graphics built into the processor (Iris Xe, UHD, HD). It has no memory
   of its own: the city takes it from the machine's, and its frame is bound both by the pixels and by the vertices.
   On a laptop with an i5-1135G7, Iris Xe and 8 GB «высокая» drew 12–18 frames a second at 1920 × 1200 and the browser
   closed with ≈ 1.3 GB of the machine's memory left (docs/graphics.md, «Встроенная графика Intel»). Such a computer
   starts at «низкая» at 0.75 of a physical pixel along each side (src/render/lighting.js) and takes the lighter
   geometry of a touch screen (LITE). Told by the name of the video card, read from a throwaway WebGL 2 context asked
   with the renderer's own powerPreference (src/render/renderer.js), so a hybrid laptop names the card the city will
   draw on. Intel Arc (a card of its own) is not one, nor a software renderer (SwiftShader, llvmpipe, Microsoft Basic
   Render: the headless tools and CI draw at «высокая»). localStorage['dpils-lite'] overrides the name: '1' takes the
   built-in graphics' page on any computer, '0' leaves it (a card taken for what it is not; the comparisons of the tools).
   LITE: the lighter geometry of the city — tiles of the houses' detail of 400 m (src/core/env.js), the big meshes cut
   into 500 m tiles (src/render/chunks.js), the street markings and the lamp posts only near (src/render/near.js,
   src/world/lamps.js), no fuller models of the trees right by the eye (src/world/trees.js), the roof
   atlas at 256 px (src/render/roof-atlas.mjs) and the cheaper branches of the ground and roof shaders (src/render/materials.js).
   What is about a phone itself (its controls, the smaller pictures of the models, the cap of 60 frames, the lobby's
   resolution) stays on TOUCH.
   GPU_NAME: the name the probe read ('' when it could not); FLOAT_RT: float targets render (EXT_color_buffer_float),
   the HDR pipeline of src/render/renderer.js (POST) needs them. */
let coarse = false; try { coarse = matchMedia('(pointer: coarse)').matches; } catch (e) {}
const TOUCH = coarse;
const MEM = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 0;
let GPU_NAME = '', FLOAT_RT = false;
try {
  const g = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
  if (g) {
    const e = g.getExtension('WEBGL_debug_renderer_info');
    GPU_NAME = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER) || '');
    FLOAT_RT = !!g.getExtension('EXT_color_buffer_float');
    const lc = g.getExtension('WEBGL_lose_context'); if (lc) lc.loseContext();   // the browser frees the probe at once
  }
} catch (e) {}
const SOFT_GPU = /SwiftShader|llvmpipe|softpipe|Basic Render|Software/i;
const intelGpu = s => /Intel|Iris/i.test(s) && !/\bArc\b/i.test(s) && !SOFT_GPU.test(s);
let liteOwn = null; try { liteOwn = localStorage.getItem('dpils-lite'); } catch (e) {}
const IGPU = liteOwn === '1' ? true : liteOwn === '0' ? false : !TOUCH && intelGpu(GPU_NAME);
const LITE = TOUCH || IGPU;

export { FLOAT_RT, GPU_NAME, IGPU, LITE, MEM, SOFT_GPU, TOUCH };
