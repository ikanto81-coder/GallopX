import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = { active: false, plan: 'free' as string, endsAt: null as string | null };
vi.mock('./test-premium.js', async () => {
  const real = await vi.importActual<typeof import('./test-premium')>('./test-premium.js');
  return { ...real, testPremium: { active: () => (state.endsAt ? real.isTestPremiumActive({ enabled: true, endsAt: state.endsAt }) : state.active) } };
});
vi.mock('./adminAuth.js', () => ({ readAdminSession: () => null, isAdminGoogleEmail: (e?: string) => e === 'owner@example.test' }));
vi.mock('./stripe-billing.js', () => ({
  verifyFirebaseIdToken: async (t: string) => (t === 'good' ? { uid: 'u1', email: 'a@b.c', emailVerified: true } : t === 'owner' ? { uid: 'o1', email: 'owner@example.test', emailVerified: true } : null),
  getFirebaseAdmin: async () => ({}),
  loadFirebaseAdmin: async () => ({}),
  resolveFirestore: () => ({ collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => ({ subscriptionPlan: state.plan }) }) }) }) }),
}));

import { resolveTier } from './tier-access';
const req = (auth?: string) => ({ headers: auth ? { authorization: `Bearer ${auth}` } : {} }) as any;

describe('resolveTier with Test Premium', () => {
  beforeEach(() => { state.active = false; state.plan = 'free'; state.endsAt = null; vi.useRealTimers(); });
  it('free user stays free when switch is off', async () => {
    expect((await resolveTier(req('good'))).tier).toBe('free');
  });
  it('free user becomes premium while on; standard too', async () => {
    state.active = true;
    const a = await resolveTier(req('good'));
    expect(a).toMatchObject({ tier: 'premium', plan: 'premium', uid: 'u1', testPremium: true });
    state.plan = 'standard';
    expect((await resolveTier(req('good'))).tier).toBe('premium');
  });
  it('guest / invalid token stay guest while on', async () => {
    state.active = true;
    expect((await resolveTier(req())).tier).toBe('guest');
    expect((await resolveTier(req('bad'))).tier).toBe('guest');
  });

  const END = '2027-01-31T20:59:00.000Z'; // 2027-01-31 23:59 TRT
  it('expiry: premium for logged-in users just before endsAt, automatically free just after (no manual step)', async () => {
    vi.useFakeTimers();
    state.endsAt = END;
    vi.setSystemTime(new Date('2027-01-31T20:58:59.000Z'));
    expect((await resolveTier(req('good'))).tier).toBe('premium');
    vi.setSystemTime(new Date('2027-01-31T20:59:00.000Z'));
    expect((await resolveTier(req('good'))).tier).toBe('free');
    vi.setSystemTime(new Date('2027-02-01T09:00:00.000Z'));
    const after = await resolveTier(req('good'));
    expect(after.tier).toBe('free'); expect(after.testPremium).toBeUndefined();
    state.plan = 'standard';
    // TUR 6: stored plan is cached 60 s per user; the changed plan is read again after the TTL.
    vi.setSystemTime(new Date('2027-02-01T09:01:01.000Z'));
    expect((await resolveTier(req('good'))).tier).toBe('standard'); // back to the real plan
  });
  it('guests stay guest before and after endsAt', async () => {
    vi.useFakeTimers(); state.endsAt = END;
    vi.setSystemTime(new Date('2027-01-31T12:00:00Z')); expect((await resolveTier(req())).tier).toBe('guest');
    vi.setSystemTime(new Date('2027-02-02T12:00:00Z')); expect((await resolveTier(req())).tier).toBe('guest');
  });
  it('admin (verified owner email) is admin with no dependence on Test Premium, before and after expiry or when off', async () => {
    vi.useFakeTimers(); state.endsAt = END;
    vi.setSystemTime(new Date('2027-01-31T12:00:00Z')); expect((await resolveTier(req('owner'))).tier).toBe('admin');
    vi.setSystemTime(new Date('2027-03-01T12:00:00Z')); expect((await resolveTier(req('owner'))).tier).toBe('admin');
    state.endsAt = null; state.active = false;
    expect((await resolveTier(req('owner'))).tier).toBe('admin');
  });
});
