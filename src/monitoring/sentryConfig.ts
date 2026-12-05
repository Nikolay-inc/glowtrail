// Настройки Sentry без зависимостей от SDK и Phaser — чистые функции (тест tests/sentry.test.ts).
// Только ошибки и падения: без трассировки, записи сессий и логов, без персональных данных.

/** Окружения в Sentry. */
export const SENTRY_ENVS = ['development', 'testflight', 'closed-test', 'production', 'web'] as const;
export type SentryEnv = (typeof SENTRY_ENVS)[number];

/**
 * Значения VITE_SENTRY_ENV для сборки приложения: окружение как есть или `beta` — тестовая раздача
 * (на iOS — testflight, на Android — closed-test: один .env.app на обе платформы).
 */
export const SENTRY_ENV_VALUES = ['development', 'beta', 'testflight', 'closed-test', 'production'] as const;

type Env = Record<string, string | boolean | undefined>;
const str = (env: Env, k: string) => (typeof env[k] === 'string' ? (env[k] as string).trim() : '');

/** DSN проекта (публичный, хранится в .env.app). Пусто или не похоже на DSN — Sentry не стартует. */
export function sentryDsnOf(env: Env): string {
  const v = str(env, 'VITE_SENTRY_DSN');
  return /^https:\/\/[^@]+@[^/]+\/\d+$/.test(v) ? v : '';
}

/** Релиз — одинаковый у JS, нативного SDK и загруженных символов: glowtrail@<версия>; dist — номер сборки. */
export const sentryRelease = (version: string) => `glowtrail@${version}`;

export interface EnvFacts {
  /** Dev-сервер Vite. */
  dev: boolean;
  /** Приложение (Capacitor), а не браузер. */
  native: boolean;
  platform: 'ios' | 'android' | 'web';
  /** Отладочная сборка приложения (window.Capacitor.DEBUG: debug APK, конфигурация Debug в Xcode). */
  debug: boolean;
  /** VITE_SENTRY_ENV из сборки. */
  value: string;
}

/**
 * Окружение: dev-сервер и отладочные сборки — development; веб (GitHub Pages) — web; приложение — VITE_SENTRY_ENV
 * (`beta` → testflight на iOS / closed-test на Android). Не задано — beta (безопаснее, чем случайный production).
 */
export function sentryEnvironment(f: EnvFacts): SentryEnv {
  if (f.dev) return 'development';
  if (!f.native) return 'web';
  if (f.debug) return 'development';
  const v = f.value === 'beta' || !SENTRY_ENVS.includes(f.value as SentryEnv) ? '' : (f.value as SentryEnv);
  if (v && v !== 'web') return v;
  return f.platform === 'ios' ? 'testflight' : 'closed-test';
}

/**
 * Ошибки, которые не нужны в отчётах: шум браузера, офлайн, «нет рекламы» (no fill, ролик не готов) и отмена покупки.
 */
export const IGNORE_ERRORS: (string | RegExp)[] = [
  /ResizeObserver loop/i,
  /Failed to fetch/i,
  /NetworkError when attempting to fetch/i,
  /Load failed/i,
  /Network request failed/i,
  /The Internet connection appears to be offline/i,
  /No fill/i,
  /\bno ad (to show|config)\b/i,
  /ad (is )?not ready/i,
  /ad failed to load/i,
  /PURCHASE_CANCELLED/i,
  /purchase (was )?cancell?ed/i,
  /userCancelled/i,
];

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
// JWT (токены Supabase и др.): три части base64url, первая — {"alg… → eyJ…
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]+)?/g;
const TOKEN_PARAM = /([?&#](?:access_token|refresh_token|token|code|apikey|key)=)[^&#\s]+/gi;

/** Почта, Bearer-токены, JWT и токены в адресах → заглушки. */
export function scrubText(s: string): string {
  return s.replace(BEARER, 'Bearer [token]').replace(JWT, '[token]').replace(TOKEN_PARAM, '$1[token]').replace(EMAIL, '[email]');
}

/** Рекурсивно чистит строки в объекте (событие Sentry, хлебная крошка). Глубина ограничена. */
export function scrubDeep<T>(v: T, depth = 0): T {
  if (typeof v === 'string') return scrubText(v) as T;
  if (depth > 8 || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => scrubDeep(x, depth + 1)) as T;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[k] = scrubDeep(x, depth + 1);
  return out as T;
}

interface EventLike {
  user?: { id?: string | number; [k: string]: unknown } | null;
  request?: { cookies?: unknown; headers?: Record<string, string>; [k: string]: unknown };
  breadcrumbs?: unknown[];
  [k: string]: unknown;
}

/**
 * beforeSend: у пользователя остаётся только id (UUID аккаунта Supabase), без почты, имени и IP; без cookies и
 * заголовка Authorization; почта и токены вырезаны из сообщений, исключений и хлебных крошек.
 */
export function beforeSendScrub<T extends object>(event: T): T {
  const e = { ...(event as EventLike) };
  if (e.user) {
    const id = e.user.id;
    if (id === undefined || id === null || id === '') delete e.user;
    else e.user = { id };
  }
  if (e.request) {
    const r = { ...e.request };
    delete r.cookies;
    if (r.headers) {
      const h = { ...r.headers };
      for (const k of Object.keys(h)) if (/^(authorization|cookie|apikey)$/i.test(k)) delete h[k];
      r.headers = h;
    }
    e.request = r;
  }
  const scrubbed = scrubDeep(e);
  // id — UUID, его не трогаем (scrubDeep его и не изменит, но на всякий случай возвращаем как был).
  if (e.user) scrubbed.user = e.user;
  return scrubbed as unknown as T;
}
