/* ---------- the interface of a fight, drawn once before it is needed ----------
   The page is painted by the video card too: for each new kind of painting (a gradient seen through, a stroke with a gradient, a
   blurred glass, a cut-out shape) the browser builds a program of its own, at the moment the first such thing appears, in the very
   process that draws the city, and the city waits. The players' Chrome paints with Skia Graphite, whose programs are the dearest:
   50–190 ms each on the bench, up to a second on the owner's own screen (2026-12-30): the first bullet, the crash of a car, the
   first grenade, the card of the dead, each panel of an event stopped the game.

   warmHud(): copies of all that a fight may show, in every look it has (LOOKS), stand for FRAMES frames each where the real ones
   will, right over the canvas of the city, while the loading screen still covers them (src/main.js). The browser does not paint what
   is covered whole, so the screen on top is let through by a 250th part (VEIL) meanwhile: too little to be seen.
   They must be painted as the real ones will be, or another program is built and the one of the fight still waits: at first the
   copies lay in one faint box over the page, a layer of its own, in which the red edge of a hit was not itself seen through and the
   glass had nothing behind it, and the fight built its programs all the same.
   Copies, for the code looks at the real ones; they stand at the end of the page, so whoever asks for an id gets the real one.
   A new part of the interface that comes up in the middle of a fight belongs in LOOKS. What was missed is found by
   ENTRY=1 TRACE=gpu.dawn node tools/bench.mjs (docs/tools-and-sources.md). */
const FRAMES = 4, VEIL = 0.996;

const made = (cls, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; return e; };
function copyOf(id) {
  const real = document.getElementById(id); if (!real) return null;
  const c = real.cloneNode(true); for (const e of [c, ...c.querySelectorAll('[hidden]')]) e.hidden = false;
  for (const e of c.querySelectorAll('input, button, textarea, select')) e.tabIndex = -1;
  return c;
}
// a copy with this style and these attributes; more(copy): what the code of the fight puts into it
const look = (id, css = '', set = {}, more = null) => () => {
  const c = copyOf(id); if (!c) return null; c.style.cssText += ';' + css;
  for (const k in set) if (k === 'class') c.classList.add(...set[k].split(' ')); else c.setAttribute(k, set[k]);
  more?.(c); return c;
};
const all = (c, sel, f) => c.querySelectorAll(sel).forEach(f);
// the arcs of the throw half filled. A gradient of a picture that is hidden (the real one) paints nothing: the copy strokes with its own
const charge = c => { const g = c.querySelector('linearGradient'); if (g) g.id += 'Warm'; all(c, '.ng-fill', e => { e.style.strokeDashoffset = '20'; if (g && !c.dataset.kind) e.style.stroke = `url(#${g.id})`; }); };
const feedRows = c => all(c, '#mpFeed', e => e.append(...['', 'mine', 'dead', 'sys', 'coin'].map(k => made(k, 'Бой ➜ 🎯 🎁 ⚡'))));
const chips = c => {
  const svg = '<svg viewBox="0 0 24 24"><path d="M12 3v18M5 8h14"/></svg>';
  all(c, '#holyPoints', e => e.append(...['', 'owned mine', 'owned rival', 'contest'].map(k => made('holy-chip ' + k, svg + '<b>Храм</b><small class="holy-who">ваш</small><div class="holy-prog"><i style="width:41.3%"></i></div>'))));
  all(c, '#holyBuffs', e => e.append(made('holy-buff', svg)));
};
const only = id => c => { panels(c); for (const e of [...c.children]) if (e.id !== id) e.remove(); };   // an event has the column to itself as a rule
const panels = c => { chips(c); all(c, '.siege-side', (e, i) => e.classList.add(i ? 'wait' : 'kbd')); all(c, '#siegeProgFill', e => { e.style.width = '41.3%'; }); all(c, 'b:empty, small:empty, .drone-note, .siege-note', e => { e.textContent = 'Ивент'; }); };
const tags = () => {
  const box = made(''); box.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden';
  const at = (e, x) => { e.style.transform = `translate(${x}px, 300.5px)`; box.append(e); };
  at(made('mp-tag', '<span class="nm">Бой</span><i class="mk"></i>'), 400.5); at(made('mp-tag mate named marked speaking', '<span class="nm">Бой</span><i class="mk"></i>'), 600.5);
  at(made('mp-float', '34'), 700.5); at(made('mp-float head', '100'), 760.5); at(made('mp-float kill', '100'), 820.5);
  at(made('cargo-label', 'Груз'), 900.5); at(made('holy-label', 'Храм'), 980.5); at(made('siege-label', 'Алтарь'), 1060.5);
  box.lastChild.previousSibling.style.opacity = '.6'; return box;
};
const plain = cls => () => { const e = document.querySelector('.' + cls); if (!e) return null; const c = e.cloneNode(true); for (const x of [c, ...c.querySelectorAll('[hidden]')]) x.hidden = false; c.style.display = cls === 'car-hud' ? 'flex' : 'block'; return c; };
/* The glow and the shadow of a shape (filter: drop-shadow) are blurred by a program for each width of the blur, and a mark that jumps in
   grows: every width up to the widest */
