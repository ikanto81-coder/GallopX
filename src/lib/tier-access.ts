/**
 * Server-side tier limits (source of truth; the UI only mirrors this).
 *  guest/free → full detail for 1 race per hippodrome per day (earliest race), others = locked summary
 *  standard   → all race details, no premium tools
 *  premium    → all race details + premium tools (ranking, altılı optimizer, hit stats)
 *  admin      → everything
 * Legacy 'lifetime' docs resolve to premium in resolveEffectivePlan.
 * Country scope per tier: TIER_COUNTRIES_<FREE|STANDARD|PREMIUM> (default TR) ∩ ENABLED_COUNTRIES (default TR).
 */
import type { Request } from 'express';
import { readAdminSession, isAdminGoogleEmail } from './adminAuth.js';
import { verifyFirebaseIdToken, getFirebaseAdmin, loadFirebaseAdmin, resolveFirestore } from './stripe-billing.js';
import { resolveEffectivePlan } from './subscription.js';
import { countryForTrack, DEFAULT_COUNTRIES } from './tjk-scraper.js';
import { testPremium } from './test-premium.js';

export type Tier = 'guest' | 'free' | 'standard' | 'premium' | 'admin';
export type TierEnv = Record<string, string | undefined>;

export function tierForPlan(plan: string | null | undefined): Exclude<Tier, 'guest' | 'admin'> {
  if (plan === 'premium' || plan === 'premium_annual') return 'premium';
  if (plan === 'standard' || plan === 'standard_annual') return 'standard';
  return 'free';
}

/** Server GROWTH_MODE=1/true unlocks standard-tier full race cards for guest/free. Default off unless env says so. */
export function isGrowthMode(env: TierEnv = process.env): boolean {
  const raw = String(env.GROWTH_MODE ?? '').trim().toLowerCase();
  return raw === '1' || raw === 'true';
}
export const hasFullRaceDetail = (t: Tier, env: TierEnv = process.env) =>
  t === 'standard' || t === 'premium' || t === 'admin' || ((t === 'guest' || t === 'free') && isGrowthMode(env));
export const hasPremiumTools = (t: Tier) => t === 'premium' || t === 'admin';
export const isAdFree = (t: Tier) => t === 'standard' || t === 'premium' || t === 'admin';

const parseList = (v: string | undefined, dflt: string) =>
  (v ?? dflt).split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);

/** Allowed countries for a tier, or 'ALL'. Always intersected with ENABLED_COUNTRIES. MIXED only when listed explicitly. */
export function tierCountries(tier: Tier, env: TierEnv = process.env): Set<string> | 'ALL' {
  const global = parseList(env.ENABLED_COUNTRIES, DEFAULT_COUNTRIES);
  const key = tier === 'admin' ? null : tier === 'premium' ? 'TIER_COUNTRIES_PREMIUM' : tier === 'standard' ? 'TIER_COUNTRIES_STANDARD' : 'TIER_COUNTRIES_FREE';
  const own = key ? parseList(env[key], DEFAULT_COUNTRIES) : ['ALL'];
  const gAll = global.includes('ALL'), oAll = own.includes('ALL');
  if (gAll && oAll) return 'ALL';
  if (gAll) return new Set(own);
  if (oAll) return new Set(global);
  return new Set(global.filter((c) => own.includes(c)));
}

export function countryAllowed(country: string | undefined, allowed: Set<string> | 'ALL'): boolean {
  const c = (country || 'XX').toUpperCase();
  if (allowed === 'ALL') return c !== 'MIXED';
  return allowed.has(c);
}

export type TierInfo = { tier: Tier; plan: string; uid?: string; testPremium?: boolean };

/** Test Premium (server switch): a verified logged-in user resolves to premium while it is active. */
export function liftForTestPremium(info: TierInfo, active: boolean = testPremium.active()): TierInfo {
  if (!active || !info.uid || info.tier === 'guest' || info.tier === 'admin' || info.tier === 'premium') return info;
  return { ...info, tier: 'premium', plan: 'premium', testPremium: true };
}

