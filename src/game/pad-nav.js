/* ---------- the windows by a gamepad ----------
   Whatever window is open (the start card, the lobby, the settings, the store, the inventory, the Esc menu), the cross and
   the left stick move the focus to the nearest control on that side, A presses it, B closes the window, the bumpers turn
   its tabs, the right stick scrolls. A slider and a list take left and right of the cross for their value; the left stick
   always moves the focus, so it is the way off them. The windows know nothing of it: they get the clicks, the changes
   and the Escape they get from a mouse and a keyboard. */
const PICK = 'button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="radio"]';
const NOT = 'input[type="color"], input[type="hidden"], [aria-hidden="true"], [aria-hidden="true"] *';
const seen = el => (el.checkVisibility ? el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) : true) && el.getClientRects().length > 0;
const list = root => [...root.querySelectorAll(PICK)].filter(el => !el.disabled && !el.matches(NOT) && seen(el));
const adjusts = el => el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && el.type === 'range');

let cur = null, rootNow = null, box = null;   // the control lit, its window, where it stood (a window drawn anew loses the element: the nearest to the place is taken)
function light(el, scroll = true) {
  if (cur && cur !== el) cur.classList.remove('pad-focus');
  cur = el; if (!el) return;
  el.classList.add('pad-focus');
  if (document.activeElement !== el) el.focus({ preventScroll: true });
  if (scroll) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  box = el.getBoundingClientRect();
}
function navClear() { if (cur) cur.classList.remove('pad-focus'); cur = rootNow = box = null; }
// the first control of a window: the one the window itself has focused, its main button, its first one. While the main
// button is not ready («Играть онлайн» as the city loads) none is lit until a side is pressed (any): A must not press its neighbour
function first(root, any) {
  const all = list(root), a = document.activeElement;
  if (!any && !all.includes(a) && [...root.querySelectorAll('.go, .main')].some(el => el.disabled && seen(el))) return null;
  return all.includes(a) ? a : all.find(el => el.matches('.go, .main')) || all.find(el => el.matches('[aria-selected="true"], [aria-checked="true"]')) || all.find(el => !/close/i.test(el.id) && el.type !== 'search') || all[0] || null;
}
/* the nearest control from the box r on the side (dx, dy): the gap along the way, and the gap across it, dearer — a
   neighbour in the same row or column wins over a nearer one aside. strict: only one in the same column */
