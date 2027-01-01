/* The numbers of a scene played by the autopilot (tools/pilot.mjs → tools/play.mjs): the frames in, a few lines out. No page here:
   tools/pilot-stats-test.mjs. */
import { tickOf } from '../src/game/frame-report.mjs';

const at = (s, p) => (s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0), up = a => Float64Array.from(a).sort(), r1 = v => +v.toFixed(1), sum = a => a.reduce((s, v) => s + v, 0);
const spread = a => { const s = up(a); return { mid: r1(at(s, 0.5)), p95: r1(at(s, 0.95)), p99: r1(at(s, 0.99)) }; };

/* raw: what the recorder of the page gives (tools/pilot-page.mjs); tick: ms between two ticks of the screen; card: the samples of nvidia-smi taken meanwhile,
   [{ use, clock, temp, power, mem }]. low1: the frame rate of the worst hundredth of the frames, which is what is felt as a stutter */
export function summary(raw, tick, card = []) {
  tick = tickOf(Array(5).fill(tick));   // the rate of the screen as it is called, 144 and not 145
  const n = raw.gap.length, s = up(raw.gap), ms = sum(raw.gap), worst = [...s].slice(-Math.max(1, Math.round(n / 100))), frame = spread(raw.gap), cpu = spread(raw.cpu), gpu = spread(raw.gpu), over = v => raw.gap.filter(g => g > v).length;
  const mean = k => (card.length ? Math.round(sum(card.map(c => c[k])) / card.length) : null);
  return {
    frames: n, fps: r1(n * 1000 / (ms || 1)), low1: r1(1000 * worst.length / (sum(worst) || 1)), screen: Math.round(1000 / tick), frame, longest: Math.round(at(s, 1)), over25: over(25), over50: over(50), over100: over(100),
    cpu, gpu, calls: Math.round(at(up(raw.calls), 0.5)), tris: Math.round(at(up(raw.tris), 0.5)), built: raw.programs[1] - raw.programs[0], heap: Math.round(raw.heap[1] / 1048576), vram: raw.vram ? Math.round((raw.vram.tex + raw.vram.buf) / 1048576) : null,
    held: n ? held(frame.mid, cpu.mid, gpu.mid, tick) : '', card: card.length ? { use: mean('use'), clock: mean('clock'), temp: Math.round(Math.max(...card.map(c => c.temp))), power: mean('power'), mem: Math.max(...card.map(c => c.mem)) } : null,
  };
}
// what the frame waits for: the screen when it comes at every tick, else the one whose work fills most of it
function held(frame, cpu, gpu, tick) {
  if (frame < tick * 1.2) return 'экран'; if (Math.max(cpu, gpu) < frame * 0.55) return 'вне игры';
  return gpu > cpu ? 'видеокарта' : 'процессор';
}

/* Two summaries of the same scene: [what, before, now, the change in per cent, better 1 / worse −1 / the same 0]. The clock of a laptop wanders
   by several per cent from run to run, so a smaller change than NOISE is none */
const NOISE = 8;
const ROWS = [['FPS', s => s.fps, 1], ['FPS худшего процента', s => s.low1, 1], ['кадр p99, мс', s => s.frame.p99, -1], ['процессор, мс', s => s.cpu.mid, -1], ['видеокарта, мс', s => s.gpu.mid, -1], ['дольше 50 мс', s => s.over50, -1], ['вызовов', s => s.calls, -1], ['память страницы, МБ', s => s.heap, -1]];
export function against(was, now) {
  return ROWS.map(([name, f, good]) => {
    const a = f(was), b = f(now), pct = a ? Math.round((b - a) / a * 100) : b ? 100 : 0, few = name === 'дольше 50 мс' && Math.abs(b - a) < 3; return [name, a, b, pct, few || Math.abs(pct) < NOISE ? 0 : Math.sign(b - a) * good];
  });
}

/* The moments of a scene (the beginnings of the events): of each, from its first frame to the next one's, the rate, the longest frame and the late
   ones; first: the longest of its first three seconds, when all it needs is met for the first time; dark: the longest under the dark screen of a respawn
   or of the way to the fortress, which the player does not see but waits for */
export function moments(raw) {
  return (raw.marks || []).map(([name, i, at], k, all) => {
    const g = raw.gap.slice(i, all[k + 1]?.[1] ?? raw.gap.length), ms = sum(g); let t = 0, first = 0; for (const v of g) { if ((t += v) > 3000 && first) break; first = Math.max(first, v); }
    return { name, at, fps: r1(g.length * 1000 / (ms || 1)), longest: Math.round(g.reduce((m, v) => Math.max(m, v), 0)), first: Math.round(first), over50: g.filter(v => v > 50).length, dark: Math.max(0, ...(raw.dark?.late || []).filter(d => d[0] >= at && d[0] < (all[k + 1]?.[2] ?? Infinity)).map(d => d[1])) };
  });
}

/* What of a trace of Chrome took longer than least ms: [the process and its thread, the work, how often, the longest], the longest first. Of pieces of work
   lying in one another the inner one is named, when it is most of the outer */
export function heavy(trace, least = 20) {
  const ev = trace.traceEvents || trace, who = new Map(), proc = new Map(), rows = new Map(), by = new Map();
  for (const e of ev) if (e.ph === 'M') { if (e.name === 'thread_name') who.set(e.pid + '/' + e.tid, e.args.name); if (e.name === 'process_name') proc.set(e.pid, e.args.name); }
  for (const e of ev) if (e.ph === 'X' && e.dur >= least * 1000) { const k = e.pid + '/' + e.tid; (by.get(k) || by.set(k, []).get(k)).push(e); }
  for (const [k, list] of by) {
    list.sort((a, b) => a.ts - b.ts || b.dur - a.dur);
    list.forEach((e, i) => { for (let j = i + 1; j < list.length && list[j].ts < e.ts + e.dur; j++) if (list[j].dur > e.dur * 0.6) return; const n = `${proc.get(+k.split('/')[0]) || ''} ${who.get(k) || ''}|${e.name}${e.args?.label ? ' ' + e.args.label : ''}`, r = rows.get(n) || [0, 0]; r[0]++; r[1] = Math.max(r[1], e.dur / 1000); rows.set(n, r); });
  }
  return [...rows].map(([n, [c, ms]]) => [...n.split('|'), c, Math.round(ms)]).sort((a, b) => b[3] - a[3]);
}

/* The late frames gathered by what was going on: [what, how many, the longest], the worst first */
export function causes(late) {
  const by = new Map(); for (const l of late) for (const w of (l.doing ? l.doing.split(/ · |, /) : ['просто в пути']).concat(l.built > 0 ? ['собирались шейдеры'] : [])) { const c = by.get(w) || [0, 0]; c[0]++; c[1] = Math.max(c[1], l.ms); by.set(w, c); }
  return [...by].map(([w, [n, ms]]) => [w, n, ms]).sort((a, b) => b[2] - a[2]);
}
