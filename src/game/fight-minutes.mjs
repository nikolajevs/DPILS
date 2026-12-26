// The first and fifth minutes of visible play. Count actual frames, including a fraction of a
// frame crossing a boundary. A mean of the FPS numbers in the HUD would weight stalls incorrectly.
const minute = start => ({ start, frames: 0, modes: 0 });
function add(m, a, b, enlarged) {
  const overlap = Math.min(b, m.start + 60000) - Math.max(a, m.start);
  if (overlap <= 0) return;
  m.frames += overlap / (b - a);
  m.modes |= enlarged ? 2 : 1;
}

export class FightMinutes {
  constructor() {
    this.elapsed = 0;
    this.last = null;
    this.first = minute(0);
    this.fifth = minute(240000);
  }
  pause() { this.last = null; }
  frame(now, enlarged) {
    if (this.elapsed >= 300000) return;
    const last = this.last;
    this.last = now;
    if (last === null || now <= last) return;
    const a = this.elapsed, b = a + (now - last);
    add(this.first, a, b, enlarged);
    add(this.fifth, a, b, enlarged);
    this.elapsed = Math.min(300000, b);
  }
  fps(m) {
    return this.elapsed >= m.start + 60000 ? Math.round(m.frames / 6) / 10 : null;
  }
}
