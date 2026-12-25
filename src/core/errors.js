/* ---------- the errors of the page ----------
   Counted from the first script on and shown by the panel of F3 (src/ui/debug-panel.js): a screenshot then tells that
   something broke, and what. Counted are the uncaught errors, the rejected promises nobody handled, the files that did
   not load (a script, a picture of the page) and everything written with console.error — a message of the server that
   failed (mp.js) and a shader that did not compile (three.js) end there. The console gets them as before. */
const ERRORS = { n: 0, last: '' };
function note(e) {
  ERRORS.n++;
  try { ERRORS.last = String(e && e.message || e).replace(/\s+/g, ' ').trim().slice(0, 90); } catch (err) { ERRORS.last = '?'; }
}
window.addEventListener('error', e => {
  const t = e.target;
  note(t && t !== window && (t.src || t.href) ? 'не загрузился ' + String(t.src || t.href).split('/').pop() : e.error || e.message);
}, true);   // in the capture: the error of an element does not bubble
window.addEventListener('unhandledrejection', e => note(e.reason));
const write = console.error;
console.error = function (...a) { note(a.find(v => v instanceof Error) || a.join(' ')); return write.apply(this, a); };

export { ERRORS };
