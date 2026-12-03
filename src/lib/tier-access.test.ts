import { describe, it, expect } from 'vitest';
import { applyTierLimits, tierCountries, tierForPlan, freeRaceIds, raceLockedForTier, hasPremiumTools, isAdFree, hasFullRaceDetail, isGrowthMode } from './tier-access';
import { resolveEffectivePlan, isPaidPlan, DEFAULT_TRY_AMOUNTS } from './subscription';

const mkRace = (id: string, hip: string, n: number, country = 'TR', horses = [`${id}_h1`, `${id}_h2`]) => ({
  id, hippodromeId: hip, datetime: `2026-10-13T${String(12 + n).padStart(2, '0')}:00:00.000Z`, name: `${n}. Koşu ${12 + n}.00 — X`,
  condition: '', distance: 1400, trackType: 'Kum', prize: 0, horseIds: horses, country,
});
const payload = () => {
  const races = [mkRace('a1', 'tr_ada', 1), mkRace('a2', 'tr_ada', 2), mkRace('k1', 'tr_koc', 1), mkRace('k2', 'tr_koc', 2), mkRace('c1', 'tjk_107', 1, 'CL')];
  const horses = races.flatMap((r) => r.horseIds.map((id) => ({ id, name: id })));
  const progTrack = (name: string, hip: string, country: string, ids: string[]) => ({
    name, hippodromeId: hip, country, races: ids.map((id, i) => ({ raceNumber: i + 1, horses: [{ horseName: `${id}_h1` }, { horseName: `${id}_h2` }] })),
  });
  return {
    success: true, source: 'tjk-html',
    data: {
      program: [progTrack('Adana', 'tr_ada', 'TR', ['a1', 'a2']), progTrack('Kocaeli', 'tr_koc', 'TR', ['k1', 'k2']), progTrack('Santiago Şili', 'tjk_107', 'CL', ['c1'])],
      races, horses, tracks: [],
      agf: [{ track: 'Adana', raceNumber: 1, horseName: 'a1_h1', agf: 20 }, { track: 'Adana', raceNumber: 2, horseName: 'a2_h1', agf: 30 }, { track: 'Santiago Şili', raceNumber: 1, horseName: 'c', agf: 9 }],
      results: [{ track: 'Adana', raceNumber: 1 }], hippodromes: [{ id: 'tr_ada', name: 'Adana' }, { id: 'tjk_107', name: 'Santiago Şili' }],
    },
  };
};
const TR = { ENABLED_COUNTRIES: 'TR' };

describe('plan → tier (Lifetime removed; legacy lifetime docs → premium)', () => {
  it('maps plans', () => {
    expect(tierForPlan('free')).toBe('free');
    expect(tierForPlan('standard')).toBe('standard');
    expect(tierForPlan('standard_annual')).toBe('standard');
    expect(tierForPlan('premium')).toBe('premium');
    expect(tierForPlan('premium_annual')).toBe('premium');
    expect(tierForPlan('bogus')).toBe('free');
  });
  it('lifetime is not purchasable but legacy holders resolve to premium without expiry', () => {
    expect(isPaidPlan('lifetime')).toBe(false);
    expect(Object.keys(DEFAULT_TRY_AMOUNTS)).toEqual(['standard', 'standard_annual', 'premium', 'premium_annual']);
    expect(resolveEffectivePlan('lifetime', null)).toBe('premium');
    expect(resolveEffectivePlan('lifetime', '2000-01-01T00:00:00Z')).toBe('premium');
    expect(tierForPlan(resolveEffectivePlan('lifetime', null))).toBe('premium');
  });
  it('expired paid plan falls back to free', () => {
    expect(resolveEffectivePlan('premium', '2000-01-01T00:00:00Z')).toBe('free');
  });
  it('capability matrix', () => {
    expect([hasFullRaceDetail('guest', {}), hasFullRaceDetail('free', {}), hasFullRaceDetail('standard', {}), hasFullRaceDetail('premium', {}), hasFullRaceDetail('admin', {})]).toEqual([false, false, true, true, true]);
    expect([hasPremiumTools('free'), hasPremiumTools('standard'), hasPremiumTools('premium'), hasPremiumTools('admin')]).toEqual([false, false, true, true]);
    expect([isAdFree('guest'), isAdFree('free'), isAdFree('standard'), isAdFree('premium'), isAdFree('admin')]).toEqual([false, false, true, true, true]);
  });
});

