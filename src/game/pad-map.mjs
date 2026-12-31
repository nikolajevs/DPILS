/* ---------- a gamepad read into one shape ----------
   The browsers give a known pad (Xbox, DualShock, DualSense, most USB pads in the X mode) in the «standard» layout of the
   W3C: buttons 0–3 the face (down, right, left, up), 4–5 the bumpers, 6–7 the triggers, 8–9 the small ones, 10–11 the
   sticks pressed, 12–15 the cross, 16 the home button; axes 0–1 the left stick, 2–3 the right one. A cheap USB pad
   (DirectInput) comes raw, as its own chip numbers the buttons: readPad lays it out the same way, so the rest of the
   game knows one layout. No page here: tools/gamepad-test.mjs runs it in node. */
const FIRE = 7, AIM = 6;
/* the actions of the pad: the button by default, the name; the second name is what the same button does at the wheel */
const PAD_ACTIONS = [
  ['fire', 'Огонь', FIRE, 'газ'], ['aim', 'Прицел', AIM, 'тормоз, задний ход'],
  ['jump', 'Прыжок, перелезть', 0, 'ручник'], ['crouch', 'Присесть / встать', 1, 'сигнал'],
  ['reload', 'Перезарядка, держать — сесть в машину', 2, 'вытащить машину'], ['weapon', 'Сменить оружие', 3, 'выйти'],
  ['smoke', 'Дымовая граната', 4, 'DSC / дрифт'], ['grenade', 'Граната: взять / убрать', 5, 'пересесть'],
  ['run', 'Бег, в прицеле — задержать дыхание', 10, ''], ['knife', 'Нож: взять / убрать', 11, 'вид из машины'],
  ['med', 'Аптечка', 12, ''], ['light', 'Фонарик', 13, ''], ['voice', 'Рация (держать)', 14, ''], ['inv', 'Инвентарь', 15, ''],
  ['board', 'Карта, держать — таблица очков', 8, ''], ['menu', 'Меню', 9, ''],
];
const PAD_KEYS = Object.fromEntries(PAD_ACTIONS.map(a => [a[0], a[2]]));
const BUTTONS = 17;
// Chrome reports the ACME GS-03 (0079:0011) with its cross on standard buttons 12–15 and no axes.
const dpadOnly = g => g.mapping === 'standard' && g.axes.length === 0 && g.buttons.length >= 16;
const fitsPad = g => !!g && g.connected && g.buttons.length >= 8 && (g.axes.length >= 2 || dpadOnly(g));
// The GS-03 has no LT/RT in Chrome. Reserve the cross for movement and use the shoulders for aim and fire.
const DPAD_KEYS = { ...PAD_KEYS, aim: 4, fire: 5, smoke: -1, grenade: -1, run: -1, knife: -1, med: -1, light: -1, voice: -1, inv: -1 };
const direction = b => b >= 12 && b <= 15;
// In a fight, after filtering out presses held over from a menu. The map and menus read the cross directly.
function dpadSticks(ax, on, looking) {
  const i = looking ? 2 : 0;
  ax.fill(0); ax[i] = on[15] - on[14]; ax[i + 1] = on[13] - on[12];
}
/* the bindings as they were saved, made whole: every action has a button of its own, a broken or doubled one goes back to
   the defaults. On a pad without sticks several actions can be unbound (−1). */
function cleanKeys(s, defaults = PAD_KEYS) {
  const out = {}, seen = new Set();
  for (const [a, d] of Object.entries(defaults)) {
    const v = s && s[a], b = Number.isInteger(v) && v >= 0 && v < BUTTONS ? v : d;
    if (defaults === DPAD_KEYS && v === -1) { out[a] = -1; continue; }
    if (b >= 0 && (seen.has(b) || (defaults === DPAD_KEYS && direction(b)))) return { ...defaults };
    seen.add(b); out[a] = b;
  }
  return out;
}
// the button b for the action a; whoever had it takes the old one. Gives that other action, or undefined
function bindKey(keys, a, b) {
  const other = Object.keys(keys).find(k => k !== a && keys[k] === b);
  if (other) keys[other] = keys[a];
  keys[a] = b; return other;
}

/* whose pad it is: by the vendor in its id («Xbox 360 Controller (XInput STANDARD GAMEPAD)», «DualSense Wireless
   Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)», Firefox: «054c-0ce6-…») */
function kindOf(id, dpad = false) {
  if (dpad && /0079(?: Product: |-)0011/i.test(id)) return 'dragonrise';
  return /054c|dualsense|dualshock|playstation|\bps[345]\b/i.test(id) ? 'ps' : /xbox (one|series|wireless|elite)/i.test(id) ? 'xbox' : 'x360';
}
const nameOf = id => String(id || '').replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '').replace(/\s*\((?:XInput |STANDARD |Vendor:)[^)]*\)\s*/i, ' ').replace(/\s+/g, ' ').trim().slice(0, 48) || 'Геймпад';
const LABEL = {
  dragonrise: ['кн. 3', 'кн. 2', 'кн. 4', 'кн. 1', 'L1', 'R1', 'L2', 'R2', 'Select', 'Start', 'L3', 'R3', '↑', '↓', '←', '→'],
  x360: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '↑', '↓', '←', '→', 'Xbox'],
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', '↑', '↓', '←', '→', 'Xbox'],
  ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', '↑', '↓', '←', '→', 'PS'],
};
/* a raw pad: where the buttons of the standard layout stand among its own. Most number the face □ ✕ ○ △ (Logitech in the
   D mode, the pads after the PlayStation), the DragonRise and Twin USB chips of the cheapest ones △ ○ ✕ □ */
