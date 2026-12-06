// Окно подтверждения покупки за монеты и свет — общий стиль окон (Modal): картинка → название →
// «Купить за N {coin}» / «Отмена». У недорогих покупок — галочка «Больше не спрашивать» (до CONFIRM_FROM);
// дорогие спрашивают всегда, вернуть подтверждение — «Подтверждать покупки» в профиле.
// Правила — src/core/purchaseConfirm.ts. Не хватает валюты — окна нет: сразу «Не хватает N» (run сам покажет).

import Phaser from 'phaser';
import { sfx } from '../audio';
import { CONFIRM_FROM, needsConfirm, offerSkip, type ConfirmMode } from '../core/purchaseConfirm';
import type { Cost } from '../core/wardrobe';
import { fmt, t } from '../i18n';
import { canAfford } from '../meta';
import { SaveService } from '../save/SaveService';
import { logEvent } from '../storage';
import { Button } from './draw';
import { buttonRichLabel, smartText } from './meta';
import { Modal } from './Modal';
import { tapTarget } from './tap';
import { C } from './theme';
import { SPACE, TYPE } from './typo';

export type BuyArt = { obj: Phaser.GameObjects.GameObject & { setPosition: (x: number, y: number) => unknown }; h: number };

export interface BuyOffer {
  /** id вещи / украшения / улучшения — в лог. */
  id: string;
  name: string;
  cost: Cost;
  /** Картинка над названием (для вещей гардероба — Lumo, уже примеряющий вещь). */
  art?: (scene: Phaser.Scene) => BuyArt;
}

export const confirmMode = (): ConfirmMode => SaveService.load().progress.confirmBuys;

export function setConfirmMode(mode: ConfirmMode) {
  SaveService.update((d) => void (d.progress.confirmBuys = mode));
}

const curToken = (c: Cost) => (c.currency === 'light' ? '{light}' : '{coin}');

/** Купить с подтверждением: run — сама покупка (вызывается сразу, если окно не нужно или валюты не хватает). */
export function confirmBuy(scene: Phaser.Scene, offer: BuyOffer, run: () => void): Modal | null {
  const mode = confirmMode();
  if (!canAfford(offer.cost) || !needsConfirm(offer.cost, mode)) {
    run();
    return null;
  }
  sfx.tap();
  logEvent({ ev: 'purchase_confirm_shown', item: offer.id, amount: offer.cost.amount, currency: offer.cost.currency });
  const m = new Modal(scene, { w: 820 });
  if (offer.art) {
    const a = offer.art(scene);
    m.add(a.obj, a.h);
  }
  m.title(offer.name);
  let skip = false;
  if (offerSkip(offer.cost, mode)) {
    const box = checkbox(scene, m.inner, t('confirm_dont_ask', { n: CONFIRM_FROM[offer.cost.currency], cur: curToken(offer.cost) }), (v) => (skip = v));
    m.add(box.c, box.h, SPACE.gap + 12);
  }
  const buy = buttonRichLabel(
    new Button(scene, 0, 0, {
      w: 360,
      h: 110,
      primary: true,
      maxW: m.inner,
      onClick: () => {
        if (skip) {
          setConfirmMode('expensive');
          logEvent({ ev: 'purchase_confirm_skip_on', item: offer.id, amount: offer.cost.amount, currency: offer.cost.currency });
        }
        m.close(true);
        run();
      },
    }),
    t(offer.cost.currency === 'light' ? 'buy_for_light' : 'buy_for', { n: fmt(offer.cost.amount) }),
    TYPE.body + 6,
    true,
  );
  const cancel = new Button(scene, 0, 0, { w: 260, h: 110, label: t('cancel'), fontSize: TYPE.body + 4, onClick: () => m.close() });
  m.buttons([cancel, buy]);
  return m.open();
}

/** Галочка с подписью (подпись может содержать значки валют), касание по всей строке. */
function checkbox(scene: Phaser.Scene, w: number, label: string, onChange: (v: boolean) => void) {
  const c = scene.add.container(0, 0);
  const S = 64;
  const g = scene.add.graphics();
  let on = false;
  const draw = () => {
    g.clear();
    g.fillStyle(on ? C.primary : 0x000000, on ? 1 : 0.35);
    g.fillRoundedRect(-S / 2, -S / 2, S, S, 14);
    g.lineStyle(4, on ? C.primary : C.buttonEdge, 1);
    g.strokeRoundedRect(-S / 2, -S / 2, S, S, 14);
    if (on) {
      g.lineStyle(9, 0x2a1a05, 1);
      g.beginPath();
      g.moveTo(-S * 0.26, 0);
      g.lineTo(-S * 0.06, S * 0.2);
      g.lineTo(S * 0.28, -S * 0.22);
      g.strokePath();
    }
  };
  draw();
  const tw = w - S - SPACE.gap;
  const txt = smartText(scene, 0, 0, label, { w: tw, size: TYPE.caption + 4, color: C.text, bold: false, lines: 2, originX: 0 });
  const th = Math.max(S, txt.height * txt.scaleY);
  const tW = Math.min(tw, txt.width * txt.scaleX);
  // Галочка и подпись — одной группой по центру окна.
  const left = -(S + SPACE.gap + tW) / 2;
  g.setPosition(left + S / 2, 0);
  txt.setX(left + S + SPACE.gap + (txt instanceof Phaser.GameObjects.Text ? 0 : (txt.width * txt.scaleX) / 2));
  c.add([g, txt]);
  const zone = scene.add.zone(0, 0, w, th + 20);
  c.add(zone);
  tapTarget(zone, () => {
    on = !on;
    sfx.tap();
    draw();
    onChange(on);
  });
  return { c, h: th };
}
