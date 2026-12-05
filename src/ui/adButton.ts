// Кнопка «… за ролик» (иконка ролика) и обёртка показа рекламы: на время ролика музыка и звуки игры молчат.
// Состояния (monetization/rules: rewardedState): кнопки нет — место выключено, лимит дня, веб без рекламы;
// «Ролик загружается» — неактивная кнопка, сама включается, когда ролик загрузится (награда не теряется);
// «Смотреть» — иконка ролика и подпись; «Без рекламы+» — «Забрать» без ролика (те же лимиты).
// Не загрузился при показе — сообщение, награды нет, кнопка снова «загружается»; закрыл раньше — «досмотри до конца».

import Phaser from 'phaser';
import { resumeAudio, suspendAudio } from '../audio';
import { t } from '../i18n';
import { logAdOffer, maybeInterstitial, playRewarded, rewardedStateOf } from '../monetization/index';
import type { RewardedPlace, RewardedState } from '../monetization/rules';
import { Button, drawIcon } from './draw';
import { richText, toast } from './meta';
import { C } from './theme';
import { uiText } from './UIText';

/** Показ рекламы без звуков игры (AdMob играет свой звук поверх WebView). */
export async function withAdAudio<T>(fn: () => Promise<T>): Promise<T> {
  suspendAudio('ad');
  try {
    return await fn();
  } finally {
    resumeAudio('ad');
  }
}

export interface RewardedButtonOpts {
  place: RewardedPlace;
  label: string;
  /** Подпись «Без рекламы+» (награда без ролика); по умолчанию — «Забрать». */
  freeLabel?: string;
  w: number;
  h: number;
  fontSize?: number;
  primary?: boolean;
  /** Кнопка не шире (подпись переносится на 2 строки): по умолчанию — ширина экрана. */
  maxW?: number;
  level?: string;
  /** Ролик досмотрен (или «Забрать») — выдать награду. */
  onReward: () => void;
  /** Где показать сообщение (по умолчанию — внизу экрана). */
  toastY?: number;
  /** После награды кнопка не прячется (окно перерисуется само). */
  keepAfterReward?: boolean;
}

/** Как часто кнопка «Ролик загружается» проверяет, не загрузился ли ролик. */
const POLL_MS = 500;

/** Подпись и вид кнопки по состоянию: loading — неактивна, без иконки ролика нет смысла менять. */
interface Face {
  apply(st: RewardedState): void;
}

/**
 * Общая часть обычной и «богатой» кнопки: состояние, опрос «загружается → готов», нажатие, события воронки.
 * Кнопка не создаётся, если место сейчас скрыто.
 */
function wireRewarded(scene: Phaser.Scene, btn: Button, o: RewardedButtonOpts, face: Face, initial: RewardedState) {
  let st = initial;
  let busy = false;
  const set = (next: RewardedState) => {
    if (next === st && next !== 'loading') return;
    const was = st;
    st = next;
    face.apply(st);
    btn.setEnabled(st === 'ready' || st === 'free');
    if (was === 'loading' && st === 'ready') logAdOffer(o.place, 'ready', o.level);
  };
  face.apply(st);
  btn.setEnabled(st === 'ready' || st === 'free');
  logAdOffer(o.place, st, o.level);
  const poll = scene.time.addEvent({
    delay: POLL_MS,
    loop: true,
    callback: () => {
      if (!btn.active || busy || !btn.visible) return;
      const next = rewardedStateOf(o.place);
      // Скрыто (лимит исчерпан в другом месте) — оставляем неактивной, а не прыгаем раскладкой.
      if (next === 'hidden') btn.setEnabled(false);
      else if (next !== st) set(next);
    },
  });
  btn.once(Phaser.GameObjects.Events.DESTROY, () => poll.remove());
  btn.on('pointerup', () => {
    if (busy || (st !== 'ready' && st !== 'free')) return;
    busy = true;
    btn.setEnabled(false);
    const run = st === 'free' ? playRewarded(o.place, o.level) : withAdAudio(() => playRewarded(o.place, o.level));
    void run.then((r) => {
      busy = false;
      if (!btn.scene) return r === 'rewarded' && o.onReward();
      if (r === 'rewarded') {
        if (!o.keepAfterReward) btn.setVisible(false);
        o.onReward();
      } else if (r === 'failed') {
        toast(scene, t('ad_failed'), o.toastY);
        set(rewardedStateOf(o.place) === 'hidden' ? 'loading' : rewardedStateOf(o.place));
      } else {
        btn.setEnabled(true);
        toast(scene, t('ad_not_finished'), o.toastY);
      }
    });
  });
}

