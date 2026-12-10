// Карточки правил поверх игры: заголовок, живая анимация на мини-поле (настоящая логика игры) и одна фраза.
// Запускается поверх уровня (перед первым знакомством с элементом) или из меню («Как играть» — все карточки).

import { currentLook } from '../ui/skins';
import { tapTarget } from '../ui/tap';
import Phaser from 'phaser';
import { canPlace, createGame, previewTile, type GameState } from '../core/game';
import type { TileKind } from '../core/types';
import { sfx } from '../audio';
import { demoLevel, demoPlace, RULE_CARDS, type DemoPhase } from '../rules';
import { t } from '../strings';
import { markRulesSeen, restartTutorial, type RuleId } from '../tutorial';
import { BoardView } from '../ui/BoardView';
import { fitLines } from '../ui/UIText';
import { Button, text } from '../ui/draw';
import { C, FONT, H, W } from '../ui/theme';
import { PT, SPACE, TYPE } from '../ui/typo';
import { TileCard } from '../ui/TileCard';
import { currentView, keepFitted } from '../ui/viewport';

export interface RulesData {
  cards: RuleId[];
  /** Сцена, поверх которой показываем (она на паузе). */
  from: string;
  /** Из меню: показать ссылку «Пройти обучение с начала». */
  menuMode?: boolean;
  index?: number;
  phase?: number;
  loop?: number;
}

/** Событие на game.events, когда карточки закрыты. */
export const RULES_CLOSED = 'rules-closed';

/** Карточки механик леса — на лесном поле. */
const FOREST_RULES: readonly RuleId[] = ['ring', 'fog', 'shadow', 'escape'];
const PEAKS_RULES: readonly RuleId[] = ['ice', 'drift', 'wind', 'signals'];

const PANEL_W = 920;
/** Отступы стека карточки: поля 24 pt, между блоками ≥ 16 pt. */
const PAD = SPACE.pad;
const GAP = Math.ceil(16 * PT);
/** Зона под плитку с пальцем: плитка сверху, палец анимируется внутри зоны и не выходит за неё. */
const TILE_ZONE = 250;
const TEXT_W = PANEL_W - 2 * PAD;

/**
 * Текст правила в 2 строки (≈ 100 символов) с выделенным ключевым словом: слова в **…** — тёплым цветом и жирным.
 * Не влезает в 2 строки — шрифт уменьшается (не меньше 13 pt). Возвращает контейнер и высоту.
 */
function markText(scene: Phaser.Scene, str: string, size: number, w: number): { c: Phaser.GameObjects.Container; h: number } {
  const c = scene.add.container(0, 0);
  const words: { s: string; hot: boolean }[] = [];
  str.split(/(\*\*[^*]+\*\*)/).filter(Boolean).forEach((part) => {
    const hot = part.startsWith('**');
    for (const wd of part.replace(/\*\*/g, '').split(/\s+/).filter(Boolean)) words.push({ s: wd, hot });
  });
  for (let sz = size; ; sz -= 2) {
    c.removeAll(true);
    const objs = words.map((wd) => scene.add.text(0, 0, wd.s, { fontFamily: FONT, fontSize: `${sz}px`, color: wd.hot ? '#ffd36b' : C.text, fontStyle: wd.hot ? 'bold' : 'normal' }).setOrigin(0, 0.5));
    const space = sz * 0.28;
    const lines: Phaser.GameObjects.Text[][] = [[]];
    let lw = 0;
    for (const o of objs) {
      if (lines[lines.length - 1].length && lw + space + o.width > w) {
        lines.push([]);
        lw = 0;
      }
      lw += (lines[lines.length - 1].length ? space : 0) + o.width;
      lines[lines.length - 1].push(o);
    }
    const lh = sz * 1.32;
    if (lines.length > 3 && sz > TYPE.caption) {
      for (const o of objs) o.destroy();
      continue;
    }
    lines.forEach((ln, i) => {
      const total = ln.reduce((a, o) => a + o.width, 0) + space * (ln.length - 1);
      let x = -total / 2;
      for (const o of ln) {
        o.setPosition(x, (i - (lines.length - 1) / 2) * lh);
        c.add(o);
        x += o.width + space;
      }
    });
    c.setData('ui', { w, h: lh * lines.length, src: str.replace(/\*\*/g, '') });
    return { c, h: lh * lines.length };
  }
}

export class RulesScene extends Phaser.Scene {
  private data0!: RulesData;
  private board!: BoardView;
  private card!: TileCard;
  private finger!: Phaser.GameObjects.Text;
  /** Где палец касается плитки (внутри зоны плитки). */
  private fingerY = 0;
  private alive = false;

