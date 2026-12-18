import { useState, useMemo } from 'react';
import { Horse, Jockey, Race } from '../types';
import { Layers, Search } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { ageSexColourL } from '../i18n/values';
import { fmtPct } from '../lib/locale-case';
import { FloatingAddButton } from './FloatingCouponWindow';
import { raceNumberLabel } from '../lib/race-numbers';

export type BulletinDataSource = 'tjk-api' | 'tjk-html' | 'demo' | string;

interface Props {
  horses: Horse[];
  jockeys: Jockey[];
  selectedRace: Race | null;
  onNavigateToHorse: (id: string) => void;
  dataSource?: BulletinDataSource;
  /** live | stale (last successful data shown) | unavailable */
  programStatus?: 'live' | 'stale' | 'unavailable' | string;
  sourceWarning?: string | null;
}

export function RaceBulletin({ horses, jockeys, selectedRace, onNavigateToHorse, dataSource = 'demo', sourceWarning, programStatus }: Props) {
  const { t, language } = useLanguage();

  const getFormaColor = (index: number) => {
    const colors = [
      'bg-red-500', 'bg-blue-500', 'bg-green-500', 'bg-yellow-500', 
      'bg-purple-500', 'bg-pink-500', 'bg-indigo-500', 'bg-teal-500',
      'bg-orange-500', 'bg-cyan-500', 'bg-emerald-500', 'bg-fuchsia-500'
    ];
    return colors[index % colors.length];
  };

  // TJK "Yaş" hücresi (örn. "2y k a"): gerçek veri varsa o gösterilir; EN'de kısaltmalar çevrilir ("2yo f ch").
  const getAgeString = (horse: Horse) => {
    if (horse.ageStr) return ageSexColourL(horse.ageStr, language);
    return language === 'tr' ? `${horse.age}y` : `${horse.age}yo`;
  };

  // Gerçek TJK sahip verisi; yoksa "—" (uydurma sahip adı üretilmez).
  const getOwner = (horse: Horse) => {
    const owner = (horse as Horse & { owner?: string }).owner;
    return owner && owner.trim() ? owner : '—';
  };

  const getHK = (horse: Horse) => {
    return Math.floor(horse.condition.fitness * 0.7 + horse.condition.stamina * 0.3) + 15;
  };
  
  const getSon6 = (horse: Horse) => {
    // Gerçek TJK Son6 varsa o gösterilir; yoksa geçmiş dereceler. Eksik hane "—" olur, rastgele rakam üretilmez.
    const lastSix = String(horse.lastSix || '').replace(/[^0-9]/g, '').slice(0, 6);
    let positions = lastSix;
    if (!positions) {
      if (!horse.history || horse.history.length === 0) return '—';
      positions = horse.history.slice(0, 6).map(h => h.position <= 9 && h.position > 0 ? String(h.position) : '0').join('');
    }
    if (!positions) return '—';
    while (positions.length < 6) positions += '—';
    return `${positions.substring(0, 1)}-${positions.substring(1, 6)}`;
  };

  if (!selectedRace) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center flex flex-col items-center justify-center min-h-[400px]">
        <Layers size={48} className="text-gray-300 mb-4" />
        <h3 className="text-xl font-bold text-gray-500">Program Bulunamadı</h3>
        <p className="text-gray-400 mt-2">Lütfen yukarıdan bir yarış seçiniz.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
      <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50 flex-wrap gap-4">
        <div>
          <h2 className="text-xl font-black text-gray-900 flex items-center gap-2">
            <Layers className="text-indigo-600" />
            {t('bulletin.title')}
            {raceNumberLabel(selectedRace, language) && <span data-testid="bulletin-race-no" className="ml-1 px-2 py-0.5 rounded-lg bg-indigo-100 text-indigo-800 text-sm font-black">{raceNumberLabel(selectedRace, language)}</span>}
          </h2>
          <p className="text-sm font-medium text-gray-500 mt-1">{t('bulletin.subtitle')}</p>
        </div>
        {(() => {
          const src = dataSource || 'demo';
          const isUnavailable = programStatus === 'unavailable' || src === 'unavailable';
          const isDemo = src === 'demo' && !isUnavailable;
          const isHtml = src === 'tjk-html';
          const label = isUnavailable
            ? language === 'en'
              ? 'No data'
              : language === 'es'
                ? 'Sin datos'
                : 'Veri yok'
            : isDemo
            ? t('bulletin.sourceDemo')
            : isHtml
              ? t('bulletin.sourceHtml')
              : t('bulletin.sourceApi');
          const color = isDemo || isUnavailable
            ? 'bg-amber-100 text-amber-800 border-amber-200'
            : 'bg-emerald-100 text-emerald-700 border-emerald-200';
          const dot = isDemo || isUnavailable ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse';
          return (
            <div className={`flex flex-col items-end gap-1`}>
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold border ${color}`}>
                <div className={`w-2 h-2 rounded-full ${dot}`}></div>
                {label}
              </div>
              {sourceWarning && programStatus !== 'stale' && programStatus !== 'unavailable' ? (
                <span className="text-[10px] text-amber-600 max-w-[220px] text-right leading-tight">{sourceWarning}</span>
              ) : null}
            </div>
          );
        })()}
      </div>

      {(programStatus === 'unavailable' || programStatus === 'stale') && (
        <div
          role="status"
          data-testid="program-status-banner"
          className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800"
        >
          {sourceWarning ||
            (language === 'en'
              ? 'Race data is currently unavailable.'
              : language === 'es'
                ? 'Los datos de carreras no están disponibles en este momento.'
                : 'Veri şu an alınamıyor.')}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full block md:table text-sm text-left">
          <thead className="bg-[#124d77] text-white font-bold text-xs uppercase shadow-inner hidden md:table-header-group">
            <tr className="block md:table-row border-b md:border-none border-blue-800">
              <th className="px-3 py-3 text-center w-12 hidden md:table-cell">{t('bulletin.no')}</th>
              <th className="px-3 py-3 text-center hidden md:table-cell">{t('bulletin.forma')}</th>
              <th className="px-4 py-3">{t('bulletin.horseName')}</th>
              <th className="px-2 py-3">{t('bulletin.age')}</th>
              <th className="px-2 py-3 text-center">{t('bulletin.weight')}</th>
              <th className="px-4 py-3">{t('bulletin.jockey')}</th>
              <th className="px-4 py-3 hidden lg:table-cell">{t('bulletin.owner')}</th>
              <th className="px-4 py-3 hidden sm:table-cell">{t('bulletin.trainer')}</th>
              <th className="px-3 py-3 font-mono text-center">{t('bulletin.last6')}</th>
              <th className="px-2 py-3 text-center">{t('bulletin.hk')}</th>
              <th className="px-3 py-3 text-center font-black">{t('bulletin.agf')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 block md:table-row-group">
            {horses.map((horse, idx) => (
              <tr 
                key={horse.id} 
                className="hover:bg-indigo-50/50 transition-colors cursor-pointer grid grid-cols-2 md:table-row py-2 md:py-0"
                onClick={() => onNavigateToHorse(horse.id)}
              >
                <td className="px-3 py-4 text-center font-black text-gray-600 md:table-cell hidden">
                  {horse.programNo ?? '—'}{horse.scratched ? <span className="block text-[10px] text-rose-600">({language === 'tr' ? 'Koşmaz' : 'Scratched'})</span> : null}
                </td>
                <td className="px-3 py-4 md:flex justify-center items-center h-full hidden">
                  <div className={`w-8 h-8 rounded-full ${getFormaColor(idx)} border-2 border-white shadow-sm flex-shrink-0`}></div>
                </td>
                <td className="px-4 py-2 md:py-4 flex md:table-cell items-center gap-2 col-span-2 md:col-span-1">
                  {/* Mobile header view */}
                  <div className="md:hidden flex items-center gap-2 shrink-0">
                    <span className="font-black text-gray-600 text-xs bg-gray-100 px-1.5 py-0.5 rounded">{horse.programNo ?? '—'}</span>
                    <div className={`w-4 h-4 rounded-full ${getFormaColor(idx)} border border-gray-300`}></div>
                  </div>
                  {/* Name value */}
                  <div>
                    <span className="font-extrabold text-[#113a5d] text-base hover:text-indigo-600 truncate max-w-[240px] md:max-w-[150px] inline-block">{horse.name}</span>
                  </div>
                  <div className="ml-auto" onClick={(e) => e.stopPropagation()}>
                    <FloatingAddButton horse={horse} race={selectedRace} compact />
                  </div>
                </td>
                <td className="px-4 py-1 md:py-4 md:table-cell text-gray-600 font-medium">
                  <span className="md:hidden text-xs text-gray-400 font-normal w-16 inline-block">{t('bulletin.age')}:</span>
                  <span className="whitespace-nowrap">{getAgeString(horse)}</span>
                </td>
                <td className="px-4 py-1 md:py-4 md:table-cell text-left md:text-center font-bold text-gray-800">
                  <span className="md:hidden inline-block w-16 text-left text-xs text-gray-400 font-normal">{t('bulletin.weight')}:</span>
                  {horse.weight}
                </td>
                <td className="px-4 py-1 md:py-4 md:table-cell col-span-2 md:col-span-1">
                  <span className="md:hidden inline-block w-16 text-left text-xs text-gray-400 font-normal">{t('bulletin.jockey')}:</span>
                  <span className="font-bold text-indigo-700">{horse.jockey}</span>
                  {idx === 0 || idx === 3 ? <span className="ml-1 text-[10px] bg-red-100 text-red-700 px-1 rounded-sm uppercase font-bold">{t('bulletin.ap')}</span> : null}
                </td>
                <td className="px-4 py-1 md:py-4 hidden lg:table-cell text-gray-600 truncate max-w-[120px]">
                  {getOwner(horse)}
                </td>
                <td className="px-4 py-1 md:py-4 hidden sm:table-cell text-gray-600 truncate max-w-[120px]">
                  {horse.trainer}
                </td>
                <td className="px-4 py-1 md:py-4 font-mono font-medium text-gray-700 text-left md:text-center md:table-cell text-[13px] tracking-tight whitespace-nowrap">
                  <span className="md:hidden inline-block min-w-[4.5rem] mr-1 text-left text-xs font-sans text-gray-400 font-normal tracking-normal">{t('bulletin.last6')}:</span>
                  {getSon6(horse)}
                </td>
                <td className="px-4 py-2 md:py-4 text-left md:text-center md:table-cell">
                  <span className="md:hidden inline-block w-16 text-left text-xs text-gray-400 font-normal">{t('bulletin.hk')}:</span>
                  <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md font-bold text-xs ring-1 ring-gray-200">{getHK(horse)}</span>
                </td>
                <td className="px-4 py-2 md:py-4 text-left md:text-center md:table-cell">
                  <span className="md:hidden inline-block w-16 text-left text-xs text-gray-400 font-normal">AGF:</span>
                  <div className="inline-flex md:flex flex-col items-start md:items-center align-top">
                    <span className="bg-rose-100 text-rose-700 px-2 py-0.5 rounded-md font-black text-sm md:w-auto shadow-sm tracking-tight inline-flex items-center justify-center gap-1">
                      {horse.agf ? fmtPct(horse.agf, language) : t('bulletin.notDetermined')}
                    </span>
                    {horse.liveOdds && (
                      <span className="text-[10px] text-gray-500 font-bold mt-1">{t('bulletin.europe')}: {horse.liveOdds}</span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
