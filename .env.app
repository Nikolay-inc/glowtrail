# Supabase для сборки приложения (npm run build:app) — те же публичные значения, что в .env.production.
# Публичный (publishable) ключ можно хранить в коде: данные защищены правилами RLS в базе.
VITE_SUPABASE_URL=https://tsxdbfjlrdyyvemhpqbz.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_n1kD18VCGt54-z_wZogaMw_95GCpecK

# AdMob iOS — боевые ID рекламных блоков (не секрет: они вшиваются в приложение).
# Тестовый режим НЕ выключен (VITE_ADMOB_TEST не задан): на наших телефонах и в TestFlight — тестовые блоки Google.
# Сборка для App Store — VITE_ADMOB_TEST=0 (см. docs/release-checklist.md).
VITE_ADMOB_IOS_REWARDED=ca-app-pub-3850971552291763/1641752597
VITE_ADMOB_IOS_INTERSTITIAL=ca-app-pub-3850971552291763/6289950759

# AdMob Android — боевые ID (не секрет). ID приложения идёт в манифест (app/build.gradle → ${admobAppId}).
# Тестовый режим тот же, что у iOS (VITE_ADMOB_TEST не задан): debug и закрытый тест — тестовые блоки Google.
ADMOB_ANDROID_APP_ID=ca-app-pub-3850971552291763~6762280979
VITE_ADMOB_ANDROID_REWARDED=ca-app-pub-3850971552291763/1318382600
VITE_ADMOB_ANDROID_INTERSTITIAL=ca-app-pub-3850971552291763/3056125200

# RevenueCat iOS — боевой публичный ключ SDK (не секрет: вшивается в приложение). Пока в App Store Connect нет товаров,
# RevenueCat отдаёт пустой список — магазин пишет «Покупки скоро появятся» (см. docs/release-checklist.md).
# Ключ Test Store (test_…) — только в VITE_REVENUECAT_IOS_TEST_KEY и при VITE_RC_TEST_STORE=1, не для App Store.
VITE_REVENUECAT_IOS_KEY=appl_knTcAljhsqpbpqEqBbYdFumyWHW

# RevenueCat Android — публичный ключ SDK goog_… (не секрет). Товары те же 6 ID, что в App Store (com.severgames.glowtrail.*).
# Ключ Test Store — только VITE_REVENUECAT_ANDROID_TEST_KEY при VITE_RC_TEST_STORE=1 (debug); в AAB для Play — нельзя.
VITE_REVENUECAT_ANDROID_KEY=goog_uCqGlehHBULSnoRSKLhGZJjCyFV

# Sentry — один проект на web, iOS и Android (регион EU). DSN не секрет: вшивается в приложение.
VITE_SENTRY_DSN=https://e751b29cdeb5fe09e64a813844d7eff3@o4512550047514624.ingest.de.sentry.io/4512550057410640
# Окружение: beta — тестовая раздача (iOS — testflight, Android — closed-test); сборка для App Store и Play —
# VITE_SENTRY_ENV=production (вместе с VITE_ADMOB_TEST=0). Отладочные сборки сами пишут development.
VITE_SENTRY_ENV=beta
# Загрузка source maps, mapping и символов (не секрет); токен SENTRY_AUTH_TOKEN — только в .env.local.
SENTRY_ORG=sever-games
SENTRY_PROJECT=glowtrail
SENTRY_URL=https://de.sentry.io
