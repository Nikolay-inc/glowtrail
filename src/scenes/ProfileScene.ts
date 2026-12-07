// Экран «Профиль»: Lumo в надетом образе, имя (можно сменить), сводка, настройки (звук, вибрация,
// статистика, «Как играть»), образ (кнопка в гардероб) и язык интерфейса (ru / en / uk, по умолчанию — системы);
// в приложении — «Настройки конфиденциальности» (форма Google UMP) и «Восстановить покупки».

import { confirmMode, setConfirmMode } from '../ui/confirmBuy';
import Phaser from 'phaser';
import { LEVELS } from '../levels/index';
import { getMusicVolume, getSfxVolume, isMusicOn, isMuted, setMusicOn, setMusicVolume, setMuted, setSfxVolume, sfx } from '../audio';
import { Slider } from '../ui/slider';
import { isVibrationOn, setVibration } from '../haptics';
import { displayName, getProfile, levelsPassed, totalStars } from '../profile';
import { WARDROBE } from '../core/wardrobe';
import { getLocale, LANGS, loadLang, setLocale, systemLang, t, type Lang } from '../i18n';
import { loadFontsFor } from '../ui/fonts';
import { getEconomy } from '../meta';
import { logEvent } from '../storage';
import { analyticsOn, setAnalyticsChoice } from '../analytics/index';
import { privacyOptionsAvailable, restoreShown, showPrivacyOptions } from '../monetization/index';
import { applyConsentAnalytics } from './ConsentScene';
import { restoreButton } from '../ui/storeUi';
import { SaveService } from '../save/SaveService';
import { Modal } from '../ui/Modal';
import { uiText } from '../ui/UIText';
import { ALL_RULES } from '../tutorial';
import { addBackground, Button, createAvatarBadge, layoutRow, text, type IconName } from '../ui/draw';
import { showNameDialog } from '../ui/NameDialog';
import { addTabBar, toast } from '../ui/meta';
import { openPrivacy, openTerms, sendFeedback } from '../feedback';
import { versionLabel } from '../version';
import { currentEnvironment, nativeDebug, sentryOn, sentryTestJs, sentryTestNative } from '../monitoring/sentry';
import { isNative } from '../platform';
import { reminderChoice, setReminderOn } from '../notify';
import { currentLook } from '../ui/skins';
import { Account } from '../cloud/account';
import { openAuthDialog } from '../ui/AuthDialog';
import { edgeRows, stretchLayout } from '../ui/viewport';
import { C, W } from '../ui/theme';

/** Отладочная сборка: dev-сервер, debug APK, Debug в Xcode. */
const debugBuild = () => import.meta.env.DEV || nativeDebug();

const MAX_STARS = () => LEVELS.length * 3;

export class ProfileScene extends Phaser.Scene {
  constructor() {
    super('Profile');
  }

