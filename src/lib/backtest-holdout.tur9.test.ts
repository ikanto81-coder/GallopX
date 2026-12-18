import { describe, it, expect } from 'vitest';
import stats from '../data/premium-backtest-stats.json';
import { run } from '../../scripts/backtest-holdout';

describe('TUR 9 held-out backtest is reproducible', () => {
  it('stats file equals the script output on the held-out test split', () => {
    const s: any = run();
    expect(s.races).toBe(117);
    expect(s.top1Wins).toBe(32);
    expect(s.top1WinPct).toBe(27.4);
    expect(s.reference.legacyAllRacesIncludingNonRunners.top1WinPct).toBe(29.6);
    for (const k of ['races', 'top1Wins', 'top1WinPct', 'top1InTop3Pct', 'winnerInTop3PicksPct', 'randomTop1Pct', 'periodFrom', 'periodTo', 'raceDays'] as const)
      expect((stats as any)[k]).toEqual((s as any)[k]);
    expect(stats.altiliOptimizer).toEqual(s.altiliOptimizer);
  });
});
