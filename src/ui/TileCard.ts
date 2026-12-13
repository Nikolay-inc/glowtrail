// Карточка плитки в лотке (или в резерве — слоте «отложить»).
// Резерв выглядит иначе, чем плитки лотка: утопленная ниша темнее фона, двойная лавандовая рамка, значок-закладка
// в углу, плитка в нём — на лавандово-индиговой подложке. Тап по нему ставит плитку, а не меняет местами.
// Размер ниши — RESERVE (две ниши — тот же рисунок в масштабе RESERVE2 / RESERVE, baseScale).

import Phaser from 'phaser';
import type { Dir, TileKind } from '../core/types';
import { drawTileIcon } from './draw';
import { C } from './theme';

import { CARD, RESERVE } from './layout';

export { CARD, RESERVE };

export class TileCard extends Phaser.GameObjects.Container {
  kind: TileKind | null = null;
  enabled = false;
  /** Обычный масштаб карточки (два слота «отложить» — ниши RESERVE2 / RESERVE). */
  baseScale = 1;
  readonly homeX: number;
  readonly homeY: number;
  private bg: Phaser.GameObjects.Graphics;
  private iconWrap: Phaser.GameObjects.Container;
  private icon: Phaser.GameObjects.Graphics;
  /** Тёплое свечение рамки: доступная плитка «дышит». */
  private shine: Phaser.GameObjects.Graphics;
  /** Резерв (слот «отложить»), а не плитка лотка. */
  readonly reserve: boolean;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly slot: number | 'stash' | 'stash2',
  ) {
    super(scene, x, y);
    this.homeX = x;
    this.homeY = y;
    this.reserve = slot === 'stash' || slot === 'stash2';
    this.bg = scene.add.graphics();
    this.icon = scene.add.graphics();
    this.iconWrap = scene.add.container(0, 0, [this.icon]);
    this.shine = scene.add.graphics();
    const rs = this.reserve ? RESERVE : CARD;
    this.shine.lineStyle(7, this.reserve ? C.reserve : C.lanternOn, 1);
    this.shine.strokeRoundedRect(-rs / 2, -rs / 2, rs, rs, rs * (this.reserve ? 0.26 : 0.2));
    this.shine.setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
    this.add([this.bg, this.shine, this.iconWrap]);
    this.setSize(rs, rs);
    if (typeof slot === 'number') {
      scene.tweens.add({
        targets: this.shine,
        alpha: { from: 0, to: 0.45 },
        duration: 900,
        yoyo: true,
        repeat: -1,
        repeatDelay: 2600,
        delay: 400 + (typeof slot === 'number' ? slot : 0) * 300,
        ease: 'Sine.inOut',
      });
    }
    this.setInteractive({ useHandCursor: true });
    this.setDepth(10);
    scene.add.existing(this);
    this.draw();
  }

  /** Обновляет плитку. dir — текущее направление дороги: иконка поворачивается по нему. */
  setTile(kind: TileKind | null, enabled: boolean, dir: Dir, animate = true) {
    const changed = kind !== this.kind || enabled !== this.enabled;
    this.kind = kind;
    this.enabled = enabled;
    if (changed) this.draw();
    const target = (dir * Math.PI) / 2;
    let delta = Phaser.Math.Angle.Wrap(target - this.iconWrap.rotation);
    if (Math.abs(delta) < 0.001) return;
    if (!animate) {
      this.iconWrap.rotation = target;
      return;
    }
    this.scene.tweens.killTweensOf(this.iconWrap);
    this.scene.tweens.add({
      targets: this.iconWrap,
      rotation: this.iconWrap.rotation + delta,
      duration: 260,
      ease: 'Back.out',
    });
  }

  private draw() {
    const g = this.bg;
    const s = CARD;
    const r = s * 0.2;
    g.clear();
    this.icon.clear();
    this.shine.setVisible(this.enabled && this.kind !== null);
    if (this.reserve) {
      this.drawReserve();
      return;
    }
    if (!this.kind) return;
    g.fillStyle(0x000000, 0.3);
    g.fillRoundedRect(-s / 2, -s / 2 + 10, s, s, r);
    g.fillStyle(this.enabled ? C.card : C.cardDisabled, 1);
    g.fillRoundedRect(-s / 2, -s / 2, s, s, r);
    g.lineStyle(5, this.enabled ? C.cardEdge : 0x2a3160, 1);
    g.strokeRoundedRect(-s / 2, -s / 2, s, s, r);
    if (this.enabled) {
      g.fillStyle(0xffffff, 0.07);
      g.fillRoundedRect(-s / 2 + 10, -s / 2 + 8, s - 20, s * 0.35, r * 0.7);
    }
    drawTileIcon(this.icon, this.kind, s * 0.8, this.enabled ? C.icon : C.iconDisabled);
  }

  /** Резерв: ниша (пустой) или плитка на лавандовой подложке; двойная рамка и закладка в углу. */
  private drawReserve() {
    const g = this.bg;
    const s = RESERVE;
    const half = s / 2;
    const r = s * 0.26;
    const full = this.kind !== null;
    // Утопленная ниша: темнее фона, сверху — внутренняя тень.
    g.fillStyle(C.reserveDeep, 0.92);
    g.fillRoundedRect(-half, -half, s, s, r);
    if (full) {
      g.fillStyle(this.enabled ? C.reserveTile : C.reserveTileOff, 1);
      g.fillRoundedRect(-half + 8, -half + 8, s - 16, s - 16, r * 0.8);
    } else {
      g.fillStyle(0x000000, 0.35);
      g.fillRoundedRect(-half + 4, -half + 4, s - 8, s * 0.22, { tl: r, tr: r, bl: 0, br: 0 });
    }
    // Двойная рамка: снаружи сплошная, внутри тонкая (у пустого — пунктиром).
    g.lineStyle(5, C.reserve, full && this.enabled ? 1 : 0.75);
    g.strokeRoundedRect(-half, -half, s, s, r);
    g.lineStyle(3, C.reserve, 0.5);
    const inset = 12;
    if (full) g.strokeRoundedRect(-half + inset, -half + inset, s - inset * 2, s - inset * 2, r * 0.7);
    else {
      const a = -half + inset + r * 0.6;
      const b = half - inset - r * 0.6;
      for (let t = a; t < b; t += 26) {
        const e = Math.min(t + 14, b);
        g.lineBetween(t, -half + inset, e, -half + inset);
        g.lineBetween(t, half - inset, e, half - inset);
        g.lineBetween(-half + inset, t, -half + inset, e);
        g.lineBetween(half - inset, t, half - inset, e);
      }
    }
    // Закладка в правом верхнем углу — значок резерва.
    const bx = half - 34;
    const by = -half - 4;
    g.fillStyle(C.reserve, 1);
    g.beginPath();
    g.moveTo(bx - 13, by);
    g.lineTo(bx + 13, by);
    g.lineTo(bx + 13, by + 42);
    g.lineTo(bx, by + 31);
    g.lineTo(bx - 13, by + 42);
    g.closePath();
    g.fillPath();
    if (full) {
      drawTileIcon(this.icon, this.kind!, s * 0.78, this.enabled ? C.icon : C.iconDisabled);
      return;
    }
    // Пустой: значок «положи сюда» — стрелка вниз в лоток.
    g.lineStyle(8, C.reserve, 0.6);
    g.lineBetween(0, -s * 0.22, 0, s * 0.02);
    g.fillStyle(C.reserve, 0.6);
    g.fillTriangle(-s * 0.12, -s * 0.02, s * 0.12, -s * 0.02, 0, s * 0.12);
    g.beginPath();
    g.moveTo(-s * 0.22, s * 0.06);
    g.lineTo(-s * 0.22, s * 0.22);
    g.lineTo(s * 0.22, s * 0.22);
    g.lineTo(s * 0.22, s * 0.06);
    g.strokePath();
  }

  isInside(x: number, y: number, slack = 0) {
    const half = ((this.reserve ? RESERVE : CARD) * this.baseScale) / 2;
    return Math.abs(x - this.homeX) <= half + slack && Math.abs(y - this.homeY) <= half + slack;
  }
}

