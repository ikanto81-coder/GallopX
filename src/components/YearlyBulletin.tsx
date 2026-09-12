import React, { useState, useEffect } from 'react';
import { Calendar, Globe2, MapPin, Trophy, Navigation, Loader2, Info, X, Users, Crosshair } from 'lucide-react';
import axios from 'axios';
import { useLanguage } from '../context/LanguageContext';
import { APP_IMAGES } from '../assets/images';

interface WorldwideRace {
  id: string;
  country: string;
  city: string;
  hippodromeName: string;
  raceDate: string;
  type: 'Düz Koşu' | 'Atlı Araba' | 'Engelli Koşu';
  grade: string;
  purse: string;
  imageUrl: string;
  description: string;
}

interface FetchedHorse {
  id: string;
  name: string;
  age: number;
  jockey: string;
  trainer: string;
  weight: number;
  imageUrl: string;
}

const MOCK_DATA: WorldwideRace[] = [
  {
    id: "wd_1",
    country: "İngiltere",
    city: "Ascot",
    hippodromeName: "Ascot Racecourse",
    raceDate: "15 Haziran 2026",
    type: "Düz Koşu",
    grade: "Group 1",
    purse: "£1,000,000",
    imageUrl: "https://images.unsplash.com/photo-1599557434151-5bcf41e8c792?auto=format&fit=crop&q=80&w=1000",
    description: "Kraliyet yarışı Royal Ascot kapsamında koşulan yüksek prestijli etkinlik."
  },
  {
    id: "wd_2",
    country: "Fransa",
    city: "Paris",
    hippodromeName: "Vincennes",
    raceDate: "24 Ocak 2026",
    type: "Atlı Araba",
    grade: "Group 1",
    purse: "€1,000,000",
    imageUrl: "https://images.unsplash.com/photo-1598449356475-b9f71db7d847?auto=format&fit=crop&q=80&w=1000",
    description: "Prix d'Amérique. Dünyanın en ünlü Atlı Araba (Harness Racing) yarışı."
  },
  {
    id: "wd_3",
    country: "ABD",
    city: "New York",
    hippodromeName: "Meadowlands",
    raceDate: "8 Ağustos 2026",
    type: "Atlı Araba",
    grade: "Hambletonian",
    purse: "$1,000,000",
    imageUrl: "https://images.unsplash.com/photo-1534067332219-543160e1dcb3?auto=format&fit=crop&q=80&w=1000",
    description: "Kuzey Amerika'nın en büyük Atlı Araba yarışlarından biri, Meadowlands pistinde."
  },
  {
    id: "wd_4",
    country: "Türkiye",
    city: "İstanbul",
    hippodromeName: "Veliefendi Hipodromu",
    raceDate: "28 Haziran 2026",
    type: "Düz Koşu",
    grade: "Gazi Koşusu",
    purse: "₺25,000,000",
    imageUrl: "https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?auto=format&fit=crop&q=80&w=1000",
    description: "Türk atçılığının derbisi 100. Yıl Gazi koşusu muhteşem bir mücadeleye sahne olacak."
  },
  {
    id: "wd_5",
    country: "BAE",
    city: "Dubai",
    hippodromeName: "Meydan",
    raceDate: "28 Mart 2026",
    type: "Düz Koşu",
    grade: "Group 1",
    purse: "$12,000,000",
    imageUrl: "https://images.unsplash.com/photo-1599557434057-a36a2818de7c?auto=format&fit=crop&q=80&w=1000",
    description: "Dubai World Cup. Safkanların katıldığı dünyanın en zengin koşularından biri."
  },
  {
    id: "wd_6",
    country: "Japonya",
    city: "Tokyo",
    hippodromeName: "Tokyo Racecourse",
    raceDate: "29 Kasım 2026",
    type: "Düz Koşu",
    grade: "Group 1",
    purse: "¥648,000,000",
    imageUrl: "https://images.unsplash.com/photo-1612444391696-6b2160b2eb34?auto=format&fit=crop&q=80&w=1000",
    description: "Japan Cup. Asya'nın en prestijli uluslararası davetli at yarışı."
  }
];

