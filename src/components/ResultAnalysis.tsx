import { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';
import { couponForRace, transferToSimulator, saveColliderOrder, type StoredCoupon } from '../lib/coupon-store';
import { hitsSingle, BET_SPECS, couponFromOrder, SINGLE_RACE_BETS, altBetCandidates, pickBestAlternative, betAvailable, altSuggestionText, type BetType } from '../lib/coupon-prob';
import { requestCouponProb, errTr, pct, LABEL } from './CouponProbability';

/** 'Sonuç analizi': after a race simulation, the user's coupon hit probability (MC, same engine, tier rules). */
export function ResultAnalysis({ raceId, simOrder }: { raceId?: string; simOrder: string[] }) {
  const [coupon, setCoupon] = useState<StoredCoupon | null>(() => couponForRace(raceId));
  const [res, setRes] = useState<any>(null);
  useEffect(() => { const f = () => setCoupon(couponForRace(raceId)); f(); window.addEventListener('gx-coupon', f); return () => window.removeEventListener('gx-coupon', f); }, [raceId]);
  useEffect(() => { setRes(null); if (!coupon) return; let off = false; requestCouponProb(coupon).then((j) => { if (!off) setRes(j); }); return () => { off = true; }; }, [coupon]);
  useEffect(() => { saveColliderOrder(raceId, simOrder); }, [raceId, simOrder.join(',')]);
  const [bbt, setBbt] = useState<BetType>('sirali_ikili');
  const [built, setBuilt] = useState<any>(null);
  useEffect(() => { setBuilt(null); }, [simOrder.join(','), bbt]);
  const build = async () => {
    const sel = couponFromOrder(bbt, simOrder); if (!sel || !raceId) return;
    setBuilt({ loading: true });
    const j = await requestCouponProb({ betType: bbt, raceIds: [raceId], selections: sel });
    setBuilt({ ...j, sel });
  };
  // higher-probability alternative (real MC via the server; server enforces tier → 403 types are dropped)
  const [alt, setAlt] = useState<any>(null);
  useEffect(() => {
    setAlt(null); if (!built?.ok || !raceId) return; let off = false;
    (async () => {
      const cands = altBetCandidates(bbt, true).filter((b) => betAvailable(b, simOrder.length, 1)).map((b) => ({ b, s: couponFromOrder(b, simOrder) })).filter((x) => x.s) as { b: BetType; s: string[][] }[];
      const rs = await Promise.all(cands.map(async (c) => { const j = await requestCouponProb({ betType: c.b, raceIds: [raceId], selections: c.s }); return j?.ok ? { ...j, b: c.b, s: c.s } : null; }));
      if (!off) setAlt(pickBestAlternative(built.prob, rs));
    })();
    return () => { off = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built?.ok, built?.prob, bbt, raceId]);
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
      <div data-testid="order-coupon" className="mt-4 pt-3 border-t border-indigo-200 flex flex-col gap-2">
        <div className="font-black">Bu sıralamayla kupon yap</div>
        <div className="flex flex-wrap items-center gap-2">
          <select data-testid="order-bet" value={bbt} onChange={(e) => setBbt(e.target.value as BetType)} className="rounded-lg border border-indigo-300 bg-white text-indigo-950 text-xs font-bold px-2 py-1.5 dark:bg-slate-700 dark:text-slate-100">
            {SINGLE_RACE_BETS.map((b) => <option key={b} value={b}>{BET_SPECS[b].tr} · {BET_SPECS[b].unitTL.toLocaleString('tr-TR')} TL</option>)}
          </select>
          <button data-testid="order-build" onClick={build} disabled={!raceId || simOrder.length < 2} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-black disabled:opacity-50">Bu sıralamayla kupon yap</button>
          <button data-testid="order-to-coupon" onClick={() => { const sel = couponFromOrder(bbt, simOrder); if (sel && raceId) transferToSimulator({ betType: bbt, raceIds: [raceId], selections: sel }, { auto: false }); }} disabled={!raceId || !couponFromOrder(bbt, simOrder)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-black disabled:opacity-50">Sıralamayı kupona aktar →</button>
        </div>
        <div className="text-[11px] text-indigo-800/80">Sanal bitiş sırası seçtiğiniz bahis türüne göre kupona yazılır; Kupon Simülasyonu'nda kontrol edip “Olasılığı hesapla” ile onaylayın.</div>
        {built?.loading && <div>Hesaplanıyor…</div>}
        {built && !built.loading && built.ok && (
          <div data-testid="order-result" className="flex flex-col gap-1">
            <div>Sanal sıralama: <b>{built.sel.map((x: string[]) => x.length).join('-')}</b> · {BET_SPECS[bbt].tr} · {built.combinations} kombinasyon · <b>{Number(built.costTL).toLocaleString('tr-TR')} TL</b></div>
            <div>Tahmini isabet olasılığı: <b className="text-indigo-700 text-base">%{pct(built.prob)}</b> <span className="text-xs font-medium text-indigo-800">(%95 aralık %{pct(built.ciLow)}–%{pct(built.ciHigh)}, {built.sims.toLocaleString('tr-TR')} simülasyon)</span></div>
            <button data-testid="order-transfer" onClick={() => transferToSimulator({ betType: bbt, raceIds: [raceId!], selections: built.sel })} className="self-start px-3 py-1.5 rounded-lg border border-indigo-400 text-indigo-800 text-xs font-black bg-white dark:bg-slate-700 dark:text-slate-100">Kupon simülatörüne aktar →</button>
            {alt && (
              <div data-testid="collider-alt" className="mt-1 rounded-xl border border-emerald-300 bg-emerald-100 p-2 text-xs text-emerald-950 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 flex-wrap"><b data-testid="collider-alt-text">{altSuggestionText(alt.b, alt.prob)}</b><span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">{LABEL}</span></div>
                <div>%95 aralık %{pct(alt.ciLow)}–%{pct(alt.ciHigh)} · {alt.combinations} kombinasyon · {Number(alt.costTL).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TL</div>
                <div><button data-testid="collider-alt-apply" onClick={() => transferToSimulator({ betType: alt.b, raceIds: [raceId!], selections: alt.s })} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-black">Uygula</button></div>
              </div>
            )}
          </div>
        )}
        {built && !built.loading && !built.ok && <div className="text-rose-700">{errTr(built.error)}</div>}
      </div>
    </div>
  );
}
