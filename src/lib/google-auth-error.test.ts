import { describe, it, expect, vi } from 'vitest';
import { classifyGoogleSignInError, toFriendlyGoogleError, GOOGLE_SIGNIN_FAILED } from './google-auth-error';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const lang = readFileSync(resolve(__dirname, '../context/LanguageContext.tsx'), 'utf8');

describe('google sign-in error mapping', () => {
  it('maps Play DEVELOPER_ERROR (10) to the friendly code, never the raw text', () => {
    const raw = new Error('During begin sign in, failure response from one tap: 10: [28444] Developer console is not set up correctly.');
    expect(classifyGoogleSignInError(raw)).toBe(GOOGLE_SIGNIN_FAILED);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const e = toFriendlyGoogleError(raw, 'native');
    expect(e.code).toBe(GOOGLE_SIGNIN_FAILED);
    expect(e.message).not.toMatch(/Developer console|28444/);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
  it('keeps cancel / popup / network / domain codes', () => {
    expect(classifyGoogleSignInError({ code: 'auth/popup-closed-by-user' })).toBe('auth/popup-closed-by-user');
    expect(classifyGoogleSignInError(new Error('activity is cancelled by the user.'))).toBe('auth/popup-closed-by-user');
    expect(classifyGoogleSignInError({ code: 'auth/popup-blocked' })).toBe('auth/popup-blocked');
    expect(classifyGoogleSignInError({ code: 'auth/network-request-failed' })).toBe('auth/network-request-failed');
    expect(classifyGoogleSignInError({ code: 'auth/unauthorized-domain' })).toBe('auth/unauthorized-domain');
    expect(classifyGoogleSignInError({ code: 'auth/internal-error', message: 'Firebase: x' })).toBe(GOOGLE_SIGNIN_FAILED);
  });
  it('has TR/EN/ES copy', () => {
    const hits = lang.match(/'auth\.error\.googleFailed': '[^']+'/g) || [];
    expect(hits.length).toBe(3);
    expect(hits[0]).toContain('Google ile giriş şu an yapılamadı. Lütfen daha sonra tekrar deneyin veya e-posta ile devam edin.');
  });
});
