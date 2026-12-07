// Нажатие = настоящий тап. Общие правила для кнопок (Button), элементов прокручиваемых списков (tapTarget) и
// касаний, которые сцены разбирают сами (карта мира, деревня):
// - pointerdown и pointerup — на этом же элементе и этим же пальцем (down на одном, up на другом — не нажатие);
// - палец почти не сдвинулся (gestureOf → 'tap') и касание короткое (TAP_MAX_MS);
// - список, в котором лежит элемент (контейнер с data 'scroll'), за это время не прокрутился;
// - не отменено: touchcancel (так Android забирает касание под системный жест «назад»), «Назад» между down и up;
// - только для касаний по большой площади, которые разбирают сами сцены (деревня: постройки, подписи, украшения,
//   знаки улиц — tapTarget с { edgeGuard: true }; карта мира — manualPress/manualTap): касание началось не в зоне
//   системных жестов у левого и правого края (Android; ширина — из MainActivity, иначе 24 dp). Кнопки (Button) и
//   обычные tapTarget так не глушатся: свайп «назад» и так отсекают сдвиг пальца (gestureOf), touchcancel
//   (wasCanceled) и noteBack — иначе у «Назад» в углу и крайних вкладок не срабатывала часть площади.
// Ещё: часть списка, спрятанная маской, касаний не ловит (в Phaser маска ввод не обрезает) — у контейнера
// списка data 'clip' (видимый прямоугольник в координатах мира), clipInput проверяет точку касания.
// Чистые правила — tapAllowed (тест tests/tap.test.ts).

import type Phaser from 'phaser';
import { gestureOf, inside, type Box, type Pt } from './gesture';

/** Дольше — уже не тап (палец держали, пока думали или листали). */
export const TAP_MAX_MS = 1200;
/** Ширина зоны системного жеста «назад», если система её не сообщила (dp = CSS px веб-вью). */
export const EDGE_FALLBACK_DP = 24;

export type Press = { x: number; y: number; t: number; id: number; downTime: number; listY?: number; edge: boolean };

/** Чистое правило: было ли касание нажатием. */
export function tapAllowed(press: Press | undefined, up: { x: number; y: number; t: number; id: number; downTime: number; canceled: boolean; listY?: number }, lastBackAt: number): boolean {
  if (!press || press.id !== up.id || press.downTime !== up.downTime) return false; // down был на другом элементе
  if (up.canceled || press.edge) return false;
  if (lastBackAt >= press.t) return false; // «Назад» пришёл после down — касание было жестом
  if (up.t - press.t > TAP_MAX_MS) return false;
  if (press.listY !== undefined && up.listY !== undefined && Math.abs(up.listY - press.listY) > 1) return false;
  return gestureOf(press, up as Pt, up.t - press.t) === 'tap';
}

// --- Зоны системных жестов

type Edges = { left: number; right: number };
declare global {
  interface Window {
    /** Ширина зон системных жестов (CSS px), пишет MainActivity (Android). */
    __glowGestureInsets?: Edges;
  }
}

const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

/** Зоны жестов у краёв: от системы (Android), иначе 24 dp на Android, 0 — на остальных. */
export function gestureEdges(): Edges {
  const w = typeof window !== 'undefined' ? window.__glowGestureInsets : undefined;
  if (w && Number.isFinite(w.left) && Number.isFinite(w.right)) return { left: Math.max(0, w.left), right: Math.max(0, w.right) };
  return isAndroid() ? { left: EDGE_FALLBACK_DP, right: EDGE_FALLBACK_DP } : { left: 0, right: 0 };
}

/** Чистое правило: клиентская x касания в зоне жеста. */
export const inEdge = (clientX: number, width: number, e: Edges) => clientX < e.left || clientX > width - e.right;

/** Касание пальцем у левого или правого края — начало системного жеста (мышь не считается). */
export function startsInGestureZone(p: Phaser.Input.Pointer): boolean {
  if (!p.wasTouch || typeof window === 'undefined') return false;
  const ev = p.event as TouchEvent | MouseEvent | undefined;
  const touch = ev && 'changedTouches' in ev ? ev.changedTouches?.[0] : undefined;
  const x = touch ? touch.clientX : ev && 'clientX' in ev ? ev.clientX : undefined;
  if (x === undefined) return false;
  return inEdge(x, window.innerWidth, gestureEdges());
}

// --- «Назад»

let lastBack = -Infinity;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
/** Пришло «Назад» (кнопка или жест): касания, начатые до этого, — не нажатия. */
export function noteBack() {
  lastBack = now();
}

// --- Списки

