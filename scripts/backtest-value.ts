/**
 * 'Değerli Sürpriz' backtest — REAL TJK results + REAL dividends only (no simulation of outcomes).
 * Data: scripts/data/tjk-results-dividends.json (parsed from cached TJK GunlukYarisSonuclari pages).
 * Split: train = dates <= TRAIN_END, test = later dates. All per-horse history features use only races
 * strictly earlier than the race being scored (chronological walk), so no leakage of results.
 * LIMITATION: gny/AGF on result pages are CLOSING values (not pre-race snapshots).
 * Run: npx tsx scripts/backtest-value.ts  → writes src/data/value-backtest.json + scripts/backtest-value-results.md
 */
import fs from 'node:fs';
import { harvillePlace, fitConditionalLogit, softmaxScores, liveFeatureRows, LIVE_FEATURES } from '../src/lib/value-pick';

type H = { no: number; name: string; finish: number | null; kilo: number | null; age: number | null; jockey: string; trainer: string; gny: number | null; agf: number | null; hp: number | null };
type Race = { date: string; sehir: number; track: string; raceNo: number; time: string | null; distance: number | null; trackType: string | null; horses: H[]; dividends: { type: string; combo: string; tl: number | null }[] };
const TRAIN_END = '20260930';
const PRE_RACE_ODDS = false; // result pages carry CLOSING gny/AGF only
const races: Race[] = JSON.parse(fs.readFileSync('scripts/data/tjk-results-dividends.json', 'utf8'))
  .filter((r: Race) => r.horses.filter((h) => h.finish != null).length >= 4 && r.dividends.some((d) => d.type === 'GANYAN'))
  .sort((a: Race, b: Race) => (a.date + String(a.time).padStart(5, '0') + a.sehir).localeCompare(b.date + String(b.time).padStart(5, '0') + b.sehir));

// ---------- history features (prior races only; a whole race day is processed before being added to history) ----------
const hist = { horse: new Map<string, { d: string; sc: number; tt: string | null; dist: number | null }[]>(), jockey: new Map<string, [number, number]>(), trainer: new Map<string, [number, number]>() };
const days = (a: string, b: string) => (Date.UTC(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6)) - Date.UTC(+a.slice(0, 4), +a.slice(4, 6) - 1, +a.slice(6))) / 864e5;
const rate = (m: Map<string, [number, number]>, k: string) => { const v = m.get(k) || [0, 0]; return (v[0] + 0.1 * 2) / (v[1] + 2); }; // smoothed toward 10%
export const FULL_FEATURES = [...LIVE_FEATURES, 'form', 'noHist', 'surfForm', 'distForm', 'jockeyWin', 'trainerWin', 'restLog', 'hpDiff'];
function fullRows(r: Race): number[][] {
  const live = liveFeatureRows(r.horses.map((h) => ({ odds: h.gny, agf: h.agf, weight: h.kilo, age: h.age })));
  const hps = r.horses.map((h) => h.hp).filter((x): x is number => x != null); const hpM = hps.length ? hps.reduce((a, b) => a + b, 0) / hps.length : 0;
  return r.horses.map((h, i) => {
    const hh = (hist.horse.get(h.name) || []);
    const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0.5);
    const form = mean(hh.map((x) => x.sc)) - 0.5; const surf = mean(hh.filter((x) => x.tt === r.trackType).map((x) => x.sc)) - 0.5;
    const dist = mean(hh.filter((x) => x.dist != null && r.distance != null && Math.abs(x.dist - r.distance) <= 200).map((x) => x.sc)) - 0.5;
    const last = hh.length ? hh[hh.length - 1].d : null; const rest = last ? Math.log1p(days(last, r.date)) - Math.log(15) : 0;
    return [...live[i], form, hh.length ? 0 : 1, surf, dist, rate(hist.jockey, h.jockey) - 0.1, rate(hist.trainer, h.trainer) - 0.1, rest, h.hp != null ? (h.hp - hpM) / 10 : 0];
  });
}
function addHistory(r: Race) {
  const fin = r.horses.filter((h) => h.finish != null); const n = fin.length;
  for (const h of fin) {
    const sc = n > 1 ? 1 - (h.finish! - 1) / (n - 1) : 0.5; const a = hist.horse.get(h.name) || []; a.push({ d: r.date, sc, tt: r.trackType, dist: r.distance }); hist.horse.set(h.name, a);
    for (const [m, k] of [[hist.jockey, h.jockey], [hist.trainer, h.trainer]] as const) { const v = m.get(k) || [0, 0]; v[0] += h.finish === 1 ? 1 : 0; v[1] += 1; m.set(k, v); }
  }
}
const rows = new Map<Race, { full: number[][]; live: number[][] }>();
let i = 0; while (i < races.length) { const d = races[i].date; const day = races.filter((r) => r.date === d); for (const r of day) rows.set(r, { full: fullRows(r), live: liveFeatureRows(r.horses.map((h) => ({ odds: h.gny, agf: h.agf, weight: h.kilo, age: h.age }))) }); day.forEach(addHistory); i += day.length; }

