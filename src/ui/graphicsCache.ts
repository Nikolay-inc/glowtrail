// Кэш геометрии Phaser.Graphics. Phaser 3.90 в каждом кадре заново разбирает команды фигуры, считает дуги и
// режет многоугольники на треугольники (earcut) — на карте мира это сотни фигур и десятки тысяч команд, на
// бюджетном телефоне (moto g06, Mali-G52) только это даёт ~20 кадров в секунду.
//
// Итог работы рендера фигуры — вызовы pipeline.batchTri / batchQuad с координатами на экране. Записываем их один раз
// вместе с матрицей объекта (камера × родитель × сам объект); в следующих кадрах, пока фигуру не перерисовали
// (clear или новые команды), повторяем записанные вызовы, пересчитав координаты
// одним аффинным преобразованием «новая матрица × обратная старой» — прокрутка, перемещение, масштаб, поворот
// объекта и камеры. Фигуры, которые перерисовываются почти каждый кадр, не кэшируются.
//
// Выключить (для сравнения): ?gcache=0.

import Phaser from 'phaser';

type Call = { quad: boolean; args: unknown[] };
interface Cache {
  ver: number;
  len: number;
  alpha: number;
  m: number[]; // a b c d e f — матрица на момент записи
  calls: Call[];
}
type G = Phaser.GameObjects.Graphics & { __gcVer?: number; __gc?: Cache | null; __gcMiss?: number; __gcSkip?: number };

/** Фигуры меньше этого числа команд дешевле рисовать как есть. */
const MIN_COMMANDS = 24;
/** Перерисовали столько кадров подряд — анимированная фигура, пропускаем кэш на SKIP_FRAMES кадров. */
const MISS_LIMIT = 4;
const SKIP_FRAMES = 180;

let installed = false;
/** Счётчики для отладки производительности (в консоли: __gcStats). */
const stats = { hit: 0, record: 0, skip: 0, small: 0 };

export function installGraphicsCache() {
  if (installed) return;
  installed = true;
  (globalThis as { __gcStats?: typeof stats }).__gcStats = stats;
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('gcache') === '0') return;
  const proto = Phaser.GameObjects.Graphics.prototype as unknown as {
    renderWebGL: (renderer: unknown, src: G, camera: Phaser.Cameras.Scene2D.Camera, parentMatrix?: unknown) => void;
    clear: () => unknown;
  };
  const getCalc = (Phaser.GameObjects as unknown as { GetCalcMatrix: (s: unknown, c: unknown, p: unknown) => { calc: Phaser.GameObjects.Components.TransformMatrix } }).GetCalcMatrix;
  const original = proto.renderWebGL;
  const clear = proto.clear;
  proto.clear = function (this: G) {
    this.__gcVer = (this.__gcVer ?? 0) + 1;
    return clear.call(this);
  };

  proto.renderWebGL = function (renderer, src, camera, parentMatrix) {
    const len = src.commandBuffer.length;
    if (len < MIN_COMMANDS || (src as unknown as { postPipelines?: unknown[] }).postPipelines?.length) {
      stats.small++;
      return original.call(this, renderer, src, camera, parentMatrix);
    }
    if (src.__gcSkip && src.__gcSkip > 0) {
      src.__gcSkip--;
      stats.skip++;
      return original.call(this, renderer, src, camera, parentMatrix);
    }
    const r = renderer as { pipelines: { set: (p: unknown, s: unknown) => Pipe; preBatch: (s: unknown) => void; postBatch: (s: unknown) => void } };
    const calc = getCalc(src, camera, parentMatrix).calc;
    const m = calc.matrix;
    const alpha = camera.alpha * src.alpha;
    const ver = src.__gcVer ?? 0;
    const c = src.__gc;
    const m1 = [m[0], m[1], m[2], m[3], m[4], m[5]];
    // Фигура записана с прозрачностью 1: мигание и появление — только множитель к записанным цветам.
    if (c && c.ver === ver && c.len === len) {
      stats.hit++;
      if (alpha > 0) replay(r, src, camera, c, m1, alpha, true);
      return;
    }
    stats.record++;
    if (c) src.__gcMiss = (src.__gcMiss ?? 0) + 1;
    if ((src.__gcMiss ?? 0) >= MISS_LIMIT) {
      // Перерисовывается почти каждый кадр — дешевле рисовать как есть.
      src.__gcMiss = 0;
      src.__gcSkip = SKIP_FRAMES;
      src.__gc = null;
      return original.call(this, renderer, src, camera, parentMatrix);
    }
    const det = m1[0] * m1[3] - m1[1] * m1[2];
    if (camera.alpha <= 0 || Math.abs(det) < 1e-9) {
      src.__gc = null;
      return original.call(this, renderer, src, camera, parentMatrix);
    }
    // Записать без отрисовки (прозрачность объекта — 1), затем нарисовать записанное с настоящей прозрачностью.
    const pipe = r.pipelines.set(src.pipeline, src);
    const calls: Call[] = [];
    const tri = pipe.batchTri;
    const quad = pipe.batchQuad;
    pipe.batchTri = (...args: unknown[]) => void calls.push({ quad: false, args });
    pipe.batchQuad = (...args: unknown[]) => void calls.push({ quad: true, args });
    const g = src as unknown as { _alpha: number };
    const savedAlpha = g._alpha;
    g._alpha = 1;
    try {
      original.call(this, renderer, src, camera, parentMatrix);
    } finally {
      pipe.batchTri = tri;
      pipe.batchQuad = quad;
      g._alpha = savedAlpha;
    }
    const rec: Cache = { ver, len, alpha: camera.alpha, m: m1, calls };
    src.__gc = rec;
    if (!c) src.__gcMiss = 0;
    if (alpha > 0) replay(r, src, camera, rec, m1, alpha, false);
  };
}