export async function resolveTier(req: Request): Promise<TierInfo> {
  const h = String(req.headers.authorization || '');
  const idToken = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (readAdminSession(req)?.email) {
    // Admin cookie session: keep the Firebase uid when the same browser also sends an ID token, so
    // per-user features (/api/alerts favourites) work for the admin instead of answering 403.
    const aid = idToken ? await verifyFirebaseIdToken(idToken).catch(() => null) : null;
    return aid?.uid ? { tier: 'admin', plan: 'admin', uid: aid.uid } : { tier: 'admin', plan: 'admin' };
  }
  if (!idToken) return { tier: 'guest', plan: 'free' };
  const id = await verifyFirebaseIdToken(idToken).catch(() => null);
  if (!id?.uid) return { tier: 'guest', plan: 'free' };
  // Allowlisted Google admin (verified email): full admin + Premium, keeps uid for per-user features.
  if (isAdminGoogleEmail(id.email, id.emailVerified)) return { tier: 'admin', plan: 'premium', uid: id.uid };
  const stored = await readUserPlanFields(id.uid);
  if (!stored.ok) return liftForTestPremium({ tier: 'free', plan: 'free', uid: id.uid });
  const plan = resolveEffectivePlan(stored.subscriptionPlan, stored.subscriptionExpiresAt);
  return liftForTestPremium({ tier: tierForPlan(plan), plan, uid: id.uid });
}

// ---------- Short-lived cache of users/{uid} plan fields (TUR 6) ----------
// Every authenticated API request resolves the tier, and one app open makes several such requests
// (horses, races, tracks, alerts, ...). Without a cache each of them reads users/{uid} from Firestore.
// Only the stored plan fields are cached (60 s, per uid); the effective plan (expiry) and the
// Test Premium switch are recomputed on every request, so time-based changes are never delayed.
// Payment webhooks write Firestore directly (payment code untouched): a plan change made elsewhere
// becomes visible within at most 60 s. Errors are never cached.
export const TIER_PLAN_CACHE_TTL_MS = 60_000;
const TIER_PLAN_CACHE_MAX = 20_000;
type StoredPlan = { ok: true; subscriptionPlan: any; subscriptionExpiresAt: any } | { ok: false };
const planCache = new Map<string, { at: number; subscriptionPlan: any; subscriptionExpiresAt: any }>();
const planInflight = new Map<string, Promise<StoredPlan>>();

async function readUserPlanFieldsUncached(uid: string): Promise<StoredPlan> {
  try {
    const app = await getFirebaseAdmin();
    if (!app) return { ok: false };
    const admin = await loadFirebaseAdmin();
    const snap = await resolveFirestore(admin, app).collection('users').doc(uid).get();
    const d = snap.exists ? snap.data() || {} : {};
    return { ok: true, subscriptionPlan: d.subscriptionPlan, subscriptionExpiresAt: d.subscriptionExpiresAt };
  } catch {
    return { ok: false };
  }
}

async function readUserPlanFields(uid: string): Promise<StoredPlan> {
  const now = Date.now();
  const hit = planCache.get(uid);
  if (hit && now >= hit.at && now - hit.at < TIER_PLAN_CACHE_TTL_MS) {
    return { ok: true, subscriptionPlan: hit.subscriptionPlan, subscriptionExpiresAt: hit.subscriptionExpiresAt };
  }
  const pending = planInflight.get(uid);
  if (pending) return pending;
  const p = readUserPlanFieldsUncached(uid).then((r) => {
    if (r.ok) {
      planCache.delete(uid);
      planCache.set(uid, { at: Date.now(), subscriptionPlan: r.subscriptionPlan, subscriptionExpiresAt: r.subscriptionExpiresAt });
      while (planCache.size > TIER_PLAN_CACHE_MAX) planCache.delete(planCache.keys().next().value as string);
    }
    return r;
  }).finally(() => { planInflight.delete(uid); });
  planInflight.set(uid, p);
  return p;
}

/** Drop one user's cached plan (or all). */
export function invalidateTierPlanCache(uid?: string): void {
  if (uid) planCache.delete(uid); else planCache.clear();
}

