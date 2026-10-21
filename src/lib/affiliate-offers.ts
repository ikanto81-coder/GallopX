/**
 * Affiliate offers for GallopX ad slots (product/service only — NEVER betting/gambling).
 * Only REAL IDs: Amazon Associates US tag 'cairakuzey-20' (amazon.com). No other network IDs exist yet → no other offers.
 * amazon.com ships internationally and the US tag earns on amazon.com purchases from any country, so it is listed worldwide ('*').
 * affiliate-geo.pickAd never gives worldwide offers to TR (local partner expected) → TR slots are hidden until a TR ID exists.
 */
import type { AffiliateOffer } from './affiliate-geo';
export const AMAZON_US_TAG = 'cairakuzey-20';
const az = (q: string) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}&tag=${AMAZON_US_TAG}`;
export const AFFILIATE_OFFERS: AffiliateOffer[] = [
  { id: 'az-binoculars', network: 'amazon', countries: ['*'], url: az('binoculars for horse racing'), label: 'Hipodrom için dürbünler · Binoculars', active: true },
  { id: 'az-equestrian', network: 'amazon', countries: ['*'], url: az('equestrian riding equipment'), label: 'Binicilik ekipmanı · Equestrian gear', active: true },
  { id: 'az-horse-books', network: 'amazon', countries: ['*'], url: az('horse racing history book'), label: 'At yarışı kitapları · Horse racing books', active: true },
  { id: 'az-horse-care', network: 'amazon', countries: ['*'], url: az('horse grooming kit'), label: 'At bakım setleri · Horse care', active: true },
];
const BANNED = /bet|casino|bahis|kumar|gambl|poker|slot|iddaa|ganyan/i;
export const isSafeOffer = (o: AffiliateOffer) => !BANNED.test(o.url + ' ' + o.label);
export const SAFE_OFFERS = AFFILIATE_OFFERS.filter(isSafeOffer);
