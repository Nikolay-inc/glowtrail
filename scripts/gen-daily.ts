// npm run gen-daily — собирает пачки уровней «Ежедневной тропы» (120 дней × 3 варианта) и «Ночного похода»
// (26 выходных × 5 этапов × 3 варианта) в src/levels/daily/<вариант>.json и src/levels/hike/<вариант>.json.
// Уровень каждого слота генерируется детерминированно от своего зерна («daily:forest:17»), поэтому пачку можно
// собирать по частям и параллельно, а результат один и тот же. Готовые слоты складываются в generated/packs/
// (в git не идёт) — повторный запуск продолжает с места остановки. Когда все слоты пачки готовы, она пишется в src/levels.
// Пачки в игре — готовые JSON: правка генератора уже выданные уровни не меняет (перегенерировать — только этим скриптом).
//
//   npm run gen-daily                                 — все пачки по очереди
//   npm run gen-daily -- --pack daily --variant peaks — одна пачка
//   npm run gen-daily -- --pack hike --variant forest --from 0 --to 12   — часть слотов (для параллельного запуска)
//   npm run gen-daily -- --assemble                   — только собрать готовые части в src/levels
//
// Требования (src/levels/packs.ts): тропа — рейтинг 2,5–4,5, решений ≥ 6, минимум ходов ≤ 12, 2★ < 3★;
// поход — рейтинг этапов растёт ~3 → ~6 (±0,6 от цели этапа, строго выше предыдущего), решений ≥ 4.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DEFAULT_FILTER, featuresOf, generateOne, mulberry32, type Candidate, type GenFeature } from '../src/core/generator';
import { parseLevel } from '../src/core/level';
import { easeDeck } from '../src/core/solver';
import type { GoalType, LevelData } from '../src/core/types';
import { DAILY_DAYS, DAILY_RULES, HIKE_RULES, HIKE_STAGES, HIKE_WEEKENDS, PACK_FEATURES, VARIANTS, type Variant } from '../src/levels/packs';

type Pack = 'daily' | 'hike';
interface Profile {
  size: string;
  features: GenFeature[];
  goal?: GoalType;
  reserve: [number, number];
}

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

