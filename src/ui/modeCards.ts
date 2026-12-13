// Карточки режимов Р3б на карте мира: «Тропа дня» и «Ночной поход» — компактно в ряд под шапкой, с таймерами
// и бейджем «!», когда режим можно пройти прямо сейчас. Режим, который ещё не открыт, не показывается.
// Значки (фонарик, снежинка, огонёк, луна) — общие с окнами тропы и похода.

import Phaser from 'phaser';
import { tapTarget } from './tap';
import { t } from '../i18n';
import { hikeAvailable, hikeStatus, hikeUnlocked, trailAvailable, trailStatus, trailUnlocked } from '../modes';
import { C, FONT } from './theme';
import { setFitted, uiText, type UITextOpts } from './UIText';

type G = Phaser.GameObjects.Graphics;

/** Фонарик тропы (пройденный день). */
export function drawTrailLantern(g: G, x: number, y: number, r: number, lit = true) {
  if (lit) {
    g.fillStyle(C.lanternOn, 0.25);
    g.fillCircle(x, y + r * 0.1, r * 1.1);
  }
  g.fillStyle(0x3a3350, 1);
  g.fillRect(x - r * 0.5, y - r * 0.85, r, r * 0.2);
  g.fillStyle(lit ? 0xff8a2a : 0x6d6150, 1);
  g.fillRoundedRect(x - r * 0.48, y - r * 0.68, r * 0.96, r * 1.25, r * 0.22);
  g.fillStyle(lit ? 0xfff6e0 : 0x3a3a48, 1);
  g.fillRoundedRect(x - r * 0.3, y - r * 0.5, r * 0.6, r * 0.9, r * 0.15);
  g.fillStyle(0x3a3350, 1);
  g.fillRect(x - r * 0.42, y + r * 0.56, r * 0.84, r * 0.18);
  g.lineStyle(Math.max(1, r * 0.12), 0x3a3350, 1);
  g.strokeCircle(x, y - r * 1.05, r * 0.22);
}

/** Снежинка («заморозка» серии). */
export function drawSnowflake(g: G, x: number, y: number, r: number, color = 0xcfe6ff, alpha = 1) {
  g.lineStyle(Math.max(1.5, r * 0.18), color, alpha);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 2;
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r;
    g.lineBetween(x - dx, y - dy, x + dx, y + dy);
    for (const s of [-1, 1]) {
      const bx = x + s * dx * 0.55;
      const by = y + s * dy * 0.55;
      const a1 = a + (s > 0 ? 0 : Math.PI);
      g.lineBetween(bx, by, bx + Math.cos(a1 + 0.7) * r * 0.35, by + Math.sin(a1 + 0.7) * r * 0.35);
      g.lineBetween(bx, by, bx + Math.cos(a1 - 0.7) * r * 0.35, by + Math.sin(a1 - 0.7) * r * 0.35);
    }
  }
}

/** «Огонёк» похода: горит — тёплое пламя, погас — серый дымок. */
export function drawFlame(g: G, x: number, y: number, r: number, lit = true) {
  if (lit) {
    g.fillStyle(0xff8a2a, 0.22);
    g.fillCircle(x, y, r * 1.25);
  }
  const pts = (k: number, dy = 0) => {
    const out: Phaser.Math.Vector2[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const sy = Math.sin(a);
      const sx = Math.cos(a);
      const tip = sy < 0 ? 1 + -sy * 0.9 : 1;
      out.push(new Phaser.Math.Vector2(x + sx * r * 0.62 * k * (sy < 0 ? 1 + sy * 0.55 : 1), y + dy + sy * r * 0.7 * k * tip));
    }
    return out;
  };
  g.fillStyle(lit ? 0xff8a2a : 0x4a4a5a, 1);
  g.fillPoints(pts(1, -r * 0.05), true);
  g.fillStyle(lit ? 0xffd36b : 0x6a6a7a, 1);
  g.fillPoints(pts(0.6, r * 0.15), true);
  if (lit) {
    g.fillStyle(0xfff6e0, 1);
    g.fillCircle(x, y + r * 0.35, r * 0.18);
  }
}

/** Месяц и палатка — значок похода. */
export function drawHikeIcon(g: G, x: number, y: number, r: number) {
  g.fillStyle(0xc8ff7a, 0.18);
  g.fillCircle(x + r * 0.35, y - r * 0.45, r * 0.6);
  g.fillStyle(0xe8f0ff, 1);
  g.fillCircle(x + r * 0.35, y - r * 0.45, r * 0.36);
  g.fillStyle(0x161c46, 1);
  g.fillCircle(x + r * 0.5, y - r * 0.55, r * 0.3);
  g.fillStyle(0x3e6e4a, 1);
  g.fillTriangle(x - r * 0.9, y + r * 0.75, x + r * 0.5, y + r * 0.75, x - r * 0.2, y - r * 0.25);
  g.fillStyle(0xffd36b, 1);
  g.fillTriangle(x - r * 0.38, y + r * 0.75, x - r * 0.02, y + r * 0.75, x - r * 0.2, y + r * 0.2);
}

