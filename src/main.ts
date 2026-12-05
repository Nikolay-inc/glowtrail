import { crumbFromLog, initSentry, setSentryTag, setSentryUser, trackScenes } from './monitoring/sentry';
import Phaser from 'phaser';
import './assets/fonts.css';
import { getLocale, setLocale, systemLang, type Locale } from './i18n';
import { initMusic } from './audio';
import { VillageScene } from './scenes/VillageScene';
import { WorkshopScene } from './scenes/WorkshopScene';
import { ShopScene } from './scenes/ShopScene';
import { GameScene } from './scenes/GameScene';
import { MenuScene } from './scenes/MenuScene';
import { StatsScene } from './scenes/StatsScene';
import { ProfileScene } from './scenes/ProfileScene';
import { IntroScene } from './scenes/IntroScene';
import { ForestIntroScene } from './scenes/ForestIntroScene';
import { PeaksIntroScene } from './scenes/PeaksIntroScene';
import { RulesScene } from './scenes/RulesScene';
import { applyConsentAnalytics, ConsentScene, privacyFlowDue } from './scenes/ConsentScene';
import { initTelemetry } from './analytics/index';
import { adsProvider, gatherConsent, newSession, noAdsOwned, onAccount, startAds, startStore } from './monetization/index';
import { isTutorialDone, markTutorialDoneForReturningPlayer } from './tutorial';
import { recordPlayDay } from './profile';
import { Account } from './cloud/account';
import { openAuthDialog } from './ui/AuthDialog';
import { loadProgress, logEvent } from './storage';
import { LEVELS } from './levels/index';
import { createTextures } from './ui/draw';
import { refreshScaleOnRotate, renderScale } from './ui/viewport';
import { installGraphicsCache } from './ui/graphicsCache';
import { installAdditiveBlend } from './ui/additiveBlend';
import { C, H, W } from './ui/theme';
import { Preferences } from '@capacitor/preferences';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { APP_PAUSE, APP_RESUME, appReadyForSdks, initLifecycle } from './lifecycle';
import { rescheduleTrailReminder } from './notify';
import { setModesClock } from './modes';
import { isNative } from './platform';
import { createPreferencesBackend } from './save/preferencesBackend';
import { SaveService } from './save/SaveService';

/** Готовит общие текстуры и решает, куда идти: новичок сразу попадает в первый уровень. */
class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    createTextures(this);
    logEvent({ ev: 'session' });
    recordPlayDay();
    const p = loadProgress();
    // Обучение: первый запуск — вступление, потом уровни 1–3; прерванное обучение продолжаем с того же места.
    markTutorialDoneForReturningPlayer();
    const firstTime = Object.keys(p.stars).length === 0 && Object.keys(p.attempts).length === 0;
    const tutorialIndex = Math.max(0, [0, 1, 2].find((i) => !p.stars[LEVELS[i].id]) ?? 0);
    const params = new URLSearchParams(location.search);
    // ?editor=1 — редактор уровней (только при разработке, в сборку не попадает).
    if (import.meta.env.DEV && params.has('editor')) {
      void import('./editor/editor').then((m) => m.startEditor(this.game));
      return;
    }
    // ?level=N — открыть уровень сразу (удобно для проверки и видео).
    const fromUrl = Number(params.get('level'));
    if (fromUrl >= 1) return void this.scene.start('Game', { levelIndex: fromUrl - 1 });
    const [next, data] = firstTime && !isTutorialDone() ? ['Intro'] : !isTutorialDone() ? ['Game', { levelIndex: tutorialIndex }] : ['Menu'];
    // Первый запуск: согласие (в приложении — форма Google UMP и запрос ATT, в вебе — статистика в ЕС), один раз.
    if (privacyFlowDue() && !params.has('audit')) this.scene.start('Consent', { next, data });
    else {
      this.scene.start(next, data);
      // Уже спрашивали: форма UMP — только если согласие устарело (решает SDK), затем реклама.
      // Только после первого кадра и когда приложение активно; ошибки SDK не должны мешать игре.
      if (adsProvider().kind === 'admob')
        void appReadyForSdks(this.game)
          .then(() => gatherConsent())
          .then((r) => {
            applyConsentAnalytics(r.analytics);
            return startAds();
          })
          .catch(() => undefined);
    }
  }
}

