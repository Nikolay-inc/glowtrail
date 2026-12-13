// Настройки рекламы и покупок (Р4). Сейчас — тестовый режим: официальные тестовые ID Google (реклама «Test Ad»,
// деньги не идут) и ключ RevenueCat из .env (нет ключа — покупки идут через тестовую заглушку, см. store.ts).
// Боевые значения подставляются здесь же через переменные окружения сборки (.env.app), код игры не меняется:
//   VITE_ADMOB_TEST=0                       — выключить тестовый режим (боевые ID ниже обязательны);
//   VITE_ADMOB_IOS_REWARDED / _INTERSTITIAL — ID рекламных блоков iOS (ca-app-pub-…/…);
//   VITE_ADMOB_ANDROID_REWARDED / _INTERSTITIAL — то же для Android;
//   VITE_REVENUECAT_IOS_KEY / VITE_REVENUECAT_ANDROID_KEY — публичные ключи RevenueCat (appl_… / goog_…);
//   VITE_REVENUECAT_IOS_TEST_KEY / _ANDROID_TEST_KEY + VITE_RC_TEST_STORE=1 — ключ Test Store RevenueCat (test_…),
//   только в тестовом режиме.
// ID приложения AdMob (GADApplicationIdentifier) — в ios/App/App/Info.plist и в AndroidManifest (meta-data
// com.google.android.gms.ads.APPLICATION_ID): сейчас тестовые ID Google, их нужно заменить вместе с блоками.

type Env = Record<string, string | boolean | undefined>;
const env: Env = (import.meta as { env?: Env }).env ?? {};
const s = (k: string, e: Env = env) => (typeof e[k] === 'string' ? (e[k] as string).trim() : '');

/**
 * Сборка для магазина (VITE_ADMOB_TEST=0). Читается напрямую из `import.meta.env.VITE_ADMOB_TEST`: Vite подставляет
 * значение при сборке, ветки с тестовыми ID становятся мёртвым кодом, и таблица GOOGLE_TEST_IDS в бандл не попадает
 * (ios:check проверяет, что ca-app-pub-3940256099942544 в бандле нет).
 */
const STORE_BUILD = import.meta.env.VITE_ADMOB_TEST === '0';

/** Тестовый режим: тестовые рекламные блоки Google и тестовый запрос согласия. Выключается только явно. */
export const TEST_MODE = !STORE_BUILD;

/** Bundle ID / applicationId — префикс идентификаторов товаров (`com.severgames.glowtrail.noads`). */
export const APP_ID = 'com.severgames.glowtrail';

/** Официальные тестовые ID Google (https://developers.google.com/admob/ios/test-ads, …/android/test-ads). */
export const GOOGLE_TEST_IDS = {
  ios: { app: 'ca-app-pub-3940256099942544~1458002511', rewarded: 'ca-app-pub-3940256099942544/1712485313', interstitial: 'ca-app-pub-3940256099942544/4411468910' },
  android: { app: 'ca-app-pub-3940256099942544~3347511713', rewarded: 'ca-app-pub-3940256099942544/5224354917', interstitial: 'ca-app-pub-3940256099942544/1033173712' },
} as const;

export type AdPlatform = 'ios' | 'android';

/** ID рекламных блоков платформы: в тестовом режиме — тестовые Google, иначе — из переменных окружения. */
export function adUnits(platform: AdPlatform, e: Env = env, test = TEST_MODE): { rewarded: string; interstitial: string } {
  // В сборке для магазина тестовых ID нет вовсе — только боевые блоки из окружения.
  if (test && !STORE_BUILD) return { rewarded: GOOGLE_TEST_IDS[platform].rewarded, interstitial: GOOGLE_TEST_IDS[platform].interstitial };
  const P = platform.toUpperCase();
  return { rewarded: s(`VITE_ADMOB_${P}_REWARDED`, e), interstitial: s(`VITE_ADMOB_${P}_INTERSTITIAL`, e) };
}

/**
 * Публичный ключ RevenueCat платформы: iOS — боевой appl_… (VITE_REVENUECAT_IOS_KEY), Android — goog_…
 * (VITE_REVENUECAT_ANDROID_KEY). Ключ Test Store RevenueCat (test_…, VITE_REVENUECAT_IOS_TEST_KEY /
 * VITE_REVENUECAT_ANDROID_TEST_KEY) — только при явном VITE_RC_TEST_STORE=1 и в тестовом режиме (TestFlight, debug,
 * наши телефоны): в сборку для App Store / Google Play (VITE_ADMOB_TEST=0) test_… не попадает никогда; ios:check и
 * android:check это проверяют. Пусто — покупки через тестовую заглушку в тестовом режиме, иначе выключены.
 */
export function revenueCatKey(platform: AdPlatform, e: Env = env, test = TEST_MODE): string {
  const P = platform.toUpperCase();
  const testKey = s(`VITE_REVENUECAT_${P}_TEST_KEY`, e);
  if (test && s('VITE_RC_TEST_STORE', e) === '1' && testKey.startsWith('test_')) return testKey;
  const key = s(`VITE_REVENUECAT_${P}_KEY`, e);
  return !test && key.startsWith('test_') ? '' : key;
}

/** Право (entitlement) RevenueCat «без рекламы»: его дают товары noads и starter (настраивается в RevenueCat). */
export const ENTITLEMENT_NO_ADS = 'no_ads';

/** Идентификатор товара в сторе: `<bundle id>.<имя>`. */
export const productId = (key: string) => `${APP_ID}.${key}`;

/**
 * Запрос рекламы: детский контент — нет (игра 4+, но не «для детей»), максимальный рейтинг рекламы — PG.
 * Передаётся в AdMob.initialize.
 */
export const AD_REQUEST = { maxAdContentRating: 'ParentalGuidance', tagForChildDirectedTreatment: false, tagForUnderAgeOfConsent: false } as const;

/**
 * Сколько ждём ответа о согласии (requestConsentInfo: страна, нужна ли форма). Без сети запрос может висеть —
 * тогда идём дальше без формы. Саму форму UMP, пока она на экране, не ограничиваем: игрок её читает.
 */
export const CONSENT_INFO_TIMEOUT_MS = 10_000;

/** Сколько ждём загрузки ролика по нажатию кнопки, прежде чем сказать «не загрузился». */
export const AD_LOAD_TIMEOUT_MS = 8000;
/** На сколько прячем кнопки роликов, если ролик не показался. */
export const AD_RETRY_MS = 60_000;
/** Ролик не загрузился — повторная загрузка в фоне через 30–60 с (случайно, чтобы не биться в SDK ровно по таймеру). */
export const AD_RELOAD_MIN_MS = 30_000;
export const AD_RELOAD_MAX_MS = 60_000;

/**
 * Текст системного запроса ATT (NSUserTrackingUsageDescription) — ключ i18n; `npm run ios:strings` пишет его
 * на всех языках в ios/App/App/<язык>.lproj/InfoPlist.strings, тест сверяет файлы с переводами.
 */
export const ATT_TEXT_KEY = 'att_description';
