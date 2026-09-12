import { motion } from 'motion/react';
import { ArrowLeft, Orbit, Trophy, Activity, Database, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { APP_IMAGES } from '../assets/images';

interface Props {
  onBack: () => void;
  onEnterApp: () => void;
}

export function HowItWorks({ onBack, onEnterApp }: Props) {
  const { t } = useLanguage();

  const steps = [
    {
      icon: <Orbit className="text-blue-300" size={32} />,
      title: t('hiw.s1.title'),
      description: t('hiw.s1.desc'),
      bgColor: 'bg-blue-500/10'
    },
    {
      icon: <Trophy className="text-amber-300" size={32} />,
      title: t('hiw.s2.title'),
      description: t('hiw.s2.desc'),
      bgColor: 'bg-amber-500/10'
    },
    {
      icon: <ShieldCheck className="text-rose-300" size={32} />,
      title: t('hiw.s3.title'),
      description: t('hiw.s3.desc'),
      bgColor: 'bg-rose-500/10'
    },
    {
      icon: <Activity className="text-emerald-300" size={32} />,
      title: t('hiw.s4.title'),
      description: t('hiw.s4.desc'),
      bgColor: 'bg-emerald-500/10'
    },
    {
      icon: <Database className="text-purple-300" size={32} />,
      title: t('hiw.s5.title'),
      description: t('hiw.s5.desc'),
      bgColor: 'bg-purple-500/10'
    }
  ];

  return (
    <div className="bg-[#0F172A] min-h-screen text-white font-sans selection:bg-blue-500/30 overflow-x-hidden">
      {/* Header */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-[#0F172A]/80 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <button 
            onClick={onBack}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition group"
          >
            <div className="w-10 h-10 bg-white/5 rounded-full flex items-center justify-center group-hover:bg-white/10 transition">
              <ArrowLeft size={20} />
            </div>
            <span className="font-bold text-sm hidden sm:block">{t('hiw.goBack')}</span>
          </button>
          
          <div className="flex items-center gap-3">
             <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center p-1 overflow-hidden">
              <img referrerPolicy="no-referrer" src={APP_IMAGES.logo} alt="Logo" className="w-full h-full object-contain" />
            </div>
            <span className="text-xl font-black tracking-tight hidden sm:block">Gallop<span className="text-blue-500">X</span></span>
          </div>

          <button 
            onClick={onEnterApp}
            className="bg-blue-600 hover:bg-blue-500 text-white px-5 py-2.5 rounded-lg text-sm font-bold transition shadow-[0_0_15px_rgba(37,99,235,0.3)] hover:shadow-[0_0_25px_rgba(37,99,235,0.5)]"
          >
            {t('hiw.tryApp')}
          </button>
        </div>
      </nav>

      <div className="max-w-4xl mx-auto pt-32 pb-24 px-6 relative z-10">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center mb-16"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-500/10 border border-indigo-500/20 mb-6">
            <span className="text-sm font-bold text-indigo-400 tracking-wide uppercase">{t('hiw.explore')}</span>
          </div>
          <h1 className="text-4xl md:text-6xl font-black mb-6 tracking-tight">{t('hiw.title')}</h1>
          <p className="text-lg text-gray-400 leading-relaxed font-medium max-w-2xl mx-auto">
            {t('hiw.desc')}
          </p>
        </motion.div>

        <div className="space-y-12">
          {steps.map((step, idx) => (
            <motion.div 
              key={idx}
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.6, delay: idx * 0.1 }}
              className="flex flex-col md:flex-row gap-6 md:gap-8 items-start bg-[#141E33] p-8 rounded-3xl border border-white/5 hover:border-white/10 transition-colors"
            >
              <div className={`w-16 h-16 shrink-0 rounded-2xl flex items-center justify-center ${step.bgColor}`}>
                {step.icon}
              </div>
              <div>
                <h3 className="text-2xl font-bold mb-3 text-white">{step.title}</h3>
                <p className="text-gray-400 leading-relaxed text-base md:text-lg">
                  {step.description}
                </p>
              </div>
            </motion.div>
          ))}
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="mt-20 text-center bg-gradient-to-t from-blue-900/20 to-transparent p-12 rounded-3xl border border-blue-500/20"
        >
          <h2 className="text-3xl font-black mb-4">{t('hiw.testTitle')}</h2>
          <p className="text-gray-400 mb-8 max-w-xl mx-auto">{t('hiw.testDesc')}</p>
          <button 
            onClick={onEnterApp}
            className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-10 py-4 rounded-xl font-black text-xl shadow-[0_0_30px_rgba(37,99,235,0.4)] hover:shadow-[0_0_40px_rgba(37,99,235,0.6)] hover:scale-105 active:scale-95 transition-all"
          >
            {t('hiw.startMachine')}
          </button>
        </motion.div>
      </div>
    </div>
  );
}
