// Правила рекламы и покупок без SDK и без Phaser (покрыты тестами): когда можно предложить ролик, когда показать
// межуровневую рекламу, «+3 плитки» (бесплатно раз в день → часовня → ролик), когда предложить стартовый набор.
// Числа — из Remote Config (src/analytics/remoteConfig.ts), значения по умолчанию — там же.

import type { RemoteValues } from '../analytics/remoteConfig';
import type { ShopState } from '../core/shop';

/** Места роликов по выбору игрока. */
export type RewardedPlace =
  | 'hint'
  | 'plus3'
  | 'double_coins'
  | 'daily_double'
  | 'trail_double'
  | 'hike_continue'
  /** «Сундук за ролик»: карта и первая карточка витрины (общий лимит). */
  | 'chest'
  /** «Почти!»: +2 плитки и продолжить с того же места. */
  | 'almost_tiles'
  /** Деревня: +1 свет, когда на улучшение не хватает ≤ 2. */
  | 'village_light'
  /** Тропа: заморозить пропущенный день. */
  | 'trail_freeze';
export const REWARDED_PLACES: readonly RewardedPlace[] = ['hint', 'plus3', 'double_coins', 'daily_double', 'trail_double', 'hike_continue', 'chest', 'almost_tiles', 'village_light', 'trail_freeze'];

/** Своё правило места: выключатель и лимит в день (Infinity — только общий лимит); group — общий лимит нескольких мест. */
export interface PlaceRule {
  enabled: boolean;
  daily: number;
  group?: 'double';
}

/** Удвоения монет — одна группа с общим лимитом rewarded_double_daily. */
export const DOUBLE_PLACES: readonly RewardedPlace[] = ['double_coins', 'daily_double', 'trail_double'];

export interface AdSettings {
  enabled: boolean;
  /** Межуровневая реклама включена (Remote Config interstitial_enabled, по умолчанию — нет). */
  interstitial: boolean;
  rewardedCap: number;
  fromLevel: number;
  everyN: number;
  minGapMs: number;
  graceMs: number;
  /** Правила мест (новые места — свой флаг и лимит в Remote Config). */
  places: Record<RewardedPlace, PlaceRule>;
  /** Пауза между «Сундуками за ролик». */
  chestGapMs: number;
  /** Заморозок тропы за ролик в двухнедельный период. */
  freezePerPeriod: number;
}

type AdRemote = Pick<
  RemoteValues,
  | 'ads_enabled'
  | 'interstitial_enabled'
  | 'rewarded_daily_cap'
  | 'rewarded_double_daily'
  | 'ads_interstitial_from_level'
  | 'ads_interstitial_every_n_levels'
  | 'ads_interstitial_min_gap_sec'
  | 'ads_session_grace_sec'
  | 'rewarded_chest_enabled'
  | 'rewarded_chest_daily'
  | 'rewarded_chest_gap_min'
  | 'rewarded_almost_enabled'
  | 'rewarded_almost_daily'
  | 'rewarded_light_enabled'
  | 'rewarded_light_daily'
  | 'rewarded_freeze_enabled'
  | 'rewarded_freeze_per_period'
>;

export function adSettings(r: AdRemote): AdSettings {
  const any: PlaceRule = { enabled: true, daily: Infinity };
  const rule = (enabled: boolean, daily: number): PlaceRule => ({ enabled, daily: Math.max(0, Math.floor(daily)) });
  const double: PlaceRule = { ...rule(true, r.rewarded_double_daily), group: 'double' };
  return {
    enabled: r.ads_enabled,
    interstitial: r.interstitial_enabled,
    rewardedCap: Math.floor(r.rewarded_daily_cap),
    fromLevel: Math.max(1, Math.floor(r.ads_interstitial_from_level)),
    everyN: Math.max(1, Math.floor(r.ads_interstitial_every_n_levels)),
    minGapMs: r.ads_interstitial_min_gap_sec * 1000,
    graceMs: r.ads_session_grace_sec * 1000,
    places: {
      hint: any,
      plus3: any,
      double_coins: double,
      daily_double: double,
      trail_double: double,
      hike_continue: any,
      chest: rule(r.rewarded_chest_enabled, r.rewarded_chest_daily),
      almost_tiles: rule(r.rewarded_almost_enabled, r.rewarded_almost_daily),
      village_light: rule(r.rewarded_light_enabled, r.rewarded_light_daily),
      // Заморозка — раз за период (лимит периода проверяет тропа); в день — не больше одной.
      trail_freeze: rule(r.rewarded_freeze_enabled && r.rewarded_freeze_per_period > 0, 1),
    },
    chestGapMs: r.rewarded_chest_gap_min * 60_000,
    freezePerPeriod: Math.floor(r.rewarded_freeze_per_period),
  };
}

