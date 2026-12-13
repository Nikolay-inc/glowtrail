// Проверка вёрстки под переводы (npm run i18n-check, ?audit=1): открывает каждый экран и окно игры и ищет
// надписи, которые вылезают за свой контейнер (UIText, кнопка, окно Modal) или за экран.
// Работает в браузере поверх настоящих сцен; скрипт scripts/i18n-check.ts управляет им через Playwright.

import Phaser from 'phaser';
import { itemCost, nextVillageObject, VILLAGE, villageById } from '../core/economy';
import { getLocale, keyOfText, missingKeys, t, tk } from '../i18n';
import { SETS, WARDROBE } from '../core/wardrobe';
import { ALL_DECOR_TYPES, BUILDINGS, DECOR_SLOTS, decorType, decorVariants, DISTRICTS, type DistrictId } from '../core/villageData';
import { LEVELS, worldById } from '../levels/index';
import { applyAction, canPlace, lossReason, previewTile, signalsLit, type GameState } from '../core/game';
import { solutionOf } from '../core/solver';
import { getEconomy, wallet } from '../meta';
import { SaveService } from '../save/SaveService';
import { ALL_RULES, resetModalGuard } from '../tutorial';
import { showCurrencyIntro, showDailyDialog } from '../ui/meta';
import { showNameDialog } from '../ui/NameDialog';
import { showExitDialog } from '../ui/exitDialog';
import { showNotEnough } from '../ui/notEnough';
import { showBloomGift } from '../ui/bloomGift';
import { showConsent } from '../scenes/ConsentScene';
import { fakeAds } from '../monetization/ads';
import { loadProducts, setMonetization } from '../monetization/index';
import { noStore, testStore } from '../monetization/store';
import { showBuyCoins, showStarterOffer } from '../ui/storeUi';
import { localDay } from '../profile';
import { mondayOf } from '../core/calendar';
import { QUEST_KINDS, type Quest, type QuestKind } from '../core/questState';
import { questText } from '../ui/questText';
import { periodDays, periodStart } from '../core/trail';
import { HIKE_AFTER, todayStr } from '../modes';
import { showTrailPanel } from '../ui/trailPanel';
import { showHikePanel } from '../ui/hikePanel';
import { showChestAd } from '../ui/chestAd';
import { overlap, type Box } from '../ui/gesture';
import { ellipsisLog, measure, type UIBox } from '../ui/UIText';
import { TYPE } from '../ui/typo';
import { graphicsBox } from '../ui/graphicsBox';

export interface Violation {
  view: string;
  key: string;
  text: string;
  /**
   * icon — текст на значке; covered — текст на чужой кнопке; center — значок не по центру подложки; font — мельче 13 pt;
   * hud — кнопки и карточки шапки карты (с бейджами и пульсацией) ближе 12 pt друг к другу; hudgap — облако и сундук
   * дальше 16 pt.
   */
  reason: 'box' | 'button' | 'panel' | 'screen' | 'rawid' | 'overlap' | 'icon' | 'covered' | 'center' | 'font' | 'break' | 'hud' | 'hudgap';
  over: number;
}

