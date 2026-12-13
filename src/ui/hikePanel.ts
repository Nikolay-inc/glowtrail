// Окно «Ночного похода»: в будни — таймер до пятницы 18:00 и награда этих выходных; в выходные — цепочка из
// 5 этапов с наградами, 3 огонька, правила коротко и кнопка «Идти: этап N». Огоньки погасли — «Продолжить»
// за ролик (один раз за выходные; в вебе, без рекламы или при выключенном ролике — за свет).

import Phaser from 'phaser';
import { HIKE_CONTINUE_LIGHT, HIKE_LIGHTS, HIKE_REWARDS, HIKE_STAGE_COUNT } from '../core/hike';
import { t, tk } from '../i18n';
import { hikeContinue, hikeStatus } from '../modes';
import { rewardMult, wallet } from '../meta';
import { remote } from '../analytics/remoteConfig';
import { rewardedReady } from '../monetization/index';
import { rewardedButton } from './adButton';
import { Button } from './draw';
import { itemIcon } from './itemPreview';
import { buttonRichLabel, drawCoin, drawLight } from './meta';
import { Modal } from './Modal';
import { drawFlame, timerText } from './modeCards';
import { showNotEnough } from './notEnough';
import { C } from './theme';
import { uiText } from './UIText';
import { TYPE } from './typo';

export interface HikePanelOpts {
  /** Начать этап stage (1–5). */
  onGo: (stage: number) => void;
  onClose?: () => void;
  /** Окно перерисовать (после продолжения). */
  reopen?: () => void;
}

/** Цепочка этапов: кружки с номерами, пройденные светятся; под каждым — награда. */
function chain(scene: Phaser.Scene, w: number, stage: number): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  c.add(g);
  const step = w / HIKE_STAGE_COUNT;
  const x0 = -w / 2 + step / 2;
  g.lineStyle(8, 0x3a4690, 1);
  g.lineBetween(x0, -28, x0 + step * (HIKE_STAGE_COUNT - 1), -28);
  if (stage > 1) {
    g.lineStyle(8, 0xffd36b, 1);
    g.lineBetween(x0, -28, x0 + step * (Math.min(stage, HIKE_STAGE_COUNT) - 1), -28);
  }
  const mult = rewardMult();
  HIKE_REWARDS.forEach((r, i) => {
    const x = x0 + i * step;
    const passed = i < stage;
    const next = i === stage;
    g.fillStyle(passed ? 0xffd36b : next ? 0x3a4690 : 0x1e2448, 1);
    g.fillCircle(x, -28, 40);
    g.lineStyle(5, next ? 0xffb84d : passed ? 0xfff1cc : 0x4a57a8, 1);
    g.strokeCircle(x, -28, 40);
    c.add(uiText(scene, x, -28, String(i + 1), { w: 60, lines: 1, size: 38, color: passed ? '#2a1a05' : C.text, bold: true }));
    if (r.chest) {
      const cg = scene.add.graphics();
      cg.fillStyle(0x6a3f22, 1);
      cg.fillRoundedRect(x - 30, 34, 60, 24, { tl: 12, tr: 12, bl: 2, br: 2 });
      cg.fillStyle(0x8a5a33, 1);
      cg.fillRoundedRect(x - 30, 58, 60, 30, 4);
      cg.fillStyle(0x9cc8ff, 1);
      cg.fillRect(x - 5, 34, 10, 54);
      c.add(cg);
    } else {
      const rg = scene.add.graphics();
      drawCoin(rg, x - 34, 54, 17);
      c.add(rg);
      c.add(uiText(scene, x - 12, 54, String(Math.round(r.coins * mult)), { w: step - 40, lines: 1, size: TYPE.caption, color: '#ffd45a', bold: true, originX: 0, align: 'left' }));
      if (r.light) {
        drawLight(rg, x - 34, 100, 16);
        c.add(uiText(scene, x - 12, 100, `+${r.light}`, { w: step - 40, lines: 1, size: TYPE.caption, color: '#ffc65c', bold: true, originX: 0, align: 'left' }));
      }
    }
  });
  return c;
}

