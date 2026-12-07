// Экран «Статистика»: сводка, таблица по уровням и кнопка «Скопировать» для плейтеста.
// Таблица — настоящими столбцами (STATS_COLS: у каждого свой x и выравнивание; числа — по правому краю, звёзды —
// по центру), строки от длины текста не зависят (пропуск — значок, а не слово). Шапка — значки, подпись — по тапу.
// Все начатые уровни, список прокручивается (src/ui/scrollList.ts), при открытии — внизу, у последних.

import { fmtDuration, t } from '../i18n';
import { setFitted, uiText } from '../ui/UIText';
import Phaser from 'phaser';
import { LEVELS } from '../levels/index';
import { sfx } from '../audio';
import { fmtTime, loadLog, resetAll, statsText, summarize, type LevelSummary } from '../storage';
import { addBackground, Button, drawIcon, drawStar, text } from '../ui/draw';
import { isolateFromGame } from '../ui/domIsolation';
import { toast } from '../ui/meta';
import { scrollList } from '../ui/scrollList';
import { tapTarget } from '../ui/tap';
import { C, FONT, W } from '../ui/theme';

type ColKey = 'level' | 'attempts' | 'wins' | 'stars' | 'time' | 'help';
/** Столбцы: x — правый край (align 'right') или центр (align 'center'), w — ширина столбца. Сумма — W − 60. */
export const STATS_COLS: { key: ColKey; x: number; w: number; align: 'right' | 'center' }[] = [
  { key: 'level', x: 160, w: 140, align: 'right' },
  { key: 'attempts', x: 340, w: 180, align: 'right' },
  { key: 'wins', x: 510, w: 170, align: 'right' },
  { key: 'stars', x: 640, w: 200, align: 'center' },
  { key: 'time', x: 900, w: 160, align: 'right' },
  { key: 'help', x: 1030, w: 130, align: 'right' },
];
const ROW_H = 76;
const FONT_SIZE = 40; // 13 pt на экране 360 pt
const TABLE_TOP = 420;
const TABLE_BOTTOM = 1320;

export class StatsScene extends Phaser.Scene {
  private confirmReset = false;
  /** Для проверок: прокрутка таблицы (0 — верх, 1 — низ). */
  scrollTo: (k: number) => void = () => undefined;

  constructor() {
    super('Stats');
  }

  create() {
    this.confirmReset = false;
    addBackground(this);
    this.cameras.main.fadeIn(200, 11, 15, 39);

    new Button(this, 90, 105, { w: 130, h: 130, icon: 'back', onClick: () => this.back() }).setDepth(5);
    text(this, W / 2, 105, t('set_stats'), 70, C.text, true, { w: W - 340 });

    const log = loadLog();
    const all = summarize(log, LEVELS);
    // В таблице — все уровни, которые уже начинали или пропустили; полный отчёт — в «Скопировать».
    const played = all.filter((r) => r.attempts > 0 || r.skipped);
    const passedAll = all.filter((r) => r.wins > 0).length;
    const totalMs = all.reduce((s, r) => s + r.timeMs, 0);
    const attempts = all.reduce((s, r) => s + r.attempts, 0);

    text(this, W / 2, 260, t('stats_passed', { n: passedAll, total: LEVELS.length }), 56, C.text, true, { w: W - 80 });
    // Общее время — часами и минутами («10 ч 3 мин»), время уровня в таблице — м:сс.
    text(this, W / 2, 335, t('stats_attempts_time', { n: attempts, time: fmtDuration(totalMs) }), 40, C.textDim, false, { w: W - 80 });

    this.drawTable(played);

    const status = text(this, W / 2, 1560, '', 40, C.textDim, false);
    const setStatus = (str: string) => setFitted(status, str, { w: W - 80, lines: 2, size: 40, bold: false });
    new Button(this, W / 2, 1420, {
      w: 640,
      h: 150,
      icon: 'copy',
      label: t('copy'),
      primary: true,
      onClick: async () => {
        const ok = await copyText(statsText(LEVELS));
        setStatus(ok ? t('copied') : t('copy_failed'));
        if (!ok) showTextFallback(statsText(LEVELS));
        sfx.tap();
      },
    }).setDepth(5);

    const reset = new Button(this, W / 2, 1720, {
      w: 520,
      h: 110,
      icon: 'trash',
      label: t('reset_all'),
      fontSize: 38,
      onClick: () => {
        if (!this.confirmReset) {
          this.confirmReset = true;
          setStatus(t('reset_confirm'));
          return;
        }
        resetAll();
        this.scene.restart();
      },
    }).setDepth(5);
    reset.setAlpha(0.8);
  }