/** Маленькая полупрозрачная карточка превью колоды: следующая плитка, взять её нельзя. */
export class MiniCard extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  private icon: Phaser.GameObjects.Graphics;
  private iconWrap: Phaser.GameObjects.Container;
  private kind: TileKind | null = null;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private size: number,
  ) {
    super(scene, x, y);
    this.bg = scene.add.graphics();
    this.icon = scene.add.graphics();
    this.iconWrap = scene.add.container(0, 0, [this.icon]);
    this.add([this.bg, this.iconWrap]);
    this.setAlpha(0.55).setDepth(8);
    scene.add.existing(this);
  }

  setTile(kind: TileKind | null, dir: Dir, animate = true) {
    if (kind !== this.kind) {
      this.kind = kind;
      const s = this.size;
      this.bg.clear();
      this.icon.clear();
      if (kind) {
        this.bg.fillStyle(C.cardDisabled, 1);
        this.bg.fillRoundedRect(-s / 2, -s / 2, s, s, s * 0.22);
        this.bg.lineStyle(3, C.cardEdge, 0.8);
        this.bg.strokeRoundedRect(-s / 2, -s / 2, s, s, s * 0.22);
        drawTileIcon(this.icon, kind, s * 0.78, C.icon);
      }
    }
    const target = (dir * Math.PI) / 2;
    const delta = Phaser.Math.Angle.Wrap(target - this.iconWrap.rotation);
    if (Math.abs(delta) < 0.001) return;
    this.scene.tweens.killTweensOf(this.iconWrap);
    if (!animate) this.iconWrap.rotation = target;
    else this.scene.tweens.add({ targets: this.iconWrap, rotation: this.iconWrap.rotation + delta, duration: 260, ease: 'Back.out' });
  }
}
