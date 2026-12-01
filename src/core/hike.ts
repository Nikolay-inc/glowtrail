// «Ночной поход» (Р3б): испытание выходных — цепочка из 5 уровней, на весь поход 3 «огонька» (проигрыш или
// перезапуск уровня гасит один), награда за каждый этап — сразу. Огоньки кончились — поход окончен; продолжить с
// того же этапа с 1 огоньком можно один раз за выходные (за ролик; в вебе и без рекламы — за свет).
// Чистые функции без Phaser — покрыты тестами; запись и лог — src/meta.ts (hike*), окно — src/ui/hikePanel.ts.
//
// Награды не начисляются дважды: в истории (по выходным) помним, за сколько этапов уже выдано. Если часы
// переводили вперёд и обратно, у каждых выходных своя запись — повторить награду нельзя.

import { isValidDay } from './calendar';

export type HikeVariant = 'valley' | 'forest' | 'peaks';

export interface HikeState {
  /** Пятница выходных (id), '' — похода ещё не было. */
  weekend: string;
  /** Вариант цепочки (по дальнему открытому миру на старте похода); '' — ещё не начат. */
  variant: HikeVariant | '';
  /** Пройдено этапов (0–5). */
  stage: number;
  /** Огоньков осталось (0–3). */
  lights: number;
  /** Продолжение после погасших огоньков уже использовано в эти выходные. */
  continued: boolean;
  /** За сколько этапов выдана награда по выходным (последние HIKE_HISTORY). */
  paid: Record<string, number>;
}

export const HIKE_LIGHTS = 3;
export const HIKE_STAGE_COUNT = 5;
/** Сколько выходных помним в истории наград. */
export const HIKE_HISTORY = 12;
/** Продолжение за свет (веб, «Без рекламы», ролик выключен в Remote Config). */
export const HIKE_CONTINUE_LIGHT = 6;

/** Награды этапов 1–4: монеты (× глава), за 3-й — ещё свет; 5-й — сундук с вещью «Ночного похода». */
export const HIKE_REWARDS: readonly { coins: number; light: number; chest: boolean }[] = [
  { coins: 20, light: 0, chest: false },
  { coins: 30, light: 0, chest: false },
  { coins: 40, light: 1, chest: false },
  { coins: 60, light: 0, chest: false },
  { coins: 0, light: 0, chest: true },
];

export const defaultHike = (): HikeState => ({ weekend: '', variant: '', stage: 0, lights: HIKE_LIGHTS, continued: false, paid: {} });

const VARIANTS: readonly string[] = ['valley', 'forest', 'peaks'];
const int = (v: unknown, lo: number, hi: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : def);

function trimPaid(paid: Record<string, number>): Record<string, number> {
  const keys = Object.keys(paid).filter(isValidDay).sort().slice(-HIKE_HISTORY);
  return Object.fromEntries(keys.map((k) => [k, Math.min(HIKE_STAGE_COUNT, Math.max(0, Math.floor(paid[k])))]));
}

export function normalizeHike(raw: unknown): HikeState {
  const h = defaultHike();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return h;
  const r = raw as Record<string, unknown>;
  if (isValidDay(r.weekend)) h.weekend = r.weekend;
  if (typeof r.variant === 'string' && VARIANTS.includes(r.variant)) h.variant = r.variant as HikeVariant;
  h.stage = int(r.stage, 0, HIKE_STAGE_COUNT, 0);
  h.lights = int(r.lights, 0, HIKE_LIGHTS, HIKE_LIGHTS);
  h.continued = r.continued === true;
  if (typeof r.paid === 'object' && r.paid !== null && !Array.isArray(r.paid)) {
    const p: Record<string, number> = {};
    for (const [k, v] of Object.entries(r.paid)) if (typeof v === 'number' && Number.isFinite(v)) p[k] = v;
    h.paid = trimPaid(p);
  }
  return h;
}

/** Слияние устройств: поход более поздних выходных; в одни выходные — дальше прошедший (потом — больше огоньков); выданные награды — максимум. */
export function mergeHike(a: HikeState, b: HikeState): HikeState {
  const paid: Record<string, number> = { ...b.paid };
  for (const [k, v] of Object.entries(a.paid)) paid[k] = Math.max(paid[k] ?? 0, v);
  let base: HikeState;
  if (a.weekend !== b.weekend) base = a.weekend > b.weekend ? a : b;
  else base = a.stage !== b.stage ? (a.stage > b.stage ? a : b) : a.lights >= b.lights ? a : b;
  return { ...base, variant: base.variant || (a.weekend === b.weekend ? a.variant || b.variant : ''), paid: trimPaid(paid) };
}

/** Состояние на эти выходные: другие выходные — новый поход (выданные награды этих выходных помним). */
export function hikeFor(s: HikeState, weekend: string): HikeState {
  if (s.weekend === weekend) return s;
  return { ...defaultHike(), weekend, paid: s.paid, stage: 0 };
}

export const paidFor = (s: HikeState, weekend: string) => s.paid[weekend] ?? 0;
/** Огоньки кончились, а поход не пройден. */
export const hikeOver = (s: HikeState) => s.lights <= 0 && s.stage < HIKE_STAGE_COUNT;
export const hikeComplete = (s: HikeState) => s.stage >= HIKE_STAGE_COUNT;
/** Можно продолжить (огоньки погасли, продолжения в эти выходные ещё не было). */
export const canContinue = (s: HikeState) => hikeOver(s) && !s.continued;

/** Начать поход (или продолжить начатый): вариант фиксируется на все выходные. */
export function startHike(s0: HikeState, weekend: string, variant: HikeVariant): HikeState {
  const s = hikeFor(s0, weekend);
  return s.variant ? s : { ...s, variant };
}

export interface StageWin {
  state: HikeState;
  /** Награда за этот этап (null — уже была выдана раньше в эти выходные). */
  reward: (typeof HIKE_REWARDS)[number] | null;
}

/** Этап stage (1–5) пройден. null — не тот этап (уже пройден или поход окончен). */
export function winStage(s: HikeState, stage: number): StageWin | null {
  if (stage !== s.stage + 1 || hikeOver(s) || stage > HIKE_STAGE_COUNT) return null;
  const was = paidFor(s, s.weekend);
  const state: HikeState = { ...s, stage, paid: trimPaid({ ...s.paid, [s.weekend]: Math.max(was, stage) }) };
  return { state, reward: stage > was ? HIKE_REWARDS[stage - 1] : null };
}

/** Проигрыш или перезапуск уровня: гаснет огонёк. */
export function loseLight(s: HikeState): HikeState {
  if (s.lights <= 0 || hikeComplete(s)) return s;
  return { ...s, lights: s.lights - 1 };
}

/** Продолжить с того же этапа с одним огоньком (один раз за выходные). null — нельзя. */
export function continueHike(s: HikeState): HikeState | null {
  if (!canContinue(s)) return null;
  return { ...s, lights: 1, continued: true };
}
