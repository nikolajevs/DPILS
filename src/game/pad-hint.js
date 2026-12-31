import { SET, keyName } from './settings.js';
import { padLabel } from './pad-map.mjs';

/* ---------- the words of the hints for the hand that plays ----------
   PAD.on: the last thing touched was the gamepad (src/game/gamepad.js), so the hints name its buttons; a key or the mouse
   puts it out and they name the keys again. kind, raw: whose pad it is and the table of a raw one (pad-map.mjs). */
const PAD = { on: false, here: false, kind: 'x360', raw: null, name: '', dpad: false };
const padKeys = () => PAD.dpad ? SET.padDpad : SET.pad;
const padName = b => padLabel(b, PAD.kind, PAD.raw), padKey = action => padName(padKeys()[action]);
/* «Yes» and «no» of the windows: the lower and the right button of the face, whatever they do in the fight. On a raw pad
   nobody knows where they stand until the player has set them: there they are his jump and his crouch */
const padOk = () => (PAD.raw ? SET.pad.jump : 0), padNo = () => (PAD.raw ? SET.pad.crouch : 1);
// the control of the action for the hint: the key of the keyboard, or the button of the pad (at the wheel another action's own)
const ctl = (action, pad = action) => (PAD.on ? padKey(pad) : keyName(SET.keys[action]));
const FIRE = () => (PAD.on ? padKey('fire') : 'ЛКМ'), AIM = () => (PAD.on ? padKey('aim') : 'ПКМ');

export { AIM, FIRE, PAD, ctl, padKey, padKeys, padName, padNo, padOk };
