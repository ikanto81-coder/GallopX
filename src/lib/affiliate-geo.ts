/**
 * Geo-targeted affiliate selection. No AdSense/AdMob: when no offer fits, the slot is hidden ('none').
 * Country resolution order: server IP header (CF-IPCountry / X-Vercel-IP-Country /
 * X-Country) -> app/browser locale region -> 'XX' (unknown => global).
 */
export type Network =
  | 'amazon' | 'awin' | 'impact' | 'cj' | 'shareasale' | 'rakuten' | 'partnerstack'
  | 'hepsiburada' | 'trendyol' | 'gelirortaklari' | 'reklamaction' | 'admitad';

export interface AffiliateOffer {
  id: string;
  network: Network;
  /** ISO-3166 alpha-2 list, or ['*'] for worldwide. */
  countries: string[];
  url: string;
  label: string;
  weight?: number;
  active: boolean;
}

export type AdDecision =
  | { kind: 'affiliate'; offer: AffiliateOffer; country: string }
  | { kind: 'none'; country: string };

/** Amazon Associates storefronts by country (separate program/tag per store). */
export const AMAZON_STORES: Record<string, string> = {
  US: 'amazon.com', CA: 'amazon.ca', MX: 'amazon.com.mx', BR: 'amazon.com.br',
  GB: 'amazon.co.uk', DE: 'amazon.de', FR: 'amazon.fr', IT: 'amazon.it', ES: 'amazon.es',
  NL: 'amazon.nl', SE: 'amazon.se', PL: 'amazon.pl', BE: 'amazon.com.be', TR: 'amazon.com.tr',
  AE: 'amazon.ae', SA: 'amazon.sa', EG: 'amazon.eg', IN: 'amazon.in', JP: 'amazon.co.jp',
  AU: 'amazon.com.au', SG: 'amazon.sg',
};
/** EU countries without their own store -> nearest store. */
const AMAZON_REDIRECT: Record<string, string> = {
  AT: 'DE', CH: 'DE', LU: 'DE', IE: 'GB', PT: 'ES', DK: 'SE', NO: 'SE', FI: 'SE',
  CZ: 'DE', SK: 'DE', HU: 'DE', RO: 'DE', GR: 'DE', AZ: 'TR', CY: 'TR', NZ: 'AU',
};
export function amazonStoreFor(country: string): string | null {
  const c = country.toUpperCase();
  return AMAZON_STORES[c] ?? AMAZON_STORES[AMAZON_REDIRECT[c] ?? ''] ?? null;
}

const IP_HEADERS = ['cf-ipcountry', 'x-vercel-ip-country', 'x-country', 'x-appengine-country'];

export function countryFromHeaders(h: Record<string, string | string[] | undefined>): string | null {
  for (const k of IP_HEADERS) {
    const v = h[k] ?? h[k.toUpperCase()];
    const s = (Array.isArray(v) ? v[0] : v)?.trim().toUpperCase();
    if (s && /^[A-Z]{2}$/.test(s) && s !== 'XX' && s !== 'T1') return s;
  }
  return null;
}

export function countryFromLocale(locale?: string | null): string | null {
  if (!locale) return null;
  const m = locale.replace('_', '-').match(/-([A-Za-z]{2})\b/);
  if (m) return m[1].toUpperCase();
  if (/^tr\b/i.test(locale)) return 'TR'; // bare "tr" => Turkey
  return null;
}

export function resolveCountry(opts: { ipCountry?: string | null; locale?: string | null }): string {
  return opts.ipCountry?.toUpperCase() || countryFromLocale(opts.locale) || 'XX';
}

/** Country-specific offers win over worldwide ('*'); weighted pick; else fallback. */
export function pickAd(
  offers: AffiliateOffer[],
  country: string,
  platform: 'web' | 'app',
  rand: () => number = Math.random,
): AdDecision {
  const live = offers.filter((o) => o.active);
  const local = live.filter((o) => o.countries.includes(country));
  const pool = local.length ? local : country === 'TR' ? [] : live.filter((o) => o.countries.includes('*'));
  void platform; if (!pool.length) return { kind: 'none', country };
  const total = pool.reduce((s, o) => s + (o.weight ?? 1), 0);
  let r = rand() * total;
  for (const o of pool) { r -= o.weight ?? 1; if (r <= 0) return { kind: 'affiliate', offer: o, country }; }
  return { kind: 'affiliate', offer: pool[pool.length - 1], country };
}