const isTri = id => /0079|0810|dragonrise|twin usb|generic\s+usb\s+joystick/i.test(id);
function rawButtons(id, nAxes, nButtons) {
  if (nAxes === 8 && nButtons === 11) return [0, 1, 2, 3, 4, 5, -1, -1, 6, 7, 9, 10, -1, -1, -1, -1, 8];   // an Xbox pad as the driver of Linux gives it: the triggers and the cross are axes
  return [...(isTri(id) ? [2, 1, 3, 0] : [1, 2, 0, 3]), 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 12];
}
// the pair of axes of the right stick: Z and Rz of a raw pad stand at 2 and 5 (Windows keeps their places), 2 and 3 where the axes are packed
const rightAxes = (n, choice) => /^\d,\d$/.test(choice || '') ? choice.split(',').map(Number) : n === 8 ? [3, 4] : n >= 6 ? [2, 5] : [2, 3];
// the name of a button of the standard layout on this pad: a raw one has numbers on it, as a rule, and its own order
function padLabel(b, kind, raw) {
  if (b < 0) return '—';
  if (raw && b < 12) { const i = raw[b]; return i >= 0 ? 'кн. ' + (i + 1) : LABEL.x360[b]; }
  return (LABEL[kind] || LABEL.x360)[b] || '?';
}

const val = b => typeof b === 'number' ? b : b ? Math.max(b.value || 0, b.pressed ? 1 : 0) : 0;
/* the hat of a raw pad is one axis: −1 up, then clockwise by 2/7 to 1 (up and left); out of −1…1 (or 0 exactly, before its
   first move) it rests. Gives [up, down, left, right] */
function hat(v) {
  if (typeof v !== 'number' || v < -1.05 || v > 1.05 || v === 0) return [0, 0, 0, 0];
  const s = Math.round((v + 1) * 3.5) % 8;
  return [s === 7 || s < 2 ? 1 : 0, s > 2 && s < 6 ? 1 : 0, s > 4 ? 1 : 0, s > 0 && s < 4 ? 1 : 0];
}
/* gp (a Gamepad) → out: b — the 17 buttons, 0…1; ax — lx, ly, rx, ry; raw — the table of a raw pad, null for a standard
   one. seen: the axes of a raw pad that have been near their middle once — one that rests at its end is a trigger, not a
   stick, and would turn the view for ever. choice: the pair of the right stick set by hand, '2,5' */
function readPad(gp, out, seen = new Set(), choice = '') {
  const B = gp.buttons, A = gp.axes, b = out.b;
  if (gp.mapping === 'standard') {
    out.raw = null;
    for (let i = 0; i < BUTTONS; i++) b[i] = val(B[i]);
    for (let i = 0; i < 4; i++) out.ax[i] = A[i] || 0;
    return out;
  }
  const raw = out.raw = rawButtons(gp.id, A.length, B.length), linux = raw[6] < 0;
  for (let i = 0; i < BUTTONS; i++) b[i] = raw[i] < 0 ? 0 : val(B[raw[i]]);
  for (let i = 0; i < A.length; i++) if (Math.abs(A[i]) < 0.25) seen.add(i);
  const ax = i => seen.has(i) ? A[i] || 0 : 0, [rx, ry] = rightAxes(A.length, choice);
  out.ax[0] = ax(0); out.ax[1] = ax(1); out.ax[2] = ax(rx); out.ax[3] = ax(ry);
  if (linux) {
    b[6] = A[2] === 0 ? 0 : (A[2] + 1) / 2; b[7] = A[5] === 0 ? 0 : (A[5] + 1) / 2;   // 0 until the first move, then −1…1
    b[12] = A[7] < -0.5 ? 1 : 0; b[13] = A[7] > 0.5 ? 1 : 0; b[14] = A[6] < -0.5 ? 1 : 0; b[15] = A[6] > 0.5 ? 1 : 0;
  } else if (A.length > 9) hat(A[9]).forEach((v, i) => { b[12 + i] = Math.max(b[12 + i], v); });
  return out;
}
/* the dead zone of a stick, round: a worn stick does not come back to its middle, and does not reach its corner. Past it
   the stick starts from nothing, so the slowest walk and the finest aim are there. Gives [x, y] no longer than 1 */
function deadZone(x, y, dead, outer = 0.95) {
  const l = Math.hypot(x, y); if (!(l > dead)) return [0, 0];
  const k = Math.min(1, (l - dead) / (outer - dead)) / l;
  return [x * k, y * k];
}
// a trigger as a button: pressed past a third, let go under a fifth, so it does not chatter in between
const pressed = (v, was) => v > (was ? 0.2 : 0.35);

export { BUTTONS, DPAD_KEYS, PAD_ACTIONS, PAD_KEYS, bindKey, cleanKeys, deadZone, direction, dpadOnly, dpadSticks, fitsPad, hat, kindOf, nameOf, padLabel, pressed, readPad };
