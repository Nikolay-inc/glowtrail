// npm run store-texts-check — длины текстов для сторов (docs/store/<язык>.md и docs/store/iap.csv).
// Google Play: название ≤ 30 («Glowtrail: …»), краткое описание ≤ 80, полное ≤ 4000. App Store: название ≤ 30,
// подзаголовок ≤ 30, ключевые слова ≤ 100 (через запятую без пробелов вокруг), промо-текст ≤ 170.
// Товары (iap.csv: key,lang,title,description): название ≤ 30, описание 50–80 символов; у каждого языка — все товары.
// Длина — в символах Unicode (как считают консоли сторов), не в байтах. Флаги: --lang de — только этот язык, --no-iap — без товаров.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { STORE_LANGS, parseStoreMd, parseCsv, storeTextProblems, iapProblems } from '../src/i18n/storeTexts';

const args = process.argv.slice(2);
const only = args.includes('--lang') ? args[args.indexOf('--lang') + 1] : undefined;
const errors: string[] = [];
const langs = only ? [only] : [...STORE_LANGS];

for (const lang of langs) {
  const file = `docs/store/${lang}.md`;
  if (!existsSync(file)) {
    errors.push(`${lang}: нет ${file}`);
    continue;
  }
  errors.push(...storeTextProblems(lang, parseStoreMd(readFileSync(file, 'utf8'))).map((e) => `${lang}: ${e}`));
}
const extra = readdirSync('docs/store')
  .filter((f) => f.endsWith('.md'))
  .map((f) => f.replace(/\.md$/, ''))
  .filter((l) => !(STORE_LANGS as readonly string[]).includes(l));
for (const l of extra) errors.push(`docs/store/${l}.md: язык не из списка STORE_LANGS`);

const rows = parseCsv(readFileSync('docs/store/iap.csv', 'utf8'));
if (!args.includes('--no-iap')) errors.push(...iapProblems(rows, langs));

if (errors.length) {
  for (const e of errors) console.log(`✗ ${e}`);
  console.log(`\n✗ store-texts-check: ${errors.length} ошибок`);
  process.exit(1);
}
console.log(`✓ store-texts-check: ${langs.length} языков, товаров ${rows.filter((r) => langs.includes(r.lang)).length} строк`);
