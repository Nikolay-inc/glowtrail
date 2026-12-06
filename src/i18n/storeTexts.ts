// Тексты для страниц сторов (docs/store/<язык>.md, docs/store/iap.csv) — разбор и лимиты длины. Не в игре:
// используют npm run store-texts-check и тест. Длина — в символах Unicode (кодовых точках).

import { LANGS } from './index';

/** Языки страниц сторов — все языки игры. */
export const STORE_LANGS = LANGS;

/** Товары каталога (ключи — как в src/monetization/config.ts). */
export const IAP_KEYS = ['noads', 'starter', 'hints_10', 'hints_30', 'coins_s', 'coins_l'] as const;

/** Лимиты: [раздел, поле] → максимум символов. */
export const LIMITS: Record<string, number> = {
  'Google Play/Title': 30,
  'Google Play/Short description': 80,
  'Google Play/Full description': 4000,
  'App Store/Name': 30,
  'App Store/Subtitle': 30,
  'App Store/Keywords': 100,
  'App Store/Promotional text': 170,
};

export const len = (s: string) => [...s].length;

/** «## Раздел» / «### Поле» → { 'Раздел/Поле': текст }. */
export function parseStoreMd(md: string): Record<string, string> {
  const out: Record<string, string> = {};
  let section = '';
  let field = '';
  let buf: string[] = [];
  const flush = () => {
    if (field) out[`${section}/${field}`] = buf.join('\n').trim();
    buf = [];
  };
  for (const line of md.split('\n')) {
    const h2 = /^## (.+)$/.exec(line);
    const h3 = /^### (.+)$/.exec(line);
    if (h2 || h3) flush();
    if (h2) {
      section = h2[1].trim();
      field = '';
    } else if (h3) field = h3[1].trim();
    else if (field) buf.push(line);
  }
  flush();
  return out;
}

export function storeTextProblems(lang: string, t: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [k, max] of Object.entries(LIMITS)) {
    const v = t[k];
    if (!v) {
      out.push(`нет поля «${k}»`);
      continue;
    }
    if (len(v) > max) out.push(`«${k}» — ${len(v)} символов, лимит ${max}`);
  }
  for (const k of ['Google Play/Title', 'App Store/Name']) if (t[k] && !t[k].startsWith('Glowtrail: ')) out.push(`«${k}» должно начинаться с «Glowtrail: »`);
  const kw = t['App Store/Keywords'];
  if (kw && /\s,|,\s|\n/.test(kw)) out.push('ключевые слова — через запятую без пробелов вокруг и без переносов');
  if (kw && kw.split(',').some((w) => !w.trim())) out.push('пустое ключевое слово');
  if (lang !== 'en' && t['Google Play/Full description'] && len(t['Google Play/Full description']) < 1000) out.push('полное описание подозрительно короткое (< 1000)');
  return out;
}

export interface IapRow {
  key: string;
  lang: string;
  title: string;
  description: string;
}

/** CSV с кавычками (поле в "…", "" — кавычка). */
export function parseCsv(text: string): IapRow[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    if (row.some((x) => x !== '')) rows.push(row);
  }
  const [head, ...body] = rows;
  const idx = (n: string) => head.indexOf(n);
  return body.map((r) => ({ key: r[idx('key')], lang: r[idx('lang')], title: r[idx('title')], description: r[idx('description')] }));
}

export function iapProblems(rows: IapRow[], langs: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const id = `${r.key}/${r.lang}`;
    if (seen.has(id)) out.push(`iap.csv: повтор ${id}`);
    seen.add(id);
    if (!(IAP_KEYS as readonly string[]).includes(r.key)) out.push(`iap.csv: неизвестный товар ${r.key}`);
    if (!r.title || len(r.title) > 30) out.push(`iap.csv: ${id} — название ${len(r.title ?? '')} символов (1–30)`);
    const d = len(r.description ?? '');
    if (d < 50 || d > 80) out.push(`iap.csv: ${id} — описание ${d} символов (нужно 50–80)`);
  }
  for (const l of langs) for (const k of IAP_KEYS) if (!seen.has(`${k}/${l}`)) out.push(`iap.csv: нет ${k} на ${l}`);
  return out;
}
