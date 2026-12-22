import { SOC, onSocial, socialSend } from '../game/social.js';
import { account } from '../game/identity.js';
import { SET, keyName, onChange } from '../game/settings.js';
import { keys } from '../game/player.js';
import { addLine } from '../game/chat.js';

/* ---------- the team panel: make a team, invite friends, play together ----------
   The social side of the game over src/game/social.js. The panel opens from the start card (the «Команда» row under
   the account), from the lobby of the online match, and in the fight from the bar or by its key (P).
   Without a team it makes one (a name and a short tag) and lists the invitations to accept or decline; in a team it
   shows the members — online or not, and where: in the lobby, in a fight, in the storm (a teammate who fights can be
   joined: «К нему» opens the same door on the start card) — invites by nick or from the list of players online, keeps
   the invitations sent, the team chat, and the leader's tools (make leader, remove, disband).
   An invitation that arrives anywhere pops up as a card in the corner, and so does the news that a teammate came online. Switching teams requires confirmation. In a fight the mouse is
   the gun's, so the card names the key that opens the panel. The team chat also runs through the fight's chat log.
   The server (server/game.mjs) makes teammates allies in the free-for-all and the storm. */
const $ = id => document.getElementById(id);
const panel = $('teamPanel'), body = $('teamBody'), toasts = $('teamToasts');
const WHERE = { lobby: 'в лобби', game: 'в бою', storm: 'в шторме' };
const inGame = () => document.body.classList.contains('mp');
const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return n + ' ' + (a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many); };
// a small builder: h('b', { class: 'x', onclick }, 'text', child…) — the text of the players goes in as text, never as markup
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids) if (c != null && c !== false) e.append(c);
  return e;
}
const tagChip = tag => h('span', { class: 'tm-tag', text: tag });

// Paths in the same 24px grid as the lobby icons.
const paths = {
  shield: 'M12 2 3.5 5v6c0 5 4 9 8.5 11 4.5-2 8.5-6 8.5-11V5L12 2ZM12 8v7m-3.5-3.5h7',
  mail: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2Zm-2 2 10 7L22 7',
  copy: 'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5q0-2-2-2H5q-2 0-2 2v8q0 2 2 2',
  chat: 'M6 4h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H9l-6 4V7a3 3 0 0 1 3-3ZM8 9h8m-8 4h5',
  send: 'M3 11 21 3l-7 18-3-7-8-3Zm8 3L21 3',
  add: 'M2 20c0-7.5 14-7.5 14 0M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM19 7v6m-3-3h6',
  plus: 'M12 5v14M5 12h14',
  crown: 'M3 6l5 5 4-7 4 7 5-5-2 11H5L3 6ZM6 20h12',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  more: 'M5 12h.2m6.8 0h.2m6.8 0h.2',
};
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', paths[name]); svg.append(path);
  return svg;
}
const button = (label, onclick, cls = '') => h('button', { type: 'button', class: cls, onclick }, label);
const heading = (symbol, text) => h('h3', {}, icon(symbol), text);
const low = name => name.toLowerCase();
const compact = matchMedia('(max-width: 720px)');
const promptBox = $('tmPrompt');
let onlineTimer = 0, msgTimer = 0, viewKey = '', section = 'roster';

