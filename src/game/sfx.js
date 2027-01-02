/* ---------- the recorded sounds of the game ----------
   See sounds/README.md for sources, the packing of the banks and the seamless loops.
   The short MP3 takes play even on browsers without OGG support. Every bank may arrive
   independently. While loading, keep the old layers and the procedural fallbacks. */
import { shadow } from './sound-scene.mjs';
import { roomProfile } from './acoustics.mjs';
import { glassTakes } from './glass-sound.mjs';
// The compressor controls sustained fire but can miss a simultaneous blast and shot.
// Leave quiet detail linear up to 0.76 and round just the peaks. The attenuator maps
// four times full scale into the WaveShaper's [-1,1] input range.
function gameLimiter(ctx, out) {
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.2;
  const pad = ctx.createGain(), ceiling = ctx.createWaveShaper(), curve = new Float32Array(4097);
  pad.gain.value = 0.25;
  for (let i = 0; i < curve.length; i++) {
    const x = (i - 2048) / 512, a = Math.abs(x);
    curve[i] = a <= 0.76 ? x : Math.sign(x) * (0.76 + 0.21 * Math.tanh((a - 0.76) / 0.21));
  }
  ceiling.curve = curve;
  lim.connect(pad); pad.connect(ceiling); ceiling.connect(out);
  return lim;
}
const GUNS = ['ak', 'sg', 'sn', 'pi', 'mg'];   // the five recorded guns (sounds/README.md); the nine in the hands are voiced out of them (VOICE)
const NAMES = [...GUNS.flatMap(g => [g + '-1', g + '-2', g + '-far']), 'hit-body-1', 'hit-body-2', 'hit-body-3', 'hit-body-4', 'hit-head', 'hit-wall-1', 'hit-wall-2', 'hit-wall-3', 'hit-ground', 'ricochet', 'crack-1', 'crack-2',
  // the cars (tools/car-sounds.py): the squeal, the gravel and the scrape are loops written twice over, the rest one-shots
  'car-squeal', 'car-gravel', 'car-scrape', 'car-crash', 'car-crash-in', 'car-knock', 'car-thud', 'car-door-open', 'car-door-close', 'car-idle-e39', 'car-idle-e60',
  ...[5200, 6000, 6800, 7500, 8100].map(r => 'car-e60-on-' + r), ...[5400, 6200, 7000].map(r => 'car-e60-off-' + r)];
// the families of Kenney: five variants each (the explosion four, plus two low rumbles)
const FAM = { 'step-concrete': 'footstep_concrete', 'step-grass': 'footstep_grass', 'debris-wood': 'impactWood_medium', 'debris-stone': 'impactMining', 'debris-concrete': 'impactGeneric_light', 'debris-metal': 'impactMetal', 'debris-soft': 'impactSoft_medium' };
const OGG = [...Object.values(FAM).flatMap(f => [0, 1, 2, 3, 4].map(i => f + '_00' + i)), ...[0, 1, 2, 3].map(i => 'explosionCrunch_00' + i), ...[0, 1].map(i => 'lowFrequency_explosion_00' + i)];
const BUF = new Map(), PEAK = new Map();   // the decoded recordings; the moment of the loudest sample of each in its first 80 ms (s)
// Fixed slots, with a silent guard at the end of each take. Split once at the
// context's sample rate, so a change of pitch can never play the next take.
const BANKS = { boots: [14, 0.5], hardware: [8, 0.5], report: [2, 1.8], songbirds: [4, 2.5] };
function storeSound(ctx, name, buf) {
  if (BANKS[name]) {
    const [count, span] = BANKS[name], rate = buf.sampleRate, n = Math.round(span * rate);
    for (let i = 0; i < count; i++) {
      const b = ctx.createBuffer(1, n, rate);
      b.copyToChannel(buf.getChannelData(0).subarray(i * n, (i + 1) * n), 0);
      storeSound(ctx, name + '-' + i, b);
    }
    return;
  }
  BUF.set(name, buf); PEAK.set(name, peakOf(buf));
}
// Preload and decode in the lobby without opening the audio device. When the
// output rate changes, discard stale callbacks from the previous decoder.
const RATE = 48000, loading = new Set();
let rate = 0, turn = 0;
function soundsSoon() {
  if (!rate) try { loadSounds(new window.OfflineAudioContext(1, 1, RATE)); } catch (e) { /* at the first fight then */ }
}
function loadSounds(ctx) {
  if (!ctx) return;
  const fresh = ctx.sampleRate !== rate;
  if (fresh) {
    rate = ctx.sampleRate; turn++;
    BUF.clear(); PEAK.clear(); ACTS.clear(); loading.clear();
  }
  const me = turn;
  async function grab(name, ext) {
    if (loading.has(name) || BUF.has(BANKS[name] ? name + '-0' : name)) return;
    loading.add(name);
    try {
      const r = await fetch('sounds/' + name + '.' + ext);
      if (!r.ok) return;
      const buf = await ctx.decodeAudioData(await r.arrayBuffer());
      if (me === turn) storeSound(ctx, name, buf);
    } catch (e) { /* offline or unsupported format, keep the fallback */ }
    finally { if (me === turn) loading.delete(name); }
  }
  for (const n of ['boots', 'hardware', 'report', 'blast', ...NAMES]) grab(n, 'mp3');
  for (const n of OGG) grab(n, 'ogg');
  for (const n of ['leaves', 'courtyard', 'river', 'rain', 'songbirds']) grab(n, 'mp3');
  if (!fresh) return;   // only retry failed requests when returning to the same device
  // the takes of breaking glass, one at a time between other work (10 ms at most each)
  const todo = Object.entries(glassTakes).flatMap(([n, [k, make]]) => { GLASS_N.set(n.slice(6), k); return Array.from({ length: k }, (_, i) => [n + '-' + i, make]); });
  // and the clicks of the hands on a gun or a grenade
  const clicks = Object.keys(ACT);
  const next = () => { if (me !== turn) return; const t = todo.shift(); if (!t) { const k = clicks.pop(); if (k) { actBuf(ctx, k); setTimeout(next, 15); } return; } const d = t[1](ctx.sampleRate), b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.copyToChannel(d, 0); BUF.set(t[0], b); setTimeout(next, 15); };
  setTimeout(next, 50);
}
const GLASS_N = new Map();   // how many takes of each kind there are
function peakOf(buf) {
  const d = buf.getChannelData(0), n = Math.min(d.length, Math.round(buf.sampleRate * 0.08)); let m = 0, at = 0;
  for (let i = 0; i < n; i++) { const a = Math.abs(d[i]); if (a > m) { m = a; at = i; } }
  return at / buf.sampleRate;
}
// one buffer: its volume, side, dullness with distance, delay (the speed of sound) and pitch
function pl(ctx, out, buf, o = {}) {
  const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = o.rate ?? 1;
  const g = ctx.createGain(); g.gain.value = o.vol ?? 1;
  let head = s;
  if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; head.connect(f); head = f; }
  head.connect(g);
  let tail = g;
  if (o.spatial) { position(ctx, out, g, o.pan || 0, o.rear || 0); tail = null; }
  else if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); tail = p; }
  if (tail) tail.connect(out);
  if (o.send) echo(ctx, out, g, o.send);
  const t = ctx.currentTime + (o.delay ?? 0);
  const peak = g.gain.value;
  if (o.attack) {
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + o.attack);
  }
  if (o.cut) {
    g.gain.setValueAtTime(peak, t + o.cut * 0.42);
    g.gain.linearRampToValueAtTime(0, t + o.cut);
  }
  s.start(t, o.offset || 0);
  if (o.cut) s.stop(t + o.cut);
}
const lpFor = d => Math.min(18000, 16000 / (1 + d * 0.06));   // the air eats the highs with distance
const snd = (ctx, out, name, o) => { const b = BUF.get(name); if (!b) return false; pl(ctx, out, b, o); return true; };
const soundBuf = name => BUF.get(name) || null;   // a decoded recording for a caller that plays it its own way (a loop: src/game/vehicles.js)
const pick = (fam, n = 5) => fam + '_00' + Math.floor(Math.random() * n);
const src = (ctx, buf, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; return s; };
const biquad = (ctx, type, f, gain = 0, q = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = gain; if (q) b.Q.value = q; return b; };
function toOut(ctx, out, node, pan) {
  if (!pan) { node.connect(out); return; }
  const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node.connect(p); p.connect(out);
}

// Point sources at the ear. The far ear hears the report a fraction later,
// with the high end shaded by the head. Front and back differ even dead centre.
// Reserve the extra nodes for nearby guns and the main footfall.
function position(ctx, out, node, pan, rear) {
  const x = Math.min(1, Math.abs(pan));
  node.channelCount = 1; node.channelCountMode = 'explicit';
  let direct = node;
  if (rear > 0.02) {
    direct = biquad(ctx, 'highshelf', 3200, -6.5 * rear);
    node.connect(direct);
  }
  if (x < 0.08) { toOut(ctx, out, direct, pan); return; }
  const near = ctx.createGain(), far = ctx.createGain(), dt = ctx.createDelay(0.001);
  const shadowed = biquad(ctx, 'highshelf', 2100, -6 * x);
  const angle = (1 - 0.74 * x) * Math.PI / 4;
  near.gain.value = Math.cos(angle); far.gain.value = Math.sin(angle);
  dt.delayTime.value = 0.00062 * x;
  const stereo = ctx.createChannelMerger(2), ear = pan > 0 ? 1 : 0;
  direct.connect(near); near.connect(stereo, 0, ear);
  direct.connect(dt); dt.connect(shadowed); shadowed.connect(far); far.connect(stereo, 0, 1 - ear);
  stereo.connect(out);
}

/* ---------- the voices of the guns ----------
   Five guns were recorded, nine are in the hands: each gets a voice of its own out of those recordings and a few layers
   written here. The four 5.56 guns share the one 5.56 recording (the AR-15) and part by barrel and action.
   body   — the near recording the shot stands on: its family, pitch (rate, ±2.5 % each shot) and colour (eq: [type, Hz,
            dB, Q]);
   crack  — [level, high-pass Hz]: the first fifth of a second of the AK's bright recording above that pitch, its peak laid
            onto the body's (PEAK) so the two are one shot: the supersonic snap of a rifle bullet the dark 5.56 and .30-06
            recordings lack, sharper from a short barrel;
   act    — the action (ACT), heard at the gun only: from your own hands and from another's gun within ACT_HEAR m;
   thump  — the sub-bass push of the blast in your own chest: [Hz from, Hz to, s, level]; own shots only;
   far    — the family whose far recording (-far) carries the shot from afar, at farRate;
   wet    — how much of the shot the street throws back (the room bus, below), 1 if not given.
   The field microphones overlap between 25 and 120 metres. */
const VOICE = [
  // АК-47, 7.62×39: the recorded AK, bright at its microphone, given the deep bark a 7.62 has at the shooter; the heavy
  // carrier slamming back and home, the dust cover rattling
  { body: 'ak', rate: 1, eq: [['lowshelf', 260, 7], ['peaking', 600, 2, 0.9], ['highshelf', 5000, -3.5]], act: 'ak', thump: [90, 42, 0.09, 0.15], far: 'ak' },
  // Remington 870, 12 ga: the Nova's boom (a pump gun too), a push in the chest; the pump racked back and forward when
  // the hull flies (impacts.js, 0.32 s)
  { body: 'sg', rate: 0.98, eq: [['lowshelf', 140, 2]], act: 'pump', thump: [66, 30, 0.16, 0.25], far: 'sg', wet: 1.25 },
  // СВД, 7.62×54R: the Tikka's .30-06 — the loudest blast — with the snap of its bullet; the carrier of a gas gun
  { body: 'sn', rate: 1, eq: [['peaking', 1400, 1.5, 0.8]], crack: [0.4, 2800], act: 'svd', thump: [78, 28, 0.2, 0.28], far: 'sn', wet: 1.4 },
  // ПМ, 9×18: the PPQ's 9 mm a little higher and drier (a weaker round); the slide back and home
  { body: 'pi', rate: 1.05, eq: [['lowshelf', 200, -2], ['peaking', 2600, 2.5, 1]], act: 'cycle', thump: [120, 60, 0.05, 0.08], far: 'pi', farRate: 1.05, wet: 0.8 },
  // FN Minimi, 5.56: the AR-15 lower and heavier (a heavy barrel, a heavy gun); the open bolt and the links of the belt
  { body: 'mg', rate: 0.93, eq: [['lowshelf', 200, 4], ['peaking', 1000, 2, 0.8]], crack: [0.22, 3200], act: 'belt', thump: [82, 38, 0.11, 0.18], far: 'mg', farRate: 0.94, wet: 1.1 },
  // M4A1, 5.56 from a 14.5″ barrel: the AR-15 shorter and harsher — less body, more blast and snap; the buffer spring
  // ringing in the stock at the cheek
  { body: 'mg', rate: 1.06, eq: [['lowshelf', 240, -3.5], ['peaking', 2600, 3, 0.9], ['highshelf', 4500, 4]], crack: [0.55, 2300], act: 'buffer', thump: [100, 50, 0.07, 0.12], far: 'mg', farRate: 1.05 },
  // SCAR-L, 5.56 from a piston gun: a punch in the low mids, less fizz; the thud of the piston, the handle riding along
  { body: 'mg', rate: 0.97, eq: [['peaking', 520, 4, 0.9]], crack: [0.32, 2200], act: 'piston', thump: [88, 42, 0.09, 0.15], far: 'mg', farRate: 0.97 },
  // AR-15, 5.56 from a rifle barrel: the recording as it is, its crack a little clearer; a softer rifle buffer
  { body: 'mg', rate: 1.01, eq: [['peaking', 3000, 2.5, 1]], crack: [0.32, 3400], act: 'buffer2', thump: [95, 48, 0.07, 0.1], far: 'mg' },
  // РГ-6, 40 mm (launcherSound): no crack, the dull 'thoomp' of a round pushed out of a short barrel, the drum turning on
  { act: 'drum', thump: [55, 26, 0.24, 0.25], wet: 1.2 },
  // the musket of the fortress guard (MUSKET in server/combat.mjs; nobody holds it but them): a 17 mm ball over black
  // powder — the shotgun's boom slowed and rounded, no snap in it, long over the ramparts
  { body: 'sg', rate: 0.8, eq: [['lowshelf', 190, 6], ['peaking', 420, 3, 0.8], ['highshelf', 3200, -6]], thump: [58, 26, 0.24, 0.3], far: 'sg', farRate: 0.82, wet: 1.5 },
];
/* The actions, written sample by sample (no recording of them is in the sets): a few events on a short timeline, time in
   s after the shot —
     c: a clank of steel, [click Hz, [[mode Hz, amplitude, decay s]…]]: a click of noise in a band, the modes of the part
        ringing out;
     s: a slide of steel on steel, [Hz, Q, attack s, length s]: a band of noise swelling and dying;
     r: a spring ringing, [Hz from, Hz to, glide s, decay s]: a mode gliding down to its pitch, an overtone over it.
   Three takes of each kind, each a little different in timing and pitch, are written on the first shot of the gun and
   peak at 0.9; ACT_VOL sets each kind against the shot. */
