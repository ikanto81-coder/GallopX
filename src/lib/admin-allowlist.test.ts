import { describe, it, expect } from 'vitest';
import { getAdminGoogleEmails, isAdminGoogleEmail, OWNER_ADMIN_EMAILS } from './adminAuth';
import { addFavorite, MAX_FAVORITES } from './agf-alerts';
import { hasPremiumTools, hasFullRaceDetail, isAdFree } from './tier-access';

describe('Google admin allowlist', () => {
  it('owner ikanto81@gmail.com is always admin (verified, case-insensitive)', () => {
    expect(OWNER_ADMIN_EMAILS).toContain('ikanto81@gmail.com');
    expect(isAdminGoogleEmail('ikanto81@gmail.com', true, {})).toBe(true);
    expect(isAdminGoogleEmail('  IKanto81@Gmail.com ', true, {})).toBe(true);
  });
  it('requires a verified email', () => {
    expect(isAdminGoogleEmail('ikanto81@gmail.com', false, {})).toBe(false);
    expect(isAdminGoogleEmail('ikanto81@gmail.com', undefined, {})).toBe(false);
    expect(isAdminGoogleEmail(null, true, {})).toBe(false);
  });
  it('merges env lists ADMIN_GOOGLE_EMAILS / ADMIN_EMAILS / PREMIUM_EMAILS', () => {
    const env = { ADMIN_GOOGLE_EMAILS: 'A@x.com, b@x.com', ADMIN_EMAILS: 'c@x.com', PREMIUM_EMAILS: 'ikanto81@gmail.com' };
    const l = getAdminGoogleEmails(env);
    expect(l).toEqual(expect.arrayContaining(['ikanto81@gmail.com', 'a@x.com', 'b@x.com', 'c@x.com']));
    expect(l.filter((e) => e === 'ikanto81@gmail.com').length).toBe(1);
    expect(isAdminGoogleEmail('a@X.com', true, env)).toBe(true);
    expect(isAdminGoogleEmail('stranger@x.com', true, env)).toBe(false);
  });
  it('admin tier gets every premium entitlement', () => {
    expect(hasPremiumTools('admin')).toBe(true);
    expect(hasFullRaceDetail('admin')).toBe(true);
    expect(isAdFree('admin')).toBe(true);
  });
  it('favorites limit is bypassable for admin (max=Infinity)', () => {
    const date = '2026-10-21';
    let doc: any = { favorites: Array.from({ length: MAX_FAVORITES }, (_, i) => ({ horseId: `h${i}`, raceId: 'r', date, addedAt: '' })), alerts: [] };
    expect(addFavorite(doc, { horseId: 'new', raceId: 'r', date, addedAt: '' } as any)).toBe('limit');
    const out = addFavorite(doc, { horseId: 'new', raceId: 'r', date, addedAt: '' } as any, Infinity);
    expect(out).not.toBe('limit');
    expect((out as any).favorites.length).toBe(MAX_FAVORITES + 1);
  });
});
