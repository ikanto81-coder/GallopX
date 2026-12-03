import { BET_SPECS, PREMIUM_ONLY_BETS, availableBetTypes, autoPickCoupon, aiPickLabel, aiPickUnavailableReason, betUnavailableReason, type BetType } from '../lib/coupon-prob';
import { useEffect, useMemo, useRef, useState } from 'react';
import { effectiveTicket } from '../lib/ticket-legs';
import { pinScroll } from '../lib/pin-scroll';
import { Ticket, Coins, Check, AlertCircle, Bot, TrendingUp, RefreshCw, Trophy, Save } from 'lucide-react';
import { Horse, Jockey, Race } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { SimulationLegalNotice } from './SimulationLegalNotice';
import { CouponProbability, requestCouponProb, errTr, pct as probPct, LABEL as PROB_LABEL } from './CouponProbability';
import { saveCoupon, betTypeForLegs } from '../lib/coupon-store';
import { saveTicketLocal } from '../lib/saved-ticket';
import { db, auth } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import {
  scoreField,
  estimateCouponWinPercent,
  formatWinPercent,
  flattenResults,
  type SimContext,
  type HorseSimScore,
} from '../utils/simulationEngine';

interface Props {
  horses: Horse[];
  liveWeather?: any;
  jockeys?: Jockey[];
  selectedRace?: Race | null;
  /** TJK sonuç scrape — soft-fail */
  recentResults?: unknown;
  /** Günün tüm koşuları — çok bacaklı kupon (çifte/3'lü…6'lı) için ardışık koşular */
  races?: Race[];
  /** Günün tüm program atları (koşuların horseIds'i ile eşlenir) */
  allHorses?: Horse[];
}

const MAX_LEGS = 7;
const emptyTicket = (): string[][] => Array.from({ length: MAX_LEGS }, () => []);

/** Gösterim/getiri için güvenli oran (eksik/NaN → null) */
function horseOdds(h?: Horse): number | null {
  const o = h?.liveOdds || h?.bettingHistory?.closingOdds || h?.bettingHistory?.openingOdds;
  return typeof o === 'number' && Number.isFinite(o) && o > 1 ? o : null;
}

