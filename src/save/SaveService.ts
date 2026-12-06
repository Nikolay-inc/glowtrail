// SaveService — единая точка сохранения игры: load/save и версия формата.
// Сейчас данные лежат в localStorage; чтобы перейти на облако, достаточно подменить бэкенд
// (setBackend) на реализацию с тем же интерфейсом — остальной код игры не меняется.

import { avatarIndex } from '../core/wardrobe';
import { isLang } from '../i18n';
import { defaultEconomy, economyFromProgress, normalizeEconomy, type Economy } from '../core/economy';
import type { ConfirmMode } from '../core/purchaseConfirm';

export const SAVE_VERSION = 15;
export const SAVE_KEY = 'glowtrail.save';
/** Старый формат (до SaveService): прогресс и лог лежали в двух ключах. */
export const LEGACY_KEYS = { progress: 'glowtrail.progress.v1', log: 'glowtrail.log.v1' } as const;
export const MAX_LOG = 2000;

/** Все записи прогресса — по постоянному id уровня («valley-07»), а не по номеру. */
export interface Progress {
  /** Открытые уровни (id). Первый уровень открыт всегда. */
  unlocked: string[];
  /** Лучшие звёзды по уровням. */
  stars: Record<string, number>;
  /** Сколько раз начинали каждый уровень. */
  attempts: Record<string, number>;
  /** Поражений подряд на уровне (сбрасывается победой). */
  lossStreak: Record<string, number>;
  /** Пропущенные уровни. */
  skipped: Record<string, boolean>;
  /** Лучший сбор светлячков на уровне. */
  fireflies: Record<string, number>;
  /** Звуки (эффекты) выключены. */
  muted: boolean;
  /** Ночная музыка включена (настройка устройства). */
  music: boolean;
  /** Вибрация (настройка устройства, в облако не уходит). */
  vibration: boolean;
  /** Громкость эффектов 0–1 (ползунок «Звуки»; настройка устройства). Выключатель — `muted`. */
  sfxVolume: number;
  /** Громкость музыки 0–1 (ползунок «Музыка»; настройка устройства). Выключатель — `music`. */
  musicVolume: number;
  /** Язык интерфейса (ru / en / uk); пусто — язык системы. Настройка устройства. */
  language: string;
  /**
   * Анонимная статистика (Firebase Analytics): '' — ещё не спрашивали, 'yes' / 'no' — выбор игрока
   * (экран согласия при первом запуске в ЕС, переключатель в профиле). Настройка устройства.
   */
  analytics: AnalyticsChoice;
  /**
   * Миры, в которые игрок уже вошёл (короткая сцена входа показана один раз): «valley» есть всегда,
   * «forest» — после сцены «Lumo входит в лес». При слиянии с облаком — объединение.
   */
  worlds: string[];
  /**
   * Первый запуск приложения: согласие на рекламу (форма Google UMP) и запрос ATT уже пройдены — второй раз
   * при запуске не спрашиваем (форму UMP SDK покажет сам, если согласие устарело). Настройка устройства.
   */
  privacyAsked: boolean;
  /**
   * Напоминание о «Ежедневной тропе» в 19:00 (только в приложении): '' — ещё не спрашивали (спросим после 3-й
   * пройденной тропы), 'on' — включено, 'off' — отказался или выключил в профиле. Настройка устройства.
   */
  reminder: ReminderChoice;
  /**
   * Подтверждение покупок за монеты и свет: '' — спрашивать всегда, 'expensive' — только дорогие (галочка
   * «Больше не спрашивать» в окне покупки; вернуть — «Подтверждать покупки» в профиле). Настройка устройства.
   */
  confirmBuys: ConfirmMode;
}

export type ReminderChoice = '' | 'on' | 'off';

export type AnalyticsChoice = '' | 'yes' | 'no';

/**
 * Профиль игрока. Локальный, но готов к привязке облачного аккаунта: playerId — постоянный
 * случайный UUID, по нему профиль потом свяжется с аккаунтом на сервере.
 */
