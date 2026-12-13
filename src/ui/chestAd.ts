// «Сундук за ролик» (Р4, удержание): до 3 сундуков в день, каждый следующий богаче — монеты × глава, третий ещё
// и +1 свет; между сундуками пауза 30 мин (таймер на кнопке). Одно место и один лимит — кнопка на карте (справа
// под шапкой, напротив подарка награды дня) и первая карточка витрины «Покупки» («Бесплатно · ролик»).
// «Без рекламы+» — «Забрать» без ролика. Числа — Remote Config rewarded_chest_* (monetization/rules: chestAdStatus).

import Phaser from 'phaser';
import { sfx } from '../audio';
import { fmt, t } from '../i18n';
import { grantChestAd, rewardMult } from '../meta';
import { adSettingsNow, monetizationNow, monetizationToday, rewardedStateOf } from '../monetization/index';
import { CHEST_AD_COINS, chestAdReward, chestAdStatus, type ChestAdStatus } from '../monetization/rules';
import { SaveService } from '../save/SaveService';
import { rewardedButton } from './adButton';
import { Button, drawIcon } from './draw';
import { richText, toast } from './meta';
import { Modal } from './Modal';
import { timerText } from './modeCards';
import { C } from './theme';
import { SPACE, TYPE } from './typo';
import { uiText } from './UIText';

/** Состояние сундука сейчас: сколько открыто, пауза, следующая награда. */
export function chestStatus(): ChestAdStatus {
  return chestAdStatus(SaveService.load().economy.shop, monetizationToday(), monetizationNow(), adSettingsNow(), rewardMult());
}

/** Показывать ли сундук (место включено, ролики или «Без рекламы+» есть, на сегодня ещё не всё). */
export function chestVisible(): boolean {
  return rewardedStateOf('chest') !== 'hidden' && chestStatus().next !== null;
}

/** Награда значками валют: «+20 {coin}» или «+40 {coin} +1 {light}». */
export function chestRewardText(r: { coins: number; light: number }): string {
  return `+${fmt(r.coins)} {coin}` + (r.light ? ` +${r.light} {light}` : '');
}

/**
 * Сообщение после перерисовки: fn перезапускает сцену (карта, витрина) — тост показываем уже на новой, иначе он
 * исчез бы вместе со старой; не перезапустила — показываем на следующем кадре.
 */
function toastAfter(scene: Phaser.Scene, msg: string, fn: () => void) {
  let shown = false;
  const show = () => {
    if (shown) return;
    shown = true;
    toast(scene, msg);
  };
  scene.events.once(Phaser.Scenes.Events.CREATE, show);
  fn();
  scene.time.delayedCall(0, () => {
    scene.events.off(Phaser.Scenes.Events.CREATE, show);
    show();
  });
}

/** «29:59» — без часов, пока пауза меньше часа. */
const mmss = (ms: number) => (ms < 3_600_000 ? timerText(ms).slice(3) : timerText(ms));

/**
 * Кнопка открытия (ролик / «Забрать» / «Ролик загружается») или неактивная «Следующий через 29:59», пока идёт пауза;
 * пауза кончилась — onReady (окно или экран перерисуются). null — на сегодня всё.
 */
export function chestOpenButton(scene: Phaser.Scene, o: { w: number; h: number; fontSize?: number; primary?: boolean; source: 'map' | 'shop'; onOpened: (r: { coins: number; light: number }) => void; onReady: () => void }): Button | null {
  const st = chestStatus();
  if (!st.next) return null;
  if (st.waitMs > 0) {
    const label = () => t('chest_ad_wait', { time: mmss(chestStatus().waitMs) });
    const btn = new Button(scene, 0, 0, { w: o.w, h: o.h, icon: 'chest', label: label(), fontSize: o.fontSize, onClick: () => undefined }).setEnabled(false);
    const tick = scene.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (!btn.active) return tick.remove();
        if (chestStatus().waitMs <= 0) {
          tick.remove();
          o.onReady();
        } else btn.setLabel(label());
      },
    });
    btn.once(Phaser.GameObjects.Events.DESTROY, () => tick.remove());
    return btn;
  }
  return rewardedButton(scene, 0, 0, {
    place: 'chest',
    label: t('chest_ad_open'),
    w: o.w,
    h: o.h,
    fontSize: o.fontSize,
    primary: o.primary ?? true,
    keepAfterReward: true,
    onReward: () => {
      const r = grantChestAd(o.source);
      sfx.win();
      o.onOpened(r);
    },
  });
}