function openTeam() {
  if (panel.open) return;
  if (document.pointerLockElement) document.exitPointerLock();
  keys.clear();
  panel.hidden = false;
  toasts.replaceChildren();
  panel.showModal();
  render(true);
  onlineTimer = setInterval(askOnline, 15000);
}
function closeTeam() {
  promptBox.close(); panel.close(); panel.hidden = true;
  clearInterval(onlineTimer);
  status('');
}
function askOnline() { if (SOC.team && panel.open && section === 'invites') socialSend({ t: 'online' }); }
$('teamClose').onclick = closeTeam;
panel.addEventListener('click', e => { if (e.target === panel) closeTeam(); });
panel.addEventListener('cancel', e => { e.preventDefault(); closeTeam(); });
// Native modal focus keeps Tab inside. Keep gameplay shortcuts out, including the lobby's own Escape handler.
panel.addEventListener('keydown', e => e.stopPropagation());
body.addEventListener('input', () => { if ($('teamMsg').dataset.kind === 'err') status(''); });
window.addEventListener('keydown', e => {
  if (e.code !== SET.keys.team || e.repeat || !inGame() || e.ctrlKey || e.metaKey || e.altKey || promptBox.open) return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  e.preventDefault(); e.stopPropagation();
  if (panel.open) closeTeam(); else openTeam();
}, true);
for (const id of ['bTeamStart', 'bTeamLobby', 'bTeam']) { $(id).onclick = openTeam; $(id).disabled = false; }

function status(text, kind) {
  const s = $('teamMsg');
  s.textContent = text; s.dataset.kind = kind || '';
  clearTimeout(msgTimer);
  if (text) msgTimer = setTimeout(() => { s.textContent = ''; }, 6000);
}
function promptTeam(title, detail, label, action) {
  $('tmQuestion').textContent = title;
  $('tmExplain').replaceChildren(detail);
  $('tmCancel').hidden = !action;
  const ok = $('tmConfirm');
  ok.textContent = label;
  ok.className = action ? 'tm-danger' : 'tm-primary';
  ok.onclick = () => { promptBox.close(); if (action) action(); };
  promptBox.showModal();
}
$('tmCancel').onclick = () => promptBox.close();
$('tmRules').onclick = () => {
  const rules = [
    'В команде до ' + SOC.max + ' игроков. Приглашать по нику может каждый участник. Приглашения действуют неделю.',
    'В начале раунда вы появляетесь рядом. Пули, гранаты и напалм союзников не наносят вам урон.',
    'На карте союзники отмечены зелёным. Перед ником каждого игрока виден тег команды.',
    'В бою нажмите ' + keyName(SET.keys.teamChat) + ', чтобы написать только своим.',
    'В «Царе горы» вы удерживаете храм вместе. В «Шторме» для победы команды достаточно одного выжившего.',
  ];
  promptTeam('Правила команды', h('ul', {}, ...rules.map(text => h('li', { text }))), 'Понятно');
};

