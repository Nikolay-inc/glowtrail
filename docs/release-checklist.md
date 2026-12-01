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

## Покупки RevenueCat

- **Ключ iOS — боевой публичный `appl_…`** (`VITE_REVENUECAT_IOS_KEY` в `.env.app`, не секрет). Ключ Test Store
  (`test_…`) — только в `VITE_REVENUECAT_IOS_TEST_KEY` и при `VITE_RC_TEST_STORE=1`, в тестовом режиме; в сборке для
  App Store (`VITE_ADMOB_TEST=0`) его быть не должно — `npm run ios:check` падает.
- Пока товаров в App Store Connect нет (ждём Paid Apps Agreement), RevenueCat отдаёт пустой список: «Покупки» в
  магазине — «Покупки скоро появятся», стартового набора и «Докупить» нет, «Восстановить покупки» — «покупок нет»,
  в аналитике одно `store_unavailable` за сессию. Так и должно быть.
- **Перед релизом: товары созданы в App Store Connect и привязаны в RevenueCat (entitlement `no_ads` ← `noads`,
  `starter`; offering `default` ← все 6).** ID товаров — как в `ios/App/Glowtrail.storekit` и в коде
  (`productId` в `src/monetization/config.ts`):
  - `com.severgames.glowtrail.noads` — «Без рекламы», непотребляемый;
  - `com.severgames.glowtrail.starter` — стартовый набор, непотребляемый;
  - `com.severgames.glowtrail.hints_10`, `com.severgames.glowtrail.hints_30` — подсказки, потребляемые;
  - `com.severgames.glowtrail.coins_s`, `com.severgames.glowtrail.coins_l` — монеты, потребляемые.
- Проверка покупок без App Store Connect — StoreKit-файл `ios/App/Glowtrail.storekit` (выбран в схеме `App`): запуск
  из Xcode (Product → Run), не из `simctl`.

## Перед архивом

- `npm run ios:check` — всё зелёное. Для TestFlight красные только «боевые блоки AdMob» (ожидаемо, пока не
  `VITE_ADMOB_TEST=0`); для App Store — всё зелёное.
- Номер сборки вырос (`npm run build:app` поднимает его сам; `npm run version:bump -- --build N` — задать вручную).
- В `ios/App/App/public/index.html` пути вида `./assets/…` (сборка приложения, не сайта с `/glowtrail/…`).
