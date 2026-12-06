// «Деревня 2.0»: районы (Долина, Лесной квартал за мостом — с главой 2, Горный город — с главой 3), переключение
// свайпом или стрелками у названия. В районе 10 построек трёх уровней (восстановить за свет → улучшить за монеты →
// расцвет), 4 улицы (тропинка → гравий → брусчатка → мощёная с фонарями) и 24 слота украшений (режим «Украсить»).
// Сверху — валюты, уют (уровень деревни и награды) и ближайшая цель; снизу — Мастерская, Задания жителей, Украсить
// и сундук дня. Окна построек, улиц, украшений, уюта и заданий — src/ui/villagePanels.ts. Уровни деревня не блокирует.

import Phaser from 'phaser';
import { setMusicMood, sfx } from '../audio';
import { buildingLevel, coins, nextInDistrict, nextLevelCost, type Reward, type VillageObject } from '../core/economy';
import { decorPlaced, streetStep } from '../core/village';
import { DECOR_SLOTS, decorType, districtBuildings, STREETS_PER_DISTRICT, type DistrictId } from '../core/villageData';
import { t, tk } from '../i18n';
import { bloomGift, chestAvailable, cozy, districtOpen, getEconomy, questsToClaim, syncChallenges, wallet } from '../meta';
import { showBloomGift } from '../ui/bloomGift';
import { addBackground, Button, createLumo, drawIcon, layoutRow, text } from '../ui/draw';
import { addTabBar, addWallet, buttonRichLabel, drawLight, richText } from '../ui/meta';
import type { Modal } from '../ui/Modal';
import { currentLook } from '../ui/skins';
import { uiText } from '../ui/UIText';
import { drawBuilding, drawDecor, drawStreet, type BuildingView } from '../ui/village';
import * as P from '../ui/villagePanels';
import { BRIDGE_X, drawCrossing, drawRiver, RIVER_HW_BRIDGE, riverShape } from '../ui/villageRiver';
import { currentView, edgeRows, stretchLayout } from '../ui/viewport';
import { gestureOf, type Box } from '../ui/gesture';

/** Какая постройка района — мост через реку: долина — мост (5-я), лес — мост-качели (9-я). */
const BRIDGE_INDEX: Partial<Record<DistrictId, number>> = { valley: 4, forest: 8 };
import { C, H, W } from '../ui/theme';
import { MODAL_MAX_W, PT, SPACE, TYPE } from '../ui/typo';

// Шапка деревни: поля 24 pt, квадрат бонусов 44 pt, полоса уюта, сундучок наград уюта, плашка цели ≤ 88 % экрана.
const EDGE = SPACE.pad;
const ARROW_W = 96;
const HINT = Math.ceil(44 * PT * (360 / 390));
const BAR_H = 64;
const CHEST = 104;
const GOAL_H = 100;
const GOAL_W = MODAL_MAX_W;

/** Ряды шапки сверху вниз (центры) и её нижний край — между рядами не меньше 12 pt. */
export function villageHeaderRows(topY: number) {
  const title = topY;
  const wallet = title + 45 + SPACE.gap + HINT / 2;
  // Сундучок выступает над полосой на 14 — учитываем его верх.
  const cozy = wallet + HINT / 2 + SPACE.gap + CHEST / 2 + 14;
  const goal = cozy + Math.max(BAR_H / 2, CHEST / 2 - 14) + SPACE.gap + GOAL_H / 2;
  return { title, wallet, cozy, goal, bottom: goal + GOAL_H / 2 };
}

/** Кнопка цели не шире 88 % экрана. */
function fitGoal(b: Button) {
  if (b.buttonWidth > GOAL_W) b.setScale(GOAL_W / b.buttonWidth);
  return b;
}

/** Название постройки и тексты — по ключам i18n. */
export const buildingName = (id: string) => tk(`building.${id}.name`);
export const bonusText = (id: string, n: number) => tk(`bonus.${id}`, { n });
export const districtName = (d: DistrictId) => tk(`district.${d}`);
/** Текст закрытого района: когда он откроется. */
const lockedText = (d: DistrictId) => t(d === 'mountain' ? 'district_locked_mountain' : 'district_locked_forest');

type Spot = { x: number; f: number; s: number };

/** Прямоугольник раскладки карты (для проверки перекрытий в ?audit=1): рисунок постройки, подпись/ценник, слот, знак улицы, Lumo. */
export type LayoutBox = Box & { kind: 'art' | 'label' | 'slot' | 'street' | 'walker'; owner: number; id: string; road?: boolean };

/**
 * Где стоят постройки (x, доля высоты свободной области, масштаб) — по порядку восстановления. Подобраны так, чтобы на
 * 375x667, 390x844 и 430x932 подписи и ценники не попадали под соседние постройки (лопасти мельницы — под ценник
 * маяка), а слоты украшений и знаки улиц — ни на что (проверка — i18n-check, `villageOverlaps` в src/debug/audit.ts).
 */
const LAYOUT: Record<DistrictId, Spot[]> = {
  // колодец, пекарня, мастерская, мельница, мост, сад, часовня, площадь, дом Lumo, маяк
  valley: [
    { x: 420, f: 1.01, s: 0.77 },
    { x: 170, f: 0.81, s: 0.74 },
    { x: 940, f: 0.8, s: 0.61 },
    { x: 770, f: 0.41, s: 0.63 },
    { x: 540, f: 0.58, s: 0.85 },
    { x: 660, f: 0.84, s: 0.61 },
    { x: 220, f: 0.15, s: 0.78 },
    { x: 260, f: 0.38, s: 0.76 },
    { x: 575, f: 0.18, s: 0.78 },
    { x: 950, f: 0.18, s: 0.63 },
  ],
  // травница, обсерватория, совиная почта, грибная ферма, лесопилка, мастерская фонарей, чайная, лесник, мост-качели, озеро
  forest: [
    { x: 230, f: 0.955, s: 0.55 },
    { x: 910, f: 0.17, s: 0.7 },
    { x: 870, f: 0.81, s: 0.72 },
    { x: 210, f: 0.705, s: 0.6 },
    { x: 810, f: 0.41, s: 0.56 },
    { x: 250, f: 0.43, s: 0.74 },
    { x: 565, f: 0.89, s: 0.59 },
    { x: 190, f: 0.15, s: 0.76 },
    { x: 540, f: 0.58, s: 0.85 },
    { x: 575, f: 0.2, s: 0.8 },
  ],
  // шахта, кузница, канатная дорога, хрустальная пещера, козья ферма, колокольня, источники, каменный мост, храм, маяк
  mountain: [
    { x: 400, f: 0.995, s: 0.44 },
    { x: 210, f: 0.81, s: 0.48 },
    { x: 860, f: 0.88, s: 0.49 },
    { x: 850, f: 0.382, s: 0.5 },
    { x: 860, f: 0.655, s: 0.51 },
    { x: 180, f: 0.13, s: 0.54 },
    { x: 220, f: 0.355, s: 0.5 },
    { x: 220, f: 0.58, s: 0.47 },
    { x: 540, f: 0.19, s: 0.54 },
    { x: 890, f: 0.16, s: 0.52 },
  ],
};

