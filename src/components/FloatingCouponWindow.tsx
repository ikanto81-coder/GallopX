import { useEffect, useMemo, useState } from 'react';
import { Ticket, Minus, Plus, X, Trash2, Send, Play } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { raceNumberLabel, horseNumberLabel } from '../lib/race-numbers';
import {
  FLOAT_EVENT, loadFloating, saveFloating, legsOf, countHorses, addHorse, removeHorse, clearLeg, clearHip,
  buildFloatingCoupon, sendFloatingToSimulator, sendFloatingToCollider, floatingColliderRace,
  type FloatingState, type AddResult,
} from '../lib/floating-coupon';

type RaceLike = { id: string; hippodromeId?: string; datetime?: string; name?: string; horseIds?: string[]; locked?: boolean };
type HorseLike = { id: string; name: string; programNo?: number; scratched?: boolean };

/** Sayfalardaki "Kupona ekle": hedef ayak pencerede seçili ayak, yoksa bakılan koşu. */
export const FLOAT_ADD_EVENT = 'gx-floating-add';
export function requestFloatingAdd(horse: HorseLike, race: RaceLike | null | undefined) {
  try { window.dispatchEvent(new CustomEvent(FLOAT_ADD_EVENT, { detail: { horse, race } })); } catch { /* */ }
}

export function FloatingAddButton({ horse, race, compact = false, className = '' }: { horse: HorseLike; race: RaceLike | null | undefined; compact?: boolean; className?: string }) {
  const { L } = useLanguage();
  const [added, setAdded] = useState(false);
  const hip = race?.hippodromeId;
  useEffect(() => {
    const sync = () => { const st = loadFloating(); setAdded(!!race && legsOf(st, hip).some((l) => l.horses.some((h) => h.id === horse.id))); };
    sync();
    window.addEventListener(FLOAT_EVENT, sync);
    return () => window.removeEventListener(FLOAT_EVENT, sync);
  }, [horse.id, race?.id, hip]);
  if (!race || horse.scratched) return null;
  return (
    <button
      type="button"
      data-testid="float-add"
      data-added={added ? '1' : '0'}
      aria-label={L('Seyyar kupona ekle', 'Add to floating coupon')}
      title={L('Seyyar kupona ekle (hedef ayak pencerede seçilir)', 'Add to the floating coupon (target leg is chosen in the window)')}
      onClick={(e) => { e.stopPropagation(); e.preventDefault(); requestFloatingAdd(horse, race); }}
      className={`inline-flex items-center gap-1 rounded-lg border font-black transition shrink-0 ${compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'} ${added ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-amber-500 text-white border-amber-600 hover:bg-amber-600'} ${className}`}
    >
      {added ? '✓' : <Plus size={compact ? 12 : 14} />} {!compact && (added ? L('Kuponda', 'In coupon') : L('Kupona ekle', 'Add to coupon'))}
    </button>
  );
}

