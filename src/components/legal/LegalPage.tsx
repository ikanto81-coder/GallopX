import { useEffect, type ReactNode } from 'react';
import { ArrowLeft, Scale } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { APP_IMAGES } from '../../assets/images';
import {
  LEGAL_LAST_UPDATED,
  LEGAL_NOTICE,
  type LegalLang,
  type LegalPage as LegalPageData,
} from '../../lib/legal/content';
import { LegalFooterLinks } from './LegalFooterLinks';
import { SiteDisclaimer } from '../SiteDisclaimer';

/** Render text; highlight [PLACEHOLDER] tokens so missing seller data is obvious. */
function withPlaceholders(text: string): ReactNode {
  const parts = text.split(/(\[[^\]]+\])/g);
  return parts.map((part, i) =>
    /^\[[^\]]+\]$/.test(part) ? (
      <mark key={i} className="bg-amber-400/20 text-amber-200 px-1 rounded">
        {part}
      </mark>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

/**
 * Legal page (TR/EN). Language from LanguageContext; `?lang=en` preselects English.
 * Canonical / og:url are injected server-side from APP_URL — not touched here.
 */
export function LegalPage({ page }: { page: LegalPageData }) {
  const { language, setLanguage, t } = useLanguage();

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('lang');
    if (q === 'en' || q === 'tr') setLanguage(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lang: LegalLang = language === 'tr' ? 'tr' : 'en';

  useEffect(() => {
    document.title = page.title[lang];
    document.documentElement.lang = lang;
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', page.description[lang]);
  }, [lang, page]);

  const switchLang = (l: LegalLang) => {
    setLanguage(l);
    const url = new URL(window.location.href);
    if (l === 'en') url.searchParams.set('lang', 'en');
    else url.searchParams.delete('lang');
    window.history.replaceState(null, '', url.pathname + url.search);
  };

  return (
    <div className="bg-[#0F172A] text-white min-h-screen font-sans">
      <nav className="sticky top-0 z-50 bg-[#0F172A]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-3 shrink-0">
            <div className="w-9 h-9 bg-white rounded-xl flex items-center justify-center p-1 overflow-hidden">
              <img referrerPolicy="no-referrer" src={APP_IMAGES.logo} alt="GallopX" className="w-full h-full object-contain" />
            </div>
            <span className="text-lg font-black tracking-tight">
              Gallop<span className="text-blue-500">X</span>
            </span>
          </a>
          <div className="flex items-center gap-2" role="group" aria-label="Language">
            {(['tr', 'en'] as LegalLang[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => switchLang(l)}
                aria-pressed={lang === l}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition ${
                  lang === l ? 'bg-blue-600 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </nav>

      <main className="px-6 pt-10 pb-16">
        <article className="max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/15 border border-blue-400/25 text-blue-200 text-xs font-bold uppercase tracking-wider mb-5">
            <Scale size={14} />
            {t('legal.nav')}
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight leading-tight mb-3">{page.h1[lang]}</h1>
          <p className="text-xs text-slate-500 mb-6">
            {lang === 'tr' ? 'Son güncelleme' : 'Last updated'}: {LEGAL_LAST_UPDATED}
          </p>

          <aside
            role="note"
            data-legal-notice
            className="mb-8 p-4 rounded-2xl bg-amber-500/10 border border-amber-400/30 text-amber-50/95 text-sm leading-relaxed font-semibold"
          >
            {LEGAL_NOTICE[lang]}
          </aside>

          {page.sections[lang].map((s) => (
            <section key={s.h} className="mt-8">
              <h2 className="text-xl font-black tracking-tight mb-3">{s.h}</h2>
              <div className="text-slate-300 leading-relaxed space-y-3 text-[15px]">
                {s.p?.map((para, i) => <p key={i}>{withPlaceholders(para)}</p>)}
                {s.ul && (
                  <ul className="list-disc pl-5 space-y-1.5">
                    {s.ul.map((li, i) => (
                      <li key={i}>{withPlaceholders(li)}</li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ))}

          <a
            href="/"
            className="mt-12 inline-flex items-center gap-2 text-sm font-bold text-blue-400 hover:text-blue-300"
          >
            <ArrowLeft size={16} />
            {lang === 'tr' ? 'Ana sayfaya dön' : 'Back to home'}
          </a>
        </article>
      </main>

      <footer className="py-8 border-t border-white/5 bg-black/50 text-center text-sm text-gray-500 px-6">
        <SiteDisclaimer className="mb-4" />
        <LegalFooterLinks className="mb-4" />
        <p className="text-xs text-slate-600 max-w-xl mx-auto">{LEGAL_NOTICE[lang]}</p>
        <p className="mt-2">&copy; {new Date().getFullYear()} GallopX Intelligence</p>
      </footer>
    </div>
  );
}
