// Весь экран без пустых полос: игра растягивается на всю высоту (Phaser EXPAND), а привычная раскладка
// 1080×1920 ставится камерой внутрь безопасной зоны (вырез, Dynamic Island, полоска «домой»).
// Фон и декор рисуются на всю видимую область. Расчёт — чистая функция computeView (покрыта тестом).

import Phaser from 'phaser';
import { H, W } from './theme';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Видимая область в координатах игры и масштаб камеры. */
export interface ViewRect {
  x: number;
  y: number;
  w: number;
  h: number;
  zoom: number;
  /** Точка мира в центре экрана. */
  cx: number;
  cy: number;
  /** Верх и низ безопасной зоны в координатах игры (на высоком экране — выше 0 и ниже H). */
  safeTop: number;
  safeBottom: number;
}

/** Вертикальные границы раскладки: по умолчанию 0…H, растянутая сцена — шире. */
export interface LayoutBounds {
  top: number;
  bottom: number;
}

const DEFAULT_BOUNDS: LayoutBounds = { top: 0, bottom: H };

/**
 * Где показать раскладку (ширина W, по высоте bounds.top…bottom) на экране gameW×gameH с отступами
 * безопасной зоны (в пикселях игры). Раскладка целиком внутри безопасной зоны и по центру неё;
 * если не помещается — камера уменьшает её.
 */
export function computeView(gameW: number, gameH: number, insets: Insets, bounds: LayoutBounds = DEFAULT_BOUNDS): ViewRect {
  const layoutH = bounds.bottom - bounds.top;
  const availW = Math.max(1, gameW - insets.left - insets.right);
  const availH = Math.max(1, gameH - insets.top - insets.bottom);
  const zoom = Math.min(1, availW / W, availH / layoutH);
  const leftScreen = insets.left + (availW - W * zoom) / 2;
  const topScreen = insets.top + (availH - layoutH * zoom) / 2;
  const cx = (gameW / 2 - leftScreen) / zoom;
  const cy = (gameH / 2 - topScreen) / zoom + bounds.top;
  const w = gameW / zoom;
  const h = gameH / zoom;
  const y = cy - h / 2;
  return { x: cx - w / 2, y, w, h, zoom, cx, cy, safeTop: y + insets.top / zoom, safeBottom: y + (gameH - insets.bottom) / zoom };
}

/**
 * Высокий экран: насколько можно растянуть раскладку вверх и вниз (не больше maxExtra с каждой стороны),
 * чтобы верхняя панель встала к верху безопасной зоны, нижняя — к низу, а поле стало крупнее.
 */
export function stretchBounds(view: ViewRect, maxExtra: number): LayoutBounds {
  return {
    top: Math.max(-maxExtra, Math.min(0, view.safeTop)),
    bottom: Math.min(H + maxExtra, Math.max(H, view.safeBottom)),
  };
}

let probe: HTMLDivElement | null = null;

/**
 * Отступы безопасной зоны в CSS-пикселях (env(safe-area-inset-*)); вне телефона — нули. Проверка вёрстки
 * (i18n-check, tap-check) подставляет отступы телефона с чёлкой через window.__glowSafeInsets — в браузере
 * env(safe-area-inset-*) всегда 0.
 */
