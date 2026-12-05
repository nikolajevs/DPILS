/* ---------- the kind of device, read once ----------
   A touch screen (the primary pointer is coarse: a phone or a tablet) gets the lighter page: the graphics at «низкая»
   (src/render/lighting.js), smaller pictures of the models and of the big canvases (src/render/shrink.js), the fight
   buttons and the full screen (src/game/mobile.js). Nothing here imports anything: any module may read it while it is
   evaluated. MEM: the memory the browser admits to, GB (navigator.deviceMemory: Chrome on Android, rounded down to a
   power of two and at most 8; 0 when it says nothing, as Safari). */
let coarse = false; try { coarse = matchMedia('(pointer: coarse)').matches; } catch (e) {}
const TOUCH = coarse;
const MEM = (typeof navigator !== 'undefined' && navigator.deviceMemory) || 0;

export { MEM, TOUCH };
