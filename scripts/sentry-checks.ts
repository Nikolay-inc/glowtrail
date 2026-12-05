// Проверки Sentry перед релизом — общие для ios-check и android-check (тест tests/sentry.test.ts).
import { execSync } from 'node:child_process';
import { SENTRY_ENV_VALUES } from '../src/monitoring/sentryConfig';

type AppEnv = Record<string, string | undefined>;

/**
 * DSN задан; VITE_SENTRY_ENV задан и допустим; в сборке для магазина (VITE_ADMOB_TEST=0) — production.
 * Возвращает список проблем (пусто — всё хорошо).
 */
export function sentryEnvProblems(env: AppEnv): string[] {
  const v = (k: string) => (env[k] ?? '').trim();
  const out: string[] = [];
  if (!/^https:\/\/[^@]+@[^/]+\/\d+$/.test(v('VITE_SENTRY_DSN'))) out.push('VITE_SENTRY_DSN — DSN проекта Sentry (.env.app)');
  const e = v('VITE_SENTRY_ENV');
  if (!(SENTRY_ENV_VALUES as readonly string[]).includes(e)) out.push(`VITE_SENTRY_ENV — ${SENTRY_ENV_VALUES.join(' / ')} (сейчас ${e || 'пусто'})`);
  else if (v('VITE_ADMOB_TEST') === '0' && e !== 'production') out.push(`VITE_SENTRY_ENV=production в сборке для магазина (VITE_ADMOB_TEST=0; сейчас ${e})`);
  return out;
}

/** Строки с токеном Sentry: SENTRY_AUTH_TOKEN=<значение> или токен вида sntrys_/sntryu_. */
export function tokenLeaks(lines: string[]): string[] {
  return lines.filter((l) => /SENTRY_AUTH_TOKEN\s*[=:]\s*["']?[A-Za-z0-9_]{12,}/.test(l) || /\bsntry[su]_[A-Za-z0-9_+/=]{20,}/.test(l));
}

/** Файлы в git, где лежит токен Sentry (только имя и номер строки, без значения). */
export function trackedTokenFiles(): string[] {
  let out = '';
  try {
    out = execSync(`git grep -n -I -E "SENTRY_AUTH_TOKEN\\s*[=:]\\s*[\\"']?[A-Za-z0-9_]{12,}|sntry[su]_[A-Za-z0-9_+/=]{20,}"`, { encoding: 'utf8' });
  } catch {
    return []; // git grep без совпадений выходит с кодом 1
  }
  return tokenLeaks(out.split('\n').filter(Boolean)).map((l) => l.split(':').slice(0, 2).join(':'));
}
