#!/usr/bin/env bash
# Обновляет продакшен на VPS (https://dvinsk.lat): git-клон ~/dpils до коммита main, новая страница
# в dist/ и, если изменился сам игровой сервер, перезапуск pm2-процесса dpils.
# Автодеплой (.github/workflows/deploy.yml) присылает сценарий вместе с собранной страницей (PAGE).
# Вручную — без неё, тогда страница собирается здесь:
#   ssh kicad-vps 'bash -l -s' < server/deploy/update.sh
#
# Переменные:
#   DEPLOY_SHA  коммит main, до которого обновиться (по умолчанию — свежий origin/main)
#   PAGE        папка со страницей, собранной из DEPLOY_SHA (PAGE_OUT=… npm run build)
#   APP_DIR     клон репозитория (по умолчанию ~/dpils)
#   PM2_APP     имя pm2-процесса (по умолчанию dpils)
#   HEALTH_URL  проверка сервера (по умолчанию http://127.0.0.1:3000/health, off — без проверки)
#
# Сайт работает всё время сборки: новая страница кладётся рядом со старой и подменяет её в конце
# (tools/page-install.mjs). Перезапуск выкидывает игроков из боя, и сервер 15–30 с не отвечает, поэтому
# он делается, только если изменились файлы, которые сервер держит в памяти (tools/server-files.mjs).
# Последний развёрнутый коммит записан в .git/dpils-deployed: повторный запуск без новых коммитов
# ничего не делает, а после неудачи следующий запуск делает всё заново. Если изменились только
# .md-файлы, не нужно ни страницы, ни перезапуска.
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/dpils}"
PM2_APP="${PM2_APP:-dpils}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/health}"
DEPLOY_SHA="${DEPLOY_SHA:-}"
PAGE="${PAGE:-}"

if [ -s "$HOME/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.nvm/nvm.sh"
fi

healthy() {
  if [ "$HEALTH_URL" = "off" ] || ! command -v curl >/dev/null; then return 0; fi
  curl -fsS -m 5 "$HEALTH_URL" >/dev/null 2>&1
}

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

  # --no-renames: у переименованного файла нужны оба имени
  changed="$(git diff --no-renames --name-only "$deployed" "$head" 2>/dev/null || echo '*')"
  echo "update.sh: ${deployed:0:7} -> ${head:0:7}"

  # <<<, а не printf | grep -q: на длинном списке grep закрывает канал раньше, и pipefail делает из совпадения неудачу
  if ! grep -qvE '\.md$' <<< "$changed"; then
    echo "update.sh: изменилась только документация, сборка и перезапуск не нужны"
    printf '%s\n' "$head" > "$marker"
    return 0
  fi

  if grep -qxE 'package(-lock)?\.json|\*' <<< "$changed"; then
    npm ci --no-audit --no-fund
  fi

  # Присланная страница — из DEPLOY_SHA; если клон уже новее (поздний перезапуск), она не подходит
  page="$PAGE"
  if [ -z "$page" ] || [ "$DEPLOY_SHA" != "$head" ]; then
    page="$(git rev-parse --absolute-git-dir)/dpils-page"
    PAGE_OUT="$page" npm run build
  fi

  # Любая неясность (упал server-files.mjs, сервер не отвечает) — перезапуск
  restart=1
  if touched="$(node tools/server-files.mjs <<< "$changed")" && [ -z "$touched" ] && healthy; then restart=""; fi

  if [ -z "$restart" ]; then
    if [ "$HEALTH_URL" = "off" ]; then warm=""; else warm="${HEALTH_URL%/health}"; fi
    WARM="$warm" node server/deploy/install-page.mjs "$page"
    echo "update.sh: сервер игры не менялся, работает без перезапуска"
  else
    node server/deploy/install-page.mjs "$page"
    echo "update.sh: перезапуск из-за: $(head -n 5 <<< "${touched:-сервер не отвечал или список не прочитан}" | tr '\n' ' ')"
    pm2 restart "$PM2_APP"
    ok=""
    for _ in $(seq 1 60); do
      if healthy; then ok=1; break; fi
      sleep 1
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
