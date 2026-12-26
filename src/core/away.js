/* ---------- the page put aside and taken back ----------
   A call, a locked screen, the home button, another tab: the page is hidden, draws no frames, and a phone may stop it
   altogether. It does not promise to tell what became of the fingers on the glass (no pointerup, sometimes no blur), so
   whoever holds something asks here: onAway — let go of it now, onBack(ms) — look round, the page was away for ms.
   The time is of the wall clock: performance.now() may stand still while a phone sleeps. */
const outs = [], backs = [];
let since = 0;
const run = (list, v) => { for (const f of list) try { f(v); } catch (e) { console.error(e); } };
function go() { if (!since) { since = Date.now(); run(outs); } }
function come() { if (since && !document.hidden) { const ms = Date.now() - since; since = 0; run(backs, ms); } }
document.addEventListener('visibilitychange', () => { if (document.hidden) go(); else come(); });
window.addEventListener('pagehide', go); window.addEventListener('pageshow', come);
const onAway = f => { outs.push(f); }, onBack = f => { backs.push(f); };

export { onAway, onBack };
