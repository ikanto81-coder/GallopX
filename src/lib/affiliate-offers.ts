/**
 * Affiliate offers for GallopX ad slots — product/service only, NEVER betting/gambling.
 * Categories: binicilik (giyim/teçhizat), durbun, otel, ulasim.
 * REAL ID in use: Amazon Associates US tag 'cairakuzey-20' (amazon.com) — shown worldwide incl. TR until other memberships exist.
 * Partners from /workspace/gallopx/AFFILIATE-PARTNERS.md are PLACEHOLDERS: env AFF_<KEY>_URL (full tracked link from the
 * partner dashboard) — empty = hidden. Never invent IDs. Served to the client by /api/affiliate-config.
 */
import type { AffiliateOffer, Network } from './affiliate-geo';
export const AMAZON_US_TAG = 'cairakuzey-20';
export type Category = 'binicilik' | 'durbun' | 'otel' | 'ulasim';
export type Offer = AffiliateOffer & { category: Category };
const az = (q: string) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}&tag=${AMAZON_US_TAG}`;
export const AMAZON_OFFERS: Offer[] = [
  { id: 'az-riding-apparel', category: 'binicilik', network: 'amazon', countries: ['*'], url: az('equestrian riding apparel'), label: 'Binicilik giyimi · Riding apparel (Amazon)', active: true },
  { id: 'az-tack', category: 'binicilik', network: 'amazon', countries: ['*'], url: az('horse tack equipment'), label: 'Binicilik teçhizatı · Horse tack (Amazon)', active: true },
  { id: 'az-binoculars', category: 'durbun', network: 'amazon', countries: ['*'], url: az('binoculars'), label: 'Dürbünler · Binoculars (Amazon)', active: true },
  { id: 'az-travel-hotel', category: 'otel', network: 'amazon', countries: ['*'], url: az('travel luggage carry on'), label: 'Otel/seyahat için bavul & aksesuar · Travel gear (Amazon)', active: true },
  { id: 'az-transport', category: 'ulasim', network: 'amazon', countries: ['*'], url: az('travel adapter neck pillow'), label: 'Yolculuk aksesuarları · Travel accessories (Amazon)', active: true },
];
const EU = ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'IE', 'PT', 'SE', 'DK', 'FI', 'PL', 'CZ', 'GR'];
/** Placeholder partner slots (hidden until AFF_<KEY>_URL is set on the server). */
export const PARTNER_PLACEHOLDERS: { key: string; network: Network | 'inhouse'; category: Category; countries: string[]; label: string }[] = [
  { key: 'TRAVELPAYOUTS_HOTEL', network: 'inhouse', category: 'otel', countries: ['*'], label: 'Otel fırsatları · Hotels (Travelpayouts)' },
  { key: 'TRAVELPAYOUTS_FLIGHTS', network: 'inhouse', category: 'ulasim', countries: ['*'], label: 'Uçak bileti · Flights (Travelpayouts)' },
  { key: 'BOOKING', network: 'awin', category: 'otel', countries: ['*'], label: 'Hipodrom yakını oteller · Booking.com' },
  { key: 'EXPEDIA', network: 'inhouse', category: 'otel', countries: ['US', 'GB', ...EU], label: 'Hotels.com / Expedia' },
  { key: 'DISCOVERCARS', network: 'inhouse', category: 'ulasim', countries: ['*'], label: 'Araç kiralama · Discover Cars' },
  { key: 'OMIO', network: 'inhouse', category: 'ulasim', countries: ['GB', ...EU], label: 'Tren & otobüs · Omio' },
  { key: 'HORZE', network: 'inhouse', category: 'binicilik', countries: ['GB', 'US', ...EU, 'NO', 'ZA'], label: 'Binicilik giyim & teçhizat · Horze' },
  { key: 'SMARTPAK', network: 'impact', category: 'binicilik', countries: ['US'], label: 'SmartPak Equine' },
  { key: 'DECATHLON', network: 'awin', category: 'binicilik', countries: ['*'], label: 'Decathlon binicilik' },
  { key: 'OPTICSPLANET', network: 'awin', category: 'durbun', countries: ['US'], label: 'Dürbünler · OpticsPlanet' },
  { key: 'BINOCULARBASE', network: 'inhouse', category: 'durbun', countries: ['GB', ...EU], label: 'Binocular Base' },
  { key: 'AMAZON_TR', network: 'amazon', category: 'binicilik', countries: ['TR'], label: 'Amazon.com.tr' },
  { key: 'TRENDYOL', network: 'trendyol', category: 'binicilik', countries: ['TR'], label: 'Trendyol binicilik & dürbün' },
];
const BANNED = /\bbet|casino|bahis|kumar|gambl|poker|iddaa|ganyan|tjk\.org/i;
export const isSafeOffer = (o: { url: string; label: string }) => !BANNED.test(o.url + ' ' + o.label);
/** Build active partner offers from server-provided URLs; only https, only safe, empty → hidden. */
export function partnerOffers(urls: Record<string, string | null | undefined>): Offer[] {
  return PARTNER_PLACEHOLDERS.flatMap((p) => { const u = (urls[p.key] || '').trim(); if (!/^https:\/\//.test(u)) return [];
    const o = { id: `p-${p.key.toLowerCase()}`, category: p.category, network: (p.network === 'inhouse' ? 'partnerstack' : p.network) as Network, countries: p.countries, url: u, label: p.label, active: true, weight: 3 };
    return isSafeOffer(o) ? [o] : []; });
}
/** Partner offers first (weight 3), Amazon always as filler. */
export const allOffers = (urls: Record<string, string | null | undefined> = {}): Offer[] => [...partnerOffers(urls), ...AMAZON_OFFERS].filter(isSafeOffer);
export const SAFE_OFFERS = allOffers();
export const AFFILIATE_OFFERS = AMAZON_OFFERS;
