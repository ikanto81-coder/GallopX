import { useMemo } from 'react';
import type { Horse } from '../types';
import VB from '../data/value-backtest.json';
import { valuePicks, fieldBucket, rankByEV, valuePickAllowed, type BetEV } from '../lib/value-pick';
import { FOREIGN_NO_PICK_TR, FOREIGN_NOTE_TR } from '../lib/track-list';
import { BET_SPECS, SINGLE_RACE_BETS, simulateCoupon, couponFromOrder, type BetType } from '../lib/coupon-prob';
import { transferToSimulator } from '../lib/coupon-store';

const RISK = 'Risk notu: Bunlar geçmiş verilere dayalı tahminlerdir, kazanç garantisi yoktur. Kaybetmeyi göze alamayacağınız parayla oynamayın.';
const f1 = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? null : x.toLocaleString('tr-TR', { maximumFractionDigits: d, minimumFractionDigits: d }));
const Dash = ({ why }: { why: string }) => <span>— <span className="text-[10px] text-gray-500">({why})</span></span>;
const live = (horses: Horse[]) => horses.filter((h) => !h.scratched);

/** Average REAL dividend for a bet type in this field size (from backtest data); ganyan uses the horse's own ganyan when present. */
export function avgPayoutFor(bt: string, runners: number): { v: number | null; why?: string } {
  const b = fieldBucket(VB.fieldStats as any[], runners) as any;
  if (!b) return { v: null, why: 'bu katılımcı sayısı için veri yok' };
  const d = b.dividends?.[bt];
  if (!d) return { v: null, why: 'bu tür için gerçek ikramiye verisi yok' };
  return { v: d.mean };
}

