// «Ежедневная тропа» и «Ночной поход» (Р3б) поверх сохранения: открыт ли режим, уровень дня / цепочка выходных,
// награды, серия и заморозка, огоньки и продолжение, лог событий. Правила — чистые функции src/core/trail.ts,
// src/core/hike.ts, src/core/calendar.ts; уровни — заранее собранные пачки src/levels/packs.ts.

import { countdown, dailyIndex, dailyNumber, dayOf, hikeIndex, hikeWindow, nextMidnight, type HikeWindow } from './core/calendar';
import { grant, lightBalance } from './core/economy';
import { canContinue, continueHike, hikeComplete, hikeFor, hikeOver, HIKE_CONTINUE_LIGHT, HIKE_REWARDS, loseLight, startHike, winStage, type HikeState, type HikeVariant } from './core/hike';
import { COLLECTION_DONE_LIGHT, completeTrail, daysToItem, doneOn, freezeAvailable, streakOf, syncTrail, type TrailState } from './core/trail';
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

/** Заморозить вчерашний пропуск, если можно (при открытии карты и окна тропы). Возвращает замороженный день. */
export function trailSync(): string | null {
  if (!trailUnlocked()) return null;
  const today = todayStr();
  const res = syncTrail(SaveService.load().economy.trail, today);
  if (!res.frozen) return null;
  SaveService.update((d) => {
    d.economy = { ...d.economy, trail: syncTrail(d.economy.trail, today).state };
    push(d, { ev: 'daily_freeze_used', item: res.frozen!, length: streakOf(d.economy.trail, today) });
  });
  return res.frozen;
}

export interface TrailStatus {
  day: string;
  /** Номер дня тропы (с точки отсчёта) и индекс уровня в пачке. */
  number: number;
  index: number;
  done: boolean;
  streak: number;
  best: number;
  state: TrailState;
  /** Следующая вещь «Путника» (null — собрана вся) и сколько дней серии до неё. */
  nextItem: string | null;
  daysToItem: number;
  /** Заморозка этой недели ещё не использована. */
  freezeReady: boolean;
  /** До новой тропы (полночь), мс. */
  msToNext: number;
}

export function trailStatus(): TrailStatus {
  const day = todayStr();
  const d = SaveService.load();
  const s = d.economy.trail;
  const streak = streakOf(s, day);
  return {
    day,
    number: dailyNumber(day),
    index: dailyIndex(day, DAILY_DAYS),
    done: doneOn(s, day),
    streak,
    best: s.best,
    state: s,
    nextItem: nextOf(TRAIL_ITEMS, d.economy.wardrobe.owned),
    daysToItem: daysToItem(streak),
    freezeReady: freezeAvailable(s, day),
    msToNext: nextMidnight(clock()) - clock(),
  };
}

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
  /** Свет за серию (каждые 3 дня) — уже в light. */
  streakLight: number;
  /** Вещь «Путника» за 7 дней серии (или свет вместо неё, если коллекция собрана — тоже в light). */
  item: string | null;
  streak: number;
  frozen: string | null;
}

/** Тропа дня пройдена: монеты и свет — только за первое прохождение дня (повтор — null). */
export function trailWin(day: string, variant: Variant, stars: number): TrailReward | null {
  const d0 = SaveService.load();
  const res = completeTrail(d0.economy.trail, day);
  if (!res) return null;
  const coins = Math.round(avgLevelCoins() * remote('daily_coin_mult'));
  let light = 1 + res.streakLight;
  let item: string | null = null;
  if (res.streakItem) {
    item = nextOf(TRAIL_ITEMS, d0.economy.wardrobe.owned);
    if (!item) light += COLLECTION_DONE_LIGHT;
  }
  SaveService.update((d) => {
    let e = { ...d.economy, trail: res.state };
    e = grant(e, { coins });
    e = grant(e, { light });
    if (item) e = { ...e, wardrobe: grantItem(e.wardrobe, item) };
    d.economy = e;
    if (res.frozen) push(d, { ev: 'daily_freeze_used', item: res.frozen, length: res.streak });
    push(d, { ev: 'daily_win', day: dailyNumber(day), variant, stars });
    push(d, { ev: 'daily_streak', length: res.streak });
    push(d, { ev: 'currency_earn', currency: 'coins', amount: coins, source: 'daily_trail' });
    push(d, { ev: 'currency_earn', currency: 'light', amount: light, source: 'daily_trail' });
    if (item) push(d, { ev: 'wardrobe_buy', item, source: 'daily_trail', amount: 0 });
  });
  return { coins, light, streakLight: res.streakLight + (res.streakItem && !item ? COLLECTION_DONE_LIGHT : 0), item, streak: res.streak, frozen: res.frozen };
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
