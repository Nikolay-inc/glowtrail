// Подтверждение покупок за монеты и свет (раунд 4 тестеров: «при покупці немає вікна підтвердження»).
// Чистые правила без Phaser — тест tests/purchaseConfirm.test.ts. Окно — src/ui/confirmBuy.ts.
// Реальные покупки (Google Play / App Store) своего окна не получают: у стора своё подтверждение.

import type { Cost } from './wardrobe';

/** '' — спрашивать всегда (по умолчанию), 'expensive' — только дорогие (галочка «Больше не спрашивать»). */
export type ConfirmMode = '' | 'expensive';

/** С этой цены подтверждение — всегда, даже после «Больше не спрашивать». */
export const CONFIRM_FROM: Record<Cost['currency'], number> = { coins: 100, light: 10 };

export const isExpensive = (cost: Cost) => cost.amount >= CONFIRM_FROM[cost.currency];

/** Нужно ли окно подтверждения перед покупкой (хватает ли валюты — проверяют до этого). */
export function needsConfirm(cost: Cost, mode: ConfirmMode): boolean {
  if (cost.amount <= 0) return false;
  return mode !== 'expensive' || isExpensive(cost);
}

/** Показывать ли галочку «Больше не спрашивать»: только у недорогих (дорогие спрашивают всегда). */
export const offerSkip = (cost: Cost, mode: ConfirmMode) => mode !== 'expensive' && !isExpensive(cost);
