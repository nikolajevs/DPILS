import { STATE } from '../core/state.js';
import { canvas } from '../render/renderer.js';
import { PAD } from './pad-hint.js';

function tryLock() { if (STATE.touch || PAD.on) return;   // a touch screen fights without the lock: it would retarget every event to the canvas and hide the menu bar (src/game/mobile.js); nor does the fight by a gamepad need it: STATE.pad opens it (src/game/gamepad.js), a click of the mouse takes the lock
  try { const p = canvas.requestPointerLock && canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
function resumeGame() { canvas.focus(); tryLock(); }

export { resumeGame, tryLock };