export interface Profile {
  playerId: string;
  /** Имя, которое ввёл игрок; null — не задано (показываем «Путник»). */
  name: string | null;
  /** Номер аватарки (0–7). */
  avatar: number;
  createdAt: string;
  /** Окно «Как тебя зовут?» уже показывали. */
  nameAsked: boolean;
  /** Предложение войти или зарегистрироваться уже показывали (после первой победы). */
  authPrompted: boolean;
  /** Обучение (вступление и уровни 1–3) пройдено. */
  tutorialDone: boolean;
  /** Какие подсказки Lumo уже показывали (каждая — один раз). */
  tipsSeen: string[];
  /** Сколько раз игрок пользовался подсказкой. */
  hintsUsed: number;
  /** Последний день игры (YYYY-MM-DD по местному времени). */
  lastPlayDay: string | null;
  /** Серия дней подряд. */
  dayStreak: number;
  bestDayStreak: number;
}

export type EventType = 'session' | 'start' | 'win' | 'lose' | 'abandon' | 'hint_used' | 'extra_tiles' | 'auto_ease' | 'level_skipped' | 'signup' | 'login' | 'logout' | 'auth_prompt' | 'tutorial_step' | 'tip_shown' | 'drag_place' | 'tap_place' | 'door_locked_attempt' | 'fireflies_collected' | 'tile_jump_used' | 'bridge_rotated_blocked' | 'lantern_expired' | 'currency_earn' | 'currency_spend' | 'village_restore' | 'upgrade_buy' | 'skin_buy' | 'daily_reward' | 'wardrobe_buy' | 'outfit_save' | 'building_upgrade' | 'decor_place' | 'street_upgrade' | 'quest_done' | 'cozy_level' | 'not_enough_hint_click' | 'language_change' | 'chest_open' | 'challenge_reward' | 'tutorial_complete' | 'settings_change' | 'teleport_used' | 'fog_revealed' | 'shadow_caught' | 'shadow_delayed' | 'world_enter' | 'ad_offer' | 'ad_offer_show' | 'ad_reward' | 'reward_claim' | 'ad_fail' | 'ad_unavailable' | 'ad_impression' | 'ad_interstitial' | 'store_view' | 'purchase_start' | 'purchase_done' | 'purchase_fail' | 'restore' | 'store_unavailable' | 'starter_offer' | 'privacy_options' | 'ice_slide' | 'wind_push' | 'drift_melted' | 'signal_lit' | 'fire_order_blocked' | 'daily_start' | 'daily_win' | 'daily_streak' | 'daily_freeze_used' | 'hike_start' | 'hike_stage' | 'hike_end' | 'hike_continue_ad' | 'notif_permission' | 'app_exit' | 'stash_put' | 'stash_swap' | 'stash_play' | 'daily_period_start' | 'daily_lantern' | 'daily_milestone' | 'purchase_confirm_shown' | 'purchase_confirm_skip_on' | 'set_wear';