function nearest(all, r, dx, dy, from, strict) {
  let best = null, cost = Infinity;
  for (const el of all) {
    if (el === from) continue;
    const q = el.getBoundingClientRect();
    const along = dx > 0 ? q.left - r.right : dx < 0 ? r.left - q.right : dy > 0 ? q.top - r.bottom : r.top - q.bottom;
    const size = dx ? Math.min(r.width, q.width) : Math.min(r.height, q.height);
    if (along < -size * 0.5) continue;   // not on that side: it overlaps by more than half
    const mid = dx ? (q.left + q.right - r.left - r.right) * dx : (q.top + q.bottom - r.top - r.bottom) * dy;
    if (mid <= 0) continue;
    const across = dx ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right);
    if (strict && across > 0) continue;
    const off = dx ? Math.abs(q.top + q.bottom - r.top - r.bottom) / 2 : Math.abs(q.left + q.right - r.left - r.right) / 2;
    const c = Math.max(0, along) + across * 3 + off * 0.15;
    if (c < cost) { cost = c; best = el; }
  }
  return best;
}
function fire(el, ...types) { for (const t of types) el.dispatchEvent(new Event(t, { bubbles: true })); }
function adjust(el, d) {
  if (el instanceof HTMLSelectElement) {
    const o = [...el.options]; let i = el.selectedIndex;
    do i += d; while (o[i] && (o[i].disabled || o[i].hidden));
    if (o[i]) { el.selectedIndex = i; fire(el, 'input', 'change'); }
    return;
  }
  const before = el.value; if (d > 0) el.stepUp(); else el.stepDown();
  if (el.value !== before) fire(el, 'input', 'change');
}
// the window drawn anew under the focus: the control that stands where the lost one stood
function hold(root) {
  if (root !== rootNow) { if (cur) cur.classList.remove('pad-focus'); cur = null; rootNow = root; box = null; }
  if (cur && cur.isConnected && root.contains(cur) && !cur.disabled && seen(cur)) { if (!cur.classList.contains('pad-focus')) cur.classList.add('pad-focus'); return; }
  if (cur) { cur.classList.remove('pad-focus'); if (cur.isConnected) box = null; }   // hidden, not redrawn: the window went on to another step, and begins from its own first control
  cur = null; if (!box) return;
  const all = list(root), x = box.left + box.width / 2, y = box.top + box.height / 2; let best = null, d = Infinity;
  for (const el of all) { const q = el.getBoundingClientRect(), l = Math.hypot(q.left + q.width / 2 - x, q.top + q.height / 2 - y); if (l < d) { d = l; best = el; } }
  if (best) light(best, false);
}
const navOn = root => (cur && root.contains(cur) ? cur : null);
function navStart(root) { hold(root); if (!cur) light(first(root)); return cur; }
function navMove(root, dx, dy, stick) {
  hold(root);
  if (!cur) { light(first(root, true)); return; }
  if (dx && !stick && adjusts(cur)) { adjust(cur, dx); return; }
  // first in the scrolled box of the focus (the other column of the settings lies nearer in sense than the tabs over it), then in the whole window
  const all = list(root), r = cur.getBoundingClientRect(), own = scrollBox(cur, root);
  const to = (own && nearest(all.filter(el => own.contains(el)), r, dx, dy, cur, !dx)) || nearest(all, r, dx, dy, cur);
  if (to) light(to);
  else if (dy) { const s = scroller(root); if (s) s.scrollTop += dy * 120; }   // the end of the controls: the text under them
}
function navPress(root) {
  hold(root);
  if (!cur) { light(first(root)); return null; }
  const el = cur;
  if (el instanceof HTMLSelectElement) { const last = el.selectedIndex; adjust(el, 1); if (el.selectedIndex === last) { el.selectedIndex = 0; fire(el, 'input', 'change'); } }
  else if (el instanceof HTMLInputElement && !/^(checkbox|radio|button|submit)$/.test(el.type)) el.focus();
  else el.click();
  return el;
}
// B: the Escape of a keyboard; a modal dialog hears it as its «cancel»
function navBack(root) {
  if (root.localName === 'dialog' && root.open) { if (root.dispatchEvent(new Event('cancel', { cancelable: true }))) root.close(); return; }
  const at = document.activeElement || document.body, o = { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true };
  at.dispatchEvent(new KeyboardEvent('keydown', o)); at.dispatchEvent(new KeyboardEvent('keyup', o));
}
// the bumpers: the next tab of the window; without tabs — false
function navTab(root, d) {
  const bar = [...root.querySelectorAll('[role="tablist"]')].find(seen); if (!bar) return false;
  const tabs = [...bar.querySelectorAll('[role="tab"]')].filter(seen), i = tabs.findIndex(t => t.getAttribute('aria-selected') === 'true');
  if (!tabs.length) return false;
  const t = tabs[(Math.max(0, i) + d + tabs.length) % tabs.length]; t.click(); if (t.isConnected) light(t);
  return true;
}
// what the right stick scrolls: the scrolled box round the focus, else the biggest one of the window
const scrolls = el => el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY);
const scrollBox = (el, root) => { for (let e = el.parentElement; e && e !== root.parentElement && e !== document.body; e = e.parentElement) if (scrolls(e)) return e; return null; };
function scroller(root) {
  const own = cur && scrollBox(cur, root); if (own) return own;
  let best = scrolls(root) ? root : null, area = best ? best.clientHeight * best.clientWidth : 0;
  for (const e of root.querySelectorAll('div, section, ul, main')) { const a = e.clientHeight * e.clientWidth; if (a > area && scrolls(e)) { best = e; area = a; } }
  return best;
}
let scrollEl = null, scrollRoot = null;
function navScroll(root, px) {
  if (!px) { scrollEl = null; return; }
  if (!scrollEl || scrollRoot !== root || !scrollEl.isConnected) { scrollEl = scroller(root); scrollRoot = root; }
  if (scrollEl) scrollEl.scrollTop += px;
}
const navAdjusts = () => !!cur && adjusts(cur);

export { navAdjusts, navBack, navClear, navMove, navOn, navPress, navScroll, navStart, navTab };
