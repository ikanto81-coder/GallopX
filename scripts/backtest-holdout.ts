/**
 * GallopX — ayrılmış (held-out) test seti backtest'i. Tekrar çalıştırılabilir, bağımlılıksız (yalnız repo kodu).
 *
 * Çalıştırma:  npx tsx scripts/backtest-holdout.ts [--json src/data/premium-backtest-stats.json]
 *   --json verilirse src/data/premium-backtest-stats.json dosyasını ölçülen değerlerle yeniden yazar.
 *
 * Veri:  scripts/data/tjk-results-dividends.json (TJK Günlük Yarış Sonuçları sayfaları, yalnız TR).
 * UYARI: Bu dosyadaki AGF ve ganyan değerleri sonuç sayfalarından alınmış KAPANIŞ değerleridir
 *        (yarış öncesi değerler değil). Piyasa tabanlı tahminlerin ölçülen isabeti bu yüzden
 *        yarış öncesi gerçek kullanımdan yüksek görünebilir.
 * Bölme: eğitim = tarih <= 2026-09-30 (248 koşu), ayrılmış test = tarih > 2026-09-30 (117 koşu).
 *        Model ağırlıkları eğitim günlerinde seçildi; raporlanan ana oran yalnız ayrılmış test setindendir.
 *
 * Değerlendirilen kod: üretimdeki varsayılan tahmin — src/utils/premiumInsights.ts raceInsights()
 *   → src/utils/simulationEngine.ts scoreField() (MARKET_WEIGHT = 1). Sonuç sayfasında derecesi olmayan
 *   (finish == null) atlar koşmamış sayılır ve üretimdeki gibi scratched olarak işaretlenir.
 * Eski %29,6 oranı: aynı kod, tüm 365 koşu (eğitim dâhil), koşmayan atlar alan içinde bırakılarak → 108/365.
 * Not: eski oranı üreten qa/ betiği depoda yok; bu betik onun yerine yazıldı.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { raceInsights, optimizeAltili, altiliUnitPrice } from '../src/utils/premiumInsights';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TRAIN_END = '20260930';
export const DATA_FILE = path.join(ROOT, 'scripts/data/tjk-results-dividends.json');

type H = { no: number; name: string; finish: number | null; kilo: number | null; jockey: string; gny: number | null; agf: number | null };
export type R = { date: string; sehir: number; track: string; raceNo: number; distance: number; trackType: string; horses: H[] };

const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);
const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
const LOW_TRACKS = ['Diyarbakır', 'Elazığ', 'Şanlıurfa'];

function ranked(r: R, legacyAllHorses: boolean) {
  const inputs = r.horses.map((h) => ({
    id: String(h.no),
    name: h.name,
    agf: h.agf ?? undefined,
    liveOdds: h.gny ?? undefined,
    weight: h.kilo ?? undefined,
    jockey: h.jockey,
    scratched: legacyAllHorses ? false : h.finish == null,
  }));
  const rows = raceInsights(inputs, { trackType: r.trackType as any, distance: r.distance });
  return legacyAllHorses ? rows : rows.filter((x) => !x.scratched);
}
const finishOf = (r: R, id: string) => r.horses.find((h) => String(h.no) === id)?.finish ?? null;

export function evaluate(races: R[], legacyAllHorses = false) {
  let n = 0, top1 = 0, top1in3 = 0, winIn3 = 0, random = 0;
  for (const r of races) {
    if (!r.horses.some((h) => h.finish === 1)) continue;
    const rows = ranked(r, legacyAllHorses);
    if (!rows.length) continue;
    n++;
    const f1 = finishOf(r, rows[0].horseId);
    if (f1 === 1) top1++;
    if (f1 != null && f1 >= 1 && f1 <= 3) top1in3++;
    if (rows.slice(0, 3).some((x) => finishOf(r, x.horseId) === 1)) winIn3++;
    random += 1 / rows.length;
  }
  return {
    races: n,
    top1Wins: top1,
    top1WinPct: pct(top1, n),
    top1InTop3Pct: pct(top1in3, n),
    winnerInTop3PicksPct: pct(winIn3, n),
    randomTop1Pct: pct(random, n),
  };
}

/** 6'lı ganyan: aynı gün + hipodromda en az 6 koşu → 1 kupon (7+ koşuda son 6 koşu). Tüm dönemde eski dosyadaki 39 kuponu ve tutma sayılarını yeniden üretir. */
export function altiliBacktest(races: R[]) {
  const groups = new Map<string, R[]>();
  for (const r of races) {
    const k = `${r.date}|${r.sehir}`;
    groups.set(k, [...(groups.get(k) || []), r]);
  }
  const budgets = [20, 100, 250, 500, 1000];
  const out: Record<string, { coupons: number; hits: number; hitRatePct: number; avgModelHitProbPct: number; avgTicketTL: number }> = {};
  for (const b of budgets) out[String(b)] = { coupons: 0, hits: 0, hitRatePct: 0, avgModelHitProbPct: 0, avgTicketTL: 0 };
  const probSum: Record<string, number> = {}, costSum: Record<string, number> = {};
  for (const b of budgets) { probSum[String(b)] = 0; costSum[String(b)] = 0; }
  for (const [, g] of groups) {
    // Eski ölçümle aynı kural: hipodromda 7+ koşu varsa son 6 koşu (2. altılı), değilse ilk 6 koşu.
    const sorted = [...g].sort((a, b) => a.raceNo - b.raceNo);
    const legs = sorted.length >= 7 ? sorted.slice(-6) : sorted.slice(0, 6);
    if (g.length < 6) continue;
    const unit = LOW_TRACKS.includes(legs[0].track) ? altiliUnitPrice('tr_diy') : altiliUnitPrice();
    const opt = legs.map((r) => {
      const rows = ranked(r, false);
      return { raceId: `${r.date}-${r.sehir}-${r.raceNo}`, horses: rows.map((x) => ({ horseId: x.horseId, horseName: x.horseName, winProb: x.winProb })) };
    });
    for (const b of budgets) {
      const c = optimizeAltili(opt as any, b, unit);
      if (!c.feasible) continue;
      const o = out[String(b)];
      o.coupons++;
      const hit = c.legs.every((leg, i) => {
        const w = legs[i].horses.find((h) => h.finish === 1);
        return !!w && leg.picks.some((p) => p.horseId === String(w.no));
      });
      if (hit) o.hits++;
      probSum[String(b)] += c.hitProb;
      costSum[String(b)] += c.ticketCost;
    }
  }
  for (const b of budgets) {
    const o = out[String(b)];
    o.hitRatePct = pct(o.hits, o.coupons);
    o.avgModelHitProbPct = o.coupons ? Math.round((10000 * probSum[String(b)]) / o.coupons) / 100 : 0;
    o.avgTicketTL = o.coupons ? Math.round((100 * costSum[String(b)]) / o.coupons) / 100 : 0;
  }
  return out;
}

