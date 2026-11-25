import { describe, it, expect } from 'vitest';
import { pickBestAlternative, recommendBetType, altBetCandidates, MIN_ALT_HIT } from './coupon-prob';

const row = (betType: string, hitProb: number | null, ev: number | null) => ({ betType, hitProb, ev });
describe('bet type recommendation (only when genuinely better)', () => {
  it('never recommends Sıralı Beşli %0,1 for a Ganyan coupon (the reported bug)', () => {
    const rows = [row('sirali_besli', 0.001, 2.5), row('tabela', 0.004, 1.2), row('plase', 0.2, -0.3), row('ikili', 0.08, -0.4)];
    expect(recommendBetType('ganyan', 0.3, -0.1, rows)).toBeNull();
  });
  it('recommends a related type with a clearly higher hit probability', () => {
    const rows = [row('plase', 0.62, -0.05), row('ikili', 0.08, 0.1), row('sirali_besli', 0.001, 3)];
    expect(recommendBetType('ganyan', 0.3, -0.1, rows)?.betType).toBe('plase');
  });
  it('needs ≥10% relative and ≥1 point absolute gain', () => {
    expect(recommendBetType('ganyan', 0.3, 0, [row('plase', 0.32, 0)])).toBeNull();
    expect(recommendBetType('ganyan', 0.3, 0, [row('plase', 0.34, 0)])?.betType).toBe('plase');
  });
  it('allows a documented EV trade-off only with positive, clearly better EV and a sane hit rate', () => {
    expect(recommendBetType('ganyan', 0.3, -0.1, [row('ikili', 0.16, 0.25)])?.betType).toBe('ikili');
    expect(recommendBetType('ganyan', 0.3, -0.1, [row('ikili', 0.1, 0.5)])).toBeNull(); // below half of current hit
    expect(recommendBetType('ganyan', 0.3, 0.2, [row('ikili', 0.2, 0.3)])).toBeNull(); // EV gain < 0.2
    expect(recommendBetType('ganyan', 0.3, -0.1, [row('ikili', 0.2, -0.05)])).toBeNull(); // EV not positive
  });
  it('no current coupon / unrelated or too-rare types → no recommendation', () => {
    expect(recommendBetType('ganyan', null, null, [row('plase', 0.6, 0)])).toBeNull();
    expect(recommendBetType('ganyan', 0.01, null, [row('uclu', 0.04, 5)])).toBeNull();
    expect(recommendBetType('g6', 0.01, null, [row('ganyan', 0.3, 0)])).toBeNull();
  });
  it('pickBestAlternative: min hit threshold, related types, clear gain', () => {
    expect(pickBestAlternative(0.002, [{ prob: 0.001, b: 'sirali_besli' }, { prob: 0.004, b: 'uclu' }], 'tabela')).toBeNull(); // below MIN_ALT_HIT
    expect(pickBestAlternative(0.05, [{ prob: 0.2, b: 'sirali_ikili' }, { prob: 0.6, b: 'ganyan' }], 'uclu')).toEqual({ prob: 0.2, b: 'sirali_ikili' }); // ganyan not related to uclu
    expect(pickBestAlternative(0.3, [{ prob: 0.31, b: 'plase' }], 'ganyan')).toBeNull();
    expect(MIN_ALT_HIT).toBe(0.05);
  });
  it('alternative candidates are only related types', () => {
    expect(altBetCandidates('ganyan', true)).toEqual(['plase', 'ikili']);
    expect(altBetCandidates('uclu', false)).toEqual(['sirali_ikili']);
  });
});
