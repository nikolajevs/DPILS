/* ---------- the voice of an engine: its cylinders firing into its exhaust (src/game/vehicles.js plays it) ----------
   No recording of these engines is free to use, and a recording plays one engine at a few revs; this one is built the
   way the sound is made. Each cylinder opens its exhaust valve once in two turns of the crank, in the engine's own
   firing order, and throws a pulse of hot gas into its pipe: a sharp rise and a slower fall, a little suck after it,
   with the hiss of the gas on top. The pulse is as strong as the charge the throttle let in (weak on the overrun, a
   little held up at the idle), never twice the same (a carburettor's idle wobbles more than an injection's), and
   each cylinder a little stronger or weaker than its neighbours — the uneven beat a real engine has under its tone.
   The pulses run down their runners (each a little longer or shorter: the delays colour the sound) into the
   collector of their bank, through a pipe that rings at its own length (the wave runs to the open end and back,
   inverted), the muffler (a low-pass, the boom of the body), the tailpipe ringing again, out into the air (a
   high-pass: a pipe does not radiate its lowest notes). A V8 and a V10 have two banks and two pipes, crossed over a
   little: the S62's cross-plane crank fires each bank unevenly (the burble), the S85 fires each bank's five at even
   intervals 72° apart from the other's (the howl). Under the exhaust: the intake drawing in its charge (the growl
   of the induction, a carburettor's hiss of air), the valves ticking as they seat, the whine of the gears and the
   axle, and the starter motor turning the crank against its compressions until the engine catches. In the cabin the
   body and the glass take the highs off the exhaust, the intake and the mechanism come nearer.
   One AudioWorkletNode per heard engine, its processor's source sent to the audio thread as text (a Blob URL), so
   the page needs no extra file; where the browser has no AudioWorklet the caller keeps its old oscillators. */

