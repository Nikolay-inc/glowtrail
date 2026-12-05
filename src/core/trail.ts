// «Ежедневная тропа» (Р3б): один уровень в день. «Тропа из 14 фонарей»: период — две недели с понедельника
// по воскресенье следующей недели (по местному времени, одинаково для всех — от PERIOD_EPOCH); каждый пройденный
// день периода зажигает фонарь. Награды — за число зажжённых фонарей в периоде (не обязательно подряд):
// 3 — свет, 6 — вещь коллекции «Путник», 14 — сундук (вторая вещь «Путника» и монеты); каждая — один раз за период.
// Новый период — прошлые фонари гаснут, награды остаются. Серия дней подряд — для напоминаний, бонуса «3 дня
// подряд = +1 свет» и статистики; бесплатная «заморозка» раз в неделю спасает только серию (фонарь не зажигает);
// ещё одну — раз за период — можно получить за ролик (adFreezeCandidate, adFreeze).
// Чистые функции без Phaser — покрыты тестами; запись в сохранение и лог — src/modes.ts (trail*),
// окно — src/ui/trailPanel.ts.
//
// Серия считается из множества пройденных дней (и замороженных), а не хранится счётчиком: так слияние двух
// устройств — просто объединение, а перевод часов не ломает серию. Дни «из будущего» (часы переводили вперёд)
// в серии и календаре не учитываются, пока не наступят; пройти один и тот же день дважды нельзя.

import { addDays, dayNum, isValidDay, mondayOf } from './calendar';

export interface TrailState {
  /** Пройденные дни (YYYY-MM-DD), по возрастанию. */
  done: string[];
  /** Пропущенные дни, закрытые «заморозкой» (снежинка в календаре). */
  frozen: string[];
  /** Лучшая серия. */
  best: number;
  /** Полученные награды периодов: начало периода (понедельник) → пороги фонарей (3, 6, 14). */
  claims: Record<string, number[]>;
  /** Начало последнего периода, который игрок видел (событие daily_period_start — один раз за период). */
  period: string;
  /** Дни, замороженные за ролик (они же в frozen): раз за период, бесплатную заморозку недели не тратят. */
  adFrozen: string[];
}

export const defaultTrail = (): TrailState => ({ done: [], frozen: [], best: 0, claims: {}, period: '', adFrozen: [] });

/** Длина периода тропы (дней) и его начало для всех: понедельник 2026-11-30, дальше каждые 14 дней. */
export const PERIOD_DAYS = 14;
export const PERIOD_EPOCH = '2026-11-30';
/** Пороги наград периода: столько фонарей зажжено (не обязательно подряд). */
export const MILESTONES = [3, 6, 14] as const;
/** Порог вещи «Путника» (6 фонарей: игрок «3 дня из 7» успевает за период). До 05.12.2026 был 7 — старые отметки 7 считаются за 6. */
export const ITEM_AT = 6;
const OLD_ITEM_AT = 7;
export type Milestone = (typeof MILESTONES)[number];
/** Свет за 3 фонаря и монеты сундука за 14 (× глава — в src/modes.ts). */
export const MILESTONE_LIGHT = 1;
export const CHEST_COINS = 100;
/** Сколько периодов помним полученные награды. */
const CLAIMS_KEEP = 8;

/** Начало периода, в который попадает день (понедельник; одинаково для всех часовых поясов — по местной дате). */
export function periodStart(day: string): string {
  const n = dayNum(day) - dayNum(PERIOD_EPOCH);
  return addDays(PERIOD_EPOCH, Math.floor(n / PERIOD_DAYS) * PERIOD_DAYS);
}

/** 14 дней периода по порядку (Пн … Вс, Пн … Вс). */
export const periodDays = (start: string) => Array.from({ length: PERIOD_DAYS }, (_, i) => addDays(start, i));

/** Сколько фонарей зажжено в периоде дня today (пройденные дни периода, не позже today). */
export function litCount(s: TrailState, today: string): number {
  const start = periodStart(today);
  return s.done.filter((d) => d >= start && d <= today).length;
}

/** Пороги, которых достигли, но награду ещё не получили. */
export function pendingMilestones(s: TrailState, today: string): Milestone[] {
  const got = new Set(s.claims[periodStart(today)] ?? []);
  const lit = litCount(s, today);
  return MILESTONES.filter((m) => lit >= m && !got.has(m));
}

