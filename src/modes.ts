// «Ежедневная тропа» и «Ночной поход» (Р3б) поверх сохранения: открыт ли режим, уровень дня / цепочка выходных,
// награды, серия и заморозка, огоньки и продолжение, лог событий. Правила — чистые функции src/core/trail.ts,
// src/core/hike.ts, src/core/calendar.ts; уровни — заранее собранные пачки src/levels/packs.ts.

import { countdown, dailyIndex, dailyNumber, dayOf, hikeIndex, hikeWindow, nextMidnight, type HikeWindow } from './core/calendar';
import { grant, lightBalance } from './core/economy';
import { canContinue, continueHike, hikeComplete, hikeFor, hikeOver, HIKE_CONTINUE_LIGHT, HIKE_REWARDS, loseLight, startHike, winStage, type HikeState, type HikeVariant } from './core/hike';
import { adFreeze, adFreezeCandidate, CHEST_COINS, COLLECTION_DONE_LIGHT, completeTrail, doneOn, enterPeriod, freezeAvailable, litCount, MILESTONE_LIGHT, PERIOD_DAYS, periodDays, periodStart, streakOf, syncTrail, type Milestone, type TrailState } from './core/trail';
import { grantItem, HIKE_ITEMS, nextOf, TRAIL_ITEMS } from './core/wardrobe';
import type { Level } from './core/types';
import { remote } from './analytics/remoteConfig';
import { LEVELS, worldById, worldOpen } from './levels/index';
import { DAILY_DAYS, HIKE_WEEKENDS, knownOf, loadDailyPack, loadHikePack, packLevel, pickVariant, type Variant } from './levels/packs';
import { rewardMult } from './meta';
import { SaveService, type LogEvent, type SaveData } from './save/SaveService';

/** После какого уровня открывается режим (пройден или пропущен). */
export const TRAIL_AFTER = 12;
export const HIKE_AFTER = 25;

const push = (d: SaveData, e: Omit<LogEvent, 't'>) => d.log.push({ t: new Date().toISOString(), ...e });

/** Часы для тестов и отладки (?now=…): по умолчанию — настоящее время. */
let clock: () => number = () => Date.now();
export function setModesClock(c: (() => number) | null) {
  clock = c ?? (() => Date.now());
}
export const nowMs = () => clock();
export const todayStr = () => dayOf(clock());

function passed(num: number): boolean {
  const l = LEVELS[num - 1];
  if (!l) return false;
  const p = SaveService.load().progress;
  return (p.stars[l.id] ?? 0) > 0 || !!p.skipped[l.id];
}

export const trailUnlocked = () => remote('daily_enabled') && passed(TRAIL_AFTER);
export const hikeUnlocked = () => remote('hike_enabled') && passed(HIKE_AFTER);

/** Открытые миры (варианты пачек) и знакомые игроку механики (по пройденным уровням). */
function playerContext() {
  const p = SaveService.load().progress;
  const open = new Set<Variant>(['valley']);
  for (const v of ['forest', 'peaks'] as const) {
    const w = worldById(v);
    if (w && worldOpen(w, p)) open.add(v);
  }
  const known = knownOf(LEVELS.filter((l) => (p.stars[l.id] ?? 0) > 0));
  return { open, known };
}

/** Монеты среднего уровня текущего мира (10 + 5 × 2 звезды) × глава. */
export const avgLevelCoins = () => Math.round(20 * rewardMult());

// ---------------------------------------------------------------------------
// «Ежедневная тропа»

/**
 * При открытии карты и окна тропы: новый период (событие daily_period_start — один раз) и заморозка вчерашнего
 * пропуска, если можно. Возвращает замороженный день.
 */
export function trailSync(): string | null {
  if (!trailUnlocked()) return null;
  const today = todayStr();
  const entered = enterPeriod(SaveService.load().economy.trail, today);
  if (entered) {
    SaveService.update((d) => {
      d.economy = { ...d.economy, trail: { ...d.economy.trail, period: entered.period } };
      push(d, { ev: 'daily_period_start', item: entered.period });
    });
  }
  const res = syncTrail(SaveService.load().economy.trail, today);
  if (!res.frozen) return null;
  SaveService.update((d) => {
    d.economy = { ...d.economy, trail: syncTrail(d.economy.trail, today).state };
    push(d, { ev: 'daily_freeze_used', item: res.frozen!, length: streakOf(d.economy.trail, today) });
  });
  return res.frozen;
}

/** Состояние дня в тропе из 14 фонарей. */
export type LanternState = 'lit' | 'today' | 'missed' | 'frozen' | 'future';

