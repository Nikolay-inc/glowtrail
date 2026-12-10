// Окна «Деревни 2.0» (по центру, src/ui/Modal.ts): постройка по уровням (восстановить → улучшить → расцвет),
// «снова горит свет» / «стала краше» (до → после), улица (до → после), выбор украшения в слоте, уют и его награды,
// задания жителей, бонусы деревни, сундук дня. В любом окне покупки при нехватке — «Не хватает N» и подсказки.

import { confirmBuy } from './confirmBuy';
import Phaser from 'phaser';
import { sfx } from '../audio';
import { activeBonuses, bonusValue, buildingLevel, coins, nextInDistrict, nextLevelCost, villageById, type Reward, type VillageObject } from '../core/economy';
import type { Quest } from '../core/quests';
import { cozyRewardAt, decorCost, decorOwned, decorPlaced, streetNextPrice, streetStep } from '../core/village';
import { BONUS, BUILDINGS, buildingDef, COZY, decorType, decorVariants, DISTRICTS, type DistrictId } from '../core/villageData';
import { haptics } from '../haptics';
import { fmt, t, tk } from '../i18n';
import { buyStreet, canAfford, claimChest, claimCozy, claimQuest, cozy, districtOpen, getEconomy, grantVillageLight, quests, rerollQuestMeta, rerollsLeft, restoreVillage, setDecor, upgradeVillage, wallet } from '../meta';
import { rewardedRichButton } from './adButton';
import { Button, drawIcon } from './draw';
import { bonusIcon, itemIcon, rewardCaption, rewardIcon } from './itemPreview';
import { buttonRichLabel, drawCoin, drawLight, richText, smartText, toast } from './meta';
import { Modal } from './Modal';
import { addEarnHints } from './notEnough';
import { buyCoinsOffered } from '../monetization/index';
import { showBuyCoins } from './storeUi';
import { questRewardText, questText, residentName } from './questText';
import { C } from './theme';
import { SPACE, TYPE } from './typo';
import { fitLines, uiText } from './UIText';
import { graphicsBox } from './graphicsBox';
import { decorIcon, drawBuilding, drawResident, streetSample } from './village';

/** Что окнам нужно от сцены деревни. */
export interface VillageHost extends Phaser.Scene {
  district: DistrictId;
  modal?: Modal;
  refresh(): void;
  closeModal(): void;
}

const name = (id: string) => tk(`building.${id}.name`);
const bonusText = (id: string, n: number) => tk(`bonus.${id}`, { n });
export const restoreCostOf = (id: string) => villageById(id)?.cost ?? 0;

export function toastMsg(host: VillageHost, msg: string) {
  toast(host, msg, host.cameras.main.worldView.centerY);
}

function newModal(host: VillageHost, w = 940): Modal {
  host.closeModal();
  const m = new Modal(host, { w, onClose: () => (host.modal = undefined) });
  host.modal = m;
  return m;
}

// ---------------------------------------------------------------------------
// Иллюстрация постройки

