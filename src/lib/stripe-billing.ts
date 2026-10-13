/**
 * Stripe billing helpers (server-side). Graceful when keys / Admin SDK missing.
 */
import type { SubscriptionPlan } from '../types.js';
import {
  computeExpiresAtIso,
  isPaidPlan as sharedIsPaidPlan,
  resolveEffectivePlan,
  isSubscriptionExpired,
  type PaidPlan,
} from './subscription.js';

export type { PaidPlan };
export { resolveEffectivePlan, isSubscriptionExpired, computeExpiresAtIso };

const PAID_PLANS: PaidPlan[] = [
  'standard',
  'standard_annual',
  'premium',
  'premium_annual',
  'lifetime',
];

export function isPaidPlan(plan: string): plan is PaidPlan {
  return sharedIsPaidPlan(plan) || (PAID_PLANS as string[]).includes(plan);
}

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function webhookSecretConfigured(): boolean {
  return Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
}

/** Map plan id → Stripe Price ID from env (empty if unset). */
export function priceIdForPlan(plan: PaidPlan): string | null {
  const map: Record<PaidPlan, string | undefined> = {
    standard: process.env.STRIPE_PRICE_STANDARD,
    standard_annual: process.env.STRIPE_PRICE_STANDARD_ANNUAL,
    premium: process.env.STRIPE_PRICE_PREMIUM,
    premium_annual: process.env.STRIPE_PRICE_PREMIUM_ANNUAL,
    lifetime: process.env.STRIPE_PRICE_LIFETIME,
  };
  const id = map[plan]?.trim();
  return id || null;
}

export function getStripeStatus() {
  return {
    configured: stripeConfigured(),
    webhookConfigured: webhookSecretConfigured(),
    prices: {
      standard: Boolean(process.env.STRIPE_PRICE_STANDARD?.trim()),
      standard_annual: Boolean(process.env.STRIPE_PRICE_STANDARD_ANNUAL?.trim()),
      premium: Boolean(process.env.STRIPE_PRICE_PREMIUM?.trim()),
      premium_annual: Boolean(process.env.STRIPE_PRICE_PREMIUM_ANNUAL?.trim()),
      lifetime: Boolean(process.env.STRIPE_PRICE_LIFETIME?.trim()),
    },
  };
}

export function planFromMetadata(raw: string | undefined | null): SubscriptionPlan | null {
  if (!raw) return null;
  if (raw === 'free' || isPaidPlan(raw)) return raw;
  return null;
}

let adminApp: import('firebase-admin').app.App | null | undefined;

/**
 * Load firebase-admin namespace. In the esbuild CJS bundle, `await import('firebase-admin')`
 * yields an interop wrapper whose real API (apps, credential, auth, firestore) lives on `.default`.
 */
export async function loadFirebaseAdmin(): Promise<typeof import('firebase-admin')> {
  const mod: any = await import('firebase-admin');
  return (mod && mod.apps ? mod : mod?.default ?? mod) as typeof import('firebase-admin');
}

/** Lazy Firebase Admin — returns null when credentials unavailable (stub mode). */
export async function getFirebaseAdmin(): Promise<import('firebase-admin').app.App | null> {
  if (adminApp !== undefined) return adminApp;
  try {
    const admin = await loadFirebaseAdmin();
    if (admin.apps.length) {
      adminApp = admin.app();
      return adminApp;
    }
    const saJson = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
    if (saJson) {
      const cred = JSON.parse(saJson);
      adminApp = admin.initializeApp({
        credential: admin.credential.cert(cred),
      });
      return adminApp;
    }
    if (
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      process.env.GCLOUD_PROJECT ||
      process.env.GCP_PROJECT
    ) {
      adminApp = admin.initializeApp({
        credential: admin.credential.applicationDefault(),
      });
      return adminApp;
    }
    adminApp = null;
    return null;
  } catch (e) {
    console.warn('[billing] Firebase Admin unavailable:', (e as Error).message);
    adminApp = null;
    return null;
  }
}

