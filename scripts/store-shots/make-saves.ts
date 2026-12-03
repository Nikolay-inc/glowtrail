// Сохранения для кадров стора (npm run store-shots): правдоподобный игрок на разных этапах игры.
// Пишет scripts/store-shots/<кадр>.json — формат SaveService (версия SAVE_VERSION, ключ glowtrail.save).
// Монеты и свет считаются настоящими правилами экономики: победы (applyWin), восстановление и улучшение построек,
// улицы, украшения и вещи — по ценам игры; чего не хватает — добирается «наградой дня и заданиями»
// (монеты и свет сверх уровней), так что балансы не уходят в минус. Даты (награда дня, день игры) скрипт кадров
// ставит на сегодня сам — здесь их нет.
//
// Запуск: npx vite-node scripts/store-shots/make-saves.ts (после изменения экономики или уровней).

import { writeFileSync } from 'node:fs';
import { applyWin, buyItem, coins, equip, itemCost, lightBalance, nextLevelCost, restore, upgradeBuilding, type Economy } from '../../src/core/economy';
import { decorCost, earnChallenge, freeBloom, placeDecor, streetNextPrice, upgradeStreet } from '../../src/core/village';
import { costOf, decorVariants, DISTRICT_BUILDINGS, DECOR_SLOTS, type DistrictId } from '../../src/core/villageData';
import { grantItem, itemById, type WardrobeState } from '../../src/core/wardrobe';
import { LEVELS, isChallenge } from '../../src/levels/index';
import { ALL_RULES } from '../../src/tutorial';
import { emptySave, type SaveData } from '../../src/save/SaveService';

const OUT = 'scripts/store-shots';

/** Звёзды по уровням: в основном 3, иногда 2, изредка 1 — детерминированно от номера. */
const starsOf = (num: number) => ([7, 13, 22, 31, 44, 53, 67, 78].includes(num) ? 2 : num % 29 === 0 ? 1 : 3);

/** Подсказки и карточки, которые игрок уже видел: на кадре не должно быть окон обучения поверх игры. */
const TIPS = ['intro:currency', 'undo', 'hint', 'restart', 'stash', 'turn', 'turn_shape', 'rock', 'water', 'lantern', 'side_entry', 'drag', 'turnbridge', 'fade', 'ice', 'drift', 'wind', 'signals', 'trail', 'hike', ...ALL_RULES.map((r) => `rule:${r}`)];

interface Spec {
  /** Сколько уровней пройдено по порядку (следующий — текущий). */
  passed: number;
  /** Постройки по районам: id → уровень (по порядку восстановления). */
  buildings?: Record<string, number>;
  streets?: Record<string, number>;
  /** Украшения: район → номера слотов (вариант — по кругу). */
  decor?: Partial<Record<DistrictId, number[]>>;
  /** Купленные вещи (за монеты/свет) и полученные наградами. */
  buy?: string[];
  gifts?: string[];
  look?: Partial<Record<string, string | number>>;
  /** Сколько монет оставить «на руках» и сколько света как минимум (свет сверх уровней — задания и уют). */
  coins: number;
  light?: number;
  upgrades?: Partial<Economy['upgrades']>;
}