  constructor() {
    super('Rules');
  }

  init(data: RulesData) {
    this.data0 = { index: 0, phase: 0, loop: 0, ...data };
  }

  create() {
    const { cards, index = 0, phase = 0 } = this.data0;
    const rule = RULE_CARDS[cards[index]];
    const ph = rule.phases[phase % rule.phases.length];
    this.alive = true;
    this.events.once('shutdown', () => (this.alive = false));
    keepFitted(this);
    const view = currentView(this);

    this.add.rectangle(W / 2, H / 2, W * 4, H * 4, 0x04061a, 0.78).setInteractive();
    // Стек сверху вниз: заголовок → мини-поле → зона плитки с пальцем → текст → точки → кнопка (→ ссылка).
    // Заголовок — в одну строку (с уменьшением); не влезает и так — в две, а не с многоточием (pt, el, kk, hy).
    const titleW = PANEL_W - 2 * 130;
    const titleLines = fitLines(t(rule.title), { w: titleW, lines: 1, size: TYPE.title, bold: true }).ellipsis ? 2 : 1;
    const title = text(this, W / 2, 0, t(rule.title), TYPE.title, C.text, true, { w: titleW, lines: titleLines });
    const body = markText(this, t(rule.text), TYPE.body, TEXT_W);
    const last = index >= cards.length - 1;
    const link = this.data0.menuMode && last;
    const fixed = PAD + title.height + GAP + GAP + TILE_ZONE + GAP + body.h + GAP + (cards.length > 1 ? 30 + GAP : 0) + 130 + (link ? GAP + 50 : 0) + PAD;
    // Мини-поле занимает, что осталось, но не больше 560 и не меньше 360 (низкий экран — карточка ниже).
    const boardH = Math.max(360, Math.min(560, view.safeBottom - view.safeTop - 60 - fixed));
    const panelH = fixed + boardH;
    const top = (view.safeTop + view.safeBottom) / 2 - panelH / 2;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(W / 2 - PANEL_W / 2, top + 14, PANEL_W, panelH, 60);
    g.fillStyle(C.panel, 1);
    g.fillRoundedRect(W / 2 - PANEL_W / 2, top, PANEL_W, panelH, 60);
    g.lineStyle(6, C.primary, 0.9);
    g.strokeRoundedRect(W / 2 - PANEL_W / 2, top, PANEL_W, panelH, 60);
    g.setData('panel', { w: PANEL_W, h: panelH });
    let y = top + PAD;
    title.setY(y + title.height / 2).setDepth(1);
    y += title.height + GAP;

    // Мини-поле: то же, что в игре, но без темноты — чтобы всё было хорошо видно.
    this.board = new BoardView(this, demoLevel(ph), { x: W / 2 - 390, y, w: 780, h: boardH }, { look: currentLook(), dark: false, ambient: false, palette: FOREST_RULES.includes(rule.id) ? 'forest' : PEAKS_RULES.includes(rule.id) ? 'peaks' : 'valley' });
    if (rule.id === 'shadow') this.board.highlightShadowBadge();
    y += boardH + GAP;
    // Зона плитки: рамка-подложка, плитка у верха зоны, палец ходит внутри.
    const zoneTop = y;
    const zg = this.add.graphics();
    zg.fillStyle(0x0b0f27, 0.45);
    zg.fillRoundedRect(W / 2 - 170, zoneTop, 340, TILE_ZONE, 36);
    this.card = new TileCard(this, W / 2, zoneTop + 92, 0);
    this.card.disableInteractive();
    this.card.setScale(0.8);
    this.finger = this.add.text(W / 2, zoneTop + 92, '👆', { fontSize: '84px' }).setOrigin(0.3, 0.05).setDepth(30).setAlpha(0).setData('pointer', true);
    this.fingerY = zoneTop + 92;
    y += TILE_ZONE + GAP;
    body.c.setPosition(W / 2, y + body.h / 2).setDepth(1);
    y += body.h + GAP;

    // Точки: какая карточка из скольких
    if (cards.length > 1) {
      const dots = this.add.graphics();
      cards.forEach((_, i) => {
        dots.fillStyle(i === index ? C.primary : C.starEmpty, 1);
        dots.fillCircle(W / 2 + (i - (cards.length - 1) / 2) * 44, y + 15, i === index ? 13 : 10);
      });
      y += 30 + GAP;
    }
    const next = () => (last ? this.close() : this.scene.restart({ ...this.data0, index: index + 1, phase: 0, loop: 0 }));
    new Button(this, W / 2, y + 65, { w: 520, h: 130, label: last ? t('rule_ok') : t('rule_next'), primary: true, fontSize: TYPE.number, onClick: next });
    y += 130;
    if (link) {
      const l = text(this, W / 2, y + GAP + 25, t('rule_replay_tutorial'), TYPE.caption, C.textDim, false, { w: TEXT_W, lines: 1 });
      tapTarget(l, () => {
        restartTutorial();
        this.scene.stop(this.data0.from);
        this.scene.start('Intro');
      });
    }
    this.input.keyboard?.once('keydown-ENTER', next);
    // Крестик: выйти сразу, не листая все карточки (все считаются показанными).
    new Button(this, W / 2 + PANEL_W / 2 - 82, top + 78, { w: 96, h: 96, icon: 'close', onClick: () => this.close() });
    this.input.keyboard?.once('keydown-ESC', () => this.close());

    void this.runPhase(ph);
  }

