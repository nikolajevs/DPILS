/* The text of a record of a fight (frame-record.js): numbers in, lines out, no page here (tools/frame-report-test.mjs).

   R: { tick: ms between two ticks of the screen, n: frames, gap: ms from the frame before to this one, cpu: ms of the frame,
   page: ms of the browser after it (styles, layers), told: ms of the messages of the server before it, calls, tris, ev: which
   EVENTS happened in it (a bit each), progs: programs compiled, sent: bytes given to the card, at: s since the start;
   parts: n rows of names.length, ms of each part; names; sumCalls, sumTris: by part, of all frames; gpu: ms of the card by part, of cards frames;
   card: ms of the card for whole frames; long: [{ at, ms, text }] what the browser says of its long frames; junk: s, the collections of garbage;
   probe: [ms of the processor, ms of the card] or null; head: lines of the place and the page } */
const EVENTS = ['карта солнца рядом', 'карта солнца вдали', 'карта фонаря', 'список видимого заново', 'карта травы', 'уровни деталей', 'куб улицы для стёкол'];
const sorted = a => Float64Array.from(a).sort(), at = (s, p) => (s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0), mid = a => at(sorted(a), 0.5);
const mean = a => { let s = 0; for (const v of a) s += v; return a.length ? s / a.length : 0; };
const ms = v => (Math.abs(v) < 0.05 ? '0' : Math.abs(v) < 20 ? v.toFixed(1) : String(Math.round(v))), pct = (n, all) => Math.round(100 * n / Math.max(1, all)) + ' %', thousand = v => Math.round(v / 1000);

/* The time between two ticks of the screen: the frames come at whole multiples of it, but a game too slow for one tick shows only
   the double. gaps: of the ticks with nothing drawn, taken before the record */
