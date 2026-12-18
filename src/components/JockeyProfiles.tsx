import { Users, Medal } from 'lucide-react';
import { Jockey } from '../types';
import { useLanguage } from '../context/LanguageContext';
import type { BulletinDataSource } from './RaceBulletin';

interface Props {
  jockeys: Jockey[];
  onNavigateToHorseName?: (name: string) => void;
  limit?: number;
  dataSource?: BulletinDataSource;
}

export function JockeyProfiles({ jockeys, onNavigateToHorseName, limit, dataSource = 'demo' }: Props) {
  const { t, pc } = useLanguage();
  
  // Exclude apprentices to avoid duplication
  const professionalJockeys = jockeys.filter((j: any) => !j.isApprentice);
  const displayJockeys = limit ? professionalJockeys.slice(0, limit) : professionalJockeys;

  const src = dataSource || 'demo';
  const isDemo = src === 'demo';
  const isHtml = src === 'tjk-html';
  const sourceLabel = isDemo
    ? t('bulletin.sourceDemo')
    : isHtml
      ? t('bulletin.sourceHtml')
      : t('bulletin.sourceApi');
  const sourceColor = isDemo
    ? 'bg-amber-100 text-amber-800 border-amber-200'
    : 'bg-emerald-100 text-emerald-700 border-emerald-200';
  const sourceDot = isDemo ? 'bg-amber-500' : 'bg-emerald-500';

  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-4 mb-4">
        <h3 className="text-xl font-bold text-gray-900 tracking-tight">{t('jockey.title')}</h3>
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold border ${sourceColor}`}>
          <div className={`w-2 h-2 rounded-full ${sourceDot}`}></div>
          {sourceLabel}
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {displayJockeys.map(jockey => (
          <div key={jockey.id} className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-all">
            <div className="flex items-center gap-4 mb-4">
              <img 
                referrerPolicy="no-referrer" 
                src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'%3E%3Crect width='200' height='200' fill='%23F1F5F9' /%3E%3Cpath d='M40 200 C 40 130, 60 110, 100 110 C 140 110, 160 130, 160 200' fill='%234F46E5' /%3E%3Ccircle cx='100' cy='80' r='35' fill='%23CBD5E1' /%3E%3Cpath d='M55 80 C 55 45, 75 30, 100 30 C 125 30, 145 45, 145 80 C 145 84, 150 85, 153 85 L 47 85 C 50 85, 55 84, 55 80 Z' fill='%231E293B' /%3E%3Crect x='47' y='80' width='106' height='5' rx='2' fill='%230F172A' /%3E%3Cpath d='M 60 92 Q 75 92, 90 98 Q 100 102, 110 98 Q 125 92, 140 92 C 145 92, 145 108, 140 108 Q 125 108, 110 102 Q 100 98, 90 102 Q 75 108, 60 108 C 55 108, 55 92, 60 92 Z' fill='%230EA5E9' opacity='0.9' /%3E%3C/svg%3E" 
                alt={jockey.name} 
                className="w-14 h-14 rounded-full object-cover border-2 border-gray-100"
              />
              <div>
                <h4 className="font-bold text-gray-900 text-lg leading-tight">{jockey.name}</h4>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">{String(jockey.id).startsWith('j_mock_') ? '—' : `${jockey.experienceYears} ${t('jockey.exp')}`}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-4">
              <div className="bg-gray-50 rounded-xl p-3 flex justify-between items-center">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('jockey.win')}</span>
                <span className="text-sm font-black text-emerald-600">{String(jockey.id).startsWith('j_mock_') ? '—' : pc((jockey.winRate || 0).toString())}</span>
              </div>
              <div className="bg-gray-50 rounded-xl p-3 flex justify-between items-center">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('jockey.race')}</span>
                <span className="text-sm font-black text-gray-900">{String(jockey.id).startsWith('j_mock_') ? '—' : jockey.totalRaces}</span>
              </div>
            </div>

            {jockey.trophies.length > 0 && (
              <div className="mb-4">
                <h5 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1"><Medal size={12} className="text-amber-500"/> {t('jockey.trophy')}</h5>
                <div className="flex flex-col gap-1.5">
                  {jockey.trophies.map(t => (
                    <div key={t.id} className="flex items-center justify-between text-xs bg-amber-50/50 text-amber-900 px-2 py-1.5 rounded-lg border border-amber-100">
                      <span className="font-semibold truncate">{t.name}</span>
                      <span className="font-bold text-amber-600">{t.year}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h5 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1"><Users size={12}/> {t('jockey.recent')}</h5>
              <div className="flex flex-wrap gap-1.5">
                {jockey.recentHorses.map((horseName, i) => (
                  <button 
                    key={i} 
                    onClick={() => onNavigateToHorseName?.(horseName)}
                    className="text-[10px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 hover:text-indigo-900 border border-indigo-100 px-2.5 py-1 rounded-full whitespace-nowrap transition-colors focus:outline-none"
                  >
                    {horseName}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
