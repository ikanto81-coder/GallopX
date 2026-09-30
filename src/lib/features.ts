/**
 * GallopX MVP feature flags — change #9: Turkey-only scope.
 * Flip ENABLE_INTERNATIONAL to true later to restore world map / yearly bulletin / TheRacingAPI paths.
 */
import type { SubscriptionPlan } from '../types';

export const ENABLE_INTERNATIONAL = false;

/** MVP is locked to Türkiye TJK program + simulation + virtual coupon */
export const MVP_TURKEY_ONLY = !ENABLE_INTERNATIONAL;

export const DEFAULT_NEWS_COUNTRY = 'tr';
export const DEFAULT_COUNTRY_LABEL = 'Türkiye';

/**
 * Growth mode (round 1): unlock **standard-tier** feature locks for free users only.
 * Premium / Lifetime features stay locked unless the user has that plan.
 * Paid plans stay visible but checkout/PayTR is disabled; ads remain for free.
 * Default is off (PayTR live). Override: VITE_GROWTH_MODE=1|true forces growth on.
 */
function readClientGrowthMode(): boolean {
  try {
    const v = (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ?.VITE_GROWTH_MODE;
    if (v === '0' || v === 'false') return false;
    if (v === '1' || v === 'true') return true;
  } catch {
    /* ignore */
  }
  return false; // default OFF — PayTR live; set VITE_GROWTH_MODE=1 to re-enable growth
}

export const GROWTH_MODE = readClientGrowthMode();

/** Premium-tier UI features (deep model, weather/jockey factors, favor alerts).
 * Growth mode does NOT unlock these for free users — paid premium/lifetime only.
 * Admin handling stays elsewhere (AuthContext / server).
 */
export function canUsePremiumFeatures(plan: SubscriptionPlan): boolean {
  return (
    plan === 'premium' ||
    plan === 'premium_annual' ||
    plan === 'lifetime'
  );
}

/** Standard-tier UI features (fast model, variance factor).
 * Growth mode temporarily unlocks these for all users (free included).
 */
export function canUseStandardFeatures(plan: SubscriptionPlan): boolean {
  if (GROWTH_MODE) return true;
  return (
    plan === 'standard' ||
    plan === 'standard_annual' ||
    plan === 'premium' ||
    plan === 'premium_annual' ||
    plan === 'lifetime'
  );
}

export function isTurkeyCountry(country?: string | null): boolean {
  if (!country) return false;
  const c = country.toLowerCase();
  return (
    c.includes('türkiye') ||
    c.includes('turkiye') ||
    c === 'turkey' ||
    c === 'tr'
  );
}

export function isTurkeyTrackId(id?: string | null): boolean {
  return !!id && (id.startsWith('tr_') || id.startsWith('tjk_'));
}
