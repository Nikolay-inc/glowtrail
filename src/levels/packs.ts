// Пачки уровней «Ежедневной тропы» и «Ночного похода» (Р3б): заранее сгенерированные и проверенные уровни
// (npm run gen-daily → src/levels/daily/<вариант>.json и src/levels/hike/<вариант>.json, npm run verify проверяет).
// У всех игроков в один день один и тот же уровень: день → индекс по дате (src/core/calendar.ts), по кругу;
// правка генератора пачку не меняет — она лежит в JSON. У каждого дня (и выходных) три варианта: только механики
// «Долины», «+ лес», «+ вершины»; игрок получает вариант самого дальнего открытого мира, если все механики уровня
// ему уже знакомы (иначе — вариант ближе).
// Пачки грузятся лениво (отдельные файлы сборки): в стартовый бандл они не попадают.

import type { GenFeature } from '../core/generator';
import { featuresOf } from '../core/generator';
import { parseLevel } from '../core/level';
import type { GoalType, Level, LevelData } from '../core/types';

export type Variant = 'valley' | 'forest' | 'peaks';
/** Варианты от ближнего к дальнему. */
export const VARIANTS: readonly Variant[] = ['valley', 'forest', 'peaks'];

/** Дней в пачке тропы (дальше — по кругу) и выходных в пачке похода. */
export const DAILY_DAYS = 120;
export const HIKE_WEEKENDS = 26;
export const HIKE_STAGES = 5;

/** Требования к уровню тропы: 2–4 минуты игры. */
export const DAILY_RULES = { minRating: 2.5, maxRating: 4.5, minRoads: 6, maxMinTiles: 12 } as const;
/** Поход: рейтинг этапов растёт от ~3 до ~6, на каждом этапе не меньше 4 решений. */
export const HIKE_RULES = { targets: [3, 3.75, 4.5, 5.25, 6], tolerance: 0.6, minRoads: 4 } as const;

/**
 * Что можно на уровнях варианта (verify и генератор). Тропа «Долины» открывается после уровня 12 — там только
 * то, что игрок уже видел к этому времени; поход открывается после 25 — в «Долине» уже прыжок, поворотный мост,
 * гаснущий фонарь.
 */
export const PACK_FEATURES: Record<'daily' | 'hike', Record<Variant, { features: GenFeature[]; goals: GoalType[] }>> = {
  daily: {
    valley: { features: ['lantern', 'rock', 'water', 'firefly'], goals: ['classic'] },
    forest: { features: ['lantern', 'rock', 'water', 'firefly', 'jump', 'turnbridge', 'fade', 'ring', 'fog', 'shadow'], goals: ['classic', 'escape'] },
    peaks: { features: ['lantern', 'rock', 'water', 'firefly', 'jump', 'ring', 'fog', 'ice', 'drift', 'wind'], goals: ['classic', 'signals'] },
  },
  hike: {
    valley: { features: ['lantern', 'rock', 'water', 'firefly', 'jump', 'turnbridge', 'fade'], goals: ['classic'] },
    forest: { features: ['lantern', 'rock', 'water', 'firefly', 'jump', 'turnbridge', 'fade', 'ring', 'fog', 'shadow'], goals: ['classic', 'escape'] },
    peaks: { features: ['lantern', 'rock', 'water', 'firefly', 'jump', 'ring', 'fog', 'ice', 'drift', 'wind'], goals: ['classic', 'signals'] },
  },
};

export interface DailyPack {
  variant: Variant;
  levels: LevelData[];
}
export interface HikePack {
  variant: Variant;
  /** Выходные → 5 этапов. */
  chains: LevelData[][];
}

const DAILY_FILES = import.meta.glob<DailyPack>('./daily/*.json', { import: 'default' });
const HIKE_FILES = import.meta.glob<HikePack>('./hike/*.json', { import: 'default' });

const dailyCache = new Map<Variant, DailyPack>();
const hikeCache = new Map<Variant, HikePack>();

/** Пачка тропы варианта (лениво; null — файла нет). */
export async function loadDailyPack(v: Variant): Promise<DailyPack | null> {
  if (dailyCache.has(v)) return dailyCache.get(v)!;
  const f = DAILY_FILES[`./daily/${v}.json`];
  if (!f) return null;
  const pack = await f();
  dailyCache.set(v, pack);
  return pack;
}

export async function loadHikePack(v: Variant): Promise<HikePack | null> {
  if (hikeCache.has(v)) return hikeCache.get(v)!;
  const f = HIKE_FILES[`./hike/${v}.json`];
  if (!f) return null;
  const pack = await f();
  hikeCache.set(v, pack);
  return pack;
}

/** Номер уровня для правил игры: вне обычной нумерации (без обучения, без бесплатных подсказок 1–4). */
export const PACK_LEVEL_NUM = 1000;

export const packLevel = (data: LevelData): Level => parseLevel(data, PACK_LEVEL_NUM);

/** Что игрок уже знает: признаки и цели пройденных уровней. */
export interface Known {
  features: ReadonlySet<GenFeature>;
  goals: ReadonlySet<GoalType>;
}

export function knownOf(won: readonly Level[]): Known {
  const features = new Set<GenFeature>();
  const goals = new Set<GoalType>(['classic']);
  for (const l of won) {
    for (const f of featuresOf(l)) features.add(f);
    goals.add(l.goal);
  }
  return { features, goals };
}

/** Все механики уровня знакомы игроку. */
export function familiar(level: Level, known: Known): boolean {
  return known.goals.has(level.goal) && featuresOf(level).every((f) => known.features.has(f));
}

/**
 * Вариант уровня для игрока: самый дальний открытый мир, все механики которого (на этом уровне или во всех этапах
 * похода) знакомы; «Долина» — всегда (её уровни из механик, которые уже видел любой, кому режим открыт).
 * open — открытые миры; levelsOf(v) — уровни варианта (у тропы — один, у похода — 5 этапов).
 */
export function pickVariant(open: ReadonlySet<Variant>, known: Known, levelsOf: (v: Variant) => Level[] | null): Variant {
  for (const v of [...VARIANTS].reverse()) {
    if (v === 'valley') return v;
    if (!open.has(v)) continue;
    const ls = levelsOf(v);
    if (ls && ls.length && ls.every((l) => familiar(l, known))) return v;
  }
  return 'valley';
}