// Only rebuild the forms when the player joins or leaves a team. Presence, invitations and chat
// update independently, without taking focus away from an input or scrolling the chat.
function render(first = false) {
  if (!panel.open) return;
  const wait = !account() ? 'Войдите в аккаунт, чтобы создать команду или вступить в неё.'
    : SOC.off ? 'На этом сервере команды выключены.' : !SOC.on ? 'Подключаемся к серверу команд…' : '';
  const t = !wait && SOC.team, key = wait || SOC.me + '/' + (t ? t.id : '');
  $('tmKicker').textContent = t ? 'Моя команда' : 'DVINSKOPS';
  $('tmCrest').hidden = !t;
  $('tmCrest').textContent = t ? t.tag : '';
  $('teamTitle').textContent = t ? t.name : 'Команда';
  $('teamTitle').classList.toggle('long', t && t.name.length > 14);
  $('tmSize').textContent = t ? t.members.length + ' из ' + t.max : 'До ' + SOC.max + ' игроков';
  if (t) $('tmSize').prepend(h('span', { text: 'В составе' }));
  $('tmPresence').hidden = !t;
  if (t) $('tmPresence').textContent = 'В сети ' + t.members.filter(m => m.where).length;
  if (viewKey !== key) {
    promptBox.close(); status('');
    viewKey = key;
    body.replaceChildren();
    body.className = 'tm-body ' + (wait ? 'tm-wait' : t ? 'tm-members' : 'tm-start');
    if (wait) body.textContent = wait;
    else if (t) teamView(); else noTeamView();
    first = true;
  }
  if (wait) { $('teamClose').focus(); return; }
  if (t) {
    roster(t);
    invitePlayers(t);
    if (first) {
      selectSection(SOC.invites.length ? 'invites' : SOC.unread && compact.matches ? 'chat' : 'roster');
      chatHistory();
    }
  }
  invitations();
  if (first) {
    body.scrollTop = 0;
    if (!t && !compact.matches && !inGame() && !SOC.invites.length) $('tmName').focus({ preventScroll: true });
  }
  // A state update can remove the focused form or member action during a fight.
  if (!panel.contains(document.activeElement)) $('teamClose').focus({ preventScroll: true });
}
function noTeamView() {
  const name = h('input', { id: 'tmName', maxlength: 24, autocomplete: 'off', spellcheck: 'false', placeholder: 'Двинские волки' });
  const tag = h('input', { id: 'tmTag', maxlength: 4, autocomplete: 'off', spellcheck: 'false', placeholder: 'DVN' });
  const preview = tagChip('DVN');
  tag.oninput = () => {
    const p = tag.selectionStart;
    tag.value = tag.value.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase().slice(0, 4);
    tag.setSelectionRange(p, p);
    preview.textContent = tag.value || tag.placeholder;
  };
  const form = h('form', { class: 'tm-create' },
    heading('shield', 'Новая команда'),
    h('label', { class: 'tm-field' }, 'Название', h('small', { text: '3–24 символа' }), name),
    h('label', { class: 'tm-field' }, 'Тег', h('small', { text: '2–4 буквы или цифры' }), tag),
    h('div', { class: 'tm-preview' }, 'В бою', preview, h('b', { text: SOC.me })),
    h('button', { class: 'tm-primary', type: 'submit' }, icon('plus'), 'Создать команду'));
  form.onsubmit = e => {
    e.preventDefault();
    const n = name.value.trim().replace(/\s+/g, ' '), t = tag.value;
    if (n.length < 3 || !/[\p{L}\p{N}]/u.test(n) || /[^\p{L}\p{N} _.\-]/u.test(n)) {
      status('Введите 3–24 символа. Подойдут буквы, цифры, пробел, точка, дефис и подчёркивание.', 'err'); name.focus(); return;
    }
    if (t.length < 2) { status('Введите 2–4 буквы или цифры для тега.', 'err'); tag.focus(); return; }
    socialSend({ t: 'create', name: n, tag: t });
  };
  const copy = button(SOC.me, async () => {
    try { await navigator.clipboard.writeText(SOC.me); status('Ник скопирован', 'ok'); }
    catch { status('Скопируйте ник вручную — ' + SOC.me, 'err'); }
  }, 'tm-copy');
  copy.append(icon('copy')); copy.title = 'Скопировать ник'; copy.setAttribute('aria-label', 'Скопировать ник ' + SOC.me);
  body.append(form, h('section', { class: 'tm-inbox' },
    h('div', { id: 'tmIncoming' }),
    h('div', { class: 'tm-share' }, h('span', { text: 'Ваш ник' }), copy)));
}
function invitations() {
  const items = SOC.invites, t = SOC.team, box = $('tmIncoming');
  const label = heading('mail', t ? 'Входящие' : 'Приглашения');
  box.hidden = !!t && !items.length;
  body.classList.toggle('has-invites', !!items.length);
  if (t) {
    $('tmCount').hidden = !items.length;
    $('tmCount').textContent = items.length;
  }
  box.replaceChildren(label);
  if (!items.length) {
    if (!t) box.append(h('div', { class: 'tm-empty' }, icon('send'),
      h('b', { text: 'Приглашений пока нет' }), 'Отправьте свой ник другу, чтобы он пригласил вас в команду.'));
    return;
  }
  label.append(h('span', { class: 'tm-count', text: items.length }));
  const list = h('div', { class: 'tm-list' });
  for (const i of items) {
    const accept = () => socialSend({ t: 'accept', team: i.team });
    const join = () => t ? promptTeam('Перейти в «' + i.name + '»?', 'Вы покинете команду «' + t.name + '». ' +
      (t.members.length === 1 ? 'Она будет распущена.' : 'Остальные приглашения исчезнут.'), 'Перейти', accept) : accept();
    list.append(h('div', { class: 'tm-inv' },
      h('div', { class: 'tm-info' }, h('b', {}, tagChip(i.tag), i.name),
        h('small', { text: plural(i.size, 'игрок', 'игрока', 'игроков') + ' · приглашает ' + i.from })),
      h('div', { class: 'tm-actions' }, button('Принять', join, 'tm-primary'),
        button('Отклонить', () => socialSend({ t: 'decline', team: i.team })))));
  }
  box.append(list);
}

