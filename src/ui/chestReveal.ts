// Сундук с вещью (Р3б): сундук «Ночного похода» за 5-й этап и вещь коллекции «Путник» за 7 дней серии тропы.
// Анимация: сундук подпрыгивает, крышка открывается со вспышкой и искрами, вещь вылетает и растёт; под ней —
// название и кнопки «Надеть» / «Позже». Коллекция собрана — вместо вещи свет.

import Phaser from 'phaser';
import { sfx } from '../audio';
import { haptics } from '../haptics';
import { t, tk } from '../i18n';
import { equipItem } from '../meta';
import { Button } from './draw';
import { itemIcon } from './itemPreview';
import { drawLight } from './meta';
import { Modal } from './Modal';
import { C } from './theme';

export interface ChestOpts {
  /** Вещь (null — коллекция собрана, выдан свет). */
  item: string | null;
  light?: number;
  title: string;
  /** Подпись под заголовком (коллекция, этап). */
  note?: string;
  accent?: number;
  onClose?: () => void;
}

function drawChest(g: Phaser.GameObjects.Graphics, w: number, h: number, lid: boolean, accent: number) {
  g.clear();
  if (lid) {
    g.fillStyle(0x6a3f22, 1);
    g.fillRoundedRect(-w / 2, -h * 0.42, w, h * 0.42, { tl: w * 0.18, tr: w * 0.18, bl: 4, br: 4 });
    g.fillStyle(0x8a5a33, 1);
    g.fillRoundedRect(-w / 2 + 8, -h * 0.42 + 8, w - 16, h * 0.3, { tl: w * 0.16, tr: w * 0.16, bl: 4, br: 4 });
    g.fillStyle(accent, 1);
    g.fillRect(-w * 0.07, -h * 0.42, w * 0.14, h * 0.42);
  } else {
    g.fillStyle(0x4a2a16, 1);
    g.fillRoundedRect(-w / 2, 0, w, h * 0.58, 10);
    g.fillStyle(0x8a5a33, 1);
    g.fillRoundedRect(-w / 2 + 8, 8, w - 16, h * 0.58 - 16, 8);
    g.fillStyle(accent, 1);
    g.fillRect(-w / 2, h * 0.08, w, h * 0.07);
    g.fillRect(-w * 0.07, 0, w * 0.14, h * 0.58);
    g.fillStyle(0xffd36b, 1);
    g.fillRoundedRect(-w * 0.06, h * 0.12, w * 0.12, h * 0.14, 6);
  }
}

/** Окно сундука: анимация открытия и «Надеть». */
export function showChestReveal(scene: Phaser.Scene, o: ChestOpts): Modal {
  const accent = o.accent ?? 0x9cc8ff;
  const m = new Modal(scene, { w: 860, accent, closable: false, onClose: o.onClose });
  m.title(o.title, 54, '#ffe08a');
  if (o.note) m.text(o.note, 32, C.textDim, 2);
  const stage = scene.add.container(0, 0);
  m.add(stage, 320, 20);
  const cw = 220;
  const chH = 200;
  const glow = scene.add.graphics();
  glow.fillStyle(accent, 0.25);
  glow.fillCircle(0, 30, 150);
  glow.setAlpha(0);
  const base = scene.add.graphics().setPosition(0, 40);
  drawChest(base, cw, chH, false, accent);
  const lid = scene.add.graphics().setPosition(0, 40);
  drawChest(lid, cw, chH, true, accent);
  const prize = scene.add.container(0, 30).setScale(0);
  if (o.item) prize.add(itemIcon(scene, o.item, 200));
  else {
    const lg = scene.add.graphics();
    drawLight(lg, 0, 0, 60);
    prize.add(lg);
  }
  stage.add([glow, base, lid, prize]);
  const name = m.text(o.item ? tk(`item.${o.item}`) : t('plus_n', { n: o.light ?? 0 }), 44, C.text, 2, true);
  name.setAlpha(0);
  const wear = o.item
    ? new Button(scene, 0, 0, {
        w: 340,
        h: 120,
        label: t('shop_wear'),
        primary: true,
        onClick: () => {
          equipItem(o.item!);
          sfx.star(2);
          m.close();
        },
      })
    : null;
  const later = new Button(scene, 0, 0, { w: 300, h: 110, label: o.item ? t('later') : t('rule_ok'), primary: !o.item, onClick: () => m.close() });
  const row = m.buttons(wear ? [wear, later] : [later]);
  row.setAlpha(0);
  m.open();
  const audit = !!(globalThis as { __glowAudit?: boolean }).__glowAudit;
  const reveal = () => {
    glow.setAlpha(1);
    lid.setY(-60).setAngle(-18).setAlpha(0.9);
    prize.setScale(1).setY(-20);
    name.setAlpha(1);
    row.setAlpha(1);
  };
  if (audit) {
    reveal();
    return m;
  }
  // Сундук подпрыгивает, крышка отлетает, вещь вылетает вверх и растёт.
  scene.tweens.chain({
    targets: [base, lid],
    tweens: [
      { y: 28, duration: 120, yoyo: true, repeat: 2, delay: 300 },
      { angle: { from: -3, to: 3 }, duration: 60, yoyo: true, repeat: 3 },
    ],
    onComplete: () => {
      sfx.win();
      haptics.win();
      scene.tweens.add({ targets: lid, y: -60, angle: -18, duration: 260, ease: 'Back.out' });
      scene.tweens.add({ targets: glow, alpha: 1, duration: 300 });
      scene.tweens.add({ targets: glow, scale: 1.12, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      scene.tweens.add({ targets: prize, scale: 1, y: -20, duration: 520, ease: 'Back.out' });
      for (let i = 0; i < 14; i++) {
        const sp = scene.add.circle(0, 30, 6 + (i % 3) * 3, i % 2 ? 0xffe08a : accent);
        stage.addAt(sp, 1);
        const a = (i / 14) * Math.PI * 2;
        scene.tweens.add({ targets: sp, x: Math.cos(a) * 190, y: 30 + Math.sin(a) * 140, alpha: 0, duration: 700, ease: 'Quad.out', onComplete: () => sp.destroy() });
      }
      scene.tweens.add({ targets: [name, row], alpha: 1, duration: 300, delay: 400 });
    },
  });
  return m;
}
