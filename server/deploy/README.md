# Развёртывание игрового сервера на VPS (Debian/Ubuntu)

**С 19.11.2026 VPS — единственный продакшен проекта: страница и сервер живут на https://dvinsk.lat, GitHub Pages больше не используется.** Рабочий вариант — раздел «dvinsk.lat: страница и сервер в одном процессе» ниже; systemd/Caddy — общий случай для своего домена.

Страница открыта по https, поэтому браузер пустит её только на `wss://`. Нужны доменное имя, которое указывает на VPS, и обратный прокси с сертификатом (ниже Caddy). Порты 80 и 443 на VPS должны быть открыты; порт 8787 снаружи не нужен.

```bash
sudo apt-get install -y nodejs npm git caddy
```
```bash
sudo useradd --system --home /opt/dpils --shell /usr/sbin/nologin dpils
sudo git clone https://github.com/nikolajevs/DPILS.git /opt/dpils
cd /opt/dpils && sudo npm ci --omit=dev
sudo chown -R dpils: /opt/dpils
```
```bash
sudo cp /opt/dpils/server/deploy/dpils-game.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now dpils-game
```
```bash
curl http://127.0.0.1:8787/health
```

Нужен Node 20 или новее (`node -v`); в Debian 12 `nodejs` старее — поставьте с nodesource.com. Затем впишите свой домен в [Caddyfile](Caddyfile), положите его в `/etc/caddy/Caddyfile` и выполните `sudo systemctl reload caddy`. Адрес сервера для игры — `wss://ваш-домен`: страница, открытая с него, сама подключается к нему.

Имя сервера в списке на странице и число убийств до победы задаются переменными в unit-файле: `Environment=SERVER_NAME=Даугавпилс` и `Environment=WIN_SCORE=20` (порог действует только с `MATCH=off`); бой всегда «каждый сам за себя», союзники — только команды игроков (переменной `MODE` больше нет, старая строка `MODE=…` ничего не меняет); арену — `Environment=ARENA=center` (или `fortress`, `station`, `park`, `church`, `pond`, `speedway`, `culture`, `griva`), число ботов — `Environment=BOTS=64` (не больше 64 и не меньше `BOTS_MIN`, по умолчанию тоже 64; `BOTS=0` — без ботов; для слабой машины — `Environment=BOTS_MIN=32`) и `Environment=BOT_LEVEL=normal` (на одном VPS можно держать два сервера на разных портах, по одному unit-файлу на режим). Сутки игры идут по умолчанию — 2 часа с рассветом и закатом, по настоящим часам, так что перезапуск их не сбивает; длину задаёт `Environment=DAY_MIN=120`, `DAY_MIN=0` выключает часы. Таблица лидеров хранится в файле `server/data/leaderboard.json` (другое место — `Environment=LEADERBOARD=/var/lib/dpils/leaderboard.json`, без таблицы — `LEADERBOARD=off`); пользователь сервиса должен иметь право писать туда. Через Caddy она доступна по тому же домену: `https://ваш-домен/leaderboard`. Аккаунты (страницы входа и регистрации) хранятся рядом — `server/data/accounts.json` (другое место — `Environment=ACCOUNTS=/var/lib/dpils/accounts.json`, без аккаунтов — `ACCOUNTS=off`), пароль только как scrypt-хеш; эндпоинты `/auth/register`, `/auth/login`, `/auth/me` доступны через Caddy по тому же домену, CORS открыт для страницы на другом адресе (legacy GitHub Pages). Страница всегда подключается к тому адресу, с которого она открыта (`STATIC=dist`, [src/game/server.js](../../src/game/server.js)); `servers.json` нет. Процесс держит список серверов: `Environment=SERVERS=4` (1–8, по умолчанию 4) раунды со сдвигом `Environment=SERVER_STEP_MIN` минут (по умолчанию длина раунда / число серверов: при 4 серверах — 30, вход в какой-нибудь раунд открыт всегда), с именами «`SERVER_NAME` 1» … «`SERVER_NAME` 4», ботов `BOTS` — на каждый; аккаунты, лидеры и команды общие. Страница выбирает сервер в лобби и подключается по WebSocket-пути `/play/<n>` того же адреса, поэтому прокси настраивать не нужно.