/** После досмотренного ролика межуровневой рекламы нет столько времени. */
export const AFTER_REWARDED_MS = 120_000;

// ---------------------------------------------------------------------------
// Ролики по выбору игрока: общий дневной лимит и лимиты мест

/** «Без рекламы+» (отдельно или в стартовом наборе): награды за ролики — без просмотра, с теми же лимитами. */
export const freeRewards = (shop: ShopState) => shop.noAds || shop.starter;

/** Сколько роликов с наградой ещё можно сегодня (на все места вместе). */
export function rewardedLeft(shop: ShopState, today: string, cap: number): number {
  const used = shop.ads.day === today ? shop.ads.rewarded : 0;
  return Math.max(0, cap - used);
}

/** Сколько наград места получено сегодня. */
export const placeUsed = (shop: ShopState, place: RewardedPlace, today: string) => (shop.ads.day === today ? (shop.ads.places[place] ?? 0) : 0);

/** Сколько наград места (или всей его группы — удвоения монет) получено сегодня. */
const ruleUsed = (shop: ShopState, place: RewardedPlace, rule: PlaceRule, today: string) =>
  rule.group === 'double' ? DOUBLE_PLACES.reduce((n, p) => n + placeUsed(shop, p, today), 0) : placeUsed(shop, place, today);

/** Сколько ещё можно сегодня в этом месте (с учётом общего лимита). */
export function placeLeft(shop: ShopState, place: RewardedPlace, today: string, s: AdSettings): number {
  const rule = s.places[place];
  if (!rule.enabled) return 0;
  return Math.min(rewardedLeft(shop, today, s.rewardedCap), rule.daily - ruleUsed(shop, place, rule, today));
}

export interface RewardedCtx {
  shop: ShopState;
  today: string;
  now: number;
  settings: AdSettings;
  /** Реклама вообще есть на этой платформе (в веб-версии — нет). */
  supported: boolean;
  /** До какого времени кнопки роликов спрятаны после неудачного показа. */
  retryAt: number;
  /** Ролик загружен SDK и готов к показу (по умолчанию — да). */
  loaded?: boolean;
  /** Когда началась текущая загрузка ролика (null — не грузится: ошибка, ждём повтора в фоне). */
  loadingSince?: number | null;
  /** Место (своё правило и лимит); без места — только общий лимит. */
  place?: RewardedPlace;
}

/** Сколько кнопка может быть «Ролик загружается»: не загрузился за 5 с — кнопки нет, пока ролик не загрузится. */
export const AD_LOADING_VISIBLE_MS = 5000;

/**
 * Что показать на месте ролика:
 * hidden — ничего (место выключено, лимит дня, реклама выключена или её нет на платформе; ролик не загрузился за
 * AD_LOADING_VISIBLE_MS или не показался — кнопка вернётся, когда SDK загрузит ролик, повтор в фоне раз в 30–60 с);
 * loading — неактивная кнопка «Ролик загружается» — только первые AD_LOADING_VISIBLE_MS загрузки;
 * ready — кнопка «Смотреть»; free — «Без рекламы+»: кнопка «Забрать» без ролика (те же лимиты).
 */
export type RewardedState = 'hidden' | 'loading' | 'ready' | 'free';

export function rewardedState(c: RewardedCtx): RewardedState {
  const left = c.place ? placeLeft(c.shop, c.place, c.today, c.settings) : rewardedLeft(c.shop, c.today, c.settings.rewardedCap);
  if (left <= 0) return 'hidden';
  if (freeRewards(c.shop)) return 'free';
  if (!c.supported || !c.settings.enabled) return 'hidden';
  if (c.now < c.retryAt) return 'hidden';
  if (c.loaded !== false) return 'ready';
  return c.loadingSince != null && c.now - c.loadingSince < AD_LOADING_VISIBLE_MS ? 'loading' : 'hidden';
}

/** Предложить ли «… за ролик» (кнопка видна: готова, загружается первые 5 с или «Забрать»). */
export function rewardedAvailable(c: RewardedCtx): boolean {
  return rewardedState(c) !== 'hidden';
}

