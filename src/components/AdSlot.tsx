import { useEffect, useState } from 'react';
import { SubscriptionPlan } from '../types';
import {
  getAdSenseConfig,
  pushAdSense,
  slotForVariant,
  resolveAdRender,
  isAdPreviewMode,
  type AdSenseConfig,
  type AdSenseVariant,
} from '../lib/adsense';
import { isNativeApp } from '../lib/native/admob';

interface Props {
  /** Free-tier only; paid plans hide ads. Landing guests: pass 'free'. */
  subscriptionPlan: SubscriptionPlan;
  /** Admins never see ads. */
  isAdmin?: boolean;
  variant?: AdSenseVariant;
  className?: string;
  /** Kept for API compatibility (no upsell chrome is rendered any more). */
  onUpgrade?: () => void;
  theme?: 'light' | 'dark';
}

/**
 * AdSense slot. Renders NOTHING (no placeholder, no reserved space) unless:
 * free/guest user, not admin, and client id + slot id configured.
 */
export function AdSlot({
  subscriptionPlan,
  isAdmin = false,
  variant = 'banner',
  className = '',
  theme = 'light',
}: Props) {
  // AdSense is not allowed inside app WebViews; the native app uses AdMob instead.
  const native = isNativeApp();
  const eligible = !native && !isAdmin && subscriptionPlan === 'free';
  const [cfg, setCfg] = useState<AdSenseConfig | null>(null);

  useEffect(() => {
    if (!eligible) return;
    let cancelled = false;
    getAdSenseConfig().then((c) => {
      if (!cancelled) setCfg(c);
    });
    return () => {
      cancelled = true;
    };
  }, [eligible]);

  const preview = isAdPreviewMode();
  const mode = resolveAdRender({ plan: subscriptionPlan, isAdmin, cfg, variant, preview });
  const slot = cfg ? slotForVariant(cfg, variant) : '';

  useEffect(() => {
    if (native || mode !== 'real' || !cfg?.clientId) return;
    void pushAdSense(cfg.clientId);
  }, [mode, cfg?.clientId, slot, variant]);

  if (native || mode === 'none' || !cfg) return null;

  const isDark = theme === 'dark';
  const wrap = `w-full max-w-full min-w-0 overflow-hidden ${className}`;

  if (mode === 'preview') {
    return (
      <aside
        role="complementary"
        aria-label="Reklam"
        data-ad-variant={variant}
        className={`${wrap} rounded-xl border border-dashed ${
          isDark ? 'border-white/20 text-slate-300' : 'border-amber-400 text-amber-800 bg-amber-50'
        } flex items-center justify-center text-xs font-bold ${
          variant === 'inline' ? 'h-[100px]' : 'h-[90px] sm:h-[90px]'
        }`}
      >
        AD PREVIEW · {variant} · slot {slot}
      </aside>
    );
  }

  return (
    <aside role="complementary" aria-label="Reklam" data-ad-variant={variant} className={wrap}>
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
