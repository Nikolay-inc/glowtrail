// Календарь режимов Р3б: местный день игрока (новый день — в полночь по местному времени), индекс дня тропы,
// окно «Ночного похода» (пятница 18:00 — воскресенье 23:59 по местному времени), время напоминания (19:00).
// Чистые функции без Phaser: часовой пояс можно передать явно (тесты), по умолчанию — пояс устройства.
// Дни — строки YYYY-MM-DD; арифметика дней — по календарю (UTC-полночь даты), поэтому переход на летнее/зимнее
// время не сдвигает и не удваивает день.

export interface LocalParts {
  y: number;
  m: number;
  d: number;
  h: number;
  min: number;
  s: number;
  /** День недели: 0 — воскресенье … 6 — суббота. */
  wd: number;
}

const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const formatters = new Map<string, Intl.DateTimeFormat>();

/** Местные дата и время момента t (в поясе tz или устройства). */
export function localParts(t: Date | number, tz?: string): LocalParts {
  const date = typeof t === 'number' ? new Date(t) : t;
  if (!tz) return { y: date.getFullYear(), m: date.getMonth() + 1, d: date.getDate(), h: date.getHours(), min: date.getMinutes(), s: date.getSeconds(), wd: date.getDay() };
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' });
    formatters.set(tz, f);
  }
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(date)) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute, s: +p.second, wd: WD[p.weekday] ?? 0 };
}

const pad = (n: number) => String(n).padStart(2, '0');
const fmt = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Местный день YYYY-MM-DD. */
export function dayOf(t: Date | number, tz?: string): string {
  const p = localParts(t, tz);
  return fmt(p.y, p.m, p.d);
}

/** Номер дня (дней с 1970-01-01) — для арифметики. */
export function dayNum(day: string): number {
  return Math.round(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86_400_000);
}

export function dayFromNum(n: number): string {
  const d = new Date(n * 86_400_000);
  return fmt(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export const addDays = (day: string, n: number) => dayFromNum(dayNum(day) + n);
export const daysBetween = (a: string, b: string) => dayNum(b) - dayNum(a);
/** День недели даты: 0 — воскресенье … 6 — суббота. */
export const weekdayOf = (day: string) => new Date(dayNum(day) * 86_400_000).getUTCDay();
/** Понедельник недели (ISO-неделя: понедельник — воскресенье). */
export const mondayOf = (day: string) => addDays(day, -((weekdayOf(day) + 6) % 7));
export const isValidDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dayFromNum(dayNum(s)) === s;

/**
 * Момент, когда в поясе tz на часах day h:min. Несуществующее время (перевод часов вперёд) — сдвигается
 * на час позже, повторяющееся (назад) — первое из двух.
 */
export function zonedTime(day: string, h: number, min: number, tz?: string): number {
  const [y, m, d] = [+day.slice(0, 4), +day.slice(5, 7), +day.slice(8, 10)];
  if (!tz) return new Date(y, m - 1, d, h, min, 0, 0).getTime();
  const want = Date.UTC(y, m - 1, d, h, min);
  let t = want;
  for (let i = 0; i < 3; i++) {
    const p = localParts(t, tz);
    const got = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    if (got === want) break;
    t += want - got;
  }
  return t;
}

/** Следующая местная полночь (начало следующего дня). */
export const nextMidnight = (t: Date | number, tz?: string) => zonedTime(addDays(dayOf(t, tz), 1), 0, 0, tz);

// ---------------------------------------------------------------------------
// «Ежедневная тропа»

/** Точка отсчёта пачки тропы: в этот день — уровень 1, дальше по кругу. */
export const DAILY_EPOCH = '2026-12-01';

export function dailyIndex(day: string, days: number): number {
  const n = dayNum(day) - dayNum(DAILY_EPOCH);
  return ((n % days) + days) % days;
}

/** Номер дня тропы для игрока и аналитики (1, 2, … с точки отсчёта; до неё — меньше 1). */
export const dailyNumber = (day: string) => dayNum(day) - dayNum(DAILY_EPOCH) + 1;

/** Напоминание о тропе — в 19:00 по местному времени. */
export const REMINDER_HOUR = 19;

/** Когда напомнить: сегодня в 19:00, если тропа не пройдена и 19:00 ещё впереди, иначе — завтра в 19:00. */
export function nextReminder(now: number, doneToday: boolean, tz?: string): number {
  const today = dayOf(now, tz);
  const at = zonedTime(today, REMINDER_HOUR, 0, tz);
  return !doneToday && now < at ? at : zonedTime(addDays(today, 1), REMINDER_HOUR, 0, tz);
}

// ---------------------------------------------------------------------------
// «Ночной поход»: пятница 18:00 — воскресенье 23:59 по местному времени

/** Точка отсчёта пачки похода (пятница): выходные этой пятницы — цепочка 1, дальше по кругу. */
export const HIKE_EPOCH = '2026-12-04';
export const HIKE_OPEN_HOUR = 18;

export interface HikeWindow {
  /** Поход идёт сейчас. */
  open: boolean;
  /** Пятница этих (или ближайших) выходных — id выходных. */
  weekend: string;
  /** Начало (пятница 18:00) и конец (понедельник 00:00) окна, мс. */
  opensAt: number;
  closesAt: number;
}

export function hikeWindow(now: Date | number, tz?: string): HikeWindow {
  const p = localParts(now, tz);
  const today = fmt(p.y, p.m, p.d);
  let friday: string;
  let open = true;
  if (p.wd === 5 && p.h >= HIKE_OPEN_HOUR) friday = today;
  else if (p.wd === 6) friday = addDays(today, -1);
  else if (p.wd === 0) friday = addDays(today, -2);
  else {
    open = false;
    friday = addDays(today, (5 - p.wd + 7) % 7);
  }
  return { open, weekend: friday, opensAt: zonedTime(friday, HIKE_OPEN_HOUR, 0, tz), closesAt: zonedTime(addDays(friday, 3), 0, 0, tz) };
}

export function hikeIndex(friday: string, weekends: number): number {
  const n = Math.floor((dayNum(friday) - dayNum(HIKE_EPOCH)) / 7);
  return ((n % weekends) + weekends) % weekends;
}

/** Обратный отсчёт «Д дн. ЧЧ:ММ» — части для текста таймера. */
export function countdown(ms: number): { days: number; hours: number; minutes: number } {
  const m = Math.max(0, Math.ceil(ms / 60_000));
  return { days: Math.floor(m / 1440), hours: Math.floor((m % 1440) / 60), minutes: m % 60 };
}