/** Контейнер списка, в котором лежит объект (data 'scroll'), или null. */
export function listOf(obj: Phaser.GameObjects.GameObject): Phaser.GameObjects.Container | null {
  let c = (obj as unknown as { parentContainer?: Phaser.GameObjects.Container }).parentContainer ?? null;
  while (c) {
    if (c.getData('scroll')) return c;
    c = c.parentContainer ?? null;
  }
  return null;
}

/** Видимая область, ближайшая вверх по контейнерам (data 'clip'), или null. */
function clipOf(obj: Phaser.GameObjects.GameObject): Box | null {
  let c = (obj as { parentContainer?: Phaser.GameObjects.Container }).parentContainer ?? null;
  while (c) {
    const b = c.getData('clip') as Box | undefined;
    if (b) return b;
    c = c.parentContainer ?? null;
  }
  return null;
}

/**
 * Касание засчитывается, только если точка внутри видимой области списка: спрятанные маской карточки не
 * перехватывают тап у вкладок и шапки над списком. Вызывать после setInteractive.
 */
export function clipInput(obj: Phaser.GameObjects.GameObject) {
  const input = obj.input as (Phaser.Types.Input.InteractiveObject & { glowClip?: boolean }) | null;
  if (!input || input.glowClip) return;
  input.glowClip = true;
  const base = input.hitAreaCallback;
  input.hitAreaCallback = (area: unknown, x: number, y: number, go: Phaser.GameObjects.GameObject) => {
    if (!base(area, x, y, go)) return false;
    const clip = clipOf(go);
    if (!clip) return true;
    const t = go as unknown as Phaser.GameObjects.Components.Transform & Phaser.GameObjects.Components.Origin;
    const m = t.getWorldTransformMatrix();
    const pt = m.transformPoint(x - (t.displayOriginX ?? 0), y - (t.displayOriginY ?? 0));
    return inside(pt, clip);
  };
}

const PRESS = 'glowPress';

/** Запомнить начало касания на объекте; edgeGuard — касание из зоны жеста у края не считать нажатием. */
export function pressDown(obj: Phaser.GameObjects.GameObject, p: Phaser.Input.Pointer, edgeGuard = false) {
  const list = listOf(obj);
  const press: Press = { x: p.worldX, y: p.worldY, t: now(), id: p.id, downTime: p.downTime, listY: list?.y, edge: edgeGuard && startsInGestureZone(p) };
  obj.setData(PRESS, press);
}

/** Отпускание на объекте — нажатие? (Запись о down снимается в любом случае.) */
export function pressUp(obj: Phaser.GameObjects.GameObject, p: Phaser.Input.Pointer): boolean {
  const press = obj.getData(PRESS) as Press | undefined;
  obj.setData(PRESS, undefined);
  const list = listOf(obj);
  return tapAllowed(press, { x: p.worldX, y: p.worldY, t: now(), id: p.id, downTime: p.downTime, canceled: p.wasCanceled, listY: list?.y }, lastBack);
}

/** Касание, которое сцена разбирает сама (карта, деревня): начато в point и отпущено сейчас — тап? */
export function manualPress(p: Phaser.Input.Pointer, listY?: number): Press {
  return { x: p.worldX, y: p.worldY, t: now(), id: p.id, downTime: p.downTime, listY, edge: startsInGestureZone(p) };
}
export function manualTap(press: Press | null | undefined, p: Phaser.Input.Pointer, listY?: number): boolean {
  return tapAllowed(press ?? undefined, { x: p.worldX, y: p.worldY, t: now(), id: p.id, downTime: p.downTime, canceled: p.wasCanceled, listY }, lastBack);
}

/**
 * Нажимаемый элемент (в том числе в прокручиваемом списке): onTap — только на настоящий тап по правилам выше.
 * Объект становится интерактивным (если ещё не был), касания вне видимой области списка не ловит.
 * edgeGuard — касание, начатое в зоне системного жеста у края, не нажатие (только большие площади карты деревни).
 */
export function tapTarget<T extends Phaser.GameObjects.GameObject>(obj: T, onTap: (p: Phaser.Input.Pointer) => void, opts: { cursor?: boolean; edgeGuard?: boolean } = {}): T {
  if (!obj.input) obj.setInteractive({ useHandCursor: opts.cursor !== false });
  clipInput(obj);
  obj.on('pointerdown', (p: Phaser.Input.Pointer) => pressDown(obj, p, !!opts.edgeGuard));
  obj.on('pointerup', (p: Phaser.Input.Pointer) => {
    if (pressUp(obj, p)) onTap(p);
  });
  return obj;
}