/** «2 д 05:12» или «05:12:40». */
export function timerText(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return d > 0 ? t('timer_days', { d, hm: `${pad(h)}:${pad(m)}` }) : `${pad(h)}:${pad(m)}:${pad(s % 60)}`;
}

export interface ModeCardsHandle {
  /** Высота ряда (0 — ни один режим не открыт). */
  height: number;
  container: Phaser.GameObjects.Container;
}

/** Ряд карточек режимов с центром по y; onTrail / onHike — открыть окно режима. */
export function addModeCards(scene: Phaser.Scene, cx: number, y: number, depth: number, onTrail: () => void, onHike: () => void): ModeCardsHandle {
  const c = scene.add.container(0, 0).setDepth(depth);
  const show = [trailUnlocked() ? 'trail' : null, hikeUnlocked() ? 'hike' : null].filter((x): x is 'trail' | 'hike' => !!x);
  if (!show.length) return { height: 0, container: c };
  const cw = 470;
  const ch = 118;
  const gap = 24;
  const total = show.length * cw + (show.length - 1) * gap;
  const updaters: (() => void)[] = [];
  show.forEach((kind, i) => {
    const x = cx - total / 2 + cw / 2 + i * (cw + gap);
    const card = scene.add.container(x, y);
    card.setData('modeCard', kind);
    const bg = scene.add.graphics();
    const accent = kind === 'trail' ? 0xffb84d : 0x9cc8ff;
    bg.fillStyle(0x000000, 0.35);
    bg.fillRoundedRect(-cw / 2, -ch / 2 + 8, cw, ch, 32);
    bg.fillStyle(kind === 'trail' ? 0x2b3470 : 0x1c2250, 1);
    bg.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 32);
    bg.lineStyle(4, accent, 0.85);
    bg.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 32);
    const icon = scene.add.graphics();
    if (kind === 'trail') drawTrailLantern(icon, -cw / 2 + 62, 6, 30, true);
    else drawHikeIcon(icon, -cw / 2 + 60, 4, 38);
    const title = uiText(scene, -cw / 2 + 116, -22, t(kind === 'trail' ? 'trail_title' : 'hike_title'), { w: cw - 170, lines: 1, size: 34, color: C.text, bold: true, originX: 0, align: 'left' });
    // Подпись с таймером меняется каждую секунду — всегда через подгонку под контейнер (иначе длинный перевод вылезает).
    const subOpts: UITextOpts = { w: cw - 140, lines: 1, size: 26, color: C.textDim, bold: false, originX: 0, align: 'left' };
    const sub = uiText(scene, -cw / 2 + 116, 24, '', subOpts);
    const badge = scene.add.container(cw / 2 - 18, -ch / 2 + 14);
    const bb = scene.add.graphics();
    bb.fillStyle(0xff6b4a, 1);
    bb.fillCircle(0, 0, 24);
    bb.lineStyle(4, 0x0b0f27, 1);
    bb.strokeCircle(0, 0, 24);
    badge.add([bb, scene.add.text(0, 1, '!', { fontFamily: FONT, fontSize: '32px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5)]);
    // Карта прокручивается свайпом — открываем окно только на тап (src/ui/tap.ts).
    const zone = tapTarget(scene.add.zone(0, 0, cw, ch), () => {
      scene.tweens.add({ targets: card, scale: 0.96, duration: 70, yoyo: true });
      if (kind === 'trail') onTrail();
      else onHike();
    });
    card.add([bg, icon, title, sub, badge, zone]);
    // Аудит (hudClashes): карточка шапки вместе с бейджем «!» (радиус с обводкой) — зазор до кнопок не меньше 12 pt.
    card.setSize(cw, ch).setData('hud', kind);
    badge.setData('hudBadge', 26);
    c.add(card);
    const update = () => {
      if (kind === 'trail') {
        const s = trailStatus();
        setFitted(sub, s.done ? t('trail_card_done', { time: timerText(s.msToNext) }) : s.lit > 0 ? t('trail_card_lit', { n: s.lit }) : t('trail_card_go'), subOpts);
        badge.setVisible(trailAvailable());
      } else {
        const h = hikeStatus();
        let line: string;
        if (!h.window.open) line = t('hike_card_soon', { time: timerText(h.msLeft) });
        else if (h.complete) line = t('hike_card_done');
        else if (h.over && !h.canContinue) line = t('hike_card_over');
        else line = t('hike_card_stage', { n: h.state.stage + 1, time: timerText(h.msLeft) });
        setFitted(sub, line, subOpts);
        badge.setVisible(hikeAvailable());
      }
    };
    update();
    updaters.push(update);
    if (badge.visible) scene.tweens.add({ targets: badge, scale: 1.15, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  });
  const timer = scene.time.addEvent({ delay: 1000, loop: true, callback: () => updaters.forEach((u) => u()) });
  c.once(Phaser.GameObjects.Events.DESTROY, () => timer.remove());
  return { height: ch, container: c };
}
