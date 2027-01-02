/* The letters of the server: a code of six digits that proves an email or lets set a new password (auth.mjs), and the
   trial letter of the admin panel. They go through the SMTP server of the settings (auth-settings.mjs), always over TLS;
   only a server on this very machine (the tests) may be plain. */
import nodemailer from 'nodemailer';

const NAME = 'DVINSKOPS', INK = '#102837', GOLD = '#ffc15b';
const WORDS = {
  register: ['подтверждение email', 'Введите этот код на странице игры, чтобы создать аккаунт.'],
  email: ['подтверждение email', 'Введите этот код на странице игры, чтобы привязать этот email к аккаунту.'],
  reset: ['новый пароль', 'Введите этот код на странице игры и придумайте новый пароль.'],
};
const page = body => `<!doctype html><html lang="ru"><body style="margin:0;padding:32px 16px;background:#eef2f4;font:16px/1.5 Arial,sans-serif;color:${INK}"><div style="max-width:440px;margin:0 auto;padding:28px;background:#fff;border-radius:12px"><div style="font-weight:700;letter-spacing:.08em;padding-bottom:12px;border-bottom:3px solid ${GOLD}">${NAME}</div>${body}</div></body></html>`;

export function codeLetter(kind, code, minutes) {
  const [about, what] = WORDS[kind], left = `Код действует ${minutes} минут.`, other = 'Если вы этого не просили, просто удалите письмо: без кода ничего не изменится.';
  return {
    subject: `${code} — ${about} в ${NAME}`,
    text: `${what}\n\n${code}\n\n${left}\n${other}\n`,
    html: page(`<p>${what}</p><p style="font:700 34px/1.2 monospace;letter-spacing:.2em;margin:20px 0">${code}</p><p>${left}</p><p style="color:#5b7280;font-size:14px">${other}</p>`),
  };
}
export const trialLetter = () => ({ subject: `${NAME}: проверка почты`, text: 'Почта игры работает: игроки будут получать письма с кодами.\n', html: page('<p>Почта игры работает: игроки будут получать письма с кодами.</p>') });

export async function sendMail(smtp, to, letter) {
  const here = ['localhost', '127.0.0.1'].includes(smtp.host), secure = [465, 2465].includes(smtp.port);
  const way = nodemailer.createTransport({ host: smtp.host, port: smtp.port, secure, requireTLS: !secure && !here, auth: { user: smtp.user, pass: smtp.pass }, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000, disableFileAccess: true, disableUrlAccess: true });
  try { await way.sendMail({ from: { name: NAME, address: smtp.from }, to: { name: '', address: to }, ...letter }); } finally { way.close(); }
}
