// Реклама и покупки в игре (Р4): связывает правила (rules.ts), SDK за интерфейсами (ads.ts, store.ts) и сохранение.
// Ролики — только по выбору игрока (подсказка, «+3 плитки», ×2 монеты, удвоить награду дня, сундук, «Почти!» +2 плитки,
// +1 свет в деревне, заморозка тропы), общий дневной лимит и лимиты мест из Remote Config; «Без рекламы+» — те же
// награды без просмотра. Межуровневая — выключена флагом (interstitial_enabled). Покупки — «Без рекламы+», стартовый
// набор, подсказки, монеты; потребляемые начисляются один раз на транзакцию. Всё пишется в лог → Firebase
// (ad_offer_show, ad_reward, ad_unavailable, reward_claim, ad_impression с доходом, store_view, purchase_*, restore);
// выручку покупок RevenueCat передаёт сам — здесь её нет.

import { remoteValues } from '../analytics/remoteConfig';
import { grant } from '../core/economy';
import { applyEntitlements, applyTransaction, PRODUCT_GRANTS, type ProductKey, type ShopState } from '../core/shop';
import { localDay } from '../profile';
import { SaveService, type LogEvent, type SaveData } from '../save/SaveService';
import { AD_RETRY_MS } from './config';
import { createAds, type AdPaidEvent, type AdsProvider, type ConsentResult } from './ads';
import {
  adSettings,
  interstitialDecision,
  recordAlmost,
  recordInterstitial,
  recordRewarded,
  recordStarterOffer,
  recordWinForAds,
  placeLeft,
  rewardedLeft,
  rewardedState,
  starterOfferDue,
  starterVisible,
  type RewardedPlace,
  type RewardedState,
} from './rules';
import { createStore, type StoreOwned, type StoreProduct, type StoreProvider } from './store';

let ads: AdsProvider = createAds();
let store: StoreProvider = createStore();
let sessionStart = Date.now();
let retryAt = 0;
let clock = () => Date.now();

/** Подменить SDK и часы (тесты, проверка вёрстки). */
export function setMonetization(o: { ads?: AdsProvider; store?: StoreProvider; now?: () => number; sessionStart?: number }) {
  if (o.ads) {
    ads = o.ads;
    listenPaid();
  }
  if (o.store) store = o.store;
  if (o.now) clock = o.now;
  if (o.sessionStart !== undefined) sessionStart = o.sessionStart;
  retryAt = 0;
  if (o.store) {
    productCache = [];
    productsLoaded = false;
    productsLoading = null;
    unavailableLogged = false;
    storeStarted = false;
  }
}

export const adsProvider = () => ads;
export const storeProvider = () => store;
const today = () => localDay(new Date(clock()));
const shop = (): ShopState => SaveService.load().economy.shop;
const settings = () => adSettings(remoteValues());

function log(d: SaveData, e: Omit<LogEvent, 't'>) {
  d.log.push({ t: new Date(clock()).toISOString(), ...e });
}
function logOnly(e: Omit<LogEvent, 't'>) {
  SaveService.update((d) => log(d, e));
}

/** Реклама есть на этой платформе и включена (Remote Config ads_enabled). */
export const adsSupported = () => ads.supported && settings().enabled;
/** Покупки есть на этой платформе (в веб-версии — нет). */
export const storeSupported = () => store.supported;

// ---------------------------------------------------------------------------
// Ролики по выбору игрока

const ctx = (place?: RewardedPlace) => ({ shop: shop(), today: today(), now: clock(), settings: settings(), supported: ads.supported, retryAt, loaded: ads.rewardedLoaded(), loadingSince: ads.rewardedLoadingSince(), place });

/** Что показать на месте ролика: ничего / «Ролик загружается» (первые 5 с) / «Смотреть» / «Забрать» («Без рекламы+»). */
export function rewardedStateOf(place?: RewardedPlace): RewardedState {
  const st = rewardedState(ctx(place));
  if (st === 'loading') ads.warmRewarded();
  return st;
}

/** Можно ли сейчас предложить «… за ролик» (кнопка видна: готова, загружается первые 5 с или «Забрать»). */
export function rewardedReady(place?: RewardedPlace): boolean {
  return rewardedStateOf(place) !== 'hidden';
}

export const rewardedLeftToday = () => rewardedLeft(shop(), today(), settings().rewardedCap);
/** Сколько ещё наград в этом месте сегодня (с общим лимитом). */
export const placeLeftToday = (place: RewardedPlace) => placeLeft(shop(), place, today(), settings());
export const adSettingsNow = () => settings();
export const monetizationNow = () => clock();
export const monetizationToday = () => today();

