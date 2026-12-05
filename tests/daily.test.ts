// Р3б — «Ежедневная тропа» и «Ночной поход»: смена дня в разных часовых поясах и при переходе на летнее/зимнее
// время, серия, заморозка и сброс, выбор варианта дня по прогрессу, окно выходных, огоньки и продолжение,
// награды не начисляются дважды, слияние с облаком.

import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, DAILY_EPOCH, dailyIndex, dayOf, HIKE_EPOCH, hikeIndex, hikeWindow, nextMidnight, nextReminder, weekdayOf, zonedTime } from '../src/core/calendar';
import { adFreeze, adFreezeCandidate, completeTrail, daysToCollect, defaultTrail, enterPeriod, freezeAvailable, litCount, mergeTrail, normalizeTrail, PERIOD_EPOCH, periodDays, periodStart, streakOf, syncTrail, type TrailState } from '../src/core/trail';
import { canContinue, continueHike, defaultHike, hikeFor, hikeOver, loseLight, mergeHike, normalizeHike, startHike, winStage } from '../src/core/hike';
import { defaultEconomy, mergeEconomy, normalizeEconomy } from '../src/core/economy';
import { HIKE_ITEMS, TRAIL_ITEMS, itemById } from '../src/core/wardrobe';
import { familiar, knownOf, pickVariant, type Variant } from '../src/levels/packs';
import { LEVELS } from '../src/levels/index';
import { parseLevel } from '../src/core/level';
import type { Level, LevelData } from '../src/core/types';
import { emptySave, memoryBackend, migrate, SaveService } from '../src/save/SaveService';
import { mergeSaves, toCloudPayload } from '../src/cloud/merge';
import * as Modes from '../src/modes';

const H = 3_600_000;
const at = (iso: string) => new Date(iso).getTime();

describe('календарь: новый день в полночь по местному времени', () => {
  it('один и тот же момент — разные дни в разных поясах', () => {
    const t = at('2026-12-05T02:30:00Z');
    expect(dayOf(t, 'America/New_York')).toBe('2026-12-04');
    expect(dayOf(t, 'Europe/Moscow')).toBe('2026-12-05');
    expect(dayOf(t, 'Pacific/Auckland')).toBe('2026-12-05');
    expect(dayOf(t, 'Asia/Kolkata')).toBe('2026-12-05');
    expect(dayOf(t, 'Pacific/Honolulu')).toBe('2026-12-04');
  });

  it('день меняется ровно в местную полночь', () => {
    expect(dayOf(at('2026-12-05T04:59:59Z'), 'America/New_York')).toBe('2026-12-04');
    expect(dayOf(at('2026-12-05T05:00:00Z'), 'America/New_York')).toBe('2026-12-05');
    expect(nextMidnight(at('2026-12-04T20:00:00Z'), 'Europe/Moscow')).toBe(at('2026-12-04T21:00:00Z'));
    expect(nextMidnight(at('2026-12-04T23:00:00Z'), 'Asia/Kolkata')).toBe(at('2026-12-05T18:30:00Z'));
  });

  it('переход на летнее время: день 23 часа, полночь не сдвигается', () => {
    // США, 14 марта 2027: 2:00 → 3:00.
    const tz = 'America/New_York';
    const m0 = zonedTime('2027-03-14', 0, 0, tz);
    const m1 = zonedTime('2027-03-15', 0, 0, tz);
    expect(m1 - m0).toBe(23 * H);
    expect(nextMidnight(m0 + 2 * H, tz)).toBe(m1);
    expect(dayOf(m1 - 1000, tz)).toBe('2027-03-14');
    expect(dayOf(m1, tz)).toBe('2027-03-15');
    // Несуществующее 2:30 — сдвигается вперёд, а не в прошлый день.
    expect(dayOf(zonedTime('2027-03-14', 2, 30, tz), tz)).toBe('2027-03-14');
    // Европа, 28 марта 2027.
    expect(zonedTime('2027-03-29', 0, 0, 'Europe/Berlin') - zonedTime('2027-03-28', 0, 0, 'Europe/Berlin')).toBe(23 * H);
  });

  it('переход на зимнее время: день 25 часов, один день, а не два', () => {
    const tz = 'America/New_York';
    const m0 = zonedTime('2027-11-07', 0, 0, tz);
    const m1 = zonedTime('2027-11-08', 0, 0, tz);
    expect(m1 - m0).toBe(25 * H);
    // Час 1:00–2:00 повторяется — это всё тот же день.
    for (let h = 0; h < 25; h++) expect(dayOf(m0 + h * H, tz)).toBe('2027-11-07');
    expect(zonedTime('2027-11-01', 0, 0, 'Europe/Berlin') - zonedTime('2027-10-31', 0, 0, 'Europe/Berlin')).toBe(25 * H);
  });

  it('индекс дня тропы — от точки отсчёта, по кругу, без пропусков через перевод часов', () => {
    expect(dailyIndex(DAILY_EPOCH, 120)).toBe(0);
    expect(dailyIndex(addDays(DAILY_EPOCH, 119), 120)).toBe(119);
    expect(dailyIndex(addDays(DAILY_EPOCH, 120), 120)).toBe(0);
    expect(dailyIndex(addDays(DAILY_EPOCH, -1), 120)).toBe(119);
    expect(dailyIndex('2027-03-15', 120) - dailyIndex('2027-03-14', 120)).toBe(1);
    expect(dailyIndex('2027-11-08', 120) - dailyIndex('2027-11-07', 120)).toBe(1);
  });

  it('напоминание: сегодня в 19:00, если тропа не пройдена; иначе завтра', () => {
    const tz = 'Europe/Moscow';
    const morning = zonedTime('2026-12-07', 9, 0, tz);
    expect(nextReminder(morning, false, tz)).toBe(zonedTime('2026-12-07', 19, 0, tz));
    expect(nextReminder(morning, true, tz)).toBe(zonedTime('2026-12-08', 19, 0, tz));
    expect(nextReminder(zonedTime('2026-12-07', 20, 0, tz), false, tz)).toBe(zonedTime('2026-12-08', 19, 0, tz));
  });
});

