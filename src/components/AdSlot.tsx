import { useEffect, useState } from 'react';
import { SubscriptionPlan } from '../types';
import { pickAd, resolveCountry, type AdDecision } from '../lib/affiliate-geo';
import { allOffers, type Category } from '../lib/affiliate-offers';
import { apiUrl } from '../lib/api';

export type AdSlotVariant = 'banner' | 'inline' | 'top' | 'bottom';
interface Props {
  /** Free-tier only; paid plans (Standart/Premium) and admins never see it. */
  subscriptionPlan: SubscriptionPlan;
  isAdmin?: boolean;
  variant?: AdSlotVariant;
  className?: string;
  onUpgrade?: () => void;
  theme?: 'light' | 'dark';
  /** optional category filter: binicilik | durbun | otel | ulasim */
  category?: Category;
  /** test hook */
  countryOverride?: string;
}
let geoP: Promise<string | null> | null = null;
let cfgP: Promise<Record<string, string>> | null = null;
function partnerUrls(): Promise<Record<string, string>> {
  if (!cfgP) cfgP = fetch(apiUrl('/api/affiliate-config')).then((r) => (r.ok ? r.json() : {})).then((j: any) => j?.partners || {}).catch(() => ({}));
  return cfgP;
}
function ipCountry(): Promise<string | null> {
  if (!geoP) geoP = fetch(apiUrl('/api/geo')).then((r) => (r.ok ? r.json() : null)).then((j) => j?.country || null).catch(() => null);
  return geoP;
}
/** Ad slot → geo-targeted affiliate (product/service) link. No AdSense/AdMob. Hidden when no real affiliate offer fits the region. */
export function AdSlot({ subscriptionPlan, isAdmin = false, variant = 'banner', className = '', theme = 'light', countryOverride, category }: Props) {
  const eligible = !isAdmin && subscriptionPlan === 'free';
  const [d, setD] = useState<AdDecision | null>(null);
  useEffect(() => {
    if (!eligible) return; let off = false;
    const loc = typeof navigator !== 'undefined' ? navigator.language : null;
    Promise.all([countryOverride ? Promise.resolve(countryOverride) : ipCountry(), partnerUrls()]).then(([ip, urls]) => { if (off) return; const offers = allOffers(urls).filter((o) => !category || o.category === category); setD(pickAd(offers, resolveCountry({ ipCountry: ip, locale: loc }), 'web')); });
    return () => { off = true; };
  }, [eligible, countryOverride, category]);
  if (!eligible || !d || d.kind !== 'affiliate') return null;
  const dark = theme === 'dark';
  return (
    <aside role="complementary" aria-label="Reklam / Affiliate" data-ad-variant={variant} data-testid="affiliate-slot" className={`w-full max-w-full min-w-0 overflow-hidden ${className}`}>
      <a href={d.offer.url} target="_blank" rel="sponsored nofollow noopener" data-offer={d.offer.id}
        className={`flex items-center justify-between gap-3 rounded-xl border px-4 ${variant === 'inline' ? 'py-4' : 'py-3'} text-sm font-bold ${dark ? 'border-white/20 text-slate-100 hover:bg-white/5' : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50'}`}>
        <span className="truncate">{d.offer.label}</span>
        <span className={`shrink-0 text-[10px] font-black uppercase tracking-wide ${dark ? 'text-slate-400' : 'text-gray-500'}`}>Reklam / Affiliate</span>
      </a>
    </aside>
  );
}