/**
 * Кнопка ролика показана (раз на окно и при переходе «загружается» → «готов») — для воронки в аналитике:
 * готов — ad_offer_show, не загружен — ad_unavailable (error: loading), не загрузился за 5 с и кнопка пропала —
 * ad_unavailable (error: timeout). «Забрать» без ролика — без событий рекламы.
 */
export function logAdOffer(place: RewardedPlace, state: RewardedState, level?: string) {
  const extra = level ? { level } : {};
  if (state === 'ready') logOnly({ ev: 'ad_offer_show', place, ...extra });
  else if (state === 'loading') logOnly({ ev: 'ad_unavailable', place, error: 'loading', ...extra });
  else if (state === 'hidden') logOnly({ ev: 'ad_unavailable', place, error: 'timeout', ...extra });
}

export type RewardedResult = 'rewarded' | 'dismissed' | 'failed';

/**
 * Показать ролик и, если досмотрен, засчитать (счётчики дня и места, время). Награду выдаёт вызывающий — только при
 * 'rewarded'. «Без рекламы+» — сразу 'rewarded' без ролика (те же лимиты, событие reward_claim). Ролик не загрузился или
 * не показался — 'failed', кнопки роликов прячутся на ~60 с (награда не теряется: место можно открыть позже).
 */
export async function playRewarded(place: RewardedPlace, level?: string): Promise<RewardedResult> {
  const st = rewardedStateOf(place);
  const extra = level ? { level } : {};
  const credit = (ev: 'ad_reward' | 'reward_claim') =>
    SaveService.update((d) => {
      d.economy = { ...d.economy, shop: recordRewarded(d.economy.shop, today(), clock(), place) };
      log(d, { ev, place, ...extra });
    });
  if (st === 'free') {
    credit('reward_claim');
    return 'rewarded';
  }
  if (st !== 'ready') {
    if (st === 'loading') logOnly({ ev: 'ad_unavailable', place, error: 'loading', ...extra });
    return 'failed';
  }
  const r = await ads.showRewarded();
  if (r === 'rewarded') credit('ad_reward');
  else if (r === 'failed') {
    retryAt = clock() + AD_RETRY_MS;
    logOnly({ ev: 'ad_unavailable', place, error: 'show_failed', ...extra });
  }
  return r;
}

// ---------------------------------------------------------------------------
// Доход от показов → ad_impression (Firebase)

/** Событие лога из paid event AdMob: уходит в Firebase как ad_impression (value + currency — доход показа). */
export function adImpressionEvent(e: AdPaidEvent): Omit<LogEvent, 't'> {
  return { ev: 'ad_impression', ad_platform: 'AdMob', ad_format: e.format, ad_unit_name: e.adUnitId, ad_source: e.adSource || 'AdMob', revenue: e.value, revenue_currency: e.currency, precision: e.precision };
}

function listenPaid() {
  ads.onPaid((e) => {
    if (!remoteValues().ad_impression_manual) return;
    logOnly(adImpressionEvent(e));
  });
}
listenPaid();

// ---------------------------------------------------------------------------
// Межуровневая реклама

/** Победа: счётчик уровней до следующей межуровневой (уровни до ads_interstitial_from_level не считаются). */
export function onLevelWin(levelNum: number, tutorial: boolean) {
  SaveService.update((d) => {
    d.economy = { ...d.economy, shop: recordWinForAds(d.economy.shop, levelNum, settings(), tutorial) };
  });
}

/**
 * «Дальше» / «На карту» в окне победы: показать межуровневую рекламу, если пора (rules.interstitialDecision).
 * Выполняется, когда реклама закрыта (или сразу, если показывать не нужно).
 */
export async function maybeInterstitial(
  c: { levelNum: number; tutorial: boolean; intro: boolean; level?: string },
  around: (fn: () => Promise<boolean>) => Promise<boolean> = (fn) => fn(),
): Promise<boolean> {
  const why = interstitialDecision({ shop: shop(), settings: settings(), supported: ads.supported, levelNum: c.levelNum, result: 'win', tutorial: c.tutorial, intro: c.intro, now: clock(), sessionStart });
  if (why !== 'ok') return false;
  const shown = await around(() => ads.showInterstitial());
  if (shown) {
    SaveService.update((d) => {
      d.economy = { ...d.economy, shop: recordInterstitial(d.economy.shop, clock()) };
      log(d, { ev: 'ad_interstitial', ...(c.level ? { level: c.level } : {}) });
    });
  }
  return shown;
}

/** Новая сессия (возврат после долгого перерыва): снова «тихие» первые минуты. */
export function newSession() {
  sessionStart = clock();
}