/** Крупная иллюстрация постройки (уровень 0 — заброшена), с подсветкой и оживлением. */
export function illustration(host: Phaser.Scene, id: string, level: number, size = 360) {
  const scene = host;
  const c = scene.add.container(0, 0);
  const lit = level > 0;
  const b = drawBuilding(scene, id, lit, Math.max(1, level));
  const s = Math.min(1.5, size / Math.max(200, b.height + 40), 520 / Math.max(200, (b.width ?? 260) + 60));
  const back = scene.add.graphics();
  back.fillStyle(lit ? 0x2a2440 : 0x111530, 1);
  back.fillEllipse(0, 0, 560, size * 0.95);
  back.fillStyle(lit ? 0x3a2e3a : 0x0b0f22, 1);
  back.fillEllipse(0, size * 0.42, 540, 90);
  c.add(back);
  if (lit) c.add(scene.add.image(0, size * 0.42 - b.height * s * 0.35, 'glow').setTint(0xffb84d).setBlendMode(Phaser.BlendModes.ADD).setScale(3.4 * s + level * 0.3, 2.4 * s + level * 0.2).setAlpha(0.2 + level * 0.04));
  const body = scene.add.container(0, size * 0.42, b.objects).setScale(s);
  c.add(body);
  if (lit) {
    for (const l of b.lights) {
      const img = scene.add.image(l.x * s, size * 0.42 + l.y * s, 'glow').setTint(l.c ?? 0xffc65c).setBlendMode(Phaser.BlendModes.ADD).setScale((l.r * s) / 34).setAlpha(0.75);
      c.add(img);
      if (l.r >= 9) scene.tweens.add({ targets: img, alpha: 0.45, duration: Phaser.Math.Between(900, 1700), yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    if (b.rotor) scene.tweens.add({ targets: b.rotor, angle: 360, duration: 14000, repeat: -1 });
  }
  return { c, body, s };
}

/** Три огонька уровня постройки (●○○) — без подписи «Уровень N из 3». Ширина — PIPS_W. */
const PIPS_W = 140;
function levelPips(host: Phaser.Scene, level: number) {
  const g = host.add.graphics();
  for (let k = 0; k < 3; k++) {
    const x = (k - 1) * 48;
    g.fillStyle(k < level ? 0xffd36b : 0x000000, k < level ? 1 : 0.45);
    g.fillCircle(x, 0, 17);
    g.lineStyle(4, 0xffd36b, 0.85);
    g.strokeCircle(x, 0, 17);
  }
  return g;
}

/** Значок по центру круга-подложки (подложка не пересекается с текстом: ширина ряда считает её целиком). */
export function badge(host: Phaser.Scene, icon: Phaser.GameObjects.GameObject, size: number, tone = 0x2a3418) {
  const c = host.add.container(0, 0);
  const g = host.add.graphics();
  g.fillStyle(tone, 1);
  g.fillCircle(0, 0, size / 2);
  g.lineStyle(4, 0x9dff5c, 0.6);
  g.strokeCircle(0, 0, size / 2);
  c.add([g, icon]);
  // По центру того, что нарисовано (у монеты — тень снизу, у огонька — капля вверх): сдвиг на центр границ.
  const box = icon instanceof Phaser.GameObjects.Graphics ? graphicsBox(icon) : null;
  (icon as unknown as Phaser.GameObjects.Components.Transform).setPosition?.(box ? -(box.x + box.w / 2) : 0, box ? -(box.y + box.h / 2) : 0);
  icon.setData('icon', true);
  c.setData('badge', { r: size / 2 });
  return c;
}

/** Постройка следующего уровня маленькой картинкой (вместо строки «Вывеска, цветы и больше огней»). */
function miniBuilding(host: Phaser.Scene, id: string, level: number, size: number) {
  const b = drawBuilding(host, id, true, level);
  const k = Math.min(size / (b.height + 10), (size * 1.3) / ((b.width ?? 200) + 10));
  const body = host.add.container(0, size / 2 - 6, b.objects).setScale(k);
  return host.add.container(0, 0, [body]);
}

/**
 * Главный блок окна постройки: «[значок] +1 → +2 [постройка уровня 2]», под ним — одна строка-пояснение
 * со значками («за уровень на ★★★»). from = null — без стрелки (восстановление, максимальный уровень).
 */
function bonusBlock(host: VillageHost, m: Modal, id: string, from: number | null, to: number, nextLevel?: number) {
  const kind = BONUS[id]?.kind;
  if (!kind) return;
  const value = (n: number, color: string) => richText(host, 0, 0, tk(`bonus_value.${kind}`, { n }), TYPE.bonus, color, true);
  const parts: { obj: Phaser.GameObjects.Container | Phaser.GameObjects.Graphics; w: number }[] = [{ obj: badge(host, bonusIcon(host, id, 84), 120), w: 120 }];
  if (from !== null) {
    const a = value(from, '#8c93c4');
    parts.push({ obj: a, w: a.width * a.scaleX });
    // Стрелка «было → станет»: линия с наконечником.
    const arrow = host.add.graphics();
    arrow.lineStyle(12, 0xffd36b, 1);
    arrow.lineBetween(-30, 0, 18, 0);
    arrow.fillStyle(0xffd36b, 1);
    arrow.fillTriangle(12, -22, 12, 22, 36, 0);
    parts.push({ obj: arrow, w: 72 });
  }
  const b = value(to, '#ffd36b');
  parts.push({ obj: b, w: b.width * b.scaleX });
  if (nextLevel) parts.push({ obj: miniBuilding(host, id, nextLevel, 150), w: 150 });
  m.row(parts, 150, SPACE.gap + 8);
  m.rich(tk(`bonus_note.${kind}`), TYPE.body, C.textDim);
}

/** Плашка вместо кнопки (максимальный уровень). */
function plate(host: Phaser.Scene, m: Modal, str: string) {
  const c = host.add.container(0, 0);
  const label = uiText(host, 0, 0, str, { w: m.inner - 2 * SPACE.card, size: TYPE.body, color: '#ffd36b', bold: true, lines: 2 });
  const w = Math.min(m.inner, Math.max(480, label.width + 2 * SPACE.card + 40));
  const h = Math.max(110, label.height + 2 * SPACE.card);
  const g = host.add.graphics();
  g.fillStyle(0x2e2a1a, 1);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, 40);
  g.lineStyle(4, 0xffd36b, 0.7);
  g.strokeRoundedRect(-w / 2, -h / 2, w, h, 40);
  c.add([g, label]);
  m.add(c, h);
}

/** Кнопка покупки с ценой внутри; не хватает — неактивна с «Не хватает N», под ней — «Где заработать». */
/** Не хватает столько света или меньше — в окне постройки «+1 свет за ролик» (раз в день, Remote Config). */
export const LIGHT_AD_MAX_SHORT = 2;

export function priceButton(host: Phaser.Scene, m: Modal, o: { label: string; need: { coins?: number; light?: number }; onBuy: () => void; refresh?: () => void }) {
  const have = { coins: coins(getEconomy()), light: wallet().light };
  const shortCoins = (o.need.coins ?? 0) - have.coins;
  const shortLight = (o.need.light ?? 0) - have.light;
  if (shortCoins <= 0 && shortLight <= 0) {
    m.buttons([buttonRichLabel(new Button(host, 0, 0, { w: 560, h: 130, primary: true, onClick: o.onBuy }), o.label, TYPE.number)]);
    return;
  }
  const kind = shortCoins > 0 ? 'coins' : 'light';
  const msg = kind === 'coins' ? t('not_enough_coins', { n: shortCoins }) : t('not_enough_light', { n: shortLight });
  m.buttons([buttonRichLabel(new Button(host, 0, 0, { w: 560, h: 130, primary: true, onClick: () => undefined }), msg, TYPE.number).setEnabled(false)]);
  // Не хватает 1–2 света (монет хватает) — «+1 свет за ролик», раз в день; окно перерисуется с новым балансом.
  if (kind === 'light' && shortLight <= LIGHT_AD_MAX_SHORT && o.refresh) {
    const refresh = o.refresh;
    const ad = rewardedRichButton(host, 0, 0, {
      place: 'village_light',
      rich: t('light_ad'),
      freeRich: t('light_free'),
      w: 480,
      h: 110,
      fontSize: TYPE.body,
      keepAfterReward: true,
      onReward: () => {
        grantVillageLight();
        sfx.win();
        m.close(true);
        refresh();
        toast(host, t('light_ad_got'));
      },
    });
    if (ad) m.buttons([ad]);
  }
  addEarnHints(host, m, kind);
}

/** Название и огоньки уровня в одну строку; название не влезает и с уменьшением — в две (не многоточие, kk «Колокольня»). */
function titleWithPips(host: VillageHost, m: Modal, title: string, level: number) {
  const w = m.titleW - PIPS_W - SPACE.gap;
  const lines = fitLines(title, { w, lines: 1, size: TYPE.title, bold: true }).ellipsis ? 2 : 1;
  const tt = uiText(host, 0, 0, title, { w, size: TYPE.title, color: C.text, lines });
  m.row([{ obj: tt, w: tt.width * tt.scaleX }, { obj: levelPips(host, level), w: PIPS_W }], Math.max(tt.height, 60), SPACE.gap + 8);
}

// ---------------------------------------------------------------------------
// Постройка

/**
 * Окно постройки — «картинка → название → одно главное число → кнопка с ценой».
 * Заброшена: история (только здесь), бонус после восстановления, «Восстановить · N свет».
 * Восстановлена: название и огоньки уровня, «+1 → +2» с пояснением и миниатюрой следующего уровня,
 * «Улучшить · N монет»; на максимуме — бонус без стрелки и плашка «Максимальный уровень».
 */
export function showBuilding(host: VillageHost, v: VillageObject) {
  const e = getEconomy();
  const def = buildingDef(v.id)!;
  const level = buildingLevel(e, v.id);
  const m = newModal(host);
  m.add(illustration(host, v.id, level).c, 360);
  if (level === 0) {
    const cost = restoreCostOf(v.id);
    const next = nextInDistrict(e, def.district);
    m.title(name(v.id));
    m.text(tk(`building.${v.id}.story`), TYPE.body, C.textDim, 2);
    bonusBlock(host, m, v.id, null, bonusValue(e, v.id, 1));
    // Награда за восстановление — одной строкой под главным бонусом.
    const ri = rewardIcon(host, def.reward, 64);
    const rc = smartText(host, 0, 0, rewardCaption(def.reward), { w: m.inner - 100, size: TYPE.body, lines: 1 });
    m.row([{ obj: ri as Phaser.GameObjects.Container, w: 64 }, { obj: rc, w: (rc.width ?? 0) * rc.scaleX }], 70);
    if (next?.id !== v.id) m.text(t('restore_first', { name: next ? name(next.id) : '' }), TYPE.body, C.text, 2, true);
    else priceButton(host, m, { label: t('restore_button_cost', { n: cost }), need: { light: cost }, onBuy: () => restore(host, v), refresh: () => showBuilding(host, v) });
    m.open();
    return;
  }
  titleWithPips(host, m, name(v.id), level);
  const c = nextLevelCost(e, v.id);
  if (!c) {
    bonusBlock(host, m, v.id, null, bonusValue(e, v.id));
    plate(host, m, t('building_max_plate'));
    m.open();
    return;
  }
  bonusBlock(host, m, v.id, bonusValue(e, v.id), bonusValue(e, v.id, c.level), c.level);
  const label = c.level === 2 ? t('upgrade_button_cost', { n: c.coins }) : c.light ? t('bloom_button_cost', { n: c.coins, m: c.light }) : t('bloom_button_coins', { n: c.coins });
  priceButton(host, m, { label, need: { coins: c.coins, light: c.light }, onBuy: () => upgrade(host, v.id), refresh: () => showBuilding(host, v) });
  m.open();
}

function restore(host: VillageHost, v: VillageObject) {
  host.closeModal();
  const res = restoreVillage(v.id);
  if (!res.ok) {
    sfx.invalid();
    toastMsg(host, t('not_enough_light', { n: restoreCostOf(v.id) - wallet().light }));
    return;
  }
  host.refresh();
  showRestored(host, v, res.value);
}

function upgrade(host: VillageHost, id: string) {
  host.closeModal();
  const res = upgradeVillage(id);
  if (!res.ok) {
    sfx.invalid();
    toastMsg(host, t('unavailable'));
    return;
  }
  host.refresh();
  showUpgraded(host, id, res.value);
}

/** До → после: строительные искры, вспышка, постройка загорается (или становится наряднее). */
function beforeAfter(host: VillageHost, m: Modal, id: string, from: number, to: number) {
  const stage = host.add.container(0, 0);
  const before = illustration(host, id, from);
  const after = illustration(host, id, to);
  after.c.setAlpha(0);
  stage.add([before.c, after.c]);
  m.add(stage, 360, 26);
  sfx.lantern(2);
  haptics.tap();
  const sparks = host.add.particles(0, 0, 'glow', {
    speed: { min: 80, max: 320 },
    scale: { start: 0.35, end: 0 },
    alpha: { start: 1, end: 0 },
    lifespan: 900,
    gravityY: 200,
    blendMode: Phaser.BlendModes.ADD,
    tint: [0xffd36b, 0xfff1cc, 0xffb84d],
    emitting: false,
  });
  stage.add(sparks);
  for (let i = 0; i < 5; i++) host.time.delayedCall(250 + i * 160, () => sparks.explode(18, Phaser.Math.Between(-120, 120), Phaser.Math.Between(-60, 120)));
  host.tweens.add({ targets: before.body, scaleX: before.s * 1.04, scaleY: before.s * 1.04, duration: 160, yoyo: true, repeat: 2, delay: 250 });
  host.time.delayedCall(1100, () => {
    host.tweens.add({ targets: after.c, alpha: 1, duration: 600 });
    host.tweens.add({ targets: before.c, alpha: 0, duration: 600 });
    sfx.win();
    haptics.win();
  });
}

/** «{name}: снова горит свет!» — до → после, бонус, награда одной строкой. */
export function showRestored(host: VillageHost, v: VillageObject, reward: Reward) {
  const m = newModal(host);
  beforeAfter(host, m, v.id, 0, 1);
  m.title(t('restored_title', { name: name(v.id) }));
  bonusBlock(host, m, v.id, null, bonusValue(getEconomy(), v.id, 1));
  const ri = rewardIcon(host, reward, 64);
  const rc = smartText(host, 0, 0, rewardCaption(reward), { w: m.inner - 100, size: TYPE.body, lines: 1 });
  m.row([{ obj: ri as Phaser.GameObjects.Container, w: 64 }, { obj: rc, w: (rc.width ?? 0) * rc.scaleX }], 70);
  m.buttons([new Button(host, 0, 0, { w: 380, h: 120, label: t('restored_ok'), primary: true, onClick: () => host.closeModal() })]);
  m.open();
}

/** Улучшение и расцвет: «стала краше» — до → после, новый бонус. */
export function showUpgraded(host: VillageHost, id: string, level: number) {
  const m = newModal(host);
  beforeAfter(host, m, id, level - 1, level);
  m.title(t(level === 3 ? 'bloom_title' : 'upgraded_title', { name: name(id) }));
  bonusBlock(host, m, id, level > 1 ? bonusValue(getEconomy(), id, level - 1) : null, bonusValue(getEconomy(), id, level));
  m.buttons([new Button(host, 0, 0, { w: 380, h: 120, label: t('restored_ok'), primary: true, onClick: () => host.closeModal() })]);
  m.open();
}

/**
 * Карточки наград в ряд (уют): сверху метка, значок по центру круга-подложки, подпись под ним.
 * Всё складывается сверху вниз с отступами 16 pt внутри карточки — значок не налезает на подписи.
 */
function cards(host: VillageHost, list: { icon: Phaser.GameObjects.GameObject; caption: string; tag?: string; tone?: 'bonus' | 'plain' }[], width: number) {
  const c = host.add.container(0, 0);
  const gap = SPACE.gap;
  const cw = Math.min(420, (width - gap * (list.length - 1)) / list.length);
  const pad = SPACE.card;
  const tagH = TYPE.caption * 1.3;
  const iconD = 110;
  const capH = TYPE.caption * 2.9;
  const h = pad + tagH + 12 + iconD + 12 + capH + pad;
  list.forEach((card, i) => {
    const x = (i - (list.length - 1) / 2) * (cw + gap);
    const g = host.add.graphics();
    const bonus = card.tone === 'bonus';
    g.fillStyle(bonus ? 0x2a3418 : C.card, 1);
    g.fillRoundedRect(x - cw / 2, -h / 2, cw, h, 30);
    g.lineStyle(3, bonus ? 0x9dff5c : C.cardEdge, 0.7);
    g.strokeRoundedRect(x - cw / 2, -h / 2, cw, h, 30);
    c.add(g);
    let y = -h / 2 + pad;
    if (card.tag) c.add(uiText(host, x, y + tagH / 2, card.tag, { w: cw - 16, size: TYPE.caption, color: bonus ? '#9dff5c' : C.textDim, bold: true, lines: 1 }));
    y += tagH + 12;
    c.add(badge(host, card.icon, iconD, bonus ? 0x2a3418 : 0x1e2448).setPosition(x, y + iconD / 2));
    y += iconD + 12;
    c.add(smartText(host, x, y + capH / 2, card.caption, { w: cw - 20, lines: 2, h: capH, size: TYPE.caption }));
  });
  c.setSize(width, h);
  return { c, h };
}

// ---------------------------------------------------------------------------
// Бонусы деревни: по районам, уровень постройки, что даёт сейчас / что даст

export function showBonuses(host: VillageHost) {
  sfx.tap();
  const e = getEconomy();
  const active = new Map(activeBonuses(e).map((b) => [b.id, b]));
  const m = newModal(host, 960);
  m.title(t('village_bonuses'), 56);
  if (!active.size) m.text(t('village_bonuses_empty'), 34, C.textDim, 3);
  const list = DISTRICTS.filter((d) => districtOpen(d)).flatMap((d) => BUILDINGS.filter((b) => b.district === d && BONUS[b.id]));
  // В открытых районах — все постройки; не больше 12 строк: сначала действующие.
  const rows = [...list.filter((b) => active.has(b.id)), ...list.filter((b) => !active.has(b.id))].slice(0, 12);
  for (const v of rows) {
    const a = active.get(v.id);
    const row = host.add.container(0, 0);
    const ic = bonusIcon(host, v.id, 70).setPosition(-m.inner / 2 + 42, 0).setAlpha(a ? 1 : 0.35);
    const title = a ? `${name(v.id)} · ${t('building_level_short', { n: a.level })}` : name(v.id);
    const nm = uiText(host, -m.inner / 2 + 100, -26, title, { w: m.inner - 110, size: TYPE.caption, color: a ? '#ffd36b' : C.textDim, originX: 0, align: 'left', lines: 1 });
    const desc = smartText(host, -m.inner / 2 + 100, 44, bonusText(v.id, a ? a.value : bonusValue(e, v.id, 1)), { w: m.inner - 110, size: TYPE.caption, color: a ? C.text : C.textDim, bold: false, originX: 0, lines: 2 });
    row.add([ic, nm.setY(-40), desc]);
    m.add(row, 150);
  }
  m.open();
}

// ---------------------------------------------------------------------------
// Улицы

export function showStreet(host: VillageHost, i: number) {
  sfx.tap();
  const d = host.district;
  const e = getEconomy();
  const step = streetStep(e, d, i);
  const price = streetNextPrice(e, d, i);
  const m = newModal(host);
  // Картинка: кусок улицы сейчас → на следующем шаге (подписи шагов — под картинками, в своих колонках).
  const stage = host.add.container(0, 0);
  const w = (m.inner - 120) / 2;
  // Горный город — снежные улицы (снежная тропа → тропа с песком → брусчатка → мощёная с фонарями).
  const style = d === 'mountain' ? 'snow' : 'green';
  const stepName = (n: number) => (style === 'snow' ? tk(`street_step_snow.${n}`) : tk(`street_step.${n}`));
  const capY = 110 + SPACE.gap + TYPE.caption * 1.25;
  const a = streetSample(host, step as 0 | 1 | 2 | 3, w, 220, style).setPosition(-w / 2 - 60, 0);
  stage.add([a, uiText(host, -w / 2 - 60, capY, stepName(step), { w: w + 50, size: TYPE.caption, color: C.textDim, lines: 2 })]);
  if (price !== null) {
    const b = streetSample(host, (step + 1) as 0 | 1 | 2 | 3, w, 220, style).setPosition(w / 2 + 60, 0);
    const arrow = host.add.graphics();
    drawIcon(arrow, 'arrowRight', 60, 0xffd36b);
    stage.add([b, arrow, uiText(host, w / 2 + 60, capY, stepName(step + 1), { w: w + 50, size: TYPE.caption, color: '#ffd36b', bold: true, lines: 2 })]);
  } else {
    a.setPosition(0, 0);
    stage.list[1] && (stage.list[1] as Phaser.GameObjects.Text).setX(0);
  }
  m.add(stage, 220 + 2 * (capY - 110));
  m.title(tk(`street.${d}.${i}`));
  if (price === null) {
    plate(host, m, t('street_max'));
    m.open();
    return;
  }
  // Главное число: сколько уюта даст шаг улицы.
  const heart = host.add.graphics();
  drawIcon(heart, 'heart', 70, 0xff8fb8);
  const val = richText(host, 0, 0, t('street_cozy', { n: COZY.street }), TYPE.number, '#ff8fb8', true);
  m.row([{ obj: badge(host, heart, 110, 0x3a1e30), w: 110 }, { obj: val, w: val.width * val.scaleX }], 110);
  priceButton(host, m, { label: t('street_button', { n: price }), need: { coins: price }, onBuy: () => buyStreetStep(host, i) });
  m.open();
}

function buyStreetStep(host: VillageHost, i: number) {
  const res = buyStreet(host.district, i);
  host.closeModal();
  if (!res.ok) return sfx.invalid();
  sfx.lantern(1);
  haptics.place();
  host.refresh();
  toastMsg(host, t('street_done', { step: tk(`street_step.${res.value}`) }));
}

// ---------------------------------------------------------------------------
// Украшения: выбор варианта в слоте

export function showDecor(host: VillageHost, slot: number) {
  sfx.tap();
  const d = host.district;
  const e = getEconomy();
  const type = decorType(slot, d);
  const n = decorVariants(slot);
  const placed = decorPlaced(e, d, slot);
  const m = newModal(host, 980);
  m.title(tk(`decor.${type}`));
  m.text(t('decor_text'), TYPE.caption, C.textDim, 2);
  // Сетка вариантов: картинка, название, цена / «Куплено» / «Стоит». Название — 13 pt, до 2 строк, слова рвутся
  // только по мягкому переносу: не влезают в 3 колонки (длинные составные слова, греческий, грузинский) — 2 колонки,
  // а при 3 рядах карточки плотнее, чтобы окно поместилось по высоте.
  const NAME_H = TYPE.caption * 2.9;
  const gap = SPACE.gap;
  const names = Array.from({ length: n }, (_, v) => tk(`decor.${type}.${v}`));
  const nameFits = (c: number) =>
    names.every((s) => {
      const f = fitLines(s, { w: (m.inner - gap * (c - 1)) / c - 16, lines: 2, h: NAME_H, size: TYPE.caption, minScale: 1 });
      return !f.ellipsis && !f.broken;
    });
  let cols = n <= 3 ? n : n === 4 ? 2 : 3;
  if (cols === 3 && !nameFits(3)) cols = 2;
  const rowsN = Math.ceil(n / cols);
  const cw = (m.inner - gap * (cols - 1)) / cols;
  // Высота карточки — по стеку: поле, картинка, отступ, название в 2 строки, отступ, кнопка, поле.
  const dense = rowsN > 2;
  const ICON = dense ? 110 : 140;
  const pad = dense ? Math.ceil(SPACE.card * 0.67) : SPACE.card;
  const inGap = dense ? 8 : 12;
  const BTN_H = 84;
  const ch = pad + ICON + inGap + NAME_H + inGap + BTN_H + pad;
  const grid = host.add.container(0, 0);
  for (let v = 0; v < n; v++) {
    const col = v % cols;
    const row = Math.floor(v / cols);
    const x = -m.inner / 2 + cw / 2 + col * (cw + gap);
    const y = -((rowsN - 1) * (ch + gap)) / 2 + row * (ch + gap);
    const owned = decorOwned(e, d, slot, v);
    const isPlaced = placed === v;
    const price = decorCost(e, d, v);
    const g = host.add.graphics();
    g.fillStyle(isPlaced ? 0x3a2e1a : C.card, 1);
    g.fillRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 26);
    g.lineStyle(isPlaced ? 5 : 3, isPlaced ? 0xffd36b : C.cardEdge, isPlaced ? 1 : 0.7);
    g.strokeRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 26);
    grid.add(g);
    // Картинка → название → кнопка с ценой, сверху вниз с отступами внутри карточки.
    const top = y - ch / 2 + pad;
    grid.add(decorIcon(host, type, v, ICON).setPosition(x, top + ICON / 2));
    grid.add(uiText(host, x, top + ICON + inGap + NAME_H / 2, names[v], { w: cw - 16, lines: 2, h: NAME_H, size: TYPE.caption, color: C.text, bold: true }));
    let label: string;
    if (isPlaced) label = t('decor_placed');
    else if (owned) label = t('decor_place');
    else label = `${fmt(price.amount)} ${price.currency === 'light' ? '{light}' : '{coin}'}`;
    const ok = canAfford(price);
    const btn = buttonRichLabel(
      new Button(host, x, y + ch / 2 - pad - BTN_H / 2, { w: cw - 2 * pad, h: BTN_H, primary: !isPlaced && (owned || ok), maxW: cw - 2 * pad, onClick: () => pickDecor(host, slot, v) }),
      label,
      TYPE.caption,
      isPlaced || owned || ok,
    );
    if (isPlaced) btn.setEnabled(false);
    grid.add(btn);
  }
  m.add(grid, rowsN * ch + (rowsN - 1) * gap, 24);
  const list: Button[] = [];
  if (placed >= 0) list.push(new Button(host, 0, 0, { w: 300, h: 100, icon: 'trash', label: t('decor_remove'), fontSize: TYPE.caption + 3, onClick: () => (setDecor(d, slot, -1), host.closeModal(), host.refresh()) }));
  list.push(new Button(host, 0, 0, { w: 300, h: 100, label: t('rule_ok'), fontSize: TYPE.caption + 3, primary: true, onClick: () => host.closeModal() }));
  m.buttons(list);
  m.open();
}