export interface TrailStatus {
  day: string;
  /** Номер дня тропы (с точки отсчёта) и индекс уровня в пачке. */
  number: number;
  index: number;
  done: boolean;
  streak: number;
  best: number;
  state: TrailState;
  /** Период: начало, 14 дней с состояниями, зажжено фонарей, полученные пороги наград. */
  period: string;
  days: { day: string; state: LanternState }[];
  lit: number;
  claimed: Milestone[];
  /** Следующие две вещи «Путника» (для клеток 6 и 14; null — коллекция собрана). */
  nextItem: string | null;
  secondItem: string | null;
  /** Заморозка этой недели ещё не использована (0 или 1). */
  freezeReady: boolean;
  /** Пропущенный день, который можно закрыть снежинкой за ролик (раз за период; null — нечего или уже). */
  adFreezeDay: string | null;
  /** До новой тропы (полночь), мс. */
  msToNext: number;
}

export function trailStatus(): TrailStatus {
  const day = todayStr();
  const d = SaveService.load();
  const s = d.economy.trail;
  const streak = streakOf(s, day);
  const period = periodStart(day);
  const done = new Set(s.done);
  const frozen = new Set(s.frozen);
  const days = periodDays(period).map((x) => ({ day: x, state: (done.has(x) && x <= day ? 'lit' : x === day ? 'today' : x > day ? 'future' : frozen.has(x) ? 'frozen' : 'missed') as LanternState }));
  const owned = d.economy.wardrobe.owned;
  const nextItem = nextOf(TRAIL_ITEMS, owned);
  return {
    day,
    number: dailyNumber(day),
    index: dailyIndex(day, DAILY_DAYS),
    done: doneOn(s, day),
    streak,
    best: s.best,
    state: s,
    period,
    days,
    lit: litCount(s, day),
    claimed: (s.claims[period] ?? []) as Milestone[],
    nextItem,
    secondItem: nextItem ? nextOf(TRAIL_ITEMS, [...owned, nextItem]) : null,
    freezeReady: freezeAvailable(s, day),
    adFreezeDay: remote('rewarded_freeze_enabled') ? adFreezeCandidate(s, day, remote('rewarded_freeze_per_period')) : null,
    msToNext: nextMidnight(clock()) - clock(),
  };
}

/** Заморозка за ролик досмотрена: день закрыт снежинкой, серия продолжается. Возвращает серию после. */
export function trailAdFreeze(day: string): number {
  const today = todayStr();
  SaveService.update((d) => {
    d.economy = { ...d.economy, trail: adFreeze(d.economy.trail, day) };
    push(d, { ev: 'daily_freeze_used', item: day, length: streakOf(d.economy.trail, today), source: 'ad' });
  });
  return streakOf(SaveService.load().economy.trail, today);
}

/** Монеты тропы за сегодня и монеты сундука периода (× глава). */
export const trailCoins = () => Math.round(avgLevelCoins() * remote('daily_coin_mult'));
export const trailChestCoins = () => Math.round(CHEST_COINS * rewardMult());
export { PERIOD_DAYS };

/** Тропа доступна для прохождения прямо сейчас (бейдж «!» на карточке). */
export const trailAvailable = () => trailUnlocked() && !doneOn(SaveService.load().economy.trail, todayStr());

export interface TrailPick {
  level: Level;
  variant: Variant;
  day: string;
  number: number;
}

/** Уровень тропы на сегодня: вариант — по самому дальнему открытому миру, если все его механики знакомы. */
export async function trailLevel(day = todayStr()): Promise<TrailPick | null> {
  const index = dailyIndex(day, DAILY_DAYS);
  const packs = await Promise.all((['valley', 'forest', 'peaks'] as const).map(loadDailyPack));
  const byVariant = new Map<Variant, Level>();
  packs.forEach((p) => p && p.levels[index] && byVariant.set(p.variant, packLevel(p.levels[index])));
  if (!byVariant.has('valley')) return null;
  const { open, known } = playerContext();
  const variant = pickVariant(open, known, (v) => (byVariant.has(v) ? [byVariant.get(v)!] : null));
  return { level: byVariant.get(variant)!, variant, day, number: dailyNumber(day) };
}

export interface TrailReward {
  coins: number;
  light: number;
  /** Свет за серию (каждые 3 дня подряд) — уже в light. */
  streakLight: number;
  /** Вещи «Путника» за 6 и 14 фонарей (свет вместо них, если коллекция собрана, — в light; монеты сундука — в coins). */
  items: string[];
  /** Номер зажжённого фонаря в периоде и достигнутые пороги наград. */
  lantern: number;
  milestones: Milestone[];
  streak: number;
  frozen: string | null;
}

