import { Jockey, Horse } from '../types';
import { ArrowDownCircle, Target } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useMemo } from 'react';
import { APP_IMAGES } from '../assets/images';
import type { BulletinDataSource } from './RaceBulletin';

interface Props {
  jockeys: Jockey[];
  horses: Horse[];
  onNavigateToHorse?: (id: string) => void;
  limit?: number;
  dataSource?: BulletinDataSource;
}

export function ApprenticeProfiles({ jockeys, horses, onNavigateToHorse, limit, dataSource = 'demo' }: Props) {
  const { t } = useLanguage();

  const src = dataSource || 'demo';
  const isDemo = src === 'demo';
  const isHtml = src === 'tjk-html';
  const sourceLabel = isDemo
    ? t('bulletin.sourceDemo')
    : isHtml
      ? t('bulletin.sourceHtml')
      : t('bulletin.sourceApi');
  const sourceColor = isDemo
    ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
    : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
  const sourceDot = isDemo ? 'bg-amber-400' : 'bg-emerald-400';

  const apprenticeList = useMemo(() => {
    // Only take jockeys marked as apprentices
    const apprentices = jockeys.filter((j: any) => j.isApprentice);
    const limitedApprentices = limit !== undefined ? apprentices.slice(0, limit) : apprentices;
    
    return limitedApprentices.map((j, idx) => ({
      ...j,
      isApprentice: true,
      weightAllowance: idx === 0 ? 4 : 3, // 4kg veya 3kg indirim
      associatedHorse: horses.find(h => h.jockey === j.name)
    }));
  }, [jockeys, horses, limit]);

  if (!apprenticeList || apprenticeList.length === 0) return null;

  return (
    <div className="bg-gradient-to-br from-slate-900 to-indigo-950 rounded-3xl border border-slate-800 p-1 md:p-1.5 shadow-xl mt-6">
      <div className="bg-slate-900/50 backdrop-blur-xl rounded-[22px] p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h3 className="text-2xl font-black text-white flex items-center gap-2 tracking-tight">
                <ArrowDownCircle className="text-rose-400" size={28} />
                {t('sys_analysis.apprenticeTitle')}
              </h3>
              <div className={`flex items-center gap-2 px-3 py-1 rounded-lg text-[10px] font-bold border ${sourceColor}`}>
                <div className={`w-1.5 h-1.5 rounded-full ${sourceDot}`}></div>
                {sourceLabel}
              </div>
            </div>
            <p className="text-sm font-medium text-slate-400 mt-1">{t('sys_analysis.apprenticeDesc')}</p>
          </div>
          <div className="px-4 py-2 bg-rose-500/10 border border-rose-500/20 text-rose-400 font-bold text-sm rounded-xl flex items-center gap-2">
            <Target size={16} />
            {t('sys_analysis.surprise')}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {apprenticeList.map((apprentice) => (
            <div key={apprentice.id} className="relative bg-white/5 border border-white/10 rounded-2xl p-5 hover:bg-white/10 transition-colors">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-4">
                  <img 
                    referrerPolicy="no-referrer" 
                    src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'%3E%3Crect width='200' height='200' fill='%23F8FAFC' /%3E%3Cpath d='M40 200 C 40 130, 60 110, 100 110 C 140 110, 160 130, 160 200' fill='%23F43F5E' /%3E%3Ccircle cx='100' cy='80' r='35' fill='%23E2E8F0' /%3E%3Cpath d='M55 80 C 55 45, 75 30, 100 30 C 125 30, 145 45, 145 80 C 145 84, 150 85, 153 85 L 47 85 C 50 85, 55 84, 55 80 Z' fill='%230F172A' /%3E%3Crect x='47' y='80' width='106' height='5' rx='2' fill='%23020617' /%3E%3Cpath d='M 60 92 Q 75 92, 90 98 Q 100 102, 110 98 Q 125 92, 140 92 C 145 92, 145 108, 140 108 Q 125 108, 110 102 Q 100 98, 90 102 Q 75 108, 60 108 C 55 108, 55 92, 60 92 Z' fill='%23FCD34D' opacity='0.9' /%3E%3C/svg%3E" 
                    alt={apprentice.name} 
                    className="w-14 h-14 rounded-full border-2 border-slate-700 object-cover"
                  />
                  <div>
                    <h4 className="font-bold text-white text-lg">{apprentice.name}</h4>
                    <p className="text-sm text-slate-400">{t('sys_analysis.apprentice')}{String(apprentice.id).startsWith('j_mock_') ? '' : ` (${apprentice.experienceYears} ${t('sys_analysis.expYears')})`}</p>
                  </div>
                </div>
                <div className="flex flex-col items-end text-right">
                  <span className="text-2xl font-black text-rose-400">-{apprentice.weightAllowance} kg</span>
                  <span className="text-xs font-bold text-slate-500 uppercase">{t('sys_analysis.weightDrop')}</span>
                </div>
              </div>

              {apprentice.associatedHorse ? (
                <div className="mt-5 p-4 bg-slate-800/80 rounded-xl border border-slate-700/50">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs font-bold text-slate-400 uppercase">{t('sys_analysis.matchedHorse')}</span>
                    <span className="text-xs font-bold text-emerald-400 border border-emerald-400/20 bg-emerald-400/10 px-2 py-0.5 rounded">{t('sys_analysis.advStart')}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-black overflow-hidden border border-indigo-500/30 p-0.5">
                      <img referrerPolicy="no-referrer" src={APP_IMAGES.logo} alt="GallopX Logo" className="w-5 h-5 object-contain opacity-90" />
                    </div>
                    <div>
                      <button 
                        onClick={() => onNavigateToHorse?.(apprentice.associatedHorse!.id)}
                        className="text-sm font-bold text-slate-200 hover:text-indigo-400 hover:underline focus:outline-none block text-left transition-colors"
                      >
                        {apprentice.associatedHorse.name}
                      </button>
                      <div className="text-[10px] text-slate-400 mt-0.5">{t('sys_analysis.finalWeight')}: {apprentice.associatedHorse.weight - (apprentice.weightAllowance || 0)} kg</div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-5 p-4 text-center bg-slate-800/50 rounded-xl border border-slate-700/30">
                  <p className="text-xs text-slate-500">{t('sys_analysis.noHorse')}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
