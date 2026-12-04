import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine, PENDING_MS, RETRY_MS, type EngineContext } from '../src/audio/engine';
import { jitter, pingPong, scaleNote, SFX_SCALES } from '../src/audio/notes';
import { MUSIC_VOLUME, NightMusic } from '../src/audio/music';
import { mergeSaves, toCloudPayload } from '../src/cloud/merge';
import { emptySave, migrate, SAVE_VERSION } from '../src/save/SaveService';

/**
 * Поддельный AudioContext с поведением WKWebView: resume() может сработать, отклониться или «зависнуть»
 * (промис без ответа — как iOS вне жеста после прерывания); система может перевести контекст в
 * 'interrupted' или закрыть его.
 */
type ResumeMode = 'ok' | 'reject' | 'hang';
class FakeCtx implements EngineContext {
  state: string = 'suspended';
  resumeMode: ResumeMode = 'ok';
  resumeCalls = 0;
  suspendCalls = 0;
  private listeners: (() => void)[] = [];
  addEventListener(_: 'statechange', fn: () => void) {
    this.listeners.push(fn);
  }
  /** Система меняет состояние сама (прерывание, закрытие). */
  set(state: string) {
    this.state = state;
    this.listeners.forEach((f) => f());
  }
  resume() {
    this.resumeCalls++;
    if (this.state === 'closed') return Promise.reject(new Error('closed'));
    if (this.resumeMode === 'hang') return new Promise<void>(() => undefined);
    if (this.resumeMode === 'reject') return Promise.reject(new Error('not allowed'));
    this.set('running');
    return Promise.resolve();
  }
  suspend() {
    this.suspendCalls++;
    if (this.state !== 'closed') this.set('suspended');
    return Promise.resolve();
  }
}

function setup() {
  const made: FakeCtx[] = [];
  const running: FakeCtx[] = [];
  const created: FakeCtx[] = [];
  const unlocked: FakeCtx[] = [];
  let clock = 0;
  const engine = new AudioEngine<FakeCtx>(
    () => {
      const c = new FakeCtx();
      made.push(c);
      return c;
    },
    { created: (c) => created.push(c), running: (c) => running.push(c), unlock: (c) => unlocked.push(c) },
    () => clock,
  );
  return { engine, made, running, created, unlocked, tick: (ms: number) => (clock += ms) };
}