/** Язык: ?lang=xx (проверка переводов, псевдо-язык qps), выбранный в профиле или язык системы. */
function initLocale() {
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'ru' || q === 'en' || q === 'uk' || q === 'qps') return setLocale(q as Locale);
  setLocale((loadProgress().language as Locale) || systemLang());
}

/** Шрифты до первого кадра: Phaser рисует текст в canvas и сам не дождётся загрузки шрифта. */
async function loadFonts() {
  if (typeof document === 'undefined' || !document.fonts) return;
  const sample = 'AaĄąŁłŐőЯяЇїΩω';
  const all = Promise.all(['normal', 'bold'].map((w) => document.fonts.load(`${w} 40px "Noto Sans"`, sample)));
  await Promise.race([all, new Promise((r) => setTimeout(r, 2500))]).catch(() => undefined);
}

/** Нативный вызов на старте: ошибка или зависание (дольше ms) не останавливают запуск — вернётся fallback. */
async function safeNative<T>(what: string, run: () => Promise<T>, fallback: T, ms = 3000): Promise<T> {
  try {
    return await Promise.race([run(), new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
  } catch (e) {
    console.warn(`[boot] ${what}:`, e);
    return fallback;
  }
}

/** Спрятать заставку (один раз). */
let splashHidden = false;
function hideSplash() {
  if (splashHidden || !isNative()) return;
  splashHidden = true;
  void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => undefined);
}

// Запуск: в приложении сначала читаем сохранение из Preferences (асинхронно), потом стартует игра.
async function boot() {
  // Sentry — первым: до Phaser, Supabase, AdMob и RevenueCat (без DSN — не запускается; src/monitoring/sentry.ts).
  initSentry();
  // Страховка: заставка с launchAutoHide: false сама не уйдёт — если старт где-то застрял или упал, всё равно
  // прячем её через 10 с, чтобы не висеть на картинке.
  if (isNative()) setTimeout(hideSplash, 10_000);
  if (isNative()) {
    // Preferences не ответил — играем на localStorage WebView (бэкенд по умолчанию), чем висеть на заставке.
    const prefs = await safeNative('preferences', () => createPreferencesBackend(Preferences, { legacyLocalStorage: localStorage }), null, 5000);
    if (prefs) SaveService.setBackend(prefs);
    // Светлые значки статус-бара на тёмном фоне. Android: edge-to-edge и отступы веб-вью под системные панели,
    // вырез и клавиатуру ставит MainActivity — статус-бар поверх веб-вью здесь не переключаем (сбило бы отступы).
    await safeNative('status bar', () => StatusBar.setStyle({ style: Style.Dark }), undefined);
  }

  initLocale();
  // Sentry, Firebase и Remote Config (таймаут 2 с) — параллельно со шрифтами; сбой телеметрии игру не держит.
  await Promise.all([loadFonts(), safeNative('telemetry', () => initTelemetry(), undefined, 4000)]);

  // Геометрия фигур Graphics — один раз, а не в каждом кадре (src/ui/graphicsCache.ts).
  installGraphicsCache();
  // Холст не больше экрана (DPR до 2): раскладка 1080×1920 остаётся, её уменьшает камера (src/ui/viewport.ts).
  // По размеру экрана, а не окна: окно браузера потом можно растянуть (игра портретная — ширина по короткой стороне).
  const sw = screen.width || innerWidth;
  const sh = screen.height || innerHeight;
  const k = renderScale(Math.min(sw, sh), Math.max(sw, sh), devicePixelRatio);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: Math.round(W * k),
    height: Math.round(H * k),
    backgroundColor: C.bgBottom,
    scale: {
      // EXPAND: холст на весь экран без полос; раскладку 1080×1920 ставит камера (src/ui/viewport.ts).
      mode: Phaser.Scale.EXPAND,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    input: { activePointers: 2 },
    // Звуки Phaser не нужны (свой синтез, src/audio.ts): без второго AudioContext — на iOS он мешает возобновлению
    // нашего после сворачивания (две аудиосессии WebView, своя разблокировка по касанию).
    audio: { noAudio: true },
    // ?audit=1 (npm run i18n-check): 15 кадров в секунду — анимации идут по времени и доходят до конца так же,
    // а программный WebGL на машине CI не тратит процессор на 60 кадров.
    fps: new URLSearchParams(location.search).has('audit') ? { limit: 15 } : undefined,
    // DOM-элементы поверх холста — для поля ввода имени (масштабируются вместе с игрой).
    dom: { createContainer: true },
    render: { antialias: true },
    // Свечения (ADD) без смены режима WebGL на каждом — src/ui/additiveBlend.ts.
    callbacks: { postBoot: (g) => installAdditiveBlend(g) },
    scene: [BootScene, ConsentScene, MenuScene, GameScene, StatsScene, ProfileScene, IntroScene, ForestIntroScene, PeaksIntroScene, RulesScene, VillageScene, WorkshopScene, ShopScene],
  });

  initLifecycle(game);
  // Sentry: переходы между сценами, уровень, реклама и покупки — хлебными крошками; язык и «Без рекламы» — тегами.
  trackScenes(game);
  setSentryTag('lang', getLocale());
  setSentryTag('no_ads', noAdsOwned());
  SaveService.onLog((events) => {
    for (const e of events) crumbFromLog(e);
    setSentryTag('lang', getLocale());
    setSentryTag('no_ads', noAdsOwned());
  });
  // Поворот экрана: Phaser сам не всегда перестраивает холст (src/ui/viewport.ts).
  refreshScaleOnRotate(game);
  // Отладка режимов Р3б (только при разработке и проверке вёрстки): ?now=2026-12-12T12:00 — «часы» тропы и похода.
  const nowParam = new URLSearchParams(location.search).get('now');
  if (nowParam && (import.meta.env.DEV || new URLSearchParams(location.search).has('audit'))) {
    const shift = new Date(nowParam).getTime() - Date.now();
    if (Number.isFinite(shift)) setModesClock(() => Date.now() + shift);
  }
  // Напоминание о тропе в 19:00 — перепланировать при запуске и при возврате в приложение.
  void rescheduleTrailReminder();
  game.events.on(APP_RESUME, () => void rescheduleTrailReminder());
  // Ночная музыка — после первого касания (политика автозапуска iOS).
  initMusic();
  // Заставку прячем, когда первая сцена уже нарисовалась.
  if (isNative()) game.events.once('poststep', hideSplash);

  // Новая сессия (для «тихих» первых минут без межуровневой рекламы) — после 30 минут в фоне.
  let pausedAt = 0;
  game.events.on(APP_PAUSE, () => (pausedAt = Date.now()));
  game.events.on(APP_RESUME, () => pausedAt && Date.now() - pausedAt > 30 * 60_000 && newSession());

  // Аккаунт и облачное сохранение (если заданы ключи Supabase).
  Account.init();
  // В отчётах об ошибках — только UUID аккаунта (без почты и имени); гость — без пользователя.
  setSentryUser(Account.user?.id ?? null);
  Account.on((e) => e.type === 'changed' && setSentryUser(Account.user?.id ?? null));
  // Покупки: стор с id аккаунта (вход — Purchases.logIn, выход — logOut; «Без рекламы» восстанавливается само).
  let storeUser: string | null | undefined;
  const syncStoreUser = () => {
    const id = Account.user?.id ?? null;
    if (id === storeUser) return;
    storeUser = id;
    void onAccount(id);
  };
  // Сессия Supabase читается асинхронно — даём ей секунду, чтобы не создавать лишнего анонимного покупателя;
  // RevenueCat — только когда первый экран уже показан и приложение активно.
  void Promise.all([appReadyForSdks(game), new Promise((r) => setTimeout(r, 1500))])
    .then(() => (storeUser === undefined ? ((storeUser = Account.user?.id ?? null), startStore(storeUser)) : undefined))
    .catch(() => undefined);
  Account.on((e) => e.type === 'changed' && storeUser !== undefined && syncStoreUser());
  // Пришли по ссылке «сбросить пароль» — сразу просим новый пароль.
  Account.on((e) => {
    if (e.type === 'recovery') openAuthDialog('recovery');
    if (e.type === 'link_error') openAuthDialog('login', { message: { text: e.message } });
  });

  // Для отладки в консоли браузера во время разработки.
  if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
  // ?audit=1 — проверка вёрстки под переводы (npm run i18n-check).
  if (new URLSearchParams(location.search).has('audit')) void import('./debug/audit').then((m) => m.install(game));
}

void boot().catch((e) => {
  // Запуск упал — не оставляем игрока на заставке; ошибка уйдёт в Sentry (если он успел стартовать).
  console.error('[boot]', e);
  hideSplash();
});