export async function verifyFirebaseIdToken(
  idToken: string,
): Promise<{ uid: string; email?: string } | null> {
  const app = await getFirebaseAdmin();
  if (app) {
    try {
      const admin = await loadFirebaseAdmin();
      const decoded = await admin.auth(app).verifyIdToken(idToken);
      return { uid: decoded.uid, email: decoded.email };
    } catch (e) {
      console.warn('[billing] ID token verify failed:', (e as Error).message);
      return null;
    }
  }
  // Soft-decode JWT payload when Admin SDK is missing (scaffolding only).
  // NEVER in production: an unsigned decode would let anyone impersonate any uid.
  if ((process.env.NODE_ENV || '').trim() === 'production') {
    console.error('[billing] Firebase Admin unavailable in production — rejecting ID token');
    return null;
  }
  try {
    const parts = idToken.split('.');
    if (parts.length < 2) return null;
    const payload = JSON.parse(
      Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'),
    );
    if (payload?.user_id || payload?.sub) {
      return { uid: String(payload.user_id || payload.sub), email: payload.email };
    }
  } catch {
    return null;
  }
  return null;
}

export function resolveFirestore(
  admin: typeof import('firebase-admin'),
  app: import('firebase-admin').app.App,
): FirebaseFirestore.Firestore {
  const dbId = process.env.FIRESTORE_DATABASE_ID?.trim();
  if (dbId) {
    try {
      return (admin as any).firestore(app, dbId);
    } catch {
      /* fall through to default */
    }
  }
  return admin.firestore(app);
}

export type PlanUpdateResult = 'updated' | 'stub';

/**
 * Set users/{uid}.subscriptionPlan + subscriptionExpiresAt.
 * Lifetime → expiresAt null (never auto-downgrade).
 * Monthly → +30d, annual → +365d (ISO string for portability).
 */
export async function updateUserPlanInFirestore(
  uid: string,
  plan: SubscriptionPlan,
  opts?: {
    /** Override computed expiry (e.g. provider current_period_end). */
    expiresAt?: string | null;
    /** Extra fields merged into users/{uid} (e.g. billingProvider, polarSubscriptionId). */
    extra?: Record<string, unknown>;
  },
): Promise<PlanUpdateResult> {
  const expiresAt =
    opts && opts.expiresAt !== undefined ? opts.expiresAt : computeExpiresAtIso(plan);
  const app = await getFirebaseAdmin();
  if (!app) {
    console.log(
      `[billing] stub: would set users/${uid}.subscriptionPlan=${plan} expiresAt=${expiresAt}`,
    );
    return 'stub';
  }
  try {
    const admin = await loadFirebaseAdmin();
    const firestore = resolveFirestore(admin, app);
    const payload: Record<string, unknown> = {
      subscriptionPlan: plan,
      subscriptionExpiresAt: expiresAt,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      stripeUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
      ...(opts?.extra || {}),
    };
    await firestore.collection('users').doc(uid).set(payload, { merge: true });
    return 'updated';
  } catch (e) {
    console.error('[billing] Firestore plan update failed:', e);
    console.log(
      `[billing] stub fallback: users/${uid}.subscriptionPlan=${plan} expiresAt=${expiresAt}`,
    );
    return 'stub';
  }
}

export type PolarPatchResult = 'updated' | 'not_polar_managed' | 'missing' | 'stub';

/**
 * Patch users/{uid} only if the plan is currently managed by this Polar subscription
 * (billingProvider === 'polar' and polarSubscriptionId matches or is unset).
 * Prevents a Polar cancel/revoke from wiping a plan granted via PayTR/iyzico/admin.
 * `patch.subscriptionPlan === 'free'` → revoke (expiry cleared).
 */
export async function patchPolarManagedUser(
  uid: string,
  subscriptionId: string | null,
  patch: Record<string, unknown>,
): Promise<PolarPatchResult> {
  const app = await getFirebaseAdmin();
  if (!app) {
    console.log(`[billing] stub: would patch polar user users/${uid}`, patch);
    return 'stub';
  }
  try {
    const admin = await loadFirebaseAdmin();
    const firestore = resolveFirestore(admin, app);
    const ref = firestore.collection('users').doc(uid);
    return await firestore.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return 'missing' as const;
      const data = snap.data() || {};
      const provider = String(data.billingProvider || '');
      const storedSub = data.polarSubscriptionId ? String(data.polarSubscriptionId) : '';
      if (provider !== 'polar') return 'not_polar_managed' as const;
      if (subscriptionId && storedSub && storedSub !== subscriptionId) {
        return 'not_polar_managed' as const;
      }
      tx.set(
        ref,
        {
          ...patch,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      return 'updated' as const;
    });
  } catch (e) {
    console.error('[billing] patchPolarManagedUser failed:', e);
    return 'stub';
  }
}