// the engines of the garage (server/vehicles.mjs CAR_SPEC); angles in degrees of the crank, the cycle 720°.
// fire: the opening of each cylinder's exhaust (cylinder 1 first), bank: its bank, run: its runner (m), pipe: the
// pipe of each bank to the muffler (m), cross: the share of the other bank in each tailpipe, tail: the tailpipe (m),
// muf: the muffler's low-pass (Hz), boom: the body's boom [Hz, dB, Q], W: the blowdown pulse (°), rasp: the hiss of the
// gas, rough: the idle's wobble, imb: the cylinders' unevenness, tick / tickF: the valve train, intake: [Hz, level],
// carb: the hiss of the air drawn in, pop: the overrun's pops, gearT / gearW: the teeth of the gearbox's mesh and the
// loudness of its whine (outside the direct gear; the reverse's straight teeth whine in every car), axleT / axleW: the
// same of the final drive's crown wheel, idle: the idle revs, crank: the starter's seconds, block: the combustion's
// knock through the iron and the mechanism's noise, gain: the level
export const ENGINES = {
  // ВАЗ-2103/2106: 1.5 l inline four, overhead cam on rockers (the tappets heard), a carburettor, the firing order
  // 1-3-4-2, the cast "pants" of a 4-2-1 manifold; the rear axle's howl of a «Жигули»
  car_vaz2107: { cyl: 4, fire: [0, 540, 180, 360], bank: [0, 0, 0, 0], run: [0.46, 0.33, 0.33, 0.46], pipe: [2.7], cross: 0, tail: 0.5,
    muf: 950, boom: [95, 3, 1.1], W: 125, rasp: 0.42, rough: 0.2, imb: 0.09, tick: 0.32, tickF: 5600, intake: [420, 0.4], carb: 0.4, pop: 0.5,
    gearT: 23, axleT: 41, gearW: 0.5, axleW: 0.8, idle: 850, crank: 0.75, block: 0.5, gain: 1 },
  // ЗМЗ-24Д: 2.45 l inline four of pushrods, slow and soft, the firing order 1-2-4-3, a long pipe and a deep muffler
  car_gaz24: { cyl: 4, fire: [0, 180, 540, 360], bank: [0, 0, 0, 0], run: [0.5, 0.4, 0.4, 0.5], pipe: [3.1], cross: 0, tail: 0.6,
    muf: 700, boom: [80, 4, 1.0], W: 135, rasp: 0.32, rough: 0.18, imb: 0.08, tick: 0.26, tickF: 4600, intake: [340, 0.35], carb: 0.35, pop: 0.4,
    gearT: 25, axleT: 41, gearW: 0.4, axleW: 0.5, idle: 750, crank: 0.9, block: 0.4, gain: 0.8 },
  // УМЗ-451М: the Volga's four in the UAZ, low compression, a short pipe, the cabin over the engine: gruff and loud,
  // the gearbox and the transfer case whining
  car_uaz469: { cyl: 4, fire: [0, 180, 540, 360], bank: [0, 0, 0, 0], run: [0.42, 0.36, 0.36, 0.42], pipe: [2.1], cross: 0, tail: 0.35,
    muf: 820, boom: [72, 3.5, 1.0], W: 130, rasp: 0.48, rough: 0.24, imb: 0.12, tick: 0.36, tickF: 4300, intake: [360, 0.55], carb: 0.45, pop: 0.5,
    gearT: 21, axleT: 41, gearW: 1.0, axleW: 0.9, idle: 750, crank: 1.0, block: 0.55, gain: 1.12 },
  // ВАЗ-2121: 1.6 l, the four of the «Жигули» bored out, the firing order 1-3-4-2, a shorter pipe; the transfer case that never
  // rests sings over it at every speed
  car_niva: { cyl: 4, fire: [0, 540, 180, 360], bank: [0, 0, 0, 0], run: [0.46, 0.33, 0.33, 0.46], pipe: [2.3], cross: 0, tail: 0.45,
    muf: 880, boom: [88, 3.2, 1.1], W: 128, rasp: 0.44, rough: 0.2, imb: 0.1, tick: 0.32, tickF: 5400, intake: [400, 0.42], carb: 0.42, pop: 0.5,
    gearT: 22, axleT: 43, gearW: 0.95, axleW: 0.85, idle: 850, crank: 0.8, block: 0.5, gain: 1.05 },
  // Audi WR: 2.1 l inline five with a turbo, the firing order 1-2-4-5-3 every 144° of the crank — the warble between a
  // four and a six; a straight rally pipe, the turbine takes the edge off the pulses, bangs in it with the gas shut
  car_quattro: { cyl: 5, fire: [0, 144, 576, 288, 432], bank: [0, 0, 0, 0, 0], run: [0.52, 0.42, 0.36, 0.42, 0.52], pipe: [2.4], cross: 0, tail: 0.55,
    muf: 1250, boom: [88, 3.5, 1.0], W: 120, rasp: 0.4, rough: 0.14, imb: 0.08, tick: 0.2, tickF: 5400, intake: [560, 0.45], carb: 0.55, pop: 1.2,
    gearT: 21, axleT: 37, gearW: 0.7, axleW: 0.3, idle: 900, crank: 0.6, block: 0.3, gain: 1.1 },
  // EJ20: 2.0 l flat four with a turbo, the firing order 1-3-2-4, headers of unequal length — two of the pulses come
  // late to the collector, and the even beat of a four turns into the boxer's rumble; the straight gears of a rally box
  car_impreza: { cyl: 4, fire: [0, 360, 180, 540], bank: [0, 0, 0, 0], run: [0.4, 1.35, 0.5, 1.55], pipe: [2.5], cross: 0, tail: 0.5,
    muf: 1100, boom: [76, 4.5, 1.0], W: 130, rasp: 0.38, rough: 0.16, imb: 0.14, tick: 0.18, tickF: 5000, intake: [480, 0.45], carb: 0.5, pop: 1.3,
    gearT: 23, axleT: 39, gearW: 0.9, axleW: 0.25, idle: 900, crank: 0.55, block: 0.28, gain: 1.15 },
  // Rotax 810: a V-twin of 80°, 0.8 l: the second cylinder fires 280° after the first and then nothing for 440° — the lope
  // of a big motorcycle; a short pipe and a small muffler right behind the rider, the belt of the variator humming
  car_outlander: { cyl: 2, fire: [0, 280], bank: [0, 0], run: [0.45, 0.6], pipe: [1.1], cross: 0, tail: 0.25,
    muf: 1000, boom: [105, 3, 1.1], W: 140, rasp: 0.4, rough: 0.16, imb: 0.1, tick: 0.3, tickF: 5200, intake: [420, 0.5], carb: 0.4, pop: 0.5,
    gearT: 27, axleT: 33, gearW: 0.45, axleW: 0.5, idle: 1100, crank: 0.45, block: 0.45, gain: 1.1 },
  // S62: 4.9 l 90° V8, cross-plane crank, the firing order 1-5-4-8-6-3-7-2 (1–4 the right bank, 5–8 the left), a
  // throttle for each cylinder (the induction's howl at full throttle), two pipes crossed over
  car_e39: { cyl: 8, fire: [0, 630, 450, 180, 90, 360, 540, 270], bank: [0, 0, 0, 0, 1, 1, 1, 1], run: [0.42, 0.48, 0.48, 0.42, 0.42, 0.48, 0.48, 0.42],
    pipe: [2.9, 2.9], cross: 0.3, tail: 0.75, muf: 1300, boom: [78, 3, 1.0], W: 115, rasp: 0.22, rough: 0.07, imb: 0.04, tick: 0.1, tickF: 6200,
    intake: [520, 0.5], carb: 0.3, pop: 0.6, gearT: 19, axleT: 41, gearW: 0, axleW: 0.08, idle: 750, crank: 0.45, block: 0.14, gain: 1.15 },
  // S65: 4.0 l 90° V8, the S85 less two cylinders, a cross-plane crank to 8400 rpm, the firing order 1-5-4-8-7-2-6-3 (1–4
  // one bank, 5–8 the other): eight throttles, short runners, higher and harder than the S62
  car_m3: { cyl: 8, fire: [0, 450, 630, 180, 90, 540, 360, 270], bank: [0, 0, 0, 0, 1, 1, 1, 1], run: [0.38, 0.45, 0.45, 0.38, 0.38, 0.45, 0.45, 0.38],
    pipe: [2.5, 2.5], cross: 0.28, tail: 0.6, muf: 1600, boom: [84, 2.5, 1.0], W: 108, rasp: 0.26, rough: 0.07, imb: 0.04, tick: 0.09, tickF: 6800,
    intake: [640, 0.6], carb: 0.34, pop: 0.9, gearT: 19, axleT: 41, gearW: 0, axleW: 0.08, idle: 800, crank: 0.42, block: 0.13, gain: 1.15 },
  // S85: 5.0 l 90° V10 to 8250 rpm, the firing order 1-6-5-10-2-7-3-8-4-9 (1–5 one bank, 6–10 the other): each
  // bank's five fire 144° apart, the banks 72° from each other; ten throttles; a bright, thin muffler
  car_e60: { cyl: 10, fire: [0, 288, 432, 576, 144, 72, 360, 504, 648, 216], bank: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1], run: [0.38, 0.45, 0.5, 0.45, 0.38, 0.38, 0.45, 0.5, 0.45, 0.38],
    pipe: [2.7, 2.7], cross: 0.25, tail: 0.65, muf: 1500, boom: [86, 2, 1.0], W: 105, rasp: 0.18, rough: 0.06, imb: 0.03, tick: 0.08, tickF: 7000,
    intake: [680, 0.55], carb: 0.32, pop: 0.8, gearT: 19, axleT: 41, gearW: 0, axleW: 0.08, idle: 800, crank: 0.4, block: 0.12, gain: 1.15 },
};
ENGINES.car_niva1600 = ENGINES.car_niva;   // one engine

