import { describe, expect, it } from 'vitest';
import { CONFIRM_FROM, needsConfirm, offerSkip } from '../src/core/purchaseConfirm';
import { defaultWardrobe, grantItem, setById, setItems, setStatus, wearSet } from '../src/core/wardrobe';

describe('подтверждение покупок', () => {
  it('по умолчанию спрашиваем всегда', () => {
    expect(needsConfirm({ currency: 'coins', amount: 10 }, '')).toBe(true);
    expect(needsConfirm({ currency: 'light', amount: 2 }, '')).toBe(true);
  });
  it('«Больше не спрашивать» — только для недорогих; дорогие спрашивают всегда', () => {
    expect(needsConfirm({ currency: 'coins', amount: CONFIRM_FROM.coins - 1 }, 'expensive')).toBe(false);
    expect(needsConfirm({ currency: 'coins', amount: CONFIRM_FROM.coins }, 'expensive')).toBe(true);
    expect(needsConfirm({ currency: 'light', amount: CONFIRM_FROM.light - 1 }, 'expensive')).toBe(false);
    expect(needsConfirm({ currency: 'light', amount: CONFIRM_FROM.light }, 'expensive')).toBe(true);
  });
  it('галочка — только у недорогих и пока подтверждение включено для всех', () => {
    expect(offerSkip({ currency: 'coins', amount: 40 }, '')).toBe(true);
    expect(offerSkip({ currency: 'coins', amount: 400 }, '')).toBe(false);
    expect(offerSkip({ currency: 'coins', amount: 40 }, 'expensive')).toBe(false);
  });
});

describe('наборы гардероба: «надеть имеющиеся»', () => {
  it('надевает все имеющиеся вещи набора, остальные слоты не трогает', () => {
    let w = defaultWardrobe();
    const s = setById('set-sea')!;
    w = grantItem(w, 'hat-brim');
    w = grantItem(w, 'pet-moth');
    const before = { ...w.look };
    const r = wearSet(w, s.id);
    expect(r.wardrobe.look.hat).toBe('hat-brim');
    expect(r.wardrobe.look.pet).toBe('pet-moth');
    // Недостающие вещи — слоты как были.
    expect(r.wardrobe.look.outfit).toBe(before.outfit);
    expect(r.wardrobe.look.face).toBe(before.face);
    expect(r.missing.length).toBe(setItems(s).length - 2);
  });
  it('состояние кнопки: нет вещей → примерить, часть → надеть имеющиеся, всё надето → «надето»', () => {
    let w = defaultWardrobe();
    expect(setStatus(w, 'set-sea').action).toBe('try');
    w = grantItem(w, 'hat-brim');
    const st = setStatus(w, 'set-sea');
    expect(st.action).toBe('wear-owned');
    expect(st.have).toBe(1);
    w = wearSet(w, 'set-sea').wardrobe;
    expect(setStatus(w, 'set-sea').action).toBe('worn');
    for (const id of setItems(setById('set-sea')!)) w = grantItem(w, id);
    expect(setStatus(w, 'set-sea').action).toBe('wear-all');
  });
  it('стартовые вещи, уже надетые, не дают ложного «надеть»: Lumo заметно меняется после нажатия', () => {
    // set-winter содержит стартовый фонарь staff-square — он уже надет, остальное не куплено.
    const w = defaultWardrobe();
    const st = setStatus(w, 'set-winter');
    expect(st.have).toBeGreaterThan(0);
    expect(st.action).toBe('worn');
  });
});
