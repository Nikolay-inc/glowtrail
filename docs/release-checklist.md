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
- Пока товаров в App Store Connect нет (ждём Paid Apps Agreement), RevenueCat отдаёт пустой список: покупок в
  интерфейсе нет вовсе — ни вкладки «Покупки», ни стартового набора, «Без рекламы+», «Докупить», ни «Восстановить
  покупки» в профиле (заглушка «скоро появятся» — риск отказа по Guideline 2.1); ролики за награды работают; в
  аналитике одно `store_unavailable` за сессию. Так и должно быть. Без ключа `appl_…` в сборке для App Store
  RevenueCat не инициализируется вовсе (`offStore`), покупки скрыты так же.
- **Перед релизом: товары созданы в App Store Connect и привязаны в RevenueCat (entitlement `no_ads` ← `noads`,
  `starter`; offering `default` ← все 6).** ID товаров — как в `ios/App/Glowtrail.storekit` и в коде
  (`productId` в `src/monetization/config.ts`):
  - `com.severgames.glowtrail.noads` — «Без рекламы+» (No Ads+ / Без реклами+), непотребляемый; описание — как в StoreKit-файле;
  - `com.severgames.glowtrail.starter` — стартовый набор, непотребляемый;
  - `com.severgames.glowtrail.hints_10`, `com.severgames.glowtrail.hints_30` — подсказки, потребляемые;
  - `com.severgames.glowtrail.coins_s`, `com.severgames.glowtrail.coins_l` — монеты, потребляемые.
- Проверка покупок без App Store Connect — StoreKit-файл `ios/App/Glowtrail.storekit` (выбран в схеме `App`): запуск
  из Xcode (Product → Run), не из `simctl`.

## Конфиденциальность

- `ios/App/App/PrivacyInfo.xcprivacy`: `NSPrivacyTracking` = false. True — только вместе с непустым
  `NSPrivacyTrackingDomains`, иначе Apple отклоняет сборку (ITMS-91064); `ios:check` это проверяет.
- Анкета App Privacy в App Store Connect: отметить «Data Used to Track You» — идентификатор устройства и рекламные
  данные (AdMob с IDFA после разрешения ATT).

## Перед архивом

- `npm run ios:check` — всё зелёное. Для TestFlight красные только «боевые блоки AdMob» (ожидаемо, пока не
  `VITE_ADMOB_TEST=0`); для App Store — всё зелёное, в том числе «бандл: только боевая реклама»: при
  `VITE_ADMOB_TEST=0` тестовых ID Google (`ca-app-pub-3940256099942544`) в `ios/App/App/public` нет вовсе — Vite
  вырезает их при сборке (`STORE_BUILD` в `src/monetization/config.ts`), а боевые блоки iOS на месте.
- Номер сборки вырос (`npm run build:app` поднимает его сам; `npm run version:bump -- --build N` — задать вручную).
- В `ios/App/App/public/index.html` пути вида `./assets/…` (сборка приложения, не сайта с `/glowtrail/…`).

# Чек-лист релиза Android (Google Play)

Сборка и ключи — README, разделы «Android» и «Google Play: AAB».

## Перед загрузкой

- `npm run android:bundle` → `artifacts/android/glowtrail-<версия>-<сборка>.aab`. `versionCode` — номер из
  `app-build.json` (общий с iOS, `android:bundle` его не поднимает), `versionName` — из `package.json`.
- `npm run android:check` — всё зелёное: ключ RevenueCat `goog_…` (без `VITE_RC_TEST_STORE=1` и `test_…`, бандл
  собран с ключом), разрешение BILLING в собранном манифесте, DSN Sentry.
- minSdk 24 и выше (`android/variables.gradle`): с 23 Play отклоняет набор («для автоматической защиты в Google Play
  требуется SDK 24»). Отклонённая загрузка номер сборки не занимает.
- Android NDK `27.0.12077973` установлен (`sdkmanager "ndk;27.0.12077973"`): без него AGP молча не кладёт символы
  нативных библиотек. Mapping R8 (`proguard.map`) — в AAB, Play расшифровывает по нему Java-стеки сбоев и ANR.
- Предупреждение Play «нет отладочных символов нативного кода» — ожидаемо, оставляем: единственные `.so` (Sentry)
  приходят уже без символов, взять их неоткуда (`android:check` пишет ⚠, не ошибка).
- Как с iOS: для внутреннего тестирования — тестовый режим рекламы (`VITE_ADMOB_TEST` не задан), для выпуска —
  `VITE_ADMOB_TEST=0`, потом вернуть.
- Upload key (`android/keystore/glowtrail-upload.jks` + `android/keystore.properties`) — копия и пароль в менеджере
  паролей. В git их нет (`git check-ignore android/keystore.properties android/keystore/glowtrail-upload.jks`).

## Play Console (один раз)

- Создать приложение «Glowtrail: Light the Path», пакет `com.severgames.glowtrail`, тип — игра (головоломка),
  бесплатно, с рекламой и покупками.
- Play App Signing — включить (по умолчанию), при первой загрузке AAB загрузить подпись upload key (берётся из AAB).
- «Содержание приложения»: Privacy Policy URL https://nikolay-inc.github.io/glowtrail/privacy.html; реклама — да;
  рекламный идентификатор — да (AdMob, `AD_ID`); Data safety — как в `PrivacyInfo.xcprivacy` (почта для аккаунта,
  ID игрока, игровой прогресс, взаимодействие, рекламный ID, покупки; шифрование при передаче; удаление аккаунта в
  игре); целевая аудитория — решение владельца (рейтинг игры 4+, но приложение не «для детей»: реклама с
  `tagForChildDirectedTreatment` false — если выбрать возраст до 13, нужна политика Families); рейтинг IARC — анкета.
- Карточка: иконка 512×512 (`assets/icon-only.png`), графика 1024×500, скриншоты телефона (9:16) и планшета 7"/10".
- Товары (Monetize → Products) с теми же ID, что в iOS: `com.severgames.glowtrail.noads`, `.starter`,
  `.hints_10`, `.hints_30`, `.coins_s`, `.coins_l`; в RevenueCat — приложение Play (ключ `goog_…`), сервисный
  аккаунт Google Cloud для проверки покупок, entitlement `no_ads` ← `noads`, `starter`; offering `default`. Тип
  товаров Play в RevenueCat: `noads`, `starter` — Non-consumable (иначе покупка «потребляется» и после переустановки
  не восстанавливается), `hints_*`, `coins_*` — Consumable. Первые сутки после настройки RevenueCat может отдавать
  пустой список — покупки в игре скрыты, это не ошибка.
- AdMob: приложение Android → ID приложения в `ADMOB_ANDROID_APP_ID`, блоки rewarded и interstitial — в
  `VITE_ADMOB_ANDROID_*`; app-ads.txt на сайте разработчика; форма UMP (GDPR) для Android в Privacy & messaging.
- Firebase: приложение Android с пакетом `com.severgames.glowtrail` → `google-services.json` в `android/app`.
- Если аккаунт разработчика личный и создан после ноября 2023: закрытое тестирование — не меньше 12 тестеров 14 дней подряд, потом заявка
  на выпуск в рабочую версию.
