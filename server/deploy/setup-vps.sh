#!/usr/bin/env bash
# Ставит игру на чистый VPS (Ubuntu 24.04, Debian 12 и новее): Node 22, pm2, Caddy с сертификатом, клон
# репозитория, сборка и запуск. Запускать от root на новом сервере:
#   curl -fsSL https://raw.githubusercontent.com/nikolajevs/DPILS/main/server/deploy/setup-vps.sh | bash
# Повторный запуск безопасен: готовое не трогает, код обновляет до свежего main. Порядок переноса с одного
# VPS на другой (данные игроков, DNS, секреты автодеплоя) — server/deploy/README.md, «Перенос на другой VPS».
#
# Переменные:
#   DOMAIN      адрес сайта для сертификата (по умолчанию dvinsk.lat)
#   APP_USER    пользователь игры, он же для автодеплоя (по умолчанию administrator, как VPS_USER в deploy.yml)
#   ADMIN_PASS  пароль админ-панели; без него берётся прежний из pm2, а на новом сервере панель выключена
#   REPO        откуда клонировать
set -euo pipefail

DOMAIN="${DOMAIN:-dvinsk.lat}"
APP_USER="${APP_USER:-administrator}"
REPO="${REPO:-https://github.com/nikolajevs/DPILS.git}"
PORT=3000

# Всё в функции: при запуске через curl | bash сценарий сначала читается целиком, потом выполняется
setup() {
  if [ "$(id -u)" != 0 ]; then echo "setup-vps.sh: нужен root" >&2; exit 1; fi
  export DEBIAN_FRONTEND=noninteractive

  echo "== пакеты"
  apt-get update -q
  apt-get install -yq git curl ca-certificates caddy
  if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 20 ? 0 : 1)' 2>/dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    apt-get install -yq nodejs
  fi
  command -v pm2 >/dev/null || npm install -g --no-audit --no-fund pm2

  echo "== пользователь $APP_USER"
  id "$APP_USER" >/dev/null 2>&1 || useradd --create-home --shell /bin/bash "$APP_USER"
  local home; home="$(getent passwd "$APP_USER" | cut -d: -f6)"
  as() { runuser -u "$APP_USER" -- env HOME="$home" PM2_HOME="$home/.pm2" "$@"; }

  # ключ автодеплоя: закрытая часть идёт в секрет VPS_SSH_KEY на GitHub
  local key="$home/.ssh/gh_actions_dpils"
  as install -d -m 700 "$home/.ssh"
  [ -f "$key" ] || as ssh-keygen -q -t ed25519 -N "" -C gh-actions-dpils -f "$key"
  as touch "$home/.ssh/authorized_keys"; chmod 600 "$home/.ssh/authorized_keys"
  grep -qF "$(cat "$key.pub")" "$home/.ssh/authorized_keys" || cat "$key.pub" >> "$home/.ssh/authorized_keys"

  echo "== игра"
  local app="$home/dpils"
  if [ -d "$app/.git" ]; then as git -C "$app" pull --ff-only --quiet; else as git clone --quiet "$REPO" "$app"; fi
  as bash -c 'cd "$1" && npm ci --no-audit --no-fund && npm run build' _ "$app"
  as git -C "$app" rev-parse HEAD | as tee "$app/.git/dpils-deployed" >/dev/null
  local vars=(PORT="$PORT" STATIC=dist SERVER_NAME=Даугавпилс)
  [ -z "${ADMIN_PASS:-}" ] || vars+=(ADMIN_PASS="$ADMIN_PASS")
  if as pm2 describe dpils >/dev/null 2>&1; then as env "${vars[@]}" pm2 restart dpils --update-env >/dev/null
  else as env "${vars[@]}" pm2 start "$app/server/index.mjs" --name dpils --cwd "$app" >/dev/null; fi
  as pm2 save >/dev/null
  pm2 startup systemd -u "$APP_USER" --hp "$home" >/dev/null

  echo "== Caddy: https://$DOMAIN"
  printf '%s {\n\treverse_proxy 127.0.0.1:%s\n}\n' "$DOMAIN" "$PORT" > /etc/caddy/Caddyfile
  systemctl enable --quiet caddy
  systemctl restart caddy
  if command -v ufw >/dev/null && ufw status | grep -q '^Status: active'; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi

  local ok=""
  for _ in $(seq 1 60); do if curl -fsS -m 5 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; then ok=1; break; fi; sleep 2; done
  if [ -z "$ok" ]; then echo "setup-vps.sh: игра не отвечает на порту $PORT" >&2; as pm2 logs dpils --lines 40 --nostream || true; exit 1; fi

  echo "== готово: игра $(as git -C "$app" rev-parse --short HEAD) отвечает на порту $PORT"
  echo "Сертификат для $DOMAIN Caddy получит сам, когда DNS укажет на этот сервер."
  echo "Ключ автодеплоя: $key (закрытый, для секрета VPS_SSH_KEY)."
}

setup