type Any = Record<string, (...a: unknown[]) => unknown>;
/** Горный город для проверки и скриншота: все постройки восстановлены, часть улучшена и в расцвете. */
export const MOUNTAIN_SHOWCASE: Record<string, number> = { mine: 3, forge: 2, 'cable-car': 1, 'crystal-cave': 2, 'goat-farm': 3, 'bell-tower': 2, 'hot-springs': 1, 'stone-bridge': 3, 'star-temple': 1, 'summit-beacon': 2 };
/** Открыть Горный город (уровни 30 и 60 пройдены): постройки по MOUNTAIN_SHOWCASE, улицы и украшения в половине слотов. */
function mountainOpen(level?: number) {
  SaveService.update((d) => {
    d.progress.stars[LEVELS[29].id] = Math.max(1, d.progress.stars[LEVELS[29].id] ?? 0);
    d.progress.stars[LEVELS[59].id] = Math.max(1, d.progress.stars[LEVELS[59].id] ?? 0);
    d.economy.buildings = { ...d.economy.buildings, ...(level === undefined ? MOUNTAIN_SHOWCASE : Object.fromEntries(Object.keys(MOUNTAIN_SHOWCASE).map((id) => [id, level]))) };
    d.economy.streets = { ...d.economy.streets, 'mountain:0': 3, 'mountain:1': 2, 'mountain:2': 1 };
    const placed: Record<string, number> = {};
    for (let s = 0; s < 24; s += 2) placed[`mountain:${s}`] = ((s / 2) % 5) % decorVariants(s);
    d.economy.decor = { owned: [...d.economy.decor.owned, ...Object.entries(placed).map(([k, n]) => `${k}:${n}`)], placed: { ...d.economy.decor.placed, ...placed } };
  });
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Карточка цели перед уровнем — убрать (окно победы и проигрыша в игре открываются уже после «Старт»). */
const dropGoalCard = async (s: unknown) => {
  const g = s as { goalCard?: Phaser.GameObjects.Container };
  for (let n = 0; n < 100 && !g.goalCard; n++) await sleep(100);
  g.goalCard?.destroy();
  g.goalCard = undefined;
};

/**
 * Смена района: карта въезжает сбоку (320 мс). На медленной машине (CI) за фиксированную паузу анимация не успевает —
 * ждём, пока карта и подписи встанут на место (не дольше 5 с), и ещё немного.
 */
async function settleMap(s: unknown) {
  const v = s as { map?: { x: number }; labels?: { x: number } };
  for (let n = 0; n < 50 && ((v.map?.x ?? 0) !== 0 || (v.labels?.x ?? 0) !== 0); n++) await sleep(100);
  await sleep(400);
}

/** Экраны и окна для проверки: имя → как открыть. */
function views(game: Phaser.Game): Record<string, () => Promise<void>> {
  const start = async (key: string, data?: object, wait = 900) => {
    // Сцену могла остановить другая (на медленной машине CI — запоздалый переход после загрузки): тогда за 6 с она
    // не станет активной — запускаем заново (до 3 раз), а не рисуем окно на остановленной сцене (displayList = null).
    for (let attempt = 0; attempt < 3; attempt++) {
      for (const s of game.scene.getScenes(true)) if (s.scene.key !== key) s.scene.stop();
      game.scene.start(key, data);
      // Сцены вроде Rules добавляются в игру только при первом запуске — берём сцену после start.
      // На медленной машине CI сцены изредка не оказывалось сразу после start — ждём до 5 с; нет и тогда —
      // ошибка со списком сцен игры и активных (раньше возвращался null и падал следующий вызов без подробностей).
      let scene = game.scene.getScene(key) as Phaser.Scene | null;
      for (let n = 0; n < 50 && !scene; n++) {
        await sleep(100);
        scene = game.scene.getScene(key) as Phaser.Scene | null;
      }
      if (!scene) throw new Error(`[audit] no scene ${key}; scenes: ${Object.keys((game.scene as unknown as { keys: object }).keys).join(', ') || '-'}; active: ${game.scene.getScenes(true).map((x) => x.scene.key).join(', ') || '-'}`);
      let created = Date.now();
      const onCreate = () => (created = Date.now());
      scene.sys.events.on(Phaser.Scenes.Events.CREATE, onCreate);
      await sleep(wait);
      // Экран мог перестроиться (смена размера/отступов → stretchLayout делает restart): окно, нарисованное на
      // выключающейся сцене, падает. Ждём, пока сцена активна и 400 мс не перезапускалась.
      const ready = () => scene.sys.isActive() && !!scene.sys.displayList && Date.now() - created >= 400;
      for (let n = 0; n < 60 && !ready(); n++) await sleep(100);
      scene.sys.events.off(Phaser.Scenes.Events.CREATE, onCreate);
      if (ready()) return scene;
      // Сцена сама передала управление другой (уровень → карточки правил) — так задумано, окно рисуется там.
      // Повторяем, только если не активно ничего или осталась сцена запуска (Boot, согласие, вступление).
      const active = game.scene.getScenes(true).map((x) => x.scene.key);
      console.warn(`[audit] ${key} not active (attempt ${attempt + 1}), active: ${active.join(", ") || "-"}`);
      if (active.some((k) => !['Boot', 'Consent', 'Intro'].includes(k))) return scene;
    }
    return game.scene.getScene(key);
  };
  const v: Record<string, () => Promise<void>> = {
    map: async () => void (await start('Menu')),
    daily: async () => {
      const s = await start('Menu');
      showDailyDialog(s, () => undefined);
      await sleep(500);
    },
    consent: async () => {
      const s = await start('Menu');
      showConsent(s, () => undefined);
      await sleep(500);
    },
    currency: async () => {
      const s = await start('Menu');
      showCurrencyIntro(s, () => undefined);
      await sleep(500);
    },
    name: async () => {
      const s = await start('Menu');
      showNameDialog(s, { title: t('name_title'), withAvatars: true, secondary: 'skip', onClose: () => undefined });
      await sleep(500);
    },
    // «Назад» на карте (Android): «Выйти из игры?».
    'menu-exit': async () => {
      const s = await start('Menu');
      showExitDialog(s);
      await sleep(500);
    },
    village: async () => void (await start('Village')),
    'village-bonuses': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.showBonuses();
      await sleep(500);
    },
    'village-restore': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.showBuilding(nextVillageObject(getEconomy()) ?? VILLAGE[0]);
      await sleep(500);
    },
    'village-locked': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.showBuilding(VILLAGE[VILLAGE.length - 1]);
      await sleep(500);
    },
    'village-restored': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.showRestored(VILLAGE[0], VILLAGE[0].reward);
      await sleep(1900);
    },
    'village-building-lit': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.showBuilding(VILLAGE[0]);
      await sleep(500);
    },
    'village-upgrade': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.showBuilding(VILLAGE[0]);
      await sleep(500);
    },
    'village-upgraded': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.showUpgraded('well', 2);
      await sleep(1900);
    },
    'village-edit': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.toggleEdit();
      await sleep(500);
    },
    'village-street': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.showStreet(1);
      await sleep(500);
    },
    'village-decor': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.showDecor(3);
      await sleep(500);
    },
    // Украшения с самым длинным словом в названиях на текущем языке (обычный экран — один тип, деревья).
    'village-decor-long': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.showDecor(longestDecorSlot('valley'));
      await sleep(500);
    },
    'village-cozy': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.showCozy();
      await sleep(500);
    },
    'village-quests': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.showQuests();
      await sleep(500);
    },
    // Задания с самыми длинными текстами на текущем языке (обычный экран зависит от того, что выпало сегодня).
    'village-quests-long': async () => {
      const mk = (kind: QuestKind, target: number, i: number, weekly = false): Quest => ({ id: `audit-${i}`, kind, target, progress: weekly ? 0 : i, reward: weekly ? { coins: 400 } : i === 2 ? { light: 4 } : { coins: 35 }, chest: weekly || undefined, resident: 'well', claimed: false });
      const kinds = [...QUEST_KINDS].sort((a, b) => questText(mk(b, 3, 0)).length - questText(mk(a, 3, 0)).length);
      const day = localDay(new Date());
      SaveService.update((d) => {
        d.economy.quests = { day, daily: kinds.slice(0, 3).map((k, i) => mk(k, 3, i)), rerolls: 0, week: mondayOf(day), weekly: mk(kinds[3], 35, 3, true) };
      });
      const s = (await start('Village')) as unknown as Any;
      s.showQuests();
      await sleep(500);
    },
    'village-forest-locked': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.switchDistrict(1);
      await settleMap(s);
    },
    'village-mountain': async () => {
      const s = (await start('Village')) as unknown as Any;
      s.switchDistrict(1);
      s.switchDistrict(1);
      await settleMap(s);
    },
    workshop: async () => void (await start('Workshop')),
    'not-enough': async () => {
      const s = await start('Workshop');
      showNotEnough(s, 'coins', 120);
      await sleep(500);
    },
    profile: async () => void (await start('Profile')),
    'profile-language': async () => {
      const s = (await start('Profile')) as unknown as Any;
      s.chooseLanguage();
      await sleep(500);
    },
    stats: async () => void (await start('Stats')),
    'goal-card': async () => void (await start('Game', { levelIndex: 24 }, 1400)),
    'lumo-tip': async () => {
      const s = (await start('Game', { levelIndex: 5 }, 1400)) as unknown as { tips: { show: (o: object) => void }; [k: string]: unknown };
      (s as unknown as Any).closeOverlay?.();
      s.tips.show({ text: t('tip_hint'), target: { x: 540, y: 1500 }, side: 'above' });
      await sleep(500);
    },
    win: async () => {
      const s = (await start('Game', { levelIndex: 12 }, 1400)) as unknown as Any;
      s.closeOverlay?.();
      await dropGoalCard(s);
      s.showWinPanel(3);
      await sleep(1600);
    },
    almost: async () => {
      const s = (await start('Game', { levelIndex: 12 }, 1400)) as unknown as Any;
      s.closeOverlay?.();
      s.showLosePanel();
      await sleep(700);
    },
    'hints-out': async () => {
      const s = (await start('Game', { levelIndex: 12 }, 1400)) as unknown as Any;
      s.closeOverlay?.();
      s.showBuyHintPanel();
      await sleep(600);
    },
  };
  // Р4: ролики и покупки (в аудите — тестовая реклама и тестовый магазин; «-web» — веб-версия без покупок).
  const fakeStore = () => {
    setMonetization({ store: testStore({ confirm: async () => false }) });
    return loadProducts();
  };
  v['win-double'] = async () => {
    const s = (await start('Game', { levelIndex: 12 }, 1400)) as unknown as Any & { reward: object };
    s.closeOverlay?.();
    await dropGoalCard(s);
    s.reward = { coins: 25, light: 6, bonusCoins: 3, bonusLight: 0 };
    s.showWinPanel(2);
    await sleep(1600);
  };
  v['almost-ad'] = async () => {
    SaveService.update((d) => void (d.economy.shop.plus3Day = localDay(new Date())));
    const s = (await start('Game', { levelIndex: 12 }, 1400)) as unknown as Any;
    s.closeOverlay?.();
    s.showLosePanel();
    await sleep(700);
    SaveService.update((d) => void (d.economy.shop.plus3Day = ''));
  };
  v.starter = async () => {
    // Награда дня уже забрана — её окно не откроется поверх набора.
    SaveService.update((d) => void (d.economy.daily = { ...d.economy.daily, lastDay: localDay(new Date()) }));
    const s = await start('Menu');
    showStarterOffer(s, 'shop');
    await sleep(500);
  };
  v['buy-coins'] = async () => {
    const s = await start('Workshop');
    showBuyCoins(s);
    await sleep(500);
  };
  v['buy-coins-web'] = async () => {
    setMonetization({ store: noStore });
    const s = await start('Workshop');
    showBuyCoins(s);
    await sleep(500);
    fakeStore();
  };
  v['shop-purchases'] = async () => void (await start('Shop', { tab: 'purchases' }));
  v['profile-privacy'] = async () => {
    const s = (await start('Profile')) as unknown as Any;
    s.showPrivacy();
    await sleep(500);
  };
  v['profile-sound'] = async () => {
    const s = (await start('Profile')) as unknown as Any;
    s.showSound();
    await sleep(500);
  };
  v['shop-purchases-web'] = async () => {
    setMonetization({ store: noStore });
    await start('Shop', { tab: 'purchases' });
    fakeStore();
  };
  // Покупки при пустом сторе (товары ещё не созданы в App Store Connect), пока список грузится и при товарах в сторе:
  // магазин (открываем сразу вкладку «Покупки»), профиль и «Не хватает монет». i18n-check (moneyViews) проверяет
  // по именам объектов: при empty/loading нет ни вкладки «Покупки», ни элементов с реальной ценой (money:*), ни
  // «Восстановить покупки» (restore); при ready — всё на месте.
  const storeModes = {
    empty: () => ({ ...testStore({ confirm: async () => false }), products: async () => [] }),
    loading: () => ({ ...testStore({ confirm: async () => false }), products: () => new Promise<never>(() => undefined) }),
    ready: () => testStore({ confirm: async () => false }),
  };
  const storeScreens: Record<string, () => Promise<void>> = {
    shop: async () => void (await start('Shop', { tab: 'purchases' })),
    profile: async () => void (await start('Profile')),
    'not-enough': async () => {
      const s = await start('Workshop');
      showNotEnough(s, 'coins', 120);
      await sleep(500);
    },
  };
  for (const [mode, make] of Object.entries(storeModes))
    for (const [screen, open] of Object.entries(storeScreens)) {
      if (mode === 'loading' && screen !== 'shop') continue;
      v[`store-${mode}-${screen}`] = async () => {
        setMonetization({ store: make() });
        if (mode !== 'loading') await loadProducts();
        else void loadProducts();
        await open();
        // Экран уже нарисован — тестовый магазин обратно для следующих экранов (этот сам не перерисовывается).
        await fakeStore();
      };
    }
  v['shop-purchases-owned'] = async () => {
    SaveService.update((d) => void (d.economy.shop.noAds = true));
    await start('Shop', { tab: 'purchases' });
    SaveService.update((d) => void (d.economy.shop.noAds = false));
  };
  for (const tab of ['lamp', 'road', 'arch'] as const) v[`shop-${tab}`] = async () => void (await start('Shop', { tab }));
  for (const part of ['hat', 'face', 'outfit', 'staff', 'accessory', 'pet', 'trail', 'sets'] as const) v[`wardrobe-${part}`] = async () => void (await start('Shop', { tab: 'wardrobe', part }));
  // Примерка вещи: плашка «значок → название → кнопка с ценой» и вещь «за деревню» (вместо цены — откуда она).
  for (const [k, id] of [['coins', 'hat-brim'], ['source', 'trail-aurora']] as const) {
    v[`wardrobe-try-${k}`] = async () => {
      const s = (await start('Shop', { tab: 'wardrobe', part: k === 'coins' ? 'hat' : 'trail' })) as unknown as Any;
      const it = WARDROBE.find((w) => w.id === id) ?? WARDROBE.find((w) => (k === 'coins' ? w.source === 'coins' : w.source !== 'coins'));
      s.tryOn(it);
      await sleep(500);
    };
  }
  // Раунд 4: окно подтверждения покупки (дешёвая — с галочкой «Больше не спрашивать», дорогая — без неё),
  // украшение, улучшение мастерской; окно набора; статистика на 90 уровней.
  const withCoins = async (fn: () => Promise<void>) => {
    SaveService.update((d) => void (d.economy.coinsEarned += 5000));
    await fn();
    SaveService.update((d) => void (d.economy.coinsEarned -= 5000));
  };
  const confirmItem = (pick: (w: (typeof WARDROBE)[number], c: { currency: string; amount: number }) => boolean, part: string) => async () =>
    withCoins(async () => {
      const s = (await start('Shop', { tab: 'wardrobe', part })) as unknown as Any;
      const e = getEconomy();
      const it = WARDROBE.find((w) => w.source === 'coins' && !e.wardrobe.owned.includes(w.id) && pick(w, itemCost(e, w.id)));
      s.buy(it);
      await sleep(500);
    });
  // Вещи за монеты все от 100 — недорогая покупка с галочкой: подсказка в мастерской (30 монет).
  v['buy-confirm'] = async () =>
    withCoins(async () => {
      // То же окно, что в мастерской (со значком подсказки), а не собранное здесь.
      const s = (await start('Workshop')) as unknown as { confirmHint: () => void };
      s.confirmHint();
      await sleep(500);
    });
  v['buy-confirm-light'] = confirmItem((w, c) => w.slot === 'hat' && c.currency === 'light', 'hat');
  v['buy-confirm-expensive'] = confirmItem((w, c) => w.slot === 'outfit' && c.currency === 'coins' && c.amount >= 100, 'outfit');
  v['buy-confirm-upgrade'] = async () =>
    withCoins(async () => {
      const s = (await start('Workshop')) as unknown as Any;
      s.buy('lantern');
      await sleep(500);
    });
  v['wardrobe-set-window'] = async () => {
    const s = (await start('Shop', { tab: 'wardrobe', part: 'sets' })) as unknown as Any;
    s.showSet('set-sea');
    await sleep(500);
  };
  // Статистика: все 90 уровней сыграны (часть пропущена), список прокручен к середине.
  v['stats-90'] = async () => {
    const keep = SaveService.load().log;
    SaveService.update((d) => {
      d.log = LEVELS.flatMap((l, i) => {
        const t0 = new Date(Date.UTC(2026, 10, 1, 10, i)).toISOString();
        const ev: (typeof d.log)[number][] = [];
        for (let a = 0; a < 1 + (i % 4); a++) ev.push({ t: t0, ev: 'start', level: l.id, attempt: a + 1 });
        if (i % 11 === 5) ev.push({ t: t0, ev: 'level_skipped', level: l.id });
        else ev.push({ t: t0, ev: 'win', level: l.id, stars: 1 + (i % 3), ms: 40000 + i * 9000 });
        if (i % 3 === 0) ev.push({ t: t0, ev: 'hint_used', level: l.id });
        return ev;
      });
    });
    const s = (await start('Stats')) as unknown as Any;
    s.scrollTo(0.5);
    SaveService.update((d) => void (d.log = keep));
    await sleep(300);
  };
  ALL_RULES.forEach((r, i) => (v[`rule-${r}`] = async () => void (await start('Rules', { cards: [...ALL_RULES], index: i, from: 'Menu', menuMode: true }, 1200))));
  // Награда испытания: выбор постройки для расцвета и «подарок ждёт» (нет постройки на 2-м уровне).
  const giftPending = () =>
    SaveService.update((d) => {
      if (!d.economy.challenges.earned.includes('audit-challenge')) d.economy.challenges.earned.push('audit-challenge');
      delete d.economy.challenges.bloomed['audit-challenge'];
    });
  v['win-challenge'] = async () => {
    giftPending();
    const s = (await start('Game', { levelIndex: 9 }, 1400)) as unknown as Any;
    s.closeOverlay?.();
    s.showWinPanel(3);
    // В игре окно открывается через 1,3 с после окна победы (таймер сцены); здесь — сразу.
    showBloomGift(s as unknown as Phaser.Scene, { street: 'valley:2' });
    await sleep(600);
  };
  v['bloom-gift'] = async () => {
    giftPending();
    const s = await start('Village');
    showBloomGift(s, { street: 'valley:1' });
    await sleep(500);
  };
  v['bloom-wait'] = async () => {
    giftPending();
    const keep = { ...getEconomy().buildings };
    SaveService.update((d) => (d.economy.buildings = Object.fromEntries(Object.entries(keep).map(([k, n]) => [k, Math.min(1, n)]))));
    const s = await start('Village');
    showBloomGift(s, { coins: 100 });
    await sleep(500);
    SaveService.update((d) => (d.economy.buildings = keep));
  };
  // Все постройки долины восстановлены (подписи с огоньками уровня) — обычный вид и «Украсить» с участком.
  const allLit = async (edit: boolean, plot: number | null) => {
    const keep = { ...getEconomy().buildings };
    SaveService.update((d) => (d.economy.buildings = { ...keep, well: 3, bakery: 2, workshop: 2, mill: 1, bridge: 3, garden: 1, chapel: 2, square: 1, lumo: 1, lighthouse: 1 }));
    const s = (await start('Village')) as unknown as Any & { plot: number | null };
    if (edit) {
      s.toggleEdit();
      if (plot !== null) s.selectPlot(plot);
    }
    await sleep(500);
    SaveService.update((d) => (d.economy.buildings = keep));
  };
  v['village-all'] = () => allLit(false, null);
  v['village-all-edit'] = () => allLit(true, 3);
  // Сцена «Lumo входит в лес» — кадр с названием мира и фразой (сцена не заканчивается сама).
  v['forest-intro'] = async () => void (await start('ForestIntro', { hold: true }, 2500));
  // Вершины: уровень по первому решению (без «отложить»). ghost — остановиться перед ходом, где лёд или ветер
  // понесут Lumo, и показать предпросмотр с лучом; иначе — сделать steps ходов.
  const peaksView = async (id: string, opts: { steps?: number; ghost?: boolean; fires?: number }) => {
    const level = LEVELS.find((l) => l.id === id);
    if (!level) return;
    const num = level.num;
    SaveService.update((d) => {
      for (const id of [...ALL_RULES.map((r) => `rule:${r}`), 'ice', 'drift', 'wind', 'signals', 'hint', 'undo'])
        if (!d.profile.tipsSeen.includes(id)) d.profile.tipsSeen.push(id);
    });
    type GS = Any & { state: GameState; goalCard?: Phaser.GameObjects.Container; board: Any; sys: Phaser.Scenes.Systems };
    let s = (await start('Game', { levelIndex: num - 1 }, 1600)) as unknown as GS;
    // На медленной машине (CI) сцена может ещё не быть готова — ждём поле и состояние партии.
    for (let n = 0; n < 80 && !(s?.sys?.isActive() && s.board && s.state && s.sys.displayList); n++) {
      await sleep(100);
      s = game.scene.getScene('Game') as unknown as GS;
    }
    if (!s?.sys?.isActive() || !s.board) return;
    // Карточка цели открывается через 650 мс после старта (на медленной машине позже) — ждём её и убираем.
    for (let n = 0; n < 40 && !s.goalCard; n++) await sleep(100);
    (s.goalCard as Phaser.GameObjects.Container | undefined)?.destroy();
    s.goalCard = undefined;
    const sol = solutionOf({ ...level, allowStash: false });
    let st = s.state;
    for (let k = 0; k < sol.length; k++) {
      const step = sol[k];
      const p = previewTile(st, step.kind);
      if (opts.ghost && p.cells.some((c) => c.forced)) {
        s.state = st;
        s.board.setRoad(st);
        s.refresh(false);
        s.board.showGhost(st, p);
        await sleep(800);
        return;
      }
      if (!opts.ghost && opts.fires === undefined && k >= (opts.steps ?? 0)) break;
      if (opts.fires !== undefined && signalsLit(st) >= opts.fires) break;
      st = applyAction(st, { type: 'place', slot: st.tray.indexOf(step.kind) });
    }
    s.state = st;
    s.board.setRoad(st);
    s.refresh(false);
    await sleep(1400);
  };
  v['peaks-ice'] = () => peaksView('peaks-01', { ghost: true });
  v['peaks-drift'] = () => peaksView('peaks-05', { steps: 0 });
  v['peaks-wind'] = () => peaksView('peaks-11', { ghost: true });
  v['peaks-signals'] = () => peaksView('peaks-21', { fires: 1 });
  // Сцена «Lumo поднимается в горы» — кадр с названием мира, сиянием и снегом.
  v['peaks-intro'] = async () => void (await start('PeaksIntro', { hold: true }, 2500));
  // Карта, прокрученная к переходу в «Туманный лес»: пока закрыт (дымка, замки, подсказка) и открытый.
  const mapForest = async () => {
    const s = (await start('Menu')) as unknown as { focusWorld: (id: string) => void };
    s.focusWorld('forest');
    await sleep(600);
  };
  v['map-forest-locked'] = mapForest;
  v['map-forest'] = async () => {
    SaveService.update((d) => {
      d.progress.stars[LEVELS[29].id] = Math.max(1, d.progress.stars[LEVELS[29].id] ?? 0);
      if (!d.progress.worlds.includes('forest')) d.progress.worlds.push('forest');
    });
    await mapForest();
  };
  // Карта у ворот «Ледяных вершин» (серпантин, пики, снег) — закрытые (подсказка) и открытые; без мира — пропуск.
  const peaksWorld = worldById('peaks');
  if (peaksWorld) {
    const mapPeaks = async () => {
      const s = (await start('Menu')) as unknown as { focusWorld: (id: string) => void };
      s.focusWorld('peaks');
      await sleep(600);
    };
    v['map-peaks-locked'] = mapPeaks;
    v['map-peaks'] = async () => {
      const last = LEVELS[LEVELS.indexOf(peaksWorld.levels[0]) - 1].id;
      SaveService.update((d) => {
        d.progress.stars[last] = Math.max(1, d.progress.stars[last] ?? 0);
        for (const w of ['forest', 'peaks']) if (!d.progress.worlds.includes(w)) d.progress.worlds.push(w);
      });
      await mapPeaks();
    };
  }
  // Открытый лесной квартал (последним: отмечает уровень 30 пройденным в сохранении проверки).
  v['village-forest'] = async () => {
    SaveService.update((d) => {
      d.progress.stars[LEVELS[29].id] = 2;
      d.economy.buildings = { ...d.economy.buildings, herbalist: 1, observatory: 2, 'swing-bridge': 3 };
    });
    await start('Village', { district: 'forest' }, 1000);
  };
  // Лес только что открыт: все постройки заброшены, ценник травницы (внизу карты) подсвечен как следующий.
  // Состояние задаём сами — раньше экран зависел от того, какой экран открывался в этой вкладке перед ним.
  v['village-forest-edit'] = async () => {
    SaveService.update((d) => {
      d.progress.stars[LEVELS[29].id] = Math.max(1, d.progress.stars[LEVELS[29].id] ?? 0);
      d.economy.buildings = Object.fromEntries(Object.entries(d.economy.buildings).filter(([id]) => BUILDINGS.find((b) => b.id === id)?.district !== 'forest'));
    });
    const s = (await start('Village', { district: 'forest' }, 1000)) as unknown as Any;
    s.toggleEdit();
    await sleep(500);
  };
  v['village-mountain-open'] = async () => {
    mountainOpen();
    await start('Village', { district: 'mountain' }, 1000);
  };
  v['village-mountain-edit'] = async () => {
    mountainOpen();
    const s = (await start('Village', { district: 'mountain' }, 1000)) as unknown as Any;
    s.toggleEdit();
    await sleep(500);
  };
  // Все постройки в расцвете (самые широкие рисунки — с пристройками) и все заброшены (ценники вместо огоньков).
  v['village-mountain-bloom'] = async () => {
    mountainOpen(3);
    const s = (await start('Village', { district: 'mountain' }, 1000)) as unknown as Any;
    s.toggleEdit();
    await sleep(500);
  };
  v['village-mountain-ruins'] = async () => {
    mountainOpen(0);
    const s = (await start('Village', { district: 'mountain' }, 1000)) as unknown as Any;
    s.toggleEdit();
    await sleep(500);
  };
  v['village-mountain-building'] = async () => {
    mountainOpen();
    const s = (await start('Village', { district: 'mountain' }, 1000)) as unknown as Any;
    s.showBuilding(villageById('bell-tower'));
    await sleep(500);
  };
  v['village-mountain-decor'] = async () => {
    mountainOpen();
    const s = (await start('Village', { district: 'mountain' }, 1000)) as unknown as Any;
    s.showDecor(3);
    await sleep(500);
  };
  v['village-mountain-decor-long'] = async () => {
    mountainOpen();
    const s = (await start('Village', { district: 'mountain' }, 1000)) as unknown as Any;
    s.showDecor(longestDecorSlot('mountain'));
    await sleep(500);
  };
  v['village-mountain-street'] = async () => {
    mountainOpen();
    const s = (await start('Village', { district: 'mountain' }, 1000)) as unknown as Any;
    s.showStreet(1);
    await sleep(500);
  };
  type GameView = {
    state: GameState;
    goalCard?: Phaser.GameObjects.Container;
    board: { setRoad: (st: GameState) => void; shadowDelayed: (label: string, herb: boolean) => void };
    refresh: (animate: boolean) => void;
    showLosePanel: () => void;
  };
  // Лес: карточка цели босса (кольца, туман, тень, травница и обсерватория), «Тень настигла» → «Почти!», подпись травницы.
  const forestLevel = async (index: number) => {
    SaveService.update((d) => {
      d.economy.buildings = { ...d.economy.buildings, herbalist: 3, observatory: 3 };
      for (const r of ALL_RULES) if (!d.profile.tipsSeen.includes(`rule:${r}`)) d.profile.tipsSeen.push(`rule:${r}`);
    });
    return (await start('Game', { levelIndex: index }, 1400)) as unknown as GameView;
  };
  /** Ходы плитками лотка (сначала повороты — длинная дорога), пока партия идёт и until не выполнено. */
  const wander = (st: GameState, until: (s: GameState) => boolean) => {
    for (let i = 0; i < 30 && st.status === 'playing' && !until(st); i++) {
      const order = [0, 1, 2].sort((a, b) => Number(['left', 'right'].includes(st.tray[b] ?? '')) - Number(['left', 'right'].includes(st.tray[a] ?? '')));
      const slot = order.find((j) => canPlace(st, st.tray[j] ?? null));
      if (slot === undefined) break;
      st = applyAction(st, { type: 'place', slot });
    }
    return st;
  };
  /** Уровень без карточки цели; prep — подготовить партию (ходы, резерв). */
  const levelView = async (index: number, prep?: (st: GameState) => GameState) => {
    SaveService.update((d) => {
      for (const id of [...ALL_RULES.map((r) => `rule:${r}`), 'ice', 'drift', 'wind', 'signals', 'hint', 'undo', 'stash'])
        if (!d.profile.tipsSeen.includes(id)) d.profile.tipsSeen.push(id);
    });
    let s = (await start('Game', { levelIndex: index }, 1400)) as unknown as GameView & { sys: Phaser.Scenes.Systems };
    for (let n = 0; n < 80 && !(s?.sys?.isActive() && s.board && s.state); n++) {
      await sleep(100);
      s = game.scene.getScene('Game') as unknown as typeof s;
    }
    // Карточка цели на медленной машине появляется не сразу (в прогоне i18n-check она однажды осталась на экране, и
    // номер костра «1» на поле попал «под» её кнопку «Старт») — ждём до 10 с и убираем.
    for (let n = 0; n < 100 && !s.goalCard; n++) await sleep(100);
    s.goalCard?.destroy();
    s.goalCard = undefined;
    if (prep) {
      s.state = prep(s.state);
      s.board.setRoad(s.state);
      s.refresh(false);
    }
    await sleep(900);
  };
  // Резерв: плитка лежит в резерве (ниша справа от лотка, бирюзовая рамка, подпись «Резерв»); и пустой резерв.
  v['level-reserve'] = () => levelView(11, (st) => applyAction(st, { type: 'stash', slot: 0, to: 0 }));
  v['level-reserve-empty'] = () => levelView(6);
  // Шапка уровня со всеми типами целей: фонари + арка (12), светлячки-цель (19), тень (41), «Побег» (51), огни (81).
  for (const n of [12, 19, 41, 51, 81]) v[`level-header-${n}`] = () => levelView(n - 1);
  // «Тропа из 14 фонарей»: часть дней периода пройдена, один — спасён заморозкой; сегодня — не пройдено / пройдено.
  const trailSetup = (todayDone: boolean) => {
    const today = todayStr();
    const start = periodStart(today);
    const days = periodDays(start).filter((d) => d < today);
    SaveService.update((d) => {
      const done = days.filter((_, i) => i % 3 !== 1);
      const frozen = days.filter((_, i) => i % 3 === 1).slice(0, 1);
      // Награда дня уже забрана — её окно не откроется поверх тропы.
      d.economy = { ...d.economy, daily: { ...d.economy.daily, lastDay: localDay(new Date()) }, trail: { ...d.economy.trail, done: todayDone ? [...done, today] : done, frozen, best: 5 } };
    });
  };
  for (const done of [false, true]) {
    v[done ? 'trail-panel-done' : 'trail-panel'] = async () => {
      trailSetup(done);
      const s = await start('Menu');
      showTrailPanel(s, { onGo: () => undefined });
      await sleep(500);
    };
  }
  // Расширенные ролики: заморозка пропуска роликом (бесплатная заморозка недели потрачена, вчера — пропуск).
  v['trail-panel-freeze'] = async () => {
    const today = todayStr();
    const days = periodDays(periodStart(today)).filter((d) => d < today);
    SaveService.update((d) => {
      // Пройдено всё до позавчера, позавчера — бесплатная заморозка недели, вчера — пропуск (серия рвётся).
      const before = days.slice(0, -2);
      d.economy = { ...d.economy, daily: { ...d.economy.daily, lastDay: localDay(new Date()) }, trail: { ...d.economy.trail, done: before, frozen: days.length >= 2 ? [days[days.length - 2]] : [], adFrozen: [], best: 5 } };
    });
    const s = await start('Menu');
    showTrailPanel(s, { onGo: () => undefined });
    await sleep(500);
  };
  // «Сундук за ролик»: можно открыть / пауза с таймером / «Без рекламы+» — «Забрать»; кнопка на карте с таймером.
  const chestSetup = (opened: number, ago: number) =>
    SaveService.update((d) => {
      const now = Date.now();
      d.economy.shop = { ...d.economy.shop, ads: { ...d.economy.shop.ads, day: localDay(new Date()), places: { ...(d.economy.shop.ads.day === localDay(new Date()) ? d.economy.shop.ads.places : {}), chest: opened }, chestAt: opened ? now - ago : 0 } };
      d.economy.daily = { ...d.economy.daily, lastDay: localDay(new Date()) };
    });
  v['chest-ad'] = async () => {
    chestSetup(0, 0);
    const s = await start('Menu');
    showChestAd(s);
    await sleep(500);
  };
  v['chest-ad-wait'] = async () => {
    chestSetup(1, 5 * 60_000);
    const s = await start('Menu');
    showChestAd(s);
    await sleep(500);
  };
  v['chest-ad-free'] = async () => {
    chestSetup(2, 40 * 60_000);
    SaveService.update((d) => void (d.economy.shop.noAds = true));
    const s = await start('Menu');
    showChestAd(s);
    await sleep(500);
    SaveService.update((d) => void (d.economy.shop.noAds = false));
  };
  v['map-chest-wait'] = async () => {
    chestSetup(1, 5 * 60_000);
    await mapWithModes();
  };
  // «Почти!» после «+3 плитки»: +2 плитки за ролик (главная кнопка) и с «Отменить ход» (отдельный ряд).
  v['almost-ad-tiles'] = async () => {
    await levelView(12);
    const s = game.scene.getScene('Game') as unknown as Any & { extraUsed: boolean; chapelUsed: boolean };
    s.closeOverlay?.();
    s.extraUsed = true;
    s.chapelUsed = true;
    s.showLosePanel();
    await sleep(700);
  };
  v['almost-ad-tiles-undo'] = async () => {
    await levelView(12, (st) => {
      // Один ход — чтобы на «Почти!» была «Отменить ход».
      const slot = st.tray.findIndex((k) => canPlace(st, k));
      return slot >= 0 ? applyAction(st, { type: 'place', slot }) : st;
    });
    const s = game.scene.getScene('Game') as unknown as Any & { extraUsed: boolean; chapelUsed: boolean };
    s.closeOverlay?.();
    s.extraUsed = true;
    s.chapelUsed = true;
    s.showLosePanel();
    await sleep(700);
  };
  // Деревня: на восстановление не хватает 1 света — «+1 свет за ролик».
  v['village-light-ad'] = async () => {
    const next = nextVillageObject(getEconomy()) ?? VILLAGE[0];
    SaveService.update((d) => {
      d.economy.shop = { ...d.economy.shop, ads: { ...d.economy.shop.ads, places: { ...d.economy.shop.ads.places, village_light: 0 } } };
    });
    const have = wallet().light;
    SaveService.update((d) => void (d.economy.lightShop += have - (next.cost - 1)));
    const s = (await start('Village')) as unknown as Any;
    s.showBuilding(next);
    await sleep(500);
    SaveService.update((d) => void (d.economy.lightShop -= have - (next.cost - 1)));
  };

  v['hike-panel'] = async () => {
    const s = await start('Menu');
    showHikePanel(s, { onGo: () => undefined });
    await sleep(500);
  };
  // Обе карточки режимов — «Тропа дня» и «Ночной поход» (поход — после уровня HIKE_AFTER): под правой карточкой —
  // сундук и облако, их зазор с бейджем «!» проверяет hudClashes. Звезда уровня — только на время открытия карты.
  const mapWithModes = async () => {
    const hikeLevel = LEVELS[HIKE_AFTER - 1].id;
    const had = SaveService.load().progress.stars[hikeLevel];
    SaveService.update((d) => void (d.progress.stars[hikeLevel] = Math.max(1, had ?? 0)));
    await start('Menu');
    SaveService.update((d) => {
      if (had === undefined) delete d.progress.stars[hikeLevel];
      else d.progress.stars[hikeLevel] = had;
    });
  };
  v['map-modes'] = async () => {
    trailSetup(false);
    await mapWithModes();
  };
  v['goal-card-forest'] = async () => void (await forestLevel(59));
  v['almost-shadow'] = async () => {
    const s = await forestLevel(40);
    s.goalCard?.destroy();
    s.goalCard = undefined;
    // Без травницы — тень догоняет на длинной петле.
    s.state = wander({ ...s.state, charms: 0 }, (x) => lossReason(x) === 'shadow');
    s.board.setRoad(s.state);
    s.refresh(false);
    s.showLosePanel();
    await sleep(1500);
  };
  v['shadow-herbalist'] = async () => {
    const s = await forestLevel(41);
    s.goalCard?.destroy();
    s.goalCard = undefined;
    s.state = wander(s.state, (x) => x.road.length >= 6);
    s.board.setRoad(s.state);
    s.refresh(false);
    s.board.shadowDelayed(t('shadow_delayed_herbalist'), true);
    await sleep(1400);
  };
  return v;
}