// ---------------------------------------------------------------------------
// Покупки

export const noAdsOwned = () => shop().noAds || shop().starter;
export const starterOwned = () => shop().starter;
/** Стартовый набор есть в витрине: не куплен, «Без рекламы» ещё нет и товар есть в сторе (в вебе — для витрины). */
export const starterAvailable = () => starterVisible(shop()) && (!store.supported || productForSale('starter'));

let productCache: StoreProduct[] = [];
let productsLoaded = false;
let productsLoading: Promise<StoreProduct[]> | null = null;
let unavailableLogged = false;

/**
 * Товары с ценами из стора (кэш до перезапуска). Пусто — стор не ответил или товаров в нём ещё нет (пока в App Store
 * Connect не созданы товары, RevenueCat отдаёт пустой список): покупок в интерфейсе нет вовсе (purchasesShown),
 * в аналитику — одно событие store_unavailable за сессию, без ошибок.
 */
export function loadProducts(): Promise<StoreProduct[]> {
  if (!store.supported) return Promise.resolve([]);
  productsLoading ??= store
    .products()
    .catch(() => [] as StoreProduct[])
    .then((list) => {
      productsLoading = null;
      productsLoaded = true;
      if (list.length) productCache = list;
      else if (!productCache.length && !unavailableLogged) {
        unavailableLogged = true;
        logOnly({ ev: 'store_unavailable', source: store.kind });
      }
      return productCache;
    });
  return productsLoading;
}
export const cachedProducts = () => productCache;

/**
 * Состояние покупок: none — платформа без покупок (веб), loading — список товаров ещё не пришёл, empty — товаров нет
 * (ещё не созданы в сторе или нет ключа RevenueCat), ready — есть хотя бы один товар.
 */
export type StoreStatus = 'none' | 'loading' | 'empty' | 'ready';
export function storeStatus(): StoreStatus {
  if (!store.supported) return 'none';
  if (productCache.length) return 'ready';
  return productsLoaded ? 'empty' : 'loading';
}
/**
 * Покупки видны в интерфейсе. В приложении — только когда из стора пришёл хотя бы один товар (ready): пока список
 * грузится или пуст (товаров ещё нет в App Store Connect), нет ни вкладки «Покупки», ни цен, ни «Без рекламы+»,
 * стартового набора, «Докупить» и «Восстановить покупки» — заглушка «скоро появятся» грозит отказом Apple
 * (Guideline 2.1). Правило общее для iOS и Android. В вебе (none) витрина остаётся — «доступно в приложении».
 * Товары пришли позже — витрина появится при следующем открытии магазина (экран не перерисовывается сам).
 */
export const purchasesShown = () => {
  const s = storeStatus();
  return s === 'none' || s === 'ready';
};
/** «Восстановить покупки» (магазин, профиль): только в приложении и только когда в сторе есть товары. */
export const restoreShown = () => storeStatus() === 'ready';
/** Товар можно купить: стор ответил и в нём есть этот товар. */
export const productForSale = (key: ProductKey, list: StoreProduct[] = productCache) => list.some((p) => p.key === key);
/**
 * «Докупить» монеты в окне «Не хватает»: в приложении — только если в сторе есть наборы монет; в веб-версии —
 * да (окно скажет «доступно в приложении»).
 */
export const buyCoinsOffered = () => !store.supported || productForSale('coins_s') || productForSale('coins_l');

export function logStoreView(source: string) {
  logOnly({ ev: 'store_view', source });
}

/** Начислить транзакцию (покупка или восстановление); повторная — ничего. Возвращает, начислено ли что-то новое. */
export function creditTransaction(key: ProductKey, txId: string, mode: 'purchase' | 'restore'): boolean {
  let credited = false;
  SaveService.update((d) => {
    const r = applyTransaction(d.economy.shop, key, txId, mode);
    if (!r) return;
    credited = true;
    let e = { ...d.economy, shop: r.shop };
    const g = r.grant;
    if (g.coins) {
      e = grant(e, { coins: g.coins });
      log(d, { ev: 'currency_earn', currency: 'coins', amount: g.coins, source: 'purchase', product: key });
    }
    if (g.hints) {
      e = grant(e, { hints: g.hints });
      log(d, { ev: 'currency_earn', amount: g.hints, source: 'purchase', item: 'hint', product: key });
    }
    if (g.item && !e.wardrobe.owned.includes(g.item)) e = grant(e, { item: g.item });
    d.economy = e;
  });
  return credited;
}

