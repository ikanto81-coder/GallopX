import { useEffect, useState } from 'react';
import { SubscriptionPlan } from '../types';
import { resolveCountry } from '../lib/affiliate-geo';
import { allOffers, AMAZON_OFFERS, HOUSE_ADS, type Category, type Offer } from '../lib/affiliate-offers';
import { apiUrl } from '../lib/api';
import { useLanguage } from '../context/LanguageContext';
import { adL } from '../i18n/values';

export type AdSlotVariant = 'banner' | 'inline' | 'top' | 'bottom';
interface Props {
  /** Fixed banner/affiliate slot: shown to every plan incl. Standart/Premium and admins (Ismail rule 2026-10-21). Only interstitial/rewarded formats are hidden for paid plans; GallopX has none. */
  subscriptionPlan: SubscriptionPlan;
  isAdmin?: boolean;
  variant?: AdSlotVariant;
  className?: string;
  onUpgrade?: () => void;
  theme?: 'light' | 'dark';
  /** optional category filter: binicilik | durbun | otel | ulasim | ekosistem */
  category?: Category;
  /** test hook */
  countryOverride?: string;
}

let geoP: Promise<string | null> | null = null;
let cfgP: Promise<Record<string, string>> | null = null;

function partnerUrls(): Promise<Record<string, string>> {
  if (!cfgP)
    cfgP = fetch(apiUrl('/api/affiliate-config'))
      .then((r) => (r.ok ? r.json() : {}))
      .then((j: any) => j?.partners || {})
      .catch(() => ({}));
  return cfgP;
}

function ipCountry(): Promise<string | null> {
  if (!geoP)
    geoP = fetch(apiUrl('/api/geo'))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j?.country || null)
      .catch(() => null);
  return geoP;
}

function selectInitialPair(variant: AdSlotVariant, country: string, urls: Record<string, string>, category?: Category): { amazon: Offer; house: Offer } {
  const pool = allOffers(urls).filter((o) => !category || o.category === category);
  const azPool = pool.filter((o) => !o.isHouseAd && (o.countries.includes(country) || o.countries.includes('*')));
  const housePool = pool.filter((o) => o.isHouseAd);

  const vSeed = variant === 'top' ? 0 : variant === 'inline' ? 1 : variant === 'bottom' ? 2 : 3;
  const azList = azPool.length ? azPool : AMAZON_OFFERS;
  const hList = housePool.length ? housePool : HOUSE_ADS;

  return {
    amazon: azList[vSeed % azList.length],
    house: hList[vSeed % hList.length],
  };
}

/**
 * Ad slot → geo-targeted Amazon Associates (tag=cairakuzey-20) + Ismail's own Ecosystem Projects (House Ads).
 * No AdSense/AdMob. Strictly blocks competitor tipster & betting domains. Shown to ALL plans.
 */