const train = races.filter((r) => r.date <= TRAIN_END), test = races.filter((r) => r.date > TRAIN_END);
const winIdx = (r: Race) => r.horses.findIndex((h) => h.finish === 1);
const fit = (k: 'full' | 'live', set: Race[]) => fitConditionalLogit(set.filter((r) => winIdx(r) >= 0).map((r) => ({ X: rows.get(r)![k], y: winIdx(r) })), { l2: 0.02, iters: 3000, lr: 0.05 });
const W = { full: fit('full', train), live: fit('live', train), marketOnly: fitConditionalLogit(train.filter((r) => winIdx(r) >= 0).map((r) => ({ X: rows.get(r)!.live.map((x) => [x[0]]), y: winIdx(r) })), { l2: 0.02, iters: 2000, lr: 0.05 }) };
const probs = (k: 'full' | 'live' | 'marketOnly', r: Race) => softmaxScores(k === 'marketOnly' ? rows.get(r)!.live.map((x) => [x[0]]) : rows.get(r)![k], W[k]);

// ---------- dividends ----------
const divs = (r: Race, t: string) => r.dividends.filter((d) => d.type === t && d.tl != null);
const set = (s: string) => s.split('/').map(Number).sort((a, b) => a - b).join('/');
function pay(r: Race, t: string, nums: number[], ordered: boolean): number { // dividend for 1 unit on this exact combo, 0 if lost
  const key = ordered ? nums.join('/') : [...nums].sort((a, b) => a - b).join('/');
  const d = divs(r, t).find((x) => (ordered ? x.combo : set(x.combo)) === key); return d ? d.tl! : 0;
}
// ---------- strategy ----------
type Acc = { n: number; hits: number; stake: number; ret: number; seq: number[] };
const acc = (): Acc => ({ n: 0, hits: 0, stake: 0, ret: 0, seq: [] });
const streak = (seq: number[]) => { let m = 0, c = 0; for (const x of seq) { c = x > 0 ? 0 : c + 1; m = Math.max(m, c); } return m; };
function run(set: Race[], k: 'full' | 'live' | 'marketOnly', edge: number, maxOdds = 40) {
  const res: Record<string, Acc> = { ganyan: acc(), plase: acc(), ikili: acc(), sirali_ikili: acc(), plase_ikili: acc(), uclu: acc() };
  let races = 0, picks = 0, winners = 0;
  for (const r of set) {
    const p = probs(k, r); const nos = r.horses.map((h) => h.no); const fs = r.horses.filter((h) => h.finish != null).length; const depth = fs <= 7 ? 2 : 3;
    const top = p.map((x, j) => [x, j]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
    // value = model P(win) × closing ganyan > 1+edge, excluding the model favourite (it's a 'sürpriz')
    const val = r.horses.map((h, j) => ({ j, ev: h.gny ? p[j] * h.gny : 0 })).filter((x) => x.j !== top[0] && x.ev > 1 + edge && r.horses[x.j].gny! <= maxOdds).sort((a, b) => b.ev - a.ev);
    if (!val.length) continue; races++; const v = val[0].j; picks++;
    const vNo = nos[v], fNo = nos[top[0]], sNo = nos[top[1] === v ? top[2] : top[1]];
    const bet = (t: string, stake: number, ret: number) => { const a = res[t]; a.n++; a.stake += stake; a.ret += ret; a.seq.push(ret); if (ret > 0) a.hits++; };
    bet('ganyan', 1, pay(r, 'GANYAN', [vNo], false)); if (r.horses[v].finish === 1) winners++;
    bet('plase', 1, divs(r, 'PLASE').find((d) => +d.combo === vNo)?.tl || 0);
    bet('ikili', 1, pay(r, 'İKİLİ', [vNo, fNo], false));
    bet('sirali_ikili', 2, pay(r, 'SIRALI İKİLİ', [vNo, fNo], true) + pay(r, 'SIRALI İKİLİ', [fNo, vNo], true));
    bet('plase_ikili', 1, pay(r, 'PLASE İKİLİ', [vNo, fNo], false));
    const perms = [[vNo, fNo, sNo], [vNo, sNo, fNo], [fNo, vNo, sNo], [fNo, sNo, vNo], [sNo, vNo, fNo], [sNo, fNo, vNo]];
    bet('uclu', 6, perms.reduce((s, c) => s + pay(r, 'ÜÇLÜ BAHİS', c, true), 0));
    void depth;
  }
  const out: Record<string, any> = {};
  for (const [t, a] of Object.entries(res)) out[t] = { bets: a.n, hits: a.hits, hitPct: a.n ? +(100 * a.hits / a.n).toFixed(1) : null, staked: +a.stake.toFixed(2), returned: +a.ret.toFixed(2), roiPct: a.stake ? +(100 * (a.ret / a.stake - 1)).toFixed(1) : null, longestLosingStreak: streak(a.seq) };
  return { racesWithPick: races, picks, bets: out, _acc: res };
}
// edge chosen on TRAIN only
const EDGES = [0, 0.1, 0.2, 0.3, 0.5];
const choose = (k: 'full' | 'live') => EDGES.map((e) => ({ e, r: run(train, k, e) })).filter((x) => x.r.bets.ganyan.bets >= 20).sort((a, b) => (b.r.bets.ganyan.roiPct ?? -1e9) - (a.r.bets.ganyan.roiPct ?? -1e9))[0]?.e ?? 0.1;
const edge = { full: choose('full'), live: choose('live') };

// calibration + log-loss on test
function calib(k: 'full' | 'live' | 'marketOnly', set: Race[]) {
  const B = [0, 0.05, 0.1, 0.2, 0.3, 0.5, 1.01]; const b = B.slice(0, -1).map(() => ({ n: 0, p: 0, w: 0 })); let ll = 0, nr = 0, p3n = 0, p3p = 0, p3w = 0;
  for (const r of set) { const w = winIdx(r); if (w < 0) continue; const p = probs(k, r); ll -= Math.log(Math.max(p[w], 1e-9)); nr++;
    const fs = r.horses.filter((h) => h.finish != null).length; const pl = harvillePlace(p, fs <= 7 ? 2 : 3);
    p.forEach((x, j) => { const q = B.findIndex((t, z) => x >= t && x < B[z + 1]); b[q].n++; b[q].p += x; b[q].w += r.horses[j].finish === 1 ? 1 : 0; p3n++; p3p += pl[j]; p3w += r.horses[j].finish != null && r.horses[j].finish! <= (fs <= 7 ? 2 : 3) ? 1 : 0; }); }
  return { races: nr, logLoss: +(ll / nr).toFixed(4), win: b.map((x, z) => ({ range: `${B[z] * 100}-${Math.min(100, B[z + 1] * 100)}%`, n: x.n, predictedPct: x.n ? +(100 * x.p / x.n).toFixed(1) : null, actualPct: x.n ? +(100 * x.w / x.n).toFixed(1) : null })), placeMeanPredPct: +(100 * p3p / p3n).toFixed(1), placeActualPct: +(100 * p3w / p3n).toFixed(1) };
}
// descriptive real-data stats by field size (for the 'Analiz bilgisi' box) — ALL races, closing-odds favourite
const buckets = [[2, 7], [8, 10], [11, 13], [14, 30]];
const fieldStats = buckets.map(([lo, hi]) => {
  const rs = races.filter((r) => { const n = r.horses.filter((h) => h.finish != null).length; return n >= lo && n <= hi; });
  const fav = rs.filter((r) => { const o = r.horses.filter((h) => h.gny); if (!o.length) return false; const f = o.reduce((a, b) => (a.gny! <= b.gny! ? a : b)); return f.finish === 1; }).length;
  const avg = (t: string) => { const xs = rs.flatMap((r) => divs(r, t).map((d) => d.tl!)); return xs.length ? { n: xs.length, mean: +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2), median: +xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)].toFixed(2) } : null; };
  return { minRunners: lo, maxRunners: hi, races: rs.length, favWinPct: rs.length ? +(100 * fav / rs.length).toFixed(1) : null,
    dividends: { ganyan: avg('GANYAN'), plase: avg('PLASE'), ikili: avg('İKİLİ'), sirali_ikili: avg('SIRALI İKİLİ'), plase_ikili: avg('PLASE İKİLİ'), uclu: avg('ÜÇLÜ BAHİS'), tabela: avg('TABELA BAHİS'), sirali_besli: avg('SIRALI 5 Lİ BAHİS') } };
});
// 'Kolay öneri' strategy: bet types chosen on TRAIN only (live model, train ROI > 0), 1 unit per combo, on every race with a value pick.
const trLive = run(train, 'live', edge.live); const easyTypes = Object.entries(trLive.bets).filter(([, x]: any) => x.bets >= 10 && x.roiPct > 0).map(([k]) => k);
const teLive = run(test, 'live', edge.live);
const easySeq: number[] = []; let eSt = 0, eRet = 0, eN = 0, eH = 0;
{ const accs = teLive._acc; const n = Math.max(0, ...easyTypes.map((t) => accs[t].seq.length));
  for (let z = 0; z < n; z++) { let st = 0, rt = 0; for (const t of easyTypes) { const stake = accs[t].stake / Math.max(1, accs[t].n); st += stake; rt += accs[t].seq[z]; } eSt += st; eRet += rt; eN++; if (rt > 0) eH++; easySeq.push(rt - st > 0 ? 1 : 0); } }
