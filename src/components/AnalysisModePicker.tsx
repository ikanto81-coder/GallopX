import { Lock } from 'lucide-react';
import { MODES, MOTORS, FIXED_MODE, type AnalysisMode, type MotorId } from '../lib/analysis-modes';
import { useModePref } from '../lib/mode-store';

/** Premium: Analiz modu + optional Motor. Others: fixed Dengeli + upsell hint. Server enforces the same. */
export default function AnalysisModePicker({ premium, compact = false }: { premium: boolean; compact?: boolean }) {
  const [p, set] = useModePref();
  if (!premium) {
    const m = MODES[FIXED_MODE];
    return (
      <div data-testid="mode-locked" className="text-[11px] rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 px-3 py-2 text-gray-700 dark:text-gray-200 break-words">
        <span className="font-bold">Analiz modu: {m.tr} (sabit)</span> — {m.desc}
        <span className="flex items-center gap-1 mt-1 text-amber-700 dark:text-amber-400"><Lock size={11} /> Basit / Derin araştırma ve motor seçimi Premium'da.</span>
      </div>
    );
  }
  return (
    <div data-testid="mode-picker" className="text-[11px]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold text-gray-700 dark:text-gray-200">Analiz modu</span>
        <div className="inline-flex rounded-xl border border-indigo-200 dark:border-indigo-700 overflow-hidden">
          {(Object.keys(MODES) as AnalysisMode[]).map((id) => (
            <button key={id} data-testid={`mode-${id}`} onClick={() => set({ mode: id })}
              className={`px-2.5 py-1 font-bold ${p.mode === id ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-gray-900 text-indigo-700 dark:text-indigo-300'}`}>{MODES[id].tr}</button>
          ))}
        </div>
        <label className="flex items-center gap-1 text-gray-600 dark:text-gray-300">Motor
          <select data-testid="motor-select" value={p.motor} onChange={(e) => set({ motor: e.target.value as MotorId | '' })}
            className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 px-1 py-0.5">
            <option value="">Otomatik ({MOTORS[MODES[p.mode].engine].tr})</option>
            {(Object.keys(MOTORS) as MotorId[]).map((id) => <option key={id} value={id}>{MOTORS[id].tr}</option>)}
          </select>
        </label>
      </div>
      {!compact && <p className="mt-1 text-gray-500 dark:text-gray-400 break-words">{MODES[p.mode].desc} Olasılık tahminidir, garanti değildir.</p>}
    </div>
  );
}
