import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Calculator, Target, Loader2, Lock, Bot } from 'lucide-react';
import { auth } from '../lib/firebase';
import type { Horse, Race } from '../types';
import AnalysisModePicker from './AnalysisModePicker';
import { pinScroll } from '../lib/pin-scroll';
import { ValueAnalysis } from './ValueAnalysis';
import { getModePref, useModePref, modeQuery } from '../lib/mode-store';
import { saveCoupon, requestWatch, takeTransfer, navigateTab, colliderOrderFor } from '../lib/coupon-store';
import { takeSavedOpen, lockedFollowingCount, multiLegLockReason } from '../lib/saved-ticket';
import { fillForBetType, couponFromOrder, autoPickCoupon, aiPickLabel, aiPickUnavailableReason, altBetCandidates, pickBestAlternative, BET_SPECS, betAvailable, betUnavailableReason, altSuggestionText, type BetType } from '../lib/coupon-prob';
import { missingSelectionMessage } from '../lib/missing-selection';
import { useLanguage } from '../context/LanguageContext';
import { betName, betDesc, raceNameL } from '../i18n/values';
import { PROB_LABEL_EN } from '../lib/coupon-prob';
/** POST /api/coupon/probability; returns parsed json (ok false + error on refusal). */
export async function requestCouponProb(body: { betType: string; raceIds: string[]; selections: string[][] }): Promise<any> {
  try { const r = await fetch('/api/coupon/probability', { method: 'POST', headers: await hdrs(), credentials: 'include', body: JSON.stringify({ ...getModePref(), engine: getModePref().motor || undefined, ...body }) }); return await r.json(); } catch { return { ok: false, error: 'network' }; }
}

export const LABEL = 'Olasılık tahminidir, garanti değildir';
export const labelL = (lang?: string) => (lang && lang !== 'tr' ? PROB_LABEL_EN : LABEL);
type Bet = { id: string; tr: string; legs: number; positions: number; ordered: boolean; unitTL: number; desc: string; tier: 'standard' | 'premium' };
export const pct = (p: number) => (p >= 0.9995 ? '>99.9' : p < 0.0005 ? '<0.1' : (p * 100).toFixed(1));
export async function hdrs(): Promise<Record<string, string>> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  try { const t = localStorage.getItem('gallopx_admin_token'); if (t) h['X-GallopX-Admin'] = t; } catch { /* */ }
  try { const id = await auth.currentUser?.getIdToken(); if (id) h.Authorization = `Bearer ${id}`; } catch { /* */ }
  return h;
}
export const errTr = (e: string, lang: string = 'tr') => lang !== 'tr'
  ? (e === 'premium_required' ? 'This feature is part of the Premium plan.' : e === 'standard_required' ? 'Coupon probability is available to Standard and Premium members. Log in / choose a plan.' : e === 'bad_leg_count' ? 'Not enough consecutive races for this bet.' : e === 'bad_selections' ? 'Pick at least one horse for every position and leg. This bet cannot be calculated with a missing selection.' : 'Could not be calculated.')
  : (e === 'premium_required' ? 'Bu özellik Premium pakette.' : e === 'standard_required' ? 'Kupon olasılığı Standart ve Premium üyelere açık. Giriş yapın / paket seçin.' : e === 'bad_leg_count' ? 'Bu bahis için yeterli ardışık koşu yok.' : e === 'bad_selections' ? 'Her sıraya ve her ayağa en az bir at seçin. Eksik seçimle bu bahis hesaplanamaz.' : 'Hesaplanamadı.');

