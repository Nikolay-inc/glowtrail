import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { iapProblems, IAP_KEYS, len, parseCsv, parseStoreMd, STORE_LANGS, storeTextProblems } from '../src/i18n/storeTexts';

describe('тексты для сторов (docs/store)', () => {
  it('на каждом языке игры — страница стора в лимитах длины', () => {
    for (const lang of STORE_LANGS) {
      const t = parseStoreMd(readFileSync(`docs/store/${lang}.md`, 'utf8'));
      expect(storeTextProblems(lang, t), lang).toEqual([]);
    }
  });

  it('товары: все 6 на каждом языке, название ≤ 30, описание 50–80 символов', () => {
    const rows = parseCsv(readFileSync('docs/store/iap.csv', 'utf8'));
    expect(iapProblems(rows, STORE_LANGS)).toEqual([]);
    expect(rows).toHaveLength(IAP_KEYS.length * STORE_LANGS.length);
  });

  it('проверка ловит превышение лимитов', () => {
    const md = '## Google Play\n### Title\nGlowtrail: ' + 'x'.repeat(30) + '\n## App Store\n### Keywords\na, b\n';
    const p = storeTextProblems('de', parseStoreMd(md));
    expect(p.some((e) => e.includes('Title') && e.includes('лимит 30'))).toBe(true);
    expect(p.some((e) => e.includes('без пробелов'))).toBe(true);
    expect(iapProblems([{ key: 'noads', lang: 'de', title: 'X', description: 'short' }], ['de']).length).toBeGreaterThan(1);
    expect(len('ქართ')).toBe(4);
  });
});