  /** Шапка значками (тап — подпись столбца) и прокручиваемые строки. */
  private drawTable(rows: LevelSummary[]) {
    const head = this.add.container(0, TABLE_TOP).setDepth(5);
    const hg = this.add.graphics();
    hg.fillStyle(0x000000, 0.3);
    hg.fillRoundedRect(30, -44, W - 60, 88, 24);
    head.add(hg);
    for (const col of STATS_COLS) {
      const cx = col.align === 'right' ? col.x - 34 : col.x;
      head.add(colIcon(this, col.key, cx, 0));
      const z = this.add.zone(col.x - (col.align === 'right' ? col.w / 2 : 0), 0, col.w, 88);
      tapTarget(z, () => {
        sfx.tap();
        toast(this, t(`stats_col_${col.key}` as 'stats_col_level'), TABLE_BOTTOM + 40);
      });
      head.add(z);
    }
    const area = { top: TABLE_TOP + 56, bottom: TABLE_BOTTOM };
    if (!rows.length) {
      uiText(this, W / 2, area.top + 80, t('stats_empty'), { w: W - 120, lines: 2, size: FONT_SIZE, color: C.textDim, bold: false });
      return;
    }
    const list = scrollList(this, area, rows.length * ROW_H + 12);
    this.scrollTo = list.scrollTo;
    rows.forEach((r, i) => list.c.add(this.row(r, 6 + i * ROW_H + ROW_H / 2, i % 2 === 1)));
    // Открываем у последних сыгранных.
    list.scrollTo(1);
  }

  private row(r: LevelSummary, y: number, odd: boolean): Phaser.GameObjects.Container {
    const c = this.add.container(0, y);
    if (odd) {
      const bg = this.add.graphics();
      bg.fillStyle(0xffffff, 0.05);
      bg.fillRoundedRect(30, -ROW_H / 2 + 4, W - 60, ROW_H - 8, 16);
      c.add(bg);
    }
    const help = r.hints + r.extras + r.eased;
    const cell = (key: ColKey, str: string, color: string = C.text) => {
      const col = STATS_COLS.find((x) => x.key === key)!;
      c.add(uiText(this, col.x - 8, 0, str, { w: col.w - 16, lines: 1, size: FONT_SIZE, color, bold: key === 'level', originX: 1, align: 'right' }));
    };
    cell('level', String(r.num));
    cell('attempts', String(r.attempts), r.attempts ? C.text : C.textDim);
    cell('wins', String(r.wins), r.wins ? C.text : C.textDim);
    cell('time', r.timeMs ? fmtTime(r.timeMs) : '·', r.timeMs ? C.text : C.textDim);
    cell('help', help ? String(help) : '·', help ? C.text : C.textDim);
    const sx = STATS_COLS.find((x) => x.key === 'stars')!.x;
    const g = this.add.graphics();
    if (r.skipped && !r.wins) drawIcon(g.setPosition(sx, 0), 'skip', 44, 0x8a8fb8);
    else for (let k = 0; k < 3; k++) drawStar(g, sx + (k - 1) * 46, 0, 18, k < r.bestStars ? 0xffd36b : 0x4a4f7a);
    c.add(g);
    return c;
  }

  private back() {
    sfx.tap();
    this.scene.start('Menu');
  }
}

/** Значок столбца в шапке таблицы. */
function colIcon(scene: Phaser.Scene, key: ColKey, x: number, y: number): Phaser.GameObjects.GameObject {
  const color = 0xc8cbe8;
  if (key === 'level') return scene.add.text(x, y, '#', { fontFamily: FONT, fontSize: '46px', color: '#c8cbe8', fontStyle: 'bold' }).setOrigin(0.5);
  const g = scene.add.graphics().setPosition(x, y);
  if (key === 'attempts') drawIcon(g, 'restart', 48, color);
  else if (key === 'help') drawIcon(g, 'bulb', 50, color);
  else if (key === 'stars') drawStar(g, 0, 0, 24, 0xffd36b);
  else if (key === 'wins') {
    // Флажок на древке — «пройдено».
    g.lineStyle(5, color, 1);
    g.lineBetween(-12, 22, -12, -22);
    g.fillStyle(color, 1);
    g.fillTriangle(-10, -22, 18, -12, -10, -2);
  } else {
    // Часы: циферблат и стрелки.
    g.lineStyle(5, color, 1);
    g.strokeCircle(0, 0, 21);
    g.lineBetween(0, 0, 0, -13);
    g.lineBetween(0, 0, 10, 6);
  }
  return g;
}

async function copyText(str: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(str);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Если буфер обмена недоступен — показываем текст поверх игры, чтобы скопировать руками. */
function showTextFallback(str: string) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;inset:0;background:rgba(6,8,24,.92);z-index:10;display:flex;flex-direction:column;padding:16px;gap:12px;';
  const ta = document.createElement('textarea');
  ta.value = str;
  ta.readOnly = true;
  ta.style.cssText = 'flex:1;font:12px monospace;background:#1a2150;color:#fff1cc;border:0;border-radius:12px;padding:12px;';
  const btn = document.createElement('button');
  btn.textContent = t('close');
  btn.style.cssText = 'font:bold 18px sans-serif;padding:14px;border:0;border-radius:12px;background:#ffb84d;';
  btn.onclick = () => wrap.remove();
  wrap.append(ta, btn);
  isolateFromGame(wrap);
  document.body.appendChild(wrap);
  ta.focus();
  ta.select();
}