/** 24 слота украшений района (x, доля высоты): между постройками, у тропинок и по краям — не на постройках и подписях. */
const VALLEY_SLOTS: [number, number][] = [
  [70, 0.24], [380, 0.24], [770, 0.21], [1050, 0.56], [410, 0.46], [910, 0.37],
  [60, 0.44], [410, 0.62], [670, 0.62], [1000, 0.46], [120, 0.48], [380, 0.71],
  [780, 0.66], [940, 0.65], [40, 0.89], [380, 0.81], [720, 0.73], [1050, 0.88],
  [120, 1.03], [230, 1.04], [650, 0.73], [950, 1.04], [1010, 1.03], [1000, 0.65],
];
const SLOTS: Record<DistrictId, [number, number][]> = {
  valley: VALLEY_SLOTS,
  forest: [
    [50, 0.24], [30, 0.33], [760, 0.26], [1030, 0.26], [660, 0.47], [940, 0.47],
    [30, 0.43], [420, 0.62], [660, 0.62], [1000, 0.44], [60, 0.79], [410, 0.71],
    [710, 0.67], [1030, 0.67], [40, 0.88], [350, 0.83], [660, 0.71], [1030, 0.84],
    [40, 1.03], [420, 1.04], [420, 0.95], [950, 1.04], [1000, 1.03], [1050, 1.01],
  ],
  mountain: [
    [40, 0.12], [325, 0.12], [715, 0.12], [355, 0.24], [70, 0.25], [1045, 0.31],
    [670, 0.35], [40, 0.43], [445, 0.5], [730, 0.5], [970, 0.5], [475, 0.63],
    [70, 0.65], [685, 0.65], [1045, 0.69], [370, 0.73], [40, 0.88], [325, 0.88],
    [610, 0.88], [1045, 0.88], [40, 1.05], [265, 1.07], [690, 1.14], [1045, 1.07],
  ],
};

/** Где на каждой улице табличка в режиме «Украсить»: доля длины отрезка и сдвиг вбок от тропинки. */
const STREET_SIGN: Record<DistrictId, [number, number][]> = {
  valley: [[0.14, 120], [0.19, -50], [0.75, 0], [0.5, 0]],
  forest: [[0.17, 0], [0.8, 0], [0.75, 0], [0.52, 0]],
  mountain: [[0.45, 70], [0.25, 0], [0.75, 0], [0.25, 0]],
};

/** Масштаб построек и украшений по высоте свободной области (на коротких экранах — помельче, без наложений). */
const mapScale = (h: number) => Phaser.Math.Clamp(h / 1100, 0.8, 1.25);

const DISTRICT_ORDER: DistrictId[] = ['valley', 'forest', 'mountain'];

/** Палитра земли района. */
const GROUND: Record<DistrictId, { far: number; near: number; water: number; ripple: number; tree: number }> = {
  valley: { far: 0x0d1a1a, near: 0x112220, water: 0x173a66, ripple: 0x5a9ad6, tree: 0x08110f },
  forest: { far: 0x0a1712, near: 0x0e1f17, water: 0x0f4a52, ripple: 0x5ad6c8, tree: 0x050d09 },
  mountain: { far: 0x1e2540, near: 0x2c3654, water: 0x1a2a4a, ripple: 0x6a8ad6, tree: 0x16302c },
};

export class VillageScene extends Phaser.Scene implements P.VillageHost {
  district: DistrictId = 'valley';
  editMode = false;
  /** Гуляющий Lumo (последний нарисованный) — чтобы при перерисовке карты продолжить с того же места. */
  private walker: Phaser.GameObjects.Container | null = null;
  modal?: Modal;
  private wallet!: { refresh: () => void };
  private header!: Phaser.GameObjects.Container;
  private map!: Phaser.GameObjects.Container;
  private labels!: Phaser.GameObjects.Container;
  private bottom: Button[] = [];
  private rowY = 0;
  private goalY = 275;
  /** Свободная область для построек (между шапкой и нижним рядом кнопок). */
  private yTop = 430;
  private rows = villageHeaderRows(0);
  private yBot = 1450;
  private swipe: { x: number; y: number; t: number } | null = null;
  /** Режим «Украсить»: выбранный участок (постройка, к которой ближе всего слоты) — его слоты подсвечены. */
  plot: number | null = null;
  /** Раскладка карты района (прямоугольники) — для проверки перекрытий. */
  boxes: LayoutBox[] = [];
  /** Подписи построек, которые можно пересобрать уже (relaxLabels). */
  private labelRefits: { owner: number; entry: LayoutBox; refit: (w: number, lines: number, dx: number) => void }[] = [];

  constructor() {
    super('Village');
  }

  init(data: { district?: DistrictId; panel?: 'quests' | 'cozy' }) {
    this.district = data?.district && districtOpen(data.district) ? data.district : this.district;
    this.editMode = false;
    this.plot = null;
    this.registry.set('villagePanel', data?.panel ?? null);
  }

  create() {
    this.walker = null;
    const bounds = stretchLayout(this);
    // В деревне музыка теплее; уходя — снова ночь.
    setMusicMood('warm');
    this.events.once('shutdown', () => setMusicMood('night'));
    addBackground(this, { evening: true, dust: false });
    this.cameras.main.fadeIn(200, 11, 15, 39);
    this.modal = undefined;
    // Награды испытаний, пройденных раньше (старое сохранение, другое устройство).
    syncChallenges();
    const { topY, rowY } = edgeRows(bounds);
    this.rowY = rowY;
    // Шапка — 4 ряда по общему стеку (отступ между рядами ≥ 12 pt): район со стрелками; валюты и бонусы;
    // полоса уюта с сундучком; плашка ближайшей цели. Карта начинается под шапкой.
    this.rows = villageHeaderRows(topY);
    this.yTop = this.rows.bottom + 30;
    this.yBot = rowY - 300;
    this.goalY = this.rows.goal;
    this.header = this.add.container(0, 0).setDepth(22);
    this.drawHeaderBack();
    this.wallet = addWallet(this, W / 2, this.rows.wallet);
    this.drawMap(0);
    this.drawHeader();
    this.drawBottom();
    addTabBar(this, 'Village', rowY + 40, (k) => this.go(k));
    this.setupSwipe();
    const panel = this.registry.get('villagePanel');
    if (panel === 'quests') this.time.delayedCall(250, () => P.showQuests(this));
    else if (panel === 'cozy') this.time.delayedCall(250, () => P.showCozy(this));
  }

  // -------------------------------------------------------------------------
  // VillageHost — для окон

  /** Перерисовать всё после покупки (карта, шапка, кнопки). */
  refresh() {
    this.wallet.refresh();
    this.drawMap(0);
    this.drawHeader();
    this.drawBottom();
  }

  closeModal() {
    this.modal?.close(true);
    this.modal = undefined;
  }

  // -------------------------------------------------------------------------
  // Шапка: район со стрелками, уют, бонусы, ближайшая цель

  /** Подложка шапки: сплошная сверху, мягкий край снизу — постройки под шапкой не видны (как на карте мира). */
  private drawHeaderBack() {
    const view = currentView(this);
    const bottom = this.rows.bottom + SPACE.gap;
    const g = this.add.graphics().setDepth(20.5);
    g.fillStyle(0x0b0f27, 0.94);
    g.fillRect(view.x - 10, view.y - 10, view.w + 20, bottom - view.y + 10);
    for (let i = 0; i < 12; i++) {
      g.fillStyle(0x0b0f27, 0.94 * (1 - (i + 1) / 13));
      g.fillRect(view.x - 10, bottom + i * 8, view.w + 20, 8);
    }
    // Тапы по подложке не проходят на карту.
    this.add.zone(W / 2, (view.y + bottom) / 2, view.w + 20, bottom - view.y).setDepth(20.5).setInteractive();
  }

