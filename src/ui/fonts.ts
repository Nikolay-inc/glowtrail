// Шрифты до первого кадра: Phaser рисует текст в canvas и сам не дождётся загрузки шрифта.
import type { Locale } from '../i18n';

/** Письмо языка сверх базового образца (наборы символов грузятся по unicode-range — только встреченные). */
const EXTRA: Partial<Record<Locale, string>> = { el: 'Ελλη', kk: 'ҚқӘә', az: 'Əə', ro: 'Șș', tr: 'İı', uz: 'Oʻzb' };
/** Грузинский и армянский — отдельные семейства (запасные в FONT, src/ui/theme.ts). */
const OWN: Partial<Record<Locale, [string, string]>> = { ka: ['Noto Sans Georgian', 'ქართ'], hy: ['Noto Sans Armenian', 'Հայե'] };

/** Загрузить шрифты для языка (не дольше 2,5 с — потом играем с тем, что есть). */
export async function loadFontsFor(locale: Locale): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const sample = `AaĄąŁłŐőЯяЇїΩω${EXTRA[locale] ?? ''}`;
  const fam = OWN[locale];
  const all = Promise.all(
    ['normal', 'bold'].flatMap((w) => [document.fonts.load(`${w} 40px "Noto Sans"`, sample), ...(fam ? [document.fonts.load(`${w} 40px "${fam[0]}"`, fam[1])] : [])]),
  );
  await Promise.race([all, new Promise((r) => setTimeout(r, 2500))]).catch(() => undefined);
}
