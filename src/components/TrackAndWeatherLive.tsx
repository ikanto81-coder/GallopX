import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Cloud, Droplets, Wind, MapPin, Users, Send, Database, RefreshCw, Zap, Server } from 'lucide-react';
import { MVP_TURKEY_ONLY, DEFAULT_COUNTRY_LABEL } from '../lib/features';
import { apiUrl } from '../lib/api';
import { useLanguage } from '../context/LanguageContext';
import { hippodromeL } from '../i18n/values';

interface Props {
  hippodromeId: string;
  hippodromeName: string;
  country: string;
  lat?: number;
  lng?: number;
}

export function TrackAndWeatherLive({ hippodromeId, hippodromeName, country, lat, lng }: Props) {
  const { L, tv, language } = useLanguage();
  const [weather, setWeather] = useState<any>(null);
  const [crowdsource, setCrowdsource] = useState<any>(null);
  const [hybridData, setHybridData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  
  const [newWhisper, setNewWhisper] = useState('');
  const [voting, setVoting] = useState(false);

  useEffect(() => {
    fetchData();
  }, [hippodromeId]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const weatherUrl = apiUrl(lat && lng ? `/api/weather/${hippodromeId}?lat=${lat}&lng=${lng}` : `/api/weather/${hippodromeId}`);
      const [wRes, cRes, hRes] = await Promise.all([
        axios.get(weatherUrl).catch(() => ({ data: null })),
        axios.get(`/api/crowdsource/${hippodromeId}`).catch(() => ({ data: null })),
        axios.get(`/api/hybrid-data/${MVP_TURKEY_ONLY ? DEFAULT_COUNTRY_LABEL : country}`).catch(() => ({ data: null }))
      ]);
      if (wRes.data) setWeather(wRes.data);
      if (cRes.data) setCrowdsource(cRes.data);
      if (hRes.data) setHybridData(hRes.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleVote = async (condition: string) => {
    setVoting(true);
    try {
      const res = await axios.post(`/api/crowdsource/${hippodromeId}/vote`, { condition });
      setCrowdsource(prev => ({ ...prev, conditionVotes: res.data.updatedVotes }));
    } finally {
      setVoting(false);
    }
  };

  const submitWhisper = async () => {
    if (!newWhisper.trim()) return;
    try {
      const res = await axios.post(`/api/crowdsource/${hippodromeId}/whisper`, { text: newWhisper });
      setCrowdsource(prev => ({ ...prev, whispers: [res.data.whisper, ...(prev.whispers || [])] }));
      setNewWhisper('');
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 bg-white rounded-3xl border border-gray-200">
        <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mb-4" />
        <p className="font-bold text-gray-900">{L('Hava ve topluluk verileri yükleniyor...', 'Loading weather and community data...')}</p>
        <p className="text-sm text-gray-500">{L('Open-Meteo hava durumu ve kullanıcı duyumları', 'Open-Meteo weather and user reports')}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. WEATHER INTEGRATION (Open-Meteo) */}
      <div className="bg-sky-100 rounded-3xl border border-sky-200 p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <div className="p-2 bg-black rounded-xl text-white">
            <Cloud size={20} />
          </div>
          <div>
            <h3 className="font-black text-black text-lg">{L('Canlı Hava Durumu', 'Live Weather')}</h3>
          </div>
        </div>
        
        {weather ? (
          <div className="flex items-center justify-between mt-6">
            <div>
              <div className="text-5xl font-black text-black tracking-tighter">
                {weather.temperature}°C
              </div>
              <div className="flex items-center gap-1 text-sm font-bold text-black mt-2">
                <MapPin size={14} /> {hippodromeL(hippodromeName, language)}
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-black bg-white/60 px-3 py-1.5 rounded-lg">
                <Wind size={16} className="text-black" /> {weather.windspeed} km/h
              </div>
              <div className="flex items-center gap-2 text-sm font-bold text-black bg-white/60 px-3 py-1.5 rounded-lg">
                <Droplets size={16} className="text-black" /> {L('Nem Tahmini', 'Humidity estimate')}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm font-medium text-black">{L('Koordinat eksik veya hava durumu alınamadı.', 'Coordinates are missing or the weather could not be loaded.')}</p>
        )}
      </div>

      {/* 2. CROWDSOURCING & CONSENSUS */}
      <div className="bg-white rounded-3xl border border-gray-200 p-6 shadow-sm flex flex-col">
        <div className="flex items-center gap-2 mb-4">
          <div className="p-2 bg-emerald-500 rounded-xl text-white">
            <Users size={20} />
          </div>
          <div>
            <h3 className="font-black text-gray-900 text-lg">{L('Topluluk & Saha Duyumları', 'Community & Track Reports')}</h3>
            <p className="text-xs font-bold text-emerald-600 uppercase tracking-widest">{L('Crowdsourcing Mimarisi', 'Crowdsourcing architecture')}</p>
          </div>
        </div>
        
        <div className="mb-4">
          <p className="text-xs font-bold text-gray-500 mb-2">{L('PİST DURUMU OYLAMASI (Consensus)', 'TRACK CONDITION VOTE (Consensus)')}</p>
          <div className="flex flex-wrap gap-2">
            {['Çim Normal', 'Kum Normal', 'Islak', 'Ağır'].map(cond => (
              <button 
                key={cond}
                onClick={() => handleVote(cond)}
                disabled={voting}
                className="flex-[1_1_45%] flex justify-between items-center bg-gray-50 hover:bg-emerald-50 border border-gray-200 hover:border-emerald-200 px-3 py-2 rounded-xl text-sm font-bold transition-colors disabled:opacity-50"
              >
                <span className="text-gray-700">{tv(cond)}</span>
                <span className="bg-emerald-100 text-emerald-700 text-xs px-2 py-0.5 rounded-md">
                  {crowdsource?.conditionVotes?.[cond] || 0}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 flex flex-col">
          <p className="text-xs font-bold text-gray-500 mb-2">{L('TOPLULUK BİLDİRİMLERİ', 'COMMUNITY REPORTS')}</p>
          <div className="flex-1 overflow-y-auto max-h-32 mb-3 bg-gray-50 rounded-xl p-3 border border-gray-100 space-y-3">
             {crowdsource?.whispers?.length > 0 ? crowdsource.whispers.map((w: any) => (
                <div key={w.id} className="text-sm border-l-2 border-emerald-400 pl-2">
                   <p className="text-gray-800 font-medium leading-tight">{w.text}</p>
                   <span className="text-[10px] text-gray-400 font-bold">{new Date(w.timestamp).toLocaleTimeString()}</span>
                </div>
             )) : (
                <p className="text-xs text-gray-400 text-center italic">{L('Henüz bildirim yok.', 'No reports yet.')}</p>
             )}
          </div>
          <div className="flex gap-2 relative">
             <input 
               type="text" 
               value={newWhisper}
               onChange={(e) => setNewWhisper(e.target.value)}
               placeholder={L('Sahadan bildirin...', 'Report from the track...')} 
               className="w-full bg-gray-100 border-none rounded-xl px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500"
             />
             <button onClick={submitWhisper} className="bg-gray-900 text-white rounded-xl px-3 py-2 hover:bg-gray-800">
               <Send size={16} />
             </button>
          </div>
        </div>
      </div>
    </div>
  );
}
