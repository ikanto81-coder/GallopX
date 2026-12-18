import { motion } from 'motion/react';
import { Globe, MapPin, BarChart3, Ticket, BookmarkCheck, Info } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

/** Landing page "how to use" guide (approved TR copy + EN/ES translations). */
export function LandingUserGuide() {
  const { t } = useLanguage();

  const steps = [
    { icon: <Globe className="text-blue-300" size={26} />, bg: 'bg-blue-500/20', title: t('landing.guide.s1.title'), desc: t('landing.guide.s1.desc') },
    { icon: <MapPin className="text-indigo-300" size={26} />, bg: 'bg-indigo-500/20', title: t('landing.guide.s2.title'), desc: t('landing.guide.s2.desc') },
    { icon: <BarChart3 className="text-sky-300" size={26} />, bg: 'bg-sky-500/20', title: t('landing.guide.s3.title'), desc: t('landing.guide.s3.desc') },
    { icon: <Ticket className="text-amber-300" size={26} />, bg: 'bg-amber-500/20', title: t('landing.guide.s4.title'), desc: t('landing.guide.s4.desc') },
    { icon: <BookmarkCheck className="text-emerald-300" size={26} />, bg: 'bg-emerald-500/20', title: t('landing.guide.s5.title'), desc: t('landing.guide.s5.desc') },
  ];

  return (
    <section id="user-guide" aria-labelledby="user-guide-title" className="py-16 md:py-24 bg-[#141E33] border-y border-white/5 relative px-4 sm:px-6">
      <div className="max-w-5xl mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-10 md:mb-16">
          <h2 id="user-guide-title" className="text-3xl lg:text-4xl font-black mb-4 break-words">
            {t('landing.guide.title')}
          </h2>
          <p className="text-gray-400 leading-relaxed break-words">
            {t('landing.guide.subtitle')}
          </p>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 list-none p-0 m-0">
          {steps.map((step, idx) => (
            <motion.li
              key={idx}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.5, delay: idx * 0.08 }}
              className={`min-w-0 bg-[#0F172A] border border-white/5 p-5 sm:p-8 rounded-3xl hover:border-blue-500/30 transition-colors flex flex-col gap-4 ${idx === steps.length - 1 ? 'md:col-span-2' : ''}`}
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className={`w-12 h-12 shrink-0 rounded-2xl flex items-center justify-center ${step.bg}`} aria-hidden="true">
                  {step.icon}
                </div>
                <h3 className="min-w-0 text-lg sm:text-xl font-bold text-white break-words">
                  <span className="text-blue-400 mr-2" aria-hidden="true">{idx + 1}.</span>
                  <span className="sr-only">{t('landing.guide.stepLabel')} {idx + 1}: </span>
                  {step.title}
                </h3>
              </div>
              <p className="text-gray-400 leading-relaxed text-sm sm:text-base break-words">
                {step.desc}
              </p>
            </motion.li>
          ))}
        </ol>

        <aside aria-labelledby="user-guide-note-title" className="mt-6 md:mt-8 flex items-start gap-3 p-5 sm:p-6 bg-blue-900/20 border border-blue-500/20 rounded-2xl">
          <Info className="text-blue-400 shrink-0 mt-0.5" size={22} aria-hidden="true" />
          <p className="min-w-0 text-sm sm:text-base text-gray-300 leading-relaxed break-words">
            <strong id="user-guide-note-title" className="text-white">{t('landing.guide.noteLabel')}: </strong>
            {t('landing.guide.note')}
          </p>
        </aside>
      </div>
    </section>
  );
}
