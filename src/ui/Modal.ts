// Модальное окно под любой язык: затемнение фона, карточка строго по центру видимой области, содержимое
// складывается сверху вниз, карточка растёт по высоте под текст (длинный перевод — выше окно) и не выходит
// за экран (если не влезает — окно целиком уменьшается). Закрытие — крестиком, тапом по фону или кнопкой.
// Для проверки вёрстки у контейнера data 'panel' = {w, h}: i18n-check требует, чтобы надписи были внутри.

import Phaser from 'phaser';
import { tapTarget } from './tap';
import { sfx } from '../audio';
import { pushBack } from '../backNav';
import { drawIcon, layoutRow, type Button } from './draw';
import { richText } from './meta';
import { C, H, W } from './theme';
import { MODAL_MAX_W, SPACE, TYPE } from './typo';
import { uiText } from './UIText';
import { currentView } from './viewport';

export interface ModalOpts {
  w?: number;
  depth?: number;
  /** Крестик в углу и тап по фону закрывают окно. */
  closable?: boolean;
  accent?: number;
  onClose?: () => void;
  /** Внутренние поля. */
  pad?: number;
  /** Какое это окно — для проверок касаний (tap-check: тап по сундуку открыл окно сундука, а не похода). */
  id?: string;
}

type Item = { obj: Phaser.GameObjects.GameObject & { setPosition: (x: number, y: number) => unknown }; h: number; gap: number; top?: boolean };

export class Modal {
  readonly root: Phaser.GameObjects.Container;
  readonly body: Phaser.GameObjects.Container;
  readonly w: number;
  readonly pad: number;
  private items: Item[] = [];
  private panel: Phaser.GameObjects.Graphics;
  private dim: Phaser.GameObjects.Rectangle;
  private closed = false;
  /** Снять окно из очереди «Назад» (Android). */
  private offBack: () => void;
  height = 0;

  constructor(
    readonly scene: Phaser.Scene,
    private opts: ModalOpts = {},
  ) {
    const view = currentView(scene);
    this.w = Math.min(opts.w ?? 920, MODAL_MAX_W);
    // Поля не меньше 24 pt узкого экрана; кнопка закрытия — в углу, поверх поля, не на содержимом.
    this.pad = Math.max(opts.pad ?? SPACE.pad, SPACE.pad);
    this.root = scene.add.container(0, 0).setDepth(opts.depth ?? 70);
    this.dim = scene.add.rectangle(W / 2, H / 2, W * 4, H * 4, 0x060818, 0.72).setInteractive();
    this.root.add(this.dim);
    this.body = scene.add.container(W / 2, view.cy);
    this.panel = scene.add.graphics();
    this.body.add(this.panel);
    this.root.add(this.body);
    // Закрывает только тап, начатый на фоне: палец, уехавший с ползунка или кнопки за край окна, окно не закрывает.
    if (opts.closable !== false) tapTarget(this.dim, () => this.close(), { cursor: false });
    // «Назад» на Android закрывает окно, как крестик; окно без крестика (нужно выбрать) — «Назад» ждёт выбора.
    this.offBack = pushBack(() => opts.closable !== false && this.close());
    this.root.once(Phaser.GameObjects.Events.DESTROY, () => this.offBack());
  }

  /** Ширина содержимого (без полей). */
  get inner() {
    return this.w - this.pad * 2;
  }

  /** Добавить объект (центр по x = 0) высотой h; gap — отступ после (не меньше 12 pt узкого экрана). */
  add<T extends Item['obj']>(obj: T, h: number, gap: number = SPACE.gap): T {
    this.body.add(obj);
    this.items.push({ obj, h, gap: Math.max(gap, SPACE.gap) });
    return obj;
  }

  space(h: number) {
    this.items.push({ obj: this.scene.add.zone(0, 0, 1, 1), h, gap: 0 });
  }

  /** Ширина под заголовок: по бокам место под кнопку закрытия (симметрично — заголовок остаётся по центру). */
  get titleW() {
    return this.inner - (this.opts.closable !== false ? 2 * Math.max(0, 124 - this.pad) : 0);
  }

  title(str: string, size: number = TYPE.title, color: string = C.text) {
    const t = uiText(this.scene, 0, 0, str, { w: this.titleW, lines: 2, size: Math.max(size, TYPE.body), color });
    return this.add(t, t.height), t;
  }

  /** Текст по центру; размер не меньше подписи (13 pt узкого экрана). */
  text(str: string, size: number = TYPE.body, color: string = C.textDim, lines = 4, bold = false) {
    const t = uiText(this.scene, 0, 0, str, { w: this.inner, lines, size: Math.max(size, TYPE.caption), color, bold, lineSpacing: 4 });
    return this.add(t, t.height), t;
  }

  rich(str: string, size: number = TYPE.body, color: string = C.text) {
    const sz = Math.max(size, TYPE.caption);
    const r = richText(this.scene, 0, 0, str, sz, color, true, this.inner);
    return this.add(r, sz * 1.4), r;
  }