/** Дождаться промисов (setTimeout подменён фейковыми таймерами — только микрозадачи). */
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe('возобновление звука после сворачивания', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  it('обычный случай (Android, веб): фон — suspend, возврат — resume и музыка снова', async () => {
    const { engine, made, running } = setup();
    engine.gesture();
    const c = made[0];
    expect(c.state).toBe('running');
    expect(running).toHaveLength(1);
    engine.hold('background');
    expect(c.state).toBe('suspended');
    expect(engine.acquire()).toBeNull(); // в фоне звуков нет
    engine.release('background');
    await flush();
    expect(c.state).toBe('running');
    expect(running).toHaveLength(2); // музыку запускаем снова
    expect(engine.acquire()).toBe(c);
  });

  it('iOS: контекст «interrupted», resume() вне жеста не отвечает — звук возвращается при первом касании', async () => {
    const { engine, made, running, unlocked } = setup();
    engine.gesture();
    const c = made[0];
    engine.hold('background');
    c.set('interrupted'); // система прервала аудиосессию
    c.resumeMode = 'hang';
    engine.release('background');
    vi.advanceTimersByTime(RETRY_MS[RETRY_MS.length - 1] + 10); // повторы тоже «висят»
    await flush();
    expect(c.state).toBe('interrupted');
    expect(c.resumeCalls).toBeGreaterThanOrEqual(1 + RETRY_MS.length);
    expect(engine.acquire()).toBeNull(); // на прерванный контекст звуки не копим
    // Касание: жест — WebKit разрешает resume().
    c.resumeMode = 'ok';
    engine.gesture();
    await flush();
    expect(unlocked).toContain(c);
    expect(c.state).toBe('running');
    expect(running.at(-1)).toBe(c);
    expect(engine.acquire()).toBe(c);
  });

  it('iOS: resume() отклоняется сразу — следующий жест пробует снова', async () => {
    const { engine, made } = setup();
    engine.gesture();
    const c = made[0];
    engine.hold('background');
    c.resumeMode = 'reject';
    engine.release('background');
    await flush();
    expect(c.state).toBe('suspended');
    c.resumeMode = 'ok';
    engine.gesture();
    await flush();
    expect(c.state).toBe('running');
  });

  it('контекст «suspended» с запросом resume() в пути: звуки можно планировать недолго (PENDING_MS), потом — нет', () => {
    const { engine, made, tick } = setup();
    engine.gesture();
    const c = made[0];
    c.resumeMode = 'hang';
    c.set('suspended');
    expect(engine.acquire()).toBe(c); // только что попросили resume — прозвучит чуть позже
    tick(PENDING_MS + 1);
    c.resumeCalls = 0;
    // Новый acquire снова просит resume — и снова короткое окно.
    expect(engine.acquire()).toBe(c);
    expect(c.resumeCalls).toBe(1);
  });

  it('система закрыла контекст: создаём новый (шина и музыка — заново), продолжаем при касании', async () => {
    const { engine, made, created, running } = setup();
    engine.gesture();
    const old = made[0];
    engine.hold('background');
    old.set('closed');
    expect(made).toHaveLength(1); // пока в фоне — не трогаем
    engine.release('background');
    expect(made).toHaveLength(2);
    expect(created).toEqual([old, made[1]]);
    const fresh = made[1];
    fresh.resumeMode = 'hang'; // новый контекст вне жеста не стартует
    await flush();
    fresh.resumeMode = 'ok';
    engine.gesture();
    await flush();
    expect(fresh.state).toBe('running');
    expect(running.at(-1)).toBe(fresh);
    expect(engine.context).toBe(fresh);
  });

  it('закрыт, пока приложение на экране: новый контекст сразу, без касания звуки не копим', () => {
    const { engine, made } = setup();
    engine.gesture();
    made[0].set('closed');
    expect(made).toHaveLength(2);
    expect(engine.context).toBe(made[1]);
  });

  it('реклама и фон держат звук независимо: ролик закончился в фоне — тихо до возврата', async () => {
    const { engine, made } = setup();
    engine.gesture();
    const c = made[0];
    engine.hold('ad');
    engine.hold('background');
    engine.release('ad'); // ролик закрыт, но приложение ещё в фоне
    await flush();
    expect(c.state).toBe('suspended');
    engine.release('background');
    await flush();
    expect(c.state).toBe('running');
    // Вернулись из фона во время ролика — звук всё ещё молчит.
    engine.hold('ad');
    engine.hold('background');
    engine.release('background');
    await flush();
    expect(c.state).toBe('suspended');
    expect(engine.acquire()).toBeNull();
    engine.release('ad');
    await flush();
    expect(c.state).toBe('running');
  });

  it('система сама включила контекст, пока звук держим, — выключаем обратно', () => {
    const { engine, made } = setup();
    engine.gesture();
    const c = made[0];
    engine.hold('background');
    c.set('running');
    expect(c.state).toBe('suspended');
  });

  it('прерывание без сворачивания (звонок, Siri): после конца прерывания пробуем продолжить сами', async () => {
    const { engine, made } = setup();
    engine.gesture();
    const c = made[0];
    c.resumeMode = 'reject';
    c.set('interrupted'); // statechange → resume (отклонён — бесконечного цикла нет)
    await flush();
    expect(c.resumeCalls).toBe(2);
    c.resumeMode = 'ok';
    engine.gesture();
    await flush();
    expect(c.state).toBe('running');
  });
});

