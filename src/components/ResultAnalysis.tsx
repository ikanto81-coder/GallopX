import { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { couponForRace, transferToSimulator, saveColliderOrder, type StoredCoupon } from '../lib/coupon-store';
import { hitsSingle, BET_SPECS, couponFromOrder, SINGLE_RACE_BETS, type BetType } from '../lib/coupon-prob';
import { requestCouponProb, errTr, pct, labelL } from './CouponProbability';
import { useLanguage } from '../context/LanguageContext';
import { betName } from '../i18n/values';

/** 'Sonuç analizi': after a race simulation, the user's coupon hit probability (MC, same engine, tier rules). */
export function ResultAnalysis({ raceId, simOrder, names }: { raceId?: string; simOrder: string[]; names?: Record<string, string> }) {
  const { language, L, pc } = useLanguage();
  const loc = language === 'tr' ? 'tr-TR' : 'en-US';
  const [coupon, setCoupon] = useState<StoredCoupon | null>(() => couponForRace(raceId));
  const [res, setRes] = useState<any>(null);
  useEffect(() => { const f = () => setCoupon(couponForRace(raceId)); f(); window.addEventListener('gx-coupon', f); return () => window.removeEventListener('gx-coupon', f); }, [raceId]);
  useEffect(() => { setRes(null); if (!coupon) return; let off = false; requestCouponProb(coupon).then((j) => { if (!off) setRes(j); }); return () => { off = true; }; }, [coupon]);
  useEffect(() => { saveColliderOrder(raceId, simOrder); }, [raceId, simOrder.join(',')]);
  const [bbt, setBbt] = useState<BetType>('sirali_ikili');
  const preview = couponFromOrder(bbt, simOrder);
  const nm = (id: string) => names?.[id] || id;
  /** One step: the virtual finishing order → coupon simulator (picks filled, probability computed there). */
  const toCoupon = () => { if (preview && raceId) transferToSimulator({ betType: bbt, raceIds: [raceId], selections: preview }, { from: 'collider' }); };
  const spec = coupon ? BET_SPECS[coupon.betType as BetType] : null;
  const simHit = coupon && spec ? (spec.legs > 1 ? (coupon.selections[0] || []).includes(simOrder[0]) : hitsSingle(coupon.betType as BetType, coupon.selections, simOrder, simOrder.length)) : null;
  return (
    <div data-testid="result-analysis" className="mt-6 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h4 className="font-black flex items-center gap-2"><Calculator size={16} className="text-indigo-500" /> {L('Sonuç analizi', 'Result analysis')}</h4>
        <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">{labelL(language)}</span>
      </div>
      {!coupon && <p className="text-indigo-800">{L('Bu koşu için kuponunuz yok. Kupon Simülasyonu’nda kupon oluşturup “Hesapla” ya da “Simüle et” deyin; analiz burada görünür.', 'You have no coupon for this race. Create a coupon in Coupon Simulation and press “Calculate” or “Simulate”; the analysis appears here.')}</p>}
      {coupon && spec && (
        <div className="flex flex-col gap-1">
          <div><b>{betName(spec.id, language, spec.tr)}</b> {L('kuponunuz', 'coupon')} · {coupon.selections.map((x) => x.length).join('×')} {L('seçim', 'selections')}</div>
          {simHit != null && <div>{L('Bu tek sanal yarışta', 'In this single virtual race')}: {spec.legs > 1 ? L(`1. ayak ${simHit ? 'tuttu' : 'tutmadı'}`, `leg 1 ${simHit ? 'hit' : 'missed'}`) : simHit ? L('kupon tuttu', 'the coupon hit') : L('kupon tutmadı', 'the coupon missed')} {L('(tek simülasyon, olasılık değil).', '(a single simulation, not a probability).')}</div>}
          {!res && <div>{L('Olasılık hesaplanıyor…', 'Calculating the probability…')}</div>}
          {res?.ok && <div data-testid="result-analysis-prob" className="text-base">{L('Tahmini kupon isabet olasılığı', 'Estimated coupon hit probability')}: <b className="text-indigo-700 text-lg">{pc(pct(res.prob))}</b> <span className="text-xs font-medium text-indigo-800">({L('%95 aralık', '95% interval')} {pc(pct(res.ciLow))}–{pc(pct(res.ciHigh))}, {res.sims.toLocaleString(loc)} {L('simülasyon', 'simulations')} · {res.combinations} {L('kombinasyon', 'combinations')} · {Number(res.costTL).toLocaleString(loc)} TL)</span></div>}
          {res && !res.ok && <div className="text-rose-700">{errTr(res.error, language)}</div>}
        </div>
      )}
      <div data-testid="order-coupon" className="mt-4 pt-3 border-t border-indigo-200 flex flex-col gap-2">
        <div className="font-black">{L('Bu sanal sıralamayı kupona aktar', 'Send this virtual order to the coupon')}</div>
        <div className="flex flex-wrap items-center gap-2">
          <select data-testid="order-bet" aria-label={L('Bahis türü', 'Bet type')} value={bbt} onChange={(e) => setBbt(e.target.value as BetType)} className="rounded-lg border border-indigo-300 bg-white text-indigo-950 text-xs font-bold px-2 py-1.5 dark:bg-slate-700 dark:text-slate-100">
            {SINGLE_RACE_BETS.map((b) => <option key={b} value={b}>{betName(b, language, BET_SPECS[b].tr)} · {BET_SPECS[b].unitTL.toLocaleString(loc)} TL</option>)}
          </select>
          <button data-testid="order-to-coupon" onClick={toCoupon} disabled={!raceId || !preview} className={`px-4 py-2 rounded-lg text-sm font-black ${!raceId || !preview ? 'bg-slate-200 text-slate-700 border-2 border-dashed border-slate-400 cursor-not-allowed' : 'bg-emerald-700 text-white hover:bg-emerald-800'}`}>{L('Kupona aktar →', 'Send to coupon →')}</button>
        </div>
        {preview ? <div data-testid="order-preview" className="text-xs">{L('Kupona yazılacak', 'Will be written to the coupon')}: <b>{BET_SPECS[bbt].ordered ? preview.map((x, i) => `${i + 1}. ${nm(x[0])}`).join(' → ') : preview[0].map(nm).join(' + ')}</b></div>
          : <div data-testid="order-preview" className="text-xs text-rose-800">{L('Bu bahis için sanal sıralamada yeterli at yok.', 'There are not enough horses in the virtual order for this bet.')}</div>}
        <div className="text-[11px] text-indigo-900">{L('Kupon Simülasyonu sekmesi açılır; atlar seçili gelir ve isabet olasılığı otomatik hesaplanır.', 'The Coupon Simulation tab opens; the horses come preselected and the hit probability is calculated automatically.')}</div>
      </div>
    </div>
  );
}
