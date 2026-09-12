import { useState, useRef } from 'react';
import { motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { APP_IMAGES } from '../assets/images';

interface Props {
  onComplete: () => void;
  key?: string;
}

export function WelcomeScreen({ onComplete }: Props) {
  const [hasStarted, setHasStarted] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const { language } = useLanguage();

  const handleStart = () => {
    setHasStarted(true);
    
    if (videoRef.current) {
      videoRef.current.muted = false;
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(e => console.log('Video play failed:', e));
    }
    
    // Otomatik 5 saniye sonra geçiş
    setTimeout(onComplete, 5000);
  };

  return (
    <motion.div 
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.8, ease: 'easeInOut' }}
      className="fixed inset-0 z-[100] bg-[#0F172A] flex flex-col items-center justify-center overflow-hidden"
    >
      <div 
        className={`absolute inset-0 w-full h-full bg-[#0F172A] flex items-center justify-center transition-opacity duration-1000 ${hasStarted ? 'opacity-100' : 'opacity-0'}`}
      >
        <video
          ref={videoRef}
          playsInline
          className="w-full h-full object-contain md:object-cover opacity-90"
          poster={APP_IMAGES.heroBg}
        >
          <source src="/intro.mp4" type="video/mp4" />
          <img 
            referrerPolicy="no-referrer"
            src={APP_IMAGES.heroBg} 
            alt="Background" 
            className="w-full h-full object-contain md:object-cover opacity-70 filter saturate-150 contrast-125"
          />
        </video>
      </div>
      
      <div className={`relative z-10 flex flex-col items-center justify-center text-center p-6 transition-all duration-700 ${hasStarted ? 'opacity-0 scale-110 pointer-events-none' : 'opacity-100 scale-100'}`}>
        <div className="w-24 h-24 bg-white rounded-2xl flex items-center justify-center mb-8 shadow-[0_0_40px_rgba(59,130,246,0.2)] p-2 overflow-hidden">
          <img referrerPolicy="no-referrer" src={APP_IMAGES.logo} alt="Logo" className="w-full h-full object-contain" />
        </div>
        <h1 className="text-5xl md:text-6xl font-black text-white mb-2 tracking-tight">Gallop<span className="text-blue-500">X</span></h1>
        <p className="text-blue-500 font-bold tracking-widest uppercase text-sm mb-16">Intelligence</p>
        
        <button 
          onClick={handleStart}
          className="group relative px-8 py-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-lg shadow-[0_0_20px_rgba(59,130,246,0.4)] transition-all hover:scale-105 active:scale-95 overflow-hidden"
        >
          <span>{language === 'tr' ? 'Sisteme Giriş Yap' : language === 'en' ? 'Enter System' : 'Ingreso al Sistema'}</span>
        </button>
      </div>
    </motion.div>
  );
}
