import { useMemo } from 'react';
import type { Horse } from '../types';
import VB from '../data/value-backtest.json';
import { valuePicks, fieldBucket, rankByEV, valuePickAllowed, type BetEV } from '../lib/value-pick';
import { FOREIGN_NO_PICK_TR, FOREIGN_NOTE_TR } from '../lib/track-list';
import { BET_SPECS, SINGLE_RACE_BETS, simulateCoupon, couponFromOrder, recommendBetType, type BetType } from '../lib/coupon-prob';
import { transferToSimulator } from '../lib/coupon-store';
import { useLanguage } from '../context/LanguageContext';
import { betName, whyL } from '../i18n/values';

const RISK = 'Risk notu: Bunlar geçmiş verilere dayalı tahminlerdir, kazanç garantisi yoktur. Kaybetmeyi göze alamayacağınız parayla oynamayın.';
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
  const { language, L, pc } = useLanguage();
  const loc = language === 'tr' ? 'tr-TR' : 'en-US';
  const f1 = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? null : x.toLocaleString(loc, { maximumFractionDigits: d, minimumFractionDigits: d }));
  const Dash = ({ why }: { why: string }) => <span>— <span className="text-[10px] text-gray-500">({whyL(why, language)})</span></span>;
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
  const hitP = res?.ok ? res.prob as number : null;
  const pay = betType ? (betType === 'ganyan' && res?.ok && sel?.[0]?.length === 1 && hs.find((h) => h.id === sel[0][0])?.liveOdds ? { v: hs.find((h) => h.id === sel[0][0])!.liveOdds! } : avgPayoutFor(betType, n)) : { v: null, why: 'bahis türü yok' };
  const units = res?.ok ? Number(res.combinations) || 1 : 1;
  const evCoupon = hitP != null && pay.v != null ? hitP * pay.v - units : null;
  /** Only a genuinely better, related bet type is recommended (rule: recommendBetType in coupon-prob.ts). */
  const best = recommendBetType(betType, hitP, evCoupon, ranked);
  const T = (VB.backtest.test.live.bets as any);
  const label = (b: string) => betName(b, language, (BET_SPECS as any)[b]?.tr || (b === 'g6' ? "6'lı Ganyan" : b));
  const riskL = L(RISK, 'Risk note: These are estimates based on past data; there is no guarantee of winnings. Do not play with money you cannot afford to lose.');
  const allowed = valuePickAllowed(country, VB as any);
  if (!allowed) return (
    <div data-testid="value-analysis" className="flex flex-col gap-3">
      <div data-testid="easy-pick-off" className="rounded-2xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900"><b>{L('Değerli Sürpriz', 'Value Surprise')}</b><div className="text-xs mt-1">{whyL(FOREIGN_NO_PICK_TR, language)}. <span className="text-sky-700 font-bold">{whyL(FOREIGN_NOTE_TR, language)}</span></div><p className="text-[10px] text-amber-800 font-bold mt-1">{riskL}</p></div>
    </div>
  );
  return (
    <div data-testid="value-analysis" className="flex flex-col gap-3">
      {/* Değerli Sürpriz */}
      <div data-testid="value-surprise" className="rounded-2xl border border-fuchsia-300 bg-fuchsia-50 p-3 text-sm text-fuchsia-950 flex flex-col gap-1">
        <b>{L('Değerli Sürpriz (model ihtimali × ganyan &gt; 1)', 'Value Surprise (model probability × win odds &gt; 1)')}</b>
        {vp.picks.length === 0 && <div data-testid="value-none" className="text-xs">{whyL(vp.reason, language)}</div>}
        {vp.picks.slice(0, 2).map((p) => { const h = hs[p.idx]; return (
          <div key={h.id} data-testid="value-pick" className="text-xs flex flex-wrap items-center gap-2">
            <span><b>{nm(h.id)}</b> · {L('kazanma', 'win')} {pc(f1(p.pWin * 100))} · {L('ilk', 'top')} {n <= 7 ? 2 : 3} {pc(f1(p.pPlace * 100))} · {L('ganyan', 'win odds')} {f1(p.odds, 2)} · {L('beklenen değer', 'expected value')} {f1(p.ev, 2)}×</span>
            {(['plase', 'ganyan'] as BetType[]).map((b) => <button key={b} data-testid={`value-apply-${b}`} onClick={() => raceId && transferToSimulator({ betType: b, raceIds: [raceId], selections: [[h.id]] })} className="px-2 py-1 rounded bg-fuchsia-600 text-white font-black">{L('Uygula', 'Apply')}: {betName(b, language, BET_SPECS[b].tr)}</button>)}
            {order[0] !== h.id && <button data-testid="value-apply-ikili" onClick={() => raceId && transferToSimulator({ betType: 'ikili', raceIds: [raceId], selections: [[h.id, order[0]]] })} className="px-2 py-1 rounded bg-fuchsia-600 text-white font-black">{L('Uygula: İkili (+ favori)', 'Apply: Quinella (+ favourite)')}</button>}
          </div>); })}
        <div className="text-[11px] text-fuchsia-900/80">{L('Geçmiş test', 'Past test')} ({VB.period.test}, {VB.races.test} {L('koşu', 'races')}): {L('ganyan', 'win')} {T.ganyan.bets} {L('bahis', 'bets')}, {L('isabet', 'hit rate')} {pc(T.ganyan.hitPct)}, ROI {pc(T.ganyan.roiPct)}; {L('plase isabet', 'place hit rate')} {pc(T.plase.hitPct)}, ROI {pc(T.plase.roiPct)}. {L('Örnek çok küçük ve oranlar kapanış değeri → kanıt değildir.', 'The sample is very small and the odds are closing values → this is not proof.')}</div>
      </div>
      {/* Analiz bilgisi */}
      {res?.ok && (
        <div data-testid="analysis-info" className="rounded-2xl border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-950 flex flex-col gap-1">
          <b className="text-sm">{L('Analiz bilgisi', 'Analysis info')}</b>
          <div data-testid="ai-hit">{L('Bu kuponun isabet olasılığı', 'Hit probability of this coupon')}: <b>{pc(f1(hitP! * 100))}</b></div>
          <div data-testid="ai-ev">{L('Beklenen kâr/zarar', 'Expected profit/loss')} ({units} {L('birim', 'units')}): {evCoupon != null ? <b className={evCoupon > 0 ? 'text-emerald-700' : 'text-rose-700'}>{f1(evCoupon, 2)} {L('birim', 'units')}</b> : <Dash why={pay.why || 'veri yok'} />}</div>
          {best && <div data-testid="ai-best" className="text-emerald-800">{L('Önerilen bahis türü', 'Recommended bet type')}: <b>{label(best.betType)}</b> · {L('isabet', 'hit rate')} {pc(f1(best.hitProb! * 100))} ({L('şu anki kupon', 'current coupon')} {pc(f1(hitP! * 100))}){best.ev != null ? ` · ${L('beklenen kâr', 'expected profit')} ${f1(best.ev, 2)} ${L('birim', 'units')}` : ''}</div>}
          <details data-testid="ai-details" className="mt-1">
          <summary className="font-bold cursor-pointer">{L('Ayrıntılar', 'Details')}</summary>
          <div data-testid="ai-random">{L('Rastgele bir atın kazanma şansı', 'Chance of a random horse winning')} ({n} {L('at', 'horses')}): {n ? <b>{pc(f1(100 / n))}</b> : <Dash why="at listesi yok" />}</div>
          <div data-testid="ai-fav">{L('Favorinin gerçek kazanma oranı (bu büyüklükte koşular)', 'Actual win rate of the favourite (races of this size)')}: {bucket?.favWinPct != null ? <b>{pc(f1(bucket.favWinPct))} <span className="font-normal">({bucket.races} {L('koşu', 'races')})</span></b> : <Dash why="bu katılımcı sayısı için veri yok" />}</div>
          <div data-testid="ai-pay">{L('Ortalama gerçek ikramiye (1 birim)', 'Average real payout (1 unit)')}: {pay.v != null ? <b>{f1(pay.v, 2)} ₺</b> : <Dash why={pay.why || 'veri yok'} />}</div>
          <div data-testid="ai-ranking" className="mt-1">
            <div className="font-black">{L('Bahis türü karşılaştırması (beklenen kâr = isabet × ort. ikramiye − maliyet; en olası sıralamayla, 1 kombinasyon)', 'Bet type comparison (expected profit = hit rate × avg. payout − cost; with the most likely order, 1 combination)')}</div>
            <table className="w-full text-left"><tbody>{ranked.map((r) => (
              <tr key={r.betType} data-testid="ai-rank-row"><td>{label(r.betType)}</td><td>{r.hitProb != null ? pc(f1(r.hitProb * 100)) : '—'}</td><td>{r.avgPayout != null ? `${f1(r.avgPayout, 2)} ₺` : '—'}</td><td>{r.ev != null ? `${f1(r.ev, 2)}` : <Dash why={r.reason || 'veri yok'} />}</td></tr>))}</tbody></table>
          </div>
          <p className="mt-1">{L('Çok atlı koşularda %25 ve üzeri isabet aslında yüksektir (14 atta rastgele şans ~%7). Asıl önemli olan isabet ile ikramiyenin birlikte kâr bırakıp bırakmadığıdır: sık tutan ama az ödeyen kupon da, nadir tutan ama çok ödeyen kupon da uzun vadede zarar ettirebilir.', 'In large fields a hit rate of 25% or more is actually high (random chance with 14 horses is about 7%). What matters is whether hit rate and payout together leave a profit: a coupon that hits often but pays little, or one that hits rarely but pays a lot, can both lose money in the long run.')}</p>
          <p className="text-[10px] text-gray-600">{L('İkramiye ortalamaları', 'Payout averages are taken from')} {VB.period.all} {L('arası', 'covering')} {VB.races.all} {L('gerçek TJK koşusunun tüm sonuçlarından alınır, seçtiğiniz atlara özel değildir.', 'real TJK races; they are not specific to the horses you chose.')} {language === 'tr' ? VB.caveatTr : ''}</p>
          </details>
          <p className="text-[10px] text-amber-800 font-bold">{riskL}</p>
        </div>
      )}
    </div>
  );
}
