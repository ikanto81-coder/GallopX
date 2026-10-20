# GallopX — Billing overview

## Primary order (locked in code)

1. **Polar** — temporary MoR (`POLAR_ACCESS_TOKEN` + product IDs)
2. **iyzico** — permanent TR SaaS subscriptions (`IYZICO_API_KEY` + plan refs)
3. **PayTR** — legacy TR iFrame fallback (kept; not deleted)
4. **Stripe** — unused stub (TR merchants typically cannot open Stripe)

Empty credentials → stub responses; app keeps running. Never invent live keys.

`GET /api/billing/status` returns `primary`, `polarConfigured`, `iyzicoConfigured`, `paytrConfigured`, `stripeConfigured`.

## One-shot access (all providers)

On first successful payment, Firestore write via shared helpers in `stripe-billing.ts`:

- `claimBillingEvent` (idempotent `billing_events/{id}`)
- `updateUserPlanInFirestore` → `subscriptionPlan` + `subscriptionExpiresAt`

Durations (`subscription.ts`): monthly +30d, annual +365d, lifetime never.

iyzico plans may be RECURRING in the merchant panel; **first ship still grants one-shot expiry**. Full renewal handling is TODO (see comments in `iyzico-billing.ts`).

## API

| Route | Role |
| --- | --- |
| `GET /api/billing/status` | Provider flags + primary |
| `POST /api/billing/polar/checkout` | Bearer/admin → Polar checkout URL |
| `POST /api/billing/polar/webhook` | Raw body; verify signature; see Polar event policy below |
| `POST /api/billing/iyzico/checkout` | Initialize subscription checkout form |
| `POST|GET /api/billing/iyzico/callback` | Verify token result; grant plan |
| `POST /api/billing/paytr/token` | Legacy iFrame token |
| `POST /api/billing/paytr/notify` | Legacy notify |
| `POST /api/billing/checkout` | Stripe stub |
| `GET /api/billing/sync-plan` | Expiry sync → free |

## Prep for Ismail

See `/workspace/gallopx/PREP-POLAR-IYZICO.md` (Polar token, products, webhook; iyzico KYC + domain/HTTPS).

Merchant-facing copy: **analysis / simulation** — not betting.

## Polar API version pin
`polar-billing.ts` sends `Polar-Version: 2026-04` (env `POLAR_API_VERSION`). From 2026-10-01, `2026-10` is Current and `2026-04` Deprecated; unpinned clients jump to Current.
Migration plan to `2026-10`: read Polar changelog for checkout create + webhook payloads, set `POLAR_API_VERSION=2026-10` in sandbox, run one checkout + webhook (order/subscription events), verify plan claim, then switch production env. Rollback: set back to `2026-04`.

## Polar event policy (2026-09-30)
Webhook endpoint: `{APP_URL}/api/billing/polar/webhook` — subscribe to `order.paid`, `subscription.active`, `subscription.canceled`, `subscription.revoked`, `subscription.updated`.

| Event | Action |
| --- | --- |
| `order.paid`, `subscription.active` | **Grant** plan. Expiry = Polar `current_period_end` (fallback +30d/+365d). Sets `billingProvider=polar`, `polarSubscriptionId`. |
| `subscription.canceled` | Keep access; `subscriptionExpiresAt` = `ends_at` / `current_period_end`; `polarCancelAtPeriodEnd=true`. `sync-plan` downgrades after expiry. |
| `subscription.revoked` | Remove access now (`subscriptionPlan=free`). |
| `subscription.updated` | Sync expiry / cancel flag only — never grants. |
| `subscription.created` and others | Ignored (no access before payment). |

Cancel/revoke/update only touch users whose plan is Polar-managed (`billingProvider=polar` and matching `polarSubscriptionId`), so PayTR/admin grants are never wiped. Idempotency key = `webhook-id` header (`billing_events/polar_<webhook-id>`).

Checkout create sends `currency` (`POLAR_CURRENCY`, default `try`; set empty to rely on org default), `customer_ip_address` (public client IP from X-Forwarded-For when available), `allow_discount_codes=true`, `external_customer_id=<firebase uid>` and `metadata.plan`.

`POLAR_SERVER=sandbox` → `https://sandbox-api.polar.sh`; otherwise `https://api.polar.sh`. Only Standard (monthly/annual) Polar products are set; empty premium/lifetime product IDs → Polar returns stub and the panel falls back to PayTR.

## Billing base URL
`BILLING_BASE_URL` (production: `https://gallopxapp.com`; staging: `https://staging.gallopxapp.com`) is used for all payment return/callback/notify URLs (Polar success/return, iyzico callback, PayTR ok/fail/notify, Stripe success/cancel). Fallback: request `Origin` → `APP_URL`. `APP_URL` stays the public site origin for SEO (canonical/sitemap/og). Polar webhook URL is set in the Polar dashboard: `{BILLING_BASE_URL}/api/billing/polar/webhook`.
