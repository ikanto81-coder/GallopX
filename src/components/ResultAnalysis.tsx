import { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { couponForRace, type StoredCoupon } from '../lib/coupon-store';
import { hitsSingle, BET_SPECS, type BetType } from '../lib/coupon-prob';
import { requestCouponProb, errTr, pct, LABEL } from './CouponProbability';

/** 'Sonuç analizi': after a race simulation, the user's coupon hit probability (MC, same engine, tier rules). */
export function ResultAnalysis({ raceId, simOrder }: { raceId?: string; simOrder: string[] }) {
  const [coupon, setCoupon] = useState<StoredCoupon | null>(() => couponForRace(raceId));
  const [res, setRes] = useState<any>(null);
  useEffect(() => { const f = () => setCoupon(couponForRace(raceId)); f(); window.addEventListener('gx-coupon', f); return () => window.removeEventListener('gx-coupon', f); }, [raceId]);
  useEffect(() => { setRes(null); if (!coupon) return; let off = false; requestCouponProb(coupon).then((j) => { if (!off) setRes(j); }); return () => { off = true; }; }, [coupon]);
  const spec = coupon ? BET_SPECS[coupon.betType as BetType] : null;
  const simHit = coupon && spec ? (spec.legs > 1 ? (coupon.selections[0] || []).includes(simOrder[0]) : hitsSingle(coupon.betType as BetType, coupon.selections, simOrder, simOrder.length)) : null;
  return (
    <div data-testid="result-analysis" className="mt-6 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h4 className="font-black flex items-center gap-2"><Calculator size={16} className="text-indigo-500" /> Sonuç analizi</h4>
        <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">{LABEL}</span>
      </div>
      {!coupon && <p className="text-indigo-800">Bu koşu için kuponunuz yok. Kupon Simülasyonu’nda kupon oluşturup “Olasılığı hesapla” ya da “Simüle et” deyin; analiz burada görünür.</p>}
      {coupon && spec && (
        <div className="flex flex-col gap-1">
          <div><b>{spec.tr}</b> kuponunuz · {coupon.selections.map((x) => x.length).join('×')} seçim</div>
          {simHit != null && <div>Bu tek sanal yarışta: {spec.legs > 1 ? `1. ayak ${simHit ? 'tuttu' : 'tutmadı'}` : simHit ? 'kupon tuttu' : 'kupon tutmadı'} (tek simülasyon, olasılık değil).</div>}
          {!res && <div>Olasılık hesaplanıyor…</div>}
          {res?.ok && <div data-testid="result-analysis-prob" className="text-base">Tahmini kupon isabet olasılığı: <b className="text-indigo-700 text-lg">%{pct(res.prob)}</b> <span className="text-xs font-medium text-indigo-800">(%95 aralık %{pct(res.ciLow)}–%{pct(res.ciHigh)}, {res.sims.toLocaleString('tr-TR')} simülasyon · {res.combinations} kombinasyon · {Number(res.costTL).toLocaleString('tr-TR')} TL)</span></div>}
          {res && !res.ok && <div className="text-rose-700">{errTr(res.error)}</div>}
        </div>
      )}
    </div>
  );
}