  create() {
    const bounds = stretchLayout(this);
    addBackground(this);
    this.cameras.main.fadeIn(200, 11, 15, 39);
    const profile = getProfile();
    const stars = totalStars();
    const look = currentLook();
    const { topY, rowY } = edgeRows(bounds);

    text(this, W / 2, topY, t('tab_profile'), 64, C.text, true, { w: W - 120 });

    // Lumo в надетом костюме и имя
    createAvatarBadge(this, W / 2, topY + 230, 130, look, { selected: true, animate: true });
    const name = text(this, W / 2, topY + 410, displayName(profile), 64, C.text, true, { w: W - 260 });
    const edit = this.add.graphics();
    drawEditIcon(edit, 40, C.icon);
    edit.setPosition(name.x + name.width / 2 + 45, topY + 410);
    const nameZone = this.add.zone(W / 2, topY + 410, Math.max(400, name.width + 160), 110).setInteractive({ useHandCursor: true });
    nameZone.on('pointerup', () => {
      sfx.tap();
      showNameDialog(this, { title: t('name_title'), withAvatars: false, secondary: 'cancel', onClose: () => this.scene.restart() });
    });

    // Сводка: 4 карточки в ряд
    const cards: [string, string][] = [
      [t('fraction', { a: stars, b: MAX_STARS() }), t('profile_stars', { n: stars })],
      [t('fraction', { a: levelsPassed(), b: LEVELS.length }), t('profile_levels', { n: levelsPassed() })],
      [String(profile.dayStreak), t('profile_days', { n: profile.dayStreak })],
      [String(profile.hintsUsed), t('profile_hints', { n: profile.hintsUsed })],
    ];
    const g = this.add.graphics();
    cards.forEach(([value, label], i) => {
      const x = W / 2 + (i - 1.5) * 245;
      const y = topY + 560;
      g.fillStyle(0x000000, 0.25);
      g.fillRoundedRect(x - 112, y - 65 + 6, 224, 140, 30);
      g.fillStyle(C.card, 1);
      g.fillRoundedRect(x - 112, y - 65, 224, 140, 30);
      text(this, x, y - 15, value, 46, i === 0 ? '#ffd36b' : C.text, true, { w: 200 });
      text(this, x, y + 40, label, 26, C.textDim, false, { w: 204, lines: 2, h: 60 });
    });

    // Настройки: звук (окно с выключателями и громкостью музыки и эффектов), вибрация, статистика, «Как играть»
    const sy = topY + 740;
    const col = (i: number) => W / 2 + (i - 1.5) * 235;
    const soundIcon = (): IconName => (isMusicOn() || !isMuted() ? 'sound' : 'mute');
    const soundBtn: Button = new Button(this, col(0), sy, {
      w: 200,
      h: 116,
      icon: soundIcon(),
      onClick: () => {
        sfx.tap();
        this.showSound(() => soundBtn.setIcon(soundIcon()));
      },
    });
    const toggle = (i: number, setting: string, on: () => boolean, set: (v: boolean) => void, iconOn: IconName, iconOff: IconName) => {
      const b: Button = new Button(this, col(i), sy, {
        w: 200,
        h: 116,
        icon: on() ? iconOn : iconOff,
        onClick: () => {
          set(!on());
          b.setIcon(on() ? iconOn : iconOff);
          logEvent({ ev: 'settings_change', item: setting, value: on() ? 'on' : 'off' });
          sfx.tap();
        },
      });
    };
    toggle(1, 'vibration', isVibrationOn, setVibration, 'vibrate', 'novibrate');
    new Button(this, col(2), sy, { w: 200, h: 116, icon: 'stats', onClick: () => this.go('Stats') });
    new Button(this, col(3), sy, {
      w: 200,
      h: 116,
      icon: 'help',
      onClick: () => {
        sfx.tap();
        this.scene.launch('Rules', { cards: [...ALL_RULES], from: 'Profile', menuMode: true });
        this.scene.pause();
      },
    });
    [t('set_sound'), t('set_vibration'), t('set_stats'), t('tutorial_replay')].forEach((l, i) => text(this, col(i), sy + 92, l, 24, C.textDim, false, { w: 215, lines: 2, h: 66 }));

    // Образ: Lumo, сколько вещей, кнопка «Гардероб» (выбор и покупка — в магазине)
    const e = getEconomy();
    const cy = topY + 960;
    const cg = this.add.graphics();
    cg.fillStyle(0x000000, 0.25);
    cg.fillRoundedRect(W / 2 - 440, cy - 80 + 6, 880, 160, 36);
    cg.fillStyle(C.card, 1);
    cg.fillRoundedRect(W / 2 - 440, cy - 80, 880, 160, 36);
    createAvatarBadge(this, W / 2 - 340, cy, 62, look);
    const wbtn = new Button(this, 0, cy, { w: 230, h: 96, icon: 'wardrobe', label: t('wardrobe'), fontSize: 34, primary: true, maxW: 360, onClick: () => this.go('Shop', { tab: 'wardrobe' }) });
    wbtn.setX(W / 2 + 420 - wbtn.buttonWidth / 2);
    const tw = W / 2 + 420 - wbtn.buttonWidth - 30 - (W / 2 - 250);
    uiText(this, W / 2 - 250, cy - 22, t('profile_look'), { w: tw, size: 40, originX: 0, align: 'left' });
    uiText(this, W / 2 - 250, cy + 28, t('profile_items', { n: e.wardrobe.owned.length, total: WARDROBE.length }), { w: tw, size: 28, color: C.textDim, bold: false, originX: 0, align: 'left' });

    // Язык интерфейса
    const langBtn = new Button(this, W / 2, cy + 150, { w: 520, h: 96, icon: 'globe', label: t('language_button', { lang: t(`lang_${getLocale() === 'qps' ? 'en' : getLocale()}` as 'lang_en') }), fontSize: 34, onClick: () => this.chooseLanguage() });
    // Напоминание о «Ежедневной тропе» в 19:00 — только в приложении.
    if (isNative() || (globalThis as { __glowAudit?: boolean }).__glowAudit) {
      const remLabel = () => t(reminderChoice() === 'on' ? 'set_reminder_on' : 'set_reminder_off');
      const rem: Button = new Button(this, W / 2, cy + 150, {
        w: 300,
        h: 96,
        icon: 'lantern',
        label: remLabel(),
        fontSize: 30,
        onClick: () => {
          sfx.tap();
          void setReminderOn(reminderChoice() !== 'on').then(() => {
            if (!this.scene.isActive()) return;
            rem.setLabel(remLabel());
            logEvent({ ev: 'settings_change', item: 'reminder', value: reminderChoice() === 'on' ? 'on' : 'off' });
          });
        },
      });
      layoutRow([langBtn, rem], W / 2, 24);
    }

    // Средний ряд: в приложении — «Восстановить покупки» (требование App Store), в вебе — анонимная статистика.
    // Статистика и форма согласия Google (UMP) — ещё и в окне «Конфиденциальность».
    const statsLabel = () => t(analyticsOn() ? 'set_analytics_on' : 'set_analytics_off');
    const midY = (cy + 150 + rowY - 320) / 2 + 56;
    // «Подтверждать покупки»: всегда / только дорогие (галочка «Больше не спрашивать» в окне покупки).
    const confirmLabel = () => t(confirmMode() === 'expensive' ? 'set_confirm_buys_expensive' : 'set_confirm_buys_all');
    const confirmBtn: Button = new Button(this, W / 2, midY - 112, {
      w: 640,
      h: 88,
      icon: 'shield',
      label: confirmLabel(),
      fontSize: 30,
      onClick: () => {
        sfx.tap();
        setConfirmMode(confirmMode() === 'expensive' ? '' : 'expensive');
        confirmBtn.setLabel(confirmLabel());
        logEvent({ ev: 'settings_change', item: 'confirm_buys', value: confirmMode() === 'expensive' ? 'expensive' : 'all' });
      },
    });
    // «Восстановить покупки» — только когда в сторе есть товары (иначе покупок в игре не видно вовсе); вместо неё — статистика.
    if (restoreShown()) restoreButton(this, W / 2, midY, { w: 640, h: 88, fontSize: 30 });
    else {
      const statsBtn: Button = new Button(this, W / 2, midY, {
        w: 640,
        h: 88,
        icon: 'stats',
        label: statsLabel(),
        fontSize: 30,
        onClick: () => {
          sfx.tap();
          setAnalyticsChoice(analyticsOn() ? 'no' : 'yes', 'profile');
          statsBtn.setLabel(statsLabel());
        },
      });
    }

    // Аккаунт: гость — предложение войти; вошёл — email и управление аккаунтом.
    const user = Account.user;
    const label = user ? shortEmail(user.email) : t('login_or_register');
    new Button(this, W / 2, rowY - 190, {
      w: 760,
      h: 104,
      icon: user ? 'cloud' : 'user',
      label,
      fontSize: user ? 34 : 36,
      primary: !user,
      onClick: () => {
        sfx.tap();
        openAuthDialog(user ? 'account' : 'register', { onClose: () => this.scene.isActive() && this.scene.restart() });
      },
    });
    const ver = text(this, W / 2, rowY - 115, t('profile_id_version', { id: profile.playerId.slice(0, 8), version: versionLabel() }), 24, C.textDim, false, { w: W - 80 }).setAlpha(0.5);
    // Отладочное меню — только в отладочных сборках (debug APK, Debug в Xcode, dev-сервер): тап по версии.
    if (debugBuild()) ver.setAlpha(0.9).setInteractive({ useHandCursor: true }).on('pointerup', () => this.showDebugMenu());
    // «Написать в поддержку» (письмо с версией, сборкой, id игрока и статистикой) и политика конфиденциальности.
    const feedbackBtn = new Button(this, W / 2 - 200, rowY - 320, {
      w: 380,
      h: 96,
      icon: 'copy',
      label: t('feedback'),
      fontSize: 32,
      onClick: () => {
        sfx.tap();
        void sendFeedback().then(() => toast(this, t('feedback_ok'), rowY - 440));
      },
    });
    const privacyBtn = new Button(this, W / 2 + 200, rowY - 320, { w: 380, h: 96, icon: 'lock', label: t('privacy'), fontSize: 30, onClick: () => (sfx.tap(), this.showPrivacy()) });
    layoutRow([feedbackBtn, privacyBtn], W / 2, 24);
    addTabBar(this, 'Profile', rowY + 40, (k) => this.go(k));

    // Вошли/вышли или облако подтянуло прогресс с другого устройства — обновляем экран.
    const off = Account.on((ev) => {
      if (ev.type === 'changed' || (ev.type === 'sync' && ev.status === 'synced' && !this.syncedOnce)) {
        this.syncedOnce = ev.type === 'sync';
        this.scene.restart();
      }
    });
    this.events.once('shutdown', off);
  }

