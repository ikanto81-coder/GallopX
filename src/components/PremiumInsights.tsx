import { useEffect, useState } from 'react';
import AnalysisModePicker from './AnalysisModePicker';
import { MODES } from '../lib/analysis-modes';
import { useModePref, modeQuery } from '../lib/mode-store';
import { Crown, Lock, Loader2, Star } from 'lucide-react';
import { auth } from '../lib/firebase';
import { useLanguage } from '../context/LanguageContext';
import { motorLabel } from '../i18n/values';

const pct = (p: number) => (p >= 0.995 ? '>99' : p < 0.001 ? '<0.1' : (p * 100).toFixed(1));

async function premiumHeaders(): Promise<Record<string, string>> {
  const h: Record<string, string> = {};
  try {
    const t = localStorage.getItem('gallopx_admin_token');
    if (t) h['X-GallopX-Admin'] = t;
  } catch { /* ignore */ }
  try {
    const id = await auth.currentUser?.getIdToken();
    if (id) h.Authorization = `Bearer ${id}`;
  } catch { /* ignore */ }
  return h;
}

interface Props {
  raceId?: string;
  hippodromeId?: string;
  /** Track country code (TR, US, FR…). Hit-rate stats exist only for TR. */
  country?: string;
  onOpenSubscription?: () => void;
}