export interface LogEvent {
  /** Время события, ISO. */
  t: string;
  ev: EventType;
  /** id уровня («valley-07»); в старых записях был номер — миграция переводит его в id. */
  level?: string;
  attempt?: number;
  /** Длительность попытки, мс. */
  ms?: number;
  moves?: number;
  stars?: number;
  tilesLeft?: number;
  /** Сколько раз отменяли ход за попытку. */
  undos?: number;
  /** Устаревшее поле старого формата: была ли отмена. */
  undo?: boolean;
  /** Шаг обучения (tutorial_step). */
  step?: string;
  /** Какая подсказка показана (tip_shown). */
  tip?: string;
  /** Серия поражений подряд на момент события. */
  streak?: number;
  /** Сколько плиток добавлено (extra_tiles, auto_ease). */
  added?: number;
  /** На сколько ходов откатились (hint_used, extra_tiles). */
  rollback?: number;
  /** Светлячков собрано и всего на уровне (fireflies_collected). */
  fireflies?: number;
  firefliesTotal?: number;
  /** Метрики уровня на старте попытки: рейтинг сложности 1–10, доля тупиковых ходов, решений. */
  rating?: number;
  trap?: number;
  roads?: number;
  /** Цель уровня на старте попытки (classic / fireflies / escape). */
  goal_type?: string;
  /** Номер плитки на поле (bridge_rotated_blocked, lantern_expired, tile_jump_used). */
  tile?: number;
  /** Сигнальный огонь: номер (fire_order_blocked — какой пытались, signal_lit — сколько горит), need — какой нужен. */
  fire?: number;
  need?: number;
  /** Экономика: валюта (coins / light), сколько, за что и что куплено/восстановлено. */
  currency?: 'coins' | 'light';
  amount?: number;
  source?: string;
  item?: string;
  /** Сколько подсказок взято за попытку (win / lose / abandon). */
  hints?: number;
  /** Новое значение настройки (settings_change: on / off, yes / no). */
  value?: string;
  /** Мир (world_enter: valley / forest / peaks). */
  world?: string;
  /**
   * Реклама: место ролика (ad_offer_show, ad_reward, ad_unavailable, reward_claim: hint / plus3 / double_coins / daily_double /
   * trail_double / hike_continue / chest / almost_tiles / village_light / trail_freeze; ad_offer, ad_fail — старые записи).
   */
  place?: string;
  /** Доход показа (ad_impression → в Firebase value + currency): сумма, валюта ISO, точность, формат, блок, сеть. */
  revenue?: number;
  revenue_currency?: string;
  precision?: number;
  ad_platform?: string;
  ad_format?: string;
  ad_unit_name?: string;
  ad_source?: string;
  /** Покупки: товар (purchase_*: noads, starter, hints_10…), откуда открыли магазин (store_view), ошибка. */
  product?: string;
  error?: string;
  /** Туман: сколько клеток раскрыто и сколько было скрыто (fog_revealed). */
  cells?: number;
  total?: number;
  /** Тропа: номер дня (daily_start, daily_win), длина серии (daily_streak — в `length`), вариант пачки. */
  day?: number;
  variant?: string;
  length?: number;
  /** Поход: этап (hike_stage — пройденный, hike_end — до какого дошёл), сколько огоньков осталось. */
  stage?: number;
  lights?: number;
}

export interface SaveData {
  version: number;
  profile: Profile;
  progress: Progress;
  /** Валюты, деревня, прокачка, скины, подсказки, ежедневная награда (src/core/economy.ts). */
  economy: Economy;
  log: LogEvent[];
}

/** Хранилище «ключ → строка». localStorage сейчас, облако потом. */
export interface SaveBackend {
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
  /** Дописать отложенные записи на диск (приложение уходит в фон). */
  flush?(): Promise<void>;
}

/** localStorage; если он недоступен (приватный режим), игра работает без сохранения. */
export const localStorageBackend: SaveBackend = {
  read(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* хранилище недоступно — молча продолжаем */
    }
  },
  remove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ничего */
    }
  },
};

/** Хранилище в памяти — для тестов. */
export function memoryBackend(initial: Record<string, string> = {}): SaveBackend & { dump(): Record<string, string> } {
  const mem = new Map(Object.entries(initial));
  return {
    read: (k) => mem.get(k) ?? null,
    write: (k, v) => void mem.set(k, v),
    remove: (k) => void mem.delete(k),
    dump: () => Object.fromEntries(mem),
  };
}

/** Первый уровень игры — открыт всегда. */
export const FIRST_LEVEL_ID = 'valley-01';

export const defaultProgress = (): Progress => ({ unlocked: [FIRST_LEVEL_ID], stars: {}, attempts: {}, lossStreak: {}, skipped: {}, fireflies: {}, muted: false, music: true, vibration: true, sfxVolume: 1, musicVolume: 1, language: '', analytics: '', worlds: ['valley'], privacyAsked: false, reminder: '', confirmBuys: '' });

/**
 * До версии 4 уровни хранились по номеру 1, 2, 3… Это уровни первого мира «Долина» — они остались на своих местах,
 * поэтому номер N превращается в id «valley-NN».
 */
export function legacyLevelId(n: number): string {
  return `valley-${String(n).padStart(2, '0')}`;
}

/** Ключ уровня из записи любого формата: номер (старый) → id, строка-id остаётся как есть. */
function levelKey(k: string | number): string | null {
  const s = String(k);
  if (/^\d+$/.test(s)) return Number(s) >= 1 ? legacyLevelId(Number(s)) : null;
  return /^[a-z]+-\d+$/.test(s) ? s : null;
}

