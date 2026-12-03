// «Написать в поддержку»: письмо на адрес поддержки с версией, сборкой, id игрока, устройством и статистикой.
// Полная статистика копируется в буфер обмена (письмо по ссылке mailto ограничено по длине), в само письмо
// уходит начало статистики. Тот же адрес — в политике конфиденциальности (site/privacy.html → privacy.html в сборке).

import { t } from './i18n';
import { LEVELS } from './levels/index';
import { platform, WEB_URL } from './platform';
import { statsText } from './storage';
import { SaveService } from './save/SaveService';
import { APP_BUILD, APP_VERSION } from './version';

/** Почта поддержки игры (публичный адрес; он же — в site/privacy.html, проверяет тест). */
export const SUPPORT_EMAIL = 'severgamessupport@gmail.com';
export const PRIVACY_URL = `${WEB_URL}privacy.html`;
/** Условия использования (public/terms.html). */
export const TERMS_URL = `${WEB_URL}terms.html`;
/** Сколько символов статистики кладём прямо в письмо (длинные mailto-ссылки почтовые программы обрезают). */
const BODY_STATS = 1400;

export interface Feedback {
  subject: string;
  body: string;
  /** Полный текст для буфера обмена. */
  full: string;
  url: string;
}

/** Собрать письмо. Чистая функция — проверяется тестом. */
export function buildFeedback(to: string, stats: string, info: { version: string; build: number; playerId: string; platform: string; device: string }): Feedback {
  const head = [
    t('fb_version', { v: info.version }),
    t('fb_build', { v: info.build }),
    t('fb_player', { v: info.playerId }),
    t('fb_platform', { v: info.platform }),
    t('fb_device', { v: info.device }),
  ].join('\n');
  const full = `${head}\n\n${stats}`;
  const cut = stats.length > BODY_STATS ? `${stats.slice(0, BODY_STATS)}\n${t('fb_cut')}` : stats;
  const body = `${t('fb_hello')}\n\n\n\n— — —\n${head}\n\n${cut}`;
  const subject = t('fb_subject', { v: `${info.version} (${info.build})` });
  const url = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { subject, body, full, url };
}

/** Открыть письмо в поддержку: статистику — в буфер обмена, письмо — в почтовой программе. */
export async function sendFeedback(): Promise<void> {
  const fb = buildFeedback(SUPPORT_EMAIL, statsText(LEVELS), {
    version: APP_VERSION,
    build: APP_BUILD,
    playerId: SaveService.load().profile.playerId,
    platform: platform(),
    device: navigator.userAgent,
  });
  try {
    await navigator.clipboard?.writeText(fb.full);
  } catch {
    /* без буфера — статистика всё равно в письме (начало) */
  }
  window.location.href = fb.url;
}

/** Политика конфиденциальности — в браузере (в приложении откроется Safari). */
export function openPrivacy() {
  window.open(PRIVACY_URL, '_blank');
}

/** Условия использования — в браузере (в приложении откроется Safari / браузер). */
export function openTerms() {
  window.open(TERMS_URL, '_blank');
}