/** Три сундука дня в ряд: открытые — с галочкой, следующий — подсвечен, награды подписаны значками. */
function chestRow(scene: Phaser.Scene, st: ChestAdStatus, width: number) {
  const c = scene.add.container(0, 0);
  const n = Math.max(1, st.max);
  const gap = SPACE.gap;
  const cw = Math.min(260, (width - gap * (n - 1)) / n);
  const ch = 230;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (cw + gap);
    const done = i < st.opened;
    const next = i === st.opened;
    const g = scene.add.graphics();
    g.fillStyle(next ? 0x3a2e1a : 0x1a2048, done ? 0.55 : 1);
    g.fillRoundedRect(x - cw / 2, -ch / 2, cw, ch, 26);
    if (next) {
      g.lineStyle(5, 0xffc65c, 1);
      g.strokeRoundedRect(x - cw / 2, -ch / 2, cw, ch, 26);
    }
    c.add(g);
    const ig = scene.add.graphics().setPosition(x, -30);
    drawIcon(ig, 'chest', 96, done ? 0x6a72a0 : 0xffd36b);
    ig.setData('icon', true);
    c.add(ig);
    if (done) {
      const ck = scene.add.graphics();
      ck.lineStyle(10, 0x8ef0c8, 1);
      ck.beginPath();
      ck.moveTo(x + cw / 2 - 64, -ch / 2 + 34);
      ck.lineTo(x + cw / 2 - 48, -ch / 2 + 50);
      ck.lineTo(x + cw / 2 - 22, -ch / 2 + 22);
      ck.strokePath();
      c.add(ck);
    }
    const r = chestAdReward(i, rewardMult());
    const label = chestRewardText(r);
    const rt = richText(scene, x, ch / 2 - 46, label, TYPE.caption, done ? C.textDim : C.text, true, cw - 20, false, 1);
    rt.setData('ui', { w: cw - 20, h: 50, src: label });
    c.add(rt);
  }
  return { c, h: ch };
}

/** Окно «Сундук за ролик»: три сундука дня, кнопка открыть / таймер / «на сегодня всё». */
export function showChestAd(scene: Phaser.Scene, onClose?: () => void): Modal {
  const st = chestStatus();
  const free = rewardedStateOf('chest') === 'free';
  const m = new Modal(scene, { w: 920, accent: 0xffd36b, onClose, id: 'chest' });
  m.title(t(free ? 'chest_free_title' : 'chest_ad_title'), TYPE.title, '#ffd36b');
  m.text(t('chest_ad_sub', { n: st.max || CHEST_AD_COINS.length }), TYPE.body, C.textDim, 2);
  const row = chestRow(scene, st, m.inner);
  m.add(row.c, row.h);
  const reopen = () => {
    if (m.isClosed) return;
    m.close(true);
    showChestAd(scene, onClose);
  };
  const btn = chestOpenButton(scene, {
    w: 560,
    h: 130,
    fontSize: TYPE.number,
    source: 'map',
    onReady: reopen,
    onOpened: (r) => {
      m.close(true);
      toastAfter(scene, t('chest_ad_got', { reward: chestRewardText(r) }), () => onClose?.());
    },
  });
  if (btn) m.buttons([btn]);
  else m.text(t('chest_ad_done'), TYPE.body, C.text, 2, true);
  return m.open();
}

/**
 * Кнопка сундука на карте: значок сундука (пульсирует, когда можно открыть); во время паузы — значок и таймер,
 * кнопка прижата к правому краю (x — правый край). Тап — окно сундука. null — сундука сегодня нет.
 */
