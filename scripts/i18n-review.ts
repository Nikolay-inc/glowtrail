// npm run i18n-review — docs/i18n-review.csv для вычитки переводов носителями: ключ, язык, английский оригинал и
// перевод (одна строка на ключ и язык, UTF-8 с BOM — Excel и Google Таблицы открывают кириллицу и диакритику сразу).
// По умолчанию — de, fr, es, pt-BR, pl, tr; --langs it,nl — свой список. Перегенерировать после правок переводов.

import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const i = args.indexOf('--langs');
const langs = i >= 0 ? args[i + 1].split(',') : ['de', 'fr', 'es', 'pt-BR', 'pl', 'tr'];
const read = (l: string) => JSON.parse(readFileSync(`src/i18n/${l}.json`, 'utf8')) as Record<string, string>;
const en = read('en');
const cell = (s: string) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const rows = [['key', 'lang', 'en', 'translation', 'comment']];
for (const l of langs) {
  const t = read(l);
  // Названия языков одинаковы во всех файлах — вычитывать нечего.
  for (const k of Object.keys(en)) if (!(k.startsWith('lang_') && k !== 'lang_system')) rows.push([k, l, en[k], t[k] ?? '', '']);
}
writeFileSync('docs/i18n-review.csv', '﻿' + rows.map((r) => r.map(cell).join(',')).join('\n') + '\n');
console.log(`docs/i18n-review.csv: ${rows.length - 1} строк (${langs.join(', ')})`);
