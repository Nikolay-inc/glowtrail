// Раскладка нижней панели уровня: резерв (слот «отложить»), 3 плитки лотка и колода.
// Резерв — отдельная зона слева от лотка, за тонким разделителем: им пользуются реже, а плитки лотка и колода — ближе
// к большому пальцу. Две ниши (прокачка) — столбиком, крупно; ширина зоны — по нише, без пустых полей по бокам.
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
/** Ниша резерва: одна — чуть меньше плитки лотка, две — столбиком (каждая крупнее, чем прежние 0,5 плитки). */
export const RESERVE = 180;
export const RESERVE2 = 122;
const RESERVE2_GAP = 12;
/**
 * Две ниши: низ столбика — на столько ниже центра лотка (под ним подпись «Резерв» до кнопки подсказки), верх — на
 * уровне превью колоды, над полем (поле кончается на 200 выше центра лотка).
 */
const RESERVE2_BOTTOM = 72;

export interface TrayLayout {
  stashX: number | null;
  /** Центры ниш резерва по вертикали — сдвиг от центра лотка (одна ниша — [0], две — столбиком). */
  stashDy: number[];
  /** Размер ниши резерва на экране (одна — RESERVE, две — RESERVE2). */
  stashSize: number;
  /** Подпись «Резерв» под нишами — сдвиг от центра лотка. */
  labelDy: number;
  /** Вертикальный разделитель между резервом и лотком. */
  dividerX: number | null;
  slotX: number[];
  deckX: number;
  previewX: number[];
  /** Левый и правый край всей группы (с учётом стопки колоды и превью). */
  left: number;
  right: number;
}

/** Группа «(резерв) + лоток + колода» по центру экрана. Без резерва — лоток с колодой по центру. */
export function trayLayout(withStash: boolean, stashSlots = 1): TrayLayout {
  const two = withStash && stashSlots >= 2;
  const stashSize = two ? RESERVE2 : RESERVE;
  const total = (withStash ? stashSize + GAP_STASH : 0) + 3 * CARD + 2 * GAP + GAP_DECK + DECK_W + DECK_STACK;
  const left = (W - total) / 2;
  let x = left;
  let stashX: number | null = null;
  let dividerX: number | null = null;
  if (withStash) {
    stashX = x + stashSize / 2;
    dividerX = x + stashSize + GAP_STASH / 2;
    x += stashSize + GAP_STASH;
  }
  const slotX = [0, 1, 2].map((i) => x + CARD / 2 + i * (CARD + GAP));
  x += 3 * CARD + 2 * GAP;
  const low = RESERVE2_BOTTOM - RESERVE2 / 2;
  const stashDy = two ? [low - RESERVE2 - RESERVE2_GAP, low] : [0];
  const labelDy = (two ? RESERVE2_BOTTOM : RESERVE / 2) + 28;
  x += GAP_DECK;
  const deckX = x + DECK_W / 2;
  // Превью следующих плиток — по правому краю колоды, не у края экрана.
  const previewX = [deckX + 30 - PREVIEW_STEP, deckX + 30];
  const right = Math.max(x + DECK_W + DECK_STACK, previewX[1] + PREVIEW / 2);
  return { stashX, stashDy, stashSize, labelDy, dividerX, slotX, deckX, previewX, left, right };
}
