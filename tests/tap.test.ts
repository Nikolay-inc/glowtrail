import { describe, expect, it } from 'vitest';
import { inEdge, pressDown, pressUp, tapAllowed, TAP_MAX_MS, type Press } from '../src/ui/tap';

const press = (o: Partial<Press> = {}): Press => ({ x: 500, y: 900, t: 1000, id: 1, downTime: 1000, edge: false, ...o });
const up = (o: Partial<{ x: number; y: number; t: number; id: number; downTime: number; canceled: boolean; listY: number }> = {}) => ({ x: 505, y: 905, t: 1100, id: 1, downTime: 1000, canceled: false, ...o });

describe('нажатие — только настоящий тап (src/ui/tap.ts)', () => {
  it('короткое касание на месте — нажатие', () => {
    expect(tapAllowed(press(), up(), -Infinity)).toBe(true);
  });
  it('down на другом элементе (нет записи или другое касание) — не нажатие', () => {
    expect(tapAllowed(undefined, up(), -Infinity)).toBe(false);
    expect(tapAllowed(press({ downTime: 900 }), up(), -Infinity)).toBe(false);
    expect(tapAllowed(press({ id: 2 }), up(), -Infinity)).toBe(false);
  });
  it('палец сдвинулся (свайп по списку) — не нажатие', () => {
    expect(tapAllowed(press(), up({ y: 900 - 200 }), -Infinity)).toBe(false);
    expect(tapAllowed(press(), up({ x: 560 }), -Infinity)).toBe(false);
  });
  it('список прокрутился между down и up — не нажатие, даже если палец на месте', () => {
    expect(tapAllowed(press({ listY: 300 }), up({ listY: 260 }), -Infinity)).toBe(false);
    expect(tapAllowed(press({ listY: 300 }), up({ listY: 300 }), -Infinity)).toBe(true);
  });
  it('отмена касания (touchcancel — системный жест) и касание от края — не нажатие', () => {
    expect(tapAllowed(press(), up({ canceled: true }), -Infinity)).toBe(false);
    expect(tapAllowed(press({ edge: true }), up(), -Infinity)).toBe(false);
  });
  it('«Назад» пришёл после down — касание отменяется; до down — нет', () => {
    expect(tapAllowed(press(), up(), 1050)).toBe(false);
    expect(tapAllowed(press(), up(), 900)).toBe(true);
  });
  it('долгое удержание — не тап', () => {
    expect(tapAllowed(press(), up({ t: 1000 + TAP_MAX_MS + 1 }), -Infinity)).toBe(false);
  });
  it('зона системного жеста — у левого и правого края', () => {
    const e = { left: 24, right: 24 };
    expect(inEdge(10, 400, e)).toBe(true);
    expect(inEdge(390, 400, e)).toBe(true);
    expect(inEdge(200, 400, e)).toBe(false);
    expect(inEdge(10, 400, { left: 0, right: 0 })).toBe(false);
  });
  it('зона жеста глушит только большие площади (edgeGuard): кнопки и вкладки у края нажимаются', () => {
    const g = globalThis as unknown as { window?: unknown; navigator?: unknown };
    const had = { window: g.window };
    g.window = { innerWidth: 400, __glowGestureInsets: { left: 40, right: 40 } };
    try {
      const obj = () => {
        const data: Record<string, unknown> = {};
        return { setData: (k: string, v: unknown) => void (data[k] = v), getData: (k: string) => data[k] } as never;
      };
      // Палец в 10 px от левого края (кнопка «Назад» в углу, крайняя вкладка).
      const p = { worldX: 30, worldY: 60, id: 1, downTime: 5, wasTouch: true, wasCanceled: false, event: { changedTouches: [{ clientX: 10 }] } } as never;
      const button = obj();
      pressDown(button, p);
      expect(pressUp(button, p)).toBe(true);
      const building = obj();
      pressDown(building, p, true);
      expect(pressUp(building, p)).toBe(false);
    } finally {
      g.window = had.window;
    }
  });
});
