// Ролик за награду не загрузился за 5 с — кнопки нет вовсе (никакого вечного «Ролик загружается»); SDK повторяет
// загрузку в фоне раз в 30–60 с, и как только ролик загрузился — кнопка снова есть. Провайдер AdMob с моком плагина.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { REMOTE_DEFAULTS } from '../src/analytics/remoteConfig';
import { defaultShop } from '../src/core/shop';
import { adSettings, rewardedState } from '../src/monetization/rules';

/** Поведение загрузки ролика в моке: каждая попытка — своё обещание, тест решает, чем оно кончится. */
const loads: { resolve: () => void; reject: (e: Error) => void }[] = [];

vi.mock('../src/platform', () => ({ isNative: () => true, platform: () => 'ios', WEB_URL: 'https://example.invalid/' }));
vi.mock('@capacitor-community/admob', () => ({
  AdMob: {
    initialize: async () => undefined,
    prepareRewardVideoAd: () => new Promise<void>((resolve, reject) => loads.push({ resolve, reject })),
    prepareInterstitial: async () => undefined,
    addListener: async () => ({ remove: async () => undefined }),
  },
  MaxAdContentRating: { ParentalGuidance: 'PG' },
}));

/** Фальшивое время мелкими шагами: модуль плагина грузится асинхронно. */
async function advance(ms: number) {
  for (let t = 0; t < ms; t += 500) {
    await vi.advanceTimersByTimeAsync(500);
    await new Promise((r) => setImmediate(r));
  }
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  loads.length = 0;
});

describe('ролик за награду: не загрузился за 5 с — кнопки нет, загрузился в фоне — появилась', () => {
  it('провайдер AdMob: «загружается» 5 с, ошибка — повтор через 30–60 с, загрузка — кнопка «Смотреть»', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // повтор через 45 с
    const { createAds } = await import('../src/monetization/ads');
    const ads = createAds();
    expect(ads.kind).toBe('admob');
    const state = () =>
      rewardedState({ shop: defaultShop(), today: '2026-12-13', now: Date.now(), settings: adSettings(REMOTE_DEFAULTS), supported: ads.supported, retryAt: 0, loaded: ads.rewardedLoaded(), loadingSince: ads.rewardedLoadingSince(), place: 'hint' });

    void ads.start();
    await advance(500);
    expect(loads).toHaveLength(1);
    expect(state()).toBe('loading');
    // Ролик грузится дольше 5 с — кнопки нет вовсе.
    await advance(5000);
    expect(state()).toBe('hidden');
    // Загрузка не удалась — кнопки нет, повтор в фоне не раньше 30 с.
    loads[0].reject(new Error('No fill'));
    await advance(500);
    expect(ads.rewardedLoadingSince()).toBeNull();
    expect(state()).toBe('hidden');
    await advance(30_000);
    expect(loads).toHaveLength(1);
    // Через 45 с — вторая попытка; она тоже дольше 5 с — снова «нет кнопки», а не «загружается».
    await advance(15_000);
    expect(loads).toHaveLength(2);
    expect(state()).toBe('loading');
    await advance(5000);
    expect(state()).toBe('hidden');
    // Загрузилась — кнопка появилась.
    loads[1].resolve();
    await advance(500);
    expect(ads.rewardedLoaded()).toBe(true);
    expect(state()).toBe('ready');
    // Новых попыток больше нет, пока ролик не показан.
    await advance(60_000);
    expect(loads).toHaveLength(2);
  });

  it('повтор — всегда в пределах 30–60 с', async () => {
    const { AD_RELOAD_MAX_MS, AD_RELOAD_MIN_MS } = await import('../src/monetization/config');
    expect(AD_RELOAD_MIN_MS).toBe(30_000);
    expect(AD_RELOAD_MAX_MS).toBe(60_000);
    for (const r of [0, 0.999]) {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
      vi.spyOn(Math, 'random').mockReturnValue(r);
      const { createAds } = await import('../src/monetization/ads');
      const ads = createAds();
      loads.length = 0;
      void ads.start();
      for (let i = 0; i < 20 && !loads.length; i++) await advance(100);
      loads[0].reject(new Error('No fill'));
      await advance(29_500);
      expect(loads).toHaveLength(1);
      await advance(31_000);
      expect(loads).toHaveLength(2);
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });
});