type Rect = { x: number; y: number; w: number; h: number };
const contains = (o: Rect, i: Rect, tol: number) => Math.max(o.x - i.x, i.x + i.w - (o.x + o.w), o.y - i.y, i.y + i.h - (o.y + o.h)) - tol;

/** Прямоугольник (-w/2..w/2, -h/2..h/2) в локальных координатах объекта → мир. */
function localRectToWorld(o: Phaser.GameObjects.Container, w: number, h: number, ox = 0.5, oy = 0.5): Rect {
  const m = o.getWorldTransformMatrix();
  const pts = [
    [-w * ox, -h * oy],
    [w * (1 - ox), -h * oy],
    [-w * ox, h * (1 - oy)],
    [w * (1 - ox), h * (1 - oy)],
  ].map(([x, y]) => m.transformPoint(x, y));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

function boundsOf(o: Phaser.GameObjects.GameObject): Rect {
  const b = (o as unknown as { getBounds: () => Phaser.Geom.Rectangle }).getBounds();
  return { x: b.x, y: b.y, w: b.width, h: b.height };
}

function shown(o: Phaser.GameObjects.GameObject): boolean {
  let p: Phaser.GameObjects.GameObject | null = o;
  while (p) {
    const q = p as unknown as { visible: boolean; alpha: number; parentContainer: Phaser.GameObjects.Container | null };
    if (!q.visible || q.alpha < 0.05) return false;
    p = q.parentContainer;
  }
  return true;
}

/** Внутренние id данных (постройки, районы, вещи, наборы, украшения) — в интерфейсе их быть не должно. */
/** Слот района, где у вариантов самое широкое слово названия (части по мягкому переносу и дефису); при равенстве — где вариантов больше. */
function longestDecorSlot(d: DistrictId): number {
  const widest = (slot: number) =>
    Math.max(...Array.from({ length: decorVariants(slot) }, (_, v) => tk(`decor.${decorType(slot, d)}.${v}`)).flatMap((n) => n.split(/[\s\u00ad]+|(?<=-)/).map((w) => measure(w, TYPE.caption))));
  let best = 0;
  for (let slot = 1; slot < DECOR_SLOTS; slot++) {
    const a = widest(slot), b = widest(best);
    if (a > b + 0.5 || (Math.abs(a - b) <= 0.5 && decorVariants(slot) > decorVariants(best))) best = slot;
  }
  return best;
}

const RAW_IDS = new Set<string>([...BUILDINGS.map((b) => b.id), ...DISTRICTS, ...WARDROBE.map((w) => w.id), ...SETS.map((s) => s.id), ...ALL_DECOR_TYPES]);
/** В псевдо-языке все переведённые буквы с акцентами: «голое» слово-id значит, что надпись мимо i18n. */
const rawIdIn = (s: string) => s.split(/[^a-z0-9-]+/).find((w) => w.length > 2 && RAW_IDS.has(w));

type LBox = Box & { kind: string; owner: number; id: string; road?: boolean };
/** Что с чем не должно перекрываться на карте деревни. */
const CLASH: Record<string, string[]> = { label: ['label', 'art'], slot: ['label', 'art', 'walker', 'street', 'slot'], street: ['label', 'art', 'street'] };

/** Карта деревни: подписи и ценники не под соседними постройками (лопастями), слоты и знаки улиц — ни на чём. */
export function villageOverlaps(boxes: LBox[], view: string, labels = true): Violation[] {
  const out: Violation[] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = 0; j < boxes.length; j++) {
      if (i === j) continue;
      const a = boxes[i];
      const b = boxes[j];
      if (!CLASH[a.kind]?.includes(b.kind)) continue;
      if (!labels && (a.kind === 'label' || b.kind === 'label')) continue;
      if (a.kind === b.kind && j < i) continue;
      // Своя подпись — под своим рисунком: это не перекрытие.
      if (a.kind === 'label' && b.kind === 'art' && a.owner === b.owner) continue;
      // Знак улицы на мосту — мост и есть улица.
      if (a.kind === 'street' && b.road) continue;
      if (overlap(a, b, 2)) out.push({ view, key: `${a.id} × ${b.id}`, text: `${a.kind} × ${b.kind}`, reason: 'overlap', over: 0 });
    }
  }
  return out;
}

