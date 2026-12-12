import { STATE } from '../core/state.js';
import { canvas } from '../render/renderer.js';

function tryLock() { if (STATE.touch) return;   // a touch screen fights without the lock: it would retarget every event to the canvas and hide the menu bar (src/game/mobile.js)
  try { const p = canvas.requestPointerLock && canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
function resumeGame() { canvas.focus(); tryLock(); }

export { resumeGame, tryLock };