const ACT = {
  ak: [['c', 0.018, 0.6, 2200, [[1180, 1, 0.03], [2750, 0.55, 0.022], [4300, 0.3, 0.014]]], ['c', 0.03, 0.22, 5200, [[6100, 1, 0.008]]],
    ['c', 0.062, 0.9, 1700, [[940, 1, 0.04], [2200, 0.5, 0.03], [3600, 0.25, 0.02]]]],
  pump: [['s', 0.265, 0.35, 1200, 0.8, 0.012, 0.075], ['c', 0.3, 0.45, 2600, [[1500, 1, 0.02], [3400, 0.5, 0.012]]], ['c', 0.345, 0.85, 1700, [[820, 1, 0.04], [1960, 0.6, 0.03], [3100, 0.3, 0.02]]],
    ['s', 0.425, 0.3, 1500, 0.8, 0.01, 0.06], ['c', 0.475, 1, 2100, [[1050, 1, 0.05], [2480, 0.6, 0.03], [3900, 0.3, 0.02]]]],
  svd: [['c', 0.02, 0.6, 1800, [[900, 1, 0.04], [2100, 0.55, 0.03], [3500, 0.3, 0.02]]], ['c', 0.075, 0.85, 1600, [[800, 1, 0.05], [1900, 0.5, 0.035], [3200, 0.25, 0.02]]]],
  cycle: [['c', 0.006, 0.6, 3600, [[2400, 1, 0.015], [5100, 0.5, 0.01]]], ['c', 0.032, 0.7, 3200, [[2100, 1, 0.02], [4600, 0.5, 0.012]]]],
  belt: [['c', 0.03, 1, 1300, [[620, 1, 0.05], [1500, 0.6, 0.035], [2600, 0.3, 0.02]]], ['s', 0.022, 0.25, 2400, 1, 0.005, 0.035],
    ['c', 0.045, 0.28, 5200, [[4300, 1, 0.02], [6900, 0.5, 0.012]]], ['c', 0.07, 0.22, 4700, [[3900, 1, 0.018], [6200, 0.5, 0.01]]]],
  buffer: [['c', 0.012, 0.45, 3000, [[1600, 1, 0.02], [3800, 0.5, 0.012]]], ['r', 0.016, 0.4, 2100, 1750, 0.04, 0.075], ['c', 0.05, 0.6, 2500, [[1350, 1, 0.03], [3100, 0.5, 0.02]]]],
  buffer2: [['c', 0.014, 0.4, 2800, [[1500, 1, 0.02], [3600, 0.5, 0.012]]], ['r', 0.018, 0.26, 1900, 1650, 0.04, 0.065], ['c', 0.056, 0.55, 2400, [[1300, 1, 0.03], [3000, 0.5, 0.02]]]],
  piston: [['c', 0.01, 0.5, 1500, [[700, 1, 0.04], [1650, 0.55, 0.03], [2900, 0.3, 0.02]]], ['c', 0.045, 0.75, 1900, [[880, 1, 0.045], [2050, 0.5, 0.03], [3300, 0.25, 0.02]]],
    ['c', 0.047, 0.3, 4200, [[5000, 1, 0.01]]]],
  drum: [['c', 0.09, 0.8, 1600, [[700, 1, 0.04], [1800, 0.5, 0.03]]], ['c', 0.14, 0.5, 2400, [[1300, 1, 0.02], [2900, 0.4, 0.012]]]],
};
// the hands on the gun (handSound): the magazine out and in, the bolt, the pistol's slide, a round into a tube or a drum,
// the pump, the feed cover and the belt of the Minimi, a trigger on nothing, a gun brought up
Object.assign(ACT, {
  magOut: [['c', 0.01, 0.55, 2100, [[1250, 1, 0.02], [2900, 0.4, 0.012]]], ['s', 0.05, 0.45, 1500, 0.7, 0.03, 0.12], ['c', 0.17, 0.35, 900, [[430, 1, 0.03], [1100, 0.4, 0.02]]]],
  magIn: [['s', 0.0, 0.3, 1700, 0.7, 0.02, 0.08], ['c', 0.09, 0.9, 1300, [[620, 1, 0.045], [1500, 0.6, 0.03], [2700, 0.3, 0.02]]], ['c', 0.125, 0.6, 2500, [[1700, 1, 0.018], [3600, 0.4, 0.012]]]],
  bolt: [['s', 0.0, 0.5, 1900, 0.8, 0.02, 0.09], ['c', 0.09, 0.7, 1700, [[950, 1, 0.035], [2200, 0.5, 0.025]]], ['r', 0.1, 0.18, 1900, 1500, 0.05, 0.08], ['c', 0.23, 1, 1500, [[780, 1, 0.05], [1850, 0.6, 0.035], [3200, 0.3, 0.02]]]],
  slide: [['s', 0.0, 0.4, 2600, 0.9, 0.012, 0.06], ['c', 0.06, 0.6, 2700, [[1900, 1, 0.02], [4100, 0.5, 0.012]]], ['c', 0.17, 1, 2300, [[1500, 1, 0.03], [3300, 0.5, 0.02]]]],
  rack: [['s', 0.0, 0.4, 1200, 0.8, 0.012, 0.08], ['c', 0.08, 0.85, 1700, [[820, 1, 0.04], [1960, 0.6, 0.03]]], ['s', 0.17, 0.35, 1500, 0.8, 0.01, 0.07], ['c', 0.24, 1, 2100, [[1050, 1, 0.05], [2480, 0.6, 0.03], [3900, 0.3, 0.02]]]],
  shell: [['s', 0.0, 0.35, 1500, 0.8, 0.02, 0.07], ['c', 0.075, 0.8, 1500, [[740, 1, 0.03], [1750, 0.5, 0.02]]], ['c', 0.11, 0.4, 2900, [[2100, 1, 0.014]]]],
  cover: [['c', 0.0, 0.5, 2300, [[1300, 1, 0.02]]], ['s', 0.03, 0.3, 1300, 0.7, 0.03, 0.1], ['c', 0.15, 1, 1100, [[520, 1, 0.06], [1250, 0.6, 0.04], [2300, 0.3, 0.025]]]],
  belt: ACT.belt,
  dry: [['c', 0.004, 1, 3100, [[2300, 1, 0.014], [4700, 0.4, 0.008]]], ['c', 0.03, 0.25, 1500, [[900, 1, 0.012]]]],
  pad: [['c', 0.006, 0.8, 460, [[190, 1, 0.052], [375, 0.6, 0.021]]], ['s', 0.009, 0.36, 650, 0.75, 0.013, 0.095]],
  draw: [['s', 0.0, 0.55, 700, 0.6, 0.06, 0.2], ['c', 0.12, 0.35, 1600, [[880, 1, 0.025], [2100, 0.4, 0.015]]], ['c', 0.2, 0.22, 2400, [[1500, 1, 0.016]]]],
});
const ACT_VOL = { ak: 0.1, pump: 0.18, svd: 0.1, cycle: 0.09, belt: 0.12, buffer: 0.08, buffer2: 0.065, piston: 0.1, drum: 0.25 };
const ACT_HEAR = 18;   // m: another's action is heard this near
const ACTS = new Map();   // kind → its three takes
function actBuf(ctx, kind) {
  let takes = ACTS.get(kind);
  if (!takes) { takes = [0, 1, 2].map(() => writeAct(ctx, ACT[kind])); ACTS.set(kind, takes); }
  return takes[Math.random() * 3 | 0];
}
function writeAct(ctx, ev) {
  const sr = ctx.sampleRate, j = (x, k) => x * (1 + (Math.random() - 0.5) * k);
  const o = new Float32Array(Math.round((Math.max(...ev.map(e => e[1])) + 0.3) * sr));
  for (const [k, t0, lv, ...a] of ev) {
    const t = Math.max(0, t0 + (Math.random() - 0.5) * 0.008);
    if (k === 'c') {   // the click, the part's body ringing as noise in a narrow band (steel, not a bell), and its modes, short
      // Several small contacts as a part seats and rebounds. A hand on the
      // receiver damps the pure modes well before they turn into a pitched note.
      const body = j(a[1][0][0], 0.12);
      band(o, sr, t, 0.009, j(a[0], 0.16), 0.85, lv, 0.0003);
      band(o, sr, t, 0.039, body, 2.8, lv * 0.9, 0.001);
      band(o, sr, t + j(0.005, 0.75), 0.015, j(a[0] * 1.65, 0.3), 1.6, lv * 0.42, 0.0003);
      band(o, sr, t + j(0.014, 0.65), 0.024, body * 0.68, 1.3, lv * 0.36, 0.0008);
      for (const [f, am, dec] of a[1]) { const fj = j(f, 0.1); ring(o, sr, t, fj, fj, 0, dec * 0.19, lv * am * 0.115); }
    } else if (k === 's') {
      band(o, sr, t, a[3], j(a[0], 0.16), a[1], lv * 0.65, a[2]);
      // Rough travel along the rail is broken up by the edges of the guide.
      for (let i = 0; i < 6; i++) {
        const pos = (i + Math.random()) / 6;
        band(o, sr, t + pos * a[3] * 0.86, 0.016, j(a[0] * 1.7, 0.6), 1.6, lv * j(0.44, 1.1), 0.0006);
      }
    } else {   // spring noise, with a short beating resonance under it
      const f = j(a[0], 0.08), g = a[1] / a[0];
      ring(o, sr, t, f, f * g, a[2], a[3] * 0.21, lv * 0.13);
      ring(o, sr, t, f * 1.017, f * 1.017 * g, a[2], a[3] * 0.15, lv * 0.09);
      band(o, sr, t, a[3], f * 1.6, 2, lv * 0.9, 0.002);
    }
  }
  let m = 0; for (const x of o) m = Math.max(m, Math.abs(x));
  for (let i = 0; i < o.length; i++) o[i] *= 0.9 / (m || 1);
  const buf = ctx.createBuffer(1, o.length, sr); buf.getChannelData(0).set(o); return buf;
}
// noise through a band-pass (RBJ), swelling over att and dying to −40 dB at dur
function band(o, sr, t, dur, f, q, vol, att) {
  const w = 2 * Math.PI * Math.min(f, sr * 0.45) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
  const i0 = Math.round(t * sr), n = Math.min(o.length - i0, Math.round(dur * sr)); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const tt = i / sr, x = Math.random() * 2 - 1, y = b0 * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    o[i0 + i] += vol * Math.min(1, tt / att) * Math.exp(-4.6 * tt / dur) * y;
  }
}
// a decaying mode: its pitch glides from f0 to f1 over glide s (none: f0 throughout), its level falls by e every dec s
function ring(o, sr, t, f0, f1, glide, dec, vol) {
  const i0 = Math.round(t * sr), n = Math.min(o.length - i0, Math.round(dec * 6 * sr)), k = Math.exp(-1 / (dec * sr));
  let ph = Math.random() * 6.283, e = vol;
  for (let i = 0; i < n; i++) {
    const tt = i / sr, f = glide > 0 && tt < glide ? f0 * Math.pow(f1 / f0, tt / glide) : f1;
    ph += 2 * Math.PI * f / sr; o[i0 + i] += e * Math.sin(ph); e *= k;
  }
}
// the push of the blast: a sine falling in pitch, gone in dur
function thump(ctx, dest, t, [f0, f1, dur, lv]) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(lv, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
}
// the action of gun w at t: own (full) or another's d m away (fading out at ACT_HEAR)
function action(ctx, dest, w, t, d) {
  const v = VOICE[w]; if (!v || !v.act || d >= ACT_HEAR) return;
  const s = src(ctx, actBuf(ctx, v.act)), g = ctx.createGain(); g.gain.value = ACT_VOL[v.act] * (d < 1 ? 1 : (1 - d / ACT_HEAR) ** 2);
  s.connect(g); g.connect(dest); s.start(t);
}

/* ---------- the echo of the street ----------
   A shot in a town is answered by its houses: the facades near the ear slap it back, each at its own delay (there and
   back, 2d / 340) and side, duller the farther; the farther houses and the yards roll it on for a second or two. The bus
   is one per match: one tap per compass direction (mp.js setRoom finds the walls round the listener four times a
   second: eight rays at the height of the head and one up), and the roll — two responses for the city and the room:
   a scatter of late slaps, then a diffuse tail whose highs die faster than its lows. The long roll swells in a street canyon,
   giving way to the short response indoors. Steps, actions and impacts send less than a shot. */
