import { describe, it, expect } from 'vitest';
import { restLoad, marketProbs, formScore, parseLastSix, softmax, FORM_WEIGHTS, features } from './engines';
describe('engines + rest/load', () => {
  const runs = [{ date: '20261001', finish: 2, distance: 1400, field: 9 }, { date: '20260920', finish: 5, distance: 1200, field: 9 }, { date: '20261010', finish: 1, distance: 1600, field: 8 }];
  it('restLoad uses only runs before race date (no leakage)', () => {
    const r = restLoad(runs, '20261010', 1600);
    expect(r.daysSinceLast).toBe(9); expect(r.runs30).toBe(2); expect(r.distanceChangeM).toBe(200); expect(r.workouts).toBeNull();
    expect(restLoad([], '20261010', 1600).daysSinceLast).toBeNull();
  });
  it('market probs normalize AGF, fall back to ganyan', () => {
    const p = marketProbs([{ agf: 50 }, { agf: 30 }, { agf: 20 }]); expect(p.reduce((a, b) => a + b)).toBeCloseTo(1); expect(p[0]).toBeGreaterThan(p[1]);
    const q = marketProbs([{ gny: 2 }, { gny: 4 }]); expect(q[0]).toBeCloseTo(2 / 3, 2);
  });
  it('form score + Son6 parsing; form engine sums to 1', () => {
    expect(parseLastSix('1 2 0')).toEqual([1, 2, 10]); expect(formScore([1, 1])).toBe(1); expect(formScore([])).toBeNull();
    const p = softmax([features('form', 0.5, 1, null), features('form', 0.5, 0, null)], FORM_WEIGHTS);
    expect(p[0] + p[1]).toBeCloseTo(1); expect(p[0]).toBeGreaterThan(p[1]);
  });
});