export function run() {
  const data: R[] = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  const train = data.filter((r) => r.date <= TRAIN_END);
  const test = data.filter((r) => r.date > TRAIN_END);
  const days = (rs: R[]) => new Set(rs.map((r) => r.date)).size;
  const dates = (rs: R[]) => { const d = rs.map((r) => r.date).sort(); return { from: iso(d[0]), to: iso(d[d.length - 1]) }; };
  const heldOut = evaluate(test);
  const tr = evaluate(train);
  const all = evaluate(data);
  const legacyAll = evaluate(data, true);
  const t = dates(test);
  const stats = {
    generatedBy: 'scripts/backtest-holdout.ts',
    source: 'TJK GunlukYarisSonuclari (sonuç sayfaları)',
    oddsType: 'closing',
    split: { trainEnd: iso(TRAIN_END), trainRaces: train.length, testRaces: test.length },
    periodFrom: t.from,
    periodTo: t.to,
    races: heldOut.races,
    horses: test.reduce((a, r) => a + r.horses.filter((h) => h.finish != null).length, 0),
    raceDays: days(test),
    randomTop1Pct: heldOut.randomTop1Pct,
    top1Wins: heldOut.top1Wins,
    top1WinPct: heldOut.top1WinPct,
    top1InTop3Pct: heldOut.top1InTop3Pct,
    winnerInTop3PicksPct: heldOut.winnerInTop3PicksPct,
    altiliOptimizer: altiliBacktest(test),
    reference: {
      train: { ...dates(train), ...tr },
      allRaces: { ...dates(data), ...all },
      legacyAllRacesIncludingNonRunners: { ...dates(data), ...legacyAll, note: 'Eski arayüz oranı: tüm 365 koşu (eğitim dâhil), koşmayan atlar dâhil.' },
    },
    caveat:
      'Yalnız ayrılmış test koşuları (eğitim günleri hariç). AGF/ganyan girdileri KAPANIŞ değerleridir (yarış öncesi değerler değil); bu, ölçülen isabeti olduğundan yüksek gösterir. Küçük örnek; geçmiş performans gelecek sonucu garanti etmez.',
  };
  return stats;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const stats = run();
  const h = stats;
  console.log('Veri: scripts/data/tjk-results-dividends.json — AGF/ganyan KAPANIŞ değerleri (yarış öncesi değil).');
  console.log(`Ayrılmış test (${h.periodFrom} – ${h.periodTo}, ${h.races} koşu, ${h.raceDays} gün): 1. tercih kazandı ${h.top1Wins}/${h.races} = %${h.top1WinPct}; 1. tercih ilk 3'te %${h.top1InTop3Pct}; kazanan ilk 3 tercihte %${h.winnerInTop3PicksPct}; rastgele %${h.randomTop1Pct}`);
  console.log(`Eğitim (${h.reference.train.races} koşu): %${h.reference.train.top1WinPct}; tüm koşular (${h.reference.allRaces.races}): %${h.reference.allRaces.top1WinPct}`);
  console.log(`Eski yöntem (tüm koşular, koşmayanlar dâhil): ${h.reference.legacyAllRacesIncludingNonRunners.top1Wins}/${h.reference.legacyAllRacesIncludingNonRunners.races} = %${h.reference.legacyAllRacesIncludingNonRunners.top1WinPct}`);
  console.log('Altılı (ayrılmış test):', JSON.stringify(h.altiliOptimizer));
  const i = process.argv.indexOf('--json');
  if (i >= 0) {
    const out = path.resolve(process.argv[i + 1] || path.join(ROOT, 'src/data/premium-backtest-stats.json'));
    fs.writeFileSync(out, JSON.stringify(stats, null, 1) + '\n');
    console.log('Yazıldı:', path.relative(ROOT, out));
  }
}