const BUSES = new WeakMap(), WET = 0.83;
function gunBus(ctx, out) {
  let b = BUSES.get(out); if (b) return b;
  const inp = ctx.createGain(), hp = biquad(ctx, 'highpass', 140, 0, 0.7), taps = [];   // the walls give back little of the lowest boom
  inp.channelCount = 1; inp.channelCountMode = 'explicit';   // reflections have their own stereo directions
  inp.connect(hp);
  for (let i = 0; i < 8; i++) {
    const dl = ctx.createDelay(0.6), f = biquad(ctx, 'lowpass', 3000), g = ctx.createGain(), p = ctx.createStereoPanner();
    dl.delayTime.value = 0.1; g.gain.value = 0; hp.connect(dl); dl.connect(f); f.connect(g); g.connect(p); p.connect(out); taps.push({ dl, f, g, p });
  }
  // Two fixed responses shared by every voice. Only their return levels change at a doorway.
  function response(short) {
    const cv = ctx.createConvolver(), gain = ctx.createGain();
    cv.normalize = false; cv.buffer = cityIR(ctx, short); gain.gain.value = short ? 0 : 0.075;
    hp.connect(cv); cv.connect(gain); gain.connect(out); return gain;
  }
  b = { inp, taps, late: response(false), short: response(true) }; BUSES.set(out, b); return b;
}
function cityIR(ctx, short) {
  const scale = short ? 0.23 : 1;
  const sr = ctx.sampleRate, len = Math.round(sr * 1.7 * scale), buf = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < 24; i++) {   // the scattered slaps of the farther houses: duller, weaker and more smeared the later
      const t = 0.035 + Math.pow(Math.random(), 1.3) * 0.5, a = Math.exp(-t / 0.2) * (0.35 + 0.65 * Math.random()), i0 = Math.round(t * sr * scale), w = Math.round(sr * (0.0006 + t * 0.006) * scale);
      let s = 0; for (let k = 0; k < w * 5 && i0 + k < len; k++) { s += 0.35 * ((Math.random() * 2 - 1) - s); d[i0 + k] += a * Math.exp(-k / w) * s * 3; }
    }
    let lp = 0;
    for (let i = Math.round(0.05 * sr * scale); i < len; i++) {   // the diffuse roll: its one-pole low-pass closes from ~3 kHz to ~300 Hz
      const t = i / (sr * scale), cut = 0.04 + 0.3 * Math.exp(-t / 0.4);
      lp += cut * ((Math.random() * 2 - 1) - lp);
      d[i] += lp * Math.min(1, (t - 0.05) / 0.07) * Math.exp(-t / 0.24) * 0.7;
    }
  }
  let e = 0; for (let c = 0; c < 2; c++) for (const x of buf.getChannelData(c)) e += x * x;
  const k = 1 / Math.sqrt(e / 2 || 1); for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] *= k; }
  return buf;
}
// Keep a tap on its ray. Sorting by distance made two echoes trade sides when passing a doorway.
function setRoom(ctx, out, walls, roof = false) {
  const b = gunBus(ctx, out), n = ctx.currentTime, room = roomProfile(walls, roof);
  b.inside = room.inside;
  const rays = [];
  walls.forEach((w, i) => { rays[w.ray ?? i] = w; });
  b.taps.forEach((tp, i) => {
    const w = rays[i];
    if (!w) { tp.g.gain.setTargetAtTime(0, n, 0.075); return; }
    const d = Math.max(1.2, w.d);
    tp.dl.delayTime.setTargetAtTime(Math.min(0.58, 2 * d / 340), n, 0.08);
    tp.g.gain.setTargetAtTime(room.early * Math.min(0.27, 0.54 / (1 + d / 6)), n, 0.1);
    tp.f.frequency.setTargetAtTime(Math.max(900, 5200 / (1 + d / 40)), n, 0.1);
    tp.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, w.pan)), n, 0.1);
  });
  b.late.gain.setTargetAtTime(room.late, n, 0.2);
  b.short.gain.setTargetAtTime(room.short, n, 0.13);
  return room;
}
// a shot into the echo: its sound (pre-pan) at level lvl
function echo(ctx, out, node, lvl) { const s = ctx.createGain(); s.gain.value = lvl * WET; node.connect(s); s.connect(gunBus(ctx, out).inp); }

// Shape the pressure wave and the outdoor decay independently of the original
// close microphones. A burst tucks the previous tail under the next attack.
// Rate, amount, open-air tail in seconds, emphasis in Hz, dB.
const REPORT = [
  [0.83, 0.51, 0.90, 275, 3], [0.66, 0.63, 1.14, 147, 4], [0.78, 0.70, 1.58, 350, 2],
  [1.32, 0.30, 0.34, 1900, 2], [0.89, 0.38, 0.67, 340, 3], [1.17, 0.64, 0.55, 1720, 3],
  [0.94, 0.60, 0.76, 424, 3], [1.04, 0.44, 0.83, 820, 2], null, [0.6, 0.72, 1.5, 130, 5],
];
function pressure(ctx, out, mix, w, t, k, near, own) {
  const b = gunBus(ctx, out), take = BUF.get('report-' + (Math.random() < 0.5 ? 0 : 1));
  if (!take || !REPORT[w]) return;
  const [rate, level, length, hz, db] = REPORT[w];
  const s = src(ctx, take, rate * k), f = biquad(ctx, 'peaking', hz, db, 0.82), g = ctx.createGain();
  const duration = length * (1 - (b.inside || 0) * 0.87);
  const a = near * level;
  // Indoor reflections come from the room bus, so leave only the first impact.
  g.gain.setValueAtTime(a, t);
  g.gain.setTargetAtTime(0, t + 0.046, duration / 3.8);
  s.connect(f); f.connect(g); g.connect(mix); s.start(t); s.stop(t + duration + 0.14);
  if (!own) return;
  if (b.last && b.last.until > t) {
    b.last.gain.setTargetAtTime(0, t, 0.018);
    b.last.s.stop(t + 0.095);
  }
  b.last = { s, gain: g.gain, until: t + duration };
}

// a shot of weapon w heard d m away from the side pan (d 0: your own), occ 0…1 — a house between it and the ear: near,
// one of the two close recordings in the gun's voice; far, the far recording; between, both. Its echo goes into the bus.
function shotSound(ctx, out, w, vol = 1, d = 0, pan = 0, occ = 0, rear = 0) {
  if (w === 8) return launcherSound(ctx, out, vol, d, pan, occ, rear);
  const v = VOICE[w] || VOICE[0], own = d < 1, t = ctx.currentTime + d / 340, k = 0.975 + Math.random() * 0.05;
  const x = Math.min(1, Math.max(0, (d - 25) / 95));
  // Either microphone alone can carry a shot while the other is downloading.
  const i = Math.random() < 0.5 ? 1 : 2;
  const bn = v.body + '-' + (BUF.has(v.body + '-' + i) ? i : 3 - i);
  const body = BUF.get(bn), far = BUF.get(v.far + '-far');
  if (!body && !far) return false;
  const nearK = far ? Math.cos(x * Math.PI / 2) : 1, farK = body ? Math.sin(x * Math.PI / 2) : 1;
  const mix = ctx.createGain(), air = biquad(ctx, 'lowpass', lpFor(d)); mix.connect(air);
  if (body && nearK > 0.02) {
    pressure(ctx, out, mix, w, t, k, nearK, own);
    const s = src(ctx, body, v.rate * k); let head = s;
    for (const [type, f, gain, q] of v.eq || []) { const b = biquad(ctx, type, f, gain, q); head.connect(b); head = b; }
    const g = ctx.createGain(); g.gain.value = nearK * 0.94; head.connect(g); g.connect(mix); s.start(t);
    const cn = 'ak-' + (1 + (Math.random() * 2 | 0)), cb = v.crack && BUF.get(cn);
    if (cb) {   // the crack's peak onto the body's: wait for it, or skip into it
      const pk = (PEAK.get(bn) || 0) / (v.rate * k), lag = pk - (PEAK.get(cn) || 0) / k, t0 = t + Math.max(0, lag);
      const c = src(ctx, cb, k), hp = biquad(ctx, 'highpass', v.crack[1], 0, 0.7), cg = ctx.createGain();
      cg.gain.setValueAtTime(v.crack[0] * nearK, t0); cg.gain.setTargetAtTime(0, t + pk + 0.006, 0.02);
      c.connect(hp); hp.connect(cg); cg.connect(mix); c.start(t0, Math.max(0, -lag) * k, 0.2);
    }
  }
  if (far && farK > 0.02) { const s = src(ctx, far, (v.farRate || 1) * k), lp = biquad(ctx, 'lowpass', 2600), g = ctx.createGain(); g.gain.value = farK; s.connect(lp); lp.connect(g); g.connect(mix); s.start(t); }
  action(ctx, mix, w, t, d);
  if (own && v.thump) thump(ctx, mix, t, v.thump);
  return voiceOut(ctx, out, air, vol * (0.92 + Math.random() * 0.16), d, pan, occ, v.wet, rear);
}
// the end of a shot's chain: the direct sound (dulled by a house in the way) to its side, and its echo
function voiceOut(ctx, out, air, vol, d, pan, occ, wet = 1, rear = 0) {
  const dir = ctx.createGain(); dir.gain.value = vol * (1 - 0.6 * occ);
  if (occ > 0) { const f = biquad(ctx, 'lowpass', shadow(16000, 450, occ), 0, 0.5); air.connect(f); f.connect(dir); } else air.connect(dir);
  if (d >= 1 && d < 85) position(ctx, out, dir, pan, rear);
  else toOut(ctx, out, dir, pan);
  // Keep the indirect path behind masonry duller and weaker than in the open.
  let reflected = air;
  if (occ > 0) { reflected = biquad(ctx, 'lowpass', shadow(14500, 1400, occ), 0, 0.5); air.connect(reflected); }
  echo(ctx, out, reflected, vol * wet * Math.min(3, 1 + d / 70) * (1 - 0.38 * occ));
  return true;
}
// the RG-6 (weapon 8): no crack of a bullet but the dull 'thoomp' of a 40 mm round pushed out of a short barrel — the
// shotgun's blast pitched far down and muffled, a low push under it, and near by the clack of the drum turning on
function launcherSound(ctx, out, vol = 1, d = 0, pan = 0, occ = 0, rear = 0) {
  const b = BUF.get('sg-' + (1 + Math.floor(Math.random() * 2))); if (!b) return false;
  const t = ctx.currentTime + d / 340, mix = ctx.createGain(), air = biquad(ctx, 'lowpass', Math.min(lpFor(d), 1100)); mix.connect(air);
  const s = src(ctx, b, 0.5 + Math.random() * 0.05), g = ctx.createGain(); g.gain.value = 0.85; s.connect(g); g.connect(mix); s.start(t);
  const r = BUF.get(pick('lowFrequency_explosion', 2));
  if (r) { const s2 = src(ctx, r, 1.6 + Math.random() * 0.2), lp = biquad(ctx, 'lowpass', 240), g2 = ctx.createGain(); g2.gain.value = 0.5; s2.connect(lp); lp.connect(g2); g2.connect(mix); s2.start(t); }
  action(ctx, mix, 8, t, d);
  if (d < 1) thump(ctx, mix, t, VOICE[8].thump);
  return voiceOut(ctx, out, air, vol, d, pan, occ, VOICE[8].wet, rear);
}
// The steel latch and action stay in lockstep with the hands. The lower knock under
// them and the scrape of a glove give each weapon a different apparent mass.
const HARDWARE = { magOut: 0, magIn: 1, bolt: 2, slide: 3, rack: 2, shell: 4, cover: 1, belt: 0, draw: 3 };
const HAND_RATE = [0.92, 0.88, 0.81, 1.27, 0.74, 1.1, 0.97, 1.04, 0.72];
function handSound(ctx, out, kind, vol = 0.5, d = 0, pan = 0, w = 0, blocked = false) {
  if (!ACT[kind] || vol < 0.01) return false;
  const rate = (HAND_RATE[w] || 1) * (0.96 + Math.random() * 0.08);
  const local = d === 0, delay = d / 340, gain = vol * (1 - 0.62 * blocked);
  const lp = shadow(Math.min(lpFor(d), 11500 * rate), 720, blocked);
  const side = local ? (kind === 'magOut' ? -0.15 : kind === 'magIn' ? -0.09 : 0.1) : pan;
  const steel = BUF.get('hardware-' + HARDWARE[kind]);
  pl(ctx, out, actBuf(ctx, kind), { vol: gain * (steel ? 0.26 : 0.36), pan: side, send: 0.19, lp, rate, delay });
  if (d > 12 || blocked > 0.64 || kind === 'dry') return true;
  if (steel) {
    const at = { magIn: 0.078, bolt: 0.012, shell: 0.072, cover: 0.13, draw: 0.075 }[kind] || 0;
    pl(ctx, out, steel, { vol: gain * (kind === 'draw' ? 0.2 : 0.48), rate, pan: side, send: 0.14, lp, delay: delay + at / rate });
  }
  if (local) brush(ctx, out, gain * 0.32, kind === 'draw' || kind === 'magOut' ? 0.25 : 0.13, side, 0, 1300);
  return true;
}

// The irregular grit of the existing tyre recording, isolated in a moving band:
// a short brush of cloth, a longer zip or the pull of a strap. Pick a fresh grain
// inside the clean part of the recording on every gesture.
function brush(ctx, out, gain, length, pan, delay, hz) {
  const grit = BUF.get('car-gravel'), buf = grit || noise(ctx);
  const s = src(ctx, buf, 0.69 + Math.random() * 0.48), f = biquad(ctx, 'bandpass', hz, 0, 0.62);
  const t = ctx.currentTime + delay, g = ctx.createGain(), peak = grit ? gain : gain * 0.21;
  const zip = length > 0.3, pull = hz > 2000;
  f.frequency.setValueAtTime(hz * (pull ? 0.8 : 1.1), t);
  f.frequency.exponentialRampToValueAtTime(hz * (zip ? 1.65 : pull ? 1.2 : 0.72), t + length);
  // A zip catches on successive teeth. A short grab catches once, then slips.
  const grains = zip ? 17 : Math.ceil(length * 20);
  g.gain.setValueAtTime(0, t);
  for (let i = 0; i < grains; i++) {
    const k = (i + 0.5) / grains, at = t + k * length;
    const strength = peak * Math.sin(Math.PI * k) * (0.55 + Math.random() * 0.55);
    g.gain.linearRampToValueAtTime(strength, at);
    g.gain.linearRampToValueAtTime(strength * (zip ? 0.12 : 0.42), at + 0.42 * length / grains);
  }
  g.gain.linearRampToValueAtTime(0, t + length);
  s.connect(f); f.connect(g); toOut(ctx, out, g, pan);
  s.start(t, buf.duration * (0.21 + Math.random() * 0.44)); s.stop(t + length);
}

// The map and the pack both rustle. Paper buckles in irregular clusters along
// two creases. The slider crosses evenly spaced teeth, accelerating in the middle.
// Render each pattern once, then vary its speed and layer fresh cloth underneath.
const folds = new Map();
function foldSound(ctx, out, kind) {
  const paper = kind === 'fold' || kind === 'unfold', open = kind === 'unfold' || kind === 'unzip';
  const length = paper ? (open ? 0.32 : 0.24) : (open ? 0.255 : 0.195);
  let buf = folds.get(kind);
  if (!buf) {
    const sr = ctx.sampleRate;
    buf = ctx.createBuffer(1, Math.ceil((length + 0.1) * sr), sr);
    const samples = buf.getChannelData(0);
    if (paper) {
      for (const k of [0, 0.52]) {
        const t = length * k, bright = open === (k > 0);
        band(samples, sr, t, 0.18, bright ? 970 : 530, 0.85, 0.64, 0.025);
        for (let i = 0; i < 24; i++) {
          const x = Math.random(), f = (bright ? 3200 : 1850) * (0.65 + Math.random());
          band(samples, sr, t + length * x * 0.48, 0.008 + Math.random() * 0.023, f, 1.1, 0.1 + 0.32 * (1 - x), 0.0007);
        }
      }
    } else {
      for (let i = 0; i < 38; i++) {
        const x = (i + Math.random() * 0.25) / 38, k = Math.sin(Math.PI * x);
        const t = length * (x + 0.064 * Math.sin(2 * Math.PI * x));
        band(samples, sr, t, 0.013, 1200 + 1750 * (open ? x : 1 - x), 1.9, 0.28 + 0.55 * k, 0.00035);
      }
    }
    folds.set(kind, buf);
  }
  pl(ctx, out, buf, { vol: paper ? 0.39 : 0.32, rate: 0.94 + Math.random() * 0.12, pan: open ? -0.15 : 0.13 });
}

