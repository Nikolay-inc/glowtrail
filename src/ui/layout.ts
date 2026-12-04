// Раскладка нижней панели уровня: 3 плитки лотка, резерв (слот «отложить») и колода.
// Резерв — отдельная зона справа от лотка, за тонким разделителем (не путать с плитками лотка).
// Без Phaser — чтобы проверить тестом, что ничего не касается края экрана.

import { W } from './theme';

export const CARD = 190;
const GAP = 20; // между плитками лотка
const GAP_STASH = 44; // между лотком и резервом (посередине — разделитель)
const GAP_DECK = 30; // между лотком и колодой
const DECK_W = 120;
const DECK_STACK = 16; // насколько стопка колоды выступает вправо
const PREVIEW = 72; // мини-карточки превью над колодой
const PREVIEW_STEP = 84;

export interface TrayLayout {
  stashX: number | null;
  /** Вертикальный разделитель между лотком и резервом. */
  dividerX: number | null;
  slotX: number[];
  deckX: number;
  previewX: number[];
  /** Левый и правый край всей группы (с учётом стопки колоды и превью). */
  left: number;
  right: number;
}

/** Группа «лоток + (резерв) + колода» по центру экрана. Без резерва — лоток с колодой по центру. */
export function trayLayout(withStash: boolean): TrayLayout {
  const total = 3 * CARD + 2 * GAP + (withStash ? GAP_STASH + CARD : 0) + GAP_DECK + DECK_W + DECK_STACK;
  const left = (W - total) / 2;
  let x = left;
  const slotX = [0, 1, 2].map((i) => x + CARD / 2 + i * (CARD + GAP));
  x += 3 * CARD + 2 * GAP;
  let stashX: number | null = null;
  let dividerX: number | null = null;
  if (withStash) {
    dividerX = x + GAP_STASH / 2;
    stashX = x + GAP_STASH + CARD / 2;
    x += GAP_STASH + CARD;
  }
  x += GAP_DECK;
  const deckX = x + DECK_W / 2;
  // Превью следующих плиток — по правому краю колоды, не у края экрана.
  const previewX = [deckX + 30 - PREVIEW_STEP, deckX + 30];
  const right = Math.max(x + DECK_W + DECK_STACK, previewX[1] + PREVIEW / 2);
  return { stashX, dividerX, slotX, deckX, previewX, left, right };
}
