import { useEffect, useState, useCallback, useMemo, type MouseEvent as ReactMouseEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Check, Star, Zap, Infinity, Crown, Loader2, X } from 'lucide-react';
import { SubscriptionPlan } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { auth } from '../lib/firebase';
import {
  DEFAULT_TRY_AMOUNTS,
  formatTryAmount,
  tryFromKurus,
  type PaidPlan,
} from '../lib/subscription';
import { apiUrl } from '../lib/api';
import { GROWTH_MODE } from '../lib/features';
import { PreorderModal, PREORDER_PENDING_KEY } from './PreorderModal';
import { paidPlanClickAction } from '../lib/preorder-ui';

interface Props {
  currentPlan: SubscriptionPlan;
  onSelectPlan: (plan: SubscriptionPlan) => void;
  /** Open AuthModal when PayTR needs login / Firebase token */
  onNeedLogin?: () => void;
}

interface BillingStatus {
  salesEnabled?: boolean;
  configured?: boolean;
  polarConfigured?: boolean;
  iyzicoConfigured?: boolean;
  paytrConfigured?: boolean;
  stripeConfigured?: boolean;
  primary?: 'polar' | 'iyzico' | 'paytr' | 'stripe' | 'none';
  webhookConfigured?: boolean;
  prices?: Record<string, boolean>;
  paytr?: {
    configured?: boolean;
    amounts?: Partial<Record<PaidPlan, number>>;
  };
  iyzico?: {
    configured?: boolean;
    amountsTry?: Partial<Record<PaidPlan, number>>;
  };
}