describe('окно «Ночного похода»: пятница 18:00 — воскресенье 23:59', () => {
  it('точка отсчёта — пятница', () => expect(weekdayOf(HIKE_EPOCH)).toBe(5));

  for (const tz of ['Europe/Moscow', 'America/Los_Angeles', 'Pacific/Auckland']) {
    it(`границы окна (${tz})`, () => {
      const fri = '2026-12-11';
      expect(hikeWindow(zonedTime(fri, 17, 59, tz), tz).open).toBe(false);
      expect(hikeWindow(zonedTime(fri, 18, 0, tz), tz).open).toBe(true);
      expect(hikeWindow(zonedTime(fri, 18, 0, tz), tz).weekend).toBe(fri);
      expect(hikeWindow(zonedTime('2026-12-12', 12, 0, tz), tz).weekend).toBe(fri);
      const sun = zonedTime('2026-12-13', 23, 59, tz);
      expect(hikeWindow(sun, tz)).toMatchObject({ open: true, weekend: fri });
      const mon = zonedTime('2026-12-14', 0, 0, tz);
      expect(hikeWindow(mon, tz).open).toBe(false);
      expect(hikeWindow(mon, tz).weekend).toBe('2026-12-18');
      expect(hikeWindow(sun, tz).closesAt).toBe(mon);
      // В будни — таймер до пятницы 18:00.
      expect(hikeWindow(zonedTime('2026-12-09', 10, 0, tz), tz).opensAt).toBe(zonedTime(fri, 18, 0, tz));
    });
  }

  it('индекс выходных — по кругу', () => {
    expect(hikeIndex(HIKE_EPOCH, 26)).toBe(0);
    expect(hikeIndex(addDays(HIKE_EPOCH, 7), 26)).toBe(1);
    expect(hikeIndex(addDays(HIKE_EPOCH, 7 * 26), 26)).toBe(0);
    expect(hikeIndex(addDays(HIKE_EPOCH, -7), 26)).toBe(25);
  });
});

