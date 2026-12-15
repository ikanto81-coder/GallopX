import { useLanguage } from '../context/LanguageContext';
import { raceNameL, hippodromeL } from '../i18n/values';
import React, { useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapPin, ArrowLeft } from 'lucide-react';

// Fix for default marker icons in Leaflet when using Webpack/Vite
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Custom icons
const latestIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-violet.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

const defaultIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

interface HippodromeMapProps {
  tracks: any[];
  selectedRace: any | null; // For identifying "latest fetched"
  races: any[];
  onClose?: () => void;
  onSelectTrack?: (trackId: string) => void;
}

export function HippodromeMap({ tracks, selectedRace, races, onClose, onSelectTrack }: HippodromeMapProps) {
  const { language, L } = useLanguage();
  const [selectedTrack, setSelectedTrack] = useState<any | null>(null);

  // We can assume the latest fetched track is the one associated with the selectedRace or latest time
  const latestTrackId = selectedRace ? selectedRace.hippodromeId : (races.length > 0 ? races[0].hippodromeId : null);

  return (
    <div className="h-full min-h-[600px] w-full bg-gray-100 rounded-3xl overflow-hidden shadow-inner border border-gray-200 relative z-0">
      {onClose && (
        <button
          onClick={onClose}
          className="absolute top-4 left-4 z-[1000] bg-white/90 backdrop-blur text-gray-800 hover:bg-white p-2 md:px-4 md:py-2 rounded-xl shadow-lg border border-gray-200 font-bold text-sm flex items-center gap-2 transition-all hover:scale-105"
        >
          <ArrowLeft size={18} />
          <span className="hidden md:inline">{L('Geri Dön', 'Back')}</span>
        </button>
      )}
      <MapContainer 
        center={[25, 30]} 
        zoom={2} 
        style={{ height: '100%', width: '100%', zIndex: 0 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {tracks.map((track) => {
          const isLatest = track.id === latestTrackId;
          return (
            <Marker 
              key={track.id}
              position={[track.lat, track.lng]}
              icon={isLatest ? latestIcon : defaultIcon}
              eventHandlers={{
                click: () => {
                  setSelectedTrack(track);
                },
              }}
            >
              <Popup>
                <div className="p-1">
                  <h3 className="font-bold text-gray-900 mb-1 leading-tight">{hippodromeL(track.name, language)}</h3>
                  <p className="text-xs text-gray-600 font-medium mb-1">{track.city}, {track.country}</p>
                  {isLatest && (
                    <span className="inline-block mt-1 bg-violet-100 text-violet-700 text-[10px] font-bold px-2 py-0.5 rounded">
                      {L('Son Veri Çekilen Hipodrom', 'Latest data racecourse')}
                    </span>
                  )}
                  {onSelectTrack && (
                    <div className="mt-3 flex flex-col gap-1 max-h-40 overflow-y-auto pr-1">
                      <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">{L('Koşular', 'Races')} ({races.filter(r => r.hippodromeId === track.id).length})</div>
                      {races.filter(r => r.hippodromeId === track.id).map(race => (
                        <button
                          key={race.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectTrack(race.id);
                          }}
                          className="w-full text-left bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white transition-colors text-[11px] py-1.5 px-2 rounded-md font-bold flex items-center justify-between"
                        >
                          <span className="truncate mr-2">{raceNameL(race.name, language)}</span>
                          <span className="shrink-0 opacity-70">{new Date(race.datetime).toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: '2-digit', minute:'2-digit'})}</span>
                        </button>
                      ))}
                      {races.filter(r => r.hippodromeId === track.id).length === 0 && (
                        <div className="text-[10px] text-gray-500 italic p-1">{L('Henüz koşu tanımlanmamış.', 'No races defined yet.')}</div>
                      )}
                    </div>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
      
      <div className="absolute bottom-4 left-4 right-4 md:right-auto md:w-80 bg-white/90 backdrop-blur rounded-2xl p-4 shadow-xl border border-white/50 z-[1000] pointer-events-none">
         <h4 className="font-bold text-gray-900 text-sm mb-2">{L('Harita Bilgisi', 'Map info')}</h4>
         <div className="flex items-center gap-2 mb-1 text-xs font-medium text-gray-600">
            <span className="w-3 h-3 rounded-full bg-violet-600 shrink-0 shadow-sm shadow-violet-200" /> {L('Aktif Yarış / Son Çekilen', 'Active race / latest')}
         </div>
         <div className="flex items-center gap-2 text-xs font-medium text-gray-600">
            <span className="w-3 h-3 rounded-full bg-red-500 shrink-0 shadow-sm shadow-red-200" /> {L('Klasik Hipodrom', 'Regular racecourse')}
         </div>
      </div>
    </div>
  );
}
