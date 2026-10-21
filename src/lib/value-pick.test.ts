import { describe, it, expect } from 'vitest';
import { liveFeatureRows, softmaxScores, fitConditionalLogit, harvillePlace, valuePicks, rankByEV, fieldBucket } from './value-pick';
import VB from '../data/value-backtest.json';

describe('value-pick', () => {
  it('softmax sums to 1 and market-only weight 1 reproduces normalized 1/odds', () => {
    const hs = [{ odds: 2 }, { odds: 4 }, { odds: 4 }];
    const p = softmaxScores(liveFeatureRows(hs), [1, 0, 0, 0]);
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9); expect(p[0]).toBeCloseTo(0.5, 6);
  });
  it('harville place sums to depth', () => { const pl = harvillePlace([0.4, 0.3, 0.2, 0.1], 3); expect(pl.reduce((a, b) => a + b, 0)).toBeCloseTo(3, 6); });
  it('fit learns a positive market weight on synthetic favourites-win data', () => {
    const data = Array.from({ length: 50 }, () => ({ X: liveFeatureRows([{ odds: 1.5 }, { odds: 6 }, { odds: 9 }]), y: 0 }));
    expect(fitConditionalLogit(data, { iters: 300 })[0]).toBeGreaterThan(1);
  });
  it('no odds → no value pick with reason; favourite never chosen', () => {
    expect(valuePicks([{ agf: 30 }, { agf: 10 }], [1, 0, 0, 0]).picks).toHaveLength(0);
    const r = valuePicks([{ odds: 1.2 }, { odds: 50 }, { odds: 30 }], [0.5, 0, 0, 0]);
    expect(r.picks.every((x) => x.idx !== 0)).toBe(true);
    expect(r.picks.every((x) => x.ev > 1)).toBe(true);
  });
  it('rankByEV ranks by expected value, not payout; missing data → null + reason', () => {
    const r = rankByEV([{ betType: 'big', hitProb: 0.001, avgPayout: 500, cost: 1, ev: null }, { betType: 'ok', hitProb: 0.5, avgPayout: 2.2, cost: 1, ev: null }, { betType: 'g6', hitProb: null, avgPayout: null, cost: 1, ev: null }]);
    expect(r[0].betType).toBe('ok'); expect(r[2].ev).toBeNull(); expect(r[2].reason).toBeTruthy();
  });
  it('backtest artifact is real-data shaped and honest', () => {
    expect(VB.preRaceOdds).toBe(false);
    expect(VB.races.test).toBeGreaterThan(50);
    expect(VB.easy.approvedTypes).toEqual([]); // no type passes the pre-declared rule → card says 'oynamayı önermiyoruz'
    expect(fieldBucket(VB.fieldStats as any[], 14)?.favWinPct).toBeGreaterThan(0);
  });
});
