// UIText — единый компонент надписей под переводы на любой язык. У надписи есть контейнер (ширина и высота):
// текст переносится по словам до N строк (заголовки 2, описания 3–4), затем шрифт уменьшается до 70% от
// базового. Слово шире контейнера переносится только в разрешённом месте: мягкий перенос U+00AD в переводе
// (составные слова de/fi/hu/et/nl/sv/da/nb; на месте разрыва — дефис, в остальных местах его не видно) или после
// своего дефиса. Разрыв посреди слова без такого места — только если не помогло и уменьшение до 70% (тогда
// UIBox.broken — i18n-check пишет «разрыв слова»). Многоточие — в крайнем случае, с записью в лог (ellipsisLog).
// Проверка вёрстки (npm run i18n-check) читает контейнер из data 'ui' каждой надписи.

import Phaser from 'phaser';
import { keyOfText } from '../i18n';
import { C, FONT } from './theme';

export interface UITextOpts {
  /** Ширина контейнера (px раскладки 1080×1920). */
  w: number;
  /** Высота контейнера; по умолчанию — lines строк базового размера. */
  h?: number;
  /** Сколько строк можно (заголовок 2, описание 3–4, кнопка 1–2). */
  lines?: number;
  size: number;
  /** Нижняя граница уменьшения (доля базового размера). */
  minScale?: number;
  color?: string;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  originX?: number;
  originY?: number;
  lineSpacing?: number;
}

/** Что пришлось обрезать многоточием (для i18n-check и отладки). */
export const ellipsisLog: { text: string; key?: string; w: number }[] = [];

/** Контейнер надписи для проверки вёрстки: ширина, высота и ключ перевода. */
export interface UIBox {
  w: number;
  h: number;
  key?: string;
  src: string;
  /** Слово разорвано не в разрешённом месте (нет мягкого переноса и дефиса) — для i18n-check. */
  broken?: boolean;
}

/** Мягкий перенос: место, где длинное слово можно разорвать (с дефисом); иначе невидим. */
export const SHY = '\u00AD';
const SHY_RE = /\u00AD/g;
/** Текст без мягких переносов (для показа там, где перенос не нужен, и для измерения). */
export const stripShy = (s: string) => s.replace(SHY_RE, '');

let measureCtx: CanvasRenderingContext2D | null = null;
function ctx(): CanvasRenderingContext2D {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d')!;
  return measureCtx;
}

export function fontCss(size: number, bold: boolean) {
  return `${bold ? 'bold ' : ''}${size}px ${FONT}`;
}

/** Ширина строки в px. */
export function measure(str: string, size: number, bold = true): number {
  const c = ctx();
  c.font = fontCss(size, bold);
  return c.measureText(stripShy(str)).width;
}