const raceNoOf = (r: any) => {
  const m = /^(\d+)\./.exec(String(r?.name || ''));
  return m ? Number(m[1]) : NaN;
};

/** Race ids with full detail for free/guest: earliest race per hippodrome. */
export function freeRaceIds(races: any[]): Set<string> {
  const best = new Map<string, any>();
  for (const r of races) {
    const cur = best.get(r.hippodromeId);
    if (!cur || String(r.datetime) < String(cur.datetime)) best.set(r.hippodromeId, r);
  }
  return new Set([...best.values()].map((r) => r.id));
}

/** Pure: returns a filtered copy of the daily-program payload for the tier. */
export function applyTierLimits<T extends { data: any }>(payload: T, tier: Tier, env: TierEnv = process.env): T & { access: any } {
  const d = payload.data || {};
  const allowed = tierCountries(tier, env);
  const trackCountry = (t: any) => t?.country || countryForTrack(t?.name || '');
  const program = Array.isArray(d.program) ? d.program.filter((t: any) => countryAllowed(trackCountry(t), allowed)) : d.program;
  const allowedHip = new Set<string>((Array.isArray(program) ? program : []).map((t: any) => t.hippodromeId));
  const raceCountryOk = (r: any) => (r.country ? countryAllowed(r.country, allowed) : allowedHip.has(r.hippodromeId) || !Array.isArray(program));
  let races: any[] = (d.races || []).filter(raceCountryOk);
  const full = hasFullRaceDetail(tier, env);
  const open = full ? new Set(races.map((r) => r.id)) : freeRaceIds(races);
  const hipName = new Map<string, string>((Array.isArray(program) ? program : []).map((t: any) => [t.hippodromeId, t.name]));
  const openKeys = new Set<string>(); // "track|raceNumber"
  const keepHorse = new Set<string>();
  races = races.map((r) => {
    if (open.has(r.id)) {
      (r.horseIds || []).forEach((h: string) => keepHorse.add(h));
      openKeys.add(`${hipName.get(r.hippodromeId)}|${raceNoOf(r)}`);
      return r;
    }
    return { ...r, horseIds: [], locked: true, lockedReason: 'tier', horseCount: (r.horseIds || []).length };
  });
  const programOut = Array.isArray(program)
    ? program.map((t: any) => ({
        ...t,
        races: (t.races || []).map((pr: any) =>
          openKeys.has(`${t.name}|${pr.raceNumber}`) ? pr : { ...pr, horses: [], locked: true, horseCount: (pr.horses || []).length },
        ),
      }))
    : program;
  const agf = Array.isArray(d.agf) ? d.agf.filter((a: any) => openKeys.has(`${a.track}|${a.raceNumber}`)) : full ? d.agf : [];
  const results = Array.isArray(d.results) ? d.results.filter((x: any) => countryAllowed(countryForTrack(x.track || ''), allowed)) : d.results;
  const hippodromes = Array.isArray(d.hippodromes) ? d.hippodromes.filter((h: any) => countryAllowed(h.country || countryForTrack(h.name || ''), allowed)) : d.hippodromes;
  return {
    ...payload,
    data: { ...d, program: programOut, races, horses: (d.horses || []).filter((h: any) => keepHorse.has(h.id)), agf, results, hippodromes },
    access: { tier, fullRaceDetail: full, premiumTools: hasPremiumTools(tier), adFree: isAdFree(tier), countries: allowed === 'ALL' ? ['ALL'] : [...allowed], freeRacesPerHippodrome: full ? null : 1 },
  };
}

/** True if this race id is locked for the tier (used by per-race endpoints). */
export function raceLockedForTier(payload: { data: any }, raceId: string, tier: Tier, env: TierEnv = process.env): boolean {
  const lim = applyTierLimits(payload, tier, env);
  const r = lim.data.races.find((x: any) => x.id === raceId);
  if (!r) return (payload.data.races || []).some((x: any) => x.id === raceId); // exists but out of tier country scope
  return Boolean(r.locked);
}
