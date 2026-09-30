/**
 * PayTR iFrame billing helpers (server-side).
 * One-shot plan upgrade scaffolding — no fake live secrets.
 *
 * TODO (kritik #4 — ONLY after PayTR Abonelik + Non3D yetkisi confirmed):
 * - Recurring charge helpers (utoken/ctoken, recurring_payment=1, non_3d=1)
 * - Do NOT implement half-broken recurring here until yetki + PREP-CRIT-4 checklist
 * - See /workspace/gallopx/PREP-CRIT-4-RECURRING.md and PAYTR.md
 *
 * Recurring (Abonelik) requires separate PayTR yetkisi; current product = one-shot only.
 */
import crypto from 'crypto';
import type { SubscriptionPlan } from '../types.js';
import type { PaidPlan } from './stripe-billing.js';
import { isPaidPlan } from './stripe-billing.js';

const PLAN_CODES: Record<PaidPlan, string> = {
  standard: 'STD',
  standard_annual: 'STDA',
  premium: 'PRM',
  premium_annual: 'PRMA',
  lifetime: 'LIFE',
};

const CODE_TO_PLAN: Record<string, PaidPlan> = {
  STD: 'standard',
  STDA: 'standard_annual',
  PRM: 'premium',
  PRMA: 'premium_annual',
  LIFE: 'lifetime',
};

/** Default plan amounts in kuruş (1 TL = 100 kuruş). Overridable via env. */
const DEFAULT_AMOUNTS: Record<PaidPlan, number> = {
  standard: 29900,
  standard_annual: 299000,
  premium: 59900,
  premium_annual: 599000,
  lifetime: 1499000,
};

export function paytrConfigured(): boolean {
  return Boolean(
    process.env.PAYTR_MERCHANT_ID?.trim() &&
      process.env.PAYTR_MERCHANT_KEY?.trim() &&
      process.env.PAYTR_MERCHANT_SALT?.trim(),
  );
}

export function paytrTestMode(): '0' | '1' {
  const v = process.env.PAYTR_TEST_MODE?.trim();
  return v === '0' ? '0' : '1';
}

export function amountKurusForPlan(plan: PaidPlan): number {
  const map: Record<PaidPlan, string | undefined> = {
    standard: process.env.PAYTR_AMOUNT_STANDARD,
    standard_annual: process.env.PAYTR_AMOUNT_STANDARD_ANNUAL,
    premium: process.env.PAYTR_AMOUNT_PREMIUM,
    premium_annual: process.env.PAYTR_AMOUNT_PREMIUM_ANNUAL,
    lifetime: process.env.PAYTR_AMOUNT_LIFETIME,
  };
  const raw = map[plan]?.trim();
  if (raw && /^\d+$/.test(raw)) {
    const n = Number(raw);
    if (n > 0) return n;
  }
  return DEFAULT_AMOUNTS[plan];
}

export function getPaytrStatus() {
  return {
    configured: paytrConfigured(),
    testMode: paytrTestMode() === '1',
    amounts: {
      standard: amountKurusForPlan('standard'),
      standard_annual: amountKurusForPlan('standard_annual'),
      premium: amountKurusForPlan('premium'),
      premium_annual: amountKurusForPlan('premium_annual'),
      lifetime: amountKurusForPlan('lifetime'),
    },
  };
}

/**
 * merchant_oid: alphanumeric, unique, encodes uid + plan.
 * Format: {uid}ZZZ{PLANCODE}ZZZ{timestamp} (≤64 chars)
 */
export function encodeMerchantOid(uid: string, plan: PaidPlan): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 28);
  const code = PLAN_CODES[plan];
  const ts = Date.now().toString();
  return `${safeUid}ZZZ${code}ZZZ${ts}`.slice(0, 64);
}

export function decodeMerchantOid(
  oid: string,
): { uid: string; plan: PaidPlan } | null {
  if (!oid || typeof oid !== 'string') return null;
  const parts = oid.split('ZZZ');
  if (parts.length < 2) return null;
  const uid = parts[0];
  const code = parts[1];
  const plan = CODE_TO_PLAN[code];
  if (!uid || !plan) return null;
  return { uid, plan };
}

/** Basket → base64 JSON as required by PayTR. */
export function buildUserBasket(plan: PaidPlan, amountKurus: number): string {
  const label = `GallopX ${plan}`;
  const tl = (amountKurus / 100).toFixed(2);
  const basket = [[label, tl, 1]];
  return Buffer.from(JSON.stringify(basket), 'utf8').toString('base64');
}

/**
 * paytr_token for get-token:
 * HMAC-SHA256(hash_str + merchant_salt, merchant_key) → base64
 * hash_str = merchant_id + user_ip + merchant_oid + email + payment_amount
 *          + user_basket + no_installment + max_installment + currency + test_mode
 */
export function createPaytrTokenHash(params: {
  merchantId: string;
  merchantKey: string;
  merchantSalt: string;
  userIp: string;
  merchantOid: string;
  email: string;
  paymentAmount: string;
  userBasket: string;
  noInstallment: string;
  maxInstallment: string;
  currency: string;
  testMode: string;
}): string {
  const hashStr =
    params.merchantId +
    params.userIp +
    params.merchantOid +
    params.email +
    params.paymentAmount +
    params.userBasket +
    params.noInstallment +
    params.maxInstallment +
    params.currency +
    params.testMode;
  return crypto
    .createHmac('sha256', params.merchantKey)
    .update(hashStr + params.merchantSalt)
    .digest('base64');
}

/**
 * Callback notification hash verify:
 * HMAC-SHA256(merchant_oid + merchant_salt + status + total_amount, merchant_key) → base64
 */
export function verifyPaytrNotifyHash(params: {
  merchantKey: string;
  merchantSalt: string;
  merchantOid: string;
  status: string;
  totalAmount: string;
  hash: string;
}): boolean {
  const paytrToken =
    params.merchantOid + params.merchantSalt + params.status + params.totalAmount;
  const expected = crypto
    .createHmac('sha256', params.merchantKey)
    .update(paytrToken)
    .digest('base64');
  try {
    const a = Buffer.from(expected);
    const b = Buffer.from(String(params.hash || ''));
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function resolveClientIp(req: {
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}): string {
  // Prefer nginx X-Real-IP ($remote_addr, not spoofable); XFF first hop is client-controlled.
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) return realIp.trim();
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  if (Array.isArray(xff) && xff[0]) {
    return String(xff[0]).split(',')[0].trim();
  }
  const ra = req.socket?.remoteAddress || '';
  // Strip IPv6-mapped IPv4
  if (ra.startsWith('::ffff:')) return ra.slice(7);
  return ra || '127.0.0.1';
}

export function planLabelTr(plan: PaidPlan): string {
  const labels: Record<PaidPlan, string> = {
    standard: 'Standart (30 gün)',
    standard_annual: 'Standart Yıllık',
    premium: 'Premium (30 gün)',
    premium_annual: 'Premium Yıllık',
    lifetime: 'Ömür Boyu',
  };
  return labels[plan];
}

export { isPaidPlan };
export type { PaidPlan, SubscriptionPlan };
