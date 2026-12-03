import { useState, useEffect, useRef } from 'react';
import { Horse, Jockey, Race } from '../types';
import { Flag, Play, RotateCcw, AlertTriangle, TrendingUp, Timer, BellRing, Volume2, VolumeX } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { SimulationLegalNotice } from './SimulationLegalNotice';
import { CountdownTimer } from './CountdownTimer';
import {
  scoreField,
  speedFromScores,
  createSeededRng,
  hashSeed,
  flattenResults,
  type SimContext,
} from '../utils/simulationEngine';

import { ResultAnalysis } from './ResultAnalysis';
import { silkHex } from './GallopHorse';
import { RealHorse, REAL_HORSE_CSS } from './RealHorse';
import { takeWatch, couponForRace } from '../lib/coupon-store';
import { RaceSoundEngine, readSoundPref, writeSoundPref } from '../lib/race-sounds';
interface Props {
  horses: Horse[];
  jockeys: Jockey[];
  onNavigateToHorse?: (id: string) => void;
  selectedRace?: Race | null;
  liveWeather?: any;
  /** TJK sonuç scrape — soft-fail; boş/undefined OK */
  recentResults?: unknown;
}

// ... rest of imports and Runner/COLORS ...
interface Runner {
  id: string;
  programNo?: number;
  name: string;
  jockeyName: string;
  speed: number;
  progress: number; // 0 to 100
  color: string;
  finishTime?: number;
  aiScore?: number;
  /** motor kazanma % (gösterim) */
  winPercent?: number;
  liveSpeed?: number;
  stridesSec?: number;
}

const COLORS = [
  'bg-red-500', 'bg-blue-500', 'bg-green-500', 'bg-yellow-500', 
  'bg-purple-500', 'bg-pink-500', 'bg-indigo-500', 'bg-teal-500',
  'bg-orange-500', 'bg-cyan-500', 'bg-emerald-500', 'bg-fuchsia-500'
];

