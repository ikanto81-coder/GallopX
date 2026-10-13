/**
 * Server-side premium gate. Admin session (cookie or X-GallopX-Admin) → allowed.
 * Firebase ID token (Bearer) → users/{uid}.subscriptionPlan via Admin SDK, expiry-aware.
 * Premium + Lifetime are premium tiers; standard/free are not.
 */
import type { Request } from 'express';
import { readAdminSession } from './adminAuth.js';
import { verifyFirebaseIdToken, getFirebaseAdmin, loadFirebaseAdmin, resolveFirestore } from './stripe-billing.js';
import { resolveEffectivePlan } from './subscription.js';

export type PremiumAccess = { allowed: boolean; reason: 'admin' | 'premium' | 'login_required' | 'not_premium'; plan?: string };

export async function checkPremiumAccess(req: Request): Promise<PremiumAccess> {
  if (readAdminSession(req)?.email) return { allowed: true, reason: 'admin', plan: 'premium' };
  const h = String(req.headers.authorization || '');
  const idToken = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!idToken) return { allowed: false, reason: 'login_required' };
  const id = await verifyFirebaseIdToken(idToken);
  if (!id?.uid) return { allowed: false, reason: 'login_required' };
  try {
    const app = await getFirebaseAdmin();
    if (!app) return { allowed: false, reason: 'not_premium', plan: 'free' };
    const admin = await loadFirebaseAdmin();
    const snap = await resolveFirestore(admin, app).collection('users').doc(id.uid).get();
    const d = snap.exists ? snap.data() || {} : {};
    const plan = resolveEffectivePlan(d.subscriptionPlan, d.subscriptionExpiresAt);
    if (plan === 'premium' || plan === 'premium_annual' || plan === 'lifetime') return { allowed: true, reason: 'premium', plan };
    return { allowed: false, reason: 'not_premium', plan };
  } catch {
    return { allowed: false, reason: 'not_premium', plan: 'free' };
  }
}
