// Окно «Ежедневной тропы» — «Тропа из 14 фонарей»: крупная строка «Зажжено 5 из 14» с полосой из 14 делений,
// под ней — серия («Серия 3 дня» / «Начни серию сегодня») и снежинка заморозки с цифрой (пояснение — по тапу).
// 14 клеток-фонарей в 2 ряда по 7 (Пн … Вс): зажжён, сегодня (золотая рамка, «Сегодня»), погас (пропуск —
// без красного), со снежинкой (спасён заморозкой), будущие — тихие. На клетках 3, 6 и 14 заранее видны награды:
// свет, вещь «Путника», сундук. Кнопка — с наградой за сегодня («Идти · +38 монет +1 свет»); пройдено — «Пройдено ✓ ·
// следующая тропа через 7:12:30». Пропуск, который рвёт серию, можно закрыть снежинкой за ролик (раз за период).
// Всё — по общему стеку окна (Modal).

import Phaser from 'phaser';
import { tapTarget } from './tap';
import { ITEM_AT, MILESTONES } from '../core/trail';
import { getLocale, t } from '../i18n';
import { trailAdFreeze, trailCoins, trailStatus, type TrailStatus } from '../modes';
import { rewardedButton } from './adButton';
import { toast } from './meta';
import { Button, drawIcon } from './draw';
import { itemIcon } from './itemPreview';
import { buttonRichLabel, drawLight } from './meta';
import { Modal } from './Modal';
import { drawSnowflake, drawTrailLantern, timerText } from './modeCards';
import { C } from './theme';
import { PT, SPACE, TYPE } from './typo';
import { uiText } from './UIText';

/** Где короткие названия Intl длиннее клетки (pt-PT — полные слова, lv — «Ceturtd.»), — принятые сокращения. */
const SHORT_WEEKDAYS: Record<string, string[]> = {
  'pt-PT': ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
  lv: ['P', 'O', 'T', 'C', 'Pk', 'S', 'Sv'],
};

/** Короткие дни недели (с понедельника) на языке игры. */
function weekdayNames(): string[] {
  const loc = getLocale() === 'qps' ? 'en' : getLocale();
  if (SHORT_WEEKDAYS[loc]) return SHORT_WEEKDAYS[loc];
  const wd = new Intl.DateTimeFormat(loc, { weekday: 'short', timeZone: 'UTC' });
  // 2024-01-01 — понедельник.
  return Array.from({ length: 7 }, (_, i) => {
    const s = wd.format(new Date(Date.UTC(2024, 0, 1 + i))).replace(/\./g, '');
    // С заглавной по правилам языка (tr/az: i → İ).
    return s.charAt(0).toLocaleUpperCase(loc) + s.slice(1);
  });
}

/** Значок награды на клетке-пороге (3 — свет, 6 — вещь, 14 — сундук). */
function milestoneIcon(scene: Phaser.Scene, s: TrailStatus, m: number, size: number): Phaser.GameObjects.GameObject {
  if (m === 3) {
    const g = scene.add.graphics();
    drawLight(g, 0, 0, size * 0.36);
    return g;
  }
  const item = m === ITEM_AT ? s.nextItem : s.secondItem;
  if (m === ITEM_AT && item) return itemIcon(scene, item, size);
  const g = scene.add.graphics();
  if (m === 14) drawIcon(g, 'chest', size * 0.9, 0xffd36b);
  else drawLight(g, 0, 0, size * 0.36);
  return g;
}

/**
 * 14 клеток-фонарей: 2 ряда по 7; клетка не меньше 44×56 pt (на экране 390 pt). В клетке сверху вниз: день недели,
 * число, фонарь. Над сегодняшней клеткой — плашка «Сегодня» (место под неё — над каждым рядом), рамка пульсирует.
 * Пороги наград (3, 6, 14) — значок в правом нижнем углу клетки, фонарь тогда чуть левее.
 */
