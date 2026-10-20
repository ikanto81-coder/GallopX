/**
 * Shared subscription expiry helpers (client + server safe).
 * One-shot access: monthly = 30d, annual = 365d.
 * 'lifetime' is a LEGACY stored value only (not sold): existing holders map to
 * premium with no expiry via resolveEffectivePlan.
 */

import type { SubscriptionPlan } from '../types.js';

export type PaidPlan = Exclude<SubscriptionPlan, 'free' | 'lifetime'>;

const PAID: PaidPlan[] = [
  'standard',
  'standard_annual',
  'premium',
  'premium_annual',
];

export function isPaidPlan(plan: string): plan is PaidPlan {
  return (PAID as string[]).includes(plan);
}

/** Days of access for a paid plan; null = never expires (legacy lifetime). */
export function planDurationDays(plan: SubscriptionPlan): number | null {
  switch (plan) {
    case 'standard':
    case 'premium':
      return 30;
    case 'standard_annual':
    case 'premium_annual':
      return 365;
    case 'lifetime':
      return null;
    default:
      return 0;
  }
}

/** Compute subscriptionExpiresAt ISO string from plan + start time. Lifetime → null. */
export function computeExpiresAtIso(
  plan: SubscriptionPlan,
  from: Date = new Date(),
): string | null {
  if (plan === 'free') return null;
  if (plan === 'lifetime') return null;
  const days = planDurationDays(plan);
  if (days == null || days <= 0) return null;
  const d = new Date(from.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

/** Parse Firestore Timestamp-like, Date, or ISO string → Date | null. */
export function parseExpiresAt(raw: unknown): Date | null {
  if (raw == null || raw === '') return null;
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw;
  }
  if (typeof raw === 'string') {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof raw === 'object') {
    const o = raw as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof o.toDate === 'function') {
      try {
        const d = o.toDate();
        return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
      } catch {
        return null;
      }
    }
    const sec = o.seconds ?? o._seconds;
    if (typeof sec === 'number') {
      const d = new Date(sec * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  return null;
}

/**
 * Effective plan for access control.
 * Lifetime never auto-downgrades. Paid plans with past expiresAt → free.
 * Missing expiresAt on a paid (non-lifetime) plan is treated as still active
 * (legacy docs before expiry was written).
 */
export function resolveEffectivePlan(
  plan: SubscriptionPlan | string | undefined | null,
  expiresAtRaw: unknown,
  now: Date = new Date(),
): SubscriptionPlan {
  const p = (plan || 'free') as SubscriptionPlan;
  // Legacy lifetime holders (admin grants) → premium, never expires.
  if (p === 'lifetime') return 'premium';
  if (p === 'free' || !isPaidPlan(p)) return 'free';
  const expires = parseExpiresAt(expiresAtRaw);
  if (!expires) return p; // legacy / no expiry stored yet
  if (expires.getTime() <= now.getTime()) return 'free';
  return p;
}

export function isSubscriptionExpired(
  plan: SubscriptionPlan | string | undefined | null,
  expiresAtRaw: unknown,
  now: Date = new Date(),
): boolean {
  const p = (plan || 'free') as SubscriptionPlan;
  if (p === 'free' || p === 'lifetime' || !isPaidPlan(p)) return false;
  const expires = parseExpiresAt(expiresAtRaw);
  if (!expires) return false;
  return expires.getTime() <= now.getTime();
}

/** Default TRY display amounts (whole TL), matching PayTR DEFAULT_AMOUNTS / 100. */
export const DEFAULT_TRY_AMOUNTS: Record<PaidPlan, number> = {
  standard: 299,
  standard_annual: 2990,
  premium: 599,
  premium_annual: 5990,
};

export function formatTryAmount(tl: number): string {
  const n = Math.round(tl);
  return `${n.toLocaleString('tr-TR')} TL`;
}

export function tryFromKurus(kurus: number | undefined | null, fallbackTl: number): number {
  if (typeof kurus === 'number' && kurus > 0) return Math.round(kurus / 100);
  return fallbackTl;
}
