// RevenueCat на Android: ключ goog_… (не appl_…), те же 6 товаров и право no_ads, пустой список товаров в первые сутки
// после настройки → «скоро появятся» без падений, расходуемые начисляются один раз на transaction id и покупаются снова.

import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/platform', () => ({ isNative: () => true, platform: () => 'android', WEB_URL: 'https://example.test/' }));

const keyFor = vi.hoisted(() => vi.fn((os: string) => (os === 'android' ? 'goog_unitTestKey' : 'appl_unitTestKey')));
const rc = vi.hoisted(() => ({
  configure: vi.fn(async (_o: { apiKey: string; appUserID: string | null }) => undefined),
  getProducts: vi.fn(async (_o: { productIdentifiers: string[]; type: string }) => ({ products: [] as { identifier: string; priceString: string; productCategory?: string }[] })),
  purchaseStoreProduct: vi.fn(async (_o: { product: { identifier: string } }) => ({ transaction: { transactionIdentifier: 'GPA.0000-1' } })),
  restorePurchases: vi.fn(async () => ({ customerInfo: { entitlements: { active: {} }, allPurchasedProductIdentifiers: [] as string[], nonSubscriptionTransactions: [] } })),
  getCustomerInfo: vi.fn(async () => ({ customerInfo: { entitlements: { active: {} }, allPurchasedProductIdentifiers: [], nonSubscriptionTransactions: [] } })),
  logIn: vi.fn(async () => ({ customerInfo: { entitlements: { active: {} }, allPurchasedProductIdentifiers: [], nonSubscriptionTransactions: [] } })),
  logOut: vi.fn(async () => undefined),
  isAnonymous: vi.fn(async () => ({ isAnonymous: true })),
}));
vi.mock('../src/monetization/config', async (orig) => ({ ...(await orig<typeof import('../src/monetization/config')>()), revenueCatKey: keyFor }));
vi.mock('@revenuecat/purchases-capacitor', () => ({
  Purchases: rc,
  PRODUCT_CATEGORY: { NON_SUBSCRIPTION: 'NON_SUBSCRIPTION' },
  PURCHASES_ERROR_CODE: { PURCHASE_CANCELLED_ERROR: '1' },
}));

import { PRODUCT_GRANTS, PRODUCT_KEYS } from '../src/core/shop';
import * as M from '../src/monetization/index';
import { createStore } from '../src/monetization/store';
import { memoryBackend, SaveService } from '../src/save/SaveService';

const ids = PRODUCT_KEYS.map((k) => `com.severgames.glowtrail.${k}`);

describe('RevenueCat Android', () => {
  beforeEach(() => {
    SaveService.setBackend(memoryBackend());
    for (const f of Object.values(rc)) f.mockClear();
  });

  it('ключ goog_…; товаров ещё нет — «скоро появятся», покупка не идёт в стор, восстановление — «покупок нет»', async () => {
    const store = createStore();
    expect(store.kind).toBe('revenuecat');
    expect(keyFor).toHaveBeenCalledWith('android');
    M.setMonetization({ store });
    await M.startStore(null);
    expect(rc.configure).toHaveBeenCalledWith({ apiKey: 'goog_unitTestKey', appUserID: null });
    expect(await M.loadProducts()).toEqual([]);
    // Запрос — те же 6 ID, разовые покупки (не подписки).
    expect(rc.getProducts.mock.calls[0][0]).toEqual({ productIdentifiers: expect.arrayContaining(ids), type: 'NON_SUBSCRIPTION' });
    expect(rc.getProducts.mock.calls[0][0].productIdentifiers).toHaveLength(6);
    expect(M.storeStatus()).toBe('empty');
    expect(M.starterAvailable()).toBe(false);
    expect(M.buyCoinsOffered()).toBe(false);
    expect(await M.buy('noads')).toBe('unavailable');
    expect(rc.purchaseStoreProduct).not.toHaveBeenCalled();
    expect(await M.restorePurchases()).toEqual({ restored: 0, noAds: false });
  });

  it('товары из Play: цены из стора, coins_s — один раз на транзакцию и снова покупается, noads — право no_ads', async () => {
    rc.getProducts.mockResolvedValue({ products: ids.map((identifier) => ({ identifier, priceString: '99 ₽', productCategory: 'NON_SUBSCRIPTION' })) });
    M.setMonetization({ store: createStore() });
    await M.startStore(null);
    await M.loadProducts();
    expect(M.storeStatus()).toBe('ready');
    for (const k of PRODUCT_KEYS) expect(M.productForSale(k)).toBe(true);

    const coins = () => SaveService.load().economy.coinsEarned;
    const c0 = coins();
    rc.purchaseStoreProduct.mockResolvedValueOnce({ transaction: { transactionIdentifier: 'GPA.1111-1' } });
    expect(await M.buy('coins_s')).toBe('ok');
    expect(rc.purchaseStoreProduct.mock.calls[0][0].product.identifier).toBe('com.severgames.glowtrail.coins_s');
    expect(coins() - c0).toBe(PRODUCT_GRANTS.coins_s.coins);
    // Та же транзакция ещё раз (повтор колбэка, восстановление) — ничего.
    expect(M.creditTransaction('coins_s', 'GPA.1111-1', 'purchase')).toBe(false);
    expect(coins() - c0).toBe(PRODUCT_GRANTS.coins_s.coins);
    // Повторная покупка — новая транзакция, ещё раз монеты.
    rc.purchaseStoreProduct.mockResolvedValueOnce({ transaction: { transactionIdentifier: 'GPA.1111-2' } });
    expect(await M.buy('coins_s')).toBe('ok');
    expect(coins() - c0).toBe(2 * (PRODUCT_GRANTS.coins_s.coins ?? 0));

    rc.purchaseStoreProduct.mockResolvedValueOnce({ transaction: { transactionIdentifier: 'GPA.2222-1' } });
    expect(await M.buy('noads')).toBe('ok');
    expect(M.noAdsOwned()).toBe(true);
  });

  it('после переустановки «Восстановить покупки» возвращает noads (право no_ads), монеты не начисляет', async () => {
    rc.restorePurchases.mockResolvedValueOnce({
      customerInfo: { entitlements: { active: { no_ads: {} } }, allPurchasedProductIdentifiers: ['com.severgames.glowtrail.noads'], nonSubscriptionTransactions: [] },
    } as never);
    M.setMonetization({ store: createStore() });
    await M.startStore(null);
    const c0 = SaveService.load().economy.coinsEarned;
    expect(M.noAdsOwned()).toBe(false);
    expect(await M.restorePurchases()).toEqual({ restored: 0, noAds: true });
    expect(SaveService.load().economy.coinsEarned).toBe(c0);
  });
});
