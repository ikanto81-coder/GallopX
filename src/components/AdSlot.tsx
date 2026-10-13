import { useEffect, useState } from 'react';
import { Megaphone, Crown } from 'lucide-react';
import { SubscriptionPlan } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  getAdSenseConfig,
  canRenderAdSense,
  pushAdSense,
  slotForVariant,
  type AdSenseConfig,
  type AdSenseVariant,
} from '../lib/adsense';
import { isNativeApp } from '../lib/native/admob';

interface Props {
  /** Free-tier only; premium/standard/lifetime hide ads. Landing guests: pass 'free'. */
  subscriptionPlan: SubscriptionPlan;
  /** Optional compact banner variant */
  variant?: AdSenseVariant;
  className?: string;
  onUpgrade?: () => void;
  /** Landing (dark) vs in-app (light) placeholder chrome */
  theme?: 'light' | 'dark';
}

/**
 * Free-tier ads — real AdSense when client id + slot id are set; else tasteful placeholder.
 * Does not show for paid plans. Growth mode does NOT hide ads for free users.
 */
export function AdSlot({
  subscriptionPlan,
  variant = 'banner',
  className = '',
  onUpgrade,
  theme = 'light',
}: Props) {
  const { t } = useLanguage();
  // AdSense is not allowed inside app WebViews; the native app uses AdMob instead.
  const showAds = subscriptionPlan === 'free' && !isNativeApp();
  const isInline = variant === 'inline';
  const isDark = theme === 'dark';

  const [cfg, setCfg] = useState<AdSenseConfig | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!showAds) return;
    let cancelled = false;
    getAdSenseConfig().then((c) => {
      if (!cancelled) {
        setCfg(c);
        setReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [showAds]);

  const useReal = showAds && ready && canRenderAdSense(cfg, variant);
  const slot = cfg ? slotForVariant(cfg, variant) : '';

  useEffect(() => {
    if (!useReal || !cfg?.clientId) return;
    void pushAdSense(cfg.clientId);
  }, [useReal, cfg?.clientId, slot, variant]);

  if (!showAds) return null;

  // Avoid flash of placeholder → real: wait for config resolve when build env empty
  if (!ready) {
    return (
      <aside
        role="complementary"
        aria-label="Reklam alanı"
        aria-hidden="true"
        className={`rounded-2xl ${isInline ? 'min-h-[72px]' : 'min-h-[88px]'} ${className}`}
      />
    );
  }

  if (useReal && cfg) {
    return (
      <aside
        role="complementary"
        aria-label="Reklam alanı"
        className={`relative overflow-hidden rounded-2xl border ${
          isDark
            ? 'border-white/10 bg-white/5'
            : 'border-dashed border-amber-300/80 bg-white'
        } ${isInline ? 'px-2 py-2' : 'px-3 py-3'} shadow-sm ${className}`}
      >
        <ins
          className="adsbygoogle"
          style={{ display: 'block' }}
          data-ad-client={cfg.clientId}
          data-ad-slot={slot}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </aside>
    );
  }

  // Placeholder (no client / no slot yet)
  if (isDark) {
    return (
      <aside
        role="complementary"
        aria-label="Reklam alanı"
        className={`relative overflow-hidden rounded-2xl border border-dashed border-white/15 bg-white/[0.04] ${
          isInline ? 'px-4 py-3' : 'px-5 py-4'
        } ${className}`}
      >
        <div className="flex items-center gap-3 justify-center sm:justify-start">
          <div className="shrink-0 w-9 h-9 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-slate-300">
            <Megaphone size={16} />
          </div>
          <div className="min-w-0 text-center sm:text-left">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Sponsor
            </span>
            <p className="text-xs text-slate-500 mt-0.5">
              Ücretsiz / misafir görüntüleme — reklam alanı (AdSense onay sonrası aktif)
            </p>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside
      role="complementary"
      aria-label="Reklam alanı"
      className={`relative overflow-hidden rounded-2xl border border-dashed border-amber-300/80 bg-gradient-to-r from-amber-50 via-white to-indigo-50 ${
        isInline ? 'px-4 py-3' : 'px-5 py-4'
      } shadow-sm ${className}`}
    >
      <div className="flex items-center gap-3">
        <div className="shrink-0 w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700">
          <Megaphone size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-black uppercase tracking-widest text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md">
              Reklam alanı
            </span>
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
              Sponsor slot
            </span>
          </div>
          <p className={`text-sm font-semibold text-gray-700 ${isInline ? 'mt-0.5' : 'mt-1'}`}>
            Ücretsiz planda gösterilir. Premium / Standart abonelikte gizlenir.
          </p>
          {onUpgrade && (
            <button
              type="button"
              onClick={onUpgrade}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-black text-indigo-700 hover:text-indigo-900 transition"
            >
              <Crown size={12} className="text-amber-500" />
              {t('premium.upsell.cta')}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