function lanternGrid(scene: Phaser.Scene, s: TrailStatus, width: number): { c: Phaser.GameObjects.Container; h: number } {
  const c = scene.add.container(0, 0);
  const gap = 8;
  const cw = (width - gap * 6) / 7;
  const ch = Math.max(cw * 1.4, 56 * PT);
  const tagH = TYPE.caption + 14;
  const rowH = tagH + ch;
  const h = rowH * 2 + gap;
  const names = weekdayNames();
  const g = scene.add.graphics();
  c.add(g);
  s.days.forEach((d, i) => {
    const col = i % 7;
    const row = Math.floor(i / 7);
    const x = -width / 2 + cw / 2 + col * (cw + gap);
    const y = -h / 2 + row * (rowH + gap) + tagH + ch / 2;
    const st = d.state;
    const quiet = st === 'future';
    g.fillStyle(st === 'lit' ? 0x3a2e1a : st === 'today' ? 0x2e2a50 : 0x1a2048, quiet ? 0.5 : 1);
    g.fillRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 22);
    if (st === 'lit') {
      g.lineStyle(3, 0xffb84d, 0.7);
      g.strokeRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 22);
    }
    if (st === 'today') {
      // Пульсирующая золотая рамка и плашка «Сегодня» над клеткой (шире клетки — по центру).
      const fr = scene.add.graphics();
      fr.lineStyle(7, 0xffc65c, 1);
      fr.strokeRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 22);
      c.add(fr);
      scene.tweens.add({ targets: fr, alpha: 0.35, duration: 750, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      const label = uiText(scene, 0, 0, t('trail_today'), { w: Math.min(width, cw * 2.4) - 24, size: TYPE.caption, color: '#2a1a05', bold: true, lines: 1 });
      const tw = label.width * label.scaleX + 28;
      const tx = Math.max(-width / 2 + tw / 2, Math.min(width / 2 - tw / 2, x));
      const tag = scene.add.graphics();
      tag.fillStyle(0xffc65c, 1);
      tag.fillRoundedRect(tx - tw / 2, y - ch / 2 - tagH + 2, tw, tagH - 6, (tagH - 6) / 2);
      label.setPosition(tx, y - ch / 2 - tagH / 2 - 1);
      c.add([tag, label]);
    }
    const top = y - ch / 2 + 10;
    const wdH = TYPE.caption * 1.2;
    c.add(uiText(scene, x, top + wdH / 2, names[col], { w: cw - 10, size: TYPE.caption, color: quiet ? '#6a72a0' : C.textDim, bold: false, lines: 1 }));
    c.add(uiText(scene, x, top + wdH + TYPE.body * 0.6, String(+d.day.slice(8, 10)), { w: cw - 10, size: TYPE.body, color: quiet ? '#6a72a0' : C.text, bold: true, lines: 1 }));
    const m = MILESTONES.find((k) => k === i + 1);
    const ly = y + ch / 2 - 34;
    const lx = m ? x - cw * 0.18 : x;
    if (st === 'lit') drawTrailLantern(g, lx, ly, 22, true);
    else if (st === 'frozen') {
      drawTrailLantern(g, lx, ly, 22, false);
      drawSnowflake(g, lx + 16, ly - 12, 13);
    } else if (st !== 'future') drawTrailLantern(g, lx, ly, 22, false);
    if (m) {
      const got = s.claimed.includes(m);
      const bx = x + cw / 2 - 26;
      const by = y + ch / 2 - 30;
      const bg = scene.add.graphics();
      bg.fillStyle(got ? 0x2a3418 : 0x0b0f27, 1);
      bg.fillCircle(bx, by, 22);
      bg.lineStyle(3, got ? 0x9dff5c : 0xffd36b, 0.9);
      bg.strokeCircle(bx, by, 22);
      c.add(bg);
      const ic = milestoneIcon(scene, s, m, 32);
      (ic as unknown as Phaser.GameObjects.Components.Transform).setPosition?.(bx, by);
      ic.setData('icon', true);
      c.add(ic);
    }
  });
  return { c, h };
}

/** Полоса из 14 делений: зажжённые — тёплые. */
function progressBar(scene: Phaser.Scene, lit: number, width: number) {
  const g = scene.add.graphics();
  const gap = 6;
  const seg = (width - gap * 13) / 14;
  for (let i = 0; i < 14; i++) {
    const x = -width / 2 + i * (seg + gap);
    g.fillStyle(i < lit ? 0xffb84d : 0x0b0f27, 1);
    g.fillRoundedRect(x, -12, seg, 24, 8);
  }
  return g;
}

export interface TrailPanelOpts {
  onGo: () => void;
  onClose?: () => void;
}

