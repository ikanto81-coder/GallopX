import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, ArrowRight, Play, Pause, Activity, TrendingUp, ShieldAlert, CheckCircle2, Award, Clock, Coins } from 'lucide-react';
import { Horse, RiskAnalysis } from '../types';
import { PerformanceChart } from './PerformanceChart';
import { HorsePastRaces } from './HorsePastRaces';
import { useLanguage } from '../context/LanguageContext';
import { APP_IMAGES } from '../assets/images';
import { FloatingAddButton } from './FloatingCouponWindow';
import type { Race } from '../types';

interface Props {
  horse: Horse;
  analysis: RiskAnalysis;
  onBack: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  /** TUR 12: atın koşusu (seyyar kupona eklemek için) */
  race?: Race | null;
}

export function HorseProfileView({ horse, analysis, onBack, onNext, onPrev, race }: Props) {
  const { t, language, L } = useLanguage();
  const localeDate = language === 'tr' ? 'tr-TR' : language === 'es' ? 'es-ES' : 'en-US';

  return (
    <motion.div 
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="bg-white lg:rounded-3xl border-0 lg:border lg:border-gray-200 shadow-xl overflow-hidden flex flex-col h-full w-full"
    >
      {/* Hero Section */}
      <div className="relative h-64 sm:h-72 lg:h-80 w-full shrink-0 bg-gray-900 overflow-hidden">
        <img 
          referrerPolicy="no-referrer"
          src={APP_IMAGES.heroBg} 
          alt={horse.name} 
          key={horse.id}
          className="w-full h-full object-cover opacity-70 z-0"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-gray-900 via-gray-900/60 to-transparent z-10 pointer-events-none" />
        
        <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between">
          <button 
            onClick={onBack}
            className="flex items-center justify-center p-2.5 bg-black/20 hover:bg-black/40 backdrop-blur-md rounded-full text-white transition-all shadow-lg"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="flex items-center gap-2">
            {onPrev && (
              <button 
                onClick={onPrev}
                className="flex items-center justify-center p-2.5 bg-black/20 hover:bg-black/40 backdrop-blur-md rounded-full text-white transition-all shadow-lg"
              >
                <ArrowLeft size={16} />
              </button>
            )}
            {onNext && (
              <button 
                onClick={onNext}
                className="flex items-center justify-center p-2.5 bg-black/20 hover:bg-black/40 backdrop-blur-md rounded-full text-white transition-all shadow-lg"
              >
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="absolute bottom-6 left-6 right-6 z-20">
          <div className="flex justify-between items-end">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-3xl md:text-4xl font-black text-white tracking-tight">{horse.programNo ? <span className="text-white/70 mr-2">{horse.programNo} -</span> : null}{horse.name}</h2>
                {race && <FloatingAddButton horse={horse} race={race} />}
              </div>
              <div className="flex flex-wrap items-center gap-3 mt-3 text-sm text-gray-300 font-medium">
                <span className="bg-white/20 px-2.5 py-1 rounded-md text-white border border-white/10">{horse.age} {t('profile.age')}</span>
                <span className="flex items-center gap-1.5"><strong className="text-white">{t('profile.jockey')}</strong> {horse.jockey}</span>
                <span className="flex items-center gap-1.5"><strong className="text-white">{t('profile.trainer')}</strong> {horse.trainer}</span>
                <span className="flex items-center gap-1.5"><strong className="text-white">{t('profile.weight')}</strong> {horse.weight} kg</span>
              </div>
            </div>
            {/* Quick Risk Badge */}
            {!analysis.noData && <div className={`hidden sm:flex flex-col items-center justify-center p-3 rounded-2xl border backdrop-blur-md ${
              analysis.riskScore > 66 ? 'bg-red-500/20 border-red-500/30 text-red-100' : 
              analysis.riskScore > 33 ? 'bg-amber-500/20 border-amber-500/30 text-amber-100' : 
              'bg-emerald-500/20 border-emerald-500/30 text-emerald-100'
            }`}>
              <ShieldAlert size={20} className="mb-1" />
              <span className="text-[10px] font-bold uppercase tracking-widest opacity-80">{t('profile.risk')}</span>
              <span className="text-2xl font-black leading-none">{analysis.riskScore}</span>
            </div>}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 flex flex-col gap-8 bg-gray-50/50">
        
        {/* Core Scores */}
        {analysis.noData ? (
        <div data-testid="scores-nodata" className="p-4 rounded-2xl border border-dashed border-gray-300 bg-white text-sm font-medium text-gray-700">
          {L("Bu at için TJK'da geçmiş yarış kaydı bulunamadı (ilk koşusu olabilir). Risk, güven ve potansiyel skoru gerçek veri olmadan hesaplanmıyor.", 'No past race record was found for this horse at TJK (it may be its first race). Risk, confidence and potential scores are not calculated without real data.')}
        </div>) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <ScoreWidget label={t('profile.confScore')} score={analysis.confidenceScore} icon={<CheckCircle2 size={18} />} higherIsBetter={true} />
          <ScoreWidget label={t('profile.riskLevel')} score={analysis.riskScore} icon={<ShieldAlert size={18} />} higherIsBetter={false} />
          <ScoreWidget label={t('profile.reward')} score={analysis.rewardPotential} icon={<Award size={18} />} higherIsBetter={true} />
        </div>
        )}

        {/* Yapay Zeka Risk Raporu */}
        <div className="bg-white rounded-2xl p-5 md:p-6 border border-gray-100 shadow-sm">
          <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
            <Activity className="text-indigo-500" />
            {t('profile.aiReportTitle')}
          </h3>
          <p className="text-[15px] font-medium text-gray-600 mb-5 leading-relaxed bg-indigo-50/30 p-4 rounded-xl border border-indigo-50">
            {analysis.explanation.summary}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-3">
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">{t('profile.pros')}</h4>
              {analysis.explanation.pros.map((pro, i) => (
                <div key={i} className="flex gap-3 items-start text-[14px] font-medium text-gray-700">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                  <span className="leading-snug">{pro}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-3">
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">{t('profile.cons')}</h4>
              {analysis.explanation.cons.map((con, i) => (
                <div key={i} className="flex gap-3 items-start text-[14px] font-medium text-gray-700">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5 shrink-0" />
                  <span className="leading-snug">{con}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Kondüsyon & Form */}
          <div className="bg-white rounded-2xl p-5 md:p-6 border border-gray-100 shadow-sm flex flex-col gap-5">
            <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center gap-2">
              <TrendingUp className="text-emerald-500" />
              {t('profile.formTitle')}
            </h3>
            <ProgressBar label={t('profile.fitness')} value={horse.condition.fitness} color="bg-emerald-500" />
            <ProgressBar label={t('profile.stamina')} value={horse.condition.stamina} color="bg-blue-500" />
            <ProgressBar label={t('profile.injury')} value={horse.condition.injuryRisk} color="bg-red-500" inverse />
            <div className="mt-2 pt-4 border-t border-gray-100 flex justify-between items-center">
              <span className="text-sm font-semibold text-gray-500">{t('profile.muscle')}</span>
              <span className="text-sm font-bold text-gray-900 px-3 py-1 bg-gray-100 rounded-lg">{horse.condition.muscleTone}</span>
            </div>
          </div>

          {/* Bahis & Piyasa Trendi */}
          <div className="bg-white rounded-2xl p-5 md:p-6 border border-gray-100 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2">
                <Coins className="text-amber-500" />
                {t('profile.betTitle')}
              </h3>
              
              <div className="flex items-center justify-between mb-6">
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-wide">{t('profile.openOdds')}</span>
                  <span className="text-2xl font-black text-gray-500">{horse.bettingHistory.openingOdds.toFixed(2)}</span>
                </div>
                <ArrowRight className="text-gray-300" />
                <div className="flex flex-col items-end">
                  <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">{t('profile.currOdds')}</span>
                  <span className={`text-3xl font-black ${horse.bettingHistory.closingOdds < horse.bettingHistory.openingOdds ? 'text-emerald-600' : 'text-red-500'}`}>
                    {horse.bettingHistory.closingOdds.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex gap-4">
              <div className="flex-1 bg-gray-50 rounded-xl p-3 border border-gray-100 text-center">
                <div className="text-[10px] font-bold text-gray-400 uppercase mb-1">{t('profile.volume')}</div>
                <div className="text-sm font-bold text-gray-800">{horse.bettingHistory.volume}</div>
              </div>
              <div className="flex-1 bg-gray-50 rounded-xl p-3 border border-gray-100 text-center">
                <div className="text-[10px] font-bold text-gray-400 uppercase mb-1">{t('profile.trend')}</div>
                <div className="text-sm font-bold text-gray-800">{horse.bettingHistory.trend}</div>
              </div>
            </div>
          </div>
        </div>

        {/* TUR 13: sonuç arşivinden son 5 koşu */}
        <HorsePastRaces horse={horse} />

        {/* Geçmiş Performans Grafiği */}
        <div className="bg-white rounded-2xl p-5 md:p-6 border border-gray-100 shadow-sm w-full">
          <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
            <Trophy className="text-yellow-500" />
            {t('profile.histTitle')}
          </h3>
          <PerformanceChart history={horse.history} lastSix={horse.lastSix} />
        </div>

        {/* Galoplar (İdman Raporu) */}
        <div className="bg-white rounded-2xl p-5 md:p-6 border border-gray-100 shadow-sm">
          <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
            <Clock className="text-blue-500" />
            {t('profile.gallopTitle')}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider font-bold">
                <tr>
                  <th className="px-4 py-3 rounded-l-xl">{t('profile.date')}</th>
                  <th className="px-4 py-3">{t('profile.dist')}</th>
                  <th className="px-4 py-3">{t('profile.time')}</th>
                  <th className="px-4 py-3 rounded-r-xl">{t('profile.perfScore')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {horse.gallops.map((g, i) => (
                  <tr key={i} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-4 py-3.5 text-gray-900 font-medium">{new Date(g.date).toLocaleDateString(localeDate, { day: 'numeric', month: 'short' })}</td>
                    <td className="px-4 py-3.5 text-gray-600 font-semibold">{g.distance}m</td>
                    <td className="px-4 py-3.5 text-gray-600 font-semibold">{g.timeSeconds}s</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${g.rating >= 8 ? 'bg-emerald-500' : g.rating >= 6 ? 'bg-amber-400' : 'bg-red-500'}`} style={{ width: `${g.rating * 10}%`}} />
                        </div>
                        <span className="font-bold text-gray-700">{g.rating}/10</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </motion.div>
  );
}

// Icon helper components
import { Trophy } from 'lucide-react';

function ScoreWidget({ label, score, icon, higherIsBetter }: { label: string, score: number, icon: import('react').ReactNode, higherIsBetter: boolean }) {
  let colorClass = '';
  let bgClass = '';
  
  if (higherIsBetter) {
    if (score > 66) { colorClass = 'text-emerald-600'; bgClass = 'bg-emerald-50'; }
    else if (score > 33) { colorClass = 'text-amber-500'; bgClass = 'bg-amber-50'; }
    else { colorClass = 'text-red-500'; bgClass = 'bg-red-50'; }
  } else {
    // Risk score logic
    if (score > 66) { colorClass = 'text-red-600'; bgClass = 'bg-red-50'; }
    else if (score > 33) { colorClass = 'text-amber-500'; bgClass = 'bg-amber-50'; }
    else { colorClass = 'text-emerald-600'; bgClass = 'bg-emerald-50'; }
  }

  return (
    <div className={`flex items-center gap-4 p-4 rounded-2xl border border-gray-100 bg-white shadow-sm`}>
      <div className={`p-3 rounded-xl ${bgClass} ${colorClass}`}>
        {icon}
      </div>
      <div>
        <div className="text-xs font-bold text-gray-400 uppercase tracking-widest">{label}</div>
        <div className="text-2xl font-black text-gray-900 leading-none mt-1">{score}<span className="text-sm text-gray-300">/100</span></div>
      </div>
    </div>
  );
}

function ProgressBar({ label, value, color, inverse = false }: { label: string, value: number, color: string, inverse?: boolean }) {
  // If inverse is true, high value is bad (red), low value is good (green)
  let actualColor = color;
  if(inverse) {
    if(value > 66) actualColor = 'bg-red-500';
    else if (value > 33) actualColor = 'bg-amber-400';
    else actualColor = 'bg-emerald-500';
  } else {
    if(value < 33) actualColor = 'bg-red-500';
    else if (value < 66) actualColor = 'bg-amber-400';
    else actualColor = 'bg-emerald-500';
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between items-center text-sm font-semibold">
        <span className="text-gray-600">{label}</span>
        <span className="text-gray-900">{value}%</span>
      </div>
      <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
        <motion.div 
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 1, ease: 'easeOut', delay: 0.2 }}
          className={`h-full rounded-full ${actualColor}`} 
        />
      </div>
    </div>
  );
}
