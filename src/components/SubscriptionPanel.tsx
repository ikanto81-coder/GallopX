import { useEffect, useState, useCallback, useMemo } from 'react';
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

interface Props {
  currentPlan: SubscriptionPlan;
  onSelectPlan: (plan: SubscriptionPlan) => void;
}

interface BillingStatus {
  configured?: boolean;
  paytrConfigured?: boolean;
  stripeConfigured?: boolean;
  primary?: 'paytr' | 'stripe' | 'none';
  webhookConfigured?: boolean;
  prices?: Record<string, boolean>;
  paytr?: {
    configured?: boolean;
    amounts?: Partial<Record<PaidPlan, number>>;
  };
}

export function SubscriptionPanel({ currentPlan, onSelectPlan }: Props) {
  const { t } = useLanguage();
  const { user, subscriptionExpiresAt } = useAuth();
  const [paytrConfigured, setPaytrConfigured] = useState(false);
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState<SubscriptionPlan | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [paytrIframeUrl, setPaytrIframeUrl] = useState<string | null>(null);
  const [paytrPlan, setPaytrPlan] = useState<SubscriptionPlan | null>(null);
  const [tryAmounts, setTryAmounts] = useState<Record<PaidPlan, number>>({
    ...DEFAULT_TRY_AMOUNTS,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/billing/status');
        const data = (await res.json()) as BillingStatus;
        if (!cancelled) {
          const paytr = Boolean(data.paytrConfigured);
          const stripe = Boolean(data.stripeConfigured ?? data.configured);
          setPaytrConfigured(paytr);
          setStripeConfigured(stripe);
          const amounts = data.paytr?.amounts;
          if (amounts) {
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
              lifetime: tryFromKurus(amounts.lifetime, DEFAULT_TRY_AMOUNTS.lifetime),
            });
          }
          setStatusLoaded(true);
        }
      } catch {
        if (!cancelled) {
          setPaytrConfigured(false);
          setStripeConfigured(false);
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
      lifetime: formatTryAmount(tryAmounts.lifetime),
    }),
    [tryAmounts],
  );

  const closePaytrModal = useCallback(() => {
    setPaytrIframeUrl(null);
    setPaytrPlan(null);
  }, []);

  const handlePaidPlan = useCallback(
    async (plan: SubscriptionPlan) => {
      if (plan === 'free') {
        onSelectPlan('free');
        return;
      }

      // Prefer PayTR when configured
      if (paytrConfigured) {
        if (!user) {
          setBanner('Ödeme için giriş yapmanız gerekiyor. Lütfen oturum açın.');
          return;
        }
        setCheckoutBusy(plan);
        setBanner(null);
        try {
          const token = await auth.currentUser?.getIdToken();
          if (!token) {
            setBanner('Oturum jetonu alınamadı. Lütfen tekrar giriş yapın.');
            return;
          }
          const res = await fetch('/api/billing/paytr/token', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ plan }),
          });
          const data = await res.json();
          if (data.ok && (data.iframeUrl || data.token)) {
            const url =
              data.iframeUrl ||
              `https://www.paytr.com/odeme/guvenli/${data.token}`;
            setPaytrPlan(plan);
            setPaytrIframeUrl(url);
            setBanner('PayTR ödeme penceresi açıldı. Ödemeyi tamamlayın.');
            return;
          }
          if (data.mode === 'stub' || !data.ok) {
            setBanner(
              data.message ||
                'Ödeme yakında / yapılandırma bekleniyor. PayTR yapılandırması eksik.',
            );
            onSelectPlan(plan);
            return;
          }
          setBanner(data.message || 'PayTR ödeme başlatılamadı.');
        } catch (e: any) {
          setBanner(e?.message || 'PayTR ödeme servisine ulaşılamadı.');
        } finally {
          setCheckoutBusy(null);
        }
        return;
      }

      // Else Stripe checkout
      if (stripeConfigured) {
        if (!user) {
          setBanner('Ödeme için giriş yapmanız gerekiyor. Lütfen oturum açın.');
          return;
        }
        setCheckoutBusy(plan);
        setBanner(null);
        try {
          const token = await auth.currentUser?.getIdToken();
          if (!token) {
            setBanner('Oturum jetonu alınamadı. Lütfen tekrar giriş yapın.');
            return;
          }
          const res = await fetch('/api/billing/checkout', {
            method: 'POST',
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
            setBanner(
              data.message ||
                'Ödeme yakında / yapılandırma bekleniyor. Şimdilik demo yükseltme kullanılabilir.',
            );
            onSelectPlan(plan);
            return;
          }
          setBanner(data.message || 'Checkout başlatılamadı.');
        } catch (e: any) {
          setBanner(e?.message || 'Ödeme servisine ulaşılamadı.');
        } finally {
          setCheckoutBusy(null);
        }
        return;
      }

      // Neither → demo upgrade stub
      setBanner(
        'Ödeme yakında / yapılandırma bekleniyor (PayTR / Stripe yok). Demo yükseltme uygulanıyor.',
      );
      onSelectPlan(plan);
    },
    [paytrConfigured, stripeConfigured, user, onSelectPlan],
  );

  const paidLabel = (isCurrent: boolean, monthly: boolean, price: string) => {
    if (isCurrent) {
      return monthly ? t('sub.plan.monthly.current') : t('sub.plan.annual.current');
    }
    if (paytrConfigured) {
      return monthly
        ? `PayTR ile öde · ${price}`
        : `PayTR ile öde · yıllık ${price}`;
    }
    if (stripeConfigured) {
      return monthly
        ? `${t('sub.plan.monthly.select')} (${price})`
        : `${t('sub.plan.annual.select')} (${price})`;
    }
    return monthly
      ? `Demo yükseltme (yapılandırma bekleniyor) · ${price}`
      : `Demo yükseltme (yapılandırma bekleniyor) · yıllık ${price}`;
  };

  const busy = (plan: SubscriptionPlan) => checkoutBusy === plan;

  const expiresHint =
    subscriptionExpiresAt && currentPlan !== 'free' && currentPlan !== 'lifetime'
      ? new Date(subscriptionExpiresAt).toLocaleDateString('tr-TR', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })
      : null;

  return (
    <div className="flex flex-col gap-6 h-full max-w-6xl mx-auto py-8">
      <div className="text-center mb-8">
        <h2 className="text-3xl font-black text-gray-900 mb-4 tracking-tight">{t('sub.title')}</h2>
        <p className="text-lg font-medium text-gray-500 max-w-2xl mx-auto">{t('sub.desc')}</p>

        <p className="mt-4 max-w-2xl mx-auto text-sm font-semibold text-slate-700 bg-slate-50 border border-slate-200 px-4 py-3 rounded-xl leading-relaxed">
          Ücretli planlar <strong>tek çekim</strong>dir: aylık paketlerde{' '}
          <strong>30 gün</strong>, yıllık paketlerde <strong>365 gün</strong> erişim.
          PayTR Abonelik yetkisi gelene kadar <strong>otomatik yenileme yoktur</strong>;
          süre bitince plan ücretsiz olur ve yeniden ödeme gerekir. Ömür boyu plan süresizdir.
        </p>

        {expiresHint && (
          <p className="mt-3 text-sm font-bold text-indigo-800 bg-indigo-50 border border-indigo-100 px-4 py-2 rounded-xl inline-block">
            Mevcut plan erişimi: {expiresHint} tarihine kadar
          </p>
        )}

        {statusLoaded && !paytrConfigured && !stripeConfigured && (
          <p className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-amber-800 bg-amber-50 border border-amber-200 px-4 py-2 rounded-xl">
            Ödeme yakında / yapılandırma bekleniyor — ücretli planlar şu an demo yükseltme (PayTR / Stripe yok).
          </p>
        )}
        {statusLoaded && paytrConfigured && (
          <p className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-xl">
            PayTR bağlı — ücretli planlar güvenli iFrame ile ödenir (PayTR ile öde).
          </p>
        )}
        {statusLoaded && !paytrConfigured && stripeConfigured && (
          <p className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-xl">
            Stripe bağlı (yedek) — ücretli planlar güvenli Checkout ile açılır.
          </p>
        )}
        {banner && (
          <p className="mt-3 text-sm font-semibold text-indigo-800 bg-indigo-50 border border-indigo-100 px-4 py-2 rounded-xl max-w-xl mx-auto">
            {banner}
          </p>
        )}
      </div>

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
        <div className={`bg-white rounded-3xl border ${currentPlan === 'standard' || currentPlan === 'standard_annual' ? 'border-amber-500 shadow-xl shadow-amber-100 ring-1 ring-amber-500' : 'border-gray-200'} p-8 relative flex flex-col`}>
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
            <div className="flex items-end gap-1">
              <span className="text-4xl font-black text-gray-900">{priceLabel.standard}</span>
              <span className="text-gray-500 font-bold mb-1">/ 30 gün</span>
            </div>
            <p className="text-xs font-semibold text-gray-400 mt-2">Tek çekim · otomatik yenileme yok</p>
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
              disabled={currentPlan === 'standard' || busy('standard')}
              onClick={() => handlePaidPlan('standard')}
              className={`w-full py-3.5 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${currentPlan === 'standard' ? 'bg-amber-100 text-amber-800 cursor-default shadow-inner' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'}`}
            >
              {busy('standard') && <Loader2 size={16} className="animate-spin" />}
              {paidLabel(currentPlan === 'standard', true, priceLabel.standard)}
            </button>
            <button 
              disabled={currentPlan === 'standard_annual' || busy('standard_annual')}
              onClick={() => handlePaidPlan('standard_annual')}
              className={`w-full py-3.5 rounded-xl font-bold transition-all relative flex items-center justify-center gap-2 ${currentPlan === 'standard_annual' ? 'bg-amber-50 text-amber-700 cursor-default' : 'bg-amber-500 text-white hover:bg-amber-600 shadow-md shadow-amber-200'}`}
            >
              <div className="absolute -top-3 right-2 bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded shadow-sm">
                365 gün
              </div>
              {busy('standard_annual') && <Loader2 size={16} className="animate-spin" />}
              {paidLabel(currentPlan === 'standard_annual', false, priceLabel.standard_annual)}
            </button>
          </div>
        </div>

        {/* Premium Plan */}
        <div className={`bg-gray-900 rounded-3xl border ${currentPlan === 'premium' || currentPlan === 'premium_annual' ? 'border-sky-400 shadow-2xl shadow-sky-900/20 ring-1 ring-sky-400' : 'border-gray-800'} p-8 relative flex flex-col`}>
          <span className="absolute -top-4 left-1/2 -translate-x-1/2 bg-sky-500 text-white text-xs font-bold uppercase tracking-widest px-4 py-1.5 rounded-full flex items-center gap-1 shrink-0 whitespace-nowrap">
            <Zap size={14} fill="currentColor" /> {(currentPlan === 'premium' || currentPlan === 'premium_annual') ? t('sub.current') : t('sub.pro.badge')}
          </span>
          
          <div className="mb-8">
            <h3 className="text-xl font-black text-white mb-2 flex items-center gap-2">
              <Crown size={20} className="text-sky-400" fill="currentColor" />
              {t('sub.pro.title')}
            </h3>
            <div className="flex items-end gap-1">
              <span className="text-4xl font-black text-white">{priceLabel.premium}</span>
              <span className="text-gray-400 font-bold mb-1">/ 30 gün</span>
            </div>
            <p className="text-xs font-semibold text-gray-500 mt-2">Tek çekim · otomatik yenileme yok</p>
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
              disabled={currentPlan === 'premium' || busy('premium')}
              onClick={() => handlePaidPlan('premium')}
              className={`w-full py-3.5 rounded-xl font-bold transition-all flex items-center justify-center gap-2 ${currentPlan === 'premium' ? 'bg-gray-800 text-sky-400 cursor-default shadow-inner' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
            >
              {busy('premium') && <Loader2 size={16} className="animate-spin" />}
              {paidLabel(currentPlan === 'premium', true, priceLabel.premium)}
            </button>
            <button 
              disabled={currentPlan === 'premium_annual' || busy('premium_annual')}
              onClick={() => handlePaidPlan('premium_annual')}
              className={`w-full py-3.5 rounded-xl font-bold transition-all relative flex items-center justify-center gap-2 ${currentPlan === 'premium_annual' ? 'bg-gray-800 text-sky-400 cursor-default' : 'bg-sky-500 text-white hover:bg-sky-600 shadow-md shadow-sky-500/20'}`}
            >
              <div className="absolute -top-3 right-2 bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded shadow-sm">
                365 gün
              </div>
              {busy('premium_annual') && <Loader2 size={16} className="animate-spin" />}
              {paidLabel(currentPlan === 'premium_annual', false, priceLabel.premium_annual)}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-8 bg-gradient-to-r from-indigo-900 to-purple-900 rounded-3xl p-8 lg:p-10 text-white flex flex-col md:flex-row items-center justify-between gap-8 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10">
          <Infinity size={120} />
        </div>
        <div className="relative z-10">
          <span className="text-indigo-300 font-bold uppercase tracking-widest text-xs mb-2 block">{t('sub.lifetime.badge')}</span>
          <h3 className="text-2xl font-black mb-2 flex items-center gap-2">
            {t('sub.lifetime.title')}
          </h3>
          <p className="text-indigo-200 font-medium max-w-lg mb-5">
            {t('sub.lifetime.desc')} Tek çekim · süre bitmez · otomatik yenileme yok.
          </p>
          <div className="inline-flex items-center gap-2 bg-indigo-800/50 px-4 py-2 rounded-lg border border-indigo-700/50 text-indigo-100 font-bold text-sm shadow-inner">
            <span className="text-amber-400">{t('sub.gift.api')}</span> {t('sub.gift.6months')}
          </div>
        </div>
        <div className="flex flex-col items-center md:items-end gap-4 relative z-10 shrink-0">
          <div className="text-4xl font-black">
            {priceLabel.lifetime}{' '}
            <span className="text-lg text-indigo-300 font-bold">{t('sub.lifetime.price')}</span>
          </div>
          <button 
            disabled={currentPlan === 'lifetime' || busy('lifetime')}
            onClick={() => handlePaidPlan('lifetime')}
            className={`px-8 py-4 rounded-xl font-black transition shadow-lg w-full md:w-auto flex items-center justify-center gap-2 ${currentPlan === 'lifetime' ? 'bg-indigo-800 text-white cursor-default' : 'bg-white text-indigo-900 hover:bg-indigo-50'}`}
          >
            {busy('lifetime') && <Loader2 size={16} className="animate-spin" />}
            {currentPlan === 'lifetime'
              ? t('sub.current')
              : paytrConfigured
                ? `PayTR ile öde · ${priceLabel.lifetime}`
                : stripeConfigured
                  ? t('sub.lifetime.btn')
                  : 'Demo yükseltme (yapılandırma bekleniyor)'}
          </button>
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
    </div>
  );
}
