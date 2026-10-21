import { describe, it, expect } from 'vitest';
import { tracksFromProgram, tracksForCountry, isForeignRace } from './track-list';
import { valuePickAllowed } from './value-pick';
import VB from '../data/value-backtest.json';
const STATIC = [{ id: 'tr_ada', name: 'Adana Yeşiloba', city: 'Adana', country: 'Türkiye' }, { id: 'tr_ank', name: '75. Yıl', city: 'Ankara', country: 'Türkiye' }];
describe('track list = filtered program (same filter as races)', () => {
  const program = [{ hippodromeId: 'tr_ada', name: 'Adana', country: 'TR' }, { hippodromeId: 'tjk_45', name: 'Leicester Birleşik Krallık (YD 3)', country: 'GB' }, { hippodromeId: 'tjk_74', name: 'Finger Lakes ABD (YD 4)', country: 'US' }];
  const t = tracksFromProgram(program, STATIC);
  it('only hippodromes with races today (no idle static Ankara)', () => expect(t.map((x) => x.id)).toEqual(['tr_ada', 'tjk_45', 'tjk_74']));
  it('foreign tagged with country + name cleaned', () => {
    expect(t[1]).toMatchObject({ countryCode: 'GB', foreign: true, name: 'Leicester Birleşik Krallık' });
    expect(tracksForCountry(t, 'Türkiye').map((x) => x.id)).toEqual(['tr_ada']);
    expect(tracksForCountry(t, 'GB').map((x) => x.id)).toEqual(['tjk_45']);
    expect(tracksForCountry(t, 'US').map((x) => x.id)).toEqual(['tjk_74']);
  });
  it('demo (no program) → static list', () => expect(tracksFromProgram([], STATIC).length).toBe(2));
  it('YD races: value picks off (config-driven)', () => {
    expect(isForeignRace({ country: 'GB' })).toBe(true); expect(isForeignRace({ country: 'TR' })).toBe(false);
    expect(valuePickAllowed('GB', VB as any)).toBe(false); expect(valuePickAllowed('TR', VB as any)).toBe(true);
    expect(valuePickAllowed('US', { countries: ['TR', 'US'] })).toBe(true);
  });
});