function teamView() {
  const tabs = h('div', { class: 'tm-tabs', role: 'group', 'aria-label': 'Раздел команды' });
  for (const [id, label] of [['roster', 'Состав'], ['invites', 'Приглашения'], ['chat', 'Чат']]) {
    const b = button(label, () => selectSection(id));
    b.dataset.section = id;
    b.setAttribute('aria-controls', 'tm-' + id);
    if (id !== 'roster') b.append(h('span', { class: 'tm-count', id: id === 'chat' ? 'tmUnread' : 'tmCount', hidden: true }));
    tabs.append(b);
  }
  const nick = h('input', { id: 'tmInvite', maxlength: 16, autocomplete: 'off', spellcheck: 'false', placeholder: 'Ник игрока', 'aria-label': 'Ник игрока' });
  const form = h('form', { class: 'tm-inline', id: 'tmInviteForm' }, nick,
    h('button', { type: 'submit', class: 'tm-primary' }, 'Пригласить'));
  form.onsubmit = e => {
    e.preventDefault();
    const name = nick.value.trim();
    if (!name) { nick.focus(); return; }
    if (socialSend({ t: 'invite', name })) nick.value = '';
  };
  const chat = h('section', { id: 'tm-chat' }, heading('chat', 'Чат команды'));
  const say = h('input', { id: 'tmSay', maxlength: 200, autocomplete: 'off', placeholder: 'Написать команде…', 'aria-label': 'Сообщение команде' });
  const sayForm = h('form', { class: 'tm-inline' }, say,
    h('button', { type: 'submit', class: 'tm-primary', title: 'Отправить', 'aria-label': 'Отправить' }, icon('send')));
  sayForm.onsubmit = e => {
    e.preventDefault();
    const text = say.value.trim();
    if (text && socialSend({ t: 'say', text })) say.value = '';
  };
  chat.append(h('div', { id: 'tmLog', role: 'log', 'aria-label': 'Чат команды', tabindex: 0 }), sayForm);
  body.append(tabs, h('section', { id: 'tm-roster' }),
    h('section', { id: 'tm-invites' }, h('div', { id: 'tmIncoming' }), form, h('div', { id: 'tmSent' }), h('div', { id: 'tmOnline' })), chat);
}
function selectSection(id) {
  section = id === 'chat' && !compact.matches ? 'roster' : id;
  for (const b of body.querySelectorAll('[data-section]')) {
    const active = b.dataset.section === section;
    b.setAttribute('aria-pressed', String(active));
    $(b.getAttribute('aria-controls')).hidden = !active && (compact.matches || b.dataset.section !== 'chat');
  }
  if (section === 'invites') askOnline();
  if (section === 'chat' || !compact.matches) {
    if (SOC.unread || section === 'chat') $('tmLog').scrollTop = $('tmLog').scrollHeight;
    SOC.unread = 0; badges();
  }
}
compact.addEventListener('change', () => { if (panel.open && $('tmLog')) selectSection(section); });
function roster(t) {
  const target = $('tm-roster'), lead = low(t.leader) === low(SOC.me);
  const list = h('div', { class: 'tm-list' });
  const order = [...t.members].sort((a, b) => (b.leader - a.leader) || ((b.where ? 1 : 0) - (a.where ? 1 : 0)) || a.name.localeCompare(b.name, 'ru'));
  for (const m of order) {
    const self = low(m.name) === low(SOC.me);
    const name = h('b', {}, m.name, self && h('span', { class: 'tm-you', text: 'Вы' }));
    if (m.leader) name.append(h('span', { class: 'tm-lead' }, icon('crown'), 'Лидер'));
    const place = m.where ? (WHERE[m.where] || 'в сети') + (m.srv ? ' · сервер ' + m.srv : '') : 'не в сети';
    const row = h('div', { class: 'tm-mem', 'data-where': m.where || 'off' },
      h('span', { class: 'tm-avatar', 'aria-hidden': 'true', text: [...m.name][0].toUpperCase() }),
      h('div', { class: 'tm-info' }, name, h('small', { text: place })));
    if (!self && (m.where === 'game' || m.where === 'storm') && !inGame()) {
      const join = button('К нему', () => {
        closeTeam();
        if (m.srv) window.dispatchEvent(new CustomEvent('dpils-server', { detail: m.srv }));
        window.dispatchEvent(new CustomEvent('dpils-step', { detail: 'online' }));
      }, 'tm-join');
      join.title = 'Открыть лобби' + (m.srv ? ' сервера ' + m.srv : '');
      join.append(icon('arrow')); row.append(join);
    }
    if (!self && lead) {
      const actions = h('div', { class: 'tm-actions', hidden: true },
        button('Передать лидерство', () => promptTeam('Передать лидерство?', 'Новым лидером станет ' + m.name + '. Вы останетесь участником команды.', 'Передать',
          () => socialSend({ t: 'promote', name: m.name }))),
        button('Исключить', () => promptTeam('Исключить игрока?', m.name + ' покинет команду «' + t.name + '».', 'Исключить',
          () => socialSend({ t: 'kick', name: m.name })), 'tm-danger'));
      const more = button(icon('more'), () => { actions.hidden = !actions.hidden; more.setAttribute('aria-expanded', String(!actions.hidden)); }, 'tm-more');
      more.title = 'Действия с игроком ' + m.name;
      more.setAttribute('aria-label', more.title); more.setAttribute('aria-expanded', 'false');
      row.append(more, actions);
    }
    list.append(row);
  }
  const manage = h('div', { class: 'tm-manage' },
    button('Покинуть команду', () => promptTeam('Покинуть «' + t.name + '»?',
      t.members.length === 1 ? 'Вы последний участник. Команда будет распущена.' :
        lead ? 'Лидерство перейдёт к следующему участнику. Для возвращения понадобится приглашение.' : 'Чтобы вернуться, понадобится новое приглашение.',
      'Покинуть', () => socialSend({ t: 'leave' }))),
    lead && button('Распустить', () => promptTeam('Распустить «' + t.name + '»?', 'Все участники покинут команду, а её приглашения будут отменены.', 'Распустить',
      () => socialSend({ t: 'disband' })), 'tm-danger'));
  if (t.members.length < t.max) {
    const invite = button(icon('add'), () => { selectSection('invites'); $('tmInvite').focus(); }, 'tm-invite-btn');
    invite.append('Пригласить игрока');
    list.append(invite);
  }
  const top = target.querySelector('.tm-list')?.scrollTop || 0;
  target.replaceChildren(list, manage);
  list.scrollTop = top;
}
function invitePlayers(t) {
  const full = t.members.length >= t.max;
  $('tmInviteForm').hidden = full;
  const sent = $('tmSent');
  sent.replaceChildren();
  if (full) sent.append(h('p', { text: 'Команда в полном составе. Свободных мест нет.' }));
  if (t.sent.length) {
    sent.append(h('h4', { text: 'Ждут ответа · ' + t.sent.length }));
    for (const s of t.sent) sent.append(h('div', { class: 'tm-sent' },
      h('div', { class: 'tm-info' }, h('b', { text: s.name }), h('small', { text: 'Пригласил ' + s.from })),
      button('Отменить', () => socialSend({ t: 'cancel', name: s.name }))));
  }
  onlinePlayers();
}
function onlinePlayers() {
  const t = SOC.team, box = $('tmOnline');
  if (!t || !box || !panel.open) return;
  box.replaceChildren();
  if (t.members.length >= t.max) return;
  const taken = new Set([...t.members, ...t.sent].map(p => low(p.name)));
  const free = SOC.online.filter(p => !taken.has(low(p.name)));
  if (!free.length) {
    box.append(h('p', { text: 'Можно пригласить и тех, кто не в сети. Они увидят приглашение при следующем входе.' }));
    return;
  }
  box.append(h('h4', { text: 'Сейчас в сети · ' + free.length }));
  const chips = h('div', { class: 'tm-chips' });
  for (const p of free) {
    const chip = button(p.name, () => socialSend({ t: 'invite', name: p.name }));
    chip.title = 'Пригласить ' + p.name + (p.where ? ' · ' + WHERE[p.where] : '');
    if (p.tag) chip.prepend(tagChip(p.tag));
    chip.append(icon('plus')); chips.append(chip);
  }
  box.append(chips);
}
function chatHistory() {
  const log = $('tmLog');
  if (!log) return;
  log.replaceChildren(...SOC.log.map(chatLine));
  if (!SOC.log.length) log.append(h('div', { class: 'tm-empty' }, icon('chat'),
    h('b', { text: 'Сообщений пока нет' }), 'Чат видят только свои — в лобби и в бою.'));
  log.scrollTop = log.scrollHeight;
}
function chatLine(l) {
  const mine = low(l.from) === low(SOC.me), d = new Date(l.at || Date.now());
  return h('div', { class: 'tm-line' + (mine ? ' me' : '') },
    h('div', {}, h('b', { text: l.from }), h('time', { text: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') })),
    h('span', { text: l.text }));
}

/* ---------- the cards in the corner: an invitation, a teammate online, a note ---------- */
function toast(kind, parts, buttons = [], ms = 6000) {
  const box = h('div', { class: 'tm-toast ' + kind, role: kind === 'invite' ? 'alertdialog' : 'status' });
  const close = () => { box.classList.add('out'); setTimeout(() => box.remove(), 220); };
  box.append(h('div', { class: 'tm-toast-t' }, ...parts));
  if (buttons.length) {
    const row = h('div', { class: 'tm-toast-b' });
    for (const [label, cls, fn] of buttons) row.append(h('button', { class: cls, type: 'button', text: label, onclick: () => { fn(); close(); } }));
    if (inGame()) row.append(h('small', { text: keyName(SET.keys.team) + ' — панель команды' }));
    box.append(row);
  }
  box.append(h('button', { class: 'tm-toast-x', type: 'button', 'aria-label': 'Закрыть', text: '×', onclick: close }));
  toasts.prepend(box);
  while (toasts.children.length > 4) toasts.lastChild.remove();
  if (ms) setTimeout(close, ms);
}

/* ---------- the badges and the lines outside the panel ---------- */
function badges() {
  const n = SOC.invites.length, dot = !n && SOC.unread > 0;
  const unread = $('tmUnread');
  if (unread) { unread.hidden = !SOC.unread; unread.textContent = SOC.unread; }
  for (const id of ['teamBadge', 'teamBadgeHud', 'teamBadgeLobby']) { const b = $(id); if (!b) continue; b.hidden = !n && !dot; b.textContent = n ? String(n) : ''; b.classList.toggle('dot', dot); }
}
function rows() {
  const t = SOC.team, text = $('teamRowText'), lob = $('lobbyTeamText');
  text.textContent = ''; lob.textContent = '';
  if (!account()) { text.textContent = 'Команды: войдите, чтобы играть вместе с друзьями'; lob.textContent = 'Команда: нужен аккаунт'; }
  else if (SOC.off) { text.textContent = 'Команды на этом сервере выключены'; lob.textContent = ''; }
  else if (!SOC.on) { text.textContent = 'Команды: подключаюсь…'; lob.textContent = 'Команда: подключаюсь…'; }
  else if (t) {
    const on = t.members.filter(m => m.where).length;
    text.append(tagChip(t.tag), ' ', h('b', { text: t.name }), ' · в сети ' + on + ' из ' + t.members.length);
    lob.append(tagChip(t.tag), ' ', h('b', { text: t.name }), ' · в сети ' + on + ' из ' + t.members.length + ' — в бою каждый сам за себя, а вы союзники');
  } else if (SOC.invites.length) {
    const i = SOC.invites[0];
    text.append('Вас пригласили в команду ', tagChip(i.tag), ' ', h('b', { text: i.name }));
    lob.append('Вас пригласили в команду ', tagChip(i.tag), ' ', h('b', { text: i.name }));
  } else { text.textContent = 'Вы не в команде — создайте свою и пригласите друзей'; lob.textContent = 'Без команды вы сами за себя: соберите друзей, чтобы воевать вместе'; }
  $('bTeamStartL').textContent = SOC.team ? 'Моя команда' : 'Команда';
}
function refresh() { rows(); badges(); render(); }

onSocial((ev, m) => {
  if (ev === 'state') {
    if (!SOC.team) SOC.unread = 0;
    refresh(); return;
  }
  if (ev === 'log') { if (panel.open) chatHistory(); return; }
  if (ev === 'online') { onlinePlayers(); return; }
  if (ev === 'say') {
    const log = $('tmLog');
    if (log && panel.open) {
      const follow = log.scrollHeight - log.clientHeight - log.scrollTop < 30 || m.from === SOC.me;
      log.querySelector('.tm-empty')?.remove();
      log.append(chatLine(m));
      if (log.children.length > SOC.log.length) log.firstChild.remove();
      if (follow) log.scrollTop = log.scrollHeight;
      if (!$('tm-chat').hidden) SOC.unread = 0;
    }
    if (m.from !== SOC.me) {
      if (inGame()) addLine({ name: m.from, tag: m.tag, text: m.text, clanChat: true }, -1);   // the fight's chat log carries the team's lines too
      else if (panel.hidden) toast('say', [tagChip(m.tag), ' ', h('b', { text: m.from + ': ' }), m.text]);
    }
    badges(); return;
  }
  if (ev === 'invited') {
    if (!panel.hidden) return;   // the open panel lists the invitation itself
    toast('invite', [h('b', { text: m.from }), ' приглашает вас в команду ', tagChip(m.tag), ' ', h('b', { text: m.name })],
      [[SOC.team ? 'Открыть' : 'Принять', 'go', () => SOC.team ? openTeam() : socialSend({ t: 'accept', team: m.team })], ['Отклонить', 'btn', () => socialSend({ t: 'decline', team: m.team })]], 25000);
    return;
  }
  if (ev === 'came') {   // a teammate came online
    if (panel.open) status(m.name + ' теперь в сети', 'ok');
    else toast('came', [tagChip(m.tag), ' ', h('b', { text: m.name }), ' теперь в сети']);
    return;
  }
  if (ev === 'note') { if (panel.open) status(m.text, 'ok'); else toast('note', [m.text]); return; }
  if (ev === 'err') { if (!panel.hidden) status(m.text, 'err'); else toast('note err', [m.text]); }
});
onChange(() => { const k = $('bTeamKey'); if (k) k.textContent = keyName(SET.keys.team); });
$('bTeamKey').textContent = keyName(SET.keys.team);
refresh();

export { openTeam, closeTeam };