/** Награда за ролик выдана: +1 к дневному счётчику и счётчику места, время (пауза перед межуровневой, сундук). */
export function recordRewarded(shop: ShopState, today: string, now: number, place?: RewardedPlace): ShopState {
  const same = shop.ads.day === today;
  const rewarded = (same ? shop.ads.rewarded : 0) + 1;
  const places = { ...(same ? shop.ads.places : {}) };
  if (place) places[place] = (places[place] ?? 0) + 1;
  return { ...shop, ads: { ...shop.ads, day: today, rewarded, places, lastRewardedAt: now, chestAt: place === 'chest' ? now : shop.ads.chestAt } };
}

// ---------------------------------------------------------------------------
// «Сундук за ролик»: до 3 в день, награда растёт, между сундуками — пауза

/**
 * Монеты 1-го, 2-го и 3-го сундука дня (× множитель главы); третий — ещё +1 свет. Подобрано по модели экономики:
 * «смотрит все ролики» продвигается на 25–35 % быстрее бесплатного игрока без роликов (npm run sim-economy).
 */
export const CHEST_AD_COINS = [8, 12, 18] as const;
export const CHEST_AD_LIGHT = 1;

/** Награда n-го (с нуля) сундука дня: монеты × глава; последний из трёх — с одним светом. */
export function chestAdReward(n: number, mult: number): { coins: number; light: number } {
  const i = Math.min(n, CHEST_AD_COINS.length - 1);
  return { coins: Math.round(CHEST_AD_COINS[i] * mult), light: i === CHEST_AD_COINS.length - 1 ? CHEST_AD_LIGHT : 0 };
}

export interface ChestAdStatus {
  /** Открыто сегодня и сколько можно в день. */
  opened: number;
  max: number;
  /** Сколько ждать до следующего (0 — можно сейчас). */
  waitMs: number;
  /** Награда следующего сундука (null — на сегодня всё). */
  next: { coins: number; light: number } | null;
}

export function chestAdStatus(shop: ShopState, today: string, now: number, s: AdSettings, mult: number): ChestAdStatus {
  const opened = placeUsed(shop, 'chest', today);
  const max = s.places.chest.enabled ? s.places.chest.daily : 0;
  const left = placeLeft(shop, 'chest', today, s);
  const waitMs = shop.ads.chestAt > 0 ? Math.max(0, shop.ads.chestAt + s.chestGapMs - now) : 0;
  return { opened, max, waitMs: left > 0 ? waitMs : 0, next: left > 0 ? chestAdReward(opened, mult) : null };
}

// ---------------------------------------------------------------------------
// Межуровневая реклама

export interface InterstitialCtx {
  shop: ShopState;
  settings: AdSettings;
  supported: boolean;
  /** Номер пройденного уровня (сквозной). */
  levelNum: number;
  /** Чем закончился уровень: межуровневая — только после победы. */
  result: 'win' | 'lose' | 'skip';
  /** Обучение (уровни 1–3 первого прохождения, «Пройти обучение заново»). */
  tutorial: boolean;
  /** Пройденный или следующий уровень — знакомство с новой механикой. */
  intro: boolean;
  now: number;
  /** Начало сессии (запуск или возврат из фона после долгого перерыва). */
  sessionStart: number;
}

export type InterstitialReason = 'ok' | 'disabled' | 'interstitial_off' | 'unsupported' | 'noads' | 'tutorial' | 'not_win' | 'early_level' | 'intro' | 'grace' | 'gap' | 'after_rewarded' | 'every_n';

/** Показать ли межуровневую рекламу по нажатию «Дальше» / «На карту» в окне победы — и почему нет. */
export function interstitialDecision(c: InterstitialCtx): InterstitialReason {
  const s = c.settings;
  if (!s.enabled) return 'disabled';
  if (!s.interstitial) return 'interstitial_off';
  if (!c.supported) return 'unsupported';
  if (c.shop.noAds || c.shop.starter) return 'noads';
  if (c.tutorial) return 'tutorial';
  if (c.result !== 'win') return 'not_win';
  if (c.levelNum < s.fromLevel) return 'early_level';
  if (c.intro) return 'intro';
  if (c.now - c.sessionStart < s.graceMs) return 'grace';
  if (c.shop.ads.lastInterstitialAt && c.now - c.shop.ads.lastInterstitialAt < s.minGapMs) return 'gap';
  if (c.shop.ads.lastRewardedAt && c.now - c.shop.ads.lastRewardedAt < AFTER_REWARDED_MS) return 'after_rewarded';
  if (c.shop.ads.winsSince < s.everyN) return 'every_n';
  return 'ok';
}

