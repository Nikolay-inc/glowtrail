// Окно «Ежедневной тропы»: календарь месяца (пройденные дни — фонарик, замороженные — снежинка, сегодня —
// рамка), серия и лучшая серия, заморозка этой недели, прогресс до следующей вещи «Путника» с её картинкой,
// награда за сегодня и кнопка «Идти». Прошлые дни не проходятся (календарь — только для вида).

import Phaser from 'phaser';
import { addDays, dayNum, weekdayOf } from '../core/calendar';
import { STREAK_ITEM_EVERY } from '../core/trail';
import { getLocale, t, tk } from '../i18n';
import { avgLevelCoins, trailStatus } from '../modes';
import { remote } from '../analytics/remoteConfig';
import { Button } from './draw';
import { itemIcon } from './itemPreview';
import { Modal } from './Modal';
import { drawSnowflake, drawTrailLantern, timerText } from './modeCards';
import { C, FONT } from './theme';
import { uiText } from './UIText';

/** Название месяца и короткие дни недели (с понедельника) на языке игры. */
function monthNames(day: string): { month: string; weekdays: string[] } {
  const loc = getLocale() === 'qps' ? 'en' : getLocale();
  const d = new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, 15));
  const month = new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  const wd = new Intl.DateTimeFormat(loc, { weekday: 'short', timeZone: 'UTC' });
  // 2024-01-01 — понедельник.
  const weekdays = Array.from({ length: 7 }, (_, i) => wd.format(new Date(Date.UTC(2024, 0, 1 + i))));
  return { month: month.charAt(0).toUpperCase() + month.slice(1), weekdays };
}

/** Календарь месяца дня today: 7 колонок, строки недель. */
function calendar(scene: Phaser.Scene, w: number, today: string, done: Set<string>, frozen: Set<string>): { c: Phaser.GameObjects.Container; h: number } {
  const c = scene.add.container(0, 0);
  const { month, weekdays } = monthNames(today);
  const first = `${today.slice(0, 8)}01`;
  const days = dayNum(addDays(first, 32).slice(0, 8) + '01') - dayNum(first);
  const lead = (weekdayOf(first) + 6) % 7;
  const rows = Math.ceil((lead + days) / 7);
  const cell = Math.min(104, w / 7);
  const ch = 92;
  const top = 70;
  const h = top + 44 + rows * ch;
  c.add(uiText(scene, 0, -h / 2 + 24, month, { w, lines: 1, size: 36, color: C.text, bold: true }));
  weekdays.forEach((n, i) => c.add(uiText(scene, -cell * 3 + i * cell, -h / 2 + top, n, { w: cell - 6, lines: 1, size: 24, color: i >= 5 ? '#ffb3a0' : C.textDim, bold: false })));
  const g = scene.add.graphics();
  c.add(g);
  for (let k = 0; k < days; k++) {
    const day = addDays(first, k);
    const pos = lead + k;
    const x = -cell * 3 + (pos % 7) * cell;
    const y = -h / 2 + top + 44 + Math.floor(pos / 7) * ch + ch / 2;
    const isToday = day === today;
    const future = day > today;
    g.fillStyle(isToday ? 0x3a4690 : 0x1e2448, future ? 0.45 : 1);
    g.fillRoundedRect(x - cell / 2 + 4, y - ch / 2 + 4, cell - 8, ch - 8, 18);
    if (isToday) {
      g.lineStyle(4, 0xffb84d, 1);
      g.strokeRoundedRect(x - cell / 2 + 4, y - ch / 2 + 4, cell - 8, ch - 8, 18);
    }
    const num = scene.add.text(x - cell / 2 + 14, y - ch / 2 + 10, String(k + 1), { fontFamily: FONT, fontSize: '22px', color: future ? '#6a72a0' : C.textDim });
    c.add(num);
    if (done.has(day) && !future) drawTrailLantern(g, x + 6, y + 10, 20, true);
    else if (frozen.has(day) && !future) drawSnowflake(g, x + 4, y + 10, 20);
  }
  return { c, h };
}

