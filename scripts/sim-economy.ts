// npm run sim-economy — экономика на три главы для трёх профилей (слабый, средний, сильный), каждый без
// перепрохождений и с 15 минутами перепрохождений и заданий в день. Печатает таблицу цен, «когда что доступно»,
// где у среднего игрока «впритык» и сколько дней добирать; падает, если цели не выполнены:
//  - средний без перепрохождений: к концу каждой главы 85–90% построек района и их первых улучшений;
//  - слабый без перепрохождений: не меньше 80% к концу каждой главы;
//  - гардероб (части Lumo, куплено + награды) у среднего без перепрохождений: глава 1 — 3–4, глава 3 — 11–13
//    (зимняя коллекция добавила вещей), с 15 мин в день — заметно больше (1,4–2,4×); первая покупка вещи — в первые 20 минут;
//  - стили поля (фонари, дороги, арки; куплено + награды) у среднего без перепрохождений: глава 1 — 1–2, глава 3 — 5–6;
//  - свет не копится: у среднего в конце каждой главы ≤ 30 света (с перепрохождениями ≤ 60);
//  - «хвост» у среднего с 15 мин в день: все третьи уровни построек, все улицы и по украшению в каждом слоте —
//    не дольше 45 дней после главы 3;
//  - в первый час каждой главы новая цель не реже чем раз в 5 минут — у слабого и среднего;
//  - уровни экономика не блокирует (в модели уровень проходится всегда — проверяем, что все 90 пройдены);
//  - ролики (Р4, 0 / 2 / 5 в день) и стартовый набор ускоряют, но не ломают: цели выше считаются без роликов и покупок,
//    а «хвост» у среднего с 15 мин и 5 роликами в день — не меньше 14 дней;
//  - «смотрит все ролики» (сундуки, +1 свет, удвоения до лимита) — средний с 15 мин быстрее бесплатного на 25–35 %, никто не вдвое.
// Модель — src/core/economyModel.ts, цены — src/core/villageData.ts и wardrobe.ts (общие с игрой).

import ru from '../src/i18n/ru.json';
import { decorType } from '../src/core/villageData';
import { LEVELS } from '../src/levels/index';
import {
  ABILITY_ORDER,
  abilitiesTotal,
  abilityPrice,
  buildingCost,
  CHAPTERS,
  COZY_REWARDS,
  COZY_STEP,
  DAILY_QUESTS,
  DECOR_LIGHT,
  DECOR_PRICES,
  DECOR_SLOTS,
  DISTRICT_BUILDINGS,
  PROFILES,
  progressDays,
  adSpeedup,
  ALL_ADS_CAP,
  ALL_ADS_CHESTS,
  ALL_ADS_DOUBLES,
  ALL_ADS_SPEEDUP,
  priceTotals,
  REPLAY_COINS,
  SHOP_ITEMS,
  simulate3,
  STREET_PRICES,
  TRAIL_PROFILES,
  STREETS_PER_DISTRICT,
  WEEKLY_QUEST,
  wardrobeTotal,
  type ModelLevel,
  type SimResult,
} from '../src/core/economyModel';
import { CHEST_COINS, daysToCollect, ITEM_AT, MILESTONE_LIGHT } from '../src/core/trail';
import { TRAIL_ITEMS } from '../src/core/wardrobe';
import { CHEST_AD_COINS, CHEST_AD_LIGHT } from '../src/monetization/rules';

// Настоящие уровни: глава 1 — «Долина» (1–30), глава 2 — «Туманный лес» (31–60); глава 3 — по плану модели.
const ch1: ModelLevel[] = LEVELS.slice(0, 90).map((l) => ({ num: l.num, chapter: l.num <= 30 ? 1 : l.num <= 60 ? 2 : 3, rating: l.metrics?.rating ?? 3, fireflies: l.fireflies.length, infinite: l.tileSet !== null }));

