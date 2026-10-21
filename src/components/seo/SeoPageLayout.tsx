import { useEffect, type ReactNode } from "react";
import { SiteDisclaimer } from '../SiteDisclaimer';
import { ArrowRight, BookOpen, Globe } from "lucide-react";
import { SimulationLegalNotice } from "../SimulationLegalNotice";
import { LegalFooterLinks } from "../legal/LegalFooterLinks";
import { APP_IMAGES } from "../../assets/images";
import {
  SEO_DISCLAIMER,
  SEO_NAV_LINKS,
  buildFaqJsonLd,
  type SeoFaq,
} from "../../lib/seo/pages";

type Props = {
  title: string;
  description: string;
  canonicalPath: string;
  faqs: SeoFaq[];
  children: ReactNode;
};

/** Shared chrome for SEO content pages — matches LandingPage dark theme. */
export function SeoPageLayout({
  title,
  description,
  canonicalPath,
  faqs,
  children,
}: Props) {
  useEffect(() => {
    document.title = title;
    const setMeta = (sel: string, attr: string, value: string) => {
      let el = document.querySelector(sel) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement("meta");
        if (sel.includes("property=")) {
          el.setAttribute("property", sel.match(/property="([^"]+)"/)![1]);
        } else {
          el.setAttribute("name", sel.match(/name="([^"]+)"/)![1]);
        }
        document.head.appendChild(el);
      }
      el.setAttribute(attr, value);
    };
    setMeta('meta[name="description"]', "content", description);
    setMeta('meta[property="og:title"]', "content", title);
    setMeta('meta[property="og:description"]', "content", description);

    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    const origin = window.location.origin;
    link.href = `${origin}${canonicalPath}`;

    const scriptId = "gallopx-faq-jsonld";
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = scriptId;
      script.type = "application/ld+json";
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(buildFaqJsonLd(faqs));

    return () => {
      document.getElementById(scriptId)?.remove();
    };
  }, [title, description, canonicalPath, faqs]);

  return (
    <div className="bg-[#0F172A] text-white min-h-screen font-sans overflow-x-hidden selection:bg-blue-500/30 relative">
      <div className="fixed inset-0 z-0 pointer-events-none">
        <img
          referrerPolicy="no-referrer"
          src={APP_IMAGES.mainBg}
          alt=""
          className="w-full h-full object-cover opacity-40 scale-105"
        />
        <div className="absolute inset-0 bg-[#0F172A]/70" />
      </div>

      <div className="relative z-10">
        <nav className="fixed top-0 left-0 right-0 z-50 bg-[#0F172A]/90 backdrop-blur-md border-b border-white/10">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
            <a href="/" className="flex items-center gap-2 sm:gap-3 min-w-0">
              <div className="w-9 h-9 bg-white rounded-xl flex items-center justify-center p-1 overflow-hidden">
                <img
                  referrerPolicy="no-referrer"
                  src={APP_IMAGES.logo}
                  alt="GallopX"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-lg font-black tracking-tight leading-none">
                  Gallop<span className="text-blue-500">X</span>
                </span>
                <span className="hidden min-[400px]:block text-[9px] font-medium tracking-widest text-slate-400 mt-0.5 truncate">
                  ANALİZ · EĞİTİM · SİMÜLASYON
                </span>
              </div>
            </a>
            <div className="hidden sm:flex items-center gap-4 text-sm font-semibold text-slate-300">
              {SEO_NAV_LINKS.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  className={
                    canonicalPath === l.href
                      ? "text-blue-400"
                      : "hover:text-white transition"
                  }
                >
                  {l.label}
                </a>
              ))}
            </div>
            <a
              href="/?enter=1"
              className="bg-blue-600 hover:bg-blue-500 text-white px-3 sm:px-4 py-2 rounded-lg text-sm font-bold transition flex items-center gap-1.5 sm:gap-2 shrink-0 whitespace-nowrap"
            >
              <span className="hidden min-[400px]:inline">Uygulamayı </span>Aç
              <ArrowRight size={16} />
            </a>
          </div>
        </nav>

        <div className="fixed top-16 left-0 right-0 z-40">
          <SimulationLegalNotice
            variant="banner"
            className="bg-slate-950/90 backdrop-blur-md border-t-0"
          />
        </div>

        <main className="pt-36 pb-20 px-4 sm:px-6">
          <div className="max-w-3xl mx-auto min-w-0 break-words">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-500/15 border border-blue-400/25 text-blue-200 text-xs font-bold uppercase tracking-wider mb-6">
              <BookOpen size={14} />
              Rehber · Ücretsiz SEO içeriği
            </div>
            {children}

            <aside
              role="note"
              className="mt-12 p-5 rounded-2xl bg-amber-500/10 border border-amber-400/30 text-amber-50/95 text-sm leading-relaxed"
            >
              <strong className="text-amber-200">Yasal uyarı:</strong> {SEO_DISCLAIMER}
            </aside>

            <section className="mt-14 p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-blue-900/40 to-indigo-950/40 border border-blue-400/20 text-center">
              <Globe className="mx-auto text-blue-400 mb-4" size={32} />
              <h2 className="text-2xl font-black mb-3">GallopX paneline geçin</h2>
              <p className="text-slate-300 mb-6 max-w-lg mx-auto">
                TJK programı, risk analizi ve sanal olasılık simülasyonunu ücretsiz deneyin.
                Gerçek bahis değildir — yalnızca analiz ve eğitim.
              </p>
              <a
                href="/?enter=1"
                className="inline-flex max-w-full items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-6 sm:px-8 py-3.5 rounded-xl font-black shadow-[0_0_25px_rgba(37,99,235,0.35)] transition"
              >
                Uygulamayı / paneli aç
                <ArrowRight size={20} />
              </a>
            </section>

            <nav
              aria-label="İlgili rehberler"
              className="mt-12 flex flex-wrap gap-3 justify-center text-sm"
            >
              {SEO_NAV_LINKS.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 hover:border-blue-400/40 hover:text-blue-300 transition font-semibold"
                >
                  {l.label}
                </a>
              ))}
              <a
                href="/"
                className="px-4 py-2 rounded-lg bg-white/5 border border-white/10 hover:border-blue-400/40 hover:text-blue-300 transition font-semibold"
              >
                Ana sayfa
              </a>
            </nav>
          </div>
        </main>

        <footer className="py-8 border-t border-white/5 bg-black/50 text-center text-sm text-gray-500 px-6">
          <SiteDisclaimer className="mb-4" />
          <p className="mb-2">
            &copy; {new Date().getFullYear()} GallopX Intelligence. Analiz · eğitim ·
            simülasyon.
          </p>
          <p className="text-xs text-slate-600 max-w-xl mx-auto">{SEO_DISCLAIMER}</p>
          <LegalFooterLinks className="mt-4" />
        </footer>
      </div>
    </div>
  );
}

export function SeoSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-10">
      <h2 className="text-2xl font-black tracking-tight text-white mb-4">{title}</h2>
      <div className="text-slate-300 leading-relaxed space-y-4 text-[15px] sm:text-base">
        {children}
      </div>
    </section>
  );
}

export function SeoFaqBlock({ faqs }: { faqs: SeoFaq[] }) {
  return (
    <section className="mt-12" aria-labelledby="faq-heading">
      <h2 id="faq-heading" className="text-2xl font-black tracking-tight mb-6">
        Sık sorulan sorular
      </h2>
      <div className="space-y-4">
        {faqs.map((f) => (
          <details
            key={f.question}
            className="group rounded-2xl bg-white/5 border border-white/10 open:border-blue-400/30"
          >
            <summary className="cursor-pointer list-none px-5 py-4 font-bold text-white flex items-center justify-between gap-3">
              {f.question}
              <span className="text-blue-400 group-open:rotate-45 transition text-xl leading-none">
                +
              </span>
            </summary>
            <p className="px-5 pb-4 text-slate-300 text-sm leading-relaxed">{f.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
