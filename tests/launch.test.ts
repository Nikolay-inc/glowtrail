// Запуск приложения на iOS (App Review отклонил сборку 41: «закрывается сразу после запуска»).
//  1. Xcode 27 (SDK iOS 27) требует сценовый жизненный цикл UIScene — без него iOS 27 не запускает приложение.
//  2. Прокси плагина Capacitor нельзя возвращать из async-функции: await спрашивает у него .then, Capacitor
//     отвечает «X.then() is not implemented», и обещание не выполняется никогда — так ConsentScene висела
//     при первом запуске на пустом экране без запроса ATT.

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

/** Как прокси Capacitor: на любое имя — нативный метод; .then — «не реализован» (await на нём зависает). */
function capacitorLikeProxy(methods: Record<string, (...a: unknown[]) => Promise<unknown>>) {
  return new Proxy(
    {},
    {
      get: (_t, prop: string) =>
        methods[prop] ?? ((..._a: unknown[]) => Promise.reject(Object.assign(new Error(`"Plugin.${prop}()" is not implemented on ios`), { code: 'UNIMPLEMENTED' }))),
    },
  );
}

const calls: string[] = [];

vi.mock('../src/platform', () => ({ isNative: () => true, platform: () => 'ios', WEB_URL: 'https://example.invalid/' }));
vi.mock('@capacitor-community/admob', () => ({
  AdMob: capacitorLikeProxy({
    trackingAuthorizationStatus: async () => (calls.push('att-status'), { status: 'notDetermined' }),
    requestTrackingAuthorization: async () => void calls.push('att-request'),
  }),
  AdmobConsentDebugGeography: { EEA: 1 },
  AdmobConsentStatus: { REQUIRED: 'REQUIRED' },
}));
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: capacitorLikeProxy({
    cancel: async () => void calls.push('ln-cancel'),
    checkPermissions: async () => ({ display: 'denied' }),
  }),
}));

// Окна и кнопки (Phaser) для напоминаний не нужны — без них модуль грузится в Node.
vi.mock('../src/ui/draw', () => ({ Button: class {} }));
vi.mock('../src/ui/Modal', () => ({ Modal: class {} }));
vi.mock('../src/ui/theme', () => ({ C: {} }));

const within = <T>(p: Promise<T>, ms = 1000) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`не выполнилось за ${ms} мс`)), ms))]);

describe('запуск iOS-приложения', () => {
  it('сценовый жизненный цикл: UIApplicationSceneManifest и SceneDelegate (иначе iOS 27 не запускает сборку Xcode 27)', () => {
    const plist = readFileSync('ios/App/App/Info.plist', 'utf8');
    expect(plist).toContain('<key>UIApplicationSceneManifest</key>');
    expect(plist).toMatch(/<key>UISceneDelegateClassName<\/key>\s*<string>\$\(PRODUCT_MODULE_NAME\)\.SceneDelegate<\/string>/);
    expect(plist).toMatch(/<key>UISceneStoryboardFile<\/key>\s*<string>Main<\/string>/);
    expect(plist).not.toContain('<key>UIMainStoryboardFile</key>');
    const swift = readFileSync('ios/App/App/AppDelegate.swift', 'utf8');
    expect(swift).toMatch(/class SceneDelegate: UIResponder, UIWindowSceneDelegate/);
    // Ссылки в сценовом цикле приходят в сцену — она передаёт их в Capacitor.
    expect(swift).toContain('openURLContexts');
    expect(swift).toContain('ApplicationDelegateProxy.shared');
  });

  it('нативный Sentry стартует в AppDelegate (до веб-вью) и только с DSN из capacitor.config', () => {
    const swift = readFileSync('ios/App/App/AppDelegate.swift', 'utf8');
    expect(swift).toMatch(/willFinishLaunchingWithOptions[\s\S]*NativeSentry\.start\(\)/);
    expect(swift).toMatch(/guard let cfg = config\(\), let dsn = cfg\["sentryDsn"\] as\? String, dsn\.hasPrefix\("https:\/\/"\) else \{ return \}/);
    expect(readFileSync('capacitor.config.ts', 'utf8')).toContain('GlowtrailNative');
  });

  it('реклама: статус и запрос ATT доходят до плагина и не зависают на прокси', async () => {
    const { createAds } = await import('../src/monetization/ads');
    const ads = createAds();
    expect(ads.kind).toBe('admob');
    expect(await within(ads.trackingStatus())).toBe('notDetermined');
    await within(ads.requestTracking());
    expect(calls).toContain('att-status');
    expect(calls).toContain('att-request');
    // Форма UMP: плагин ответил ошибкой — согласие считается «можно», без зависания.
    expect((await within(ads.gatherConsent())).canRequestAds).toBe(true);
  });

  it('напоминание о тропе: плагин уведомлений вызывается, а не висит', async () => {
    vi.stubGlobal('navigator', { language: 'ru', languages: ['ru'] });
    const { rescheduleTrailReminder } = await import('../src/notify');
    await within(rescheduleTrailReminder());
    expect(calls).toContain('ln-cancel');
    vi.unstubAllGlobals();
  });

  it('старт игры: нативные вызовы под защитой, заставка прячется и при сбое, SDK — после первого кадра', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toContain("safeNative('preferences'");
    expect(main).toContain('setTimeout(hideSplash, 10_000)');
    expect(main).toMatch(/void boot\(\)\.catch\(/);
    expect(main).toMatch(/appReadyForSdks\(this\.game\)\s*\.then\(\(\) => gatherConsent\(\)\)/);
    expect(main).toMatch(/appReadyForSdks\(game\)[\s\S]{0,200}startStore/);
    expect(readFileSync('src/scenes/ConsentScene.ts', 'utf8')).toContain('await appReadyForSdks(this.game)');
  });
});
