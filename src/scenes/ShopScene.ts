// Магазин: «Гардероб» Lumo (головной убор, лицо, одежда с цветами, посох с фонарём, аксессуар, питомец, след,
// готовые наборы) и стили поля — фонари, дороги, арки. В гардеробе сверху крупный анимированный Lumo (ходит,
// машет, поворачивается пальцем), «Примерить» показывает вещь до покупки, до 3 сохранённых образов.
// Глаголы по типу вещи — отдельные ключи: одежда и части образа «Надеть» / «Надето», фонарь, дорога, арка,
// посох, питомец, след — «Выбрать» / «Выбрано». «Особые» вещи — «скоро».
// Вкладка «Покупки» (Р4) — src/ui/storeUi.ts: стартовый набор, «Без рекламы», подсказки, монеты, восстановление.
// Товаров в сторе нет или список ещё грузится (purchasesShown) — вкладки нет, остальные делят ширину без пустого места.

import Phaser from 'phaser';
import { sfx } from '../audio';
import { coins, itemCost } from '../core/economy';
import { fullSet, itemById, itemsOf, MAX_SAVED_LOOKS, PART_SLOTS, setById, SETS, setStatus, type Look, type PartSlot, type Rarity, type Slot, type WardrobeItem } from '../core/wardrobe';
import { fmt, t, tk } from '../i18n';
import { buyItem, canAfford, equipItem, equipSet, getEconomy, loadOutfit, saveOutfit, wallet } from '../meta';
import { addBackground, Button, drawIcon, text, type IconName } from '../ui/draw';
import { itemIcon } from '../ui/itemPreview';
import { createLumoFigure, type LumoFigure } from '../ui/lumo';
import { addTabBar, addWallet, buttonRichLabel, toast } from '../ui/meta';
import { Modal } from '../ui/Modal';
import { showNotEnough } from '../ui/notEnough';
import { drawPurchases } from '../ui/storeUi';
import { purchasesShown } from '../monetization/index';
import { currentLook } from '../ui/skins';
import { measure, uiText } from '../ui/UIText';
import { logEvent } from '../storage';
import { tapTarget } from '../ui/tap';
import { scrollList, type ScrollList } from '../ui/scrollList';
import { confirmBuy } from '../ui/confirmBuy';
import { edgeRows, stretchLayout } from '../ui/viewport';
import { C, W } from '../ui/theme';
import { SPACE, TYPE } from '../ui/typo';

export type ShopTab = 'wardrobe' | 'lamp' | 'road' | 'arch' | 'purchases';
type PartTab = PartSlot | 'sets';

const TABS: { tab: ShopTab; key: 'wardrobe' | 'shop_lamps' | 'shop_roads' | 'shop_arches' | 'shop_purchases' }[] = [
  { tab: 'wardrobe', key: 'wardrobe' },
  { tab: 'lamp', key: 'shop_lamps' },
  { tab: 'road', key: 'shop_roads' },
  { tab: 'arch', key: 'shop_arches' },
  { tab: 'purchases', key: 'shop_purchases' },
];

/** Вкладки магазина сейчас: «Покупки» — только когда в сторе есть товары (или в вебе — «доступно в приложении»). */
export const shopTabs = (withPurchases = purchasesShown()) => TABS.filter((k) => k.tab !== 'purchases' || withPurchases);

const PART_TABS: PartTab[] = [...PART_SLOTS, 'sets'];
/** Значок вкладки раздела гардероба — вещь этого раздела (наборы — значок гардероба). */
const PART_ICON: Record<PartSlot, string> = { hat: 'hat-cap', face: 'face-smile', outfit: 'outfit-cloak', staff: 'staff-round', accessory: 'acc-scarf', pet: 'pet-firefly', trail: 'trail-sparks' };
/**
 * Подписи вкладок — одной строкой, без переноса слова: кегль от TAB_SIZE вниз до порога 13 pt (TYPE.caption).
 * Не влезает и так — верхние вкладки берут короткий вариант (tab_short.*), вкладки гардероба — только значки
 * (подпись выбранной — заголовком над сеткой).
 */
const TAB_SIZE = 42;
const tabFits = (label: string, w: number) => measure(label, TYPE.caption) <= w;

/** Слои: список под шапкой (вкладки, Lumo, образы — выше и по рисунку, и по касаниям). */
const LIST_DEPTH = 1;
const HEAD_DEPTH = 5;

/** Вещи, которые «надевают» (остальные — «выбирают»). */
const WEAR_SLOTS: Slot[] = ['hat', 'face', 'outfit', 'accessory'];