describe('заморозка тропы за ролик (раз за период)', () => {
  const P = PERIOD_EPOCH; // понедельник
  const st = (done: string[], frozen: string[] = [], adFrozen: string[] = []): TrailState => ({ ...defaultTrail(), done, frozen, adFrozen });

  it('предлагается только для пропуска, который рвёт серию; заморозка недели не тратится', () => {
    // Пн–Ср и Пт пройдены, Чт закрыт бесплатной заморозкой недели, Сб пропущен — серия порвалась.
    const s0 = st([P, addDays(P, 1), addDays(P, 2), addDays(P, 4)], [addDays(P, 3)]);
    const today = addDays(P, 6); // Вс; Сб пропущен, серия разорвана
    expect(streakOf(s0, today)).toBe(0);
    expect(freezeAvailable(s0, addDays(P, 5))).toBe(false);
    expect(adFreezeCandidate(s0, today)).toBe(addDays(P, 5));
    const s1 = adFreeze(s0, addDays(P, 5));
    expect(streakOf(s1, today)).toBe(4);
    expect(s1.adFrozen).toEqual([addDays(P, 5)]);
    // Заморозка за ролик не считается бесплатной заморозкой недели.
    expect(freezeAvailable(st([], [addDays(P, 5)], [addDays(P, 5)]), addDays(P, 6))).toBe(true);
    // Второй раз за период — нет.
    expect(adFreezeCandidate(s1, addDays(P, 8))).toBeNull();
  });

  it('не предлагается: серия цела, пропусков два подряд, пропуск в прошлом периоде, лимит 0', () => {
    expect(adFreezeCandidate(st([P, addDays(P, 1)]), addDays(P, 2))).toBeNull();
    expect(adFreezeCandidate(st([P]), addDays(P, 3))).toBeNull();
    // Новый период начался сегодня — пропуски прошлого периода не трогаем.
    expect(adFreezeCandidate(st([addDays(P, 12)]), addDays(P, 14))).toBeNull();
    expect(adFreezeCandidate(st([P, addDays(P, 1)], [], []), addDays(P, 3), 0)).toBeNull();
  });

  it('сохранение: adFrozen — подмножество frozen, слияние — объединение', () => {
    const a = st([P], [addDays(P, 1)], [addDays(P, 1)]);
    const b = st([addDays(P, 2)], [addDays(P, 3)], [addDays(P, 3)]);
    expect(mergeTrail(a, b).adFrozen).toEqual([addDays(P, 1), addDays(P, 3)]);
    expect(normalizeTrail({ done: [P], frozen: [addDays(P, 1)], adFrozen: [addDays(P, 1), addDays(P, 5), 'x'] }).adFrozen).toEqual([addDays(P, 1)]);
  });
});

