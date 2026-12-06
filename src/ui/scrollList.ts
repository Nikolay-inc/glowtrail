// Прокручиваемый список под шапкой (магазин, статистика): контейнер с маской по видимой области, прокрутка
// пальцем и колесом. Контейнер помечен data 'scroll' (нажатия внутри — только настоящий тап, без прокрутки между
// down и up — src/ui/tap.ts) и data 'clip' (видимый прямоугольник в мире: спрятанные маской элементы касаний
// не ловят). Элементы списка делать нажимаемыми через tapTarget или Button — правило работает само.

import Phaser from 'phaser';
import { W } from './theme';

export interface ScrollList {
  c: Phaser.GameObjects.Container;
  /** Прокрутить: 0 — верх, 1 — низ (для проверок). */
  scrollTo(k: number): void;
  /** Можно ли прокручивать (содержимое выше области). */
  scrolls: boolean;
}

export function scrollList(scene: Phaser.Scene, area: { top: number; bottom: number }, contentH: number, depth = 1): ScrollList {
  const h = area.bottom - area.top;
  const c = scene.add.container(0, area.top).setData('scroll', true).setData('clip', { x: 0, y: area.top, w: W, h }).setDepth(depth);
  const min = area.top - Math.max(0, contentH - h);
  const list: ScrollList = { c, scrolls: contentH > h, scrollTo: (k) => (c.y = area.top + (min - area.top) * Phaser.Math.Clamp(k, 0, 1)) };
  if (!list.scrolls) return list;
  const maskG = scene.make.graphics({}, false);
  maskG.fillRect(-W, area.top, W * 3, h);
  c.setMask(maskG.createGeometryMask());
  let drag: { y: number; c: number; id: number } | null = null;
  const onDown = (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
    if (p.worldY < area.top || p.worldY > area.bottom) return;
    // Касание пришло на окно или шапку поверх списка — не прокручиваем.
    if (over.some((o) => (o as unknown as { depth: number }).depth > depth && !isInside(o, c))) return;
    drag = { y: p.worldY, c: c.y, id: p.id };
  };
  const onMove = (p: Phaser.Input.Pointer) => {
    if (!drag || !p.isDown || p.id !== drag.id) return;
    c.y = Phaser.Math.Clamp(drag.c + p.worldY - drag.y, min, area.top);
  };
  const onUp = () => (drag = null);
  const onWheel = (_p: unknown, _o: unknown, _dx: number, dy: number) => (c.y = Phaser.Math.Clamp(c.y - dy, min, area.top));
  scene.input.on('pointerdown', onDown);
  scene.input.on('pointermove', onMove);
  scene.input.on('pointerup', onUp);
  scene.input.on('gameout', onUp);
  scene.input.on('wheel', onWheel);
  scene.events.once('shutdown', () => {
    scene.input.off('pointerdown', onDown);
    scene.input.off('pointermove', onMove);
    scene.input.off('pointerup', onUp);
    scene.input.off('gameout', onUp);
    scene.input.off('wheel', onWheel);
  });
  return list;
}

function isInside(o: Phaser.GameObjects.GameObject, c: Phaser.GameObjects.Container): boolean {
  let p = (o as unknown as { parentContainer?: Phaser.GameObjects.Container }).parentContainer;
  while (p) {
    if (p === c) return true;
    p = p.parentContainer;
  }
  return false;
}