  private syncedOnce = false;

  /**
   * Окно «Звук»: для музыки и для эффектов — выключатель (иконка) и ползунок громкости 0–100 %.
   * Музыка меняется сразу, эффекты — пример звука, когда палец отпущен. Настройки устройства (в облако не уходят).
   */
  showSound(onClose?: () => void) {
    const m = new Modal(this, { w: 900, onClose });
    m.title(t('sound_title'), 56);
    const row = (label: string, setting: 'music' | 'sounds', on: () => boolean, set: (v: boolean) => void, iconOn: IconName, iconOff: IconName, get: () => number, setVol: (v: number) => void, sample: () => void) => {
      m.add(uiText(this, 0, 0, label, { w: m.inner, size: 34, color: C.textDim, bold: false }), 44, 8);
      const c = this.add.container(0, 0);
      const bw = 130;
      const sw = m.inner - bw - 70;
      const slider = new Slider(this, m.inner / 2 - sw / 2 - 20, 0, {
        w: sw,
        value: get(),
        onChange: (v) => setting === 'music' && setVol(v),
        onCommit: (v) => {
          setVol(v);
          logEvent({ ev: 'settings_change', item: `${setting}_volume`, value: String(Math.round(v * 100)) });
          if (setting === 'sounds') sample();
        },
      }).setEnabled(on());
      const b: Button = new Button(this, -m.inner / 2 + bw / 2, 0, {
        w: bw,
        h: 100,
        icon: on() ? iconOn : iconOff,
        onClick: () => {
          set(!on());
          b.setIcon(on() ? iconOn : iconOff);
          slider.setEnabled(on());
          logEvent({ ev: 'settings_change', item: setting, value: on() ? 'on' : 'off' });
          sfx.tap();
        },
      });
      c.add([b, slider]);
      m.add(c, 104, 28);
    };
    row(t('set_music'), 'music', isMusicOn, setMusicOn, 'music', 'nomusic', getMusicVolume, setMusicVolume, () => undefined);
    row(t('set_sounds'), 'sounds', () => !isMuted(), (v) => setMuted(!v), 'sound', 'mute', getSfxVolume, setSfxVolume, () => sfx.place(2, false));
    m.open();
    return m;
  }