export interface TrailPanelOpts {
  onGo: () => void;
  onClose?: () => void;
}

export function showTrailPanel(scene: Phaser.Scene, o: TrailPanelOpts): Modal {
  const s = trailStatus();
  const m = new Modal(scene, { w: 940, accent: 0xffb84d, onClose: o.onClose });
  m.title(t('trail_title'), 58, '#ffd36b');
  // Серия и заморозка — одной строкой со значками.
  const row = scene.add.container(0, 0);
  const g = scene.add.graphics();
  drawTrailLantern(g, -m.inner / 2 + 26, 0, 22, s.streak > 0);
  row.add(g);
  row.add(uiText(scene, -m.inner / 2 + 60, 0, t('trail_streak', { n: s.streak, best: Math.max(s.best, s.streak) }), { w: m.inner * 0.55, lines: 2, size: 32, color: C.text, bold: true, originX: 0, align: 'left' }));
  drawSnowflake(g, m.inner * 0.08 + 22, 0, 18, s.freezeReady ? 0xcfe6ff : 0x5a6290);
  row.add(uiText(scene, m.inner * 0.08 + 52, 0, t(s.freezeReady ? 'trail_freeze_ready' : 'trail_freeze_used'), { w: m.inner * 0.42 - 52, lines: 2, size: 26, color: s.freezeReady ? '#cfe6ff' : C.textDim, bold: false, originX: 0, align: 'left' }));
  m.add(row, 76, 18);
  const cal = calendar(scene, m.inner, s.day, new Set(s.state.done), new Set(s.state.frozen));
  m.add(cal.c, cal.h, 18);
  // Прогресс до следующей вещи «Путника».
  const prog = scene.add.container(0, 0);
  const pg = scene.add.graphics();
  prog.add(pg);
  pg.fillStyle(0x1e2448, 1);
  pg.fillRoundedRect(-m.inner / 2, -66, m.inner, 132, 28);
  if (s.nextItem) {
    prog.add(itemIcon(scene, s.nextItem, 104).setPosition(-m.inner / 2 + 76, 0));
    prog.add(uiText(scene, -m.inner / 2 + 146, -26, t('trail_next_item', { name: tk(`item.${s.nextItem}`), n: s.daysToItem }), { w: m.inner - 176, lines: 2, size: 28, color: C.text, bold: true, originX: 0, align: 'left' }));
    const done = s.streak % STREAK_ITEM_EVERY;
    const bw = m.inner - 176;
    const bx = -m.inner / 2 + 146;
    pg.fillStyle(0x0b0f27, 1);
    pg.fillRoundedRect(bx, 24, bw, 22, 11);
    if (done > 0) {
      pg.fillStyle(0xffb84d, 1);
      pg.fillRoundedRect(bx, 24, Math.max(22, (bw * done) / STREAK_ITEM_EVERY), 22, 11);
    }
    prog.add(uiText(scene, bx + bw - 4, 35, `${done}/${STREAK_ITEM_EVERY}`, { w: 90, lines: 1, size: 20, color: '#2a1a05', bold: true, originX: 1, align: 'right' }));
  } else {
    prog.add(uiText(scene, 0, 0, t('trail_collection_done', { n: 3 }), { w: m.inner - 40, lines: 2, size: 28, color: C.text, bold: true }));
  }
  m.add(prog, 132, 20);
  if (!s.done) {
    m.rich(t('trail_reward', { coins: Math.round(avgLevelCoins() * remote('daily_coin_mult')) }), 36, '#ffd36b');
    m.buttons([new Button(scene, 0, 0, { w: 420, h: 130, icon: 'play', label: t('trail_go'), primary: true, fontSize: 52, onClick: () => (m.close(true), o.onGo()) })]);
  } else {
    m.text(t('trail_done_today', { time: timerText(s.msToNext) }), 34, '#c8ff7a', 2, true);
    m.buttons([new Button(scene, 0, 0, { w: 320, h: 110, label: t('rule_ok'), onClick: () => m.close() })]);
  }
  return m.open();
}