/** Кнопка сундука на карте: высота и насколько она «дышит» (масштаб пульсации) — для зазоров в шапке. */
export const CHEST_MAP_H = 90;
export const MAP_PULSE = 1.08;

/** Сундук справа в шапке карты: right — правый край, top — верх кнопки (под кнопкой входа / облаком). */
export function addChestMapButton(scene: Phaser.Scene, right: number, top: number, depth: number, onOpen: () => void): Phaser.GameObjects.Container | null {
  const y = top + CHEST_MAP_H / 2;
  if (!chestVisible()) return null;
  const holder = scene.add.container(0, 0).setDepth(depth);
  let pulse: Phaser.Tweens.Tween | null = null;
  const build = () => {
    holder.removeAll(true);
    pulse?.remove();
    pulse = null;
    const st = chestStatus();
    if (!st.next) return;
    const wait = st.waitMs > 0;
    const btn = new Button(scene, 0, y, { w: 120, h: CHEST_MAP_H, icon: 'chest', label: wait ? mmss(st.waitMs) : undefined, fontSize: TYPE.caption + 4, onClick: () => (sfx.tap(), onOpen()) });
    btn.setX(right - btn.buttonWidth / 2);
    // Аудит (hudClashes): кнопка шапки, «дышит» до MAP_PULSE.
    btn.setData('hud', 'chest').setData('hudScale', wait ? 1 : MAP_PULSE);
    holder.add(btn);
    if (!wait) pulse = scene.tweens.add({ targets: btn, scale: MAP_PULSE, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    else {
      const tick = scene.time.addEvent({
        delay: 1000,
        loop: true,
        callback: () => {
          if (!btn.active) return tick.remove();
          const ms = chestStatus().waitMs;
          if (ms <= 0) {
            tick.remove();
            build();
          } else btn.setLabel(mmss(ms));
        },
      });
    }
  };
  build();
  return holder;
}

/**
 * Первая карточка витрины: «Бесплатно · ролик» — сундук дня с наградой и кнопкой (тот же лимит, что на карте).
 * Возвращает высоту карточки (0 — сундука сегодня нет).
 */
export function drawChestCard(scene: Phaser.Scene, left: number, right: number, top: number, card: (x: number, y: number, w: number, h: number, accent?: number) => unknown, refresh: () => void): number {
  if (!chestVisible()) return 0;
  const st = chestStatus();
  const free = rewardedStateOf('chest') === 'free';
  const h = 170;
  const cw = right - left;
  card(left + cw / 2, top + h / 2, cw, h, 0x8ef0c8);
  const ig = scene.add.graphics().setPosition(left + 90, top + h / 2);
  drawIcon(ig, 'chest', 96, 0xffd36b);
  ig.setData('icon', true);
  const btn = chestOpenButton(scene, {
    w: 240,
    h: 96,
    fontSize: 32,
    source: 'shop',
    onReady: refresh,
    onOpened: (r) => toastAfter(scene, t('chest_ad_got', { reward: chestRewardText(r) }), refresh),
  });
  let bw = 0;
  if (btn) {
    btn.setPosition(right - 30 - btn.buttonWidth / 2, top + h / 2);
    bw = btn.buttonWidth;
  }
  const tx = left + 170;
  const tw = right - 60 - bw - tx;
  uiText(scene, tx, top + 48, t(free ? 'chest_free_card' : 'chest_ad_card'), { w: tw, size: 38, color: '#8ef0c8', originX: 0, align: 'left', lines: 1 });
  const sub = t('chest_ad_card_sub', { k: st.opened + 1, n: st.max, reward: chestRewardText(st.next!) });
  const rt = richText(scene, 0, top + 112, sub, 26, C.textDim, false, tw, false, 2);
  rt.setX(tx + (rt.width * rt.scaleX) / 2);
  rt.setData('ui', { w: tw, h: 70, src: sub });
  return h;
}
