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
import { couponFromOrder, topVirtualCoupons } from './coupon-prob';
describe('collider integration', () => {
  it('builds coupons from a finishing order', () => {
    expect(couponFromOrder('uclu', ['a', 'b', 'c', 'd'])).toEqual([['a'], ['b'], ['c']]);
    expect(couponFromOrder('ikili', ['a', 'b'])).toEqual([['a', 'b']]);
    expect(couponFromOrder('g6', ['a'])).toBeNull();
  });
  it('top virtual coupons match analytic for ganyan / sıralı ikili', () => {
    const t = topVirtualCoupons(L, 'ganyan', 3, 40000); expect(t[0].sel).toEqual([['h0']]); expect(Math.abs(t[0].prob - 0.35)).toBeLessThan(0.01);
    const s = topVirtualCoupons(L, 'sirali_ikili', 3, 40000); expect(s[0].sel).toEqual([['h0'], ['h1']]);
    expect(Math.abs(s[0].prob - analyticProb({ betType: 'sirali_ikili', sel: s[0].sel }, [L])!)).toBeLessThan(0.01);
    expect(topVirtualCoupons(L, 'plase', 3)[0].costTL).toBe(1);
  });
});

import { altBetCandidates, pickBestAlternative } from './coupon-prob';
describe('suggestion alternatives', () => {
  it('respects tier', () => {
    expect(altBetCandidates('sirali_ikili', false)).not.toContain('tabela');
    expect(altBetCandidates('sirali_ikili', false)).not.toContain('sirali_ikili');
    expect(altBetCandidates('uclu', true)).toContain('tabela');
  });
  it('picks best only if better', () => {
    expect(pickBestAlternative(0.1, [{ prob: 0.3, b: 'a' }, { prob: 0.5, b: 'p' }, null])).toEqual({ prob: 0.5, b: 'p' });
    expect(pickBestAlternative(0.6, [{ prob: 0.3 }])).toBeNull();
  });
});

