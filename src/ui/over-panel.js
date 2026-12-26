import { $ } from '../core/env.js';
import { onBack } from '../core/away.js';
import { serverHttp } from '../game/server.js';
import { comeback } from '../game/comeback.mjs';

/* ---------- the panel over a fight that broke off (#mpOver) ----------
   showOver: what has happened (kick, title, text) and what can be done, one or two buttons { label, run }; top puts it
   over everything, the start card and the loading too.
   showLost: the connection is gone. While the panel is up it asks /health and says what became of the round and whether
   one can go back into it (src/game/comeback.mjs); the button «Вернуться в бой» is there only when one can. */
const POLL = 4, ANSWER = 5000;   // seconds between the questions; how long an answer is waited for, ms
const box = $('mpOver'), main = $('mpOverBack'), second = $('mpOverBtn');
let shown = 0;   // which showing this is: an answer that comes late belongs to none
const button = (b, d) => { b.hidden = !d; if (d) { if (b.textContent !== d.label) b.textContent = d.label; b.onclick = d.run; } };
function paint({ kick, title, text, main: a, second: b }) {
  box.querySelector('.dc-kick').textContent = kick; $('mpOverT').textContent = title;
  const how = $('mpOverText'); if (how.textContent !== text) how.textContent = text;
  button(main, a); button(second, b);
}
function showOver(what) { shown++; paint(what); box.classList.toggle('top', !!what.top); box.hidden = false; }
function hideOver() { shown++; box.hidden = true; }

let ask = () => {};
function showLost(was, back, lobby) {
  const base = { kick: 'Нет связи', title: 'Соединение с сервером потеряно', second: { label: 'В лобби', run: lobby } };
  showOver({ ...base, text: 'Узнаю, что с раундом…' });
  const me = shown; let busy = false, health = null, at = 0;
  const say = () => {
    const r = comeback(health, was, performance.now() - at);
    paint({ ...base, text: r.text, main: r.can ? { label: 'Вернуться в бой', run: back } : null });
  };
  ask = async () => {
    if (me !== shown || busy || document.hidden) return;
    busy = true; let h = null; const cut = new AbortController(), late = setTimeout(() => cut.abort(), ANSWER);
    try { const r = await fetch(serverHttp() + '/health', { cache: 'no-store', signal: cut.signal }); if (r.ok) h = await r.json(); } catch (e) { /* no answer: said so below */ }
    clearTimeout(late); busy = false; if (me !== shown) return;
    health = h; at = performance.now(); say();
  };
  ask();
  let n = 0; const t = setInterval(() => { if (me !== shown) { clearInterval(t); return; } if (++n % POLL === 0) ask(); if (at) say(); }, 1000);   // the countdown runs between the answers
}
onBack(() => ask()); window.addEventListener('online', () => ask());

export { hideOver, showLost, showOver };
