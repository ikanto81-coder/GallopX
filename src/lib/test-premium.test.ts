import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isTestPremiumActive, nextTestPremiumState, TestPremiumStore, TEST_PREMIUM_DEFAULT_DAYS } from './test-premium';
import { liftForTestPremium, applyTierLimits, hasPremiumTools, hasFullRaceDetail, isAdFree } from './tier-access';

const NOW = Date.parse('2026-12-03T15:00:00Z');
const DAY = 86400000;

describe('test premium state', () => {
  it('is off by default / when disabled / when expired', () => {
    expect(isTestPremiumActive(null, NOW)).toBe(false);
    expect(isTestPremiumActive({ enabled: false, endsAt: new Date(NOW + DAY).toISOString() }, NOW)).toBe(false);
    expect(isTestPremiumActive({ enabled: true, endsAt: new Date(NOW - 1).toISOString() }, NOW)).toBe(false);
    expect(isTestPremiumActive({ enabled: true, endsAt: null }, NOW)).toBe(false);
    expect(isTestPremiumActive({ enabled: true, endsAt: new Date(NOW + 1).toISOString() }, NOW)).toBe(true);
  });
  it('defaults endsAt to 30 days when switched on', () => {
    const r = nextTestPremiumState({ enabled: false, endsAt: null }, { enabled: true }, NOW);
    expect(r.ok && r.state.endsAt).toBe(new Date(NOW + TEST_PREMIUM_DEFAULT_DAYS * DAY).toISOString());
    expect(r.ok && r.state.enabled).toBe(true);
  });
  it('accepts a custom future end date, rejects past/invalid/too far', () => {
    const f = new Date(NOW + 10 * DAY).toISOString();
    const ok = nextTestPremiumState({ enabled: false, endsAt: null }, { enabled: true, endsAt: f }, NOW);
    expect(ok.ok && ok.state.endsAt).toBe(f);
    expect(nextTestPremiumState({ enabled: false, endsAt: null }, { enabled: true, endsAt: 'x' }, NOW)).toEqual({ ok: false, error: 'bad_endsAt' });
    expect(nextTestPremiumState({ enabled: false, endsAt: null }, { enabled: true, endsAt: new Date(NOW - DAY).toISOString() }, NOW)).toEqual({ ok: false, error: 'endsAt_in_past' });
    expect(nextTestPremiumState({ enabled: false, endsAt: null }, { enabled: true, endsAt: new Date(NOW + 400 * DAY).toISOString() }, NOW)).toEqual({ ok: false, error: 'endsAt_too_far' });
  });
  it('switch off keeps it off', () => {
    const r = nextTestPremiumState({ enabled: true, endsAt: new Date(NOW + DAY).toISOString() }, { enabled: false }, NOW);
    expect(r.ok && isTestPremiumActive(r.state, NOW)).toBe(false);
  });
  it('persists to file and survives a new store instance', () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tp-')), 'sub', 'test-premium.json');
    const a = new TestPremiumStore(f);
    expect(a.get().enabled).toBe(false);
    a.set({ enabled: true, endsAt: new Date(Date.now() + DAY).toISOString() });
    expect(new TestPremiumStore(f).active()).toBe(true);
  });
});

describe('tier lift while test premium is active', () => {
  it('lifts logged-in free/standard users to premium', () => {
    const f = liftForTestPremium({ tier: 'free', plan: 'free', uid: 'u1' }, true);
    expect(f.tier).toBe('premium'); expect(f.testPremium).toBe(true);
    expect(hasPremiumTools(f.tier) && hasFullRaceDetail(f.tier) && isAdFree(f.tier)).toBe(true);
    expect(liftForTestPremium({ tier: 'standard', plan: 'standard', uid: 'u1' }, true).tier).toBe('premium');
  });
  it('never lifts guests, uid-less or when inactive; admin untouched', () => {
    expect(liftForTestPremium({ tier: 'guest', plan: 'free' }, true).tier).toBe('guest');
    expect(liftForTestPremium({ tier: 'free', plan: 'free' }, true).tier).toBe('free');
    expect(liftForTestPremium({ tier: 'free', plan: 'free', uid: 'u1' }, false).tier).toBe('free');
    expect(liftForTestPremium({ tier: 'admin', plan: 'admin', uid: 'u1' }, true).tier).toBe('admin');
  });
  it('free user gets the full race card, guest stays limited', () => {
    const races = ['a', 'b', 'c'].map((id, i) => ({ id, hippodromeId: 'h', datetime: `2026-12-03T1${i}:00:00Z`, name: `${i + 1}. Koşu`, horseIds: [`${id}1`], country: 'TR' }));
    const payload = { data: { races, horses: races.map((r) => ({ id: r.horseIds[0] })), program: [], agf: [], results: [], hippodromes: [] } } as any;
    const env = { ENABLED_COUNTRIES: 'TR' };
    const guest = applyTierLimits(payload, 'guest', env);
    expect(guest.data.races.filter((r: any) => r.locked).length).toBe(2);
    const lifted = applyTierLimits(payload, liftForTestPremium({ tier: 'free', plan: 'free', uid: 'u' }, true).tier, env);
    expect(lifted.data.races.filter((r: any) => r.locked).length).toBe(0);
    expect(lifted.access.premiumTools).toBe(true);
  });
});

describe('expiry at 2027-01-31 23:59 TRT (20:59:00Z)', () => {
  const st = { enabled: true, endsAt: '2027-01-31T20:59:00.000Z' };
  it('active before, off from endsAt on, stays off after', () => {
    expect(isTestPremiumActive(st, Date.parse('2027-01-31T20:58:59.999Z'))).toBe(true);
    expect(isTestPremiumActive(st, Date.parse('2027-01-31T20:59:00.000Z'))).toBe(false);
    expect(isTestPremiumActive(st, Date.parse('2027-02-15T00:00:00Z'))).toBe(false);
  });
  it('file-backed store flips to inactive by itself when time passes', () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tp-')), 't.json');
    const store = new TestPremiumStore(f); store.set(st);
    expect(store.active(Date.parse('2027-01-31T20:00:00Z'))).toBe(true);
    expect(new TestPremiumStore(f).active(Date.parse('2027-02-01T00:00:00Z'))).toBe(false);
  });
});