Команды игроков ([server/teams.mjs](../teams.mjs), живая часть — [server/social.mjs](../social.mjs)) хранятся рядом с аккаунтами в `server/data/teams.json` (другое место — `Environment=TEAMS=/var/lib/dpils/teams.json`, без команд — `TEAMS=off`); страница держит WebSocket на пути `/social` того же процесса, Caddy проксирует его вместе с остальным.

Бой идёт раундами по 2 часа — одни сутки игры (длину задаёт тот же `DAY_MIN`): вход открыт первые 30 минут (и 5 минут после перезапуска сервера), последние 20 минут — «Шторм» до последнего выжившего ([server/storm.mjs](../storm.mjs)). Состояние раунда отдаёт `/health` (поле `match`), его читает лобби. `Environment=MATCH=off` возвращает бесконечные раунды до `WIN_SCORE` без шторма. Отдельного ивента на `/storm` и `/storm-health`, а с ними `STORM` и `STORM_BOTS` больше нет.

Админ-панель (`/admin`, [server/admin.mjs](../admin.mjs)) включается переменной `Environment=ADMIN_PASS=пароль` в unit-файле (без неё панель выключена и `/admin` отвечает 404). Пароль открывает сессию на 12 часов, подбор ограничен 10 попытками за 10 минут; смена пароля — новый `ADMIN_PASS` и перезапуск сервиса. Панель управляет игроками (кик с причиной, чат, боты, груз), аккаунтами (список, новый пароль, удаление), таблицей лидеров (сброс, удаление) и командами (участники, роспуск), показывает ленту чата всех серверов и модерирует: бан (вылет со всех серверов и запрет входа) и мут (закрытый чат) аккаунта на срок или навсегда. Баны и муты хранятся в `server/data/moderation.json` (другое место — `Environment=MODERATION=/var/lib/dpils/moderation.json`, только в памяти — `MODERATION=off`). Кнопка «⟳ Перезагрузить» на вкладке «Обзор» перезапускает сам сервер: книги сохраняются, бой получает предупреждение в чат, процесс выходит с кодом 0 — pm2 (`autorestart`) или systemd (`Restart=always`) поднимают его заново; панель ждёт возвращения по `/health` и просит войти снова (сессии живут в памяти процесса). Вкладки «Отладка» и «Журнал» дают живой снимок процесса (CPU, память, задержка событийного цикла, HTTP/WS-счётчики, соединения, внутренности боя и раунда/шторма, дамп игрока) и консоль сервера: кольцо последних 1000 строк console/process warnings с аудитом действий админа, фильтром уровня, поиском, паузой и скачиванием — pm2-логи при этом остаются как были.

Обновление: `cd /opt/dpils && sudo -u dpils git pull && sudo systemctl restart dpils-game`. Логи: `journalctl -u dpils-game -f`.

## dvinsk.lat: страница и сервер в одном процессе (pm2, без sudo)

На VPS `kicad-vps` (пользователь `administrator`, Node из nvm) игра стоит в `~/dpils` и работает под pm2 как `dpils` на порту 3000; снаружи её отдаёт Traefik соседнего хоста по https://dvinsk.lat. Переменная `STATIC=dist` включает раздачу собранной страницы тем же сервером, что принимает игроков, поэтому отдельный прокси для `wss://` не нужен.

```bash
git clone https://github.com/nikolajevs/DPILS.git ~/dpils && cd ~/dpils && npm ci && npm run build
```
```bash
PORT=3000 STATIC=dist SERVER_NAME=Даугавпилс pm2 start server/index.mjs --name dpils && pm2 save
```

Обновление — тем же сценарием, что у автодеплоя, на самом VPS:

```bash
bash ~/dpils/server/deploy/update.sh
```

### Автодеплой

После каждого мержа в `main` VPS обновляется сам: workflow Deploy ([.github/workflows/deploy.yml](../../.github/workflows/deploy.yml)).