/** Победа: счётчик «пройдено после межуровневой» растёт (уровни до ads_interstitial_from_level и обучение не считаются). */
export function recordWinForAds(shop: ShopState, levelNum: number, settings: AdSettings, tutorial: boolean): ShopState {
  if (tutorial || levelNum < settings.fromLevel) return shop;
  return { ...shop, ads: { ...shop.ads, winsSince: shop.ads.winsSince + 1 } };
}

/** Межуровневая показана: счётчик уровней с нуля, время показа. */
export function recordInterstitial(shop: ShopState, now: number): ShopState {
  return { ...shop, ads: { ...shop.ads, winsSince: 0, lastInterstitialAt: now } };
}

// ---------------------------------------------------------------------------
// «+3 плитки» на экране «Почти!»

export type Plus3Offer = 'free' | 'chapel' | 'ad' | null;

/**
 * Как предложить «+3 плитки»: первый раз за попытку — бесплатно (раз в день), потом бесплатный от часовни,
 * потом за ролик (если ролик доступен). Второй раз за попытку — только от часовни, как раньше.
 */
export function plus3Offer(c: { usedInAttempt: number; chapelUsedInAttempt: boolean; freeToday: boolean; chapelLeft: number; adReady: boolean }): Plus3Offer {
  if (c.usedInAttempt === 0) {
    if (c.freeToday) return 'free';
    if (c.chapelLeft > 0) return 'chapel';
    return c.adReady ? 'ad' : null;
  }
  if (c.usedInAttempt === 1 && !c.chapelUsedInAttempt && c.chapelLeft > 0) return 'chapel';
  return null;
}

/** «Почти!»: столько плиток даёт ролик (после «+3 плитки», раз за попытку) — игра продолжается с того же места. */
export const ALMOST_AD_TILES = 2;

export const freePlus3Today = (shop: ShopState, today: string) => shop.plus3Day !== today;
export const useFreePlus3 = (shop: ShopState, today: string): ShopState => ({ ...shop, plus3Day: today });

// ---------------------------------------------------------------------------
// Стартовый набор

export const STARTER = { fromLevel: 20, almostPerDay: 2, gapDays: 3, maxShows: 3 } as const;

function dayDiff(a: string, b: string): number {
  const t = (x: string) => Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10));
  return Math.round((t(b) - t(a)) / 86_400_000);
}

/** Набор вообще можно купить: не куплен и «Без рекламы» ещё нет (иначе его не показываем). */
export const starterVisible = (shop: ShopState) => !shop.starter && !shop.noAds;

/**
 * Предложить стартовый набор: после победы на уровне 20 и дальше или после второго «Почти!» за день;
 * не чаще раза в 3 дня, всего не больше 3 раз; не показываем, если набор или «Без рекламы» уже куплены
 * и если покупок на платформе нет.
 */
export function starterOfferDue(c: { shop: ShopState; today: string; trigger: 'win' | 'almost'; levelNum: number; storeAvailable: boolean }): boolean {
  const s = c.shop;
  if (!c.storeAvailable || !starterVisible(s)) return false;
  if (s.starterOffer.shown >= STARTER.maxShows) return false;
  if (s.starterOffer.lastDay && dayDiff(s.starterOffer.lastDay, c.today) < STARTER.gapDays) return false;
  if (c.trigger === 'win') return c.levelNum >= STARTER.fromLevel;
  return s.almost.day === c.today && s.almost.count === STARTER.almostPerDay;
}

export const recordStarterOffer = (shop: ShopState, today: string): ShopState => ({ ...shop, starterOffer: { shown: shop.starterOffer.shown + 1, lastDay: today } });

/** Экран «Почти!» показан: счётчик за день. */
export const recordAlmost = (shop: ShopState, today: string): ShopState => ({ ...shop, almost: { day: today, count: (shop.almost.day === today ? shop.almost.count : 0) + 1 } });

// ---------------------------------------------------------------------------
// Согласие: решение об анонимной статистике из формы UMP (IAB TCF v2)

/**
 * Статистика из строки согласий TCF: «да», если игрок разрешил хранение на устройстве (цель 1) и измерение
 * эффективности контента (цель 8) — ближайшее к «анонимной статистике»; «нет» — если хотя бы одно не разрешено.
 * GDPR не действует или строки нет (форма не показывалась) — null: решаем как раньше (свой экран согласия в ЕС).
 */
export function analyticsFromTcf(purposeConsents: string, gdprApplies: number): 'yes' | 'no' | null {
  if (gdprApplies !== 1 || !/^[01]+$/.test(purposeConsents)) return null;
  return purposeConsents[0] === '1' && purposeConsents[7] === '1' ? 'yes' : 'no';
}