// Local inventory/gesture sounds. The latch, zip and ring occupy slightly different
// positions on the player. No world echo or remote event for a private interaction.
function kitSound(ctx, out, kind) {
  const cloth = (gain, length, side, hz, delay = 0) => brush(ctx, out, gain, length, side, delay, hz);
  const touch = (family, vol, rate, lp, delay, pan = 0, cut = 0.085) => {
    const clip = BUF.get(pick(FAM['debris-' + family])) || actBuf(ctx, family === 'soft' ? 'pad' : 'dry');
    pl(ctx, out, clip, { vol, rate: rate * (0.945 + Math.random() * 0.11), lp, delay, pan, cut, attack: 0.0007 });
  };
  switch (kind) {
    case 'unfold': case 'fold':
      foldSound(ctx, out, kind); cloth(0.115, 0.17, kind === 'unfold' ? 0.25 : -0.2, 1950, 0.045); break;
    case 'unzip': case 'zip': {
      const open = kind === 'unzip';
      foldSound(ctx, out, kind); cloth(0.14, 0.23, -0.13, 930);
      touch('metal', 0.075, open ? 1.71 : 1.24, 4300, open ? 0 : 0.195, -0.2, 0.064);
      if (!open) touch('soft', 0.072, 0.76, 860, 0.22, -0.11, 0.12);
      break;
    }
    case 'crouch': cloth(0.19, 0.21, -0.16, 980); touch('soft', 0.065, 0.67, 730, 0.114, 0.09, 0.12); break;
    case 'stand': cloth(0.23, 0.165, 0.13, 1680); cloth(0.16, 0.15, -0.1, 2250, 0.067);
      touch('soft', 0.047, 1.07, 1270, 0.024, -0.09); break;
    case 'jump': case 'wetJump':
      if (kind === 'wetJump') waterSound(ctx, out, 0.31, 0, -0.09, false, 0.36);
      else touch('soft', 0.135, 0.82, 1250, 0, -0.08, 0.12);
      cloth(0.19, 0.185, 0.11, 1810, 0.021); touch('metal', 0.051, 1.14, 3300, 0.094, -0.16); break;
    case 'brace':   // two palms arrive slightly apart
      touch('soft', 0.138, 1.18, 1940, 0, -0.32); touch('soft', 0.103, 0.89, 1430, 0.053, 0.29);
      cloth(0.185, 0.22, -0.14, 1490, 0.032); break;
    case 'haul': cloth(0.24, 0.29, -0.22, 850); cloth(0.14, 0.21, 0.19, 2170, 0.074);
      touch('soft', 0.109, 0.78, 960, 0.14, 0.12, 0.13); break;
    case 'rail': touch('metal', 0.126, 0.88, 3350, 0, -0.26, 0.145); cloth(0.145, 0.15, -0.2, 1430);
      touch('metal', 0.074, 1.18, 2150, 0.082, 0.28, 0.11); break;
    case 'pushOff': cloth(0.16, 0.2, 0.21, 1990); touch('metal', 0.12, 0.83, 4800, 0.026, -0.18, 0.18); break;
    case 'submerge': waterSound(ctx, out, 0.2, 0, 0, false, 1); cloth(0.115, 0.18, 0.14, 780); break;
    case 'drain':
      waterSound(ctx, out, 0.28, 0, -0.1);
      cloth(0.19, 0.23, 0.17, 1430);
      for (let i = 0; i < 5; i++) noisePlay(ctx, out, { type: 'bandpass', freq: 2100 + Math.random() * 2400,
        q: 3, vol: 0.135 - i * 0.019, dur: 0.041, attack: 0.002, delay: 0.11 + 0.017 * i * i + Math.random() * 0.04, pan: i % 2 ? 0.25 : -0.25 });
      break;
    case 'lower': cloth(0.126, 0.165, 0.17, 890); touch('soft', 0.078, 0.9, 1190, 0.088, 0.09); break;
    case 'zoomIn': case 'zoomOut':
      pl(ctx, out, actBuf(ctx, 'dry'), { vol: 0.125, rate: kind === 'zoomIn' ? 1.28 : 0.94, lp: 5450, pan: -0.07, cut: 0.044 });
      cloth(0.084, 0.059, -0.13, 1860); break;
    case 'windUp': cloth(0.25, 0.25, 0.27, 1540); cloth(0.12, 0.135, -0.2, 890, 0.04); break;
    case 'stow': cloth(0.175, 0.22, -0.2, 1070); touch('soft', 0.102, 0.9, 870, 0.122, -0.19);
      touch('metal', 0.062, 1.53, 3400, 0.149, -0.19); break;
    case 'sling': cloth(0.105, 0.23, -0.22, 1250); touch('metal', 0.047, 1.54, 3900, 0.13, 0.17); break;
    case 'settle': cloth(0.08, 0.19, 0.21, 740); touch('soft', 0.083, 0.72, 610, 0.061);
      touch('metal', 0.033, 1.24, 3050, 0.129, 0.14); break;
    case 'shoulder': cloth(0.071, 0.1, 0.13, 1210); touch('soft', 0.077, 0.76, 860, 0.063, 0.12); break;
    case 'grab': cloth(0.22, 0.25, -0.27, 1350); touch('soft', 0.105, 0.87, 870, 0.1, -0.18); break;
    case 'pin':   // pull, then two brief contacts of the ring
      cloth(0.13, 0.085, -0.19, 3400);
      pl(ctx, out, actBuf(ctx, 'slide'), { vol: 0.147, rate: 1.42, pan: -0.19, cut: 0.091 });
      touch('metal', 0.092, 2.05, 9600, 0.051, -0.18, 0.058);
      touch('metal', 0.047, 1.81, 8500, 0.084, -0.21, 0.048); break;
    case 'ready': pl(ctx, out, actBuf(ctx, 'dry'), { vol: 0.138, rate: 0.79 });
      touch('metal', 0.075, 1.56, 4900, 0.028); break;
    case 'throw': cloth(0.28, 0.24, 0.19, 2100); touch('metal', 0.1, 1.24, 4800, 0.043, 0.21); break;
    case 'empty': touch('wood', 0.11, 0.67, 1200, 0); touch('wood', 0.08, 0.59, 950, 0.071); break;
    case 'attach': touch('metal', 0.096, 1.38, 5100, 0);
      pl(ctx, out, actBuf(ctx, 'cycle'), { vol: 0.132, rate: 0.71, delay: 0.047 }); break;
    case 'detach': touch('metal', 0.11, 1.14, 4200, 0); cloth(0.17, 0.15, -0.14, 1900, 0.03); break;
    case 'pick': cloth(0.18, 0.17, -0.13, 1650); touch('soft', 0.154, 0.92, 1450, 0.09);
      touch('metal', 0.051, 1.25, 4400, 0.121); break;
    case 'bag': cloth(0.24, 0.32, -0.23, 2350); touch('metal', 0.081, 1.16, 3200, 0.018, -0.22);
      touch('soft', 0.14, 0.86, 830, 0.245, -0.1); break;
    case 'knifeOut':   // the snap of the sheath, the steel sliding out of it
      cloth(0.12, 0.13, 0.2, 1300); touch('soft', 0.09, 1.3, 2100, 0, 0.2, 0.06);
      whoosh(ctx, out, { vol: 0.1, dur: 0.17, from: 3600, to: 7400, q: 5, delay: 0.03, pan: 0.2, peak: 0.75 });
      touch('metal', 0.075, 2.3, 11000, 0.17, 0.18, 0.12); break;
    case 'knifeIn':
      whoosh(ctx, out, { vol: 0.07, dur: 0.12, from: 6400, to: 3000, q: 5, pan: 0.2, peak: 0.3 });
      touch('soft', 0.12, 1.1, 1500, 0.11, 0.2, 0.08); cloth(0.1, 0.12, 0.2, 1100, 0.08); break;
    case 'torch':   // the rubber button of the flashlight
      pl(ctx, out, actBuf(ctx, 'dry'), { vol: 0.12, rate: 1.7, lp: 6200, pan: -0.12, cut: 0.03 });
      pl(ctx, out, actBuf(ctx, 'dry'), { vol: 0.07, rate: 1.35, lp: 4200, pan: -0.12, cut: 0.03, delay: 0.055 }); break;
    case 'med':   // tear the wrapper and press the dressing
      cloth(0.27, 0.19, -0.21, 3200); cloth(0.21, 0.29, 0.1, 1740, 0.126);
      touch('soft', 0.13, 1.03, 1250, 0.214, 0.08); break;
  }
}

