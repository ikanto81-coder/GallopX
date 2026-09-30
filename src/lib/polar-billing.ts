/**
 * Polar.sh billing helpers (server-side) — fast temporary MoR.
 * Leave POLAR_ACCESS_TOKEN empty → stub mode (never invent live keys).
 *
 * Products: map plan → POLAR_PRODUCT_* env IDs (USD or TRY — Polar supports both).
 * Suggested USD approx (ad-hoc; prefer TRY if org default is TRY):
 *   standard ~$9, standard_annual ~$89, premium ~$18, premium_annual ~$179, lifetime ~$449
 * Or create TRY prices matching PayTR defaults (299 / 2990 / 599 / 5990 / 14990 TL).
 *
 * Framing: analysis/simulation SaaS — not betting. Keep merchant product names clean.
 *
 * Access policy (see classifyPolarEvent): grant only on order.paid / subscription.active;
 * subscription.canceled keeps access until period end; subscription.revoked removes it.
 */
import crypto from 'crypto';
import net from 'net';
import type { PaidPlan } from './stripe-billing.js';
import { isPaidPlan } from './stripe-billing.js';
import { DEFAULT_TRY_AMOUNTS } from './subscription.js';

/** Suggested USD cents for Polar products when pricing in USD (approx). */
export const SUGGESTED_USD_CENTS: Record<PaidPlan, number> = {
  standard: 900,
  standard_annual: 8900,
  premium: 1800,
  premium_annual: 17900,
  lifetime: 44900,
};

export function polarConfigured(): boolean {
  return Boolean(process.env.POLAR_ACCESS_TOKEN?.trim());
}

export function polarWebhookConfigured(): boolean {
  return Boolean(process.env.POLAR_WEBHOOK_SECRET?.trim());
}

/** sandbox | production (default production when token set). */
export function polarServer(): 'sandbox' | 'production' {
  const v = (process.env.POLAR_SERVER || process.env.POLAR_ENVIRONMENT || '')
    .trim()
    .toLowerCase();
  if (v === 'sandbox' || v === 'test' || v === 'sandbox-api') return 'sandbox';
  return 'production';
}

export function polarApiBase(): string {
  return polarServer() === 'sandbox'
    ? 'https://sandbox-api.polar.sh'
    : 'https://api.polar.sh';
}

/**
 * Polar API version pin. Unpinned clients auto-move to Current (`2026-10` from 2026-10-01).
 * Pinned to `2026-04` until a tested migration; override with POLAR_API_VERSION.
 */
export const POLAR_API_VERSION_DEFAULT = '2026-04';
export function polarApiVersion(): string {
  return process.env.POLAR_API_VERSION?.trim() || POLAR_API_VERSION_DEFAULT;
}

/**
 * Presentment currency sent on checkout create (`currency`). Default `try` — products are
 * priced in TL. Set POLAR_CURRENCY="" (or "none") to omit and rely on org default / IP.
 */
export function polarCurrency(): string | null {
  const raw = process.env.POLAR_CURRENCY;
  if (raw === undefined) return 'try';
  const v = raw.trim().toLowerCase();
  if (!v || v === 'none' || v === 'auto') return null;
  return /^[a-z]{3}$/.test(v) ? v : 'try';
}

/** Public client IP (first X-Forwarded-For hop) for Polar `customer_ip_address`; null if private/invalid. */
export function publicClientIp(
  xff: string | string[] | undefined,
  remote?: string | null,
): string | null {
  const first = (Array.isArray(xff) ? xff[0] : xff || '').split(',')[0]?.trim();
  const candidates = [first, remote || ''].map((ip) => ip.replace(/^::ffff:/, '').trim());
  for (const ip of candidates) {
    if (!ip || !net.isIP(ip)) continue;
    if (
      /^(10\.|127\.|192\.168\.|169\.254\.|0\.)/.test(ip) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
      ip === '::1' ||
      /^f[cd]/i.test(ip) ||
      /^fe80/i.test(ip)
    ) {
      continue;
    }
    return ip;
  }
  return null;
}

/** Map plan id → Polar Product ID from env (empty if unset). */
export function productIdForPlan(plan: PaidPlan): string | null {
  const map: Record<PaidPlan, string | undefined> = {
    standard: process.env.POLAR_PRODUCT_STANDARD,
    standard_annual: process.env.POLAR_PRODUCT_STANDARD_ANNUAL,
    premium: process.env.POLAR_PRODUCT_PREMIUM,
    premium_annual: process.env.POLAR_PRODUCT_PREMIUM_ANNUAL,
    lifetime: process.env.POLAR_PRODUCT_LIFETIME,
  };
  const id = map[plan]?.trim();
  return id || null;
}

