/* Sound at the wheels and the windows. The listener can move from the street into the same
   running car, or change camera. The engine stays running, only the mix changes. */
const unit = x => Math.max(0, Math.min(1, x));

// Each voice tracks its own range: the horn reaches much farther than the motor.
// Snapshots arrive in steps. Smooth the closing speed, reject jumps after a long frame,
// and forget the last range when the listener climbs aboard (distance = null).
export function doppler(voice, distance, dt) {
  const prev = voice.distance;
  voice.distance = distance;
  if (distance == null || prev == null || !(dt > 0) || dt > 0.3) voice.radial = 0;
  else {
    const speed = Math.max(-60, Math.min(60, (distance - prev) / dt));
    voice.radial += (speed - voice.radial) * (1 - Math.exp(-14 * dt));
  }
  return 343 / (343 + voice.radial);
}

// A crack leaves the window in place. Let the road and wind in as the pane falls out
// (car-glass.js); leave some of the body's insulation even with the windows gone.
export function cabinSeal(c, inside) {
  if (!inside) return 0;
  let holes = 0;
  if (c.glass) for (const p of c.glass.p) holes += unit(p.gone);
  return 1 - 0.84 * holes / (holes + 0.8);
}

// Wheel order as in wheelSpots. On a verge the gravel comes from the loose side and
// the squeal from the asphalt. A locked front wheel can skid even if the rear grips.
// Loads belong to driveStep only: a car drawn from snapshots can have stale loads.
export function tyreMix(c, driver) {
  let road = 0, stones = 0, grit = 0, skid = 0, gritSide = 0, skidSide = 0, contact = 0;
  if (!c.air && !c.tumble) for (let i = 0; i < 4; i++) {
    const k = driver && c.loads ? unit(c.loads[i] / 1.6) : 1;
    const surface = c.tyreSurface?.[i] ?? 1, side = i % 2 ? 1 : -1;
    const slip = c.brakeSlip ? c.brakeSlip[i] : i >= 2 ? c.rearSlip?.[i - 2] ?? c.slip ?? 0 : 0;
    const squeal = surface ? k * unit((slip - 0.12) / 0.6) ** 2 : 0;
    const loose = k * (surface === 0 ? 1 : surface === 2 ? 0.35 : 0);
    contact += k;
    if (surface) road += k;
    if (surface === 2) stones += k;
    grit += loose; gritSide += side * loose;
    skid += squeal; skidSide += side * squeal;
  }
  return { contact: contact / 4, road: road / 4, stones: stones / 4, grit: grit / 4,
    skid: Math.min(1, skid / 2), gritSide: gritSide / (grit || 1), skidSide: skidSide / (skid || 1) };
}

// Independent turbulence at either side, with small irregular swells. All cars share one
// buffer. Different offsets and rates keep the layers from comb-filtering one another.
const buffers = new WeakMap();
function turbulence(ctx) {
  if (buffers.has(ctx)) return buffers.get(ctx);
  const sr = ctx.sampleRate, b = ctx.createBuffer(2, 3 * sr, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let scale = 1, slope = 0, n = 0;
    for (let i = 0; i < d.length; i++) {
      if (i === n) {
        const length = Math.round(sr * (0.03 + Math.random() * 0.16));
        n += length; slope = (0.61 + Math.random() * 0.78 - scale) / length;
      }
      scale += slope; d[i] = (2 * Math.random() - 1) * scale;
    }
  }
  buffers.set(ctx, b);
  return b;
}

export function roadNoise(ctx, bus) {
  const layers = [];
  function layer(type, q) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = turbulence(ctx); s.loop = true; f.type = type; f.Q.value = q; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(bus); s.start(0, Math.random() * s.buffer.duration);
    layers.push({ s, g });
    return (gain, hz, rate, t, lag = 0.09) => {
      f.frequency.setTargetAtTime(hz, t, lag);
      s.playbackRate.setTargetAtTime(rate, t, lag);
      g.gain.setTargetAtTime(gain, t, gain ? lag : 0.035);
    };
  }
  const roll = layer('lowpass', 0.55);
  let wind, tread, spray, compressor, valve;
  function update(mix, speed, wet, local, seal, dop, boost, throttle) {
    const t = ctx.currentTime, pace = unit(speed / 32), fast = unit(speed / 42);
    // Air, engine and tyres move together past a bystander. Losing contact kills only the tyres.
    const level = Math.min(1.35, (speed / 30) ** 1.3) * (0.36 * mix.contact + 0.64 * mix.road);
    roll(0.22 * level * (1 + 0.25 * seal + 0.18 * mix.stones), (225 + 440 * pace + 330 * wet) * dop, (0.52 + 0.36 * pace) * dop, t);
    if (local) {
      // The tread through the floor; on setts a rougher and more pronounced tyre resonance.
      tread ??= layer('bandpass', 2.4);
      wind ??= layer('lowpass', 0.65);
      tread((0.095 + 0.11 * seal + mix.stones * 0.23) * mix.contact * Math.sqrt(pace), 150 + 95 * pace, 0.42 + pace * 0.55, t);
      wind((0.14 - 0.07 * seal) * fast ** 2, (380 + fast * 1250) * (1 - 0.6 * seal), 0.68 + fast * 0.24, t, 0.18);
    } else {
      wind?.(0, 400, 1, t); tread?.(0, 180, 1, t);
    }
    if (wet > 0 && level > 0) spray ??= layer('bandpass', 0.9);
    spray?.(0.09 * level * wet * (1 - seal * 0.65), (1450 + 2400 * pace) * dop, dop, t);
    // Only the driver has measured boost. A narrow spool at load opens into a broader sigh
    // when the throttle closes, while there is still pressure upstream of it.
    if (boost > 0.05) {
      compressor ??= layer('bandpass', 13);
      valve ??= layer('bandpass', 1.45);
    }
    compressor?.(0.14 * boost * throttle * (1 - 0.5 * seal), 940 + 2070 * boost, 1, t);
    valve?.(0.2 * Math.max(0, boost - throttle) * (1 - 0.45 * seal), 790 + 2140 * boost, 0.84, t, 0.026);
  }
  function stop() {
    const t = ctx.currentTime;
    for (const { s, g } of layers) { g.gain.setTargetAtTime(0, t, 0.045); s.stop(t + 0.32); }
  }
  return { update, stop };
}