// A centred confirmation independent of the actual impact heard in the world.
// A pellet cluster should give one contact, without swallowing its head or kill accent.
const feedback = new WeakMap();
function hitCue(ctx, out, head, kill) {
  const t = ctx.currentTime, rank = kill ? 2 : head ? 1 : 0, last = feedback.get(ctx);
  if (last && t - last.t < 0.048 && rank <= last.rank) return;
  feedback.set(ctx, { t, rank });
  const click = (kind, vol, rate, lp, delay, cut) => pl(ctx, out, actBuf(ctx, kind), { vol, rate, lp, delay, cut });
  if (!last || t - last.t >= 0.048) click('dry', 0.21, 0.83, 4800, 0, 0.052);
  if (head) click('cycle', 0.235, 1.24, 8400, 0.009, 0.075);
  if (kill) {
    snd(ctx, out, 'car-door-close', { vol: 0.128, rate: 1.51, lp: 970, delay: 0.014, cut: 0.135 });
    click('belt', 0.29, 1.18, 4600, 0.061, 0.133);
  }
}
// the breath behind a scope: drawn in and held, let out, or gasped for
function breathSound(ctx, out, kind, vol = 0.4) {
  const puffs = kind === 'in' ? [[0, 1500, 0.42, 0.2, 0.3]] : kind === 'out' ? [[0, 900, 0.6, 0.12, 0.3]] : [[0, 1000, 0.45, 0.06, 0.55], [0.55, 1500, 0.4, 0.18, 0.4], [1.05, 900, 0.6, 0.12, 0.4]];
  for (const [delay, freq, dur, attack, k] of puffs) noisePlay(ctx, out, { type: 'bandpass', freq, q: 0.9, vol: vol * k * 0.3, dur, attack, delay });
}
// a bullet thrown off a hard face: the recorded ricochet, its pitch falling away
function ricoSound(ctx, out, vol = 0.5, d = 0, pan = 0) {
  return snd(ctx, out, 'ricochet', { vol, pan, lp: lpFor(d), delay: d / 340, rate: 0.8 + Math.random() * 0.45 });
}
// The crack is fixed at the nearest point of the trajectory. The wake sweeps
// in the direction of travel, growing duller and weaker as it recedes.
function crackSound(ctx, out, pass, blocked = false) {
  const { at, lead, tail, shock, pan, start, end, level, high } = pass;
  if (level <= 0) return;
  const clip = shock && BUF.get('crack-' + (1 + Math.floor(Math.random() * 2)));
  if (clip) pl(ctx, out, clip, { vol: level * (blocked ? 0.21 : 0.9), pan, delay: at,
    lp: blocked ? 820 : 14500, rate: 0.94 + Math.random() * 0.14, send: 0.12 });
  if (blocked && clip) return;
  const t = ctx.currentTime + at, source = src(ctx, noise(ctx)), g = ctx.createGain();
  const bright = blocked ? 650 : high, band = biquad(ctx, 'bandpass', bright, 0, shock ? 1.15 : 2);
  const p = ctx.createStereoPanner(), peak = level * (blocked ? 0.11 : clip ? 0.39 : 0.78);
  const crest = t + (shock ? 0.0015 : 0.005);
  p.pan.setValueAtTime(start, t - lead); p.pan.linearRampToValueAtTime(pan, crest);
  p.pan.linearRampToValueAtTime(end, t + tail * 0.72);
  band.frequency.setValueAtTime(bright, t - lead);
  band.frequency.exponentialRampToValueAtTime(bright * 0.85, crest);
  band.frequency.exponentialRampToValueAtTime(bright * 0.26, t + tail);
  g.gain.setValueAtTime(0, t - lead); g.gain.linearRampToValueAtTime(peak, crest);
  g.gain.exponentialRampToValueAtTime(Math.max(0.000001, peak * 0.004), t + tail);
  g.gain.linearRampToValueAtTime(0, t + tail + 0.003);
  source.connect(band); band.connect(g); g.connect(p); p.connect(out);
  source.start(t - lead, Math.random()); source.stop(t + tail + 0.004);
}
// a hit: kind 'body' | 'head' | 'wall' | 'ground' | 'metal' (a car); mat tells what the bullet met — 'wood', 'stone', 'concrete',
// 'metal' for a wall, 'grass' or 'road' for the ground: the recorded thud gets a layer of the debris of that material
function hitSound(ctx, out, kind, vol = 1, d = 0, pan = 0, mat = '') {
  let played = false;
  if (kind === 'body') played = snd(ctx, out, 'hit-body-' + (1 + Math.floor(Math.random() * 4)), { vol, pan, lp: lpFor(d), delay: d / 340, rate: 0.92 + Math.random() * 0.16 });
  else if (kind === 'head') played = snd(ctx, out, 'hit-head', { vol, pan, lp: lpFor(d), delay: d / 340, rate: 0.95 + Math.random() * 0.1 });
  else if (kind === 'ground') {
    played = snd(ctx, out, 'hit-ground', { vol, pan, send: mat === 'road' ? 0.24 : 0.07, lp: lpFor(d), delay: d / 340, rate: 0.9 + Math.random() * 0.2 });
    if (mat === 'grass') snd(ctx, out, pick(FAM['debris-soft']), { vol: vol * 0.5, pan, lp: 1200, delay: d / 340 + 0.01, rate: 0.9 + Math.random() * 0.2 });
    else if (mat === 'road') snd(ctx, out, pick(FAM['debris-concrete']), { vol: vol * 0.35, pan, lp: lpFor(d), delay: d / 340 + 0.01, rate: 0.95 + Math.random() * 0.15 });
  } else if (kind === 'metal') {   // a bullet into a car: the ring of sheet metal. Only a confirmed ricochet gets a whistle.
    const dl = d / 340;
    played = snd(ctx, out, pick(FAM['debris-metal']), { vol: vol * 1.2, pan, send: 0.3, lp: lpFor(d), delay: dl, rate: 0.85 + Math.random() * 0.4 });
    snd(ctx, out, pick(FAM['debris-metal']), { vol: vol * 0.7, pan, lp: lpFor(d), delay: dl + 0.035, rate: 1.2 + Math.random() * 0.5 });
    snd(ctx, out, 'hit-wall-' + (1 + Math.floor(Math.random() * 3)), { vol: vol * 0.35, pan, lp: Math.min(900, lpFor(d)), delay: dl, rate: 0.8 });
  } else {
    played = snd(ctx, out, 'hit-wall-' + (1 + Math.floor(Math.random() * 3)), { vol, pan, send: 0.3, lp: lpFor(d), delay: d / 340, rate: 0.9 + Math.random() * 0.2 });
    const fam = FAM['debris-' + (mat || 'concrete')] || FAM['debris-concrete'];
    snd(ctx, out, pick(fam), { vol: vol * 0.55, pan, lp: lpFor(d), delay: d / 340 + 0.015, rate: 0.9 + Math.random() * 0.2 });
  }
  return played;
}
// A boot rolls from heel to toe. A softer second contact follows the strike more
// quickly at a sprint; close by, a short slice of grit brushes under the sole.
const STEP = {
  concrete: { lp: 2700, rate: 0.96, toe: 'debris-concrete', amount: 0.26, scuff: 0.36 },
  grass:    { lp: 2050, rate: 0.90, toe: 'debris-soft',     amount: 0.12, scuff: 0.68 },
  wood:     { lp: 1900, rate: 0.83, toe: 'debris-wood',     amount: 0.53, scuff: 0.21 },
  tile:     { lp: 4600, rate: 1.08, toe: 'debris-concrete', amount: 0.33, scuff: 0.17 },
};
const previous = new Map();
function nextStep(fam, count = 5, first = 0) {
  const last = previous.get(fam + first);
  let i = Math.floor(Math.random() * (last == null ? count : count - 1));
  if (last != null && i >= last) i++;
  previous.set(fam + first, i);
  return BUF.get(fam + (fam === 'boots' ? '-' : '_00') + (first + i));
}
let sole = 1;
function stepSound(ctx, out, surf = 'concrete', vol = 0.1, pan = 0, low = false, run = false, d = 0, behind = 0, rear = 0) {
  const grass = surf === 'grass', boot = nextStep('boots', 7, grass ? 7 : 0);
  const heel = nextStep(FAM[grass ? 'step-grass' : 'step-concrete']);
  if (!heel && !boot) return false;
  const mat = STEP[surf] || STEP.concrete, delay = d / 340, rate = mat.rate * (0.94 + Math.random() * 0.12);
  const lp = shadow(Math.min(lpFor(d), low ? 940 : mat.lp), 520, behind);
  if (!d && !low) { sole *= -1; pan = sole * 0.085; }
  // The heel carries weight, the textured sole identifies the ground. Keep the
  // close details out of the way of a distant step behind several walls.
  const pace = rate * (low ? 0.77 : run ? 1.08 : 1);
  if (boot) pl(ctx, out, boot, {
    vol: vol * (grass ? 0.66 : 0.93), pan, delay, rate: pace, rear, spatial: d > 0 && d < 26,
    lp: shadow(Math.min(lpFor(d), low ? 1550 : mat.lp * (grass ? 3.3 : 2.4)), 530, behind),
    send: 0.26, cut: run ? 0.276 : 0.42,
  });
  if (heel) pl(ctx, out, heel, { vol: vol * (boot ? (low ? 0.92 : 0.55) : 1), pan, delay, lp, attack: 0.0014, rate: pace, send: 0.21 });
  if (d > 22 || behind > 0.45) return true;
  const roll = low ? 0.028 : (run ? 0.034 : 0.052) + Math.random() * 0.017;
  const toe = nextStep(FAM[mat.toe]);
  if (toe) pl(ctx, out, toe, { vol: vol * mat.amount, pan, delay: delay + roll, lp, attack: 0.002, rate: rate * (low ? 0.72 : 1.13) });
  const grit = BUF.get('car-gravel');
  if (!boot && grit && d < 11) {
    // Two swells of the same friction: the sole settling, then fabric and loose grit as the foot lifts.
    const t = ctx.currentTime + delay, end = t + (low ? 0.29 : run ? 0.215 : 0.255);
    const s = src(ctx, grit, 0.72 + Math.random() * 0.52), g = ctx.createGain();
    const f = biquad(ctx, 'bandpass', surf === 'grass' ? 2350 : 1320, 0, 0.72);
    const peak = vol * mat.scuff * (1 - d / 11);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.014);
    g.gain.linearRampToValueAtTime(peak * 0.28, t + roll);
    g.gain.linearRampToValueAtTime(peak * (run ? 0.86 : 0.57), t + roll + 0.044);
    f.frequency.setValueAtTime(f.frequency.value, t + roll); f.frequency.exponentialRampToValueAtTime(710, end);
    g.gain.linearRampToValueAtTime(0, end);
    s.connect(f); f.connect(g); toOut(ctx, out, g, pan);
    s.start(t, grit.duration * (0.25 + 0.46 * Math.random())); s.stop(end);
  }
  return true;
}
// The slap of a sole on a shallow puddle, then the short wash past its edges.
// The step still supplies the weight. Keep the fine returning drops close by.
export function wetStepSound(ctx, out, vol, k, d, pan, behind, rear) {
  const delay = d / 340, gain = vol * Math.sqrt(k), lp = shadow(Math.min(lpFor(d), 8700), 520, behind);
  const wash = snd(ctx, out, 'river', { vol: gain * 1.7, pan, rear, spatial: d > 0 && d < 22, lp,
    offset: 2.45 + Math.random() * 3.2, rate: 1.51 - 0.43 * k + Math.random() * 0.25,
    delay: delay + 0.012, attack: 0.014, cut: 0.12 + 0.19 * k, send: 0.12 });
  noisePlay(ctx, out, { type: 'bandpass', freq: Math.min(lp, 1150 + 850 * Math.random()), q: 0.72,
    vol: gain * (wash ? 0.69 : 1), dur: 0.108 + 0.08 * k, attack: 0.004, delay, pan });
  if (d > 12 || behind > 0.35) return;
  for (let i = 0; i < Math.round(k * 3); i++) {
    noisePlay(ctx, out, { type: 'bandpass', freq: Math.min(lp, 2400 + 2700 * Math.random()), q: 3.2,
      vol: gain * (0.12 + Math.random() * 0.16), dur: 0.045, attack: 0.002, delay: delay + 0.09 + k * (0.12 + Math.random() * 0.23),
      pan: pan + (Math.random() - 0.5) * 0.25 });
  }
}
// a hand or a boot on a steel rung of a fire ladder: a short ring of metal, brighter than a hit; d the distance
function rungSound(ctx, out, vol = 0.1, d = 0, pan = 0, occ = 0) {
  return snd(ctx, out, pick(FAM['debris-metal']), { vol: vol * (1 - 0.62 * occ), pan, send: 0.25, lp: shadow(lpFor(d) * 0.45, 600, occ), delay: d / 340, rate: 1.25 + Math.random() * 0.35 });
}
// the explosion of a grenade: the crunch of the blast and the low rumble under it, duller and later with distance; then the
// slap of its echo off the houses around and, near enough, the earth (surf 'ground') or the grit of the road or the roof
// ('road', 'roof') it threw up pattering back down; a burst in the air ('air') throws nothing up
function boomSound(ctx, out, vol = 1, d = 0, pan = 0, surf = 'ground', occ = 0) {
  const delay = d / 340, lp = shadow(9800 / (1 + d * 0.041), 470, occ);
  const wet = surf === 'water', blast = BUF.get('blast');
  if (blast) {
    pl(ctx, out, blast, { vol: vol * (wet ? 0.72 : 0.96), pan, lp: wet ? 390 : lp, delay,
      rate: (wet ? 0.74 : 0.91) + Math.random() * 0.17, send: wet ? 0.1 : 0.55,
      cut: wet ? 1.55 : 4.7 - 2.8 * (gunBus(ctx, out).inside || 0) });
  }
  if (surf === 'water') {   // under water: the crunch dulled by the water over it, the thump, then the column falling back
    if (!snd(ctx, out, pick('explosionCrunch', 4), { vol: vol * (blast ? 0.14 : 0.55), pan, lp: Math.min(lp, 650), delay, rate: 0.7 + Math.random() * 0.1 }) && !blast) return false;
    snd(ctx, out, pick('lowFrequency_explosion', 2), { vol: vol * (blast ? 0.35 : 0.8), pan, lp: 260, delay: delay + 0.01, rate: 0.85 + Math.random() * 0.1 });
    try {
      noisePlay(ctx, out, { type: 'lowpass', freq: Math.min(2600, lpFor(d)), q: 0.4, vol: vol * 0.5, dur: 1.9, attack: 0.35, delay: delay + 0.1, pan });   // the spray up and down
      for (let i = 0; i < 14; i++) noisePlay(ctx, out, { type: 'bandpass', freq: 900 + Math.random() * 2600, q: 1.6, vol: vol * 0.18 * Math.random(), dur: 0.05 + Math.random() * 0.06, attack: 0.004, delay: delay + 0.9 + Math.random() * 1.6, pan: pan + (Math.random() - 0.5) * 0.6 });   // the rain of drops
    } catch (e) {}
    return true;
  }
  if (!snd(ctx, out, pick('explosionCrunch', 4), { vol: vol * (blast ? 0.22 : 0.78), pan, lp, delay, send: 0.4,
    rate: 0.9 + Math.random() * 0.15, cut: blast ? 0.41 : 0 }) && !blast) return false;
  snd(ctx, out, pick('lowFrequency_explosion', 2), { vol: vol * (blast ? 0.27 : 0.55), pan, lp: 240, delay: delay + 0.02, rate: 0.9 + Math.random() * 0.1 });
  if (d < 70 && surf !== 'air') {
    const fam = FAM[surf === 'ground' ? 'debris-soft' : 'debris-stone'];
    for (let i = 0, n = 3 + Math.floor(Math.random() * 3); i < n; i++)
      snd(ctx, out, pick(fam), { vol: vol * 0.14 * (1 - d / 70) * (0.5 + Math.random() * 0.5), pan: pan + (Math.random() - 0.5) * 0.5, lp, delay: delay + 0.5 + Math.random() * 1.1, rate: 0.8 + Math.random() * 0.4 });
  }
  return true;
}
/* a bay of a fence gives way to a car (src/world/fence-fall.js): boards crack and clatter down one after another, sheet and
   bars ring and boom, a mesh jangles off its posts, thin concrete breaks up. o: vol, pan, lp */