export function FloatingCouponWindow({ races, selectedRace, activeTab }: { races: RaceLike[]; selectedRace: RaceLike | null | undefined; activeTab: string }) {
  const { language, L } = useLanguage();
  const [st, setSt] = useState<FloatingState>(() => loadFloating());
  const [msg, setMsg] = useState<string | null>(null);
  const hip = selectedRace?.hippodromeId || '';
  const visible = ['program', 'profiles', 'dashboard'].includes(activeTab);

  useEffect(() => {
    const sync = () => setSt(loadFloating());
    window.addEventListener(FLOAT_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(FLOAT_EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);

  const update = (next: FloatingState) => { setSt(next); saveFloating(next); };

  const hipRaces = useMemo(() => races.filter((r) => r.hippodromeId === hip).slice().sort((a, b) => new Date(a.datetime || 0).getTime() - new Date(b.datetime || 0).getTime()), [races, hip]);
  const raceById = useMemo(() => new Map(races.map((r) => [r.id, r] as const)), [races]);
  const activeRace: RaceLike | null = (st.activeRaceId && raceById.get(st.activeRaceId)?.hippodromeId === hip ? raceById.get(st.activeRaceId)! : null) || selectedRace || null;

  const msgFor = (r: AddResult, leg: RaceLike | null | undefined): string | null => {
    const rl = raceNumberLabel(leg, language);
    switch (r) {
      case 'added': return null;
      case 'duplicate': return L('Bu at bu ayakta zaten var.', 'This horse is already in this leg.');
      case 'wrong_race': return L(`Bu at ${rl ? rl + '\u2019da' : 'seçili ayakta'} koşmuyor. Hedef ayağı atın kendi koşusu olarak seçin.`, `This horse does not run in ${rl || 'the selected leg'}. Choose the horse's own race as the target leg.`);
      case 'scratched': return L('Koşmayan at kupona eklenemez.', 'A scratched horse cannot be added.');
      default: return L('Önce bir koşu seçin.', 'Select a race first.');
    }
  };

  useEffect(() => {
    const onAdd = (e: Event) => {
      const d = (e as CustomEvent).detail as { horse: HorseLike; race: RaceLike } | undefined;
      if (!d?.horse || !d?.race) return;
      const cur = loadFloating();
      const h = d.race.hippodromeId || '';
      const chosen = cur.activeRaceId ? races.find((r) => r.id === cur.activeRaceId) : null;
      const leg = chosen && chosen.hippodromeId === h ? chosen : d.race;
      const { state, result } = addHorse(cur, h, leg, d.horse);
      setMsg(msgFor(result, leg));
      setSt({ ...state, minimized: false });
      saveFloating({ ...state, minimized: false });
    };
    window.addEventListener(FLOAT_ADD_EVENT, onAdd);
    return () => window.removeEventListener(FLOAT_ADD_EVENT, onAdd);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [races, language]);

  if (!visible || !selectedRace) return null;

  const legs = legsOf(st, hip);
  const total = countHorses(st, hip);
  const coupon = buildFloatingCoupon(st, hip, races);
  const colliderRace = floatingColliderRace(coupon);
  const legTitle = (r: RaceLike | undefined, i: number) => {
    const rn = raceNumberLabel(r, language);
    const ayak = language === 'tr' ? `${i + 1}. Ayak` : `Leg ${i + 1}`;
    return rn ? `${ayak} · ${rn}` : ayak;
  };
  // Ayak sırası: ilk dolu koşudan itibaren hipodrom sırası
  const filledIdx = legs.map((l) => hipRaces.findIndex((r) => r.id === l.raceId)).filter((i) => i >= 0);
  const firstIdx = filledIdx.length ? Math.min(...filledIdx) : 0;

  if (st.minimized) {
    return (
      <button
        type="button"
        data-testid="float-pill"
        onClick={() => update({ ...st, minimized: false })}
        aria-label={L('Seyyar kuponu aç', 'Open floating coupon')}
        className="fixed bottom-4 right-4 z-[60] flex items-center gap-2 rounded-full bg-indigo-900 text-white pl-3 pr-4 py-2.5 shadow-2xl border border-indigo-700 font-black text-sm"
      >
        <Ticket size={18} className="text-amber-400" />
        <span>{L('Kupon', 'Coupon')}</span>
        <span data-testid="float-count" className="min-w-[1.5rem] h-6 px-1.5 rounded-full bg-amber-500 text-white text-xs flex items-center justify-center">{total}</span>
      </button>
    );
  }

  return (
    <div
      data-testid="float-window"
      role="dialog"
      aria-label={L('Seyyar kupon', 'Floating coupon')}
      className="fixed bottom-3 right-3 left-3 sm:left-auto sm:w-[22rem] z-[60] max-h-[70vh] sm:max-h-[75vh] flex flex-col rounded-2xl bg-white border-2 border-indigo-200 shadow-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-indigo-900 text-white">
        <div className="flex items-center gap-2 font-black text-sm"><Ticket size={16} className="text-amber-400" /> {L('Seyyar Kupon', 'Floating Coupon')} <span data-testid="float-count" className="text-xs font-bold text-amber-300">({total})</span></div>
        <button type="button" data-testid="float-minimize" onClick={() => update({ ...st, minimized: true })} aria-label={L('Küçült', 'Minimize')} title={L('Küçült', 'Minimize')} className="p-1.5 rounded-lg hover:bg-indigo-800"><Minus size={18} /></button>
      </div>
      <div className="px-3 py-2 border-b border-indigo-100 flex items-center gap-2">
        <label htmlFor="float-leg" className="text-xs font-bold text-indigo-900 shrink-0">{L('Hedef ayak:', 'Target leg:')}</label>
        <select
          id="float-leg"
          data-testid="float-leg-select"
          value={activeRace?.id || ''}
          onChange={(e) => { setMsg(null); update({ ...st, activeRaceId: e.target.value || null }); }}
          className="flex-1 min-w-0 text-xs font-bold text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg px-2 py-1.5"
        >
          {hipRaces.map((r) => {
            const rn = raceNumberLabel(r, language);
            const t = r.datetime ? new Date(r.datetime).toLocaleTimeString(language === 'tr' ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }) : '';
            return <option key={r.id} value={r.id}>{rn || L('Koşu', 'Race')}{t ? ` · ${t}` : ''}{r.locked ? ' 🔒' : ''}</option>;
          })}
        </select>
      </div>
      {msg && <div data-testid="float-msg" role="status" className="px-3 py-1.5 text-xs font-bold text-rose-800 bg-rose-50 border-b border-rose-200">{msg}</div>}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2">
        {legs.length === 0 ? (
          <p data-testid="float-empty" className="text-xs text-gray-600 font-medium py-3 text-center">{L('Program veya at listesindeki "Kupona ekle" ile baktığınız atı hedef ayağa ekleyin.', 'Use "Add to coupon" in the program or horse list to add the horse you are viewing to the target leg.')}</p>
        ) : hipRaces.map((r, i) => {
          const leg = legs.find((l) => l.raceId === r.id);
          if (!leg || i < firstIdx) return null;
          return (
            <div key={r.id} data-testid="float-leg" data-race={r.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-black text-indigo-900">{legTitle(r, i - firstIdx)}</span>
                <button type="button" data-testid="float-clear-leg" onClick={() => update(clearLeg(st, hip, r.id))} className="text-[10px] font-bold text-rose-600 hover:underline">{L('Ayağı temizle', 'Clear leg')}</button>
              </div>
              {leg.horses.length === 0 ? null : (
                <ul className="flex flex-wrap gap-1.5">
                  {leg.horses.map((h) => (
                    <li key={h.id} data-testid="float-horse" className="inline-flex items-center gap-1 rounded-lg bg-white border border-indigo-200 px-2 py-0.5 text-xs font-bold text-indigo-900">
                      {horseNumberLabel(h)}
                      <button type="button" data-testid="float-remove" onClick={() => update(removeHorse(st, hip, r.id, h.id))} aria-label={L('Sil', 'Remove')} className="text-rose-600 hover:text-rose-800"><X size={12} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
        {/* Programda artık olmayan koşular */}
        {legs.filter((l) => !hipRaces.some((r) => r.id === l.raceId)).map((l) => (
          <div key={l.raceId} className="rounded-xl border border-gray-200 bg-gray-50 p-2 text-xs text-gray-600 flex justify-between">
            <span>{L('Bu koşu artık günün programında yok', 'This race is no longer in today\'s program')}: {l.horses.map((h) => h.name).join(', ')}</span>
            <button type="button" onClick={() => update(clearLeg(st, hip, l.raceId))} className="text-rose-600 font-bold">{L('Sil', 'Remove')}</button>
          </div>
        ))}
        {coupon?.gaps && <p data-testid="float-gap" className="text-[11px] font-bold text-amber-800">{L('Aradaki bir koşuda at seçilmedi; simülatörde o ayak boş kalır.', 'A race in between has no horse selected; that leg stays empty in the simulator.')}</p>}
      </div>
      <div className="px-3 py-2 border-t border-indigo-100 flex flex-col gap-1.5 bg-white">
        <button
          type="button"
          data-testid="float-send-sim"
          disabled={!coupon}
          onClick={() => { if (coupon) { update({ ...st, minimized: true }); sendFloatingToSimulator(coupon); } }}
          className="w-full py-2 rounded-xl bg-emerald-600 text-white font-black text-sm flex items-center justify-center gap-2 disabled:bg-slate-200 disabled:text-slate-600"
        >
          <Send size={16} /> {L('Kupon Simülatörüne Gönder', 'Send to Coupon Simulator')}
        </button>
        <button
          type="button"
          data-testid="float-send-collider"
          disabled={!colliderRace}
          title={!colliderRace && coupon ? L('Çarpıştırıcı tek koşuyu yarıştırır; yalnızca tek koşuda seçim varken kullanılabilir.', 'The collider races a single race; available only when selections are in one race.') : undefined}
          onClick={() => { if (coupon && sendFloatingToCollider(coupon)) update({ ...st, minimized: true }); }}
          className="w-full py-2 rounded-xl bg-amber-500 text-white font-black text-sm flex items-center justify-center gap-2 disabled:bg-slate-200 disabled:text-slate-600"
        >
          <Play size={16} /> {L('Sanalda Yarıştır', 'Run Virtual Race')}
        </button>
        {coupon && !colliderRace && <p data-testid="float-collider-note" className="text-[11px] text-slate-600 font-medium">{L('Çarpıştırıcı tek koşuyu yarıştırır; birden fazla koşuda seçim varken "Sanalda Yarıştır" kapalıdır.', 'The collider races a single race; "Run Virtual Race" is off while selections span several races.')}</p>}
        {total > 0 && (
          <button type="button" data-testid="float-clear-all" onClick={() => { setMsg(null); update(clearHip(st, hip)); }} className="self-center text-[11px] font-bold text-rose-600 flex items-center gap-1"><Trash2 size={12} /> {L('Tümünü temizle', 'Clear all')}</button>
        )}
      </div>
    </div>
  );
}
