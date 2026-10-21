import { describe, it, expect } from 'vitest';
import { SAFE_OFFERS, AFFILIATE_OFFERS, isSafeOffer, AMAZON_US_TAG } from '../lib/affiliate-offers';
import { pickAd } from '../lib/affiliate-geo';
import fs from 'node:fs';
describe('affiliate ad slots (no AdSense/AdMob)', () => {
  it('only real tag, only amazon.com, no gambling', () => {
    expect(AMAZON_US_TAG).toBe('cairakuzey-20');
    for (const o of AFFILIATE_OFFERS) { expect(o.url).toMatch(/^https:\/\/www\.amazon\.com\/.*tag=cairakuzey-20$/); expect(isSafeOffer(o)).toBe(true); }
    expect(isSafeOffer({ id: 'x', network: 'cj', countries: ['*'], url: 'https://casino.example', label: 'Bahis', active: true })).toBe(false);
  });
  it('geo: US/DE/JP get an affiliate, TR hidden (no TR id)', () => {
    for (const c of ['US', 'DE', 'JP', 'XX']) expect(pickAd(SAFE_OFFERS, c, 'web').kind).toBe('affiliate');
    expect(pickAd(SAFE_OFFERS, 'TR', 'web').kind).toBe('none');
  });
  it('AdSlot markup: sponsored rel, _blank, label; no adsbygoogle', () => {
    const s = fs.readFileSync('src/components/AdSlot.tsx', 'utf8');
    expect(s).toContain('rel="sponsored nofollow noopener"'); expect(s).toContain('target="_blank"'); expect(s).toContain('Reklam / Affiliate');
    expect(s).not.toMatch(/adsbygoogle|pushAdSense/);
    expect(s).toMatch(/!isAdmin && subscriptionPlan === 'free'/);
  });
  it('no AdSense in index.html or CSP', () => {
    expect(fs.readFileSync('index.html', 'utf8')).not.toMatch(/adsense|googlesyndication/i);
    expect(fs.readFileSync('src/lib/security.ts', 'utf8')).not.toMatch(/googlesyndication|doubleclick/);
  });
});