const CRASH = { wood: ['debris-wood', 'debris-wood', 7, 0.8], metal: ['debris-metal', 'debris-soft', 4, 0.7], mesh: ['debris-metal', 'debris-metal', 6, 1.35], conc: ['debris-concrete', 'debris-stone', 6, 0.7] };
function fenceCrash(ctx, out, mat, { vol = 0.6, pan = 0, lp = 14000 } = {}) {
  const [a, b, n, rate] = CRASH[mat] || CRASH.wood, r = (x, y) => x + Math.random() * (y - x);
  snd(ctx, out, pick(FAM[a]), { vol, pan, lp, delay: 0, rate: rate * r(0.7, 0.85) });
  snd(ctx, out, pick(FAM[b]), { vol: vol * 0.8, pan, lp, delay: 0.015, rate: rate * r(0.55, 0.7) });
  snd(ctx, out, pick(FAM['debris-soft']), { vol: vol * 0.7, pan, lp: Math.min(lp, 900), delay: 0, rate: r(0.6, 0.75) });   // the weight of it
  for (let i = 0; i < n; i++) snd(ctx, out, pick(FAM[i % 3 ? a : b]), { vol: vol * r(0.12, 0.4) * (1 - i / n * 0.5), pan: Math.max(-1, Math.min(1, pan + r(-0.25, 0.25))), lp: lp * r(0.5, 1), delay: r(0.06, 0.2) + i * r(0.05, 0.13), rate: rate * r(0.9, 1.4) });
}
// a grenade touching down: the clink of its body on what it met — a dull tick and a thud on the earth, a sharper ring on
// a roof or a wall. vol carries the impact speed and the distance; the sound arrives at the speed of sound (d / 340).
// A fence (kind 'fence') sounds by mat (src/world/fence-shots.mjs NADE_MAT): a knock on concrete and brick, a hollow
// knock on boards, the ring of a sheet or of bars as a wall's, the rattle of a wire mesh, the rustle of a hedge.
function nadeBounce(ctx, out, kind = 'ground', vol = 1, d = 0, pan = 0, mat = null) {
  const delay = d / 340, lp = lpFor(d);
  if (kind === 'body') {   // a player: a dull thud of the body, no ring of metal
    const played = snd(ctx, out, pick(FAM['debris-soft']), { vol: vol * 0.9, pan, lp: Math.min(lp, 900), delay, rate: 0.6 + Math.random() * 0.15 });
    snd(ctx, out, pick(FAM['debris-concrete']), { vol: vol * 0.25, pan, lp: Math.min(lp, 1500), delay: delay + 0.01, rate: 0.9 + Math.random() * 0.2 });
    return played;
  }
  if (kind === 'fence' && mat === 'hedge') return snd(ctx, out, pick(FAM['debris-soft']), { vol: vol * 0.55, pan, lp: Math.min(lp, 2200), delay, rate: 1.15 + Math.random() * 0.3 });   // the leaves
  if (kind === 'fence' && mat === 'mesh') {   // the wire: a jangle of the mesh along the touch
    const played = snd(ctx, out, pick(FAM['debris-metal']), { vol: vol * 0.55, pan, lp, delay, rate: 1.5 + Math.random() * 0.3 });
    for (let i = 1; i < 3; i++) snd(ctx, out, pick(FAM['debris-metal']), { vol: vol * 0.3 / i, pan, lp: Math.min(lp, 5000), delay: delay + 0.04 * i + Math.random() * 0.03, rate: 1.7 + Math.random() * 0.4 });
    return played;
  }
  if (kind === 'fence' && mat === 'wood') {   // the boards, the pickets: a hollow knock
    const played = snd(ctx, out, pick(FAM['debris-wood']), { vol: vol * 0.9, pan, lp, delay, rate: 0.95 + Math.random() * 0.25 });
    snd(ctx, out, pick(FAM['debris-soft']), { vol: vol * 0.3, pan, lp: Math.min(lp, 1500), delay: delay + 0.01, rate: 0.8 + Math.random() * 0.2 });
    return played;
  }
  if (kind === 'fence' && (mat === 'conc' || mat === 'brick')) {   // concrete, brick, stone: a hard knock, no ring
    const played = snd(ctx, out, pick(FAM['debris-stone']), { vol: vol * 0.8, pan, lp, delay, rate: (mat === 'brick' ? 0.9 : 1) + Math.random() * 0.25 });
    snd(ctx, out, pick(FAM['debris-concrete']), { vol: vol * 0.5, pan, lp: Math.min(lp, 3000), delay: delay + 0.008, rate: 1 + Math.random() * 0.2 });
    return played;
  }
  const metal = kind !== 'ground';
  let played = snd(ctx, out, pick(FAM[metal ? 'debris-metal' : 'debris-concrete']), { vol: vol * (metal ? 1 : 0.7), pan, lp, delay, rate: (metal ? 1.1 : 0.85) + Math.random() * 0.3 });
  snd(ctx, out, pick(FAM[metal ? 'debris-stone' : 'debris-soft']), { vol: vol * 0.5, pan, lp: Math.min(lp, metal ? 4000 : 1200), delay: delay + 0.012, rate: 0.8 + Math.random() * 0.2 });
  if (metal && Math.random() < 0.5) snd(ctx, out, pick(FAM['debris-metal']), { vol: vol * 0.4, pan, lp, delay: delay + 0.05, rate: 1.4 + Math.random() * 0.4 });
  return played;
}
// Draw short swells from the bubbly part of the river loop. The slowest
// playback and longest release belong to a plunge or a deep stroke.
function wash(ctx, out, vol, d, pan, depth) {
  return snd(ctx, out, 'river', { vol, pan, delay: d / 340, offset: 2.45 + Math.random() * 3.2,
    rate: 1.24 - 0.55 * depth + Math.random() * 0.21, lp: Math.min(lpFor(d), 9200 - 4800 * depth),
    attack: 0.009 + 0.03 * depth, cut: 0.24 + 0.52 * depth, send: 0.11 });
}
// A plunge: a short hollow impact, spray and the wash falling back.
function splashSound(ctx, out, vol = 0.5, d = 0, pan = 0) {
  try {
    if (wash(ctx, out, vol * 1.12, d, pan, 0.9)) vol *= 0.51;
    const t = ctx.currentTime + d / 340, lp = lpFor(d), f0 = 520 + Math.random() * 220;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, t + 0.02); o.frequency.exponentialRampToValueAtTime(f0 * 0.32, t + 0.14);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.002, vol * 0.35), t + 0.03); g.gain.exponentialRampToValueAtTime(0.0006, t + 0.18);
    let tail = g;
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); tail = p; }
    o.connect(g); tail.connect(out); o.start(t); o.stop(t + 0.22);
    noisePlay(ctx, out, { type: 'bandpass', freq: Math.min(lp, 1700), q: 0.7, vol: vol * 0.5, dur: 0.28, attack: 0.004, delay: d / 340, pan });   // the slap
    for (let i = 0, n = 2 + Math.floor(vol * 6); i < n; i++) noisePlay(ctx, out, { type: 'bandpass', freq: Math.min(lp, 2200 + Math.random() * 2600), q: 2, vol: vol * 0.12 * Math.random(), dur: 0.03 + Math.random() * 0.03, attack: 0.003, delay: d / 340 + 0.25 + Math.random() * 0.6, pan });   // the drops
  } catch (e) {}
}
// a wheel into a puddle (src/game/car-splash.mjs), k: how hard, 0…1 — the slap of the tread, the sheet of water torn open along the car, the drops that come down
function puddleSound(ctx, out, vol, k, d = 0, pan = 0, dull = 0) {
  try {
    const lp = lpFor(d) * (1 - 0.8 * dull), at = d / 340;
    wash(ctx, out, vol * (0.35 + 0.5 * k), d, pan, 0.55 - 0.45 * k + 0.4 * dull);
    noisePlay(ctx, out, { type: 'lowpass', freq: Math.min(lp, 260 + 260 * k), q: 0.7, vol: vol * (0.35 + 0.5 * k), dur: 0.16, attack: 0.006, delay: at, pan });
    noisePlay(ctx, out, { type: 'bandpass', freq: Math.min(lp, 1300 + 1700 * k), q: 0.6, vol: vol * (0.2 + 0.45 * k), dur: 0.24 + 0.3 * k, attack: 0.02, delay: at + 0.01, pan });
    for (let i = 0, n = 1 + Math.floor(5 * k); i < n; i++) noisePlay(ctx, out, { type: 'bandpass', freq: Math.min(lp, 2400 + Math.random() * 2800), q: 2.4, vol: vol * 0.1 * (0.4 + Math.random()), dur: 0.03 + Math.random() * 0.04, attack: 0.003, delay: at + 0.3 + Math.random() * (0.3 + 0.5 * k), pan });
  } catch (e) {}
}
// the water round a body moving in it (src/game/player.js, mp.js ownSteps and remoteSteps): swim — one stroke of the
// arms, the swell of the water pushed and its wash back, a drop or two off the hand; otherwise a step in the shallows,
// the slosh of a leg through the water (deep: how deep, 0…1, the deeper the duller and slower).
function waterSound(ctx, out, vol = 0.2, d = 0, pan = 0, swim = false, deep = 0) {
  try {
    const lp = lpFor(d), at = d / 340;
    if (wash(ctx, out, vol * 1.31, d, pan, swim ? 1 : deep)) vol *= 0.63;
    if (swim) {
      noisePlay(ctx, out, { type: 'bandpass', freq: Math.min(lp, 520 + Math.random() * 160), q: 0.9, vol: vol * 0.55, dur: 0.55, attack: 0.16, delay: at, pan });   // the pull
      noisePlay(ctx, out, { type: 'bandpass', freq: Math.min(lp, 1300 + Math.random() * 500), q: 1.2, vol: vol * 0.3, dur: 0.32, attack: 0.05, delay: at + 0.3, pan });   // the wash
      for (let i = 0, n = 1 + Math.floor(Math.random() * 2); i < n; i++) noisePlay(ctx, out, { type: 'bandpass', freq: Math.min(lp, 2400 + Math.random() * 2400), q: 3, vol: vol * 0.1 * (0.5 + Math.random()), dur: 0.035, attack: 0.003, delay: at + 0.45 + Math.random() * 0.35, pan });
      return;
    }
    const f = 900 - 420 * deep + Math.random() * 200;
    noisePlay(ctx, out, { type: 'bandpass', freq: Math.min(lp, f), q: 0.8, vol: vol * (0.45 + 0.3 * deep), dur: 0.22 + 0.2 * deep, attack: 0.02 + 0.05 * deep, delay: at, pan });
    noisePlay(ctx, out, { type: 'bandpass', freq: Math.min(lp, 2000 + Math.random() * 1500), q: 1.5, vol: vol * 0.15, dur: 0.08, attack: 0.004, delay: at + 0.06, pan });
  } catch (e) {}
}
// Each physical bounce triggers just one impact. A soft surface swallows the ring.
function shellTink(ctx, out, vol = 0.2, d = 0, pan = 0, hard = true) {
  try {
    if (snd(ctx, out, 'hardware-' + (5 + Math.floor(Math.random() * 3)), {
      vol: vol * (hard ? 0.73 : 0.24), pan, delay: d / 340, send: hard ? 0.16 : 0.03,
      rate: (hard ? 0.93 : 0.71) + Math.random() * 0.19, lp: hard ? lpFor(d) : 1050,
    })) return;
    const t = ctx.currentTime + d / 340, f0 = (hard ? 2400 : 1400) * (0.9 + Math.random() * 0.25);
    const g = ctx.createGain(); g.gain.setValueAtTime(Math.max(0.001, vol), t); g.gain.exponentialRampToValueAtTime(0.0008, t + (hard ? 0.11 : 0.06));
    let tail = g;
    if (pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); tail = p; }
    tail.connect(out); echo(ctx, out, g, 0.22);
    for (const [m, a, dur] of [[1, 1, hard ? 0.09 : 0.05], [2.71, 0.45, hard ? 0.06 : 0.035], [4.85, 0.22, hard ? 0.04 : 0.025]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * m * (0.98 + Math.random() * 0.04);
      const og = ctx.createGain(); og.gain.setValueAtTime(a, t); og.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.02);
    }
  } catch (e) {}
}
// the voices of the special grenades: no recording of them exists in the sets, so these are always synthesised —
// one shared noise buffer, filtered and enveloped. The smoke canister pops and hisses, the napalm roars and crackles.
let NOISE = null;
function noise(ctx) {
  if (!NOISE) { NOISE = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return NOISE;
}
// breaking glass (glass-sound.mjs renders the takes): kind 'crack' a bullet through a pane that holds, 'break' the pane comes
// down, 'blast' several at once, 'tink' a piece on the ground, 'step' the glass under a boot
function glassSound(ctx, out, kind, vol = 1, d = 0, pan = 0, occ = 0) {
  const n = GLASS_N.get(kind);
  return !!n && snd(ctx, out, 'glass-' + kind + '-' + Math.floor(Math.random() * n), { vol, pan, send: 0.23, lp: shadow(lpFor(d), 610, occ), delay: d / 340, rate: 0.88 + Math.random() * 0.26 });
}
// air cut by something quick: noise in a narrow band that slides from one pitch to the other, loudest at `peak` of its length
function whoosh(ctx, out, { vol, dur, from, to, q = 1.6, delay = 0, pan = 0, peak = 0.45 }) {
  const s = src(ctx, noise(ctx)), t = ctx.currentTime + delay, f = biquad(ctx, 'bandpass', from, 0, q), g = ctx.createGain(), p = ctx.createStereoPanner(); s.loop = true;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + dur * peak); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  p.pan.value = Math.max(-1, Math.min(1, pan)); s.connect(f); f.connect(g); g.connect(p); p.connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
// the knife: 'slash' and 'stab' — the swing through the air; 'flesh' — the blade in a body
function swingSound(ctx, out, kind, vol = 1, d = 0, pan = 0) {
  const k = 0.93 + Math.random() * 0.14, v = vol / (1 + d * 0.12);
  if (kind === 'slash') { whoosh(ctx, out, { vol: 0.62 * v, dur: 0.2 * k, from: 700 * k, to: 2300 * k, pan, peak: 0.5 }); whoosh(ctx, out, { vol: 0.16 * v, dur: 0.14, from: 3200, to: 6800 * k, q: 3, delay: 0.035, pan, peak: 0.5 }); }
  else if (kind === 'stab') { whoosh(ctx, out, { vol: 0.5 * v, dur: 0.26 * k, from: 420 * k, to: 1500 * k, pan, peak: 0.68 }); whoosh(ctx, out, { vol: 0.1 * v, dur: 0.12, from: 2600, to: 5200 * k, q: 3, delay: 0.12, pan, peak: 0.6 }); }
  else { whoosh(ctx, out, { vol: 0.55 * v, dur: 0.13 * k, from: 2600 * k, to: 520, q: 1.1, delay: d / 340, pan, peak: 0.12 }); snd(ctx, out, pick(FAM['debris-soft']), { vol: 0.5 * v, rate: 0.72 * k, lp: 1500, pan, delay: d / 340 }); }
}
function noisePlay(ctx, out, o) {
  const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = o.type || 'lowpass'; f.frequency.value = o.freq; f.Q.value = o.q ?? 0.8;
  const g = ctx.createGain(), t = ctx.currentTime + (o.delay ?? 0);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.001, o.vol), t + (o.attack ?? 0.03)); g.gain.exponentialRampToValueAtTime(0.0008, t + o.dur);
  let tail = g;
  if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); tail = p; }
  s.connect(f); f.connect(g); tail.connect(out); s.start(t); s.stop(t + o.dur + 0.05);
}
// the smoke canister burning: the pop of its igniter, then the hiss of the jet — hard for the first second and a half,
// then steady and sputtering a little until the filler is spent (burnS seconds after it lit), with a short tail. age:
// how long it has burnt already (a screen found burning on joining). The loudness by distance and the side are the
// caller's, every frame (mp.js zoneSounds): the knobs pos (gain) and pan; stop() cuts it short, until is when it is over
function smokeHiss(ctx, out, burnS, age = 0) {
  try {
    const t = ctx.currentTime, end = Math.max(0.2, burnS - age), src = [];
    const pos = ctx.createGain(), pan = ctx.createStereoPanner(); pos.gain.value = 0; pos.connect(pan); pan.connect(out);
    const band = (type, freq, q) => {
      const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0.0001; s.connect(f); f.connect(g); g.connect(pos); s.start(t, Math.random() * 1.5); src.push(s);
      return { f, g };
    };
    const env = (g, peak, sus) => {
      g.gain.setValueAtTime(0.0001, t);
      if (age < 1.5) { g.gain.exponentialRampToValueAtTime(peak, t + 0.15); g.gain.setTargetAtTime(sus, t + Math.max(0.2, 1.5 - age), 0.5); }
      else g.gain.exponentialRampToValueAtTime(sus, t + 0.4);
      g.gain.setTargetAtTime(0.0001, t + end, 0.6);
    };
    const jet = band('bandpass', 2500, 0.6), air = band('highpass', 5400, 0.7), rum = band('lowpass', 420, 0.8);
    env(jet.g, 0.55, 0.24); env(air.g, 0.2, 0.08); env(rum.g, 0.3, 0.12);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5 + Math.random() * 4; lg.gain.value = 320;   // the sputter: the jet's pitch wobbles
    lfo.connect(lg); lg.connect(jet.f.frequency); lfo.start(t); src.push(lfo);
    if (age < 0.3) {   // the igniter: a dull pop and a click
      const s = ctx.createBufferSource(); s.buffer = noise(ctx); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      s.connect(f); f.connect(g); g.connect(pos); s.start(t); s.stop(t + 0.2);
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(600, t + 0.03);
      og.gain.setValueAtTime(0.25, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.04); o.connect(og); og.connect(pos); o.start(t); o.stop(t + 0.06);
    }
    const stopAt = t + end + 3; for (const s of src) s.stop(stopAt);
    return {
      pos, pan, until: performance.now() + (end + 3) * 1000,
      stop() { try { const n = ctx.currentTime; pos.gain.cancelScheduledValues(n); pos.gain.setTargetAtTime(0, n, 0.08); for (const s of src) s.stop(n + 0.5); } catch (e) {} }
    };
  } catch (e) { return null; }
}
// the napalm bursting: a low roar with a whoosh, then the crackle of the patch catching
function fireSound(ctx, out, vol = 1, d = 0, pan = 0) {
  try {
    const dl = d / 340;
    noisePlay(ctx, out, { type: 'lowpass', freq: 700, vol: vol * 0.8, dur: 1.4, attack: 0.04, delay: dl, pan });
    noisePlay(ctx, out, { type: 'bandpass', freq: 1600, q: 0.5, vol: vol * 0.4, dur: 0.7, attack: 0.02, delay: dl, pan });
    for (let i = 0; i < 6; i++) noisePlay(ctx, out, { type: 'highpass', freq: 2600, vol: vol * 0.22 * (0.5 + Math.random() * 0.5), dur: 0.05, attack: 0.004, delay: dl + 0.15 + Math.random() * 1.1, pan: pan + (Math.random() - 0.5) * 0.4 });
  } catch (e) {}
}
// the napalm's patch burning (mp.js zoneSoundTick drives it every frame): a low roar of the flames that breathes, a
// softer rush over it and the hiss of the burning filler, and the dry crackle of it — pops the caller throws in by the
// heat (pop). The loudness by distance and the heat, and the side, are the caller's: level(v, pan, k) sets them; the
// roar opens up (its filter rises) with the heat k. stop() fades it out.
function fireBed(ctx, out) {
  try {
    const t = ctx.currentTime, src = [];
    const pos = ctx.createGain(), pan = ctx.createStereoPanner(); pos.gain.value = 0; pos.connect(pan); pan.connect(out);
    const band = (type, freq, q, vol) => {
      const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(pos); s.start(t, Math.random() * 1.5); src.push(s);
      return { f, g };
    };
    const roar = band('lowpass', 260, 0.9, 0.9), rush = band('bandpass', 850, 0.55, 0.32), hiss = band('highpass', 3600, 0.6, 0.06);
    // the flames breathe: two slow wobbles of the roar's loudness that never quite repeat
    for (const [hz, amt] of [[0.7 + Math.random() * 0.4, 0.28], [2.3 + Math.random() * 0.8, 0.16]]) {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = hz; og.gain.value = amt; o.connect(og); og.connect(roar.g.gain); o.start(t); src.push(o);
    }
    return {
      pos, pan,
      level(v, p, k) { const n = ctx.currentTime; pos.gain.setTargetAtTime(v, n, 0.1); pan.pan.setTargetAtTime(p, n, 0.1); roar.f.frequency.setTargetAtTime(180 + 260 * k, n, 0.2); rush.g.gain.setTargetAtTime(0.12 + 0.3 * k, n, 0.2); },
      pop(vol) { noisePlay(ctx, pos, { type: 'bandpass', freq: 1400 + Math.random() * 3200, q: 1.3, vol: vol * (0.35 + Math.random() * 0.5), dur: 0.025 + Math.random() * 0.05, attack: 0.002 }); },
      stop() { try { const n = ctx.currentTime; pos.gain.cancelScheduledValues(n); pos.gain.setTargetAtTime(0, n, 0.25); for (const s of src) s.stop(n + 1.5); } catch (e) {} }
    };
  } catch (e) { return null; }
}
// the smoke putting the napalm out: the hiss of the quenched fire, a sizzle that dies down, a few last pops
function steamHiss(ctx, out, vol = 1, pan = 0) {
  try {
    noisePlay(ctx, out, { type: 'highpass', freq: 2400, q: 0.5, vol: vol * 0.45, dur: 1.3, attack: 0.04, pan });
    noisePlay(ctx, out, { type: 'bandpass', freq: 5200, q: 0.8, vol: vol * 0.25, dur: 0.8, attack: 0.02, pan });
    for (let i = 0; i < 4; i++) noisePlay(ctx, out, { type: 'bandpass', freq: 1800 + Math.random() * 2400, q: 1.4, vol: vol * 0.2 * Math.random(), dur: 0.04, attack: 0.003, delay: 0.1 + Math.random() * 0.8, pan });
  } catch (e) {}
}
// the crackle of the fire round you (the hurt of the napalm): a few dry pops at the ear
function burnSound(ctx, out, vol = 1) {
  try { for (let i = 0, n = 3 + (Math.random() * 3 | 0); i < n; i++) noisePlay(ctx, out, { type: 'bandpass', freq: 1800 + Math.random() * 2600, q: 1.2, vol: vol * 0.3 * (0.4 + Math.random() * 0.6), dur: 0.04 + Math.random() * 0.05, attack: 0.003, delay: Math.random() * 0.3 }); } catch (e) {}
}
// the voice of the storm (src/game/storm.js, storm-fx.js): the thunder, the burn outside the safe circle, the arcs
// over the ground and the hum of the wall. No recording of them exists in the sets, so these are always synthesised.
// the thunder of a bolt d metres away (src/game/storm-fx.js): it comes at the speed of sound (capped, so a far one
// still answers its flash), and the air takes the highs off with the distance. Close by the channel cracks — a hard
// broadband snap and the tearing of its forks — then the boom; from afar only the roll, the farther parts of the
// channel arriving later and duller, each lump of it from a slightly other side.
function thunderSound(ctx, out, vol = 1, d = 0, pan = 0) {
  try {
    const dl = Math.min(3.5, d / 340), near = Math.max(0, 1 - d / 650), air = 1 / (1 + d / 900);
    if (near > 0) {
      noisePlay(ctx, out, { type: 'highpass', freq: 900, q: 0.5, vol: vol * near * 0.95, dur: 0.16, attack: 0.002, delay: dl, pan });
      for (let i = 0; i < 6; i++) noisePlay(ctx, out, { type: 'bandpass', freq: 700 + Math.random() * 2600, q: 0.9, vol: vol * near * (0.5 - i * 0.06), dur: 0.06 + Math.random() * 0.08, attack: 0.003, delay: dl + 0.03 + i * (0.03 + Math.random() * 0.05), pan: Math.max(-1, Math.min(1, pan * (0.7 + Math.random() * 0.6))) });
    }
    noisePlay(ctx, out, { type: 'lowpass', freq: 110 + 90 * air, vol: vol * (0.5 + 0.45 * near), dur: 1.2, attack: 0.012 + 0.06 * (1 - near), delay: dl + 0.02, pan });
    for (let i = 0; i < 4; i++) noisePlay(ctx, out, { type: 'lowpass', freq: (90 + Math.random() * 240) * (0.45 + 0.55 * air), q: 0.6, vol: vol * (0.5 - i * 0.08), dur: 1.5 + Math.random() * 1.8, attack: 0.15 + Math.random() * 0.4, delay: dl + 0.2 + i * (0.35 + Math.random() * 0.5), pan: pan * (1 - i * 0.2) });
  } catch (e) {}
}
// the burn of the storm outside the circle (mp.js, on the server's 'hit' from the storm)
function stormZap(ctx, out, vol = 1) {
  try {
    noisePlay(ctx, out, { type: 'bandpass', freq: 2600, q: 1.4, vol: vol * 0.35, dur: 0.09, attack: 0.004 });
    noisePlay(ctx, out, { type: 'highpass', freq: 4200, vol: vol * 0.2, dur: 0.05, attack: 0.002, delay: 0.02 });
  } catch (e) {}
}
// an arc crawling over the ground (storm-fx.js): a handful of dry clicks in a tenth of a second, the hiss under them
function arcCrackle(ctx, out, vol = 1, pan = 0) {
  try {
    const n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) noisePlay(ctx, out, { type: 'bandpass', freq: 2200 + Math.random() * 4500, q: 2.2, vol: vol * (0.25 + Math.random() * 0.3), dur: 0.012 + Math.random() * 0.02, attack: 0.001, delay: Math.random() * 0.12, pan });
    noisePlay(ctx, out, { type: 'highpass', freq: 5200, vol: vol * 0.12, dur: 0.14, attack: 0.01, pan });
  } catch (e) {}
}
// the hum of the storm's wall (storm-fx.js), on while you are near it or in it: a low drone of mains hum with a slow
// beat, a rumble of wind and an electric hiss that wanders in pitch. The caller sets it every frame: the loudness, the
// side and how bright it is (bright 0: only the drone and the rumble get through, far from the wall; 1: right at it)
function stormBed(ctx, out) {
  const t = ctx.currentTime, src = [];
  const pos = ctx.createGain(), pan = ctx.createStereoPanner(), tone = ctx.createBiquadFilter();
  pos.gain.value = 0; tone.type = 'lowpass'; tone.frequency.value = 600; tone.Q.value = 0.5;
  tone.connect(pos); pos.connect(pan); pan.connect(out);
  const band = (type, freq, q, gain) => {
    const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain; s.connect(f); f.connect(g); g.connect(tone); s.start(t, Math.random() * 1.5); src.push(s);
    return f;
  };
  band('lowpass', 260, 0.7, 0.55);   // the wind of the storm
  const hiss = band('bandpass', 1900, 0.7, 0.16);   // the electric hiss
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.35; lg.gain.value = 700; lfo.connect(lg); lg.connect(hiss.frequency); lfo.start(t); src.push(lfo);
  const hum = ctx.createGain(); hum.gain.value = 0.07; hum.connect(tone);
  for (const f of [50, 50.6, 100.3]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(hum); o.start(t); src.push(o); }
  const trem = ctx.createOscillator(), tg = ctx.createGain(); trem.frequency.value = 6.5; tg.gain.value = 0.035; trem.connect(tg); tg.connect(hum.gain); trem.start(t); src.push(trem);
  return {
    set(vol, side, bright) {
      const n = ctx.currentTime;
      pos.gain.setTargetAtTime(Math.max(0, vol), n, 0.25);
      pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, side)), n, 0.2);
      tone.frequency.setTargetAtTime(500 + 7000 * bright * bright, n, 0.3);
    },
    stop() { try { const n = ctx.currentTime; pos.gain.cancelScheduledValues(n); pos.gain.setTargetAtTime(0, n, 0.3); for (const s of src) s.stop(n + 1.5); } catch (e) {} },
  };
}
// the church bell of the «Царь горы» (src/game/holy.js): a bronze bell is not a harmonic tone — its partials are
// inharmonic (hum, prime, a minor tierce, quint, nominal and the higher ranks), each dying at its own rate, and the
// clapper strikes a short bright transient. Two slightly detuned oscillators per partial give the slow beat of real
// bronze. f0 is the strike note (one per temple); the bell is heard only near Church Hill — the volume falls with
// distance and fades out to silence at BELL_R (the hill is 260 m across its middle, so anyone on it hears all four
// temples), the air dulls the highs, and the sound arrives at the speed of sound. No recording exists in the sets:
// this is always synthesised.
const BELL_R = 500;
function bellSound(ctx, out, f0 = 220, vol = 1, d = 0, pan = 0, delay = 0) {
  if (d >= BELL_R) return;
  try {
    const t = ctx.currentTime + delay + d / 340;
    const v = vol * 1.15 / (1 + d * 0.004) * (1 - (d / BELL_R) ** 2);
    const head = ctx.createGain(); head.gain.value = 1;
    const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = Math.min(16000, 9000 / (1 + d * 0.01));
    const pn = ctx.createStereoPanner(); pn.pan.value = Math.max(-1, Math.min(1, pan));
    head.connect(flt); flt.connect(pn); pn.connect(out);
    // [ratio to the strike note, amplitude, decay seconds]
    const PART = [[0.5, 0.5, 7], [1, 1, 5], [1.19, 0.55, 3.5], [1.5, 0.4, 3], [2, 0.5, 2.2], [2.51, 0.25, 1.6], [3.01, 0.18, 1.2], [4.16, 0.1, 0.9], [5.43, 0.06, 0.6]];
    for (const [r, a, dec] of PART) for (const det of [-0.35, 0.35]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * r + det;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * a * 0.5), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g); g.connect(head); o.start(t); o.stop(t + dec + 0.1);
    }
    const n = ctx.createBufferSource(); n.buffer = noise(ctx);
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = f0 * 8; nf.Q.value = 1.2;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(v * 0.5, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    n.connect(nf); nf.connect(ng); ng.connect(head); n.start(t); n.stop(t + 0.08);
  } catch (e) {}
}
// the protective dome of the «Штурм Динабурга» (src/game/siege.js): no recording of an energy shield exists, so
// these are always synthesised. The rise is a swelling hum that opens into the air as the plates assemble; the fall
// draws air in, cracks at the crown and sends a roll of thunder and a shower of glass down the shell. The
// hit is a short electric slap. The dome is heard across the whole city: the volume never falls
// below a third, the air dulls the highs, and the sound arrives at the speed of sound (capped so the far side still
// hears it within a couple of seconds).
// a short tone: an oscillator through its own gain, panned, from t for dur seconds, decaying from vol
function tone(ctx, out, { type = 'sine', f0, f1 = f0, t, dur, vol, attack = 0.004, pan = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  p.pan.value = Math.max(-1, Math.min(1, pan));
  o.connect(g); g.connect(p); p.connect(out); o.start(t); o.stop(t + dur + 0.05);
}
/* The siege dome's rise, on the timeline of src/game/siege-dome.js (≈4.5 s): the fuse of light running round the foot
   (a thump and a crackle racing away), the ribs zipping up the meridians to the crown and its star (a bright ting at
   1.5 s), the cascade of the plates locking from the foot up (clicks climbing in pitch over a drone that opens up),
   and the shell closing (a deep thoom and a shimmering chord). */
function domeUpSound(ctx, out, vol = 1, d = 0, pan = 0) {
  try {
    const dl = Math.min(2, d / 340), t = ctx.currentTime + dl, v = vol * Math.max(0.3, 1.1 / (1 + d * 0.004)), air = Math.min(14000, 9000 / (1 + d * 0.01));
    const sp = x => Math.max(-1, Math.min(1, pan + x));
    // the fuse (0–0.7 s)
    noisePlay(ctx, out, { type: 'lowpass', freq: 120, vol: v * 0.55, dur: 0.6, attack: 0.01, delay: dl, pan });
    noisePlay(ctx, out, { type: 'bandpass', freq: 2600, q: 1.4, vol: v * 0.12, dur: 0.75, attack: 0.05, delay: dl, pan: sp(-0.4) });
    noisePlay(ctx, out, { type: 'bandpass', freq: 3100, q: 1.4, vol: v * 0.12, dur: 0.75, attack: 0.05, delay: dl, pan: sp(0.4) });
    // the ribs (0.35–1.5 s) and the star at the crown
    const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = air; rf.connect(out);
    for (const det of [0, 4]) tone(ctx, rf, { type: 'sawtooth', f0: 180 + det, f1: 1300 + det * 3, t: t + 0.35, dur: 1.15, vol: v * 0.07, attack: 0.9, pan });
    tone(ctx, rf, { f0: 1760, t: t + 1.5, dur: 1.4, vol: v * 0.12, pan });
    tone(ctx, rf, { f0: 2637, t: t + 1.5, dur: 1.0, vol: v * 0.07, pan });
    // the drone under the assembly (1.2–4.4 s): a chord that opens up as the shell grows
    const df = ctx.createBiquadFilter(); df.type = 'lowpass'; df.frequency.setValueAtTime(200, t + 1.1); df.frequency.exponentialRampToValueAtTime(Math.min(4200, air), t + 4.3);
    const dg = ctx.createGain(); dg.gain.setValueAtTime(0.0001, t + 1.1); dg.gain.exponentialRampToValueAtTime(v * 0.3, t + 2.0); dg.gain.setValueAtTime(v * 0.3, t + 4.2); dg.gain.exponentialRampToValueAtTime(0.0001, t + 4.9);
    df.connect(dg); dg.connect(out);
    for (const [f0, a] of [[55, 0.5], [82.6, 0.3], [110.4, 0.22]]) { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t + 1.1); o.frequency.exponentialRampToValueAtTime(f0 * 2, t + 4.3); og.gain.value = a; o.connect(og); og.connect(df); o.start(t + 1.1); o.stop(t + 5); }
    // the plates locking, from the foot up: the clicks follow the front (t0 + span·h^0.9) and climb in pitch
    for (let i = 0; i < 46; i++) {
      const h = Math.random(), tt = t + 1.2 + 2.8 * Math.pow(h, 0.9) + Math.random() * 0.25, p2 = sp((Math.random() - 0.5) * 1.2);
      noisePlay(ctx, out, { type: 'bandpass', freq: 1400 + h * 3200, q: 3, vol: v * (0.05 + Math.random() * 0.05), dur: 0.035, attack: 0.001, delay: tt - ctx.currentTime, pan: p2 });
      tone(ctx, out, { f0: 700 + h * 1800, t: tt, dur: 0.07, vol: v * 0.025, pan: p2 });
    }
    // the shell closed (≈4.4 s): the thoom and the shimmer
    const tc = t + 4.4;
    noisePlay(ctx, out, { type: 'lowpass', freq: 110, vol: v * 0.7, dur: 1.2, attack: 0.012, delay: tc - ctx.currentTime, pan });
    tone(ctx, out, { f0: 62, f1: 40, t: tc, dur: 1.4, vol: v * 0.5, attack: 0.02, pan });
    for (const [f, a] of [[220, 0.05], [330.5, 0.04], [440.8, 0.035], [661, 0.025]]) tone(ctx, rf, { f0: f, t: tc + 0.05, dur: 2.6, vol: v * a, attack: 0.25, pan });
  } catch (e) {}
}
/* The fall: air rushes in along the ribs, cuts out just before the crown opens (0.85 s), then rolls away in
   stereo with the pressure wave. The glass breaks in bursts, with the last pieces ringing over the ramparts.
   d is measured from the edge of the field so both sides hear the break on the flash. */