function pickDecor(host: VillageHost, slot: number, v: number) {
  const d = host.district;
  const e = getEconomy();
  const owned = decorOwned(e, d, slot, v);
  const price = decorCost(e, d, v);
  if (!owned && !canAfford(price)) {
    // «Не хватает монет / света» — в этом же окне: заменяем содержимое.
    const m = newModal(host, 920);
    sfx.invalid();
    const light = price.currency === 'light';
    m.add(decorIcon(host, decorType(slot, d), v, 160), 170, 10);
    m.rich(light ? t('not_enough_light', { n: price.amount - wallet().light }) : t('not_enough_coins', { n: price.amount - coins(e) }), 50, '#ff9a8a');
    addEarnHints(host, m, price.currency);
    // Монеты можно докупить (покупка в приложении, если наборы монет есть в сторе; в веб-версии окно скажет «в приложении»).
    if (!light && buyCoinsOffered()) m.buttons([new Button(host, 0, 0, { w: 380, h: 100, icon: 'bag', label: t('buy_more'), fontSize: 34, primary: true, onClick: () => (host.closeModal(), showBuyCoins(host)) }).setName('money:buy_more')]);
    m.open();
    return;
  }
  const apply = () => {
    const res = setDecor(d, slot, v);
    if (!res.ok) return sfx.invalid();
    if (res.value) {
      sfx.lantern(1);
      haptics.place();
    } else sfx.tap();
    host.closeModal();
    host.refresh();
  };
  if (owned) return apply();
  // Покупка — с подтверждением (src/ui/confirmBuy.ts): окно украшений закрывается, сверху — «Купить за N?».
  host.closeModal();
  confirmBuy(host, { id: `decor:${d}:${slot}:${v}`, name: tk(`decor.${decorType(slot, d)}.${v}`), cost: price, art: (s) => ({ obj: decorIcon(s, decorType(slot, d), v, 200), h: 210 }) }, apply);
}

