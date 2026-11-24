import { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { couponForRace, transferToSimulator, saveColliderOrder, type StoredCoupon } from '../lib/coupon-store';
import { hitsSingle, BET_SPECS, couponFromOrder, SINGLE_RACE_BETS, type BetType } from '../lib/coupon-prob';
import { requestCouponProb, errTr, pct, LABEL } from './CouponProbability';

/** 'Sonuç analizi': after a race simulation, the user's coupon hit probability (MC, same engine, tier rules). */
export function ResultAnalysis({ raceId, simOrder, names }: { raceId?: string; simOrder: string[]; names?: Record<string, string> }) {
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
        <h4 className="font-black flex items-center gap-2"><Calculator size={16} className="text-indigo-500" /> Sonuç analizi</h4>
        <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">{LABEL}</span>
      </div>
      {!coupon && <p className="text-indigo-800">Bu koşu için kuponunuz yok. Kupon Simülasyonu’nda kupon oluşturup “Hesapla” ya da “Simüle et” deyin; analiz burada görünür.</p>}
      {coupon && spec && (
        <div className="flex flex-col gap-1">
          <div><b>{spec.tr}</b> kuponunuz · {coupon.selections.map((x) => x.length).join('×')} seçim</div>
          {simHit != null && <div>Bu tek sanal yarışta: {spec.legs > 1 ? `1. ayak ${simHit ? 'tuttu' : 'tutmadı'}` : simHit ? 'kupon tuttu' : 'kupon tutmadı'} (tek simülasyon, olasılık değil).</div>}
          {!res && <div>Olasılık hesaplanıyor…</div>}
          {res?.ok && <div data-testid="result-analysis-prob" className="text-base">Tahmini kupon isabet olasılığı: <b className="text-indigo-700 text-lg">%{pct(res.prob)}</b> <span className="text-xs font-medium text-indigo-800">(%95 aralık %{pct(res.ciLow)}–%{pct(res.ciHigh)}, {res.sims.toLocaleString('tr-TR')} simülasyon · {res.combinations} kombinasyon · {Number(res.costTL).toLocaleString('tr-TR')} TL)</span></div>}
          {res && !res.ok && <div className="text-rose-700">{errTr(res.error)}</div>}
        </div>
      )}
      <div data-testid="order-coupon" className="mt-4 pt-3 border-t border-indigo-200 flex flex-col gap-2">
        <div className="font-black">Bu sanal sıralamayı kupona aktar</div>
        <div className="flex flex-wrap items-center gap-2">
          <select data-testid="order-bet" aria-label="Bahis türü" value={bbt} onChange={(e) => setBbt(e.target.value as BetType)} className="rounded-lg border border-indigo-300 bg-white text-indigo-950 text-xs font-bold px-2 py-1.5 dark:bg-slate-700 dark:text-slate-100">
            {SINGLE_RACE_BETS.map((b) => <option key={b} value={b}>{BET_SPECS[b].tr} · {BET_SPECS[b].unitTL.toLocaleString('tr-TR')} TL</option>)}
          </select>
          <button data-testid="order-to-coupon" onClick={toCoupon} disabled={!raceId || !preview} className={`px-4 py-2 rounded-lg text-sm font-black ${!raceId || !preview ? 'bg-slate-200 text-slate-700 border-2 border-dashed border-slate-400 cursor-not-allowed' : 'bg-emerald-700 text-white hover:bg-emerald-800'}`}>Kupona aktar →</button>
        </div>
        {preview ? <div data-testid="order-preview" className="text-xs">Kupona yazılacak: <b>{BET_SPECS[bbt].ordered ? preview.map((x, i) => `${i + 1}. ${nm(x[0])}`).join(' → ') : preview[0].map(nm).join(' + ')}</b></div>
          : <div data-testid="order-preview" className="text-xs text-rose-800">Bu bahis için sanal sıralamada yeterli at yok.</div>}
        <div className="text-[11px] text-indigo-900">Kupon Simülasyonu sekmesi açılır; atlar seçili gelir ve isabet olasılığı otomatik hesaplanır.</div>
      </div>
    </div>
  );
}
