// Жизнь общего AudioContext: создание, пауза в фоне и на время рекламы, возобновление — без Phaser и без DOM,
// чтобы логику можно было проверить поддельным контекстом (tests/audioEngine.test.ts).
//
// Почему не просто suspend()/resume():
// - iOS (WKWebView) при сворачивании, звонке, Siri, рекламе AdMob переводит контекст в 'interrupted' (не 'suspended'),
//   а иногда закрывает его ('closed'). resume() вне жеста пользователя там может отклониться или вовсе не ответить —
//   звук молчит до перезапуска. Поэтому: resume() повторяем при каждом касании (жест разрешает звук), при смене
//   состояния ('statechange') и с короткими повторами после возврата; закрытый контекст создаём заново.
// - Звук держат «причины» (hold): 'background' — приложение в фоне, 'ad' — идёт ролик. Пока есть хоть одна,
//   звука нет; вернулись из фона во время ролика — звук всё ещё молчит, ролик закончился в фоне — тоже.

export type HoldReason = 'background' | 'ad';

/** Что нужно движку от AudioContext (настоящий подходит как есть). */
export interface EngineContext {
  readonly state: string;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  addEventListener(type: 'statechange', fn: () => void): void;
}

export interface EngineHooks<C extends EngineContext> {
  /** Новый контекст (первый или взамен закрытого): построить шину эффектов, сбросить граф музыки. */
  created?(c: C): void;
  /** Контекст снова играет и ничто не держит звук (можно запускать музыку). */
  running?(c: C): void;
  /** Внутри жеста пользователя, когда контекст не играет: «разблокировать» звук (iOS — тихий буфер). */
  unlock?(c: C): void;
}

/** Повторы resume() после возврата (мс): iOS иногда возвращает аудиосессию чуть позже события. */
export const RETRY_MS = [250, 1000, 2500];
/** Сколько после запроса resume() можно планировать звуки на ещё не запущенный контекст (они прозвучат чуть позже). */
export const PENDING_MS = 600;

export class AudioEngine<C extends EngineContext> {
  private ctx: C | null = null;
  private holds = new Set<HoldReason>();
  private lastKick = -Infinity;
  private timers: ReturnType<typeof setTimeout>[] = [];
  /** Хук running уже вызван для текущего «включения» (statechange и промис resume() приходят оба). */
  private announced = false;
  /** Сколько раз контекст создавали (для теста и отладки). */
  created = 0;

  constructor(
    private make: () => C,
    private hooks: EngineHooks<C> = {},
    private now: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  ) {}

  get context(): C | null {
    return this.ctx;
  }

  get held(): boolean {
    return this.holds.size > 0;
  }

  isHeld(reason: HoldReason) {
    return this.holds.has(reason);
  }

  /**
   * Контекст для нового звука или null (звук держат, контекст не создать, он прерван или закрыт).
   * Заодно пытается его продолжить. Пока resume() в пути (PENDING_MS), звук планировать можно: прозвучит с
   * задержкой; дольше — нельзя, иначе после долгого «зависшего» resume все накопленные звуки грянут разом.
   */
  acquire(): C | null {
    if (this.held) return null;
    const c = this.ensure();
    if (!c) return null;
    if (c.state === 'running') return c;
    this.kick();
    return c.state === 'suspended' && this.now() - this.lastKick < PENDING_MS ? c : null;
  }

  /** Контекст для музыки (создаёт при необходимости, без проверки, играет ли он). */
  ensure(): C | null {
    if (this.ctx && this.ctx.state !== 'closed') return this.ctx;
    try {
      const c = this.make();
      this.ctx = c;
      this.created++;
      c.addEventListener('statechange', () => this.onState(c));
      this.hooks.created?.(c);
      return c;
    } catch {
      return null;
    }
  }

  /** Касание или клавиша: жест пользователя — лучшее время продолжить (и единственное надёжное на iOS). */
  gesture() {
    if (this.held) return;
    const c = this.ensure();
    if (!c || c.state === 'running') return;
    try {
      this.hooks.unlock?.(c);
    } catch {
      /* тихий буфер — не обязателен */
    }
    this.kick();
  }

  /** Держать звук выключенным по причине reason (фон, реклама). */
  hold(reason: HoldReason) {
    this.holds.add(reason);
    this.announced = false;
    this.clearRetries();
    const c = this.ctx;
    if (c && c.state === 'running') void c.suspend().catch(() => undefined);
  }

  /** Причина ушла; если других нет — продолжаем (сразу и с повторами). */
  release(reason: HoldReason) {
    if (!this.holds.delete(reason) || this.held) return;
    const c = this.ctx ? this.ensure() : null;
    if (!c) return;
    if (c.state === 'running') {
      this.announced = true;
      return this.hooks.running?.(c);
    }
    this.kick();
    this.clearRetries();
    for (const ms of RETRY_MS) this.timers.push(setTimeout(() => this.retry(), ms));
  }

  private retry() {
    if (this.held) return;
    const c = this.ctx;
    if (!c || c.state === 'running') return;
    if (c.state === 'closed') this.ensure();
    this.kick();
  }

  private clearRetries() {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  /** resume() без ожидания: промис на iOS может не ответить никогда — следующее касание попробует снова. */
  private kick() {
    const c = this.ctx;
    if (!c || this.held || c.state === 'running' || c.state === 'closed') return;
    this.lastKick = this.now();
    try {
      void c.resume().then(
        () => c.state === 'running' && this.onState(c),
        () => undefined,
      );
    } catch {
      /* старый WebKit может бросить синхронно */
    }
  }

  private onState(c: C) {
    if (c !== this.ctx) return;
    if (c.state !== 'running') this.announced = false;
    if (c.state === 'running') {
      // Пока держим (фон, реклама), система могла сама включить контекст — выключаем обратно.
      if (this.held) void c.suspend().catch(() => undefined);
      else if (!this.announced) {
        this.announced = true;
        this.clearRetries();
        this.hooks.running?.(c);
      }
    } else if (c.state === 'closed') {
      // Закрыт системой: новый создаём сразу (он начнёт в 'suspended'), продолжим при касании.
      if (!this.held) this.ensure();
    } else if (!this.held && c.state === 'interrupted') this.kick();
  }
}
