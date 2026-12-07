// Переводы интерфейса: все тексты — по ключам из src/i18n/<язык>.json. Строки — шаблоны с подстановками
// («{name}: снова горит свет!»), без склейки кусков; множественное число — `{n, plural, one {# монета} few {…} …}`
// по Intl.PluralRules, числа — Intl.NumberFormat. Псевдо-язык «qps» (проверка вёрстки): английская строка,
// длиннее на 40%, с акцентами и в [скобках] — npm run i18n-check.

import ru from './ru.json';
import en from './en.json';
import uk from './uk.json';

export type StringKey = keyof typeof ru;
/** Языки игры: ru, en, uk — в основном бандле, остальные — отдельными чанками (loadLang), по требованию. */
export const LANGS = [
  'en', 'ru', 'uk', 'de', 'fr', 'es', 'it', 'pt-BR', 'pt-PT', 'pl', 'nl', 'tr', 'cs', 'sk', 'ro', 'hu', 'bg', 'hr', 'sl', 'el', 'sv', 'da', 'nb', 'fi',
  'lt', 'lv', 'et', 'kk', 'uz', 'az', 'ka', 'hy', 'be',
] as const;
export type Lang = (typeof LANGS)[number];
export type Locale = Lang | 'qps';
export const isLang = (s: unknown): s is Lang => typeof s === 'string' && (LANGS as readonly string[]).includes(s);

const TABLES: Partial<Record<Lang, Record<string, string>>> = { ru, en, uk };
// Остальные языки — ленивые чанки Vite (в приложении лежат в бандле, загрузка — из файла, без сети).
const LOADERS = import.meta.glob<{ default: Record<string, string> }>('./*.json');

/** Загрузить таблицу языка (до setLocale; повторный вызов — сразу). */
export async function loadLang(l: Locale): Promise<void> {
  if (l === 'qps' || TABLES[l]) return;
  const load = LOADERS[`./${l}.json`];
  if (!load) throw new Error(`i18n: no ${l}.json`);
  TABLES[l] = (await load()).default;
}

/** Все языки (тесты, проверки). */
export async function loadAllLangs(): Promise<void> {
  await Promise.all(LANGS.map(loadLang));
}

let locale: Locale = 'ru';
const listeners = new Set<(l: Locale) => void>();

/** Язык системы: первый из списка предпочтений, который есть в игре (pt-PT — европейский, другой pt — бразильский,
 *  no/nn — букмол); нет ни одного — английский. */
export function systemLang(langs: readonly string[] = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : []): Lang {
  for (const raw of langs) {
    const l = raw.toLowerCase().replace('_', '-');
    const p = l.split('-')[0];
    if (p === 'pt') return /-(pt|ao|mz|cv|gw|st|tl|mo)\b/.test(l) ? 'pt-PT' : 'pt-BR';
    if (p === 'no' || p === 'nn' || p === 'nb') return 'nb';
    const hit = LANGS.find((x) => x === p);
    if (hit) return hit;
  }
  return langs.length ? 'en' : 'ru';
}

export function setLocale(l: Locale) {
  if (l === locale) return;
  locale = l;
  if (typeof document !== 'undefined' && document.documentElement) document.documentElement.lang = l === 'qps' ? 'en' : l;
  for (const f of listeners) f(l);
}

export const getLocale = () => locale;
export const onLocaleChange = (f: (l: Locale) => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};

/** Язык для Intl (псевдо-язык форматирует как английский). */
const intlLang = () => (locale === 'qps' ? 'en' : locale);

const nfCache = new Map<string, Intl.NumberFormat>();
const prCache = new Map<string, Intl.PluralRules>();

/** Число по правилам языка: 1 234 / 1,234. */
export function fmt(n: number): string {
  const l = intlLang();
  let f = nfCache.get(l);
  if (!f) nfCache.set(l, (f = new Intl.NumberFormat(l)));
  return f.format(n);
}

/**
 * Длительность для итогов (общее время в статистике): часы и минуты единицами языка — «10 ч 3 мин», «10 год 3 хв»,
 * «10 hr 3 min»; меньше часа — только минуты («45 хв»). Единицы и их формы — Intl.NumberFormat (style unit, short);
 * без поддержки Intl unit — «10:03».
 */
export function fmtDuration(ms: number): string {
  const total = ms > 0 ? Math.max(1, Math.round(ms / 60000)) : 0;
  const h = Math.floor(total / 60);
  const m = total % 60;
  const l = intlLang();
  try {
    const unit = (u: 'hour' | 'minute', n: number) => new Intl.NumberFormat(l, { style: 'unit', unit: u, unitDisplay: 'short' }).format(n);
    return h ? (m ? `${unit('hour', h)} ${unit('minute', m)}` : unit('hour', h)) : unit('minute', m);
  } catch {
    return `${h}:${String(m).padStart(2, '0')}`;
  }
}

function pluralCat(n: number): string {
  const l = intlLang();
  let r = prCache.get(l);
  if (!r) prCache.set(l, (r = new Intl.PluralRules(l)));
  return r.select(n);
}

export type Params = Record<string, string | number>;

