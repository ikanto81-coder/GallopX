import { useEffect, useState } from 'react';
import { X, Loader2, CheckCircle2 } from 'lucide-react';
import { updateProfile } from 'firebase/auth';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { auth } from '../lib/firebase';
import { apiUrl } from '../lib/api';

export const PREORDER_PENDING_KEY = 'gallopx_preorder_pending_plan';

interface Props {
  plan: string;
  onClose: () => void;
}

export function PreorderModal({ plan, onClose }: Props) {
  const { t } = useLanguage();
  const { user, loginWithGoogle } = useAuth();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (user?.displayName && !name) setName(user.displayName);
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    setErr(null);
    setBusy(true);
    try {
      if (!auth.currentUser) {
        try { sessionStorage.setItem(PREORDER_PENDING_KEY, plan); } catch { /* ignore */ }
        await loginWithGoogle();
      }
      const cu = auth.currentUser;
      if (!cu) { setErr(t('preorder.loginNeeded')); return; }
      const finalName = (name || cu.displayName || '').trim();
      if (finalName && finalName !== cu.displayName) {
        try { await updateProfile(cu, { displayName: finalName }); } catch { /* ignore */ }
      }
      const token = await cu.getIdToken();
      const res = await fetch(apiUrl('/api/preorder/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ plan, name: finalName, email: cu.email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) { setErr(t('preorder.error')); return; }
      try { sessionStorage.removeItem(PREORDER_PENDING_KEY); } catch { /* ignore */ }
      setDone(true);
    } catch {
      setErr(t('preorder.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-gray-900/70 flex items-center justify-center p-4" role="dialog" aria-modal="true" data-testid="preorder-modal">
      <div className="bg-white rounded-3xl w-full max-w-md p-6 sm:p-8 relative shadow-2xl">
        <button type="button" onClick={onClose} aria-label="close" className="absolute top-4 right-4 p-2 rounded-full hover:bg-gray-100 text-gray-500">
          <X size={20} />
        </button>
        {done ? (
          <div className="text-center py-4">
            <CheckCircle2 size={48} className="mx-auto text-emerald-500 mb-4" />
            <h3 className="text-xl font-black text-gray-900 mb-2">{t('preorder.successTitle')}</h3>
            <p className="text-sm text-gray-600 mb-6">{t('preorder.successDesc')}</p>
            <button type="button" onClick={onClose} className="w-full py-3 rounded-xl bg-gray-900 text-white font-bold">{t('preorder.close')}</button>
          </div>
        ) : (
          <>
            <h3 className="text-xl font-black text-gray-900 mb-2 pr-8">{t('preorder.title')}</h3>
            <p className="text-sm text-gray-600 mb-5">{t('preorder.desc')}</p>
            {auth.currentUser && (
              <div className="space-y-3 mb-5">
                <label className="block text-xs font-bold text-gray-500">{t('preorder.name')}
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="mt-1 w-full border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-900" />
                </label>
                <label className="block text-xs font-bold text-gray-500">{t('preorder.email')}
                  <input value={auth.currentUser.email || ''} readOnly className="mt-1 w-full border border-gray-100 bg-gray-50 rounded-xl px-3 py-2 text-sm text-gray-600" />
                </label>
              </div>
            )}
            {err && <p className="text-sm font-bold text-rose-600 mb-3">{err}</p>}
            <button type="button" disabled={busy} onClick={() => void submit()} className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black flex items-center justify-center gap-2">
              {busy && <Loader2 size={16} className="animate-spin" />}
              {t('preorder.button')}
            </button>
            {!auth.currentUser && <p className="text-xs text-gray-400 mt-3 text-center">{t('preorder.loginHint')}</p>}
          </>
        )}
      </div>
    </div>
  );
}