type Pipe = { batchTri: (...a: unknown[]) => unknown; batchQuad: (...a: unknown[]) => unknown };

function replay(
  r: { pipelines: { set: (p: unknown, s: unknown) => Pipe; preBatch: (s: unknown) => void; postBatch: (s: unknown) => void } },
  src: G,
  camera: Phaser.Cameras.Scene2D.Camera,
  c: Cache,
  m1: number[],
  alpha: number,
  hit: boolean,
) {
  const alphaK = alpha / c.alpha;
  if (hit) {
    // Попадание: фигура не менялась; при записи обычный рендер уже добавил её в список камеры.
    src.__gcMiss = 0;
    camera.addToRenderList(src);
  }
  const pipe = r.pipelines.set(src.pipeline, src);
  if (hit) r.pipelines.preBatch(src);
  // T = M1 × M0⁻¹ (матрицы Phaser: x' = a·x + c·y + e, y' = b·x + d·y + f).
  const [a0, b0, c0, d0, e0, f0] = c.m;
  const det = a0 * d0 - b0 * c0;
  const ia = d0 / det;
  const ib = -b0 / det;
  const ic = -c0 / det;
  const id = a0 / det;
  const ie = (c0 * f0 - d0 * e0) / det;
  const iff = (b0 * e0 - a0 * f0) / det;
  const [a1, b1, c1, d1, e1, f1] = m1;
  const ta = a1 * ia + c1 * ib;
  const tb = b1 * ia + d1 * ib;
  const tc = a1 * ic + c1 * id;
  const td = b1 * ic + d1 * id;
  const te = a1 * ie + c1 * iff + e1;
  const tf = b1 * ie + d1 * iff + f1;
  const same = ta === 1 && tb === 0 && tc === 0 && td === 1 && te === 0 && tf === 0;
  const tri = pipe.batchTri;
  const quad = pipe.batchQuad;
  for (const call of c.calls) {
    const a = call.args;
    if (same && alphaK === 1) {
      (call.quad ? quad : tri).apply(pipe, a);
      continue;
    }
    const out = a.slice();
    const n = call.quad ? 4 : 3;
    // Цвета вершин: 0xAARRGGBB (Utils.getTintAppendFloatAlpha) — масштабируем байт прозрачности.
    if (alphaK !== 1) {
      const t0 = call.quad ? 13 : 11;
      for (let i = 0; i < n; i++) {
        const t = a[t0 + i] as number;
        const al = Math.min(255, Math.round(((t >>> 24) & 255) * alphaK));
        out[t0 + i] = ((al << 24) | (t & 0xffffff)) >>> 0;
      }
    }
    for (let i = 0; i < n; i++) {
      const x = a[1 + i * 2] as number;
      const y = a[2 + i * 2] as number;
      out[1 + i * 2] = ta * x + tc * y + te;
      out[2 + i * 2] = tb * x + td * y + tf;
    }
    (call.quad ? quad : tri).apply(pipe, out);
  }
  if (hit) r.pipelines.postBatch(src);
}