/** Прямоугольник в мировых координатах для любого объекта: Graphics — по командам, остальное — getBounds. */
function worldBox(o: Phaser.GameObjects.GameObject): Rect | null {
  if (o instanceof Phaser.GameObjects.Graphics) {
    const b = graphicsBox(o);
    if (!b) return null;
    const m = o.getWorldTransformMatrix();
    const pts = [m.transformPoint(b.x, b.y), m.transformPoint(b.x + b.w, b.y), m.transformPoint(b.x, b.y + b.h), m.transformPoint(b.x + b.w, b.y + b.h)];
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  return typeof (o as unknown as { getBounds?: unknown }).getBounds === 'function' ? boundsOf(o) : null;
}

const parentOf = (o: Phaser.GameObjects.GameObject) => (o as unknown as { parentContainer: Phaser.GameObjects.Container | null }).parentContainer;
const isButton = (p: Phaser.GameObjects.GameObject) => p.constructor.name === 'Button' || (p as unknown as { buttonWidth?: number }).buttonWidth !== undefined;
function ancestors(o: Phaser.GameObjects.GameObject): Phaser.GameObjects.Container[] {
  const out: Phaser.GameObjects.Container[] = [];
  for (let p = parentOf(o); p; p = parentOf(p)) out.push(p);
  return out;
}
const interTol = (a: Rect, b: Rect) => Math.min(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Пересечения на экране и в окнах (допуск 2 px экрана): текст на значке (data 'icon') или на чужой кнопке,
 * значок не по центру своей подложки (контейнер с data 'badge'), текст в окне мельче 13 pt. Рука-подсказка (data
 * 'pointer') — не текст.
 */
export function layoutClashes(game: Phaser.Game, view: string): Violation[] {
  const out: Violation[] = [];
  const r = game.canvas.getBoundingClientRect();
  const css = r.width / game.scale.width;
  for (const scene of game.scene.getScenes(true)) {
    const px = scene.cameras.main.zoom * css;
    const texts: { o: Phaser.GameObjects.Text; b: Rect; anc: Phaser.GameObjects.Container[] }[] = [];
    const icons: { o: Phaser.GameObjects.GameObject; b: Rect; anc: Phaser.GameObjects.Container[] }[] = [];
    const buttons: { o: Phaser.GameObjects.Container; b: Rect }[] = [];
    const order = new Map<Phaser.GameObjects.GameObject, number>();
    const visit = (o: Phaser.GameObjects.GameObject) => {
      if (!shown(o)) return;
      order.set(o, order.size);
      // Рука-подсказка (data 'pointer') — не надпись: она и должна показывать на кнопку или плитку.
      if (o instanceof Phaser.GameObjects.Text && o.text.trim() && !o.getData('pointer')) texts.push({ o, b: boundsOf(o), anc: ancestors(o) });
      if (o.getData?.('icon')) {
        const b = worldBox(o);
        if (b) icons.push({ o, b, anc: ancestors(o) });
      }
      if (o instanceof Phaser.GameObjects.Container && isButton(o)) buttons.push({ o, b: localRectToWorld(o, o.width, o.height) });
      if (o instanceof Phaser.GameObjects.Container) {
        const badge = o.getData('badge') as { r: number } | undefined;
        const icon = badge ? o.list.find((ch) => ch.getData?.('icon')) : undefined;
        if (badge && icon) {
          const ib = worldBox(icon);
          const c = o.getWorldTransformMatrix();
          if (ib) {
            const dx = Math.abs(ib.x + ib.w / 2 - c.tx) * px;
            const dy = Math.abs(ib.y + ib.h / 2 - c.ty) * px;
            if (dx > 2 || dy > 2) out.push({ view, key: 'badge', text: `${dx.toFixed(1)}×${dy.toFixed(1)} px`, reason: 'center', over: Math.round(Math.max(dx, dy)) });
          }
        }
        for (const ch of o.list) visit(ch);
      }
    };
    scene.children.depthSort();
    for (const o of scene.children.list) visit(o);
    const keyOf = (o: Phaser.GameObjects.Text) => (o.getData('ui') as UIBox | undefined)?.key ?? keyOfText(o.text) ?? '?';
    // Прокручиваемое содержимое (карта, сетка вещей) уходит под закреплённые панели — так задумано.
    const scrolled = (anc: Phaser.GameObjects.Container[]) => anc.some((a) => a.getData('scroll'));
    // Открыто окно — проверяем только верхнее (последнее по порядку отрисовки): всё остальное затемнено под ним.
    let top: Phaser.GameObjects.Container | null = null;
    for (const tx of [...texts, ...icons]) for (const a of tx.anc) if (a.getData('panel') && (!top || order.get(a)! > order.get(top)!)) top = a;
    const inPanel = (anc: Phaser.GameObjects.Container[]) => !top || anc.includes(top);
    for (let i = buttons.length - 1; i >= 0; i--) {
      const anc = ancestors(buttons[i].o);
      if (scrolled(anc) || !inPanel(anc)) buttons.splice(i, 1);
    }
    for (const tx of texts) {
      if (scrolled(tx.anc) || !inPanel(tx.anc)) continue;
      for (const ic of icons) {
        // Значок и текст одной кнопки или одного «богатого» текста — это их собственная раскладка.
        if (tx.anc.some((a) => isButton(a) && ic.anc.includes(a))) continue;
        if (ic.anc.includes(tx.o as unknown as Phaser.GameObjects.Container)) continue;
        const ov = interTol(tx.b, ic.b) * px;
        if (ov > 2) out.push({ view, key: keyOf(tx.o), text: tx.o.text.slice(0, 60), reason: 'icon', over: Math.round(ov) });
      }
      for (const bt of buttons) {
        if (tx.anc.includes(bt.o)) continue;
        // Кнопка выше текста по слою (её содержимое) — текст на ней; текст поверх кнопки другой сцены не проверяем.
        if (bt.o.scene !== tx.o.scene) continue;
        const ov = interTol(tx.b, bt.b) * px;
        if (ov > 2) out.push({ view, key: keyOf(tx.o), text: tx.o.text.slice(0, 60), reason: 'covered', over: Math.round(ov) });
      }
      // В окне — не мельче 13 pt (подпись), с учётом сжатия UIText и уменьшения окна. В псевдо-языке тексты
      // искусственно длиннее на 40 % и законно сжимаются — шрифт проверяется на настоящих языках.
      if (getLocale() !== 'qps' && tx.anc.some((a) => a.getData('panel'))) {
        const fs = parseFloat(String(tx.o.style.fontSize)) * Math.abs(tx.o.scaleX) * tx.anc.reduce((k, a) => k * Math.abs(a.scaleX), 1) * px;
        if (fs < 12.5) out.push({ view, key: keyOf(tx.o), text: tx.o.text.slice(0, 60), reason: 'font', over: Math.round((13 - fs) * 10) / 10 });
      }
    }
  }
  return out;
}

/** Минимальный зазор между кнопками и карточками шапки карты, pt (как между кнопками в игре — SPACE.gap). */
const HUD_GAP_PT = 12;
/** Облако и сундук под ним — не дальше (раньше между ними была почти высота кнопки). */
const HUD_STACK_MAX_PT = 16;

/**
 * Шапка карты: кнопки (вход/облако, сундук, подарок) и карточки режимов (data 'hud') — прямоугольник в мире по
 * размеру объекта и наибольшему масштабу пульсации (data 'hudScale'), у карточек — вместе с бейджем «!» (data
 * 'hudBadge' — радиус с обводкой), даже если он сейчас скрыт (появится, когда режим доступен).
 */
function hudRect(o: Phaser.GameObjects.Container): Rect {
  const m = o.getWorldTransformMatrix();
  const k = Number(o.getData('hudScale') ?? 1);
  const w = ((o as unknown as { buttonWidth?: number }).buttonWidth ?? o.width) * k;
  const h = o.height * k;
  let r: Rect = { x: m.tx - w / 2, y: m.ty - h / 2, w, h };
  for (const ch of o.list) {
    const br = ch.getData?.('hudBadge') as number | undefined;
    if (!br) continue;
    const bm = (ch as Phaser.GameObjects.Container).getWorldTransformMatrix();
    const x0 = Math.min(r.x, bm.tx - br), y0 = Math.min(r.y, bm.ty - br);
    const x1 = Math.max(r.x + r.w, bm.tx + br), y1 = Math.max(r.y + r.h, bm.ty + br);
    r = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  return r;
}

/** Шапка карты: кнопки и карточки (с бейджами) не ближе 12 pt друг к другу; облако → сундук — 12–16 pt. */
export function hudClashes(game: Phaser.Game, view: string): Violation[] {
  const out: Violation[] = [];
  const css = game.canvas.getBoundingClientRect().width / game.scale.width;
  for (const scene of game.scene.getScenes(true)) {
    if (scene.scene.key !== 'Menu') continue;
    const px = scene.cameras.main.zoom * css;
    const items: { key: string; r: Rect }[] = [];
    const visit = (o: Phaser.GameObjects.GameObject) => {
      if (!shown(o)) return;
      if (o instanceof Phaser.GameObjects.Container) {
        const key = o.getData('hud') as string | undefined;
        if (key) items.push({ key, r: hudRect(o) });
        for (const ch of o.list) visit(ch);
      }
    };
    for (const o of scene.children.list) visit(o);
    // Карточки режимов между собой — их собственный ряд; правило — для кнопок шапки (с карточками и друг с другом).
    const cards = new Set(['trail', 'hike']);
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (cards.has(items[i].key) && cards.has(items[j].key)) continue;
        const a = items[i].r, b = items[j].r;
        const gx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
        const gy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
        const gap = Math.max(gx, gy) * px;
        if (gap < HUD_GAP_PT - 0.5) out.push({ view, key: `${items[i].key} × ${items[j].key}`, text: `${gap.toFixed(1)} pt`, reason: 'hud', over: Math.round((HUD_GAP_PT - gap) * 10) / 10 });
      }
    }
    // Облако (вход) и сундук — столбиком, через 12 pt: не больше 16 pt (без пульсации сундука — по его кнопке).
    const auth = items.find((x) => x.key === 'auth');
    const chest = findHud(scene, 'chest');
    if (auth && chest) {
      const m = chest.getWorldTransformMatrix();
      const gap = (m.ty - chest.height / 2 - (auth.r.y + auth.r.h)) * px;
      if (gap > HUD_STACK_MAX_PT + 0.5) out.push({ view, key: 'auth → chest', text: `${gap.toFixed(1)} pt`, reason: 'hudgap', over: Math.round((gap - HUD_STACK_MAX_PT) * 10) / 10 });
    }
  }
  return out;
}

function findHud(scene: Phaser.Scene, key: string): Phaser.GameObjects.Container | null {
  let found: Phaser.GameObjects.Container | null = null;
  const visit = (o: Phaser.GameObjects.GameObject) => {
    if (found || !(o instanceof Phaser.GameObjects.Container) || !shown(o)) return;
    if (o.getData('hud') === key) found = o;
    else for (const ch of o.list) visit(ch);
  };
  for (const o of scene.children.list) visit(o);
  return found;
}

/** Надписи активных сцен, которые вылезают за свой контейнер, кнопку, окно или экран, и надписи с id вместо названия. */
export function check(game: Phaser.Game, view: string): Violation[] {
  const out: Violation[] = [];
  out.push(...layoutClashes(game, view));
  out.push(...hudClashes(game, view));
  for (const scene of game.scene.getScenes(true)) {
    const boxes = (scene as unknown as { boxes?: LBox[]; modal?: unknown }).boxes;
    // Подписи в псевдо-языке искусственно длинные: их перекрытия проверяются на настоящих языках (второй проход i18n-check).
    if (scene.scene.key === 'Village' && boxes) out.push(...villageOverlaps(boxes, view, getLocale() !== 'qps'));
  }
  for (const scene of game.scene.getScenes(true)) {
    const cam = scene.cameras.main;
    const screen: Rect = { x: cam.worldView.x, y: cam.worldView.y, w: cam.worldView.width, h: cam.worldView.height };
    const visit = (o: Phaser.GameObjects.GameObject) => {
      const isText = o instanceof Phaser.GameObjects.Text;
      const ui = o.getData?.('ui') as UIBox | undefined;
      const parent = (o as unknown as { parentContainer: Phaser.GameObjects.Container | null }).parentContainer;
      const insideRich = isText && !!parent?.getData('ui') && !(parent instanceof Phaser.GameObjects.Text);
      if ((isText && !insideRich && (o as Phaser.GameObjects.Text).text.trim()) || (o instanceof Phaser.GameObjects.Container && ui)) {
        if (shown(o)) {
          const b = boundsOf(o);
          const src = ui?.src ?? (o as Phaser.GameObjects.Text).text;
          const key = ui?.key ?? keyOfText(src) ?? '?';
          const push = (reason: Violation['reason'], over: number) => over > 0 && out.push({ view, key, text: src.slice(0, 80), reason, over: Math.round(over) });
          // За экран — только если надпись видна частично (целиком за краем — прокрутка карты/сетки).
          const outside = b.x > screen.x + screen.w || b.x + b.w < screen.x || b.y > screen.y + screen.h || b.y + b.h < screen.y;
          let scrolled = false;
          for (let q = parent; q; q = (q as unknown as { parentContainer: Phaser.GameObjects.Container | null }).parentContainer) if (q.getData('scroll')) scrolled = true;
          if (!outside && !scrolled) push('screen', contains(screen, b, 2));
          const raw = getLocale() === 'qps' ? rawIdIn((o instanceof Phaser.GameObjects.Text ? o.text : '') || src) : undefined;
          if (raw) out.push({ view, key, text: src.slice(0, 80), reason: 'rawid', over: 0 });
          // Слово разорвано не по мягкому переносу и не у дефиса (UIText, крайний случай). В псевдо-языке слова
          // искусственно длинные — проверяем на настоящих языках.
          if (ui?.broken && getLocale() !== 'qps') out.push({ view, key, text: (o instanceof Phaser.GameObjects.Text ? o.text : src).replace(/\n/g, '⏎').slice(0, 80), reason: 'break', over: 0 });
          if (ui && parent !== null && o instanceof Phaser.GameObjects.Text) {
            const ox = o.originX;
            const oy = o.originY;
            const m = parent ? parent.getWorldTransformMatrix() : null;
            const corner = (x: number, y: number) => (m ? m.transformPoint(x, y) : { x, y });
            const a = corner(o.x - ox * ui.w * o.scaleX, o.y - oy * ui.h * o.scaleY);
            const c2 = corner(o.x + (1 - ox) * ui.w * o.scaleX, o.y + (1 - oy) * ui.h * o.scaleY);
            push('box', contains({ x: Math.min(a.x, c2.x), y: Math.min(a.y, c2.y), w: Math.abs(c2.x - a.x), h: Math.abs(c2.y - a.y) }, b, 3));
          } else if (ui && o instanceof Phaser.GameObjects.Text) {
            push('box', contains({ x: o.x - o.originX * ui.w, y: o.y - o.originY * ui.h, w: ui.w, h: ui.h }, b, 3));
          }
          // Внутри кнопки и окна.
          let p = parent;
          while (p) {
            if (p.constructor.name === 'Button' || (p as unknown as { buttonWidth?: number }).buttonWidth !== undefined) push('button', contains(localRectToWorld(p, p.width, p.height), b, 4));
            const panel = p.getData('panel') as { w: number; h: number } | undefined;
            if (panel) push('panel', contains(localRectToWorld(p, panel.w, panel.h), b, 4));
            p = (p as unknown as { parentContainer: Phaser.GameObjects.Container | null }).parentContainer;
          }
        }
      }
      if (o instanceof Phaser.GameObjects.Container) for (const ch of o.list) visit(ch);
    };
    for (const o of scene.children.list) visit(o);
  }
  return out;
}

export function install(game: Phaser.Game) {
  (globalThis as { __glowAudit?: boolean }).__glowAudit = true;
  // Ролики и покупки видны во всех окнах: тестовая реклама и тестовый магазин (цены с пометкой «test»).
  setMonetization({ ads: fakeAds({ ms: 0 }), store: testStore({ confirm: async () => false }) });
  void loadProducts();
  const v = views(game);
  // Boot сам запускает карту (scene.start('Menu')), когда отработает create. На свежей вкладке медленной машины (CI)
  // это бывает уже после того, как проверка открыла свой экран: карта перезапускается, и окно, открытое на ней,
  // падает (displayList = null). Поэтому первый экран открываем только после того, как Boot закончил.
  const booted = (async () => {
    for (let n = 0; n < 300 && !((game.scene.getScene('Boot')?.sys.settings.status ?? 0) >= Phaser.Scenes.SHUTDOWN); n++) await sleep(100);
    await sleep(500);
  })();
  (window as unknown as { __audit: object }).__audit = {
    views: Object.keys(v),
    locale: () => getLocale(),
    open: async (name: string) => {
      await booted;
      await v[name]();
    },
    check: (name: string) => check(game, name),
    ellipsis: () => ellipsisLog.splice(0),
    /**
     * Проверка касаний: открыть деревню и вернуть экранные точки (CSS px) центра рисунка и подписи постройки —
     * i18n-check нажимает туда мышью и ждёт окно постройки (`modalOpen`).
     */
    tapTargets: async (id: string, district = 'valley') => {
      await booted;
      for (const sc of game.scene.getScenes(true)) if (sc.scene.key !== 'Village') sc.scene.stop();
      // Лесной квартал открывается после уровня 30.
      if (district === 'forest') SaveService.update((d) => (d.progress.stars[LEVELS[29].id] = Math.max(1, d.progress.stars[LEVELS[29].id] ?? 0)));
      // Горный город — после уровня 60; постройки восстановлены (подписи с огоньками).
      if (district === 'mountain') mountainOpen();
      game.scene.start('Village', { district });
      await sleep(900);
      // Ждём, пока сцена запустится и нарисует карту (камера есть только у работающей сцены).
      let s = game.scene.getScene('Village') as unknown as { boxes: LBox[]; cameras: Phaser.Cameras.Scene2D.CameraManager; sys: Phaser.Scenes.Systems };
      for (let n = 0; n < 100 && !(s?.sys.isActive() && s.cameras?.main && s.boxes?.length); n++) {
        await sleep(100);
        s = game.scene.getScene('Village') as unknown as typeof s;
      }
      const cam = s.cameras.main;
      const r = game.canvas.getBoundingClientRect();
      const k = r.width / game.scale.width;
      const toScreen = (x: number, y: number) => ({ x: r.left + (x - cam.worldView.x) * cam.zoom * k, y: r.top + (y - cam.worldView.y) * cam.zoom * k });
      const at = (kind: string) => {
        const b = s.boxes.find((x) => x.kind === kind && x.id === id);
        // Рисунок — чуть ниже середины (у лопастей мельницы середина прямоугольника — в небе), подпись — по центру.
        return b ? toScreen(b.x + b.w / 2, kind === 'art' ? b.y + b.h * 0.7 : b.y + b.h / 2) : null;
      };
      return { art: at('art'), label: at('label') };
    },
    /**
     * Проверка касаний магазина (scripts/tap-check.ts): открыть вкладку, прокрутить список (0 — верх, 1 — низ) и
     * вернуть экранные точки (CSS px) вкладок, кнопок покупки в списке и границы видимой области списка.
     */
    shopProbe: async (tab: string, part: string, k: number) => {
      await booted;
      const s = (await (async () => {
        for (const sc of game.scene.getScenes(true)) if (sc.scene.key !== 'Shop') sc.scene.stop();
        game.scene.start('Shop', { tab, part, quiet: true });
        await sleep(700);
        let sc = game.scene.getScene('Shop') as Phaser.Scene;
        for (let n = 0; n < 60 && !(sc?.sys.isActive() && sc.cameras?.main); n++) {
          await sleep(100);
          sc = game.scene.getScene('Shop') as Phaser.Scene;
        }
        return sc;
      })()) as Phaser.Scene & { scrollTo: (k: number) => void };
      s.scrollTo(k);
      await sleep(100);
      // Вкладки рисуются в create; на медленной машине проба могла прийти раньше (tap-check однажды упал на
      // pr.tabs['part:hat'] = undefined) — ждём, пока есть вкладки магазина (и гардероба на его вкладке), до 3 с.
      let pr = probeOf(game, s);
      for (let n = 0; n < 30 && !(Object.keys(pr.tabs).some((t) => t.startsWith('tab:')) && (tab !== 'wardrobe' || Object.keys(pr.tabs).some((t) => t.startsWith('part:')))); n++) {
        await sleep(100);
        pr = probeOf(game, s);
      }
      return pr;
    },
    /**
     * Кнопка «Назад» в левом верхнем углу (мастерская): экранный прямоугольник (CSS px) — tap-check жмёт в 10 px от
     * левого края экрана, в зоне системного жеста, и ждёт возврата в деревню (`activeScene`).
     */
    backProbe: async () => {
      await booted;
      for (const sc of game.scene.getScenes(true)) if (sc.scene.key !== 'Workshop') sc.scene.stop();
      game.scene.start('Workshop');
      let s = game.scene.getScene('Workshop') as Phaser.Scene;
      for (let n = 0; n < 60 && !(s?.sys.isActive() && s.cameras?.main && s.children.list.length); n++) {
        await sleep(100);
        s = game.scene.getScene('Workshop') as Phaser.Scene;
      }
      await sleep(300);
      const btn = s.children.list.find((o) => o.name === 'back') as Phaser.GameObjects.Container | undefined;
      if (!btn) return null;
      const cam = s.cameras.main;
      const r = game.canvas.getBoundingClientRect();
      const k = r.width / game.scale.width;
      // Центр — по матрице (getBounds у кнопки до первого кадра пустой), размер — setSize кнопки.
      const m = btn.getWorldTransformMatrix();
      const cx = r.left + (m.tx - cam.worldView.x) * cam.zoom * k;
      const cy = r.top + (m.ty - cam.worldView.y) * cam.zoom * k;
      const hw = (btn.width / 2) * cam.zoom * k;
      const hh = (btn.height / 2) * cam.zoom * k;
      return { left: cx - hw, top: cy - hh, right: cx + hw, bottom: cy + hh };
    },
    /** Надписи активных сцен: текст (как показан), исходник и кегль в CSS px (pt) с учётом масштабов и камеры. */
    texts: () => {
      const r = game.canvas.getBoundingClientRect();
      const css = r.width / game.scale.width;
      const out: { text: string; src?: string; pt: number; name: string }[] = [];
      for (const sc of game.scene.getScenes(true)) {
        const px = sc.cameras.main.zoom * css;
        const visit = (o: Phaser.GameObjects.GameObject, k: number, name: string) => {
          if (!shown(o)) return;
          const n = o.name || name;
          if (o instanceof Phaser.GameObjects.Text && o.text.trim())
            out.push({ text: o.text, src: (o.getData('ui') as UIBox | undefined)?.src, pt: Math.round(parseFloat(String(o.style.fontSize)) * Math.abs(o.scaleX) * k * px * 10) / 10, name: n });
          if (o instanceof Phaser.GameObjects.Container) for (const ch of o.list) visit(ch, k * Math.abs(o.scaleX), n);
        };
        for (const o of sc.children.list) visit(o, 1, '');
      }
      return out;
    },
    /** Какие сцены сейчас активны (без служебных). */
    activeScene: () => game.scene.getScenes(true).map((sc) => sc.scene.key),
    /**
     * Шапка карты (с карточками режимов и сундуком): экранные прямоугольники кнопок и карточек (data 'hud', CSS px,
     * без пульсации) и бейджей «!» карточек — tap-check жмёт на край сундука и на бейдж и ждёт своё окно.
     */
    hudProbe: async () => {
      await booted;
      await v['map-modes']();
      resetModalGuard();
      const s = game.scene.getScene('Menu') as Phaser.Scene;
      const cam = s.cameras.main;
      const r = game.canvas.getBoundingClientRect();
      const k = r.width / game.scale.width;
      const scr = (x: number, y: number) => ({ x: r.left + (x - cam.worldView.x) * cam.zoom * k, y: r.top + (y - cam.worldView.y) * cam.zoom * k });
      const out: Record<string, { left: number; top: number; right: number; bottom: number; badge?: { x: number; y: number } }> = {};
      const visit = (o: Phaser.GameObjects.GameObject) => {
        if (!(o instanceof Phaser.GameObjects.Container) || !shown(o)) return;
        const key = o.getData('hud') as string | undefined;
        if (key) {
          const m = o.getWorldTransformMatrix();
          const w = (o as unknown as { buttonWidth?: number }).buttonWidth ?? o.width;
          const a = scr(m.tx - w / 2, m.ty - o.height / 2);
          const b = scr(m.tx + w / 2, m.ty + o.height / 2);
          const badge = o.list.find((ch) => ch.getData?.('hudBadge') && shown(ch)) as Phaser.GameObjects.Container | undefined;
          const bm = badge?.getWorldTransformMatrix();
          out[key] = { left: a.x, top: a.y, right: b.x, bottom: b.y, badge: bm ? scr(bm.tx, bm.ty) : undefined };
        }
        for (const ch of o.list) visit(ch);
      };
      for (const o of s.children.list) visit(o);
      return out;
    },
    /** Открытые окна с id (Modal opts.id) во всех активных сценах; closePanels — убрать их сразу. */
    panels: () => {
      const ids: string[] = [];
      for (const sc of game.scene.getScenes(true)) {
        const visit = (o: Phaser.GameObjects.GameObject) => {
          if (!shown(o)) return;
          const p = o.getData?.('panel') as { id?: string } | undefined;
          if (p?.id) ids.push(p.id);
          if (o instanceof Phaser.GameObjects.Container) for (const ch of o.list) visit(ch);
        };
        for (const o of sc.children.list) visit(o);
      }
      return ids;
    },
    /** Текущее состояние магазина без перезапуска (после касаний). */
    shopState: () => {
      const s = game.scene.getScene('Shop') as Phaser.Scene;
      return probeOf(game, s);
    },
    /** Сколько трат и окон подтверждения в логе. */
    spendCount: () => SaveService.load().log.filter((e) => e.ev === 'currency_spend' || e.ev === 'purchase_confirm_shown' || e.ev === 'wardrobe_buy').length,
    /** Открыто ли окно (Modal) в сцене магазина — и закрыть его. */
    shopModal: () => {
      const s = game.scene.getScene('Shop') as Phaser.Scene;
      const panels = s.children.list.filter((o) => o instanceof Phaser.GameObjects.Container && (o as Phaser.GameObjects.Container).list.some((c) => (c as Phaser.GameObjects.Container).getData?.('panel')));
      panels.forEach((p) => p.destroy());
      return panels.length;
    },
    /** Раскладка карты деревни (прямоугольники и границы свободной области) — для подбора LAYOUT/SLOTS. */
    villageBoxes: () => {
      const s = game.scene.getScene('Village') as unknown as { boxes: LBox[]; yTop: number; yBot: number };
      return { boxes: s.boxes, yTop: s.yTop, yBot: s.yBot };
    },
    /** Что под указателем в деревне (отладка касаний). */
    hit: () => {
      const s = game.scene.getScene('Village');
      return s.input.hitTestPointer(game.input.activePointer).map((o) => `${o.type} d${(o as unknown as { depth: number }).depth} w${(o as unknown as { width: number }).width}`);
    },
    /** Открыто ли окно в деревне (и закрыть его). */
    modalOpen: () => {
      const s = game.scene.getScene('Village') as unknown as { modal?: { close: (silent?: boolean) => void; root: Phaser.GameObjects.Container } };
      const m = s?.modal;
      // Убрать сразу (без анимации закрытия): затемнение окна иначе перехватит следующее нажатие проверки.
      m?.close(true);
      m?.root.destroy();
      return !!m;
    },
    /**
     * Покупки на экране (проверка «нет товаров — нет покупок»): имена объектов активных сцен — вкладка «Покупки»
     * (`tab:purchases`), элементы с реальной ценой и «Докупить» (`money:*`), «Восстановить покупки» (`restore`).
     */
    money: () => {
      const out: string[] = [];
      const visit = (o: Phaser.GameObjects.GameObject) => {
        if (o.name === 'tab:purchases' || o.name === 'restore' || o.name.startsWith('money:')) out.push(o.name);
        if (o instanceof Phaser.GameObjects.Container) o.list.forEach(visit);
      };
      for (const sc of game.scene.getScenes(true)) sc.children.list.forEach(visit);
      return out;
    },
    /** Ключи без перевода, показанные с прошлого вызова. */
    missing: () => {
      const out = [...missingKeys];
      missingKeys.clear();
      return out;
    },
  };
}

/** Экранные точки магазина: вкладки (по имени), кнопки покупки, видимая область списка, текущая вкладка. */
function probeOf(game: Phaser.Game, s: Phaser.Scene) {
  const cam = s.cameras.main;
  const r = game.canvas.getBoundingClientRect();
  const k = r.width / game.scale.width;
  const toScreen = (x: number, y: number) => ({ x: r.left + (x - cam.worldView.x) * cam.zoom * k, y: r.top + (y - cam.worldView.y) * cam.zoom * k });
  const tabs: Record<string, { x: number; y: number }> = {};
  const buys: { id: string; x: number; y: number; wy: number }[] = [];
  let clip: Box | null = null;
  const visit = (o: Phaser.GameObjects.GameObject) => {
    const name = o.name;
    if (o instanceof Phaser.GameObjects.Container) {
      const c = o.getData('clip') as Box | undefined;
      if (c) clip = c;
      const m = o.getWorldTransformMatrix();
      if (name.startsWith('tab:') || name.startsWith('part:')) tabs[name] = toScreen(m.tx, m.ty);
      if (name.startsWith('buy:')) buys.push({ id: name.slice(4), ...toScreen(m.tx, m.ty), wy: m.ty });
      o.list.forEach(visit);
    }
  };
  s.children.list.forEach(visit);
  const box = clip as Box | null;
  const area = box ? { top: toScreen(0, box.y).y, bottom: toScreen(0, box.y + box.h).y } : null;
  const data = s.sys.settings.data as { tab?: string; part?: string } | undefined;
  const sc = s as unknown as { tab: string; part: string };
  return { tabs, buys, area, tab: sc.tab ?? data?.tab, part: sc.part ?? data?.part };
}
