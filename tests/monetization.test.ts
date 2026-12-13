// Р4 — реклама и покупки: правила частоты межуровневой рекламы, дневной лимит роликов, однократное начисление
// по transaction id, стартовый набор, веб-заглушки, согласие (TCF → статистика), файлы iOS.

import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { applyRemote, REMOTE_DEFAULTS } from '../src/analytics/remoteConfig';
import { coins, defaultEconomy, mergeEconomy, normalizeEconomy } from '../src/core/economy';
import { applyTransaction, defaultShop, mergeShop, normalizeShop, PRODUCT_KEYS, STARTER_ITEM, type ShopState } from '../src/core/shop';
import { itemById } from '../src/core/wardrobe';
import { firebaseEvent } from '../src/analytics/events';
import { createAds, fakeAds, noAds } from '../src/monetization/ads';
import { adUnits, ENTITLEMENT_NO_ADS, GOOGLE_TEST_IDS, productId, revenueCatKey } from '../src/monetization/config';
import { androidLocalesConfig, androidStrings, androidValuesDir, infoPlistStrings, IOS_LANGS, patchPbxproj } from '../src/monetization/iosStrings';
import { revenueCatProblems } from '../scripts/revenuecat-check';
import * as M from '../src/monetization/index';
import {
  AFTER_REWARDED_MS,
  adSettings,
  analyticsFromTcf,
  interstitialDecision,
  plus3Offer,
  recordAlmost,
  recordInterstitial,
  recordRewarded,
  recordStarterOffer,
  recordWinForAds,
  CHEST_AD_COINS,
  chestAdReward,
  chestAdStatus,
  freeRewards,
  placeLeft,
  rewardedAvailable,
  rewardedLeft,
  rewardedState,
  AD_LOADING_VISIBLE_MS,
  starterOfferDue,
  starterVisible,
  type InterstitialCtx,
  type RewardedPlace,
} from '../src/monetization/rules';
import { createStore, keyOfProduct, noStore, ownedFromCustomerInfo, testStore } from '../src/monetization/store';
import { memoryBackend, migrate, SAVE_VERSION, SaveService } from '../src/save/SaveService';

// Правила частоты межуровневой рекламы проверяем с включённым флагом (по умолчанию она выключена).
const S = adSettings({ ...REMOTE_DEFAULTS, interstitial_enabled: true });
const MIN = 60_000;

describe('межуровневая реклама: когда показывать', () => {
  const T0 = 1_800_000_000_000;
  const ready = (o: Partial<ShopState['ads']> = {}): ShopState => ({ ...defaultShop(), ads: { ...defaultShop().ads, winsSince: 3, ...o } });
  const ctx = (o: Partial<InterstitialCtx> = {}): InterstitialCtx => ({ shop: ready(), settings: S, supported: true, levelNum: 20, result: 'win', tutorial: false, intro: false, now: T0 + 10 * MIN, sessionStart: T0, ...o });

  it.each([
    ['всё сошлось', {}, 'ok'],
    ['уровень 14 — ещё рано (с 15)', { levelNum: 14 }, 'early_level'],
    ['уровень 15 — уже можно', { levelNum: 15 }, 'ok'],
    ['после поражения — никогда', { result: 'lose' as const }, 'not_win'],
    ['после пропуска — никогда', { result: 'skip' as const }, 'not_win'],
    ['в обучении — никогда', { tutorial: true }, 'tutorial'],
    ['знакомство с новой механикой — никогда', { intro: true }, 'intro'],
    ['«Без рекламы» — никогда', { shop: { ...ready(), noAds: true } }, 'noads'],
    ['стартовый набор — тоже без рекламы', { shop: { ...ready(), starter: true } }, 'noads'],
    ['первые 3 минуты сессии', { now: T0 + 2 * MIN }, 'grace'],
    ['ровно 3 минуты сессии — можно', { now: T0 + 3 * MIN }, 'ok'],
    ['прошлая межуровневая 2 минуты назад', { shop: ready({ lastInterstitialAt: T0 + 8 * MIN }) }, 'gap'],
    ['прошлая межуровневая 3 минуты назад — можно', { shop: ready({ lastInterstitialAt: T0 + 7 * MIN }) }, 'ok'],
    ['ролик досмотрен минуту назад', { shop: ready({ lastRewardedAt: T0 + 9 * MIN }) }, 'after_rewarded'],
    ['ролик досмотрен 2 минуты назад — можно', { shop: ready({ lastRewardedAt: T0 + 10 * MIN - AFTER_REWARDED_MS }) }, 'ok'],
    ['пройдено 2 уровня из 3', { shop: ready({ winsSince: 2 }) }, 'every_n'],
    ['реклама выключена в Remote Config', { settings: { ...S, enabled: false } }, 'disabled'],
    ['веб-версия — рекламы нет', { supported: false }, 'unsupported'],
    ['межуровневая выключена флагом interstitial_enabled', { settings: { ...S, interstitial: false } }, 'interstitial_off'],
  ] as const)('%s', (_name, o, want) => {
    expect(interstitialDecision(ctx(o as Partial<InterstitialCtx>))).toBe(want);
  });

  it('счётчик «раз в 3 уровня»: обучение и уровни до 15 не считаются, после показа — с нуля', () => {
    let s = defaultShop();
    s = recordWinForAds(s, 14, S, false);
    s = recordWinForAds(s, 20, S, true);
    expect(s.ads.winsSince).toBe(0);
    for (const n of [15, 16, 17]) s = recordWinForAds(s, n, S, false);
    expect(s.ads.winsSince).toBe(3);
    s = recordInterstitial(s, T0);
    expect(s.ads).toMatchObject({ winsSince: 0, lastInterstitialAt: T0 });
  });

  it('interstitial_enabled: по умолчанию false — межуровневой нет никогда; true — всё по правилам частоты', () => {
    expect(REMOTE_DEFAULTS.interstitial_enabled).toBe(false);
    const off = adSettings(REMOTE_DEFAULTS);
    expect(off.interstitial).toBe(false);
    expect(interstitialDecision(ctx({ settings: off }))).toBe('interstitial_off');
    expect(interstitialDecision(ctx({ settings: off, shop: ready({ winsSince: 99 }), now: T0 + 60 * MIN }))).toBe('interstitial_off');
    const on = adSettings({ ...REMOTE_DEFAULTS, interstitial_enabled: true });
    expect(interstitialDecision(ctx({ settings: on }))).toBe('ok');
    expect(interstitialDecision(ctx({ settings: on, shop: ready({ winsSince: 2 }) }))).toBe('every_n');
  });

  it('числа берутся из Remote Config', () => {
    const r = adSettings({ ...REMOTE_DEFAULTS, interstitial_enabled: true, ads_interstitial_from_level: 30, ads_interstitial_every_n_levels: 5, ads_interstitial_min_gap_sec: 60, ads_session_grace_sec: 0 });
    expect(interstitialDecision(ctx({ settings: r, levelNum: 25 }))).toBe('early_level');
    expect(interstitialDecision(ctx({ settings: r, levelNum: 31, now: T0 + 1000 }))).toBe('every_n');
  });
});