import { autoPickCoupon, aiPickLabel, BET_SPECS, type BetType } from './coupon-prob';
describe('auto-pick per bet type', () => {
  const order = ['h0', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
  const ranks = [order];
  it('single-race uses engine ranking (favorite first)', () => {
    expect(autoPickCoupon('ganyan', ranks)).toEqual([['h0']]);
    expect(autoPickCoupon('plase', ranks)).toEqual([['h0']]);
    expect(autoPickCoupon('ikili', ranks)).toEqual([['h0', 'h1']]);
    expect(autoPickCoupon('sirali_ikili', ranks)).toEqual([['h0'], ['h1']]);
    expect(autoPickCoupon('plase_ikili', ranks)).toEqual([['h0', 'h1']]);
    expect(autoPickCoupon('uclu', ranks)).toEqual([['h0'], ['h1'], ['h2']]);
    expect(autoPickCoupon('tabela', ranks)).toEqual([['h0'], ['h1'], ['h2'], ['h3']]);
    expect(autoPickCoupon('sirali_besli', ranks)).toEqual([['h0'], ['h1'], ['h2'], ['h3'], ['h4']]);
  });
  it('covers every offered bet type (14 TJK types)', () => {
    const seven = Array.from({ length: 7 }, (_, k) => [`r${k}a`, `r${k}b`, `r${k}c`, `r${k}d`, `r${k}e`]);
    for (const bt of Object.keys(BET_SPECS) as BetType[]) {
      const sel = autoPickCoupon(bt, seven);
      expect(sel, bt).not.toBeNull();
      expect(combinations({ betType: bt, sel: sel! }), bt).toBe(1);
    }
  });
  it('multi-leg picks the favorite of each consecutive race', () => {
    const six = Array.from({ length: 6 }, (_, k) => [`r${k}a`, `r${k}b`]);
    expect(autoPickCoupon('cifte', six)).toEqual([['r0a'], ['r1a']]);
    expect(autoPickCoupon('g3', six)).toEqual([['r0a'], ['r1a'], ['r2a']]);
    expect(autoPickCoupon('g4', six)).toEqual([['r0a'], ['r1a'], ['r2a'], ['r3a']]);
    expect(autoPickCoupon('g5', six)).toEqual([['r0a'], ['r1a'], ['r2a'], ['r3a'], ['r4a']]);
    expect(autoPickCoupon('g6', six)).toEqual(six.map((x) => [x[0]]));
    expect(autoPickCoupon('g7', six)).toBeNull();
    const seven = [...six, ['r6a']];
    expect(autoPickCoupon('g7', seven)).toEqual(seven.map((x) => [x[0]]));
  });
  it('returns null when the field or available legs are too short', () => {
    expect(autoPickCoupon('ganyan', [[]])).toBeNull();
    expect(autoPickCoupon('plase', [[]])).toBeNull();
    expect(autoPickCoupon('ikili', [['a']])).toBeNull();
    expect(autoPickCoupon('plase_ikili', [['a']])).toBeNull();
    expect(autoPickCoupon('sirali_ikili', [['a']])).toBeNull();
    expect(autoPickCoupon('uclu', [['a', 'b']])).toBeNull();
    expect(autoPickCoupon('tabela', [order.slice(0, 3)])).toBeNull();
    expect(autoPickCoupon('sirali_besli', [order.slice(0, 4)])).toBeNull();
    expect(autoPickCoupon('cifte', [['a']])).toBeNull();
    expect(autoPickCoupon('g6', Array.from({ length: 5 }, (_, k) => [`r${k}a`]))).toBeNull();
  });
  it('Hesapla math: auto-picked coupon matches analytic / MC for each type', () => {
    const g = autoPickCoupon('ganyan', ranks)!;
    expect(analyticProb({ betType: 'ganyan', sel: g }, [L])).toBeCloseTo(0.35, 9);
    within(simulateCoupon({ betType: 'ganyan', sel: g }, [L], 40000, 11), 0.35);

    const ik = autoPickCoupon('ikili', ranks)!;
    const exactIk = 0.35 * 0.25 / (1 - 0.35) + 0.25 * 0.35 / (1 - 0.25);
    expect(analyticProb({ betType: 'ikili', sel: ik }, [L])).toBeCloseTo(exactIk, 9);
    within(simulateCoupon({ betType: 'ikili', sel: ik }, [L], 40000, 12), exactIk);

    const si = autoPickCoupon('sirali_ikili', ranks)!;
    const exactSi = 0.35 * 0.25 / (1 - 0.35);
    expect(analyticProb({ betType: 'sirali_ikili', sel: si }, [L])).toBeCloseTo(exactSi, 9);
    within(simulateCoupon({ betType: 'sirali_ikili', sel: si }, [L], 40000, 13), exactSi);

    const u = autoPickCoupon('uclu', ranks)!;
    const exactU = 0.35 * (0.25 / (1 - 0.35)) * (0.15 / (1 - 0.35 - 0.25));
    expect(analyticProb({ betType: 'uclu', sel: u }, [L])).toBeCloseTo(exactU, 9);
    within(simulateCoupon({ betType: 'uclu', sel: u }, [L], 40000, 14), exactU);

    const tb = autoPickCoupon('tabela', ranks)!;
    expect(analyticProb({ betType: 'tabela', sel: tb }, [L])).toBeGreaterThan(0);
    within(simulateCoupon({ betType: 'tabela', sel: tb }, [L], 40000, 15), analyticProb({ betType: 'tabela', sel: tb }, [L])!);

    const b5 = autoPickCoupon('sirali_besli', ranks)!;
    expect(analyticProb({ betType: 'sirali_besli', sel: b5 }, [L])).toBeGreaterThan(0);
    within(simulateCoupon({ betType: 'sirali_besli', sel: b5 }, [L], 40000, 16), analyticProb({ betType: 'sirali_besli', sel: b5 }, [L])!);

    // plase, field of 7 → top 2. P(h0 in top 2) = p0 + Σ_{i≠0} p_i p0/(1-p_i)
    const pl = autoPickCoupon('plase', ranks)!;
    expect(pl).toEqual([['h0']]);
    const ps = L.probs;
    let pPlace = ps[0];
    for (let i = 1; i < ps.length; i++) pPlace += ps[i] * ps[0] / (1 - ps[i]);
    const rPl = simulateCoupon({ betType: 'plase', sel: pl }, [L], 40000, 17);
    expect(rPl.prob).toBeGreaterThan(0.35);
    within(rPl, pPlace);

    // plase ikili: top 2 both in first 3 (field 7 still depth 3 for this type)
    const pi = autoPickCoupon('plase_ikili', ranks)!;
    expect(pi).toEqual([['h0', 'h1']]);
    const rPi = simulateCoupon({ betType: 'plase_ikili', sel: pi }, [L], 40000, 18);
    expect(rPi.prob).toBeGreaterThan(exactIk); // looser than exacta/ikili
    expect(rPi.prob).toBeGreaterThan(0.2);
    expect(rPi.prob).toBeLessThan(0.85);

    const legs3 = Array.from({ length: 3 }, (_, k) => leg([0.4, 0.3, 0.2, 0.1], 'r' + k));
    const g3 = autoPickCoupon('g3', legs3.map((l) => l.ids))!;
    expect(analyticProb({ betType: 'g3', sel: g3 }, legs3)).toBeCloseTo(0.4 ** 3, 9);
    within(simulateCoupon({ betType: 'g3', sel: g3 }, legs3, 40000, 19), 0.4 ** 3);

    const legs2 = legs3.slice(0, 2);
    const cf = autoPickCoupon('cifte', legs2.map((l) => l.ids))!;
    expect(analyticProb({ betType: 'cifte', sel: cf }, legs2)).toBeCloseTo(0.16, 9);

    const legs6 = Array.from({ length: 6 }, (_, k) => leg([0.5, 0.3, 0.2], 'r' + k));
    const g6 = autoPickCoupon('g6', legs6.map((l) => l.ids))!;
    expect(analyticProb({ betType: 'g6', sel: g6 }, legs6)).toBeCloseTo(0.5 ** 6, 9);
  });
  it('AI button labels follow the selected type (6\'lı remains an option)', () => {
    expect(aiPickLabel('plase', 'tr')).toBe('Yapay zeka plase');
    expect(aiPickLabel('ikili', 'tr')).toBe('Yapay zeka ikili');
    expect(aiPickLabel('g6', 'tr')).toBe("Yapay zeka 6'lı ganyan");
    expect(aiPickLabel('cifte', 'tr')).toBe('Yapay zeka çifte');
    expect(aiPickLabel('sirali_ikili', 'tr')).toBe('Yapay zeka sıralı ikili');
    expect(aiPickLabel('ganyan', 'en')).toBe('AI win');
    for (const bt of Object.keys(BET_SPECS) as BetType[]) expect(aiPickLabel(bt, 'tr')).toMatch(/^Yapay zeka /);
  });
});