describe('free/guest: 1 full race per hippodrome per day', () => {
  for (const tier of ['guest', 'free'] as const) {
    it(`${tier}: earliest race per track open, others locked summary, no horse/AGF leak`, () => {
      const out = applyTierLimits(payload(), tier, TR);
      const byId = Object.fromEntries(out.data.races.map((r: any) => [r.id, r]));
      expect(Object.keys(byId).sort()).toEqual(['a1', 'a2', 'k1', 'k2']);
      expect(byId.a1.locked).toBeUndefined();
      expect(byId.k1.locked).toBeUndefined();
      expect(byId.a2).toMatchObject({ locked: true, horseIds: [], horseCount: 2, distance: 1400, name: '2. Koşu 14.00 — X' });
      expect(byId.k2.locked).toBe(true);
      expect(out.data.horses.map((h: any) => h.id).sort()).toEqual(['a1_h1', 'a1_h2', 'k1_h1', 'k1_h2']);
      expect(out.data.agf).toEqual([{ track: 'Adana', raceNumber: 1, horseName: 'a1_h1', agf: 20 }]);
      const ada = out.data.program.find((t: any) => t.name === 'Adana');
      expect(ada.races[0].horses.length).toBe(2);
      expect(ada.races[1]).toMatchObject({ locked: true, horses: [], horseCount: 2 });
      expect(out.access).toMatchObject({ tier, fullRaceDetail: false, premiumTools: false, adFree: false, freeRacesPerHippodrome: 1 });
      expect(raceLockedForTier(payload(), 'a2', tier, TR)).toBe(true);
      expect(raceLockedForTier(payload(), 'a1', tier, TR)).toBe(false);
    });
  }
  it('freeRaceIds picks earliest by datetime regardless of order', () => {
    const r = [mkRace('x3', 'h', 3), mkRace('x1', 'h', 1), mkRace('x2', 'h', 2)];
    expect([...freeRaceIds(r)]).toEqual(['x1']);
  });
});

describe('standard / premium / admin', () => {
  for (const tier of ['standard', 'premium', 'admin'] as const) {
    it(`${tier}: all TR races full detail`, () => {
      const out = applyTierLimits(payload(), tier, TR);
      expect(out.data.races.every((r: any) => !r.locked)).toBe(true);
      expect(out.data.races.length).toBe(4);
      expect(out.data.horses.length).toBe(8);
      expect(out.data.agf.length).toBe(2);
      expect(out.access.premiumTools).toBe(tier !== 'standard');
      expect(out.access.adFree).toBe(true);
    });
  }
});

