// RevenueCat в приложении при пустом списке товаров (в App Store Connect товаров ещё нет): настройка после первого
// кадра в try/catch, пустые товары → покупки скрыты (purchasesShown/restoreShown), восстановление не падает, вход/выход.

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/platform', () => ({ isNative: () => true, platform: () => 'ios', WEB_URL: 'https://example.test/' }));

const rc = vi.hoisted(() => ({
  configure: vi.fn(async (_o: { apiKey: string; appUserID: string | null }) => undefined),
  getProducts: vi.fn(async () => ({ products: [] as { identifier: string; priceString: string }[] })),
  restorePurchases: vi.fn(async (): Promise<{ customerInfo: unknown }> => {
    throw new Error('sync failed');
  }),
  getCustomerInfo: vi.fn(async () => ({ customerInfo: { entitlements: { active: {} }, allPurchasedProductIdentifiers: [], nonSubscriptionTransactions: [] } })),
  logIn: vi.fn(async (_o: { appUserID: string }) => ({ customerInfo: { entitlements: { active: { no_ads: {} } }, allPurchasedProductIdentifiers: [], nonSubscriptionTransactions: [] } })),
  logOut: vi.fn(async () => undefined),
  isAnonymous: vi.fn(async () => ({ isAnonymous: false })),
}));
vi.mock('../src/monetization/config', async (orig) => ({ ...(await orig<typeof import('../src/monetization/config')>()), revenueCatKey: () => 'appl_unitTestKey' }));
vi.mock('@revenuecat/purchases-capacitor', () => ({
  Purchases: rc,
  PRODUCT_CATEGORY: { NON_SUBSCRIPTION: 'NON_SUBSCRIPTION' },
  PURCHASES_ERROR_CODE: { PURCHASE_CANCELLED_ERROR: '1' },
}));

import * as M from '../src/monetization/index';
import { createStore } from '../src/monetization/store';
import { memoryBackend, SaveService } from '../src/save/SaveService';

describe('RevenueCat: боевой ключ, товаров ещё нет', () => {
  beforeEach(() => {
    SaveService.setBackend(memoryBackend());
    for (const f of Object.values(rc)) f.mockClear();
  });

  it('пустые товары: покупки скрыты, одно store_unavailable, восстановление — «покупок нет», без исключений', async () => {
    const store = createStore();
    expect(store.kind).toBe('revenuecat');
    M.setMonetization({ store });
    await M.startStore(null);
    expect(rc.configure).toHaveBeenCalledWith({ apiKey: 'appl_unitTestKey', appUserID: null });
    await M.loadProducts();
    await M.loadProducts();
    expect(M.storeStatus()).toBe('empty');
    expect(M.purchasesShown()).toBe(false);
    expect(M.restoreShown()).toBe(false);
    expect(M.buyCoinsOffered()).toBe(false);
    expect(await M.buy('noads')).toBe('unavailable');
    // App Store sync не удался (нет Apple ID) — берём, что знает RevenueCat: покупок нет.
    expect(await M.restorePurchases()).toEqual({ restored: 0, noAds: false });
    const log = SaveService.load().log;
    expect(log.filter((e) => e.ev === 'store_unavailable')).toEqual([expect.objectContaining({ source: 'revenuecat' })]);
    expect(log.find((e) => e.ev === 'restore')).toMatchObject({ value: 'none' });
    // Вход в Supabase — logIn(user.id) (право no_ads приходит из RevenueCat), выход — logOut.
    await M.onAccount('user-42');
    expect(rc.logIn).toHaveBeenCalledWith({ appUserID: 'user-42' });
    expect(M.noAdsOwned()).toBe(true);
    await M.onAccount(null);
    expect(rc.logOut).toHaveBeenCalled();
  });

  it('configure упал (нет сети) — без исключений: товаров нет, покупка и восстановление спокойно отказывают', async () => {
    rc.configure.mockRejectedValueOnce(new Error('offline'));
    M.setMonetization({ store: createStore() });
    await expect(M.startStore(null)).resolves.toBeUndefined();
    expect(await M.loadProducts()).toEqual([]);
    expect(M.storeStatus()).toBe('empty');
    expect(rc.getProducts).not.toHaveBeenCalled();
  });

  it('товары появились: витрина готова, цены из стора', async () => {
    rc.getProducts.mockResolvedValueOnce({ products: [{ identifier: 'com.severgames.glowtrail.coins_s', priceString: '$1.99' }] });
    M.setMonetization({ store: createStore() });
    await M.startStore(null);
    await M.loadProducts();
    expect(M.storeStatus()).toBe('ready');
    expect(M.purchasesShown()).toBe(true);
    expect(M.restoreShown()).toBe(true);
    expect(M.productForSale('coins_s')).toBe(true);
    expect(M.productForSale('starter')).toBe(false);
    expect(M.starterAvailable()).toBe(false);
    expect(M.buyCoinsOffered()).toBe(true);
  });
});
