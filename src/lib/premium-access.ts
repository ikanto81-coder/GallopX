/**
 * Back-compat wrapper: premium tools gate = tier-access (admin or premium/premium_annual;
 * legacy 'lifetime' docs resolve to premium). Standard/free are not premium.
 */
import type { Request } from 'express';
import { resolveTier, hasPremiumTools } from './tier-access.js';

export type PremiumAccess = { allowed: boolean; reason: 'admin' | 'premium' | 'login_required' | 'not_premium'; plan?: string };

export async function checkPremiumAccess(req: Request): Promise<PremiumAccess> {
  const t = await resolveTier(req);
  if (t.tier === 'admin') return { allowed: true, reason: 'admin', plan: 'premium' };
  if (t.tier === 'guest') return { allowed: false, reason: 'login_required' };
  if (hasPremiumTools(t.tier)) return { allowed: true, reason: 'premium', plan: t.plan };
  return { allowed: false, reason: 'not_premium', plan: t.plan };
}