// Названия — из русских текстов игры (i18n), а не внутренние id.
const RU = ru as Record<string, string>;
const tr = (key: string) => RU[key] ?? key;
const district = (d: string) => tr(`district.${d}`);
const building = (id: string) => tr(`building.${id}.name`);
const ABILITY: Record<string, string> = { stash: 'upgrade.stash.name', rotate: 'upgrade.rotate.name', lantern: 'upgrade.lantern.name' };
const COZY_WORD: Record<string, string> = { coins: 'монеты', light: 'свет', item: 'вещь', street: 'шаг улицы', chest: 'сундук' };
/** Цель симуляции («valley:well», «forest:3.2», «valley:2→1», «rotate→2», id вещи…) — по-человечески. */
function label(what: string): string {
  let m: RegExpMatchArray | null;
  if ((m = what.match(/^(\w+):(\d+)\.(\d+)$/))) {
    const type = decorType(+m[2] - 1);
    return `${district(m[1])}: ${tr(`decor.${type}`)} «${tr(`decor.${type}.${+m[3] - 1}`)}» (слот ${m[2]})`;
  }
  if ((m = what.match(/^(\w+):(\d+)→(\d+)$/))) return `${tr(`street.${m[1]}.${+m[2] - 1}`)} → шаг ${m[3]}`;
  if ((m = what.match(/^(\w+):([\w-]+?)(\+gift)?$/))) return `${district(m[1])}: ${building(m[2])}${m[3] ? ' (подарок за испытание)' : ''}`;
  if ((m = what.match(/^(\w+)→(\d+)$/))) return `${tr(ABILITY[m[1]] ?? m[1])} → ${m[2]}`;
  if ((m = what.match(/^cozy (\d+)$/))) return `награда уюта ${m[1]}`;
  if ((m = what.match(/^quest (\d+)$/))) return `задание жителя ${m[1]}`;
  if ((m = what.match(/^level (\d+)$/))) return `улучшить уровень ${m[1]}`;
  return RU[`item.${what}`] ?? what;
}