// ---------------------------------------------------------------------------
// Уют

const cozyRewardIcon = (host: VillageHost, n: number, size: number): Phaser.GameObjects.Graphics => {
  const r = cozyRewardAt(n);
  const g = host.add.graphics();
  if ('coins' in r) drawCoin(g, 0, 0, size * 0.4);
  else if ('light' in r) drawLight(g, 0, 0, size * 0.4);
  else if ('item' in r) drawIcon(g, 'wardrobe', size * 0.8, C.icon);
  else if ('street' in r) drawIcon(g, 'hammer', size * 0.8, C.icon);
  else drawIcon(g, 'chest', size * 0.8, C.icon);
  return g;
};
const cozyRewardText = (n: number, mult: number) => {
  const r = cozyRewardAt(n);
  if ('coins' in r) return t('reward.coins', { n: Math.round((r.coins * mult) / 5) * 5 });
  if ('light' in r) return t('reward.light', { n: r.light });
  if ('street' in r) return t('cozy_reward_street');
  return 'item' in r ? t('cozy_reward_item') : t('cozy_reward_chest');
};

export function showCozy(host: VillageHost) {
  sfx.tap();
  const cz = cozy();
  const e = getEconomy();
  const m = newModal(host);
  m.title(t('cozy_title', { n: cz.level }), 56);
  // Шкала до следующей награды.
  const bar = host.add.container(0, 0);
  const bw = m.inner - 40;
  const g = host.add.graphics();
  g.fillStyle(0x000000, 0.45);
  g.fillRoundedRect(-bw / 2, -22, bw, 44, 22);
  g.fillStyle(0xff8fb8, 1);
  g.fillRoundedRect(-bw / 2, -22, Math.max(44, (bw * cz.into) / cz.step), 44, 22);
  g.clear();
  g.fillStyle(0x000000, 0.45);
  g.fillRoundedRect(-bw / 2, -30, bw, 60, 30);
  g.fillStyle(0xff8fb8, 1);
  g.fillRoundedRect(-bw / 2, -30, Math.max(60, (bw * cz.into) / cz.step), 60, 30);
  bar.add([g, richText(host, 0, 0, t('cozy_points', { n: cz.into, m: cz.step }), TYPE.caption, C.text, true, bw - 40)]);
  m.add(bar, 60);
  m.text(t('cozy_how', { b: COZY.building[0], d: COZY.decor, s: COZY.street }), 30, C.textDim, 3);
  // Награды: следующие три (первая — получить, если готова).
  const mult = 1;
  const list = [0, 1, 2].map((k) => {
    const n = e.cozyClaimed + k;
    return { icon: cozyRewardIcon(host, n, 100), caption: cozyRewardText(n, mult), tag: k < cz.pending ? t('cozy_ready') : t('cozy_at_level', { n: n + 2 }), tone: (k < cz.pending ? 'bonus' : 'plain') as 'bonus' | 'plain' };
  });
  const cc = cards(host, list, m.inner);
  m.add(cc.c, cc.h);
  if (cz.pending) {
    m.buttons([new Button(host, 0, 0, { w: 460, h: 120, icon: 'gift', label: t('cozy_claim'), primary: true, onClick: () => takeCozy(host) })]);
  } else {
    m.buttons([new Button(host, 0, 0, { w: 360, h: 110, label: t('rule_ok'), primary: true, onClick: () => host.closeModal() })]);
  }
  m.open();
}