/** Тропа дня пройдена: монеты и свет — только за первое прохождение дня (повтор — null). */
export function trailWin(day: string, variant: Variant, stars: number): TrailReward | null {
  const d0 = SaveService.load();
  const res = completeTrail(d0.economy.trail, day);
  if (!res) return null;
  let coins = trailCoins();
  let light = 1 + res.streakLight;
  const items: string[] = [];
  const owned = [...d0.economy.wardrobe.owned];
  for (const ms of res.milestones) {
    if (ms === 3) light += MILESTONE_LIGHT;
    else {
      // 6 — вещь «Путника», 14 — сундук: вторая вещь и монеты. Коллекция собрана — свет вместо вещи.
      const item = nextOf(TRAIL_ITEMS, owned);
      if (item) {
        items.push(item);
        owned.push(item);
      } else light += COLLECTION_DONE_LIGHT;
      if (ms === 14) coins += trailChestCoins();
    }
  }
  SaveService.update((d) => {
    let e = { ...d.economy, trail: res.state };
    e = grant(e, { coins });
    e = grant(e, { light });
    for (const item of items) e = { ...e, wardrobe: grantItem(e.wardrobe, item) };
    d.economy = e;
    if (res.frozen) push(d, { ev: 'daily_freeze_used', item: res.frozen, length: res.streak });
    push(d, { ev: 'daily_win', day: dailyNumber(day), variant, stars });
    push(d, { ev: 'daily_streak', length: res.streak });
    push(d, { ev: 'daily_lantern', amount: res.lantern, item: res.period });
    for (const ms of res.milestones) push(d, { ev: 'daily_milestone', amount: ms, item: res.period });
    push(d, { ev: 'currency_earn', currency: 'coins', amount: coins, source: 'daily_trail' });
    push(d, { ev: 'currency_earn', currency: 'light', amount: light, source: 'daily_trail' });
    for (const item of items) push(d, { ev: 'wardrobe_buy', item, source: 'daily_trail', amount: 0 });
  });
  return { coins, light, streakLight: res.streakLight, items, lantern: res.lantern, milestones: res.milestones, streak: res.streak, frozen: res.frozen };
}

/** «×2 монеты за ролик» в окне тропы: ещё столько же монет (свет не удваивается). */
export function trailDouble(amount: number) {
  if (amount <= 0) return;
  SaveService.update((d) => {
    d.economy = grant(d.economy, { coins: amount });
    push(d, { ev: 'currency_earn', currency: 'coins', amount, source: 'ad_double_trail' });
  });
}

/** Сколько троп пройдено всего (окно напоминаний — после 3-й). */
export const trailsDone = () => SaveService.load().economy.trail.done.length;

// ---------------------------------------------------------------------------
// «Ночной поход»

export interface HikeStatus {
  window: HikeWindow;
  state: HikeState;
  over: boolean;
  complete: boolean;
  canContinue: boolean;
  /** Вещь сундука этих выходных (следующая в коллекции; null — собрана вся). */
  chestItem: string | null;
  /** До открытия (в будни) или до конца похода, мс. */
  msLeft: number;
}

export function hikeStatus(): HikeStatus {
  const now = clock();
  const window = hikeWindow(now);
  const d = SaveService.load();
  const state = hikeFor(d.economy.hike, window.weekend);
  return {
    window,
    state,
    over: hikeOver(state),
    complete: hikeComplete(state),
    canContinue: canContinue(state),
    chestItem: nextOf(HIKE_ITEMS, d.economy.wardrobe.owned),
    msLeft: (window.open ? window.closesAt : window.opensAt) - now,
  };
}

/** Поход можно продолжить прямо сейчас (бейдж «!» на карточке). */
export function hikeAvailable(): boolean {
  if (!hikeUnlocked()) return false;
  const s = hikeStatus();
  return s.window.open && !s.complete && (!s.over || s.canContinue);
}

/** Цепочка этих выходных: вариант — тот, что выбран на старте похода, иначе по дальнему открытому миру. */
export async function hikeLevels(): Promise<{ variant: Variant; levels: Level[] } | null> {
  const st = hikeStatus();
  const index = hikeIndex(st.window.weekend, HIKE_WEEKENDS);
  const packs = await Promise.all((['valley', 'forest', 'peaks'] as const).map(loadHikePack));
  const byVariant = new Map<Variant, Level[]>();
  packs.forEach((p) => p && p.chains[index] && byVariant.set(p.variant, p.chains[index].map(packLevel)));
  if (!byVariant.has('valley')) return null;
  let variant: Variant = st.state.variant || 'valley';
  if (!st.state.variant) {
    const { open, known } = playerContext();
    variant = pickVariant(open, known, (v) => byVariant.get(v) ?? null);
  }
  return { variant, levels: byVariant.get(variant) ?? byVariant.get('valley')! };
}

