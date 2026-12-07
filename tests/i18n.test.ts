import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { allKeys, fmtDuration, format, LANGS, loadAllLangs, pseudo, setLocale, systemLang, table, tk, type Lang } from '../src/i18n';
import { fitLines, wrapLines } from '../src/ui/UIText';
import { WARDROBE, SETS } from '../src/core/wardrobe';
import { VILLAGE } from '../src/core/economy';

describe('i18n: шаблоны, множественное число, числа', () => {
  afterEach(() => setLocale('ru'));

  it('подстановки и plural по Intl.PluralRules для ru / uk / en', () => {
    setLocale('ru');
    expect(tk('profile_stars', { n: 1 })).toBe('звезда');
    expect(tk('profile_stars', { n: 3 })).toBe('звезды');
    expect(tk('profile_stars', { n: 11 })).toBe('звёзд');
    expect(tk('profile_stars', { n: 21 })).toBe('звезда');
    expect(tk('restored_title', { name: 'Колодец' })).toBe('Колодец: снова горит свет!');
    setLocale('en');
    expect(tk('rollback_ask', { n: 1 })).toMatch(/1/);
    expect(tk('rollback_ask', { n: 1 })).not.toBe(tk('rollback_ask', { n: 2 }).replace('2', '1'));
    setLocale('uk');
    expect(tk('dist_exit', { n: 5 })).toContain('5');
  });

  it('числа — по языку, значки валют остаются', () => {
    setLocale('en');
    expect(format('{n} {coin}', { n: 12345 })).toBe('12,345 {coin}');
    setLocale('ru');
    expect(format('{n}', { n: 12345 }).replace(/\s/g, ' ')).toBe('12 345');
  });

  it('псевдо-язык: длиннее на 40%, акценты, скобки, значки не трогает', () => {
    const p = pseudo('Restore {coin}');
    expect(p.startsWith('[') && p.endsWith(']')).toBe(true);
    expect(p).toContain('{coin}');
    expect(p).toMatch(/Ŕéšţóŕé/);
    expect(p.length).toBeGreaterThanOrEqual(Math.floor('Restore '.length * 1.4));
  });

  it('язык системы: первый из списка, который есть в игре; pt — по стране, no/nn — букмол; иначе en', () => {
    expect(systemLang(['uk-UA'])).toBe('uk');
    expect(systemLang(['be-BY'])).toBe('be');
    expect(systemLang(['kk-KZ'])).toBe('kk');
    expect(systemLang(['de-DE', 'ru'])).toBe('de');
    expect(systemLang(['ja-JP', 'pl-PL'])).toBe('pl');
    expect(systemLang(['pt-BR'])).toBe('pt-BR');
    expect(systemLang(['pt'])).toBe('pt-BR');
    expect(systemLang(['pt-PT'])).toBe('pt-PT');
    expect(systemLang(['pt_AO'])).toBe('pt-PT');
    expect(systemLang(['no-NO'])).toBe('nb');
    expect(systemLang(['nn'])).toBe('nb');
    expect(systemLang(['uz-Latn-UZ'])).toBe('uz');
    expect(systemLang(['ja-JP'])).toBe('en');
    expect(systemLang([])).toBe('ru');
  });
});

