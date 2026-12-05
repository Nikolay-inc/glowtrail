// Sentry: ошибки JavaScript и необработанные исключения в вебе и в приложении; @sentry/capacitor ловит и нативные
// падения iOS/Android. Запускается первой строкой boot() в main.ts — до Phaser, Supabase, AdMob и RevenueCat.
// Нативный SDK стартует ещё раньше (AppDelegate / MainActivity, те же release/dist/environment) — чтобы поймать
// падение на запуске; Sentry.init здесь передаёт нативному SDK полные настройки (так устроен @sentry/capacitor).
// Только ошибки: без трассировки, Session Replay и логов. Без персональных данных: пользователь — только UUID
// аккаунта, почта и токены вырезаются (sentryConfig.ts). Ошибки собираются и без согласия на статистику (политика).
// Нет DSN — ничего не запускается.

import * as Sentry from '@sentry/capacitor';
import * as SentryBrowser from '@sentry/browser';
import type Phaser from 'phaser';
import { isNative, platform } from '../platform';
import { APP_BUILD, APP_VERSION } from '../version';
import { beforeSendScrub, IGNORE_ERRORS, scrubDeep, sentryDsnOf, sentryEnvironment, sentryRelease, type SentryEnv } from './sentryConfig';

let on = false;

/** Отладочная сборка приложения: Capacitor выставляет window.Capacitor.DEBUG (debug APK, Debug в Xcode). */
export const nativeDebug = () => isNative() && !!(globalThis as { Capacitor?: { DEBUG?: boolean } }).Capacitor?.DEBUG;

export function currentEnvironment(): SentryEnv {
  return sentryEnvironment({
    dev: import.meta.env.DEV,
    native: isNative(),
    platform: platform(),
    debug: nativeDebug(),
    value: String(import.meta.env.VITE_SENTRY_ENV ?? '').trim(),
  });
}

/** Запуск Sentry. В dev-сервере — только с VITE_SENTRY_DEV=1. Возвращает, запущен ли. */
export function initSentry(env: Record<string, string | boolean | undefined> = import.meta.env): boolean {
  const dsn = sentryDsnOf(env);
  if (on || !dsn || (import.meta.env.DEV && env.VITE_SENTRY_DEV !== '1')) return on;
  try {
    Sentry.init(
      {
        dsn,
        release: sentryRelease(APP_VERSION),
        dist: String(APP_BUILD),
        environment: currentEnvironment(),
        sendDefaultPii: false,
        // Только ошибки: без трассировки (BrowserTracing не подключаем), без Session Replay и логов.
        tracesSampleRate: 0,
        enableLogs: false,
        maxBreadcrumbs: 50,
        enableNative: true,
        enableNativeCrashHandling: true,
        ignoreErrors: IGNORE_ERRORS,
        initialScope: { tags: { platform: platform(), build: String(APP_BUILD) } },
        beforeSend: (event) => beforeSendScrub(event),
        beforeBreadcrumb: (crumb) => scrubDeep(crumb),
      },
      SentryBrowser.init,
    );
    on = true;
  } catch (e) {
    console.warn('[sentry] init', e);
  }
  return on;
}

export const sentryOn = () => on;

/** Пользователь — только UUID аккаунта (без почты и имени); null — гость. */
export function setSentryUser(id: string | null) {
  if (on) Sentry.setUser(id ? { id } : null);
}

export function setSentryTag(key: string, value: string | number | boolean | undefined) {
  if (on && value !== undefined) Sentry.setTag(key, String(value));
}

export function sentryCrumb(category: string, message: string, data?: Record<string, string | number | boolean | undefined>) {
  if (on) Sentry.addBreadcrumb({ category, message, level: 'info', data });
}

/** Хлебные крошки — переходы между сценами (SceneManager вызывает start по имени операции — подменяем метод). */
export function trackScenes(game: Phaser.Game) {
  if (!on) return;
  const mgr = game.scene as unknown as { start: (key: string, data?: object) => unknown };
  const start = mgr.start.bind(mgr);
  mgr.start = (key: string, data?: object) => {
    sentryCrumb('scene', key);
    return start(key, data);
  };
}

type LogEntry = { ev: string; level?: unknown; stars?: unknown; place?: unknown; product?: unknown; error?: unknown };
const val = (v: unknown) => (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : undefined);

/**
 * Хлебные крошки и теги из лога событий игры (SaveService.onLog): старт/победа/проигрыш уровня, реклама, покупки —
 * коротко, без личных данных. Тег level/world — текущий уровень.
 */
export function crumbFromLog(e: LogEntry) {
  if (!on) return;
  const lvl = typeof e.level === 'string' ? e.level : undefined;
  switch (e.ev) {
    case 'start':
      setSentryTag('level', lvl);
      setSentryTag('world', lvl?.split('-')[0]);
      sentryCrumb('level', 'start', { level: lvl });
      break;
    case 'win':
    case 'lose':
    case 'abandon':
      sentryCrumb('level', e.ev, { level: lvl, stars: val(e.stars) });
      break;
    case 'ad_offer_show':
    case 'ad_reward':
    case 'reward_claim':
    case 'ad_unavailable':
    case 'ad_interstitial':
      sentryCrumb('ad', e.ev, { place: val(e.place) });
      break;
    case 'purchase_start':
    case 'purchase_done':
    case 'purchase_fail':
    case 'restore':
      sentryCrumb('purchase', e.ev, { product: val(e.product), error: val(e.error) });
      break;
  }
}

/** Тестовые ошибки из отладочного меню (только в отладочных сборках). */
export function sentryTestJs(): never {
  throw new Error('Sentry test JS');
}
export function sentryTestNative() {
  Sentry.nativeCrash();
}