/** Начать этап (первый запуск похода фиксирует вариант). */
export function hikeBegin(variant: Variant, stage: number) {
  const w = hikeWindow(clock());
  SaveService.update((d) => {
    const before = hikeFor(d.economy.hike, w.weekend);
    d.economy = { ...d.economy, hike: startHike(d.economy.hike, w.weekend, variant as HikeVariant) };
    if (!before.variant) push(d, { ev: 'hike_start', variant, stage, lights: before.lights });
  });
}

export interface StageReward {
  coins: number;
  light: number;
  /** Сундук 5-го этапа: вещь «Ночного похода» (null — коллекция собрана, вместо неё свет — в light). */
  chest: boolean;
  item: string | null;
  lights: number;
}

/** Этап пройден: награда сразу (если за этот этап в эти выходные ещё не выдавали). null — не тот этап. */
export function hikeStageWin(stage: number): StageReward | null {
  const w = hikeWindow(clock());
  const d0 = SaveService.load();
  const s = hikeFor(d0.economy.hike, w.weekend);
  const res = winStage(s, stage);
  if (!res) return null;
  const r = res.reward;
  const mult = rewardMult();
  const coins = r ? Math.round(r.coins * mult) : 0;
  let light = r ? r.light : 0;
  let item: string | null = null;
  if (r?.chest) {
    item = nextOf(HIKE_ITEMS, d0.economy.wardrobe.owned);
    if (!item) light += COLLECTION_DONE_LIGHT;
  }
  SaveService.update((d) => {
    let e = { ...d.economy, hike: res.state };
    if (coins) e = grant(e, { coins });
    if (light) e = grant(e, { light });
    if (item) e = { ...e, wardrobe: grantItem(e.wardrobe, item) };
    d.economy = e;
    push(d, { ev: 'hike_stage', stage, lights: res.state.lights, variant: res.state.variant || undefined });
    if (coins) push(d, { ev: 'currency_earn', currency: 'coins', amount: coins, source: 'hike' });
    if (light) push(d, { ev: 'currency_earn', currency: 'light', amount: light, source: 'hike' });
    if (item) push(d, { ev: 'chest_open', item, source: 'hike' });
    if (stage >= HIKE_REWARDS.length) push(d, { ev: 'hike_end', stage, lights: res.state.lights });
  });
  return { coins, light, chest: !!r?.chest, item, lights: res.state.lights };
}

/** Проигрыш или перезапуск уровня похода: гаснет огонёк. Огоньки кончились — поход окончен (hike_end). */
export function hikeLoseLight(): HikeState {
  const w = hikeWindow(clock());
  let out!: HikeState;
  SaveService.update((d) => {
    const s = hikeFor(d.economy.hike, w.weekend);
    out = loseLight(s);
    d.economy = { ...d.economy, hike: out };
    if (hikeOver(out) && !hikeOver(s)) push(d, { ev: 'hike_end', stage: out.stage, lights: 0 });
  });
  return out;
}

/** Продолжить поход с 1 огоньком: за ролик (лог hike_continue_ad) или за свет. false — нельзя или не хватает света. */
export function hikeContinue(by: 'ad' | 'light'): boolean {
  const w = hikeWindow(clock());
  const d0 = SaveService.load();
  const s = hikeFor(d0.economy.hike, w.weekend);
  const next = continueHike(s);
  if (!next) return false;
  if (by === 'light' && lightBalance(d0.economy, d0.progress) < HIKE_CONTINUE_LIGHT) return false;
  SaveService.update((d) => {
    d.economy = { ...d.economy, hike: next, lightShop: d.economy.lightShop + (by === 'light' ? HIKE_CONTINUE_LIGHT : 0) };
    if (by === 'ad') push(d, { ev: 'hike_continue_ad', stage: next.stage + 1 });
    else push(d, { ev: 'currency_spend', currency: 'light', amount: HIKE_CONTINUE_LIGHT, item: 'hike_continue' });
  });
  return true;
}

/** Текст таймера: «2 д 05:12» / «05:12». */
export function timerParts(ms: number) {
  return countdown(ms);
}