describe('серия тропы, заморозка и сброс', () => {
  const D = '2026-12-07'; // понедельник
  const play = (s: TrailState, day: string) => {
    const r = completeTrail(s, day);
    if (!r) throw new Error(`день ${day} уже пройден`);
    return r;
  };

  it('дни подряд: серия растёт, каждые 3 дня — свет; фонари периода 3/6/14 — награды', () => {
    // D (07.12) — вторая неделя периода с 30.11: фонари считаются с начала периода.
    const P = PERIOD_EPOCH;
    let s = defaultTrail();
    const got: { light: number; ms: number[]; lantern: number }[] = [];
    for (let i = 0; i < 14; i++) {
      const r = play(s, addDays(P, i));
      s = r.state;
      expect(r.streak).toBe(i + 1);
      got.push({ light: r.streakLight, ms: r.milestones, lantern: r.lantern });
    }
    expect(got.filter((g) => g.light).length).toBe(4); // 3, 6, 9, 12
    expect(got.map((g) => g.lantern)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect(got.flatMap((g, i) => g.ms.map((m) => [i + 1, m]))).toEqual([[3, 3], [6, 6], [14, 14]]);
    expect(s.best).toBe(14);
  });

  it('один пропуск закрывает заморозка (раз в неделю), снежинка — в пропущенный день', () => {
    let s = play(defaultTrail(), D).state; // пн
    s = play(s, addDays(D, 1)).state; // вт
    // ср пропущен, чт — снова
    const r = play(s, addDays(D, 3));
    expect(r.frozen).toBe(addDays(D, 2));
    expect(r.state.frozen).toContain(addDays(D, 2));
    expect(r.streak).toBe(3);
    // второй пропуск на той же неделе (сб) — серия сгорает
    s = play(r.state, addDays(D, 4)).state; // пт
    expect(freezeAvailable(s, addDays(D, 5))).toBe(false);
    const r2 = play(s, addDays(D, 6)); // вс
    expect(r2.frozen).toBeNull();
    expect(r2.streak).toBe(1);
    // на следующей неделе заморозка снова есть
    expect(freezeAvailable(r2.state, addDays(D, 8))).toBe(true);
  });

  it('два пропуска подряд сбрасывают серию', () => {
    let s = play(defaultTrail(), D).state;
    s = play(s, addDays(D, 1)).state;
    expect(syncTrail(s, addDays(D, 4)).frozen).toBeNull();
    expect(streakOf(s, addDays(D, 4))).toBe(0);
    expect(play(s, addDays(D, 4)).streak).toBe(1);
  });

  it('заморозка при входе (без прохождения) — серия видна целой', () => {
    let s = play(defaultTrail(), D).state;
    s = play(s, addDays(D, 1)).state;
    const today = addDays(D, 3);
    expect(streakOf(s, today)).toBe(0);
    const synced = syncTrail(s, today);
    expect(synced.frozen).toBe(addDays(D, 2));
    expect(streakOf(synced.state, today)).toBe(2);
    expect(syncTrail(synced.state, today).frozen).toBeNull(); // повторно не тратится
  });

  it('один день не засчитывается дважды', () => {
    const s = play(defaultTrail(), D).state;
    expect(completeTrail(s, D)).toBeNull();
  });

  it('дата «из будущего» не ломает серию после возврата часов', () => {
    let s = defaultTrail();
    for (let i = 0; i < 5; i++) s = play(s, addDays(D, i)).state;
    // Часы перевели на неделю вперёд, прошли тропу, вернули обратно.
    s = play(s, addDays(D, 12)).state;
    const back = addDays(D, 5);
    expect(streakOf(s, back)).toBe(5);
    const r = play(s, back);
    expect(r.streak).toBe(6);
    expect(r.frozen).toBeNull();
    // Тот «будущий» день, когда он наступит, второй раз не засчитается.
    expect(completeTrail(r.state, addDays(D, 12))).toBeNull();
  });

  it('слияние устройств: дни — объединение, серия считается заново', () => {
    const a = play(play(defaultTrail(), D).state, addDays(D, 1)).state;
    const b = play(defaultTrail(), addDays(D, 2)).state;
    const m = mergeTrail(a, b);
    expect(m.done).toEqual([D, addDays(D, 1), addDays(D, 2)]);
    expect(streakOf(m, addDays(D, 2))).toBe(3);
    expect(normalizeTrail(JSON.parse(JSON.stringify(m)))).toEqual(m);
    expect(normalizeTrail({ done: ['bad', '2026-13-01', D], frozen: [D], best: -3 })).toEqual({ done: [D], frozen: [], best: 0, claims: {}, period: '', adFrozen: [] });
  });
});

describe('«Ночной поход»: огоньки, продолжение, награды один раз', () => {
  const W = '2026-12-11';

  it('проигрыш гасит огонёк; погасли все — поход окончен; продолжить можно один раз', () => {
    let s = startHike(defaultHike(), W, 'valley');
    s = winStage(s, 1)!.state;
    s = loseLight(loseLight(loseLight(s)));
    expect(s.lights).toBe(0);
    expect(hikeOver(s)).toBe(true);
    expect(winStage(s, 2)).toBeNull();
    expect(canContinue(s)).toBe(true);
    const c = continueHike(s)!;
    expect(c).toMatchObject({ lights: 1, stage: 1, continued: true });
    const over2 = loseLight(c);
    expect(hikeOver(over2)).toBe(true);
    expect(continueHike(over2)).toBeNull();
  });

  it('награда за этап — сразу и один раз за выходные, даже после перевода часов', () => {
    let s = startHike(defaultHike(), W, 'forest');
    const r1 = winStage(s, 1)!;
    expect(r1.reward?.coins).toBe(20);
    s = winStage(r1.state, 2)!.state;
    expect(winStage(s, 2)).toBeNull(); // тот же этап ещё раз — нельзя
    // Часы вперёд на следующие выходные — новый поход, свои награды.
    const next = hikeFor(s, addDays(W, 7));
    expect(next).toMatchObject({ stage: 0, lights: 3, variant: '' });
    expect(winStage(startHike(next, addDays(W, 7), 'valley'), 1)!.reward).not.toBeNull();
    // …и обратно: поход начинается заново, но за этапы 1–2 награды уже были.
    const back = startHike(hikeFor(next, W), W, 'forest');
    const again = winStage(back, 1)!;
    expect(again.reward).toBeNull();
    expect(winStage(winStage(again.state, 2)!.state, 3)!.reward).toMatchObject({ coins: 40, light: 1 });
  });

  it('5-й этап — сундук', () => {
    let s = startHike(defaultHike(), W, 'peaks');
    let last = null;
    for (let i = 1; i <= 5; i++) {
      last = winStage(s, i)!;
      s = last.state;
    }
    expect(last!.reward?.chest).toBe(true);
    expect(hikeOver(s)).toBe(false);
  });

  it('слияние: дальше прошедший поход и максимум выданных наград', () => {
    const a = winStage(winStage(startHike(defaultHike(), W, 'valley'), 1)!.state, 2)!.state;
    const b = loseLight(winStage(startHike(defaultHike(), W, 'valley'), 1)!.state);
    expect(mergeHike(a, b)).toMatchObject({ stage: 2, lights: 3 });
    expect(mergeHike(b, a).paid[W]).toBe(2);
    const later = startHike(defaultHike(), addDays(W, 7), 'forest');
    expect(mergeHike(a, later).weekend).toBe(addDays(W, 7));
    expect(mergeHike(a, later).paid[W]).toBe(2);
    expect(normalizeHike(JSON.parse(JSON.stringify(a)))).toEqual(a);
    expect(normalizeHike({ stage: 9, lights: -1, variant: 'moon', weekend: 'x' })).toMatchObject({ stage: 5, lights: 0, variant: '', weekend: '' });
  });
});

describe('коллекции и варианты пачек', () => {
  it('«Путник» — 8 вещей, «Ночной поход» — 6, у всех есть название', async () => {
    expect(TRAIL_ITEMS).toHaveLength(8);
    expect(HIKE_ITEMS).toHaveLength(6);
    const ru = (await import('../src/i18n/ru.json')).default as Record<string, string>;
    for (const id of [...TRAIL_ITEMS, ...HIKE_ITEMS]) {
      expect(itemById(id)).toBeTruthy();
      expect(ru[`item.${id}`], id).toBeTruthy();
    }
  });

  const lv = (grid: string[], over: Partial<LevelData> = {}): Level => parseLevel({ id: 't', name: 't', grid, startDir: 'N', deck: ['straight'], stars: { two: 0, three: 0 }, ...over }, 1000);
  const plain = lv(['E..', '.L.', '.S.']);
  const rings = lv(['Ea.', '.a.', '.S.']);
  const ice = lv(['E=.', '.L.', '.S.']);
  const won = (n: number) => LEVELS.slice(0, n);

  it('вариант дня — по самому дальнему открытому миру, только со знакомыми механиками', () => {
    const levels: Record<Variant, Level> = { valley: plain, forest: rings, peaks: ice };
    const of = (v: Variant) => [levels[v]];
    // Пройдено 12 уровней «Долины»: лес закрыт — «Долина».
    expect(pickVariant(new Set(['valley']), knownOf(won(12)), of)).toBe('valley');
    // Лес открыт (пройдено 30), но кольца ещё не встречались — всё равно «Долина».
    expect(pickVariant(new Set(['valley', 'forest']), knownOf(won(30)), of)).toBe('valley');
    // Пройден первый уровень с кольцами (31) — лесной вариант.
    expect(pickVariant(new Set(['valley', 'forest']), knownOf(won(31)), of)).toBe('forest');
    // Вершины открыты (60 пройдено), лёд ещё не знаком — лесной.
    expect(pickVariant(new Set(['valley', 'forest', 'peaks']), knownOf(won(60)), of)).toBe('forest');
    expect(pickVariant(new Set(['valley', 'forest', 'peaks']), knownOf(won(61)), of)).toBe('peaks');
    expect(familiar(ice, knownOf(won(61)))).toBe(true);
  });
});

describe('сохранение: тропа и поход в экономике, миграция и облако', () => {
  beforeEach(() => SaveService.setBackend(memoryBackend()));

  it('старое сохранение (v11) — пустые тропа и поход, напоминание не спрашивали', () => {
    const old = { ...emptySave(), version: 11 } as Record<string, unknown>;
    delete (old.economy as Record<string, unknown>).trail;
    delete (old.economy as Record<string, unknown>).hike;
    const d = migrate(old);
    expect(d.economy.trail).toEqual(defaultTrail());
    expect(d.economy.hike).toEqual(defaultHike());
    expect(d.progress.reminder).toBe('');
  });

  it('облако: тропа — объединение дней, поход — лучшее, напоминание — с устройства', () => {
    const local = emptySave();
    local.economy.trail = completeTrail(defaultTrail(), '2026-12-07')!.state;
    local.progress.reminder = 'on';
    const cloud = emptySave();
    cloud.economy.trail = completeTrail(defaultTrail(), '2026-12-08')!.state;
    cloud.economy.hike = winStage(startHike(defaultHike(), '2026-12-11', 'valley'), 1)!.state;
    cloud.progress.reminder = 'off';
    const m = mergeSaves(local, toCloudPayload(cloud));
    expect(m.economy.trail.done).toEqual(['2026-12-07', '2026-12-08']);
    expect(m.economy.hike.stage).toBe(1);
    expect(m.progress.reminder).toBe('on');
    const e = mergeEconomy(normalizeEconomy(local.economy), normalizeEconomy(cloud.economy));
    expect(e.hike.paid['2026-12-11']).toBe(1);
    expect(normalizeEconomy(JSON.parse(JSON.stringify(defaultEconomy())))).toEqual(defaultEconomy());
  });
});

describe('режимы поверх сохранения: награды не начисляются дважды', () => {
  beforeEach(() => {
    SaveService.setBackend(memoryBackend());
    // Пройдены 30 уровней: тропа и поход открыты.
    SaveService.update((d) => {
      for (const l of LEVELS.slice(0, 30)) d.progress.stars[l.id] = 2;
    });
    Modes.setModesClock(() => zonedTime('2026-12-12', 12, 0));
  });

  it('тропа: первое прохождение дня — монеты и свет, повтор — ничего', () => {
    expect(Modes.trailUnlocked()).toBe(true);
    const before = SaveService.load().economy;
    const r = Modes.trailWin(Modes.todayStr(), 'valley', 3)!;
    expect(r.coins).toBe(Math.round(Modes.avgLevelCoins() * 1.25));
    expect(r.light).toBe(1);
    const after = SaveService.load().economy;
    expect(after.coinsEarned - before.coinsEarned).toBe(r.coins);
    expect(after.lightBonus - before.lightBonus).toBe(1);
    expect(Modes.trailWin(Modes.todayStr(), 'valley', 3)).toBeNull();
    expect(SaveService.load().economy.coinsEarned).toBe(after.coinsEarned);
    const log = SaveService.load().log.map((e) => e.ev);
    expect(log).toContain('daily_win');
    expect(log).toContain('daily_streak');
    expect(Modes.trailAvailable()).toBe(false);
  });

  it('6 и 14 фонарей периода — вещи «Путника» по порядку, на 14-м — ещё и монеты сундука', () => {
    const items: string[] = [];
    let coins14 = 0;
    // Период с 2026-12-14 (понедельник): все 14 дней.
    for (let i = 0; i < 14; i++) {
      Modes.setModesClock(() => zonedTime(addDays('2026-12-14', i), 12, 0));
      const r = Modes.trailWin(Modes.todayStr(), 'valley', 2)!;
      items.push(...r.items);
      if (r.milestones.includes(14)) coins14 = r.coins;
    }
    expect(items).toEqual([TRAIL_ITEMS[0], TRAIL_ITEMS[1]]);
    expect(coins14).toBeGreaterThan(Modes.trailCoins());
    expect(SaveService.load().economy.wardrobe.owned).toEqual(expect.arrayContaining([TRAIL_ITEMS[0], TRAIL_ITEMS[1]]));
    const ev = SaveService.load().log.filter((e) => e.ev === 'daily_milestone').map((e) => e.amount);
    expect(ev).toEqual([3, 6, 14]);
    expect(SaveService.load().log.filter((e) => e.ev === 'daily_lantern').map((e) => e.amount)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
  });

  it('поход: этап — награда сразу, проигрыши гасят огоньки, продолжение за свет — один раз', () => {
    expect(Modes.hikeUnlocked()).toBe(true);
    expect(Modes.hikeStatus().window.open).toBe(true);
    Modes.hikeBegin('valley', 1);
    const c0 = SaveService.load().economy.coinsEarned;
    const r = Modes.hikeStageWin(1)!;
    expect(r.coins).toBeGreaterThan(0);
    expect(SaveService.load().economy.coinsEarned - c0).toBe(r.coins);
    expect(Modes.hikeStageWin(1)).toBeNull();
    for (let i = 0; i < 3; i++) Modes.hikeLoseLight();
    expect(Modes.hikeStatus().over).toBe(true);
    expect(SaveService.load().log.some((e) => e.ev === 'hike_end' && e.stage === 1)).toBe(true);
    // Света хватает (2 звезды × 30 уровней = 120).
    expect(Modes.hikeContinue('light')).toBe(true);
    expect(Modes.hikeStatus().state.lights).toBe(1);
    Modes.hikeLoseLight();
    expect(Modes.hikeContinue('light')).toBe(false);
  });

  it('в будни поход закрыт, бейджа нет', () => {
    Modes.setModesClock(() => zonedTime('2026-12-09', 12, 0));
    expect(Modes.hikeStatus().window.open).toBe(false);
    expect(Modes.hikeAvailable()).toBe(false);
  });
});

describe('«Тропа из 14 фонарей»: период, пропуски, награды один раз', () => {
  const P = PERIOD_EPOCH; // понедельник 30.11.2026
  const play = (s: TrailState, day: string) => completeTrail(s, day)!;

  it('период — две недели с понедельника; новый начинается ровно в понедельник 00:00 местного времени', () => {
    expect(weekdayOf(P)).toBe(1);
    expect(periodStart(P)).toBe(P);
    expect(periodStart(addDays(P, 13))).toBe(P); // воскресенье второй недели
    expect(periodStart(addDays(P, 14))).toBe(addDays(P, 14)); // следующий понедельник
    expect(periodStart(addDays(P, -1))).toBe(addDays(P, -14));
    // Граница по местным часам: воскресенье 23:59 — старый период, понедельник 00:00 — новый (в любом поясе).
    for (const tz of ['Europe/Moscow', 'America/New_York', 'Asia/Tokyo', 'Pacific/Auckland']) {
      const mon = addDays(P, 14);
      expect(periodStart(dayOf(zonedTime(mon, 0, 0, tz) - 60_000, tz))).toBe(P);
      expect(periodStart(dayOf(zonedTime(mon, 0, 0, tz), tz))).toBe(mon);
    }
  });

  it('переход на летнее/зимнее время не сдвигает и не удваивает границу периода', () => {
    // Европа: зимнее время — 25.10.2026 (вс), летнее — 29.03.2026 (вс); оба — внутри периода, граница — в понедельник.
    for (const tz of ['Europe/Berlin', 'America/New_York']) {
      for (const sunday of ['2026-03-29', '2026-10-25', '2026-03-08', '2026-11-01']) {
        const day = dayOf(zonedTime(sunday, 12, 0, tz), tz);
        expect(day).toBe(sunday);
        const next = dayOf(zonedTime(sunday, 23, 59, tz) + 60_000, tz);
        expect(next).toBe(addDays(sunday, 1));
      }
    }
    // Ровно 14 местных дней в каждом периоде за год, сколько бы часов ни было в сутках.
    let start = P;
    for (let k = 0; k < 26; k++) {
      expect(periodStart(addDays(start, 13))).toBe(start);
      start = addDays(start, 14);
    }
  });

  it('пропуски не ломают счёт: фонари — пройденные дни периода, не обязательно подряд', () => {
    let s = defaultTrail();
    for (const k of [0, 2, 5, 6, 9]) s = play(s, addDays(P, k)).state;
    expect(litCount(s, addDays(P, 9))).toBe(5);
    expect(streakOf(s, addDays(P, 9))).toBe(1);
    const r = play(s, addDays(P, 12));
    expect(r.lantern).toBe(6);
    // Новый период — фонари гаснут, награды прошлого остаются в claims.
    const n = play(r.state, addDays(P, 14));
    expect(n.lantern).toBe(1);
    expect(n.state.claims[P]).toEqual([3, 6]); // 6 фонарей прошлого периода — свет и вещь
  });

  it('награды за 3/6/14 — один раз за период (повтор дня и слияние устройств не выдают снова)', () => {
    let s = defaultTrail();
    const all: number[] = [];
    for (let k = 0; k < 14; k++) {
      const r = play(s, addDays(P, k));
      all.push(...r.milestones);
      s = r.state;
      expect(completeTrail(s, addDays(P, k))).toBeNull();
    }
    expect(all).toEqual([3, 6, 14]);
    // Второе устройство прошло те же дни и тоже получило награды: после слияния — одна отметка на порог.
    const m = mergeTrail(s, s);
    expect(m.claims[P]).toEqual([3, 6, 14]);
    // Слияние: «берём лучшее» — дни и полученные награды объединяются.
    const a = play(play(defaultTrail(), P).state, addDays(P, 1)).state;
    const b = play(defaultTrail(), addDays(P, 2)).state;
    const ab = mergeTrail(a, b);
    expect(litCount(ab, addDays(P, 2))).toBe(3);
    const c = play(ab, addDays(P, 3));
    expect(c.milestones).toEqual([3]); // 4-й фонарь: порог 3 ещё не получен — выдаётся сейчас, один раз
    expect(play(c.state, addDays(P, 4)).milestones).toEqual([]);
  });

  it('заморозка спасает только серию: фонарь не зажигается, награды не меняются', () => {
    let s = play(defaultTrail(), P).state;
    s = play(s, addDays(P, 1)).state;
    const r = play(s, addDays(P, 3)); // пропуск в среду закрыла заморозка
    expect(r.frozen).toBe(addDays(P, 2));
    expect(r.streak).toBe(3);
    expect(r.lantern).toBe(3);
    expect(litCount(r.state, addDays(P, 3))).toBe(3);
  });

  it('новый период: отметка о входе — один раз', () => {
    const s = enterPeriod(defaultTrail(), addDays(P, 3))!;
    expect(s.period).toBe(P);
    expect(enterPeriod(s, addDays(P, 10))).toBeNull();
    expect(enterPeriod(s, addDays(P, 14))!.period).toBe(addDays(P, 14));
  });

  it('миграция v14 → v15: дни, заморозки, серия и вещи сохраняются, награды периодов — пустые', () => {
    const old = { version: 14, economy: { trail: { done: [P, addDays(P, 1)], frozen: [], best: 9 }, wardrobe: { owned: [TRAIL_ITEMS[0]] } } };
    const d = migrate(old);
    expect(d.version).toBe(15);
    expect(d.economy.trail).toEqual({ done: [P, addDays(P, 1)], frozen: [], best: 9, claims: {}, period: '', adFrozen: [] });
    expect(d.economy.wardrobe.owned).toContain(TRAIL_ITEMS[0]);
    // Следующее прохождение выдаёт порог 3 (три фонаря), уже полученную вещь второй раз не даёт.
    expect(completeTrail(d.economy.trail, addDays(P, 2))!.milestones).toEqual([3]);
  });

  it('модель экономики: коллекция «Путник» — за ~2 месяца у игрока «каждый день»', () => {
    const every = daysToCollect([true, true, true, true, true, true, true], TRAIL_ITEMS.length);
    expect(every).not.toBeNull();
    expect(every!).toBeGreaterThanOrEqual(50);
    expect(every!).toBeLessThanOrEqual(65);
    const five = daysToCollect([true, true, true, true, true, false, false], TRAIL_ITEMS.length)!;
    expect(five / 30).toBeLessThanOrEqual(4);
    // «3 дня из 7»: 6 фонарей за период — вещь за 6-й фонарь, коллекция за 3–4 месяца.
    const three = daysToCollect([true, false, true, false, true, false, false], TRAIL_ITEMS.length)!;
    expect(three / 30).toBeGreaterThanOrEqual(3);
    expect(three / 30).toBeLessThanOrEqual(4);
  });

  it('старый порог вещи (7) засчитывается за новый (6): вещь второй раз не выдаётся', () => {
    const old = normalizeTrail({ done: periodDays(P).slice(0, 7), frozen: [], best: 7, claims: { [P]: [3, 7] }, period: P });
    expect(old.claims[P]).toEqual([3, 6]);
    expect(completeTrail(old, addDays(P, 7))!.milestones).toEqual([]);
    const merged = mergeTrail(defaultTrail(), { ...defaultTrail(), claims: { [P]: [7] } });
    expect(merged.claims[P]).toEqual([6]);
  });
});

describe('модель экономики тропы совпадает с игрой', () => {
  it('монеты, сундук и уровень открытия — те же, что в игре', async () => {
    const M = await import('../src/core/economyModel');
    const { REMOTE_DEFAULTS } = await import('../src/analytics/remoteConfig');
    const T = await import('../src/core/trail');
    expect(M.TRAIL_COIN_MULT).toBe(REMOTE_DEFAULTS.daily_coin_mult);
    expect(M.TRAIL_CHEST_COINS).toBe(T.CHEST_COINS);
    expect(M.TRAIL_PERIOD).toBe(T.PERIOD_DAYS);
    expect(M.TRAIL_FROM).toBe(Modes.TRAIL_AFTER);
  });
});
