# Чек-лист релиза iOS

Пошаговая сборка и загрузка архива — README, раздел «TestFlight (iOS): архив и загрузка в App Store Connect».

## Реклама AdMob: TestFlight и App Store — разные сборки

- **TestFlight — тестовый режим.** `VITE_ADMOB_TEST` в `.env.app` не задан: на наших телефонах и у тестеров
  показываются тестовые блоки Google, боевые ID (`VITE_ADMOB_IOS_*`) не используются.
- **Сборка для App Store — `VITE_ADMOB_TEST=0`** в `.env.app`, затем `npm run build:app`, `npm run cap:sync`
  и архив. После отправки на проверку вернуть тестовый режим (убрать строку), чтобы следующие сборки TestFlight
  не крутили боевую рекламу.
- `GADApplicationIdentifier` в `ios/App/App/Info.plist` — боевой ID приложения в обоих режимах.

## Почта поддержки: severgamessupport@gmail.com

- В игре: профиль → «Написать в поддержку» (письмо с версией, сборкой, id игрока и статистикой; `SUPPORT_EMAIL`
  в `src/feedback.ts`).
- Политика конфиденциальности: https://nikolay-inc.github.io/glowtrail/privacy.html — адрес в разделе «Контакт»
  / «Contact» (`site/privacy.html`).
- App Store Connect: этот адрес — контакт для App Review, ссылка выше — Privacy Policy URL.

## Перед архивом

- `npm run ios:check` — всё зелёное. Для TestFlight красные только «боевые блоки AdMob» и «ключ RevenueCat»
  (ожидаемо, пока не `VITE_ADMOB_TEST=0` и нет `VITE_REVENUECAT_IOS_KEY`); для App Store — всё зелёное.
- Номер сборки вырос (`npm run build:app` поднимает его сам; `npm run version:bump -- --build N` — задать вручную).
- В `ios/App/App/public/index.html` пути вида `./assets/…` (сборка приложения, не сайта с `/glowtrail/…`).
