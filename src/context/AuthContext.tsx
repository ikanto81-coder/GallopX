import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
  useCallback,
  useRef,
} from 'react';
import { apiUrl, setAdminToken } from '../lib/api';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithCredential,
  signOut as firebaseSignOut,
  sendEmailVerification,
  sendPasswordResetEmail,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { SubscriptionPlan } from '../types';
import {
  resolveEffectivePlan,
  isSubscriptionExpired,
  computeExpiresAtIso,
} from '../lib/subscription';

interface AuthContextValue {
  user: User | null;
  isAdmin: boolean;
  isAuthenticated: boolean;
  displayEmail: string | null;
  loading: boolean;
  /** Visible Firebase/auth error after redirect or Google login (Turkish-friendly codes). */
  authError: string | null;
  clearAuthError: () => void;
  subscriptionPlan: SubscriptionPlan;
  /** Server "Test Premium" switch is on and applies to this logged-in user (plan above is already effective). */
  testPremium: boolean;
  subscriptionExpiresAt: string | null;
  setSubscriptionPlan: (plan: SubscriptionPlan) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const googleProvider = new GoogleAuthProvider();
// Always show the normal Google account chooser; never pre-fill or hint any account (no login_hint / hd).
googleProvider.setCustomParameters({ prompt: 'select_account' });

/** Clear TR message when Firebase authorizedDomains lacks this host. */
const UNAUTHORIZED_DOMAIN_TR =
  'Google ile giriş şu an bu adresten yapılamıyor. Lütfen https://gallopxapp.com üzerinden tekrar deneyin veya e-posta ile giriş yapın.';

function firebaseErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    return String((err as { code?: string }).code || '');
  }
  return '';
}

function mapGoogleAuthError(err: unknown): Error {
  const code = firebaseErrorCode(err);
  if (code.includes('unauthorized-domain')) {
    const e = new Error(UNAUTHORIZED_DOMAIN_TR) as Error & { code?: string };
    e.code = 'auth/unauthorized-domain';
    return e;
  }
  return err instanceof Error ? err : new Error(String(err));
}


function expiresAtToIso(raw: unknown): string | null {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'string') {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof raw === 'object' && raw !== null) {
    const o = raw as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof o.toDate === 'function') {
      try {
        return o.toDate().toISOString();
      } catch {
        return null;
      }
    }
    const sec = o.seconds ?? o._seconds;
    if (typeof sec === 'number') return new Date(sec * 1000).toISOString();
  }
  return null;
}

