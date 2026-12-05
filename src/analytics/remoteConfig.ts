// Remote Config: значения по умолчанию — здесь, в коде; при старте подгружаются из Firebase (таймаут 2 с).
// Реклама (ads_*, interstitial_enabled, rewarded_*) уже работает (src/monetization/rules.ts); экономика и задания — пока заготовки.

export const REMOTE_DEFAULTS = {
  /** Выключатель всей рекламы (ролики по желанию и межуровневая). */
  ads_enabled: true,
  /**
   * Межуровневая реклама (после окна победы). Выключена: цель — удержание; правила частоты (ads_interstitial_*)
   * остаются и работают как раньше, если включить.
   */
  interstitial_enabled: false,
  /** С какого уровня показывать межуровневую рекламу. */
  ads_interstitial_from_level: 15,
  /** Раз в сколько пройденных уровней. */
  ads_interstitial_every_n_levels: 3,
  /** Не чаще чем раз в столько секунд. */
  ads_interstitial_min_gap_sec: 180,
  /** Первые столько секунд сессии межуровневой рекламы нет. */
  ads_session_grace_sec: 180,
  /** Сколько наград за ролики в день (на все места вместе; «Без рекламы+» — те же лимиты без просмотра). */
  rewarded_daily_cap: 12,
  /**
   * Удвоения монет за ролик (×2 за уровень, награда дня, тропа) — вместе не больше стольких в день: остальной лимит —
   * на сундуки и новые места (иначе «смотрит все ролики» обгонял бесплатного игрока на 60 %, цель — 25–35 %).
   */
  rewarded_double_daily: 3,
  /** «Сундук за ролик» (карта и первая карточка витрины, общий лимит): включён, сундуков в день, пауза между ними (мин). */
  rewarded_chest_enabled: true,
  rewarded_chest_daily: 3,
  rewarded_chest_gap_min: 30,
  /** «Почти!»: +2 плитки и продолжить с того же места за ролик (раз за попытку), раз в день не больше. */
  rewarded_almost_enabled: true,
  rewarded_almost_daily: 5,
  /** Деревня: «+1 свет за ролик», когда на улучшение не хватает ≤ 2 света; раз в день. */
  rewarded_light_enabled: true,
  rewarded_light_daily: 1,
  /** Тропа: заморозить пропущенный день роликом; раз за двухнедельный период. */
  rewarded_freeze_enabled: true,
  rewarded_freeze_per_period: 1,
  /**
   * Доход от показа (paid event AdMob) → событие ad_impression в Firebase (value, currency). Выключить, если AdMob
   * связан с Firebase и пишет ad_impression с доходом сам, — иначе доход посчитается дважды.
   */
  ad_impression_manual: true,
  /** Множитель монет за уровни. */
  economy_coin_multiplier: 1,
  /** Задания жителей включены. */
  quests_enabled: true,
  /** «Ежедневная тропа» включена (Р3б). */
  daily_enabled: true,
  /** «Ночной поход» включён (Р3б). */
  hike_enabled: true,
  /** Монеты за тропу: × монеты среднего уровня текущего мира. */
  daily_coin_mult: 1.25,
  /** Продолжить поход после погасших огоньков — за ролик (false — за свет, как в вебе). */
  hike_continue_by_ad: true,
} as const;

export type RemoteKey = keyof typeof REMOTE_DEFAULTS;
export type RemoteValues = {
  [K in RemoteKey]: (typeof REMOTE_DEFAULTS)[K] extends boolean ? boolean : number;
};

let values: RemoteValues = { ...REMOTE_DEFAULTS };
let source: 'default' | 'remote' = 'default';

/**
 * Приводит сырые значения (строки из Firebase или уже числа/булевы) к типам значений по умолчанию.
 * Неверные и неизвестные ключи отбрасываются — остаётся значение по умолчанию.
 */
export function parseRemote(raw: Record<string, unknown>): RemoteValues {
  const out: RemoteValues = { ...REMOTE_DEFAULTS };
  for (const key of Object.keys(REMOTE_DEFAULTS) as RemoteKey[]) {
    const v = raw[key];
    if (v === undefined || v === null || v === '') continue;
    if (typeof REMOTE_DEFAULTS[key] === 'boolean') {
      if (v === true || v === 'true' || v === '1') (out as Record<string, unknown>)[key] = true;
      else if (v === false || v === 'false' || v === '0') (out as Record<string, unknown>)[key] = false;
    } else {
      const n = typeof v === 'number' ? v : Number(v);
      if (Number.isFinite(n) && n >= 0) (out as Record<string, unknown>)[key] = n;
    }
  }
  return out;
}

export function applyRemote(raw: Record<string, unknown>) {
  values = parseRemote(raw);
  source = 'remote';
}

/** Значение настройки: из Firebase, если загрузилось, иначе по умолчанию. */
export function remote<K extends RemoteKey>(key: K): RemoteValues[K] {
  return values[key];
}

export const remoteSource = () => source;
export const remoteValues = (): RemoteValues => ({ ...values });