export function getPolarStatus() {
  return {
    configured: polarConfigured(),
    webhookConfigured: polarWebhookConfigured(),
    server: polarServer(),
    apiBase: polarApiBase(),
    apiVersion: polarApiVersion(),
    currency: polarCurrency(),
    products: {
      standard: Boolean(process.env.POLAR_PRODUCT_STANDARD?.trim()),
      standard_annual: Boolean(process.env.POLAR_PRODUCT_STANDARD_ANNUAL?.trim()),
      premium: Boolean(process.env.POLAR_PRODUCT_PREMIUM?.trim()),
      premium_annual: Boolean(process.env.POLAR_PRODUCT_PREMIUM_ANNUAL?.trim()),
      lifetime: Boolean(process.env.POLAR_PRODUCT_LIFETIME?.trim()),
    },
    suggestedUsdCents: SUGGESTED_USD_CENTS,
    tryDefaults: DEFAULT_TRY_AMOUNTS,
  };
}

export type PolarCheckoutResult =
  | { ok: true; url: string; checkoutId: string }
  | { ok: false; error: string; message: string; status?: number; body?: unknown };

/**
 * Create a Polar Checkout Session (raw fetch — no SDK required).
 * https://polar.sh/docs/features/checkout/session
 */
export async function createPolarCheckout(params: {
  plan: PaidPlan;
  uid: string;
  email?: string | null;
  successUrl: string;
  returnUrl?: string;
  customerIp?: string | null;
}): Promise<PolarCheckoutResult> {
  const token = process.env.POLAR_ACCESS_TOKEN?.trim();
  if (!token) {
    return {
      ok: false,
      error: 'not_configured',
      message: 'Polar access token tanımlı değil (POLAR_ACCESS_TOKEN).',
    };
  }
  const productId = productIdForPlan(params.plan);
  if (!productId) {
    return {
      ok: false,
      error: 'missing_product',
      message: `Polar Product ID eksik (plan: ${params.plan}). POLAR_PRODUCT_* env ayarlayın.`,
    };
  }

  const body: Record<string, unknown> = {
    products: [productId],
    success_url: params.successUrl,
    external_customer_id: params.uid,
    metadata: {
      plan: params.plan,
      subscriptionPlan: params.plan,
      firebaseUid: params.uid,
      provider: 'polar',
    },
  };
  body.allow_discount_codes = true;
  const currency = polarCurrency();
  if (currency) body.currency = currency;
  if (params.customerIp) body.customer_ip_address = params.customerIp;
  if (params.email) body.customer_email = params.email;
  if (params.returnUrl) body.return_url = params.returnUrl;

  const res = await fetch(`${polarApiBase()}/v1/checkouts/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Polar-Version': polarApiVersion(),
    },
    body: JSON.stringify(body),
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    return {
      ok: false,
      error: 'polar_checkout_failed',
      message:
        (typeof data?.detail === 'string' && data.detail) ||
        (Array.isArray(data?.detail) && data.detail[0]?.msg) ||
        (typeof data?.error === 'string' && data.error) ||
        `Polar checkout oluşturulamadı (HTTP ${res.status}).`,
      status: res.status,
      body: data,
    };
  }

  const url = data?.url as string | undefined;
  const checkoutId = (data?.id as string | undefined) || '';
  if (!url) {
    return {
      ok: false,
      error: 'polar_no_url',
      message: 'Polar yanıtında checkout URL yok.',
      body: data,
    };
  }
  return { ok: true, url, checkoutId };
}

/**
 * Extract GallopX plan + uid from a Polar webhook payload (order / subscription).
 * Prefers metadata we set at checkout; falls back to product id → env map.
 */
export function extractPolarGrant(payload: any): {
  uid: string | null;
  plan: PaidPlan | null;
  eventId: string | null;
} {
  const data = payload?.data ?? payload;
  const meta =
    data?.metadata ||
    data?.checkout?.metadata ||
    data?.order?.metadata ||
    data?.subscription?.metadata ||
    {};
  const planRaw = String(
    meta.plan || meta.subscriptionPlan || data?.metadata?.plan || '',
  ).trim();
  const plan = isPaidPlan(planRaw) ? planRaw : null;

  const uid = String(
    meta.firebaseUid ||
      data?.customer?.external_id ||
      data?.external_customer_id ||
      '',
  ).trim() || null;

  const eventId =
    (typeof data?.id === 'string' && data.id) ||
    (typeof payload?.id === 'string' && payload.id) ||
    null;

  // Fallback: map product id → plan when metadata missing
  let resolvedPlan = plan;
  if (!resolvedPlan) {
    const productId =
      data?.product_id ||
      data?.product?.id ||
      data?.items?.[0]?.product_id ||
      data?.items?.[0]?.product?.id ||
      null;
    if (productId) {
      for (const p of [
        'standard',
        'standard_annual',
        'premium',
        'premium_annual',
        'lifetime',
      ] as PaidPlan[]) {
        if (productIdForPlan(p) === productId) {
          resolvedPlan = p;
          break;
        }
      }
    }
  }

  return { uid, plan: resolvedPlan, eventId };
}

export type PolarEventAction =
  | 'grant'
  | 'cancel_at_period_end'
  | 'revoke'
  | 'sync'
  | 'ignore';

/**
 * Access policy:
 *  - order.paid, subscription.active  → grant (only these two grant access)
 *  - subscription.canceled            → keep access until current_period_end / ends_at
 *  - subscription.revoked             → remove access now
 *  - subscription.updated             → sync expiry / cancel flag for Polar-managed users (never grants)
 *  - everything else (incl. subscription.created) → ignore
 */
export function classifyPolarEvent(type: string): PolarEventAction {
  switch (type) {
    case 'order.paid':
    case 'subscription.active':
      return 'grant';
    case 'subscription.canceled':
      return 'cancel_at_period_end';
    case 'subscription.revoked':
      return 'revoke';
    case 'subscription.updated':
      return 'sync';
    default:
      return 'ignore';
  }
}

function isoOrNull(v: unknown): string | null {
  if (typeof v !== 'string' || !v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Subscription details from a subscription.* payload or an order.paid payload (data.subscription). */
export function extractPolarSubscription(payload: any, type: string): {
  subscriptionId: string | null;
  status: string | null;
  currentPeriodEnd: string | null;
  endsAt: string | null;
  cancelAtPeriodEnd: boolean;
} {
  const data = payload?.data ?? payload;
  const isSub = type.startsWith('subscription.');
  const sub = isSub ? data : data?.subscription || null;
  const subscriptionId =
    (isSub ? data?.id : data?.subscription_id || sub?.id) || null;
  return {
    subscriptionId: subscriptionId ? String(subscriptionId) : null,
    status: sub?.status ? String(sub.status) : null,
    currentPeriodEnd: isoOrNull(sub?.current_period_end),
    endsAt: isoOrNull(sub?.ends_at),
    cancelAtPeriodEnd: Boolean(sub?.cancel_at_period_end),
  };
}

/** Future ISO date or null. */
export function futureIsoOrNull(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).getTime() > Date.now() ? iso : null;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

/**
 * Verify Polar webhook signature (Standard Webhooks + legacy Polar HMAC).
 * Headers: webhook-id, webhook-timestamp, webhook-signature
 * @see https://polar.sh/docs/integrate/webhooks/delivery
 */
export function verifyPolarWebhookSignature(params: {
  rawBody: Buffer | string;
  headers: Record<string, string | string[] | undefined>;
  secret: string;
}): boolean {
  const secret = params.secret.trim();
  if (!secret) return false;

  const get = (name: string): string => {
    const v = params.headers[name] ?? params.headers[name.toLowerCase()];
    if (Array.isArray(v)) return String(v[0] || '');
    return typeof v === 'string' ? v : '';
  };

  const msgId = get('webhook-id');
  const msgTs = get('webhook-timestamp');
  const msgSig = get('webhook-signature');
  if (!msgId || !msgTs || !msgSig) return false;

  const body =
    typeof params.rawBody === 'string'
      ? params.rawBody
      : params.rawBody.toString('utf8');
  const signedContent = `${msgId}.${msgTs}.${body}`;

  // Collect v1 signatures from header (space-separated "v1,<b64>")
  const candidates = msgSig
    .split(' ')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (p.startsWith('v1,') ? p.slice(3) : p));

  const keys: Buffer[] = [];
  // Standard Webhooks: base64 decode after whsec_ prefix
  if (secret.startsWith('whsec_')) {
    try {
      keys.push(Buffer.from(secret.slice('whsec_'.length), 'base64'));
    } catch {
      /* ignore */
    }
    // Legacy Polar HMAC: UTF-8 bytes of full whsec_… string
    keys.push(Buffer.from(secret, 'utf8'));
    // Older Polar note: base64-encode the entire whsec_ string as key material
    keys.push(Buffer.from(secret, 'base64'));
  } else {
    keys.push(Buffer.from(secret, 'utf8'));
    try {
      keys.push(Buffer.from(secret, 'base64'));
    } catch {
      /* ignore */
    }
  }

  for (const key of keys) {
    if (!key.length) continue;
    const expected = crypto
      .createHmac('sha256', key)
      .update(signedContent)
      .digest('base64');
    for (const cand of candidates) {
      if (timingSafeEqualStr(expected, cand)) return true;
    }
  }
  return false;
}

export { isPaidPlan };
export type { PaidPlan };
