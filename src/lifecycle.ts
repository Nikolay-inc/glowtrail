// Жизненный цикл: приложение свернули — пауза, звук выключен, сохранение дописано на диск и в облако;
// вернулись — продолжаем. В браузере то же по visibilitychange. Сцены слушают game.events:
// 'app-pause' / 'app-resume' (например, чтобы не считать время в фоне) и 'app-back' (кнопка «Назад» на Android:
// с уровня — на карту; порядок «окно → экран → карта → выйти?» — src/backNav.ts).

import type Phaser from 'phaser';
import { App } from '@capacitor/app';
import { resumeAudio, suspendAudio } from './audio';
import { backAction, openWindows, popBack } from './backNav';
import { Account } from './cloud/account';
import { isNative } from './platform';
import { SaveService } from './save/SaveService';
import { noteBack } from './ui/tap';

export const APP_PAUSE = 'app-pause';
export const APP_RESUME = 'app-resume';
export const APP_BACK = 'app-back';

let paused = false;

export function pauseApp(game: Phaser.Game) {
  if (paused) return;
  paused = true;
  suspendAudio();
  void SaveService.flush();
  void Account.flushSync();
  game.events.emit(APP_PAUSE);
  game.loop.sleep();
}

export function resumeApp(game: Phaser.Game) {
  if (!paused) return;
  paused = false;
  game.loop.wake();
  resumeAudio();
  game.events.emit(APP_RESUME);
}

/**
 * Приложение на переднем плане и активно. В вебе — сразу. Системный запрос ATT вне активного состояния iOS
 * молча отклоняет, а SDK рекламы и покупок незачем будить, пока приложение запускается в фоне.
 */
export async function whenAppActive(): Promise<void> {
  if (!isNative()) return;
  try {
    if ((await App.getState()).isActive) return;
  } catch {
    return;
  }
  await new Promise<void>((resolve) => {
    let handle: { remove: () => Promise<void> } | null = null;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      void handle?.remove().catch(() => undefined);
      resolve();
    };
    App.addListener('appStateChange', ({ isActive }) => isActive && finish())
      .then((h) => (done ? void h.remove().catch(() => undefined) : (handle = h)))
      .catch(finish);
  });
}

/** Первый кадр игры уже на экране (заставку спрятали, игрок видит игру). */
export function firstFrameShown(game: Phaser.Game): Promise<void> {
  if (game.getFrame() > 1) return Promise.resolve();
  return new Promise((resolve) => game.events.once('postrender', () => resolve()));
}

/** Можно запускать рекламу, ATT и покупки: показан первый экран и приложение активно. */
export const appReadyForSdks = (game: Phaser.Game) => firstFrameShown(game).then(whenAppActive);

export function initLifecycle(game: Phaser.Game) {
  document.addEventListener('visibilitychange', () => (document.hidden ? pauseApp(game) : resumeApp(game)));
  if (!isNative()) return;
  void App.addListener('appStateChange', ({ isActive }) => (isActive ? resumeApp(game) : pauseApp(game)));
  void App.addListener('pause', () => pauseApp(game));
  void App.addListener('resume', () => resumeApp(game));
  // Android: «Назад» (и жест predictive back) — закрыть окно → на карту → на карте «Выйти из игры?».
  // Касание, начатое до «Назад», нажатием уже не считается (src/ui/tap.ts): жест от края не открывает окно.
  void App.addListener('backButton', () => {
    noteBack();
    handleBack(game);
  });
}

/** Кнопка «Назад» на Android (src/backNav.ts — порядок действий). */
export function handleBack(game: Phaser.Game) {
  const scenes = game.scene.getScenes(true);
  const act = backAction(
    scenes.map((s) => s.scene.key),
    openWindows(),
    !!document.querySelector('.gt-auth'),
  );
  switch (act.kind) {
    case 'auth':
      return void (document.querySelector('.gt-auth__close') as HTMLButtonElement | null)?.click();
    case 'rules':
      return void (game.scene.getScene('Rules') as unknown as { close: () => void }).close();
    case 'window':
      return void popBack();
    case 'level':
      return void game.events.emit(APP_BACK);
    case 'exit': {
      const menu = game.scene.getScene('Menu');
      return void import('./ui/exitDialog').then((m) => m.showExitDialog(menu));
    }
    case 'go':
      return void scenes[0]?.scene.start(act.scene);
    case 'ignore':
      return;
  }
}