export function showHikePanel(scene: Phaser.Scene, o: HikePanelOpts): Modal {
  const h = hikeStatus();
  const st = h.state;
  const m = new Modal(scene, { w: 960, accent: 0x9cc8ff, onClose: o.onClose, id: 'hike' });
  m.title(t('hike_title'), 58, '#cfe6ff');
  m.text(h.window.open ? t('hike_ends_in', { time: timerText(h.msLeft) }) : t('hike_starts_in', { time: timerText(h.msLeft) }), 32, h.window.open ? '#c8ff7a' : C.textDim, 2, true);
  m.add(chain(scene, m.inner, st.stage), 150, 16);
  // Огоньки похода.
  const lights = scene.add.container(0, 0);
  const lg = scene.add.graphics();
  lights.add(lg);
  for (let i = 0; i < HIKE_LIGHTS; i++) drawFlame(lg, -m.inner / 2 + 40 + i * 70, 0, 28, i < st.lights);
  lights.add(uiText(scene, -m.inner / 2 + 40 + HIKE_LIGHTS * 70, 0, t('hike_lights', { n: st.lights }), { w: m.inner - HIKE_LIGHTS * 70 - 40, lines: 2, size: TYPE.caption, color: C.text, bold: true, originX: 0, align: 'left' }));
  m.add(lights, 76, 16);
  // Награда этих выходных — вещь из сундука.
  const prize = scene.add.container(0, 0);
  const pg = scene.add.graphics();
  pg.fillStyle(0x1e2448, 1);
  pg.fillRoundedRect(-m.inner / 2, -64, m.inner, 128, 28);
  prize.add(pg);
  if (h.chestItem) {
    prize.add(itemIcon(scene, h.chestItem, 104).setPosition(-m.inner / 2 + 76, 0));
    prize.add(uiText(scene, -m.inner / 2 + 146, 0, t('hike_prize', { name: tk(`item.${h.chestItem}`) }), { w: m.inner - 176, lines: 2, size: TYPE.caption, color: C.text, bold: true, originX: 0, align: 'left' }));
  } else prize.add(uiText(scene, 0, 0, t('hike_collection_done', { n: 3 }), { w: m.inner - 40, lines: 2, size: TYPE.caption, color: C.text, bold: true }));
  m.add(prize, 128, 16);
  m.text(t('hike_rules'), 28, C.textDim, 3);
  const ok = () => new Button(scene, 0, 0, { w: 320, h: 110, label: t('rule_ok'), onClick: () => m.close() });
  if (!h.window.open) {
    m.buttons([ok()]);
  } else if (h.complete) {
    m.text(t('hike_complete'), 34, '#c8ff7a', 2, true);
    m.buttons([ok()]);
  } else if (h.over) {
    if (!h.canContinue) {
      m.text(t('hike_over'), 32, '#ffb3a0', 2, true);
      m.buttons([ok()]);
    } else {
      m.text(t('hike_out_of_lights'), 32, '#ffb3a0', 2, true);
      const resume = () => {
        m.close(true);
        o.reopen?.();
      };
      const byAd = remote('hike_continue_by_ad') && rewardedReady('hike_continue');
      const btns: Button[] = [];
      if (byAd) {
        const ad = rewardedButton(scene, 0, 0, { place: 'hike_continue', label: t('hike_continue_ad'), freeLabel: t('hike_continue_free'), w: 520, h: 120, primary: true, onReward: () => hikeContinue('ad') && resume() });
        if (ad) btns.push(ad);
      } else {
        const b = new Button(scene, 0, 0, {
          w: 520,
          h: 120,
          primary: true,
          onClick: () => {
            if (wallet().light < HIKE_CONTINUE_LIGHT) return showNotEnough(scene, 'light', HIKE_CONTINUE_LIGHT - wallet().light);
            if (hikeContinue('light')) resume();
          },
        });
        buttonRichLabel(b, t('hike_continue_light', { n: HIKE_CONTINUE_LIGHT }), 40);
        btns.push(b);
      }
      m.buttons(btns.length ? btns : [ok()]);
    }
  } else {
    m.buttons([new Button(scene, 0, 0, { w: 460, h: 130, icon: 'play', label: t('hike_go', { n: st.stage + 1 }), primary: true, fontSize: 48, onClick: () => (m.close(true), o.onGo(st.stage + 1)) })]);
  }
  return m.open();
}
