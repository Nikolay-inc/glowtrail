// Простые синтезированные звуки через WebAudio — без файлов.
//
// Все эффекты идут через общую шину: громкость эффектов (настройка «Звуки», 0–100 %) → мягкий фильтр
// (lowpass 2,5 кГц — без писка) → выход. Музыка — свой граф (src/audio/music.ts) с громкостью «Музыка».
// Жизнь контекста (фон, реклама, iOS 'interrupted'/'closed', возобновление по касанию) — src/audio/engine.ts.

import { loadProgress, saveProgress } from './storage';
import { haptics } from './haptics';
import { music, type Mood } from './audio/music';
import { AudioEngine, type HoldReason } from './audio/engine';
import { jitter, midi, scaleNote, WIN_CHORDS } from './audio/notes';

/** Срез фильтра шины эффектов, Гц. */
export const SFX_LOWPASS = 2500;

// Настройки читаем при каждом звуке: в приложении сохранение подгружается из Preferences уже после
// загрузки этого модуля.
const settings = () => loadProgress();

let bus: GainNode | null = null;

function makeContext(): AudioContext {
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  return new Ctor();
}

/** Один AudioContext на звуки и музыку. */
const engine = new AudioEngine<AudioContext>(makeContext, {
  created(c) {
    const gain = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = SFX_LOWPASS;
    lp.Q.value = 0.5;
    gain.connect(lp).connect(c.destination);
    bus = gain;
  },
  running: () => startMusic(),
  unlock(c) {
    // iOS: короткий тихий буфер внутри жеста «будит» аудиосессию после прерывания.
    const s = c.createBufferSource();
    s.buffer = c.createBuffer(1, 1, 22050);
    s.connect(c.destination);
    s.start(0);
  },
});

/** Контекст для эффекта или null (звуки выключены, громкость 0, в фоне, реклама, контекст не играет). */
function ac(): AudioContext | null {
  const p = settings();
  if (p.muted || p.sfxVolume <= 0) return null;
  const c = engine.acquire();
  if (!c || !bus) return null;
  bus.gain.value = p.sfxVolume;
  return c;
}

/** Разброс высоты текущего звука (один на вызов sfx — интервалы внутри звука не плывут). */
let jit = 1;

function tone(freq: number, dur = 0.15, type: OscillatorType = 'sine', vol = 0.06, delay = 0, slideTo?: number, attack = 0.012) {
  const a = ac();
  if (!a || !bus) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq * jit, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo * jit, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(bus);
  osc.start(t);
  osc.stop(t + dur + 0.05);
  osc.onended = () => gain.disconnect();
}

/** Тональность звуков — как у музыки (настроение мира: у «Вершин» ми мажор). */
const mood = (): Mood => music.getMood();

/** Обернуть звук: новый разброс высоты ±2 %. */
function fx<A extends unknown[]>(fn: (...a: A) => void) {
  return (...a: A) => {
    jit = jitter(Math.random());
    fn(...a);
  };
}

export const sfx = {
  /** Плитка легла / свет дошёл до клетки: мягкая нота пентатоники по кругу (+ тёплый треугольник на октаву ниже). */
  place: fx((step: number, vibrate = true) => {
    const f = scaleNote(mood(), step);
    tone(f, 0.25, 'sine', 0.07, 0, undefined, 0.02);
    tone(f / 2, 0.25, 'triangle', 0.022, 0, undefined, 0.02);
    if (vibrate) haptics.place();
  }),
  invalid: fx(() => {
    tone(196, 0.16, 'triangle', 0.055, 0, 165);
    tone(147, 0.18, 'triangle', 0.04, 0.07, 131);
    haptics.error();
  }),
  stash: fx(() => tone(440, 0.12, 'sine', 0.05, 0, 330)),
  undo: fx(() => tone(523, 0.14, 'sine', 0.05, 0, 392)),
  /** Фонарь зажёгся: две ноты на октаву выше, по кругу. */
  lantern: fx((i: number) => {
    tone(scaleNote(mood(), i + 2, 1), 0.5, 'sine', 0.06, 0, undefined, 0.015);
    tone(scaleNote(mood(), i + 4, 1), 0.5, 'sine', 0.025, 0.05, undefined, 0.015);
  }),
  /** Шаг волны света по дороге на победе. */
  step: fx((i: number) => tone(scaleNote(mood(), i), 0.12, 'sine', 0.035, 0, undefined, 0.01)),
  /** Шаг Lumo по дороге (с лёгкой вибрацией). */
  footstep: fx((i: number) => {
    tone(i % 2 ? 300 : 340, 0.06, 'sine', 0.03, 0, 220, 0.008);
    haptics.step();
  }),
  /** Прыжок и кольцо: мягкий «вжух» вверх на октаву. */
  jump: fx(() => tone(330, 0.24, 'sine', 0.055, 0, 660, 0.02)),
  /** Серия без ошибок: ноты идут по кругу пентатоники (не растут в писк). */
  streak: fx((n: number) => {
    tone(scaleNote(mood(), n + 1, 1), 0.3, 'sine', 0.04, 0, undefined, 0.02);
    tone(scaleNote(mood(), n + 3, 1), 0.3, 'sine', 0.018, 0.05, undefined, 0.02);
  }),
  /** Поворотный мост повернулся — деревянный скрип. */
  creak: fx(() => tone(180, 0.12, 'sawtooth', 0.018, 0, 140)),
  /** Гаснущий фонарь погас. */
  fizzle: fx(() => tone(440, 0.4, 'sine', 0.05, 0, 120, 0.02)),
  win: fx(() => {
    WIN_CHORDS[mood()].forEach((n, i) => {
      tone(midi(n), 0.45, 'sine', 0.065, i * 0.09, undefined, 0.015);
      tone(midi(n), 0.45, 'triangle', 0.015, i * 0.09, undefined, 0.015);
    });
    haptics.win();
  }),
  lose: fx(() => {
    tone(392, 0.25, 'sine', 0.055, 0, 330);
    tone(330, 0.35, 'sine', 0.055, 0.2, 262);
  }),
  /** Звезда: 1-я, 2-я, 3-я — ноты выше одна за другой (в пределах ~520–880 Гц). */
  star: fx((i: number) => {
    const f = scaleNote(mood(), [2, 3, 5][Math.max(0, Math.min(2, i))], 1);
    tone(f, 0.35, 'sine', 0.065, 0, undefined, 0.015);
    tone(f / 2, 0.35, 'triangle', 0.02, 0, undefined, 0.015);
  }),
  tap: fx(() => tone(520, 0.06, 'sine', 0.04, 0, undefined, 0.005)),
  /** Порыв ветра сдул Lumo: тихий свист вниз, с призвуком повыше. */
  gust: fx(() => {
    tone(900, 0.32, 'sine', 0.022, 0, 360, 0.04);
    tone(1350, 0.26, 'triangle', 0.01, 0.03, 600, 0.04);
  }),
  /** Обмен с резервом: две короткие ноты навстречу (не похоже на звук хода). */
  swap: fx(() => {
    tone(392, 0.1, 'triangle', 0.045, 0, 494);
    tone(494, 0.1, 'triangle', 0.04, 0.08, 392);
  }),
};

