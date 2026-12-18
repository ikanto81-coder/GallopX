import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const reads = { n: 0 };
const state = { plan: 'premium' as string, expires: null as any, fail: false };
vi.mock('./test-premium.js', async () => {
  const real = await vi.importActual<typeof import('./test-premium')>('./test-premium.js');
  return { ...real, testPremium: { active: () => false } };
});
vi.mock('./adminAuth.js', () => ({ readAdminSession: () => null, isAdminGoogleEmail: () => false }));
vi.mock('./stripe-billing.js', () => ({
  verifyFirebaseIdToken: async (t: string) => (t.startsWith('u') ? { uid: t, email: t + '@b.c', emailVerified: true } : null),
  getFirebaseAdmin: async () => ({}),
  loadFirebaseAdmin: async () => ({}),
  resolveFirestore: () => ({ collection: () => ({ doc: () => ({ get: async () => {
    reads.n++;
    if (state.fail) throw new Error('firestore down');
    return { exists: true, data: () => ({ subscriptionPlan: state.plan, subscriptionExpiresAt: state.expires }) };
  } }) }) }),
}));

import { resolveTier, invalidateTierPlanCache, TIER_PLAN_CACHE_TTL_MS } from './tier-access';
const req = (auth: string) => ({ headers: { authorization: 'Bearer ' + auth } }) as any;

describe('TUR 6: users/{uid} plan cache', () => {
  beforeEach(() => { reads.n = 0; state.plan = 'premium'; state.expires = null; state.fail = false; invalidateTierPlanCache(); vi.useRealTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('second and later requests within 60 s do not read Firestore again', async () => {
    expect((await resolveTier(req('u1'))).tier).toBe('premium');
    expect(reads.n).toBe(1);
    for (let i = 0; i < 5; i++) expect((await resolveTier(req('u1'))).tier).toBe('premium');
    expect(reads.n).toBe(1);
    await resolveTier(req('u2')); // another user: own read
    expect(reads.n).toBe(2);
  });

  it('parallel requests for the same user share one Firestore read', async () => {
    const rs = await Promise.all(Array.from({ length: 8 }, () => resolveTier(req('u3'))));
    expect(rs.every((r) => r.tier === 'premium')).toBe(true);
    expect(reads.n).toBe(1);
  });

  it('after 60 s the plan is read again (plan change visible within TTL)', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
    expect((await resolveTier(req('u1'))).tier).toBe('premium');
    state.plan = 'free';
    vi.setSystemTime(new Date('2026-12-18T10:00:59Z'));
    expect((await resolveTier(req('u1'))).tier).toBe('premium');
    expect(reads.n).toBe(1);
    vi.setSystemTime(new Date(Date.parse('2026-12-18T10:00:00Z') + TIER_PLAN_CACHE_TTL_MS + 1));
    expect((await resolveTier(req('u1'))).tier).toBe('free');
    expect(reads.n).toBe(2);
  });

  it('subscription expiry is recomputed on every request even from cache', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
    state.expires = '2026-12-18T10:00:30.000Z';
    expect((await resolveTier(req('u1'))).tier).toBe('premium');
    vi.setSystemTime(new Date('2026-12-18T10:00:31Z'));
    expect((await resolveTier(req('u1'))).tier).toBe('free');
    expect(reads.n).toBe(1);
  });

  it('Firestore errors are not cached', async () => {
    state.fail = true;
    expect((await resolveTier(req('u1'))).tier).toBe('free');
    state.fail = false;
    expect((await resolveTier(req('u1'))).tier).toBe('premium');
    expect(reads.n).toBe(2);
  });
});