function remapRecord<T>(raw: Record<string, unknown>, ok: (v: unknown) => v is T, combine: (a: T, b: T) => T): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = levelKey(k);
    if (!key || !ok(v)) continue;
    out[key] = key in out ? combine(out[key], v) : v;
  }
  return out;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

/** Случайный UUID v4 (crypto.randomUUID, если есть). */
export function newPlayerId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    /* нет crypto — ниже запасной вариант */
  }
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${'89ab'[Math.floor(Math.random() * 4)]}${hex(3)}-${hex(12)}`;
}

export const defaultProfile = (): Profile => ({
  playerId: newPlayerId(),
  name: null,
  avatar: 0,
  createdAt: new Date().toISOString(),
  nameAsked: false,
  authPrompted: false,
  tutorialDone: false,
  tipsSeen: [],
  hintsUsed: 0,
  lastPlayDay: null,
  dayStreak: 0,
  bestDayStreak: 0,
});

export const emptySave = (): SaveData => ({ version: SAVE_VERSION, profile: defaultProfile(), progress: defaultProgress(), economy: defaultEconomy(), log: [] });

function parse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Приводит прогресс любого известного формата к текущему (лишние поля, например подсказки v1, отбрасываются). */
export function normalizeProgress(raw: unknown): Progress {
  const p = defaultProgress();
  if (!isObj(raw)) return p;
  // Открытые уровни: старый формат — номер последнего открытого, новый — список id.
  const unlocked = new Set<string>([FIRST_LEVEL_ID]);
  if (typeof raw.unlocked === 'number' && raw.unlocked >= 1) {
    for (let n = 1; n <= Math.floor(raw.unlocked); n++) unlocked.add(legacyLevelId(n));
  } else if (Array.isArray(raw.unlocked)) {
    for (const v of raw.unlocked) {
      const key = typeof v === 'string' || typeof v === 'number' ? levelKey(v) : null;
      if (key) unlocked.add(key);
    }
  }
  p.unlocked = [...unlocked];
  // Записи по уровням: ключи-номера (старый формат, в том числе из облака старой версии) переводим в id.
  if (isObj(raw.stars)) p.stars = remapRecord(raw.stars, isNum, Math.max);
  if (isObj(raw.attempts)) p.attempts = remapRecord(raw.attempts, isNum, Math.max);
  if (isObj(raw.lossStreak)) p.lossStreak = remapRecord(raw.lossStreak, isNum, Math.max);
  if (isObj(raw.skipped)) p.skipped = remapRecord(raw.skipped, isBool, (a, b) => a || b);
  if (isObj(raw.fireflies)) p.fireflies = remapRecord(raw.fireflies, isNum, Math.max);
  if (typeof raw.muted === 'boolean') p.muted = raw.muted;
  if (typeof raw.music === 'boolean') p.music = raw.music;
  if (typeof raw.vibration === 'boolean') p.vibration = raw.vibration;
  for (const key of ['sfxVolume', 'musicVolume'] as const) {
    const v = raw[key];
    if (typeof v === 'number' && Number.isFinite(v)) p[key] = Math.max(0, Math.min(1, v));
  }
  if (isLang(raw.language)) p.language = raw.language;
  if (raw.analytics === 'yes' || raw.analytics === 'no') p.analytics = raw.analytics;
  if (raw.privacyAsked === true) p.privacyAsked = true;
  if (raw.reminder === 'on' || raw.reminder === 'off') p.reminder = raw.reminder;
  if (raw.confirmBuys === 'expensive') p.confirmBuys = 'expensive';
  if (Array.isArray(raw.worlds)) p.worlds = [...new Set(['valley', ...raw.worlds.filter((x): x is string => typeof x === 'string' && /^[a-z]+$/.test(x))])];
  return p;
}

function normalizeProfile(raw: unknown): Profile {
  const p = defaultProfile();
  if (!isObj(raw)) return p;
  if (typeof raw.playerId === 'string' && raw.playerId.length >= 8) p.playerId = raw.playerId;
  if (typeof raw.name === 'string' && raw.name.trim()) p.name = raw.name.trim().slice(0, 16);
  if (typeof raw.avatar === 'number' && raw.avatar >= 0 && raw.avatar < 8) p.avatar = Math.floor(raw.avatar);
  if (typeof raw.createdAt === 'string') p.createdAt = raw.createdAt;
  if (typeof raw.nameAsked === 'boolean') p.nameAsked = raw.nameAsked;
  if (typeof raw.authPrompted === 'boolean') p.authPrompted = raw.authPrompted;
  if (typeof raw.tutorialDone === 'boolean') p.tutorialDone = raw.tutorialDone;
  if (Array.isArray(raw.tipsSeen)) p.tipsSeen = [...new Set(raw.tipsSeen.filter((x): x is string => typeof x === 'string'))];
  for (const key of ['hintsUsed', 'dayStreak', 'bestDayStreak'] as const) {
    if (typeof raw[key] === 'number' && raw[key] >= 0) p[key] = Math.floor(raw[key] as number);
  }
  if (typeof raw.lastPlayDay === 'string') p.lastPlayDay = raw.lastPlayDay;
  return p;
}

function normalizeLog(raw: unknown): LogEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e): e is LogEvent => isObj(e) && typeof e.ev === 'string')
    .slice(-MAX_LOG)
    .map((e) => {
      // Старые записи: номер уровня → id.
      if (e.level === undefined || typeof e.level === 'string') return e;
      const key = levelKey(e.level as unknown as number);
      const { level: _old, ...rest } = e;
      return key ? { ...rest, level: key } : rest;
    });
}

/**
 * Миграция: из сырых данных любой версии делает SaveData текущей версии.
 * v1 — два ключа localStorage (glowtrail.progress.v1 и glowtrail.log.v1), без поля version.
 * v2 — один объект { version: 2, progress, log }.
 * v3 — добавлен раздел profile (playerId, имя, аватарка, серия дней, подсказки).
 * v4 — прогресс и лог по id уровня («valley-07») вместо номера; открытые уровни — список id; светлячки.
 * v5 — раздел economy: монеты (за уже пройденные уровни — задним числом), деревня, прокачка, скины
 *      (аватарки, открытые звёздами, остаются костюмами), подсказки, ежедневная награда.
 * v6 — гардероб Lumo (части, образы, стили поля) вместо скинов, бонусы построек, сундук и часовня.
 * v7 — «Деревня 2.0»: уровни построек всех районов (вместо списка восстановленных — уровень 1), улицы,
 *      украшения в слотах, уют, задания жителей, свет за задания и уют; часовня — счётчик за день.
 * v8 — награды испытаний (`economy.challenges`: шаг улицы и расцвет на выбор за уровни 10/20/30 главы). Поле
 *      начинается пустым; за уже пройденные испытания награда выдаётся при следующем заходе (`syncChallenges`).
 * v9 — выбор про анонимную статистику (`progress.analytics`: '' — не спрашивали, 'yes' / 'no'); старые сохранения — ''.
 * v10 — второй мир «Туманный лес» (уровни forest-01…30): `progress.worlds` — миры, куда игрок уже вошёл (сцена входа
 *      показывается один раз). Старые сохранения — ['valley']: игрок, прошедший долину, увидит вход в лес. Прогресс
 *      по id уровней не меняется.
 * v11 — покупки и реклама (`economy.shop`: «Без рекламы», стартовый набор, обработанные транзакции стора, счётчики
 *      роликов и межуровневой рекламы); `progress.privacyAsked` — согласие на рекламу и ATT пройдены. Старые
 *      сохранения — пустой раздел и false.
 * v12 — «Ежедневная тропа» и «Ночной поход» (`economy.trail`, `economy.hike`), `progress.reminder` — напоминание о
 *      тропе (настройка устройства). Старые сохранения — пустые: серия с нуля, похода не было, напоминание не спрашивали.
 * v13 — поворот «Г» (две клетки за плитку): все 90 уровней пересобраны с теми же id и номерами. Открытые уровни,
 *      звёзды, пропуски и лучший сбор светлячков хранятся по id уровня («valley-07») и переходят как есть — ничего
 *      не отбираем (звёзды и светлячки — максимум из старого и нового). Карточку «Поворот» игрок, прошедший
 *      обучение раньше, увидит перед следующим уровнем (pendingRules: правила «rule:turn» в сохранении ещё нет).
 * v14 — громкость звуков и музыки (`progress.sfxVolume`, `progress.musicVolume`, 0–1, настройки устройства). Старые
 *      сохранения — 100 %; выключатели `muted` и `music` остаются как были (выключенный звук остаётся выключенным).
 * v15 — «Тропа из 14 фонарей» (`economy.trail.claims` — полученные награды периодов, `economy.trail.period` —
 *      последний увиденный период). Пройденные дни, заморозки и лучшая серия остаются как были, полученные вещи
 *      «Путника» — в гардеробе; награды за фонари текущего периода выдаются при следующем прохождении.
 * Шаги идут цепочкой: v1 → … → v15, поэтому любое старое сохранение доходит до текущей версии.
 */
export function migrate(raw: unknown, legacy?: { progress: unknown; log: unknown }): SaveData {
  let data: Record<string, unknown> | null = null;
  if (isObj(raw) && typeof raw.version === 'number') data = { ...raw };
  else if (legacy && (legacy.progress !== null || legacy.log !== null)) {
    // v1 → v2: два ключа собираем в один объект.
    data = { version: 2, progress: legacy.progress, log: legacy.log };
  }
  if (!data) return emptySave();
  if ((data.version as number) < 3) {
    // v2 → v3: появляется профиль. Число использованных подсказок восстанавливаем по логу.
    const log = normalizeLog(data.log);
    data = { ...data, version: 3, profile: { ...defaultProfile(), hintsUsed: log.filter((e) => e.ev === 'hint_used').length } };
  }
  if ((data.version as number) < 4) {
    // v3 → v4: номера уровней 1…10 → id первого мира «valley-01»…«valley-10» (уровни остались на местах).
    data = { ...data, version: 4, progress: normalizeProgress(data.progress), log: normalizeLog(data.log) };
  }
  if ((data.version as number) < 5) {
    // v4 → v5: экономика. Монеты за уже пройденные уровни начисляются задним числом, свет считается из звёзд сам.
    const progress = normalizeProgress(data.progress);
    const profile = normalizeProfile(data.profile);
    data = { ...data, version: 5, economy: economyFromProgress(progress.stars, profile.avatar) };
  }
  if ((data.version as number) < 15 && isObj(data.economy) && isObj(data.economy.trail)) {
    // v14 → v15: тропа из 14 фонарей — к серии и пройденным дням добавляются пустые награды периодов.
    const trail = data.economy.trail as Record<string, unknown>;
    data = { ...data, version: 15, economy: { ...data.economy, trail: { ...trail, claims: isObj(trail.claims) ? trail.claims : {}, period: typeof trail.period === 'string' ? trail.period : '' } } };
  }
  const profile = normalizeProfile(data.profile);
  const economy = normalizeEconomy(data.economy);
  // v5 → v6: старые скины (костюмы 0–7, формы фонаря, дорога, арка) → гардероб Lumo из частей
  // (normalizeEconomy переносит их сам: купленное остаётся, надетое — надетым). Аватарка профиля — надетый образ.
  // v6 → v7: список восстановленных построек `village` → уровни `buildings` (все — уровень 1), `chapelDay` →
  // `chapel` (тоже в normalizeEconomy); улицы, украшения, уют и задания начинаются с нуля.
  // v7 → v8: `challenges` пустое (normalizeEconomy); награды за пройденные испытания — syncChallenges в meta.
  // v8 → v9: `progress.analytics` = '' (normalizeProgress) — экран согласия покажется, если он нужен в этой стране.
  // v9 → v10: `progress.worlds` = ['valley'] (normalizeProgress) — вход в лес покажется, когда он откроется.
  // v10 → v11: `economy.shop` пустой (normalizeEconomy) — ничего не куплено, счётчики рекламы с нуля;
  // `progress.privacyAsked` = false — в приложении при следующем запуске покажется форма согласия и запрос ATT.
  // v11 → v12: `economy.trail` и `economy.hike` пустые (normalizeEconomy), `progress.reminder` = '' (normalizeProgress).
  // v12 → v13: уровни пересобраны под поворот «Г» с теми же id — прогресс по id переносится без изменений.
  // v13 → v14: `progress.sfxVolume` и `progress.musicVolume` = 1 (normalizeProgress); `muted`/`music` — как были.
  // v14 → v15: выше — награды периодов тропы (normalizeTrail проверяет и чистит их).
  profile.avatar = avatarIndex(economy.wardrobe.look);
  return {
    version: SAVE_VERSION,
    profile,
    progress: normalizeProgress(data.progress),
    economy,
    log: normalizeLog(data.log),
  };
}

class SaveServiceImpl {
  private backend: SaveBackend = localStorageBackend;
  private cache: SaveData | null = null;
  private listeners = new Set<(data: SaveData) => void>();
  private logListeners = new Set<(events: LogEvent[], data: SaveData) => void>();

  /**
   * Подписка на новые записи лога (аналитика дублирует их в Firebase). Срабатывает на любое сохранение,
   * в котором лог дописан, — неважно, через logEvent или d.log.push. Возвращает функцию отписки.
   */
  onLog(fn: (events: LogEvent[], data: SaveData) => void): () => void {
    this.logListeners.add(fn);
    return () => this.logListeners.delete(fn);
  }

  /** Подписка на каждое сохранение (облачная синхронизация). Возвращает функцию отписки. */
  subscribe(fn: (data: SaveData) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Заменить сохранение целиком (после слияния с облаком, выхода из аккаунта). */
  replace(data: SaveData) {
    this.save(migrate(JSON.parse(JSON.stringify(data))));
  }

  /** Подменить хранилище (облако, тесты). Сбрасывает кэш. */
  setBackend(backend: SaveBackend) {
    this.backend = backend;
    this.cache = null;
  }

  /** Загружает сохранение (из кэша, если уже загружено). Старый формат мигрирует и сразу пересохраняет. */
  load(): SaveData {
    if (this.cache) return this.cache;
    const raw = parse(this.backend.read(SAVE_KEY));
    let data: SaveData;
    if (raw !== null) {
      data = migrate(raw);
      // Сохранение старой версии — сразу пересохраняем в новом формате (playerId должен быть постоянным).
      if (!isObj(raw) || raw.version !== SAVE_VERSION) this.write(data);
    } else {
      const legacy = { progress: parse(this.backend.read(LEGACY_KEYS.progress)), log: parse(this.backend.read(LEGACY_KEYS.log)) };
      data = migrate(null, legacy);
      // Старые ключи не удаляем: если что-то пойдёт не так, данные не пропадут.
      this.write(data); // и для нового игрока: playerId создаётся один раз и сразу сохраняется
    }
    this.cache = data;
    return data;
  }

  save(data: SaveData) {
    const added = newLogEntries(this.cache?.log ?? null, data.log);
    const d = { ...data, version: SAVE_VERSION, log: data.log.slice(-MAX_LOG) };
    this.cache = d;
    this.write(d);
    for (const fn of this.listeners) fn(d);
    if (added.length) for (const fn of this.logListeners) fn(added, d);
  }

  /** Изменить сохранение функцией и записать. */
  update(fn: (data: SaveData) => void): SaveData {
    const d = structuredCloneSafe(this.load());
    fn(d);
    this.save(d);
    return d;
  }

  /** Дописать сохранение на диск сейчас (перед уходом приложения в фон). */
  flush(): Promise<void> {
    return this.backend.flush?.() ?? Promise.resolve();
  }

  /** Стереть всё (кнопка «Сбросить всё»). */
  reset() {
    this.backend.remove(SAVE_KEY);
    this.backend.remove(LEGACY_KEYS.progress);
    this.backend.remove(LEGACY_KEYS.log);
    this.cache = null;
  }

  private write(d: SaveData) {
    this.backend.write(SAVE_KEY, JSON.stringify(d));
  }
}

/**
 * Новые записи лога: `next` — это `prev` с дописанным хвостом (update клонирует сохранение и дописывает лог).
 * Если лог заменён целиком (слияние с облаком, выход из аккаунта, сброс) — новых записей нет.
 */
export function newLogEntries(prev: readonly LogEvent[] | null, next: readonly LogEvent[]): LogEvent[] {
  if (!prev || next.length <= prev.length) return [];
  if (prev.length > 0) {
    const a = prev[prev.length - 1];
    const b = next[prev.length - 1];
    if (!b || a.t !== b.t || a.ev !== b.ev) return [];
  }
  return next.slice(prev.length);
}

function structuredCloneSafe<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

export const SaveService = new SaveServiceImpl();