export function AdSlot({
  subscriptionPlan,
  isAdmin = false,
  variant = 'banner',
  className = '',
  theme = 'light',
  countryOverride,
  category,
}: Props) {
  const { language } = useLanguage();
  void subscriptionPlan;
  void isAdmin;
  const eligible = true;
  const [country, setCountry] = useState<string>('TR');
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [tick, setTick] = useState<number>(0);

  useEffect(() => {
    if (!eligible) return;
    let off = false;
    const loc = typeof navigator !== 'undefined' ? navigator.language : null;
    Promise.all([countryOverride ? Promise.resolve(countryOverride) : ipCountry(), partnerUrls()]).then(([ip, pUrls]) => {
      if (off) return;
      setCountry(resolveCountry({ ipCountry: ip, locale: loc }));
      setUrls(pUrls);
    });
    return () => {
      off = true;
    };
  }, [eligible, countryOverride, category]);

  useEffect(() => {
    const timer = setInterval(() => {
      setTick((t) => t + 1);
    }, 12000);
    return () => clearInterval(timer);
  }, []);

  if (!eligible) return null;

  const pool = allOffers(urls).filter((o) => !category || o.category === category);
  const azLocal = pool.filter((o) => !o.isHouseAd && o.countries.includes(country));
  const azGlobal = pool.filter((o) => !o.isHouseAd && o.countries.includes('*'));
  const azPool = [...azLocal, ...azGlobal];
  const azList = azPool.length ? azPool : AMAZON_OFFERS;
  const hList = HOUSE_ADS;

  const vSeed = variant === 'top' ? 0 : variant === 'inline' ? 1 : variant === 'bottom' ? 2 : 3;
  const azOffer = azList[(vSeed + tick) % azList.length] || selectInitialPair(variant, country, urls, category).amazon;
  // No house ad left (projects can be shut down): show only the affiliate card, never an empty frame.
  const houseOffer: Offer | null = hList.length ? (hList[(vSeed + tick) % hList.length] || selectInitialPair(variant, country, urls, category).house || null) : null;

  const dark = theme === 'dark';

  return (
    <aside
      role="complementary"
      aria-label={adL('Reklam / Affiliate', language)}
      data-ad-variant={variant}
      data-testid="affiliate-slot"
      className={`w-full max-w-full min-w-0 overflow-hidden ${className}`}
    >
      <div className={`grid grid-cols-1 ${houseOffer ? 'lg:grid-cols-2' : ''} gap-3`}>
        {/* Card 1: Amazon Associates (cairakuzey-20) Affiliate Card */}
        <a
          href={azOffer.url}
          target="_blank"
          rel="sponsored nofollow noopener"
          data-offer={azOffer.id}
          className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border px-4 ${
            variant === 'inline' ? 'py-3.5' : 'py-3'
          } transition-all ${
            dark
              ? 'border-amber-500/30 bg-slate-900/80 text-slate-100 hover:border-amber-400/60 hover:bg-slate-900'
              : 'border-amber-200/90 bg-gradient-to-r from-amber-50/70 via-white to-white text-gray-800 hover:border-amber-300 shadow-sm'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-0.5">
              <span
                className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                  dark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {adL('Reklam / Affiliate', language)}
              </span>
              <span className={`text-[11px] font-semibold truncate ${dark ? 'text-slate-400' : 'text-gray-500'}`}>
                {azOffer.brand || 'Amazon Associates'} · {language === 'tr' ? '#reklam' : '#ad'}
              </span>
            </div>
            <p className="text-sm font-extrabold truncate">{adL(azOffer.label, language)}</p>
            {azOffer.subtitle && (
              <p className={`text-xs truncate mt-0.5 ${dark ? 'text-slate-300' : 'text-gray-600'}`}>{adL(azOffer.subtitle, language)}</p>
            )}
          </div>
          <span
            className={`shrink-0 inline-flex items-center justify-center px-3 py-1.5 rounded-lg text-xs font-black tracking-wide transition ${
              dark
                ? 'bg-amber-500 text-slate-950 group-hover:bg-amber-400'
                : 'bg-amber-500 text-slate-950 group-hover:bg-amber-600 group-hover:text-white'
            }`}
          >
            {adL(azOffer.cta || 'Amazon’da İncele →', language)}
          </span>
        </a>

        {/* Card 2: Cross-Promo House Ad (Ismail's Own Projects) */}
        {houseOffer && (
        <a
          href={houseOffer.url}
          target="_blank"
          rel="sponsored nofollow noopener"
          data-offer={houseOffer.id}
          className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border px-4 ${
            variant === 'inline' ? 'py-3.5' : 'py-3'
          } transition-all ${
            dark
              ? 'border-indigo-500/30 bg-slate-900/80 text-slate-100 hover:border-indigo-400/60 hover:bg-slate-900'
              : 'border-indigo-200/90 bg-gradient-to-r from-indigo-50/70 via-white to-white text-gray-800 hover:border-indigo-300 shadow-sm'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-0.5">
              <span
                className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                  dark ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-100 text-indigo-800'
                }`}
              >
                {adL(houseOffer.badge || 'Önerilen Proje · Sponsorlu', language)}
              </span>
              <span className={`text-[11px] font-semibold truncate ${dark ? 'text-slate-400' : 'text-gray-500'}`}>
                {houseOffer.brand}
              </span>
            </div>
            <p className="text-sm font-extrabold truncate">{adL(houseOffer.label, language)}</p>
            {houseOffer.subtitle && (
              <p className={`text-xs truncate mt-0.5 ${dark ? 'text-slate-300' : 'text-gray-600'}`}>{adL(houseOffer.subtitle, language)}</p>
            )}
          </div>
          <span
            className={`shrink-0 inline-flex items-center justify-center px-3 py-1.5 rounded-lg text-xs font-black tracking-wide transition ${
              dark
                ? 'bg-indigo-500 text-white group-hover:bg-indigo-400'
                : 'bg-indigo-600 text-white group-hover:bg-indigo-700'
            }`}
          >
            {adL(houseOffer.cta || 'Keşfet →', language)}
          </span>
        </a>
        )}
      </div>
    </aside>
  );
}