export function PremiumInsights({ raceId, hippodromeId, country = 'TR', onOpenSubscription }: Props) {
  const { t, L, language, pc } = useLanguage();
  const [state, setState] = useState<'loading' | 'locked' | 'ok' | 'error'>('loading');
  const [rows, setRows] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [budget, setBudget] = useState(100);
  const [coupon, setCoupon] = useState<any>(null);
  const [couponErr, setCouponErr] = useState<string | null>(null);
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [favErr, setFavErr] = useState<string | null>(null);
  const [alertsOk, setAlertsOk] = useState(false);
  const [pref, setPref] = useModePref();
  const engine = (pref.motor || MODES[pref.mode].engine) as string;
  const setEngine = (id: any) => setPref({ motor: id });
  const showRest = MODES[pref.mode].showRest, showComm = MODES[pref.mode].showCommentary;
  const [engines, setEngines] = useState<any>(null);
  const [meta, setMeta] = useState<any>(null);
  const [comment, setComment] = useState<any>(null);
  const [commentLoading, setCommentLoading] = useState(false);
  useEffect(() => { setComment(null); }, [raceId, pref.mode]);
  const loadComment = async () => {
    if (!raceId) return; setCommentLoading(true);
    try { const r = await fetch(`/api/premium/commentary/${encodeURIComponent(raceId)}?mode=${pref.mode}`, { headers: await premiumHeaders(), credentials: 'include' }); setComment(await r.json()); }
    catch { setComment({ ok: false, message: L('Yorum şu an kullanılamıyor', 'Commentary is not available right now'), label: L('Yapay zekâ yorumu, tahmin garantisi değildir', 'AI commentary, not a guarantee of the outcome') }); }
    finally { setCommentLoading(false); }
  };
  const foreign = String(country || 'TR').toUpperCase() !== 'TR';

  useEffect(() => {
    let off = false;
    (async () => {
      // Favourites/alerts are per Firebase user: an admin cookie session without a signed-in user has no uid, so don't ask (avoids a 403).
      if (!auth.currentUser) return;
      const r = await fetch('/api/alerts', { headers: await premiumHeaders(), credentials: 'include' });
      if (off || !r.ok) return;
      const j = await r.json();
      setAlertsOk(true);
      setFavs(new Set((j.favorites || []).map((f: any) => `${f.raceId}|${f.horseId}`)));
    })().catch(() => {});
    return () => { off = true; };
  }, [raceId]);

  const toggleFav = async (horseId: string) => {
    if (!raceId) return;
    setFavErr(null);
    const key = `${raceId}|${horseId}`;
    const on = favs.has(key);
    const h = { ...(await premiumHeaders()), 'Content-Type': 'application/json' };
    const r = on
      ? await fetch(`/api/alerts/favorites?horseId=${encodeURIComponent(horseId)}&raceId=${encodeURIComponent(raceId)}`, { method: 'DELETE', headers: h, credentials: 'include' })
      : await fetch('/api/alerts/favorites', { method: 'POST', headers: h, credentials: 'include', body: JSON.stringify({ horseId, raceId }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setFavErr(j.error === 'favorites_limit' ? t('alerts.limit') : t('premium.error')); return; }
    setFavs(new Set((j.favorites || []).map((f: any) => `${f.raceId}|${f.horseId}`)));
  };

  useEffect(() => {
    if (!raceId) return;
    let off = false;
    setState('loading');
    (async () => {
      const h = await premiumHeaders();
      const r = await fetch(`/api/premium/race/${encodeURIComponent(raceId)}?${modeQuery(pref)}`, { headers: h, credentials: 'include' });
      if (off) return;
      if (r.status === 401 || r.status === 403) return setState('locked');
      if (!r.ok) return setState('error');
      const j = await r.json();
      setRows(j.horses || []); setMeta(j);
      if (!engines) { const e = await fetch('/api/premium/engines', { headers: h, credentials: 'include' }); if (!off && e.ok) setEngines(await e.json()); }
      setState('ok');
      const s = await fetch('/api/premium/stats', { headers: h, credentials: 'include' });
      if (!off && s.ok) setStats((await s.json()).stats);
    })().catch(() => !off && setState('error'));
    return () => { off = true; };
  }, [raceId, pref.mode, pref.motor]);

  const runCoupon = async () => {
    setCouponErr(null);
    const h = await premiumHeaders();
    const r = await fetch(`/api/premium/altili?hippodromeId=${encodeURIComponent(hippodromeId || '')}&budget=${budget}`, { headers: h, credentials: 'include' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setCoupon(null); setCouponErr(j.error === 'not_enough_races' ? t('premium.coupon.notEnough') : t('premium.error')); return; }
    setCoupon(j);
  };

  if (!raceId) return null;

  if (state === 'locked') {
    return (
      <div data-testid="premium-locked" className="mb-6 p-5 rounded-3xl border border-amber-200 bg-amber-50/70 flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-black text-amber-800"><Lock size={16} /> {t('premium.locked.title')}</div>
          <p className="text-sm text-amber-900/80 mt-1 break-words">{t('premium.locked.desc')}</p>
        </div>
        {onOpenSubscription && (
          <button onClick={onOpenSubscription} className="shrink-0 px-4 py-2 rounded-xl bg-amber-500 text-white font-bold text-sm">{t('premium.locked.cta')}</button>
        )}
      </div>
    );
  }
  if (state === 'loading') return <div className="mb-6 p-5 rounded-3xl border border-gray-100 bg-white text-gray-400 flex items-center gap-2"><Loader2 className="animate-spin" size={16} /> {t('premium.loading')}</div>;
  if (state === 'error') return <div className="mb-6 p-5 rounded-3xl border border-red-100 bg-red-50 text-red-700 text-sm">{t('premium.error')}</div>;

  return (
    <div data-testid="premium-insights" className="mb-6 p-4 sm:p-5 rounded-3xl border border-indigo-100 bg-white shadow-sm">
      <div className="flex items-center gap-2 font-black text-gray-900 mb-1"><Crown size={16} className="text-amber-500" /> {t('premium.title')}</div>
      <p className="text-xs text-gray-500 mb-3 break-words">{t('premium.method')}</p>
      <div className="mb-3"><AnalysisModePicker tier="premium" /></div>
      {engines && (
        <div data-testid="engine-selector" className="mb-3">
          <div className="text-xs font-bold text-gray-700 mb-1">{L('Motor seçimi · ölçülen sonuçlar (TR, ayrılmış test günleri', 'Engine choice · measured results (TR, held-out test days')} {engines.backtest.period.test.replace(/(\d{4})(\d{2})(\d{2})/g, '$3.$2.$1')}, {engines.backtest.testRaces} {L('koşu)', 'races)')}</div>
          <div className="overflow-x-auto"><table className="w-full text-[11px] min-w-[420px]">
            <thead><tr className="text-gray-400 text-left"><th className="px-1"></th><th className="px-1">{L('Motor', 'Engine')}</th><th className="px-1 text-right">{L('1. tercih kazandı', '1st pick won')}</th><th className="px-1 text-right">{L('1. tercih ilk 3', '1st pick top 3')}</th><th className="px-1 text-right">log-loss ↓</th></tr></thead>
            <tbody>{engines.engines.map((e: any) => (
              <tr key={e.id} className={`border-t border-gray-50 cursor-pointer ${engine === e.id ? 'bg-indigo-50 text-indigo-900 font-bold' : ''}`} onClick={() => setEngine(e.id)} data-testid={`engine-${e.id}`}>
                <td className="px-1"><input type="radio" readOnly checked={engine === e.id} /></td><td className="px-1" title={e.desc}>{motorLabel(e.id, e.tr, language)}</td>
                <td className="px-1 text-right">{pc(e.measured.top1WinPct)}</td><td className="px-1 text-right">{pc(e.measured.top1InTop3Pct)}</td><td className="px-1 text-right">{e.measured.logLoss}</td>
              </tr>))}
              <tr className={`border-t border-gray-50 cursor-pointer ${engine === 'karma' ? 'bg-indigo-50 text-indigo-900 font-bold' : ''}`} onClick={() => setEngine('karma')} data-testid="engine-karma">
                <td className="px-1"><input type="radio" readOnly checked={engine === 'karma'} /></td><td className="px-1" title={L('İstatistik + AGF + Form ortalaması', 'Statistics + AGF + Form average')}>{L('Karma', 'Blend')}</td>
                <td className="px-1 text-right text-gray-400" colSpan={3}>{L('ölçülmedi (ayrı test yok)', 'not measured (no separate test)')}</td>
              </tr>
              <tr className="border-t border-gray-50 text-gray-400"><td></td><td className="px-1">{L('Rastgele (karşılaştırma)', 'Random (comparison)')}</td><td className="px-1 text-right">{pc(engines.backtest.engines.random.top1WinPct)}</td><td className="px-1 text-right">{pc(engines.backtest.engines.random.top1InTop3Pct)}</td><td className="px-1 text-right">{engines.backtest.engines.random.logLoss}</td></tr>
            </tbody></table></div>
          <p className="text-[11px] text-amber-700 mt-1 break-words">{language === 'tr' ? engines.backtest.caveatTr : ''} {L('Motorlar arasındaki farklar bu örnekte küçüktür.', 'The differences between engines are small in this sample.')}</p>
        </div>
      )}
      <div className="overflow-x-auto -mx-1">
        <table className="w-full text-sm min-w-[420px]">
          <thead><tr className="text-[10px] uppercase tracking-wider text-gray-400 text-left">
            <th className="px-1 py-1">#</th><th className="px-1">{t('premium.col.horse')}</th><th className="px-1">St</th>
            <th className="px-1 text-right">{t('premium.col.win')}</th><th className="px-1 text-right">{t('premium.col.top3')}</th>
            {showRest && <th className="px-1 text-right" title={L('Dinlenme / yük: son koşudan gün · son 30 günde koşu · mesafe değişimi', 'Rest / load: days since last race · races in the last 30 days · distance change')}>{L('Dinlenme', 'Rest')}</th>}
            {alertsOk && <th className="px-1 text-center" title={t('alerts.follow')}>★</th>}
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.horseId} data-testid="premium-row" className={`border-t border-gray-50 ${r.scratched ? 'opacity-40 line-through' : ''}`}>
                <td className="px-1 py-1 font-bold text-gray-500">{r.rank}</td>
                <td className="px-1 font-semibold text-gray-900">{r.programNo ? `${r.programNo}. ` : ''}{r.horseName}</td>
                <td className="px-1 text-gray-500">{r.gateNumber ?? '–'}</td>
                <td className="px-1 text-right font-bold text-indigo-700">{pc(pct(r.winProb))}</td>
                <td className="px-1 text-right text-gray-700">{pc(pct(r.top3Prob))}</td>
                {showRest && <td className="px-1 text-right text-[11px] text-gray-500" data-testid="rest-cell">{r.restLoad?.daysSinceLast != null ? `${r.restLoad.daysSinceLast}g · ${r.restLoad.runs30}k${r.restLoad.distanceChangeM ? ` · ${r.restLoad.distanceChangeM > 0 ? '+' : ''}${r.restLoad.distanceChangeM}m` : ''}` : '–'}</td>}
                {alertsOk && (
                  <td className="px-1 text-center">
                    <button data-testid="fav-toggle" aria-label={t('alerts.follow')} title={t('alerts.follow')} onClick={() => toggleFav(r.horseId)} disabled={r.scratched}>
                      <Star size={14} className={favs.has(`${raceId}|${r.horseId}`) ? 'text-amber-500 fill-amber-500' : 'text-gray-300'} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {alertsOk && (
        <p data-testid="alerts-explainer" className="mt-2 text-[11px] text-gray-500 break-words">★ {t('alerts.explainer')}</p>
      )}
      {favErr && <p className="text-xs text-red-600 mt-1">{favErr}</p>}
      {showRest && <p data-testid="rest-note" className="mt-2 text-[11px] text-gray-500 break-words"><b>{L('Dinlenme / yük göstergesi', 'Rest / load indicator')}</b> {L('(g = son koşudan gün, k = son 30 günde koşu, m = mesafe değişimi; idman verisi yok)', '(g = days since last race, k = races in the last 30 days, m = distance change; no training data)')}: {language === 'tr' ? meta?.restVerdict : ''}</p>}
      {!showComm && <p data-testid="derin-hint" className="mt-2 text-[11px] text-gray-500">{L('Dinlenme/yük bilgisi', 'Rest/load information is shown in')} <b>{L('Derin araştırma', 'Deep research')}</b> {L('modunda gösterilir.', 'mode.')}</p>}
      {foreign && (
        <p data-testid="foreign-note" className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 break-words">{t('premium.foreign.note')}</p>
      )}

      <div className="mt-5 pt-4 border-t border-gray-100">
        <div className="font-black text-gray-900 text-sm mb-1">{t('premium.coupon.title')}</div>
        <p className="text-xs text-gray-500 mb-2 break-words">{t('premium.coupon.desc')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-bold text-gray-600">{t('premium.coupon.budget')}</label>
          <input data-testid="coupon-budget" type="number" min={20} max={12000} step={10} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="w-28 px-2 py-1 rounded-lg border border-gray-200 text-sm" />
          <button data-testid="coupon-run" onClick={runCoupon} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-sm font-bold">{t('premium.coupon.run')}</button>
        </div>
        {couponErr && <p className="text-xs text-red-600 mt-2">{couponErr}</p>}
        {coupon && (
          <div data-testid="coupon-result" className="mt-3 text-sm">
            {!coupon.coupon.feasible ? <p className="text-red-600 text-xs">{t('premium.coupon.infeasible')}</p> : (
              <>
                <ol className="space-y-1">
                  {coupon.coupon.legs.map((l: any, i: number) => (
                    <li key={l.raceId} className="break-words"><span className="font-bold">{i + 1}. {t('premium.coupon.leg')}:</span> {l.picks.map((p: any) => p.programNo ?? p.horseName).join(', ')} <span className="text-gray-400">({pc(pct(l.legProb))})</span></li>
                  ))}
                </ol>
                <p className="mt-2 text-xs text-gray-600 break-words">
                  {coupon.coupon.combinations} {t('premium.coupon.combos')} × {coupon.coupon.unitPrice.toFixed(2)} TL × {coupon.coupon.misli} {L('misli', 'multiplier')} = <b>{coupon.coupon.ticketCost.toFixed(2)} TL</b> · {t('premium.coupon.prob')}: <b>{pc(pct(coupon.coupon.hitProb))}</b>
                </p>
                <p className="mt-1 text-[11px] text-gray-400 break-words">{t('premium.coupon.assumptions')}</p>
              </>
            )}
          </div>
        )}
      </div>

      {stats && (
        <div data-testid="premium-stats" className="mt-5 pt-4 border-t border-gray-100 text-xs text-gray-600">
          <div className="font-black text-gray-900 text-sm mb-1">{t('premium.stats.title')} · {t('premium.stats.trOnly')}</div>
          <p className="break-words">
            {t('premium.stats.sample').replace('{races}', String(stats.races)).replace('{days}', String(stats.raceDays)).replace('{from}', stats.periodFrom).replace('{to}', stats.periodTo)}
          </p>
          <ul className="mt-1 list-disc pl-5 space-y-0.5">
            <li>{t('premium.stats.top1')}: <b>{pc(stats.top1WinPct)}</b> ({t('premium.stats.random')} {pc(stats.randomTop1Pct)})</li>
            <li>{t('premium.stats.top1in3')}: <b>{pc(stats.top1InTop3Pct)}</b></li>
            <li>{t('premium.stats.winIn3')}: <b>{pc(stats.winnerInTop3PicksPct)}</b></li>
            <li>{t('premium.stats.altili')}: {Object.entries(stats.altiliOptimizer).map(([b, v]: any) => `${b} TL → ${v.hits}/${v.coupons}`).join(' · ')}</li>
          </ul>
          <p className="mt-2 text-amber-700 break-words">{t('premium.stats.caveat')}</p>
        </div>
      )}
    </div>
  );
}