describe('музыка на новом контексте', () => {
  it('start() с другим контекстом строит граф заново, громкость — из настроек', () => {
    const mk = () => {
      const p = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
      const node = () => ({ connect() { return this; }, disconnect() {} });
      const src = () => ({ ...node(), frequency: p(), detune: p(), start() {}, stop() {}, buffer: null, loop: false, type: '', onended: null });
      return {
        currentTime: 0,
        sampleRate: 8000,
        state: 'running',
        destination: node(),
        createGain: () => ({ ...node(), gain: p() }),
        createBiquadFilter: () => ({ ...node(), type: '', frequency: p(), Q: p() }),
        createConvolver: () => ({ ...node(), buffer: null }),
        createOscillator: src,
        createBufferSource: src,
        createBuffer: (_ch: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
      } as unknown as BaseAudioContext;
    };
    const m = new NightMusic(() => 0.5);
    m.setLevel(0.4);
    const a = mk();
    m.start(a, false);
    const nodes = m.persistentNodes;
    expect(m.isPlaying).toBe(true);
    m.start(mk(), false); // старый закрыт системой — новый граф, те же постоянные узлы
    expect(m.persistentNodes).toBe(nodes);
    expect(m.isPlaying).toBe(true);
    expect(m.getLevel()).toBe(0.4);
    expect(MUSIC_VOLUME * m.getLevel()).toBeCloseTo(0.1);
  });
});

describe('ноты звуков', () => {
  it('шаги по дороге идут по кругу пентатоники в одной октаве (~262–523 Гц), без писка на длинной дороге', () => {
    for (const mood of ['night', 'warm', 'forest', 'peaks'] as const) {
      const fs = Array.from({ length: 200 }, (_, i) => scaleNote(mood, i));
      expect(Math.min(...fs)).toBeGreaterThan(255);
      expect(Math.max(...fs)).toBeLessThan(530);
      // Соседние ноты — соседние ступени (без скачка с верха вниз).
      for (let i = 1; i < fs.length; i++) expect(Math.abs(Math.log2(fs[i] / fs[i - 1]))).toBeLessThan(0.35);
      // Огоньки фонарей и серии — на октаву выше, но не выше ~1050 Гц.
      expect(Math.max(...Array.from({ length: 200 }, (_, i) => scaleNote(mood, i, 1)))).toBeLessThan(1050);
    }
  });

  it('у «Ледяных вершин» — ми мажор (до♯ ми фа♯ соль♯ си), у ночи — до ре ми соль ля до', () => {
    expect(SFX_SCALES.peaks.map((n) => n % 12)).toEqual([1, 4, 6, 8, 11]);
    expect(SFX_SCALES.night.map((n) => n % 12)).toEqual([0, 2, 4, 7, 9, 0]);
  });

  it('pingPong: 0 1 2 1 0 1 …; разброс высоты — в пределах ±2 %', () => {
    expect(Array.from({ length: 7 }, (_, i) => pingPong(i, 3))).toEqual([0, 1, 2, 1, 0, 1, 2]);
    expect(jitter(0)).toBeCloseTo(0.98);
    expect(jitter(1)).toBeCloseTo(1.02);
    expect(jitter(0.5)).toBe(1);
  });
});

describe('настройки громкости (сохранение v14)', () => {
  it('v13 → v14: громкость 100 %, выключенный звук остаётся выключенным; мусор — в пределах 0–1', () => {
    const d = migrate({ version: 13, progress: { muted: true, music: false } });
    expect(SAVE_VERSION).toBe(15);
    expect(d.version).toBe(15);
    expect(d.progress).toMatchObject({ muted: true, music: false, sfxVolume: 1, musicVolume: 1 });
    const e = migrate({ version: 14, progress: { sfxVolume: 3, musicVolume: -1 } });
    expect(e.progress).toMatchObject({ sfxVolume: 1, musicVolume: 0 });
    expect(migrate({ version: 14, progress: { sfxVolume: 'x' } }).progress.sfxVolume).toBe(1);
  });

  it('при слиянии с облаком громкость — локальная (настройка устройства)', () => {
    const local = emptySave();
    local.progress.sfxVolume = 0.3;
    local.progress.musicVolume = 0.6;
    const cloud = emptySave();
    cloud.progress.sfxVolume = 1;
    cloud.progress.musicVolume = 0;
    const m = mergeSaves(local, toCloudPayload(cloud));
    expect(m.progress.sfxVolume).toBe(0.3);
    expect(m.progress.musicVolume).toBe(0.6);
  });
});
