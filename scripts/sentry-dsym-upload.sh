#!/bin/bash
# Xcode, фаза сборки «Sentry: upload dSYM» (цель App): в конфигурации Release загружает dSYM в Sentry, чтобы стек
# нативных падений iOS был читаемым. Организация, проект и адрес — из .env.app, токен SENTRY_AUTH_TOKEN — из
# .env.local или окружения (в git его нет). Нет токена или сбой загрузки — предупреждение, сборка не падает.
# Загрузчик — CLI Sentry из node_modules (пакет sentry).

[ "${CONFIGURATION}" = "Release" ] || exit 0

ROOT="${PROJECT_DIR}/../.."
export PATH="/opt/homebrew/bin:/usr/local/bin:${PATH}"

# Значение переменной: окружение, затем .env.app.local, .env.app, .env.local, .env (как capacitor.config.ts).
env_value() {
  local key="$1"
  if [ -n "${!key}" ]; then printf '%s' "${!key}"; return; fi
  for f in .env.app.local .env.app .env.local .env; do
    [ -f "${ROOT}/${f}" ] || continue
    local v
    v=$(grep -E "^${key}=" "${ROOT}/${f}" | tail -1 | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//')
    if [ -n "${v}" ]; then printf '%s' "${v}"; return; fi
  done
}

export SENTRY_AUTH_TOKEN="$(env_value SENTRY_AUTH_TOKEN)"
export SENTRY_ORG="$(env_value SENTRY_ORG)"
export SENTRY_PROJECT="$(env_value SENTRY_PROJECT)"
export SENTRY_URL="$(env_value SENTRY_URL)"

if [ -z "${SENTRY_AUTH_TOKEN}" ] || [ -z "${SENTRY_ORG}" ] || [ -z "${SENTRY_PROJECT}" ]; then
  echo "warning: Sentry: dSYM не загружены — нет SENTRY_AUTH_TOKEN/SENTRY_ORG/SENTRY_PROJECT (.env.local / .env.app)"
  exit 0
fi

CLI="${ROOT}/node_modules/.bin/sentry"
if [ ! -x "${CLI}" ] || ! command -v node >/dev/null 2>&1; then
  echo "warning: Sentry: нет node или ${CLI} (npm install) — dSYM не загружены"
  exit 0
fi

if ! "${CLI}" debug-files upload --type dsym "${DWARF_DSYM_FOLDER_PATH}"; then
  echo "warning: Sentry: загрузка dSYM не удалась"
fi
exit 0
