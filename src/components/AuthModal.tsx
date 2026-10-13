import { useState, FormEvent, useEffect } from 'react';
import { X, Mail, Lock, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called after successful Google / email / admin auth (before modal closes). */
  onSuccess?: () => void;
  /** Default auth mode when opened. */
  initialMode?: 'login' | 'register';
}

export function AuthModal({ open, onClose, onSuccess, initialMode = 'register' }: Props) {
  const { login, register, resetPassword, loginWithGoogle, loginAdmin, authError } = useAuth();
  const { t } = useLanguage();
  const [mode, setMode] = useState<'login' | 'register' | 'admin'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setShowEmailForm(false);
      setEmail('');
      setPassword('');
      setInfo(null);
      // Keep / seed context authError (e.g. getRedirectResult) so user can see it
      setError(authError);
    }
  }, [open, initialMode, authError]);

  if (!open) return null;

  const mapError = (e: any) => {
    const code = e?.code || '';
    if (code.includes('email-already-in-use')) return t('auth.error.emailInUse');
    if (code.includes('invalid-email')) return t('auth.error.invalidEmail');
    if (code.includes('weak-password')) return t('auth.error.weakPassword');
    if (code.includes('user-not-found') || code.includes('wrong-password') || code.includes('invalid-credential') || code.includes('admin/invalid-credential')) {
      return t('auth.error.badCredentials');
    }
    if (code.includes('unauthorized-domain')) {
      return (
        e?.message ||
        'Bu site adresi Firebase yetkili domain listesinde değil. Google girişi için 72.62.165.94 Firebase Console → Authentication → Settings → Authorized domains listesine eklenmeli.'
      );
    }
    if (code.includes('too-many-requests')) return t('auth.error.tooMany');
    if (code.includes('missing-password')) return t('auth.error.missingPassword');
    if (code.includes('popup-blocked')) return t('auth.error.popupBlocked');
    if (code.includes('popup-closed-by-user')) return t('auth.error.popupClosed');
    if (code.includes('network-request-failed') || code.includes('network')) {
      return t('auth.error.network');
    }
    // Prefer explicit Turkish message from AuthContext when present
    if (typeof e?.message === 'string' && e.message.includes('yetkili domain')) {
      return e.message;
    }
    // Raw Firebase messages are English/technical ("Firebase: Error (auth/...)"): never show them
    if (code.startsWith('auth/') || (typeof e?.message === 'string' && e.message.startsWith('Firebase:'))) {
      console.warn('auth error', code || e?.message);
      return t('auth.error.generic');
    }
    return e?.message || t('auth.error.generic');
  };

  const finishSuccess = () => {
    // Close first: the parent's onClose clears the "enter app" intent while it
    // still sees a stale logged-out state; onSuccess must run after to re-set it.
    onClose();
    onSuccess?.();
  };

  const handleSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'admin') {
        await loginAdmin(email.trim(), password);
      } else if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(email.trim(), password);
      }
      finishSuccess();
    } catch (e: any) {
      if (mode === 'admin') {
        // Never leak whether email or password was wrong
        setError('Geçersiz giriş');
        setPassword('');
      } else {
        setError(mapError(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async () => {
    setError(null);
    setInfo(null);
    const addr = email.trim();
    if (!addr) {
      setError(t('auth.reset.needEmail'));
      return;
    }
    setBusy(true);
    try {
      await resetPassword(addr);
      setInfo(t('auth.reset.sent'));
    } catch (e: any) {
      const code = e?.code || '';
      // Don't reveal whether the account exists
      if (code.includes('user-not-found')) setInfo(t('auth.reset.sent'));
      else setError(mapError(e));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      await loginWithGoogle();
      finishSuccess();
    } catch (e: any) {
      setError(mapError(e));
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode === 'admin'
      ? 'Admin girişi'
      : mode === 'login'
        ? t('auth.loginTitle')
        : t('auth.registerTitle');

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-800 bg-gradient-to-r from-indigo-600 to-purple-600">
          <div>
            <h2 className="text-lg font-black text-white">{title}</h2>
            <p className="text-xs text-indigo-100/90 font-medium mt-0.5">
              {mode === 'admin' ? 'Yönetici oturumu' : t('auth.modalHint')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white transition shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {mode !== 'admin' && (
            <>
              {/* Google first — primary path */}
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogle}
                className="w-full py-3.5 rounded-xl bg-white dark:bg-gray-800 border-2 border-indigo-200 dark:border-indigo-700 text-gray-900 dark:text-white font-black text-sm hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:border-indigo-400 transition disabled:opacity-60 flex items-center justify-center gap-3 shadow-md shadow-indigo-500/10"
              >
                {busy ? (
                  <Loader2 size={18} className="animate-spin text-indigo-600" />
                ) : (
                  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
                    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.1 8 3l5.7-5.7C34.2 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.5-.4-3.5z"/>
                    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 12 24 12c3.1 0 5.8 1.1 8 3l5.7-5.7C34.2 6.1 29.4 4 24 4 16.3 4 9.6 8.3 6.3 14.7z"/>
                    <path fill="#4CAF50" d="M24 44c5.2 0 10-2 13.6-5.2l-6.3-5.2C29.2 35.3 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
                    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.3 4.1-4.2 5.5l.1.1 6.3 5.2C39.2 36.8 44 32 44 24c0-1.3-.1-2.5-.4-3.5z"/>
                  </svg>
                )}
                {t('auth.google')}
              </button>

              <div className="relative my-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-200 dark:border-gray-700" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="px-2 bg-white dark:bg-gray-900 text-gray-400 font-bold uppercase tracking-wider">
                    {t('auth.or')}
                  </span>
                </div>
              </div>
            </>
          )}

          {mode === 'admin' || showEmailForm ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                  {t('auth.email')}
                </label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={busy}
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                    placeholder="you@example.com"
                    autoComplete={mode === 'admin' ? 'off' : 'email'}
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                  {t('auth.password')}
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="password"
                    required
                    minLength={mode === 'admin' ? 4 : 6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={busy}
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                    placeholder="••••••••"
                    autoComplete={mode === 'admin' ? 'off' : mode === 'register' ? 'new-password' : 'current-password'}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm transition disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {busy && <Loader2 size={16} className="animate-spin" />}
                {mode === 'admin'
                  ? 'Admin olarak giriş'
                  : mode === 'login'
                    ? t('auth.login')
                    : t('auth.register')}
              </button>
              {mode === 'login' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleForgot}
                  className="w-full text-center text-xs font-bold text-indigo-500 hover:underline disabled:opacity-60"
                >
                  {t('auth.forgot')}
                </button>
              )}
            </form>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => setShowEmailForm(true)}
              className="w-full py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 font-bold text-sm hover:bg-gray-100 dark:hover:bg-gray-800 transition disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <Mail size={16} />
              {t('auth.emailSecondary')}
            </button>
          )}

          {info && (
            <div className="text-sm font-medium text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-900/40 rounded-xl px-3 py-2">
              {info}
            </div>
          )}
          {error && (
            <div className="text-sm font-medium text-red-600 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/40 rounded-xl px-3 py-2">
              {error}
            </div>
          )}

          {mode === 'admin' ? (
            <p className="text-center text-sm text-gray-500 pt-1">
              <button
                type="button"
                className="font-bold text-indigo-600 hover:text-indigo-700"
                onClick={() => {
                  setMode('login');
                  setShowEmailForm(true);
                  setError(null);
                }}
              >
                ← {t('auth.login')}
              </button>
            </p>
          ) : (
            <>
              <p className="text-center text-sm text-gray-500 pt-1">
                {mode === 'login' ? t('auth.noAccount') : t('auth.hasAccount')}{' '}
                <button
                  type="button"
                  className="font-bold text-indigo-600 hover:text-indigo-700"
                  onClick={() => {
                    setMode(mode === 'login' ? 'register' : 'login');
                    setError(null);
                  }}
                >
                  {mode === 'login' ? t('auth.register') : t('auth.login')}
                </button>
              </p>
              <p className="text-center pt-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMode('admin');
                    setShowEmailForm(true);
                    setError(null);
                    setEmail('');
                    setPassword('');
                  }}
                  className="text-[11px] font-medium text-gray-300 dark:text-gray-600 hover:text-gray-500 dark:hover:text-gray-400 transition underline-offset-2 hover:underline"
                >
                  Admin girişi
                </button>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