async function ensureUserDoc(user: User) {
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(
      ref,
      {
        email: user.email ?? '',
        subscriptionPlan: 'free' as SubscriptionPlan,
        subscriptionExpiresAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } else {
    // Keep email in sync; do not overwrite plan
    await setDoc(
      ref,
      {
        email: user.email ?? snap.data()?.email ?? '',
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  }
}

/** Soft server sync (expiry write-back); never blocks UI. */
async function softSyncPlanFromServer() {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch(apiUrl('/api/billing/sync-plan'), {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (e) {
    console.warn('sync-plan soft call failed', e);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [subscriptionPlan, setSubscriptionPlanState] =
    useState<SubscriptionPlan>('free');
  const [subscriptionExpiresAt, setSubscriptionExpiresAt] = useState<
    string | null
  >(null);
  const [testPremium, setTestPremium] = useState(false);
  const wroteBackRef = useRef<string | null>(null);
  const isAdminRef = useRef(false);
  const firebaseReadyRef = useRef(false);
  const adminReadyRef = useRef(false);

  const markReady = useCallback(() => {
    if (firebaseReadyRef.current && adminReadyRef.current) {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    isAdminRef.current = isAdmin;
  }, [isAdmin]);

  // Firebase auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      // Local QA builds only (VITE_QA_FAKE_FREE_USER=1): emulate a signed-in free user. Constant-folded out otherwise.
      if (import.meta.env.VITE_QA_FAKE_FREE_USER === '1' && !firebaseUser) {
        setUser({ uid: 'qa-free', email: 'qa-free@local.test', getIdToken: async () => '' } as unknown as User);
        firebaseReadyRef.current = true;
        markReady();
        return;
      }
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          await ensureUserDoc(firebaseUser);
          void softSyncPlanFromServer();
        } catch (e) {
          console.error('ensureUserDoc failed', e);
        }
      } else if (!isAdminRef.current) {
        setSubscriptionPlanState('free');
        setSubscriptionExpiresAt(null);
        wroteBackRef.current = null;
      }
      firebaseReadyRef.current = true;
      markReady();
    });
    return () => unsub();
  }, [markReady]);

  // Admin cookie session check on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(apiUrl('/api/auth/admin-session'), {
          method: 'GET',
          credentials: 'include',
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          admin?: boolean;
          email?: string;
        };
        if (!cancelled && !data?.ok) setAdminToken(null);
        if (!cancelled && data?.ok && data?.admin) {
          isAdminRef.current = true;
          setIsAdmin(true);
          setAdminEmail(null);
          setSubscriptionPlanState('premium');
          setSubscriptionExpiresAt(null);
        }
      } catch (e) {
        console.warn('admin-session check failed', e);
      } finally {
        if (!cancelled) {
          adminReadyRef.current = true;
          markReady();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [markReady]);


  // Google sign-in admins (ADMIN_GOOGLE_EMAILS allowlist, verified server-side)
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const idToken = await user.getIdToken();
        const res = await fetch(apiUrl('/api/auth/admin-session'), {
          method: 'GET',
          credentials: 'include',
          headers: { Authorization: `Bearer ${idToken}` },
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          admin?: boolean;
          email?: string;
          token?: string;
        };
        if (!cancelled && data?.ok && data?.admin) {
          if (typeof data.token === 'string') setAdminToken(data.token);
          isAdminRef.current = true;
          setIsAdmin(true);
          setAdminEmail(user.email ?? null);
          setSubscriptionPlanState('premium');
          setSubscriptionExpiresAt(null);
        }
      } catch (e) {
        console.warn('google admin check failed', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Complete Google redirect sign-in (popup-blocked fallback) on app load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await getRedirectResult(auth);
        if (cancelled) return;
        if (result?.user) {
          setAuthError(null);
        }
      } catch (e) {
        if (cancelled) return;
        console.error('getRedirectResult failed', e);
        const mapped = mapGoogleAuthError(e);
        setAuthError(mapped.message || UNAUTHORIZED_DOMAIN_TR);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Firestore subscription for Firebase users only (never write fake admin docs)
  useEffect(() => {
    if (!user) {
      if (isAdminRef.current) {
        setSubscriptionPlanState('premium');
        setSubscriptionExpiresAt(null);
      } else {
        setSubscriptionPlanState('free');
        setSubscriptionExpiresAt(null);
      }
      return;
    }
    const ref = doc(db, 'users', user.uid);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() || {};
          const stored = (data.subscriptionPlan as SubscriptionPlan) || 'free';
          const expiresRaw = data.subscriptionExpiresAt;
          const expiresIso = expiresAtToIso(expiresRaw);
          setSubscriptionExpiresAt(expiresIso);

          // Admin bypass unlocks premium even if Firestore says free
          if (isAdminRef.current) {
            setSubscriptionPlanState('premium');
          } else {
            const effective = resolveEffectivePlan(stored, expiresRaw);
            setSubscriptionPlanState(effective);
          }

          // Async write-back to free when expired (once per uid+plan)
          if (
            !isAdminRef.current &&
            isSubscriptionExpired(stored, expiresRaw) &&
            stored !== 'free' &&
            stored !== 'lifetime'
          ) {
            const key = `${user.uid}:${stored}:${expiresIso || 'x'}`;
            if (wroteBackRef.current !== key) {
              wroteBackRef.current = key;
              void setDoc(
                ref,
                {
                  subscriptionPlan: 'free',
                  subscriptionExpiresAt: null,
                  updatedAt: serverTimestamp(),
                  planExpiredAt: serverTimestamp(),
                },
                { merge: true },
              ).catch((err) => console.warn('expiry write-back failed', err));
            }
          }
        } else if (isAdminRef.current) {
          setSubscriptionPlanState('premium');
          setSubscriptionExpiresAt(null);
        } else {
          setSubscriptionPlanState('free');
          setSubscriptionExpiresAt(null);
        }
      },
      (err) => {
        console.error('users snapshot error', err);
      },
    );
    return () => unsub();
  }, [user]);

  // Keep premium while admin (Google owner admin)
  useEffect(() => {
    if (isAdmin && !user) {
      setSubscriptionPlanState('premium');
      setSubscriptionExpiresAt(null);
    }
  }, [isAdmin, user]);

  const setSubscriptionPlan = useCallback(
    async (plan: SubscriptionPlan) => {
      setSubscriptionPlanState(plan);
      const expiresAt = computeExpiresAtIso(plan);
      setSubscriptionExpiresAt(expiresAt);
      if (!auth.currentUser) return;
      const ref = doc(db, 'users', auth.currentUser.uid);
      await setDoc(
        ref,
        {
          subscriptionPlan: plan,
          subscriptionExpiresAt: expiresAt,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    },
    [],
  );

  const login = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const register = useCallback(async (email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    // Verification mail (Turkish template). Never block signup on mail failure.
    try {
      auth.languageCode = 'tr';
      await sendEmailVerification(cred.user);
    } catch (e) {
      console.warn('sendEmailVerification failed', e);
    }
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    auth.languageCode = 'tr';
    await sendPasswordResetEmail(auth, email);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    // Android app (Capacitor WebView): Google blocks OAuth in embedded WebViews, so use the
    // native @capacitor-firebase/authentication plugin and hand the Google ID token to Firebase JS.
    const cap = (window as any).Capacitor;
    const nativeAuth = cap?.isNativePlatform?.() ? cap?.Plugins?.FirebaseAuthentication : null;
    if (nativeAuth?.signInWithGoogle) {
      try {
        const r = await nativeAuth.signInWithGoogle();
        const idToken = r?.credential?.idToken;
        if (!idToken) throw Object.assign(new Error('Google sign-in cancelled'), { code: 'auth/popup-closed-by-user' });
        await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
        return;
      } catch (err) {
        const mapped = mapGoogleAuthError(err);
        setAuthError(mapped.message);
        throw mapped;
      }
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = firebaseErrorCode(err);
      if (code.includes('unauthorized-domain')) {
        const mapped = mapGoogleAuthError(err);
        setAuthError(mapped.message);
        throw mapped;
      }
      // Popup blocked → redirect flow; getRedirectResult completes on next app load.
      // popup-closed-by-user: optional — do not auto-redirect (user dismissed popup).
      if (code.includes('popup-blocked')) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          const mapped = mapGoogleAuthError(redirectErr);
          setAuthError(mapped.message);
          throw mapped;
        }
      }
      const mapped = mapGoogleAuthError(err);
      setAuthError(mapped.message);
      throw mapped;
    }
  }, []);

  const logout = useCallback(async () => {
    // Clear admin first so UI drops isAdmin even if network/cookie clear is slow
    setIsAdmin(false);
    setAdminEmail(null);
    setAdminToken(null);
    isAdminRef.current = false;
    setSubscriptionPlanState('free');
    setSubscriptionExpiresAt(null);
    wroteBackRef.current = null;
    try {
      const res = await fetch(apiUrl('/api/auth/admin-logout'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Cache-Control': 'no-store' },
      });
      if (!res.ok) {
        console.warn('admin-logout HTTP', res.status);
      }
    } catch (e) {
      console.warn('admin-logout failed', e);
    }
    try {
      await firebaseSignOut(auth);
    } catch (e) {
      console.warn('firebase signOut failed', e);
    }
    // Best-effort: confirm cookie gone (ignore errors)
    try {
      await fetch(apiUrl('/api/auth/admin-session'), {
        method: 'GET',
        credentials: 'include',
        headers: { 'Cache-Control': 'no-store' },
      });
    } catch {
      /* ignore */
    }
  }, []);

  // Server-side Test Premium (Play closed testing): the server already lifts the tier; this mirrors it in the UI.
  useEffect(() => {
    if (!user?.uid) { setTestPremium(false); return; }
    let cancelled = false;
    (async () => {
      try {
        const tok = await user.getIdToken();
        const r = await fetch(apiUrl('/api/test-premium/status'), { headers: { Authorization: `Bearer ${tok}` }, cache: 'no-store' });
        const j = await r.json();
        if (!cancelled) setTestPremium(j?.active === true);
      } catch { if (!cancelled) setTestPremium(false); }
    })();
    return () => { cancelled = true; };
  }, [user?.uid]);

  const displayEmail = user?.email ?? adminEmail;
  const isAuthenticated = !!user || isAdmin;
  // Growth unlock is feature-side (standard-only via canUseStandardFeatures); normal users stay on Firestore free plan.
  // Admin remains premium for ops; do not auto-upgrade free users during growth.
  const testPremiumOn = testPremium && !!user && !isAdmin;
  const effectivePlan: SubscriptionPlan = isAdmin || testPremiumOn
    ? 'premium'
    : subscriptionPlan;

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin,
        isAuthenticated,
        displayEmail,
        loading,
        authError,
        clearAuthError,
        subscriptionPlan: effectivePlan,
        testPremium: testPremiumOn,
        subscriptionExpiresAt,
        setSubscriptionPlan,
        login,
        register,
        resetPassword,
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
