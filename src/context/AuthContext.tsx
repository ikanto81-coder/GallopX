import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
  useCallback,
  useRef,
} from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut as firebaseSignOut,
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
  loading: boolean;
  subscriptionPlan: SubscriptionPlan;
  subscriptionExpiresAt: string | null;
  setSubscriptionPlan: (plan: SubscriptionPlan) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const googleProvider = new GoogleAuthProvider();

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
    await fetch('/api/billing/sync-plan', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (e) {
    console.warn('sync-plan soft call failed', e);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [subscriptionPlan, setSubscriptionPlanState] =
    useState<SubscriptionPlan>('free');
  const [subscriptionExpiresAt, setSubscriptionExpiresAt] = useState<
    string | null
  >(null);
  const wroteBackRef = useRef<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          await ensureUserDoc(firebaseUser);
          // Fire-and-forget server expiry sync
          void softSyncPlanFromServer();
        } catch (e) {
          console.error('ensureUserDoc failed', e);
        }
      } else {
        setSubscriptionPlanState('free');
        setSubscriptionExpiresAt(null);
        wroteBackRef.current = null;
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) {
      setSubscriptionPlanState('free');
      setSubscriptionExpiresAt(null);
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

          const effective = resolveEffectivePlan(stored, expiresRaw);
          setSubscriptionPlanState(effective);

          // Async write-back to free when expired (once per uid+plan)
          if (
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

  const setSubscriptionPlan = useCallback(
    async (plan: SubscriptionPlan) => {
      const expiresAt = computeExpiresAtIso(plan);
      setSubscriptionPlanState(plan);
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
    await createUserWithEmailAndPassword(auth, email, password);
  }, []);

  const loginWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const logout = useCallback(async () => {
    await firebaseSignOut(auth);
    setSubscriptionPlanState('free');
    setSubscriptionExpiresAt(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        subscriptionPlan,
        subscriptionExpiresAt,
        setSubscriptionPlan,
        login,
        register,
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
