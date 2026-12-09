#!/usr/bin/env bash
# Обновляет продакшен на VPS (https://dvinsk.lat): git-клон ~/dpils до коммита main,
# сборка dist/ и перезапуск pm2-процесса dpils. Запускается на VPS, сам скрипт приходит по stdin:
#   ssh kicad-vps 'bash -l -s' < server/deploy/update.sh
# Так его вызывает автодеплой (.github/workflows/deploy.yml) после зелёного CI на main.
#
# Переменные:
#   DEPLOY_SHA  коммит main, до которого обновиться (по умолчанию — свежий origin/main)
#   APP_DIR     клон репозитория (по умолчанию ~/dpils)
#   PM2_APP     имя pm2-процесса (по умолчанию dpils)
#   HEALTH_URL  проверка после перезапуска (по умолчанию http://127.0.0.1:3000/health, off — без проверки)
#
# Последний развёрнутый коммит записан в .git/dpils-deployed: повторный запуск без новых коммитов
# ничего не делает, а после упавшей сборки следующий запуск собирает заново. Если изменились
# только .md-файлы, сборка и перезапуск (он выкидывает игроков из боя) пропускаются.
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/dpils}"
PM2_APP="${PM2_APP:-dpils}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/health}"
DEPLOY_SHA="${DEPLOY_SHA:-}"

if [ -s "$HOME/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.nvm/nvm.sh"
fi

# Успешные выходы — return из deploy(), а не exit: в login-shell (bash -l) builtin exit запускает
# ~/.bash_logout, а там под унаследованным set -e падает clear_console без терминала (Ubuntu),
# и прогон становится красным при exit 0. Выходы с ошибкой (exit 1) это не меняет.
deploy() {
  cd "$APP_DIR"
  marker="$(git rev-parse --git-dir)/dpils-deployed"
  deployed="$(cat "$marker" 2>/dev/null || true)"

  git fetch --quiet origin main
  if [ -n "$DEPLOY_SHA" ]; then
    if ! git merge-base --is-ancestor "$DEPLOY_SHA" origin/main; then
      echo "update.sh: $DEPLOY_SHA не на origin/main, не разворачиваю" >&2
      exit 1
    fi
    target="$DEPLOY_SHA"
  else
    target="origin/main"
  fi
  # Коммит старее текущего (поздний перезапуск старого CI) — merge скажет «Already up to date».
  git merge --ff-only --quiet "$target"
  head="$(git rev-parse HEAD)"

  if [ "$deployed" = "$head" ]; then
    echo "update.sh: на VPS уже ${head:0:7}"
    return 0
  fi

  changed="$(git diff --name-only "$deployed" "$head" 2>/dev/null || echo '*')"
  echo "update.sh: ${deployed:0:7} -> ${head:0:7}"

  if ! printf '%s\n' "$changed" | grep -qvE '\.md$'; then
    echo "update.sh: изменилась только документация, сборка и перезапуск не нужны"
    printf '%s\n' "$head" > "$marker"
    return 0
  fi

  if printf '%s\n' "$changed" | grep -qxE 'package(-lock)?\.json|\*'; then
    npm ci --no-audit --no-fund
  fi
  npm run build
  pm2 restart "$PM2_APP"

  if [ "$HEALTH_URL" != "off" ] && command -v curl >/dev/null; then
    ok=""
    for _ in $(seq 1 30); do
      if curl -fsS -m 5 "$HEALTH_URL" >/dev/null 2>&1; then ok=1; break; fi
      sleep 2
    done
    if [ -z "$ok" ]; then
      echo "update.sh: $HEALTH_URL не отвечает 60 с после перезапуска" >&2
      pm2 logs "$PM2_APP" --lines 40 --nostream || true
      exit 1
    fi
  fi

  printf '%s\n' "$head" > "$marker"
  echo "update.sh: развёрнут ${head:0:7}"
}

deploy
