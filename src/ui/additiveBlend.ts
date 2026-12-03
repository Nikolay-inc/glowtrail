// Аддитивное смешивание без смены режима WebGL. Свечения (фонари, Lumo, светлячки, сияние, искры) — режим ADD
// вперемешку с обычными объектами: на уровне ~30–40 переключений за кадр, и каждое — сброс батча и отдельный
// вызов отрисовки. На бюджетном телефоне (moto g06, Mali-G52) только это стоило ~1/3 кадра (37 → 54 FPS).
//
// Обычный режим Phaser — gl.ONE, gl.ONE_MINUS_SRC_ALPHA с цветом, умноженным на альфу. Если шейдер отдаёт тот же
// цвет с альфой 0, получается dst + src.rgb — ровно ADD (gl.ONE, gl.DST_ALPHA при непрозрачном холсте). Поэтому
// при отрисовке на экран ADD остаётся «виртуальным»: renderer.currentBlendMode = ADD (контейнеры и FX сравнивают
// его), состояние WebGL — обычное, а вершины помечаются эффектом +3; шейдер Multi с этой пометкой обнуляет альфу
// (patches/phaser+3.90.0.patch). В RenderTexture и камеры с FBO (там альфа важна) — настоящий ADD, как раньше.
//
// Выключить (для сравнения): ?addblend=0.

import Phaser from 'phaser';

const NORMAL = Phaser.BlendModes.NORMAL;
const ADD = Phaser.BlendModes.ADD;
const SKIP_CHECK = Phaser.BlendModes.SKIP_CHECK;

type Renderer = Phaser.Renderer.WebGL.WebGLRenderer & {
  currentBlendMode: number;
  currentFramebuffer: unknown;
  __glowAdd?: number;
  __realBlend?: number;
};

let installed = false;

export function installAdditiveBlend(game: Phaser.Game) {
  if (installed) return;
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('addblend') === '0') return;
  const r = game.renderer as Renderer;
  if (!r || game.config.renderType !== Phaser.WEBGL || typeof (r as { gl?: unknown }).gl === 'undefined') return;
  installed = true;
  r.__glowAdd = 0;
  r.__realBlend = r.currentBlendMode;

  const setBlend = r.setBlendMode;
  r.setBlendMode = function (this: Renderer, id: number, force = false) {
    if (id === SKIP_CHECK) return false;
    const real = id === ADD && !this.currentFramebuffer ? NORMAL : id;
    if (!force && this.currentBlendMode === id && this.__realBlend === real) return false;
    // Настоящая смена состояния WebGL (со сбросом батча) — только если меняется реальный режим.
    if (force || this.__realBlend !== real) setBlend.call(this, real, true);
    this.currentBlendMode = id;
    this.__realBlend = real;
    this.__glowAdd = real !== id ? 3 : 0;
    return true;
  };

  // Пометка в вершинах: эффект цвета (0 — умножить, 1 — заливка, 2 — только цвет) + 3 = то же, но альфа 0.
  const P = Phaser.Renderer.WebGL.WebGLPipeline.prototype as unknown as Record<string, (...a: unknown[]) => unknown> & { renderer: Renderer };
  const quad = P.batchQuad;
  const tri = P.batchTri;
  const vert = P.batchVert;
  type Self = { renderer: Renderer };
  P.batchQuad = function (this: Self, g, x0, y0, x1, y1, x2, y2, x3, y3, u0, v0, u1, v1, tl, tr, bl, br, eff, tex, unit) {
    return quad.call(this, g, x0, y0, x1, y1, x2, y2, x3, y3, u0, v0, u1, v1, tl, tr, bl, br, (eff as number) + (this.renderer.__glowAdd ?? 0), tex, unit);
  };
  P.batchTri = function (this: Self, g, x0, y0, x1, y1, x2, y2, u0, v0, u1, v1, tl, tr, bl, eff, tex, unit) {
    return tri.call(this, g, x0, y0, x1, y1, x2, y2, u0, v0, u1, v1, tl, tr, bl, (eff as number) + (this.renderer.__glowAdd ?? 0), tex, unit);
  };
  P.batchVert = function (this: Self, x, y, u, v, unit, eff, tint) {
    return vert.call(this, x, y, u, v, unit, (eff as number) + (this.renderer.__glowAdd ?? 0), tint);
  };
}