export type ClaimResult = 'claimed' | 'duplicate' | 'stub';

/**
 * Idempotency: create billing_events/{eventId}. If already exists → duplicate.
 * eventId e.g. PayTR merchant_oid or `stripe_{sessionId}`.
 */
export async function claimBillingEvent(
  eventId: string,
  meta: {
    uid?: string;
    plan?: string;
    provider: 'paytr' | 'stripe' | 'polar' | 'iyzico';
    amount?: string;
  },
): Promise<ClaimResult> {
  const safeId = String(eventId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  if (!safeId) return 'stub';

  const app = await getFirebaseAdmin();
  if (!app) {
    console.log(`[billing] stub claim billing_events/${safeId}`, meta);
    return 'stub';
  }
  try {
    const admin = await loadFirebaseAdmin();
    const firestore = resolveFirestore(admin, app);
    const ref = firestore.collection('billing_events').doc(safeId);
    const created = await firestore.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists) return false;
      tx.set(ref, {
        ...meta,
        eventId: safeId,
        processedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      return true;
    });
    return created ? 'claimed' : 'duplicate';
  } catch (e) {
    console.error('[billing] claimBillingEvent failed:', e);
    // Fail open to stub so notify can still upgrade once when Admin flaky
    console.log(`[billing] stub claim fallback billing_events/${safeId}`, meta);
    return 'stub';
  }
}

/** Read user plan fields and optionally downgrade expired paid plans to free. */
export async function syncUserPlanExpiry(
  uid: string,
  opts?: { writeBack?: boolean },
): Promise<{
  storedPlan: SubscriptionPlan;
  effectivePlan: SubscriptionPlan;
  expiresAt: string | null;
  expired: boolean;
  wroteBack: boolean;
  mode: 'updated' | 'ok' | 'stub' | 'missing';
}> {
  const writeBack = opts?.writeBack !== false;
  const app = await getFirebaseAdmin();
  if (!app) {
    return {
      storedPlan: 'free',
      effectivePlan: 'free',
      expiresAt: null,
      expired: false,
      wroteBack: false,
      mode: 'stub',
    };
  }
  try {
    const admin = await loadFirebaseAdmin();
    const firestore = resolveFirestore(admin, app);
    const ref = firestore.collection('users').doc(uid);
    const snap = await ref.get();
    if (!snap.exists) {
      return {
        storedPlan: 'free',
        effectivePlan: 'free',
        expiresAt: null,
        expired: false,
        wroteBack: false,
        mode: 'missing',
      };
    }
    const data = snap.data() || {};
    const storedPlan = (data.subscriptionPlan || 'free') as SubscriptionPlan;
    const expiresRaw = data.subscriptionExpiresAt ?? null;
    const expiresDate = expiresRaw
      ? typeof expiresRaw === 'string'
        ? expiresRaw
        : expiresRaw?.toDate?.()?.toISOString?.() ?? null
      : null;
    const effectivePlan = resolveEffectivePlan(storedPlan, expiresRaw);
    const expired = isSubscriptionExpired(storedPlan, expiresRaw);
    let wroteBack = false;
    if (writeBack && expired && storedPlan !== 'free' && storedPlan !== 'lifetime') {
      await ref.set(
        {
          subscriptionPlan: 'free',
          subscriptionExpiresAt: null,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          planExpiredAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      wroteBack = true;
    }
    return {
      storedPlan,
      effectivePlan: wroteBack ? 'free' : effectivePlan,
      expiresAt: expiresDate,
      expired,
      wroteBack,
      mode: wroteBack ? 'updated' : 'ok',
    };
  } catch (e) {
    console.error('[billing] syncUserPlanExpiry failed:', e);
    return {
      storedPlan: 'free',
      effectivePlan: 'free',
      expiresAt: null,
      expired: false,
      wroteBack: false,
      mode: 'stub',
    };
  }
}
