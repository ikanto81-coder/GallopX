import { Horse, Jockey, Race } from '../types';
import { Activity, Beaker, Zap, ShieldAlert, ArrowDownCircle, Target, TrendingUp, AlertTriangle, CloudSun, Droplets, Wind, Thermometer, MapPin, BrainCircuit } from 'lucide-react';
import { useMemo, useState, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { raceNameL } from '../i18n/values';
import { APP_IMAGES } from '../assets/images';
import { geminiFallbackAnalysis } from '../utils/simulationEngine';
import { apiUrl } from '../lib/api';
import { auth } from '../lib/firebase';

interface Props {
  horses: Horse[];
  jockeys: Jockey[];
  selectedRace: Race | null;
  onNavigateToHorse?: (id: string) => void;
}

export function SystemAnalysis({ horses, jockeys, selectedRace, onNavigateToHorse }: Props) {
  const { t, language, L, tv } = useLanguage();
  const [weather, setWeather] = useState<{temp: number, condition: string, moisture: string, wind: string} | null>(null);
  const [selectedWeatherHorseId, setSelectedWeatherHorseId] = useState<string | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<{score: number, analysisText: string, recommendation: string} | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  useEffect(() => {
    if (horses.length > 0 && !selectedWeatherHorseId) {
      setSelectedWeatherHorseId(horses[0].id);
    }
  }, [horses, selectedWeatherHorseId]);

  useEffect(() => {
    async function fetchAiAnalysis() {
      if (!selectedWeatherHorseId || !selectedRace || !weather) return;
      
      const aiHorse = horses.find(h => h.id === selectedWeatherHorseId);
      if (!aiHorse) return;

      setIsAnalyzing(true);
      setAiAnalysis(null);

      try {
        // Giriş yapmış kullanıcının Firebase ID token'ını gönder (uç giriş istiyor); misafirde token yok.
        const aiHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
        try {
          await auth.authStateReady();
          const id = await auth.currentUser?.getIdToken();
          if (id) aiHeaders.Authorization = 'Bearer ' + id;
        } catch { /* misafir */ }
        const response = await fetch(apiUrl('/api/analyze-weather-horse'), {
          method: 'POST',
          headers: aiHeaders,
          body: JSON.stringify({
            horse: aiHorse,
            race: selectedRace,
            weather: weather
          })
        });

        if (response.ok) {
          const data = await response.json();
          // Sunucunun deterministik yedeği TR üretir; EN'de aynı heuristiği EN metinle yerelde üret.
          setAiAnalysis(language !== 'tr' && data?.source === 'heuristic' ? geminiFallbackAnalysis(aiHorse, selectedRace, weather, language) : data);
        } else {
          console.error("AI Analysis failed — heuristik yedek");
          setAiAnalysis(geminiFallbackAnalysis(aiHorse, selectedRace, weather, language));
        }
      } catch (err) {
        console.error(err);
        setAiAnalysis(geminiFallbackAnalysis(aiHorse, selectedRace, weather, language));
      } finally {
        setIsAnalyzing(false);
      }
    }

    fetchAiAnalysis();
  }, [selectedWeatherHorseId, selectedRace, weather, horses]);

  useEffect(() => {
    if (!selectedRace) return;
    
    // Gerçekçi hava ve zemin durumu hesaplama (Yarış tarihi, saati, pist türü ve hipodroma göre deterministik)
    const seed = selectedRace.id.length + new Date(selectedRace.datetime).getTime();
    const tempRandom = (seed % 20) + 10; // 10-30 derece arası
    
    const conditions = ['Güneşli', 'Parçalı Bulutlu', 'Çok Bulutlu', 'Hafif Yağmurlu', 'Rüzgarlı'];
    const idx = seed % conditions.length;
    
    // Zemin nem oranını hava durumuna ve pist türüne göre belirleme
    let moisture = selectedRace.trackType === 'Kum' ? 'Normal (Nem: %15)' : 'Normal (3.3)';
    if (idx === 3) { // Yağmurlu
      moisture = selectedRace.trackType === 'Kum' ? 'Ağır (Islak)' : 'Yumuşak (4.5)';
    } else if (idx === 0 && tempRandom > 25) { // Güneşli ve sıcak
      moisture = selectedRace.trackType === 'Kum' ? 'Kuru (%5)' : 'Sert (2.8)';
    }

    setWeather({
      temp: tempRandom,
      condition: conditions[idx],
      moisture,
      wind: `${(seed % 15) + 5} km/s ${(seed % 2 === 0) ? 'Kuzeybatı' : 'Güney'}`
    });
    
  }, [selectedRace]);

  // Mocking apprentice data conceptually for the available jockeys
  const analysisData = useMemo(() => {
    // Toplayacağımız veriler:
    const topPaceHorses = [...horses].sort((a, b) => b.condition.stamina - a.condition.stamina).slice(0, 3);
    const riskYatirimlari = [...horses].filter(h => h.condition.injuryRisk > 60);

    return {
      topPaceHorses,
      riskYatirimlari
    };
  }, [horses]);

  if (horses.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-white rounded-3xl border border-gray-200">
        <AlertTriangle size={48} className="mb-4 text-amber-500" />
        <h3 className="text-xl font-black text-gray-900 mb-2">{t('sys_analysis.noDataTitle')}</h3>
        <p className="text-gray-500">{t('sys_analysis.noDataDesc')}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      
      {/* Pace & Tempo Analizi */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-3xl border border-gray-200 p-6 shadow-sm relative overflow-hidden group">
          <div className="absolute inset-0 z-0">
            <img referrerPolicy="no-referrer" src={APP_IMAGES.heroBg} alt="" className="w-full h-full object-cover opacity-5 group-hover:opacity-10 group-hover:scale-105 transition-all duration-700" />
          </div>
          <h3 className="relative z-10 text-xl font-black text-gray-900 mb-1 flex items-center gap-2">
            <Activity className="text-indigo-500" size={24} />
            {t('sys_analysis.paceTitle')}
          </h3>
          <p className="relative z-10 text-sm font-bold text-gray-500 mb-6">{t('sys_analysis.paceDesc')}</p>
          
          <div className="relative z-10 space-y-4">
            {analysisData.topPaceHorses.map((horse, idx) => (
              <div key={horse.id} className="flex flex-col gap-2 relative">
                <div className="flex items-center justify-between text-sm">
                  <button 
                    onClick={() => onNavigateToHorse?.(horse.id)}
                    className="font-bold text-gray-800 hover:text-indigo-600 hover:underline focus:outline-none text-left transition-colors"
                  >
                    {horse.name}
                  </button>
                  <span className="font-bold text-indigo-600">
                    {idx === 0 ? t('sys_analysis.frontRunner') : idx === 1 ? t('sys_analysis.presser') : t('sys_analysis.closer')}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div 
                    className={`h-full rounded-full ${idx === 0 ? 'bg-indigo-500' : idx === 1 ? 'bg-blue-400' : 'bg-cyan-400'}`}
                    style={{ width: `${Math.max(40, horse.condition.stamina - (idx * 10))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Dinamik Pist & Hava Şartları Analizi */}
        <div className="bg-white dark:bg-black rounded-3xl border border-black/10 dark:border-white/10 p-6 shadow-sm relative overflow-hidden group">
          <div className="absolute inset-0 z-0 opacity-0 group-hover:opacity-5 transition-opacity duration-700">
            <img referrerPolicy="no-referrer" src={APP_IMAGES.hippodromeBg} alt="Weather" className="w-full h-full object-cover" />
          </div>
          <h3 className="relative z-10 text-xl font-black text-black dark:text-white mb-1 flex items-center gap-2">
            <CloudSun className="text-blue-600 dark:text-blue-400" size={24} />
            {t('sys_analysis.currentFieldName')}
          </h3>
          
          <p className="relative z-10 text-sm font-bold text-black dark:text-white mb-5 flex items-center gap-1.5 opacity-90">
            <MapPin size={14} className="text-black dark:text-white" />
            {t('sys_analysis.syncDataFor').includes('için') ? `${raceNameL(selectedRace?.name || '', language)} ${t('sys_analysis.syncDataFor')}` : `${t('sys_analysis.syncDataFor')} ${raceNameL(selectedRace?.name || '', language)}`}
          </p>
          
          <div className="relative z-10 grid grid-cols-2 gap-4">
            <div className="p-4 bg-emerald-100 dark:bg-emerald-900 rounded-2xl border border-emerald-300 dark:border-emerald-600 relative overflow-hidden">
              <Droplets className="absolute -right-2 -bottom-2 text-emerald-200 dark:text-emerald-700 w-16 h-16 opacity-50" />
              <span className="text-xs font-black uppercase text-black dark:text-white mb-1 block relative z-10">{t('sys_analysis.trackConditionTitle')}</span>
              <div className="relative z-10">
                <span className="text-lg font-black text-black dark:text-white">{tv(selectedRace?.trackType || 'Çim')}</span>
                <span className="ml-2 text-sm font-bold text-black dark:text-white opacity-90">{tv(weather?.moisture)}</span>
              </div>
            </div>
            
            <div className="p-4 bg-blue-100 dark:bg-blue-900 rounded-2xl border border-blue-300 dark:border-blue-600 relative overflow-hidden">
              <Thermometer className="absolute -right-2 -bottom-2 text-blue-200 dark:text-blue-700 w-16 h-16 opacity-50" />
              <span className="text-xs font-black uppercase text-black dark:text-white mb-1 block relative z-10">{t('sys_analysis.temperatureTitle')}</span>
              <div className="relative z-10 flex items-center gap-2">
                <span className="text-xl font-black text-black dark:text-white">{weather?.temp}°C</span>
                <span className="text-sm font-bold text-black dark:text-white opacity-90">{tv(weather?.condition)}</span>
              </div>
            </div>
 
            <div className="col-span-2 p-4 bg-white dark:bg-black rounded-2xl border border-black/20 dark:border-white/20">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-black uppercase text-black dark:text-white block mb-0.5 opacity-90">{t('sys_analysis.windConditionTitle')}</span>
                  <span className="text-sm font-bold text-black dark:text-white">{tv(weather?.wind)}</span>
                </div>
                <Wind className="text-black dark:text-white opacity-80" size={20} />
              </div>
            </div>
          </div>
          
          <div className="relative z-10 mt-6 rounded-2xl overflow-hidden border border-black/20 dark:border-white/20">
            <h4 className="absolute top-0 right-0 bg-blue-600 text-white text-[10px] font-bold px-2 py-1 z-20 rounded-bl-lg uppercase tracking-wider">{t('sys_analysis.liveRadar')}</h4>
            {(() => {
              // Basic fallback
              let lat = 39.92;
              let lon = 32.85; // Ankara TR
              if (selectedRace) {
                if (selectedRace.hippodromeId === 'tr_ist') { lat = 40.98; lon = 28.88; }
                else if (selectedRace.hippodromeId === 'tr_izm') { lat = 38.38; lon = 27.15; }
                else if (selectedRace.hippodromeId === 'uk_ascot') { lat = 51.41; lon = -0.67; }
                else if (selectedRace.hippodromeId === 'usa_chu') { lat = 38.20; lon = -85.77; }
                // defaults otherwise
              }
              return (
                <iframe 
                  width="100%" 
                  height="250" 
                  src={`https://embed.windy.com/embed.html?type=map&location=coordinates&metricRain=mm&metricTemp=°C&metricWind=km/h&zoom=6&overlay=wind&product=ecmwf&level=surface&lat=${lat}&lon=${lon}`}
                  frameBorder="0"
                  className="pointer-events-auto"
                ></iframe>
              );
            })()}
          </div>
 
          {/* AI Hava Durumu Endeksli Performans Analizi */}
          <div className="relative z-10 mt-6 bg-white dark:bg-black border border-black/20 dark:border-white/20 rounded-2xl p-5 shadow-sm">
            <h4 className="flex items-center gap-2 text-md font-black text-black dark:text-white mb-4 tracking-tight">
              <BrainCircuit className="text-purple-600 dark:text-purple-400" size={20} />
              {t('sys_analysis.aiWeatherMatching')}
            </h4>
            
            <div className="mb-4">
              <select 
                value={selectedWeatherHorseId || ''}
                onChange={e => setSelectedWeatherHorseId(e.target.value)}
                className="w-full bg-white dark:bg-black border border-black/20 dark:border-white/20 rounded-xl px-4 py-2.5 text-sm font-bold text-black dark:text-white outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition-all cursor-pointer"
              >
                {horses.map(h => (
                  <option key={h.id} value={h.id}>{h.name}</option>
                ))}
              </select>
            </div>
 
            {selectedWeatherHorseId && (
              <div className="bg-white dark:bg-black rounded-xl border border-black/10 dark:border-white/10 p-4 shadow-sm relative overflow-hidden min-h-[140px] flex items-center justify-center">
                <div className="absolute top-0 left-0 w-1 h-full bg-purple-500"></div>
                {isAnalyzing ? (
                  <div className="w-full flex flex-col items-center justify-center text-center py-4">
                    <Activity className="w-8 h-8 text-purple-500 mb-2 animate-bounce" />
                    <span className="text-sm font-bold text-slate-500">{t('sys_analysis.aiPreparing')}</span>
                  </div>
                ) : aiAnalysis ? (
                  <div className="pl-3 w-full animate-fade-in">
                    <div className="flex justify-between items-start mb-3">
                      <span className="text-xs font-black uppercase text-white bg-purple-600 border border-purple-700 px-2 py-0.5 rounded-md shadow-sm">
                        {t('sys_analysis.analysisScore') === 'Analiz Skoru' ? `Analiz Skoru: %${aiAnalysis.score}` : `${t('sys_analysis.analysisScore')}: ${aiAnalysis.score}%`}
                      </span>
                      <span className="text-[10px] font-bold text-black dark:text-white border border-black/10 dark:border-white/10 px-2 py-0.5 rounded-md">{t('sys_analysis.realtimeAIModel')}</span>
                    </div>
                    <p className="text-sm text-black dark:text-white font-medium leading-relaxed mb-3">
                      {aiAnalysis.analysisText}
                    </p>
                    <div className="text-xs font-bold text-black dark:text-white bg-white dark:bg-black border border-black/20 dark:border-white/20 p-2.5 rounded-lg flex items-center gap-2">
                       {aiAnalysis.recommendation}
                    </div>
                  </div>
                ) : (
                  <div className="pl-3 w-full">
                    <span className="text-sm font-bold text-slate-500">{L('Analiz başlatılamadı.', 'Analysis could not be started.')}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