// Наборы элементов по вариантам: перебираются по кругу (день 0 — первый набор, день 1 — второй…), чтобы недели
// не были однообразными. Новый элемент генератор требует «нужным» (без него уровень решается иначе).
const P = (size: string, features: GenFeature[], reserve: [number, number] = [3, 6], goal?: GoalType): Profile => ({ size, features, reserve, goal });
const DAILY_PROFILES: Record<Variant, Profile[]> = {
  valley: [
    P('5x6', ['lantern', 'rock', 'firefly']),
    P('5x7', ['lantern', 'rock', 'water']),
    P('5x6', ['lantern', 'rock']),
    P('5x7', ['lantern', 'water', 'firefly']),
    P('5x7', ['rock', 'firefly', 'lantern']),
    P('6x7', ['lantern', 'rock', 'water', 'firefly'], [3, 5]),
    P('5x7', ['rock', 'water']), // при повороте «Г» на 5x6 с водой почти нет уровней с 6+ решениями
  ],
  forest: [
    P('5x7', ['ring', 'rock', 'lantern']),
    P('5x6', ['fog', 'rock', 'lantern']),
    P('5x6', ['shadow', 'rock', 'lantern']),
    P('5x6', ['rock', 'lantern'], [3, 6], 'escape'),
    P('5x7', ['ring', 'lantern', 'firefly']),
    P('5x7', ['fog', 'rock', 'water']),
    P('5x7', ['shadow', 'rock', 'firefly']),
  ],
  peaks: [
    P('5x6', ['ice', 'rock', 'lantern']),
    P('5x6', ['drift', 'lantern', 'rock']),
    P('5x7', ['wind', 'rock', 'lantern']),
    // Сигнальные огни с поворотом «Г» почти не дают 6+ решений — в тропе их нет, они остаются в походе.
    P('5x7', ['ice', 'rock', 'firefly']),
    P('5x7', ['ice', 'lantern', 'firefly']),
    P('5x7', ['wind', 'rock', 'firefly']),
    P('5x7', ['ice', 'drift', 'lantern']),
  ],
};
// Поход: на этап — свой размер и запас (дальше — больше поле и меньше запас), элементы — по кругу по выходным.
// С поворотом «Г» (две клетки за плитку) на 5x7 рейтинг 5–6 почти не встречается — последние этапы на столбец шире.
const HIKE_SIZES = ['5x6', '5x6', '5x7', '6x7', '6x7'];
const HIKE_RESERVE: [number, number][] = [
  [3, 6],
  [2, 4],
  [2, 3],
  [1, 3],
  [1, 2],
];
const HIKE_SETS: Record<Variant, { features: GenFeature[]; goal?: GoalType }[]> = {
  valley: [
    { features: ['lantern', 'rock', 'water'] },
    { features: ['jump', 'rock', 'lantern'] },
    { features: ['turnbridge', 'rock', 'lantern'] },
    { features: ['fade', 'rock'] },
    { features: ['lantern', 'rock', 'firefly'] },
    { features: ['jump', 'rock', 'firefly'] },
  ],
  forest: [
    { features: ['ring', 'rock', 'lantern'] },
    { features: ['fog', 'rock', 'lantern'] },
    { features: ['shadow', 'rock', 'lantern'] },
    { features: ['rock', 'lantern'], goal: 'escape' },
    { features: ['ring', 'rock', 'firefly'] },
    { features: ['fog', 'rock', 'water'] },
  ],
  peaks: [
    { features: ['ice', 'rock', 'lantern'] },
    { features: ['drift', 'lantern', 'rock'] },
    { features: ['wind', 'rock', 'lantern'] },
    { features: ['rock', 'lantern'], goal: 'signals' },
    { features: ['ice', 'rock', 'firefly'] },
    { features: ['wind', 'rock'] },
  ],
};

/** Цель рейтинга дня тропы — «волна» по неделе: 2,8 … 4,2. */
const DAILY_TARGETS = [2.9, 3.3, 3.7, 4.1, 3.1, 3.5, 3.9];

function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0 || 1;
}

const allowedFeatures = (pack: Pack, v: Variant, c: Candidate) => {
  const a = PACK_FEATURES[pack][v];
  const lv = parseLevel(c.data);
  return a.goals.includes(lv.goal) && featuresOf(lv).every((f) => a.features.includes(f));
};

/** Звёзды различаются, светлячков можно собрать без «отложить» (генератор проверил), рейтинг и длина — по правилам. */
function okDaily(c: Candidate): boolean {
  const m = c.metrics;
  return m.rating >= DAILY_RULES.minRating && m.rating <= DAILY_RULES.maxRating && m.roads >= DAILY_RULES.minRoads && m.minTiles <= DAILY_RULES.maxMinTiles && c.data.stars.two < c.data.stars.three;
}

function finish(c: Candidate, id: string, withEase: boolean): LevelData {
  const d = c.data;
  const data: LevelData = { id, name: id, grid: d.grid, startDir: d.startDir, deck: d.deck, stars: d.stars };
  if (d.goal && d.goal !== 'classic') data.goal = d.goal;
  if (d.fog) data.fog = true;
  if (d.shadow) data.shadow = d.shadow;
  const level = parseLevel(data);
  if (withEase) {
    const one = easeDeck(level, 1);
    data.easeDecks = [one, easeDeck(level, 1, one)];
  }
  data.metrics = c.metrics;
  return data;
}

