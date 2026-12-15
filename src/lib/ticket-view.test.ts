import { describe, expect, it } from 'vitest';
import { savedTicketView, type StoredResult } from './ticket-view';

const result: StoredResult = {
  v: 1, at: '2026-12-03T11:47:00.000Z', serial: 'XD3BE500', betType: 'plase_ikili', ordered: false,
  legs: [{ i: 1, horseName: 'BOLD VOFİ, ROLYANA' }],
  prob: { prob: 0.553, ciLow: 0.549, ciHigh: 0.557, sims: 50000 }, maxWin: '4190.00',
};

describe('savedTicketView — read-only result card from stored data', () => {
  it('TR: shows exactly what was stored (no recalculation)', () => {
    const v = savedTicketView({ id: 'x', betType: 'plase_ikili', result } as any, { lang: 'tr', legWord: 'Ayak' });
    expect(v.serial).toBe('XD3BE500');
    expect(v.betLine).toBe('Plase İkili');
    expect(v.legs).toEqual([{ key: 1, label: '1. Ayak', horseName: 'BOLD VOFİ, ROLYANA' }]);
    expect(v.probValue).toBe('%55.3');
    expect(v.probDetail).toContain('50.000 simülasyon');
    expect(v.probDetail).toContain('%95 aralık %54.9–%55.7');
    expect(v.maxWin).toBe('4190.00 TL');
    expect(v.legacyNote).toBeUndefined();
  });
  it('EN: English bet name and labels', () => {
    const v = savedTicketView({ id: 'x', betType: 'plase_ikili', result } as any, { lang: 'en', legWord: 'Leg' });
    expect(v.betLine).toBe('Place Quinella');
    expect(v.legs[0].label).toBe('Leg 1');
    expect(v.probDetail).toContain('simulations');
    expect(v.probDetail).toContain('95% interval 54.9%–55.7%');
    expect(v.probValue).toBe('55.3%');
  });
  it('ordered bets keep "—" for the return and position labels', () => {
    const v = savedTicketView({ id: 'x', result: { ...result, betType: 'sirali_ikili', ordered: true, maxWin: null, legs: [{ i: 1, horseName: 'A' }, { i: 2, horseName: 'B' }] } } as any, { lang: 'tr', legWord: 'Ayak' });
    expect(v.maxWin).toBe('—');
    expect(v.legs.map((l) => l.label)).toEqual(['1. Sıra', '2. Sıra']);
  });
  it('legacy coupon without a stored result: shows saved details, never invents a probability', () => {
    const v = savedTicketView({ id: 'old', betType: 'ganyan', selections: [['h1']], potentialReturn: '4.19', createdAt: '2026-12-01T10:00:00.000Z' } as any, { lang: 'tr', legWord: 'Ayak', horseName: (id) => (id === 'h1' ? 'BOLD VOFİ' : undefined) });
    expect(v.probValue).toBe('—');
    expect(v.probDetail).toBe('');
    expect(v.serial).toBe('—');
    expect(v.legs).toEqual([{ key: 1, label: '1. Ayak', horseName: 'BOLD VOFİ' }]);
    expect(v.maxWin).toBe('4.19 TL');
    expect(v.legacyNote).toMatch(/eski sürümde/);
  });
  it('legacy coupon with display-object legs', () => {
    const v = savedTicketView({ id: 'old2', betType: 'ganyan', legs: [{ leg: 1, label: '1. Ayak', horseName: 'ROLYANA' }], potentialReturn: 7 } as any, { lang: 'en', legWord: 'Leg' });
    expect(v.legs[0].horseName).toBe('ROLYANA');
    expect(v.legacyNote).toMatch(/older version/);
  });
});
