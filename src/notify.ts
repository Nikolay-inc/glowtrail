// Напоминание о «Ежедневной тропе» (только в приложении, @capacitor/local-notifications): в 19:00 по местному
// времени, если тропа сегодня не пройдена. Одно уведомление с постоянным id — при каждом планировании старое
// снимается, поэтому больше одного в день не бывает. Перепланируется при запуске, при возврате в приложение
// и после прохождения тропы. Разрешение — после 3-й пройденной тропы: сначала своё окно «Напоминать о тропе
// вечером?», и только при «Да» — системный запрос (Android 13+: POST_NOTIFICATIONS). Выключатель — в профиле.

import type Phaser from 'phaser';
import { nextReminder } from './core/calendar';
import { streakOf } from './core/trail';
import { t, type StringKey } from './i18n';
import { nowMs, todayStr, trailUnlocked } from './modes';
import { isNative, platform } from './platform';
import { SaveService, type ReminderChoice } from './save/SaveService';
import { canShowModal, modalClosed, modalOpened } from './tutorial';
import { Button } from './ui/draw';
import { Modal } from './ui/Modal';
import { C } from './ui/theme';
import { addDays } from './core/calendar';

/** id уведомления тропы. */
export const TRAIL_NOTIFICATION_ID = 7301;
/** Канал уведомлений Android (8+): название и описание — на языке игры, видны в настройках уведомлений. */
export const TRAIL_CHANNEL_ID = 'trail';
/** Значок уведомления Android — белый фонарь (scripts/make-icons.ts → res/drawable-<плотность>/ic_stat_glowtrail.png). */
export const NOTIFICATION_ICON = 'ic_stat_glowtrail';

/** Текст напоминания: 4 варианта по кругу (по номеру дня), с серией; без серии — отдельный. */
export function reminderText(day: string, streak: number): { title: string; body: string } {
  const n = Math.abs(Math.floor(new Date(`${day}T00:00:00Z`).getTime() / 86_400_000)) % 4;
  const key = (streak > 0 ? `notif_trail_${n + 1}` : 'notif_trail_0') as StringKey;
  return { title: t('trail_title'), body: t(key, { n: streak }) };
}

export const reminderChoice = (): ReminderChoice => SaveService.load().progress.reminder;

function setChoice(v: ReminderChoice) {
  SaveService.update((d) => void (d.progress.reminder = v));
}

type LN = typeof import('@capacitor/local-notifications').LocalNotifications;
let plugin: LN | null = null;
// Прокси плагина возвращаем в обёртке: из async-функции напрямую нельзя — await спросит у него .then,
// Capacitor ответит «LocalNotifications.then() is not implemented», и обещание не выполнится никогда.
async function ln(): Promise<{ p: LN } | null> {
  if (!isNative()) return null;
  if (!plugin) plugin = (await import('@capacitor/local-notifications')).LocalNotifications;
  return { p: plugin };
}

/** Снять и заново поставить напоминание (или только снять, если выключено / тропа закрыта). */
export async function rescheduleTrailReminder(): Promise<void> {
  try {
    const p = (await ln())?.p;
    if (!p) return;
    await p.cancel({ notifications: [{ id: TRAIL_NOTIFICATION_ID }] });
    if (reminderChoice() !== 'on' || !trailUnlocked()) return;
    const perm = await p.checkPermissions();
    if (perm.display !== 'granted') return;
    const today = todayStr();
    const trail = SaveService.load().economy.trail;
    const doneToday = trail.done.includes(today);
    const at = nextReminder(nowMs(), doneToday);
    // Серия на момент напоминания: если тропа сегодня пройдена — напоминаем завтра, серия уже с сегодняшним днём.
    const day = doneToday ? addDays(today, 1) : today;
    const streak = streakOf(trail, doneToday ? today : addDays(today, -1));
    const { title, body } = reminderText(day, streak);
    // Android: свой канал (повторное создание обновляет название под язык). Время — примерно 19:00: без разрешения
    // на точные будильники (его не просим) система может сдвинуть на несколько минут — для напоминания это нормально.
    if (platform() === 'android') {
      await p.createChannel({ id: TRAIL_CHANNEL_ID, name: t('notif_channel_name'), description: t('notif_channel_desc'), importance: 3, visibility: 1 });
    }
    await p.schedule({
      notifications: [
        { id: TRAIL_NOTIFICATION_ID, title, body, channelId: TRAIL_CHANNEL_ID, smallIcon: NOTIFICATION_ICON, iconColor: '#FFB648', schedule: { at: new Date(at), allowWhileIdle: true } },
      ],
    });
  } catch {
    /* уведомления недоступны — игра работает и без них */
  }
}

/** Системный запрос разрешения; итог — в настройку и лог (notif_permission). */
export async function requestReminderPermission(): Promise<boolean> {
  let granted = false;
  try {
    const p = (await ln())?.p;
    if (p) {
      const cur = await p.checkPermissions();
      granted = cur.display === 'granted' || (await p.requestPermissions()).display === 'granted';
    }
  } catch {
    granted = false;
  }
  setChoice(granted ? 'on' : 'off');
  SaveService.update((d) => void d.log.push({ t: new Date().toISOString(), ev: 'notif_permission', value: granted ? 'yes' : 'no' }));
  await rescheduleTrailReminder();
  return granted;
}

/** Выключатель в профиле: включить (с запросом разрешения) или выключить. */
export async function setReminderOn(on: boolean): Promise<boolean> {
  if (!on) {
    setChoice('off');
    await rescheduleTrailReminder();
    return false;
  }
  return requestReminderPermission();
}

/** Нужно ли спросить про напоминания: приложение, тропа пройдена 3+ раз, ещё не спрашивали. */
export const reminderAskDue = (native = isNative()) => native && reminderChoice() === '' && SaveService.load().economy.trail.done.length >= 3;

/** Своё окно «Напоминать о тропе вечером?» — только при «Да» системный запрос. */
export function maybeAskReminder(scene: Phaser.Scene, force = false) {
  if (!force && (!reminderAskDue() || !canShowModal())) return;
  modalOpened();
  const m = new Modal(scene, { w: 860, accent: 0xffb84d, closable: false, onClose: () => modalClosed() });
  m.title(t('reminder_title'), 54, '#ffd36b');
  m.text(t('reminder_text'), 34, C.textDim, 4);
  const no = new Button(scene, 0, 0, {
    w: 280,
    h: 110,
    label: t('reminder_no'),
    onClick: () => {
      setChoice('off');
      SaveService.update((d) => void d.log.push({ t: new Date().toISOString(), ev: 'notif_permission', value: 'no', source: 'ask' }));
      m.close();
    },
  });
  const yes = new Button(scene, 0, 0, { w: 320, h: 110, label: t('reminder_yes'), primary: true, onClick: () => (m.close(), void requestReminderPermission()) });
  m.buttons([no, yes]);
  m.open();
}