/** Уровень тропы на день i варианта v. */
function genDaily(v: Variant, i: number, salt = 0): LevelData {
  const prof = DAILY_PROFILES[v][i % DAILY_PROFILES[v].length];
  const target = DAILY_TARGETS[i % DAILY_TARGETS.length];
  const [w, h] = prof.size.split('x').map(Number);
  const r = mulberry32(seedOf(`daily:${v}:${i}${salt ? `:${salt}` : ''}`));
  let fallback: Candidate | null = null;
  let good = 0;
  for (let tries = 0; tries < 200_000; tries++) {
    const c = generateOne(r, { width: w, height: h, features: prof.features, reserve: prof.reserve, goal: prof.goal }, { ...DEFAULT_FILTER, minRoads: DAILY_RULES.minRoads, maxRating: DAILY_RULES.maxRating });
    if (typeof c === 'string' || !okDaily(c) || !allowedFeatures('daily', v, c)) continue;
    good++;
    if (Math.abs(c.metrics.rating - target) <= 0.4) return finish(c, `daily-${v}-${String(i + 1).padStart(3, '0')}`, true);
    if (!fallback || Math.abs(c.metrics.rating - target) < Math.abs(fallback.metrics.rating - target)) fallback = c;
    if (good >= 12 && fallback) return finish(fallback, `daily-${v}-${String(i + 1).padStart(3, '0')}`, true);
  }
  // Годных меньше 12 — берём ближайший к цели из найденных.
  if (fallback) return finish(fallback, `daily-${v}-${String(i + 1).padStart(3, '0')}`, true);
  // Ни одного годного за все попытки — то же поле с другим зерном.
  if (salt < 5) return genDaily(v, i, salt + 1);
  throw new Error(`Не удалось сгенерировать daily ${v} ${i}`);
}

/** Цепочка похода на выходные k: 5 этапов, рейтинг строго растёт. */
function genHike(v: Variant, k: number): LevelData[] {
  const set = HIKE_SETS[v][k % HIKE_SETS[v].length];
  // Этапы — с разными наборами: этап s берёт набор (k + s) по кругу, чтобы цепочка была разнообразной.
  const out: LevelData[] = [];
  let prev = 0;
  for (let s = 0; s < HIKE_STAGES; s++) {
    const [w, h] = HIKE_SIZES[s].split('x').map(Number);
    const target = HIKE_RULES.targets[s];
    const r = mulberry32(seedOf(`hike:${v}:${k}:${s}`));
    let best: Candidate | null = null;
    let good = 0;
    // Набор элементов этапа: (k + s) по кругу; если подходящий уровень долго не находится — следующий набор
    // (счётчик попыток, а не время: результат не зависит от скорости машины).
    let rot = 0;
    let since = 0;
    for (let tries = 0; tries < 400_000; tries++) {
      if (++since > 200) {
        rot++;
        since = 0;
      }
      const st = s === 0 && rot === 0 ? set : HIKE_SETS[v][(k + s + rot) % HIKE_SETS[v].length];
      const c = generateOne(r, { width: w, height: h, features: st.features, reserve: HIKE_RESERVE[s], goal: st.goal }, { ...DEFAULT_FILTER, minRoads: HIKE_RULES.minRoads });
      if (typeof c === 'string' || !allowedFeatures('hike', v, c)) continue;
      const m = c.metrics;
      if (m.roads < HIKE_RULES.minRoads || c.data.stars.two >= c.data.stars.three) continue;
      if (Math.abs(m.rating - target) > HIKE_RULES.tolerance || m.rating <= prev + 0.2) continue;
      good++;
      if (!best || Math.abs(m.rating - target) < Math.abs(best.metrics.rating - target)) best = c;
      if (Math.abs(m.rating - target) <= 0.3 || good >= 2) break;
    }
    if (!best) throw new Error(`Не удалось сгенерировать hike ${v} ${k} этап ${s + 1}`);
    prev = best.metrics.rating;
    if (process.env.GEN_DEBUG) console.log(`  этап ${s + 1}: ${best.metrics.rating} (${best.size}, ${best.features.join("+")})`);
    out.push(finish(best, `hike-${v}-${String(k + 1).padStart(2, '0')}-${s + 1}`, false));
  }
  return out;
}

// ---------------------------------------------------------------------------

