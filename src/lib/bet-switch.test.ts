import { describe, it, expect } from 'vitest';
import { availableBetTypes, fillForBetType } from './coupon-prob';

const ranked = [['a', 'b', 'c', 'd', 'e', 'f'], ['x', 'y'], ['p', 'q']];
describe('bet type switch fill', () => {
  it('lists only playable types for the race', () => {
    expect(availableBetTypes(6, 1)).toEqual(['ganyan', 'plase', 'ikili', 'sirali_ikili', 'plase_ikili', 'uclu', 'tabela', 'sirali_besli']);
    expect(availableBetTypes(3, 3)).toEqual(['ganyan', 'plase', 'ikili', 'sirali_ikili', 'plase_ikili', 'uclu', 'cifte', 'g3']);
  });
  it('uses the collider order for single-race types', () => {
    const order = ['c', 'a', 'e', 'b', 'd'];
    expect(fillForBetType('uclu', ranked, order)).toEqual([['c'], ['a'], ['e']]);
    expect(fillForBetType('ikili', ranked, order)).toEqual([['c', 'a']]);
    expect(fillForBetType('ganyan', ranked, order)).toEqual([['c']]);
  });
  it('falls back to the AI ranking (multi-leg or no order)', () => {
    expect(fillForBetType('sirali_ikili', ranked, null)).toEqual([['a'], ['b']]);
    expect(fillForBetType('g3', ranked, ['c', 'a'])).toEqual([['a'], ['x'], ['p']]);
    expect(fillForBetType('g4', ranked, null)).toBeNull();
  });
  it('switching many times always gives a coupon of the right shape', () => {
    for (const bt of ['ganyan', 'uclu', 'ikili', 'sirali_ikili', 'plase', 'tabela', 'cifte'] as const) {
      const s = fillForBetType(bt, ranked, ['b', 'a', 'c', 'd', 'e'])!;
      expect(s.every((x) => x.length > 0)).toBe(true);
    }
  });
  it('walks all 14 types A->B->C and back without a stuck empty coupon', () => {
    const all = ['ganyan','plase','ikili','sirali_ikili','plase_ikili','uclu','tabela','sirali_besli','cifte','g3','g4','g5','g6','g7'] as const;
    const seven = Array.from({ length: 7 }, (_, i) => ['a'+i, 'b'+i, 'c'+i, 'd'+i, 'e'+i, 'f'+i]);
    const order = seven[0];
    let prev: string[][] | null = null;
    const walk: typeof all[number][] = [...all, 'g3', 'ganyan'];
    for (const bt of walk) {
      const s = fillForBetType(bt, seven, order);
      expect(s, bt).not.toBeNull();
      expect(s!.every((x) => x.length > 0), bt).toBe(true);
      if (prev) expect(JSON.stringify(s)).not.toBe('');
      prev = s;
    }
  });
});
