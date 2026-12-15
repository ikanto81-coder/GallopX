import { describe, it, expect } from 'vitest';
import { SAFE_OFFERS, AFFILIATE_OFFERS, AMAZON_OFFERS, HOUSE_ADS, PARTNER_PLACEHOLDERS, isSafeOffer, partnerOffers, allOffers, AMAZON_US_TAG } from '../lib/affiliate-offers';
import { pickAd } from '../lib/affiliate-geo';
import fs from 'node:fs';
describe('affiliate & house-ad slots (no AdSense/AdMob)', () => {
  it('only real tag, amazon offers & house ads safe, strict competitor/gambling blocklist', () => {
    expect(AMAZON_US_TAG).toBe('cairakuzey-20');
    for (const o of AFFILIATE_OFFERS) { expect(o.url).toMatch(/^https:\/\/www\.amazon\.com\/.*tag=cairakuzey-20$/); expect(isSafeOffer(o)).toBe(true); }
    for (const o of AMAZON_OFFERS) { expect(o.url).toContain('tag=cairakuzey-20'); expect(isSafeOffer(o)).toBe(true); }
    expect(HOUSE_ADS.map((h) => h.id)).toEqual(['house-cairastore', 'house-campora', 'house-affilieightx', 'house-sleepybaby']);
    // Aetheria was shut down: no offer, link or text may remain.
    expect(JSON.stringify(allOffers()).toLowerCase()).not.toContain('aetheria');
    for (const h of HOUSE_ADS) { expect(isSafeOffer(h)).toBe(true); }
    expect(isSafeOffer({ url: 'https://casino.example', label: 'Bahis' })).toBe(false);
    expect(isSafeOffer({ url: 'https://nesine.com', label: 'Kupon' })).toBe(false);
    expect(isSafeOffer({ url: 'https://liderform.com.tr', label: 'Altılı tahmin' })).toBe(false);
  });
  it('geo: TR and worldwide get Amazon + House Ads; partners hidden until URL set; TR partner wins in TR', () => {
    for (const c of ['US', 'DE', 'JP', 'XX', 'TR']) expect(pickAd(SAFE_OFFERS, c, 'web').kind).toBe('affiliate');
    expect(partnerOffers({})).toEqual([]);
    expect(partnerOffers({ BOOKING: 'http://insecure', TRENDYOL: '' })).toEqual([]);
    const o = allOffers({ TRENDYOL: 'https://ty.gl/abc' });
    expect(pickAd(o, 'TR', 'web', () => 0)).toMatchObject({ offer: { id: 'p-trendyol' } });
    expect(o.find((x) => x.id === 'p-trendyol')?.countries).toEqual(['TR']);
  });
  it('categories covered by Amazon filler', () => {
    expect(new Set(AMAZON_OFFERS.map((o) => o.category))).toEqual(new Set(['binicilik', 'durbun', 'otel', 'ulasim']));
    expect(PARTNER_PLACEHOLDERS.every((p) => !/bet|casino|bahis/i.test(p.label))).toBe(true);
  });
  it('AdSlot markup: sponsored rel, _blank, label; no adsbygoogle', () => {
    const s = fs.readFileSync('src/components/AdSlot.tsx', 'utf8');
    expect(s).toContain('rel="sponsored nofollow noopener"'); expect(s).toContain('target="_blank"'); expect(s).toContain('Reklam / Affiliate');
    expect(s).not.toMatch(/adsbygoogle|pushAdSense/);
    expect(s).toMatch(/const eligible = true;/);
  });
  it('disclaimer + 18+ + affiliate disclosure in all footers', () => {
    const d = fs.readFileSync('src/components/SiteDisclaimer.tsx', 'utf8');
    expect(d).toContain('Bilgi amaçlıdır, bahis şirketi değildir / bahis alınmaz'); expect(d).toContain('18+'); expect(d).toContain('Affiliate disclosure');
    for (const f of ['src/components/LandingPage.tsx', 'src/components/seo/SeoPageLayout.tsx', 'src/components/legal/LegalPage.tsx', 'src/App.tsx']) expect(fs.readFileSync(f, 'utf8')).toContain('<SiteDisclaimer');
  });
  it('no AdSense in index.html or CSP', () => {
    expect(fs.readFileSync('index.html', 'utf8')).not.toMatch(/adsense|googlesyndication/i);
    expect(fs.readFileSync('src/lib/security.ts', 'utf8')).not.toMatch(/googlesyndication|doubleclick/);
  });
});