export const RARITY_COLOR: Record<Rarity, number> = { common: 0x9aa3d6, rare: 0x5ab8ff, epic: 0xc98aff, special: 0xffd36b };
const hexColor = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export class ShopScene extends Phaser.Scene {
  private tab: ShopTab = 'wardrobe';
  private part: PartTab = 'hat';
  private figure?: LumoFigure;
  private tryLook: Look | null = null;
  private tryBar?: Phaser.GameObjects.Container;
  /** Вкладки частей образа: на время примерки их закрывает плашка — прячем, чтобы не выглядывали. */
  private partChips: Phaser.GameObjects.Container[] = [];
  private quiet = false;
  /** Прокручиваемый список (для проверок — scrollTo). */
  private list?: ScrollList;

  constructor() {
    super('Shop');
  }

  init(data: { tab?: ShopTab; part?: PartTab; quiet?: boolean }) {
    if (data.tab) this.tab = data.tab;
    if (data.part) this.part = data.part;
    this.quiet = !!data.quiet;
    this.tryLook = null;
    this.tryBar = undefined;
    this.partChips = [];
    this.list = undefined;
  }

  create() {
    const bounds = stretchLayout(this, 320, { restartData: () => ({ tab: this.tab, part: this.part, quiet: true }) });
    addBackground(this, { evening: true });
    if (!this.quiet) this.cameras.main.fadeIn(150, 11, 15, 39);
    const { topY, rowY } = edgeRows(bounds);
    text(this, W / 2, topY, t('tab_shop'), 64, C.text, true, { w: W - 120 });
    addWallet(this, W / 2, topY + 95);

    // Вкладки магазина (без «Покупок», пока товаров нет; открыли её раньше — гардероб). Подпись — одной строкой
    // не мельче 13 pt; длинная — короткий вариант tab_short.*.
    const tabs = shopTabs();
    if (!tabs.some((k) => k.tab === this.tab)) this.tab = 'wardrobe';
    // Ширина вкладки — по подписи (одинаковый запас на каждую): длинная подпись не упирается в края, короткой
    // вкладке не нужно лишнее место. Не влезает ряд — самые длинные подписи берут короткий вариант.
    const ROW = W - 40;
    const GAP = 8;
    const PAD = 16;
    const labels = tabs.map((k) => t(k.key));
    const rowW = () => labels.reduce((s, l) => s + measure(l, TYPE.caption), 0) + tabs.length * 2 * PAD + GAP * (tabs.length - 1);
    for (const i of tabs.map((_, i) => i).sort((a, b) => measure(labels[b], TYPE.caption) - measure(labels[a], TYPE.caption))) {
      if (rowW() <= ROW) break;
      labels[i] = tk(`tab_short.${tabs[i].tab}`);
    }
    const pad = Math.max(4, Math.min(PAD, (ROW - (rowW() - tabs.length * 2 * PAD)) / (tabs.length * 2)));
    const lw = labels.map((l) => measure(l, TYPE.caption) + 2 * pad);
    // Даже короткие подписи не влезают (псевдо-язык) — вкладки сжимаются пропорционально, подпись — многоточием.
    const fitK = Math.min(1, (ROW - GAP * (tabs.length - 1)) / lw.reduce((s, w) => s + w, 0));
    lw.forEach((w, i) => (lw[i] = w * fitK));
    const extra = Math.max(0, (ROW - GAP * (tabs.length - 1) - lw.reduce((s, w) => s + w, 0)) / tabs.length);
    let tx = 20;
    tabs.forEach((k, i) => {
      const cw = lw[i] + extra;
      this.chip(tx + cw / 2, topY + 200, cw, 84, labels[i], k.tab === this.tab, () => this.go({ tab: k.tab }), undefined, TAB_SIZE, `tab:${k.tab}`, pad);
      tx += cw + GAP;
    });

    let gridTop = topY + 290;
    if (this.tab === 'purchases') drawPurchases(this, { top: gridTop, bottom: rowY - 70 }, () => this.go({}));
    else {
      if (this.tab === 'wardrobe') gridTop = this.drawWardrobeTop(topY + 260);
      const tab = this.tab;
      const items = tab === 'wardrobe' ? (this.part === 'sets' ? [] : itemsOf(this.part)) : itemsOf(tab);
      const area = { top: gridTop, bottom: rowY - 70 };
      if (tab === 'wardrobe' && this.part === 'sets') this.drawSets(area);
      else this.drawGrid(items, area, tab === 'wardrobe' ? 4 : 3);
    }

    addTabBar(this, 'Shop', rowY + 40, (k) => {
      this.cameras.main.fadeOut(150, 11, 15, 39);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(k));
    });
  }

  /** Вкладка-«таблетка» с подписью под любой язык. */
  private chip(x: number, y: number, w: number, h: number, label: string, on: boolean, onTap: () => void, icon?: IconName, size = 32, name = '', pad = 4) {
    const c = this.add.container(x, y).setName(name);
    const g = this.add.graphics();
    g.fillStyle(on ? C.primary : C.button, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h * 0.32);
    if (!on) {
      g.lineStyle(3, C.buttonEdge, 1);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, h * 0.32);
    }
    c.add(g);
    // Подпись — одной строкой, кегль не мельче 13 pt (длинные подписи вызывающий заменяет коротким вариантом).
    const one = { lines: 1, minScale: Math.min(1, TYPE.caption / size), color: on ? '#2a1a05' : C.text };
    if (icon) {
      const ig = this.add.graphics().setPosition(0, -h * 0.16);
      drawIcon(ig, icon, h * 0.42, on ? 0x2a1a05 : C.icon);
      c.add([ig, uiText(this, 0, h * 0.27, label, { w: w - 2 * pad, size, ...one })]);
    } else c.add(uiText(this, 0, 0, label, { w: w - 2 * pad, size, ...one }));
    // Шапка над списком: и рисуется, и ловит касания поверх него (HEAD_DEPTH).
    c.setSize(w, h).setDepth(HEAD_DEPTH);
    tapTarget(c, () => {
      if (on) return;
      sfx.tap();
      onTap();
    });
    return c;
  }

  private go(data: { tab?: ShopTab; part?: PartTab }) {
    this.scene.restart({ tab: data.tab ?? this.tab, part: data.part ?? this.part, quiet: true });
  }

  // -------------------------------------------------------------------------
  // Гардероб: крупный Lumo, сохранённые образы, вкладки частей

  private drawWardrobeTop(y0: number): number {
    const e = getEconomy();
    const look = e.wardrobe.look;
    // Подиум и крупный Lumo: ходит, машет, поворачивается пальцем.
    const fx = W / 2 - 110;
    const fy = y0 + 250;
    const pod = this.add.graphics();
    pod.fillStyle(0xffc65c, 0.08);
    pod.fillCircle(fx, fy - 40, 230);
    pod.fillStyle(0x000000, 0.3);
    pod.fillEllipse(fx, fy + 150, 380, 70);
    const fig = createLumoFigure(this, 300, look, { animate: true, withPet: true }).setPosition(fx, fy);
    this.figure = fig;
    const zone = this.add.zone(fx, fy, 420, 460).setDepth(HEAD_DEPTH).setInteractive({ useHandCursor: true, draggable: true });
    let dragX = 0;
    zone.on('dragstart', (p: Phaser.Input.Pointer) => (dragX = p.x));
    zone.on('drag', (p: Phaser.Input.Pointer) => {
      if (Math.abs(p.x - dragX) > 40) {
        fig.face(p.x > dragX ? 1 : -1);
        dragX = p.x;
      }
    });
    tapTarget(zone, () => {
      fig.wave();
      sfx.tap();
    });
    // Время от времени Lumo прохаживается и машет.
    this.time.addEvent({ delay: 4200, loop: true, callback: () => (Math.random() < 0.5 ? fig.wave() : fig.hop()) });
    fig.walk(true);
    this.time.delayedCall(1600, () => fig.walk(false));
    const set = fullSet(look);
    if (set) uiText(this, fx, y0 + 445, t('set_full', { name: tk(`set.${set.id}`) }), { w: 560, lines: 2, h: 70, size: 26, color: hexColor(set.aura) });

    // Цвета одежды
    this.drawSwatches(look, fx, y0 + 28);

    // Сохранённые образы: 3 ячейки справа
    const sx = W - 170;
    uiText(this, sx, y0 + 22, t('saved_looks'), { w: 280, size: 26, color: C.textDim, bold: false });
    for (let i = 0; i < MAX_SAVED_LOOKS; i++) {
      const sy = y0 + 120 + i * 140;
      const saved = e.wardrobe.saved[i];
      const g = this.add.graphics();
      g.fillStyle(C.card, 1);
      g.fillRoundedRect(sx - 130, sy - 60, 260, 120, 30);
      g.lineStyle(3, C.cardEdge, 0.7);
      g.strokeRoundedRect(sx - 130, sy - 60, 260, 120, 30);
      if (saved) createLumoFigure(this, 110, saved, { animate: false }).setPosition(sx - 70, sy + 6);
      uiText(this, saved ? sx + 40 : sx, sy, saved ? t('look_n', { n: i + 1 }) : t('look_empty'), { w: saved ? 150 : 230, lines: 2, size: 26, color: saved ? C.text : C.textDim });
      tapTarget(this.add.zone(sx, sy, 260, 120).setDepth(HEAD_DEPTH), () => this.lookSlot(i));
    }

    // Вкладки частей образа: значок раздела и подпись одной строкой не мельче 13 pt; если хоть одна не влезает —
    // во всём ряду только значки, а подпись выбранной вкладки — заголовком над сеткой (перенос слова запрещён).
    const py = y0 + 540;
    const pw = (W - 60) / PART_TABS.length;
    const partLabel = (p: PartTab) => t(`part_${p}` as 'part_hat');
    const withLabels = PART_TABS.every((p) => tabFits(partLabel(p), pw - 16));
    this.partChips = PART_TABS.map((p, i) => this.partChip(30 + pw * (i + 0.5), py, pw - 8, 100, p, withLabels ? partLabel(p) : null));
    if (withLabels) return py + 80;
    const head = uiText(this, W / 2, py + 92, partLabel(this.part), { w: W - 120, size: TYPE.caption + 4, minScale: TYPE.caption / (TYPE.caption + 4), color: C.textDim });
    this.partChips.push(this.add.container(0, 0, [head]).setDepth(HEAD_DEPTH));
    return py + 130;
  }

  /** Вкладка раздела гардероба: значок (вещь раздела) и, если влезает, подпись одной строкой. */
  private partChip(x: number, y: number, w: number, h: number, p: PartTab, label: string | null) {
    const on = p === this.part;
    const c = this.add.container(x, y).setName(`part:${p}`);
    const g = this.add.graphics();
    g.fillStyle(on ? C.primary : C.button, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h * 0.32);
    if (!on) {
      g.lineStyle(3, C.buttonEdge, 1);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, h * 0.32);
    }
    c.add(g);
    const iy = label ? -h * 0.14 : 0;
    const isz = label ? h * 0.5 : h * 0.66;
    if (p === 'sets') {
      const ig = this.add.graphics().setPosition(0, iy);
      drawIcon(ig, 'wardrobe', isz * 0.8, on ? 0x2a1a05 : C.icon);
      c.add(ig);
    } else c.add(itemIcon(this, PART_ICON[p], isz).setPosition(0, iy));
    if (label) c.add(uiText(this, 0, h * 0.3, label, { w: w - 8, size: TYPE.caption, lines: 1, color: on ? '#2a1a05' : C.text }));
    c.setSize(w, h).setDepth(HEAD_DEPTH);
    tapTarget(c, () => {
      if (on) return;
      sfx.tap();
      this.go({ part: p });
    });
    return c;
  }

  private drawSwatches(look: Look, fx: number, y: number) {
    const it = itemById(look.outfit);
    const pals = it?.palettes ?? [];
    if (pals.length < 2) return;
    const step = 64;
    const x0 = fx - ((pals.length - 1) * step) / 2;
    pals.forEach((p, i) => {
      const g = this.add.graphics();
      g.fillStyle(p.main, 1);
      g.fillCircle(x0 + i * step, y, 24);
      g.fillStyle(p.trim, 1);
      g.fillCircle(x0 + i * step + 10, y + 10, 8);
      g.lineStyle(i === look.color ? 6 : 3, i === look.color ? C.primary : 0xffffff, i === look.color ? 1 : 0.4);
      g.strokeCircle(x0 + i * step, y, 27);
      tapTarget(this.add.zone(x0 + i * step, y, step, step).setDepth(HEAD_DEPTH), () => {
        sfx.tap();
        if (this.tryLook) {
          this.tryLook = { ...this.tryLook, color: i };
          this.figure?.setLook(this.tryLook);
        } else {
          equipItem(look.outfit, i);
          this.go({});
        }
      });
    });
  }

  /** Ячейка сохранённого образа: надеть или сохранить сюда текущий. */
  private lookSlot(i: number) {
    sfx.tap();
    const saved = getEconomy().wardrobe.saved[i];
    const m = new Modal(this, { w: 760 });
    m.title(t('look_n', { n: i + 1 }), 54);
    if (saved) {
      m.add(createLumoFigure(this, 220, saved, { animate: true, withPet: true }), 240, 20);
      m.buttons([new Button(this, 0, 0, { w: 460, h: 110, label: t('look_wear'), primary: true, onClick: () => (loadOutfit(i), m.close(true), this.go({})) })]);
    }
    m.buttons([
      new Button(this, 0, 0, {
        w: 460,
        h: 100,
        label: t(saved ? 'look_overwrite' : 'look_save'),
        primary: !saved,
        onClick: () => {
          saveOutfit(i);
          m.close(true);
          toast(this, t('look_saved', { n: i + 1 }));
          this.time.delayedCall(400, () => this.go({}));
        },
      }),
    ]);
    m.open();
  }

  // -------------------------------------------------------------------------
  // Сетка вещей (с прокруткой, если не влезает)

  /**
   * Список под шапкой (src/ui/scrollList.ts). Нажатия на карточки — только настоящий тап и только в видимой части
   * списка: спрятанные маской карточки не ловят касания над вкладками. Шапка — выше по слою (HEAD_DEPTH).
   */
  private scrollArea(area: { top: number; bottom: number }, contentH: number): Phaser.GameObjects.Container {
    const l = scrollList(this, area, contentH, LIST_DEPTH);
    this.list = l;
    return l.c;
  }

  /** Для проверок: прокрутить список магазина (0 — верх, 1 — низ). */
  scrollTo(k: number) {
    this.list?.scrollTo(k);
  }

  private drawGrid(items: readonly WardrobeItem[], area: { top: number; bottom: number }, cols: number) {
    const gap = 18;
    const cw = (W - 60 - gap * (cols - 1)) / cols;
    const ch = cols === 4 ? 300 : 360;
    const rows = Math.ceil(items.length / cols);
    const c = this.scrollArea(area, rows * (ch + gap));
    items.forEach((it, i) => {
      const x = 30 + (i % cols) * (cw + gap) + cw / 2;
      const y = Math.floor(i / cols) * (ch + gap) + ch / 2;
      c.add(this.card(it, x, y, cw, ch));
    });
  }

  private card(it: WardrobeItem, x: number, y: number, w: number, h: number): Phaser.GameObjects.Container {
    const e = getEconomy();
    const owned = e.wardrobe.owned.includes(it.id);
    const look = e.wardrobe.look;
    const worn = (look as unknown as Record<string, string>)[it.slot] === it.id;
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.3);
    g.fillRoundedRect(-w / 2, -h / 2 + 6, w, h, 30);
    g.fillStyle(worn ? 0x3a3418 : C.card, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 30);
    g.lineStyle(worn ? 6 : 3, worn ? C.primary : RARITY_COLOR[it.rarity], worn ? 1 : 0.75);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 30);
    // Полоска редкости
    g.fillStyle(RARITY_COLOR[it.rarity], 0.9);
    g.fillRoundedRect(-w / 2 + 20, -h / 2 + 12, w - 40, 8, 4);
    c.add(g);
    c.add(uiText(this, 0, -h / 2 + 38, t(`rarity_${it.rarity}` as 'rarity_common'), { w: w - 40, size: 20, color: hexColor(RARITY_COLOR[it.rarity]), bold: false }));
    const icon = itemIcon(this, it.id, Math.min(w * 0.62, h * 0.36)).setPosition(0, -h * 0.13);
    if (!owned) icon.setAlpha(0.85);
    c.add(icon);
    c.add(uiText(this, 0, h * 0.12, tk(`item.${it.id}`), { w: w - 20, lines: 2, h: 64, size: 24 }));
    // Статус / действие
    const by = h / 2 - 46;
    const wear = WEAR_SLOTS.includes(it.slot);
    if (worn) c.add(uiText(this, 0, by, t(wear ? 'shop_worn' : 'shop_selected'), { w: w - 20, size: 28, color: '#ffd36b' }));
    else if (owned) c.add(new Button(this, 0, by, { w: w - 30, h: 66, label: t(wear ? 'shop_wear' : 'shop_select'), fontSize: 26, maxW: w - 16, onClick: () => this.equip(it) }));
    else if (it.source === 'coins') {
      const cost = itemCost(e, it.id);
      const ok = canAfford(cost);
      const b = buttonRichLabel(new Button(this, 0, by, { w: w - 30, h: 66, primary: ok, maxW: w - 16, onClick: () => this.buy(it) }), `${fmt(cost.amount)} ${cost.currency === 'light' ? '{light}' : '{coin}'}`, 28, ok);
      b.setName(`buy:${it.id}`);
      c.add(b);
    } else c.add(uiText(this, 0, by, t(`source_${it.source}` as 'source_village'), { w: w - 20, lines: 2, h: 60, size: 22, color: it.source === 'special' ? '#c9a8ff' : C.textDim, bold: false }));
    // Тап по карточке: своя — надеть/выбрать, чужая — примерить.
    const z = tapTarget(this.add.zone(0, -h * 0.12, w, h * 0.72), () => {
      if (owned && !worn) this.equip(it);
      else if (!owned) this.tryOn(it);
    });
    c.addAt(z, 1);
    return c;
  }

  private equip(it: WardrobeItem) {
    sfx.tap();
    equipItem(it.id);
    this.go({});
  }

  /** Покупка с окном подтверждения (src/ui/confirmBuy.ts): Lumo в окне уже примеряет вещь. */
  private buy(it: WardrobeItem) {
    const lumoPart = (PART_SLOTS as readonly string[]).includes(it.slot);
    confirmBuy(
      this,
      {
        id: it.id,
        name: tk(`item.${it.id}`),
        cost: itemCost(getEconomy(), it.id),
        art: (s) =>
          lumoPart
            ? { obj: createLumoFigure(s, 200, { ...(this.tryLook ?? currentLook()), [it.slot]: it.id, ...(it.slot === 'outfit' ? { color: 0 } : {}) } as Look, { animate: true, withPet: true }), h: 250 }
            : { obj: itemIcon(s, it.id, 190), h: 200 },
      },
      () => this.doBuy(it),
    );
  }

  private doBuy(it: WardrobeItem) {
    const r = buyItem(it.id);
    if (!r.ok) {
      const cost = itemCost(getEconomy(), it.id);
      if (r.error === 'notEnoughCoins') showNotEnough(this, 'coins', cost.amount - coins(getEconomy()));
      else if (r.error === 'notEnoughLight') showNotEnough(this, 'light', cost.amount - wallet().light);
      else {
        sfx.invalid();
        toast(this, t('unavailable'));
      }
      return;
    }
    sfx.win();
    toast(this, t(WEAR_SLOTS.includes(it.slot) ? 'shop_bought_worn' : 'shop_bought_selected', { name: tk(`item.${it.id}`) }));
    this.time.delayedCall(500, () => this.go({}));
  }

  /** «Примерить»: вещь на крупном Lumo до покупки (только в гардеробе; стили поля — сразу видно на карточке). */
  private tryOn(it: WardrobeItem) {
    if (this.tab !== 'wardrobe' || !this.figure) return;
    sfx.tap();
    const base = this.tryLook ?? currentLook();
    this.tryLook = { ...base, [it.slot]: it.id, ...(it.slot === 'outfit' ? { color: 0 } : {}) } as Look;
    this.figure.setLook(this.tryLook);
    this.figure.hop();
    this.showTryBar(tk(`item.${it.id}`), it);
  }

  /**
   * Плашка примерки — «картинка → название → кнопка с ценой» в один ряд: значок вещи, название и откуда она,
   * кнопка с ценой (или «где взять»), крестик. Шрифты не мельче 13 pt узкого экрана, поля 16 pt.
   */
  private showTryBar(name: string, it?: WardrobeItem) {
    this.tryBar?.destroy();
    const y = (this.figure?.y ?? 600) + 230;
    const bar = this.add.container(W / 2, y).setDepth(40);
    // На всю ширину и непрозрачная: ряд вкладок под ней не выглядывает по краям.
    const w = W - 40;
    const h = 150;
    const pad = SPACE.card;
    const g = this.add.graphics();
    g.fillStyle(0x0b0f27, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 34);
    g.lineStyle(3, C.primary, 0.8);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 34);
    bar.add(g);
    const close = new Button(this, w / 2 - pad - 42, 0, { w: 84, h: 84, icon: 'close', onClick: () => this.endTry() });
    let right = w / 2 - pad - 84 - SPACE.gap;
    let left = -w / 2 + pad;
    if (it) {
      bar.add(itemIcon(this, it.id, 110).setPosition(left + 55, 0));
      left += 110 + SPACE.gap;
    }
    let sub = '';
    if (it && it.source === 'coins') {
      const e = getEconomy();
      const cost = itemCost(e, it.id);
      const ok = canAfford(cost);
      const b = buttonRichLabel(new Button(this, 0, 0, { w: 220, h: 100, primary: ok, maxW: 340, onClick: () => this.buy(it) }), `${fmt(cost.amount)} ${cost.currency === 'light' ? '{light}' : '{coin}'}`, TYPE.number, ok);
      b.setX(right - b.buttonWidth / 2);
      right -= b.buttonWidth + SPACE.gap;
      bar.add(b);
    } else if (it) sub = t(`source_${it.source}` as 'source_village');
    const tw = right - left;
    const title = uiText(this, left, sub ? -24 : 0, t('try_on', { name }), { w: tw, lines: sub ? 1 : 2, size: TYPE.body, originX: 0, align: 'left' });
    bar.add(title);
    if (sub) bar.add(uiText(this, left, 30, sub, { w: tw, lines: 1, size: TYPE.caption, color: C.textDim, bold: false, originX: 0, align: 'left' }));
    bar.add(close);
    this.tryBar = bar;
    for (const c of this.partChips) c.setVisible(false);
  }


  private endTry() {
    this.tryLook = null;
    this.tryBar?.destroy();
    this.tryBar = undefined;
    for (const c of this.partChips) c.setVisible(true);
    this.figure?.setLook(currentLook());
  }

  // -------------------------------------------------------------------------
  // Наборы: карточка — Lumo в наборе, крупно «2 из 7», ряд значков вещей (есть — ярко, нет — тускло с замком),
  // кнопка по состоянию (setStatus): «Примерить» / «Надеть имеющиеся (2/7)» / «Надеть набор» / «Надето 2 из 7».
  // Тап по карточке — окно набора: все вещи, откуда взять недостающие, «Купить» там, где можно.

  private drawSets(area: { top: number; bottom: number }) {
    const cols = 2;
    const gap = 18;
    const cw = (W - 60 - gap) / cols;
    const ch = 430;
    const e = getEconomy();
    const c = this.scrollArea(area, Math.ceil(SETS.length / cols) * (ch + gap));
    SETS.forEach((s, i) => {
      const x = 30 + (i % cols) * (cw + gap) + cw / 2;
      const y = Math.floor(i / cols) * (ch + gap) + ch / 2;
      const card = this.add.container(x, y);
      const st = setStatus(e.wardrobe, s.id);
      const complete = st.have === st.total;
      const g = this.add.graphics();
      if (complete) {
        // Полный набор — мягкое свечение цветом набора.
        g.fillStyle(s.aura, 0.18);
        g.fillRoundedRect(-cw / 2 - 8, -ch / 2 - 8, cw + 16, ch + 16, 36);
      }
      g.fillStyle(C.card, 1);
      g.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 30);
      g.lineStyle(complete ? 6 : 3, s.aura, complete ? 1 : 0.6);
      g.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 30);
      card.add(g);
      // Тап по карточке (не по кнопке) — окно набора. Зона — под кнопкой, кнопка ловит касание первой.
      card.add(tapTarget(this.add.zone(0, 0, cw, ch), () => this.showSet(s.id)));
      const pad = SPACE.card;
      const look = { ...e.wardrobe.look, ...s.parts } as Look;
      card.add(createLumoFigure(this, 120, look, { animate: false }).setPosition(-cw / 2 + pad + 70, -ch / 2 + 150));
      const tx = -cw / 2 + pad + 150;
      const tw2 = cw / 2 - pad - tx;
      card.add(uiText(this, tx, -ch / 2 + 62, tk(`set.${s.id}`), { w: tw2, lines: 2, h: 76, size: 28, originX: 0, align: 'left' }));
      card.add(uiText(this, tx, -ch / 2 + 140, t('set_count', { n: st.have, total: st.total }), { w: tw2, lines: 1, size: 46, color: complete ? '#8ef0c8' : st.have ? C.text : C.textDim, originX: 0, align: 'left' }));
      // Ряд значков вещей набора.
      const n = st.items.length;
      const step = Math.min(64, (cw - 2 * pad) / n);
      const ix0 = -((n - 1) * step) / 2;
      const iy = -ch / 2 + 262;
      st.items.forEach((it, k) => {
        const ix = ix0 + k * step;
        const bg = this.add.graphics();
        bg.fillStyle(it.owned ? 0x2a3270 : 0x000000, it.owned ? 1 : 0.35);
        bg.fillCircle(ix, iy, step / 2 - 3);
        if (it.owned) {
          bg.lineStyle(3, s.aura, 0.9);
          bg.strokeCircle(ix, iy, step / 2 - 3);
        }
        card.add(bg);
        card.add(itemIcon(this, it.id, step - 12).setPosition(ix, iy).setAlpha(it.owned ? 1 : 0.32));
        if (!it.owned) {
          const lk = this.add.graphics().setPosition(ix + step * 0.22, iy + step * 0.2);
          drawIcon(lk, 'lock', step * 0.36, 0xc8cbe8);
          card.add(lk);
        }
      });
      const label =
        st.action === 'try' ? t('shop_try') : st.action === 'worn' ? t('set_worn_n', { n: st.have, total: st.total }) : st.action === 'wear-all' ? t('set_wear') : t('set_wear_owned', { n: st.have, total: st.total });
      const btn = new Button(this, 0, ch / 2 - pad - 40, {
        w: cw - 2 * pad,
        h: 80,
        label,
        fontSize: 30,
        primary: st.action === 'wear-owned' || st.action === 'wear-all',
        maxW: cw - 2 * pad,
        onClick: () => (st.action === 'try' ? this.trySet(s.id) : st.action === 'worn' ? this.showSet(s.id) : this.wearSet(s.id)),
      });
      btn.setName(`set:${s.id}`);
      card.add(btn);
      c.add(card);
    });
  }

  /** Окно набора: все вещи, у недостающих — откуда взять, «Купить» прямо здесь, где можно. */
  private showSet(id: string) {
    const s = setById(id);
    if (!s) return;
    sfx.tap();
    const e = getEconomy();
    const st = setStatus(e.wardrobe, id);
    const m = new Modal(this, { w: 900, accent: s.aura });
    m.title(tk(`set.${s.id}`));
    m.add(createLumoFigure(this, 150, { ...e.wardrobe.look, ...s.parts } as Look, { animate: true, withPet: true }), 180, 6);
    m.text(t('set_have', { n: st.have, total: st.total }), TYPE.body + 4, st.have === st.total ? '#8ef0c8' : C.text, 1, true);
    // Строка вещи: значок | название (во всю ширину) и под ним — «есть» или откуда взять; справа — «Купить», если за монеты.
    const rowH = 132;
    const list = this.add.container(0, 0);
    const w = m.inner;
    st.items.forEach((it, k) => {
      const y = -((st.items.length - 1) * rowH) / 2 + k * rowH;
      const item = itemById(it.id);
      const g = this.add.graphics();
      g.fillStyle(it.owned ? 0x2a3270 : 0x000000, it.owned ? 0.8 : 0.3);
      g.fillRoundedRect(-w / 2, y - rowH / 2 + 5, w, rowH - 10, 22);
      list.add(g);
      list.add(itemIcon(this, it.id, 72).setPosition(-w / 2 + 52, y).setAlpha(it.owned ? 1 : 0.45));
      const nx = -w / 2 + 104;
      let right = w / 2 - SPACE.card;
      let status = '';
      let statusColor = C.textDim;
      if (it.owned) {
        status = t(it.worn ? (WEAR_SLOTS.includes(item?.slot as Slot) ? 'shop_worn' : 'shop_selected') : 'store_owned');
        statusColor = '#8ef0c8';
      } else if (item?.source === 'coins') {
        const cost = itemCost(e, it.id);
        const ok = canAfford(cost);
        const b = buttonRichLabel(new Button(this, 0, y, { w: 180, h: 84, primary: ok, maxW: 320, onClick: () => (m.close(true), this.buy(item)) }), `${fmt(cost.amount)} ${cost.currency === 'light' ? '{light}' : '{coin}'}`, TYPE.body, ok);
        b.setX(right - b.buttonWidth / 2);
        right -= b.buttonWidth + SPACE.gap;
        list.add(b);
      } else status = t(`source_${item?.source ?? 'special'}` as 'source_village');
      const tw = right - nx;
      list.add(uiText(this, nx, status ? y - 22 : y, tk(`item.${it.id}`), { w: tw, lines: status ? 1 : 2, h: status ? undefined : rowH - 10, size: TYPE.caption + 6, color: it.owned ? C.text : C.textDim, originX: 0, align: 'left' }));
      if (status) list.add(uiText(this, nx, y + 26, status, { w: tw, lines: 1, size: TYPE.caption + 2, color: statusColor, bold: false, originX: 0, align: 'left' }));
    });
    m.add(list, st.items.length * rowH, SPACE.gap + 8);
    // Кнопки — друг под другом: на любом языке крупным шрифтом.
    if (st.action === 'wear-owned' || st.action === 'wear-all')
      m.buttons([new Button(this, 0, 0, { w: 520, h: 104, label: st.action === 'wear-all' ? t('set_wear') : t('set_wear_owned', { n: st.have, total: st.total }), fontSize: TYPE.body, primary: true, maxW: m.inner, onClick: () => (m.close(true), this.wearSet(id)) })]);
    m.buttons([new Button(this, 0, 0, { w: 520, h: 104, label: t('shop_try'), fontSize: TYPE.body, maxW: m.inner, onClick: () => (m.close(true), this.trySet(id)) })]);
    m.open();
  }

  private trySet(id: string) {
    const s = setById(id);
    if (!s || !this.figure) return;
    sfx.tap();
    this.tryLook = { ...currentLook(), ...s.parts } as Look;
    this.figure.setLook(this.tryLook);
    this.figure.wave();
    this.showTryBar(tk(`set.${s.id}`));
  }

  /** Надеть имеющиеся вещи набора: Lumo сразу меняется (подпрыгивает, искры), тост «Надето 2 из 7». */
  private wearSet(id: string) {
    const before = setStatus(getEconomy().wardrobe, id);
    const missing = equipSet(id);
    const have = before.total - missing.length;
    logEvent({ ev: 'set_wear', item: id, amount: have });
    sfx.win();
    this.endTry();
    const fig = this.figure;
    if (fig) {
      fig.setLook(currentLook());
      fig.hop();
      this.tweens.add({ targets: fig, scale: { from: fig.scale * 1.12, to: fig.scale }, duration: 380, ease: 'Back.out' });
      const s = setById(id);
      const ring = this.add.graphics().setDepth(HEAD_DEPTH + 1);
      ring.lineStyle(10, s?.aura ?? C.primary, 0.9);
      ring.strokeCircle(fig.x, fig.y - 60, 140);
      this.tweens.add({ targets: ring, alpha: 0, scale: 1.3, duration: 600, onComplete: () => ring.destroy() });
    }
    toast(this, missing.length ? t('set_worn_n', { n: have, total: before.total }) : t('set_worn'));
    this.time.delayedCall(900, () => this.go({}));
  }
}
