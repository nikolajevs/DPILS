/* The two pages of the rules, https://<site>/privacy and /terms: what the game keeps about a player and why, and what a
   player agrees to with an account. The texts are privacy.html and terms.html beside this file; change them together with
   what the server really does, and the date in DATED with them. Google asks for both addresses before it shows the name of
   the game at the sign-in, and wants them readable without an account.
   Who answers for the site is not in the repository: the owner types it into the admin panel (the tab «Вход и почта»,
   auth-settings.mjs owner), and {{owner}}, {{contact}} and {{mail}} are filled from there at every request. */
import fs from 'node:fs';

const DATED = '2 января 2027 года';
const PAGES = { '/privacy': ['privacy.html', 'Политика конфиденциальности'], '/terms': ['terms.html', 'Условия игры'] };
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const STYLE = `:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;background:#06151f;color:#dce8ee;font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header,main,footer{max-width:760px;margin:0 auto;padding:0 20px}
header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 24px;padding-top:24px;padding-bottom:18px;border-bottom:1px solid #c1e6f42e}
.logo{font-weight:800;font-style:italic;font-size:22px;letter-spacing:.01em;color:#fffaf1;text-decoration:none}.logo b{color:#ffc15b}
nav{display:flex;flex-wrap:wrap;gap:4px 20px;font-size:15px}
a{color:#ffc15b;text-underline-offset:3px}a:focus-visible{outline:2px solid #ffc15b;outline-offset:3px;border-radius:2px}nav a[aria-current]{color:#dce8ee;text-decoration:none}
main{padding-top:30px;padding-bottom:40px;overflow-wrap:break-word}
h1{margin:0 0 6px;font-size:clamp(28px,5vw,38px);line-height:1.15;color:#fffaf1}h2{margin:38px 0 10px;font-size:21px;line-height:1.3;color:#fffaf1}
p{margin:0 0 12px}ul{margin:0 0 12px;padding-left:22px}li{margin:6px 0}.date{color:#9fb6c2;font-size:15px}
.short{margin:24px 0;padding:16px 20px;background:#102734;border-radius:12px}.short ul{margin:0}
dl{margin:0}dt{margin-top:18px;font-weight:650;color:#fffaf1}dd{margin:4px 0 0}dd small{display:block;margin-top:3px;color:#9fb6c2;font-size:15px}
footer{padding-top:18px;padding-bottom:40px;border-top:1px solid #c1e6f42e;font-size:15px;color:#9fb6c2}`;
const shell = (at, title, body) => `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — DVINSKOPS</title>
<meta name="description" content="${title} онлайн-игры DVINSKOPS"><link rel="icon" href="/favicon.svg"><style>${STYLE}</style></head>
<body><header><a class="logo" href="/">DVINSK<b>OPS</b></a><nav aria-label="Правила">${Object.entries(PAGES).map(([p, [, t]]) => `<a href="${p}"${p === at ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav></header>
<main><h1>${title}</h1><p class="date">Действует с ${DATED}</p>
${body}</main><footer><a href="/">Вернуться в игру</a></footer></body></html>`;

export function createLegal({ settings }) {
  const pages = Object.fromEntries(Object.entries(PAGES).map(([p, [file, title]]) => [p, shell(p, title, fs.readFileSync(new URL(file, import.meta.url), 'utf8'))]));
  function words() {
    const o = settings.owner, link = o && `<a href="mailto:${esc(o.email)}">${esc(o.email)}</a>`, host = settings.smtp?.host.replace(/^smtp[\w-]*\./, '');
    return {
      owner: o ? [`<strong>${esc(o.name)}</strong>`, o.reg && 'регистрационный номер ' + esc(o.reg), o.address && esc(o.address), 'email ' + link].filter(Boolean).join(', ') + '.' : 'Владелец сайта. Имя и адрес для связи скоро появятся здесь.',
      contact: o ? 'на ' + link : 'владельцу сайта',
      mail: host ? ` (${esc(host)})` : '',
    };
  }
  // true when the request was for one of the pages
  function route(req, res) {
    const at = req.url.split('?')[0].replace(/(.)\/$/, '$1');
    if (!Object.hasOwn(pages, at) || (req.method !== 'GET' && req.method !== 'HEAD')) return false;
    const w = words(), html = pages[at].replace(/\{\{(\w+)\}\}/g, (_, k) => w[k]);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': Buffer.byteLength(html), 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" });
    res.end(req.method === 'HEAD' ? undefined : html);
    return true;
  }
  return { route };
}
