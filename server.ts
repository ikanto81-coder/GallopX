import 'dotenv/config';
import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { fetchNews } from './scraper.js';
import { LEGAL_PAGES, getLegalPageByPath } from './src/lib/legal/content.js';
import { securityHeaders, blockServerArtifacts, rateLimit, capMap } from './src/lib/security.js';
import { countryFromHeaders } from './src/lib/affiliate-geo.js';
import { tracksFromProgram } from './src/lib/track-list.js';
import Stripe from 'stripe';
import {
  getStripeStatus,
  stripeConfigured,
  isPaidPlan,
  priceIdForPlan,
  verifyFirebaseIdToken,
  updateUserPlanInFirestore,
  planFromMetadata,
  claimBillingEvent,
  patchPolarManagedUser,
  syncUserPlanExpiry,
} from './src/lib/stripe-billing.js';
import {
  paytrConfigured,
  getPaytrStatus,
  paytrTestMode,
  amountKurusForPlan,
  buildUserBasket,
  createPaytrTokenHash,
  verifyPaytrNotifyHash,
  resolveClientIp,
  planLabelTr,
} from './src/lib/paytr-billing.js';
import {
  PaytrOrderStore,
  paytrOrdersFile,
  generateMerchantOid,
  processPaytrNotification,
} from './src/lib/paytr-orders.js';
import { invalidateTierPlanCache } from './src/lib/tier-access.js';
import {
  polarConfigured,
  getPolarStatus,
  productIdForPlan as polarProductIdForPlan,
  createPolarCheckout,
  extractPolarGrant,
  extractPolarSubscription,
  classifyPolarEvent,
  futureIsoOrNull,
  polarServer,
  publicClientIp,
  verifyPolarWebhookSignature,
} from './src/lib/polar-billing.js';
import {
  iyzicoConfigured,
  getIyzicoStatus,
  initializeSubscriptionCheckout,
  retrieveSubscriptionCheckoutResult,
  decodeConversationId,
  pricingPlanRefForPlan,
} from './src/lib/iyzico-billing.js';
import {
  INTERNATIONAL_HORSES,
  INTERNATIONAL_JOCKEYS,
  HIPPODROMES,
  RACES,
  TURKEY_HIPPODROMES,
  TURKEY_HORSES,
  TURKEY_JOCKEYS,
  TURKEY_RACES,
} from './src/data/internationalData.js';
import { resolveDailyProgram, startDailyProgramPrewarm, MSG_UNAVAILABLE } from './src/lib/daily-program.js';
import { archiveDir, loadArchive, buildArchiveIndex, attachPastRaces, type ArchiveIndex } from './src/lib/results-archive.js';
import { startNightArchiveScheduler, trtDateKey } from './src/lib/results-archive-night.js';
import { resolveTier, applyTierLimits, hasPremiumTools, hasFullRaceDetail, isAdFree, tierCountries, raceLockedForTier } from './src/lib/tier-access.js';
import { raceInsights, optimizeAltili, altiliUnitPrice, harvilleTop3 } from './src/utils/premiumInsights.js';
import premiumBacktestStats from './src/data/premium-backtest-stats.json';
import engineBacktest from './src/data/engine-backtest.json';
import { restLoad, marketProbs, formScore, parseLastSix, features, softmax, FORM_WEIGHTS, ENGINE_LABELS, type EngineId, type HistRun } from './src/lib/engines.js';
import { BET_SPECS, STANDARD_BETS, PREMIUM_ONLY_BETS, PROB_LABEL_TR, simulateCoupon, optimizeForTarget, topVirtualCoupons, SINGLE_RACE_BETS, combinations as couponCombos, couponCost, unitPriceFor, type BetType, type Leg as CouponLeg } from './src/lib/coupon-prob.js';
import { createCouponSimGuard, buildCouponSimKey, legsFingerprint, clampCouponSims, yieldToEventLoop, CouponSimBusyError } from './src/lib/coupon-sim-guard.js';
import { resolveMode, blendProbs, MODES, MOTORS, type MotorId } from './src/lib/analysis-modes.js';
import couponCalibration from './src/data/coupon-calibration.json';
import { BudgetStore, canCall, record as budgetRecord, LLM_MODEL, PRICE_PER_M, MONTHLY_LIMIT_USD, DAILY_CALL_CAP, COMMENTARY_LABEL_TR, COMMENTARY_UNAVAILABLE_TR, sanitizeCommentary, commentaryPrompt } from './src/lib/llm-budget.js';
import { startAgfSnapshotScheduler, listSnapshots, readSnapshot, snapshotDir, istanbulParts } from './src/lib/agf-snapshot.js';
import { evaluateAlerts, addFavorite, mergeAlerts, alertMessageTr, ALERT_MIN_MORNING_AGF, ALERT_MIN_ABS_DROP, ALERT_MIN_REL_DROP, ALERT_DISCLAIMER_TR, MAX_FAVORITES, type AlertDoc } from './src/lib/agf-alerts.js';
import { getFirebaseAdmin as fbAdminApp, loadFirebaseAdmin as fbLoadAdmin, resolveFirestore as fbResolveFirestore } from './src/lib/stripe-billing.js';
import { geminiFallbackAnalysis } from './src/utils/simulationEngine.js';
import {
  MVP_TURKEY_ONLY,
  DEFAULT_NEWS_COUNTRY,
  isTurkeyCountry,
} from './src/lib/features.js';
import {
  createAdminToken,
  clearAdminCookie,
  readAdminSession,
  isAdminGoogleEmail,
  getClientIp,
} from './src/lib/adminAuth.js';
import axios from 'axios';
import { salesEnabled, PreorderStore, preorderFile } from './src/lib/preorder.js';
import { testPremium, isTestPremiumActive, nextTestPremiumState } from './src/lib/test-premium.js';

const STATIC_HIPPODROMES = MVP_TURKEY_ONLY ? TURKEY_HIPPODROMES : HIPPODROMES;
const STATIC_HORSES = MVP_TURKEY_ONLY ? TURKEY_HORSES : INTERNATIONAL_HORSES;
const STATIC_JOCKEYS = MVP_TURKEY_ONLY ? TURKEY_JOCKEYS : INTERNATIONAL_JOCKEYS;
const STATIC_RACES = MVP_TURKEY_ONLY ? TURKEY_RACES : RACES;

const DEFAULT_PUBLIC_APP_URL = "https://gallopxapp.com";

/**
 * Base URL for payment return / callback / notify URLs (Polar, iyzico, PayTR, Stripe).
 * BILLING_BASE_URL (e.g. https://gallopxapp.com) → request Origin → APP_URL → localhost.
 * Kept separate from APP_URL so SEO canonical/sitemap/og stay on the public site domain.
 */
function billingBaseUrl(req: { headers: Record<string, any> }): string {
  const raw =
    process.env.BILLING_BASE_URL?.trim() ||
    (req.headers.origin as string) ||
    process.env.APP_URL?.trim() ||
    `http://localhost:${Number(process.env.PORT) || 3000}`;
  return String(raw).replace(/\/+$/, "");
}

/** Public site origin from APP_URL (no trailing slash). Domain switch = one env change. */
function getPublicAppUrl(): string {
  const raw = (process.env.APP_URL || "").trim() || DEFAULT_PUBLIC_APP_URL;
  return raw.replace(/\/+$/, "");
}

const SPA_ROUTES = new Set<string>(["/analiz", "/agf-analizi", "/sanal-kupon", ...LEGAL_PAGES.map((p) => p.path)]);

const PUBLIC_SITEMAP_PATHS: { path: string; changefreq: string; priority: string }[] = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/analiz", changefreq: "weekly", priority: "0.9" },
  { path: "/agf-analizi", changefreq: "weekly", priority: "0.85" },
  { path: "/sanal-kupon", changefreq: "weekly", priority: "0.85" },
  // Legal pages (TR default; ?lang=en in-page toggle)
  ...LEGAL_PAGES.map((p) => ({ path: p.path, changefreq: "yearly", priority: "0.3" })),
];

/** Path-specific title/description/FAQ for SPA index injection (crawlers + share cards). */
const SEO_ROUTE_META: Record<
  string,
  { title: string; description: string; faqs: { question: string; answer: string }[] }
> = {
  "/analiz": {
    title: "At Yarışı Analiz — Veri, Olasılık ve Simülasyon | GallopX",
    description:
      "At yarışı analiz nedir? TJK programı, form, AGF ve risk verisini nasıl okuyacağınızı öğrenin. GallopX ile eğitim, analiz ve sanal olasılık simülasyonu — gerçek bahis değildir.",
    faqs: [
      {
        question: "At yarışı analiz nedir?",
        answer:
          "At yarışı analiz; form, jokey-antrenör istatistikleri, pist ve hava koşulları, AGF gibi göstergeleri birlikte yorumlayarak yarış alanını anlamaktır. GallopX bunu eğitim ve sanal simülasyon çerçevesinde sunar; gerçek bahis veya kumar değildir.",
      },
      {
        question: "GallopX gerçek bahis sunuyor mu?",
        answer:
          "Hayır. GallopX gerçek bahis/kumar sunmaz; çıktılar eğitim, analiz ve sanal olasılık simülasyonudur. Para yatırılmaz; TJK veya bahis sitelerine kupon iletilmez.",
      },
    ],
  },
  "/agf-analizi": {
    title: "AGF Analizi — AGF Nedir, Tablo Nasıl Okunur? | GallopX",
    description:
      "AGF analizi: AGF nedir, tablo nasıl okunur, TJK AGF ile form ve olasılık nasıl birlikte yorumlanır? GallopX eğitim ve analiz odaklı rehber — gerçek bahis değildir.",
    faqs: [
      {
        question: "AGF nedir?",
        answer:
          "AGF, at yarışında kamuoyu veya piyasa ağırlığını yansıtan bir göstergedir; tek başına kazananı kesinleştirmez. GallopX AGF'yi form, pist ve risk verisiyle birlikte okumayı öğretir.",
      },
      {
        question: "AGF analizi garantili sonuç verir mi?",
        answer:
          "Hayır. Hiçbir AGF veya model garantili sonuç vermez. GallopX garantili/banko dili kullanmaz; çıktılar eğitim, analiz ve sanal olasılık simülasyonudur.",
      },
    ],
  },
  "/sanal-kupon": {
    title: "Sanal Kupon Olasılık — Simülasyon ile Senaryo Kurma | GallopX",
    description:
      "Sanal kupon olasılık nedir? Kupon simülasyonu ile senaryoları eğitim amaçlı nasıl kurarsınız? GallopX sanal olasılık modeli — gerçek bahis veya kumar değildir.",
    faqs: [
      {
        question: "Sanal kupon nedir?",
        answer:
          "Sanal kupon, gerçek para veya gerçek bahis olmadan kurulan bir senaryo / olasılık egzersizidir. GallopX'te amaç eğitim ve simülasyondur; TJK veya bahis sitelerine kupon gönderilmez.",
      },
      {
        question: "Kupon simülasyonu ile gerçek kupon aynı mı?",
        answer:
          "Hayır. Simülasyon sanal bir laboratuvardır. Gerçek bahis/kumar sunulmaz. GallopX çıktıları eğitim, analiz ve sanal olasılık simülasyonudur.",
      },
    ],
  },
};

function applyAppUrlPlaceholders(html: string, base: string): string {
  return html.split("__GALLOPX_APP_URL__").join(base);
}

function buildRobotsTxt(base: string): string {
  return [
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${base}/sitemap.xml`,
    "",
  ].join("\n");
}

function buildSitemapXml(base: string): string {
  const urls = PUBLIC_SITEMAP_PATHS.map((entry) => {
    const loc = entry.path === "/" ? `${base}/` : `${base}${entry.path}`;
    return [
      "  <url>",
      `    <loc>${loc}</loc>`,
      `    <changefreq>${entry.changefreq}</changefreq>`,
      `    <priority>${entry.priority}</priority>`,
      "  </url>",
    ].join("\n");
  }).join("\n");
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    "</urlset>",
    "",
  ].join("\n");
}

function injectRouteSeo(html: string, pathname: string, base: string): string {
  const normalized = (pathname || "/").replace(/\/+$/, "") || "/";
  const legal = getLegalPageByPath(normalized);
  const meta =
    SEO_ROUTE_META[normalized] ||
    (legal
      ? { title: legal.title.tr, description: legal.description.tr, faqs: [] as { question: string; answer: string }[] }
      : undefined);
  if (!meta) return html;
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  let out = html;
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${esc(meta.title)}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
    `<meta name="description" content="${esc(meta.description)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:title" content="${esc(meta.title)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:description" content="${esc(meta.description)}" />`
  );
  out = out.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:url" content="${base}${normalized}" />`
  );
  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
    `<link rel="canonical" href="${base}${normalized}" />`
  );
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: meta.faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };
  const faqScript = `<script type="application/ld+json" id="gallopx-faq-jsonld">${JSON.stringify(faqLd)}</script>`;
  if (meta.faqs.length && !out.includes("gallopx-faq-jsonld")) {
    out = out.replace("</head>", `    ${faqScript}\n  </head>`);
  }
  return out;
}

// TUR 6: index.html was read from disk synchronously on every HTML page view (/, /index.html, SPA routes).
// Keep it in memory for 60 s; a new deploy replaces the container, so the file never changes in place for long.
let indexHtmlCache: { file: string; at: number; raw: string } | null = null;
function readIndexHtmlCached(indexFile: string): string {
  const now = Date.now();
  const c = indexHtmlCache;
  if (c && c.file === indexFile && now >= c.at && now - c.at < 60_000) return c.raw;
  const raw = fs.readFileSync(indexFile, "utf8");
  indexHtmlCache = { file: indexFile, at: now, raw };
  return raw;
}

