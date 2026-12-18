import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Trophy, Brain, Orbit, Activity, ChevronRight, PlayCircle, Image as ImageIcon, Zap, ShieldCheck, Database, Globe, Cpu } from 'lucide-react';
import { HowItWorks } from './HowItWorks';
import { LandingUserGuide } from './LandingUserGuide';
import { SimulationLegalNotice } from './SimulationLegalNotice';
import { useLanguage } from '../context/LanguageContext';
import { APP_IMAGES } from '../assets/images';
import { GROWTH_MODE } from '../lib/features';
import { AdSlot } from './AdSlot';
import { LegalFooterLinks } from './legal/LegalFooterLinks';
import { SiteDisclaimer } from './SiteDisclaimer';

interface Props {
  onEnterApp: () => void;
}

export function LandingPage({ onEnterApp }: Props) {
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const { t, language, setLanguage } = useLanguage();

  if (showHowItWorks) {
    return <HowItWorks onBack={() => setShowHowItWorks(false)} onEnterApp={onEnterApp} />;
  }

  return (
    <div className="bg-[#0F172A] text-white min-h-screen font-sans overflow-x-hidden selection:bg-blue-500/30 relative">
      {/* Fixed Background Image */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <img 
          referrerPolicy="no-referrer"
          src={APP_IMAGES.mainBg} 
          alt="Background" 
          className="w-full h-full object-cover opacity-65 scale-105 transition-opacity duration-1000" 
        />
        <div className="absolute inset-0 bg-[#0F172A]/45 backdrop-blur-[1px]"></div>
      </div>

      <div className="relative z-10">
        {/* Navbar */}
        <nav className="fixed top-0 left-0 right-0 z-50 bg-[#0F172A]/80 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-10 h-10 shrink-0 bg-white rounded-xl flex items-center justify-center p-1 overflow-hidden">
              <img referrerPolicy="no-referrer" src={APP_IMAGES.logo} alt="Logo" className="w-full h-full object-contain" />
            </div>
            <div className="flex flex-col">
              <span className="text-xl font-black tracking-tight leading-none">Gallop<span className="text-blue-500">X</span></span>
              <span className="hidden min-[400px]:block text-[10px] font-medium tracking-widest text-slate-400 mt-1">INTELLIGENCE</span>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-4 lg:gap-6 shrink-0">
            <div className="hidden md:flex items-center gap-4 text-sm font-semibold text-slate-300">
              <a href="/analiz" className="hover:text-white transition">Analiz</a>
              <a href="/agf-analizi" className="hover:text-white transition">AGF</a>
              <a href="/sanal-kupon" className="hover:text-white transition">Sanal Kupon</a>
            </div>
            <div className="relative group flex items-center gap-2 cursor-pointer bg-white/5 hover:bg-white/10 px-2 sm:px-3 py-1.5 rounded-lg border border-white/10 transition">
              <Globe size={16} className="text-blue-400 hidden sm:block" />
              <select 
                value={language}
                onChange={(e) => setLanguage(e.target.value as any)}
                className="bg-transparent border-none text-sm font-bold text-gray-200 outline-none cursor-pointer appearance-none pr-1 sm:pr-4"
              >
                <option value="tr" className="text-gray-900">Türkçe</option>
                <option value="en" className="text-gray-900">English</option>
                <option value="es" className="text-gray-900">Español</option>
              </select>
            </div>
            <button 
              onClick={onEnterApp}
              className="bg-blue-600 hover:bg-blue-500 text-white px-3 sm:px-5 py-2.5 rounded-lg text-sm font-bold transition shadow-[0_0_15px_rgba(37,99,235,0.3)] hover:shadow-[0_0_25px_rgba(37,99,235,0.5)] flex items-center gap-1.5 sm:gap-2 whitespace-nowrap"
              aria-label={t('landing.tryApp')}
            >
              <span className="hidden sm:inline">{t('landing.tryApp')}</span>
              <span className="sm:hidden">{t('landing.navEnterShort')}</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </nav>

      {/* Persistent legal separator — sticky under navbar */}
      <div className="fixed top-20 left-0 right-0 z-40">
        <SimulationLegalNotice variant="banner" className="bg-slate-950/90 backdrop-blur-md border-t-0" />
        {GROWTH_MODE && (
          <div className="bg-emerald-600/95 text-white text-center text-sm sm:text-base font-bold px-4 py-2 border-b border-emerald-400/40 shadow-md">
            {t('growth.landingBanner')}
          </div>
        )}
      </div>

      {/* Hero Section */}
      <section className="relative pt-48 pb-20 lg:pt-60 lg:pb-32 overflow-hidden px-6">
        {/* Background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-blue-600/20 blur-[120px] rounded-full pointer-events-none"></div>
        
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-8 items-center relative z-10">
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="flex flex-col gap-6"
          >
            <h1 data-testid="hero-headline" className="text-4xl min-[400px]:text-5xl lg:text-6xl xl:text-7xl break-words font-black leading-[1.08] tracking-tight text-white drop-shadow-sm">
              {t('landing.cta1')}{' '}<br className="hidden sm:block"/>
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-400">{t('landing.cta2')}</span>
            </h1>
            <p className="text-2xl min-[400px]:text-3xl lg:text-4xl font-black leading-tight tracking-tight text-white/90 break-words">
              {t('landing.title1')}{' '}
              <span className="text-blue-300">{t('landing.title2')}</span>
            </p>
            <div className="inline-flex items-center gap-3 px-4 sm:px-6 py-3 rounded-2xl sm:rounded-full bg-indigo-500/20 border border-indigo-400/30 w-fit max-w-full shadow-[0_0_15px_rgba(99,102,241,0.2)]">
              <span className="w-2.5 h-2.5 shrink-0 rounded-full bg-amber-400 animate-pulse shadow-[0_0_8px_rgba(251,191,36,0.8)]"></span>
              <span className="min-w-0 break-words text-sm sm:text-lg md:text-xl font-black text-amber-300 uppercase tracking-wider sm:tracking-widest drop-shadow-md">
                {t('landing.newSlogan')}
              </span>
            </div>

            <p className="text-xl md:text-2xl font-bold text-indigo-200/90 tracking-tight">
              {t('landing.revolution')}
            </p>
            
            <div className="bg-gradient-to-br from-indigo-900/60 to-blue-900/40 border border-blue-400/30 rounded-2xl p-6 shadow-2xl relative overflow-hidden mt-2 max-w-2xl backdrop-blur-sm">
              <div className="absolute top-[-50%] right-[-10%] w-64 h-64 bg-blue-500/20 rounded-full blur-[60px] pointer-events-none"></div>
              <div className="relative z-10">
                <h3 className="text-2xl md:text-3xl font-black text-white mb-3 tracking-tight flex items-start gap-3">
                  <Database className="text-sky-400 shrink-0 mt-1" size={28} />
                  <span>
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 to-amber-400">{t('landing.slogan.title.prefix')}</span> {t('landing.slogan.title.suffix')}
                  </span>
                </h3>
                <p className="text-lg text-blue-50 font-medium leading-relaxed">
                  <strong className="text-white">GallopX</strong> {t('landing.slogan.desc.prefix')} <strong className="text-sky-300">{t('landing.slogan.desc.highlight')}</strong> {t('landing.slogan.desc.suffix')}
                </p>
              </div>
            </div>
            
            <div className="flex flex-wrap items-center gap-4 mt-6">
              <button 
                onClick={() => setShowHowItWorks(true)}
                className="relative overflow-hidden group bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-8 py-4 md:px-10 md:py-5 rounded-2xl font-black text-lg md:text-xl hover:scale-105 active:scale-95 transition-all flex items-center gap-3 shadow-[0_0_30px_rgba(59,130,246,0.5)] border border-blue-400/30"
              >
                <div className="absolute inset-0 bg-white/20 group-hover:translate-x-full transition-transform duration-500 skew-x-12 -translate-x-full"></div>
                <PlayCircle size={26} className="text-white animate-pulse group-hover:text-amber-300 transition-colors" />
                {t('landing.discover')}
              </button>

              <button 
                onClick={onEnterApp}
                className="bg-white/5 border border-white/10 text-white px-8 py-4 md:py-5 rounded-xl font-bold text-lg hover:bg-white/10 hover:border-white/30 hover:scale-105 active:scale-95 transition-all flex items-center gap-2 backdrop-blur-md"
              >
                {t('landing.start')}
                <ChevronRight size={22} className="text-gray-400" />
              </button>
            </div>
          </motion.div>
          
          <motion.div 
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1, delay: 0.2 }}
            className="relative"
          >
            <div className="aspect-[4/3] rounded-3xl overflow-hidden border border-white/10 shadow-2xl relative bg-gray-900 group">
              <img 
                referrerPolicy="no-referrer"
                src={APP_IMAGES.mainBg} 
                alt="Race Horses" 
                className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-700" 
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/20 to-transparent"></div>
              
              {/* Floating UI Elements */}
              <div className="absolute bottom-6 left-6 right-6 bg-black/60 backdrop-blur-md rounded-2xl border border-white/10 p-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-emerald-500/20 rounded-full flex items-center justify-center">
                    <Brain className="text-emerald-400" size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold text-white mb-0.5">{t('landing.aiAnalysis')}</h4>
                    <p className="text-xs text-emerald-400 font-medium">{t('landing.racesProcessed')}</p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-black text-white">{t('landing.hitRateValue')}</div>
                  <div className="text-[10px] text-gray-400 uppercase tracking-wider font-bold">{t('landing.hitRate')}</div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="py-24 bg-[#141E33] border-y border-white/5 relative px-6">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <h2 className="text-3xl lg:text-4xl font-black mb-4">
              {t('landing.advTitle')}
            </h2>
            <p className="text-gray-400">
              {t('landing.advDesc')}
            </p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="bg-[#0F172A] border border-white/5 p-8 rounded-3xl hover:border-blue-500/30 transition-all duration-500 group relative overflow-hidden">
              <div className="absolute inset-0 z-0">
                <img referrerPolicy="no-referrer" src={APP_IMAGES.heroBg} alt="Horse Background" className="w-full h-full object-cover opacity-60 group-hover:opacity-80 group-hover:scale-110 transition-all duration-700" />
                <div className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-[2px]"></div>
              </div>
              <div className="relative z-10">
                <div className="w-14 h-14 bg-blue-500/20 backdrop-blur-md rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <Orbit className="text-blue-300" size={28} />
                </div>
                <h3 className="text-2xl font-bold mb-3 text-white drop-shadow-md">
                  {t('landing.f1.title')}
                </h3>
                <p className="text-gray-100 text-sm leading-relaxed font-medium drop-shadow-md">
                  {t('landing.f1.desc')}
                </p>
              </div>
            </div>
            
            <div className="bg-[#0F172A] border border-white/5 p-8 rounded-3xl hover:border-amber-500/30 transition-all duration-500 group relative overflow-hidden">
              <div className="absolute inset-0 z-0">
                <img referrerPolicy="no-referrer" src={APP_IMAGES.jockeyBg} alt="Jockey Background" className="w-full h-full object-cover opacity-60 group-hover:opacity-80 group-hover:scale-110 transition-all duration-700" />
                <div className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-[2px]"></div>
              </div>
              <div className="relative z-10">
                <div className="w-14 h-14 bg-amber-500/20 backdrop-blur-md rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <Trophy className="text-amber-300" size={28} />
                </div>
                <h3 className="text-2xl font-bold mb-3 text-white drop-shadow-md">
                  {t('landing.f2.title')}
                </h3>
                <p className="text-gray-100 text-sm leading-relaxed font-medium drop-shadow-md">
                  {t('landing.f2.desc')}
                </p>
              </div>
            </div>
            
            <div className="bg-[#0F172A] border border-white/5 p-8 rounded-3xl hover:border-emerald-500/30 transition-all duration-500 group relative overflow-hidden">
              <div className="absolute inset-0 z-0">
                <img referrerPolicy="no-referrer" src={APP_IMAGES.simulatorBg} alt="Simulator Background" className="w-full h-full object-cover opacity-60 group-hover:opacity-80 group-hover:scale-110 transition-all duration-700" />
                <div className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-[2px]"></div>
              </div>
              <div className="relative z-10">
                <div className="w-14 h-14 bg-emerald-500/20 backdrop-blur-md rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <Activity className="text-emerald-300" size={28} />
                </div>
                <h3 className="text-xl font-bold mb-3 text-white drop-shadow-md">
                  {t('landing.f3.title')}
                </h3>
                <p className="text-gray-100 text-sm leading-relaxed font-medium drop-shadow-md">
                  {t('landing.f3.desc')}
                </p>
              </div>
            </div>
            
            <div className="bg-[#0F172A] border border-white/5 p-8 rounded-3xl hover:border-purple-500/30 transition-all duration-500 group relative overflow-hidden">
              <div className="absolute inset-0 z-0">
                <img referrerPolicy="no-referrer" src={APP_IMAGES.hippodromeBg} alt="Hipodrom Background" className="w-full h-full object-cover opacity-60 group-hover:opacity-80 group-hover:scale-110 transition-all duration-700" />
                <div className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-[2px]"></div>
              </div>
              <div className="relative z-10">
                <div className="w-14 h-14 bg-purple-500/20 backdrop-blur-md rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                  <Database className="text-purple-300" size={28} />
                </div>
                <h3 className="text-xl font-bold mb-3 text-white drop-shadow-md">
                  {t('landing.f4.title')}
                </h3>
                <p className="text-gray-100 text-sm leading-relaxed drop-shadow-md">
                  {t('landing.f4.desc')}
                </p>
              </div>
            </div>
            
            <div className="bg-[#0F172A] border border-white/5 p-8 rounded-3xl hover:border-rose-500/30 transition-all duration-500 group md:col-span-2 lg:col-span-2 flex flex-col items-center text-center justify-center relative overflow-hidden min-h-[250px]">
              <div className="absolute inset-0 z-0">
                <img referrerPolicy="no-referrer" src={APP_IMAGES.mainBg} alt="Live Background" className="w-full h-full object-cover opacity-60 group-hover:opacity-80 group-hover:scale-110 transition-all duration-700" />
                <div className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-[1px]"></div>
              </div>
              <div className="relative z-10 flex flex-col items-center">
                <ShieldCheck className="text-rose-300 mb-4 drop-shadow-lg" size={48} />
                <h3 className="text-3xl font-bold mb-2 text-white drop-shadow-lg">
                  {t('landing.f5.title')}
                </h3>
                <p className="text-gray-100 text-sm max-w-lg mb-6 font-medium drop-shadow-md">
                  {t('landing.f5.desc')}
                </p>
                <button onClick={onEnterApp} className="px-8 py-3 bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/30 rounded-full text-white text-lg font-black transition-all transform hover:scale-105 active:scale-95 shadow-xl">
                  {t('landing.f5.btn')}
                </button>
              </div>
            </div>

            <div className="bg-[#0F172A] border border-white/5 p-8 rounded-3xl hover:border-sky-500/30 transition-all duration-500 group md:col-span-2 lg:col-span-3 flex flex-col md:flex-row items-center justify-between gap-8 relative overflow-hidden mt-2">
               <div className="absolute inset-0 z-0">
                 <div className="absolute right-0 top-0 w-[500px] h-[500px] bg-sky-600/10 blur-[100px] rounded-full pointer-events-none"></div>
               </div>
               <div className="relative z-10 md:w-2/3">
                 <div className="inline-flex items-center gap-2 px-3 py-1 bg-sky-500/20 border border-sky-400/30 rounded-full text-sky-400 text-xs font-bold uppercase tracking-wider mb-4">
                   <Cpu size={14} /> B2B & SaaS
                 </div>
                 <h3 className="text-3xl font-bold mb-4 text-white drop-shadow-md">
                   {t('landing.f6.title')}
                 </h3>
                 <p className="text-gray-300 text-lg leading-relaxed font-medium">
                   {t('landing.f6.desc')}
                 </p>
                 <button onClick={onEnterApp} className="mt-6 px-6 py-2.5 bg-sky-600/20 hover:bg-sky-500 text-sky-300 hover:text-white border border-sky-500/50 rounded-xl text-sm font-bold transition-all inline-flex items-center gap-2">
                   {t('landing.inspect')} <ChevronRight size={16} />
                 </button>
               </div>
               <div className="relative z-10 md:w-1/3 flex justify-center md:justify-end">
                 <div className="w-48 h-48 bg-gray-900 rounded-3xl border border-gray-800 shadow-2xl flex items-center justify-center relative overflow-hidden group-hover:border-sky-500/50 transition-all duration-500 group-hover:scale-105">
                   <div className="absolute inset-0 bg-gradient-to-t from-gray-900 via-transparent flex items-end justify-center pb-4 z-10 pointer-events-none"></div>
                   <div className="flex flex-col items-center gap-4 relative z-20">
                     <div className="w-16 h-16 bg-sky-500/20 rounded-2xl flex items-center justify-center border border-sky-500/30 mb-1 group-hover:bg-sky-500 group-hover:text-white transition-colors duration-500">
                       <Cpu className="text-sky-400 group-hover:text-white transition-colors duration-500" size={32} />
                     </div>
                     <div className="text-sky-400 font-mono text-xs font-bold tracking-widest uppercase text-center group-hover:text-sky-300 transition-colors">API<br/>Endpoint</div>
                   </div>
                 </div>
               </div>
            </div>

          </div>
        </div>
      </section>

      {/* User Guide (how to use GallopX) */}
      <LandingUserGuide />

      {/* Media & Content Upload Section (Placeholders) */}
      <section id="media" className="py-24 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col lg:flex-row gap-12">
            <div className="lg:w-1/3">
              <h2 className="text-3xl font-black mb-4">{t('landing.mediaTitle1')} <br/><span className="text-blue-500">{t('landing.mediaTitle2')}</span></h2>
              <p className="text-gray-400 mb-6 leading-relaxed">
                {t('landing.mediaDesc')}
              </p>
              <div className="p-6 bg-blue-900/20 border border-blue-500/20 rounded-2xl">
                <Zap className="text-amber-400 mb-3" size={24} />
                <h4 className="font-bold mb-2">{t('landing.bonusTitle')}</h4>
                <p className="text-sm text-gray-400">{t('landing.bonusDesc')}</p>
              </div>
            </div>
            
            <div className="lg:w-2/3 flex flex-col gap-6">
              {/* Video Placeholder */}
              <div id="video-demo" className="aspect-video bg-gray-800 rounded-3xl border border-dashed border-gray-600 flex flex-col items-center justify-center p-8 group relative overflow-hidden transition hover:border-blue-500 cursor-pointer">
                {/* To use actual youtube embed, replace this div with an iframe. Ex:
                 * <iframe src="https://www.youtube.com/embed/YOUR_VIDEO_ID" title="YouTube video player" ... className="absolute inset-0 w-full h-full object-cover"></iframe> 
                 */}
                <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform relative z-10">
                  <PlayCircle size={32} className="text-white" />
                </div>
                <h3 className="text-xl font-bold mb-2 relative z-10 text-center">{t('landing.ytArea')}</h3>
                <p className="text-gray-400 text-sm text-center relative z-10">{t('landing.ytDesc')}</p>
                
                <div className="absolute inset-0 opacity-20 pointer-events-none">
                  <img referrerPolicy="no-referrer" src={APP_IMAGES.mainBg} alt="Background" className="w-full h-full object-cover filter grayscale" />
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Image Placeholder 1 */}
                <div className="aspect-[4/3] bg-gray-800 rounded-3xl border border-dashed border-gray-600 flex flex-col items-center justify-center p-6 transition hover:border-gray-500 cursor-pointer overflow-hidden relative group">
                  <div className="absolute inset-0 z-0">
                    <img referrerPolicy="no-referrer" src={APP_IMAGES.track1} alt="Saha 1" className="w-full h-full object-cover opacity-50 group-hover:opacity-70 transition-opacity" />
                  </div>
                  <div className="relative z-10 flex flex-col items-center">
                    <ImageIcon size={32} className="text-gray-400 mb-3" />
                    <h4 className="font-bold text-lg text-white">{t('landing.photoArea')}</h4>
                    <p className="text-xs text-gray-300">{t('landing.photoDesc')}</p>
                  </div>
                </div>
                
                {/* Image Placeholder 2 */}
                <div className="aspect-[4/3] bg-gray-800 rounded-3xl border border-dashed border-gray-600 flex flex-col items-center justify-center p-6 transition hover:border-gray-500 cursor-pointer overflow-hidden relative group">
                  <div className="absolute inset-0 z-0 bg-indigo-900/50">
                    <img referrerPolicy="no-referrer" src={APP_IMAGES.track2} alt="Dashboard" className="w-full h-full object-cover opacity-50 group-hover:opacity-70 transition-opacity" />
                  </div>
                  <div className="relative z-10 flex flex-col items-center text-center">
                    <Database size={32} className="text-blue-400 mb-3" />
                    <h4 className="font-bold text-lg text-white">{t('landing.dashArea')}</h4>
                    <p className="text-xs text-gray-300">{t('landing.dashDesc')}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Discreet sponsor / AdSense area — below-fold; real ads only when client+slot set */}
      <section className="px-6 pb-4" aria-label="Sponsor">
        <div className="max-w-3xl mx-auto">
          <AdSlot subscriptionPlan="free" variant="banner" theme="dark" className="max-w-3xl mx-auto" />
        </div>
      </section>

      {/* CTA Bottom */}
      <section className="py-24 border-t border-white/10 text-center px-6 relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-[500px] bg-blue-600/10 blur-[100px] rounded-full pointer-events-none"></div>
        <div className="max-w-3xl mx-auto relative z-10">
          <h2 className="text-4xl lg:text-6xl font-black mb-6 tracking-tight">
            {t('landing.cta1')}<br/>
            {t('landing.cta2')}
          </h2>
          <p className="text-xl text-gray-400 mb-10">
            {t('landing.ctaDesc')}
          </p>
          <button 
            onClick={onEnterApp}
            className="bg-blue-600 hover:bg-blue-500 text-white px-10 py-5 rounded-2xl font-black text-xl shadow-[0_0_30px_rgba(37,99,235,0.4)] transition-all hover:scale-105 active:scale-95 flex items-center gap-3 mx-auto"
          >
            {t('landing.ctaBtn')}
            <ArrowRight size={24} />
          </button>
        </div>
      </section>
      
      <footer className="footer py-10 border-t border-white/5 bg-black/50 text-center text-sm text-gray-400 px-6">
        <SiteDisclaimer className="mb-6" />
        <nav aria-label="Rehber" className="flex flex-wrap justify-center gap-4 mb-4 text-slate-400 font-semibold">
          <a href="/analiz" className="hover:text-blue-400 transition">At Yarışı Analiz</a>
          <a href="/agf-analizi" className="hover:text-blue-400 transition">AGF Analizi</a>
          <a href="/sanal-kupon" className="hover:text-blue-400 transition">Sanal Kupon</a>
        </nav>
        <p className="font-bold text-slate-300 mb-1">GallopX Intelligence — {t('landing.title2')}</p>
        <p>&copy; {new Date().getFullYear()} GallopX Intelligence. {t('landing.footer')}</p>
        <LegalFooterLinks className="mt-4" />
      </footer>
      </div>
    </div>
  );
}