/** Права из стора без видимой транзакции (новое устройство, вход в аккаунт): «Без рекламы», вещь набора. */
function applyOwned(o: StoreOwned, mode: 'restore'): number {
  let n = 0;
  for (const t of o.transactions) if (creditTransaction(t.key, t.txId, mode)) n++;
  SaveService.update((d) => {
    let e = { ...d.economy, shop: applyEntitlements(d.economy.shop, o) };
    const item = PRODUCT_GRANTS.starter.item;
    if (e.shop.starter && item && !e.wardrobe.owned.includes(item)) e = grant(e, { item });
    d.economy = e;
  });
  return n;
}

export type BuyResult = 'ok' | 'cancelled' | 'failed' | 'unsupported' | 'unavailable';

/** Купить товар: запрос к стору, начисление один раз на транзакцию, лог purchase_start/done/fail. */
export async function buy(key: ProductKey): Promise<BuyResult> {
  if (!store.supported) return 'unsupported';
  // Товара в сторе нет (ещё не созданы в App Store Connect) — не ходим в стор и не пишем purchase_fail.
  if (!productForSale(key) && !productForSale(key, await loadProducts())) return 'unavailable';
  logOnly({ ev: 'purchase_start', product: key });
  const r = await store.purchase(key);
  if (!r.ok) {
    logOnly({ ev: 'purchase_fail', product: key, error: r.error });
    return r.cancelled ? 'cancelled' : 'failed';
  }
  creditTransaction(r.key, r.txId, 'purchase');
  logOnly({ ev: 'purchase_done', product: key });
  return 'ok';
}

/** «Восстановить покупки» (магазин, профиль). null — стор не ответил. */
export async function restorePurchases(): Promise<{ restored: number; noAds: boolean } | null> {
  if (!store.supported) return null;
  const o = await store.restore();
  if (!o) {
    logOnly({ ev: 'restore', value: 'fail' });
    return null;
  }
  const n = applyOwned(o, 'restore');
  logOnly({ ev: 'restore', value: o.noAds ? 'noads' : 'none', amount: n });
  return { restored: n, noAds: noAdsOwned() };
}

// ---------------------------------------------------------------------------
// Стартовый набор: когда предложить

/** Победа: пора ли предложить стартовый набор (после уровня 20). Если да — показ засчитан. */
export function starterOfferAfterWin(levelNum: number): boolean {
  return takeStarterOffer('win', levelNum);
}

/** «Почти!»: счётчик за день; на втором за день — пора ли предложить стартовый набор. */
export function starterOfferAfterAlmost(canShow = true): boolean {
  SaveService.update((d) => {
    d.economy = { ...d.economy, shop: recordAlmost(d.economy.shop, today()) };
  });
  return canShow && takeStarterOffer('almost', 0);
}

function takeStarterOffer(trigger: 'win' | 'almost', levelNum: number): boolean {
  if (!starterOfferDue({ shop: shop(), today: today(), trigger, levelNum, storeAvailable: productForSale('starter') })) return false;
  SaveService.update((d) => {
    d.economy = { ...d.economy, shop: recordStarterOffer(d.economy.shop, today()) };
    log(d, { ev: 'starter_offer', source: trigger });
  });
  return true;
}

// ---------------------------------------------------------------------------
// Согласие (UMP, ATT) и запуск

/** Форма Google UMP (если нужна) — результат для решения об аналитике. */
export const gatherConsent = (): Promise<ConsentResult> => ads.gatherConsent();
export const privacyOptionsAvailable = () => ads.privacyOptionsAvailable();
export async function showPrivacyOptions(): Promise<ConsentResult | null> {
  logOnly({ ev: 'privacy_options' });
  return ads.showPrivacyOptions();
}
export const trackingStatus = () => ads.trackingStatus();
export const requestTracking = () => ads.requestTracking();
export const startAds = () => (ads.supported ? ads.start() : Promise.resolve());

let storeStarted = false;
/**
 * Покупки при запуске: настроить стор (с id аккаунта, если игрок вошёл) и подтянуть права — «Без рекламы»
 * восстанавливается само на новом устройстве с тем же аккаунтом.
 */
export async function startStore(userId: string | null) {
  if (!store.supported || storeStarted) return;
  storeStarted = true;
  await store.init(userId);
  const o = await store.owned();
  if (o) applyOwned(o, 'restore');
  void loadProducts();
}

/** Вход в аккаунт Supabase — Purchases.logIn(user.id), выход — logOut. */
export async function onAccount(userId: string | null) {
  if (!store.supported) return;
  if (!storeStarted) return startStore(userId);
  if (userId) {
    const o = await store.logIn(userId);
    if (o) applyOwned(o, 'restore');
  } else await store.logOut();
}
