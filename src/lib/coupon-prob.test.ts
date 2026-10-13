import { describe, it, expect } from 'vitest';
import { simulateCoupon, analyticProb, combinations, couponCost, optimizeForTarget, hitsSingle, wilson, type Leg } from './coupon-prob';
const leg = (p: number[], pre = 'h'): Leg => ({ ids: p.map((_, i) => pre + i), probs: p });
const L = leg([0.35, 0.25, 0.15, 0.1, 0.08, 0.04, 0.03]);
const within = (r: ReturnType<typeof simulateCoupon>, exact: number) => { expect(exact).toBeGreaterThanOrEqual(r.ciLow - 0.003); expect(exact).toBeLessThanOrEqual(r.ciHigh + 0.003); };
describe('coupon MC vs analytic', () => {
  it('ganyan = sum of win probs', () => {
    const c = { betType: 'ganyan' as const, sel: [['h0', 'h2']] };
    const r = simulateCoupon(c, [L], 40000, 1); expect(analyticProb(c, [L])).toBeCloseTo(0.5, 9); within(r, 0.5);
  });
  it('ikili (unordered top-2) = Harville pair sum', () => {
    const c = { betType: 'ikili' as const, sel: [['h0', 'h1', 'h3']] };
    const h = (a: number, b: number) => a * b / (1 - a);
    const exact = h(.35, .25) + h(.25, .35) + h(.35, .1) + h(.1, .35) + h(.25, .1) + h(.1, .25);
    expect(analyticProb(c, [L])).toBeCloseTo(exact, 9); within(simulateCoupon(c, [L], 40000, 2), exact);
  });
  it('sıralı ikili / üçlü match analytic', () => {
    for (const c of [{ betType: 'sirali_ikili' as const, sel: [['h0', 'h1'], ['h1', 'h2']] }, { betType: 'uclu' as const, sel: [['h0'], ['h1', 'h2'], ['h1', 'h2', 'h3']] }]) {
      within(simulateCoupon(c, [L], 40000, 3), analyticProb(c, [L])!);
    }
  });
  it('multi-leg altılı = product of leg sums (independent legs)', () => {
    const legs = Array.from({ length: 6 }, (_, k) => leg([0.4, 0.3, 0.2, 0.1], 'r' + k));
    const c = { betType: 'g6' as const, sel: legs.map((l) => l.ids.slice(0, 2)) };
    const exact = Math.pow(0.7, 6); expect(analyticProb(c, legs)).toBeCloseTo(exact, 9); within(simulateCoupon(c, legs, 40000, 4), exact);
  });
  it('plase depth by field size and plase ikili', () => {
    expect(hitsSingle('plase', [['a']], ['x', 'y', 'a'], 7)).toBe(false);
    expect(hitsSingle('plase', [['a']], ['x', 'y', 'a'], 8)).toBe(true);
    expect(hitsSingle('plase_ikili', [['a', 'b']], ['b', 'x', 'a'], 9)).toBe(true);
  });
});
describe('cost + optimizer', () => {
  it('TJK combinations × unit price', () => {
    expect(combinations({ betType: 'ikili', sel: [['a', 'b', 'c', 'd']] })).toBe(6);
    expect(combinations({ betType: 'sirali_ikili', sel: [['a', 'b'], ['a', 'b', 'c']] })).toBe(4);
    expect(couponCost({ betType: 'uclu', sel: [['a'], ['b', 'c'], ['b', 'c', 'd']] })).toBe(8); // 4 tuples × 2 TL
    expect(couponCost({ betType: 'g6', sel: [['a', 'b'], ['c'], ['d', 'e', 'f'], ['g'], ['h'], ['i', 'j']] })).toBe(15);
    expect(couponCost({ betType: 'g6', sel: [['a']], }, 'tr_diy')).toBe(0);
  });
  it('target mode reaches 50% at lowest marginal cost and reports achieved prob', () => {
    const legs = Array.from({ length: 4 }, (_, k) => leg([0.4, 0.3, 0.2, 0.1], 'r' + k));
    const o = optimizeForTarget('g4', legs, 0.5);
    expect(o.prob).toBeGreaterThanOrEqual(0.47); expect(o.costTL).toBe(+(o.combinations * 1.75).toFixed(2));
    const g = optimizeForTarget('ganyan', [L], 0.6); expect(g.sel[0]).toEqual(['h0', 'h1']); expect(g.costTL).toBe(2);
  });
  it('wilson interval sane', () => { const [a, b] = wilson(50, 100); expect(a).toBeLessThan(0.5); expect(b).toBeGreaterThan(0.5); });
});