1. **Что изменилось.** Deploy спрашивает у VPS последний развёрнутый коммит (`~/dpils/.git/dpils-deployed`) и сравнивает с ним новый. Изменились только `.md`-файлы — тестов, сборки и перезапуска нет.
2. **Тесты.** CI проверяет PR уже вместе с `main` и, если всё зелёное, оставляет у прогона отметку (артефакт) `checked-<дерево git>`. Если после мержа дерево то же, тесты второй раз не идут. Если `main` за это время ушёл вперёд, `npm run check` и `npm test` идут в самом Deploy, и красные до VPS не доходят. Отметки из форков не считаются.
3. **Страница** собирается на GitHub (`PAGE_OUT=папка npm run build` — только `index.html` и бандл) и вместе с [update.sh](update.sh) уходит на VPS одним архивом. Рядом с кодом страницы кладутся готовые части города ([tools/ready.mjs](../../tools/ready.mjs), 25 МБ): их сделал и проверил CI этого же кода (артефакт `ready-<дерево git>`). Если `main` ушёл вперёд, Deploy делает их сам, это около минуты. Не вышло — прогон предупреждает, сайт обновляется без них, и страница строит землю и улицы сама, загрузка тогда дольше. То же при ручном обновлении.
4. **На VPS** `update.sh` подтягивает `~/dpils` до этого коммита (только fast-forward), ставит зависимости (`npm ci`), если менялись `package.json` или `package-lock.json`, и кладёт страницу в `dist/` ([install-page.mjs](install-page.mjs), [tools/page-install.mjs](../../tools/page-install.mjs)): новый код рядом со старым, изменившиеся данные и модели из клона, последним — `index.html`, переименованием. Старый код остаётся ещё сутки: лобби, открытое до обновления, просит свой код города только после входа.
5. **Перезапуск** `pm2 restart dpils` — только если изменилось то, что сервер держит в памяти: [tools/server-files.mjs](../../tools/server-files.mjs) обходит импорты от `server/index.mjs`, а данные города, `package.json` и любой незнакомый файл считает серверными. После перезапуска `update.sh` ждёт ответа `http://127.0.0.1:3000/health`; если сервер молчит минуту, прогон красный, а в его логе — хвост `pm2 logs`. Перезапуск выкидывает игроков из боя, и сервер 15–30 с не отвечает. `npm test` ([tools/server-files-test.mjs](../../tools/server-files-test.mjs)) запускает сервер и проверяет, что ни один прочитанный им файл не числится за страницей.

Прогоны идут по одному, из ждущих остаётся последний: отменённый прогон — не ошибка, его коммит развернёт следующий. Повторный прогон ничего не делает, а после неудачи следующий делает всё заново. Запустить вручную — Actions → Deploy → Run workflow (только с `main`). GitHub Pages в этом не участвует.

До 26.12.2026 страница собиралась на самом VPS прямо в `dist/`: полминуты сборки код страницы отдавался с 404, сервер перезапускался после каждого мержа с кодом, а тесты шли второй раз на `main`. От мержа до сайта проходило 3–5 минут.

