import { onAway, onBack } from '../core/away.js';
import { TOUCH } from '../render/device.js';

/* ---------- the way of the sound out of the page ----------
   A phone put aside is silent: nobody wants the fight in the middle of a call. The sounds are muted, not stopped: the
   fight goes on while the page is hidden, and in a stopped context its shots would gather and all go off on the return.
   A computer keeps playing in another tab, as it did.
   After a call or a locked screen the browser leaves the context suspended (Safari: 'interrupted'), and may let it go on
   only from a touch: every touch wakes what does not run. */
const outs = new Map();   // the context → its last knob
function speaker(ctx) {
  if (!TOUCH) return ctx.destination;
  let g = outs.get(ctx);
  if (!g) {
    g = ctx.createGain(); g.gain.value = document.hidden ? 0 : 1; g.connect(ctx.destination); outs.set(ctx, g);
    ctx.addEventListener('statechange', () => { if (ctx.state === 'closed') outs.delete(ctx); });
  }
  return g;
}
function wakeSound(ctx) {
  if (ctx.state === 'running' || ctx.state === 'closed' || (TOUCH && document.hidden)) return;
  const p = ctx.resume(); if (p) p.catch(() => {});
}
const wakeAll = () => { for (const ctx of outs.keys()) wakeSound(ctx); };
if (TOUCH) {
  onAway(() => { for (const g of outs.values()) { g.gain.cancelScheduledValues(0); g.gain.value = 0; } });
  onBack(() => { wakeAll(); for (const [ctx, g] of outs) g.gain.setTargetAtTime(1, ctx.currentTime, 0.15); });
  for (const e of ['touchend', 'click']) window.addEventListener(e, wakeAll, { capture: true, passive: true });
}

export { speaker, wakeSound };