const sortClaims = (c: Record<string, number[]>) => {
  const keys = Object.keys(c).filter(isValidDay).sort().slice(-CLAIMS_KEEP);
  return Object.fromEntries(keys.map((k) => [k, [...new Set(c[k].filter((m) => (MILESTONES as readonly number[]).includes(m)))].sort((a, b) => a - b)]));
};

/** Сколько дней помним (календарь показывает месяц, серия длиннее — уже в best). */
export const TRAIL_KEEP = 400;
/** Бонус серии: свет каждые 3 дня подряд. */
export const STREAK_LIGHT_EVERY = 3;
/** Свет вместо вещи, когда вся коллекция «Путник» уже собрана. */
export const COLLECTION_DONE_LIGHT = 3;

const sortDays = (xs: Iterable<string>) => [...new Set(xs)].filter(isValidDay).sort().slice(-TRAIL_KEEP);

export function normalizeTrail(raw: unknown): TrailState {
  const t = defaultTrail();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return t;
  const r = raw as Record<string, unknown>;
  if (Array.isArray(r.done)) t.done = sortDays(r.done as string[]);
  if (Array.isArray(r.frozen)) t.frozen = sortDays((r.frozen as string[]).filter((d) => !t.done.includes(d)));
  t.best = typeof r.best === 'number' && Number.isFinite(r.best) && r.best > 0 ? Math.floor(r.best) : 0;
  if (typeof r.claims === 'object' && r.claims !== null && !Array.isArray(r.claims)) {
    const c: Record<string, number[]> = {};
    // Старый порог вещи (7) — уже полученная вещь за новый порог (6): второй раз не выдаётся.
    for (const [k, v] of Object.entries(r.claims as Record<string, unknown>)) if (Array.isArray(v)) c[k] = v.filter((x): x is number => typeof x === 'number').map((x) => (x === OLD_ITEM_AT ? ITEM_AT : x));
    t.claims = sortClaims(c);
  }
  t.period = isValidDay(r.period) ? r.period : '';
  if (Array.isArray(r.adFrozen)) t.adFrozen = sortDays((r.adFrozen as string[]).filter((d) => t.frozen.includes(d)));
  return t;
}

/** Слияние устройств (берём лучшее): пройденное, замороженное и полученные награды — объединение, серия — максимум. */
export function mergeTrail(a: TrailState, b: TrailState): TrailState {
  const done = sortDays([...a.done, ...b.done]);
  const doneSet = new Set(done);
  const claims: Record<string, number[]> = { ...a.claims };
  for (const [k, v] of Object.entries(b.claims)) claims[k] = [...(claims[k] ?? []), ...v.map((x) => (x === OLD_ITEM_AT ? ITEM_AT : x))];
  const frozen = sortDays([...a.frozen, ...b.frozen].filter((d) => !doneSet.has(d)));
  const adFrozen = sortDays([...a.adFrozen, ...b.adFrozen].filter((d) => frozen.includes(d)));
  return { done, frozen, best: Math.max(a.best, b.best), claims: sortClaims(claims), period: a.period > b.period ? a.period : b.period, adFrozen };
}

export const doneOn = (s: TrailState, day: string) => s.done.includes(day);

/**
 * Серия на сегодня: подряд пройденные дни, считая от сегодня (если пройден) или от вчера; замороженный день
 * не прибавляет, но и не рвёт серию. Дни позже today не учитываются (часы переводили вперёд).
 */
export function streakOf(s: TrailState, today: string): number {
  const done = new Set(s.done);
  const frozen = new Set(s.frozen);
  let d = done.has(today) ? today : addDays(today, -1);
  let n = 0;
  for (let guard = 0; guard < TRAIL_KEEP + 7; guard++) {
    if (done.has(d)) n++;
    else if (!frozen.has(d)) break;
    d = addDays(d, -1);
  }
  return n;
}

/** «Заморозка» доступна для пропущенного дня day: на этой неделе (пн–вс) её ещё не было (заморозка за ролик не в счёт). */
export function freezeAvailable(s: TrailState, day: string): boolean {
  const week = mondayOf(day);
  return !s.frozen.some((f) => mondayOf(f) === week && !s.adFrozen.includes(f));
}

