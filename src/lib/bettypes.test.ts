import { describe, it, expect } from 'vitest';
import { betUnavailableReason, couponFromOrder, combinations as C, couponCost as cost, betAvailable, unitPriceFor, BET_SPECS, STANDARD_BETS, PREMIUM_ONLY_BETS, altSuggestionText, type BetType } from './coupon-prob';
const h = (n: number, p = 'h') => Array.from({ length: n }, (_, i) => p + i);
describe('combination counts per TJK type', () => {
  it('ganyan/plase = n', () => { expect(C({ betType: 'ganyan', sel: [h(3)] })).toBe(3); expect(C({ betType: 'plase', sel: [h(4)] })).toBe(4); });
  it('ikili / plase ikili = C(n,2)', () => { expect(C({ betType: 'ikili', sel: [h(5)] })).toBe(10); expect(C({ betType: 'plase_ikili', sel: [h(3)] })).toBe(3); expect(C({ betType: 'ikili', sel: [h(1)] })).toBe(0); });
  it('sıralı ikili system (no repeats)', () => { expect(C({ betType: 'sirali_ikili', sel: [h(3), h(3)] })).toBe(6); expect(C({ betType: 'sirali_ikili', sel: [['a'], ['b', 'c']] })).toBe(2); });
  it('sıralı üçlü / tabela system', () => { expect(C({ betType: 'uclu', sel: [h(4), h(4), h(4)] })).toBe(24); expect(C({ betType: 'tabela', sel: [h(5), h(5), h(5), h(5)] })).toBe(120); expect(C({ betType: 'tabela', sel: [['a'], ['b'], ['c'], ['d']] })).toBe(1); });
  it('çifte and 3–7 multi-leg = product', () => {
    expect(C({ betType: 'cifte', sel: [h(2), h(3)] })).toBe(6);
    expect(C({ betType: 'g3', sel: [h(2), h(2), h(2)] })).toBe(8);
    expect(C({ betType: 'g4', sel: [h(1), h(2), h(3), h(1)] })).toBe(6);
    expect(C({ betType: 'g5', sel: [h(2), h(1), h(1), h(1), h(3)] })).toBe(6);
    expect(C({ betType: 'g7', sel: Array.from({ length: 7 }, () => h(2)) })).toBe(128);
    expect(C({ betType: 'g4', sel: [h(1), h(2)] })).toBe(0);
  });
});
describe('cost = combinations × TJK unit price', () => {
  it('unit prices (TJK Bahisler)', () => {
    const exp: Record<BetType, number> = { ganyan: 1, plase: 1, ikili: 1, sirali_ikili: 1, cifte: 1, plase_ikili: 2, uclu: 2, tabela: 1.5, g3: 2, g4: 1.75, g5: 1.5, g6: 1.25, g7: 2, sirali_besli: 1.25 };
    for (const k of Object.keys(exp) as BetType[]) expect(BET_SPECS[k].unitTL).toBe(exp[k]);
    expect(unitPriceFor('g6', 'tr_diy')).toBe(1);
  });
  it('costs', () => {
    expect(cost({ betType: 'plase_ikili', sel: [h(4)] })).toBe(12);
    expect(cost({ betType: 'tabela', sel: [h(5), h(5), h(5), h(5)] })).toBe(180);
    expect(cost({ betType: 'g4', sel: [h(1), h(2), h(3), h(1)] })).toBe(10.5);
    expect(cost({ betType: 'g5', sel: [h(2), h(1), h(1), h(1), h(3)] })).toBe(9);
  });
});
describe('availability + tiers', () => {
  it('per-race rules', () => {
    expect(betAvailable('tabela', 3, 1)).toBe(false); expect(betAvailable('tabela', 4, 1)).toBe(true);
    expect(betAvailable('plase_ikili', 2, 1)).toBe(false); expect(betAvailable('g6', 9, 5)).toBe(false); expect(betAvailable('g6', 9, 6)).toBe(true);
  });
  it('tier split', () => { expect(STANDARD_BETS).toContain('plase_ikili'); expect(PREMIUM_ONLY_BETS).toEqual(['tabela', 'sirali_besli', 'g3', 'g4', 'g5', 'g6', 'g7']); });
  it('suggestion text', () => { expect(altSuggestionText('plase_ikili', 0.67)).toBe('Plase İkili oynarsanız isabet olasılığı %67 olabilir'); expect(altSuggestionText('plase', 0.4, 0.2)).toBe('Plase oynarsanız isabet olasılığı %40 olabilir (şu anki kupon %20)'); });
});
describe('sıralı beşli + reasons', () => {
  it('5B komple 5 at = 120 kombinasyon = 150 TL (TJK tablosu)', () => { expect(C({ betType: 'sirali_besli', sel: Array.from({ length: 5 }, () => h(5)) })).toBe(120); expect(cost({ betType: 'sirali_besli', sel: Array.from({ length: 5 }, () => h(5)) })).toBe(150); });
  it('5B komple 6 at = 900 TL', () => { expect(cost({ betType: 'sirali_besli', sel: Array.from({ length: 5 }, () => h(6)) })).toBe(900); });
  it('premium + from order', () => { expect(PREMIUM_ONLY_BETS).toContain('sirali_besli'); expect(couponFromOrder('sirali_besli', h(6))).toEqual(h(5).map((x) => [x])); });
  it('reasons', () => { expect(betUnavailableReason('ganyan', 0, 0)).toMatch(/koşu seçin/); expect(betUnavailableReason('sirali_besli', 4, 1)).toMatch(/en az 5/); expect(betUnavailableReason('g6', 8, 3)).toMatch(/6 ardışık/); expect(betUnavailableReason('uclu', 8, 1)).toBeNull(); });
});