function make(spec: Spec): SaveData {
  const save = emptySave();
  const p = save.progress;
  const pr = save.profile;
  pr.playerId = '00000000-0000-4000-8000-000000000000';
  pr.createdAt = '2026-11-01T18:00:00.000Z';
  pr.tutorialDone = true;
  pr.nameAsked = true;
  pr.authPrompted = true;
  pr.tipsSeen = [...TIPS];
  pr.dayStreak = 6;
  pr.bestDayStreak = 9;
  pr.hintsUsed = Math.round(spec.passed / 6);
  p.analytics = 'no';
  p.privacyAsked = true;
  p.reminder = 'off';
  p.worlds = ['valley', ...(spec.passed >= 30 ? ['forest'] : []), ...(spec.passed >= 60 ? ['peaks'] : [])];
  let e = save.economy;
  const best = { stars: p.stars, fireflies: p.fireflies };
  for (const l of LEVELS.slice(0, spec.passed)) {
    const s = starsOf(l.num);
    p.stars[l.id] = s;
    p.attempts[l.id] = s === 3 ? 1 + (l.num % 3 === 0 ? 1 : 0) : 2 + (l.num % 2);
    p.unlocked.push(l.id);
    if (l.fireflies.length) p.fireflies[l.id] = l.num % 7 === 0 ? l.fireflies.length - 1 : l.fireflies.length;
    e = applyWin(e, l.id, s, p.fireflies[l.id] ?? 0).economy;
  }
  const next = LEVELS[spec.passed];
  if (next) {
    p.unlocked.push(next.id);
    p.attempts[next.id] = 1;
  }
  const open: DistrictId[] = ['valley', ...(spec.passed >= 30 ? (['forest'] as const) : []), ...(spec.passed >= 60 ? (['mountain'] as const) : [])];
  // Добрать монеты/свет «наградами дня и заданиями», если на покупку не хватает.
  const topCoins = (need: number) => {
    if (coins(e) < need) e = { ...e, coinsEarned: e.coinsEarned + need - coins(e) };
  };
  const light = () => lightBalance(e, best);
  const topLight = (need: number) => {
    if (light() < need) e = { ...e, lightBonus: e.lightBonus + need - light() };
  };
  const ok = <T>(r: T | string, what: string): T => {
    if (typeof r === 'string') throw new Error(`${what}: ${r}`);
    return r;
  };
  // Постройки по порядку района: восстановить (свет), улучшить (монеты), расцвет (монеты и свет).
  for (const d of open) {
    for (const id of DISTRICT_BUILDINGS[d]) {
      const lv = spec.buildings?.[id] ?? 0;
      if (lv < 1) continue;
      topLight(costOf(id, 1).light);
      e = ok(restore(e, id, light()), `restore ${id}`).economy;
      for (let k = 2; k <= lv; k++) {
        const c = nextLevelCost(e, id);
        topCoins(c?.coins ?? 0);
        topLight(c?.light ?? 0);
        e = ok(upgradeBuilding(e, id, light()), `upgrade ${id}`);
      }
    }
  }
  // Награды испытаний (шаг улицы) и бесплатный расцвет — как после победы на испытании.
  for (const l of LEVELS.slice(0, spec.passed)) {
    if (!isChallenge(l)) continue;
    const g = earnChallenge(e, l.id, open);
    if (g) e = g.economy;
    const cand = Object.entries(e.buildings).find(([, v]) => v === 2)?.[0];
    if (cand) {
      const r = freeBloom(e, cand);
      if (typeof r !== 'string') e = r;
    }
  }
  for (const [k, step] of Object.entries(spec.streets ?? {})) {
    const [d, i] = k.split(':');
    while ((e.streets[k] ?? 0) < step) {
      topCoins(streetNextPrice(e, d as DistrictId, Number(i)) ?? 0);
      e = ok(upgradeStreet(e, d as DistrictId, Number(i)), `street ${k}`);
    }
  }
  for (const [d, slots] of Object.entries(spec.decor ?? {}) as [DistrictId, number[]][]) {
    for (const s of slots) {
      if (s >= DECOR_SLOTS) continue;
      const v = (s * 3 + 1) % decorVariants(s);
      const c = decorCost(e, d, v);
      if (c.currency === 'coins') topCoins(c.amount);
      else topLight(c.amount);
      e = ok(placeDecor(e, d, s, v, light()), `decor ${d}:${s}`).economy;
    }
  }
  for (const id of spec.buy ?? []) {
    if (e.wardrobe.owned.includes(id)) continue;
    const c = itemCost(e, id);
    if (c.currency === 'coins') topCoins(c.amount);
    else topLight(c.amount);
    e = ok(buyItem(e, id, light()), `buy ${id}`);
  }
  let w: WardrobeState = e.wardrobe;
  for (const id of spec.gifts ?? []) if (itemById(id) && !w.owned.includes(id)) w = grantItem(w, id);
  e = { ...e, wardrobe: w };
  for (const [slot, v] of Object.entries(spec.look ?? {})) {
    if (slot === 'color') continue;
    e = equip(e, String(v), slot === 'outfit' ? Number(spec.look?.color ?? 0) : undefined);
  }
  e = { ...e, upgrades: { ...e.upgrades, ...spec.upgrades } };
  // Баланс «на руках»: лишнее — будто потрачено на подсказки и прокачку раньше.
  const extra = coins(e) - spec.coins;
  e = extra >= 0 ? { ...e, coinsSpent: e.coinsSpent + extra } : { ...e, coinsEarned: e.coinsEarned - extra };
  e = { ...e, hints: { ...e.hints, bank: 4 }, daily: { lastDay: '', streak: 5 } };
  topLight(spec.light ?? 24);
  save.economy = e;
  return save;
}

