import { byRound, reloadMs } from '../../server/gunplay.mjs';

// Stages of the first-person arm clip, as a fraction of the full reload time.
const MAG = [[0.3, 'magOut'], [0.74, 'magIn']];
const DRY = [[0.22, 'magOut'], [0.54, 'magIn'], [0.72, 'bolt']];
const PISTOL = [[0.22, 'magOut'], [0.54, 'magIn'], [0.76, 'slide']];
const BELT = [[0.1, 'cover'], [0.26, 'magOut'], [0.52, 'magIn'], [0.7, 'belt'], [0.88, 'cover']];
const FIRST = [[1, 'shell']];
function reloadCues(w, dry) {
  if (byRound(w)) return FIRST;
  if (w === 4) return BELT;
  return dry ? w === 3 ? PISTOL : DRY : MAG;
}

// 'rl' tells us a reload began, never the number of rounds left. Only the first
// insertion is known for a tube/drum. Do not book future clicks on the audio thread:
// the shooter can switch, fire, go out of sight or die before the next stage.
function hearReload(w, dry, start, duration = reloadMs(w, dry ? 0 : 1), cues = reloadCues(w, dry)) {
  return { w, start, duration, cues, next: 0 };
}
// a musket (the guard of the fortress): the cartridge out of its box, three strokes of the ramrod, the lock cocked
const MUSKET_CUES = [[0.08, 'cover'], [0.4, 'slide'], [0.5, 'slide'], [0.6, 'slide'], [0.93, 'bolt']];
function reloadStage(event, now, weapon) {
  if (event.w !== weapon) {
    // The last snapshot can predate the reload message. Allow one update before
    // treating an initial mismatch as an interruption.
    if (event.next || now - event.start >= 150) event.next = event.cues.length;
    return null;
  }
  let stage = null;
  while (event.next < event.cues.length) {
    const [fraction, kind] = event.cues[event.next];
    const age = now - event.start - event.duration * fraction;
    if (age < 0) break;
    event.next++;
    if (age < 180) stage = kind;   // never replay a backlog on returning to the tab
  }
  return stage;
}

const clamp = x => Math.max(-1, Math.min(1, x));
// The bow shock belongs at the closest point. The much softer wake travels beyond
// it, across the listener's field when the trajectory crosses the camera's right axis.
// A slow projectile can be heard approaching. A supersonic one must never hiss first.
function passEnvelope(miss, time, speed, pan, across, remaining) {
  const shock = speed >= 343, near = Math.max(0, 1 - miss / 6);
  const at = time + miss / 343, lead = shock ? 0 : Math.min(time, 0.045);
  const tail = Math.min(0.13, Math.max(0, remaining) / Math.max(1, speed) + 0.018);
  const width = Math.min(1, Math.max(0, remaining) / 8) * 0.85;
  return {
    at, lead, tail, shock, pan: clamp(pan),
    start: clamp(shock ? pan : pan * 0.58 - across * 0.8),
    end: clamp(pan * (1 - 0.6 * width) + across * width),
    level: near * (0.32 + 0.42 * Math.max(0, 1 - miss / 2.5)),
    high: (shock ? 4900 : 2800) * (0.6 + 0.4 * near),
  };
}

// A sling takes up the load on acceleration and the pack settles on stopping.
// Use measured ground speed, so a held run key against a wall makes no noise.
function strideGear(state, speed, dt) {
  if (speed > 8) {
    state.running += dt;
    if (state.running >= 0.22 && !state.loaded) {
      state.loaded = true;
      return 'sling';
    }
  } else if (speed < 6.8) {
    const settle = state.loaded && state.running > 0.75;
    state.running = 0; state.loaded = false;
    if (settle) return 'settle';
  }
  return null;
}

// Local, once per movement. A held key alone is not a jump, and an explosion or
// a drop can put the feet in the air without a push off the ground.
function motionCue(s, p, jumpHeld) {
  let cue = null;
  const air = p.up > 0.001;
  if (p.lad) {
    if (p.mantle && p.mantle !== s.mantle) cue = p.mantle.up ? 'haul' : 'rail';
    else if (p.lad !== s.lad) cue = 'rail';
  } else if (p.vault) {
    const v = p.vault;
    if (v !== s.vault) cue = 'brace';
    else if (!v.quick && s.vaultTime < v.a * v.T && v.t >= v.a * v.T) cue = 'haul';
  } else if (p.swim) {
    if (!s.swim && !p.splash) cue = 'submerge';
  } else if (s.swim) cue = 'drain';
  else if (air && !s.air && p.vy > 0 && jumpHeld) cue = s.lad ? 'pushOff' : p.wade > 0.15 ? 'wetJump' : 'jump';
  else if (!air && !s.air && !s.vault && !s.lad && !!p.crouch !== !!s.crouch) cue = p.crouch ? 'crouch' : 'stand';
  s.air = air; s.crouch = p.crouch; s.lad = p.lad; s.mantle = p.mantle; s.swim = p.swim;
  s.vault = p.vault; s.vaultTime = p.vault ? p.vault.t : 0;
  return cue;
}

export { MUSKET_CUES, hearReload, motionCue, passEnvelope, reloadCues, reloadStage, strideGear };
