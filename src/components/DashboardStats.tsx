import { ShieldAlert, TrendingUp, Users, AlertTriangle, Medal, Star } from 'lucide-react';
import { Horse, Jockey } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { calculateRisk } from '../utils/riskCalculator';
import { APP_IMAGES } from '../assets/images';

export function DashboardStats({ horses, onStatClick }: { horses: Horse[], onStatClick?: (type: 'all' | 'highRisk' | 'trusted' | 'surprise') => void }) {
  const { t } = useLanguage();

  // Dynamically calculate stats
  let trustedCount = 0;
  let highRiskCount = 0;
  let surpriseCount = 0;

  horses.forEach(horse => {
    // Generate risk analysis (using 'all' for track/distance as a baseline average)
    const riskAnalysis = calculateRisk(horse, 'all', 'all', t);
    if (riskAnalysis.noData) return; // verisi olmayan at sayılmaz
    
    if (riskAnalysis.riskScore < 35) {
      trustedCount++;
    } else if (riskAnalysis.riskScore > 75) {
      highRiskCount++;
    }
    
    if (riskAnalysis.rewardPotential > 75) {
      surpriseCount++;
    }
  });

  return (
    <div className="flex flex-col gap-8">
      {/* İstatistik Kartları */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
        <StatCard 
          title={t('stats.totalHorses')} 
          value={horses.length.toString()} 
          icon={<Users size={22} className="text-blue-600" />} 
          bg="bg-blue-100/50"
          accent="bg-blue-500"
          imageUrl={APP_IMAGES.mainBg}
          onClick={() => onStatClick?.('all')}
        />
        <StatCard 
          title={t('stats.highRisk')} 
          value={highRiskCount.toString()} 
          icon={<AlertTriangle size={22} className="text-red-600" />} 
          bg="bg-red-100/50"
          accent="bg-red-500"
          imageUrl={APP_IMAGES.heroBg}
          onClick={() => onStatClick?.('highRisk')}
        />
        <StatCard 
          title={t('stats.trusted')} 
          value={trustedCount.toString()} 
          icon={<ShieldAlert size={22} className="text-emerald-600" />} 
          bg="bg-emerald-100/50"
          accent="bg-emerald-500"
          imageUrl={APP_IMAGES.jockeyBg}
          onClick={() => onStatClick?.('trusted')}
        />
        <StatCard 
          title={t('stats.surprise')} 
          value={surpriseCount.toString()} 
          icon={<TrendingUp size={22} className="text-amber-600" />} 
          bg="bg-amber-100/50"
          accent="bg-amber-500"
          imageUrl={APP_IMAGES.simulatorBg}
          onClick={() => onStatClick?.('surprise')}
        />
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, bg, accent, imageUrl, onClick }: { title: string, value: string, icon: import('react').ReactNode, bg: string, accent: string, imageUrl?: string, onClick?: () => void }) {
  return (
    <div onClick={onClick} className="bg-white rounded-[20px] border border-gray-200/80 p-5 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.1)] hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] transition-all duration-300 flex flex-col group overflow-hidden relative cursor-pointer">
      {imageUrl && (
        <div className="absolute inset-0 z-0">
          <img referrerPolicy="no-referrer" src={imageUrl} alt="" className="w-full h-full object-cover opacity-60 group-hover:opacity-80 group-hover:scale-105 transition-all duration-700" />
        </div>
      )}
      <div className={`absolute -right-6 -top-6 w-32 h-32 ${bg} rounded-full blur-3xl opacity-60 group-hover:opacity-100 transition-opacity duration-500`}></div>
      <div className={`absolute top-0 left-0 w-full h-1 ${accent} opacity-80 z-10`}></div>
      
      <div className="relative z-10 flex items-start justify-between mb-4">
        <div className={`w-12 h-12 ${bg} rounded-2xl flex items-center justify-center shrink-0 border border-white shadow-sm ring-1 ring-black/5 backdrop-blur-sm bg-opacity-80`}>
          {icon}
        </div>
      </div>
      
      <div className="relative z-10 mt-auto bg-white/60 p-2 -mx-2 rounded-xl backdrop-blur-md">
        <h4 className="text-sm font-bold text-gray-800 leading-snug mb-1">{title}</h4>
        <div className="flex items-end gap-2">
          <span className="text-3xl sm:text-4xl font-black text-blue-900 leading-none tracking-tight">{value}</span>
        </div>
      </div>
    </div>
  );
}