export function SubscriptionPanel({ currentPlan, onSelectPlan, onNeedLogin }: Props) {
  const { t, L, language } = useLanguage();
  const { user, isAdmin, isAuthenticated, subscriptionExpiresAt, loginWithGoogle, testPremium } = useAuth();
  const [primary, setPrimary] = useState<'polar' | 'iyzico' | 'paytr' | 'stripe' | 'none'>('none');
  const [polarConfigured, setPolarConfigured] = useState(false);
  /** Distance-sales / cayma-exception consent (Mesafeli Sözleşmeler Yönetmeliği md. 15/1-ğ). */
  const [legalConsent, setLegalConsent] = useState(false);
  const [iyzicoConfigured, setIyzicoConfigured] = useState(false);
  const [paytrConfigured, setPaytrConfigured] = useState(false);
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [statusLoaded, setStatusLoaded] = useState(false);
  /** Pre-registration mode unless the server says SALES_ENABLED=true. */
  const [salesOpen, setSalesOpen] = useState(false);
  /** Server Test Premium switch (public flag). Paid plans show 'currently unavailable' only while it is active; auto-clears at expiry. */
  const [tpActive, setTpActive] = useState(false);
  useEffect(() => {
    let off = false;
    fetch(apiUrl('/api/test-premium/status'), { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (!off) setTpActive(j?.active === true); })
      .catch(() => { if (!off) setTpActive(false); });
    return () => { off = true; };
  }, []);
  const paidClosed = !salesOpen && tpActive;
  const [preorderPlan, setPreorderPlan] = useState<string | null>(() => {
    try { return sessionStorage.getItem(PREORDER_PENDING_KEY); } catch { return null; }
  });
  const [checkoutBusy, setCheckoutBusy] = useState<SubscriptionPlan | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [bannerTone, setBannerTone] = useState<'error' | 'ok' | 'info'>('error');
  const [paytrIframeUrl, setPaytrIframeUrl] = useState<string | null>(null);
  const [paytrPlan, setPaytrPlan] = useState<SubscriptionPlan | null>(null);
  const [iyzicoFormHtml, setIyzicoFormHtml] = useState<string | null>(null);
  const [iyzicoPlan, setIyzicoPlan] = useState<SubscriptionPlan | null>(null);
  const [tryAmounts, setTryAmounts] = useState<Record<PaidPlan, number>>({
    ...DEFAULT_TRY_AMOUNTS,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(apiUrl('/api/billing/status'));
        const data = (await res.json()) as BillingStatus;
        if (!cancelled) {
          setSalesOpen(data.salesEnabled === true);
          const polar = Boolean(data.polarConfigured);
          const iyzico = Boolean(data.iyzicoConfigured);
          const paytr = Boolean(data.paytrConfigured);
          const stripe = Boolean(data.stripeConfigured ?? data.configured);
          setPolarConfigured(polar);
          setIyzicoConfigured(iyzico);
          setPaytrConfigured(paytr);
          setStripeConfigured(stripe);
          setPrimary(
            data.primary ||
              (polar ? 'polar' : iyzico ? 'iyzico' : paytr ? 'paytr' : stripe ? 'stripe' : 'none'),
          );
          const amounts = data.paytr?.amounts;
          const tryAmt = data.iyzico?.amountsTry;
          if (tryAmt) {
            setTryAmounts({
              standard: tryAmt.standard ?? DEFAULT_TRY_AMOUNTS.standard,
              standard_annual: tryAmt.standard_annual ?? DEFAULT_TRY_AMOUNTS.standard_annual,
              premium: tryAmt.premium ?? DEFAULT_TRY_AMOUNTS.premium,
              premium_annual: tryAmt.premium_annual ?? DEFAULT_TRY_AMOUNTS.premium_annual,
            });
          } else if (amounts) {
            setTryAmounts({
              standard: tryFromKurus(amounts.standard, DEFAULT_TRY_AMOUNTS.standard),
              standard_annual: tryFromKurus(
                amounts.standard_annual,
                DEFAULT_TRY_AMOUNTS.standard_annual,
              ),
              premium: tryFromKurus(amounts.premium, DEFAULT_TRY_AMOUNTS.premium),
              premium_annual: tryFromKurus(
                amounts.premium_annual,
                DEFAULT_TRY_AMOUNTS.premium_annual,
              ),
            });
          }
          setStatusLoaded(true);
        }
      } catch {
        if (!cancelled) {
          setPolarConfigured(false);
          setIyzicoConfigured(false);
          setPaytrConfigured(false);
          setStripeConfigured(false);
          setPrimary('none');
          setStatusLoaded(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const priceLabel = useMemo(
    () => ({
      standard: formatTryAmount(tryAmounts.standard),
      standard_annual: formatTryAmount(tryAmounts.standard_annual),
      premium: formatTryAmount(tryAmounts.premium),
      premium_annual: formatTryAmount(tryAmounts.premium_annual),
    }),
    [tryAmounts],
  );

  const closePaytrModal = useCallback(() => {
    setPaytrIframeUrl(null);
    setPaytrPlan(null);
  }, []);

  const closeIyzicoModal = useCallback(() => {
    setIyzicoFormHtml(null);
    setIyzicoPlan(null);
  }, []);

  const showBanner = useCallback((msg: string, tone: 'error' | 'ok' | 'info' = 'error') => {
    setBannerTone(tone);
    setBanner(msg);
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      /* ignore */
    }
  }, []);


  const authHeaders = useCallback(async (): Promise<
    { ok: true; headers: Record<string, string> } | { ok: false; reason: string }
  > => {
    let token: string | undefined;
    if (user || auth.currentUser) {
      try {
        token =
          (await auth.currentUser?.getIdToken(true)) ||
          (await auth.currentUser?.getIdToken());
      } catch {
        token = undefined;
      }
    }
    if ((user || auth.currentUser) && !token) {
      return { ok: false, reason: 'token' };
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    return { ok: true, headers };
  }, [user]);

  /**
   * Satış kapalı (SALES_ENABLED!=true): ön kayıt / erken erişim modalı + giriş yoksa Google girişini
   * aynı tıklamada (senkron, popup engellenmesin) aç. Kayıt yalnızca modaldaki 'Ön kayıt' ile gönderilir.
   */
  const openPreorder = useCallback(
    (plan: string) => {
      const action = paidPlanClickAction(plan, false, Boolean(auth.currentUser));
      setPreorderPlan(plan);
      if (action.kind !== 'preorder' || !action.openGoogle) return;
      try { sessionStorage.setItem(PREORDER_PENDING_KEY, plan); } catch { /* ignore */ }
      loginWithGoogle().catch(() => { /* kullanıcı popup'ı kapattı vb. — modal açık kalır */ });
    },
    [loginWithGoogle],
  );

  /** Kartın boş alanına tıklama (satış kapalıyken) = ön kayıt. Butonlar kendi onClick'ini kullanır. */
  const preorderCardProps = (plan: SubscriptionPlan) =>
    salesOpen
      ? {}
      : plan !== 'free' && paidClosed
      ? { 'aria-disabled': true, 'data-testid': `paid-closed-card-${plan}`, style: { opacity: 0.7 } }
      : {
          onClick: (e: ReactMouseEvent) => {
            if ((e.target as HTMLElement).closest('button, a, input, label')) return;
            openPreorder(plan);
          },
          role: 'button' as const,
          tabIndex: 0,
          'data-testid': `preorder-card-${plan}`,
          onKeyDown: (e: ReactKeyboardEvent) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPreorder(plan); }
          },
        };

  const handlePaidPlan = useCallback(
    async (plan: SubscriptionPlan) => {
      if (plan === 'free') {
        onSelectPlan('free');
        return;
      }
      if (paidPlanClickAction(plan, salesOpen, Boolean(auth.currentUser)).kind === 'preorder') {
        openPreorder(plan);
        return;
      }
      // Growth mode: paid checkout disabled — do not call Polar/iyzico/PayTR/Stripe
      if (GROWTH_MODE) {
        showBanner(
          t('growth.checkoutDisabled') ||
            L('Üst paketler çok yakında aktif. Şimdilik ücretsiz kullanmaya devam edin.', 'Higher plans are coming very soon. For now, keep using it for free.'),
          'info',
        );
        return;
      }

      if (!isAuthenticated || (!user && !isAdmin)) {
        showBanner(L('Giriş gerekli — ödeme için Google ile oturum açın.', 'Sign-in required — sign in with Google to pay.'), 'error');
        onNeedLogin?.();
        return;
      }

      const authRes = await authHeaders();
      if (!authRes.ok) {
        showBanner(
          'Oturum jetonu alınamadı. Lütfen Google ile tekrar giriş yapın.',
          'error',
        );
        onNeedLogin?.();
        return;
      }

      // Real checkout requires explicit consent (immediate performance → no right of withdrawal)
      if (primary !== 'none' && !legalConsent) {
        showBanner(t('legal.checkoutConsentRequired'), 'error');
        return;
      }

      // 1) Prefer Polar (redirect)
      if (polarConfigured || primary === 'polar') {
        setCheckoutBusy(plan);
        setBanner(null);
        try {
          const res = await fetch(apiUrl('/api/billing/polar/checkout'), {
            method: 'POST',
            credentials: 'include',
            headers: authRes.headers,
            body: JSON.stringify({ plan }),
          });
          const data = await res.json();
          if (data.ok && data.url) {
            showBanner('Polar ödeme sayfasına yönlendiriliyorsunuz…', 'ok');
            window.location.href = data.url;
            return;
          }
          if (!data.ok) {
            showBanner(
              data.message ||
                (data.mode === 'stub'
                  ? 'Ödeme yakında / yapılandırma bekleniyor. Polar yapılandırması eksik.'
                  : 'Polar ödeme başlatılamadı.'),
              data.mode === 'stub' ? 'info' : 'error',
            );
            if (res.status === 401 || data.error === 'login_required' || data.error === 'invalid_token') {
              onNeedLogin?.();
            }
            if (data.mode === 'stub' && !iyzicoConfigured && !paytrConfigured) {
              onSelectPlan(plan);
            }
            // Fall through to next provider if polar stub but others exist
            if (data.mode !== 'stub' || (!iyzicoConfigured && !paytrConfigured && !stripeConfigured)) {
              return;
            }
          }
        } catch (e: any) {
          showBanner(e?.message || 'Polar ödeme servisine ulaşılamadı.', 'error');
          if (!iyzicoConfigured && !paytrConfigured) return;
        } finally {
          setCheckoutBusy(null);
        }
        if (polarConfigured && primary === 'polar' && !iyzicoConfigured && !paytrConfigured) {
          return;
        }
      }

      // 2) iyzico checkout form
      if (iyzicoConfigured || primary === 'iyzico') {
        setCheckoutBusy(plan);
        setBanner(null);
        try {
          const res = await fetch(apiUrl('/api/billing/iyzico/checkout'), {
            method: 'POST',
            credentials: 'include',
            headers: authRes.headers,
            body: JSON.stringify({ plan }),
          });
          const data = await res.json();
          if (data.ok && data.checkoutFormContent) {
            setIyzicoPlan(plan);
            setIyzicoFormHtml(data.checkoutFormContent);
            showBanner('iyzico ödeme formu açıldı. Ödemeyi tamamlayın.', 'ok');
            return;
          }
          if (!data.ok) {
            showBanner(
              data.message ||
                (data.mode === 'stub'
                  ? 'Ödeme yakında / yapılandırma bekleniyor. iyzico yapılandırması eksik.'
                  : 'iyzico ödeme başlatılamadı.'),
              data.mode === 'stub' ? 'info' : 'error',
            );
            if (res.status === 401 || data.error === 'login_required' || data.error === 'invalid_token') {
              onNeedLogin?.();
            }
            if (data.mode === 'stub' && !paytrConfigured) onSelectPlan(plan);
            if (data.mode !== 'stub' || !paytrConfigured) return;
          }
        } catch (e: any) {
          showBanner(e?.message || 'iyzico ödeme servisine ulaşılamadı.', 'error');
          if (!paytrConfigured) return;
        } finally {
          setCheckoutBusy(null);
        }
        if (iyzicoConfigured && primary === 'iyzico' && !paytrConfigured) return;
      }

      // 3) PayTR iframe (legacy fallback — still available when Polar/iyzico unset)
      if (paytrConfigured) {
        setCheckoutBusy(plan);
        setBanner(null);
        try {
          const res = await fetch(apiUrl('/api/billing/paytr/token'), {
            method: 'POST',
            credentials: 'include',
            headers: authRes.headers,
            body: JSON.stringify({ plan }),
          });
          const data = await res.json();
          if (data.ok && (data.iframeUrl || data.token)) {
            const url =
              data.iframeUrl ||
              `https://www.paytr.com/odeme/guvenli/${data.token}`;
            setPaytrPlan(plan);
            setPaytrIframeUrl(url);
            showBanner('PayTR ödeme penceresi açıldı. Ödemeyi tamamlayın.', 'ok');
            return;
          }
          if (!data.ok) {
            showBanner(
              data.message ||
                (data.mode === 'stub'
                  ? 'Ödeme yakında / yapılandırma bekleniyor. PayTR yapılandırması eksik.'
                  : 'PayTR ödeme başlatılamadı.'),
              data.mode === 'stub' ? 'info' : 'error',
            );
            if (res.status === 401 || data.error === 'login_required' || data.error === 'invalid_token') {
              onNeedLogin?.();
            }
            if (data.mode === 'stub') onSelectPlan(plan);
            return;
          }
          showBanner(data.message || 'PayTR ödeme başlatılamadı.', 'error');
        } catch (e: any) {
          showBanner(e?.message || 'PayTR ödeme servisine ulaşılamadı.', 'error');
        } finally {
          setCheckoutBusy(null);
        }
        return;
      }

      // 4) Stripe stub (TR merchants typically cannot open Stripe)
      if (stripeConfigured) {
        setCheckoutBusy(plan);
        setBanner(null);
        try {
          const token = user ? await auth.currentUser?.getIdToken() : undefined;
          if (!token) {
            showBanner(
              isAdmin
                ? 'Stripe için Google (Firebase) girişi gerekli.'
                : 'Oturum jetonu alınamadı. Lütfen tekrar giriş yapın.',
              'error',
            );
            return;
          }
          const res = await fetch(apiUrl('/api/billing/checkout'), {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ plan }),
          });
          const data = await res.json();
          if (data.ok && data.url) {
            window.location.href = data.url;
            return;
          }
          if (data.mode === 'stub' || !data.ok) {
            showBanner(
              data.message ||
                'Ödeme yakında / yapılandırma bekleniyor. Şimdilik demo yükseltme kullanılabilir.',
              'info',
            );
            onSelectPlan(plan);
            return;
          }
          showBanner(data.message || 'Checkout başlatılamadı.', 'error');
        } catch (e: any) {
          showBanner(e?.message || 'Ödeme servisine ulaşılamadı.', 'error');
        } finally {
          setCheckoutBusy(null);
        }
        return;
      }

      showBanner(
        'Ödeme yakında / yapılandırma bekleniyor (Polar / iyzico / PayTR yok). Demo yükseltme uygulanıyor.',
        'info',
      );
      onSelectPlan(plan);
    },
    [
      salesOpen,
      openPreorder,
      polarConfigured,
      iyzicoConfigured,
      paytrConfigured,
      stripeConfigured,
      primary,
      user,
      isAdmin,
      isAuthenticated,
      onSelectPlan,
      onNeedLogin,
      t,
      showBanner,
      authHeaders,
      legalConsent,
    ],
  );

  const providerPayLabel = (price: string, annual: boolean) => {
    const suffix = annual ? `${L('yıllık', 'annual')} ${price}` : price;
    if (primary === 'polar' || polarConfigured) return `${L('Polar ile öde', 'Pay with Polar')} · ${suffix}`;
    if (primary === 'iyzico' || iyzicoConfigured) return `${L('iyzico ile öde', 'Pay with iyzico')} · ${suffix}`;
    if (paytrConfigured) return `${L('PayTR ile öde', 'Pay with PayTR')} · ${suffix}`;
    if (stripeConfigured) {
      return annual
        ? `${t('sub.plan.annual.select')} (${price})`
        : `${t('sub.plan.monthly.select')} (${price})`;
    }
    return annual
      ? `${L('Demo yükseltme (yapılandırma bekleniyor)', 'Demo upgrade (awaiting configuration)')} · ${L('yıllık', 'annual')} ${price}`
      : `${L('Demo yükseltme (yapılandırma bekleniyor)', 'Demo upgrade (awaiting configuration)')} · ${price}`;
  };

  const paidLabel = (isCurrent: boolean, monthly: boolean, price: string) => {
    if (isCurrent) {
      return monthly ? t('sub.plan.monthly.current') : t('sub.plan.annual.current');
    }
    if (GROWTH_MODE) {
      return t('growth.comingSoonBtn');
    }
    return providerPayLabel(price, !monthly);
  };

  const busy = (plan: SubscriptionPlan) => checkoutBusy === plan;

  const expiresHint =
    subscriptionExpiresAt && currentPlan !== 'free'
      ? new Date(subscriptionExpiresAt).toLocaleDateString('tr-TR', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })
      : null;

  return (
    <div className="flex flex-col gap-6 h-full max-w-6xl mx-auto py-8">
      {banner && (
        <div
          role="alert"
          className={
            bannerTone === 'ok'
              ? 'sticky top-0 z-30 text-center text-base font-black text-emerald-950 bg-emerald-100 border-2 border-emerald-500 px-4 py-4 rounded-xl shadow-lg'
              : bannerTone === 'info'
                ? 'sticky top-0 z-30 text-center text-base font-black text-indigo-950 bg-indigo-100 border-2 border-indigo-400 px-4 py-4 rounded-xl shadow-lg'
                : 'sticky top-0 z-30 text-center text-base font-black text-rose-950 bg-rose-200 border-2 border-rose-500 px-4 py-4 rounded-xl shadow-lg animate-pulse'
          }
        >
          {banner}
        </div>
      )}
      <div className="text-center mb-8">
        <h2 className="text-3xl font-black text-gray-900 mb-4 tracking-tight">{t('sub.title')}</h2>
        <p className="text-lg font-medium text-gray-500 max-w-2xl mx-auto">{t('sub.desc')}</p>

        {GROWTH_MODE && (
          <p className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-xl">
            {t('growth.subBanner')}
          </p>
        )}

        <p className="mt-4 max-w-2xl mx-auto text-sm font-semibold text-slate-700 bg-slate-50 border border-slate-200 px-4 py-3 rounded-xl leading-relaxed">
          <strong>{t('sub.autoRenew')}</strong>{' '}
          {language === 'tr' ? <>Aylık paketler <strong>30 günde</strong>, yıllık paketler <strong>365 günde</strong> bir yenilenir; iptal bir sonraki yenilemeyi durdurur, erişim dönem sonuna kadar sürer.</> : <>Monthly plans renew every <strong>30 days</strong>, annual plans every <strong>365 days</strong>; cancelling stops the next renewal and access lasts until the end of the period.</>}
        </p>

        {!GROWTH_MODE && primary !== 'none' && (
          <label className="mt-4 max-w-2xl mx-auto flex items-start gap-3 text-left text-sm text-slate-700 bg-white border border-slate-300 px-4 py-3 rounded-xl cursor-pointer">
            <input
              type="checkbox"
              checked={legalConsent}
              onChange={(e) => setLegalConsent(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0"
              data-testid="checkout-legal-consent"
            />
            <span>
              {t('legal.checkoutConsent')}{' '}
              <a href="/mesafeli-satis" target="_blank" rel="noopener" className="text-blue-600 underline">
                {t('legal.link.distance')}
              </a>
              {' · '}
              <a href="/iade-iptal" target="_blank" rel="noopener" className="text-blue-600 underline">
                {t('legal.link.refund')}
              </a>
              {' · '}
              <a href="/kullanim-kosullari" target="_blank" rel="noopener" className="text-blue-600 underline">
                {t('legal.link.terms')}
              </a>
            </span>
          </label>
        )}

        {expiresHint && (
          <p className="mt-3 text-sm font-bold text-indigo-800 bg-indigo-50 border border-indigo-100 px-4 py-2 rounded-xl inline-block">
            {L(`Mevcut plan erişimi: ${expiresHint} tarihine kadar`, `Current plan access until ${expiresHint}`)}
          </p>
        )}

        {!GROWTH_MODE && statusLoaded && primary === 'none' && (
          <p className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-amber-800 bg-amber-50 border border-amber-200 px-4 py-2 rounded-xl">
            {L('Ödeme yakında / yapılandırma bekleniyor — ücretli planlar şu an demo yükseltme (Polar / iyzico / PayTR yok).', 'Payments coming soon / awaiting configuration — paid plans are currently a demo upgrade (no Polar / iyzico / PayTR).')}
          </p>
        )}
        {!GROWTH_MODE && statusLoaded && primary === 'polar' && (
          <p className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-xl">
            {L('Polar bağlı — ücretli planlar güvenli Polar Checkout ile ödenir.', 'Polar connected — paid plans are paid through secure Polar Checkout.')}
          </p>
        )}
        {!GROWTH_MODE && statusLoaded && primary === 'iyzico' && (
          <p className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-xl">
            {L('iyzico bağlı — ücretli planlar abonelik ödeme formu ile ödenir.', 'iyzico connected — paid plans are paid through the subscription payment form.')}
          </p>
        )}
        {!GROWTH_MODE && statusLoaded && primary === 'paytr' && (
          <p className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-xl">
            {L('PayTR bağlı (yedek) — ücretli planlar güvenli iFrame ile ödenir.', 'PayTR connected (backup) — paid plans are paid through a secure iFrame.')}
          </p>
        )}
        {!GROWTH_MODE && statusLoaded && primary === 'stripe' && (
          <p className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-xl">
            {L('Stripe bağlı (yedek stub) — TR mağazalar için genelde kullanılamaz.', 'Stripe connected (backup stub) — generally unavailable for TR stores.')}
          </p>
        )}
      </div>

      {testPremium && (
        <p data-testid="test-premium-note-sub" className="mb-6 text-center text-sm font-bold text-sky-700">{L('Test süresince premium açık', 'Premium unlocked during testing')}</p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* Ücretsiz Plan */}
        <div className={`bg-white rounded-3xl border ${currentPlan === 'free' ? 'border-indigo-600 shadow-xl ring-1 ring-indigo-600' : 'border-gray-200'} p-8 relative flex flex-col`}>
          {currentPlan === 'free' && (
            <span className="absolute -top-4 left-1/2 -translate-x-1/2 bg-indigo-600 text-white text-xs font-bold uppercase tracking-widest px-4 py-1.5 rounded-full">
              {t('sub.current')}
            </span>
          )}
          <div className="mb-8">
            <h3 className="text-xl font-black text-gray-900 mb-2">{t('sub.free.title')}</h3>
            <div className="flex items-end gap-1">
              <span className="text-4xl font-black text-gray-900">0 TL</span>
              <span className="text-gray-500 font-bold mb-1">{t('sub.month')}</span>
            </div>
            {GROWTH_MODE && (
              <p className="mt-3 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 leading-relaxed">
                {t('growth.free.standardNote')}
              </p>
            )}
          </div>
          
          <ul className="space-y-4 mb-8 flex-1">
            <li className="flex items-start gap-3">
              <Check size={20} className="text-emerald-500 shrink-0 mt-0.5" />
              <span className="text-sm font-bold text-gray-700">{t('sub.free.f1')}</span>
            </li>
            <li className="flex items-start gap-3">
              <Check size={20} className="text-emerald-500 shrink-0 mt-0.5" />
              <span className="text-sm font-bold text-gray-700">{t('sub.free.f2')}</span>
            </li>
            <li className="flex items-start gap-3">
              <Check size={20} className="text-emerald-500 shrink-0 mt-0.5" />
              <span className="text-sm font-bold text-gray-700">{t('sub.free.f3')}</span>
            </li>
            {GROWTH_MODE && (
              <li className="flex items-start gap-3">
                <Check size={20} className="text-emerald-500 shrink-0 mt-0.5" />
                <span className="text-sm font-bold text-emerald-800">{t('growth.free.standardFeature')}</span>
              </li>
            )}
          </ul>

          <button 
            disabled={currentPlan === 'free'}
            onClick={() => onSelectPlan('free')}
            className={`w-full py-3.5 rounded-xl font-bold transition-all ${currentPlan === 'free' ? 'bg-indigo-50 text-indigo-700 cursor-default' : 'bg-gray-100 text-gray-900 hover:bg-gray-200'}`}
          >
            {currentPlan === 'free' ? t('sub.current') : t('sub.select')}
          </button>
        </div>

        {/* Standart Plan */}
        <div {...preorderCardProps('standard')} className={`bg-white rounded-3xl border ${currentPlan === 'standard' || currentPlan === 'standard_annual' ? 'border-amber-500 shadow-xl shadow-amber-100 ring-1 ring-amber-500' : 'border-gray-200'} p-8 relative flex flex-col ${salesOpen ? '' : 'cursor-pointer'}`}>
          {(currentPlan === 'standard' || currentPlan === 'standard_annual') && (
            <span className="absolute -top-4 left-1/2 -translate-x-1/2 bg-amber-500 text-white text-xs font-bold uppercase tracking-widest px-4 py-1.5 rounded-full">
              {t('sub.current')}
            </span>
          )}
          <div className="mb-8">
            <h3 className="text-xl font-black text-gray-900 mb-2 flex items-center gap-2">
              <Star size={20} className="text-amber-500" fill="currentColor" />
              {t('sub.std.title')}
            </h3>
            {GROWTH_MODE ? (
              <div className="flex flex-col gap-2">
                <span className="inline-flex w-fit items-center rounded-full bg-amber-100 text-amber-800 text-[10px] font-black uppercase tracking-widest px-3 py-1">
                  {t('growth.comingSoonBadge')}
                </span>
                <span className="text-3xl font-black text-gray-500">{t('growth.priceHidden')}</span>
                <p className="text-xs font-semibold text-gray-400">{t('growth.priceHint')}</p>
              </div>
            ) : (
              <>
                <div className="flex items-end gap-1">
                  <span className="text-4xl font-black text-gray-900">{priceLabel.standard}</span>
                  <span className="text-gray-500 font-bold mb-1">{L('/ 30 gün', '/ 30 days')}</span>
                </div>
                <p className="text-xs font-semibold text-gray-400 mt-2">{t('sub.autoRenew')}</p>
              </>
            )}
          </div>
          
          <ul className="space-y-4 mb-8 flex-1">
            <li className="flex items-start gap-3">
              <Check size={20} className="text-emerald-500 shrink-0 mt-0.5" />
              <span className="text-sm font-bold text-gray-700">{t('sub.std.f1')}</span>
            </li>
            <li className="flex items-start gap-3">
              <Check size={20} className="text-emerald-500 shrink-0 mt-0.5" />
              <span className="text-sm font-bold text-gray-700">{t('sub.std.f2')}</span>
            </li>
            <li className="flex items-start gap-3">
              <Check size={20} className="text-emerald-500 shrink-0 mt-0.5" />
              <span className="text-sm font-bold text-gray-700">{t('sub.std.f3')}</span>
            </li>
          </ul>

          <div className="flex flex-col gap-3">
            <button 
              disabled={paidClosed || (GROWTH_MODE && salesOpen) || currentPlan === 'standard' || busy('standard')}
              onClick={() => handlePaidPlan('standard')}
              className={`w-full py-3.5 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${currentPlan === 'standard' ? 'bg-amber-100 text-amber-800 cursor-default shadow-inner' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'}`}
            >
              {busy('standard') && <Loader2 size={16} className="animate-spin" />}
              {!paidClosed ? paidLabel(currentPlan === 'standard', true, priceLabel.standard) : <span data-testid="paid-closed-label">{L('Şu an kapalı', 'Currently unavailable')}</span>}
            </button>
            <button 
              disabled={paidClosed || (GROWTH_MODE && salesOpen) || currentPlan === 'standard_annual' || busy('standard_annual')}
              onClick={() => handlePaidPlan('standard_annual')}
              className={`w-full py-3.5 rounded-xl font-bold transition-all relative flex items-center justify-center gap-2 ${currentPlan === 'standard_annual' ? 'bg-amber-50 text-amber-700 cursor-default' : 'bg-amber-500 text-white hover:bg-amber-600 shadow-md shadow-amber-200'}`}
            >
              <div className="absolute -top-3 right-2 bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded shadow-sm">
                {L('365 gün', '365 days')}
              </div>
              {busy('standard_annual') && <Loader2 size={16} className="animate-spin" />}
              {!paidClosed ? paidLabel(currentPlan === 'standard_annual', false, priceLabel.standard_annual) : <span data-testid="paid-closed-label">{L('Şu an kapalı', 'Currently unavailable')}</span>}
            </button>
          </div>
        </div>

        {/* Premium Plan */}
        <div {...preorderCardProps('premium')} className={`bg-gray-900 rounded-3xl border ${currentPlan === 'premium' || currentPlan === 'premium_annual' ? 'border-sky-400 shadow-2xl shadow-sky-900/20 ring-1 ring-sky-400' : 'border-gray-800'} p-8 relative flex flex-col ${salesOpen ? '' : 'cursor-pointer'}`}>
          <span className="absolute -top-4 left-1/2 -translate-x-1/2 bg-sky-500 text-white text-xs font-bold uppercase tracking-widest px-4 py-1.5 rounded-full flex items-center gap-1 shrink-0 whitespace-nowrap">
            <Zap size={14} fill="currentColor" /> {(currentPlan === 'premium' || currentPlan === 'premium_annual') ? t('sub.current') : t('sub.pro.badge')}
          </span>
          
          <div className="mb-8">
            <h3 className="text-xl font-black text-white mb-2 flex items-center gap-2">
              <Crown size={20} className="text-sky-400" fill="currentColor" />
              {t('sub.pro.title')}
            </h3>
            {GROWTH_MODE ? (
              <div className="flex flex-col gap-2">
                <span className="inline-flex w-fit items-center rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-black uppercase tracking-widest px-3 py-1">
                  {t('growth.comingSoonBadge')}
                </span>
                <span className="text-3xl font-black text-gray-400">{t('growth.priceHidden')}</span>
                <p className="text-xs font-semibold text-gray-500">{t('growth.priceHint')}</p>
              </div>
            ) : (
              <>
                <div className="flex items-end gap-1">
                  <span className="text-4xl font-black text-white">{priceLabel.premium}</span>
                  <span className="text-gray-400 font-bold mb-1">{L('/ 30 gün', '/ 30 days')}</span>
                </div>
                <p className="text-xs font-semibold text-gray-500 mt-2">{t('sub.autoRenew')}</p>
              </>
            )}
          </div>
          
          <ul className="space-y-4 mb-8 flex-1">
            <li className="flex items-start gap-3">
              <Check size={20} className="text-sky-400 shrink-0 mt-0.5" />
              <span className="text-sm font-bold text-gray-300">{t('sub.pro.f1')}</span>
            </li>
            <li className="flex items-start gap-3">
              <Check size={20} className="text-sky-400 shrink-0 mt-0.5" />
              <span className="text-sm font-bold text-white">{t('sub.pro.f2')}</span>
            </li>
            <li className="flex items-start gap-3">
              <Check size={20} className="text-sky-400 shrink-0 mt-0.5" />
              <span className="text-sm font-bold text-gray-300">{t('sub.pro.f3')}</span>
            </li>
            <li className="flex items-start gap-3">
              <Check size={20} className="text-sky-400 shrink-0 mt-0.5" />
              <span className="text-sm font-bold text-gray-300">{t('sub.pro.f4')}</span>
            </li>
            <li className="flex items-start gap-3">
              <Check size={20} className="text-sky-400 shrink-0 mt-0.5" />
              <span className="text-sm font-bold text-gray-300">{t('sub.pro.f5')}</span>
            </li>
          </ul>

          <div className="flex flex-col gap-3">
            <button 
              disabled={paidClosed || (GROWTH_MODE && salesOpen) || currentPlan === 'premium' || busy('premium')}
              onClick={() => handlePaidPlan('premium')}
              className={`w-full py-3.5 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${currentPlan === 'premium' ? 'bg-gray-800 text-sky-400 cursor-default shadow-inner' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
            >
              {busy('premium') && <Loader2 size={16} className="animate-spin" />}
              {!paidClosed ? paidLabel(currentPlan === 'premium', true, priceLabel.premium) : <span data-testid="paid-closed-label">{L('Şu an kapalı', 'Currently unavailable')}</span>}
            </button>
            <button 
              disabled={paidClosed || (GROWTH_MODE && salesOpen) || currentPlan === 'premium_annual' || busy('premium_annual')}
              onClick={() => handlePaidPlan('premium_annual')}
              className={`w-full py-3.5 rounded-xl font-bold transition-all relative flex items-center justify-center gap-2 ${currentPlan === 'premium_annual' ? 'bg-gray-800 text-sky-400 cursor-default' : 'bg-sky-500 text-white hover:bg-sky-600 shadow-md shadow-sky-500/20'}`}
            >
              <div className="absolute -top-3 right-2 bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded shadow-sm">
                {L('365 gün', '365 days')}
              </div>
              {busy('premium_annual') && <Loader2 size={16} className="animate-spin" />}
              {!paidClosed ? paidLabel(currentPlan === 'premium_annual', false, priceLabel.premium_annual) : <span data-testid="paid-closed-label">{L('Şu an kapalı', 'Currently unavailable')}</span>}
            </button>
          </div>
        </div>
      </div>

      {/* PayTR iFrame modal */}
      {paytrIframeUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="PayTR ödeme"
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div>
                <h3 className="font-black text-gray-900">PayTR ile öde</h3>
                <p className="text-xs font-semibold text-gray-500">
                  {paytrPlan ? `Plan: ${paytrPlan}` : 'Güvenli ödeme formu'} — tek çekim; tamamlayınca bu pencereyi kapatabilirsiniz.
                </p>
              </div>
              <button
                type="button"
                onClick={closePaytrModal}
                className="p-2 rounded-lg hover:bg-gray-100 text-gray-600"
                aria-label="Kapat"
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 min-h-[480px] bg-gray-50">
              <iframe
                src={paytrIframeUrl}
                title="PayTR Ödeme"
                className="w-full h-[480px] border-0"
                frameBorder={0}
                scrolling="no"
                allow="payment *"
              />
            </div>
            <div className="px-5 py-3 border-t border-gray-100 text-xs text-gray-500 font-medium flex justify-between gap-3">
              <span>Ödeme sonrası plan bildirim URL ile güncellenir (tek çekim, otomatik yenileme yok).</span>
              <button
                type="button"
                onClick={closePaytrModal}
                className="font-bold text-indigo-700 hover:underline"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* iyzico checkout form modal */}
      {iyzicoFormHtml && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="iyzico ödeme"
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div>
                <h3 className="font-black text-gray-900">iyzico ile öde</h3>
                <p className="text-xs font-semibold text-gray-500">
                  {iyzicoPlan ? `Plan: ${iyzicoPlan}` : 'Güvenli abonelik formu'} — tek çekim erişim; tamamlayınca bu pencereyi kapatabilirsiniz.
                </p>
              </div>
              <button
                type="button"
                onClick={closeIyzicoModal}
                className="p-2 rounded-lg hover:bg-gray-100 text-gray-600"
                aria-label="Kapat"
              >
                <X size={20} />
              </button>
            </div>
            <div
              className="flex-1 min-h-[480px] bg-gray-50 overflow-auto p-4"
              dangerouslySetInnerHTML={{ __html: iyzicoFormHtml }}
            />
            <div className="px-5 py-3 border-t border-gray-100 text-xs text-gray-500 font-medium flex justify-between gap-3">
              <span>Ödeme sonrası plan callback ile güncellenir (ilk başarı = tek çekim erişim; recurring yenileme TODO).</span>
              <button
                type="button"
                onClick={closeIyzicoModal}
                className="font-bold text-indigo-700 hover:underline"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}
      {preorderPlan && (
        <PreorderModal plan={preorderPlan} onClose={() => { setPreorderPlan(null); try { sessionStorage.removeItem(PREORDER_PENDING_KEY); } catch { /* ignore */ } }} />
      )}
    </div>
  );
}
