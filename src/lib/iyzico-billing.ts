/**
 * iyzico Subscription checkout-form helpers (server-side) — permanent TR SaaS path.
 * Leave IYZICO_API_KEY / IYZICO_SECRET_KEY empty → stub mode (never invent live keys).
 *
 * First ship: initialize checkout form + callback that grants one-shot expiry
 * (same as PayTR notify: monthly +30d, annual +365d, lifetime never) via
 * updateUserPlanInFirestore — even if the iyzico pricing plan is RECURRING.
 *
 * TODO (full recurring renewals):
 * - Listen to iyzico subscription order / renewal webhooks
 * - On successful renewal, extend subscriptionExpiresAt (+30d / +365d)
 * - On cancel/fail, leave expiry as-is until sync-plan downgrades
 * - Do NOT half-implement renewals until merchant KYC + domain/HTTPS approved
 *
 * Framing: analysis/simulation SaaS — not betting.
 */
import crypto from 'crypto';
import type { PaidPlan } from './stripe-billing.js';
import { isPaidPlan } from './stripe-billing.js';
import { DEFAULT_TRY_AMOUNTS } from './subscription.js';

const INIT_PATH = '/v2/subscription/checkoutform/initialize';
const RESULT_PATH_PREFIX = '/v2/subscription/checkoutform/';

export function iyzicoConfigured(): boolean {
  return Boolean(
    process.env.IYZICO_API_KEY?.trim() && process.env.IYZICO_SECRET_KEY?.trim(),
  );
}

export function iyzicoBaseUrl(): string {
  const raw =
    process.env.IYZICO_BASE_URL?.trim() ||
    process.env.IYZIPAY_URI?.trim() ||
    '';
  if (raw) return raw.replace(/\/$/, '');
  // Default sandbox until live keys + domain KYC ready
  const mode = (process.env.IYZICO_MODE || '').trim().toLowerCase();
  if (mode === 'live' || mode === 'production') {
    return 'https://api.iyzipay.com';
  }
  return 'https://sandbox-api.iyzipay.com';
}

/** Pricing plan reference codes from iyzico merchant panel / Subscription API. */
export function pricingPlanRefForPlan(plan: PaidPlan): string | null {
  const map: Record<PaidPlan, string | undefined> = {
    standard: process.env.IYZICO_PLAN_STANDARD,
    standard_annual: process.env.IYZICO_PLAN_STANDARD_ANNUAL,
    premium: process.env.IYZICO_PLAN_PREMIUM,
    premium_annual: process.env.IYZICO_PLAN_PREMIUM_ANNUAL,
    lifetime: process.env.IYZICO_PLAN_LIFETIME,
  };
  const id = map[plan]?.trim();
  return id || null;
}

export function amountTryForPlan(plan: PaidPlan): number {
  const map: Record<PaidPlan, string | undefined> = {
    standard: process.env.IYZICO_AMOUNT_STANDARD,
    standard_annual: process.env.IYZICO_AMOUNT_STANDARD_ANNUAL,
    premium: process.env.IYZICO_AMOUNT_PREMIUM,
    premium_annual: process.env.IYZICO_AMOUNT_PREMIUM_ANNUAL,
    lifetime: process.env.IYZICO_AMOUNT_LIFETIME,
  };
  const raw = map[plan]?.trim();
  if (raw && /^\d+(\.\d+)?$/.test(raw)) {
    const n = Number(raw);
    if (n > 0) return n;
  }
  return DEFAULT_TRY_AMOUNTS[plan];
}

export function getIyzicoStatus() {
  return {
    configured: iyzicoConfigured(),
    baseUrl: iyzicoBaseUrl(),
    sandbox: !iyzicoBaseUrl().includes('://api.iyzipay.com'),
    plans: {
      standard: Boolean(process.env.IYZICO_PLAN_STANDARD?.trim()),
      standard_annual: Boolean(process.env.IYZICO_PLAN_STANDARD_ANNUAL?.trim()),
      premium: Boolean(process.env.IYZICO_PLAN_PREMIUM?.trim()),
      premium_annual: Boolean(process.env.IYZICO_PLAN_PREMIUM_ANNUAL?.trim()),
      lifetime: Boolean(process.env.IYZICO_PLAN_LIFETIME?.trim()),
    },
    amountsTry: {
      standard: amountTryForPlan('standard'),
      standard_annual: amountTryForPlan('standard_annual'),
      premium: amountTryForPlan('premium'),
      premium_annual: amountTryForPlan('premium_annual'),
      lifetime: amountTryForPlan('lifetime'),
    },
  };
}

