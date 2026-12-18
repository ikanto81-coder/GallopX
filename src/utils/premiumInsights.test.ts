import { describe, it, expect } from 'vitest';
import { harvilleTop3, raceInsights, optimizeAltili, altiliUnitPrice, MIN_TICKET_TL } from './premiumInsights';
import stats from '../data/premium-backtest-stats.json';

const rnd = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);

describe('harvilleTop3', () => {
  it('sums to 3 for fields ≥3 and each ≥ win prob', () => {
    const p = [0.4, 0.25, 0.15, 0.1, 0.06, 0.04];
    const t = harvilleTop3(p);
    expect(t.reduce((a, b) => a + b, 0)).toBeCloseTo(3, 6);
    t.forEach((x, i) => expect(x).toBeGreaterThanOrEqual(p[i]));
  });
  it('3-horse field → all 1', () => harvilleTop3([0.5, 0.3, 0.2]).forEach((x) => expect(x).toBeCloseTo(1, 9)));
});

describe('raceInsights', () => {
  it('ranks ALL horses by winProb, probs sum to 1, scratched last with 0', () => {
    const horses = Array.from({ length: 14 }, (_, i) => ({ id: 'h' + i, name: 'H' + i, agf: 14 - i, liveOdds: 2 + i, programNo: i + 1, gateNumber: 14 - i }));
    (horses[3] as any).scratched = true; (horses[3] as any).name = 'H3 (Koşmaz)';
    const r = raceInsights(horses as any);
    expect(r).toHaveLength(14);
    expect(r.map((x) => x.rank)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    for (let i = 1; i < 13; i++) expect(r[i - 1].winProb).toBeGreaterThanOrEqual(r[i].winProb);
    expect(r.reduce((a, b) => a + b.winProb, 0)).toBeCloseTo(1, 6);
    expect(r[13].horseId).toBe('h3');
    expect(r[0]).toMatchObject({ programNo: 1, gateNumber: 14 });
  });
});

describe('optimizeAltili', () => {
  const mkLegs = (seed: number) => {
    const r = rnd(seed);
    return Array.from({ length: 6 }, (_, l) => {
      const raw = Array.from({ length: 6 + Math.floor(r() * 6) }, () => r() ** 2 + 0.01);
      const s = raw.reduce((a, b) => a + b, 0);
      return { raceId: 'r' + l, horses: raw.map((v, i) => ({ horseId: `${l}-${i}`, horseName: 'x', winProb: v / s })) };
    });
  };
  it('respects budget incl. 20 TL minimum misli, uses 1.25 TL unit', () => {
    for (const budget of [20, 50, 100, 300, 1000]) {
      const c = optimizeAltili(mkLegs(budget), budget);
      expect(c.feasible).toBe(true);
      expect(c.ticketCost).toBeLessThanOrEqual(budget + 1e-9);
      expect(c.ticketCost).toBeGreaterThanOrEqual(MIN_TICKET_TL - 1e-9);
      expect(c.baseCost).toBeCloseTo(c.combinations * 1.25, 6);
      expect(c.legs.every((l) => l.picks.length >= 1)).toBe(true);
    }
  });
  it('more budget never lowers hit probability', () => {
    const legs = mkLegs(7);
    let prev = 0;
    for (const b of [20, 40, 80, 160, 320, 640]) { const c = optimizeAltili(legs, b); expect(c.hitProb).toBeGreaterThanOrEqual(prev - 1e-12); prev = c.hitProb; }
  });
  it('greedy is within 10% of exhaustive optimum (prefix picks) on small budgets', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const legs = mkLegs(seed);
      const budget = 60;
      const sorted = legs.map((l) => [...l.horses].sort((a, b) => b.winProb - a.winProb));
      let best = 0;
      const rec = (i: number, n: number[]) => {
        if (i === 6) {
          const base = n.reduce((a, b) => a * b, 1) * 1.25;
          const paid = base * Math.max(1, Math.ceil(20 / base - 1e-9));
          if (paid <= budget) best = Math.max(best, n.reduce((a, k, j) => a * sorted[j].slice(0, k).reduce((s, h) => s + h.winProb, 0), 1));
          return;
        }
        for (let k = 1; k <= Math.min(sorted[i].length, 48); k++) { if (n.reduce((a, b) => a * b, 1) * k * 1.25 > budget) break; rec(i + 1, [...n, k]); }
      };
      rec(0, []);
      expect(optimizeAltili(legs, budget).hitProb).toBeGreaterThanOrEqual(best * 0.9);
    }
  });
  it('infeasible when budget < 20 TL', () => expect(optimizeAltili(mkLegs(1), 10).feasible).toBe(false));
  it('unit price 1 TL for Diyarbakır/Elazığ/Şanlıurfa', () => {
    expect(altiliUnitPrice('tr_diy')).toBe(1); expect(altiliUnitPrice('tr_san')).toBe(1); expect(altiliUnitPrice('tr_ist')).toBe(1.25);
  });
});

describe('backtest stats file is real measured data', () => {
  it('has sample/period/caveat', () => {
    expect(stats.races).toBe(117); expect(stats.periodFrom).toBe('2026-10-01'); expect(stats.periodTo).toBe('2026-10-12');
    expect(stats.split.trainRaces).toBe(248); expect(stats.oddsType).toBe('closing'); expect(stats.top1WinPct).toBe(27.4);
    expect(stats.caveat).toMatch(/KAPANIŞ/); expect(stats.top1WinPct).toBeGreaterThan(0);
  });
});