  update(time: number) {
    this.board?.update(time);
  }

  /** Пауза на анимациях Phaser (не на таймерах) — шаги не расходятся с движением. */
  private wait(ms: number): Promise<void> {
    return new Promise((res) => this.tweens.addCounter({ from: 0, to: 1, duration: ms, onComplete: () => res() }));
  }

  /** Палец нажимает на плитку. */
  private async tap(kind: TileKind, state: GameState) {
    this.card.setTile(kind, canPlace(state, kind), state.dir, true);
    this.finger.setPosition(this.card.x, this.fingerY + 24).setAlpha(1);
    await this.wait(350);
    if (!this.alive) return;
    this.tweens.add({ targets: this.finger, y: this.fingerY + 4, duration: 150, yoyo: true });
    this.tweens.add({ targets: this.card, scale: 0.72, duration: 120, yoyo: true });
    await this.wait(300);
  }

  private async runPhase(ph: DemoPhase) {
    const loud = (this.data0.loop ?? 0) === 0; // звуки только при первом показе
    const level = demoLevel(ph);
    let state = createGame(level);
    this.board.setRoad(state);
    this.board.setHead(state);
    this.board.updateLanterns(state);
    await this.wait(700);
    for (const step of ph.steps) {
      if (!this.alive) return;
      if ('place' in step) {
        await this.tap(step.place, state);
        if (!this.alive) return;
        const next = demoPlace(state, step.place);
        const newCells = next.road.length - state.road.length;
        state = next;
        if (loud) sfx.place(state.road.length - 1);
        this.board.setRoad(state, newCells, () => this.alive && this.board.updateLanterns(state));
        this.board.setHead(state);
        await this.wait(650);
      } else if ('fail' in step) {
        await this.tap(step.fail, state);
        if (!this.alive) return;
        // Плитка не встаёт: красный крестик, у запертой двери вздрагивает замок.
        const p = previewTile(state, step.fail);
        this.board.showGhost(state, p);
        if (p.reason === 'exitClosed') this.board.shakeLock();
        if (loud) sfx.invalid();
        this.tweens.add({ targets: this.card, x: this.card.x + 14, duration: 45, yoyo: true, repeat: 3 });
        await this.wait(1400);
        if (!this.alive) return;
        this.board.showGhost(state, null);
      } else {
        await this.wait(300);
        if (!this.alive) return;
        state = createGame(level);
        this.board.setRoad(state);
        this.board.setHead(state);
        this.board.updateLanterns(state);
        await this.wait(500);
      }
    }
    if (!this.alive) return;
    this.finger.setAlpha(0);
    if (state.status === 'lost' && state.level.shadow) {
      // Тень догнала — бросок к Lumo.
      this.board.shadowCaught();
      await this.wait(900);
    } else if (state.status === 'won') {
      await new Promise<void>((res) =>
        this.board.walkLumo(
          state,
          (i) => loud && sfx.step(i),
          (n) => loud && sfx.lantern(n),
          () => res(),
        ),
      );
    }
    await this.wait(900);
    if (!this.alive) return;
    // Следующая фаза (или эта же заново) — по кругу, пока игрок читает.
    const phases = RULE_CARDS[this.data0.cards[this.data0.index ?? 0]].phases.length;
    this.scene.restart({ ...this.data0, phase: ((this.data0.phase ?? 0) + 1) % phases, loop: (this.data0.loop ?? 0) + 1 });
  }

  /** Закрыть карточки (крестик, Esc, «Назад» на Android — src/lifecycle.ts). */
  close() {
    markRulesSeen(this.data0.cards);
    sfx.tap();
    const from = this.data0.from;
    this.scene.resume(from);
    this.game.events.emit(RULES_CLOSED, from);
    this.scene.stop();
  }
}
