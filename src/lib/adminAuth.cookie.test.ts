import { describe, it, expect } from 'vitest';
import { adminCookieSameSite, cookieAttrs } from './adminAuth';
const req = (proto?: string) => ({ headers: proto ? { 'x-forwarded-proto': proto } : {}, secure: false, protocol: 'http' } as any);
describe('admin cookie SameSite', () => {
  it('defaults to Strict', () => { expect(adminCookieSameSite({})).toBe('Strict'); expect(cookieAttrs(req('https'), {})).toEqual(['SameSite=Strict', 'Secure']); });
  it('env lax reverts', () => { expect(cookieAttrs(req('https'), { ADMIN_COOKIE_SAMESITE: 'lax' })).toEqual(['SameSite=Lax', 'Secure']); });
  it('none only with https', () => {
    expect(cookieAttrs(req('https'), { ADMIN_COOKIE_SAMESITE: 'none' })).toEqual(['SameSite=None', 'Secure']);
    expect(cookieAttrs(req(), { ADMIN_COOKIE_SAMESITE: 'none' })).toEqual(['SameSite=Lax']);
  });
  it('http keeps Strict without Secure', () => { expect(cookieAttrs(req(), {})).toEqual(['SameSite=Strict']); });
});