function sendInjectedIndex(
  res: import("express").Response,
  distPath: string,
  pathname: string = "/"
): void {
  const indexFile = path.join(distPath, "index.html");
  const base = getPublicAppUrl();
  try {
    const raw = readIndexHtmlCached(indexFile);
    let html = applyAppUrlPlaceholders(raw, base);
    html = injectRouteSeo(html, pathname, base);
    res.status(200).type("html").send(html);
  } catch (e) {
    console.error("[seo] failed to read index.html:", e);
    res.status(500).send("Sayfa şu an yüklenemiyor.");
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  app.disable("x-powered-by");
  app.use(securityHeaders());

  // Rate limits (per client IP; see getClientIp / TRUST_PROXY)
  const limitApi = rateLimit({ name: "api", windowMs: 60_000, max: 600 });
  const limitWebhook = rateLimit({ name: "webhook", windowMs: 60_000, max: 120 });
  const limitWebhookPlain = rateLimit({ name: "webhook-plain", windowMs: 60_000, max: 120, plain: true });
  const limitCheckout = rateLimit({ name: "checkout", windowMs: 10 * 60_000, max: 30 });
  const limitAuth = rateLimit({ name: "auth", windowMs: 15 * 60_000, max: 30 });
  const limitAi = rateLimit({ name: "ai", windowMs: 60_000, max: 30 });
  const limitUgc = rateLimit({ name: "ugc", windowMs: 60_000, max: 20 });
  // Firebase Auth helper proxy: only when FIREBASE_AUTH_PROXY_TARGET is set (e.g. https://<project>.firebaseapp.com).
  // Needed when the client is built with VITE_FIREBASE_AUTH_DOMAIN=<this host>. Unset = route not registered (prod unchanged).
  const authProxyTarget = process.env.FIREBASE_AUTH_PROXY_TARGET?.trim().replace(/\/+$/, "");
  if (authProxyTarget) {
    app.get(["/__/auth/*", "/__/firebase/*"], async (req: any, res: any) => {
      try {
        const r = await fetch(authProxyTarget + req.originalUrl, { redirect: "manual" });
        res.status(r.status);
        for (const h of ["content-type", "cache-control", "location"]) { const v = r.headers.get(h); if (v) res.setHeader(h, v); }
        res.send(Buffer.from(await r.arrayBuffer()));
      } catch { res.status(502).send("Giriş servisine şu an ulaşılamıyor."); }
    });
  }
  app.use("/api/billing/webhook", limitWebhook);
  app.use("/api/billing/polar/webhook", limitWebhook);

  // CORS: same-origin SPA on gallopxapp.com (VPS Docker behind nginx); APP_URL / CORS_EXTRA_ORIGIN add more
  const corsAllowlist = new Set(
    [
      "https://gallopxapp.com",
      "https://www.gallopxapp.com",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      process.env.APP_URL?.trim().replace(/\/+$/, "") || "",
      process.env.CORS_EXTRA_ORIGIN?.trim().replace(/\/+$/, "") || "",
    ].filter(Boolean)
  );
  app.use((req, res, next) => {
    const origin = (req.headers.origin || "").trim();
    if (origin && corsAllowlist.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Vary", "Origin");
      res.setHeader(
        "Access-Control-Allow-Headers",
        req.headers["access-control-request-headers"] ||
          "Content-Type, Authorization"
      );
      res.setHeader(
        "Access-Control-Allow-Methods",
        "GET,POST,PUT,PATCH,DELETE,OPTIONS"
      );
    }
    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    return next();
  });

  // Stripe webhook needs raw body — mount BEFORE JSON parser
  app.post("/api/billing/webhook", express.raw({ type: "application/json" }), async (req, res) => {
    try {
      const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
      const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();

      if (!stripeKey) {
        console.log("[billing/webhook] stub: STRIPE_SECRET_KEY missing — event ignored");
        return res.json({ ok: true, mode: "stub", message: "Stripe yapılandırılmadı; webhook stub." });
      }

      const stripe = new Stripe(stripeKey);
      let event: Stripe.Event;

      if (secret) {
        const sig = req.headers["stripe-signature"];
        if (!sig || typeof sig !== "string") {
          return res.status(400).json({ ok: false, error: "Missing stripe-signature header" });
        }
        try {
          event = stripe.webhooks.constructEvent(req.body, sig, secret);
        } catch (err: any) {
          console.error("[billing/webhook] signature verify failed:", err.message);
          return res.status(400).json({ ok: false, error: "Webhook signature verification failed" });
        }
      } else {
        if (process.env.NODE_ENV === "production") {
          console.error("[billing/webhook] STRIPE_WEBHOOK_SECRET missing in production — rejecting");
          return res.status(503).json({ ok: false, error: "webhook_secret_missing" });
        }
        // Dev without webhook secret: parse body as JSON event (not for production)
        console.warn("[billing/webhook] STRIPE_WEBHOOK_SECRET missing — accepting unverified JSON (dev only)");
        const raw = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : String(req.body || "");
        event = JSON.parse(raw) as Stripe.Event;
      }

      if (event.type === "checkout.session.completed") {
        const session = event.data.object as Stripe.Checkout.Session;
        const uid = (session.client_reference_id || session.metadata?.firebaseUid || "").trim();
        const plan = planFromMetadata(session.metadata?.plan || session.metadata?.subscriptionPlan);
        const sessionId = session.id || "";
        if (uid && plan && plan !== "free") {
          const claimId = sessionId ? `stripe_${sessionId}` : `stripe_${uid}_${plan}_${Date.now()}`;
          const claim = await claimBillingEvent(claimId, {
            uid,
            plan,
            provider: "stripe",
          });
          if (claim === "duplicate") {
            console.log(`[billing/webhook] duplicate session=${sessionId} — skip upgrade`);
          } else {
            const result = await updateUserPlanInFirestore(uid, plan);
            console.log(`[billing/webhook] checkout.session.completed uid=${uid} plan=${plan} result=${result} claim=${claim}`);
          }
        } else {
          console.log("[billing/webhook] checkout.session.completed missing uid/plan metadata — stub log only", {
            uid,
            plan,
            sessionId,
          });
        }
      } else {
        console.log(`[billing/webhook] ignored event type=${event.type}`);
      }

      return res.json({ ok: true, received: true });
    } catch (e: any) {
      console.error("[billing/webhook] error:", e);
      return res.status(500).json({ ok: false, error: "Webhook handler error" });
    }
  });

  // JSON Body Parser middleware (after webhook raw route)
  // Polar webhook needs raw body — mount BEFORE JSON parser
  app.post("/api/billing/polar/webhook", express.raw({ type: "application/json" }), async (req, res) => {
    try {
      const secret = process.env.POLAR_WEBHOOK_SECRET?.trim();
      const rawBuf: Buffer = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body || {}), "utf8");
      const rawStr = rawBuf.toString("utf8");

      if (!polarConfigured()) {
        console.log("[billing/polar/webhook] stub: POLAR_ACCESS_TOKEN missing — ack");
        return res.status(202).json({ ok: true, mode: "stub" });
      }

      if (secret) {
        const valid = verifyPolarWebhookSignature({
          rawBody: rawBuf,
          headers: req.headers as Record<string, string | string[] | undefined>,
          secret,
        });
        if (!valid) {
          console.error("[billing/polar/webhook] signature verify failed");
          return res.status(403).json({ ok: false, error: "invalid_signature" });
        }
      } else {
        if (process.env.NODE_ENV === "production") {
          console.error("[billing/polar/webhook] POLAR_WEBHOOK_SECRET missing in production — rejecting");
          return res.status(503).json({ ok: false, error: "webhook_secret_missing" });
        }
        console.warn(
          "[billing/polar/webhook] POLAR_WEBHOOK_SECRET missing — accepting unverified JSON (dev only)",
        );
      }

      let payload: any;
      try {
        payload = JSON.parse(rawStr || "{}");
      } catch {
        return res.status(400).json({ ok: false, error: "invalid_json" });
      }

      const type = String(payload?.type || payload?.event || "");
      const action = classifyPolarEvent(type);
      if (action === "ignore") {
        console.log(`[billing/polar/webhook] ignored type=${type}`);
        return res.status(202).json({ ok: true, ignored: true, type });
      }

      const grant = extractPolarGrant(payload);
      const sub = extractPolarSubscription(payload, type);
      if (!grant.uid) {
        console.log("[billing/polar/webhook] missing uid — skip", { type, grant, sub: sub.subscriptionId });
        return res.status(202).json({ ok: true, skipped: "missing_uid", type });
      }

      // Idempotency per delivery: webhook-id is stable across Polar retries and unique per event.
      // (data.id alone is NOT enough — all subscription.* events share the subscription id.)
      const hdr = req.headers["webhook-id"];
      const webhookId = String(Array.isArray(hdr) ? hdr[0] : hdr || "").trim();
      const dataObj = payload?.data ?? {};
      const claimId = webhookId
        ? `polar_${webhookId}`
        : `polar_${type}_${grant.eventId || grant.uid}_${dataObj?.modified_at || dataObj?.created_at || Date.now()}`;
      const claim = await claimBillingEvent(claimId, {
        uid: grant.uid,
        plan: grant.plan || undefined,
        provider: "polar",
      });
      if (claim === "duplicate") {
        console.log(`[billing/polar/webhook] duplicate id=${claimId} — skip`);
        return res.status(202).json({ ok: true, duplicate: true, type });
      }

      let result: string = "noop";
      if (action === "grant") {
        if (!grant.plan) {
          console.log("[billing/polar/webhook] grant event without resolvable plan — skip", { type, uid: grant.uid });
          return res.status(202).json({ ok: true, skipped: "missing_plan", type });
        }
        // Prefer Polar's billing period end; fall back to plan duration (+30d / +365d).
        const periodEnd =
          futureIsoOrNull(sub.currentPeriodEnd);
        result = await updateUserPlanInFirestore(grant.uid, grant.plan, {
          ...(periodEnd ? { expiresAt: periodEnd } : {}),
          extra: {
            billingProvider: "polar",
            polarServer: polarServer(),
            ...(sub.subscriptionId ? { polarSubscriptionId: sub.subscriptionId } : {}),
            polarStatus: sub.status || (type === "order.paid" ? "paid" : "active"),
            polarCancelAtPeriodEnd: sub.cancelAtPeriodEnd,
            polarLastEvent: type,
          },
        });
      } else if (action === "cancel_at_period_end") {
        const until = futureIsoOrNull(sub.endsAt) || futureIsoOrNull(sub.currentPeriodEnd);
        result = await patchPolarManagedUser(grant.uid, sub.subscriptionId, {
          // Keep plan; access ends at period end (sync-plan downgrades after expiry).
          ...(until ? { subscriptionExpiresAt: until } : {}),
          polarStatus: sub.status || "canceled",
          polarCancelAtPeriodEnd: true,
          polarLastEvent: type,
        });
      } else if (action === "revoke") {
        result = await patchPolarManagedUser(grant.uid, sub.subscriptionId, {
          subscriptionPlan: "free",
          subscriptionExpiresAt: null,
          polarStatus: sub.status || "revoked",
          polarCancelAtPeriodEnd: false,
          polarRevokedAt: new Date().toISOString(),
          polarLastEvent: type,
        });
      } else if (action === "sync") {
        // Never grants. Refresh expiry / cancel flag for users already on this Polar subscription.
        const patch: Record<string, unknown> = {
          polarStatus: sub.status,
          polarCancelAtPeriodEnd: sub.cancelAtPeriodEnd,
          polarLastEvent: type,
        };
        const until = sub.cancelAtPeriodEnd
          ? futureIsoOrNull(sub.endsAt) || futureIsoOrNull(sub.currentPeriodEnd)
          : sub.status === "active"
            ? futureIsoOrNull(sub.currentPeriodEnd)
            : null;
        if (until) patch.subscriptionExpiresAt = until;
        result = await patchPolarManagedUser(grant.uid, sub.subscriptionId, patch);
      }
      console.log(
        `[billing/polar/webhook] type=${type} action=${action} uid=${grant.uid} plan=${grant.plan} sub=${sub.subscriptionId} status=${sub.status} result=${result} claim=${claim}`,
      );
      return res.status(202).json({ ok: true, received: true, type, action, result, claim });
    } catch (e: any) {
      console.error("[billing/polar/webhook] error:", e);
      return res.status(500).json({ ok: false, error: "Webhook handler error" });
    }
  });

  app.use(express.json({ limit: "100kb" }));
  // PayTR notify posts application/x-www-form-urlencoded
  app.use(express.urlencoded({ extended: true, limit: "100kb" }));

  app.use("/api/billing/paytr/notify", limitWebhookPlain);
  app.use("/api/billing/iyzico/callback", limitWebhook);
  app.use(
    ["/api/billing/checkout", "/api/billing/polar/checkout", "/api/billing/iyzico/checkout", "/api/billing/paytr/token"],
    limitCheckout,
  );
  app.use("/api/analyze-weather-horse", limitAi);
  // TUR 10: auth / AI / payment uclarinda eksik sinirlar (mevcut desen)
  app.use("/api/premium/commentary", limitAi);
  app.use("/api/auth", limitAuth);
  app.use("/api/billing/sync-plan", limitCheckout);
  app.use("/api/preorder/register", limitCheckout);
  app.use("/api/crowdsource", (req, res, next) => (req.method === "POST" ? limitUgc(req, res, next) : next()));
  app.use("/api", (req, res, next) => {
    // webhooks/notify have their own budget
    if (/^\/billing\/(paytr\/notify|webhook|polar\/webhook|iyzico\/callback)/.test(req.path)) return next();
    return limitApi(req, res, next);
  });

  // API routing prefix
  const apiRouter = express.Router();
  // Tier-limited program payload (server-side enforcement; see src/lib/tier-access.ts)
  const tieredProgram = async (req: any, res: any) => {
    const [payload, t] = await Promise.all([resolveDailyProgram(), resolveTier(req)]);
    res.setHeader('Vary', 'Authorization, Cookie');
    if (t.tier !== 'guest') res.setHeader('Cache-Control', 'private, no-store');
    return { payload: applyTierLimits(payload, t.tier), tier: t };
  };
  
  // TJK_AUTH_KEY is optional — never block UX waiting for it.
  // Priority for live/daily program: tjk-api (if key) → tjk-html scraper → last successful data → unavailable.
  // Never demo/fake races. User-facing warning is always a clean message (no internal error details).
  const programStatusMeta = (p: any) => ({
    status: p?.status || (p?.source === 'unavailable' ? 'unavailable' : 'live'),
    stale: !!p?.stale,
    fetchedAt: p?.fetchedAt || null,
  });

  apiRouter.get("/tjk/live", async (req, res) => {
    try {
      const { payload } = await tieredProgram(req, res);
      return res.json({
        success: payload.success,
        source: payload.source,
        warning: payload.warning,
        date: payload.date,
        ...programStatusMeta(payload),
        data: {
          program: payload.data.program,
          races: payload.data.races,
          horses: payload.data.horses,
          agf: payload.data.agf,
          results: payload.data.results,
          hippodromes: payload.data.hippodromes,
        },
        access: payload.access,
      });
    } catch (error: any) {
      console.error('[api/tjk/live] hata:', error?.message || error);
      res.status(503).json({
        success: false,
        source: 'unavailable',
        status: 'unavailable',
        warning: MSG_UNAVAILABLE,
        error: MSG_UNAVAILABLE,
        data: { program: [], races: [], horses: [], agf: null, results: null, hippodromes: [] },
      });
    }
  });

  apiRouter.get("/data/daily-program", async (req, res) => {
    try {
      const { payload } = await tieredProgram(req, res);
      return res.json(payload);
    } catch (error: any) {
      console.error('[api/data/daily-program] hata:', error?.message || error);
      res.status(503).json({
        success: false,
        source: 'unavailable',
        status: 'unavailable',
        warning: MSG_UNAVAILABLE,
        data: { program: [], races: [], horses: [], tracks: [] },
      });
    }
  });

  // ---------- Premium analytics (server-gated; admin or premium/lifetime plan) ----------
  const premiumGate = async (req: any, res: any, next: any) => {
    const t = await resolveTier(req);
    if (!hasPremiumTools(t.tier)) {
      return res.status(t.tier === 'guest' ? 401 : 403).json({ ok: false, error: 'premium_required', reason: t.tier === 'guest' ? 'login_required' : 'not_premium', plan: t.plan, tier: t.tier });
    }
    (req as any).tierInfo = t;
    const a = { allowed: true, reason: t.tier === 'admin' ? 'admin' : 'premium', plan: t.plan };
    res.setHeader('Cache-Control', 'private, no-store');
    (req as any).premiumAccess = a;
    next();
  };
  const safe = (fn: any) => (req: any, res: any, next: any) => Promise.resolve(fn(req, res, next)).catch((e: any) => { console.error(`[api] ${req.method} ${req.originalUrl} hata:`, e); if (!res.headersSent) res.status(500).json({ ok: false, error: 'server_error', message: 'Beklenmeyen bir hata oluştu. Lütfen biraz sonra tekrar deneyin.' }); });
  // Rest/load history (TJK results backfill on volume: <data>/history/runs.json, keyed by TJK AtId)
  const histFile = process.env.HISTORY_FILE || (process.env.AGF_SNAPSHOT_DIR ? path.join(path.dirname(process.env.AGF_SNAPSHOT_DIR), 'history', 'runs.json') : '');
  let histRuns: Record<string, HistRun[]> = {};
  try { if (histFile) histRuns = JSON.parse(fs.readFileSync(histFile, 'utf8')).runs || {}; } catch {}
  const horseHistory = (horseId: string): HistRun[] => histRuns[String(horseId).replace(/^tjk_h_/, '')] || [];
  /** Profiles: when the program has no dated result rows for a horse, attach its real TJK result runs (backfill). Nothing is invented. */
  const withRealHistory = (horses: any[]): any[] => (Array.isArray(horses) ? horses.map((h) => {
    if (!h || (Array.isArray(h.history) && h.history.length)) return h;
    const runs = horseHistory(h.id);
    if (!runs.length) return h;
    const history = [...runs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10).map((r) => ({
      date: `${r.date.slice(0, 4)}-${r.date.slice(4, 6)}-${r.date.slice(6, 8)}`,
      position: r.finish ?? 0,
      distance: r.distance ?? 0,
      trackCondition: undefined,
      trackType: undefined, // backfill has no surface/condition; not guessed
    }));
    return { ...h, history };
  }) : horses);
  // TUR 13: gün bazlı sonuç arşivi (disk); dosyalar değişince yeniden okunur. TJK'ya istek atmaz.
  let archCache: { key: string; idx: ArchiveIndex } | null = null;
  const archiveIndex = (): ArchiveIndex => {
    const dir = archiveDir();
    let key = dir;
    try { key += '|' + fs.readdirSync(dir).map((d) => { try { const st = fs.statSync(path.join(dir, d)); return d + ':' + st.mtimeMs; } catch { return d; } }).join(','); } catch { /* arşiv yok */ }
    if (!archCache || archCache.key !== key) archCache = { key, idx: buildArchiveIndex(loadArchive(dir)) };
    return archCache.idx;
  };
  const withPastRaces = (horses: any[]): any[] => {
    try { return attachPastRaces(horses, archiveIndex(), horseHistory, { before: trtDateKey() }); }
    catch (e: any) { console.warn('[results-archive] at geçmişi üretilemedi:', e?.message || e); return horses; }
  };
  const raceFieldInputs = (payload: any, race: any) => {
    const byId = new Map(payload.data.horses.map((h: any) => [h.id, h]));
    return (race.horseIds || []).map((id: string) => byId.get(id)).filter(Boolean);
  };
  apiRouter.get("/premium/access", safe(async (req: any, res: any) => {
    const t = await resolveTier(req);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({
      allowed: hasPremiumTools(t.tier),
      reason: t.tier === 'admin' ? 'admin' : hasPremiumTools(t.tier) ? 'premium' : t.tier === 'guest' ? 'login_required' : 'not_premium',
      plan: t.plan, tier: t.tier, fullRaceDetail: hasFullRaceDetail(t.tier), premiumTools: hasPremiumTools(t.tier), adFree: isAdFree(t.tier),
      countries: (() => { const c = tierCountries(t.tier); return c === 'ALL' ? ['ALL'] : [...c]; })(),
    });
  }));
  apiRouter.get("/premium/race/:raceId", safe(premiumGate), safe(async (req: any, res) => {
    const payload = applyTierLimits(await resolveDailyProgram(), req.tierInfo.tier);
    const race = payload.data.races.find((r: any) => r.id === req.params.raceId);
    if (!race) return res.status(404).json({ ok: false, error: 'race_not_found' });
    const rm = resolveMode(true, req.query.mode ?? (req.query.engine ? 'basit' : undefined), req.query.engine === 'harville' && !req.query.mode ? undefined : req.query.engine);
    const engine = rm.motor as any;
    const field = raceFieldInputs(payload, race);
    let rows: any[] = raceInsights(field, { trackType: race.trackType, distance: race.distance });
    const date = String(race.datetime || '').slice(0, 10).replace(/-/g, '');
    const live = field.filter((h: any) => !h.scratched);
    const mkt = marketProbs(live.map((h: any) => ({ agf: h.agf, gny: h.liveOdds })));
    const rest = new Map(live.map((h: any) => [h.id, restLoad(horseHistory(h.id), date, race.distance || null)]));
    if (engine !== 'harville') {
      const fp = softmax(live.map((h: any, i: number) => features('form', mkt[i], formScore(parseLastSix(h.lastSix)), null)), FORM_WEIGHTS);
      const hv = new Map(rows.map((r) => [r.horseId, Number(r.winProb) || 0]));
      const p = engine === 'agf' ? mkt : engine === 'form' ? fp : blendProbs(live.map((h: any) => hv.get(h.id) ?? 0), mkt, fp);
      const pm = new Map(live.map((h: any, i: number) => [h.id, p[i]]));
      const t3 = harvilleTop3(rows.map((r) => Number(pm.get(r.horseId) ?? 0)));
      rows = rows.map((r, i) => ({ ...r, winProb: pm.get(r.horseId) ?? 0, top3Prob: t3[i] })).sort((a, b) => b.winProb - a.winProb).map((r, i) => ({ ...r, rank: i + 1 }));
    }
    rows = rows.map((r) => ({ ...r, restLoad: rest.get(r.horseId) || null }));
    res.json({ ok: true, raceId: race.id, source: payload.source, engine, engineLabel: MOTORS[engine as MotorId].tr, measured: (engineBacktest as any).engines[engine] ?? null,
      mode: { id: rm.mode, label: rm.tr, desc: rm.desc, sims: rm.sims, showRest: rm.showRest, showCommentary: rm.showCommentary, motor: rm.motor, motorLabel: MOTORS[rm.motor].tr, motorOverridden: rm.motorOverridden },
      restVerdict: (engineBacktest as any).rest.verdictTr, caveat: (engineBacktest as any).caveatTr, horses: rows });
  }));
  apiRouter.get("/premium/altili", safe(premiumGate), safe(async (req: any, res) => {
    const payload = applyTierLimits(await resolveDailyProgram(), req.tierInfo.tier);
    const hip = String(req.query.hippodromeId || '');
    const budget = Math.max(0, Math.min(12000, Number(req.query.budget) || 100));
    const dayRaces = payload.data.races.filter((r: any) => r.hippodromeId === hip).sort((a: any, b: any) => a.datetime.localeCompare(b.datetime));
    if (dayRaces.length < 6) return res.status(404).json({ ok: false, error: 'not_enough_races', races: dayRaces.length });
    const startIdx = req.query.startRaceId ? dayRaces.findIndex((r: any) => r.id === req.query.startRaceId) : dayRaces.length - 6;
    if (startIdx < 0 || startIdx + 6 > dayRaces.length) return res.status(400).json({ ok: false, error: 'bad_start' });
    const six = dayRaces.slice(startIdx, startIdx + 6);
    const legs = six.map((r: any) => ({
      raceId: r.id,
      horses: raceInsights(raceFieldInputs(payload, r), { trackType: r.trackType, distance: r.distance })
        .filter((x) => !x.scratched)
        .map((x) => ({ horseId: x.horseId, horseName: x.horseName, programNo: x.programNo, winProb: x.winProb })),
    }));
    const coupon = optimizeAltili(legs, budget, altiliUnitPrice(hip));
    res.json({ ok: true, hippodromeId: hip, legsRaceIds: six.map((r: any) => r.id), assumptions: {
      legs: 'Varsayılan: hipodromun günün SON 6 koşusu (TJK 6\'lı ganyan standardı); startRaceId ile değiştirilebilir.',
      unitPriceTL: coupon.unitPrice, minTicketTL: 20, maxTicketTL: 12000,
      cost: 'kombinasyon (ayaklardaki at sayılarının çarpımı) × birim fiyat × misli; 20 TL altı kuponlarda misli asgariye tamamlanır',
      independence: 'Ayak sonuçları bağımsız varsayılır; isabet olasılığı = ayak olasılıklarının çarpımı',
      source: 'TJK Bahisler sayfası (5 Ocak 2026 tarifesi): 6\'lı ganyan 1,25 TL; Diyarbakır/Elazığ/Şanlıurfa 1 TL',
    }, coupon });
  }));
  // ---------- Coupon hit probability (Monte Carlo, Plackett–Luce/Harville) — tier split approved by Ismail 13.10.2026 ----------
  const modeLevel = (tier: any): 'free' | 'standard' | 'premium' => hasPremiumTools(tier) ? 'premium' : hasFullRaceDetail(tier) ? 'standard' : 'free';
  const couponEngineLeg = (payload: any, race: any, engine: MotorId): CouponLeg & { names: Record<string, string> } => {
    const field = raceFieldInputs(payload, race);
    const rows: any[] = raceInsights(field, { trackType: race.trackType, distance: race.distance }).filter((x: any) => !x.scratched);
    let probs = rows.map((r) => Number(r.winProb) || 0);
    if (engine !== 'harville') {
      const byId = new Map(field.map((h: any) => [h.id, h]));
      const live = rows.map((r) => byId.get(r.horseId) as any);
      const mkt = marketProbs(live.map((h: any) => ({ agf: h?.agf, gny: h?.liveOdds })));
      const fp = softmax(live.map((h: any, i: number) => features('form', mkt[i], formScore(parseLastSix(h?.lastSix)), null)), FORM_WEIGHTS);
      probs = engine === 'agf' ? mkt : engine === 'form' ? fp : blendProbs(probs, mkt, fp);
    }
    return { ids: rows.map((r) => r.horseId), probs, names: Object.fromEntries(rows.map((r) => [r.horseId, `${r.programNo ?? ''} ${r.horseName}`.trim()])) };
  };
  const couponTierProposal = { final: true, standard: STANDARD_BETS, premiumOnly: PREMIUM_ONLY_BETS, premiumExtras: ['target_mode', 'calibration_details'], note: 'Free: yok · Standart: temel bahis türleri · Premium: tabela, 3–7\'li ganyan, hedef modu, detaylı kalibrasyon' };
  const couponGate = async (req: any, res: any, bt: BetType | null, premiumFeature: boolean) => {
    const t = await resolveTier(req);
    res.setHeader('Cache-Control', 'private, no-store');
    if (!hasFullRaceDetail(t.tier)) { res.status(t.tier === 'guest' ? 401 : 403).json({ ok: false, error: 'standard_required', tier: t.tier, tiers: couponTierProposal }); return null; }
    if ((premiumFeature || (bt && PREMIUM_ONLY_BETS.includes(bt))) && !hasPremiumTools(t.tier)) { res.status(403).json({ ok: false, error: 'premium_required', tier: t.tier, tiers: couponTierProposal }); return null; }
    return t;
  };
  const parseCouponReq = async (req: any, res: any, t: any) => {
    const bt = String(req.body?.betType || '') as BetType; const spec = (BET_SPECS as any)[bt];
    if (!spec) { res.status(400).json({ ok: false, error: 'bad_bet_type' }); return null; }
    const raceIds: string[] = Array.isArray(req.body?.raceIds) ? req.body.raceIds.map(String).slice(0, 7) : [];
    if (raceIds.length !== spec.legs) { res.status(400).json({ ok: false, error: 'bad_leg_count', need: spec.legs }); return null; }
    const rm = resolveMode(modeLevel(t.tier), req.body?.mode, req.body?.engine);
    if (rm.denied) { res.status(403).json({ ok: false, error: 'premium_required', message: 'Bu analiz modu / motor seçimi paketinizde yok', mode: rm.mode }); return null; }
    const engine = rm.motor;
    const payload = applyTierLimits(await resolveDailyProgram(), t.tier);
    const races: any[] = raceIds.map((id) => payload.data.races.find((r: any) => r.id === id));
    if (races.some((r) => !r || r.locked)) { res.status(404).json({ ok: false, error: 'race_not_found' }); return null; }
    const legs = races.map((r: any) => couponEngineLeg(payload, r, engine));
    return { bt, spec, engine, rm, races, legs, hip: races[0].hippodromeId };
  };
  apiRouter.get("/analysis/modes", safe(async (req: any, res: any) => {
    const t = await resolveTier(req); const premium = hasPremiumTools(t.tier);
    if (req.query.mode || req.query.engine) { const r = resolveMode(modeLevel(t.tier), req.query.mode, req.query.engine); if (r.denied) return res.status(403).json({ ok: false, error: 'mode_not_allowed', tier: t.tier }); return res.json({ ok: true, tier: t.tier, mode: r.mode, motor: r.motor }); }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ ok: true, tier: t.tier, premium, level: modeLevel(t.tier), modes: Object.values(MODES), motors: Object.entries(MOTORS).map(([id, m]) => ({ id, ...m })),
      caveatTr: (engineBacktest as any).caveatTr, karmaNote: 'Karma motor ayrı olarak geriye dönük test edilmedi; bileşenlerinin ölçümleri tabloda.' });
  }));
  apiRouter.get("/coupon/meta", safe(async (req: any, res: any) => {
    const t = await resolveTier(req);
    res.json({ ok: true, label: PROB_LABEL_TR, tier: t.tier, bets: Object.values(BET_SPECS).map((b) => ({ ...b, tier: PREMIUM_ONLY_BETS.includes(b.id) ? 'premium' : 'standard' })), tiers: couponTierProposal,
      priceSource: 'TJK Bahisler sayfası (tjk.org/TR/Yarissever/Static/Page/Bahisler), 13.10.2026' });
  }));
  const couponSimGuard = createCouponSimGuard();
  const handleSimBusy = (res: any, e: unknown): boolean => {
    if (e instanceof CouponSimBusyError) {
      res.status(e.status).json({ ok: false, error: e.code, message: e.message });
      return true;
    }
    return false;
  };
  apiRouter.post("/coupon/probability", safe(async (req: any, res: any) => {
    const t = await couponGate(req, res, String(req.body?.betType || '') as BetType, false); if (!t) return;
    const q = await parseCouponReq(req, res, t); if (!q) return;
    const sel: string[][] = (Array.isArray(req.body?.selections) ? req.body.selections : []).slice(0, 7).map((x: any) => (Array.isArray(x) ? x.map(String).slice(0, 30) : []));
    const slots = q.spec.legs > 1 ? q.spec.legs : q.spec.positions;
    if (sel.length !== slots || sel.some((x) => !x.length)) return res.status(400).json({ ok: false, error: 'bad_selections', need: slots, message: 'Her sıraya ve her ayağa en az bir at seçin. Eksik seçimle bu bahis hesaplanamaz.' });
    const c = { betType: q.bt, sel };
    const sims = clampCouponSims(q.rm.sims);
    const simKey = buildCouponSimKey('prob', { bt: q.bt, sel, sims, seed: 20261013, legs: legsFingerprint(q.legs) });
    let r;
    try {
      r = await couponSimGuard.run(simKey, () => simulateCoupon(c, q.legs, sims, 20261013));
    } catch (e) { if (handleSimBusy(res, e)) return; throw e; }
    res.json({ ok: true, label: PROB_LABEL_TR, betType: q.bt, betLabel: q.spec.tr, engine: q.engine, mode: { id: q.rm.mode, label: q.rm.tr, motorLabel: MOTORS[q.rm.motor].tr, locked: q.rm.locked }, ...r, combinations: couponCombos(c), unitTL: unitPriceFor(q.bt, q.hip), costTL: couponCost(c, q.hip),
      assumptions: { sampling: 'Plackett–Luce (Harville) tam bitiş sırası örneklemesi; motor kazanma olasılıklarından', independence: q.spec.legs > 1 ? 'Ayaklar bağımsız varsayılır' : undefined, plase: q.bt === 'plase' ? '≤7 koşan: ilk 2, ≥8 koşan: ilk 3 (varsayım)' : undefined, ci: 'Wilson %95 (yalnız simülasyon hatası; model hatası dahil değil)' } });
  }));
  apiRouter.post("/coupon/target", safe(async (req: any, res: any) => {
    const t = await couponGate(req, res, String(req.body?.betType || '') as BetType, true); if (!t) return;
    const q = await parseCouponReq(req, res, t); if (!q) return;
    const target = Number(req.body?.target);
    if (![0.4, 0.5, 0.6].includes(target)) return res.status(400).json({ ok: false, error: 'bad_target' });
    const simKey = buildCouponSimKey('target', { bt: q.bt, target, hip: q.hip, maxCostTL: 20000, legs: legsFingerprint(q.legs) });
    let o;
    try {
      o = await couponSimGuard.run(simKey, () => optimizeForTarget(q.bt, q.legs, target, { hippodromeId: q.hip, maxCostTL: 20000 }));
    } catch (e) { if (handleSimBusy(res, e)) return; throw e; }
    res.json({ ok: true, label: PROB_LABEL_TR, betLabel: q.spec.tr, engine: q.engine, mode: { id: q.rm.mode, label: q.rm.tr, motorLabel: MOTORS[q.rm.motor].tr, locked: q.rm.locked }, ...o, names: Object.assign({}, ...q.legs.map((l) => l.names)) });
  }));
  apiRouter.get("/coupon/top/:raceId", safe(async (req: any, res: any) => {
    const t = await couponGate(req, res, null, false); if (!t) return;
    const rm = resolveMode(modeLevel(t.tier), req.query.mode, req.query.engine);
    if (rm.denied) return res.status(403).json({ ok: false, error: 'premium_required', message: 'Bu analiz modu / motor seçimi paketinizde yok', mode: rm.mode });
    const engine = rm.motor;
    const k = Math.max(3, Math.min(5, Number(req.query.k) || 5));
    const payload = applyTierLimits(await resolveDailyProgram(), t.tier);
    const race: any = payload.data.races.find((r: any) => r.id === req.params.raceId);
    if (!race || race.locked) return res.status(404).json({ ok: false, error: 'race_not_found' });
    const leg = couponEngineLeg(payload, race, engine);
    const allowed = SINGLE_RACE_BETS.filter((b) => hasPremiumTools(t.tier) || !PREMIUM_ONLY_BETS.includes(b));
    const sims = clampCouponSims(rm.sims);
    const simKey = buildCouponSimKey('top', { raceId: race.id, hip: race.hippodromeId, k, sims, seed: 20261013, allowed, leg: legsFingerprint([leg]) });
    let lists;
    try {
      lists = await couponSimGuard.run(simKey, async () => {
        const out = [];
        for (let i = 0; i < allowed.length; i++) {
          if (i > 0) await yieldToEventLoop();
          const b = allowed[i];
          out.push({ betType: b, betLabel: BET_SPECS[b].tr, coupons: topVirtualCoupons(leg, b, k, sims, 20261013).map((c) => ({ ...c, costTL: unitPriceFor(b, race.hippodromeId), names: c.sel.map((x) => x.map((id) => leg.names[id] || id)) })) });
        }
        return out;
      });
    } catch (e) { if (handleSimBusy(res, e)) return; throw e; }
    res.json({ ok: true, label: PROB_LABEL_TR, raceId: race.id, engine, mode: { id: rm.mode, label: rm.tr, motorLabel: MOTORS[rm.motor].tr, locked: rm.locked }, sims, lockedBets: SINGLE_RACE_BETS.filter((b) => !allowed.includes(b)), note: 'Sanal yarışlarda en sık tutan tek kombinasyonlu kuponlar (Monte Carlo).', lists });
  }));
  apiRouter.get("/coupon/calibration", safe(async (req: any, res: any) => {
    const t = await couponGate(req, res, null, false); if (!t) return;
    const c: any = couponCalibration;
    if (!hasPremiumTools(t.tier)) return res.json({ ok: true, detail: false, label: PROB_LABEL_TR, caveatTr: c.caveatTr, period: c.period, races: c.races, overall: { n: c.overall.n, brier: c.overall.brier, brierBaseline: c.overall.brierBaseline, meanPred: c.overall.meanPred, actual: c.overall.actual } });
    res.json({ ok: true, detail: true, label: PROB_LABEL_TR, ...c });
  }));
  apiRouter.get("/premium/stats", safe(premiumGate), (_req, res) => {
    res.json({ ok: true, scope: 'TR', scopeNote: 'Yalnızca Türkiye koşuları (yabancı sonuçlar toplanmıyor).', stats: premiumBacktestStats });
  });

  apiRouter.get("/premium/engines", safe(premiumGate), (_req, res) => {
    res.json({ ok: true, engines: (Object.keys(ENGINE_LABELS) as EngineId[]).map((id) => ({ id, ...ENGINE_LABELS[id], measured: (engineBacktest as any).engines[id] })), backtest: engineBacktest });
  });

  // Gemini uçları: giriş zorunlu (mevcut resolveTier / Firebase ID token) + kullanıcı başına hız sınırı.
  const geminiLoginGate = async (req: any, res: any, next: any) => {
    const t = req.tierInfo || await resolveTier(req);
    if (t.tier === 'guest') {
      return res.status(401).json({ ok: false, error: 'login_required', reason: 'login_required', message: 'Yapay zekâ analizi için giriş yapmanız gerekiyor.' });
    }
    req.tierInfo = t;
    next();
  };
  // Mevcut rateLimit ile aynı sabit pencere deseni; anahtar doğrulanmış uid, uid yoksa (admin çerezi) istemci IP'si.
  const geminiUserBuckets = new Map<string, { count: number; start: number }>();
  const GEMINI_USER_WINDOW_MS = 60_000;
  const GEMINI_USER_MAX = 30; // limitAi ile aynı
  let geminiLastSweep = Date.now();
  const limitGeminiPerUser = (req: any, res: any, next: any) => {
    const now = Date.now();
    if (now - geminiLastSweep > GEMINI_USER_WINDOW_MS || geminiUserBuckets.size > 50_000) {
      for (const [k, b] of geminiUserBuckets) if (now - b.start >= GEMINI_USER_WINDOW_MS) geminiUserBuckets.delete(k);
      geminiLastSweep = now;
    }
    const uid = req.tierInfo?.uid;
    const key = uid ? 'u:' + uid : 'ip:' + getClientIp(req);
    let b = geminiUserBuckets.get(key);
    if (!b || now - b.start >= GEMINI_USER_WINDOW_MS) {
      b = { count: 0, start: now };
      geminiUserBuckets.set(key, b);
    }
    b.count += 1;
    if (b.count > GEMINI_USER_MAX) {
      const retry = Math.max(1, Math.ceil((b.start + GEMINI_USER_WINDOW_MS - now) / 1000));
      res.setHeader('Retry-After', String(retry));
      return res.status(429).json({ ok: false, error: 'rate_limited', message: 'Çok fazla istek. Lütfen biraz sonra tekrar deneyin.' });
    }
    next();
  };
  // ---------- Premium LLM race commentary (Gemini, cached per race, HARD monthly $ limit) ----------
  const llmDir = process.env.LLM_DATA_DIR || (process.env.AGF_SNAPSHOT_DIR ? path.join(path.dirname(process.env.AGF_SNAPSHOT_DIR), 'llm') : path.join(process.cwd(), '.llm'));
  const budget = new BudgetStore(path.join(llmDir, 'budget.json'));
  let llmChain: Promise<any> = Promise.resolve();
  const serial = <T,>(fn: () => Promise<T>): Promise<T> => { const p = llmChain.then(fn, fn); llmChain = p.catch(() => {}); return p; };
  apiRouter.get("/premium/commentary/:raceId", safe(premiumGate), limitGeminiPerUser, safe(async (req: any, res: any) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!resolveMode(true, req.query.mode).showCommentary) return res.status(403).json({ ok: false, error: 'mode_required', mode: 'derin', label: COMMENTARY_LABEL_TR, message: 'Yapay zekâ yorumu Derin araştırma modunda gösterilir' });
    const id = String(req.params.raceId).replace(/[^\w.-]/g, '_').slice(0, 120);
    const cacheFile = path.join(llmDir, 'commentary', id + '.json');
    const base = { label: COMMENTARY_LABEL_TR, model: LLM_MODEL };
    try { const c = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); return res.json({ ok: true, cached: true, ...base, text: c.text, createdAt: c.createdAt }); } catch {}
    const payload = applyTierLimits(await resolveDailyProgram(), req.tierInfo.tier);
    const race = payload.data.races.find((r: any) => r.id === req.params.raceId);
    if (!race) return res.status(404).json({ ok: false, error: 'race_not_found' });
    const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    const out = await serial(async () => {
      try { const c = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); return { ok: true, cached: true, text: c.text }; } catch {}
      if (!key) return { ok: false, reason: 'no_key' };
      const st = budget.load();
      const g = canCall(st);
      if (!g.ok) return { ok: false, reason: (g as any).reason };
      const date = String(race.datetime || '').slice(0, 10).replace(/-/g, '');
      const field = raceFieldInputs(payload, race).filter((h: any) => !h.scratched);
      const prompt = commentaryPrompt(race, field.map((h: any) => { const r = restLoad(horseHistory(h.id), date, race.distance || null); return { name: h.name, jockey: h.jockey, weight: h.weight, agf: h.agf, lastSix: h.lastSix, rest: r.daysSinceLast != null ? `son koşudan ${r.daysSinceLast} gün` : '' }; }));
      const { GoogleGenAI } = await import('@google/genai');
      const ai = new GoogleGenAI({ apiKey: key });
      let resp: any;
      try { resp = await ai.models.generateContent({ model: LLM_MODEL, contents: prompt, config: { maxOutputTokens: 400, temperature: 0.4 } }); }
      catch (e: any) { budget.save(budgetRecord(st, undefined)); return { ok: false, reason: 'llm_error' }; } // failed call charged worst-case
      budget.save(budgetRecord(st, resp?.usageMetadata));
      const text = sanitizeCommentary(resp?.text || '');
      if (!text) return { ok: false, reason: 'rejected_by_guard' };
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify({ text, createdAt: new Date().toISOString(), model: LLM_MODEL }));
      return { ok: true, cached: false, text };
    });
    if (!out.ok) return res.json({ ok: false, ...base, reason: out.reason, message: out.reason === 'monthly_limit' ? COMMENTARY_UNAVAILABLE_TR : out.reason === 'daily_cap' ? 'Yorum bugün için kullanılamıyor' : 'Yorum şu an kullanılamıyor' });
    res.json({ ...base, ...out });
  }));
  apiRouter.get("/premium/commentary-budget", safe(premiumGate), (req: any, res) => {
    if (req.tierInfo.tier !== 'admin') return res.status(403).json({ ok: false });
    const s = budget.load();
    res.json({ ok: true, ...s, limitUsd: MONTHLY_LIMIT_USD, dailyCap: DAILY_CALL_CAP, model: LLM_MODEL, pricePerM: PRICE_PER_M, priceSource: 'https://ai.google.dev/gemini-api/docs/pricing', keyConfigured: !!(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) });
  });

  // ---------- Premium AGF-drop alerts (market signal; in-app notification center) ----------
  const limitAlerts = rateLimit({ name: "alerts", windowMs: 60_000, max: 30 });
  apiRouter.use("/alerts", limitAlerts);
  const alertsCol = async () => {
    const app = await fbAdminApp();
    if (!app) return null;
    return fbResolveFirestore(await fbLoadAdmin(), app).collection('agfAlerts');
  };
  const readAlertDoc = async (uid: string): Promise<AlertDoc> => {
    const col = await alertsCol();
    if (!col) return { favorites: [], alerts: [] };
    const snap = await col.doc(uid).get();
    const d: any = snap.exists ? snap.data() : {};
    return { favorites: d.favorites || [], alerts: d.alerts || [] };
  };
  const writeAlertDoc = async (uid: string, doc: AlertDoc) => {
    const col = await alertsCol();
    if (col) await col.doc(uid).set({ ...doc, updatedAt: new Date().toISOString() });
  };
  const evaluateForUid = async (uid: string, doc: AlertDoc, tier: any) => {
    const date = istanbulParts().date;
    const snap = readSnapshot(date);
    const cur = applyTierLimits(await resolveDailyProgram(), tier);
    const fresh = evaluateAlerts(doc, snap as any, { races: cur.data.races, horses: cur.data.horses });
    if (fresh.length) { doc = mergeAlerts(doc, fresh); await writeAlertDoc(uid, doc); }
    return { doc, snapshotTaken: Boolean(snap), date };
  };
  const alertsGate = async (req: any, res: any, next: any) => {
    const t = await resolveTier(req);
    if (!t.uid || !hasPremiumTools(t.tier)) {
      return res.status(t.tier === 'guest' ? 401 : 403).json({ ok: false, error: 'premium_required', tier: t.tier, note: t.tier === 'admin' ? 'admin session has no user id; sign in with a premium user' : undefined });
    }
    res.setHeader('Cache-Control', 'private, no-store');
    req.tierInfo = t;
    next();
  };
  const alertRules = {
    minMorningAgf: ALERT_MIN_MORNING_AGF, minAbsDropPts: ALERT_MIN_ABS_DROP, minRelDrop: ALERT_MIN_REL_DROP, maxFavorites: MAX_FAVORITES,
    morningSnapshot: '09:30 TR sonrası ilk ölçüm', disclaimer: ALERT_DISCLAIMER_TR,
  };
  apiRouter.get("/alerts", safe(alertsGate), safe(async (req: any, res: any) => {
    const r = await evaluateForUid(req.tierInfo.uid, await readAlertDoc(req.tierInfo.uid), req.tierInfo.tier);
    res.json({ ok: true, date: r.date, snapshotTaken: r.snapshotTaken, rules: alertRules, favorites: r.doc.favorites.filter((f) => f.date === r.date),
      alerts: r.doc.alerts.map((a) => ({ ...a, message: alertMessageTr(a) })) });
  }));
  apiRouter.post("/alerts/favorites", safe(alertsGate), safe(async (req: any, res: any) => {
    const horseId = String(req.body?.horseId || ''); const raceId = String(req.body?.raceId || '');
    if (!horseId || !raceId || horseId.length > 64 || raceId.length > 64) return res.status(400).json({ ok: false, error: 'bad_input' });
    const cur = applyTierLimits(await resolveDailyProgram(), req.tierInfo.tier);
    const race = cur.data.races.find((r: any) => r.id === raceId);
    if (!race || !(race.horseIds || []).includes(horseId)) return res.status(404).json({ ok: false, error: 'not_in_today_program' });
    const horse = cur.data.horses.find((h: any) => h.id === horseId);
    const date = istanbulParts().date;
    const next = addFavorite(await readAlertDoc(req.tierInfo.uid), { horseId, raceId, horseName: horse?.name, date, addedAt: new Date().toISOString() }, req.tierInfo.tier === 'admin' ? Infinity : MAX_FAVORITES);
    if (next === 'limit') return res.status(429).json({ ok: false, error: 'favorites_limit', max: MAX_FAVORITES });
    await writeAlertDoc(req.tierInfo.uid, next);
    res.json({ ok: true, favorites: next.favorites });
  }));
  apiRouter.delete("/alerts/favorites", safe(alertsGate), safe(async (req: any, res: any) => {
    const horseId = String(req.query.horseId || ''); const raceId = String(req.query.raceId || '');
    const doc = await readAlertDoc(req.tierInfo.uid);
    doc.favorites = doc.favorites.filter((f) => !(f.horseId === horseId && f.raceId === raceId));
    await writeAlertDoc(req.tierInfo.uid, doc);
    res.json({ ok: true, favorites: doc.favorites });
  }));
  apiRouter.post("/alerts/read", safe(alertsGate), safe(async (req: any, res: any) => {
    const doc = await readAlertDoc(req.tierInfo.uid);
    doc.alerts = doc.alerts.map((a) => ({ ...a, read: true }));
    await writeAlertDoc(req.tierInfo.uid, doc);
    res.json({ ok: true });
  }));
  // Background evaluation every 10 min (premium users with today's favourites) so alerts exist even when offline.
  if (process.env.NODE_ENV !== "test") {
    const tick = async () => {
      try {
        const col = await alertsCol(); if (!col) return;
        const date = istanbulParts().date; if (!readSnapshot(date)) return;
        const docs = await col.limit(500).get();
        for (const d of docs.docs) {
          const data: any = d.data() || {};
          if (!(data.favorites || []).some((f: any) => f.date === date)) continue;
          const users = fbResolveFirestore(await fbLoadAdmin(), (await fbAdminApp())!).collection('users');
          const u = await users.doc(d.id).get();
          const { resolveEffectivePlan } = await import('./src/lib/subscription.js');
          const plan = resolveEffectivePlan(u.data()?.subscriptionPlan, u.data()?.subscriptionExpiresAt);
          if (plan !== 'premium' && plan !== 'premium_annual') continue;
          await evaluateForUid(d.id, { favorites: data.favorites || [], alerts: data.alerts || [] }, 'premium');
        }
      } catch (e: any) { console.warn('[agf-alerts] tick failed:', e?.message || e); }
    };
    const iv = setInterval(tick, 10 * 60_000); (iv as any).unref?.();
  }

  // Morning AGF/ganyan snapshots (read-only; written by in-server scheduler when AGF_SNAPSHOT_DIR set)
  apiRouter.get("/data/agf-snapshots", (_req, res) => {
    res.json({ enabled: Boolean(snapshotDir()), dates: listSnapshots() });
  });
  apiRouter.get("/data/agf-snapshots/:date", (req, res) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(req.params.date)) return res.status(400).json({ error: "bad date" });
    const snap = readSnapshot(req.params.date);
    if (!snap) return res.status(404).json({ error: "not found" });
    res.json(snap);
  });

  // Production health check (containers / load balancers)
  apiRouter.get("/health", (_req, res) => {
    // GROWTH_MODE: unset or "1"/"true" => true during growth; "0"/"false" disables
    const growthRaw = (process.env.GROWTH_MODE ?? "1").trim().toLowerCase();
    const growth = !(growthRaw === "0" || growthRaw === "false");
    res.json({
      status: "ok",
      service: "gallopx-intelligence",
      growth,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      env: {
        gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
        polar: Boolean(process.env.POLAR_ACCESS_TOKEN?.trim()),
        iyzico: Boolean(process.env.IYZICO_API_KEY?.trim() && process.env.IYZICO_SECRET_KEY?.trim()),
        paytr: Boolean(process.env.PAYTR_MERCHANT_ID?.trim() && process.env.PAYTR_MERCHANT_KEY?.trim() && process.env.PAYTR_MERCHANT_SALT?.trim()),
        stripe: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
        tjk: Boolean(process.env.TJK_AUTH_KEY?.trim()),
        appUrl: Boolean(process.env.APP_URL?.trim()),
        port: Number(process.env.PORT) || 3000,
        growth,
        adsense: false,
      },
    });
  });

  // Public AdSense config (publisher id + slot ids are semi-public; appear in page HTML).
  // Allows Docker runtime -e without Vite rebuild. Empty => client renders no ad slots.
  // Country for geo-targeted affiliate slots (CDN/proxy headers only; null when absent → client uses locale).
  // Affiliate partner links (placeholders from AFFILIATE-PARTNERS.md): env AFF_<KEY>_URL; empty => hidden. Public tracked links only.
  apiRouter.get("/affiliate-config", (_req, res) => {
    const partners: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) { const m = k.match(/^AFF_([A-Z0-9_]+)_URL$/); if (m && v && /^https:\/\//.test(v.trim())) partners[m[1]] = v.trim(); }
    res.setHeader('Cache-Control', 'public, max-age=300'); res.json({ partners });
  });
  apiRouter.get("/geo", (req, res) => { res.setHeader('Cache-Control', 'private, no-store'); res.json({ country: countryFromHeaders(req.headers as any) }); });
  apiRouter.get("/adsense-config", async (req, res) => {
    // AdSense removed (Ismail 2026-10-21): ad slots show affiliate links instead. Always disabled.
    if (true) { res.setHeader('Cache-Control', 'no-store'); return res.json({ clientId: null, slotBanner: null, slotInline: null, slotTop: null, slotBottom: null, adsDisabled: true, reason: 'adsense_removed' }); }
    const t = await resolveTier(req).catch(() => ({ tier: 'guest' as const }));
    res.setHeader('Vary', 'Authorization, Cookie');
    if (isAdFree(t.tier)) {
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ clientId: null, slotBanner: null, slotInline: null, slotTop: null, slotBottom: null, adsDisabled: true, reason: 'paid_tier', tier: t.tier });
    }
    const clientId = (
      process.env.VITE_ADSENSE_CLIENT_ID?.trim() ||
      process.env.ADSENSE_CLIENT_ID?.trim() ||
      process.env.VITE_ADSENSE_CLIENT?.trim() ||
      ""
    );
    const slotBanner = (
      process.env.VITE_ADSENSE_SLOT_BANNER?.trim() ||
      process.env.ADSENSE_SLOT_BANNER?.trim() ||
      ""
    );
    const slotInline = (
      process.env.VITE_ADSENSE_SLOT_INLINE?.trim() ||
      process.env.ADSENSE_SLOT_INLINE?.trim() ||
      ""
    );
    const slotTop = (process.env.VITE_ADSENSE_SLOT_TOP?.trim() || process.env.ADSENSE_SLOT_TOP?.trim() || "");
    const slotBottom = (process.env.VITE_ADSENSE_SLOT_BOTTOM?.trim() || process.env.ADSENSE_SLOT_BOTTOM?.trim() || "");
    res.json({
      clientId: clientId || null,
      slotBanner: slotBanner || null,
      slotInline: slotInline || null,
      slotTop: slotTop || null,
      slotBottom: slotBottom || null,
      adsDisabled: false,
      tier: t.tier,
    });
  });

  // Weather cache (Open-Meteo), 15 min TTL per hippodrome
  const memoryCache = new Map<string, any>();
  const WEATHER_CACHE_TTL_MS = 15 * 60_000;

  // AI Analysis endpoint
  apiRouter.post("/analyze-weather-horse", safe(geminiLoginGate), limitGeminiPerUser, async (req, res) => {
    try {
      const { horse, race, weather } = req.body;
      if (race?.id && typeof race.id === 'string') {
        const t = await resolveTier(req);
        if (!hasFullRaceDetail(t.tier) && raceLockedForTier(await resolveDailyProgram(), race.id, t.tier)) {
          return res.status(403).json({ error: 'race_locked', tier: t.tier, message: 'Bu koşunun detayları Standart veya Premium üyelikte açılır.' });
        }
      }
      const { GoogleGenAI } = await import("@google/genai");
      
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        // Anahtar yok: açıklama katmanı atlanır, heuristik skor döner (API key zorunlu değil)
        const fallback = geminiFallbackAnalysis(horse, race, weather);
        return res.json(fallback);
      }
      
      const ai = new GoogleGenAI({ 
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      });
      
      const prompt = `
Lütfen profesyonel bir at yarışı analisti gibi davranarak aşağıdaki atın belirtilen hava ve pist şartlarındaki potansiyel performansını analiz et.

At: ${horse.name} (Tercih Ettiği Zemin: ${horse.trackPreference}, Kondisyon/Stamina Skoru: ${horse.condition.stamina})
Yarış: ${race.name} (Zemin Türü: ${race.trackType})
Hava Durumu: ${weather.condition}, Sıcaklık: ${weather.temp}°C, Zemin Durumu: ${weather.moisture}, Rüzgar: ${weather.wind}

Bana kısa, çarpıcı ve gerçekçi bir yorum ile birlikte (0-100 arası) bir tavsiye skoru üret. Sadece JSON formatında dön, başka açıklama yazma:
{"score": 85, "analysisText": "Yorum", "recommendation": "Tavsiye etiketi"}
`;

      const modelsToTry = ["gemini-1.5-flash", "gemini-2.0-flash"];
      let text = "";
      let lastError: any = null;

      for (const modelName of modelsToTry) {
        try {
          const aiRes = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: "application/json"
            }
          });
          if (aiRes.text) {
            text = aiRes.text;
            break;
          }
        } catch (err: any) {
          lastError = err;
          // Silently try next model
        }
      }

      if (!text) {
        throw new Error("API Limit Reached or Generation Failed");
      }
      const data = JSON.parse(text);
      res.json(data);
    } catch (e: any) {
      // Gemini fail → deterministik heuristik (saf rastgele skor YOK) — SIMULATION.md
      const { horse, race, weather } = req.body || {};
      const fallback = geminiFallbackAnalysis(horse || { id: 'x', name: 'At' }, race, weather);
      res.json(fallback);
    }
  });


  // Program-backed data: browser/CDN may reuse 30s, then serve stale up to 60s while revalidating.
  const programCacheHeaders = (req: any, res: any, next: any) => {
    const authed = !!(req.headers?.authorization || req.headers?.cookie);
    // Tiered payloads must not be stored as a public body; nginx keys only on URI.
    res.setHeader("Cache-Control", authed
      ? "private, no-store"
      : "public, max-age=30, stale-while-revalidate=60, stale-if-error=600");
    next();
  };
  apiRouter.use(["/data/horses", "/data/races", "/data/tracks"], programCacheHeaders);

  // Endpoints
  apiRouter.get("/data/horses", async (req, res) => {
    try {
      const { payload } = await tieredProgram(req, res);
      res.json({
        data: withPastRaces(withRealHistory(payload.data.horses)),
        meta: {
          source: payload.source,
          ...programStatusMeta(payload),
          liveApiConfigured: payload.source !== 'demo' && payload.source !== 'unavailable',
          warning: payload.warning || null,
          results: payload.data.results || [],
          access: payload.access,
        },
      });
    } catch (e: any) {
      console.error('[api/data/horses] hata:', e?.message || e);
      res.json({
        data: [],
        meta: {
          source: 'unavailable',
          status: 'unavailable',
          liveApiConfigured: false,
          warning: MSG_UNAVAILABLE,
        },
      });
    }
  });

  apiRouter.get("/data/jockeys", (req, res) => {
    res.json({ data: STATIC_JOCKEYS, meta: { liveApiConfigured: false } });
  });

  apiRouter.get("/data/news", async (req, res) => {
    try {
      const requested = (req.query.country as string) || DEFAULT_NEWS_COUNTRY;
      const countryCode = MVP_TURKEY_ONLY ? DEFAULT_NEWS_COUNTRY : requested;
      const data = await fetchNews(countryCode);
      res.json(data);
    } catch (e: any) {
      console.error(e);
      res.json([]); // Fail safely, fallback will already be returned by fetchNews anyway.
    }
  });

  apiRouter.get("/data/races", async (req, res) => {
    try {
      const { payload } = await tieredProgram(req, res);
      res.json({
        data: payload.data.races,
        meta: {
          source: payload.source,
          ...programStatusMeta(payload),
          liveApiConfigured: payload.source !== 'demo' && payload.source !== 'unavailable',
          warning: payload.warning || null,
          date: payload.date,
          access: payload.access,
        },
      });
    } catch (e: any) {
      console.error('[api/data/races] hata:', e?.message || e);
      res.json({
        data: [],
        meta: {
          source: 'unavailable',
          status: 'unavailable',
          liveApiConfigured: false,
          warning: MSG_UNAVAILABLE,
        },
      });
    }
  });

  apiRouter.get("/data/tracks", async (_req, res) => {
    // MVP #9: Turkey-only — do not call TheRacingAPI / TPD international courses.
    // TR daily program remains the primary path via resolveDailyProgram.
    if (MVP_TURKEY_ONLY) {
      const daily = await tieredProgram(_req, res).then((x) => x.payload).catch(() => null);
      const data = !daily || daily.source === 'unavailable' ? [] : tracksFromProgram(daily?.data?.program, STATIC_HIPPODROMES, daily?.data?.races);
      return res.json({
        data,
        meta: {
          ...programStatusMeta(daily),
          source: daily?.source || 'unavailable',
          liveApiConfigured: daily ? daily.source !== 'demo' && daily.source !== 'unavailable' : false,
          warning: daily?.warning || null,
          scope: 'turkey-only',
        },
      });
    }

    const racingApiKey = process.env.THERACINGAPI_KEY || "";
    let apiTracks: any[] = [];
    let apiWarning: string | null = null;

    try {
      if (racingApiKey) {
        let authValue = racingApiKey.includes('Basic ') ? racingApiKey : `Basic ${Buffer.from(racingApiKey.includes(':') ? racingApiKey : `${racingApiKey}:`).toString('base64')}`;

        const response = await axios.get('https://api.theracingapi.com/v1/courses?free=true', {
          headers: { 'Authorization': authValue },
          timeout: 2000
        });

        if (response.data && response.data.courses) {
           apiTracks = response.data.courses.map((c: any) => {
             const staticTrack = HIPPODROMES.find(t => t.name.toLowerCase().includes(c.course.toLowerCase()) || c.course.toLowerCase().includes(t.name.toLowerCase()) || (t.id === c.id));
             return {
               id: c.id || `api_${c.course.replace(/\s+/g, '').toLowerCase()}`,
               country: c.region || 'Bilinmiyor',
               name: c.course,
               city: c.region_code || '',
               lat: staticTrack?.lat || 40.9858,
               lng: staticTrack?.lng || 28.8872
             };
           });
        }
      } else {
        throw new Error("Missing THERACINGAPI_KEY");
      }
    } catch (e: any) {
      try {
        if (racingApiKey) {
          await axios.get('https://api.tpd.zone/v1/courses', { timeout: 1000 });
        } else {
          throw new Error("No API keys");
        }
      } catch (tpdErr: any) {
        const errorMsg = e.response?.data?.detail || e.message;
        console.warn('[api/data/tracks] upstream hata:', errorMsg);
        apiWarning = 'Pist listesi şu an güncellenemiyor. Haritadaki yerel veri tabanı pistleri ile devam ediliyor.';
        console.log(apiWarning);
      }
    }

    const combinedTracks = [...HIPPODROMES];
    apiTracks.forEach((at: any) => {
      if (!combinedTracks.find(ct => ct.id === at.id || ct.name === at.name)) {
        combinedTracks.push(at);
      }
    });

    const daily = await resolveDailyProgram().catch(() => null);
    res.json({
      data: combinedTracks,
      meta: {
        source: daily?.source || 'unavailable',
        liveApiConfigured: daily ? daily.source !== 'demo' && daily.source !== 'unavailable' : false,
        warning: apiWarning || daily?.warning || null
      }
    });
  });

  // 1. WEATHER INTEGRATION (OPEN-METEO API) - Cost $0
  apiRouter.get("/weather/:hippodromeId", async (req, res) => {
    const { hippodromeId } = req.params;
    const { lat: queryLat, lng: queryLng } = req.query;
    
    const cacheKey = `weather_${hippodromeId}`;
    // TUR 6: the entry was kept forever (comment said 15 min), so weather never refreshed until restart.
    const cachedWeather = memoryCache.get(cacheKey);
    if (cachedWeather && Date.now() - cachedWeather.cachedAt < WEATHER_CACHE_TTL_MS) {
      const { cachedAt: _cachedAt, ...weatherOut } = cachedWeather;
      return res.json(weatherOut);
    }

    const track = STATIC_HIPPODROMES.find(t => t.id === hippodromeId) || HIPPODROMES.find(t => t.id === hippodromeId);
    let lat = 40.9858; // Istanbul fallback
    let lon = 28.8872;
    
    if (track && track.lat && track.lng) {
      lat = track.lat;
      lon = track.lng;
    } else if (queryLat && queryLng) {
      lat = parseFloat(queryLat as string);
      lon = parseFloat(queryLng as string);
    }

    try {
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`;
      const response = await axios.get(weatherUrl);
      const data = response.data;
      
      const payload = {
        temperature: data.current_weather.temperature,
        windspeed: data.current_weather.windspeed,
        winddirection: data.current_weather.winddirection,
        weathercode: data.current_weather.weathercode,
        time: data.current_weather.time
      };
      
      // Cache for 15 minutes (900 seconds)
      memoryCache.set(cacheKey, { ...payload, cachedAt: Date.now() });
      capMap(memoryCache, 500);
      res.json(payload);
    } catch (e) {
      console.error("[WeatherAPI] Error fetching weather:", e);
      res.status(500).json({ error: "weather_unavailable", message: "Hava durumu verisi şu an alınamıyor. Lütfen biraz sonra tekrar deneyin." });
    }
  });

  // 2. CROWDSOURCED TRACK REPORTS & WHISPERS (SIMULATED DB) - Cost $0
  // In a real scenario, this would use a NoSQL DB (e.g. Firebase or MongoDB).
  const crowdsourceDB = new Map<string, {
    conditionVotes: Record<string, number>,
    whispers: { id: string, text: string, upvotes: number, timestamp: string }[]
  }>();

  const crowdIdOk = (id: string) => typeof id === "string" && id.length > 0 && id.length <= 64;
  const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

  apiRouter.get("/crowdsource/:hippodromeId", (req, res) => {
    const { hippodromeId } = req.params;
    if (!crowdIdOk(hippodromeId)) return res.status(400).json({ error: "invalid_id" });
    if (!crowdsourceDB.has(hippodromeId)) {
      crowdsourceDB.set(hippodromeId, { conditionVotes: { 'Çim Normal': 0, 'Kum Normal': 0, 'Ağır': 0, 'Islak': 0 }, whispers: [] });
      capMap(crowdsourceDB, 500);
    }
    
    const data = crowdsourceDB.get(hippodromeId)!;
    res.json(data);
  });

  apiRouter.post("/crowdsource/:hippodromeId/vote", (req, res) => {
    const { hippodromeId } = req.params;
    const { condition } = req.body || {};
    if (!crowdIdOk(hippodromeId)) return res.status(400).json({ error: "invalid_id" });
    if (typeof condition !== "string" || !condition.trim() || condition.length > 40 || FORBIDDEN_KEYS.has(condition)) {
      return res.status(400).json({ error: "invalid_condition" });
    }
    
    if (!crowdsourceDB.has(hippodromeId)) {
      crowdsourceDB.set(hippodromeId, { conditionVotes: {}, whispers: [] });
      capMap(crowdsourceDB, 500);
    }
    const data = crowdsourceDB.get(hippodromeId)!;
    data.conditionVotes[condition] = (data.conditionVotes[condition] || 0) + 1;
    res.json({ success: true, updatedVotes: data.conditionVotes });
  });

  apiRouter.post("/crowdsource/:hippodromeId/whisper", (req, res) => {
    const { hippodromeId } = req.params;
    const { text } = req.body || {};
    if (!crowdIdOk(hippodromeId)) return res.status(400).json({ error: "invalid_id" });
    if (typeof text !== "string" || !text.trim() || text.length > 280) {
      return res.status(400).json({ error: "invalid_text" });
    }
    
    if (!crowdsourceDB.has(hippodromeId)) {
      crowdsourceDB.set(hippodromeId, { conditionVotes: {}, whispers: [] });
      capMap(crowdsourceDB, 500);
    }
    const data = crowdsourceDB.get(hippodromeId)!;
    const newWhisper = { id: Date.now().toString(), text, upvotes: 0, timestamp: new Date().toISOString() };
    data.whispers.unshift(newWhisper);
    if (data.whispers.length > 100) data.whispers.length = 100;
    res.json({ success: true, whisper: newWhisper });
  });


  // --- Billing (Polar > iyzico > PayTR > Stripe) ---
  apiRouter.get("/billing/status", (_req, res) => {
    const polar = getPolarStatus();
    const iyzico = getIyzicoStatus();
    const paytr = getPaytrStatus();
    const stripe = getStripeStatus();
    const primary = polar.configured
      ? "polar"
      : iyzico.configured
        ? "iyzico"
        : paytr.configured
          ? "paytr"
          : stripe.configured
            ? "stripe"
            : "none";
    res.json({
      ok: true,
      salesEnabled: salesEnabled(),
      primary,
      polarConfigured: polar.configured,
      iyzicoConfigured: iyzico.configured,
      paytrConfigured: paytr.configured,
      stripeConfigured: stripe.configured,
      // Backward-compat: "configured" = preferred provider ready
      configured: primary !== "none",
      polar,
      iyzico,
      paytr,
      stripe,
      // Legacy stripe fields (SubscriptionPanel may still read these)
      webhookConfigured: stripe.webhookConfigured,
      prices: stripe.prices,
    });
  });

  // TUR 7: PayTR identity comes only from a verified Firebase ID token or admin session (never from request body).
  async function resolvePaytrIdentity(req: any): Promise<{ uid: string; email?: string | null } | null> {
    const authHeader = req.headers.authorization || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    let identity: { uid: string; email?: string | null } | null = null;
    if (idToken) {
      identity = await verifyFirebaseIdToken(idToken);
    }
    if (!identity?.uid) {
      const session = readAdminSession(req);
      if (session?.email) {
        identity = { uid: `admin:${session.email}`, email: session.email };
      }
    }
    return identity?.uid ? identity : null;
  }

  const paytrOrders = new PaytrOrderStore(paytrOrdersFile());

  // --- Pre-registration mode: SALES_ENABLED!=true closes every checkout endpoint ---
  const preorders = new PreorderStore(preorderFile());
  const salesGate = (_req: any, res: any, next: any) => {
    if (salesEnabled()) return next();
    return res.status(403).json({ ok: false, error: "sales_closed", preorder: true, message: "Satışlar geçici olarak kapalı. Ön kayıt yapabilirsiniz." });
  };
  // TUR 7: PayTR payment request requires login first, so guests get 401 even while sales are closed.
  apiRouter.post("/billing/paytr/token", async (req: any, _res: any, next: any) => {
    try {
      const identity = await resolvePaytrIdentity(req);
      if (!identity) {
        return _res.status(401).json({
          ok: false,
          error: "login_required",
          message:
            "Ödeme için giriş yapmanız gerekiyor. Google ile veya yönetici hesabıyla oturum açın.",
        });
      }
      req.paytrIdentity = identity;
      return next();
    } catch (e) {
      return next(e);
    }
  });
  apiRouter.post(["/billing/checkout", "/billing/polar/checkout", "/billing/iyzico/checkout", "/billing/paytr/token"], salesGate);

  apiRouter.post("/preorder/register", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authHeader = req.headers.authorization || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const identity = idToken ? await verifyFirebaseIdToken(idToken).catch(() => null) : null;
    if (!identity?.uid) return res.status(401).json({ ok: false, error: "login_required" });
    try {
      const { entry, created } = preorders.register({
        uid: identity.uid,
        email: identity.email || req.body?.email,
        name: req.body?.name,
        plan: req.body?.plan,
      });
      return res.json({ ok: true, created, preorder: { plan: entry.plan, createdAt: entry.createdAt } });
    } catch (e) {
      console.error("[preorder/register]", (e as Error).message);
      return res.status(500).json({ ok: false, error: "store_failed" });
    }
  });

  apiRouter.get("/preorder/status", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const authHeader = req.headers.authorization || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const identity = idToken ? await verifyFirebaseIdToken(idToken).catch(() => null) : null;
    if (!identity?.uid) return res.status(401).json({ ok: false, error: "login_required" });
    const e = preorders.find(identity.uid);
    return res.json({ ok: true, registered: !!e, plan: e?.plan, createdAt: e?.createdAt });
  });

  apiRouter.get("/admin/preorders", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    let ok = !!readAdminSession(req)?.email;
    if (!ok) {
      const authHeader = req.headers.authorization || "";
      const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      const identity = idToken ? await verifyFirebaseIdToken(idToken).catch(() => null) : null;
      ok = !!identity?.uid && isAdminGoogleEmail(identity.email, identity.emailVerified);
    }
    if (!ok) return res.status(403).json({ ok: false, error: "admin_only" });
    const list = preorders.list().slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return res.json({ ok: true, count: list.length, salesEnabled: salesEnabled(), items: list.map(({ name, email, plan, createdAt }) => ({ name, email, plan, createdAt })) });
  });

  // --- Test Premium switch (Play closed testing): admin-only toggle, public read-only active flag ---
  const testPremiumAdmin = async (req: any): Promise<string | null> => {
    const sess = readAdminSession(req)?.email;
    if (sess) return String(sess);
    const authHeader = req.headers.authorization || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const identity = idToken ? await verifyFirebaseIdToken(idToken).catch(() => null) : null;
    return identity?.uid && isAdminGoogleEmail(identity.email, identity.emailVerified) ? String(identity.email || "admin") : null;
  };
  apiRouter.get("/test-premium/status", (_req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    return res.json({ active: testPremium.active() });
  });
  apiRouter.get("/admin/test-premium", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!(await testPremiumAdmin(req))) return res.status(403).json({ ok: false, error: "admin_only" });
    const st = testPremium.get();
    return res.json({ ok: true, ...st, active: isTestPremiumActive(st) });
  });
  apiRouter.post("/admin/test-premium", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const by = await testPremiumAdmin(req);
    if (!by) return res.status(403).json({ ok: false, error: "admin_only" });
    const r = nextTestPremiumState(testPremium.get(), { enabled: req.body?.enabled, endsAt: req.body?.endsAt }, Date.now(), by);
    if ("error" in r) return res.status(400).json({ ok: false, error: r.error });
    testPremium.set(r.state);
    console.log(`[test-premium] enabled=${r.state.enabled} endsAt=${r.state.endsAt} by=${by}`);
    return res.json({ ok: true, ...r.state, active: isTestPremiumActive(r.state) });
  });

  apiRouter.post("/billing/checkout", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      const idToken = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";
      if (!idToken) {
        return res.status(401).json({
          ok: false,
          error: "login_required",
          message: "Ödeme için giriş yapmanız gerekiyor. Lütfen oturum açın.",
        });
      }

      const identity = await verifyFirebaseIdToken(idToken);
      if (!identity?.uid) {
        return res.status(401).json({
          ok: false,
          error: "invalid_token",
          message: "Oturum doğrulanamadı. Lütfen tekrar giriş yapın.",
        });
      }

      const planRaw = String(req.body?.plan || "").trim();
      if (!isPaidPlan(planRaw)) {
        return res.status(400).json({
          ok: false,
          error: "invalid_plan",
          message: "Geçersiz plan. Ücretli bir plan seçin (standard / premium / …).",
        });
      }

      if (!stripeConfigured()) {
        return res.json({
          ok: false,
          mode: "stub",
          message:
            "Ödeme yakında / yapılandırma bekleniyor. Stripe anahtarları sunucuda tanımlı değil.",
        });
      }

      const priceId = priceIdForPlan(planRaw);
      if (!priceId) {
        return res.json({
          ok: false,
          mode: "stub",
          message: `Stripe Price ID eksik (plan: ${planRaw}). STRIPE_PRICE_* env değişkenlerini ayarlayın.`,
        });
      }

      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!.trim());
      const origin = billingBaseUrl(req);

      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        line_items: [{ price: priceId, quantity: 1 }],
        success_url: `${origin}/?billing=success&plan=${encodeURIComponent(planRaw)}`,
        cancel_url: `${origin}/?billing=cancel`,
        client_reference_id: identity.uid,
        customer_email: identity.email || undefined,
        metadata: {
          plan: planRaw,
          subscriptionPlan: planRaw,
          firebaseUid: identity.uid,
        },
        ...(true
          ? {
              subscription_data: {
                metadata: {
                  plan: planRaw,
                  subscriptionPlan: planRaw,
                  firebaseUid: identity.uid,
                },
              },
            }
          : {}),
      });

      return res.json({
        ok: true,
        mode: "stripe",
        url: session.url,
        sessionId: session.id,
      });
    } catch (e: any) {
      console.error("[billing/checkout] error:", e);
      return res.status(500).json({
        ok: false,
        error: "checkout_failed",
        message: "Ödeme oturumu oluşturulamadı. Lütfen biraz sonra tekrar deneyin.",
      });
    }
  });


  // --- Sync plan expiry (lightweight; also mirrored in AuthContext) ---
  apiRouter.get("/billing/sync-plan", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      const idToken = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";
      if (!idToken) {
        return res.status(401).json({
          ok: false,
          error: "login_required",
          message: "Oturum gerekli.",
        });
      }
      const identity = await verifyFirebaseIdToken(idToken);
      if (!identity?.uid) {
        return res.status(401).json({
          ok: false,
          error: "invalid_token",
          message: "Oturum doğrulanamadı.",
        });
      }
      const sync = await syncUserPlanExpiry(identity.uid, { writeBack: true });
      return res.json({
        ok: true,
        uid: identity.uid,
        ...sync,
      });
    } catch (e: any) {
      console.error("[billing/sync-plan] error:", e);
      return res.status(500).json({
        ok: false,
        error: "sync_failed",
        message: "Plan bilgisi şu an güncellenemedi. Lütfen biraz sonra tekrar deneyin.",
      });
    }
  });

  // --- Polar checkout (redirect URL) ---
  apiRouter.post("/billing/polar/checkout", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      const idToken = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";

      let identity: { uid: string; email?: string | null } | null = null;
      if (idToken) {
        identity = await verifyFirebaseIdToken(idToken);
      }
      if (!identity?.uid) {
        const session = readAdminSession(req);
        if (session?.email) {
          identity = {
            uid: `admin:${session.email}`,
            email: session.email,
          };
        }
      }
      if (!identity?.uid) {
        return res.status(401).json({
          ok: false,
          error: "login_required",
          message:
            "Ödeme için giriş yapmanız gerekiyor. Google ile veya yönetici hesabıyla oturum açın.",
        });
      }

      const planRaw = String(req.body?.plan || "").trim();
      if (!isPaidPlan(planRaw)) {
        return res.status(400).json({
          ok: false,
          error: "invalid_plan",
          message: "Geçersiz plan. Ücretli bir plan seçin (standard / premium / …).",
        });
      }

      if (!polarConfigured()) {
        return res.json({
          ok: false,
          mode: "stub",
          message:
            "Ödeme yakında / yapılandırma bekleniyor. Polar access token sunucuda tanımlı değil.",
        });
      }

      if (!polarProductIdForPlan(planRaw)) {
        return res.json({
          ok: false,
          mode: "stub",
          message: `Polar Product ID eksik (plan: ${planRaw}). POLAR_PRODUCT_* env değişkenlerini ayarlayın.`,
        });
      }

      const base = billingBaseUrl(req);
      const successUrl = `${base}/?billing=success&provider=polar&plan=${encodeURIComponent(planRaw)}`;
      const returnUrl = `${base}/?billing=cancel&provider=polar`;

      const result = await createPolarCheckout({
        plan: planRaw,
        uid: identity.uid,
        email: identity.email,
        successUrl,
        returnUrl,
        customerIp: publicClientIp(req.headers["x-forwarded-for"], req.socket?.remoteAddress),
      });

      if (result.ok === false) {
        const stub =
          result.error === "not_configured" || result.error === "missing_product";
        if (!stub) console.warn("[billing/polar/checkout] failed:", result.error, result.message, result.body);
        return res.status(stub ? 200 : 502).json({
          ok: false,
          mode: stub ? "stub" : "polar",
          error: result.error,
          message: stub ? result.message : "Ödeme başlatılamadı. Lütfen biraz sonra tekrar deneyin.",
        });
      }

      return res.json({
        ok: true,
        mode: "polar",
        url: result.url,
        checkoutId: result.checkoutId,
        plan: planRaw,
      });
    } catch (e: any) {
      console.error("[billing/polar/checkout] error:", e);
      return res.status(500).json({
        ok: false,
        error: "polar_checkout_error",
        message: "Ödeme başlatılamadı. Lütfen biraz sonra tekrar deneyin.",
      });
    }
  });

  // --- iyzico subscription checkout-form initialize ---
  apiRouter.post("/billing/iyzico/checkout", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      const idToken = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";

      let identity: { uid: string; email?: string | null } | null = null;
      if (idToken) {
        identity = await verifyFirebaseIdToken(idToken);
      }
      if (!identity?.uid) {
        const session = readAdminSession(req);
        if (session?.email) {
          identity = {
            uid: `admin:${session.email}`,
            email: session.email,
          };
        }
      }
      if (!identity?.uid) {
        return res.status(401).json({
          ok: false,
          error: "login_required",
          message:
            "Ödeme için giriş yapmanız gerekiyor. Google ile veya yönetici hesabıyla oturum açın.",
        });
      }

      const planRaw = String(req.body?.plan || "").trim();
      if (!isPaidPlan(planRaw)) {
        return res.status(400).json({
          ok: false,
          error: "invalid_plan",
          message: "Geçersiz plan. Ücretli bir plan seçin (standard / premium / …).",
        });
      }

      if (!iyzicoConfigured()) {
        return res.json({
          ok: false,
          mode: "stub",
          message:
            "Ödeme yakında / yapılandırma bekleniyor. iyzico API anahtarları sunucuda tanımlı değil.",
        });
      }

      if (!pricingPlanRefForPlan(planRaw)) {
        return res.json({
          ok: false,
          mode: "stub",
          message: `iyzico pricing plan referans kodu eksik (plan: ${planRaw}). IYZICO_PLAN_* env ayarlayın.`,
        });
      }

      const base = billingBaseUrl(req);
      const callbackUrl = `${base}/api/billing/iyzico/callback`;

      const email =
        identity.email ||
        String(req.body?.email || "").trim() ||
        `${identity.uid}@users.gallopx.local`;

      const result = await initializeSubscriptionCheckout({
        plan: planRaw,
        uid: identity.uid,
        callbackUrl,
        customer: {
          email,
          name: String(req.body?.name || "").trim() || undefined,
          surname: String(req.body?.surname || "").trim() || undefined,
          gsmNumber: String(req.body?.gsmNumber || "").trim() || undefined,
          identityNumber: String(req.body?.identityNumber || "").trim() || undefined,
          address: String(req.body?.address || "").trim() || undefined,
          city: String(req.body?.city || "").trim() || undefined,
        },
      });

      if (result.ok === false) {
        const stub =
          result.error === "not_configured" || result.error === "missing_plan";
        if (!stub) console.warn("[billing/iyzico/checkout] failed:", result.error, result.message, result.body);
        return res.status(stub ? 200 : 502).json({
          ok: false,
          mode: stub ? "stub" : "iyzico",
          error: result.error,
          message: stub ? result.message : "Ödeme başlatılamadı. Lütfen biraz sonra tekrar deneyin.",
        });
      }

      return res.json({
        ok: true,
        mode: "iyzico",
        token: result.token,
        checkoutFormContent: result.checkoutFormContent,
        tokenExpireTime: result.tokenExpireTime,
        conversationId: result.conversationId,
        plan: planRaw,
        // Client can inject checkoutFormContent into DOM or open a modal
      });
    } catch (e: any) {
      console.error("[billing/iyzico/checkout] error:", e);
      return res.status(500).json({
        ok: false,
        error: "iyzico_checkout_error",
        message: "Ödeme başlatılamadı. Lütfen biraz sonra tekrar deneyin.",
      });
    }
  });

  /**
   * iyzico callback after checkout form.
   * First success → claim + grant one-shot expiry (same as PayTR).
   * TODO: full RECURRING renewals — extend expiresAt on later subscription orders.
   */
  apiRouter.post("/billing/iyzico/callback", async (req, res) => {
    try {
      if (!iyzicoConfigured()) {
        console.log("[billing/iyzico/callback] stub: credentials missing");
        return res.redirect(302, "/?billing=cancel&provider=iyzico&mode=stub");
      }

      const token = String(
        req.body?.token || req.query?.token || "",
      ).trim();
      if (!token) {
        console.error("[billing/iyzico/callback] missing token");
        return res.redirect(302, "/?billing=cancel&provider=iyzico&error=missing_token");
      }

      const lookup = await retrieveSubscriptionCheckoutResult(token);
      if (lookup.ok === false) {
        console.error("[billing/iyzico/callback] result failed:", lookup.message);
        return res.redirect(
          302,
          `/?billing=cancel&provider=iyzico&error=${encodeURIComponent(lookup.error)}`,
        );
      }

      const decoded =
        (lookup.conversationId && decodeConversationId(lookup.conversationId)) ||
        null;

      if (lookup.paid && decoded) {
        const claimId =
          lookup.referenceCode
            ? `iyzico_${lookup.referenceCode}`
            : `iyzico_${lookup.conversationId || token}`;
        const claim = await claimBillingEvent(claimId, {
          uid: decoded.uid,
          plan: decoded.plan,
          provider: "iyzico",
        });
        if (claim === "duplicate") {
          console.log(
            `[billing/iyzico/callback] duplicate id=${claimId} — skip re-upgrade`,
          );
        } else {
          // One-shot grant even if iyzico plan is RECURRING (renewals TODO)
          const result = await updateUserPlanInFirestore(decoded.uid, decoded.plan);
          console.log(
            `[billing/iyzico/callback] paid uid=${decoded.uid} plan=${decoded.plan} result=${result} claim=${claim}`,
          );
        }
        return res.redirect(
          302,
          `/?billing=success&provider=iyzico&plan=${encodeURIComponent(decoded.plan)}`,
        );
      }

      console.log(
        `[billing/iyzico/callback] not paid or undecodable conversationId paid=${lookup.paid} cid=${lookup.conversationId}`,
      );
      return res.redirect(302, "/?billing=cancel&provider=iyzico");
    } catch (e: any) {
      console.error("[billing/iyzico/callback] error:", e);
      return res.redirect(302, "/?billing=cancel&provider=iyzico&error=server");
    }
  });

  // Also accept GET callback (some iyzico flows redirect with query token)
  apiRouter.get("/billing/iyzico/callback", async (req, res) => {
    // Reuse POST handler logic by synthesizing body
    (req as any).body = { token: req.query?.token };
    // Delegate: call retrieve inline (avoid double-mount complexity)
    try {
      if (!iyzicoConfigured()) {
        return res.redirect(302, "/?billing=cancel&provider=iyzico&mode=stub");
      }
      const token = String(req.query?.token || "").trim();
      if (!token) {
        return res.redirect(302, "/?billing=cancel&provider=iyzico&error=missing_token");
      }
      const lookup = await retrieveSubscriptionCheckoutResult(token);
      if (!lookup.ok || !lookup.paid) {
        return res.redirect(302, "/?billing=cancel&provider=iyzico");
      }
      const decoded =
        (lookup.conversationId && decodeConversationId(lookup.conversationId)) ||
        null;
      if (!decoded) {
        return res.redirect(302, "/?billing=cancel&provider=iyzico&error=bad_conversation");
      }
      const claimId = lookup.referenceCode
        ? `iyzico_${lookup.referenceCode}`
        : `iyzico_${lookup.conversationId || token}`;
      const claim = await claimBillingEvent(claimId, {
        uid: decoded.uid,
        plan: decoded.plan,
        provider: "iyzico",
      });
      if (claim !== "duplicate") {
        await updateUserPlanInFirestore(decoded.uid, decoded.plan);
      }
      return res.redirect(
        302,
        `/?billing=success&provider=iyzico&plan=${encodeURIComponent(decoded.plan)}`,
      );
    } catch (e: any) {
      console.error("[billing/iyzico/callback GET] error:", e);
      return res.redirect(302, "/?billing=cancel&provider=iyzico&error=server");
    }
  });

  // --- PayTR iFrame token ---

  apiRouter.post("/billing/paytr/token", async (req, res) => {
    try {
      // Firebase Bearer OR admin cookie session (gallopx_admin); resolved by the login gate above.
      const identity: { uid: string; email?: string | null } | null =
        (req as any).paytrIdentity || (await resolvePaytrIdentity(req));
      if (!identity?.uid) {
        return res.status(401).json({
          ok: false,
          error: "login_required",
          message:
            "Ödeme için giriş yapmanız gerekiyor. Google ile veya yönetici hesabıyla oturum açın.",
        });
      }

      const planRaw = String(req.body?.plan || "").trim();
      if (!isPaidPlan(planRaw)) {
        return res.status(400).json({
          ok: false,
          error: "invalid_plan",
          message: "Geçersiz plan. Ücretli bir plan seçin (standard / premium / …).",
        });
      }

      if (!paytrConfigured()) {
        return res.json({
          ok: false,
          mode: "stub",
          message:
            "Ödeme yakında / yapılandırma bekleniyor. PayTR mağaza bilgileri sunucuda tanımlı değil.",
        });
      }

      const merchantId = process.env.PAYTR_MERCHANT_ID!.trim();
      const merchantKey = process.env.PAYTR_MERCHANT_KEY!.trim();
      const merchantSalt = process.env.PAYTR_MERCHANT_SALT!.trim();
      const testMode = paytrTestMode();
      const amount = amountKurusForPlan(planRaw);
      const paymentAmount = String(amount);
      // TUR 7: random alphanumeric merchant_oid; the order (uid, plan, amount) is stored and looked up 1:1 by the webhook.
      const merchantOid = generateMerchantOid();
      paytrOrders.create({ merchantOid, uid: identity.uid, email: identity.email, plan: planRaw, amountKurus: amount });
      const email = identity.email || `${identity.uid}@users.gallopx.local`;
      const userIp = resolveClientIp(req as any);
      const userBasket = buildUserBasket(planRaw, amount);
      const noInstallment = "0";
      const maxInstallment = "0";
      const currency = "TL";
      const base = billingBaseUrl(req);
      const merchantOkUrl = `${base}/?billing=success&provider=paytr&plan=${encodeURIComponent(planRaw)}`;
      const merchantFailUrl = `${base}/?billing=cancel&provider=paytr`;
      // Notification URL registered with PayTR (also sent for reference)
      const notificationUrl = `${base}/api/billing/paytr/notify`;

      const paytrToken = createPaytrTokenHash({
        merchantId,
        merchantKey,
        merchantSalt,
        userIp,
        merchantOid,
        email,
        paymentAmount,
        userBasket,
        noInstallment,
        maxInstallment,
        currency,
        testMode,
      });

      const form = new URLSearchParams({
        merchant_id: merchantId,
        user_ip: userIp,
        merchant_oid: merchantOid,
        email,
        payment_amount: paymentAmount,
        payment_type: "card",
        paytr_token: paytrToken,
        user_basket: userBasket,
        debug_on: testMode === "1" ? "1" : "0",
        no_installment: noInstallment,
        max_installment: maxInstallment,
        user_name: identity.email?.split("@")[0] || "GallopX User",
        user_address: "Turkiye",
        user_phone: "05000000000",
        merchant_ok_url: merchantOkUrl,
        merchant_fail_url: merchantFailUrl,
        timeout_limit: "30",
        currency,
        test_mode: testMode,
        lang: "tr",
      });

      const tokenRes = await axios.post(
        "https://www.paytr.com/odeme/api/get-token",
        form.toString(),
        {
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          timeout: 20000,
          validateStatus: () => true,
        },
      );

      const data = tokenRes.data;
      if (data?.status === "success" && data?.token) {
        return res.json({
          ok: true,
          mode: "paytr",
          token: data.token,
          iframeUrl: `https://www.paytr.com/odeme/guvenli/${data.token}`,
          merchantOid,
          plan: planRaw,
          amountKurus: amount,
          label: planLabelTr(planRaw),
          notificationUrl,
          testMode: testMode === "1",
        });
      }

      console.warn("[billing/paytr/token] get-token failed:", data);
      return res.status(502).json({
        ok: false,
        error: "paytr_token_failed",
        message: "Ödeme başlatılamadı. Lütfen biraz sonra tekrar deneyin.",
      });
    } catch (e: any) {
      console.error("[billing/paytr/token] error:", e);
      return res.status(500).json({
        ok: false,
        error: "paytr_token_error",
        message: "Ödeme başlatılamadı. Lütfen biraz sonra tekrar deneyin.",
      });
    }
  });

  // --- PayTR notification callback (must reply plain text OK) ---
  apiRouter.post("/billing/paytr/notify", async (req, res) => {
    try {
      if (!paytrConfigured()) {
        console.log("[billing/paytr/notify] stub: credentials missing — OK");
        return res.status(200).type("text/plain").send("OK");
      }

      const merchantKey = process.env.PAYTR_MERCHANT_KEY!.trim();
      const merchantSalt = process.env.PAYTR_MERCHANT_SALT!.trim();
      const body = req.body || {};
      const merchantOid = String(body.merchant_oid || "");
      const status = String(body.status || "");
      const totalAmount = String(body.total_amount || "");
      const hash = String(body.hash || "");

      const valid = verifyPaytrNotifyHash({
        merchantKey,
        merchantSalt,
        merchantOid,
        status,
        totalAmount,
        hash,
      });

      if (!valid) {
        console.error("[billing/paytr/notify] bad hash", { merchantOid, status });
        return res.status(400).type("text/plain").send("BAD HASH");
      }

      // TUR 7: 1:1 order lookup by merchant_oid, amount check, already_activated guard, plan cache invalidation.
      const outcome = await processPaytrNotification(
        paytrOrders,
        { merchantOid, status, totalAmount },
        {
          grant: (uid, plan) => updateUserPlanInFirestore(uid, plan as any),
          invalidatePlanCache: (uid) => invalidateTierPlanCache(uid),
        },
      );
      if (outcome === "grant_failed") {
        // Not OK: PayTR retries the notification later.
        return res.status(500).type("text/plain").send("GRANT FAILED");
      }

      return res.status(200).type("text/plain").send("OK");
    } catch (e: any) {
      console.error("[billing/paytr/notify] error:", e);
      // TUR 7: not OK, so PayTR retries instead of the payment being silently lost.
      return res.status(500).type("text/plain").send("ERROR");
    }
  });


  // Admin = Google sign-in only (owner email, verified Firebase ID token). Password admin login removed.
  apiRouter.post("/auth/admin-logout", (req, res) => {
    clearAdminCookie(res, req);
    return res.json({ ok: true });
  });

  apiRouter.get("/auth/admin-session", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const session = readAdminSession(req);
    if (session) {
      return res.json({ ok: true, admin: true });
    }
    // Google sign-in admins: verified Firebase ID token + ADMIN_GOOGLE_EMAILS allowlist
    const authHeader = req.headers.authorization || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (idToken) {
      try {
        const identity = await verifyFirebaseIdToken(idToken);
        if (identity?.uid && isAdminGoogleEmail(identity.email, identity.emailVerified)) {
          const token = createAdminToken(String(identity.email).toLowerCase());
          return res.json({ ok: true, admin: true, token, via: "google" });
        }
      } catch (e) {
        console.warn("[auth/admin-session] google check failed", (e as Error).message);
      }
    }
    return res.json({ ok: false });
  });

  app.use("/api", apiRouter);



  // SEO: robots/sitemap always driven by APP_URL (before Vite/static)
  app.get("/robots.txt", (_req, res) => {
    res
      .status(200)
      .type("text/plain; charset=utf-8")
      .send(buildRobotsTxt(getPublicAppUrl()));
  });
  app.get("/sitemap.xml", (_req, res) => {
    res
      .status(200)
      .type("application/xml; charset=utf-8")
      .send(buildSitemapXml(getPublicAppUrl()));
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production static file serving
    const distPath = path.join(process.cwd(), "dist");

    // Inject APP_URL into canonical / og:url / JSON-LD placeholders
    app.get(["/", "/index.html"], (req, res) => {
      sendInjectedIndex(res, distPath, req.path);
    });

    app.use(blockServerArtifacts());
    app.use(express.static(distPath, { index: false, dotfiles: "ignore" }));
    app.get("*", (req, res) => {
      const p = req.path.replace(/\/+$/, "") || "/";
      if (SPA_ROUTES.has(p)) return sendInjectedIndex(res, distPath, req.path);
      res.status(404).set("X-Robots-Tag", "noindex").sendFile(path.join(distPath, "404.html"));
    });
  }

  if (process.env.PROGRAM_PREWARM !== "0" && process.env.NODE_ENV !== "test") startDailyProgramPrewarm();
  if (process.env.NODE_ENV !== "test") startAgfSnapshotScheduler(resolveDailyProgram);
  startNightArchiveScheduler(); // TUR 13: yalnızca RESULTS_ARCHIVE_NIGHT=1 ise kurulur
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start server", error);
  process.exit(1);
});