const easy = { chosenOnTrain: easyTypes, trainRoiPct: Object.fromEntries(easyTypes.map((t) => [t, (trLive.bets as any)[t].roiPct])), test: { period: `${test[0].date}–${test[test.length - 1].date}`, races: eN, hits: eH, hitPct: eN ? +(100 * eH / eN).toFixed(1) : null, staked: +eSt.toFixed(2), returned: +eRet.toFixed(2), roiPct: eSt ? +(100 * (eRet / eSt - 1)).toFixed(1) : null, longestLosingStreak: streak(easySeq.map((x) => x)) },
  // Pre-declared approval rule: out-of-sample ROI > 0 AND >= MIN_TEST_BETS bets AND pre-race odds available. Otherwise the card says 'oynamayı önermiyoruz'.
  minTestBets: 50, approvalRuleTr: 'Tür ancak test (görülmemiş) döneminde ROI > 0, en az 50 bahis ve yarış öncesi oran verisiyle ölçülmüşse önerilir.',
  approvedTypes: easyTypes.filter((t) => ((teLive.bets as any)[t].roiPct ?? -1) > 0 && ((teLive.bets as any)[t].bets ?? 0) >= 50 && PRE_RACE_ODDS) };
const strip = (x: any) => { const { _acc, ...rest } = x; void _acc; return rest; };
const out = {
  generatedAt: new Date().toISOString(), source: 'TJK GunlukYarisSonuclari şehir sayfaları (önbellek, 52 hipodrom-gün), gerçek ikramiye (dividend) satırları',
  period: { all: `${races[0].date}–${races[races.length - 1].date}`, train: `${train[0].date}–${train[train.length - 1].date}`, test: `${test[0].date}–${test[test.length - 1].date}` },
  races: { all: races.length, train: train.length, test: test.length, horses: races.reduce((s, r) => s + r.horses.length, 0) },
  preRaceOdds: false,
  countries: ['TR'], // Kolay öneri / Değerli Sürpriz only where backtested (YD: not enough data)
  caveatTr: "Ganyan/AGF değerleri sonuç sayfasındaki KAPANIŞ değerleridir; yarış öncesi anlık oran arşivi yok. Bu yüzden 'değer' seçimi, kapanış oranı biliniyormuş gibi yapılır; gerçek kullanımda oran son dakikada değişir → ROI gerçekte daha kötü olabilir. Örnek küçüktür (12 test günü). İkramiyeler TJK'nın 1 birim için yayımladığı tutardır. Geçmiş sonuç gelecek garantisi değildir.",
  easy,
  features: { live: LIVE_FEATURES, full: FULL_FEATURES }, weights: W, edge,
  calibrationTest: { full: calib('full', test), live: calib('live', test), marketOnly: calib('marketOnly', test) },
  backtest: { train: { full: strip(run(train, 'full', edge.full)), live: strip(trLive) }, test: { full: strip(run(test, 'full', edge.full)), live: strip(teLive), marketOnlyEdge0: strip(run(test, 'marketOnly', 0)) } },
  fieldStats,
};
fs.writeFileSync('src/data/value-backtest.json', JSON.stringify(out, null, 1));
const T = out.backtest.test; const line = (k: string, x: any) => `| ${k} | ${x.bets} | ${x.hits} | ${x.hitPct ?? '—'}% | ${x.staked} | ${x.returned} | ${x.roiPct ?? '—'}% | ${x.longestLosingStreak} |`;
const tbl = (o: any) => ['| Tür | N | İsabet | İsabet % | Yatırılan (birim) | Dönen | ROI | En uzun kayıp serisi |', '|---|---|---|---|---|---|---|---|', ...Object.entries(o.bets).map(([k, x]) => line(k, x))].join('\n');
fs.writeFileSync('scripts/backtest-value-results.md', `# Değerli Sürpriz backtest (gerçek TJK sonuç + ikramiye)\n\nÜretildi: ${out.generatedAt}\n\nVeri: ${out.source}. Tüm dönem ${out.period.all}, ${out.races.all} koşu / ${out.races.horses} at. Eğitim ${out.period.train} (${out.races.train} koşu), test ${out.period.test} (${out.races.test} koşu).\n\n**Yarış öncesi oran yok:** ${out.caveatTr}\n\nSeçilen kenar payı (yalnız eğitimde seçildi): full ${edge.full}, live ${edge.live}.\n\n## TEST — full model (form/jokey/antrenör/dinlenme/sıklet/HP/pist+mesafe + piyasa)\nKoşu (seçim yapılan): ${T.full.racesWithPick}\n\n${tbl(T.full)}\n\n## TEST — live model (uygulamada kullanılan: piyasa + AGF + sıklet + yaş)\nKoşu: ${T.live.racesWithPick}\n\n${tbl(T.live)}\n\n## TEST — yalnız piyasa, kenar 0 (karşılaştırma)\n\n${tbl(T.marketOnlyEdge0)}\n\n## Kolay öneri stratejisi (türler yalnız eğitimde seçildi)\n\n\`\`\`json\n${JSON.stringify(out.easy, null, 1)}\n\`\`\`\n\n## Kalibrasyon (test, kazanma)\n\n\`\`\`json\n${JSON.stringify(out.calibrationTest, null, 1)}\n\`\`\`\n`);
console.log(JSON.stringify({ easy: out.easy, edge, test: out.backtest.test, train: out.backtest.train, ll: { full: out.calibrationTest.full.logLoss, live: out.calibrationTest.live.logLoss, mkt: out.calibrationTest.marketOnly.logLoss } }, null, 1));
