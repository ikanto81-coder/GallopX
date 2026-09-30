import { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  getAdSenseConfig,
  getAdConsent,
  setAdConsent,
  ensureAdSenseScript,
} from '../../lib/adsense';

/**
 * Minimal cookie consent — rendered ONLY when AdSense (non-essential) is configured.
 * With no ads/analytics configured the site uses strictly necessary storage only → no banner.
 */
export function CookieConsent() {
  const { language } = useLanguage();
  const [clientId, setClientId] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (getAdConsent() !== null) return;
    let cancelled = false;
    getAdSenseConfig().then((cfg) => {
      if (!cancelled && cfg?.clientId) {
        setClientId(cfg.clientId);
        setVisible(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!visible) return null;
  const tr = language === 'tr';
  const choose = (accepted: boolean) => {
    setAdConsent(accepted);
    setVisible(false);
    if (accepted && clientId) void ensureAdSenseScript(clientId);
  };

  return (
    <div
      role="dialog"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:max-w-md z-[100] p-4 rounded-2xl bg-slate-900/95 border border-white/15 text-slate-200 text-sm shadow-2xl"
    >
      <p className="mb-3 leading-relaxed">
        {tr
          ? 'Ücretsiz planda reklam (Google AdSense) göstermek için reklam çerezleri kullanmak istiyoruz. Zorunlu çerezler her zaman kullanılır.'
          : 'We would like to use advertising cookies to show ads (Google AdSense) on the free plan. Strictly necessary cookies are always used.'}{' '}
        <a href={tr ? '/cerez-politikasi' : '/cerez-politikasi?lang=en'} className="text-blue-400 underline">
          {tr ? 'Çerez Politikası' : 'Cookie Policy'}
        </a>
      </p>
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={() => choose(false)} className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 font-bold">
          {tr ? 'Yalnızca zorunlu' : 'Necessary only'}
        </button>
        <button type="button" onClick={() => choose(true)} className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold">
          {tr ? 'Kabul et' : 'Accept'}
        </button>
      </div>
    </div>
  );
}