/**
 * conversationId: encodes uid + plan for callback reconciliation.
 * Format: gx_{safeUid}_{PLANCODE}_{ts} (alphanumeric + underscore)
 */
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

export function encodeConversationId(uid: string, plan: PaidPlan): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 28);
  const code = PLAN_CODES[plan];
  const ts = Date.now().toString(36);
  return `gx_${safeUid}_${code}_${ts}`.slice(0, 64);
}

export function decodeConversationId(
  cid: string,
): { uid: string; plan: PaidPlan } | null {
  if (!cid || typeof cid !== 'string') return null;
  const parts = cid.split('_');
  // gx_{uid}_{CODE}_{ts} — uid may contain no underscores after sanitize
  if (parts.length < 4 || parts[0] !== 'gx') return null;
  const code = parts[parts.length - 2];
  const plan = CODE_TO_PLAN[code];
  const uid = parts.slice(1, -2).join('');
  if (!uid || !plan) return null;
  return { uid, plan };
}

/**
 * IYZWSv2 Authorization header.
 * signature = hex(HMAC-SHA256(secretKey, randomKey + uriPath + requestBody))
 * Authorization: IYZWSv2 base64("apiKey:"+apiKey+"&randomKey:"+randomKey+"&signature:"+sig)
 * @see https://docs.iyzico.com/en/getting-started/preliminaries/authentication/hmacsha256-auth
 */
export function buildIyzicoAuthHeader(params: {
  apiKey: string;
  secretKey: string;
  randomKey: string;
  uriPath: string;
  body: string;
}): string {
  const payload = params.randomKey + params.uriPath + params.body;
  const signature = crypto
    .createHmac('sha256', params.secretKey)
    .update(payload)
    .digest('hex');
  const authParams = `apiKey:${params.apiKey}&randomKey:${params.randomKey}&signature:${signature}`;
  return `IYZWSv2 ${Buffer.from(authParams, 'utf8').toString('base64')}`;
}

export function newIyzicoRandomKey(): string {
  return crypto.randomBytes(16).toString('hex');
}

export type IyzicoCustomerInput = {
  name?: string;
  surname?: string;
  email: string;
  gsmNumber?: string;
  identityNumber?: string;
  address?: string;
  city?: string;
  country?: string;
  zipCode?: string;
  contactName?: string;
};

/**
 * Build customer object for subscription checkout initialize.
 * Missing KYC fields use safe placeholders for scaffolding — merchant must
 * collect real TCKN / phone before live charges.
 */
export function buildIyzicoCustomer(input: IyzicoCustomerInput) {
  const name = (input.name || input.email.split('@')[0] || 'GallopX').slice(0, 50);
  const surname = (input.surname || 'User').slice(0, 50);
  const contactName = input.contactName || `${name} ${surname}`;
  return {
    name,
    surname,
    email: input.email,
    gsmNumber: input.gsmNumber || '+905000000000',
    identityNumber: input.identityNumber || '11111111111',
    billingAddress: {
      address: input.address || 'Turkiye',
      zipCode: input.zipCode || '34000',
      contactName,
      city: input.city || 'Istanbul',
      country: input.country || 'Turkey',
    },
  };
}

export type IyzicoInitResult =
  | {
      ok: true;
      token: string;
      checkoutFormContent: string;
      tokenExpireTime?: number;
      conversationId: string;
    }
  | { ok: false; error: string; message: string; body?: unknown };