/** Подстановка в шаблон: {name}, {n, plural, one {...} other {...}} (с # — число). Числа форматируются. */
export function format(tpl: string, params: Params = {}): string {
  let out = '';
  let i = 0;
  while (i < tpl.length) {
    const ch = tpl[i];
    if (ch !== '{') {
      out += ch;
      i++;
      continue;
    }
    const end = matchBrace(tpl, i);
    if (end < 0) {
      out += tpl.slice(i);
      break;
    }
    const body = tpl.slice(i + 1, end);
    i = end + 1;
    const m = /^\s*(\w+)\s*(?:,\s*plural\s*,(.*))?$/s.exec(body);
    if (!m) {
      out += `{${body}}`;
      continue;
    }
    const [, name, forms] = m;
    if (forms === undefined) {
      // Значки валют {coin} / {light} и неизвестные параметры остаются как есть.
      if (!(name in params)) out += `{${name}}`;
      else out += typeof params[name] === 'number' ? fmt(params[name] as number) : String(params[name]);
      continue;
    }
    const n = Number(params[name] ?? 0);
    const options = parseForms(forms);
    const exact = options[`=${n}`];
    const chosen = exact ?? options[pluralCat(n)] ?? options.other ?? '';
    out += format(chosen, params).replace(/#/g, fmt(n));
  }
  return out;
}

function matchBrace(s: string, start: number): number {
  let depth = 0;
  for (let j = start; j < s.length; j++) {
    if (s[j] === '{') depth++;
    else if (s[j] === '}' && --depth === 0) return j;
  }
  return -1;
}

function parseForms(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  let i = 0;
  while (i < s.length) {
    const m = /^\s*(=?\w+)\s*\{/.exec(s.slice(i));
    if (!m) break;
    const open = i + m[0].length - 1;
    const close = matchBrace(s, open);
    if (close < 0) break;
    out[m[1]] = s.slice(open + 1, close);
    i = close + 1;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Псевдо-язык

const ACCENTS: Record<string, string> = {
  a: 'á', b: 'ƀ', c: 'ç', d: 'ď', e: 'é', f: 'ƒ', g: 'ğ', h: 'ĥ', i: 'í', j: 'ĵ', k: 'ķ', l: 'ĺ', m: 'ɱ', n: 'ñ', o: 'ó', p: 'þ', q: 'ǫ', r: 'ŕ', s: 'š', t: 'ţ', u: 'ú', v: 'ṽ', w: 'ŵ', x: 'ẋ', y: 'ý', z: 'ž',
  A: 'Á', B: 'Ɓ', C: 'Ç', D: 'Ď', E: 'É', F: 'Ƒ', G: 'Ğ', H: 'Ĥ', I: 'Í', J: 'Ĵ', K: 'Ķ', L: 'Ĺ', M: 'Ṁ', N: 'Ñ', O: 'Ó', P: 'Þ', Q: 'Ǫ', R: 'Ŕ', S: 'Š', T: 'Ţ', U: 'Ú', V: 'Ṽ', W: 'Ŵ', X: 'Ẋ', Y: 'Ý', Z: 'Ž',
};
const PAD = 'ļőŕéɱ íþšúɱ ďőĺőŕ šíţ áɱéţ çőñšéçţéţúŕ';

/** «Settings» → «[Šéţţíñğš ļőŕé]»: акценты, +40% длины, скобки. Значки {coin}/{light}/{star} и переносы не трогаем. */
export function pseudo(s: string): string {
  const parts = s.split(/(\{coin\}|\{light\}|\{star\}|\n)/);
  let letters = 0;
  const body = parts
    .map((p) => {
      if (p === '{coin}' || p === '{light}' || p === '{star}' || p === '\n') return p;
      letters += p.length;
      return [...p].map((c) => ACCENTS[c] ?? c).join('');
    })
    .join('');
  const extra = Math.ceil(letters * 0.4);
  const pad = extra > 0 ? ' ' + PAD.repeat(Math.ceil(extra / PAD.length)).slice(0, Math.max(1, extra - 1)) : '';
  return `[${body}${pad}]`;
}

// ---------------------------------------------------------------------------
// Перевод

/** Строка по ключу → ключ (для проверки вёрстки: какая надпись вылезла). */
const reverse = new Map<string, string>();
export const keyOfText = (s: string) => reverse.get(s);

export function hasKey(key: string): boolean {
  return key in ru;
}

/** Текст по ключу с подстановкой параметров. */
export function t(key: StringKey, params: Params = {}): string {
  return tk(key, params);
}

/** Ключи, которых нет ни в одном языке (показан сам ключ) — для i18n-check. */
export const missingKeys = new Set<string>();

/** То же для ключей, собранных из данных (`item.${id}`): нет ключа — сам ключ (и тест это ловит). */
export function tk(key: string, params: Params = {}): string {
  const lang: Lang = locale === 'qps' ? 'en' : locale;
  const found = TABLES[lang]?.[key] ?? en[key as StringKey] ?? ru[key as StringKey];
  if (found === undefined) missingKeys.add(key);
  const raw = found ?? key;
  let out = format(raw, params);
  if (locale === 'qps') out = pseudo(out);
  if (reverse.size > 5000) reverse.clear();
  reverse.set(out, key);
  return out;
}

/** Все ключи (для тестов и i18n-check). */
export function allKeys(): StringKey[] {
  return Object.keys(ru) as StringKey[];
}

/** Таблица языка (ленивые — после loadLang). */
export function table(lang: Lang): Record<string, string> {
  const t = TABLES[lang];
  if (!t) throw new Error(`i18n: ${lang} is not loaded (loadLang)`);
  return t;
}
