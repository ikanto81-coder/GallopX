import { useEffect } from 'react';
import { Lock } from 'lucide-react';
import { navigateTab } from '../lib/coupon-store';
import { MODES, MOTORS, MODE_MIN, modeAllowed, defaultMode, type AnalysisMode, type MotorId, type ModeLevel } from '../lib/analysis-modes';
import { useModePref } from '../lib/mode-store';
import { useLanguage } from '../context/LanguageContext';
import { modeLabel, modeDesc, motorLabel } from '../i18n/values';

/** Premium: Analiz modu + optional Motor. Others: fixed Dengeli + upsell hint. Server enforces the same. */
const UPG: Record<string, string> = { dengeli: "Standart'a yükselt", derin: "Premium'a yükselt" };
export default function AnalysisModePicker({ tier, compact = false }: { tier: ModeLevel; compact?: boolean }) {
  const { language, L } = useLanguage();
  const ml = (id: AnalysisMode) => modeLabel(id, MODES[id].tr, language);
  const md = (id: AnalysisMode) => modeDesc(id, MODES[id].desc, language);
  const mo = (id: MotorId) => motorLabel(id, MOTORS[id].tr, language);
  const pk = (m: ModeLevel) => (m === 'premium' ? 'Premium' : L('Standart', 'Standard'));
  const [p, set] = useModePref();
  const premium = tier === 'premium';
  useEffect(() => { if (!modeAllowed(tier, p.mode)) set({ mode: defaultMode(tier), motor: '' }); else if (!premium && p.motor) set({ motor: '' }); }, [tier, p.mode, p.motor]);
  if (!premium) {
    const locked = (Object.keys(MODES) as AnalysisMode[]).filter((m) => !modeAllowed(tier, m));
    const cur = modeAllowed(tier, p.mode) ? p.mode : defaultMode(tier);
    return (
      <div data-testid="mode-locked" className="text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-gray-700 dark:text-gray-200">{L('Analiz modu', 'Analysis mode')}</span>
          <div className="inline-flex rounded-xl border border-indigo-200 dark:border-indigo-700 overflow-hidden">
            {(Object.keys(MODES) as AnalysisMode[]).map((id) => modeAllowed(tier, id)
              ? <button key={id} data-testid={`mode-${id}`} onClick={() => set({ mode: id })} className={`px-2.5 py-1 font-bold ${cur === id ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-gray-900 text-indigo-700 dark:text-indigo-300'}`}>{ml(id)}</button>
              : <button key={id} data-testid={`mode-${id}`} disabled title={MODE_MIN[id] === 'premium' ? L('Premium pakette', 'In the Premium plan') : L('Standart pakette', 'In the Standard plan')} className="px-2.5 py-1 font-bold bg-gray-100 dark:bg-gray-800 text-gray-400 flex items-center gap-1 cursor-not-allowed"><Lock size={10} />{ml(id)}</button>)}
          </div>
          {locked.length > 0 && <button data-testid="mode-upgrade" onClick={() => navigateTab('subscription')} className="font-bold text-amber-700 dark:text-amber-400 underline">{language === 'tr' ? UPG[locked[0]] : `Upgrade to ${locked[0] === 'dengeli' ? 'Standard' : 'Premium'}`}</button>}
        </div>
        {!compact && <p className="mt-1 text-gray-500 dark:text-gray-400 break-words">{md(cur)} {locked.length ? `${L('Kilitli', 'Locked')}: ${locked.map((m) => `${ml(m)} (${pk(MODE_MIN[m])})`).join(', ')}. ` : ''}{L('Olasılık tahminidir, garanti değildir.', 'Probability estimate, not a guarantee.')}</p>}
      </div>
    );
  }
  return (
    <div data-testid="mode-picker" className="text-[11px]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold text-gray-700 dark:text-gray-200">{L('Analiz modu', 'Analysis mode')}</span>
        <div className="inline-flex rounded-xl border border-indigo-200 dark:border-indigo-700 overflow-hidden">
          {(Object.keys(MODES) as AnalysisMode[]).map((id) => (
            <button key={id} data-testid={`mode-${id}`} onClick={() => set({ mode: id })}
              className={`px-2.5 py-1 font-bold ${p.mode === id ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-gray-900 text-indigo-700 dark:text-indigo-300'}`}>{ml(id)}</button>
          ))}
        </div>
        <label className="flex items-center gap-1 text-gray-600 dark:text-gray-300">{L('Motor', 'Engine')}
          <select data-testid="motor-select" value={p.motor} onChange={(e) => set({ motor: e.target.value as MotorId | '' })}
            className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 px-1 py-0.5">
            <option value="">{L('Otomatik', 'Automatic')} ({mo(MODES[p.mode].engine)})</option>
            {(Object.keys(MOTORS) as MotorId[]).map((id) => <option key={id} value={id}>{mo(id)}</option>)}
          </select>
        </label>
      </div>
      {!compact && <p className="mt-1 text-gray-500 dark:text-gray-400 break-words">{md(p.mode)} {L('Olasılık tahminidir, garanti değildir.', 'Probability estimate, not a guarantee.')}</p>}
    </div>
  );
}