/** POST /v2/subscription/checkoutform/initialize */
export async function initializeSubscriptionCheckout(params: {
  plan: PaidPlan;
  uid: string;
  callbackUrl: string;
  customer: IyzicoCustomerInput;
  locale?: 'tr' | 'en';
}): Promise<IyzicoInitResult> {
  const apiKey = process.env.IYZICO_API_KEY?.trim();
  const secretKey = process.env.IYZICO_SECRET_KEY?.trim();
  if (!apiKey || !secretKey) {
    return {
      ok: false,
      error: 'not_configured',
      message: 'iyzico API anahtarları tanımlı değil (IYZICO_API_KEY / IYZICO_SECRET_KEY).',
    };
  }
  const pricingPlanReferenceCode = pricingPlanRefForPlan(params.plan);
  if (!pricingPlanReferenceCode) {
    return {
      ok: false,
      error: 'missing_plan',
      message: `iyzico pricing plan referans kodu eksik (plan: ${params.plan}). IYZICO_PLAN_* env ayarlayın.`,
    };
  }

  const conversationId = encodeConversationId(params.uid, params.plan);
  const bodyObj = {
    locale: params.locale || 'tr',
    conversationId,
    callbackUrl: params.callbackUrl,
    pricingPlanReferenceCode,
    subscriptionInitialStatus: 'ACTIVE',
    customer: buildIyzicoCustomer(params.customer),
  };
  const body = JSON.stringify(bodyObj);
  const randomKey = newIyzicoRandomKey();
  const authorization = buildIyzicoAuthHeader({
    apiKey,
    secretKey,
    randomKey,
    uriPath: INIT_PATH,
    body,
  });

  const res = await fetch(`${iyzicoBaseUrl()}${INIT_PATH}`, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'x-iyzi-rnd': randomKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body,
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok || data?.status === 'failure') {
    return {
      ok: false,
      error: 'iyzico_init_failed',
      message:
        data?.errorMessage ||
        data?.errorCode ||
        `iyzico checkout başlatılamadı (HTTP ${res.status}).`,
      body: data,
    };
  }

  const token = data?.token as string | undefined;
  const checkoutFormContent = data?.checkoutFormContent as string | undefined;
  if (!token || !checkoutFormContent) {
    return {
      ok: false,
      error: 'iyzico_no_form',
      message: 'iyzico yanıtında token / checkoutFormContent yok.',
      body: data,
    };
  }

  return {
    ok: true,
    token,
    checkoutFormContent,
    tokenExpireTime: data?.tokenExpireTime,
    conversationId,
  };
}

export type IyzicoResultLookup =
  | {
      ok: true;
      paid: boolean;
      conversationId: string | null;
      referenceCode: string | null;
      raw: unknown;
    }
  | { ok: false; error: string; message: string; body?: unknown };

/**
 * GET /v2/subscription/checkoutform/{token}
 * Confirms payment result after callback.
 */
export async function retrieveSubscriptionCheckoutResult(
  token: string,
): Promise<IyzicoResultLookup> {
  const apiKey = process.env.IYZICO_API_KEY?.trim();
  const secretKey = process.env.IYZICO_SECRET_KEY?.trim();
  if (!apiKey || !secretKey) {
    return {
      ok: false,
      error: 'not_configured',
      message: 'iyzico API anahtarları tanımlı değil.',
    };
  }
  const safeToken = encodeURIComponent(String(token || '').trim());
  if (!safeToken) {
    return { ok: false, error: 'missing_token', message: 'token gerekli.' };
  }
  const uriPath = `${RESULT_PATH_PREFIX}${safeToken}`;
  const body = ''; // GET — empty body for signature
  const randomKey = newIyzicoRandomKey();
  const authorization = buildIyzicoAuthHeader({
    apiKey,
    secretKey,
    randomKey,
    uriPath,
    body,
  });

  const res = await fetch(`${iyzicoBaseUrl()}${uriPath}`, {
    method: 'GET',
    headers: {
      Authorization: authorization,
      'x-iyzi-rnd': randomKey,
      Accept: 'application/json',
    },
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok || data?.status === 'failure') {
    return {
      ok: false,
      error: 'iyzico_result_failed',
      message:
        data?.errorMessage ||
        data?.errorCode ||
        `iyzico sonuç alınamadı (HTTP ${res.status}).`,
      body: data,
    };
  }

  // subscriptionStatus / paymentStatus vary by API version — treat ACTIVE / SUCCESS as paid
  const subStatus = String(
    data?.subscriptionStatus || data?.status || '',
  ).toUpperCase();
  const payStatus = String(data?.paymentStatus || '').toUpperCase();
  const paid =
    subStatus === 'ACTIVE' ||
    subStatus === 'SUCCESS' ||
    payStatus === 'SUCCESS' ||
    data?.status === 'success';

  return {
    ok: true,
    paid,
    conversationId: data?.conversationId ? String(data.conversationId) : null,
    referenceCode:
      (data?.referenceCode && String(data.referenceCode)) ||
      (data?.subscriptionReferenceCode && String(data.subscriptionReferenceCode)) ||
      (data?.token && String(data.token)) ||
      null,
    raw: data,
  };
}

export { isPaidPlan };
export type { PaidPlan };