function domeDownSound(ctx, out, vol = 1, d = 0, pan = 0) {
  try {
    const dl = Math.min(2.5, d / 340), t = ctx.currentTime + dl, crack = dl + 0.85, hit = ctx.currentTime + crack;
    const v = vol * Math.max(0.3, 1 / (1 + d * 0.004)), sp = x => Math.max(-1, Math.min(1, pan * 0.58 + x));
    const air = biquad(ctx, 'lowpass', Math.max(1500, 13000 / (1 + d * 0.01)));
    air.connect(out);
    // Two short, muffled reflections. A single pair for the whole field, no feedback loop.
    for (const [lag, side] of [[0.134, -0.75], [0.287, 0.75]]) {
      const echo = ctx.createDelay(), g = ctx.createGain();
      echo.delayTime.value = lag; g.gain.value = 0.23;
      air.connect(echo); echo.connect(biquad(ctx, 'lowpass', 2400)).connect(g); toOut(ctx, out, g, side);
    }
    const rush = (at, peak, end, from, to, gain, side) => {
      const s = src(ctx, noise(ctx)), band = biquad(ctx, 'bandpass', from, 0, 0.8), g = ctx.createGain();
      band.frequency.setValueAtTime(from, at); band.frequency.exponentialRampToValueAtTime(to, end);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v * gain, peak); g.gain.exponentialRampToValueAtTime(0.0001, end);
      s.connect(band); band.connect(g); toOut(ctx, air, g, sp(side));
      s.loop = true; s.start(at, Math.random() * 1.8); s.stop(end);
    };
    for (const side of [-1, 1]) {
      rush(t, hit - 0.13, hit - 0.045, 120, 3100, 0.31, side * 0.7);
      rush(hit, hit + 0.04, hit + 3.8, 320, 38, 1.15, side * 0.46);
      rush(hit + 0.05, hit + 0.46, hit + 3.3, 3200, 240, 0.16, side);
      rush(hit + 0.56, hit + 1.65, hit + 5.7, 1360, 125, 0.065, side * 0.82);
      tone(ctx, air, { f0: 82 + side, f1: 124, t, dur: 0.8, vol: v * 0.13, attack: 0.72, pan: sp(side * 0.5) });
    }
    // A hard attack and a longer sub under it, followed by the foot of the shield discharging.
    noisePlay(ctx, air, { type: 'highpass', freq: 3300, vol: v * 0.45, dur: 0.56, attack: 0.002, delay: crack, pan: sp(0) });
    tone(ctx, air, { f0: 138, f1: 38, t: hit, dur: 0.36, vol: v * 0.45, pan: sp(0) });
    tone(ctx, air, { f0: 60, f1: 26, t: hit, dur: 3.3, vol: v * 0.67, attack: 0.035, pan: sp(0) });
    rush(hit + 1.08, hit + 1.34, hit + 3.9, 250, 48, 0.8, 0);
    tone(ctx, air, { f0: 82, f1: 38, t: hit + 1.21, dur: 2.8, vol: v * 0.19, attack: 0.13, pan: sp(0) });
    // Detuned partials linger after the impact. Short sprays of chips punctuate the falling veil.
    for (const f of [293.66, 440, 881, 1322]) for (const side of [-1, 1]) {
      tone(ctx, air, { f0: f + side * 1.7, f1: f * 0.986, t: hit + 0.03, dur: 6.7, vol: v * 0.028, attack: 0.24, pan: sp(side * 0.75) });
    }
    for (let i = 0; i < 36; i++) {
      const age = Math.random() ** 2 * 4.85, side = sp(Math.random() * 2 - 1), f = 2300 + Math.random() * 4600;
      const gain = v / (1 + age * 1.6);
      noisePlay(ctx, air, { type: 'bandpass', freq: f, q: 1.3, vol: gain * 0.38, dur: 0.11, attack: 0.001, delay: crack + age, pan: side });
      tone(ctx, air, { f0: f, t: hit + age, dur: 0.31 + Math.random() * 0.55, vol: gain * 0.047, pan: side });
    }
  } catch (e) {}
}
// a bullet or a body on the field: the electric slap, the zap falling away and the ring of the plate it struck
function domeHitSound(ctx, out, vol = 1, pan = 0) {
  try {
    noisePlay(ctx, out, { type: 'bandpass', freq: 2400 + Math.random() * 900, q: 1.6, vol: vol * 0.3, dur: 0.07, attack: 0.002, pan });
    const t = ctx.currentTime;
    tone(ctx, out, { f0: 820, f1: 240, t, dur: 0.1, vol: vol * 0.12, attack: 0.002, pan });
    const f = 380 + Math.random() * 260;
    tone(ctx, out, { f0: f, t, dur: 0.55, vol: vol * 0.045, attack: 0.003, pan });
    tone(ctx, out, { f0: f * 2.76, t, dur: 0.3, vol: vol * 0.025, attack: 0.003, pan });
  } catch (e) {}
}
/* The hum of the field while the dome stands: a low electric chord that breathes, a thin crackle over it. The caller
   sets its loudness, side and overload every frame (src/game/siege-dome.js: loud by the glass, faint across the
   fortress); in the overload it climbs and quickens. stop() lets it die. */
