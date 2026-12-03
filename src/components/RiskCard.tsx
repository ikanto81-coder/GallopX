import { RiskAnalysis, Horse } from '../types';
import { ShieldAlert, CheckCircle2, Award, Sparkles, X, History } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PerformanceChart } from './PerformanceChart';
import { useLanguage } from '../context/LanguageContext';

interface Props {
  analysis: RiskAnalysis;
  horse: Horse;
  onClose?: () => void;
}

export function RiskCard({ analysis, horse, onClose }: Props) {
  const { t, L } = useLanguage();

  return (
    <motion.div 
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      className="bg-white rounded-3xl border border-gray-200 shadow-xl overflow-hidden flex flex-col relative"
    >
      {/* Header */}
      <div className="p-6 md:p-8 border-b border-gray-100 bg-gradient-to-b from-indigo-50/50 to-white">
        <div className="flex justify-between items-start mb-4">
          <div className="flex items-center gap-2 text-indigo-600 bg-indigo-50 px-3 py-1.5 rounded-full border border-indigo-100/60 w-fit">
            <Sparkles size={14} className="text-indigo-500" />
            <span className="text-[10px] font-black tracking-widest uppercase">{t('profile.aiTitle')}</span>
          </div>
          {onClose && (
            <button 
              onClick={onClose} 
              className="p-2 -mr-2 text-gray-400 hover:text-gray-700 bg-gray-50 hover:bg-gray-100 md:hidden rounded-full transition-colors"
              aria-label={t('ticket.close')}
            >
              <X size={20} />
            </button>
          )}
        </div>
        
        <h3 className="text-3xl font-black text-gray-900 tracking-tight">{analysis.horseName}</h3>
        <p className="text-[15px] font-medium text-gray-600 mt-2.5 leading-relaxed">
          {analysis.explanation.summary}
        </p>
      </div>

      {/* Scores with Progress Bars */}
      <div className="p-6 md:p-8 flex flex-col gap-7 border-b border-gray-100">
        {analysis.noData ? (
        <div data-testid="scores-nodata" className="p-4 rounded-2xl border border-dashed border-gray-300 bg-white text-sm font-medium text-gray-700">
          {L("Bu at için TJK'da geçmiş yarış kaydı bulunamadı (ilk koşusu olabilir). Risk, güven ve potansiyel skoru gerçek veri olmadan hesaplanmıyor.", 'No past race record was found for this horse at TJK (it may be its first race). Risk, confidence and potential scores are not calculated without real data.')}
        </div>) : (<>
        <ScoreRow 
          label={t('horse_list.riskLvl')} 
          score={analysis.riskScore} 
          icon={<ShieldAlert size={18} />} 
          type="risk" 
          t={t}
        />
        <ScoreRow 
          label={t('horse_list.conf')} 
          score={analysis.confidenceScore} 
          icon={<CheckCircle2 size={18} />} 
          type="confidence" 
          t={t}
        />
        <ScoreRow 
          label={t('risk.rewardPot')} 
          score={analysis.rewardPotential} 
          icon={<Award size={18} />} 
          type="reward" 
          t={t}
        />
        </>)}
      </div>

      {/* Performance Chart */}
      <div className="px-6 md:px-8 pt-6 pb-2 border-b border-gray-100">
        <div className="flex items-center gap-2 mb-2">
          <History size={16} className="text-gray-400" />
          <h4 className="font-bold text-gray-900 text-sm">{t('risk.perfHistory')}</h4>
        </div>
        <PerformanceChart history={horse.history} lastSix={horse.lastSix} />
      </div>

      {/* Why Section */}
      <div className="p-6 md:p-8 flex flex-col gap-5 bg-gray-50/30">
        <h4 className="font-bold text-gray-900 text-lg flex items-center gap-2 mb-1">
          {t('risk.why')}
        </h4>
        <div className="flex flex-col gap-4">
          {analysis.explanation.pros.map((pro, i) => (
            <div key={`pro-${i}`} className="flex gap-3.5 items-start">
              <span className="text-emerald-500 font-bold text-xl leading-none mt-0.5 select-none">+</span>
              <span className="text-[15px] font-semibold text-gray-700 leading-relaxed">{pro}</span>
            </div>
          ))}
          {analysis.explanation.cons.map((con, i) => (
            <div key={`con-${i}`} className="flex gap-3.5 items-start">
              <span className="text-red-500 font-bold text-xl leading-none mt-0.5 select-none">-</span>
              <span className="text-[15px] font-semibold text-gray-700 leading-relaxed">{con}</span>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

// Helper component for rendering individual row scores with progress bars
function ScoreRow({ label, score, icon, type, t }: { label: string, score: number, icon: import('react').ReactNode, type: 'risk' | 'confidence' | 'reward', t: any }) {
  const value10 = (score / 10).toFixed(1);
  
  let colorClass = '';
  let level = '';
  let barColor = '';
  let bgClass = '';
  
  if (type === 'risk') {
    if (score > 66) { level = t('risk.high'); colorClass = 'text-red-600'; bgClass = 'bg-red-50'; barColor = 'bg-red-500'; }
    else if (score > 33) { level = t('risk.mid'); colorClass = 'text-amber-500'; bgClass = 'bg-amber-50'; barColor = 'bg-amber-400'; }
    else { level = t('risk.low'); colorClass = 'text-emerald-600'; bgClass = 'bg-emerald-50'; barColor = 'bg-emerald-500'; }
  } else {
    // Confidence & Reward: Higher is Better (Green)
    if (score > 66) { level = t('risk.high'); colorClass = 'text-emerald-600'; bgClass = 'bg-emerald-50'; barColor = 'bg-emerald-500'; }
    else if (score > 33) { level = t('risk.mid'); colorClass = 'text-amber-500'; bgClass = 'bg-amber-50'; barColor = 'bg-amber-400'; }
    else { level = t('risk.low'); colorClass = 'text-red-600'; bgClass = 'bg-red-50'; barColor = 'bg-red-500'; }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex justify-between items-end">
        <div className="flex items-center gap-3">
          <div className={`p-1.5 rounded-lg ${bgClass} ${colorClass}`}>
            {icon}
          </div>
          <span className="font-bold text-gray-800 text-[15px]">{label}</span>
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className={`text-[11px] font-black uppercase tracking-wider ${colorClass}`}>{level}</span>
          <span className="text-2xl font-black text-gray-900 tabular-nums">
            {value10}
            <span className="text-sm font-bold text-gray-300 ml-0.5">/10</span>
          </span>
        </div>
      </div>
      <div className="h-2 w-full bg-gray-100/80 rounded-full overflow-hidden">
        <motion.div 
          initial={{ width: 0 }}
          animate={{ width: `${score}%` }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
          className={`h-full rounded-full ${barColor}`} 
        />
      </div>
    </div>
  );
}