/**
 * Заморозка за ролик: какой пропущенный день периода закрыть снежинкой. Последний пропуск до сегодня, если его
 * заморозка продлевает серию (иначе снежинка ничего не даёт — не предлагаем); не больше perPeriod за период.
 */
export function adFreezeCandidate(s: TrailState, today: string, perPeriod = 1): string | null {
  const start = periodStart(today);
  if (perPeriod <= 0 || s.adFrozen.filter((d) => periodStart(d) === start).length >= perPeriod) return null;
  const done = new Set(s.done);
  const frozen = new Set(s.frozen);
  for (let d = addDays(today, -1); d >= start; d = addDays(d, -1)) {
    if (done.has(d) || frozen.has(d)) continue;
    const after = adFreeze(s, d);
    return streakOf(after, today) > streakOf(s, today) ? d : null;
  }
  return null;
}

/** Закрыть пропущенный день снежинкой за ролик. */
export function adFreeze(s: TrailState, day: string): TrailState {
  if (s.done.includes(day) || s.frozen.includes(day)) return s;
  return { ...s, frozen: sortDays([...s.frozen, day]), adFrozen: sortDays([...s.adFrozen, day]) };
}

/**
 * Проверка при входе и перед прохождением: вчера пропущено, позавчера пройдено (серия жива), заморозка этой
 * недели не тронута — вчерашний день замораживается. Два пропуска подряд серию сбрасывают.
 */
export function syncTrail(s: TrailState, today: string): { state: TrailState; frozen: string | null } {
  const y = addDays(today, -1);
  const done = new Set(s.done);
  if (done.has(y) || s.frozen.includes(y) || !done.has(addDays(y, -1)) || !freezeAvailable(s, y)) return { state: s, frozen: null };
  return { state: { ...s, frozen: sortDays([...s.frozen, y]) }, frozen: y };
}

export interface TrailWin {
  state: TrailState;
  /** Серия после прохождения. */
  streak: number;
  /** День, закрытый заморозкой при этом прохождении (или null). */
  frozen: string | null;
  /** Свет за серию: +1 каждые 3 дня подряд. */
  streakLight: number;
  /** Начало периода и номер зажжённого фонаря в нём (1–14). */
  period: string;
  lantern: number;
  /** Пороги наград, достигнутые этим прохождением (уже отмечены полученными в state). */
  milestones: Milestone[];
}

/** Тропа сегодня пройдена. null — уже была пройдена сегодня (награда — только за первое прохождение дня). */
export function completeTrail(s0: TrailState, today: string): TrailWin | null {
  if (doneOn(s0, today)) return null;
  const { state: s, frozen } = syncTrail(s0, today);
  const state: TrailState = { ...s, done: sortDays([...s.done, today]), frozen: s.frozen.filter((d) => d !== today) };
  const streak = streakOf(state, today);
  state.best = Math.max(state.best, streak);
  const period = periodStart(today);
  const milestones = pendingMilestones(state, today);
  if (milestones.length) state.claims = sortClaims({ ...state.claims, [period]: [...(state.claims[period] ?? []), ...milestones] });
  return { state, streak, frozen, streakLight: streak % STREAK_LIGHT_EVERY === 0 ? 1 : 0, period, lantern: litCount(state, today), milestones };
}

/** Новый период: игрок впервые видит его (событие daily_period_start). Возвращает состояние с отметкой или null. */
export function enterPeriod(s: TrailState, today: string): TrailState | null {
  const p = periodStart(today);
  return s.period === p ? null : { ...s, period: p };
}

/**
 * Модель для экономики: сколько дней нужно игроку, проходящему тропу по шаблону недели (week[i] — пройден ли
 * i-й день недели, с понедельника), чтобы собрать коллекцию «Путник» (n вещей). null — за limit дней не собрать.
 */
export function daysToCollect(week: readonly boolean[], n: number, limit = 730): number | null {
  let s = defaultTrail();
  let got = 0;
  for (let k = 0; k < limit; k++) {
    const day = addDays(PERIOD_EPOCH, k);
    if (!week[k % 7]) continue;
    const r = completeTrail(s, day);
    if (!r) continue;
    s = r.state;
    for (const m of r.milestones) if (m === ITEM_AT || m === 14) got++;
    if (got >= n) return k + 1;
  }
  return null;
}