  /**
   * Ряд по центру: элементы слева направо с отступом gap, по вертикали — по центру ряда. w — ширина каждого
   * элемента (как он нарисован вокруг своей точки 0,0). Ничего не сдвигается вручную по y.
   */
  row(parts: { obj: Phaser.GameObjects.GameObject & { setPosition: (x: number, y: number) => unknown }; w: number }[], h: number, gap: number = SPACE.gap) {
    const c = this.scene.add.container(0, 0);
    const total = parts.reduce((s, p) => s + p.w, 0) + gap * (parts.length - 1);
    const k = Math.min(1, this.inner / Math.max(1, total));
    let x = -total / 2;
    for (const p of parts) {
      p.obj.setPosition(x + p.w / 2, 0);
      c.add(p.obj);
      x += p.w + gap;
    }
    c.setScale(k);
    return this.add(c, h * k), c;
  }

  /** Ряд кнопок по центру (по фактической ширине, не шире окна). */
  buttons(list: Button[], gap = 30) {
    const c = this.scene.add.container(0, 0, list);
    const rowW = list.reduce((s, b) => s + b.buttonWidth, 0) + gap * (list.length - 1);
    if (list.length > 1 && rowW > this.inner) {
      // В ряд не помещаются (длинные подписи на другом языке) — столбиком, последняя (главная) сверху: уменьшать
      // ряд целиком нельзя — подписи стали бы мельче 13 pt.
      const col = [...list].reverse();
      const ks = col.map((b) => Math.min(1, this.inner / b.buttonWidth));
      const total = col.reduce((s, b, i) => s + b.height * ks[i], 0) + SPACE.gap * (col.length - 1);
      let y = -total / 2;
      col.forEach((b, i) => {
        b.setScale(ks[i]).setPosition(0, y + (b.height * ks[i]) / 2);
        y += b.height * ks[i] + SPACE.gap;
      });
      return this.add(c, total + 8), c;
    }
    layoutRow(list, 0, gap, this.inner);
    const h = Math.max(...list.map((b) => b.height * b.scaleY));
    return this.add(c, h + 8), c;
  }

  /** Разложить содержимое, нарисовать карточку по центру экрана, показать. */
  open() {
    const pad = this.pad;
    const total = this.items.reduce((s, it, i) => s + it.h + (i < this.items.length - 1 ? it.gap : 0), 0);
    const h = total + pad * 2;
    this.height = h;
    let y = -h / 2 + pad;
    for (const it of this.items) {
      it.obj.setPosition(0, y + it.h / 2);
      y += it.h + it.gap;
    }
    const g = this.panel;
    const r = 56;
    g.clear();
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(-this.w / 2, -h / 2 + 14, this.w, h, r);
    g.fillStyle(C.panel, 1);
    g.fillRoundedRect(-this.w / 2, -h / 2, this.w, h, r);
    g.lineStyle(6, this.opts.accent ?? C.primary, 0.95);
    g.strokeRoundedRect(-this.w / 2, -h / 2, this.w, h, r);
    // Тап по карточке не закрывает окно.
    const blocker = this.scene.add.zone(0, 0, this.w, h).setInteractive();
    this.body.addAt(blocker, 1);
    if (this.opts.closable !== false) {
      const x = this.w / 2 - 62;
      const cy = -h / 2 + 62;
      const cg = this.scene.add.graphics().setPosition(x, cy);
      cg.fillStyle(0x000000, 0.3);
      cg.fillCircle(0, 0, 38);
      drawIcon(cg, 'close', 44, C.icon);
      const z = tapTarget(this.scene.add.zone(x, cy, 100, 100), () => this.close());
      this.body.add([cg, z]);
    }
    // Не влезает по высоте видимой области — уменьшаем окно целиком.
    const view = currentView(this.scene);
    const k = Math.min(1, (view.safeBottom - view.safeTop - 40) / h, (Math.min(view.w, W) - 30) / this.w);
    this.body.setScale(k);
    this.body.setY((view.safeTop + view.safeBottom) / 2);
    this.body.setData('panel', { w: this.w, h, id: this.opts.id });
    // Проверка вёрстки (?audit=1) меряет окно в финальном виде — без анимации появления.
    if ((globalThis as { __glowAudit?: boolean }).__glowAudit) return this;
    this.root.setAlpha(0);
    this.scene.tweens.add({ targets: this.root, alpha: 1, duration: 200 });
    this.body.setScale(k * 0.92);
    this.scene.tweens.add({ targets: this.body, scale: k, duration: 220, ease: 'Back.out' });
    return this;
  }

  close(silent = false) {
    if (this.closed) return;
    this.closed = true;
    this.offBack();
    if (!silent) sfx.tap();
    this.scene.tweens.add({ targets: this.root, alpha: 0, duration: 140, onComplete: () => this.root.destroy() });
    this.opts.onClose?.();
  }

  get isClosed() {
    return this.closed;
  }
}
