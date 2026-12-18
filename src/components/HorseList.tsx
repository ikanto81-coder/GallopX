import { Horse } from '../types';
import { calculateRisk } from '../utils/riskCalculator';
import { ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { APP_IMAGES } from '../assets/images';
import { FloatingAddButton } from './FloatingCouponWindow';
import type { Race } from '../types';

interface Props {
  horses: Horse[];
  targetDistance: number | 'all';
  targetTrackType: 'all' | 'Çim' | 'Kum' | 'Sentetik';
  selectedId?: string | null;
  onSelect: (id: string) => void;
  limit?: number;
  /** TUR 12: listenin koşusu (seyyar kupona eklemek için); verilmezse ekleme butonu yok */
  race?: Race | null;
}

export function HorseList({ horses, targetDistance, targetTrackType, selectedId, onSelect, limit, race }: Props) {
  const { t, L } = useLanguage();

  const getRiskColor = (score: number) => {
    if (score > 66) return 'text-red-700 bg-red-50 border border-red-100';
    if (score > 33) return 'text-amber-700 bg-amber-50 border border-amber-100';
    return 'text-emerald-700 bg-emerald-50 border border-emerald-100';
  };

  const getConfColor = (score: number) => {
    if (score > 66) return 'text-emerald-700 bg-emerald-50 border border-emerald-100';
    if (score > 33) return 'text-amber-700 bg-amber-50 border border-amber-100';
    return 'text-red-700 bg-red-50 border border-red-100';
  };

  const sortedHorses = useMemo(() => {
    let sorted = [...horses]
      .map(horse => {
        const analysis = calculateRisk(horse, targetDistance, targetTrackType, t);
        return { horse, analysis };
      })
      .sort((a, b) => (a.analysis.noData ? 1 : 0) - (b.analysis.noData ? 1 : 0) || a.analysis.riskScore - b.analysis.riskScore); // Düşük riskli atlar üstte; verisi olmayanlar en altta
      
    if (limit) {
      sorted = sorted.slice(0, limit);
    }
    return sorted;
  }, [horses, targetDistance, targetTrackType, t, limit]);

  return (
    <div className="flex flex-col gap-4">
      {sortedHorses.map(({ horse, analysis }) => {
        const mainInsight = analysis.explanation.pros.length > 0 
          ? { text: `+ ${analysis.explanation.pros[0]}`, isPro: true }
          : analysis.explanation.cons.length > 0 
            ? { text: `- ${analysis.explanation.cons[0]}`, isPro: false }
            : null;

        return (
          <div key={horse.id} className="relative flex">
          <button
            onClick={() => onSelect(horse.id)}
            className={`w-full group flex text-left p-4 rounded-2xl border-2 transition-all duration-300 ease-out outline-none ${
              selectedId === horse.id
                ? 'border-indigo-500 bg-indigo-50/60 shadow-md ring-4 ring-indigo-50/50'
                : 'border-transparent bg-white shadow-sm hover:border-indigo-200 hover:shadow-xl hover:-translate-y-1'
            }`}
          >
            {/* Image Section */}
            <div className="w-24 sm:w-28 shrink-0 rounded-xl overflow-hidden bg-gray-50 mr-4 border border-gray-100 flex items-center justify-center relative p-1">
              <img 
                referrerPolicy="no-referrer"
                src={APP_IMAGES.logo} 
                alt={horse.name} 
                className="w-16 h-16 object-contain opacity-80" 
              />
            </div>

            <div className="flex flex-col flex-1 min-w-0">
              <div className="flex flex-wrap justify-between items-start gap-1 w-full mb-3">
                <span className="font-bold text-base sm:text-lg text-gray-900 leading-tight group-hover:text-indigo-700 transition-colors break-words min-w-0 basis-full sm:basis-auto sm:flex-1 pr-2">{horse.programNo ? <span className="text-gray-400 mr-1">{horse.programNo}.</span> : null}{horse.name}</span>
                {typeof horse.gateNumber === 'number' && (
                  <span data-testid="gate-badge" title={horse.preferredStart ? 'Start (Tercihli Start)' : 'Start'} className="text-[10px] sm:text-xs font-bold bg-indigo-100 text-indigo-700 px-2 py-1 rounded-md shrink-0 mr-1">
                    St {horse.gateNumber}{horse.preferredStart ? ' DS' : ''}
                  </span>
                )}
                <span className="text-[10px] sm:text-xs font-bold bg-gray-100 text-gray-600 px-2 py-1 rounded-md shrink-0">
                  {horse.age} {t('horse_list.age')}
                </span>
              </div>
              
              {analysis.noData ? (
              <div className="flex flex-wrap gap-2 mb-3">
                <div data-testid="horse-nodata" className="flex items-center gap-1 px-2 py-1 rounded-md text-gray-700 bg-gray-100 border border-gray-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider">{L('Risk / Güven: veri yok', 'Risk / Confidence: no data')}</span>
                </div>
              </div>
              ) : (
              <div className="flex flex-wrap gap-2 mb-3" data-testid="horse-scores" title={analysis.dataSource === 'lastSix' ? L(`TJK son ${analysis.runsCount} yarış derecesinden hesaplandı`, `Calculated from the last ${analysis.runsCount} TJK race placings`) : L(`${analysis.runsCount} TJK yarış sonucundan hesaplandı`, `Calculated from ${analysis.runsCount} TJK race results`)}>
                <div className={`flex items-center gap-1 px-2 py-1 rounded-md ${getRiskColor(analysis.riskScore)}`}>
                  <ShieldAlert size={12} className="shrink-0" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">{t('horse_list.risk')} {analysis.riskScore}</span>
                </div>
                <div className={`flex items-center gap-1 px-2 py-1 rounded-md ${getConfColor(analysis.confidenceScore)}`}>
                  <CheckCircle2 size={12} className="shrink-0" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">{t('horse_list.confidence')} {analysis.confidenceScore}</span>
                </div>
              </div>
              )}

              <div className="flex justify-between w-full text-sm text-gray-500 font-medium pb-3 mb-2 border-b border-gray-100/60">
                <span className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">{t('horse_list.jockey')}</span>
                  <span className="text-gray-900 text-[11px] sm:text-xs font-semibold truncate max-w-[80px] sm:max-w-[100px]">{horse.jockey}</span>
                </span>
                <span className="flex flex-col items-end gap-0.5 shrink-0">
                  <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">{t('horse_list.weight')}</span>
                  <span className="text-gray-900 text-[11px] sm:text-xs font-semibold">{horse.weight} kg</span>
                </span>
              </div>
              
              {mainInsight && (
                <div className="mt-auto">
                  <p className={`text-[11px] font-bold truncate w-full ${mainInsight.isPro ? 'text-emerald-600' : 'text-red-500'}`}>
                    {mainInsight.text}
                  </p>
                </div>
              )}
            </div>
          </button>
          {race && <div className="absolute bottom-3 right-3"><FloatingAddButton horse={horse} race={race} compact /></div>}
          </div>
        );
      })}
    </div>
  );
}