describe('ролики по выбору игрока: общий дневной лимит и места', () => {
  const D = '2026-11-27';
  const c = (o: Partial<Parameters<typeof rewardedState>[0]> = {}) => ({ shop: defaultShop(), today: D, now: 0, settings: S, supported: true, retryAt: 0, loaded: true, ...o });

  it('общий лимит rewarded_daily_cap (12) на все места вместе, на следующий день — снова', () => {
    expect(S.rewardedCap).toBe(12);
    let s = defaultShop();
    for (let i = 0; i < 12; i++) {
      expect(rewardedAvailable(c({ shop: s }))).toBe(true);
      s = recordRewarded(s, D, 1000 * i, 'hint');
    }
    expect(rewardedLeft(s, D, 12)).toBe(0);
    expect(rewardedAvailable(c({ shop: s }))).toBe(false);
    expect(rewardedState(c({ shop: s, place: 'chest' }))).toBe('hidden');
    expect(rewardedLeft(s, '2026-11-28', 12)).toBe(12);
    expect(rewardedLeft(s, D, adSettings({ ...REMOTE_DEFAULTS, rewarded_daily_cap: 15 }).rewardedCap)).toBe(3);
  });

  it('не загружен — «Ролик загружается» только первые 5 с загрузки, потом кнопки нет; загрузился — снова есть', () => {
    expect(AD_LOADING_VISIBLE_MS).toBe(5000);
    expect(rewardedState(c())).toBe('ready');
    // Загрузка началась в 10 000: до 14 999 — «загружается», с 15 000 — кнопки нет вовсе (никакого вечного «загружается»).
    expect(rewardedState(c({ loaded: false, loadingSince: 10_000, now: 10_000 }))).toBe('loading');
    expect(rewardedState(c({ loaded: false, loadingSince: 10_000, now: 14_999 }))).toBe('loading');
    expect(rewardedState(c({ loaded: false, loadingSince: 10_000, now: 15_000 }))).toBe('hidden');
    expect(rewardedAvailable(c({ loaded: false, loadingSince: 10_000, now: 60_000 }))).toBe(false);
    // Загрузка упала, ждём повтора в фоне (не грузится) — кнопки нет.
    expect(rewardedState(c({ loaded: false, loadingSince: null }))).toBe('hidden');
    // Ролик загрузился — кнопка есть.
    expect(rewardedState(c({ loaded: true, loadingSince: null, now: 60_000 }))).toBe('ready');
    // Не показался — кнопок нет до retryAt.
    expect(rewardedState(c({ now: 1000, retryAt: 61_000 }))).toBe('hidden');
    expect(rewardedState(c({ now: 61_000, retryAt: 61_000 }))).toBe('ready');
    // Лимиты и «Без рекламы+» — как раньше.
    expect(rewardedState(c({ loaded: false, loadingSince: 0, now: 0 }))).toBe('loading');
    expect(rewardedState(c({ supported: false }))).toBe('hidden');
    expect(rewardedState(c({ settings: { ...S, enabled: false } }))).toBe('hidden');
  });

  it('у мест свой флаг и лимит: сундук 3, «Почти!» 5, свет 1, удвоения 3 в день, заморозка — флаг', () => {
    const lim = (place: RewardedPlace) => {
      let s = defaultShop();
      let n = 0;
      while (rewardedState(c({ shop: s, place })) !== 'hidden' && n < 20) {
        s = recordRewarded(s, D, n, place);
        n++;
      }
      return n;
    };
    expect(lim('chest')).toBe(3);
    expect(lim('almost_tiles')).toBe(5);
    expect(lim('village_light')).toBe(1);
    expect(lim('hint')).toBe(12);
    // Удвоения монет — общая группа (rewarded_double_daily = 3): ×2 за уровень, награда дня и тропа вместе.
    expect(lim('double_coins')).toBe(3);
    let d = recordRewarded(recordRewarded(defaultShop(), D, 1, 'daily_double'), D, 2, 'double_coins');
    expect(placeLeft(d, 'trail_double', D, S)).toBe(1);
    d = recordRewarded(d, D, 3, 'trail_double');
    expect(rewardedState(c({ shop: d, place: 'double_coins' }))).toBe('hidden');
    expect(rewardedState(c({ shop: d, place: 'chest' }))).toBe('ready');
    const off = adSettings({ ...REMOTE_DEFAULTS, rewarded_chest_enabled: false, rewarded_light_enabled: false, rewarded_almost_enabled: false, rewarded_freeze_enabled: false });
    for (const place of ['chest', 'village_light', 'almost_tiles', 'trail_freeze'] as const) expect(rewardedState(c({ settings: off, place }))).toBe('hidden');
    expect(rewardedState(c({ settings: off, place: 'hint' }))).toBe('ready');
    expect(placeLeft(defaultShop(), 'chest', D, adSettings({ ...REMOTE_DEFAULTS, rewarded_chest_daily: 5 }))).toBe(5);
  });

  it('«Без рекламы+»: «Забрать» без ролика — и в вебе, и пока ролик грузится; лимиты те же', () => {
    const noads = { ...defaultShop(), noAds: true };
    expect(rewardedState(c({ shop: noads, supported: false, loaded: false }))).toBe('free');
    expect(rewardedState(c({ shop: { ...defaultShop(), starter: true }, place: 'chest' }))).toBe('free');
    let s = noads;
    for (let i = 0; i < 3; i++) s = recordRewarded(s, D, i, 'chest');
    expect(rewardedState(c({ shop: s, place: 'chest' }))).toBe('hidden');
    expect(freeRewards(noads)).toBe(true);
  });

  it('«Сундук за ролик»: монеты растут, третий — +1 свет, × глава; пауза 30 мин; 3 в день', () => {
    expect(chestAdReward(0, 1)).toEqual({ coins: CHEST_AD_COINS[0], light: 0 });
    expect(chestAdReward(1, 1).coins).toBeGreaterThan(chestAdReward(0, 1).coins);
    expect(chestAdReward(2, 1)).toEqual({ coins: CHEST_AD_COINS[2], light: 1 });
    expect(chestAdReward(2, 2).coins).toBe(CHEST_AD_COINS[2] * 2);
    const T = 1_800_000_000_000;
    let s = defaultShop();
    expect(chestAdStatus(s, D, T, S, 1)).toMatchObject({ opened: 0, max: 3, waitMs: 0, next: { coins: CHEST_AD_COINS[0], light: 0 } });
    s = recordRewarded(s, D, T, 'chest');
    expect(s.ads.chestAt).toBe(T);
    expect(chestAdStatus(s, D, T + 10 * MIN, S, 1)).toMatchObject({ opened: 1, waitMs: 20 * MIN, next: { coins: CHEST_AD_COINS[1] } });
    expect(chestAdStatus(s, D, T + 30 * MIN, S, 1).waitMs).toBe(0);
    s = recordRewarded(recordRewarded(s, D, T + 30 * MIN, 'chest'), D, T + 60 * MIN, 'chest');
    expect(chestAdStatus(s, D, T + 60 * MIN, S, 1)).toMatchObject({ opened: 3, waitMs: 0, next: null });
    // Другой ролик паузу сундука не трогает.
    expect(recordRewarded(defaultShop(), D, T, 'hint').ads.chestAt).toBe(0);
    // Новый день — снова с первого.
    expect(chestAdStatus(s, '2026-11-28', T + 24 * 60 * MIN, S, 1)).toMatchObject({ opened: 0, next: { coins: CHEST_AD_COINS[0] } });
  });

  it('счётчики мест — в сохранении: мусор отбрасывается, слияние — максимум за один день', () => {
    const a = recordRewarded(defaultShop(), D, 5, 'chest');
    const b = recordRewarded(recordRewarded(recordRewarded(defaultShop(), D, 8, 'chest'), D, 9, 'chest'), D, 10, 'village_light');
    const m = mergeShop(a, b);
    expect(m.ads.places).toEqual({ chest: 2, village_light: 1 });
    expect(m.ads.chestAt).toBe(9);
    expect(normalizeShop({ ads: { day: D, places: { chest: 2, bad: -1, x: 'y' }, chestAt: 'z' } }).ads).toMatchObject({ places: { chest: 2 }, chestAt: 0 });
    expect(normalizeShop(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });

  it('«+3 плитки»: бесплатно раз в день → часовня → ролик; второй раз за попытку — только часовня', () => {
    const o = (x: Partial<Parameters<typeof plus3Offer>[0]>) => plus3Offer({ usedInAttempt: 0, chapelUsedInAttempt: false, freeToday: true, chapelLeft: 0, adReady: true, ...x });
    expect(o({})).toBe('free');
    expect(o({ freeToday: false, chapelLeft: 1 })).toBe('chapel');
    expect(o({ freeToday: false })).toBe('ad');
    expect(o({ freeToday: false, adReady: false })).toBeNull();
    expect(o({ usedInAttempt: 1, chapelLeft: 1 })).toBe('chapel');
    expect(o({ usedInAttempt: 1, chapelLeft: 0 })).toBeNull();
    expect(o({ usedInAttempt: 2, chapelLeft: 1 })).toBeNull();
  });
});

describe('покупки: начисление один раз на транзакцию', () => {
  it('потребляемые начисляются один раз, повторная транзакция — ничего', () => {
    const s = defaultShop();
    const a = applyTransaction(s, 'coins_s', 'tx-1');
    expect(a?.grant).toEqual({ coins: 800 });
    expect(applyTransaction(a!.shop, 'coins_s', 'tx-1')).toBeNull();
    expect(applyTransaction(a!.shop, 'coins_s', 'tx-2')?.grant).toEqual({ coins: 800 });
    expect(applyTransaction(s, 'hints_30', 'h')?.grant).toEqual({ hints: 30 });
    expect(applyTransaction(s, 'coins_l', '')).toBeNull();
  });

  it('стартовый набор: «Без рекламы», 20 подсказок, 500 монет и вещь; восстановление — без монет и подсказок', () => {
    const r = applyTransaction(defaultShop(), 'starter', 'st-1')!;
    expect(r.shop).toMatchObject({ starter: true, noAds: true });
    expect(r.grant).toEqual({ hints: 20, coins: 500, item: STARTER_ITEM });
    expect(applyTransaction(r.shop, 'starter', 'st-2')?.grant).toEqual({}); // уже есть
    expect(applyTransaction(defaultShop(), 'starter', 'st-1', 'restore')?.grant).toEqual({ item: STARTER_ITEM });
    expect(applyTransaction(defaultShop(), 'coins_l', 'c-1', 'restore')?.grant).toEqual({});
    expect(itemById(STARTER_ITEM)?.source).toBe('starter');
  });

  it('транзакции объединяются при слиянии с облаком — вторая установка не начислит снова', () => {
    const a = applyTransaction(defaultShop(), 'coins_s', 'tx-a')!.shop;
    const b = applyTransaction(defaultShop(), 'noads', 'tx-b')!.shop;
    const m = mergeShop(a, b);
    expect(m.tx.sort()).toEqual(['tx-a', 'tx-b']);
    expect(m.noAds).toBe(true);
    expect(applyTransaction(m, 'coins_s', 'tx-a')).toBeNull();
    const e = mergeEconomy({ ...defaultEconomy(), shop: a }, { ...defaultEconomy(), shop: b });
    expect(e.shop.tx).toHaveLength(2);
  });

  it('сохранение v11: старое — пустой раздел покупок, мусор отбрасывается', () => {
    const d = migrate({ version: 10, progress: {}, economy: { coinsEarned: 5 } });
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.economy.shop).toEqual(defaultShop());
    expect(d.progress.privacyAsked).toBe(false);
    expect(normalizeShop({ noAds: 'yes', tx: ['a', 'a', 3, ''], starter: true }).tx).toEqual(['a']);
    expect(normalizeShop({ starter: true }).noAds).toBe(true);
    expect(normalizeEconomy({ shop: { noAds: true } }).shop.noAds).toBe(true);
  });

  it('CustomerInfo RevenueCat → права и транзакции', () => {
    const o = ownedFromCustomerInfo({
      entitlements: { active: {}, all: {} } as never,
      allPurchasedProductIdentifiers: [productId('starter'), productId('coins_s')],
      nonSubscriptionTransactions: [
        { transactionIdentifier: 't1', productIdentifier: productId('coins_s'), purchaseDate: '', purchaseToken: null },
        { transactionIdentifier: 't2', productIdentifier: 'other.app.thing', purchaseDate: '', purchaseToken: null },
      ] as never,
    });
    expect(o).toEqual({ noAds: true, starter: true, transactions: [{ key: 'coins_s', txId: 't1' }] });
    // Google Play: ID с вариантом покупки (`…:base`), транзакции — GPA-номер заказа; право no_ads — то же.
    const g = ownedFromCustomerInfo({
      entitlements: { active: { no_ads: {} }, all: {} } as never,
      allPurchasedProductIdentifiers: [`${productId('noads')}:base`],
      nonSubscriptionTransactions: [{ transactionIdentifier: 'GPA.3312-1', productIdentifier: `${productId('coins_l')}:base`, purchaseDate: '', purchaseToken: 'tok' }] as never,
    });
    expect(g).toEqual({ noAds: true, starter: false, transactions: [{ key: 'coins_l', txId: 'GPA.3312-1' }] });
    expect(keyOfProduct('com.severgames.glowtrail.hints_10')).toBe('hints_10');
    expect(keyOfProduct('com.severgames.glowtrail.hints_10:option-1')).toBe('hints_10');
    expect(keyOfProduct('com.severgames.glowtrail.gems')).toBeNull();
  });
});

describe('стартовый набор: когда предлагать', () => {
  const due = (shop: ShopState, today: string, trigger: 'win' | 'almost', levelNum = 20) => starterOfferDue({ shop, today, trigger, levelNum, storeAvailable: true });

  it('после уровня 20 или второго «Почти!» за день', () => {
    expect(due(defaultShop(), '2026-11-27', 'win', 19)).toBe(false);
    expect(due(defaultShop(), '2026-11-27', 'win', 20)).toBe(true);
    let s = recordAlmost(defaultShop(), '2026-11-27');
    expect(due(s, '2026-11-27', 'almost')).toBe(false);
    s = recordAlmost(s, '2026-11-27');
    expect(due(s, '2026-11-27', 'almost')).toBe(true);
    expect(due(recordAlmost(s, '2026-11-27'), '2026-11-27', 'almost')).toBe(false); // третье — уже нет
  });

  it('не чаще раза в 3 дня и не больше 3 раз', () => {
    let s = recordStarterOffer(defaultShop(), '2026-11-27');
    expect(due(s, '2026-11-29', 'win')).toBe(false);
    expect(due(s, '2026-11-30', 'win')).toBe(true);
    s = recordStarterOffer(recordStarterOffer(s, '2026-11-30'), '2026-12-03');
    expect(s.starterOffer.shown).toBe(3);
    expect(due(s, '2026-12-31', 'win')).toBe(false);
  });

  it('скрыт, если куплены «Без рекламы» или набор, и в веб-версии', () => {
    expect(starterVisible({ ...defaultShop(), noAds: true })).toBe(false);
    expect(starterVisible({ ...defaultShop(), starter: true })).toBe(false);
    expect(due({ ...defaultShop(), noAds: true }, '2026-11-27', 'win')).toBe(false);
    expect(starterOfferDue({ shop: defaultShop(), today: '2026-11-27', trigger: 'win', levelNum: 25, storeAvailable: false })).toBe(false);
  });
});

describe('веб-заглушки и связка с сохранением', () => {
  let now = 1_800_000_000_000;
  beforeEach(() => {
    SaveService.setBackend(memoryBackend());
    now = 1_800_000_000_000;
  });

  it('в браузере (не приложение) рекламы и покупок нет', async () => {
    expect(createAds()).toBe(noAds);
    expect(createStore()).toBe(noStore);
    expect(noAds.supported).toBe(false);
    expect(await noAds.showRewarded()).toBe('failed');
    expect(await noStore.purchase('noads')).toMatchObject({ ok: false });
    M.setMonetization({ ads: noAds, store: noStore, now: () => now });
    expect(M.rewardedReady()).toBe(false);
    expect(M.storeSupported()).toBe(false);
    expect(await M.buy('coins_s')).toBe('unsupported');
    expect(await M.restorePurchases()).toBeNull();
    expect(await M.maybeInterstitial({ levelNum: 40, tutorial: false, intro: false })).toBe(false);
  });

  it('ролики: награда только за досмотренный, общий лимит 12, ошибка — кнопки нет 60 с, события воронки', async () => {
    const ads = fakeAds({ ms: 0 });
    M.setMonetization({ ads, store: noStore, now: () => now });
    expect(M.rewardedStateOf('hint')).toBe('ready');
    M.logAdOffer('hint', 'ready');
    for (let i = 0; i < 12; i++) expect(await M.playRewarded('hint')).toBe('rewarded');
    expect(M.rewardedReady()).toBe(false);
    expect(await M.playRewarded('plus3')).toBe('failed');
    expect(ads.shown.rewarded).toBe(12);
    const log = SaveService.load().log;
    expect(log.filter((e) => e.ev === 'ad_reward' && e.place === 'hint')).toHaveLength(12);
    expect(log.some((e) => e.ev === 'ad_offer_show' && e.place === 'hint')).toBe(true);
    // Не грузится: первые 5 с — «загружается», нажатие — ad_unavailable, награды нет; потом кнопки нет.
    SaveService.setBackend(memoryBackend());
    M.setMonetization({ ads: fakeAds({ fail: true, now: () => now }), now: () => now });
    expect(M.rewardedStateOf('daily_double')).toBe('loading');
    expect(await M.playRewarded('daily_double')).toBe('failed');
    expect(SaveService.load().log.some((e) => e.ev === 'ad_unavailable' && e.place === 'daily_double')).toBe(true);
    now += 5000;
    expect(M.rewardedStateOf('daily_double')).toBe('hidden');
    expect(M.rewardedReady('daily_double')).toBe(false);
    M.logAdOffer('daily_double', 'hidden');
    expect(SaveService.load().log.some((e) => e.ev === 'ad_unavailable' && e.error === 'timeout')).toBe(true);
    // Не загружен — кнопка неактивна, награда не теряется: счётчики не тронуты.
    const slow = fakeAds({ ms: 0, now: () => now });
    slow.setLoaded(false);
    M.setMonetization({ ads: slow, now: () => now });
    expect(M.rewardedStateOf('chest')).toBe('loading');
    expect(await M.playRewarded('chest')).toBe('failed');
    expect(SaveService.load().economy.shop.ads.places.chest ?? 0).toBe(0);
    slow.setLoaded(true);
    expect(M.rewardedStateOf('chest')).toBe('ready');
    expect(await M.playRewarded('chest')).toBe('rewarded');
    expect(SaveService.load().economy.shop.ads.places.chest).toBe(1);
  });

  it('«Без рекламы+»: награда без ролика (reward_claim), лимиты те же', async () => {
    const ads = fakeAds({ ms: 0 });
    M.setMonetization({ ads, store: noStore, now: () => now });
    SaveService.update((d) => void (d.economy.shop.noAds = true));
    expect(M.rewardedStateOf('chest')).toBe('free');
    for (let i = 0; i < 3; i++) expect(await M.playRewarded('chest')).toBe('rewarded');
    expect(M.rewardedStateOf('chest')).toBe('hidden');
    expect(await M.playRewarded('chest')).toBe('failed');
    expect(ads.shown.rewarded).toBe(0);
    const log = SaveService.load().log;
    expect(log.filter((e) => e.ev === 'reward_claim' && e.place === 'chest')).toHaveLength(3);
    expect(log.some((e) => e.ev === 'ad_reward')).toBe(false);
  });

  it('доход показа (paid event) → ad_impression с value и currency; флаг ad_impression_manual выключает', async () => {
    const ads = fakeAds({ ms: 0 });
    M.setMonetization({ ads, store: noStore, now: () => now });
    await M.playRewarded('hint');
    const imp = SaveService.load().log.find((e) => e.ev === 'ad_impression')!;
    expect(imp).toMatchObject({ ad_platform: 'AdMob', ad_format: 'rewarded', revenue: 0.01, revenue_currency: 'USD' });
    const fb = firebaseEvent(imp);
    expect(fb.name).toBe('ad_impression');
    expect(fb.params).toMatchObject({ value: 0.01, currency: 'USD', ad_platform: 'AdMob', ad_format: 'rewarded' });
    expect(fb.params).not.toHaveProperty('revenue');
    applyRemote({ ad_impression_manual: false });
    onTestFinished(() => applyRemote({}));
    SaveService.setBackend(memoryBackend());
    await M.playRewarded('hint');
    expect(SaveService.load().log.some((e) => e.ev === 'ad_impression')).toBe(false);
  });

  it('межуровневая через связку: по умолчанию выключена флагом', async () => {
    const ads = fakeAds({ ms: 0 });
    M.setMonetization({ ads, store: noStore, now: () => now, sessionStart: now - 10 * MIN });
    for (const n of [20, 21, 22, 23]) M.onLevelWin(n, false);
    expect(await M.maybeInterstitial({ levelNum: 23, tutorial: false, intro: false })).toBe(false);
    expect(ads.shown.interstitial).toBe(0);
  });

  it('межуровневая через связку (interstitial_enabled = true): после ролика — пауза 2 минуты, «Без рекламы» — никогда', async () => {
    applyRemote({ interstitial_enabled: true });
    onTestFinished(() => applyRemote({}));
    const ads = fakeAds({ ms: 0 });
    M.setMonetization({ ads, store: noStore, now: () => now, sessionStart: now - 10 * MIN });
    for (const n of [20, 21, 22]) M.onLevelWin(n, false);
    expect(await M.maybeInterstitial({ levelNum: 22, tutorial: false, intro: false })).toBe(true);
    expect(SaveService.load().economy.shop.ads.winsSince).toBe(0);
    for (const n of [23, 24, 25]) M.onLevelWin(n, false);
    now += 4 * MIN;
    await M.playRewarded('hint');
    expect(await M.maybeInterstitial({ levelNum: 25, tutorial: false, intro: false })).toBe(false);
    SaveService.update((d) => void (d.economy.shop.noAds = true));
    now += 10 * MIN;
    expect(await M.maybeInterstitial({ levelNum: 26, tutorial: false, intro: false })).toBe(false);
    expect(ads.shown.interstitial).toBe(1);
  });

  it('тестовый магазин: покупка начисляется один раз, восстановление и вход в аккаунт', async () => {
    const mem = { v: null as string | null };
    const store = testStore({ confirm: async () => true, storage: { get: () => mem.v, set: (v) => void (mem.v = v) }, locale: 'en-US' });
    M.setMonetization({ ads: noAds, store, now: () => now });
    await M.startStore(null);
    const products = await M.loadProducts();
    expect(products.map((p) => p.key).sort()).toEqual([...PRODUCT_KEYS].sort());
    expect(products.find((p) => p.key === 'noads')?.price).toContain('3.99');
    const before = coins(SaveService.load().economy);
    expect(await M.buy('coins_s')).toBe('ok');
    expect(coins(SaveService.load().economy)).toBe(before + 800);
    expect(await M.buy('starter')).toBe('ok');
    const e = SaveService.load().economy;
    expect(e.shop).toMatchObject({ starter: true, noAds: true });
    expect(e.wardrobe.owned).toContain(STARTER_ITEM);
    expect(coins(e)).toBe(before + 1300);
    expect(await M.buy('starter')).toBe('failed'); // непотребляемое второй раз не купить
    // Восстановление на «новой установке»: монеты и подсказки не повторяются, «Без рекламы» и вещь — да.
    SaveService.setBackend(memoryBackend());
    expect(M.noAdsOwned()).toBe(false);
    const r = await M.restorePurchases();
    expect(r?.noAds).toBe(true);
    expect(SaveService.load().economy.wardrobe.owned).toContain(STARTER_ITEM);
    expect(coins(SaveService.load().economy)).toBe(0);
    expect(SaveService.load().log.filter((x) => x.ev === 'restore')).toHaveLength(1);
    // Вход в аккаунт: покупки гостя переходят к аккаунту.
    SaveService.setBackend(memoryBackend());
    await M.onAccount('user-1');
    expect(M.noAdsOwned()).toBe(true);
    // Отмена покупки — не ошибка и ничего не начисляет.
    const cancel = testStore({ confirm: async () => false, storage: { get: () => null, set: () => undefined } });
    M.setMonetization({ store: cancel });
    expect(await M.buy('hints_10')).toBe('cancelled');
    const evs = SaveService.load().log.map((x) => x.ev);
    expect(evs).toContain('purchase_start');
    expect(evs).toContain('purchase_fail');
  });

  it('стартовый набор через связку: второе «Почти!» за день, при «Без рекламы» — нет', async () => {
    M.setMonetization({ ads: noAds, store: testStore({ storage: { get: () => null, set: () => undefined } }), now: () => now });
    await M.loadProducts();
    expect(M.starterOfferAfterAlmost()).toBe(false);
    expect(M.starterOfferAfterAlmost()).toBe(true);
    expect(M.starterOfferAfterWin(25)).toBe(false); // сегодня уже предлагали
    SaveService.setBackend(memoryBackend());
    SaveService.update((d) => void (d.economy.shop.noAds = true));
    expect(M.starterOfferAfterWin(25)).toBe(false);
    expect(M.starterAvailable()).toBe(false);
  });
});

describe('стор без товаров (в App Store Connect товаров ещё нет)', () => {
  const now = 1_800_000_000_000;
  beforeEach(() => SaveService.setBackend(memoryBackend()));
  const emptyStore = () => {
    const base = testStore({ confirm: async () => true, storage: { get: () => null, set: () => undefined } });
    let calls = 0;
    const store = { ...base, products: async () => (calls++, []), purchase: async () => ({ ok: false as const, cancelled: false, error: 'should_not_call' }) };
    return { store, calls: () => calls };
  };

  it('нет товаров: покупок в интерфейсе нет (ни витрины, ни набора, ни «Докупить», ни восстановления), стор не трогаем', async () => {
    const { store, calls } = emptyStore();
    M.setMonetization({ ads: noAds, store, now: () => now });
    expect(M.storeStatus()).toBe('loading');
    // Пока список грузится — тоже ничего (без мигания «…»).
    expect(M.purchasesShown()).toBe(false);
    expect(M.restoreShown()).toBe(false);
    await M.startStore(null);
    await M.loadProducts();
    await M.loadProducts();
    expect(calls()).toBeGreaterThanOrEqual(2);
    expect(M.storeStatus()).toBe('empty');
    expect(M.storeSupported()).toBe(true);
    expect(M.purchasesShown()).toBe(false);
    expect(M.restoreShown()).toBe(false);
    expect(M.buyCoinsOffered()).toBe(false);
    expect(M.starterAvailable()).toBe(false);
    expect(M.starterOfferAfterWin(25)).toBe(false);
    expect(M.starterOfferAfterAlmost()).toBe(false);
    expect(M.starterOfferAfterAlmost()).toBe(false);
    expect(await M.buy('coins_s')).toBe('unavailable');
    const log = SaveService.load().log;
    expect(log.filter((e) => e.ev === 'store_unavailable')).toHaveLength(1);
    expect(log.some((e) => e.ev === 'purchase_fail' || e.ev === 'purchase_start' || e.ev === 'starter_offer')).toBe(false);
    // «Восстановить покупки» работает: покупок нет.
    expect(await M.restorePurchases()).toEqual({ restored: 0, noAds: false });
    // Товары появились (следующий запрос) — витрина готова, «Докупить» и набор снова есть.
    M.setMonetization({ store: testStore({ storage: { get: () => null, set: () => undefined } }) });
    await M.loadProducts();
    expect(M.storeStatus()).toBe('ready');
    expect(M.purchasesShown()).toBe(true);
    expect(M.restoreShown()).toBe(true);
    expect(M.buyCoinsOffered()).toBe(true);
    expect(M.starterAvailable()).toBe(true);
  });

  it('веб: «Докупить» остаётся (окно скажет «в приложении»), статус none', () => {
    M.setMonetization({ ads: noAds, store: noStore, now: () => now });
    expect(M.storeStatus()).toBe('none');
    expect(M.buyCoinsOffered()).toBe(true);
    // Витрина «доступно в приложении» остаётся, восстанавливать в вебе нечего.
    expect(M.purchasesShown()).toBe(true);
    expect(M.restoreShown()).toBe(false);
  });
});

describe('согласие и настройки', () => {
  it('решение о статистике из формы UMP (TCF: цели 1 и 8)', () => {
    expect(analyticsFromTcf('11111111111', 1)).toBe('yes');
    expect(analyticsFromTcf('10000001000', 1)).toBe('yes');
    expect(analyticsFromTcf('10000000000', 1)).toBe('no');
    expect(analyticsFromTcf('00000001000', 1)).toBe('no');
    expect(analyticsFromTcf('', 1)).toBeNull();
    expect(analyticsFromTcf('1111111111', 0)).toBeNull();
  });

  it('тестовые ID Google в тестовом режиме, боевые — из окружения; ключ RevenueCat — из окружения', () => {
    expect(adUnits('ios', {}, true)).toEqual({ rewarded: GOOGLE_TEST_IDS.ios.rewarded, interstitial: GOOGLE_TEST_IDS.ios.interstitial });
    expect(adUnits('android', { VITE_ADMOB_ANDROID_REWARDED: 'ca-app-pub-1/2', VITE_ADMOB_ANDROID_INTERSTITIAL: 'ca-app-pub-1/3' }, false)).toEqual({ rewarded: 'ca-app-pub-1/2', interstitial: 'ca-app-pub-1/3' });
    expect(revenueCatKey('ios', {})).toBe('');
    expect(revenueCatKey('ios', { VITE_REVENUECAT_IOS_KEY: ' appl_x ' })).toBe('appl_x');
    // Ключ Test Store — только при VITE_RC_TEST_STORE=1 и в тестовом режиме; в сборке для App Store — никогда.
    const both = { VITE_REVENUECAT_IOS_KEY: 'appl_x', VITE_REVENUECAT_IOS_TEST_KEY: 'test_y' };
    expect(revenueCatKey('ios', both, true)).toBe('appl_x');
    expect(revenueCatKey('ios', { ...both, VITE_RC_TEST_STORE: '1' }, true)).toBe('test_y');
    expect(revenueCatKey('ios', { ...both, VITE_RC_TEST_STORE: '1' }, false)).toBe('appl_x');
    expect(revenueCatKey('ios', { VITE_REVENUECAT_IOS_KEY: 'test_y' }, false)).toBe('');
    expect(revenueCatKey('android', { VITE_REVENUECAT_ANDROID_KEY: 'goog_z', VITE_RC_TEST_STORE: '1' }, true)).toBe('goog_z');
    // Android: свой ключ goog_…, ключ Test Store — по тем же правилам; ключи другой платформы не берутся.
    const android = { VITE_REVENUECAT_ANDROID_KEY: 'goog_z', VITE_REVENUECAT_ANDROID_TEST_KEY: 'test_a', ...both };
    expect(revenueCatKey('android', android, true)).toBe('goog_z');
    expect(revenueCatKey('android', { ...android, VITE_RC_TEST_STORE: '1' }, true)).toBe('test_a');
    expect(revenueCatKey('android', { ...android, VITE_RC_TEST_STORE: '1' }, false)).toBe('goog_z');
    expect(revenueCatKey('ios', { ...android, VITE_RC_TEST_STORE: '1' }, true)).toBe('test_y');
    expect(revenueCatKey('android', { VITE_REVENUECAT_IOS_KEY: 'appl_x' }, false)).toBe('');
    expect(revenueCatKey('android', { VITE_REVENUECAT_ANDROID_KEY: 'test_a' }, false)).toBe('');
    expect(productId('noads')).toBe('com.severgames.glowtrail.noads');
  });

  it('боевой ключ RevenueCat iOS в .env.app — appl_…, test_… туда не попадает; право «без рекламы» — no_ads', () => {
    const env = readFileSync('.env.app', 'utf8');
    expect(env).toMatch(/^VITE_REVENUECAT_IOS_KEY=appl_[A-Za-z0-9]+$/m);
    expect(env).not.toMatch(/^VITE_REVENUECAT_IOS_KEY=test_/m);
    expect(env).not.toMatch(/^VITE_RC_TEST_STORE=1/m);
    expect(env).toMatch(/^VITE_REVENUECAT_ANDROID_KEY=goog_[A-Za-z0-9]+$/m);
    expect(env).not.toMatch(/^VITE_REVENUECAT_ANDROID_TEST_KEY=/m);
    expect(ENTITLEMENT_NO_ADS).toBe('no_ads');
    // ID товаров: код, StoreKit-файл (тест ниже) и App Store Connect / RevenueCat (docs/release-checklist.md).
    expect(PRODUCT_KEYS.map(productId).sort()).toEqual(
      ['noads', 'starter', 'hints_10', 'hints_30', 'coins_s', 'coins_l'].map((k) => `com.severgames.glowtrail.${k}`).sort(),
    );
    const checklist = readFileSync('docs/release-checklist.md', 'utf8');
    expect(checklist).toContain('entitlement `no_ads`');
    for (const k of PRODUCT_KEYS) expect(checklist).toContain(productId(k));
  });
});

describe('ios:check: ключ RevenueCat', () => {
  const appl = 'appl_knTcAljhsqpbpqEqBbYdFumyWHW';
  it('appl_ — зелёный, пусто или test_ — красный', () => {
    expect(revenueCatProblems({ VITE_REVENUECAT_IOS_KEY: appl })).toEqual([]);
    expect(revenueCatProblems({})).toHaveLength(1);
    expect(revenueCatProblems({ VITE_REVENUECAT_IOS_KEY: 'test_abcdefghijklmnopqrstu' })).toHaveLength(1);
  });
  it('TestFlight: Test Store по флагу допустим; App Store: test_… ни в окружении, ни в бандле', () => {
    const tf = { VITE_REVENUECAT_IOS_KEY: appl, VITE_REVENUECAT_IOS_TEST_KEY: 'test_abcdefghijklmnopqrstu', VITE_RC_TEST_STORE: '1' };
    expect(revenueCatProblems(tf, `const k="${appl}",t="test_abcdefghijklmnopqrstu"`)).toEqual([]);
    expect(revenueCatProblems({ ...tf, VITE_ADMOB_TEST: '0' })).toHaveLength(2);
    const store = { VITE_REVENUECAT_IOS_KEY: appl, VITE_ADMOB_TEST: '0' };
    expect(revenueCatProblems(store, `const k="${appl}"`)).toEqual([]);
    expect(revenueCatProblems(store, `const k="${appl}",t="test_abcdefghijklmnopqrstu"`)).toHaveLength(1);
    // Бандл собран до ключа — cap sync не делали.
    expect(revenueCatProblems(store, 'const k=""')).toHaveLength(1);
  });
});

describe('файлы iOS', () => {
  const plist = readFileSync('ios/App/App/Info.plist', 'utf8');

  it('Info.plist: ID приложения AdMob, SKAdNetwork, текст ATT; комментария «ATT не нужен» больше нет', () => {
    const admobApp = /<key>GADApplicationIdentifier<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1] ?? '';
    expect(admobApp).toMatch(/^ca-app-pub-\d{16}~\d{10}$/);
    expect(admobApp).not.toBe(GOOGLE_TEST_IDS.ios.app);
    expect(plist).toContain('<key>NSUserTrackingUsageDescription</key>');
    expect((plist.match(/\.skadnetwork<\/string>/g) ?? []).length).toBeGreaterThanOrEqual(50);
    expect(plist).toContain('cstr6suwn9.skadnetwork');
    expect(plist).not.toMatch(/запрос ATT не нужен/);
  });

  it('текст ATT на всех языках совпадает с i18n (npm run ios:strings)', () => {
    for (const lang of IOS_LANGS) expect(readFileSync(`ios/App/App/${lang}.lproj/InfoPlist.strings`, 'utf8')).toBe(infoPlistStrings(lang));
    const pbx = readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8');
    for (const lang of IOS_LANGS) expect(pbx).toContain(`path = ${lang}.lproj/InfoPlist.strings;`);
    for (const lang of IOS_LANGS) expect(pbx, `knownRegions: ${lang}`).toMatch(new RegExp(`knownRegions = \\([^)]*"?${lang}"?,`));
    expect(patchPbxproj(pbx)).toBe(pbx);
  });

  it('Android: название «Glowtrail» на всех языках и список языков приложения (npm run ios:strings)', () => {
    expect(IOS_LANGS).toHaveLength(33);
    for (const lang of IOS_LANGS) {
      const f = `android/app/src/main/res/${androidValuesDir(lang)}/strings.xml`;
      expect(readFileSync(f, 'utf8'), f).toContain('<string name="app_name">Glowtrail</string>');
      if (lang !== 'en') expect(readFileSync(f, 'utf8')).toBe(androidStrings());
    }
    expect(androidValuesDir('pt-BR')).toBe('values-pt-rBR');
    expect(readFileSync('android/app/src/main/res/xml/locales_config.xml', 'utf8')).toBe(androidLocalesConfig());
    expect(readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8')).toContain('android:localeConfig="@xml/locales_config"');
  });

  it('PrivacyInfo: рекламные данные, история покупок; отслеживание без доменов не объявлено (ITMS-91064)', () => {
    const pi = readFileSync('ios/App/App/PrivacyInfo.xcprivacy', 'utf8');
    expect(pi).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
    for (const k of ['AdvertisingData', 'PurchaseHistory', 'DeviceID']) expect(pi).toContain(`NSPrivacyCollectedDataType${k}</string>`);
    expect((pi.match(/NSPrivacyCollectedDataTypeDeviceID<\/string>/g) ?? []).length).toBe(1);
    expect(pi).toContain('NSPrivacyCollectedDataTypePurposeThirdPartyAdvertising');
  });

  it('StoreKit-файл со всеми товарами и схема с ним', () => {
    const sk = JSON.parse(readFileSync('ios/App/Glowtrail.storekit', 'utf8')) as { products: { productID: string; type: string }[] };
    expect(sk.products.map((p) => p.productID).sort()).toEqual(PRODUCT_KEYS.map(productId).sort());
    for (const p of sk.products) expect(p.type).toBe(p.productID.endsWith('noads') || p.productID.endsWith('starter') ? 'NonConsumable' : 'Consumable');
    expect(readFileSync('ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme', 'utf8')).toContain('identifier = "../Glowtrail.storekit"');
  });
});