export function ValueAnalysis({ raceId, horses, betType, res, sel, country }: { raceId?: string; horses: Horse[]; betType?: string; res?: any; sel?: string[][]; country?: string }) {
  const hs = live(horses); const n = hs.length;
  const vp = useMemo(() => valuePicks(hs.map((h) => ({ odds: h.liveOdds ?? null, agf: h.agf ?? null, weight: h.weight ?? null, age: h.age ?? null })), VB.weights.live, VB.edge.live), [hs.map((h) => `${h.id}:${h.liveOdds}:${h.agf}`).join(',')]);
  const order = useMemo(() => hs.map((h, i) => [vp.probs[i], h.id] as [number, string]).sort((a, b) => b[0] - a[0]).map((x) => x[1]), [vp]);
  const nm = (id: string) => { const h = hs.find((x) => x.id === id); return h ? `${h.programNo ? h.programNo + ' ' : ''}${h.name}` : id; };
  const bucket = fieldBucket(VB.fieldStats as any[], n) as any;
  const ranked: BetEV[] = useMemo(() => {
    if (n < 2) return [];
    const leg = { ids: hs.map((h) => h.id), probs: vp.probs };
    const rows: BetEV[] = SINGLE_RACE_BETS.map((bt) => {
      const sel = couponFromOrder(bt, order); if (!sel) return { betType: bt, hitProb: null, avgPayout: null, cost: 1, ev: null, reason: 'yeterli at yok' };
      const p = simulateCoupon({ betType: bt, sel }, [leg], 4000, 777).prob;
      const top = hs.find((h) => h.id === order[0]);
      const pay = bt === 'ganyan' && top?.liveOdds ? { v: top.liveOdds } : avgPayoutFor(bt, n);
      return { betType: bt, hitProb: p, avgPayout: pay.v, cost: 1, ev: null, reason: pay.why };
    });
    rows.push({ betType: 'g6', hitProb: null, avgPayout: null, cost: 1, ev: null, reason: "6'lı ganyan çok ayaklı; tek koşu modeliyle hesaplanmıyor" });
    return rankByEV(rows);
  }, [vp, n]);
  const best = ranked.find((r) => r.ev != null);
  const approved: string[] = (VB.easy as any).approvedTypes || [];
  const easyBet = vp.picks[0] && approved.length ? approved[0] : null;
  const easyEv = vp.picks[0] ? vp.picks[0].ev - 1 : null;
  const hitP = res?.ok ? res.prob as number : null;
  const pay = betType ? (betType === 'ganyan' && res?.ok && sel?.[0]?.length === 1 && hs.find((h) => h.id === sel[0][0])?.liveOdds ? { v: hs.find((h) => h.id === sel[0][0])!.liveOdds! } : avgPayoutFor(betType, n)) : { v: null, why: 'bahis türü yok' };
  const units = res?.ok ? Number(res.combinations) || 1 : 1;
  const evCoupon = hitP != null && pay.v != null ? hitP * pay.v - units : null;
  const E = VB.easy.test as any; const T = (VB.backtest.test.live.bets as any);
  const label = (b: string) => (BET_SPECS as any)[b]?.tr || (b === 'g6' ? "6'lı Ganyan" : b);
  const allowed = valuePickAllowed(country, VB as any);
  if (!allowed) return (
    <div data-testid="value-analysis" className="flex flex-col gap-3">
      <div data-testid="easy-pick-off" className="rounded-2xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900"><b>Kolay öneri / Değerli Sürpriz</b><div className="text-xs mt-1">{FOREIGN_NO_PICK_TR}. <span className="text-sky-700 font-bold">{FOREIGN_NOTE_TR}</span></div><p className="text-[10px] text-amber-800 font-bold mt-1">{RISK}</p></div>
    </div>
  );
  return (
    <div data-testid="value-analysis" className="flex flex-col gap-3">
      {/* Değerli Sürpriz */}
      <div data-testid="value-surprise" className="rounded-2xl border border-fuchsia-300 bg-fuchsia-50 p-3 text-sm text-fuchsia-950 flex flex-col gap-1">
        <b>Değerli Sürpriz (model ihtimali × ganyan &gt; 1)</b>
        {vp.picks.length === 0 && <div data-testid="value-none" className="text-xs">{vp.reason}</div>}
        {vp.picks.slice(0, 2).map((p) => { const h = hs[p.idx]; return (
          <div key={h.id} data-testid="value-pick" className="text-xs flex flex-wrap items-center gap-2">
            <span><b>{nm(h.id)}</b> · kazanma %{f1(p.pWin * 100)} · ilk {n <= 7 ? 2 : 3} %{f1(p.pPlace * 100)} · ganyan {f1(p.odds, 2)} · beklenen değer {f1(p.ev, 2)}×</span>
            {(['plase', 'ganyan'] as BetType[]).map((b) => <button key={b} data-testid={`value-apply-${b}`} onClick={() => raceId && transferToSimulator({ betType: b, raceIds: [raceId], selections: [[h.id]] })} className="px-2 py-1 rounded bg-fuchsia-600 text-white font-black">Uygula: {BET_SPECS[b].tr}</button>)}
            {order[0] !== h.id && <button data-testid="value-apply-ikili" onClick={() => raceId && transferToSimulator({ betType: 'ikili', raceIds: [raceId], selections: [[h.id, order[0]]] })} className="px-2 py-1 rounded bg-fuchsia-600 text-white font-black">Uygula: İkili (+ favori)</button>}
          </div>); })}
        <div className="text-[11px] text-fuchsia-900/80">Geçmiş test ({VB.period.test}, {VB.races.test} koşu): ganyan {T.ganyan.bets} bahis, isabet %{T.ganyan.hitPct}, ROI %{T.ganyan.roiPct}; plase isabet %{T.plase.hitPct}, ROI %{T.plase.roiPct}. Örnek çok küçük ve oranlar kapanış değeri → kanıt değildir.</div>
      </div>
      {/* Kolay öneri */}
      <div data-testid="easy-pick" className="rounded-2xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900 flex flex-col gap-1">
        <b>Kolay öneri</b>
        {easyBet && easyEv != null && easyEv > 0 ? (
          <div data-testid="easy-pick-on" className="text-xs">{label(easyBet)} · {nm(hs[vp.picks[0].idx].id)} · 1 birim. <button onClick={() => raceId && transferToSimulator({ betType: easyBet as BetType, raceIds: [raceId], selections: [[hs[vp.picks[0].idx].id]] })} className="ml-1 px-2 py-1 rounded bg-slate-700 text-white font-black">Uygula</button></div>
        ) : (
          <div data-testid="easy-pick-off" className="text-xs"><b>Bu koşuda oynamayı önermiyoruz.</b> {approved.length ? 'Bu koşuda pozitif beklenen değerli at yok.' : `Hiçbir bahis türü geçmiş testte güvenilir biçimde kâr göstermedi (${VB.easy.approvalRuleTr})`} Aynı strateji testte: {E.races} bahis, isabet %{E.hitPct ?? '—'}, ROI %{E.roiPct ?? '—'}, en uzun kayıp serisi {E.longestLosingStreak} ({E.period}).</div>
        )}
      </div>
      {/* Analiz bilgisi */}
      {res?.ok && (
        <div data-testid="analysis-info" className="rounded-2xl border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-950 flex flex-col gap-1">
          <b className="text-sm">Analiz bilgisi</b>
          <div data-testid="ai-random">Rastgele bir atın kazanma şansı ({n} at): {n ? <b>%{f1(100 / n)}</b> : <Dash why="at listesi yok" />}</div>
          <div data-testid="ai-fav">Favorinin gerçek kazanma oranı (bu büyüklükte koşular): {bucket?.favWinPct != null ? <b>%{f1(bucket.favWinPct)} <span className="font-normal">({bucket.races} koşu)</span></b> : <Dash why="bu katılımcı sayısı için veri yok" />}</div>
          <div data-testid="ai-hit">Bu kuponun model isabet olasılığı: <b>%{f1(hitP! * 100)}</b></div>
          <div data-testid="ai-pay">Ortalama gerçek ikramiye (1 birim): {pay.v != null ? <b>{f1(pay.v, 2)} ₺</b> : <Dash why={pay.why || 'veri yok'} />}</div>
          <div data-testid="ai-ev">Beklenen kâr/zarar (isabet × ikramiye − {units} birim): {evCoupon != null ? <b className={evCoupon > 0 ? 'text-emerald-700' : 'text-rose-700'}>{f1(evCoupon, 2)} birim</b> : <Dash why={pay.why || 'veri yok'} />}</div>
          <div data-testid="ai-ranking" className="mt-1">
            <div className="font-black">Bahis türü karşılaştırması (beklenen kâr = isabet × ort. ikramiye − maliyet; en olası sıralamayla, 1 kombinasyon)</div>
            {best && <div data-testid="ai-best" className="text-emerald-800">Önerilen bahis türü: <b>{label(best.betType)}</b> · isabet %{f1(best.hitProb! * 100)} · beklenen kazanç {f1(best.ev, 2)} birim{best.ev! <= 0 ? ' (negatif: bu koşuda hiçbir tür kâr beklentisi göstermiyor)' : ''}</div>}
            <table className="w-full text-left"><tbody>{ranked.map((r) => (
              <tr key={r.betType} data-testid="ai-rank-row"><td>{label(r.betType)}</td><td>{r.hitProb != null ? `%${f1(r.hitProb * 100)}` : '—'}</td><td>{r.avgPayout != null ? `${f1(r.avgPayout, 2)} ₺` : '—'}</td><td>{r.ev != null ? `${f1(r.ev, 2)}` : <Dash why={r.reason || 'veri yok'} />}</td></tr>))}</tbody></table>
          </div>
          <p className="mt-1">Çok atlı koşularda %25 ve üzeri isabet aslında yüksektir (14 atta rastgele şans ~%7). Asıl önemli olan isabet ile ikramiyenin birlikte kâr bırakıp bırakmadığıdır: sık tutan ama az ödeyen kupon da, nadir tutan ama çok ödeyen kupon da uzun vadede zarar ettirebilir.</p>
          <p className="text-[10px] text-gray-600">İkramiye ortalamaları {VB.period.all} arası {VB.races.all} gerçek TJK koşusunun tüm sonuçlarından alınır, seçtiğiniz atlara özel değildir. {VB.caveatTr}</p>
          <p className="text-[10px] text-amber-800 font-bold">{RISK}</p>
        </div>
      )}
    </div>
  );
}