function takeCozy(host: VillageHost) {
  const got = claimCozy();
  host.closeModal();
  if (!got) return;
  sfx.win();
  haptics.win();
  host.refresh();
  const m = newModal(host, 820);
  m.title(t('cozy_got_title'), 52);
  if (got.item) {
    m.add(itemIcon(host, got.item, 150), 160, 10);
    m.text(tk(`item.${got.item}`), 36, C.text, 2, true);
  }
  if (got.coins) m.rich(t('reward.coins', { n: got.coins }), 50, '#ffd36b');
  if (got.light) m.rich(t('reward.light', { n: got.light }), 50, '#ffc65c');
  if (got.street) m.text(t('street_free', { name: tk(`street.${got.street.replace(':', '.')}`) }), 36, '#ffd36b', 2, true);
  m.buttons([new Button(host, 0, 0, { w: 360, h: 110, label: t('restored_ok'), primary: true, onClick: () => (host.closeModal(), cozy().pending && showCozy(host)) })]);
  m.open();
}

// ---------------------------------------------------------------------------
// Задания жителей

/**
 * Карточка задания в два ряда (отступы 16 pt внутри): житель | текст задания и имя | награда;
 * ниже — полоса прогресса со счётом | кнопка «Забрать» / «Заменить» / «Получено».
 */
