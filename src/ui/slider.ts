// Ползунок 0–1 (громкость): дорожка, заполненная часть и ручка. Тап по дорожке ставит значение, перетаскивание
// ведёт ручку. Координаты пальца переводятся в локальные через матрицу контейнера — работает и внутри окна
// (Modal уменьшает карточку целиком) и при любом масштабе камеры.

import Phaser from 'phaser';
import { C } from './theme';

export interface SliderOpts {
  w: number;
  value: number;
  /** Значение меняется (во время перетаскивания). */
  onChange?: (v: number) => void;
  /** Палец отпущен — итоговое значение (сохранить, проиграть пример звука). */
  onCommit?: (v: number) => void;
}

const TRACK_H = 18;
const KNOB_R = 30;

export class Slider extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics;
  private dragging = false;
  private enabledState = true;
  value: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private opts: SliderOpts,
  ) {
    super(scene, x, y);
    this.value = clamp(opts.value);
    this.g = scene.add.graphics();
    this.add(this.g);
    const zone = scene.add.zone(0, 0, opts.w + KNOB_R * 2, 100).setInteractive({ useHandCursor: true });
    this.add(zone);
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.enabledState) return;
      this.dragging = true;
      this.follow(p);
    });
    const move = (p: Phaser.Input.Pointer) => this.dragging && this.follow(p);
    const up = () => {
      if (!this.dragging) return;
      this.dragging = false;
      this.opts.onCommit?.(this.value);
    };
    scene.input.on('pointermove', move);
    scene.input.on('pointerup', up);
    scene.input.on('pointerupoutside', up);
    this.once('destroy', () => {
      scene.input.off('pointermove', move);
      scene.input.off('pointerup', up);
      scene.input.off('pointerupoutside', up);
    });
    this.setSize(opts.w + KNOB_R * 2, 100);
    this.redraw();
    scene.add.existing(this);
  }

  /** Выключенный канал: ползунок тусклый и не двигается. */
  setEnabled(v: boolean) {
    this.enabledState = v;
    this.setAlpha(v ? 1 : 0.45);
    return this;
  }

  setValue(v: number) {
    this.value = clamp(v);
    this.redraw();
    return this;
  }

  private follow(p: Phaser.Input.Pointer) {
    const local = this.getWorldTransformMatrix().applyInverse(p.worldX, p.worldY);
    const v = clamp((local.x + this.opts.w / 2) / this.opts.w);
    if (v === this.value) return;
    this.value = v;
    this.redraw();
    this.opts.onChange?.(v);
  }

  private redraw() {
    const { w } = this.opts;
    const g = this.g;
    const x0 = -w / 2;
    const kx = x0 + w * this.value;
    g.clear();
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(x0, -TRACK_H / 2, w, TRACK_H, TRACK_H / 2);
    if (this.value > 0) {
      g.fillStyle(C.lanternOn, 1);
      g.fillRoundedRect(x0, -TRACK_H / 2, Math.max(TRACK_H, w * this.value), TRACK_H, TRACK_H / 2);
    }
    g.fillStyle(0x000000, 0.3);
    g.fillCircle(kx, 5, KNOB_R);
    g.fillStyle(C.icon, 1);
    g.fillCircle(kx, 0, KNOB_R);
    g.lineStyle(5, C.primary, 1);
    g.strokeCircle(kx, 0, KNOB_R - 2);
  }
}

/** Шаг 5 %: значения ровные, «0» достижим. */
const clamp = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 20) / 20;