function domeHum(ctx, out) {
  const t = ctx.currentTime, src = [];
  const pos = ctx.createGain(), pan = ctx.createStereoPanner(), tone2 = ctx.createBiquadFilter();
  pos.gain.value = 0; tone2.type = 'lowpass'; tone2.frequency.value = 700; tone2.Q.value = 0.7;
  tone2.connect(pos); pos.connect(pan); pan.connect(out);
  const hum = ctx.createGain(); hum.gain.value = 0.14; hum.connect(tone2);
  const oscs = [];
  for (const [f, type, a] of [[55, 'sawtooth', 0.45], [55.35, 'sawtooth', 0.45], [110.2, 'triangle', 0.35], [165.4, 'sine', 0.22]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.value = a; o.connect(g); g.connect(hum); o.start(t); src.push(o); oscs.push([o, f]);
  }
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.6; lg.gain.value = 0.04; lfo.connect(lg); lg.connect(hum.gain); lfo.start(t); src.push(lfo);
  const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true;
  const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 3200; nf.Q.value = 1.2;
  const ng = ctx.createGain(); ng.gain.value = 0.035; s.connect(nf); nf.connect(ng); ng.connect(tone2); s.start(t, Math.random()); src.push(s);
  const nl = ctx.createOscillator(), nlg = ctx.createGain(); nl.frequency.value = 0.3; nlg.gain.value = 900; nl.connect(nlg); nlg.connect(nf.frequency); nl.start(t); src.push(nl);
  return {
    set(vol, side, over = 0) {
      const n = ctx.currentTime;
      pos.gain.setTargetAtTime(Math.max(0, vol), n, 0.15);
      pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, side)), n, 0.2);
      tone2.frequency.setTargetAtTime(700 + 5000 * over * over, n, 0.08);
      lfo.frequency.setTargetAtTime(0.6 + 30 * over, n, 0.08);
      for (const [o, f] of oscs) o.frequency.setTargetAtTime(f * (1 + 3 * over * over), n, 0.1);
    },
    stop() { try { const n = ctx.currentTime; pos.gain.cancelScheduledValues(n); pos.gain.setTargetAtTime(0, n, 0.12); for (const x of src) x.stop(n + 0.8); } catch (e) {} },
  };
}
/* The FPV kamikaze drone of the «Горячие небеса» raid (src/game/drones.js): the angry whine of four small motors on
   three-blade props. Each motor is a sawtooth a few per cent off the others (they beat as the flight controller trims
   them), the blades' pass is a harder buzz an octave and a fifth up, and the prop wash a band of noise; the lot through
   a band that opens as the drone comes close. set(vol, pan, rate, bright): rate scales the pitch — the throttle of a dive
   and the Doppler of the flight past (drones.js works them out) —, bright opens the band (close by, nothing between). */
function droneBuzz(ctx, out) {
  try {
    const t = ctx.currentTime, src = [], f0 = 205 + Math.random() * 45;
    const pos = ctx.createGain(), pan = ctx.createStereoPanner(), band = ctx.createBiquadFilter();
    pos.gain.value = 0; band.type = 'lowpass'; band.frequency.value = 900; band.Q.value = 0.9;
    band.connect(pos); pos.connect(pan); pan.connect(out);
    const mix = ctx.createGain(); mix.gain.value = 0.2; mix.connect(band);
    const oscs = [];
    for (const [k, type, a] of [[1, 'sawtooth', 0.5], [1.017, 'sawtooth', 0.45], [0.986, 'sawtooth', 0.45], [1.031, 'sawtooth', 0.4], [3.02, 'square', 0.12], [2.97, 'square', 0.1]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f0 * k; g.gain.value = a; o.connect(g); g.connect(mix); o.start(t); src.push(o); oscs.push([o, k]);
    }
    const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = 0.8;
    const ng = ctx.createGain(); ng.gain.value = 0.05; s.connect(nf); nf.connect(ng); ng.connect(band); s.start(t, Math.random()); src.push(s);
    const wob = ctx.createOscillator(), wg = ctx.createGain(); wob.frequency.value = 7 + Math.random() * 4; wg.gain.value = 0.035; wob.connect(wg); wg.connect(mix.gain); wob.start(t); src.push(wob);   // the trim's flutter
    return {
      set(vol, side, rate, bright) {
        const n = ctx.currentTime;
        pos.gain.setTargetAtTime(Math.max(0, vol), n, 0.08);
        pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, side)), n, 0.08);
        band.frequency.setTargetAtTime(900 + 5600 * bright * bright, n, 0.1);
        for (const [o, k] of oscs) o.frequency.setTargetAtTime(f0 * k * rate, n, 0.06);
        nf.frequency.setTargetAtTime(2600 * rate, n, 0.1);
      },
      stop() { try { const n = ctx.currentTime; pos.gain.cancelScheduledValues(n); pos.gain.setTargetAtTime(0, n, 0.05); for (const x of src) x.stop(n + 0.4); } catch (e) {} },
    };
  } catch (e) { return null; }
}
/* The air-raid siren of the warning (drones.js): a motor siren heard across the city — two tones a major third apart
   wailing up for a few seconds, holding, sliding down, twice; a faint echo off the far houses behind it. */
function sirenSound(ctx, out, vol = 1) {
  try {
    const t = ctx.currentTime + 0.05, g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2400; lp.Q.value = 0.6; lp.connect(g); g.connect(out);
    const echo = ctx.createDelay(1); echo.delayTime.value = 0.42; const eg = ctx.createGain(); eg.gain.value = 0.28; const ef = ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 900;
    g.connect(echo); echo.connect(ef); ef.connect(eg); eg.connect(out);
    // the wail: [time, share of the top pitch] — up, hold, down, up, hold, down
    const W = [[0, 0.32], [2.6, 1], [6, 1], [9.2, 0.35], [11.6, 1], [13.6, 1], [17.5, 0.28]], top = 560, end = 17.5;
    for (const [k, type, a] of [[1, 'sawtooth', 0.5], [1.26, 'triangle', 0.6], [2, 'sine', 0.12]]) {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; og.gain.value = a; o.connect(og); og.connect(lp);
      o.frequency.setValueAtTime(top * W[0][1] * k, t);
      for (let i = 1; i < W.length; i++) o.frequency.linearRampToValueAtTime(top * W[i][1] * k, t + W[i][0]);
      const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 5.5; vg.gain.value = 4 * k; vib.connect(vg); vg.connect(o.frequency); vib.start(t); vib.stop(t + end + 0.2);
      o.start(t); o.stop(t + end + 0.2);
    }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18 * vol, t + 1.2); g.gain.setValueAtTime(0.18 * vol, t + end - 2.5); g.gain.linearRampToValueAtTime(0, t + end);
    return { stop() { try { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, 0.3); } catch (e) {} } };
  } catch (e) { return null; }
}
export { hitCue, kitSound, gameLimiter, snd as playSound, handSound, breathSound, fenceCrash, ricoSound, soundBuf, waterSound, glassSound, arcCrackle, bellSound, boomSound, splashSound, burnSound, crackSound, domeDownSound, domeHitSound, domeHum, domeUpSound, puddleSound, droneBuzz, fireBed, fireSound, hitSound, loadSounds, soundsSoon, nadeBounce, rungSound, setRoom, shellTink, shotSound, sirenSound, smokeHiss, steamHiss, stepSound, stormBed, stormZap, swingSound, thunderSound };
