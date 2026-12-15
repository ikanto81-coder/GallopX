/** Site-wide notice: information only (not a betting operator), affiliate disclosure (TR+EN), 18+. */
export const DISCLAIMER_TR = 'Bilgi amaçlıdır, bahis şirketi değildir / bahis alınmaz.';
export const DISCLAIMER_EN = 'For information only — not a betting operator; no bets are accepted.';
export const AFFILIATE_TR = 'Affiliate açıklaması: Sitedeki bazı ürün/hizmet bağlantıları ortaklık (affiliate) bağlantısıdır; bu bağlantılardan yapılan alışverişlerden size ek maliyet olmadan komisyon alabiliriz. Bahis veya kumar şirketlerine bağlantı vermeyiz.';
export const AFFILIATE_EN = 'Affiliate disclosure: Some product/service links on this site are affiliate links; we may earn a commission at no extra cost to you. As an Amazon Associate we earn from qualifying purchases. We never link to betting or gambling operators.';
import { useOptionalLanguage } from '../context/LanguageContext';
export function SiteDisclaimer({ className = '', dark = true }: { className?: string; dark?: boolean }) {
  const lang = useOptionalLanguage();
  const tr = lang === 'tr';
  return (
    <div data-testid="site-disclaimer" className={`max-w-3xl mx-auto text-[11px] leading-relaxed flex flex-col items-center gap-1 ${dark ? 'text-slate-400' : 'text-gray-500'} ${className}`}>
      <div className="flex items-center gap-2 font-bold">
        <span data-testid="badge-18" aria-label={tr ? "18 yaş ve üzeri" : "18 years and over"} className="inline-flex items-center justify-center rounded-full border-2 border-rose-500 text-rose-500 w-7 h-7 text-[10px] font-black">18+</span>
        <span>{tr ? <>{DISCLAIMER_TR} <span className="font-normal">{DISCLAIMER_EN}</span></> : DISCLAIMER_EN}</span>
      </div>
      {tr && <p>{AFFILIATE_TR}</p>}
      <p lang="en">{AFFILIATE_EN}</p>
    </div>
  );
}