/* the processor, on the audio thread (AudioWorkletGlobalScope). Written for es2020 without class fields: the bundle
   keeps this function's text as it is, and it must not lean on a helper outside it */
function processor() {
  const C = 500;   // m/s: the speed of sound in the hot gas of the exhaust
  const TAU = Math.PI * 2;
  function rng(seed) {   // mulberry32
    let a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function BQ(type, f, q, db) {   // a biquad filter (the RBJ cookbook), transposed direct form II
    const w = TAU * Math.min(f, sampleRate * 0.45) / sampleRate, cw = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, (db || 0) / 40);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
    else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
    else { b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A; }   // a peak
    const k0 = b0 / a0, k1 = b1 / a0, k2 = b2 / a0, m1 = a1 / a0, m2 = a2 / a0; let z1 = 0, z2 = 0;
    return function (x) { const y = k0 * x + z1; z1 = k1 * x - m1 * y + z2; z2 = k2 * x - m2 * y; return y; };
  }
  function Pipe(len, refl, damp) {   // the wave to the open end and back, inverted and a little duller: rings at the odd multiples of C / 4 len
    const d = 2 * len / C * sampleRate, n = Math.ceil(d) + 4, buf = new Float32Array(n); let w = 0, lp = 0;
    return function (x) {
      let i = w - d; if (i < 0) i += n; const i0 = i | 0, fr = i - i0, b = buf[i0] + (buf[i0 + 1 < n ? i0 + 1 : 0] - buf[i0]) * fr;
      lp += damp * (b - lp); const y = x + refl * lp; buf[w] = y; w = w + 1 < n ? w + 1 : 0; return y;
    };
  }
  // the blowdown: a sharp rise, a slower fall to the end of the window, a little suck after it (x: 0…1 of the window)
  function blow(x) { const u = x / 0.16; return u * Math.exp(1 - u) * (1 - x) * (1 - x) - 0.16 * Math.sin(Math.PI * x); }

  class Engine extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return [
        { name: 'rpm', defaultValue: 0, minValue: 0, maxValue: 15000, automationRate: 'k-rate' },
        { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },   // the throttle
        { name: 'ign', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate' },   // 0: no spark (the starter, the stop)
        { name: 'cut', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },   // the limiter cuts the spark
        { name: 'cabin', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },   // heard from the driver's seat
        { name: 'axle', defaultValue: 0, minValue: 0, maxValue: 10000, automationRate: 'k-rate' },   // Hz of the final drive's mesh
        { name: 'axleAmp', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
        { name: 'gearAmp', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },   // the gearbox's whine (its mesh: rpm / 60 · gearT)
        { name: 'starter', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      ];
    }
    constructor(opt) {
      super();
      const o = this.o = opt.processorOptions, r = this.r = rng(o.seed || 1), n = o.cyl;
      this.th = r() * 720; this.end = false; this.port.onmessage = e => { if (e.data === 'end') this.end = true; };
      this.amp = new Float32Array(n); this.prev = new Float32Array(n).fill(719);
      this.imb = new Float32Array(n); for (let i = 0; i < n; i++) this.imb[i] = 1 + o.imb * this.g();
      this.nb = o.pipe.length; this.ex = new Float32Array(2); this.en = new Float32Array(2); this.yb = new Float32Array(2); this.tl = new Float32Array(2);
      this.pipes = o.pipe.map(L => Pipe(L, -0.5, 0.4));
      this.rasp = o.pipe.map(() => BQ('bp', 1900, 0.7));
      this.mufA = o.pipe.map(() => BQ('lp', o.muf, 0.6)); this.mufB = o.pipe.map(() => BQ('lp', o.muf * 1.6, 0.7));
      this.boom = o.pipe.map(() => BQ('pk', o.boom[0], o.boom[2], o.boom[1]));
      this.tails = o.pipe.map(() => Pipe(o.tail, -0.45, 0.4));
      this.rad = o.pipe.map(() => BQ('hp', 55, 0.7)); this.radL = BQ('hp', 45, 0.7); this.radR = BQ('hp', 45, 0.7);
      this.ind = BQ('bp', o.intake[0], 2.5); this.hiss = BQ('bp', 3200, 0.8);
      this.tickA = BQ('bp', o.tickF, 6); this.tickB = BQ('bp', o.tickF * 1.41, 5);
      this.blockA = BQ('bp', 2200, 0.5); this.blockB = BQ('hp', 700, 0.7); this.blockE = 0;
      this.cab1 = BQ('lp', 650, 0.7); this.cab2 = BQ('lp', 650, 0.7); this.cabLow = BQ('lp', 160, 0.8); this.stLp = BQ('lp', 1800, 0.7);
      // Short returns off the sides and roof. Keep the low end in phase down the middle.
      this.early = new Float32Array(Math.round(sampleRate * 0.0071));
      this.leftTap = Math.round(sampleRate * 0.0039); this.tap = -1;
      this.panel = BQ('bp', 720, 0.55);
      this.flutter = 0; this.drift = 0; this.count = 0;
      this.dc = 0; this.cab = 0; this.aph = 0; this.gph = 0; this.sph = 0; this.tick = 0; this.popT = -1; this.popE = 0; this.lim = 0;
    }
    g() { const r = this.r; return (r() + r() + r() - 1.5) * 2; }   // about a normal deviate
    charge(i, rpm, load, ign, cut) {   // the strength of cylinder i's next pulse
      const o = this.o, r = this.r;
      if (ign < 0.5) return 0.07 * (1 + 0.25 * this.g());   // no spark: only the air the piston pumps
      if (cut > 0.5 && r() < 0.75) { if (r() < o.pop * 0.05) this.popT = 0.004 + 0.03 * r(); return 0.06; }   // the limiter: an unburnt charge, now and then lit in the pipe
      const near = Math.max(0, Math.min(1, 1 - (rpm - o.idle) / (o.idle * 1.2)));   // at the idle the idle air keeps the charge up
      const fill = Math.max(load, 0.3 * near);
      if (fill < 0.05 && rpm > o.idle * 2.2 && r() < o.pop * 0.002) this.popT = 0.005 + 0.04 * r();   // the overrun: a pop in the hot pipe now and then
      // the faster the gas goes out, the harder it hits the air: louder with the revs
      return Math.max(0, (0.14 + 0.86 * fill) * Math.pow(Math.max(rpm, o.idle) / o.idle, 0.45) * this.imb[i] * (1 + o.rough * (1.2 - fill) * this.g()));
    }
    process(inputs, outputs, P) {
      const out = outputs[0], L = out[0], R = out[1] || out[0], N = L.length, o = this.o, r = this.r, n = o.cyl, nb = this.nb;
      const rpm0 = P.rpm[0], load = P.load[0], ign = P.ign[0], cut = P.cut[0], cabT = P.cabin[0], af = P.axle[0], aa = P.axleAmp[0], ga = P.gearAmp[0], st = P.starter[0];
      const W = o.W, fire = o.fire, bank = o.bank, run = o.run, sr = sampleRate, gain = o.gain * 0.25;
      const rasp = o.rasp * (0.35 + 0.65 * load), drive = 0.25 + 0.3 * load, gf = rpm0 / 60 * o.gearT, mech = 0.12 * Math.min(1.5, rpm0 / 4000);
      for (let s = 0; s < N; s++) {
        // A flywheel smooths the tiny differences between firing cycles. A settled engine
        // still wanders a little, more so at idle. Leave the actual gear and road speed alone.
        if (--this.count <= 0) {
          this.count = Math.round(sr * (0.012 + r() * 0.026));
          this.drift = this.g() * o.rough * (rpm0 < o.idle * 1.25 ? 0.056 : 0.021);
        }
        this.flutter += (this.drift - this.flutter) * (65 / sr);
        let rpm = rpm0 * (1 + this.flutter), comp = 0;
        if (ign < 0.5 && rpm > 0 && rpm < 600) { comp = Math.sin(this.th * Math.PI / 360 * n); rpm *= 1 + 0.45 * comp; }   // no spark: each compression slows the crank
        this.th += 6 * rpm / sr; if (this.th >= 720) this.th -= 720;
        const ex = this.ex, en = this.en; ex[0] = ex[1] = en[0] = en[1] = 0;
        let ind = 0;
        for (let i = 0; i < n; i++) {
          let p = (this.th - fire[i] - 6 * rpm * run[i] / C) % 720; if (p < 0) p += 720;   // the crank angle since cylinder i's exhaust opened, its runner's delay after
          const q = this.prev[i];
          if (p < q) { this.amp[i] = this.charge(i, rpm, load, ign, cut); this.tick += o.tick * (0.5 + 0.5 * r()); }   // a new cycle: the exhaust valve opens
          if (q < 230 && p >= 230) this.tick += o.tick * 0.8 * (0.5 + 0.5 * r());   // the intake valve
          this.prev[i] = p;
          const a = this.amp[i];
          if (p < W) { const v = a * blow(p / W), b = bank[i]; ex[b] += v; en[b] += v > 0 ? v : -v; }
          const k = p - 230; if (k >= 0 && k < 200) { const v = Math.sin(Math.PI * k / 200); ind += v * v * a; }   // the intake stroke draws its charge
        }
        // a pop: unburnt mixture lit in the hot pipe
        let pop = 0;
        if (this.popT >= 0) { this.popT -= 1 / sr; if (this.popT < 0) this.popE = 1; }
        if (this.popE > 1e-3) { pop = this.popE * (r() * 2 - 1) * 2.2 + this.popE * this.popE * 1.5; this.popE *= Math.exp(-1 / (0.006 * sr)); }
        const white = r() * 2 - 1;
        for (let b = 0; b < nb; b++) {
          let x = ex[b] + this.rasp[b](white) * en[b] * rasp * 4;
          x = Math.tanh(x * drive) / drive;   // a strong pulse steepens: the edge of the sound
          this.yb[b] = this.pipes[b](x);
        }
        let tl0 = 0, tl1 = 0;
        for (let b = 0; b < nb; b++) {
          let y = nb === 1 ? this.yb[0] : (1 - o.cross) * this.yb[b] + o.cross * this.yb[1 - b];
          y = this.boom[b](this.mufB[b](this.mufA[b](y))) + pop * 0.5;
          y = this.rad[b](this.tails[b](y));
          if (b === 0) tl0 = y; else tl1 = y;
        }
        tl0 = this.radL(tl0); tl1 = nb === 1 ? tl0 : this.radR(tl1);
        // the intake: the growl of the induction and the hiss of the air; the valves; the gears; the starter
        const intake = this.ind(ind * (0.3 + 0.7 * load)) * o.intake[1] * 3 + this.hiss(white) * ind * o.carb * (0.15 + 0.85 * load) * 0.6;
        const tk = this.tickA(this.tick) * 3 + this.tickB(this.tick) * 2; this.tick = 0;
        // the block: the knock of each combustion through the iron, a broad noise that passes no muffler
        // (and the mechanism turning: the chain, the bearings, the pumps — by the revs, also on the overrun)
        this.blockE += (en[0] + en[1] - this.blockE) * 0.02;
        const block = this.blockB(this.blockA(r() * 2 - 1)) * (this.blockE * (0.5 + 0.5 * load) + mech) * o.block;
        this.aph += af / sr; if (this.aph > 1) this.aph -= 1;
        this.gph += gf / sr; if (this.gph > 1) this.gph -= 1;
        const whine = aa * (Math.sin(TAU * this.aph) + 0.25 * Math.sin(2 * TAU * this.aph)) * 0.05 + ga * Math.sin(TAU * this.gph) * 0.035;
        let starter = 0;
        if (st > 0) { this.sph += (60 + rpm * 0.55) / sr; if (this.sph > 1) this.sph -= 1; starter = st * (0.75 - 0.25 * comp) * this.stLp((this.sph * 2 - 1) * 0.28 + white * 0.07); }   // it labours at each compression
        // the mix: outside, the tailpipes (two for a V8 and a V10, a little apart); in the cabin, a dull exhaust under
        // the intake and the mechanism
        this.cab += (cabT - this.cab) * 0.0004;
        const c = this.cab;
        const rest = intake * 0.3 + tk * 0.5 + block + whine * 0.5 + starter * 0.6;
        let l = 0.72 * tl0 + 0.28 * tl1 + rest;
        let rr = 0.28 * tl0 + 0.72 * tl1 + rest;
        if (c > 1e-3) {
          const e = (tl0 + tl1) * 0.5, inside = this.cab2(this.cab1(e)) * 0.62 + this.cabLow(e) * 0.74 + intake * 0.98 + tk * 0.85 + block * 0.56 + whine * 1.4 + starter;
          const buf = this.early, k = Math.max(0, this.tap), j = k + this.leftTap;
          const left = buf[j < buf.length ? j : j - buf.length], right = buf[k];
          buf[k] = this.panel(inside); this.tap = k + 1 === buf.length ? 0 : k + 1;
          l += (inside + 0.23 * left - l) * c; rr += (inside + 0.18 * right - rr) * c;
        } else if (this.tap >= 0) {
          this.early.fill(0); this.tap = -1;
        }
        l *= gain; rr *= gain;
        L[s] = l / (1 + Math.abs(l)); if (R !== L) R[s] = rr / (1 + Math.abs(rr));   // a soft ceiling
      }
      return !this.end;
    }
  }
  registerProcessor('dpils-engine', Engine);
}

const MOD = new WeakMap();   // the audio context → true (loaded), false (none), 'wait'
// true once the processor is on the audio thread of ctx; the first call starts loading it
export function engineReady(ctx) {
  if (!ctx || !ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return false;
  const m = MOD.get(ctx);
  if (m === undefined) {
    MOD.set(ctx, 'wait');
    try {
      const url = URL.createObjectURL(new Blob(['(' + processor.toString() + ')()'], { type: 'application/javascript' }));
      ctx.audioWorklet.addModule(url).then(() => MOD.set(ctx, true), () => MOD.set(ctx, false)).finally(() => URL.revokeObjectURL(url));
    } catch (e) { MOD.set(ctx, false); }
    return false;
  }
  return m === true;
}
// false where it will never load (no AudioWorklet, a refused module): the caller keeps its own oscillators
export const engineFails = ctx => !ctx || !ctx.audioWorklet || typeof AudioWorkletNode === 'undefined' || MOD.get(ctx) === false;
// the node of one engine (stereo out), or null
export function engineNode(ctx, kind, seed = 1) {
  const o = ENGINES[kind]; if (!o || !engineReady(ctx)) return null;
  try { return new AudioWorkletNode(ctx, 'dpils-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { ...o, seed } }); } catch (e) { return null; }
}