/**
 * Кнопка ролика или null, если ролик сейчас предложить нельзя. Показ кнопки пишется в лог (ad_offer_show /
 * ad_unavailable). Подпись меняется: «Смотреть» (o.label, иконка ролика), «Ролик загружается», «Забрать».
 */
export function rewardedButton(scene: Phaser.Scene, x: number, y: number, o: RewardedButtonOpts): Button | null {
  const initial = rewardedStateOf(o.place);
  if (initial === 'hidden') return null;
  const labelOf = (st: RewardedState) => (st === 'free' ? (o.freeLabel ?? t('reward_claim')) : st === 'loading' ? t('ad_loading') : o.label);
  const btn = new Button(scene, x, y, {
    w: o.w,
    h: o.h,
    icon: initial === 'free' ? 'gift' : 'video',
    label: labelOf(initial),
    fontSize: o.fontSize,
    primary: o.primary,
    maxW: o.maxW,
    onClick: () => undefined,
  });
  wireRewarded(scene, btn, o, { apply: (st) => (btn.setIcon(st === 'free' ? 'gift' : 'video'), btn.setLabel(labelOf(st))) }, initial);
  return btn;
}

/**
 * Кнопка ролика с подписью со значками валют (`rich`: «×2: +25 {coin}»): иконка ролика слева, подпись справа.
 * Пока ролик загружается — та же кнопка с подписью «Ролик загружается». null — ролик сейчас предложить нельзя.
 */
export function rewardedRichButton(scene: Phaser.Scene, x: number, y: number, o: Omit<RewardedButtonOpts, 'label'> & { rich: string; freeRich?: string }): Button | null {
  const initial = rewardedStateOf(o.place);
  if (initial === 'hidden') return null;
  const h = o.h;
  const size = o.fontSize ?? Math.round(h * 0.38);
  const color = o.primary ? '#2a1a05' : C.text;
  const btn = new Button(scene, x, y, { w: o.w, h, fontSize: o.fontSize, primary: o.primary, onClick: () => undefined });
  const iconW = h * 0.5;
  const gap = h * 0.16;
  const ig = scene.add.graphics();
  btn.add(ig);
  let label: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform & { width: number; scaleX: number } = richText(scene, 0, 0, o.rich, size, color, true, 0, !!o.primary);
  btn.add(label);
  const apply = (st: RewardedState) => {
    label.destroy();
    label = st === 'loading' ? uiText(scene, 0, 0, t('ad_loading'), { w: 700, size, color, lines: 1 }) : richText(scene, 0, 0, st === 'free' ? (o.freeRich ?? `${t('reward_claim')} · ${o.rich}`) : o.rich, size, color, true, 0, !!o.primary);
    btn.add(label);
    const lw = label.width * label.scaleX;
    const content = iconW + gap + lw;
    btn.fitContent(content);
    label.setX(-content / 2 + iconW + gap + lw / 2);
    ig.clear();
    ig.setPosition(-content / 2 + iconW / 2, 0);
    drawIcon(ig, st === 'free' ? 'gift' : 'video', h * 0.62, o.primary ? 0x2a1a05 : C.icon);
  };
  wireRewarded(scene, btn, { ...o, label: o.rich }, { apply }, initial);
  return btn;
}

/** Межуровневая реклама (если пора и включена флагом) без звуков игры, затем переход. */
export function interstitialThen(c: { levelNum: number; tutorial: boolean; intro: boolean; level?: string }, next: () => void) {
  void maybeInterstitial(c, withAdAudio).finally(next);
}
