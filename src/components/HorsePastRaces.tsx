import { Horse, PastRace } from '../types';
import { useLanguage } from '../context/LanguageContext';

/** TUR 13: gösterilecek gerçek geçmiş — sunucunun arşivden türettiği pastRaces; yoksa yalnızca yapay olmayan, hipodromu bilinen kayıt değil, eski history gösterilmez. */
export function realPastRaces(horse: Pick<Horse, 'pastRaces'>): PastRace[] {
  return (horse.pastRaces || []).filter((p) => p && typeof p.date === 'string').slice(0, 5);
}

const fmtDate = (d: string, lang: string) => {
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return d;
  return lang === 'tr' ? m[3] + '.' + m[2] + '.' + m[1] : m[3] + '/' + m[2] + '/' + m[1];
};

export function HorsePastRaces({ horse }: { horse: Horse }) {
  const { language, L } = useLanguage();
  const rows = realPastRaces(horse);
  const dash = '—';
  return (
    <div data-testid="horse-past-races" className="bg-white rounded-2xl p-5 md:p-6 border border-gray-100 shadow-sm w-full">
      <h3 className="text-lg font-bold text-gray-900 mb-1">{L('Son 5 Koşu', 'Last 5 Races')}</h3>
      <p className="text-xs text-gray-500 mb-4">{L('TJK günlük yarış sonuçlarından; en yeni koşu üstte.', 'From TJK daily race results; newest race first.')}</p>
      {rows.length === 0 ? (
        <div data-testid="horse-past-empty" className="p-4 rounded-xl border border-dashed border-gray-300 bg-gray-50 text-sm font-medium text-gray-700">
          {L('Geçmiş kaydı yok', 'No race history available')}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-gray-500 border-b border-gray-200">
              <tr>
                <th className="py-2 pr-3">{L('Tarih', 'Date')}</th>
                <th className="py-2 pr-3">{L('Hipodrom', 'Racecourse')}</th>
                <th className="py-2 pr-3 text-center">{L('Koşu', 'Race')}</th>
                <th className="py-2 pr-3 text-center">{L('Mesafe', 'Distance')}</th>
                <th className="py-2 pr-3 text-center">{L('Derece', 'Finish')}</th>
                <th className="py-2">{L('İlk üç', 'Top 3')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((p, i) => (
                <tr key={p.date + '-' + i} data-testid="horse-past-row">
                  <td className="py-2 pr-3 whitespace-nowrap font-medium text-gray-800">{fmtDate(p.date, language)}</td>
                  <td className="py-2 pr-3 text-gray-700">{p.hippodrome || dash}</td>
                  <td className="py-2 pr-3 text-center text-gray-700">{p.raceNo != null ? (language === 'tr' ? p.raceNo + '. Koşu' : 'Race ' + p.raceNo) : dash}</td>
                  <td className="py-2 pr-3 text-center text-gray-700">{p.distance ? p.distance + ' m' : dash}</td>
                  <td className="py-2 pr-3 text-center font-black text-indigo-800">{p.position ? p.position + '.' : dash}</td>
                  <td className="py-2 text-gray-700">
                    {p.top3 && p.top3.length ? p.top3.map((t) => (t.programNo != null ? t.programNo + ' - ' : '') + t.name).join(', ') : dash}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