function questCard(host: VillageHost, m: Modal, q: Quest, weekly: boolean, rerolls: number) {
  const w = m.inner;
  const pad = SPACE.card;
  const gap = SPACE.gap;
  const c = host.add.container(0, 0);
  const done = q.progress >= q.target;
  const resW = 92;
  const rewW = 176;
  const tw = w - 2 * pad - resW - rewW - 2 * gap;
  const tag = weekly ? uiText(host, 0, 0, t('quest_weekly'), { w: tw, size: TYPE.caption, color: '#d8b8ff', bold: true, originX: 0, align: 'left', lines: 2 }) : null;
  // Текст задания — до 3 строк, чтобы длинные задания («Улучши результат…») не сжимались мельче 13 pt.
  const qt = uiText(host, 0, 0, questText(q), { w: tw, lines: 3, size: TYPE.caption + 4, color: q.claimed ? C.textDim : C.text, bold: true, originX: 0, align: 'left' });
  const who = uiText(host, 0, 0, residentName(q.resident), { w: tw, size: TYPE.caption, color: C.textDim, originX: 0, align: 'left', lines: 2 });
  const tagH = tag ? tag.height + 6 : 0;
  const colH = tagH + qt.height + 6 + who.height;
  const topH = Math.max(resW, colH);
  const row2H = 76;
  const h = pad + topH + gap + row2H + pad;
  const g = host.add.graphics();
  g.fillStyle(q.claimed ? 0x1a1e3a : weekly ? 0x2e2440 : C.card, 1);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, 30);
  g.lineStyle(3, done && !q.claimed ? 0x9dff5c : weekly ? 0xd8b8ff : C.cardEdge, 0.8);
  g.strokeRoundedRect(-w / 2, -h / 2, w, h, 30);
  c.add(g);
  const top = -h / 2 + pad;
  // Ряд 1: житель слева, текст по центру ряда, награда справа.
  c.add(drawResident(host, q.resident, resW).setPosition(-w / 2 + pad + resW / 2, top + topH / 2 + resW * 0.1));
  const tx = -w / 2 + pad + resW + gap;
  let ty = top + (topH - colH) / 2;
  if (tag) {
    tag.setPosition(tx, ty + tag.height / 2);
    c.add(tag);
    ty += tagH;
  }
  qt.setPosition(tx, ty + qt.height / 2);
  who.setPosition(tx, ty + qt.height + 6 + who.height / 2);
  c.add([qt, who]);
  const rx = w / 2 - pad - rewW / 2;
  const rew = richText(host, rx, top + topH / 2, questRewardText(q) + (q.chest ? ` + ${t('quest_chest')}` : ''), TYPE.caption + 6, '#ffd36b', true, rewW, false, 3);
  c.add(rew);
  // Ряд 2: прогресс и кнопка.
  const y2 = top + topH + gap + row2H / 2;
  const btnW = 240;
  const cntW = 110;
  const bw = w - 2 * pad - btnW - cntW - 2 * gap;
  const bx = -w / 2 + pad;
  const pg = host.add.graphics();
  pg.fillStyle(0x000000, 0.45);
  pg.fillRoundedRect(bx, y2 - 16, bw, 32, 16);
  pg.fillStyle(done ? 0x9dff5c : 0xffd36b, 1);
  pg.fillRoundedRect(bx, y2 - 16, Math.max(32, (bw * Math.min(q.progress, q.target)) / q.target), 32, 16);
  c.add(pg);
  c.add(uiText(host, bx + bw + gap + cntW / 2, y2, `${Math.min(q.progress, q.target)}/${q.target}`, { w: cntW, size: TYPE.caption, color: done ? '#9dff5c' : C.text, bold: true, lines: 1 }));
  const btnX = w / 2 - pad - btnW / 2;
  if (q.claimed) c.add(uiText(host, btnX, y2, t('quest_claimed'), { w: btnW, size: TYPE.caption, color: '#9dff5c', bold: true, lines: 2 }));
  else if (done) {
    const b = new Button(host, btnX, y2, { w: btnW, h: row2H, label: t('quest_claim'), primary: true, fontSize: TYPE.caption, maxW: btnW, onClick: () => takeQuest(host, q.id) });
    host.tweens.add({ targets: b, scale: 1.04, duration: 500, yoyo: true, repeat: -1 });
    c.add(b);
  } else if (!weekly && rerolls > 0) {
    c.add(new Button(host, btnX, y2, { w: btnW, h: row2H, icon: 'restart', label: t('quest_reroll'), fontSize: TYPE.caption, maxW: btnW, onClick: () => (rerollQuestMeta(q.id) ? (sfx.tap(), showQuests(host)) : sfx.invalid()) }));
  }
  if (q.chest) c.add(uiText(host, btnX, y2, t('quest_street'), { w: btnW, size: TYPE.caption, color: '#ffd36b', lines: 2 }).setVisible(!done && !q.claimed));
  m.add(c, h);
}