describe('per-tier countries ∩ ENABLED_COUNTRIES (TR,GB,US by default)', () => {
  it('defaults: every tier TR+GB+US, Chile hidden even for admin', () => {
    for (const t of ['guest', 'free', 'standard', 'premium', 'admin'] as const) {
      expect(tierCountries(t, {})).toEqual(new Set(['TR', 'GB', 'US']));
      const out = applyTierLimits(payload(), t, {});
      expect(out.data.races.some((r: any) => r.country === 'CL')).toBe(false);
      expect(out.data.program.map((x: any) => x.name)).toEqual(['Adana', 'Kocaeli']);
      expect(out.data.hippodromes.map((h: any) => h.id)).toEqual(['tr_ada']);
      expect(out.data.agf.some((a: any) => a.track === 'Santiago Şili')).toBe(false);
    }
  });
  it('tier list cannot exceed global ENABLED_COUNTRIES', () => {
    expect(tierCountries('premium', { ENABLED_COUNTRIES: 'TR', TIER_COUNTRIES_PREMIUM: 'ALL' })).toEqual(new Set(['TR']));
    expect(tierCountries('premium', { ENABLED_COUNTRIES: 'TR', TIER_COUNTRIES_PREMIUM: 'TR,CL' })).toEqual(new Set(['TR']));
  });
  it('global ALL + premium TR,CL opens Chile only for premium; free stays TR,GB,US', () => {
    const env = { ENABLED_COUNTRIES: 'ALL', TIER_COUNTRIES_PREMIUM: 'TR,CL' };
    expect(applyTierLimits(payload(), 'premium', env).data.races.some((r: any) => r.id === 'c1')).toBe(true);
    expect(applyTierLimits(payload(), 'free', env).data.races.some((r: any) => r.id === 'c1')).toBe(false);
    expect(applyTierLimits(payload(), 'standard', env).data.races.some((r: any) => r.id === 'c1')).toBe(false);
    expect(raceLockedForTier(payload(), 'c1', 'free', env)).toBe(true);
  });
  it('global ALL + tier ALL → ALL; admin follows global', () => {
    expect(tierCountries('premium', { ENABLED_COUNTRIES: 'ALL', TIER_COUNTRIES_PREMIUM: 'ALL' })).toBe('ALL');
    expect(tierCountries('admin', { ENABLED_COUNTRIES: 'TR,CL' })).toEqual(new Set(['TR', 'CL']));
  });
});

describe('growth mode unlocks full cards for guest/free (standard unlock)', () => {
  it('is off unless GROWTH_MODE is 1/true', () => {
    expect(isGrowthMode({})).toBe(false);
    expect(isGrowthMode({ GROWTH_MODE: '0' })).toBe(false);
    expect(isGrowthMode({ GROWTH_MODE: '1' })).toBe(true);
    expect(isGrowthMode({ GROWTH_MODE: 'true' })).toBe(true);
  });
  it('guest/free keep every race horse list when growth is on; paid/admin always do', () => {
    const env = { ...TR, GROWTH_MODE: '1' };
    for (const tier of ['guest', 'free', 'standard', 'premium', 'admin'] as const) {
      const out = applyTierLimits(payload(), tier, env);
      expect(out.data.races.every((r: any) => !r.locked && r.horseIds.length === 2)).toBe(true);
      expect(out.access.fullRaceDetail).toBe(true);
      expect(out.access.premiumTools).toBe(tier === 'premium' || tier === 'admin');
    }
  });
  it('admin/paid keep all 17-race card horses (not a one-race-day strip)', () => {
    const races = [];
    const horses = [];
    for (const [hip, n, start] of [['tr_izm', 8, 6], ['tr_ant', 9, 11]] as const) {
      for (let i = 1; i <= n; i++) {
        const id = `${hip}_${i}`;
        const ids = Array.from({ length: i === 1 ? start : 8 + (i % 5) }, (_, k) => `${id}_h${k + 1}`);
        races.push(mkRace(id, hip, i, 'TR', ids));
        ids.forEach((hid) => horses.push({ id: hid, name: hid }));
      }
    }
    const raw = { success: true, source: 'tjk-html', data: { program: [], races, horses, tracks: [], agf: [], results: [], hippodromes: [] } };
    const guest = applyTierLimits(raw, 'guest', TR);
    expect(guest.data.races.filter((r: any) => !r.locked).length).toBe(2);
    expect(guest.data.races.filter((r: any) => r.locked).every((r: any) => r.horseCount > 0 && r.horseIds.length === 0)).toBe(true);
    for (const tier of ['standard', 'premium', 'admin'] as const) {
      const out = applyTierLimits(raw, tier, TR);
      expect(out.data.races.length).toBe(17);
      expect(out.data.races.every((r: any) => !r.locked && r.horseIds.length > 0)).toBe(true);
      expect(out.data.horses.length).toBe(horses.length);
    }
  });
});