Автодеплой включён 07.12.2026: в репозитории заданы секреты `VPS_HOST` и `VPS_SSH_KEY`, первый прогон (Run workflow, коммит `ee77799`) поставил зависимости, собрал страницу и перезапустил `dpils`. Секреты — [Settings → Secrets and variables → Actions](https://github.com/nikolajevs/DPILS/settings/secrets/actions) → New repository secret (в поле Name — имя, в поле Secret — значение). Без `VPS_HOST` или `VPS_SSH_KEY` прогон Deploy зелёный, но с предупреждением «Автодеплой выключен» и ничего не делает.

| Секрет | Что положить |
|---|---|
| `VPS_HOST` | адрес VPS для SSH: `curl -s ifconfig.me` на VPS (он же `hostname` из `ssh -G kicad-vps`) |
| `VPS_SSH_KEY` | приватный ключ, заведённый только для деплоя, целиком, со строками `BEGIN`/`END` |
| `VPS_KNOWN_HOSTS` | ключ хоста (команда ниже); без него ключ берётся `ssh-keyscan` без проверки, прогон предупреждает |
| `VPS_USER` | необязательно, по умолчанию `administrator` |
| `VPS_PORT` | необязательно, по умолчанию `22` |

Ключ для деплоя заводится прямо на VPS. У других проектов на этом VPS свои ключи GitHub Actions (`github-actions`, `gh-actions-sscom`, `gh-actions-ss-bot` в `~/.ssh/authorized_keys`) — их не брать, чтобы отзыв одного не ломал деплой другого.

```bash
ssh-keygen -t ed25519 -N "" -C gh-actions-dpils -f ~/.ssh/gh_actions_dpils
cat ~/.ssh/gh_actions_dpils.pub >> ~/.ssh/authorized_keys
cat ~/.ssh/gh_actions_dpils
curl -s ifconfig.me; echo
awk -v h="$(curl -s ifconfig.me)" '{print h, $1, $2}' /etc/ssh/ssh_host_ed25519_key.pub
```

Третья команда печатает приватный ключ для `VPS_SSH_KEY`, четвёртая — адрес для `VPS_HOST`, пятая — строку для `VPS_KNOWN_HOSTS` (при порте не 22 адрес в ней пишется как `[IP]:порт`). Отозвать доступ — удалить строку `gh-actions-dpils` из `~/.ssh/authorized_keys`. Порт SSH должен быть доступен из интернета: GitHub Actions подключается снаружи.

Если Deploy красный, в логе прогона (`gh run view <id> --log-failed`) — упавшие тесты или вывод `update.sh`: `git merge`, `npm`, подмена страницы, `pm2`. Сайт при этом остаётся на прежней версии, если упало до перезапуска. Причина временная — перезапустить: Actions → Deploy → Run workflow или `gh workflow run deploy.yml --ref main`. Строки `npm warn install-scripts … esbuild` в логе — норма: npm на VPS новее и без разрешения не запускает postinstall, а бинарник esbuild приходит отдельным пакетом, сборка от этого не зависит. Успешные выходы `update.sh` сделаны через `return`, а не `exit 0`: в login-shell (`bash -l`) builtin `exit` запускает `~/.bash_logout`, где под унаследованным `set -e` падает `clear_console` без терминала, и Deploy краснел на каждом мерже только с документацией (07.12.2026).

Телефоны хранят у себя модели, картинки и данные города. Если с этим что-то пошло не так, хранение выключается сразу и без перезапуска: `echo '{"off":true}' > ~/dpils/dist/assets/files.json` (действует до следующего обновления; подробности — [docs/development.md](../../docs/development.md#второй-вход-из-памяти-телефона)).

Обновлять VPS вручную по SSH — только если Deploy не может достучаться до VPS или пишет «Автодеплой выключен», из Git Bash тем же сценарием:

```bash
ssh kicad-vps 'bash -l -s' < server/deploy/update.sh
```

Страницу он тогда собирает на самом VPS, в стороне от `dist/`, и сайт всё это время работает. `npm run build` прямо в `~/dpils` на работающем сайте не запускать: он начинает с того, что удаляет код страницы. Маркер `.git/dpils-deployed` сценарий сдвигает сам, и следующий Deploy не повторяет то же самое.

Аккаунты включены по умолчанию и хранятся в `server/data/accounts.json` рядом с таблицей лидеров. Вход через Google и письма с кодами включаются ключами.

### Ключи входа через Google и почты

Ключи вводит владелец в админке, вкладка «Вход и почта» (https://dvinsk.lat/admin). Они действуют сразу и лежат в `server/data/auth.json` с правами 600 (другое место — `AUTH=путь`). В репозиторий, чат и окружение их не кладут.

- **Google**: [Google Auth Platform](https://console.cloud.google.com/auth/clients) → проект, в Branding адреса `https://dvinsk.lat`, `https://dvinsk.lat/privacy` и `https://dvinsk.lat/terms`, аудитория External, Publish app → клиент Web application с адресом возврата `https://dvinsk.lat/auth/google/callback`. Client secret показывают один раз. Пока Google не проверил приложение, на экране согласия вместо названия игры виден домен.
- **Почта**: любой SMTP. Поля заполнены для [Resend](https://resend.com) (`smtp.resend.com`, порт 465, пользователь `resend`, пароль — API key): домен `dvinsk.lat` подтверждается DNS-записями, которые покажет Resend. Бесплатно до 100 писем в день и 3000 в месяц, дальше игроки увидят «Письмо не отправлено». Проверка — кнопка «Отправить проверочное письмо» там же.

- **Кто отвечает за сайт**: имя и email владельца для страниц `/privacy` и `/terms`. Пока они не введены, страницы обещают контакт позже.

Прокси должен передавать серверу `/auth/*`, `/privacy` и `/terms` вместе с остальным: Traefik и [Caddyfile](Caddyfile) так и делают.

Админ-панель живёт на том же адресе: **https://dvinsk.lat/admin**. Включается переменной `ADMIN_PASS` в окружении pm2-процесса (без неё `/admin` — 404). Задать или сменить пароль на VPS:

```bash
ssh kicad-vps "bash -lc 'source ~/.nvm/nvm.sh; ADMIN_PASS=новый-пароль pm2 restart dpils --update-env && pm2 save'"
```

Пароль хранится только в окружении процесса (и в `~/.pm2/dump.pm2` после `pm2 save`); для удобства владельца он также лежит в `~/dpils-admin-pass.txt` (chmod 600). Сессия панели живёт 12 часов в памяти процесса, перезапуск сервера просит войти снова; подбор пароля ограничен 10 попытками за 10 минут с адреса. Возможности панели — в разделе «Админ-панель сервера» корневого [README.md](../../README.md).

## Перенос на другой VPS

VPS `kicad-vps` стоит в Канзас-Сити (США), около 8000 км от Даугавпилса: пинг из Латвии не бывает ниже ~130 мс, и кодом это не исправить. Поэтому игра переезжает в Стокгольм (решение владельца от 23.12.2026). На новом сервере она стоит без Traefik: сертификат получает Caddy, остальное — как раньше (пользователь `administrator`, `~/dpils`, pm2 `dpils`, порт 3000), поэтому автодеплой работает без изменений в коде. Нужно: Ubuntu 24.04, от 2 ядер и 4 ГБ, открытые порты 22, 80 и 443. `IP` ниже — адрес нового сервера.

1. **Заранее** уменьшить TTL записи `dvinsk.lat` в DNS (например, до 300 с), чтобы переключение прошло за минуты.
2. **Установка** ([setup-vps.sh](setup-vps.sh)): ставит Node 22, pm2 и Caddy, клонирует и собирает игру, запускает её и заводит ключ автодеплоя. Повторный запуск безопасен. Пароль админки — прежний, из `~/dpils-admin-pass.txt` старого сервера.

   ```bash
   ssh root@IP "curl -fsSL https://raw.githubusercontent.com/nikolajevs/DPILS/main/server/deploy/setup-vps.sh | ADMIN_PASS='пароль' bash"
   ```
3. **Автодеплой**: в [секретах](https://github.com/nikolajevs/DPILS/settings/secrets/actions) заменить `VPS_HOST` на новый `IP`, `VPS_SSH_KEY` — на вывод `ssh root@IP cat /home/administrator/.ssh/gh_actions_dpils`; `VPS_USER`, `VPS_PORT` и `VPS_KNOWN_HOSTS`, если заданы, — удалить или обновить. Проверка — Actions → Deploy → Run workflow: в логе `на VPS уже …`.
4. **Данные игроков** (аккаунты, таблица лидеров, команды, запасы, баны): старая игра останавливается, чтобы ничего не потерялось, и папка копируется. С этой минуты и до шага 5 сайт не работает.

   ```bash
   ssh kicad-vps "bash -lc 'source ~/.nvm/nvm.sh; pm2 stop dpils && pm2 save'"
   scp -3 -r kicad-vps:dpils/server/data root@IP:/root/dpils-data
   ssh root@IP "runuser -l administrator -c 'pm2 stop dpils'; cp /root/dpils-data/* /home/administrator/dpils/server/data/ && chown -R administrator: /home/administrator/dpils/server/data && runuser -l administrator -c 'pm2 start dpils && pm2 save'"
   ```
5. **DNS**: A-запись `dvinsk.lat` — на новый `IP` (AAAA-запись, если есть, удалить). Caddy получит сертификат сам, как только запись обновится. Если что-то не так, вернуть прежнюю запись и на старом сервере `pm2 start dpils`.
6. В [политике конфиденциальности](../privacy.html) написано, что сервер находится в США: после переезда исправить раздел «Хостинг» и дату в [legal.mjs](../legal.mjs).
7. Старую копию держать остановленной неделю, потом удалить: `pm2 delete dpils && pm2 save`. На старом VPS живут и другие проекты, сам сервер не трогать.