describe('i18n: все 33 языка', () => {
  beforeAll(loadAllLangs);
  afterEach(() => setLocale('ru'));

  it('33 языка, у каждого файл со всеми ключами и текстами вещей, наборов и построек', () => {
    expect(LANGS).toHaveLength(33);
    const need = [...WARDROBE.map((w) => `item.${w.id}`), ...SETS.map((s) => `set.${s.id}`), ...VILLAGE.map((v) => `building.${v.id}.name`)];
    for (const lang of LANGS) {
      expect(Object.keys(table(lang)).sort(), lang).toEqual([...allKeys()].sort());
      for (const k of need) expect(table(lang)[k], `${lang}: ${k}`).toBeTruthy();
    }
  });

  it('названия языков — на самих языках и одинаковые во всех файлах', () => {
    for (const lang of LANGS) for (const l of LANGS) expect(table(lang)[`lang_${l}`], `${lang}: lang_${l}`).toBe(table('en')[`lang_${l}`]);
  });

  it('множественное число: все формы Intl.PluralRules языка, подстановка без остатков шаблона', () => {
    const NS = [0, 1, 2, 3, 4, 5, 11, 12, 21, 22, 25, 100, 101, 102, 111, 1000];
    for (const lang of LANGS) {
      setLocale(lang);
      const pr = new Intl.PluralRules(lang);
      const cats = new Set(Array.from({ length: 10001 }, (_, n) => pr.select(n)));
      for (const k of allKeys()) {
        const tpl = table(lang)[k];
        if (!/plural/.test(tpl)) continue;
        for (const m of tpl.matchAll(/\{\s*\w+\s*,\s*plural\s*,((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/g)) {
          const forms = [...m[1].matchAll(/(=?\w+)\s*\{/g)].map((x) => x[1]);
          for (const c of cats) expect(forms, `${lang}: ${k} — нет формы ${c}`).toContain(c);
        }
        for (const n of NS) {
          const out = tk(k, { n, m: n, count: n, left: n, total: n, coins: n, light: n, stars: n, days: n });
          expect(out, `${lang}: ${k} (${n})`).not.toMatch(/plural|\{n[,}]|#/);
        }
      }
    }
  });

  it('все символы переводов есть в наборах шрифта (src/assets/fonts.css), кроме уже принятых в ru/en', () => {
    const ranges = [...readFileSync('src/assets/fonts.css', 'utf8').matchAll(/unicode-range:\s*([^;]+);/g)].flatMap((m) =>
      m[1].split(',').map((r) => r.trim().replace(/^U\+/i, '').split('-').map((x) => parseInt(x, 16))),
    );
    const base = new Set([...Object.values(table('ru')).join(''), ...Object.values(table('en')).join('')]);
    for (const lang of LANGS) {
      const bad = [...new Set(Object.values(table(lang)).join(''))].filter((ch) => {
        const cp = ch.codePointAt(0)!;
        return cp >= 0x20 && !base.has(ch) && !ranges.some(([a, b = a]) => cp >= a && cp <= b);
      });
      expect(bad, lang).toEqual([]);
    }
  });
});

describe('UIText: перенос, уменьшение, многоточие', () => {
  // В тестах нет canvas — ширина символа ~0,6 размера шрифта (подмена measure через document).
  const fakeCtx = { font: '16px x', measureText(s: string) { return { width: s.length * parseFloat(this.font.replace(/^bold /, '')) * 0.6 }; } };
  (globalThis as unknown as { document: unknown }).document = { createElement: () => ({ getContext: () => fakeCtx }) };

  it('переносит по словам и разбивает длинное слово с дефисом', () => {
    expect(wrapLines('aa bb cc', 30, 10)).toEqual(['aa bb', 'cc']);
    const long = wrapLines('Donaudampfschifffahrt', 60, 10);
    expect(long.length).toBeGreaterThan(1);
    expect(long[0].endsWith('-')).toBe(true);
  });

  it('длинное слово рвётся только по мягкому переносу (с дефисом); сначала уменьшение, разрыв где придётся — крайний случай', () => {
    const shy = 'Glüh\u00ADwürm\u00ADchen\u00ADkrone';
    // Ширина 10 символов при размере 10 (6 px на символ): «Glühwürm-» (9) влезает, остальное — следующей строкой.
    expect(wrapLines(shy, 60, 10)).toEqual(['Glühwürm-', 'chenkrone']);
    // Помещается целиком — мягкие переносы не видны.
    expect(wrapLines(shy, 200, 10)).toEqual(['Glühwürmchenkrone']);
    const ok = fitLines(shy, { w: 60, lines: 2, size: 10 });
    expect(ok.broken).toBeUndefined();
    expect(ok.lines).toEqual(['Glühwürm-', 'chenkrone']);
    // Без мягких переносов: сначала уменьшение (14 символов × 0,6 × 8 ≈ 67 px — влезает одной строкой).
    const shrink = fitLines('Kleiderschrank', { w: 70, lines: 2, size: 10 });
    expect(shrink.lines).toEqual(['Kleiderschrank']);
    expect(shrink.broken).toBeUndefined();
    // Не помогло — разрыв где придётся, с пометкой для i18n-check.
    const broken = fitLines('Donaudampfschifffahrt', { w: 60, lines: 2, size: 10 });
    expect(broken.broken).toBe(true);
    // Свой дефис — тоже разрешённое место.
    expect(wrapLines('Garde-robe', 40, 10)).toEqual(['Garde-', 'robe']);
  });

  it('сначала строки, потом уменьшение до 70%, потом многоточие', () => {
    expect(fitLines('aa bb cc dd', { w: 60, lines: 2, size: 10 }).ellipsis).toBe(false);
    const shrink = fitLines('aaaa bbbb cccc', { w: 50, lines: 2, size: 10 });
    expect(shrink.size).toBeLessThan(10);
    expect(shrink.size).toBeGreaterThanOrEqual(7);
    const cut = fitLines('word '.repeat(40), { w: 50, lines: 2, size: 10 });
    expect(cut.ellipsis).toBe(true);
    expect(cut.lines).toHaveLength(2);
    expect(cut.lines[1].endsWith('…')).toBe(true);
  });
});

describe('длительность в статистике (fmtDuration)', () => {
  afterEach(() => setLocale('ru'));
  it('часы и минуты единицами языка, до часа — минуты', async () => {
    await loadAllLangs();
    const ms = (603 * 60 + 13) * 1000;
    setLocale('uk');
    expect(fmtDuration(ms)).toBe('10 год 3 хв');
    expect(fmtDuration(45 * 60000)).toBe('45 хв');
    setLocale('ru');
    expect(fmtDuration(ms)).toBe('10 ч 3 мин');
    setLocale('en');
    expect(fmtDuration(ms)).toBe('10 hr 3 min');
    expect(fmtDuration(120 * 60000)).toBe('2 hr');
    expect(fmtDuration(0)).toBe('0 min');
  });
});

describe('единое название мира', () => {
  afterEach(() => setLocale('ru'));

  it('на карте (world.valley) и в деревне (district.valley) — одно и то же название на всех языках', async () => {
    await loadAllLangs();
    const want: Record<string, string> = { ru: 'Долина', en: 'The Valley', uk: 'Долина' };
    for (const lang of LANGS as readonly Lang[]) {
      setLocale(lang);
      if (want[lang]) expect(tk('world.valley'), lang).toBe(want[lang]);
      expect(tk('district.valley'), lang).toBe(tk('world.valley'));
    }
  });
});
