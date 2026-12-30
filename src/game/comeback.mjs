/* What the panel of a lost connection (src/ui/over-panel.js) says of the round, and whether one can go back into it.
   h: the answer of /health, null when there is none; late: how long ago it came, ms; srv, n: the server and the match the player was in; out: the storm
   has taken him. The rules are the server's (the door of the match in server/game.mjs): its first half hour lets anybody
   in, later only who has played in it, and nobody the storm took. The server still has the last word at the join. */
export const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss; };

export function comeback(h, { srv, n, out }, late = 0) {
  if (!h || !h.ok) return { can: false, text: 'Сервер пока не отвечает. Проверьте интернет: как только связь вернётся, можно будет продолжить.' };
  const s = (h.servers || [h]).find(v => v.id === srv);
  if (!s) return { can: false, text: 'Этого сервера больше нет в списке. Выберите другой в лобби.' };
  const m = s.match;
  if (!m) return { can: true, text: 'Бой продолжается.' };
  const left = k => clock(m[k] - late), next = left('left');
  if (m.phase === 'over') return { can: false, text: `Раунд завершён. Новый через ${next}.` };
  if (n != null && m.n !== n) {
    return m.phase === 'fight' && m.open && m.joinLeft > late ? { can: true, text: `Ваш раунд закончился, идёт новый. Вход открыт ещё ${left('joinLeft')}.` }
      : { can: false, text: `Ваш раунд закончился, вход в новый уже закрыт. Следующий через ${next}.` };
  }
  if (m.phase === 'storm') {
    return out ? { can: false, text: `Шторм уже забрал вас в этом раунде. Новый через ${next}.` }
      : { can: true, text: `Раунд продолжается, идёт шторм${s.storm ? `: в живых ${s.storm.alive}` : ''}. Жизнь одна, счёт сохранён.` };
  }
  return { can: true, text: `Раунд продолжается, шторм через ${left('stormIn')}. Счёт сохранён.` };
}