/** Звук выключен (приложение в фоне — 'background', ролик — 'ad'): музыка — пауза, контекст — suspend. */
export function suspendAudio(reason: HoldReason = 'background') {
  engine.hold(reason);
  music.stop(0.2);
}

/**
 * Причина ушла: если других нет — контекст продолжает (сразу, с повторами и при первом касании — iOS),
 * музыка плавно появляется снова, когда контекст действительно заиграет.
 */
export function resumeAudio(reason: HoldReason = 'background') {
  engine.release(reason);
}

/** Музыка стартует только после первого касания (политика автозапуска iOS) и если она включена. */
let gestured = false;
export function startMusic() {
  const p = settings();
  if (!gestured || engine.held || !p.music) return;
  const a = engine.ensure();
  if (!a) return;
  music.setLevel(p.musicVolume);
  music.start(a);
}

/**
 * Касания и клавиши: первое разрешает звук (запускаем музыку), каждое следующее — шанс продолжить контекст,
 * если система его прервала (iOS после сворачивания, звонка, рекламы): resume() надёжно работает только в жесте.
 */
export function initMusic() {
  const go = () => {
    gestured = true;
    engine.gesture();
    startMusic();
  };
  for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(ev, go, { capture: true, passive: true });
}

export function isMusicOn() {
  return settings().music;
}

export function setMusicOn(v: boolean) {
  saveProgress({ ...settings(), music: v });
  if (v) startMusic();
  else music.stop(1);
}

/** Победа — музыка мягко приглушается на 2 с. */
export function duckMusic(seconds = 2) {
  music.duck(seconds);
}

/** Настроение музыки: 'night' — Долина, 'warm' — деревня, 'forest' — «Туманный лес», 'peaks' — «Ледяные вершины». Смена — кроссфейд ~2,5 с, то же настроение — ничего. */
export function setMusicMood(m: Mood) {
  music.setMood(m);
}

/** Настроение музыки мира (карта, уровни, сцены входа): лес и вершины — свои, остальное — ночь. */
export function worldMood(worldId: string): Mood {
  return worldId === 'forest' || worldId === 'peaks' ? worldId : 'night';
}

export function isMuted() {
  return settings().muted;
}

export function setMuted(v: boolean) {
  saveProgress({ ...settings(), muted: v });
}

/** Громкость эффектов 0–1 (настройка устройства). */
export function getSfxVolume() {
  return settings().sfxVolume;
}

export function setSfxVolume(v: number) {
  saveProgress({ ...settings(), sfxVolume: clamp01(v) });
}

/** Громкость музыки 0–1 (настройка устройства): меняется сразу, плавно. */
export function getMusicVolume() {
  return settings().musicVolume;
}

export function setMusicVolume(v: number) {
  const level = clamp01(v);
  saveProgress({ ...settings(), musicVolume: level });
  music.setLevel(level);
}

const clamp01 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;

/** Для отладки и аудита: состояние контекста и причины тишины. */
export function audioDebug() {
  const c = engine.context;
  return { state: c?.state ?? 'none', created: engine.created, held: engine.held, music: music.isPlaying, gestured };
}

// При разработке — доступ из консоли: проверка возобновления (suspend контекста, visibilitychange).
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__glowAudio = { debug: audioDebug, context: () => engine.context, sfx };
