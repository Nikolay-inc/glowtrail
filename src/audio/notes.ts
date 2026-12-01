// Ноты звуков игры — чистые функции (тест tests/audioEngine.test.ts): пентатоника в тональности музыки
// текущего настроения, в пределах одной октавы; длинная дорога не уходит в писк — ноты идут по кругу
// (вверх и обратно вниз), а не растут без конца.

import type { Mood } from './music';

export const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

/**
 * Пентатоника каждого настроения в октаве ~262–523 Гц (MIDI). Ночь (ля минор) и деревня (до мажор) —
 * одни и те же ноты до–ре–ми–соль–ля–до; лес (ре минор) — до–ре–фа–соль–ля–до; вершины (ми мажор) —
 * до♯–ми–фа♯–соль♯–си.
 */
export const SFX_SCALES: Record<Mood, number[]> = {
  night: [60, 62, 64, 67, 69, 72],
  warm: [60, 62, 64, 67, 69, 72],
  forest: [60, 62, 65, 67, 69, 72],
  peaks: [61, 64, 66, 68, 71],
};

/** Короткое арпеджио победы (MIDI) — аккорд тоники настроения. */
export const WIN_CHORDS: Record<Mood, number[]> = {
  night: [57, 60, 64, 67, 69], // ля минор с септимой
  warm: [60, 64, 67, 69, 72], // до мажор
  forest: [50, 53, 57, 60, 62], // ре минор
  peaks: [52, 56, 59, 64, 68], // ми мажор
};

/** Индекс «туда-обратно»: 0 1 2 … n−1 n−2 … 1 0 1 … — по кругу без скачка с верха вниз. */
export function pingPong(i: number, n: number): number {
  if (n <= 1) return 0;
  const period = 2 * (n - 1);
  const k = ((Math.floor(i) % period) + period) % period;
  return k < n ? k : period - k;
}

/** i-я нота круга (Гц); octave — на сколько октав выше базовой (огоньки фонарей и серии — на одну). */
export function scaleNote(mood: Mood, i: number, octave = 0): number {
  const scale = SFX_SCALES[mood];
  return midi(scale[pingPong(i, scale.length)] + 12 * octave);
}

/** Разброс высоты ±2 % (rand — 0…1): одинаковые звуки подряд не звенят одной частотой. */
export const jitter = (rand: number) => 1 + (rand * 2 - 1) * 0.02;