export function showQuests(host: VillageHost) {
  sfx.tap();
  const qs = quests();
  const m = newModal(host, 980);
  m.title(t('quests_title'));
  const rr = rerollsLeft();
  for (const q of qs.daily) questCard(host, m, q, false, rr);
  if (qs.weekly) questCard(host, m, qs.weekly, true, 0);
  if (rr > 0) m.text(t('quest_rerolls_left', { n: rr }), TYPE.caption, C.textDim, 1);
  m.open();
}

function takeQuest(host: VillageHost, id: string) {
  const res = claimQuest(id);
  if (!res) return sfx.invalid();
  sfx.win();
  haptics.win();
  host.refresh();
  showQuests(host);
  const parts = [res.coins ? t('reward.coins', { n: res.coins }) : '', res.light ? t('reward.light', { n: res.light }) : '', res.item ? tk(`item.${res.item}`) : '', res.street ? t('street_free', { name: tk(`street.${res.street.replace(':', '.')}`) }) : ''].filter(Boolean).join('  ');
  toastMsg(host, parts);
}

// ---------------------------------------------------------------------------
// Сундук фонарной площади: раз в день — монеты, иногда вещь

export function openChest(host: VillageHost) {
  const res = claimChest();
  if (!res) return;
  sfx.win();
  haptics.win();
  host.refresh();
  const m = newModal(host, 820);
  const ic = host.add.graphics();
  ic.fillStyle(0xffc65c, 0.18);
  ic.fillCircle(0, 0, 110);
  drawIcon(ic, 'chest', 150, 0xd98a1f);
  m.add(ic, 230, 10);
  m.title(t('village_chest_title'), 52);
  m.rich(t('reward.coins', { n: res.coins }), 52, '#ffd36b');
  if (res.item) {
    m.add(itemIcon(host, res.item, 140), 150, 10);
    m.text(t('village_chest_item', { item: tk(`item.${res.item}`) }), 36, C.text, 2, true);
  }
  m.text(t('village_chest_text'), 30, C.textDim, 2);
  m.buttons([new Button(host, 0, 0, { w: 360, h: 110, label: t('restored_ok'), primary: true, onClick: () => host.closeModal() })]);
  m.open();
}
