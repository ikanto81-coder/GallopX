import { describe, it, expect } from 'vitest';
import { effectiveTicket, visibleLegCount } from './ticket-legs';

const odds = (t: string[][]) => t.filter((l) => l.length).reduce((a, l) => a * l.length * 5, 1);

describe('ticket legs reset between simulations', () => {
  it('single-race bet ignores legs left from a previous 6-leg coupon', () => {
    const prev = [['a'], ['b'], ['c'], ['d'], ['e'], ['f'], []];
    const eff = effectiveTicket(prev, 'pari-mutuel', 1);
    expect(eff.filter((l) => l.length).length).toBe(1);
    expect(eff[0]).toEqual(['a']);
  });
  it('consecutive simulations give the same, bounded result (no accumulation)', () => {
    const six = [['a'], ['b'], ['c'], ['d'], ['e'], ['f'], []];
    const r1 = odds(effectiveTicket(six, 'pari-mutuel', 1));
    const r2 = odds(effectiveTicket(six, 'pari-mutuel', 1));
    const r3 = odds(effectiveTicket(six, 'pari-mutuel', 1));
    expect(r1).toBe(5); expect(r2).toBe(r1); expect(r3).toBe(r1);
  });
  it('fixed-odds counts only the first race; multi-leg keeps its own legs', () => {
    expect(visibleLegCount('fixed-odds', 6)).toBe(1);
    expect(visibleLegCount('pari-mutuel', 6)).toBe(6);
    const t = [['a'], ['b'], ['c'], [], [], [], ['z']];
    expect(effectiveTicket(t, 'pari-mutuel', 2).filter((l) => l.length).length).toBe(2);
  });
});