  /** Отладочное меню (только отладочные сборки): тестовые ошибки Sentry — JS и нативный краш. Тексты не переводятся. */
  showDebugMenu() {
    const m = new Modal(this, { w: 820 });
    m.title('Debug', 48);
    m.text(sentryOn() ? `Sentry: ${currentEnvironment()}` : 'Sentry: off (no DSN)');
    m.buttons([new Button(this, 0, 0, { w: 640, h: 96, icon: 'bulb', label: 'Sentry: JS error', fontSize: 32, onClick: () => void setTimeout(() => sentryTestJs()) })]);
    m.buttons([new Button(this, 0, 0, { w: 640, h: 96, icon: 'close', label: 'Sentry: native crash', fontSize: 32, onClick: () => sentryTestNative() })]);
    m.open();
  }

  /** Выбор языка: ru / en / uk; «как в системе» — снять выбор. */
  /** «Конфиденциальность»: политика, условия использования, «Настройки конфиденциальности» (форма Google UMP, в приложении), анонимная статистика. */
  showPrivacy() {
    const m = new Modal(this, { w: 900 });
    m.title(t('privacy'), 56);
    const statsLabel = () => t(analyticsOn() ? 'set_analytics_on' : 'set_analytics_off');
    const stats: Button = new Button(this, 0, 0, {
      w: 700,
      h: 96,
      icon: 'stats',
      label: statsLabel(),
      fontSize: 32,
      onClick: () => {
        sfx.tap();
        setAnalyticsChoice(analyticsOn() ? 'no' : 'yes', 'profile');
        stats.setLabel(statsLabel());
      },
    });
    if (privacyOptionsAvailable()) {
      m.buttons([
        new Button(this, 0, 0, {
          w: 700,
          h: 96,
          icon: 'shield',
          label: t('privacy_settings'),
          fontSize: 32,
          onClick: () => {
            sfx.tap();
            void showPrivacyOptions().then((r) => {
              applyConsentAnalytics(r?.analytics ?? null);
              if (stats.scene) stats.setLabel(statsLabel());
            });
          },
        }),
      ]);
    }
    m.buttons([stats]);
    m.buttons([new Button(this, 0, 0, { w: 700, h: 96, icon: 'lock', label: t('privacy_policy'), fontSize: 32, onClick: () => (sfx.tap(), openPrivacy()) })]);
    m.buttons([new Button(this, 0, 0, { w: 700, h: 96, icon: 'scroll', label: t('terms_of_use'), fontSize: 32, onClick: () => (sfx.tap(), openTerms()) })]);
    m.open();
    return m;
  }