  private drawHeader() {
    const h = this.header;
    h.removeAll(true);
    const r = this.rows;
    // Ряд 1: стрелки районов по краям, название района по центру.
    const y = r.title;
    const title = text(this, W / 2, y, districtName(this.district), 56, C.text, true, { w: W - 2 * (EDGE + ARROW_W + SPACE.gap) }).setShadow(0, 0, '#ffc65c', 20, true, true);
    h.add(title);
    const idx = DISTRICT_ORDER.indexOf(this.district);
    if (idx > 0) h.add(new Button(this, EDGE + ARROW_W / 2, y, { w: ARROW_W, h: 90, icon: 'arrowLeft', onClick: () => this.switchDistrict(-1) }));
    if (idx < DISTRICT_ORDER.length - 1) {
      const nextOpen = districtOpen(DISTRICT_ORDER[idx + 1]);
      const b = new Button(this, W - EDGE - ARROW_W / 2, y, { w: ARROW_W, h: 90, icon: 'arrowRight', onClick: () => this.switchDistrict(1) });
      if (!nextOpen) b.setAlpha(0.6);
      h.add(b);
    }
    // Ряд 2: валюты по центру (addWallet), справа — квадрат «бонусы деревни» 44 pt.
    h.add(new Button(this, W - EDGE - HINT / 2, r.wallet, { w: HINT, h: HINT, icon: 'bulb', onClick: () => this.showBonuses() }));
    // Ряд 3: полоса уюта на всю ширину (поля 24 pt): сердце и «Уют · ур. N» слева, «27/30» справа — внутри полосы;
    // сундучок наград уюта прицеплен к правому концу и выступает над полосой, «!» — когда награда ждёт.
    const cz = cozy();
    const cy = r.cozy;
    const x0 = EDGE;
    const x1 = W - EDGE - CHEST / 2;
    const bw = x1 - x0;
    const bar = this.add.graphics();
    bar.fillStyle(0x000000, 0.5);
    bar.fillRoundedRect(x0, cy - BAR_H / 2, bw, BAR_H, BAR_H / 2);
    bar.fillStyle(0xff8fb8, 0.85);
    bar.fillRoundedRect(x0, cy - BAR_H / 2, Math.max(BAR_H, (bw * cz.into) / cz.step), BAR_H, BAR_H / 2);
    const hg = this.add.graphics();
    drawIcon(hg, 'heart', 40, 0xffffff);
    hg.setPosition(x0 + 40, cy);
    const valW = 150;
    const label = uiText(this, x0 + 74, cy, t('cozy_level', { n: cz.level }), { w: bw - 74 - valW - CHEST / 2 - 20, lines: 1, size: TYPE.body - 4, color: '#ffffff', bold: true, originX: 0, align: 'left' }).setShadow(0, 2, '#000000', 4, true, true);
    const val = uiText(this, x1 - CHEST / 2 - 14 - valW / 2, cy, `${cz.into}/${cz.step}`, { w: valW, lines: 1, size: TYPE.body - 4, color: '#ffffff', bold: true }).setShadow(0, 2, '#000000', 4, true, true);
    const zone = this.add.zone(W / 2, cy, W - 2 * EDGE, BAR_H + 30).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => P.showCozy(this));
    h.add([bar, hg, label, val, zone]);
    const chest = new Button(this, x1, cy - 14, { w: CHEST, h: CHEST, icon: 'chest', primary: cz.pending > 0, onClick: () => P.showCozy(this) });
    h.add(chest);
    if (cz.pending) {
      // Бейдж «!» — часть кнопки-сундучка (в её правом верхнем углу).
      const badge = this.add.container(chest.buttonWidth / 2 - 16, -CHEST / 2 + 16);
      const bb = this.add.graphics();
      bb.fillStyle(0xd04a5e, 1);
      bb.fillCircle(0, 0, 22);
      bb.lineStyle(3, 0xffffff, 1);
      bb.strokeCircle(0, 0, 22);
      badge.add([bb, text(this, 0, 0, '!', 32, '#ffffff', true)]);
      chest.add(badge);
      this.tweens.add({ targets: chest, scale: 1.08, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    this.drawGoal();
  }

  /** Ближайшая цель района: восстановить следующую постройку, иначе — самое дешёвое улучшение. */
  private drawGoal() {
    const y = this.goalY;
    const g = this.add.container(0, 0);
    this.header.add(g);
    const d = this.district;
    if (!districtOpen(d)) {
      g.add(text(this, W / 2, y, lockedText(d), 34, C.textDim, true, { w: W - 120, lines: 2 }));
      return;
    }
    const e = getEconomy();
    const next = nextInDistrict(e, d);
    const { light } = wallet();
    // Не хватает — та же плашка, приглушённая, с «Не хватает N».
    const pill = (str: string, onTap: () => void) => {
      const label = richText(this, W / 2, y, str, TYPE.body - 6, C.textDim, true, GOAL_W - 80);
      const w = Math.min(GOAL_W, label.width * label.scaleX + 80);
      const bg = this.add.graphics();
      bg.fillStyle(0x2a2440, 0.9);
      bg.fillRoundedRect(W / 2 - w / 2, y - GOAL_H / 2, w, GOAL_H, GOAL_H / 2);
      bg.lineStyle(3, 0xffb84d, 0.35);
      bg.strokeRoundedRect(W / 2 - w / 2, y - GOAL_H / 2, w, GOAL_H, GOAL_H / 2);
      const z = this.add.zone(W / 2, y, w, GOAL_H).setInteractive({ useHandCursor: true });
      z.on('pointerup', onTap);
      g.add([bg, label, z]);
    };
    // Награда испытания: расцвет постройки на выбор — главная цель, пока не выбран; нет постройки на 2-м
    // уровне — подсказка вместо цели «не хватает» (подарок ждёт).
    const gift = bloomGift();
    const openGift = () => {
      this.closeModal();
      showBloomGift(this, { track: (m) => (this.modal = m), onBloom: () => this.refresh() });
    };
    if (gift.pending && gift.candidates.length) {
      const b = new Button(this, W / 2, y, { w: 720, h: GOAL_H, maxW: GOAL_W, icon: 'gift', label: t('bloom_gift_goal'), primary: true, fontSize: TYPE.body - 6, onClick: openGift });
      this.tweens.add({ targets: b, scale: 1.04, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      g.add(b);
      return;
    }
    const waitPill = () => gift.pending > 0 && (pill(t('bloom_gift_wait_short'), openGift), true);
    if (next) {
      const v = next;
      if (light >= v.cost) g.add(fitGoal(buttonRichLabel(new Button(this, W / 2, y, { w: 720, h: GOAL_H, primary: true, onClick: () => this.showBuilding(v) }), t('village_goal_restore', { name: buildingName(v.id), n: v.cost }), TYPE.body - 6)));
      else if (!waitPill()) pill(t('village_goal_more', { name: buildingName(v.id), n: v.cost - light }), () => this.showBuilding(v));
      return;
    }
    // Всё восстановлено — самое дешёвое следующее улучшение.
    const ups = districtBuildings(d)
      .map((b) => ({ b, c: nextLevelCost(e, b.id) }))
      .filter((x) => x.c)
      .sort((a, z) => a.c!.coins - z.c!.coins);
    if (!ups.length) {
      g.add(text(this, W / 2, y, t('village_bloom_all'), 38, '#ffd36b', true, { w: W - 100, lines: 2 }));
      return;
    }
    const { b, c } = ups[0];
    const obj: VillageObject = { id: b.id, cost: 0, reward: b.reward };
    const have = coins(e);
    if (have >= c!.coins && light >= c!.light) g.add(fitGoal(buttonRichLabel(new Button(this, W / 2, y, { w: 720, h: GOAL_H, primary: true, onClick: () => this.showBuilding(obj) }), t('village_goal_upgrade', { name: buildingName(b.id), n: c!.coins }), TYPE.body - 6)));
    else if (!waitPill()) pill(t('village_goal_upgrade_more', { name: buildingName(b.id), n: Math.max(0, c!.coins - have) }), () => this.showBuilding(obj));
  }

  // -------------------------------------------------------------------------
  // Нижний ряд: Мастерская, Задания (с числом готовых), Украсить / Готово, сундук дня

  private drawBottom() {
    for (const b of this.bottom) b.destroy();
    const y = this.rowY - 150;
    const open = districtOpen(this.district);
    const ready = questsToClaim();
    const quests = new Button(this, 0, y, { w: 290, h: 110, icon: 'scroll', label: t('quests_title_short'), fontSize: 36, onClick: () => P.showQuests(this) });
    if (ready) {
      const badge = this.add.container(quests.buttonWidth / 2 - 14, -44);
      const bg = this.add.graphics();
      bg.fillStyle(0xd04a5e, 1);
      bg.fillCircle(0, 0, 24);
      badge.add([bg, text(this, 0, -1, String(ready), 28, '#ffffff', true)]);
      quests.add(badge);
      this.tweens.add({ targets: badge, scale: 1.15, duration: 500, yoyo: true, repeat: -1 });
    }
    const row: Button[] = [new Button(this, 0, y, { w: 290, h: 110, icon: 'hammer', label: t('village_workshop'), fontSize: 36, onClick: () => this.go('Workshop') }), quests];
    if (open) {
      row.push(
        new Button(this, 0, y, {
          w: 270,
          h: 110,
          icon: this.editMode ? undefined : 'brush',
          label: this.editMode ? t('decor_done') : t('decor_mode'),
          primary: this.editMode,
          fontSize: 36,
          onClick: () => this.toggleEdit(),
        }),
      );
    }
    if (chestAvailable()) {
      const chest = new Button(this, 0, y, { w: 110, h: 110, icon: 'chest', primary: true, onClick: () => P.openChest(this) });
      this.tweens.add({ targets: chest, angle: { from: -4, to: 4 }, duration: 260, yoyo: true, repeat: -1, repeatDelay: 1400 });
      row.push(chest);
    }
    row.forEach((b) => b.setDepth(21));
    // Одинаковые отступы между кнопками (≥ 8 pt) и от краёв (≥ 16 pt); не влезает — ряд целиком уменьшается.
    layoutRow(row, W / 2, Math.ceil(8 * PT), W - 2 * Math.ceil(16 * PT));
    this.bottom = row;
  }

  private toggleEdit() {
    sfx.tap();
    this.editMode = !this.editMode;
    this.plot = null;
    this.drawMap(0);
    this.drawBottom();
  }

  // -------------------------------------------------------------------------
  // Районы: переключение свайпом и стрелками

  private setupSwipe() {
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.modal || p.worldY < this.yTop - 120 || p.worldY > this.yBot + 140) return;
      this.swipe = { x: p.worldX, y: p.worldY, t: this.time.now };
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      const s = this.swipe;
      this.swipe = null;
      if (!s || this.modal) return;
      const g = gestureOf(s, { x: p.worldX, y: p.worldY }, this.time.now - s.t);
      if (g === 'swipe-left' || g === 'swipe-right') return this.switchDistrict(g === 'swipe-left' ? 1 : -1);
      // «Украсить»: тап по пустой земле — подсветить слоты ближайшего участка.
      if (g === 'tap' && this.editMode && !over.length && districtOpen(this.district)) this.selectPlot(this.nearestBuilding(p.worldX, p.worldY));
    });
  }

  /**
   * Касание было свайпом/сдвигом, а не тапом. Точка касания (downX/downY) — в координатах экрана, отпускания
   * (worldX/worldY) — мира: сравниваем в мире (на телефоне камера уменьшает раскладку примерно втрое).
   */
  private wasSwipe(p: Phaser.Input.Pointer) {
    const down = this.cameras.main.getWorldPoint(p.downX, p.downY);
    return gestureOf(down, { x: p.worldX, y: p.worldY }, p.upTime - p.downTime) !== 'tap';
  }

  /** Тап по постройке или её подписи: окно постройки (в режиме «Украсить» — слоты её участка). */
  private tapBuilding(p: Phaser.Input.Pointer, i: number, open: boolean) {
    if (this.wasSwipe(p) || this.modal) return;
    if (!open) return this.lockedTap();
    if (this.editMode) return this.selectPlot(i);
    sfx.tap();
    const id = districtBuildings(this.district)[i].id;
    this.showBuilding({ id, cost: P.restoreCostOf(id), reward: districtBuildings(this.district)[i].reward });
  }

  /** Постройка, к которой ближе всего точка (по центру рисунка). */
  private nearestBuilding(x: number, y: number) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < LAYOUT[this.district].length; i++) {
      const sp = this.spot(i);
      const d = Math.hypot(sp.x - x, sp.y - 70 - y);
      if (d < bestD) (best = i), (bestD = d);
    }
    return best;
  }

  /** Участок слота — ближайшая постройка. */
  slotPlot(s: number) {
    const p = this.slotPos(s);
    return this.nearestBuilding(p.x, p.y);
  }

  /** Подсветить слоты участка (повторный тап — снять подсветку). */
  selectPlot(i: number) {
    sfx.tap();
    this.plot = this.plot === i ? null : i;
    this.drawMap(0);
  }

  switchDistrict(dir: -1 | 1) {
    const i = DISTRICT_ORDER.indexOf(this.district) + dir;
    if (i < 0 || i >= DISTRICT_ORDER.length) return;
    sfx.tap();
    this.district = DISTRICT_ORDER[i];
    this.editMode = false;
    this.plot = null;
    this.drawMap(dir);
    this.drawHeader();
    this.drawBottom();
  }

  // -------------------------------------------------------------------------
  // Карта района

  private spot(i: number) {
    const l = LAYOUT[this.district][i];
    const k = mapScale(this.yBot - this.yTop);
    // Мост (5-я постройка долины и леса) стоит поперёк реки: точка постройки — ближний конец на южном берегу.
    if (this.isBridge(i)) return { x: BRIDGE_X, y: this.riverCY() + RIVER_HW_BRIDGE + 16, s: 1 };
    return { x: l.x, y: this.yTop + (this.yBot - this.yTop) * l.f, s: l.s * k };
  }

  private isBridge(i: number) {
    return this.hasRiver() && BRIDGE_INDEX[this.district] === i;
  }

  /** Река есть в долине и в лесу (в Горном городе — нет). */
  private hasRiver() {
    return this.district !== 'mountain';
  }

  /** Середина реки у моста. */
  private riverCY() {
    return this.yTop + (this.yBot - this.yTop) * 0.55;
  }

  /** Длина моста — от берега до берега. */
  private bridgeLen() {
    return 2 * RIVER_HW_BRIDGE + 32;
  }

  private slotPos(i: number) {
    const [x, f] = SLOTS[this.district][i];
    const k = mapScale(this.yBot - this.yTop);
    return { x, y: this.yTop + (this.yBot - this.yTop) * f, s: 0.8 * k };
  }

  /** Точки тропинки снизу вверх; 4 улицы — 4 отрезка. */
  private streetPoints(): Phaser.Math.Vector2[][] {
    const V = Phaser.Math.Vector2;
    const at = (x: number, f: number) => new V(x, this.yTop + (this.yBot - this.yTop) * f);
    // Через реку тропинка идёт прямо по мосту: от ближнего конца к дальнему. В Горном городе реки нет —
    // тропа петляет вверх между постройками к храму.
    const near = this.riverCY() + RIVER_HW_BRIDGE + 16;
    const far = near - this.bridgeLen();
    const pts = this.hasRiver()
      ? [new V(545, this.yBot + 80), at(500, 0.83).add(new V(0, 20)), new V(BRIDGE_X, near + 40), new V(BRIDGE_X, far - 30), at(520, 0.41).add(new V(0, 20)), at(545, 0.2).add(new V(0, 30))]
      : [new V(560, this.yBot + 80), at(520, 0.9), at(560, 0.68), at(520, 0.47), at(540, 0.29)];
    const all = new Phaser.Curves.Spline(pts).getPoints(80);
    const n = all.length - 1;
    return Array.from({ length: STREETS_PER_DISTRICT }, (_, k) => all.slice(Math.round((k * n) / 4), Math.round(((k + 1) * n) / 4) + 1));
  }

  private drawMap(dir: number) {
    const old = this.map;
    const oldLabels = this.labels;
    this.map = this.add.container(0, 0).setDepth(5);
    this.labels = this.add.container(0, 0).setDepth(30);
    this.boxes = [];
    this.labelRefits = [];
    const d = this.district;
    const open = districtOpen(d);
    this.drawGround(d);
    const e = getEconomy();
    // Улицы.
    const sg = this.add.graphics();
    this.map.add(sg);
    this.streetPoints().forEach((pts, i) => {
      const step = open ? streetStep(e, d, i) : 0;
      const res = drawStreet(sg, pts, step as 0 | 1 | 2 | 3, 44, d === 'mountain' ? 'snow' : 'green');
      for (const l of res.lamps) this.map.add(this.add.image(l.x, l.y - 40, 'glow').setTint(0xffd27a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.9).setAlpha(0.55));
      if (this.editMode && open) {
        const [f, dx] = STREET_SIGN[d][i];
        const p = pts[Math.floor(pts.length * f)];
        this.streetMarker(new Phaser.Math.Vector2(p.x + dx, p.y), i, step);
      }
    });
    // Река поверх тропинки (под мостом тропинки не видно), на всю видимую ширину — за края экрана.
    if (this.hasRiver()) {
      const view = currentView(this);
      const rg = this.add.graphics();
      this.map.add(rg);
      const glints = drawRiver(this, rg, this.riverCY(), Math.min(-40, view.x - 60), Math.max(W + 40, view.x + view.w + 60), GROUND[d]);
      for (const img of glints) this.map.add(img);
    }
    // Постройки, украшения — по глубине (ниже на экране — ближе).
    const items: { y: number; obj: Phaser.GameObjects.GameObject }[] = [];
    districtBuildings(d).forEach((b, i) => items.push({ y: this.spot(i).y, obj: this.drawBuildingAt(b.id, i, open) }));
    if (open) {
      for (let s = 0; s < DECOR_SLOTS; s++) {
        const v = decorPlaced(e, d, s);
        const p = this.slotPos(s);
        if (v >= 0) {
          const art = drawDecor(this, decorType(s, d), v);
          const c = this.add.container(p.x, p.y, art.objects).setScale(p.s);
          for (const l of art.lights ?? []) c.add(this.add.image(l.x, l.y, 'glow').setTint(0xffc65c).setBlendMode(Phaser.BlendModes.ADD).setScale(l.r / 30).setAlpha(0.6));
          items.push({ y: p.y, obj: c });
        }
        if (this.editMode) this.slotMarker(s, p, v >= 0);
      }
      // Слоты украшений уже на месте (в режиме «Украсить» — маркеры): подписи не должны их закрывать.
      this.relaxLabels();
      {
        items.push({ y: this.spot(0).y + 30, obj: this.addWalker(this.editMode) });
        // Где гуляет Lumo (с питомцем): x от 520 до 900. В режиме «Украсить» он уходит — не мешает слотам и знакам улиц.
        const wy = this.spot(0).y + 30;
        if (!this.editMode) this.boxes.push({ kind: 'walker', owner: -1, id: 'lumo', x: 500, y: wy - 120, w: 420, h: 130 });
      }
    } else {
      this.lockedPlaque(d);
    }
    items.sort((a, b) => a.y - b.y).forEach((x) => this.map.add(x.obj));
    // Сдвиг при смене района.
    if (old) {
      if (dir) {
        this.map.x = dir * W;
        this.labels.x = dir * W;
        this.tweens.add({ targets: [this.map, this.labels], x: 0, duration: 320, ease: 'Cubic.out' });
        this.tweens.add({ targets: [old, oldLabels], x: -dir * W, alpha: 0, duration: 320, ease: 'Cubic.out', onComplete: () => (old.destroy(), oldLabels.destroy()) });
      } else {
        old.destroy();
        oldLabels.destroy();
      }
    }
  }

  private drawGround(d: DistrictId) {
    const pal = GROUND[d];
    const g = this.add.graphics();
    this.map.add(g);
    const top = this.yTop - 260;
    g.fillStyle(pal.far, 1);
    g.fillEllipse(540, top + 260, 1500, 420);
    g.fillRect(-200, top + 260, 1480, H * 2);
    g.fillStyle(pal.near, 1);
    g.fillEllipse(540, (top + this.yBot) / 2 + 200, 1600, this.yBot - top + 400);
    if (d === 'mountain') this.drawMountainGround(g, top);
    // Река рисуется в drawMap (поверх тропинки). Ели по краям (в лесу — гуще и выше), не в русле.
    const river = this.hasRiver() ? riverShape(this.riverCY()) : null;
    const inRiver = (x: number, y: number) => !!river && y > river.y(x) - river.hw(x) - 8 && y < river.y(x) + river.hw(x) + 18;
    const rnd = new Phaser.Math.RandomDataGenerator([`village-${d}`]);
    const n = d === 'forest' ? 30 : 18;
    for (let i = 0; i < n; i++) {
      const x = i % 2 ? rnd.between(1000, 1070) : rnd.between(10, 70);
      const y = rnd.between(top + 200, this.yBot + 60);
      const s = rnd.realInRange(0.6, 1) * (d === 'forest' ? 1.25 : 1);
      if (inRiver(x, y)) continue;
      g.fillStyle(pal.tree, 1);
      g.fillTriangle(x - 36 * s, y, x + 36 * s, y, x, y - 100 * s);
      g.fillTriangle(x - 28 * s, y - 40 * s, x + 28 * s, y - 40 * s, x, y - 128 * s);
      if (d === 'mountain') {
        // Снег на ветках.
        g.fillStyle(0xdfe8f8, 0.85);
        g.fillTriangle(x - 12 * s, y - 92 * s, x + 12 * s, y - 92 * s, x, y - 128 * s);
        g.fillTriangle(x - 14 * s, y - 58 * s, x + 14 * s, y - 58 * s, x, y - 84 * s);
        g.fillEllipse(x - 20 * s, y - 2, 26 * s, 8 * s);
      }
    }
    if (d === 'forest') {
      // Светящиеся грибы и мох по краям.
      for (let i = 0; i < 14; i++) {
        const x = i % 2 ? rnd.between(960, 1050) : rnd.between(30, 120);
        const y = rnd.between(this.yTop, this.yBot + 40);
        if (inRiver(x, y)) continue;
        g.fillStyle(0x3a2a40, 1);
        g.fillRect(x - 2, y - 10, 4, 10);
        g.fillStyle(0x5ad6c8, 0.8);
        g.fillEllipse(x, y - 11, 16, 8);
        this.map.add(this.add.image(x, y - 10, 'glow').setTint(0x5ad6c8).setBlendMode(Phaser.BlendModes.ADD).setScale(0.35).setAlpha(0.5));
      }
    }
  }

  /** Горный город: снежные вершины на горизонте, сугробы и снежинки на земле. */
  private drawMountainGround(g: Phaser.GameObjects.Graphics, top: number) {
    const base = top + 280;
    // Дальний хребет и ближние вершины со снежными шапками.
    g.fillStyle(0x161c34, 1);
    for (const [x, w, h] of [[-40, 380, 250], [300, 420, 300], [700, 460, 270], [1080, 420, 290]] as const) g.fillTriangle(x - w / 2, base, x + w / 2, base, x, base - h);
    g.fillStyle(0x222a48, 1);
    for (const [x, w, h] of [[120, 420, 300], [520, 520, 380], [900, 460, 320]] as const) g.fillTriangle(x - w / 2, base, x + w / 2, base, x, base - h);
    for (const [x, w, h] of [[120, 420, 300], [520, 520, 380], [900, 460, 320]] as const) {
      const k = 0.3;
      const pts = [
        new Phaser.Math.Vector2(x, base - h),
        new Phaser.Math.Vector2(x + (w / 2) * k, base - h * (1 - k)),
        new Phaser.Math.Vector2(x + (w / 2) * k * 0.5, base - h * (1 - k) - 10),
        new Phaser.Math.Vector2(x, base - h * (1 - k) + 8),
        new Phaser.Math.Vector2(x - (w / 2) * k * 0.55, base - h * (1 - k) - 12),
        new Phaser.Math.Vector2(x - (w / 2) * k, base - h * (1 - k)),
      ];
      g.fillStyle(0xdfe8ff, 0.75);
      g.fillPoints(pts, true);
    }
    // Снежная земля: светлые пятна-сугробы.
    const rnd = new Phaser.Math.RandomDataGenerator(['village-mountain-snow']);
    for (let i = 0; i < 26; i++) {
      const x = rnd.between(0, W);
      const y = rnd.between(base + 40, this.yBot + 120);
      g.fillStyle(0x4a5880, rnd.realInRange(0.35, 0.6));
      g.fillEllipse(x, y, rnd.between(120, 260), rnd.between(24, 46));
    }
    // Снежинки над землёй.
    for (let i = 0; i < 40; i++) {
      g.fillStyle(0xffffff, rnd.realInRange(0.25, 0.6));
      g.fillCircle(rnd.between(0, W), rnd.between(top + 60, this.yBot + 80), rnd.realInRange(1.5, 3));
    }
  }

  /** Постройка с уровнем: рисунок, свет, дым, жители, подпись (название, уровень или цена). */
  private drawBuildingAt(id: string, i: number, open: boolean): Phaser.GameObjects.Container {
    const sp = this.spot(i);
    const e = getEconomy();
    const level = open ? buildingLevel(e, id) : 0;
    const lit = level > 0;
    const c = this.add.container(sp.x, sp.y);
    // Мост через реку — вид сверху, поперёк русла (в окне постройки — обычный рисунок сбоку).
    const b = this.isBridge(i) ? drawCrossing(this, this.district === 'forest' ? 'rope' : 'stone', lit, Math.max(1, level), this.bridgeLen()) : drawBuilding(this, id, lit, Math.max(1, level));
    if (lit) c.add(this.add.image(0, -b.height * sp.s * 0.35, 'glow').setTint(0xffb84d).setBlendMode(Phaser.BlendModes.ADD).setScale(3.4 + level * 0.4, 2.4 + level * 0.3).setAlpha(0.18 + level * 0.04));
    const body = this.add.container(0, 0, b.objects).setScale(sp.s);
    if (!open) body.setAlpha(0.55);
    c.add(body);
    if (lit) decorateLit(this, c, b, sp.s, 0, id);
    // Подпись под постройкой — отдельным слоем поверх всех построек.
    const lab = this.add.container(sp.x, sp.y);
    this.labels.add(lab);
    // Подпись строится функцией: если она наезжает на соседнюю постройку (длинные названия на некоторых языках),
    // relaxLabels пересобирает её уже — в 3 строки.
    const makeLabel = (maxW: number, lines: number, dx = 0): Box | null => {
      for (const o of lab.list) this.tweens.killTweensOf(o);
      lab.removeAll(true);
      lab.x = sp.x + dx;
      if (!open) return null;
      const next = nextInDistrict(e, this.district);
      const isNext = !lit && next?.id === id;
      const name = uiText(this, 0, 22, buildingName(id), { w: maxW, lines, size: 26, color: lit ? '#ffd36b' : isNext ? C.text : '#9aa3d6', bold: true, originY: 0 });
      lab.add(name);
      const below = 22 + name.height * name.scaleY + 22;
      const nameW = name.width * name.scaleX;
      // Подпись целиком: название и под ним огоньки уровня (со стрелкой) или ценник.
      const box: Box = { x: sp.x + dx - Math.max(nameW / 2, lit ? 75 : 56), y: sp.y + 22, w: Math.max(nameW, lit ? 150 : 112), h: below - 22 + (lit ? 16 : 30) };
      if (lit) {
        // Уровень постройки — три огонька; можно улучшить — стрелка вверх.
        const pg = this.add.graphics();
        for (let k = 0; k < 3; k++) {
          pg.fillStyle(k < level ? 0xffd36b : 0x000000, k < level ? 1 : 0.45);
          pg.fillCircle((k - 1) * 26, below, 9);
          pg.lineStyle(2, 0xffd36b, 0.8);
          pg.strokeCircle((k - 1) * 26, below, 9);
        }
        lab.add(pg);
        const cost = nextLevelCost(e, id);
        if (cost && coins(e) >= cost.coins && wallet().light >= cost.light) {
          const up = this.add.graphics().setPosition(58, below);
          up.fillStyle(0x3f9a52, 1);
          up.fillCircle(0, 0, 15);
          up.fillStyle(0xffffff, 1);
          up.fillTriangle(-7, 2, 7, 2, 0, -8);
          up.fillRect(-2.5, 1, 5, 7);
          lab.add(up);
          this.tweens.add({ targets: up, y: below - 6, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        }
      } else {
        const cost = P.restoreCostOf(id);
        const tag = this.add.container(0, below + 6);
        const tg = this.add.graphics();
        tg.fillStyle(isNext ? 0x3a2a10 : 0x000000, isNext ? 0.92 : 0.45);
        tg.fillRoundedRect(-52, -20, 104, 40, 20);
        if (isNext) {
          tg.lineStyle(3, C.primary, 1);
          tg.strokeRoundedRect(-52, -20, 104, 40, 20);
        }
        drawLight(tg, -24, 0, 12);
        tag.add([tg, text(this, 14, 0, String(cost), 28, isNext ? '#ffd36b' : C.textDim)]);
        tag.setAlpha(isNext ? 1 : 0.7);
        lab.add(tag);
        if (isNext) this.tweens.add({ targets: tag, scale: 1.08, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      }
      return box;
    };
    let labelBox = makeLabel(250, 2);
    // Касание постройки: по рисунку и по подписи (у подписи — своя зона в слое подписей, поверх соседей).
    const artW = Math.max(200, (b.width ?? 220) * sp.s);
    const artH = b.height * sp.s;
    const zone = this.add.zone(0, -artH / 2, artW, artH + 20).setInteractive({ useHandCursor: true });
    zone.on('pointerup', (p: Phaser.Input.Pointer) => this.tapBuilding(p, i, open));
    c.add(zone);
    // Рисунок (с лопастями; без жителей-силуэтов у входа) — для проверки перекрытий.
    const rr = (b.rotorR ?? 0) * sp.s;
    const halfW = Math.max(((b.width ?? 200) * sp.s) / 2, rr);
    const top = Math.min(-artH, b.rotor ? b.rotor.y * sp.s - rr : -artH);
    // Мост — часть тропинки: знак улицы на нём допустим (road).
    this.boxes.push({ kind: 'art', owner: i, id, x: sp.x - halfW, y: sp.y + top, w: halfW * 2, h: -top + 8, road: this.isBridge(i) });
    const addZone = (lb: Box) => {
      const lz = this.add.zone(lb.x + lb.w / 2 - lab.x, lb.y + lb.h / 2 - sp.y, lb.w + 24, lb.h + 16).setInteractive({ useHandCursor: true });
      lz.on('pointerup', (p: Phaser.Input.Pointer) => this.tapBuilding(p, i, open));
      lab.add(lz);
    };
    if (labelBox) {
      const entry = { kind: 'label' as const, owner: i, id, ...labelBox };
      this.boxes.push(entry);
      addZone(labelBox);
      this.labelRefits.push({
        owner: i,
        entry,
        refit: (w, lines, dx) => {
          labelBox = makeLabel(w, lines, dx);
          if (!labelBox) return;
          Object.assign(entry, labelBox);
          addZone(labelBox);
        },
      });
    }
    c.once('destroy', () => lab.destroy());
    return c;
  }

  /**
   * Длинное название (de, fi, el…) в ширину 250 может лечь на соседнюю постройку, подпись или слот украшения — тогда
   * подпись пересобирается: шире или уже в одну строку (уменьшаясь до 70 %), уже в 2–3 строки или со сдвигом вбок до 90 px.
   * Берётся вариант с наименьшим
   * «штрафом» (постройка и чужая подпись — 10, слот — 1); при равенстве — обычный (250 в 2 строки).
   */
  private relaxLabels() {
    const hit = (a: Box, b: Box) => a.x < b.x + b.w - 2 && b.x < a.x + a.w - 2 && a.y < b.y + b.h - 2 && b.y < a.y + a.h - 2;
    const cost = (r: (typeof this.labelRefits)[number]) =>
      this.boxes.reduce((sum, o) => {
        if (o === r.entry || o.owner === r.owner && o.kind !== 'slot') return sum;
        if (!hit(r.entry, o)) return sum;
        return sum + (o.kind === 'art' || o.kind === 'label' ? 10 : o.kind === 'slot' ? 1 : 0);
      }, 0);
    // Ширина и строки, затем сдвиг вбок (до 90 px — подпись остаётся под своей постройкой).
    const variants: [number, number, number][] = [];
    for (const dx of [0, 30, -30, 60, -60, 90, -90]) for (const [w, l] of [[250, 2], [320, 1], [200, 3], [200, 2], [380, 1], [160, 3], [160, 2], [130, 3], [200, 1], [160, 1], [130, 1]]) variants.push([w, l, dx]);
    for (let pass = 0; pass < 2; pass++)
      for (const r of this.labelRefits) {
        if (!cost(r)) continue;
        let best = { v: variants[0], c: Infinity };
        for (const v of variants) {
          r.refit(v[0], v[1], v[2]);
          const c = cost(r);
          if (c < best.c) best = { v, c };
          if (!c) break;
        }
        r.refit(best.v[0], best.v[1], best.v[2]);
      }
  }

  private lockedTap() {
    sfx.invalid();
    P.toastMsg(this, lockedText(this.district));
  }

  /** Плашка закрытого района по центру карты. */
  private lockedPlaque(d: DistrictId) {
    const y = (this.yTop + this.yBot) / 2 - 40;
    const c = this.add.container(W / 2, y);
    const msg = lockedText(d);
    const label = uiText(this, 0, 30, msg, { w: 720, lines: 3, size: 38, color: C.text, bold: true });
    const title = uiText(this, 0, -60, districtName(d), { w: 720, size: 54, color: '#ffd36b', bold: true });
    const h = 120 + label.height * label.scaleY + 60;
    const bg = this.add.graphics();
    bg.fillStyle(0x05060f, 0.82);
    bg.fillRoundedRect(-400, -h / 2 - 20, 800, h, 40);
    bg.lineStyle(4, 0x6a7ad6, 0.7);
    bg.strokeRoundedRect(-400, -h / 2 - 20, 800, h, 40);
    const lg = this.add.graphics().setPosition(0, -h / 2 - 20);
    lg.fillStyle(0x05060f, 1);
    lg.fillCircle(0, 0, 52);
    drawIcon(lg, 'lock', 56, 0xc8d0ff);
    c.add([bg, lg, title, label]);
    this.labels.add(c);
  }

  /**
   * Маркер слота украшения в режиме «Украсить»: маленький полупрозрачный кружок («+» — пусто, кисть — занято),
   * не закрывает постройки и подписи. Слоты выбранного участка — ярче и крупнее, остальные — бледнее.
   */
  private slotMarker(slot: number, p: { x: number; y: number }, filled: boolean) {
    const mine = this.plot !== null && this.slotPlot(slot) === this.plot;
    const y = p.y - (filled ? 46 : 14);
    const r = mine ? 24 : 19;
    const c = this.add.container(p.x, y);
    const g = this.add.graphics();
    if (mine) {
      c.add(this.add.image(0, 0, 'glow').setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD).setScale(1.1).setAlpha(0.7));
    }
    g.fillStyle(0x000000, filled ? 0.35 : 0.5);
    g.fillCircle(0, 0, r);
    g.lineStyle(3, 0xffd36b, 0.95);
    g.strokeCircle(0, 0, r);
    drawIconAt(g, filled ? 'brush' : 'plus', 0, 0, r * 1.05, 0xffd36b);
    c.add(g);
    c.setAlpha(mine ? 1 : this.plot === null ? 0.6 : 0.3);
    if (mine) this.tweens.add({ targets: c, scale: 1.12, duration: 600 + (slot % 4) * 70, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    // Зона касания крупнее кружка (палец).
    const z = this.add.zone(0, 0, 76, 76).setInteractive({ useHandCursor: true });
    z.on('pointerup', (ptr: Phaser.Input.Pointer) => !this.wasSwipe(ptr) && !this.modal && P.showDecor(this, slot));
    c.add(z);
    this.labels.add(c);
    const R = 25;
    this.boxes.push({ kind: 'slot', owner: slot, id: `slot ${slot + 1}`, x: p.x - R, y: y - R, w: R * 2, h: R * 2 });
  }

  /**
   * Знак улицы в режиме «Украсить» — другой формы и цвета, чем слоты: бирюзовая табличка на столбике с шагами
   * улицы (три точки). Тап — окно улицы.
   */
  private streetMarker(p: Phaser.Math.Vector2, i: number, step: number) {
    const c = this.add.container(p.x, p.y);
    const g = this.add.graphics();
    g.fillStyle(0x3a2a1a, 1);
    g.fillRect(-3, -6, 6, 28);
    g.fillStyle(0x000000, 0.35);
    g.fillRoundedRect(-42, -34, 84, 40, 10);
    g.fillStyle(0x12363a, 0.95);
    g.fillRoundedRect(-42, -38, 84, 40, 10);
    g.lineStyle(3, 0x5ad6c8, 1);
    g.strokeRoundedRect(-42, -38, 84, 40, 10);
    for (let k = 0; k < 3; k++) {
      g.fillStyle(k < step ? 0x9dfff0 : 0x000000, k < step ? 1 : 0.55);
      g.fillRoundedRect((k - 1) * 22 - 8, -24, 16, 12, 4);
    }
    c.add(g);
    const z = this.add.zone(0, -14, 100, 76).setInteractive({ useHandCursor: true });
    z.on('pointerup', (ptr: Phaser.Input.Pointer) => !this.wasSwipe(ptr) && !this.modal && P.showStreet(this, i));
    c.add(z);
    this.labels.add(c);
    this.boxes.push({ kind: 'street', owner: i, id: `street ${i + 1}`, x: p.x - 42, y: p.y - 38, w: 84, h: 60 });
  }

  /**
   * Lumo в надетом образе (с питомцем) прогуливается по тропинке у первой постройки. В режиме «Украсить»
   * (away) — отходит в сторону и тает: нижний знак улицы и слоты у колодца не лежат на нём.
   */
  private addWalker(away = false) {
    const y = this.spot(0).y + 30;
    // Старт — там, где Lumo был до перерисовки карты (переключение «Украсить» не телепортирует его).
    const from = Phaser.Math.Clamp(this.walker?.x ?? 620, 540, 880);
    const lumo = createLumo(this, 110, currentLook(), true, { withPet: true }).setPosition(from, y);
    this.walker = lumo;
    if (away) {
      // При проверке вёрстки (?audit=1) — сразу скрыт: на медленной машине анимация не успевает к скриншоту.
      if ((globalThis as { __glowAudit?: boolean }).__glowAudit) return lumo.setVisible(false);
      lumo.face(1);
      lumo.walk(true);
      this.tweens.add({ targets: lumo, x: from + 140, alpha: 0, duration: 380, ease: 'Sine.in', onComplete: () => lumo.active && lumo.setVisible(false).walk(false) });
      return lumo;
    }
    const walk = (to: number) => {
      if (!lumo.active) return;
      lumo.face(to > lumo.x ? 1 : -1);
      lumo.walk(true);
      this.tweens.add({
        targets: lumo,
        x: to,
        duration: Math.abs(to - lumo.x) * 9,
        ease: 'Sine.inOut',
        onComplete: () => {
          if (!lumo.active) return;
          lumo.walk(false);
          if (Math.random() < 0.5) lumo.wave();
          this.time.delayedCall(Phaser.Math.Between(1500, 3500), () => walk(to > 640 ? 560 : 860));
        },
      });
    };
    this.time.delayedCall(800, () => walk(860));
    return lumo;
  }

  // -------------------------------------------------------------------------
  // Окна (для аудита вёрстки и кнопок) — src/ui/villagePanels.ts

  showBuilding(v: VillageObject) {
    P.showBuilding(this, v);
  }

  showRestored(v: VillageObject, reward: Reward) {
    P.showRestored(this, v, reward);
  }

  showUpgraded(id: string, level: number) {
    P.showUpgraded(this, id, level);
  }

  showBonuses() {
    P.showBonuses(this);
  }

  showQuests() {
    P.showQuests(this);
  }

  showCozy() {
    P.showCozy(this);
  }

  showStreet(i: number) {
    P.showStreet(this, i);
  }

  showDecor(slot: number) {
    P.showDecor(this, slot);
  }

  go(scene: string, data?: object) {
    this.cameras.main.fadeOut(180, 11, 15, 39);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(scene, data));
  }
}

function drawIconAt(g: Phaser.GameObjects.Graphics, name: Parameters<typeof drawIcon>[1], x: number, y: number, s: number, color: number) {
  g.save();
  g.translateCanvas(x, y);
  drawIcon(g, name, s, color);
  g.restore();
}

/** Горящая постройка оживает: свет в окнах мерцает, дым из труб, лопасти и луч крутятся, жители у входа. */
export function decorateLit(scene: Phaser.Scene, c: Phaser.GameObjects.Container, b: BuildingView, s: number, groundY: number, id: string) {
  void id;
  for (const l of b.lights) {
    const img = scene.add.image(l.x * s, groundY + l.y * s, 'glow').setTint(l.c ?? 0xffc65c).setBlendMode(Phaser.BlendModes.ADD).setScale((l.r * s) / 34).setAlpha(0.75);
    c.add(img);
    // Мелкие огоньки гирлянд не мерцают по отдельности (их десятки) — только окна и фонари.
    if (l.r >= 9) scene.tweens.add({ targets: img, alpha: 0.45, duration: Phaser.Math.Between(900, 1700), yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }
  for (const ch of b.chimneys) {
    c.add(
      scene.add.particles(ch.x * s, groundY + ch.y * s, 'glow', {
        lifespan: 2800,
        speedY: { min: -38, max: -22 },
        speedX: { min: -4, max: 14 },
        scale: { start: 0.22 * s, end: 0.75 * s },
        alpha: { start: 0.28, end: 0 },
        tint: 0xa8aec4,
        frequency: 380,
      }),
    );
  }
  if (b.rotor) scene.tweens.add({ targets: b.rotor, angle: 360, duration: 14000, repeat: -1 });
  if (b.beam) {
    const beam = scene.add.image(b.beam.x * s, groundY + b.beam.y * s, 'cone').setOrigin(0, 0.5).setTint(0xffe2a0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.4).setScale(2.6 * s, 1.1 * s);
    c.add(beam);
    scene.tweens.add({ targets: beam, angle: 360, duration: 9000, repeat: -1 });
  }
  // Жители-силуэты у входа (на высоких уровнях — больше).
  const n = b.residents ?? 1;
  const w = (b.width ?? 200) * 0.5 + 30;
  for (let i = 0; i < n; i++) {
    const fig = scene.add.graphics();
    fig.fillStyle(0x070a18, 1);
    fig.fillCircle(0, -44, 9);
    fig.fillTriangle(-15, 0, 15, 0, 0, -38);
    const side = i % 2 ? 1 : -1;
    fig.setPosition(side * (w + Math.floor(i / 2) * 36) * s, groundY + 4).setScale(Math.max(1, s));
    c.add(fig);
    scene.tweens.add({ targets: fig, y: groundY, duration: 1100 + i * 300, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }
}