const PARTS = 'generated/packs';
mkdirSync(PARTS, { recursive: true });
const partFile = (pack: Pack, v: Variant) => `${PARTS}/${pack}-${v}.${process.pid}.json`;
type Slots = Record<string, LevelData | LevelData[]>;

function readParts(pack: Pack, v: Variant): Slots {
  const out: Slots = {};
  for (const f of readdirSync(PARTS).filter((x) => x.startsWith(`${pack}-${v}.`))) Object.assign(out, JSON.parse(readFileSync(`${PARTS}/${f}`, 'utf8')) as Slots);
  return out;
}

function assemble(pack: Pack, v: Variant): boolean {
  const slots = readParts(pack, v);
  const n = pack === 'daily' ? DAILY_DAYS : HIKE_WEEKENDS;
  const missing = Array.from({ length: n }, (_, i) => i).filter((i) => !slots[i]);
  if (missing.length) {
    console.log(`${pack}/${v}: готово ${n - missing.length} из ${n}`);
    return false;
  }
  const dir = `src/levels/${pack}`;
  mkdirSync(dir, { recursive: true });
  const items = Array.from({ length: n }, (_, i) => slots[i]);
  // Один и тот же уровень дважды в пачке — ошибка (зерна разные, но проверим).
  // У тропы на малом поле изредка совпадают два дня — более поздний день генерируется заново с другим зерном
  // (порядок сборки постоянный, так что результат воспроизводится).
  const grids = new Set<string>();
  const keyOf = (it: LevelData) => it.grid.join('/') + it.deck.join(',');
  items.forEach((slot, i) => {
    for (const it of [slot].flat()) {
      if (!grids.has(keyOf(it))) {
        grids.add(keyOf(it));
        continue;
      }
      if (pack !== 'daily') throw new Error(`${pack}/${v}: повтор уровня ${it.id}`);
      let salt = 1;
      let next = genDaily(v, i, salt);
      while (grids.has(keyOf(next))) next = genDaily(v, i, ++salt);
      console.log(`${pack}/${v}: день ${i + 1} совпал с более ранним — заново (зерно ${salt})`);
      items[i] = next;
      grids.add(keyOf(next));
    }
  });
  const body = pack === 'daily' ? { variant: v, levels: items } : { variant: v, chains: items };
  writeFileSync(`${dir}/${v}.json`, JSON.stringify(body) + '\n');
  console.log(`${pack}/${v}: записано в ${dir}/${v}.json`);
  return true;
}

const packs: Pack[] = arg('pack') ? [arg('pack') as Pack] : ['daily', 'hike'];
const variants: Variant[] = arg('variant') ? [arg('variant') as Variant] : [...VARIANTS];

if (process.argv.includes('--assemble')) {
  for (const p of packs) for (const v of variants) assemble(p, v);
} else {
  for (const pack of packs) {
    for (const v of variants) {
      const n = pack === 'daily' ? DAILY_DAYS : HIKE_WEEKENDS;
      const from = Number(arg('from') ?? 0);
      const to = Math.min(n, Number(arg('to') ?? n));
      const have = readParts(pack, v);
      const mine: Slots = existsSync(partFile(pack, v)) ? (JSON.parse(readFileSync(partFile(pack, v), 'utf8')) as Slots) : {};
      const t0 = performance.now();
      for (let i = from; i < to; i++) {
        if (have[i]) continue;
        const t1 = performance.now();
        mine[i] = pack === 'daily' ? genDaily(v, i) : genHike(v, i);
        writeFileSync(partFile(pack, v), JSON.stringify(mine));
        const m = pack === 'daily' ? [(mine[i] as LevelData).metrics!.rating] : (mine[i] as LevelData[]).map((l) => l.metrics!.rating);
        console.log(`${pack}/${v} #${i + 1}: рейтинг ${m.map((x) => x.toFixed(1)).join(' → ')} за ${Math.round((performance.now() - t1) / 1000)} с`);
      }
      console.log(`${pack}/${v} ${from}–${to}: ${Math.round((performance.now() - t0) / 1000)} с`);
      assemble(pack, v);
    }
  }
}
