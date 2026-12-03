import { describe, it, expect, vi, beforeEach } from 'vitest';

const state = { active: false, plan: 'free' as string };
vi.mock('./test-premium.js', () => ({ testPremium: { active: () => state.active } }));
vi.mock('./adminAuth.js', () => ({ readAdminSession: () => null, isAdminGoogleEmail: () => false }));
vi.mock('./stripe-billing.js', () => ({
  verifyFirebaseIdToken: async (t: string) => (t === 'good' ? { uid: 'u1', email: 'a@b.c', emailVerified: true } : null),
  getFirebaseAdmin: async () => ({}),
  loadFirebaseAdmin: async () => ({}),
  resolveFirestore: () => ({ collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => ({ subscriptionPlan: state.plan }) }) }) }) }),
}));

import { resolveTier } from './tier-access';
const req = (auth?: string) => ({ headers: auth ? { authorization: `Bearer ${auth}` } : {} }) as any;

describe('resolveTier with Test Premium', () => {
  beforeEach(() => { state.active = false; state.plan = 'free'; });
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
});