function tickOf(gaps) {
  const g = [...gaps].filter(v => v > 2 && v < 60); if (g.length < 5) return 16.7;
  const m = mid(g); for (const hz of [240, 165, 144, 120, 100, 90, 75, 60, 50, 30]) if (Math.abs(1000 / hz - m) < 0.05 * m) return 1000 / hz;
  return m;
}
function report(R) {
  const { n, names, tick } = R, P = names.length, out = [], whole = [...R.gap].slice(0, n), sec = whole.reduce((s, v) => s + v, 0) / 1000, ticks = whole.map(v => Math.max(1, Math.round(v / tick)));
  const busy = whole.map((_, i) => R.cpu[i] + R.page[i] + (i + 1 < n ? R.told[i + 1] : 0)), late = busy.filter(v => v > tick).length, heavy = R.card.filter(v => v > tick).length;
  out.push(`${n} кадров за ${sec.toFixed(0)} с · ${Math.round(n / Math.max(sec, 0.001))} FPS · экран ${Math.round(1000 / tick)} Гц, такт ${tick.toFixed(1)} мс`);
  out.push(`Кадр успел за 1 такт ${pct(ticks.filter(t => t === 1).length, n)}, за 2 — ${pct(ticks.filter(t => t === 2).length, n)}, дольше — ${pct(ticks.filter(t => t > 2).length, n)} · дольше 50 мс: ${whole.filter(v => v > 50).length} · худший ${ms(Math.max(0, ...whole))} мс`);
  const s = sorted(R.cpu.slice(0, n)), c = sorted(R.card), pg = sorted(R.page.slice(0, n));
  out.push(`Процессор: кадр ${ms(at(s, 0.5))} мс (каждый десятый дольше ${ms(at(s, 0.9))}, сотый ${ms(at(s, 0.99))}), после него браузер ${ms(at(pg, 0.5))}, сообщения сервера ${ms(mean(R.told.slice(0, n)))} · не уложился в такт в ${pct(late, n)} кадров`);
  out.push(R.card.length ? `Видеокарта: ${ms(at(c, 0.5))} мс (каждый десятый дольше ${ms(at(c, 0.9))}) · не уложилась в такт в ${pct(heavy, R.card.length)} кадров` : 'Видеокарта: браузер не говорит её время');
  if (R.probe) out.push(`Проба: процессор ${ms(R.probe[0])} мс, видеокарта ${ms(R.probe[1])} мс`);
  out.push('', 'Часть: процессор, мс · видеокарта, мс · вызовов · тысяч треугольников (в среднем на кадр)');
  const cpu = new Float64Array(P); for (let i = 0; i < n; i++) for (let p = 0; p < P; p++) cpu[p] += R.parts[i * P + p] / n;
  for (let p = 0; p < P; p++) { const g = R.cards ? R.gpu[p] / R.cards : 0, k = R.sumCalls[p] / n; if (cpu[p] >= 0.03 || g >= 0.03 || k >= 0.5) out.push(`${names[p]}: ${cpu[p].toFixed(2)} · ${g.toFixed(2)} · ${k.toFixed(0)} · ${thousand(R.sumTris[p] / n)}`); }
  out.push(`всего: ${ms(mean(R.cpu.slice(0, n)))} · ${ms(mean(R.card))} · ${Math.round(mean(R.calls.slice(0, n)))} · ${thousand(mean(R.tris.slice(0, n)))}`);
  // what happens now and then, how often, and how much longer the frames are in which it does
  const rows = []; for (let e = 0; e < EVENTS.length; e++) {
    const w = [], o = []; for (let i = 0; i < n; i++) (R.ev[i] >> e & 1 ? w : o).push(i); if (!w.length) continue;
    rows.push(`${EVENTS[e]}: ${(w.length / Math.max(sec, 0.001)).toFixed(1)} в секунду` + (o.length && w.length < 0.9 * n ? `, кадр процессора дольше на ${ms(mid(w.map(i => R.cpu[i])) - mid(o.map(i => R.cpu[i])))} мс` : ''));
  }
  if (R.junk.length) rows.push(`сборка мусора: ${(R.junk.length / Math.max(sec, 0.001)).toFixed(1)} в секунду`);
  if (rows.length) out.push('', 'Что случается не в каждом кадре', ...rows);
  // the longest frames: what of the time is whose
  const usual = new Float64Array(P); for (let p = 0; p < P; p++) { const v = new Float64Array(n); for (let i = 0; i < n; i++) v[i] = R.parts[i * P + p]; usual[p] = at(v.sort(), 0.5); }
  const long = whole.map((v, i) => [v, i]).filter(([v]) => v > Math.max(2.5 * tick, 20)).sort((a, b) => b[0] - a[0]);
  out.push('', long.length ? `Долгие кадры: ${long.length}, самые долгие` : 'Долгих кадров не было');
  for (const [v, i] of long.slice(0, 12).sort((a, b) => a[1] - b[1])) {   // the gap before a frame holds the work of the frame before it, the page after that and the messages
    const j = Math.max(0, i - 1), bits = [], why = []; let own = i ? R.cpu[j] + R.page[j] + R.told[i] : 0;
    for (let p = 0; p < P; p++) { const d = R.parts[j * P + p] - usual[p]; if (i && d > Math.max(1.5, 0.08 * v)) bits.push([d, `${names[p]} +${ms(d)}`]); }
    bits.sort((a, b) => b[0] - a[0]); if (i && R.page[j] > 3) bits.push([0, `браузер после кадра ${ms(R.page[j])}`]); if (R.told[i] > 2) bits.push([0, `сообщения сервера ${ms(R.told[i])}`]);
    for (let e = 0; e < EVENTS.length; e++) if (i && R.ev[j] >> e & 1) why.push(EVENTS[e]);
    if (R.progs[j]) why.push(`собрано шейдеров ${R.progs[j]}`); if (R.sent[j] > 1e6) why.push(`на видеокарту ${(R.sent[j] / 1e6).toFixed(0)} МБ`);
    const t0 = R.at[i] - v / 1000, t1 = R.at[i] + 0.02; if (R.junk.some(t => t > t0 && t < t1)) why.push('сборка мусора');   // told of a moment after it
    for (const l of R.long) if (l.at < R.at[i] + 0.02 && l.at + l.ms / 1000 > t0 && l.text) { why.push(l.text); break; }
    own = Math.min(own, v); const rest = v - own;
    out.push(`${R.at[i].toFixed(1)} с: ${ms(v)} мс, из них игра ${ms(own)}${rest > 1.5 * tick ? `, вне игры ${ms(rest)} (видеокарта, браузер или система)` : ''}${bits.length ? ' · ' + bits.slice(0, 4).map(b => b[1]).join(', ') : ''}${why.length ? ' · ' + why.join(', ') : ''}`);
  }
  return ['DPILS · запись боя', ...R.head.slice(0, 1), ...out, '', ...R.head.slice(1)].join('\n');
}

export { EVENTS, report, tickOf };
