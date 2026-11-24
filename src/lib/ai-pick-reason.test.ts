import { describe, it, expect } from 'vitest';
import { aiPickUnavailableReason, autoPickCoupon } from './coupon-prob';

const legs = (n: number, k = 8) => Array.from({ length: n }, (_, L) => Array.from({ length: k }, (_, i) => `r${L}h${i}`));

describe('aiPickUnavailableReason', () => {
  it('is null for every bet type when 7 consecutive races with 8 horses exist', () => {
    for (const bt of ['ganyan', 'plase', 'ikili', 'sirali_ikili', 'plase_ikili', 'uclu', 'tabela', 'sirali_besli', 'cifte', 'g3', 'g4', 'g5', 'g6', 'g7'] as const) {
      expect(aiPickUnavailableReason(bt, legs(7), 8, 7)).toBeNull();
      expect(autoPickCoupon(bt, legs(7))).not.toBeNull();
    }
  });
  it('explains multi-leg bets when only one race is left (last race of the day)', () => {
    const r = aiPickUnavailableReason('cifte', legs(1), 8, 1);
    expect(r).toMatch(/2 ardışık koşu gerekir \(1 var\)/);
    expect(r).toMatch(/Daha erken bir koşu seçin/);
    expect(aiPickUnavailableReason('g6', legs(4), 8, 4)).toMatch(/6 ardışık koşu/);
  });
  it('explains ordered bets on small fields', () => {
    expect(aiPickUnavailableReason('sirali_besli', legs(1, 4), 4, 1)).toMatch(/en az 5 at/);
    expect(aiPickUnavailableReason('ganyan', [], 0, 0)).toMatch(/Önce bir koşu seçin/);
  });
  it('reports missing AI ranking instead of doing nothing', () => {
    expect(aiPickUnavailableReason('uclu', [['a', 'b']], 8, 1)).toMatch(/yeterli at verisi yok/);
  });
});