export function readSafeInsets(): Insets {
  if (typeof document === 'undefined') return { top: 0, right: 0, bottom: 0, left: 0 };
  const forced = (window as unknown as { __glowSafeInsets?: Partial<Insets> }).__glowSafeInsets;
  if (forced) return { top: forced.top ?? 0, right: forced.right ?? 0, bottom: forced.bottom ?? 0, left: forced.left ?? 0 };
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;inset:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  const px = (v: string) => parseFloat(v) || 0;
  return { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
}

/**
 * Подписка на смену безопасной зоны и размера страницы. Отступы env(safe-area-inset-*) меняются без события
 * resize (iOS выставляет их уже после первой раскладки, поворот, панель Safari), поэтому следим за самим
 * зондом: ResizeObserver видит, как его content-box ужимается под новые отступы.
 */
const insetListeners = new Set<() => void>();
let insetObserver: ResizeObserver | null = null;

export function onInsetsChange(cb: () => void): () => void {
  if (typeof ResizeObserver !== 'undefined' && typeof document !== 'undefined' && !insetObserver) {
    readSafeInsets();
    insetObserver = new ResizeObserver(() => insetListeners.forEach((f) => f()));
    if (probe) insetObserver.observe(probe);
  }
  insetListeners.add(cb);
  return () => insetListeners.delete(cb);
}

const views = new WeakMap<Phaser.Scene, ViewRect>();
const sceneBounds = new WeakMap<Phaser.Scene, LayoutBounds>();

/** Текущая видимая область сцены (после fitView). */
export function currentView(scene: Phaser.Scene): ViewRect {
  return views.get(scene) ?? computeView(W, H, { top: 0, right: 0, bottom: 0, left: 0 });
}

/** Видимая область сцены при текущем размере экрана и отступах (камеру не трогает). */
function measureView(scene: Phaser.Scene, bounds?: LayoutBounds): ViewRect {
  const gameW = scene.scale.width;
  const gameH = scene.scale.height;
  const css = readSafeInsets();
  // CSS-пиксели → пиксели игры
  const canvas = scene.game.canvas;
  const kx = canvas.clientWidth ? gameW / canvas.clientWidth : 1;
  const ky = canvas.clientHeight ? gameH / canvas.clientHeight : 1;
  const insets = { top: css.top * ky, bottom: css.bottom * ky, left: css.left * kx, right: css.right * kx };
  return computeView(gameW, gameH, insets, bounds);
}

/** Поставить камеру сцены так, чтобы раскладка была в безопасной зоне. Возвращает видимую область. */
export function fitView(scene: Phaser.Scene): ViewRect {
  const view = measureView(scene, sceneBounds.get(scene));
  const cam = scene.cameras.main;
  cam.setZoom(view.zoom);
  cam.centerOn(view.cx, view.cy);
  views.set(scene, view);
  return view;
}

/** Границы заметно разошлись (больше чем на несколько пикселей раскладки). */
export function boundsChanged(a: LayoutBounds, b: LayoutBounds, eps = 8): boolean {
  return Math.abs(a.top - b.top) > eps || Math.abs(a.bottom - b.bottom) > eps;
}

/** Фокус в поле ввода (имя, форма аккаунта) — значит, на экране клавиатура. */
function typingNow(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
}

/**
 * Растянуть раскладку сцены на высокий экран (вызывать в начале create, до addBackground).
 * Возвращает границы: элементы сверху ставим от top, снизу — до bottom.
 *
 * Экран или безопасная зона изменились уже после create (окно браузера, поворот, iOS выставил отступы позже):
 * - restart (по умолчанию) — сцена перестраивается с новыми границами (данные для restart — restartData);
 *   иначе старая раскладка стоит по центру с пустыми полосами сверху и снизу;
 * - restart: false (уровень — там позиция игры) — камера держит прежние границы и уменьшает их, если не влезают.
 */
export function stretchLayout(
  scene: Phaser.Scene,
  maxExtra = 320,
  opts: { restart?: boolean; restartData?: () => object } = {},
): LayoutBounds {
  sceneBounds.delete(scene);
  const bounds = stretchBounds(fitView(scene), maxExtra);
  sceneBounds.set(scene, bounds);
  fitView(scene);
  if (opts.restart !== false) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!scene.sys.isActive() || sceneBounds.get(scene) !== bounds) return;
        // Открыта клавиатура (Android сжимает веб-вью под неё, MainActivity): не перестраиваем экран посреди ввода —
        // поле имени пропало бы. Клавиатура закроется — размер вернётся прежним.
        if (typingNow()) return;
        if (!boundsChanged(stretchBounds(measureView(scene), maxExtra), bounds)) return;
        scene.scene.restart(opts.restartData?.() ?? {});
      }, 150);
    };
    scene.scale.on('resize', check);
    const offInsets = onInsetsChange(check);
    scene.events.once('shutdown', () => {
      clearTimeout(timer);
      scene.scale.off('resize', check);
      offInsets();
    });
  }
  scene.events.once('shutdown', () => sceneBounds.delete(scene));
  return bounds;
}

