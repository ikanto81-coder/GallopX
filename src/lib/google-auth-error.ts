/**
 * Google sign-in failures (web popup/redirect and the native Capacitor plugin) are mapped to a small set of
 * codes so the UI only shows a plain, localized message. Technical detail goes to console.error only.
 */
export const GOOGLE_SIGNIN_FAILED = 'auth/google-signin-failed';

function rawCode(err: unknown): string {
  return err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
}
function rawMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) return String((err as { message?: unknown }).message ?? '');
  return String(err ?? '');
}

/** Returns the auth/* code the UI should handle. */
export function classifyGoogleSignInError(err: unknown): string {
  const code = rawCode(err).toLowerCase();
  const msg = rawMessage(err).toLowerCase();
  if (code.includes('unauthorized-domain')) return 'auth/unauthorized-domain';
  if (code.includes('popup-blocked')) return 'auth/popup-blocked';
  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request') || /cancel/.test(msg) || code === '12501' || code === '16') {
    return 'auth/popup-closed-by-user';
  }
  if (code.includes('network-request-failed') || code === '7' || /network error|network_error|no network/.test(msg)) return 'auth/network-request-failed';
  if (code.includes('too-many-requests')) return 'auth/too-many-requests';
  return GOOGLE_SIGNIN_FAILED;
}

/** Wraps any Google sign-in failure in an Error with a safe code; logs the original for debugging. */
export function toFriendlyGoogleError(err: unknown, where: 'native' | 'web' | 'redirect'): Error & { code: string } {
  const code = classifyGoogleSignInError(err);
  if (code !== 'auth/popup-closed-by-user') console.error(`[google-signin:${where}]`, rawCode(err) || '-', rawMessage(err));
  return Object.assign(new Error(code), { code });
}