const glows = () => { const box = made('', [0.4, 0.7, 1, 1.5, 2, 2.6, 3.3, 4, 5, 6, 7, 8, 10, 12].map((r, i) => `<i style="position:fixed;left:${60 + 50 * i}px;top:90px;width:${i % 2 ? 9 : 26}px;height:26px;background:#fff;border-radius:3px;filter:drop-shadow(0 0 ${r}px #e22);will-change:transform"></i>`).join('')); return box; };
// the inventory with a thing in every kind of slot (src/game/inventory.js build)
let picture = '';   // a small picture of its own, unpacked before it is asked for
async function drawPicture() { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#9ab'; x.arc(48, 48, 40, 0, 7); x.fill(); picture = c.toDataURL(); const i = new Image(); i.src = picture; await i.decode(); }
const things = c => all(c, '#mpInvBody', e => {
  all(c, '#mpInvMe', m => { m.innerHTML = '<b>Игрок</b><span class="inv-hp" data-hp="mid"><small>HP</small><b>60</b><span class="inv-hpbar"><i style="width:41.3%"></i></span></span>'; });
  const pic = `<span class="inv-pic"><img src="${picture}" alt=""></span>`, slot = (cls, kind, more = '') => `<div class="inv-slot ${cls}" data-kind="${kind}"><kbd class="inv-key">1</kbd>${pic}${more}</div>`;
  const gun = on => slot('inv-w filled ' + on, 'gun', '<b class="inv-hand">в руках</b><span class="inv-w-line"><b class="inv-w-name">АК</b><span class="inv-w-ammo">30</span></span><button class="inv-slot inv-att filled" type="button" tabindex="-1">' + pic + '</button><span class="inv-w-mag"><i style="width:41.3%"></i><i class="rl" style="width:23.7%"></i></span>');
  e.innerHTML = `<div class="inv-col inv-eq"><section class="inv-sec"><div class="inv-head"><h3>Оружие</h3><small>на игроке</small></div><div class="inv-ws">${gun('on')}${gun('lent')}</div></section><section class="inv-sec"><div class="inv-belt">${slot('inv-b filled', 'nade', '<b class="inv-cnt">2</b>')}${slot('inv-b empty', 'smoke', '<b class="inv-cnt">0</b>')}</div></section></div>` +
    `<div class="inv-col inv-bag"><section class="inv-sec"><div class="inv-pack" style="--cols:5">${slot('inv-c filled', 'gun', '<small class="inv-lbl">АК</small>')}${slot('inv-c filled', 'med')}${slot('inv-c', 'x')}<div class="inv-slot inv-c"><span class="inv-pic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5.5"/></svg></span></div></div><div class="inv-card">${pic}</div></section></div>`;
});
const chat = c => all(c, '#mpChatLog', e => e.append(made('line', '<b class="tf">Игрок</b> привет'), made('line team', '<b>Игрок</b> привет')));

/* What is on the screen at once, a set after a set. Half seen through (opacity) whatever flares up and fades: seen through it is
   painted by another program than whole */
const LOOKS = [
  [look('hud'), look('cross', '', { class: 'reloading' }), look('mpHud', '', {}, feedRows), look('mpChat', 'display:block', {}, chat), look('mpVoice', 'display:flex', { 'data-talk': '1' }), look('mpItemHint'), look('mpHints', '', {}, c => { c.innerHTML = '<span>G — граната</span>'; }), tags],
  [look('mpHurt', 'opacity:.8', {}, c => all(c, 'i', e => { e.style.transform = 'rotate(.7rad)'; })), look('mpSupp', 'opacity:.4'), look('mpHit'), look('mpBurn')],
  [look('mpHurt', 'opacity:.3', {}, c => all(c, 'i', e => { e.hidden = true; })), look('mpHit', '', { class: 'head' }), look('mpFlash', 'opacity:.4'), look('mpHud', '', {}, c => all(c, '#mpStat', e => { e.dataset.hp = 'low'; }))],
  [look('nadeUi', '', {}, charge), look('nadeMenu'), look('nadeWarn', 'left:300.5px;top:200.5px;--ang:.7rad', { 'data-edge': '1' }), look('mpHit', '', { class: 'kill' })],
  [look('nadeUi', '', { 'data-full': '1' }, charge), look('nadeMenu', '', { class: 'calm' }), look('mpFlash', 'opacity:.7'), look('mpSupp', 'opacity:.8')],
  [look('nadeUi', '', { 'data-full': '1', 'data-kind': 'smoke' }, charge), look('mpCover', 'opacity:.5'), look('mpDot'), look('mpBreath')],
  [look('evStack', '', {}, only('holyHud')), look('mpBanner', '', { class: 'holy' }, c => { c.textContent = 'ЦАРЬ ГОРЫ'; }), look('holyPoint', 'transform:translate(500.5px, 300.5px)', { class: 'edge' }), look('holyFlash', 'opacity:.5')],
  [look('evStack', '', {}, c => { only('siegeHud')(c); all(c, '#siegeAltar', e => { e.hidden = true; }); }), look('mpBanner', '', { class: 'siege' }, c => { c.textContent = 'ШТУРМ'; }), look('holyPoint', 'transform:translate(500.5px, 300.5px)'), look('siegeFlash', 'opacity:.55;background:radial-gradient(ellipse at center, rgba(120,170,255,.5), rgba(63,127,214,.26) 58%, transparent 82%)')],
  [look('evStack', '', {}, c => { only('siegeHud')(c); c.firstElementChild?.classList.add('signed'); }), look('cargoPoint', 'transform:translate(700.5px, 300.5px)', {}, c => all(c, 'i', e => { e.style.transform = 'rotate(.7rad)'; }))],
  [look('evStack', '', {}, c => { panels(c); all(c, '#holyHud, #siegeHud', e => e.remove()); }), glows],
  [look('stormHurt', '', { class: 'hit' }), look('stormTint'), look('stormFlash', 'opacity:.5'), plain('car-hud'), plain('car-tip')],
  [look('mpScope'), look('mpHud', '', {}, feedRows)],
  [look('mpScope', '', { 'data-ret': 'red' }), look('mpHurt', 'opacity:.6')],
  [look('mpDead', '', {}, c => all(c, '#mpDeadHow', e => { e.innerHTML = '<span>АК</span><span class="hd">в голову</span>'; })), look('mpHud', '', {}, feedRows)],
  [look('mpInv', 'z-index:8', {}, things), look('mpHurt', 'opacity:.5'), look('hud', '', {}, c => all(c, '.bar', e => { e.style.cssText += ';opacity:.5;background:var(--hud-glass);backdrop-filter:var(--hud-blur)'; }))],   // the bar of buttons fades in with the mouse let go
  [look('mpBoard', '', {}, c => all(c, '#mpBoardList', e => { e.innerHTML = '<div>Игрок 1</div>'; })), look('mpFlash', 'opacity:.2')],
  [look('mpDead', '', {}, c => all(c, '#mpRespawn', e => { e.disabled = false; })), look('mpCover', 'opacity:.7')],
];

let done = false;
// nextFrame(): after the next frame of the page is drawn (src/ui/loading.js)
async function warmHud(nextFrame) {
  if (done) return; done = true;
  const tops = ['start', 'auth'].map(id => document.getElementById(id)).filter(e => e && !e.hidden), view = document.getElementById('view'); if (!tops.length || !view) return;
  const box = made('mp ffa'); box.setAttribute('aria-hidden', 'true'); box.inert = true; box.style.display = 'contents'; document.body.append(box);   // no box of its own: its children lie among the real ones
  const shown = view.classList.contains('shown'); for (const e of tops) e.style.opacity = VEIL; view.classList.add('shown');
  try {
    await drawPicture();
    for (const set of LOOKS) {
      box.replaceChildren(...set.map(f => f()).filter(Boolean));
      for (let i = 0; i < FRAMES; i++) await nextFrame();
    }
  } catch (e) { console.error(e); } finally {
    box.remove(); if (!shown && !document.body.classList.contains('mp')) view.classList.remove('shown'); for (const e of tops) e.style.opacity = '';
  }
}

export { warmHud };