export function showTrailPanel(scene: Phaser.Scene, o: TrailPanelOpts): Modal {
  const s = trailStatus();
  const m = new Modal(scene, { w: 950, accent: 0xffb84d, onClose: o.onClose, id: 'trail' });
  m.title(t('trail_title'), TYPE.title, '#ffd36b');
  // Крупно: «Зажжено 5 из 14» и полоса из 14 делений.
  m.text(t('trail_lit', { n: s.lit, total: s.days.length }), TYPE.number, C.text, 1, true);
  m.add(progressBar(scene, s.lit, m.inner), 24);
  // Серия — маленькой строкой; рядом снежинка заморозки с цифрой, пояснение — по тапу.
  const streak = uiText(scene, 0, 0, s.streak > 0 ? t('trail_streak_short', { n: s.streak }) : t('trail_streak_start'), { w: m.inner - 160, size: TYPE.body, color: '#ffd36b', bold: true, lines: 1 });
  const fz = scene.add.container(0, 0);
  const fg = scene.add.graphics();
  fg.fillStyle(0x1a2a48, 1);
  fg.fillRoundedRect(-58, -32, 116, 64, 32);
  drawSnowflake(fg, -22, 0, 20, s.freezeReady ? 0xcfe6ff : 0x5a6290);
  fz.add([fg, uiText(scene, 22, 0, s.freezeReady ? '1' : '0', { w: 40, size: TYPE.body, color: s.freezeReady ? '#cfe6ff' : C.textDim, bold: true, lines: 1 })]);
  fz.setSize(116, 64);
  tapTarget(fz, () => freezeTip(scene, m, fz, s.freezeReady));
  m.row([{ obj: streak, w: streak.width * streak.scaleX }, { obj: fz, w: 116 }], 64, SPACE.gap + 8);
  // Сетка шире полей окна (клетки ≥ 44 pt): по 14 pt от края окна.
  const grid = lanternGrid(scene, s, m.w - 2 * 14 * PT * (360 / 390));
  m.add(grid.c, grid.h);
  // Пропуск, который рвёт серию, — снежинкой за ролик (раз за период; «Без рекламы+» — без ролика).
  if (s.adFreezeDay) {
    const label = t('trail_freeze_ad');
    const day = s.adFreezeDay;
    const btn = rewardedButton(scene, 0, 0, {
      place: 'trail_freeze',
      label,
      freeLabel: label,
      w: 560,
      h: 110,
      fontSize: TYPE.body,
      keepAfterReward: true,
      onReward: () => {
        const n = trailAdFreeze(day);
        m.close(true);
        const again = showTrailPanel(scene, o);
        toast(again.scene, t('trail_freeze_ad_done', { n }));
      },
    });
    if (btn) {
      const date = new Intl.DateTimeFormat(getLocale() === 'qps' ? 'en' : getLocale(), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
      m.text(t('trail_freeze_ad_hint', { day: date }), TYPE.caption, '#cfe6ff', 3);
      m.buttons([btn]);
    }
  }
  if (!s.done) {
    const btn = buttonRichLabel(new Button(scene, 0, 0, { w: 560, h: 130, primary: true, onClick: () => (m.close(true), o.onGo()) }), t('trail_go_reward', { coins: trailCoins() }), TYPE.number);
    m.buttons([btn]);
  } else {
    // Высота — на две строки полным шрифтом: с таймером подпись в одну строку не влезает (uk, 360 pt) и ужималась бы ниже 13 pt.
    const done = new Button(scene, 0, 0, { w: 560, h: 156, label: t('trail_done_button', { time: timerText(s.msToNext) }), fontSize: TYPE.body, onClick: () => m.close() });
    m.buttons([done]);
  }
  return m.open();
}

/** Всплывающее пояснение заморозки над значком (само исчезает через 3 с или по тапу). */
function freezeTip(scene: Phaser.Scene, m: Modal, anchor: Phaser.GameObjects.Container, ready: boolean) {
  const old = m.body.getByName('freezeTip');
  if (old) return old.destroy();
  const w = Math.min(m.inner, 700);
  const label = uiText(scene, 0, 0, t(ready ? 'trail_freeze_ready' : 'trail_freeze_used'), { w: w - 2 * SPACE.card, size: TYPE.body, color: C.text, lines: 3 });
  const h = label.height + 2 * SPACE.card;
  const tip = scene.add.container(0, 0).setName('freezeTip');
  const g = scene.add.graphics();
  g.fillStyle(0x0b0f27, 0.97);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, 26);
  g.lineStyle(3, 0xcfe6ff, 0.8);
  g.strokeRoundedRect(-w / 2, -h / 2, w, h, 26);
  tip.add([g, label]);
  const p = anchor.getWorldTransformMatrix();
  const local = m.body.getWorldTransformMatrix().applyInverse(p.tx, p.ty);
  tip.setPosition(Math.max(-m.inner / 2 + w / 2, Math.min(m.inner / 2 - w / 2, local.x)), local.y + 32 + h / 2 + 12);
  m.body.add(tip);
  tip.setSize(w, h).setInteractive().on('pointerup', () => tip.destroy());
  scene.time.delayedCall(3000, () => tip.active && tip.destroy());
}