export function CouponProbability({ legRaces, allRaces, rankedIdsPerLeg, betType: btProp, onBetTypeChange, applySel, onSelChange, onApplySimulate }: {
  legRaces: { race: Race | null; horses: Horse[] }[];
  /** Full day card (includes tier-locked later races) so multi-leg lock reasons can be honest. */
  allRaces?: { id: string; hippodromeId?: string; datetime?: string; locked?: boolean; horseIds?: string[] }[];
  /** Horses in each consecutive race, ranked best-first by the AI win-probability engine. */
  rankedIdsPerLeg?: string[][];
  betType?: string;
  onBetTypeChange?: (bt: string) => void;
  /** When the parent AI button runs, the prepared selections are applied here. */
  applySel?: string[][] | null;
  /** Current selections (after AI pick, collider transfer or a manual tap) so the ticket below stays in sync. */
  onSelChange?: (sel: string[][], betType: string) => void;
  /** 'Uygula ve simüle et': hand this coupon to the AI Kupon Simülatörü below and run its simulation. */
  onApplySimulate?: (sel: string[][], betType: string) => void;
}) {
  const { language, L, pc } = useLanguage();
  const bn = (b: { id: string; tr: string }) => betName(b.id, language, b.tr);
  const [bets, setBets] = useState<Bet[]>([]);
  const [tier, setTier] = useState('guest');
  const [btState, setBtState] = useState(btProp || 'ganyan');
  const controlled = btProp != null;
  const bt = controlled ? btProp : btState;
  const setBt = (id: string) => { if (!controlled) setBtState(id); onBetTypeChange?.(id); };
  const [sel, setSel] = useState<string[][]>([[]]);
  const [res, setRes] = useState<any>(null);
  const [tgt, setTgt] = useState<any>(null);
  const [cal, setCal] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [resKey, setResKey] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const runRef = useRef(0);
  const bet = bets.find((b) => b.id === bt);
  const slots = bet ? (bet.legs > 1 ? bet.legs : bet.positions) : 1;
  const premium = tier === 'premium' || tier === 'admin';
  const fieldSize = legRaces[0]?.horses?.length || 0;
  const legsAvail = legRaces.filter((l) => l.race).length;
  const lockInfo = lockedFollowingCount(legRaces[0]?.race?.id, allRaces || []);
  const avail = (b: string) => !why(b);
  const why = (b: string) => {
    const spec = BET_SPECS[b as BetType];
    const locked = spec ? multiLegLockReason(spec.legs, legsAvail, lockInfo.lockedFollowing, language) : null;
    return locked || betUnavailableReason(b as BetType, fieldSize, legsAvail, language);
  };
  const [pref] = useModePref();
  useEffect(() => { setRes(null); setResKey(''); setTgt(null); }, [pref.mode, pref.motor]);
  useEffect(() => { (async () => { try { const r = await fetch('/api/coupon/meta', { headers: await hdrs(), credentials: 'include' }); const j = await r.json(); setBets(j.bets || []); setTier(j.tier || 'guest'); } catch { /* */ } })(); }, []);
  useEffect(() => { (async () => { try { const r = await fetch('/api/coupon/calibration', { headers: await hdrs(), credentials: 'include' }); if (r.ok) setCal(await r.json()); } catch { /* */ } })(); }, [tier]);
  const pending = useRef<{ sel: string[][]; auto: boolean } | null>(null);
  const savedAuto = useRef(false);
  const [top, setTop] = useState<any>(null);
  /** Coupon that arrived from the collider (or value analysis): shown as one banner with Temizle. */
  const [xfer, setXfer] = useState<{ betType: string; from: string } | null>(null);
  /** Previous bet type / race: a bet-type switch (not a race change, not the first render) fills the coupon at once. */
  const prevKey = useRef<{ bt: string; rid?: string } | null>(null);
  const fillRef = useRef<(b: string) => string[][] | null>(() => null);
  useEffect(() => {
    const s0 = pending.current; pending.current = null;
    const rid = legRaces[0]?.race?.id; const prev = prevKey.current; prevKey.current = { bt, rid };
    const switched = !!prev && prev.rid === rid && prev.bt !== bt;
    if (prev && prev.rid !== rid) setXfer(null);
    const empty = Array.from({ length: slots }, () => [] as string[]);
    let next = s0 && s0.sel.length === slots ? s0.sel : empty;
    if (!s0 && switched) { const f = fillRef.current(bt); if (f && f.length === slots) next = f; }
    runRef.current++; setBusy(false); setSel(next); setRes(null); setResKey(''); setTgt(null); setErr(null); if (s0?.auto) setAutoRun(true);
  }, [bt, slots, legRaces[0]?.race?.id]);
  const [autoRun, setAutoRun] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  // other panels (e.g. AI Kupon Simülatörü) can pick a bet type here
  useEffect(() => { const f = (e: Event) => { const id = (e as CustomEvent).detail; if (typeof id === 'string') setBt(id); /* no scrollIntoView: switching bet type never moves the page */ }; window.addEventListener('gx-bet', f); return () => window.removeEventListener('gx-bet', f); }, []);
  // collider → simulator transfer
  useEffect(() => {
    if (!bets.length) return; const rid = legRaces[0]?.race?.id;
    const saved = takeSavedOpen(rid);
    if (saved && saved.raceIds[0] === rid) {
      setSavedMsg(saved.message || null);
      savedAuto.current = !saved.finished;
      pending.current = { sel: saved.selections, auto: !saved.finished };
      if (saved.betType === bt) { setSel(saved.selections); if (!saved.finished) setAutoRun(true); pending.current = null; } else setBt(saved.betType);
      return;
    }
    const c = takeTransfer(rid);
    if (c && c.raceIds[0] === rid) { setSavedMsg(null); setXfer({ betType: c.betType, from: c.from || 'collider' }); pending.current = { sel: c.selections, auto: c.auto }; if (c.betType === bt) { setSel(c.selections); if (c.auto) setAutoRun(true); pending.current = null; } else setBt(c.betType); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bets.length, legRaces[0]?.race?.id]);
  useEffect(() => {
    const on = () => {
      const rid = legRaces[0]?.race?.id; const saved = takeSavedOpen(rid);
      if (saved && saved.raceIds[0] === rid) {
        setSavedMsg(saved.message || null);
        savedAuto.current = !saved.finished;
        pending.current = { sel: saved.selections, auto: !saved.finished };
        if (saved.betType === bt) { setSel(saved.selections); if (!saved.finished) setAutoRun(true); pending.current = null; } else setBt(saved.betType);
      }
    };
    window.addEventListener('gx-open-saved', on);
    return () => window.removeEventListener('gx-open-saved', on);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bt, bets.length, legRaces[0]?.race?.id]);

  useEffect(() => { (async () => { const rid = legRaces[0]?.race?.id; setTop(null); if (!rid) return; try { const r = await fetch(`/api/coupon/top/${encodeURIComponent(rid)}?k=5&mode=${pref.mode}${premium && pref.motor ? `&engine=${pref.motor}` : ''}`, { headers: await hdrs(), credentials: 'include' }); setTop(await r.json()); } catch { /* */ } })(); }, [legRaces[0]?.race?.id, tier, pref.mode, pref.motor]);
  const slotHorses = (i: number) => (bet && bet.legs > 1 ? legRaces[i]?.horses : legRaces[0]?.horses) || [];
  const raceIds = useMemo(() => (bet ? (bet.legs > 1 ? legRaces.slice(0, bet.legs) : legRaces.slice(0, 1)).map((l) => l.race?.id).filter(Boolean) as string[] : []), [bet, legRaces]);
  const enoughLegs = !!bet && raceIds.length === bet.legs;
  const selFilled = enoughLegs && sel.length === slots && sel.every((x) => x.length);
  const missingMsg = enoughLegs && bet ? missingSelectionMessage(sel, slots, bet.ordered ? 'sıra' : 'ayak', language) : null;
  const stale = !!res && resKey !== JSON.stringify(sel);
  const toggle = (i: number, id: string) => { setSel((s) => s.map((x, j) => (j === i ? (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]) : x))); };
  const call = async (path: string, body: any) => {
    setBusy(true); setErr(null);
    try { const r = await fetch(path, { method: 'POST', headers: await hdrs(), credentials: 'include', body: JSON.stringify({ mode: pref.mode, engine: premium ? pref.motor || undefined : undefined, ...body }) }); const j = await r.json(); if (!j.ok) { setErr(errTr(j.error, language)); return null; } return j; }
    catch { setErr(L('Hesaplanamadı.', 'Could not be calculated.')); return null; } finally { setBusy(false); }
  };
  // Each Hesapla starts from a clean result; an older, slower answer never overwrites a newer one.
  const titlePinY = useRef<number | null>(null);
  const restoreTitle = () => {
    const y0 = titlePinY.current;
    const el = rootRef.current?.querySelector('[data-testid="cp-title"]') as HTMLElement | null;
    if (y0 == null || !el) return;
    let sc: HTMLElement | null = null;
    for (let p = el.parentElement; p; p = p.parentElement) {
      const oy = getComputedStyle(p).overflowY;
      if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') { sc = p; break; }
    }
    const d = el.getBoundingClientRect().top - y0;
    if (Math.abs(d) > 1) { if (sc) sc.scrollTop += d; else window.scrollBy(0, d); }
  };
  useLayoutEffect(() => { restoreTitle(); const id = requestAnimationFrame(() => restoreTitle()); return () => cancelAnimationFrame(id); }, [res, err, busy]);
  const compute = async () => {
    if (!selFilled) { setErr(errTr('bad_selections', language)); return; }
    const title = rootRef.current?.querySelector('[data-testid="cp-title"]') as HTMLElement | null;
    titlePinY.current = title ? title.getBoundingClientRect().top : null;
    pinScroll(title || rootRef.current, 8000);
    const run = ++runRef.current;
    const j = await call('/api/coupon/probability', { betType: bt, raceIds, selections: sel });
    if (run !== runRef.current) return;
    if (j) { setRes(j); setResKey(JSON.stringify(sel)); saveCoupon({ betType: bt, raceIds, selections: sel }); }
  };
  const fallbackRanked = () => (bet && bet.legs > 1 ? legRaces.slice(0, bet.legs) : [legRaces[0]]).map((l) => {
    const hs = (l?.horses || []).slice();
    hs.sort((a, b) => {
      const oa = typeof a.liveOdds === 'number' && a.liveOdds > 1 ? a.liveOdds : Infinity;
      const ob = typeof b.liveOdds === 'number' && b.liveOdds > 1 ? b.liveOdds : Infinity;
      return oa - ob;
    });
    return hs.map((h) => h.id);
  });
  const mergedRanked = () => {
    const fb = fallbackRanked();
    const src = rankedIdsPerLeg;
    if (!src || !src.some((x) => x.length)) return fb;
    return fb.map((ids, i) => (src[i] && src[i].length ? src[i] : ids));
  };
  const aiRanked = mergedRanked();
  const aiReason = bet ? aiPickUnavailableReason(bt as BetType, aiRanked, fieldSize, legsAvail, language) : null;
  const applyAiPick = () => {
    const ranked = mergedRanked();
    const s = autoPickCoupon(bt as BetType, ranked);
    if (!s) { setErr(why(bt) || L('Bu bahis için yeterli at veya ardışık koşu yok.', 'Not enough horses or consecutive races for this bet.')); return; }
    setSel(s); setRes(null); setResKey(''); setTgt(null); setErr(null); setXfer(null);
  };
  const onSelRef = useRef(onSelChange); onSelRef.current = onSelChange;
  useEffect(() => { onSelRef.current?.(sel, bt); }, [sel]);
  useEffect(() => { if (applySel && applySel.length) { setSel(applySel); setRes(null); setResKey(''); setTgt(null); setErr(null); setXfer(null); } }, [applySel]);
  useEffect(() => { if (autoRun && enoughLegs && sel.every((x) => x.length)) { setAutoRun(false); compute(); if (savedAuto.current) { savedAuto.current = false; onApplySimulate?.(sel.map((x) => x.slice()), bt); } } }, [autoRun, sel, enoughLegs]);
  const watch = () => requestWatch({ betType: bt, raceIds, selections: sel });
  const loadTop = (b: string, s2: string[][]) => { if (b === bt) { setSel(s2); setAutoRun(true); } else { pending.current = { sel: s2, auto: true }; setBt(b); } };
  const target = async (t: number) => { const j = await call('/api/coupon/target', { betType: bt, raceIds, target: t }); if (j) { setTgt(j); setSel(j.sel); setRes(j); setResKey(JSON.stringify(j.sel)); saveCoupon({ betType: bt, raceIds, selections: j.sel }); } };
  const [ord, setOrd] = useState(() => colliderOrderFor(legRaces[0]?.race?.id));
  useEffect(() => { const f = () => setOrd(colliderOrderFor(legRaces[0]?.race?.id)); f(); window.addEventListener('gx-order', f); return () => window.removeEventListener('gx-order', f); }, [legRaces[0]?.race?.id]);
  fillRef.current = (b: string) => (bets.find((x) => x.id === b) && !why(b) ? fillForBetType(b as BetType, aiRanked, xfer?.from === 'collider' && ord ? ord.order : null) : null);
  const sugSel = xfer?.from === 'collider' && ord && bet && bet.legs === 1 ? couponFromOrder(bt as BetType, ord.order) : null;
  const sugLocked = !!bet && bet.tier === 'premium' && !premium;
  const hName = (id: string) => { const h = legRaces[0]?.horses.find((x) => x.id === id); return h ? `${h.programNo ? h.programNo + ' ' : ''}${h.name}` : id; };
  const [sugP, setSugP] = useState<any>(null);
  const [alt, setAlt] = useState<any>(null);
  const sugKey = sugSel && !sugLocked && enoughLegs && (tier === 'standard' || premium) ? `${bt}|${raceIds.join(',')}|${JSON.stringify(sugSel)}|${pref.mode}` : '';
  useEffect(() => {
    setSugP(null); setAlt(null); if (!sugKey || !ord) return; let off = false;
    (async () => {
      const cur = await requestCouponProb({ betType: bt, raceIds, selections: sugSel! });
      if (off) return; setSugP(cur?.ok ? cur : null);
      const cands = altBetCandidates(bt, premium).filter(avail).map((b) => ({ b, s: couponFromOrder(b, ord.order) })).filter((x) => x.s) as { b: BetType; s: string[][] }[];
      const rs = await Promise.all(cands.map(async (c) => { const j = await requestCouponProb({ betType: c.b, raceIds, selections: c.s }); return j?.ok ? { ...j, b: c.b, s: c.s } : null; }));
      if (!off) setAlt(pickBestAlternative(cur?.ok ? cur.prob : null, rs, bt));
    })();
    return () => { off = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sugKey]);
  const applyAlt = () => { if (alt) { setRes(null); setResKey(''); loadTop(alt.b, alt.s); } };
  const altTxt = (b: BetType, s: string[][]) => (BET_SPECS[b].ordered ? s.map((x, i) => `${i + 1}. ${hName(x[0])}`).join(' → ') : s[0].map(hName).join(' + '));
  const clearXfer = () => { setXfer(null); setSel(Array.from({ length: slots }, () => [])); setRes(null); setResKey(''); setTgt(null); setErr(null); setAlt(null); };
  const selText = () => (bet?.legs && bet.legs > 1 ? sel.map((x, i) => `${i + 1}. ${L('ayak', 'leg')}: ${x.map((id) => { const h = legRaces[i]?.horses.find((y) => y.id === id); return h ? `${h.programNo ? h.programNo + ' ' : ''}${h.name}` : id; }).join(', ')}`).join(' · ') : bet?.ordered ? sel.map((x, i) => `${i + 1}. ${x.map(hName).join(', ')}`).join(' → ') : (sel[0] || []).map(hName).join(' + '));
  const posLabel = (i: number) => (bet && bet.legs > 1 ? `${i + 1}. ${L('ayak', 'leg')} · ${raceNameL(legRaces[i]?.race?.name || '', language)}` : bet?.ordered ? (language === 'tr' ? `${i + 1}. sıra` : `Position ${i + 1}`) : L('Atlar', 'Horses'));

  return (
    <div ref={rootRef} data-testid="coupon-prob" className="bg-white rounded-3xl border border-indigo-200 p-6 shadow-sm flex flex-col gap-4" style={{ overflowAnchor: 'none' }}>
      {/* Narrow screens: the label goes under the title so the heading keeps the full width (was squeezed to ~110px at 412). */}
      <div data-testid="cp-header" className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3" style={{ overflowAnchor: 'auto' }}>
        <div className="min-w-0 sm:flex-1">
          <h3 data-testid="cp-title" className="font-black text-gray-900 text-xl flex items-center gap-2"><Calculator size={22} className="text-indigo-500 shrink-0" /> {L('Kupon isabet olasılığı', 'Coupon hit probability')}</h3>
          <p data-testid="cp-step-help" className="text-xs font-bold text-indigo-900">{L('Bahis türünü seçin → atlar otomatik işaretlenir → Hesapla ya da “Uygula ve simüle et”.', 'Choose a bet type → horses are marked automatically → press Calculate or “Apply and simulate”.')}</p>
        </div>
        <span data-testid="prob-label" className="self-start text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 shrink-0">{labelL(language)}</span>
      </div>
      {tier !== 'guest' && <AnalysisModePicker tier={premium ? 'premium' : tier === 'standard' ? 'standard' : 'free'} />}
      {premium && pref.motor && pref.motor !== 'harville' && <p className="text-[11px] text-amber-700">{L('Kalibrasyon tablosu İstatistik motoruyla ölçüldü; seçili motor için ayrıca ölçülmedi.', 'The calibration table was measured with the Statistics engine; the selected engine was not measured separately.')}</p>}
      {premium && !pref.motor && pref.mode !== 'basit' && <p className="text-[11px] text-amber-700">{L('Kalibrasyon tablosu İstatistik motoruyla ölçüldü; Karma için ayrıca ölçülmedi.', 'The calibration table was measured with the Statistics engine; Blend was not measured separately.')}</p>}
      <div className="flex flex-wrap gap-2" data-testid="bet-types">
        {bets.filter((b) => !why(b.id)).map((b) => { const reason = why(b.id); return (
          <button key={b.id} data-testid={`bt-${b.id}`} disabled={!!reason} title={reason || betDesc(b.id, language, b.desc)} aria-disabled={!!reason} onClick={(e) => { pinScroll(e.currentTarget, 4000); setBt(b.id); }} className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${reason ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed' : bt === b.id ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-indigo-50 text-indigo-800 border-indigo-100'}`}>
            {bn(b)} · {b.unitTL.toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} TL{b.tier === 'premium' && !premium ? ' 🔒' : ''}{reason ? ' ⦸' : ''}
          </button>
        ); })}
      </div>
      {bets.some((b) => why(b.id)) && <div data-testid="bet-unavailable-list" className="text-[11px] text-gray-600">{L(`Yalnız bu koşuda oynanabilen türler gösterilir (${bets.filter((b) => why(b.id)).length} tür gizli).`, `Only the bet types playable in this race are shown (${bets.filter((b) => why(b.id)).length} hidden).`)}</div>}
      {lockInfo.lockedFollowing > 0 && <div data-testid="bet-tier-lock" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2">{L("Çifte ve 3–7'li ganyan için sonraki koşuların at listesi gerekir. Ücretsiz planda her hipodromun yalnızca ilk koşusu açık; bu yüzden o bahis düğmeleri kilitli görünür. Standart veya Premium ile açılır.", 'Daily Double and Pick 3–7 need the horse lists of the following races. On the free plan only the first race of each racecourse is open, so those bet buttons look locked. Standard or Premium unlocks them.')}</div>}
      {savedMsg && <div data-testid="saved-coupon-msg" className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2">{savedMsg}</div>}
      {bet && <div className="flex flex-wrap items-center gap-2">
        <button type="button" data-testid="cp-ai-pick" onClick={(e) => { pinScroll(e.currentTarget); applyAiPick(); }} disabled={!!aiReason} aria-disabled={!!aiReason} title={aiReason || undefined} className={`px-4 py-2 rounded-xl font-black text-sm flex items-center gap-2 ${aiReason ? 'bg-slate-200 text-slate-700 border-2 border-dashed border-slate-400 cursor-not-allowed' : 'bg-amber-500 text-white'}`}><Bot size={16} /> {aiPickLabel(bt as BetType, language)}</button>
        {aiReason ? <span data-testid="cp-ai-reason" className="text-[11px] font-bold text-rose-900 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">{aiReason}</span>
          : null}
      </div>}
      {xfer && bet && (
        <div data-testid="cp-transfer-banner" className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <b data-testid="cp-transfer-title">{xfer.from === 'floating' ? L('Seyyar kupondan aktarıldı', 'Imported from the floating coupon') : xfer.from === 'value' ? L('Değer analizinden aktarıldı', 'Imported from value analysis') : L('Çarpıştırıcıdan aktarıldı', 'Imported from the collider')}: {bn(bet)} · {raceNameL(legRaces[0]?.race?.name || '', language)}</b>
            <button data-testid="cp-transfer-clear" onClick={clearXfer} className="px-3 py-1 rounded-lg border border-emerald-400 bg-white text-emerald-900 text-xs font-black dark:bg-slate-700 dark:text-slate-100">{L('Temizle', 'Clear')}</button>
          </div>
          <div data-testid="cp-transfer-sel" className="text-xs">{selText()}</div>
          <div className="text-[11px]">{L('Kupona yazıldı. Bahis türünü değiştirirseniz atlar bu sıralamaya göre yeniden işaretlenir.', 'Written to the coupon. If you change the bet type, the horses are re-marked according to this order.')}</div>
          {alt && (
            <div data-testid="order-suggestion-alt" className="rounded-xl border border-emerald-300 bg-emerald-100 p-2 text-xs text-emerald-950 flex flex-wrap items-center gap-2">
              <span data-testid="order-suggestion-alt-text"><b>{altSuggestionText(alt.b as BetType, alt.prob, sugP?.prob, language)}</b> — {altTxt(alt.b, alt.s)} · {Number(alt.costTL).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US', { minimumFractionDigits: 2 })} TL</span>
              <button data-testid="order-suggestion-alt-apply" disabled={busy} onClick={applyAlt} className="px-3 py-1 rounded-lg bg-emerald-700 text-white text-xs font-black disabled:opacity-50">{L('Uygula', 'Apply')}</button>
            </div>
          )}
        </div>
      )}
      {bet && bet.tier === 'premium' && !premium && <div data-testid="bet-locked" className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 flex items-center gap-2"><Lock size={14} /> {bn(bet)} {L('Premium pakette.', 'is part of the Premium plan.')} <button data-testid="bet-upgrade" onClick={() => navigateTab('subscription')} className="font-bold underline">{L("Premium'a yükselt", 'Upgrade to Premium')}</button></div>}
      {bet && <div className="text-xs text-gray-600">{betDesc(bet.id, language, bet.desc)} · {L('birim', 'unit')} {bet.unitTL.toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} TL</div>}
      {bet && !enoughLegs && <div className="text-sm text-rose-600">{L(`Bu bahis için seçili koşudan itibaren ${bet.legs} ardışık koşu gerekiyor.`, `This bet needs ${bet.legs} consecutive races starting from the selected race.`)}</div>}
      {bet && enoughLegs && Array.from({ length: slots }).map((_, i) => (
        <div key={i} className="flex flex-col gap-1">
          <div className="text-[11px] font-bold text-indigo-500 truncate">{posLabel(i)}</div>
          <div className="flex flex-wrap gap-1.5">
            {slotHorses(i).map((h) => (
              <button key={h.id} data-testid="cp-horse" onClick={() => toggle(i, h.id)} className={`px-2 py-1 rounded-md text-[11px] font-bold border ${sel[i]?.includes(h.id) ? 'bg-amber-500 text-white border-amber-600' : 'bg-white text-indigo-900 border-indigo-300 dark:bg-slate-700 dark:text-slate-100 dark:border-slate-400 hover:border-indigo-500'}`}>
                {h.programNo ? `${h.programNo} ` : ''}{h.name}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button data-testid="cp-compute" disabled={busy || !selFilled} aria-describedby={missingMsg ? 'cp-sel-missing' : undefined} onMouseDown={(e) => e.preventDefault()} onClick={compute} className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-black text-sm disabled:opacity-50 flex items-center gap-2">{busy ? <Loader2 size={16} className="animate-spin" /> : <Calculator size={16} />} {L('Hesapla', 'Calculate')}</button>
        {onApplySimulate && <button data-testid="cp-apply-sim" disabled={!enoughLegs || !sel.length || !sel.every((x) => x.length)} onClick={() => onApplySimulate(sel.map((x) => x.slice()), bt)} className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-black text-sm disabled:opacity-50">{L('Uygula ve simüle et', 'Apply and simulate')}</button>}
        <button data-testid="cp-watch" disabled={!enoughLegs || !sel.some((x) => x.length)} onClick={watch} className="px-4 py-2 rounded-xl bg-amber-500 text-white font-black text-sm disabled:opacity-50">{L('Çarpıştırıcıda izle', 'Watch in the collider')}</button>
        <span className="text-xs font-bold text-gray-500 ml-2 flex items-center gap-1"><Target size={14} /> {L('Hedef olasılık:', 'Target probability:')}</span>
        {[0.4, 0.5, 0.6].map((t) => (
          <button key={t} data-testid={`cp-target-${t * 100}`} disabled={busy || !enoughLegs} onClick={() => target(t)} className="px-3 py-1.5 rounded-lg text-xs font-black border border-emerald-300 bg-emerald-50 text-emerald-800 disabled:opacity-50">{pc(t * 100)}{!premium ? ' 🔒' : ''}</button>
        ))}
      </div>
      {missingMsg && <p id="cp-sel-missing" data-testid="cp-sel-missing" className="text-sm font-bold text-rose-800">{missingMsg}</p>}
      <div data-testid="cp-result-slot" className="min-h-[12.5rem]" style={{ overflowAnchor: 'none' }}>
      {err && <div data-testid="cp-err" className="text-sm text-rose-600 flex items-center gap-1"><Lock size={14} /> {err}</div>}
      {res && (
        <div data-testid="cp-result" data-stale={stale ? 'true' : 'false'} className={`rounded-2xl bg-indigo-50 border border-indigo-100 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 ${stale ? 'opacity-60' : ''}`}>
          {stale && <div data-testid="cp-result-stale" className="col-span-full text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">{L('Güncel değil — seçim değişti; yeniden Hesapla.', 'Out of date — the selection changed; calculate again.')}</div>}
          <div><div className="text-[10px] font-bold text-indigo-400 uppercase">{L('Tahmini isabet olasılığı', 'Estimated hit probability')}</div><div className="text-2xl font-black text-indigo-700">{pc(pct(res.prob))}</div>
            <div className="text-[10px] text-gray-500">{L('%95 aralık', '95% interval')} {pc(pct(res.ciLow))}–{pc(pct(res.ciHigh))} · {res.sims.toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} {L('simülasyon', 'simulations')}</div></div>
          <div><div className="text-[10px] font-bold text-indigo-400 uppercase">{L('Kombinasyon', 'Combinations')}</div><div className="text-xl font-black text-indigo-900">{res.combinations}</div></div>
          <div><div className="text-[10px] font-bold text-indigo-400 uppercase">{L('Birim fiyat', 'Unit price')}</div><div className="text-xl font-black text-indigo-900">{Number(res.unitTL).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} TL</div></div>
          <div><div className="text-[10px] font-bold text-indigo-400 uppercase">{L('Kupon bedeli', 'Coupon cost')}</div><div className="text-xl font-black text-indigo-900">{Number(res.costTL).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US', { minimumFractionDigits: 2 })} TL</div></div>
          {tgt && <div data-testid="cp-target-result" className="col-span-full text-xs text-emerald-800">{L('Hedef', 'Target')} {pc(tgt.target * 100)}: {L('en ucuz bulunan kombinasyon yukarıda işaretlendi', 'the cheapest combination found is marked above')} — {tgt.reached ? L('hedefe ulaşıldı', 'target reached') : L('bütçe sınırında hedefe ulaşılamadı', 'target not reached within the budget')} ({L('ulaşılan', 'reached')} {pc(pct(tgt.prob))}, {Number(tgt.costTL).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} TL).</div>}
          <div className="col-span-full text-[10px] text-gray-500">{L('Aralık yalnız simülasyon hatasını gösterir; modelin kendi hatası dahil değildir.', 'The interval only shows simulation error; the model’s own error is not included.')} {labelL(language)}.</div>
        </div>
      )}
      {!res && <div data-testid="cp-result-empty" className="min-h-[12.5rem] rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/50 flex items-center px-4 text-sm font-medium text-indigo-800/80">{L('Hesap sonucu burada görünür.', 'The result appears here.')}</div>}
      </div>
      <div data-testid="cp-below-result" style={{ overflowAnchor: 'none' }}>
      {(tier === 'standard' || premium) && bet && bet.legs === 1 && legRaces[0]?.race && <ValueAnalysis raceId={legRaces[0].race.id} horses={legRaces[0].horses} betType={bt} res={res} sel={sel} country={(legRaces[0].race as any).country} />}
      {top?.ok && (
        <div data-testid="cp-top" className="flex flex-col gap-2">
          <div className="font-black text-indigo-900 text-sm">{L('Sanal yarışlarda en olası kuponlar', 'Most likely coupons in virtual races')} <span className="font-medium text-xs text-gray-500">({top.sims.toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} {L('sanal yarış, tek kombinasyon', 'virtual races, single combination')} · {labelL(language)})</span></div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {top.lists.map((l: any) => (
              <div key={l.betType} className="rounded-xl border border-indigo-100 bg-indigo-50 p-2 text-indigo-950">
                <div className="text-xs font-black mb-1">{betName(l.betType, language, l.betLabel)}</div>
                {l.coupons.map((c: any, i: number) => (
                  <button key={i} data-testid="cp-top-row" onClick={() => loadTop(l.betType, c.sel)} className="w-full flex justify-between gap-2 text-[11px] py-0.5 hover:bg-indigo-100 rounded text-left">
                    <span className="truncate">{c.names.map((x: string[]) => x.join(' + ')).join(' → ')}</span>
                    <span className="shrink-0 font-bold">{pc(pct(c.prob))} · {Number(c.costTL).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} TL</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
          {top.lockedBets?.length > 0 && <div className="text-[11px] text-gray-500">{L('Tabela listesi Premium pakette.', 'The Superfecta list is part of the Premium plan.')}</div>}
        </div>
      )}
      {top && !top.ok && top.error === 'standard_required' && <div className="text-xs text-gray-500">{L('En olası sanal kuponlar Standart ve Premium üyelere açık.', 'The most likely virtual coupons are available to Standard and Premium members.')}</div>}
      </div>
      {cal && (
        <details data-testid="cp-calibration" className="text-xs text-gray-600">
          <summary className="font-bold text-indigo-700 cursor-pointer">{L('Kalibrasyon: tahmin edilen ve gerçekleşen isabet', 'Calibration: predicted vs. actual hit rate')} ({L('TR geçmişi', 'TR history')} {cal.period}, {cal.races} {L('koşu', 'races')})</summary>
          <p className="mt-1 text-amber-700">{cal.caveatTr}</p>
          <p className="mt-1">{L('Brier skoru', 'Brier score')} {cal.overall.brier} ({L('sabit oran tahmini', 'constant-rate baseline')} {cal.overall.brierBaseline}; {L('düşük daha iyi', 'lower is better')}). {L('Ortalama tahmin', 'Mean prediction')} {pc(cal.overall.meanPred)}, {L('gerçekleşen', 'actual')} {pc(cal.overall.actual)}.</p>
          {cal.detail ? (
            <table className="mt-2 w-full text-left">
              <thead><tr className="text-indigo-500"><th>{L('Tahmin kovası', 'Prediction bucket')}</th><th>{L('Kupon', 'Coupons')}</th><th>{L('Tahmin ort.', 'Avg. prediction')}</th><th>{L('Gerçekleşen', 'Actual')}</th></tr></thead>
              <tbody>{cal.overall.rows.map((r: any) => <tr key={r.bucket}><td>{pc(r.bucket)}</td><td>{r.n}</td><td>{pc(r.predPct)}</td><td>{pc(r.actualPct)}</td></tr>)}</tbody>
            </table>
          ) : <p className="mt-1">{L('Kova bazlı tablo ve bahis türü detayları Premium’da.', 'The bucket table and per-bet-type details are in Premium.')}</p>}
          {cal.detail && <p className="mt-1">{L('Hedef modu', 'Target mode')}: {pc(40)} → {L('gerçekleşen', 'actual')} {pc(cal.targetMode.target40.actualPct)}, %50 → {pc(cal.targetMode.target50.actualPct)}, %60 → {pc(cal.targetMode.target60.actualPct)}.</p>}
        </details>
      )}
    </div>
  );
}