/** Длинное слово → куски не шире w (с дефисом на конце каждого, кроме последнего) — разрыв где придётся. */
function breakWord(word: string, w: number, size: number, bold: boolean): string[] {
  const out: string[] = [];
  let cur = '';
  for (const ch of [...stripShy(word)]) {
    if (cur && measure(cur + ch + '-', size, bold) > w) {
      out.push(cur + '-');
      cur = ch;
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * Длинное слово → куски по разрешённым местам: мягкий перенос (на конце куска — дефис) и после своего дефиса;
 * жадно, как можно длиннее. Кусок, который и так шире w, — null (разрешённых мест не хватило).
 */
function hyphenate(word: string, w: number, size: number, bold: boolean): string[] | null {
  // Части между разрешёнными местами; у каждой — чем её закончить, если разорвать после неё.
  const parts: { text: string; end: string }[] = [];
  let cur = '';
  for (const ch of word) {
    if (ch === SHY) {
      parts.push({ text: cur, end: '-' });
      cur = '';
    } else if (ch === '-' && cur) {
      parts.push({ text: cur + '-', end: '' });
      cur = '';
    } else cur += ch;
  }
  parts.push({ text: cur, end: '' });
  const out: string[] = [];
  let line = '';
  for (let i = 0; i < parts.length; i++) {
    const last = i === parts.length - 1;
    const cand = line + parts[i].text;
    if (!line || measure(cand + (last ? '' : parts[i].end), size, bold) <= w) {
      line = cand;
      continue;
    }
    out.push(line + parts[i - 1].end);
    line = parts[i].text;
  }
  out.push(line);
  return out.some((l) => measure(l, size, bold) > w) ? null : out;
}

/**
 * Перенос по словам в ширину w. Явные \n сохраняются. Слово шире строки — по мягким переносам и дефисам;
 * если их не хватает: при anywhere — разрыв где придётся (out.broken = true), иначе слово остаётся целым (шире w).
 */
export function wrapLines(str: string, w: number, size: number, bold = true, anywhere = true, out: { broken?: boolean } = {}): string[] {
  const lines: string[] = [];
  for (const para of str.split('\n')) {
    let cur = '';
    for (const raw of para.split(/ +/)) {
      if (!raw) continue;
      let pieces = [stripShy(raw)];
      if (measure(raw, size, bold) > w) {
        const hy = hyphenate(raw, w, size, bold);
        if (hy) pieces = hy;
        else if (anywhere) {
          pieces = breakWord(raw, w, size, bold);
          out.broken = true;
        }
      }
      for (let i = 0; i < pieces.length; i++) {
        const word = pieces[i];
        const cand = cur ? `${cur} ${word}` : word;
        if (!cur || measure(cand, size, bold) <= w) cur = cand;
        else {
          lines.push(cur);
          cur = word;
        }
        // Кусок разбитого слова всегда заканчивает строку (кроме последнего).
        if (i < pieces.length - 1) {
          lines.push(cur);
          cur = '';
        }
      }
    }
    lines.push(cur);
  }
  return lines;
}

export interface Fit {
  lines: string[];
  size: number;
  ellipsis: boolean;
  /** Слово разорвано не в разрешённом месте. */
  broken?: boolean;
}

/**
 * Подбор: сначала перенос до maxLines, потом уменьшение до minScale — слова рвутся только в разрешённых местах;
 * не влезло — то же с разрывом слов где придётся (broken); в крайнем случае — многоточие.
 */
export function fitLines(str: string, o: { w: number; h?: number; lines?: number; size: number; minScale?: number; bold?: boolean; lineSpacing?: number }): Fit {
  const bold = o.bold ?? true;
  const maxLines = o.lines ?? 1;
  const minSize = Math.max(8, Math.floor(o.size * (o.minScale ?? 0.7)));
  const lh = (s: number) => s * 1.36 + (o.lineSpacing ?? 0);
  const h = o.h ?? lh(o.size) * maxLines;
  const step = Math.max(1, Math.round(o.size * 0.04));
  const fits = (lines: string[], size: number) => lines.length <= maxLines && lines.length * lh(size) <= h + 1 && lines.every((l) => measure(l, size, bold) <= o.w + 0.5);
  for (const anywhere of [false, true]) {
    for (let size = o.size; ; size = Math.max(minSize, size - step)) {
      const st: { broken?: boolean } = {};
      const lines = wrapLines(str, o.w, size, bold, anywhere, st);
      if (fits(lines, size)) return { lines, size, ellipsis: false, ...(st.broken ? { broken: true } : {}) };
      if (size <= minSize) break;
    }
  }
  // Крайний случай: минимальный размер, сколько влезает строк, последняя — с многоточием.
  const lines = wrapLines(str, o.w, minSize, bold);
  const fitN = Math.max(1, Math.min(maxLines, Math.floor((h + 1) / lh(minSize))));
  const kept = lines.slice(0, fitN);
  let last = kept[fitN - 1] ?? '';
  while (last && measure(last + '…', minSize, bold) > o.w) last = last.slice(0, -1).trimEnd();
  kept[fitN - 1] = last + '…';
  return { lines: kept, size: minSize, ellipsis: true };
}

/**
 * Мягкие переносы (U+00AD) разбирает только UIText; любая другая надпись Phaser (text без fit, тосты, richText)
 * показывает слово целиком — переносы из строки убираются при setText (иначе браузер может нарисовать дефис).
 */
export function installShyStrip(P: typeof Phaser) {
  const proto = P.GameObjects.Text.prototype as unknown as { setText: (v: string | string[]) => unknown; glowShy?: boolean };
  if (proto.glowShy) return;
  proto.glowShy = true;
  const orig = proto.setText;
  proto.setText = function (this: unknown, v: string | string[]) {
    return orig.call(this, typeof v === 'string' ? stripShy(v) : Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? stripShy(x) : x)) : v);
  };
}

/** Применить подбор к готовому тексту Phaser (например, после смены языка или числа). */
export function setFitted(t: Phaser.GameObjects.Text, str: string, o: UITextOpts) {
  const f = fitLines(str, o);
  if (f.ellipsis) {
    const key = keyOfText(str);
    ellipsisLog.push({ text: str, key, w: o.w });
    console.warn(`[ui] ellipsis: "${str}"${key ? ` (${key})` : ''} in ${o.w}px`);
  }
  t.setFontSize(f.size);
  t.setText(f.lines.join('\n'));
  const h = o.h ?? (o.size * 1.36 + (o.lineSpacing ?? 0)) * (o.lines ?? 1);
  t.setData('ui', { w: o.w, h, key: keyOfText(str), src: str, ...(f.broken ? { broken: true } : {}) } satisfies UIBox);
  return t;
}

/** Надпись в контейнере w×h с переносом, уменьшением и (в крайнем случае) многоточием. */
export function uiText(scene: Phaser.Scene, x: number, y: number, str: string, o: UITextOpts): Phaser.GameObjects.Text {
  const t = scene.add
    .text(x, y, '', {
      fontFamily: FONT,
      fontSize: `${o.size}px`,
      color: o.color ?? C.text,
      fontStyle: o.bold === false ? 'normal' : 'bold',
      align: o.align ?? 'center',
      lineSpacing: o.lineSpacing ?? 0,
    })
    .setOrigin(o.originX ?? 0.5, o.originY ?? 0.5);
  return setFitted(t, str, o);
}
