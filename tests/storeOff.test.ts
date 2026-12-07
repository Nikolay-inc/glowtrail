// Сборка для App Store без ключа RevenueCat (appl_ ещё нет): SDK не настраивается вовсе, товаров нет —
// покупки скрыты так же, как при пустом списке товаров; без исключений и ошибок в консоли.

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/platform', () => ({ isNative: () => true, platform: () => 'ios', WEB_URL: 'https://example.test/' }));
vi.mock('../src/monetization/config', async (orig) => ({ ...(await orig<typeof import('../src/monetization/config')>()), TEST_MODE: false, revenueCatKey: () => '' }));
const configure = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@revenuecat/purchases-capacitor', () => ({ Purchases: { configure } }));

import * as M from '../src/monetization/index';
import { createStore } from '../src/monetization/store';
import { memoryBackend, SaveService } from '../src/save/SaveService';

describe('iOS без ключа RevenueCat в сборке для стора', () => {
  beforeEach(() => SaveService.setBackend(memoryBackend()));

  it('RevenueCat не инициализируется, покупки скрыты, без ошибок', async () => {
    const err = vi.spyOn(console, 'error');
    const warn = vi.spyOn(console, 'warn');
    const store = createStore();
    expect(store.kind).toBe('off');
    M.setMonetization({ store });
    await M.startStore('user-1');
    await M.onAccount('user-2');
    await M.loadProducts();
    expect(configure).not.toHaveBeenCalled();
    expect(M.storeStatus()).toBe('empty');
    expect(M.purchasesShown()).toBe(false);
    expect(M.restoreShown()).toBe(false);
    expect(M.buyCoinsOffered()).toBe(false);
    expect(M.starterAvailable()).toBe(false);
    expect(await M.buy('noads')).toBe('unavailable');
    expect(err).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
});