/**
 * fitView сразу и при каждом изменении размера экрана (поворот на планшете, окно браузера).
 * onChange получает новую видимую область — чтобы перерисовать фон.
 */
export function keepFitted(scene: Phaser.Scene, onChange?: (v: ViewRect) => void): ViewRect {
  const view = fitView(scene);
  const handler = () => onChange?.(fitView(scene));
  scene.scale.on('resize', handler);
  const offInsets = onInsetsChange(handler);
  scene.events.once('shutdown', () => {
    scene.scale.off('resize', handler);
    offInsets();
  });
  return view;
}

/**
 * Опорные линии экранов с вкладками: topY — заголовок у верха безопасной зоны, rowY — ряд над нижней
 * панелью вкладок (сама панель — rowY + 40), чтобы панель стояла вплотную к низу безопасной зоны
 * (под ней — только полоска «домой», закрытая фоном панели).
 */
export function edgeRows(bounds: LayoutBounds): { topY: number; rowY: number } {
  return { topY: bounds.top + 85, rowY: bounds.bottom - 135 };
}

/**
 * Поворот экрана (планшет, складной телефон, Android WebView). Phaser 3.90 на orientationchange вызывает refresh
 * со старым размером родителя, а в конце updateScale уже запоминает новый размер (getParentBounds, результат
 * отброшен) — опрос размеров потом не видит перемены, и холст остаётся прежним: игра в уголке, вокруг пустота.
 * Поэтому после поворота и resize ещё раз перечитываем размер и перестраиваем масштаб сами.
 */
export function refreshScaleOnRotate(game: Phaser.Game) {
  if (typeof window === 'undefined') return;
  let timers: ReturnType<typeof setTimeout>[] = [];
  const kick = () => {
    timers.forEach(clearTimeout);
    timers = [150, 600].map((ms) =>
      setTimeout(() => {
        // Холст уже под размер контейнера — ничего не делаем: лишний refresh — лишнее событие resize у сцен.
        const parent = game.scale.parent as HTMLElement | null;
        const r = parent?.getBoundingClientRect();
        const d = game.scale.displaySize;
        if (!r || (Math.abs(r.width - d.width) < 1 && Math.abs(r.height - d.height) < 1)) return;
        game.scale.getParentBounds();
        game.scale.refresh();
      }, ms),
    );
  };
  screen.orientation?.addEventListener?.('change', kick);
  window.addEventListener('orientationchange', kick);
  window.addEventListener('resize', kick);
}

/** Плотность пикселей холста — не выше 2 (DPR 3 у iPhone и флагманов: в 2,25 раза больше пикселей без видимой разницы). */
export const MAX_RENDER_DPR = 2;

/**
 * Во сколько раз уменьшить внутренний размер холста относительно раскладки 1080×1920, чтобы в нём было не больше
 * пикселей, чем на экране (при DPR не выше MAX_RENDER_DPR). Раскладка остаётся 1080×1920: камера уменьшает её
 * зумом (computeView). Бюджетный телефон 720×1640 (moto g06, CSS 412 × DPR 1,75): холст 720 вместо 1080 по ширине —
 * GPU рисует в 2,2 раза меньше пикселей. На больших экранах и планшетах — 1 (как раньше).
 */
export function renderScale(cssW: number, cssH: number, dpr: number): number {
  if (!(cssW > 0 && cssH > 0)) return 1;
  const d = Math.min(Math.max(dpr || 1, 1), MAX_RENDER_DPR);
  return Math.min(1, (cssW * d) / W, (cssH * d) / H);
}