const VALLEY_ALL = Object.fromEntries(DISTRICT_BUILDINGS.valley.map((id) => [id, 1]));
const FOREST_ALL = Object.fromEntries(DISTRICT_BUILDINGS.forest.map((id) => [id, 1]));
const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

/** Игрок середины игры (лес пройден наполовину и больше) — деревня, гардероб. */
const village: Spec = {
  passed: 58,
  buildings: { ...VALLEY_ALL, well: 3, bakery: 2, workshop: 2, mill: 3, bridge: 2, garden: 3, chapel: 2, square: 2, lumo: 2, lighthouse: 2, ...FOREST_ALL, herbalist: 2, observatory: 2, 'owl-post': 1 },
  streets: { 'valley:0': 3, 'valley:1': 3, 'valley:2': 2, 'valley:3': 2, 'forest:0': 1 },
  decor: { valley: range(0, 24).filter((s) => s % 4 !== 3), forest: [0, 2, 4] },
  buy: ['hat-beret', 'outfit-robe', 'acc-scarf', 'pet-owlet', 'trail-stars', 'staff-star', 'face-glasses', 'lamp-flower', 'road-firefly', 'arch-moon'],
  gifts: ['hat-ushanka', 'outfit-sweater', 'face-blush', 'trail-snow', 'acc-satchel', 'pet-moth', 'face-freckles', 'arch-leaves', 'staff-crook'],
  look: { hat: 'hat-beret', outfit: 'outfit-robe', color: 1, staff: 'staff-star', accessory: 'acc-scarf', pet: 'pet-owlet', trail: 'trail-stars' },
  coins: 342,
  upgrades: { lantern: 1 },
};

const SAVES: Record<string, Spec> = {
  // 1) Долина: уровень 10 «Ночной лабиринт» (три фонаря, река) — пройдены 1–9.
  '01-valley': { passed: 9, buildings: { well: 1, bakery: 1 }, coins: 85 },
  // 2) Туманный лес: уровень 47 «Туманный брод» (кольца, туман) — пройдены 1–46.
  '02-forest': { ...village, passed: 46, buildings: { ...VALLEY_ALL, well: 2, mill: 2, garden: 2, herbalist: 1, observatory: 1 }, streets: { 'valley:0': 3, 'valley:1': 2, 'valley:2': 1 }, decor: { valley: range(0, 12) }, coins: 214 },
  // 3) Деревня — Долина отстроена, улицы и украшения.
  '03-village': village,
  // 4) Гардероб.
  '04-wardrobe': village,
  // 5) Карта мира: середина Долины (уровень 12) — до «Тропы дня» и «Ночного похода», на карте нет ни одного отсчёта.
  '05-map': { passed: 11, buildings: { well: 2, bakery: 1, workshop: 1 }, streets: { 'valley:0': 1 }, decor: { valley: [0, 2] }, buy: ['hat-brim', 'acc-scarf'], look: { hat: 'hat-brim', accessory: 'acc-scarf' }, coins: 96 },
  // 6) Ледяные вершины: уровень 90 «Вершина» (огни, лёд, ветер) — пройдены 1–89.
  '06-peaks': {
    ...village,
    passed: 89,
    buildings: { ...village.buildings, ...Object.fromEntries(DISTRICT_BUILDINGS.forest.map((id) => [id, 2])), mine: 2, forge: 2, 'cable-car': 1, 'crystal-cave': 1 },
    coins: 512,
  },
};

for (const [name, spec] of Object.entries(SAVES)) {
  const s = make(spec);
  writeFileSync(`${OUT}/${name}.json`, JSON.stringify(s, null, 1) + '\n');
  const e = s.economy;
  console.log(`✓ ${OUT}/${name}.json — пройдено ${spec.passed}, монеты ${coins(e)}, свет ${lightBalance(e, { stars: s.progress.stars, fireflies: s.progress.fireflies })}, построек ${Object.keys(e.buildings).length}, вещей ${e.wardrobe.owned.length}`);
}