const row = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`;
const head = (cells: string[]) => `${row(cells)}\n${row(cells.map(() => '---'))}`;
const out: string[] = [];
const p = (s = '') => out.push(s);

// ---------------------------------------------------------------------------
// Цены

p('## Цены');
p();
p('### Постройки по уровням (свет / монеты)');
p();
for (const c of CHAPTERS) {
  p(`**Глава ${c.id} — ${district(c.district)}** (монеты × ${c.coinMult})`);
  p();
  p(head(['Постройка', 'Ур. 1 восстановить', 'Ур. 2 улучшить', 'Ур. 3 расцвет']));
  DISTRICT_BUILDINGS[c.district].forEach((id, i) => {
    const [a, b, d] = ([1, 2, 3] as const).map((n) => buildingCost(c.district, i, n));
    p(row([building(id), `${a.light} свет`, `${b.coins} мон.`, `${d.coins} мон. + ${d.light} свет`]));
  });
  p();
}
const totals = priceTotals();
p(head(['Глава', 'Ур. 1 (свет)', 'Ур. 2 (мон.)', 'Ур. 3 (мон. + свет)', `Украшения (${DECOR_SLOTS} слотов, все варианты: мон. + свет)`, `Улицы (${STREETS_PER_DISTRICT} × 3 шага, мон.)`]));
for (const x of totals) p(row([x.chapter, x.l1Light, x.l2Coins, `${x.l3Coins} + ${x.l3Light}`, `${x.decorCoins} + ${x.decorLight}`, x.streets]));
p();
p(`Украшения: вариант 1…5 слота — ${DECOR_PRICES.map((c, i) => (DECOR_LIGHT[i] ? `${DECOR_LIGHT[i]} свет` : `${c} мон.`)).join(' / ')} (монеты × глава, кроме первого), в слоте 3–5 вариантов, покупка один раз, смена бесплатно.`);
p(`Улицы: тропинка → гравий → брусчатка → мощёная с фонарями — ${STREET_PRICES.join(' / ')} мон. (× глава); шаг улицы — ещё и награда уюта и задания недели.`);
p(`Испытания (уровни 10, 20, 30 каждой главы): шаг улицы сразу и расцвет (3-й уровень) одной постройки на выбор — бесплатно; нет постройки на 2-м уровне — подарок ждёт.`);
p(`Улучшения способностей: ${ABILITY_ORDER.map((a) => `${tr(ABILITY[a.id])} ${a.level} — ${abilityPrice(a)}`).join(', ')} (всего ${abilitiesTotal()}).`);
const wt = wardrobeTotal();
const byR = (r: string, cur: string) => SHOP_ITEMS.filter((w) => w.rarity === r && w.currency === cur);
const fmtR = (r: string, cur: 'coins' | 'light') => {
  const l = byR(r, cur);
  return l.length ? `${l.length} шт. ${Math.min(...l.map((x) => x.amount))}–${Math.max(...l.map((x) => x.amount))} ${cur === 'light' ? 'света' : 'мон.'}` : '';
};
p(`Гардероб: обычные — ${fmtR('common', 'light')}; редкие — ${fmtR('rare', 'light')} и ${fmtR('rare', 'coins')}; эпические — ${fmtR('epic', 'coins')}; всего ${wt.light} света и ${wt.coins} мон. Остальные вещи — награды деревни, дня, заданий, сундуков, уюта; «особые» — Р4.`);
p(`Доходы сверх уровней: задания жителей ${DAILY_QUESTS.map((q) => ('coins' in q ? `${q.coins} мон.` : `${q.light} свет`)).join(' + ')} в день и ${WEEKLY_QUEST.coins} мон. + сундук + шаг улицы в неделю; повтор без улучшения — ${REPLAY_COINS.join(' → ')} мон. за уровень в день; уют — награда каждые ${COZY_STEP} очков (${COZY_REWARDS.map((r) => COZY_WORD[Object.keys(r)[0]]).join(', ')}).`);
p();

// ---------------------------------------------------------------------------
// Симуляция

const runs: SimResult[] = [];
for (const prof of PROFILES) for (const extra of [0, 15]) runs.push(simulate3(ch1, prof, extra));
const NAMES: Record<string, string> = { weak: 'слабый (1,8★, 40%)', average: 'средний (2,4★, 65%)', strong: 'сильный (2,9★, 90%)' };
const wardrobeOf = (c: SimResult['chapters'][number]) => c.wardrobeBought + c.wardrobeRewards;
const fieldOf = (c: SimResult['chapters'][number]) => c.fieldBought + c.fieldRewards;

p('## Когда что доступно');
p();
p(head(['Профиль', '+мин/день', 'Глава', 'Пройдена (мин / дней)', 'Ур.1', 'Ур.2', 'Доля 1+2', 'Ур.3', 'Слотов украшено', 'Вариантов куплено', 'Улицы', 'Гардероб Lumo (куплено / награды)', 'Стили поля (куплено / награды)', 'Расцвет за испытания (получено / выбрано)', 'Способности', 'Макс. пауза в 1-й час', 'Осталось мон.', 'Свет в конце главы']));
for (const r of runs) {
  for (const c of r.chapters) {
    p(row([NAMES[r.profile], r.extra, c.chapter, `${c.doneAt} / ${c.days}`, `${c.l1}/10`, `${c.l2}/10`, `${Math.round(c.share * 100)}%`, `${c.l3}/10`, `${c.decorSlots}/${DECOR_SLOTS}`, `${c.decorBought}/${c.decorTotal}`, `${c.streets}/${c.streetsTotal}`, `${wardrobeOf(c)} (${c.wardrobeBought} / ${c.wardrobeRewards})`, `${fieldOf(c)} (${c.fieldBought} / ${c.fieldRewards})`, `${c.bloomsEarned} / ${c.bloomsUsed}`, `${c.abilities}/${ABILITY_ORDER.length}`, `${c.maxGapFirstHour} мин (${c.goalsFirstHour} целей)`, c.coinsLeft, c.lightLeft]));
  }
}
p();
p(`Первая покупка вещи гардероба: ${runs.map((r) => `${NAMES[r.profile]} +${r.extra} — ${r.firstItemAt === null ? 'нет' : `${Math.round(r.firstItemAt)} мин`}`).join('; ')}.`);
p();
p('### Средний игрок без перепрохождений: минута главы, когда восстановлена / улучшена постройка');
p();
const avg0 = runs.find((r) => r.profile === 'average' && r.extra === 0)!;
const avg15 = runs.find((r) => r.profile === 'average' && r.extra === 15)!;
const weak0 = runs.find((r) => r.profile === 'weak' && r.extra === 0)!;
p(head(['Глава', ...Array.from({ length: 10 }, (_, i) => String(i + 1))]));
for (const c of avg0.chapters) {
  p(row([`${c.chapter} ур.1`, ...c.l1At.map((x) => (x < 0 ? '—' : Math.round(x)))]));
  p(row([`${c.chapter} ур.2`, ...c.l2At.map((x) => (x < 0 ? '—' : Math.round(x)))]));
}
p();
p('## Где у среднего игрока «впритык»');
p();
for (const w of avg0.waits.slice(0, 8)) p(`- глава ${w.chapter}, уровень ${w.level}: ${w.minutes} мин без новой цели — ждёт: ${label(w.waitingFor)}`);
p();
p('## Сколько добирать после главы 3 (15 мин в день)');
p();
p(head(['Профиль', 'Мин. за 3 главы', 'Все постройки ур. 3', 'Все улицы', 'По украшению в каждом слоте', 'Все способности', 'Все варианты украшений', 'Весь гардероб', 'Всё вместе']));
const dd = (x: number | null) => (x === null ? '> 400 дн.' : x === 0 ? 'к концу гл. 3' : `+${x} дн. (${x * 15} мин)`);
for (const r of runs.filter((x) => x.extra > 0)) {
  const m = r.milestones;
  p(row([NAMES[r.profile], r.extraMinutesTotal, dd(m.buildings), dd(m.streets), dd(m.decorOne), dd(m.abilities), dd(m.decor), dd(m.wardrobe), dd(r.tailDays)]));
}
p();

// ---------------------------------------------------------------------------
// Ролики и стартовый набор (Р4)

const tailOf = (r: SimResult) => {
  const ms = r.milestones;
  return ms.buildings === null || ms.streets === null || ms.decorOne === null ? null : Math.max(ms.buildings, ms.streets, ms.decorOne);
};
const adRuns: SimResult[] = [];
for (const prof of PROFILES) for (const extra of [0, 15]) for (const ads of [0, 2, 5]) adRuns.push(ads === 0 ? runs.find((r) => r.profile === prof.id && r.extra === extra)! : simulate3(ch1, prof, extra, { ads }));
const avgP = PROFILES.find((x) => x.id === 'average')!;
for (const extra of [0, 15]) for (const ads of [0, 5]) adRuns.push(simulate3(ch1, avgP, extra, { ads, starterAt: 20 }));
p('## Ролики и стартовый набор');
p();
p('Ролик удваивает монеты: сначала награду дня, потом монеты за уровни этого дня (верхняя оценка: подсказка и «+3 плитки» за ролик монет не дают). Стартовый набор — после уровня 20: 500 мон. и след «Северное сияние» (подсказки и «Без рекламы» на монеты не влияют).');
p();
p(head(['Профиль', '+мин/день', 'Роликов в день', 'Стартовый набор', 'Доля 1+2 (гл. 1 / 2 / 3)', 'Гардероб Lumo к гл. 3', 'Монет за ролики', 'Хвост: постройки ур. 3, улицы, украшение в слоте', 'Всё вместе']));
for (const r of adRuns) {
  const share = r.chapters.map((c) => `${Math.round(c.share * 100)}%`).join(' / ');
  const tail = r.extra > 0 ? dd(tailOf(r)) : '—';
  p(row([NAMES[r.profile], r.extra, r.ads, r.starterAt ? `да (ур. ${r.starterAt})` : 'нет', share, wardrobeOf(r.chapters[2]), r.adCoins, tail, r.extra > 0 ? dd(r.tailDays) : '—']));
}
p();

// ---------------------------------------------------------------------------
// «Смотрит все ролики» (расширенные ролики): тот же игрок с роликами и без — до / после

const allAdsRuns = PROFILES.flatMap((prof) =>
  [0, 15].map((extra) => ({ prof, extra, free: runs.find((r) => r.profile === prof.id && r.extra === extra)!, ads: simulate3(ch1, prof, extra, { allAds: true }) })),
);
p('## Смотрит все ролики');
p();
p(
  `Дневной лимит наград за ролики — ${ALL_ADS_CAP}: ${ALL_ADS_CHESTS} «Сундука за ролик» (${CHEST_AD_COINS.join(' / ')} мон. × глава, третий — ещё +${CHEST_AD_LIGHT} свет), «+1 свет» в деревне, удвоения монет — до ${ALL_ADS_DOUBLES} в день (награда дня, уровни, тропа); «Почти!» +2 плитки, подсказки и заморозка тропы монет не дают. «До» — тот же игрок без роликов (кривые бесплатного не меняются). Скорость — дни до «всё куплено» (главы + добирание): дни без роликов / дни с роликами − 1; цель с 15 мин — ${ALL_ADS_SPEEDUP.min}–${ALL_ADS_SPEEDUP.max} %.`,
);
p();
p(head(['Профиль', '+мин/день', 'Доля 1+2 (гл. 1 / 2 / 3): до → после', 'Гардероб Lumo к гл. 3: до → после', 'Монет за ролики', 'Хвост: до → после', 'Всё вместе: до → после', 'Дней до «всё куплено»: до → после', 'Быстрее']));
for (const x of allAdsRuns) {
  const sh = (r: SimResult) => r.chapters.map((c) => `${Math.round(c.share * 100)}%`).join(' / ');
  const sp = adSpeedup(x.free, x.ads);
  p(
    row([
      NAMES[x.prof.id],
      x.extra,
      `${sh(x.free)} → ${sh(x.ads)}`,
      `${wardrobeOf(x.free.chapters[2])} → ${wardrobeOf(x.ads.chapters[2])}`,
      x.ads.adCoins,
      x.extra > 0 ? `${dd(tailOf(x.free))} → ${dd(tailOf(x.ads))}` : '—',
      x.extra > 0 ? `${dd(x.free.tailDays)} → ${dd(x.ads.tailDays)}` : '—',
      x.extra > 0 ? `${progressDays(x.free) ?? '—'} → ${progressDays(x.ads) ?? '—'}` : '—',
      x.extra > 0 && sp !== null ? `+${Math.round(sp)} %` : '—',
    ]),
  );
}
p();

// ---------------------------------------------------------------------------
// «Тропа из 14 фонарей»: коллекция «Путник» и хвост с тропой

const TRAIL_NAMES: Record<string, string> = { every: 'каждый день', '5of7': '5 дней из 7', '3of7': '3 дня из 7' };
p('## Тропа дня: 14 фонарей за 2 недели');
p();
p(`Период — 2 недели (пн … вс). Награды за фонари периода: 3 — +${MILESTONE_LIGHT} свет, ${ITEM_AT} — вещь «Путника», 14 — сундук: вторая вещь и ${CHEST_COINS} мон. × глава. Коллекция «Путник» — ${TRAIL_ITEMS.length} вещей.`);
p();
p(head(['Профиль тропы', 'Фонарей за период', 'Вещей за период', 'Коллекция «Путник»']));
const collect: Record<string, number | null> = {};
for (const tp of TRAIL_PROFILES) {
  const lit = tp.week.filter(Boolean).length * 2;
  collect[tp.id] = daysToCollect(tp.week, TRAIL_ITEMS.length);
  const d = collect[tp.id];
  p(row([TRAIL_NAMES[tp.id], lit, (lit >= ITEM_AT ? 1 : 0) + (lit >= 14 ? 1 : 0), d === null ? `не собрать (до ${ITEM_AT} фонарей не доходит)` : `${d} дн. (~${(d / 30).toFixed(1)} мес.)`]));
}
p();
const trailRuns = TRAIL_PROFILES.map((tp) => ({ tp, r: simulate3(ch1, avgP, 15, { ads: 2, trail: tp.week }) }));
p(head(['Средний, 15 мин/день, 2 ролика + тропа', 'Хвост: постройки ур. 3, улицы, украшение в слоте', 'Всё вместе']));
for (const { tp, r } of trailRuns) p(row([TRAIL_NAMES[tp.id], dd(tailOf(r)), dd(r.tailDays)]));
p();

// ---------------------------------------------------------------------------
// Цели

const problems: string[] = [];
const pct = (x: number) => `${Math.round(x * 100)}%`;
for (const c of avg0.chapters) if (c.share < 0.85 || c.share > 0.9) problems.push(`средний без перепрохождений, глава ${c.chapter}: построек и улучшений ${pct(c.share)} (нужно 85–90%)`);
for (const c of weak0.chapters) if (c.share < 0.8) problems.push(`слабый без перепрохождений, глава ${c.chapter}: построек и улучшений ${pct(c.share)} (нужно ≥ 80%)`);
// 1. Гардероб.
const w1 = wardrobeOf(avg0.chapters[0]);
const w3 = wardrobeOf(avg0.chapters[2]);
const w3x = wardrobeOf(avg15.chapters[2]);
if (w1 < 3 || w1 > 4) problems.push(`гардероб среднего к концу главы 1: ${w1} (нужно 3–4)`);
if (w3 < 11 || w3 > 13) problems.push(`гардероб среднего к концу главы 3: ${w3} (нужно 11–13)`);
if (w3x < w3 * 1.4 || w3x > w3 * 2.4) problems.push(`гардероб среднего с 15 мин к концу главы 3: ${w3x} (нужно в 1,4–2,4 раза больше ${w3}: ${Math.ceil(w3 * 1.4)}–${Math.floor(w3 * 2.4)})`);
if (avg0.firstItemAt === null || avg0.firstItemAt > 20) problems.push(`первая вещь гардероба у среднего: ${avg0.firstItemAt === null ? 'нет' : `${Math.round(avg0.firstItemAt)} мин`} (нужно ≤ 20 мин)`);
// Стили поля (фонари, дороги, арки), куплено + награды.
const f1 = fieldOf(avg0.chapters[0]);
const f3 = fieldOf(avg0.chapters[2]);
if (f1 < 1 || f1 > 2) problems.push(`стили поля у среднего к концу главы 1: ${f1} (нужно 1–2)`);
if (f3 < 5 || f3 > 6) problems.push(`стили поля у среднего к концу главы 3: ${f3} (нужно 5–6)`);
// 2. Свет не копится.
for (const c of avg0.chapters) if (c.lightLeft > 30) problems.push(`свет у среднего в конце главы ${c.chapter}: ${c.lightLeft} (нужно ≤ 30)`);
for (const c of avg15.chapters) if (c.lightLeft > 60) problems.push(`свет у среднего с 15 мин в конце главы ${c.chapter}: ${c.lightLeft} (нужно ≤ 60)`);
// 3. Хвост.
const m = avg15.milestones;
for (const [k, label] of [['buildings', 'все третьи уровни построек'], ['streets', 'все улицы'], ['decorOne', 'по украшению в каждом слоте']] as const) {
  if (m[k] === null || m[k]! > 45) problems.push(`средний с 15 мин: ${label} — ${dd(m[k])} после главы 3 (нужно ≤ 45 дней)`);
}
// Паузы в первый час — слабый и средний.
for (const r of runs.filter((x) => x.profile !== 'strong')) {
  for (const c of r.chapters) if (c.maxGapFirstHour > 5) problems.push(`${NAMES[r.profile]} +${r.extra}, глава ${c.chapter}: пауза ${c.maxGapFirstHour} мин в первый час (нужно ≤ 5)`);
}
for (const r of runs) if (r.chapters.length !== 3) problems.push(`${r.profile}: пройдены не все главы`);
// Ролики не ломают «хвост»: средний с 15 мин и 5 роликами в день — не меньше 14 дней.
const avgAds5 = adRuns.find((r) => r.profile === 'average' && r.extra === 15 && r.ads === 5 && !r.starterAt)!;
const tail5 = tailOf(avgAds5);
if (tail5 === null || tail5 < 14) problems.push(`средний с 15 мин и 5 роликами: хвост ${dd(tail5)} (нужно не меньше 14 дней)`);

// «Смотрит все ролики»: средний с 15 мин — на 25–35 % быстрее бесплатного; никто — не вдвое.
const allAvg = allAdsRuns.find((x) => x.prof.id === 'average' && x.extra === 15)!;
const speedAvg = adSpeedup(allAvg.free, allAvg.ads);
if (speedAvg === null || speedAvg < ALL_ADS_SPEEDUP.min || speedAvg > ALL_ADS_SPEEDUP.max) problems.push(`«смотрит все ролики» (средний, 15 мин): быстрее на ${speedAvg === null ? '—' : Math.round(speedAvg)} % (нужно ${ALL_ADS_SPEEDUP.min}–${ALL_ADS_SPEEDUP.max} %)`);
for (const x of allAdsRuns.filter((y) => y.extra === 15)) {
  const sp = adSpeedup(x.free, x.ads);
  if (sp === null || sp >= 100) problems.push(`«смотрит все ролики» (${NAMES[x.prof.id]}, 15 мин): быстрее на ${sp === null ? '—' : Math.round(sp)} % — не должно быть вдвое`);
}

// Тропа: коллекция «Путник» — ~2 месяца у «каждый день», 3–4 месяца у «3 дня из 7» (и не дольше у «5 из 7»); хвост с тропой и 2 роликами ≥ 14 дней.
const ce = collect.every;
if (ce === null || ce < 50 || ce > 65) problems.push(`тропа «каждый день»: коллекция «Путник» за ${ce === null ? 'никогда' : `${ce} дн.`} (нужно ~2 месяца: 50–65 дней)`);
const c5 = collect['5of7'];
if (c5 === null || c5 > 122) problems.push(`тропа «5 дней из 7»: коллекция «Путник» за ${c5 === null ? 'никогда' : `${c5} дн.`} (нужно не дольше 4 месяцев)`);
const c3 = collect['3of7'];
if (c3 === null || c3 < 90 || c3 > 122) problems.push(`тропа «3 дня из 7»: коллекция «Путник» за ${c3 === null ? 'никогда' : `${c3} дн.`} (нужно 3–4 месяца)`);
for (const { tp, r } of trailRuns) {
  const tl = tailOf(r);
  if (tl === null || tl < 14) problems.push(`средний с 15 мин, 2 роликами и тропой «${TRAIL_NAMES[tp.id]}»: хвост ${dd(tl)} (нужно не меньше 14 дней)`);
}

console.log(out.join('\n'));
if (problems.length) {
  console.log(`\n✗ Цели экономики не выполнены:\n${problems.map((x) => `  - ${x}`).join('\n')}`);
  process.exit(1);
}
console.log(
  `\n✓ Цели экономики выполнены: средний ${avg0.chapters.map((c) => pct(c.share)).join('/')} и слабый ${weak0.chapters.map((c) => pct(c.share)).join('/')} построек без перепрохождений; гардероб ${w1} → ${w3} (с 15 мин ${w3x}), стили поля ${f1} → ${f3}, первая вещь на ${Math.round(avg0.firstItemAt!)} мин; свет в конце глав ≤ ${Math.max(...avg0.chapters.map((c) => c.lightLeft))} (с 15 мин ≤ ${Math.max(...avg15.chapters.map((c) => c.lightLeft))}); хвост ${Math.max(m.buildings!, m.streets!, m.decorOne!)} дн. (с 5 роликами в день — ${tail5} дн., «смотрит все ролики» быстрее на ${Math.round(speedAvg!)} %, с тропой и 2 роликами — от ${Math.min(...trailRuns.map((x) => tailOf(x.r) ?? 0))} дн.); «Путник» — ${ce} дн. каждый день, ${c5} дн. 5 из 7, ${c3} дн. 3 из 7; паузы ≤ 5 мин; уровни не блокируются.`,
);