  private chooseLanguage() {
    sfx.tap();
    // 33 языка — сеткой в 2 столбца, названия на самих языках.
    const m = new Modal(this, { w: 1000 });
    m.title(t('language_title'), 56);
    let busy = false;
    const pick = (l: Lang | '') => {
      if (busy) return;
      busy = true;
      const before = getLocale();
      const next = l || systemLang();
      SaveService.update((d) => {
        d.progress.language = l;
      });
      // Таблица языка и шрифт его письма — до перерисовки (чанк в бандле, без сети).
      void Promise.all([loadLang(next), loadFontsFor(next)])
        .catch(() => undefined)
        .then(() => {
          setLocale(next);
          logEvent({ ev: 'language_change', item: `${before}->${next}` });
          m.close(true);
          this.scene.restart();
        });
    };
    const cur = SaveService.load().progress.language;
    // «Как в системе» — во всю ширину, под ним языки сеткой 2 × 17; свои отступы (не стек окна) — чтобы влезло
    // на 375x667 со шрифтом не мельче 13 pt.
    const cells: [Lang | '', string][] = [['', t('lang_system')], ...LANGS.map((l): [Lang, string] => [l, t(`lang_${l}` as 'lang_en')])];
    const cols = 2;
    const gx = 16;
    const gy = 8;
    const bh = 80;
    const bw = Math.floor((m.inner - gx * (cols - 1)) / cols);
    const rows = 1 + Math.ceil(LANGS.length / cols);
    const gridH = rows * bh + (rows - 1) * gy;
    const grid = this.add.container(0, 0);
    cells.forEach(([l, label], i) => {
      const wide = i === 0;
      const k = i - 1;
      const x = wide ? 0 : -m.inner / 2 + bw / 2 + (k % cols) * (bw + gx);
      const y = -gridH / 2 + bh / 2 + (wide ? 0 : 1 + Math.floor(k / cols)) * (bh + gy);
      const w = wide ? m.inner : bw;
      grid.add(new Button(this, x, y, { w, maxW: w, h: bh, label, primary: cur === l, fontSize: 40, onClick: () => pick(l) }));
    });
    m.add(grid, gridH);
    m.open();
  }

  private go(scene: string, data?: object) {
    sfx.tap();
    this.cameras.main.fadeOut(150, 11, 15, 39);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(scene, data));
  }
}

/** Длинный email укорачиваем, чтобы влез в кнопку. */
function shortEmail(email: string | null): string {
  if (!email) return t('account');
  return email.length > 26 ? `${email.slice(0, 23)}…` : email;
}

/** Карандаш «изменить». */
function drawEditIcon(g: Phaser.GameObjects.Graphics, s: number, color: number) {
  g.fillStyle(color, 0.8);
  g.fillPoints(
    [
      [-0.38, 0.38],
      [-0.3, 0.12],
      [0.18, -0.36],
      [0.36, -0.18],
      [-0.12, 0.3],
    ].map(([x, y]) => new Phaser.Math.Vector2(x * s, y * s)),
    true,
  );
}
