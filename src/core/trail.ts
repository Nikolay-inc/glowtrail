// «Ежедневная тропа» (Р3б): один уровень в день, серия дней подряд, бесплатная «заморозка» раз в неделю, награды
// серии (каждые 3 дня — свет, каждые 7 — вещь коллекции «Путник»). Чистые функции без Phaser — покрыты тестами;
// запись в сохранение и лог — src/meta.ts (trail*), окно — src/ui/trailPanel.ts.
//
// Серия считается из множества пройденных дней (и замороженных), а не хранится счётчиком: так слияние двух
// устройств — просто объединение, а перевод часов не ломает серию. Дни «из будущего» (часы переводили вперёд)
// в серии и календаре не учитываются, пока не наступят; пройти один и тот же день дважды нельзя.

import { addDays, isValidDay, mondayOf } from './calendar';

export interface TrailState {
  /** Пройденные дни (YYYY-MM-DD), по возрастанию. */
  done: string[];
  /** Пропущенные дни, закрытые «заморозкой» (снежинка в календаре). */
  frozen: string[];
  /** Лучшая серия. */
  best: number;
}

export const defaultTrail = (): TrailState => ({ done: [], frozen: [], best: 0 });

/** Сколько дней помним (календарь показывает месяц, серия длиннее — уже в best). */
export const TRAIL_KEEP = 400;
/** Награды серии: свет каждые 3 дня подряд, вещь «Путника» — каждые 7. */
export const STREAK_LIGHT_EVERY = 3;
export const STREAK_ITEM_EVERY = 7;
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
  return t;
}

/** Слияние устройств: пройденное и замороженное — объединение, лучшая серия — максимум. */
export function mergeTrail(a: TrailState, b: TrailState): TrailState {
  const done = sortDays([...a.done, ...b.done]);
  const doneSet = new Set(done);
  return { done, frozen: sortDays([...a.frozen, ...b.frozen].filter((d) => !doneSet.has(d))), best: Math.max(a.best, b.best) };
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

/** «Заморозка» доступна для пропущенного дня day: на этой неделе (пн–вс) её ещё не было. */
export function freezeAvailable(s: TrailState, day: string): boolean {
  const week = mondayOf(day);
  return !s.frozen.some((f) => mondayOf(f) === week);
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
  /** Награды серии: +свет (каждые 3 дня) и вещь (каждые 7 дней). */
  streakLight: number;
  streakItem: boolean;
}

/** Тропа сегодня пройдена. null — уже была пройдена сегодня (награда — только за первое прохождение дня). */
export function completeTrail(s0: TrailState, today: string): TrailWin | null {
  if (doneOn(s0, today)) return null;
  const { state: s, frozen } = syncTrail(s0, today);
  const state = { ...s, done: sortDays([...s.done, today]), frozen: s.frozen.filter((d) => d !== today) };
  const streak = streakOf(state, today);
  state.best = Math.max(state.best, streak);
  return { state, streak, frozen, streakLight: streak % STREAK_LIGHT_EVERY === 0 ? 1 : 0, streakItem: streak % STREAK_ITEM_EVERY === 0 };
}

/** Сколько дней серии до следующей вещи (1–7). */
export const daysToItem = (streak: number) => STREAK_ITEM_EVERY - (streak % STREAK_ITEM_EVERY);
