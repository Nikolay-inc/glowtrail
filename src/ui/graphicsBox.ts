// Границы нарисованного в Graphics — по буферу команд Phaser (у Graphics нет своих размеров).
// Нужны, чтобы ставить значок точно по центру подложки и проверять пересечения (src/debug/audit.ts).

import Phaser from 'phaser';

/**
 * Границы нарисованного в Graphics по буферу команд (локальные координаты объекта, без толщины обводки):
 * у Graphics нет своих размеров, а значки рисуются командами — так их можно сравнить с текстом и подложкой.
 */
export function graphicsBox(g: Phaser.GameObjects.Graphics): { x: number; y: number; w: number; h: number } | null {
  const buf = g.commandBuffer as number[];
  let m = new Phaser.GameObjects.Components.TransformMatrix();
  const stack: Phaser.GameObjects.Components.TransformMatrix[] = [];
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const pt = (x: number, y: number) => {
    const p = m.transformPoint(x, y);
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  };
  const ARGS: Record<number, number> = { 1: 0, 2: 0, 6: 3, 7: 2, 8: 0, 9: 0, 14: 0, 15: 0, 21: 8, 22: 6 };
  for (let i = 0; i < buf.length; ) {
    const cmd = buf[i++];
    if (cmd === 0) {
      const [x, y, r] = [buf[i], buf[i + 1], buf[i + 2]];
      pt(x - r, y - r);
      pt(x + r, y + r);
      i += 7;
    } else if (cmd === 3) {
      const [x, y, w, h] = [buf[i], buf[i + 1], buf[i + 2], buf[i + 3]];
      pt(x, y);
      pt(x + w, y + h);
      i += 4;
    } else if (cmd === 4 || cmd === 5) {
      pt(buf[i], buf[i + 1]);
      i += 2;
    } else if (cmd === 10 || cmd === 11) {
      for (let k = 0; k < 3; k++) pt(buf[i + k * 2], buf[i + k * 2 + 1]);
      i += 6;
    } else if (cmd === 14) {
      stack.push(m);
      const c = new Phaser.GameObjects.Components.TransformMatrix();
      c.copyFrom(m);
      m = c;
    } else if (cmd === 15) {
      m = stack.pop() ?? m;
    } else if (cmd === 16) {
      m.translate(buf[i], buf[i + 1]);
      i += 2;
    } else if (cmd === 17) {
      m.scale(buf[i], buf[i + 1]);
      i += 2;
    } else if (cmd === 18) {
      m.rotate(buf[i]);
      i += 1;
    } else i += ARGS[cmd] ?? 0;
  }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