export function BettingTicketSimulation({ horses, liveWeather, jockeys, selectedRace, recentResults, races, allHorses }: Props) {
  const { t, language } = useLanguage();
  const [loginPrompt, setLoginPrompt] = useState(false);

  /**
   * Her bacak AYRI bir koşudur: seçili koşu + aynı hipodromun sonraki koşuları.
   * (Eskiden 6 bacağın hepsi aynı koşunun atlarını gösteriyordu → aynı koşuda
   * birden fazla atın "kazanması" çarpılıyordu.)
   */
  const legRaces = useMemo(() => {
    const byId = new Map((allHorses || []).map((h) => [h.id, h] as const));
    const legs: { race: Race | null; horses: Horse[] }[] = [{ race: selectedRace || null, horses }];
    if (selectedRace && races?.length && allHorses?.length) {
      const next = races
        .filter((r) => r.hippodromeId === selectedRace.hippodromeId && r.id !== selectedRace.id &&
          new Date(r.datetime).getTime() > new Date(selectedRace.datetime).getTime())
        .sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime());
      for (const r of next) {
        if (legs.length >= MAX_LEGS) break;
        const hs = (r.horseIds || []).map((id) => byId.get(id)).filter(Boolean) as Horse[];
        if (hs.length) legs.push({ race: r, horses: hs });
      }
    }
    return legs;
  }, [horses, selectedRace, races, allHorses]);

  const legCtx = (race: Race | null): SimContext => ({
    trackType: race?.trackType,
    distance: race?.distance,
    precipitation: liveWeather?.precipitation || 0,
    jockeys,
    recentResults: flattenResults(recentResults),
  });

  // Aynı sanal heuristik (LiveRaceSimulation ile paylaşılan motor) — bacak başına alan
  const legAnalyzed = useMemo(() => legRaces.map(({ race, horses: hs }) => {
    const fieldScores = scoreField(hs, legCtx(race));
    const byId = new Map<string, HorseSimScore>(fieldScores.map((s) => [s.horseId, s] as const));
    return hs
      .filter((h) => !byId.get(h.id)?.scratched)
      .map((h) => {
        const s = byId.get(h.id);
        return {
          horse: h,
          aiScore: s?.rawScore ?? 0,
          winPercent: s?.winPercent ?? 0,
          winProb: s?.winProb ?? 0,
          odds: horseOdds(h),
        };
      })
      .sort((a, b) => b.winProb - a.winProb);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [legRaces, liveWeather, jockeys, recentResults]);
  const aiAnalyzedHorses = legAnalyzed[0] || [];

  const [betFormat, setBetFormat] = useState<'pari-mutuel' | 'fixed-odds'>('pari-mutuel');
  const [selectedHorses, setSelectedHorses] = useState<string[][]>(emptyTicket);
  const [bt, setBtState] = useState<BetType>('ganyan');
  const [applySel, setApplySel] = useState<string[][] | null>(null);
  const setBt = (id: BetType) => { setBtState(id); setApplySel(null); resetTicketState(); setAiNote(null); };
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [showSimulatedTicket, setShowSimulatedTicket] = useState(false);
  /** Simüle anında dondurulan AI/heuristik kazanma % (scoreField tabanlı) */
  const [simulatedWinPercent, setSimulatedWinPercent] = useState<number>(0);
  const [betAmount, setBetAmount] = useState<number>(1);
  /** MC coupon hit probability for the simulated ticket (server, tier rules) */
  const [ticketProb, setTicketProb] = useState<any>(null);
  /** Increments per simulation; late answers from an earlier run are dropped. */
  const runRef = useRef(0);
  /** Ordered single-race bets (sıralı ikili/üçlü, tabela, sıralı beşli): position slots chosen in the probability panel above. */
  const [ordSel, setOrdSel] = useState<string[][] | null>(null);
  /** Fresh state: no selections and no result left over from an earlier coupon/simulation. */
  function resetTicketState() {
    runRef.current++;
    setSelectedHorses(emptyTicket());
    setOrdSel(null);
    setShowSimulatedTicket(false);
    setSimulatedWinPercent(0);
    setTicketProb(null);
    setIsPlaying(false);
    setSaveSuccess(false);
  }

  // Koşu değişince eski koşunun at id'leri kuponda kalmasın
  useEffect(() => {
    setApplySel(null);
    resetTicketState();
  }, [selectedRace?.id]);

  const handleFormatChange = (format: 'pari-mutuel' | 'fixed-odds') => {
    setBetFormat(format);
    setApplySel(null);
    resetTicketState();
  };

  const rankedIdsPerLeg = useMemo(() => legAnalyzed.map((leg) => leg.map((x) => x.horse.id)), [legAnalyzed]);
  const spec = BET_SPECS[bt];
  /** Only the legs of the current bet type count (hidden legs from an earlier coupon never multiply in). */
  const activeHorses = useMemo(() => effectiveTicket(selectedHorses, betFormat, spec.legs), [selectedHorses, betFormat, spec.legs]);
  /** Same availability rules as the bet-type buttons: the AI button is disabled with a visible reason instead of silently doing nothing. */
  const fieldSize = legRaces[0]?.horses?.length || 0;
  const legsAvail = legRaces.filter((l) => l.race).length;
  const btReason = (id: BetType) => betUnavailableReason(id, fieldSize, legsAvail);
  const aiReason: string | null = betFormat === 'fixed-odds'
    ? (aiAnalyzedHorses.length ? null : 'Önce bir koşu seçin')
    : aiPickUnavailableReason(bt, rankedIdsPerLeg, fieldSize, legsAvail);
  const [aiNote, setAiNote] = useState<string | null>(null);

  /** Probability panel → ticket: AI picks, collider transfers and manual taps above land on this ticket too. */
  const onCpSel = (sel: string[][], cbt: string) => {
    if (cbt !== bt || betFormat !== 'pari-mutuel') return;
    if (spec.ordered) {
      const same = JSON.stringify(sel) === JSON.stringify(ordSel);
      if (same) return;
      runRef.current++; setOrdSel(sel.map((x) => x.slice())); setShowSimulatedTicket(false); setTicketProb(null); setSaveSuccess(false);
      return;
    }
    const next = emptyTicket();
    if (spec.legs > 1) sel.forEach((x, i) => { if (i < MAX_LEGS) next[i] = x.slice(); });
    else next[0] = (sel[0] || []).slice();
    if (JSON.stringify(next) === JSON.stringify(selectedHorses)) return;
    runRef.current++; setSelectedHorses(next); setShowSimulatedTicket(false); setTicketProb(null); setSaveSuccess(false);
  };
  /** 'Uygula ve simüle et' in the panel: write that coupon onto this ticket and simulate it right away. */
  const [pendingPlay, setPendingPlay] = useState(false);
  const onApplySimulate = (sel: string[][], cbt: string) => {
    if (cbt !== bt) return;
    if (betFormat !== 'pari-mutuel') setBetFormat('pari-mutuel');
    runRef.current++; setShowSimulatedTicket(false); setTicketProb(null); setSaveSuccess(false);
    if (spec.ordered) setOrdSel(sel.map((x) => x.slice()));
    else { const next = emptyTicket(); if (spec.legs > 1) sel.forEach((x, i) => { if (i < MAX_LEGS) next[i] = x.slice(); }); else next[0] = (sel[0] || []).slice(); setSelectedHorses(next); }
    setAiNote(null); setPendingPlay(true);
  };
  /** Ticket → probability panel (same shape the panel uses). */
  const toCpSel = (t: string[][]) => (spec.legs > 1 ? t.slice(0, spec.legs) : [t[0] || []]);
  const applyPickToTicket = (sel: string[][]) => {
    const next = emptyTicket();
    if (spec.legs > 1) sel.forEach((s, i) => { if (i < MAX_LEGS) next[i] = s; });
    else if (!spec.ordered) next[0] = sel[0] || [];
    // Ordered single-race types use position slots in CouponProbability, not race legs.
    setSelectedHorses(next);
  };

  const handleAIPick = () => {
    if (betFormat === 'fixed-odds') {
      const newSelection = emptyTicket();
      newSelection[0] = aiAnalyzedHorses.map((h) => h.horse.id).slice(0, 3);
      resetTicketState();
      setSelectedHorses(newSelection);
      setApplySel(null);
    } else {
      const sel = autoPickCoupon(bt, rankedIdsPerLeg);
      if (!sel) {
        setAiNote(aiReason || 'Bu bahis için yeterli at veya ardışık koşu yok.');
        setApplySel(null);
        setSelectedHorses(emptyTicket());
        setShowSimulatedTicket(false);
        setSimulatedWinPercent(0);
        setSaveSuccess(false);
        return;
      }
      resetTicketState();
      applyPickToTicket(sel);
      if (spec.ordered) setOrdSel(sel.map((x) => x.slice())); // visible on the ticket at once (panel sync confirms it)
      setApplySel(sel);
    }
    setAiNote('Yapay zeka seçimi kupona yazıldı. Şimdi “Kuponu Simüle Et”e basın.');
  };

  const clearTicket = () => {
    setAiNote(null);
    setApplySel(null);
    resetTicketState();
  };

  const getBetType = (count: number) => {
    switch (count) {
      case 1: return t('ticket.betType.1');
      case 2: return t('ticket.betType.2');
      case 3: return t('ticket.betType.3');
      case 4: return t('ticket.betType.4');
      case 5: return t('ticket.betType.5');
      case 6: return t('ticket.betType.6');
      case 7: return t('ticket.betType.7');
      default: return `${count} ${t('ticket.betType.combined')}`;
    }
  };

  const toggleHorseLeg = (legIndex: number, horseId: string) => {
    const newSelection = [...selectedHorses];
    if (newSelection[legIndex].includes(horseId)) {
      newSelection[legIndex] = newSelection[legIndex].filter(id => id !== horseId);
    } else {
      newSelection[legIndex] = [...newSelection[legIndex], horseId];
    }
    setAiNote(null);
    setSelectedHorses(newSelection);
    if (betFormat === 'pari-mutuel' && !spec.ordered) setApplySel(toCpSel(newSelection));
    runRef.current++;
    setShowSimulatedTicket(false);
    setSimulatedWinPercent(0);
    setTicketProb(null);
    setSaveSuccess(false);
  };

  const validLegCount = activeHorses.filter(leg => leg.length > 0).length;
  const isOrdered = betFormat === 'pari-mutuel' && spec.ordered;
  const ordReady = isOrdered && !!ordSel && ordSel.length === spec.positions && ordSel.every((x) => x.length > 0);
  const canSimulate = isOrdered ? ordReady : validLegCount > 0;
  /** Bet types playable in this race (the bet-type row and the AI button only offer these). */
  const playable = useMemo(() => availableBetTypes(fieldSize, legsAvail), [fieldSize, legsAvail]);
  // A race change can make the current type unplayable (e.g. 6'lı on the last race): fall back to Ganyan.
  useEffect(() => { if (playable.length && !playable.includes(bt)) setBt('ganyan'); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playable.join(',')]);

  const saveTicketToFirebase = async () => {
    if (!auth.currentUser) {
      setLoginPrompt(true);
      return;
    }
    try {
      setIsSaving(true);
      setLoginPrompt(false);
      const selections = isOrdered && ordSel ? ordSel.map((x) => x.slice()) : activeHorses.map((x) => x.slice()).filter((x) => x.length);
      const raceIds = (isOrdered ? [legRaces[0]?.race?.id] : selections.map((_, i) => legRaces[i]?.race?.id)).filter(Boolean) as string[];
      const payload = {
        amount: betAmount,
        cost: totalCost,
        potentialReturn: potentialWin,
        legs: selections,
        selections,
        betType: betFormat === 'pari-mutuel' ? bt : 'ganyan',
        raceIds,
        raceLabel: legRaces[0]?.race?.name || '',
        raceDatetime: legRaces[0]?.race?.datetime || '',
        odds: combinedOdds,
        userId: auth.currentUser.uid,
        createdAt: new Date().toISOString(),
      };
      saveTicketLocal(payload);
      try {
        await addDoc(collection(db, 'saved_tickets'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      } catch (cloudErr) {
        console.error("Error saving ticket to cloud (kept locally)", cloudErr);
      }
      setSaveSuccess(true);
    } catch (e) {
      console.error("Error saving ticket", e);
    } finally {
      setIsSaving(false);
    }
  };

  /**
   * Tahmini kazanma % — LiveRace / SystemAnalysis ile aynı simulationEngine.
   * Tek bacak: seçimin alan win%'i; çok bacak: bağımsız bacak isabet % çarpımı.
   * Analiz/skor eksikse estimateCouponWinPercent alanı yeniden scoreField eder.
   */
  const couponEstimate = useMemo(() => {
    // Her zaman simulationEngine: eksik analizde scoreField yeniden çalışır (stub yok).
    return estimateCouponWinPercent(
      activeHorses
        .map((ids, i) => ({ selectedIds: ids, horses: legRaces[i]?.horses || [], ctx: legCtx(legRaces[i]?.race || null) }))
        .filter((l) => l.horses.length > 0),
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeHorses, legRaces, liveWeather, jockeys, recentResults]);

  const liveWinPercent = couponEstimate.winPercent;
  const avgProbability = formatWinPercent(
    showSimulatedTicket ? simulatedWinPercent : liveWinPercent,
  );

  const getLegCombinations = () => {
    const validLegs = activeHorses.filter(leg => leg.length > 0);
    if (validLegs.length === 0) return 0;
    return validLegs.reduce((acc, leg) => acc * leg.length, 1);
  };

  const totalCostNumber = betAmount;
  const totalCost = totalCostNumber.toFixed(2);
  
  const combinedOdds = validLegCount > 0 
    ? activeHorses.filter(leg => leg.length > 0).reduce((acc, leg) => {
        const odds = leg
          .map((id) => horseOdds((allHorses || horses).find((h) => h.id === id) || horses.find((h) => h.id === id)))
          .filter((o): o is number => o != null);
        const avgLegOdd = odds.length ? odds.reduce((a, b) => a + b, 0) / odds.length : 1;
        return acc * avgLegOdd;
      }, 1).toFixed(2)
    : "0.00";

  const numCombinations = Math.max(1, getLegCombinations());
  const unitStake = totalCostNumber / numCombinations;
  const potentialWin = (parseFloat(combinedOdds) * unitStake).toFixed(2);

  useEffect(() => { if (pendingPlay && canSimulate) { setPendingPlay(false); playTicket(); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPlay, canSimulate, ordSel, selectedHorses, betFormat]);
  const playTicket = () => {
    if (!canSimulate) return;
    // New simulation: drop the previous result first so nothing carries over.
    const run = ++runRef.current;
    setShowSimulatedTicket(false);
    setSaveSuccess(false);
    setIsPlaying(true);
    setSimulatedWinPercent(liveWinPercent);
    setTicketProb(null);
    // Kupon isabet olasılığı (Monte Carlo, sunucu; paket kuralları geçerli)
    (async () => {
      const used = activeHorses.map((x, i) => ({ x, i })).filter((l) => l.x.length > 0);
      const contiguous = used.every((l, k) => l.i === k);
      let betType: string | null = null;
      let raceIds: string[] = [];
      let selections: string[][] = [];
      if (betFormat === 'fixed-odds') {
        betType = 'ganyan';
        raceIds = used.map((l) => legRaces[l.i]?.race?.id).filter(Boolean) as string[];
        selections = used.map((l) => l.x);
      } else if (spec.legs > 1) {
        const need = spec.legs;
        betType = contiguous && used.length === need ? bt : (contiguous ? betTypeForLegs(used.length) : null);
        raceIds = used.map((l) => legRaces[l.i]?.race?.id).filter(Boolean) as string[];
        selections = used.map((l) => l.x);
      } else if (!spec.ordered && used.length === 1 && used[0].i === 0) {
        betType = bt;
        raceIds = [legRaces[0]?.race?.id].filter(Boolean) as string[];
        selections = [used[0].x];
      } else if (spec.ordered) {
        if (!ordReady) { if (run === runRef.current) setTicketProb({ ok: false, message: 'Sıraları yukarıdaki kupon isabet olasılığı bölümünde seçin.' }); return; }
        betType = bt;
        raceIds = [legRaces[0]?.race?.id].filter(Boolean) as string[];
        selections = ordSel!.map((x) => x.slice());
      } else {
        betType = contiguous ? betTypeForLegs(used.length) : null;
        raceIds = used.map((l) => legRaces[l.i]?.race?.id).filter(Boolean) as string[];
        selections = used.map((l) => l.x);
      }
      if (!betType || (spec.ordered && betFormat === 'pari-mutuel' ? raceIds.length !== 1 : raceIds.length !== selections.length)) { if (run === runRef.current) setTicketProb({ ok: false, message: 'Ayaklar seçili koşudan itibaren ardışık olmalı.' }); return; }
      const body = { betType, raceIds, selections };
      const j = await requestCouponProb(body);
      if (run !== runRef.current) return; // a newer simulation or a reset happened meanwhile
      if (j.ok) saveCoupon(body);
      setTicketProb(j.ok ? j : { ok: false, message: errTr(j.error) });
    })();

    setTimeout(() => {
      if (run !== runRef.current) return;
      setIsPlaying(false);
      setShowSimulatedTicket(true);
    }, 1500);
  };

  // Generate legs for the ticket
  const nameOf = (id: string) => legRaces[0]?.horses.find(h => h.id === id)?.name || t('ticket.unknown');
  const ticketLegs = isOrdered ? (ordSel || []).map((slot, i) => (slot.length ? { leg: i + 1, label: `${i + 1}. Sıra`, horseName: slot.map(nameOf).join(', ') } : null)).filter(Boolean) as { leg: number; label: string; horseName: string }[] : activeHorses.map((leg, index) => {
    if (leg.length === 0) return null;
    const selectedNames = leg.map(id => {
      const horse = legRaces[index]?.horses.find(h => h.id === id);
      return horse?.name || t('ticket.unknown');
    }).join(', ');
    
    return {
      leg: index + 1,
      label: `${index + 1}. ${t('ticket.leg')}`,
      horseName: selectedNames
    };
  }).filter(Boolean) as { leg: number; label: string; horseName: string }[];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 px-2">
        <h2 className="text-2xl font-black text-gray-900 tracking-tight">{t('ticket.header')}</h2>
        <p className="text-gray-500 font-medium">{t('ticket.headerDesc')}</p>
        <SimulationLegalNotice variant="inline" className="mt-2" />
      </div>
      <CouponProbability legRaces={legRaces} allRaces={races} rankedIdsPerLeg={rankedIdsPerLeg} betType={bt} onBetTypeChange={(id) => setBt(id as BetType)} applySel={applySel} onSelChange={onCpSel} onApplySimulate={onApplySimulate} />
      
      <div className="bg-amber-50 rounded-3xl border border-amber-200 p-6 shadow-sm flex flex-col relative overflow-hidden">
        <div className="absolute top-0 right-0 p-12 opacity-5 pointer-events-none text-amber-900">
          <Ticket size={160} />
        </div>
      
      {/* Fixed geometry: the AI button's label changes with the bet type; it must never change this row's height
          (pinScroll keeps the clicked bet button still, so any height change here would move the heading). */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-6 relative z-10">
        <div className="min-w-0">
          <h3 className="font-black text-gray-900 flex items-center gap-2 text-xl">
            <Ticket size={24} className="text-amber-500" />
            {t('ticket.title')}
          </h3>
          <p className="text-sm font-medium text-amber-700/80 mt-1">{t('ticket.subtitle')}</p>
          <p data-testid="ticket-sync-help" className="text-xs font-bold text-indigo-900 mt-1">Adım 2 · Yukarıdaki seçimler buraya otomatik gelir; burada da seçebilirsiniz.</p>
        </div>
        <button 
          data-testid="ticket-ai"
          onClick={(e) => { pinScroll(e.currentTarget); handleAIPick(); }}
          disabled={!!aiReason}
          aria-disabled={!!aiReason}
          title={aiReason || undefined}
          className={`font-bold px-4 h-10 w-full sm:w-64 shrink-0 justify-center rounded-xl text-sm flex items-center gap-2 transition shadow-sm ${aiReason ? 'bg-slate-200 text-slate-700 border-2 border-dashed border-slate-400 cursor-not-allowed' : 'bg-white border border-amber-200 text-amber-700 hover:bg-amber-100'}`}
        >
          <Bot size={16} />
          <span data-testid="ticket-ai-label" className="truncate">{betFormat === 'pari-mutuel' ? aiPickLabel(bt, language) : t('ticket.aiPicksFixed')}</span>
        </button>
      </div>

      <div data-testid="ticket-all-bets" className="mb-4 relative z-10 rounded-2xl border border-indigo-200 bg-white/70 p-3">
        <div className="text-xs font-black text-indigo-900 mb-2">Yapay zeka bahis · bahis türü seçin, atlar ve sıraları hemen kupona yazılır{playable.length < Object.keys(BET_SPECS).length ? ` (bu koşuda oynanamayan ${Object.keys(BET_SPECS).length - playable.length} tür gizli)` : ''}</div>
        <div className="flex flex-wrap gap-1.5">
          {Object.values(BET_SPECS).filter((b) => playable.includes(b.id) || b.id === bt).map((b) => (
            <button key={b.id} data-testid={`ticket-bt-${b.id}`} title={btReason(b.id) || b.desc} onClick={(e) => { pinScroll(e.currentTarget); if (b.id === bt) { if (!canSimulate && !aiReason) handleAIPick(); } else setBt(b.id); }} className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${bt === b.id ? 'bg-indigo-600 text-white border-indigo-700' : btReason(b.id) ? 'bg-slate-200 text-slate-700 border-slate-400 border-dashed' : 'bg-indigo-50 text-indigo-800 border-indigo-100 hover:bg-indigo-100'}`}>
              {b.tr} · {b.unitTL.toLocaleString('tr-TR')} TL{PREMIUM_ONLY_BETS.includes(b.id) ? ' (Premium)' : ''}{btReason(b.id) ? ' ⦸' : ''}
            </button>
          ))}
        </div>
      </div>
      {/* Always rendered with a reserved height: the strip never appears/disappears above or below the
          bet buttons, so nothing shifts when a bet type is clicked (only its text changes). */}
      {betFormat === 'pari-mutuel' && (
        <div data-testid="ticket-status" className="mb-4 relative z-10 min-h-[3.25rem] flex items-center" aria-live="polite">
          {aiReason ? (
            <div data-testid="ticket-ai-reason" className="w-full rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900">{spec.tr}: Yapay zeka seçimi şu an yapılamıyor — {aiReason}</div>
          ) : ticketLegs.length > 0 ? (
            <div data-testid="ticket-pick-summary" className="w-full rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-900">
              <span className="font-black">{spec.tr} · seçilen atlar:</span>{' '}
              {ticketLegs.map((l, i) => <span key={l.leg} className="font-bold">{i > 0 ? (isOrdered ? ' → ' : ' · ') : ''}{(isOrdered || spec.legs > 1) ? `${l.label}: ` : ''}{l.horseName}</span>)}
            </div>
          ) : (
            <div data-testid="ticket-pick-empty" className="w-full rounded-xl border border-dashed border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-900">{spec.tr}: atlar seçilince burada sırasıyla görünür.</div>
          )}
        </div>
      )}
      <div className="flex gap-2 mb-6 relative z-10 bg-white/50 p-1.5 rounded-2xl border border-amber-200">
        <button 
          onClick={() => handleFormatChange('pari-mutuel')}
          className={`flex-1 py-3 rounded-xl font-black text-sm transition-all ${betFormat === 'pari-mutuel' ? 'bg-amber-500 text-white shadow-md' : 'text-amber-700 hover:bg-white'}`}
        >
          {t('ticket.pariMutuel')}
        </button>
        <button
          onClick={() => handleFormatChange('fixed-odds')}
          className={`flex-1 py-3 rounded-xl font-black text-sm transition-all ${betFormat === 'fixed-odds' ? 'bg-amber-500 text-white shadow-md' : 'text-amber-700 hover:bg-white'}`}
        >
          {t('ticket.fixedOdds')}
        </button>
      </div>

      <div className="bg-white/80 backdrop-blur-sm border border-amber-100 rounded-2xl p-4 mb-6 relative z-10">
        <div className="flex justify-between items-center mb-4">
          <h4 className="font-bold text-indigo-900">{t('ticket.create')}</h4>
          <button 
            onClick={clearTicket}
            className="text-xs font-bold text-rose-500 hover:bg-rose-50 px-3 py-1.5 rounded-lg transition"
          >
            {t('ticket.clear')}
          </button>
        </div>
        {isOrdered && (
          <div data-testid="ticket-ordered" className="mb-3 rounded-xl border-2 border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">
            <div className="font-black mb-1">{spec.tr}: sıralar</div>
            {ordReady ? (
              <ol className="list-none space-y-0.5">
                {ticketLegs.map((l) => <li key={l.leg} className="font-bold"><span className="text-indigo-700">{l.label}:</span> {l.horseName}</li>)}
              </ol>
            ) : (
              <div className="text-xs font-medium text-indigo-800">Yukarıdaki bölümde her sıra için at seçin ya da “{aiPickLabel(bt, 'tr')}” butonuna basın; sonra “Kuponu Simüle Et”.</div>
            )}
          </div>
        )}
        <div className={`space-y-3 ${isOrdered ? 'hidden' : ''}`}>
          {selectedHorses.map((legSelections, index) => {
            if (betFormat === 'fixed-odds' && index > 0) return null; // Sabit ihtimalli için sadece 1 yarış göster
            const visibleLegs = betFormat === 'fixed-odds' ? 1 : (spec.legs > 1 ? spec.legs : 1);
            if (index >= visibleLegs) return null;
            const legItems = legAnalyzed[index];
            if (!legItems) return null; // Bu bacak için koşu yok (günün son koşuları)

            return (
              <div key={index} className={`flex flex-col md:flex-row items-start md:items-center gap-3 p-3 rounded-xl border-2 transition-all ${legSelections.length > 0 ? 'border-amber-500 bg-amber-50 shadow-sm' : 'border-indigo-100 bg-indigo-50/50'}`}>
                <div className="flex items-center gap-3 w-full md:w-auto md:flex-col">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${legSelections.length > 0 ? 'bg-amber-500 text-white' : 'bg-indigo-300 text-indigo-900'}`}>
                    {betFormat === 'fixed-odds' ? t('ticket.firstRaceShort') : index + 1}
                  </div>
                  {legSelections.length > 0 && (
                    <div className="text-sm font-black text-indigo-600 block md:hidden">
                      {legSelections.length} {t('ticket.horsesSelectedCount')}
                    </div>
                  )}
                </div>
                <div className="flex-1 w-full relative">
                   <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                     {legRaces[index]?.race && (
                       <div className="col-span-full text-[11px] font-bold text-indigo-500 truncate">{legRaces[index].race!.name}</div>
                     )}
                     {legItems.map(item => {
                       const isSelected = legSelections.includes(item.horse.id);
                       return (
                         <button
                           key={item.horse.id}
                           onClick={() => toggleHorseLeg(index, item.horse.id)}
                           className={`p-2 flex flex-col items-center justify-center text-center text-xs font-bold rounded-lg border transition-all overflow-hidden ${
                             isSelected 
                               ? 'bg-amber-500 text-white border-amber-600 shadow-md transform scale-[1.02]' 
                               : 'bg-indigo-600 text-white border-indigo-700 hover:bg-indigo-700 hover:border-indigo-800 opacity-90 hover:opacity-100'
                           }`}
                         >
                           <span className="truncate w-full block">{item.horse.name}</span>
                           <span className={`text-[10px] mt-0.5 ${isSelected ? 'text-amber-100' : 'text-indigo-200'}`}>
                             {item.odds == null ? '—' : betFormat === 'fixed-odds' ? item.odds : t('ticket.winOddsAbbr') + ' ' + item.odds.toFixed(2)}
                           </span>
                         </button>
                       );
                     })}
                   </div>
                </div>
                {legSelections.length > 0 && (
                  <div className="text-sm font-black text-indigo-600 md:w-16 md:text-right hidden md:block">
                    {legSelections.length} {t('ticket.horseCount')}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col lg:flex-row items-center gap-6 justify-between bg-white rounded-2xl border border-amber-200 p-5 relative z-10 shadow-sm">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap w-full lg:w-auto items-center gap-4 sm:gap-6">
          <div className="flex flex-col">
            <span className="text-xs font-bold text-indigo-400 uppercase tracking-widest">{t('ticket.cost') || 'Kupon Bedeli'}</span>
            <div className="flex items-center gap-1">
              <input 
                type="number" 
                min="0.1"
                step="1"
                value={betAmount || ''} 
                onChange={(e) => setBetAmount(parseFloat(e.target.value) || 0)}
                className="w-20 font-black text-indigo-900 text-xl bg-transparent border-b-2 border-indigo-200 focus:border-amber-500 outline-none p-0 text-center"
              />
              <span className="text-sm font-bold text-indigo-400 mt-1">TL</span>
            </div>
            {getLegCombinations() > 1 && (
              <div className="text-[10px] font-medium text-indigo-400 mt-1 leading-tight">{getLegCombinations()} {t('ticket.combinationsAbbr')}</div>
            )}
          </div>
          <div className="w-px h-10 bg-indigo-100 hidden sm:block"></div>
          <div className="flex flex-col">
            <span className="text-xs font-bold text-indigo-400 uppercase tracking-widest">{t('ticket.unitPrice')} (TL)</span>
            <div className="flex items-center gap-1">
              <span className="font-black text-indigo-900 text-xl">{unitStake.toFixed(2)}</span>
            </div>
          </div>
          <div className="w-px h-10 bg-indigo-100 hidden sm:block"></div>
          <div className="flex flex-col">
            <span className="text-xs font-bold text-indigo-400 uppercase tracking-widest">{t('ticket.totalOdds')}</span>
            <span className="font-black text-indigo-600 text-xl">{combinedOdds}</span>
          </div>
          <div className="w-px h-10 bg-indigo-100 hidden sm:block"></div>
          <div className="flex flex-col">
            <span className="text-xs font-bold text-emerald-600 uppercase tracking-widest">{t('ticket.potential')}</span>
            <span className="font-black text-emerald-600 text-xl flex items-center gap-1">{potentialWin} <span className="text-sm font-bold text-emerald-500/70">TL</span></span>
          </div>
        </div>

        <button 
          onClick={playTicket}
          data-testid="ticket-simulate"
          disabled={!canSimulate || isPlaying}
          className={`w-full lg:w-auto px-8 py-3.5 rounded-xl font-black transition flex items-center justify-center gap-2 shrink-0 ${
            !canSimulate 
              ? 'bg-slate-200 text-slate-700 border-2 border-dashed border-slate-400 cursor-not-allowed' 
              : isPlaying 
                ? 'bg-amber-200 text-amber-700 cursor-wait'
                : 'bg-amber-500 text-white hover:bg-amber-600 shadow-xl shadow-amber-500/20'
          }`}
        >
          {isPlaying ? (
            <>
              <RefreshCw size={20} className="animate-spin" />
              {t('ticket.simulating')}
            </>
          ) : (
             <>
              <Coins size={20} />
               {t('ticket.simBtn')}
             </>
          )}
        </button>
        {!canSimulate && !isPlaying && (
          <p data-testid="ticket-sim-hint" className="w-full lg:w-auto text-xs font-bold text-slate-700 text-center">
            {isOrdered ? 'Önce sıraları seçin (Yapay zeka butonu doldurur).' : 'Önce en az bir at seçin ya da Yapay zeka butonuna basın.'}
          </p>
        )}
      </div>
      
      {showSimulatedTicket && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden relative pb-6 border border-indigo-200 max-h-[90vh] flex flex-col">
            <div className="overflow-y-auto w-full">
              <div className="bg-amber-50 p-6 border-b-2 border-dashed border-indigo-300 relative text-center">
                <div className="font-mono font-black text-indigo-900 text-xl tracking-widest border-b border-indigo-200 pb-2 mb-2 inline-block">{t('ticket.simTitle')}</div>
                <div className="mb-3 text-left">
                  <SimulationLegalNotice variant="inline" className="bg-slate-900 text-[11px]" />
                </div>
                <div className="text-base font-mono font-black text-indigo-900 mb-1">{t('ticket.date')}: {new Date().toLocaleDateString(language === 'tr' ? 'tr-TR' : language === 'en' ? 'en-US' : 'es-ES')}</div>
                <div className="text-base font-mono font-black text-indigo-900 mb-4">{t('ticket.serialNo')}: {Math.random().toString(36).substring(2, 10).toUpperCase()}</div>
                
                <div className="bg-white/90 rounded-xl p-4 text-left border border-indigo-200 shadow-sm">
                  <div className="font-black text-indigo-900 mb-3 border-b border-indigo-200 pb-2 text-base uppercase tracking-wide">{t('ticket.betType')}: {betFormat === 'pari-mutuel' ? spec.tr : getBetType(validLegCount)}</div>
                  {ticketLegs.map(leg => (
                    <div key={leg.leg} className="flex justify-between items-center py-2.5 border-b border-indigo-100 last:border-0 font-mono text-base">
                      <span className="font-black text-indigo-900 shrink-0">{leg.label}</span>
                      <span className="font-black text-indigo-700 text-right text-sm ml-4 leading-tight">{leg.horseName}</span>
                    </div>
                  ))}
                </div>
              </div>
              
              <div className="p-6 bg-white text-center pb-8 relative shrink-0">
                <div className="flex justify-between items-center bg-indigo-50 rounded-xl p-4 border border-indigo-100 mb-6 shadow-inner">
                  <div className="text-left">
                    <div className="text-sm font-black text-indigo-900 uppercase tracking-wider mb-1">Kupon isabet olasılığı</div>
                    <div data-testid="ticket-prob" className="text-3xl font-black text-emerald-600">{ticketProb == null ? '…' : ticketProb.ok ? `%${probPct(ticketProb.prob)}` : '—'}</div>
                    <div className="text-[10px] font-medium text-gray-500 max-w-[11rem] leading-tight">{ticketProb?.ok ? `${ticketProb.betLabel} · ${ticketProb.sims.toLocaleString('tr-TR')} simülasyon · %95 aralık %${probPct(ticketProb.ciLow)}–%${probPct(ticketProb.ciHigh)}` : ticketProb?.message || ''}</div>
                    <div className="text-[10px] font-bold text-amber-700">{PROB_LABEL}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-black text-indigo-900 uppercase tracking-wider mb-1">{t('ticket.maxWin')}</div>
                    <div className="text-xl font-black text-indigo-700">{isOrdered ? '—' : `${potentialWin} TL`}</div>
                  </div>
                </div>
                
                {loginPrompt && (
                  <div className="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-medium">
                    {t('auth.loginRequired')}
                  </div>
                )}

                <div className="flex gap-2">
                  <button 
                    onClick={saveTicketToFirebase}
                    disabled={isSaving || saveSuccess}
                    className={`w-full py-3 rounded-xl font-bold transition shadow-md flex items-center justify-center gap-2 ${
                       saveSuccess 
                        ? 'bg-emerald-500 text-white' 
                        : 'bg-white border-2 border-indigo-900 text-indigo-900 hover:bg-indigo-50'
                    }`}
                  >
                    {saveSuccess ? (
                      <><Check size={18} /> {t('ticket.saved')}</>
                    ) : isSaving ? (
                      <><RefreshCw size={18} className="animate-spin" /> {t('ticket.saving')}</>
                    ) : (
                      <><Save size={18} /> {t('ticket.save')}</>
                    )}
                  </button>
                  <button 
                    onClick={() => {
                      setShowSimulatedTicket(false);
                    }}
                    className="w-full py-3 rounded-xl bg-indigo-900 text-white font-bold hover:bg-indigo-800 transition shadow-md shadow-indigo-900/20"
                  >
                    {t('ticket.close')}
                  </button>
                </div>
              </div>
              
              {/* Ticket zig-zag borders at bottom */}
              <div className="absolute bottom-0 left-0 right-0 h-4 w-full"
                   style={{ 
                     backgroundImage: 'radial-gradient(circle at 10px 16px, transparent 10px, #ffffff 11px)',
                     backgroundSize: '20px 20px',
                     backgroundPosition: '-10px -2px'
                   }}>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
    </div>
  );
}