export function LiveRaceSimulation({ horses, jockeys, onNavigateToHorse, selectedRace, liveWeather, recentResults }: Props) {
  const { t, language, pc } = useLanguage();
  const [distance, setDistance] = useState<number>(1400);
  const [isRunning, setIsRunning] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [runners, setRunners] = useState<Runner[]>([]);
  const animationRef = useRef<number | null>(null);
  /** Kupon simülatöründen 'Çarpıştırıcıda izle' ile gelen kuponun atları (vurgulanır) */
  const [couponIds, setCouponIds] = useState<Set<string>>(new Set());
  const [watchPending, setWatchPending] = useState(false);
  useEffect(() => {
    const c = couponForRace(selectedRace?.id);
    setCouponIds(new Set(c ? c.selections.flat() : []));
    if (takeWatch(selectedRace?.id)) setWatchPending(true);
    const f = () => { const c2 = couponForRace(selectedRace?.id); setCouponIds(new Set(c2 ? c2.selections.flat() : [])); };
    window.addEventListener('gx-coupon', f); return () => window.removeEventListener('gx-coupon', f);
  }, [selectedRace?.id]);
  const startTimeRef = useRef<number | null>(null);

  // Sesler (borazan, start kapısı, kişneme, dörtnala) — lisanslar public/sounds/race/SOUNDS-LICENSES.md
  const safeStorage = () => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };
  const [soundOn, setSoundOn] = useState<boolean>(() => readSoundPref(safeStorage()));
  const soundRef = useRef<RaceSoundEngine | null>(null);
  const isRunningRef = useRef(false);
  useEffect(() => {
    const eng = new RaceSoundEngine(readSoundPref(safeStorage()));
    soundRef.current = eng;
    eng.attachUnlockListeners();
    void eng.playIntro();
    const onVis = () => eng.setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      eng.dispose();
      if (soundRef.current === eng) soundRef.current = null;
    };
  }, []);
  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    writeSoundPref(next, safeStorage());
    const eng = soundRef.current;
    if (!eng) return;
    eng.setEnabled(next);
    if (next) {
      void eng.unlock().then((ok) => { if (ok && isRunningRef.current) void eng.startLoop('gallop', 0.55); });
    }
  };

  // Countdown States
  const [countdown, setCountdown] = useState<number | null>(null);
  const [timerAlert, setTimerAlert] = useState(false);
  /** Animasyon çeşitliliği: skor deterministik; bu seed yalnızca hız gürültüsü (SIMULATION.md) */
  const [chaosSeed, setChaosSeed] = useState(() => hashSeed('init', Date.now()));
  const chaosSeedRef = useRef(chaosSeed);
  chaosSeedRef.current = chaosSeed;

  useEffect(() => {
    let interval: number;
    if (countdown !== null && countdown > 0) {
      interval = window.setInterval(() => {
        setCountdown(prev => (prev !== null ? prev - 1 : null));
      }, 1000);
    } else if (countdown === 0) {
      setTimerAlert(true);
      setCountdown(null);
      // Automatically hide alert after 5 seconds
      setTimeout(() => setTimerAlert(false), 5000);
    }
    return () => clearInterval(interval);
  }, [countdown]);

  const startCountdown = () => {
    setCountdown(10); // 10 saniyelik geri sayım (demo amaçlı)
    setTimerAlert(false);
  };


  // Initialize runners when field / context changes
  useEffect(() => {
    resetRace(hashSeed(selectedRace?.id, horses.map((h) => h.id).join(','), 'mount'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [horses, selectedRace?.id, liveWeather?.precipitation, recentResults]);

  const resetRace = (nextSeed?: number) => {
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    setIsRunning(false);
    isRunningRef.current = false;
    soundRef.current?.stopLoop(0.3);
    setIsFinished(false);
    startTimeRef.current = null;

    const seed = nextSeed ?? chaosSeed;
    if (nextSeed != null) setChaosSeed(nextSeed);

    // Sanal motor: form/AGF/oran/kilo/jokey — gerçek TPD sensörü yok (SIMULATION.md)
    const ctx: SimContext = {
      trackType: selectedRace?.trackType,
      distance: selectedRace?.distance || distance,
      precipitation: liveWeather?.precipitation || 0,
      jockeys,
      recentResults: flattenResults(recentResults),
      chaosSeed: seed,
    };

    // TÜM koşan atlar (eskiden ilk 8) — sıralama motorun kazanma olasılığına (winProb) göre
    const field = scoreField(horses, ctx);
    const byId = new Map(field.map((s) => [s.horseId, s]));
    const ordered = horses
      .map((h) => ({ horse: h, score: byId.get(h.id)! }))
      .filter((x) => x.score && !x.score.scratched)
      .sort((a, b) => b.score.winProb - a.score.winProb || b.score.rawScore - a.score.rawScore);
    const maxP = Math.max(1e-9, ordered[0]?.score.winProb ?? 1);
    // Görsel skor (0–100): kazanma olasılığıyla monoton → ön-sıralama ve hız winProb sırasını izler
    const visual = (p: number) => 20 + 70 * (p / maxP);

    const maxScore = visual(ordered[0]?.score.winProb ?? 1);
    const minScore = visual(ordered[ordered.length - 1]?.score.winProb ?? 0);

    setRunners(
      ordered.map(({ horse: h, score }, i) => ({
        id: h.id,
        programNo: (h as any).programNo,
        name: h.name,
        jockeyName: h.jockey,
        speed: speedFromScores(visual(score.winProb), minScore, maxScore, seed, h.id),
        progress: 0,
        color: COLORS[i % COLORS.length],
        aiScore: visual(score.winProb),
        winPercent: score.winPercent,
      })),
    );
  };

  useEffect(() => {
    if (!watchPending || runners.length === 0 || isRunning) return;
    const id = window.setTimeout(() => { setWatchPending(false); startRace(); }, 1200);
    return () => window.clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchPending, runners.length, isRunning]);

  const startRace = () => {
    if (runners.length === 0) return;
    // Her start'ta yeni seed → küçük hız çeşitliliği; ham skor formülü aynı kalır
    const runSeed = hashSeed(selectedRace?.id, distance, Date.now());
    chaosSeedRef.current = runSeed;
    setChaosSeed(runSeed);
    setIsFinished(false);

    setRunners((prev) => {
      const scores = prev.map((r) => r.aiScore ?? 0);
      const maxScore = Math.max(...scores, 1);
      const minScore = Math.min(...scores, 0);
      return prev.map((r) => ({
        ...r,
        progress: 0,
        finishTime: undefined,
        liveSpeed: undefined,
        stridesSec: undefined,
        speed: speedFromScores(r.aiScore ?? 0, minScore, maxScore, runSeed, r.id),
      }));
    });

    // Ses: kapı açılışı + kişneme + dörtnala (kullanıcı jesti içinde → mobilde de açılır)
    void soundRef.current?.playStartSequence();

    // State commit sonrası animasyon başlat (hız güncellemesi kaybolmasın)
    setIsRunning(true);
    isRunningRef.current = true;
    startTimeRef.current = performance.now();
    queueMicrotask(() => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      animationRef.current = requestAnimationFrame(updateRace);
    });
  };

  const updateRace = (time: number) => {
    setRunners(prev => {
      let isRaceFinished = false;
      let winnerProgress = 0;
      
      const updated = prev.map(runner => {
        // Calculate physics/speed logic for distance
        // Add dynamic speed bursts based on progress/distance to make it look like a real race
        const coursePosition = runner.progress; // 0 to 100
        
        let dynamicPacing = 1.0;
        
        // Seeded micro-variation (virtual pacing — not live TPD sensors)
        const tick = Math.floor(coursePosition * 4);
        const rng = createSeededRng(hashSeed(chaosSeedRef.current, runner.id, tick));

        if (coursePosition > 70 && runner.speed > 1.0) {
          dynamicPacing = 1.5 + rng() * 0.45; // Late surge
        } else if (coursePosition > 40 && runner.speed < 0.6) {
          dynamicPacing = 0.5 + rng() * 0.35; // Tiring
        }

        const sprintFactor = rng() > 0.92 ? 1.8 : 1.0;
        const frameRandom = rng() * 0.55 - 0.18;

        const speedModifier = distance > 1600 ? 0.05 : 0.08;
        const increment = runner.speed * speedModifier * dynamicPacing * sprintFactor * (1 + frameRandom);

        let newProgress = runner.progress + increment;

        // Virtual HUD metrics (sanal — gerçek sensör değil)
        const simulatedSpeed = 50 + increment * 10 + rng() * 1.8;
        const simulatedStrides = 2.0 + (simulatedSpeed / 70) * 0.5 + rng() * 0.08;
        
        if (newProgress >= 100) {
          isRaceFinished = true;
          // Capture the first to cross properly
          if (newProgress > winnerProgress) winnerProgress = newProgress;
          newProgress = 100;
        }

        return { ...runner, progress: newProgress, liveSpeed: isRaceFinished ? 0 : simulatedSpeed, stridesSec: isRaceFinished ? 0 : simulatedStrides };
      });

      if (isRaceFinished) {
        setIsFinished(true);
        setIsRunning(false);
        isRunningRef.current = false;
        soundRef.current?.stopLoop(0.8);
        if (animationRef.current) cancelAnimationFrame(animationRef.current);
        
        const winnerTime = ((time - (startTimeRef.current || time)) / 1000);
        
        // Estimate the finish times for all horses based on their final progress
        // so that the result board and graphic can show relative differences properly.
        const finalized = updated.map(runner => {
          let finishTime = winnerTime;
          if (runner.progress < 100) {
            // How much longer it would take to finish?
            finishTime = winnerTime * (100 / Math.max(1, runner.progress));
          }
          return {
            ...runner,
            finishTime
          };
        });
        
        return finalized;
      } else {
        animationRef.current = requestAnimationFrame(updateRace);
        return updated;
      }
    });
  };

  // Cleanup
  useEffect(() => {
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, []);

  const results = [...runners].filter(r => r.finishTime).sort((a, b) => (a.finishTime || 999) - (b.finishTime || 999));

  return (
    <div className="bg-white rounded-3xl border border-gray-200 shadow-sm overflow-hidden flex flex-col h-full min-h-[600px] relative">
      
      {/* Alert Notification */}
      {timerAlert && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-amber-500 text-white px-6 py-3 rounded-2xl font-black text-lg shadow-xl flex items-center gap-3 animate-in slide-in-from-top-4 fade-in duration-300">
          <BellRing className="animate-bounce" />
          {t('live.timerAlert')}
        </div>
      )}

      {/* Countdown Overlay when active */}
      {countdown !== null && (
        <div className="absolute inset-0 z-40 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center animate-in fade-in">
          <div className="bg-white p-8 rounded-3xl shadow-2xl flex flex-col items-center gap-4 transform transition-transform scale-110">
            <Timer size={48} className="text-indigo-500 animate-pulse" />
            <div className="text-7xl font-black text-gray-900 tracking-tighter">{countdown}</div>
            <p className="font-bold text-gray-500 uppercase tracking-widest text-sm">{t('live.timerRemain')}</p>
            <button 
              onClick={() => setCountdown(null)}
              className="mt-4 text-sm font-bold text-gray-400 hover:text-gray-600 transition"
            >
              {t('live.cancel')}
            </button>
          </div>
        </div>
      )}

      <div className="p-6 border-b border-indigo-700 flex flex-col xl:flex-row items-start xl:items-center justify-between bg-gradient-to-r from-indigo-900 via-indigo-800 to-indigo-900 rounded-t-3xl gap-4">
        <div className="w-full xl:flex-1 min-w-0">
          <h2 className="text-xl flex items-center gap-2 font-black text-white tracking-tight">
            <Flag className="text-emerald-400" />
            {t('live.telemetryTitle')}
          </h2>
          <p className="text-sm font-medium text-indigo-200 mt-1">{t('live.telemetryDesc')}</p>
          <SimulationLegalNotice variant="inline" className="mt-3 bg-slate-950/50 border-amber-400/20" />
        </div>
        
        {selectedRace && (
          <div className="w-full xl:w-auto overflow-hidden">
            <CountdownTimer targetDate={selectedRace.datetime} />
          </div>
        )}

        <div className="flex items-center gap-4 mt-4 xl:mt-0 w-full xl:w-auto shrink-0 flex-wrap">
          <div className="flex items-center gap-2 bg-white/10 rounded-xl px-3 py-1.5 border border-white/20">
            <span className="text-xs font-bold text-indigo-200 uppercase">{t('live.distTitle')}</span>
            <select 
              value={distance} 
              onChange={e => setDistance(Number(e.target.value))}
              disabled={isRunning || countdown !== null}
              className="bg-transparent border-none rounded-lg text-sm font-bold text-white py-1 focus:ring-0 cursor-pointer shadow-sm disabled:opacity-50 outline-none"
            >
              <option value={1200} className="text-gray-900">{t('live.dist1200')}</option>
              <option value={1600} className="text-gray-900">{t('live.dist1600')}</option>
              <option value={2400} className="text-gray-900">{t('live.dist2400')}</option>
            </select>
          </div>

          <button 
            onClick={isRunning ? undefined : startRace}
            disabled={isRunning || runners.length === 0}
            className="flex items-center gap-2 bg-amber-500 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-amber-600 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-amber-500/20"
          >
            {isRunning ? (
              <>{t('live.running')}</>
            ) : (
              <><Play size={16}/> {t('live.start')}</>
            )}
          </button>
          
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? t('live.soundOff') : t('live.soundOn')}
            title={soundOn ? t('live.soundOff') : t('live.soundOn')}
            data-testid="race-sound-toggle"
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-white/10 text-white rounded-xl hover:bg-white/20 border border-white/20 transition text-xs font-bold"
          >
            {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span>{soundOn ? t('live.soundLabelOn') : t('live.soundLabelOff')}</span>
          </button>

          <button 
            onClick={() => resetRace(hashSeed('reset', Date.now()))}
            className="flex items-center justify-center p-2.5 bg-white/10 text-white rounded-xl hover:bg-white/20 border border-white/20 transition"
            title={t("live.reset") !== "live.reset" ? t("live.reset") : (language === "tr" ? "Sıfırla" : "Reset")}
          >
            <RotateCcw size={18} />
          </button>
        </div>
      </div>

      {runners.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-gray-500">
          <AlertTriangle size={32} className="mb-3 text-amber-500"/>
          <p className="font-bold text-gray-700 text-lg">{t('live.noHorseTitle')}</p>
          <p className="text-sm mt-1">{t('live.noHorseDesc')}</p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col relative bg-sky-200 overflow-hidden isolate">
          <style>
            {`
              ${REAL_HORSE_CSS}
              @keyframes runBg {
                0% { background-position: 0 0; }
                100% { background-position: -240px 0; }
              }
              @keyframes bounceHorse {
                0%, 100% { transform: translateY(0) rotate(0deg); }
                25% { transform: translateY(-4px) rotate(5deg); }
                50% { transform: translateY(0) rotate(0deg); }
                75% { transform: translateY(-3px) rotate(-5deg); }
              }
              @keyframes finishLineAnim {
                0% { transform: translateX(100%); }
                100% { transform: translateX(0); }
              }
            `}
          </style>

          {/* Gökyüzü ve Uzak Arka Plan */}
          <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-sky-400 to-sky-200 opacity-80 pointer-events-none"></div>

          {/* Çitler */}
          <div className="absolute inset-x-0 top-16 h-8 z-0">
             <div className="absolute top-4 w-full h-[3px] bg-white shadow-sm z-10"></div>
             <div className="absolute top-2 w-full h-[2px] bg-white opacity-80 z-10"></div>
             <div 
               className="w-[200%] h-full z-0 opacity-90"
               style={{ 
                  backgroundImage: 'repeating-linear-gradient(90deg, transparent, transparent 80px, #ffffff 80px, #ffffff 84px)',
                  animation: isRunning ? 'runBg 1.2s linear infinite' : 'none'
               }}
             ></div>
          </div>

          {/* PİST ALANI */}
          <div className="flex-1 mt-20 relative bg-[#2a6836] shadow-inner flex flex-col z-10 border-t-4 border-[#1a4723] overflow-y-auto">
             <div className="min-h-full flex flex-col relative py-2">
              {/* Pist deseni (Çim şeritleri efekti) */}
              <div 
                className="absolute inset-0 opacity-30 w-[200%] pointer-events-none"
                style={{ 
                  backgroundImage: 'repeating-linear-gradient(90deg, #2a6836, #2a6836 120px, #1a4723 120px, #1a4723 240px)',
                  animation: isRunning ? 'runBg 0.6s linear infinite' : 'none'
                }}
              ></div>

              {/* Finiş Çizgisi (Dama deseni gibi) */}
              <div className={`absolute right-[5%] top-0 bottom-0 w-8 opacity-90 z-0 transition-transform duration-100 ease-linear ${(!isRunning && !isFinished) ? 'translate-x-[1500%]' : 'translate-x-0'}`}
                   style={{ backgroundImage: 'repeating-linear-gradient(45deg, #fff 0, #fff 8px, #000 8px, #000 16px)', boxShadow: '-4px 0 15px rgba(0,0,0,0.5)' }}
              ></div>

              {/* Kulvarlar ve Atlar */}
              <div className="flex-1 flex flex-col justify-evenly relative z-20 py-4 gap-2">
                {/* Kulvar Çizgileri */}
                <div className="absolute inset-0 flex flex-col justify-evenly pointer-events-none opacity-20">
                    {runners.map((_, i) => <div key={i} className="w-full h-[1px] bg-white border-b border-dashed border-white/50"></div>)}
                </div>

                {[...runners]
                  .sort((a, b) => {
                    const aVal = (!isRunning && !isFinished && a.aiScore) ? a.aiScore : a.progress;
                    const bVal = (!isRunning && !isFinished && b.aiScore) ? b.aiScore : b.progress;
                    return bVal - aVal;
                  })
                  .map((runner, idx) => {
                    // Start from 5%, end at 95% (finish line is at 95%)
                    const progressVal = Math.max(0, (!isRunning && !isFinished && runner.aiScore) ? runner.aiScore : runner.progress);
                    const leftPos = 5 + (progressVal * 0.9); // max 95%
                    
                    return (
                      <div key={runner.id} data-testid="sim-runner" className={`relative ${runners.length > 10 ? 'h-12' : 'h-14'} flex items-center group`}>
                        
                        {/* At ve Jokey Container */}
                        <div 
                           className={`absolute flex flex-col items-center justify-center transition-all ${!isRunning && !isFinished ? 'duration-500 ease-in-out' : 'duration-100 ease-linear'} z-30 transform -translate-x-1/2 mt-2`}
                          style={{ left: `${leftPos}%` }}
                        >
                          {/* Forma/Etiket */}
                          <div className={`px-2 py-0.5 rounded shadow flex flex-col items-center gap-0.5 text-[10px] font-black absolute ${leftPos < 45 ? 'left-full ml-1' : 'right-full mr-1'} top-1/2 -translate-y-1/2 z-0 whitespace-nowrap max-w-[46vw] sm:max-w-none overflow-hidden opacity-100 ${idx === 0 ? 'bg-amber-400 text-amber-900 border border-amber-300' : 'bg-white text-gray-800 border border-gray-200'}`}>
                            <div className="flex items-center gap-1.5">
                              <span className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[9px] text-white ${runner.color.split(' ')[0]}`}>{idx + 1}</span>
                              <span>{runner.name}</span>
                              {couponIds.has(runner.id) && <span data-testid="coupon-runner" title="Kuponunuzdaki at">🎫</span>}
                              {typeof runner.winPercent === 'number' && <span className="opacity-60 font-mono">{pc(runner.winPercent.toFixed(1))}</span>}
                            </div>
                            {isRunning && (
                              <div data-testid="speed-line" className="hidden sm:flex items-center gap-2 mt-0.5 pt-0.5 border-t border-black/10 w-full justify-between text-[8px] opacity-80 uppercase tracking-widest font-mono">
                                <span>{runner.liveSpeed ? runner.liveSpeed.toFixed(1) : '0.0'} km/h</span>
                                <span>{runner.stridesSec ? runner.stridesSec.toFixed(2) : '0.00'} str/s</span>
                              </div>
                            )}
                          </div>

                          {/* At belirteci (gerçekçi sprite, Muybridge 1878 PD; sağa = koşu yönü) */}
                          <div className="relative z-10" data-testid="runner-horse">
                             <RealHorse id={runner.id} silk={silkHex(runner.color)} number={runner.programNo ?? idx + 1} running={isRunning} size={runners.length > 10 ? 44 : 52} />
                             {/* Gölge */}
                             <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-16 h-2 bg-black/40 blur-[3px] rounded-[100%] z-0"></div>

                            {/* Toz Efekti (koşarken) */}
                            {isRunning && (
                               <>
                                 <div className="absolute -bottom-2 -left-2 w-6 h-6 bg-white/20 rounded-full blur-md animate-ping" style={{ animationDelay: '0.1s' }}></div>
                                 <div className="absolute -bottom-1 left-0 w-4 h-4 bg-white/30 rounded-full blur-sm animate-ping"></div>
                               </>
                            )}
                          </div>
                        </div>
                      </div>
                  )})}
              </div>
             </div>
          </div>
        </div>
      )}

      {/* Sonuçlar */}
      {isFinished && results.length > 0 && (
        <div className="p-6 border-t border-gray-200 bg-white animate-in slide-in-from-bottom-4 relative">
          <h3 className="font-black text-gray-900 mb-4 flex items-center gap-2">
            <TrendingUp className="text-indigo-500" />
            {t('live.resultTitle')} ({distance}m)
          </h3>

          {/* Varış Çizgisi Grafiği */}
          <div className="mb-8 mt-2">
            <h4 className="text-sm font-bold text-gray-500 mb-6 uppercase tracking-wider">{t('live.finishPositions')}</h4>
            <div className="relative h-12 bg-gray-100 rounded-xl border border-gray-200 w-full mb-6">
              <div className="absolute right-0 top-0 bottom-0 w-2 bg-[repeating-linear-gradient(45deg,#fff_0,#fff_4px,#000_4px,#000_8px)] rounded-r-xl z-20 border-l border-gray-300"></div>
              
              {(() => {
                const minTime = results[0].finishTime || 0;
                const maxTime = results[results.length - 1].finishTime || minTime + 5;
                const timeDiff = maxTime - minTime || 1; // prevent division by zero
                
                return results.map((res, i) => {
                  const horseTime = res.finishTime || minTime;
                  // First horse is at 100% (right), Last horse is at 0% (left) if we consider 0 distance.
                  // But let's add some margin, so last horse is at 5% and first is at 95%
                  const percent = 95 - (((horseTime - minTime) / timeDiff) * 90);
                  
                  return (
                    <div 
                      key={res.id} 
                      className={`absolute top-1/2 -translate-y-1/2 flex flex-col items-center transition-all duration-1000 ease-out group cursor-pointer hover:z-50 ${i===0 ? 'z-40' : i===1 ? 'z-30' : i===2 ? 'z-20' : 'z-10'}`}
                      style={{ left: `${percent}%` }}
                    >
                      <div className="relative transition-transform transform group-hover:scale-125 drop-shadow-md">
                        <RealHorse id={res.id} silk={silkHex(res.color)} number={res.programNo ?? i + 1} running={false} size={40} />
                        <div className={`absolute -top-1 -right-2 w-4 h-4 rounded-full border border-white flex items-center justify-center font-black text-[9px] shadow-sm ${i===0 ? 'bg-amber-400 text-amber-900 scale-110' : i===1 ? 'bg-slate-200 text-slate-800' : i===2 ? 'bg-orange-400 text-orange-900' : 'bg-gray-600 text-white'}`}>
                          {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}
                        </div>
                      </div>
                      <div className="absolute top-full mt-1 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                        <span className="text-[10px] font-bold bg-gray-900 text-white px-2.5 py-1 rounded-md shadow-lg flex items-center gap-1.5">
                          <span>{res.name}</span>
                          {i > 0 && <span className="text-gray-400">+{((horseTime - minTime).toFixed(2))}</span>}
                        </span>
                        <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-gray-900 rotate-45"></div>
                      </div>
                    </div>
                  );
                });
              })()}
              
              {/* Mesafe Çizgileri */}
              <div className="absolute left-0 right-0 bottom-0 top-0 flex justify-between px-[5%] pointer-events-none opacity-50">
                 <div className="w-px h-full bg-gray-300"></div>
                 <div className="w-px h-full bg-gray-300"></div>
                 <div className="w-px h-full bg-gray-300"></div>
                 <div className="w-px h-full bg-gray-300"></div>
                 <div className="w-px h-full bg-gray-300"></div>
              </div>
            </div>
          </div>

          <ResultAnalysis raceId={selectedRace?.id} simOrder={results.map((r) => r.id)} names={Object.fromEntries(results.map((r) => [r.id, r.name]))} />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
            <h4 className="text-sm font-bold text-gray-500 mb-2 uppercase tracking-wider col-span-full">{t('live.allHorses')}</h4>
            {results.map((res, i) => (
              <div key={res.id} className={`flex items-center gap-4 p-4 rounded-2xl border ${i===0 ? 'bg-amber-50 border-amber-200 shadow-md shadow-amber-100/50' : i===1 ? 'bg-slate-50 border-slate-200' : i===2 ? 'bg-orange-50/50 border-orange-100' : 'bg-gray-50 border-gray-200'} transition`}>
                <div className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center font-black text-lg shadow-sm ${i===0 ? 'bg-amber-400 text-amber-900' : i===1 ? 'bg-slate-300 text-slate-800' : i===2 ? 'bg-orange-300 text-orange-900' : 'bg-gray-200 text-gray-600'}`}>
                  {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}
                </div>
                <div>
                  <button 
                    onClick={() => onNavigateToHorse?.(res.id)}
                    className="font-bold text-indigo-700 hover:text-indigo-900 hover:underline text-sm leading-tight text-left focus:outline-none transition-colors block"
                  >
                    {res.name}
                  </button>
                  <div className="text-xs font-medium text-gray-500 mt-0.5">{res.jockeyName}</div>
                  <div className="text-[10px] font-black text-indigo-600 mt-1 bg-indigo-50 px-2 py-0.5 rounded inline-block">
                    {res.finishTime?.toFixed(2)}{t('live.sec')}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