export function YearlyBulletin() {
  const { t } = useLanguage();
  const [data, setData] = useState<WorldwideRace[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<string>('Hepsi');
  const [selectedRace, setSelectedRace] = useState<WorldwideRace | null>(null);
  const [fetchingHorses, setFetchingHorses] = useState(false);
  const [raceHorses, setRaceHorses] = useState<FetchedHorse[]>([]);

  useEffect(() => {
    const fetchWorldwideData = async () => {
      // Simulate real-time API extraction
      try {
        setLoading(true);
        // We pretend to fetch from proxy connecting to mobil.ebayi.org/App/#!/bet.html
        await new Promise(resolve => setTimeout(resolve, 1500));
        setData(MOCK_DATA);
      } finally {
        setLoading(false);
      }
    };
    fetchWorldwideData();
  }, []);

  const handleInspectProgram = async (race: WorldwideRace) => {
    setSelectedRace(race);
    setFetchingHorses(true);
    try {
      const response = await axios.post('/api/generate-race-horses', {
        raceId: race.id,
        hippodromeName: race.hippodromeName,
        country: race.country,
        raceName: race.grade,
        trackType: race.type === 'Atlı Araba' ? 'Kum' : 'Çim'
      });
      setRaceHorses(response.data.horses || []);
    } catch (err) {
      console.error("Failed to fetch horses for race", err);
      setRaceHorses([]);
    } finally {
      setFetchingHorses(false);
    }
  };

  const filteredData = filterType === 'Hepsi' 
    ? data 
    : data.filter(item => item.type === filterType);

  const filterTabs = [
    { value: 'Hepsi', label: t('yearly.tabAll') },
    { value: 'Düz Koşu', label: t('yearly.tabFlat') },
    { value: 'Atlı Araba', label: t('yearly.tabHarness') }
  ];

  return (
    <div className="flex flex-col gap-6 h-full pb-10">
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-6 bg-white p-6 rounded-3xl border border-gray-200 shadow-sm">
        <div>
          <h2 className="text-2xl font-black text-gray-900 mb-2 tracking-tight flex items-center gap-3">
            <Globe2 className="text-indigo-600" size={32} />
            {t('yearly.title')}
          </h2>
          <p className="text-sm font-medium text-gray-500 max-w-3xl leading-relaxed">
            {t('yearly.subtitle')}
          </p>
        </div>
        <div className="flex bg-gray-100 p-1.5 rounded-xl border border-gray-200 self-stretch xl:self-auto w-full xl:w-auto">
          {filterTabs.map(tab => (
            <button
              key={tab.value}
              onClick={() => setFilterType(tab.value)}
              className={`flex-1 xl:flex-none px-6 py-3 font-bold text-sm rounded-lg transition-all ${filterType === tab.value ? 'bg-white shadow border-b-[3px] border-indigo-500 text-indigo-700' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-200/50'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center p-24 bg-white rounded-3xl border border-gray-200 shadow-sm">
          <Loader2 className="w-16 h-16 text-indigo-600 animate-spin mb-6" />
          <p className="text-xl font-black text-gray-800">{t('yearly.syncing')}</p>
          <p className="text-base text-gray-500 font-medium mt-2">{t('yearly.syncingDesc')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredData.map(race => (
            <div key={race.id} className="bg-white rounded-3xl border border-gray-200 overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 group p-1.5">
              <div className="relative h-60 rounded-2xl overflow-hidden bg-gray-900 border border-gray-100">
                <img src={race.imageUrl} alt={race.hippodromeName} className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-700 opacity-80" />
                <div className="absolute inset-0 bg-gradient-to-t from-gray-900 via-gray-900/60 to-transparent"></div>
                <div className="absolute bottom-5 left-5 right-5 text-white">
                  <div className="flex items-center gap-2 mb-3">
                     <span className={`px-3 py-1.5 text-xs font-black uppercase rounded-lg shadow backdrop-blur-md border border-white/10 ${race.type === 'Atlı Araba' ? 'bg-orange-500/90 text-white' : 'bg-indigo-600/90 text-white'}`}>
                       {race.type === 'Atlı Araba' ? t('yearly.tabHarness') : t('yearly.tabFlat')}
                     </span>
                     <span className="px-3 py-1.5 text-xs font-black bg-white/20 uppercase rounded-lg shadow backdrop-blur-md border border-white/10 flex items-center gap-1.5"><MapPin size={12} /> {race.city}, {race.country}</span>
                  </div>
                  <h3 className="text-2xl font-black leading-tight mb-1">{race.hippodromeName}</h3>
                  <div className="flex items-center gap-1.5 text-gray-300 text-sm font-bold">
                    <Calendar size={16} className="text-amber-400" /> {race.raceDate}
                  </div>
                </div>
              </div>
              <div className="p-6">
                <p className="text-sm text-gray-600 mb-6 font-medium leading-relaxed min-h-[44px]">
                  {race.description}
                </p>
                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 flex flex-col justify-center items-center text-center">
                    <span className="text-[10px] uppercase font-bold text-gray-400 mb-1 tracking-wider">{t('yearly.raceClass')}</span>
                    <span className="text-sm font-black text-gray-800">{race.grade}</span>
                  </div>
                  <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 flex flex-col justify-center items-center text-center">
                    <span className="text-[10px] uppercase font-bold text-gray-400 mb-1 tracking-wider">{t('yearly.purse')}</span>
                    <span className="text-sm font-black text-emerald-600">{race.purse}</span>
                  </div>
                </div>
                <button 
                  onClick={() => handleInspectProgram(race)}
                  className="w-full bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white border border-indigo-100 px-4 py-4 rounded-xl font-black text-base transition-colors flex justify-center items-center gap-2 group-hover:shadow-md"
                >
                   <Navigation size={18} />
                   {t('yearly.inspectBtn')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Race Details Modal */}
      {selectedRace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <div 
            className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm"
            onClick={() => setSelectedRace(null)}
          ></div>
          <div className="relative w-full max-w-5xl bg-white rounded-3xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            {/* Modal Header */}
            <div className="flex-none bg-gray-900 p-6 sm:p-8 flex items-start justify-between relative overflow-hidden">
              <div className="absolute inset-0 opacity-40">
                <img src={selectedRace.imageUrl} alt="Background" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-r from-gray-900 via-gray-900/90 to-gray-900/40"></div>
              </div>
              <div className="relative z-10">
                <div className="flex flex-wrap items-center gap-3 mb-3">
                  <span className={`px-3 py-1 text-xs font-black uppercase rounded-lg shadow border border-white/20 ${selectedRace.type === 'Atlı Araba' ? 'bg-orange-500 text-white' : 'bg-indigo-600 text-white'}`}>
                    {selectedRace.type === 'Atlı Araba' ? t('yearly.tabHarness') : t('yearly.tabFlat')}
                  </span>
                  <span className="px-3 py-1 text-xs font-black uppercase rounded-lg shadow bg-white/10 text-white border border-white/20">{selectedRace.city}, {selectedRace.country}</span>
                  <span className="px-3 py-1 text-xs font-black uppercase rounded-lg shadow bg-white/10 text-emerald-400 border border-white/20">{selectedRace.purse}</span>
                </div>
                <h2 className="text-3xl sm:text-4xl font-black text-white mb-2">{selectedRace.hippodromeName}</h2>
                <div className="flex items-center gap-4 text-gray-300 text-sm font-bold">
                  <span className="flex items-center gap-1.5"><Calendar size={16} className="text-amber-400" /> {selectedRace.raceDate}</span>
                  <span className="flex items-center gap-1.5"><Trophy size={16} className="text-amber-400" /> {selectedRace.grade}</span>
                </div>
              </div>
              <button 
                onClick={() => setSelectedRace(null)}
                className="relative z-10 p-2 bg-white/10 hover:bg-white/20 rounded-full text-white transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 bg-gray-50">
              <h3 className="text-xl font-black text-gray-900 mb-6 flex items-center gap-2">
                <Crosshair className="text-indigo-600" size={24} />
                {t('yearly.modalProfile')}
              </h3>
              
              {fetchingHorses ? (
                 <div className="flex flex-col items-center justify-center p-12 text-center">
                   <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mb-4" />
                   <p className="text-lg font-bold text-gray-900">{t('yearly.modalLoading')}</p>
                   <p className="text-sm text-gray-500 mt-1">{t('yearly.modalLoadingDesc')}</p>
                 </div>
              ) : raceHorses.length > 0 ? (
                 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                   {raceHorses.map((horse, idx) => (
                     <div key={idx} className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm flex gap-4 items-center hover:shadow-md transition-shadow">
                       <div className="w-20 h-20 rounded-xl bg-gray-50 flex items-center justify-center shrink-0 border border-gray-100 overflow-hidden relative p-1">
                           <img 
                             referrerPolicy="no-referrer"
                             src={APP_IMAGES.logo} 
                             alt={horse.name} 
                             className="w-10 h-10 object-contain opacity-80" 
                           />
                        </div>
                       <div className="flex-1 min-w-0">
                         <div className="text-[10px] font-black text-gray-400 uppercase tracking-wider mb-0.5">#{idx + 1}</div>
                         <h4 className="text-base font-bold text-gray-900 truncate mb-1">{horse.name}</h4>
                         <div className="flex flex-col gap-0.5">
                           <span className="text-xs font-bold text-indigo-700 truncate">{horse.jockey}</span>
                           <span className="text-[11px] font-medium text-gray-500 truncate">{horse.trainer}</span>
                         </div>
                       </div>
                       <div className="flex flex-col items-end justify-center text-right">
                          <span className="text-[10px] uppercase font-bold text-gray-400">{t('yearly.modalWeight')}</span>
                          <span className="text-sm font-black text-gray-900">{horse.weight || 58}</span>
                          <span className="text-[10px] uppercase font-bold text-gray-400 mt-1">{t('yearly.modalAge')}</span>
                          <span className="text-sm font-black text-gray-900">{horse.age || 3}y</span>
                       </div>
                     </div>
                   ))}
                 </div>
              ) : (
                <div className="p-8 text-center text-gray-500 bg-white rounded-2xl border border-gray-200">
                  <Info className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-lg font-bold text-gray-900 mb-1">{t('yearly.modalNoRecord')}</p>
                  <p className="text-sm">{t('yearly.modalNoRecordDesc')}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
