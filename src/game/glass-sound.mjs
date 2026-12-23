/* ---------- the sound of breaking glass ----------
   No recording of it is in the sets, so it is worked out: a piece of glass rings as a handful of inharmonic tones that die in
   a few hundredths of a second, and a pane coming down is a couple of hundred such pieces — a burst at the blow, then ever
   fewer as they settle — over the hiss of the fine splinters. Rendered once into buffers (sfx.js loadSounds plays them).
   glassTakes: name → how to render it; a take is a Float32Array, its peak 0.9. */
const TAU = 2 * Math.PI, rnd = (a, b) => a + Math.random() * (b - a);
// one tone from t on: a decaying sine by its recursion (two multiplications a sample)
function tone(d, sr, t, f, a, decay) {
  let i = Math.floor(t * sr); const w = TAU * f / sr, r = Math.exp(-1 / (decay * sr)), c = 2 * r * Math.cos(w), n = Math.min(d.length, i + Math.ceil(6 * decay * sr)); if (f > sr * 0.45) return;
  let y1 = a * Math.sin(w), y2 = 0; for (; i < n; i++) { d[i] += y1; const y = c * y1 - r * r * y2; y2 = y1; y1 = y; }
}
const RATIO = [1, 2.32, 3.87, 5.41];
// a piece of glass struck at t: size 0 (a splinter, high and short) … 1 (a hand wide, lower and longer)
function piece(d, sr, t, a, size) {
  const f = rnd(0.8, 1.25) * (7600 - 4900 * size), dec = (0.012 + 0.05 * size) * rnd(0.6, 1.5);
  for (let k = 0; k < 3; k++) tone(d, sr, t, f * RATIO[k] * rnd(0.96, 1.04), a * [1, 0.55, 0.3][k] * rnd(0.5, 1), dec / (1 + 0.7 * k));
  hiss(d, sr, t, a * 0.7, 0.0016, 0.6);
}
// a hiss: white noise less its slow part (bright 0…1), an attack of 1 ms, dying with decay
function hiss(d, sr, t, a, decay, bright) {
  let i = Math.floor(t * sr), low = 0; const i0 = i, n = Math.min(d.length, i + Math.ceil(7 * decay * sr)), r = Math.exp(-1 / (decay * sr)), k = 0.08 + 0.5 * bright, at = 0.001 * sr;
  for (let e = a; i < n; i++, e *= r) { const w = Math.random() * 2 - 1; low += k * (w - low); d[i] += (w - low) * e * Math.min(1, (i - i0) / at); }
}
function fit(d) { let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); const k = m ? 0.9 / m : 0, n = d.length, tail = Math.min(n, 1200); for (let i = 0; i < n; i++) d[i] *= k * Math.min(1, (n - i) / tail); return d; }
// a pane comes down: n pieces, most in the first fifth of a second, and a second, looser fall
function crash(sr, dur, n, spread) {
  const d = new Float32Array(Math.round(sr * dur));
  hiss(d, sr, 0, 0.9, 0.012, 0.3); hiss(d, sr, 0.004, 0.45, spread * 0.55, 0.75); tone(d, sr, 0, rnd(620, 820), 0.55, 0.02); tone(d, sr, 0, rnd(1250, 1600), 0.4, 0.026);
  for (let i = 0; i < n; i++) { const late = Math.random() < 0.3, t = late ? 0.12 + spread * rnd(0.6, 3.2) : -Math.log(1 - 0.98 * Math.random()) * spread * 0.55; if (t < dur - 0.05) piece(d, sr, t, (late ? 0.16 : 0.3) * Math.pow(Math.random(), 1.6) * Math.exp(-t / (spread * 2.6)) + 0.012, Math.pow(Math.random(), 1.7)); }
  return fit(d);
}
const glassTakes = {
  // a bullet through a pane that holds: a snap, the ring of the whole pane, a few splinters after it
  'glass-crack': [3, sr => { const d = new Float32Array(Math.round(sr * 0.34)); hiss(d, sr, 0, 1, 0.006, 0.2); hiss(d, sr, 0.002, 0.3, 0.03, 0.8); for (const [f, a, k] of [[rnd(900, 1150), 0.5, 0.035], [rnd(2300, 2700), 0.42, 0.05], [rnd(3900, 4600), 0.3, 0.04], [rnd(6100, 7200), 0.2, 0.03]]) tone(d, sr, 0, f, a, k); for (let i = 0; i < 9; i++) piece(d, sr, rnd(0.004, 0.13), rnd(0.03, 0.17), rnd(0, 0.35)); return fit(d); }],
  'glass-break': [3, sr => crash(sr, 1.0, 90, 0.16)],
  'glass-blast': [2, sr => crash(sr, 1.9, 210, 0.34)],   // several panes at once
  'glass-tink': [6, sr => { const d = new Float32Array(Math.round(sr * 0.3)), s = rnd(0.15, 0.8); piece(d, sr, 0, 1, s); piece(d, sr, rnd(0.035, 0.07), 0.4, s); piece(d, sr, rnd(0.085, 0.13), 0.18, s * 0.7); return fit(d); }],
  // glass under a boot: a grind of tiny snaps
  'glass-step': [4, sr => { const d = new Float32Array(Math.round(sr * 0.24)); for (let i = 0; i < 44; i++) { const t = rnd(0, 0.15) * Math.random() + rnd(0, 0.04), a = Math.pow(Math.random(), 2); hiss(d, sr, t, 0.7 * a, rnd(0.001, 0.004), rnd(0.1, 0.7)); if (i % 3 === 0) piece(d, sr, t, 0.16 * a, rnd(0, 0.5)); } return fit(d); }],
};
export { glassTakes };
