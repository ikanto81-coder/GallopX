import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Horse } from '../types';
import { useLanguage } from '../context/LanguageContext';

interface Props {
  history: Horse['history'];
  /** TJK "Son 6" string (rightmost = most recent). Used when no dated result rows exist. */
  lastSix?: string;
}

export function PerformanceChart({ history, lastSix }: Props) {
  const { t, language } = useLanguage();
  const localeDate = language === 'tr' ? 'tr-TR' : language === 'es' ? 'es-ES' : 'en-US';

  // Geçmiş yarışları tarih sırasına göre sırala
  const sortedHistory = [...history].filter((h) => !(h as any).synthetic).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  
  const six = String(lastSix || '').replace(/[^0-9]/g, '').split('');
  const fromSix = sortedHistory.length < six.length;
  const data = fromSix
    ? six.map((c, i) => ({
        date: i === six.length - 1 ? 'Son' : `${six.length - 1 - i}. önce`,
        Derece: c === '0' ? 10 : +c, // TJK Son6: '0' = 10. veya daha geri
      }))
    : sortedHistory.map(h => ({
    date: new Date(h.date).toLocaleDateString(localeDate, { day: 'numeric', month: 'short' }),
    Derece: h.position > 0 ? h.position : 15, // 0 (Bitiremedi) için grafikte en alt noktayı 15 olarak gösteriyoruz
    Mesafa: h.distance ? `${h.distance}m` : undefined,
    Zemin: h.trackCondition
  }));

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-32 bg-gray-50 rounded-xl border border-gray-100 text-gray-400 text-sm font-medium">
        {t('perfChart.noData')}
      </div>
    );
  }

  return (
    <div className="h-48 w-full mt-4">
      <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">{t('perfChart.trend')}{fromSix ? ' · TJK son 6 yarış derecesi' : ''}</h4>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
          <XAxis 
            dataKey="date" 
            axisLine={false} 
            tickLine={false} 
            tick={{ fontSize: 11, fill: '#6B7280', fontWeight: 500 }} 
            dy={10}
          />
          <YAxis 
            reversed={true} 
            domain={[1, 15]} 
            axisLine={false} 
            tickLine={false} 
            tick={{ fontSize: 11, fill: '#6B7280', fontWeight: 500 }}
          />
          <Tooltip 
            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)', padding: '12px', fontWeight: 500, fontSize: '12px' }}
            formatter={(value: number) => [value === 15 ? t('perfChart.dnf') : `${value}. ${t('perfChart.place')}`, t('profile.time')]}
            labelStyle={{ color: '#9CA3AF', marginBottom: '4px', fontSize: '11px', textTransform: 'uppercase' }}
          />
          <Line 
            type="monotone" 
            dataKey="Derece" 
            stroke="#6366F1" 
            strokeWidth={3}
            dot={{ r: 4, strokeWidth: 2, fill: '#fff', stroke: '#6366F1' }} 
            activeDot={{ r: 6, fill: '#6366F1', stroke: '#fff', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
