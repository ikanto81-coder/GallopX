import { useLanguage } from '../../context/LanguageContext';
import { LEGAL_PAGES, type LegalLang } from '../../lib/legal/content';

/** Footer nav with links to all legal pages (label language follows LanguageContext). */
export function LegalFooterLinks({ className = '' }: { className?: string }) {
  const { language, t } = useLanguage();
  const lang: LegalLang = language === 'tr' ? 'tr' : 'en';
  const suffix = lang === 'en' ? '?lang=en' : '';
  return (
    <nav
      aria-label={t('legal.nav')}
      className={`flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-slate-500 font-semibold ${className}`}
    >
      {LEGAL_PAGES.map((p) => (
        <a key={p.path} href={`${p.path}${suffix}`} className="hover:text-blue-400 transition">
          {p.label[lang]}
        </a>
      ))}
    </nav>
  );
}
