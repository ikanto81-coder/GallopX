import { describe, it, expect } from 'vitest';
import { pickAd, resolveCountry, countryFromHeaders, amazonStoreFor, type AffiliateOffer } from './affiliate-geo';
const offers: AffiliateOffer[] = [
  { id: 'tr1', network: 'hepsiburada', countries: ['TR'], url: 'u', label: 'HB', active: true },
  { id: 'de1', network: 'awin', countries: ['DE', 'AT'], url: 'u', label: 'Awin DE', active: true },
  { id: 'g1', network: 'impact', countries: ['*'], url: 'u', label: 'Global', active: true },
];
describe('affiliate-geo', () => {
  it('TR visitor gets TR partner', () => expect(pickAd(offers, 'TR', 'web')).toMatchObject({ kind: 'affiliate', offer: { id: 'tr1' } }));
  it('DE visitor gets country partner', () => expect(pickAd(offers, 'DE', 'web')).toMatchObject({ offer: { id: 'de1' } }));
  it('US visitor gets global', () => expect(pickAd(offers, 'US', 'web')).toMatchObject({ offer: { id: 'g1' } }));
  it('no AdSense/AdMob fallback: no offer → hidden slot', () => {
    expect(pickAd([], 'US', 'web')).toEqual({ kind: 'none', country: 'US' });
    expect(pickAd([], 'TR', 'app')).toEqual({ kind: 'none', country: 'TR' });
  });
  it('resolves country IP > locale', () => {
    expect(resolveCountry({ ipCountry: countryFromHeaders({ 'cf-ipcountry': 'gb' }), locale: 'tr-TR' })).toBe('GB');
    expect(resolveCountry({ locale: 'tr' })).toBe('TR');
    expect(resolveCountry({})).toBe('XX');
  });
  it('amazon store mapping', () => {
    expect(amazonStoreFor('AT')).toBe('amazon.de');
    expect(amazonStoreFor('TR')).toBe('amazon.com.tr');
    expect(amazonStoreFor('ZZ')).toBeNull();
  });
});
