/**
 * GallopX sanal yarış simülasyon motoru (değişiklik #12).
 *
 * ÖNEMLİ: Bu motor gerçek TPD / pist sensörü kullanmaz.
 * TJK program alanlarından (form, AGF, oran, kilo, jokey) deterministik
 * bir heuristik skor üretir. Gemini yalnızca açıklama katmanıdır;
 * Gemini yoksa veya hata verirse aynı heuristik skor kullanılır — saf rastgele değil.
 *
 * Formül özeti (SIMULATION.md):
 *   ham = kondisyon + form + AGF + oran + kilo + jokey + zemin + kalibrasyon
 *   win% = softmax-benzeri alan normalizasyonu
 *   hız  = normalize(ham) + küçük seeded gürültü (±%8 civarı)
 */

import type { Horse, Jockey, Race } from '../types';

/** Esnek girdi — client Horse veya API gövdesi */
export interface SimHorseInput {
  id: string;
  name: string;
  jockey?: string;
  weight?: number;
  agf?: number;
  liveOdds?: number;
  lastSix?: string;
  preferredTrack?: 'firm' | 'good' | 'soft' | 'heavy';
  preferredTrackType?: 'Çim' | 'Kum' | 'Sentetik';
  condition?: {
    fitness?: number;
    stamina?: number;
    injuryRisk?: number;
    muscleTone?: string;
  };
  gallops?: { rating?: number }[];
  bettingHistory?: {
    openingOdds?: number;
    closingOdds?: number;
  };
  history?: { position: number; trackType?: string; distance?: number }[];
}

export interface SimResultRow {
  horseName?: string;
  finish?: number | null;
  jockey?: string;
}

export interface SimContext {
  trackType?: 'Çim' | 'Kum' | 'Sentetik';
  distance?: number;
  /** Yağış mm — liveWeather.precipitation */
  precipitation?: number;
  jockeys?: Pick<Jockey, 'name' | 'winRate'>[];
  /**
   * TJK günlük sonuç scrape — soft-fail: boş/undefined ise kalibrasyon 0.
   * Hafif bonus: son koşuda 1–3. olmak.
   */
  recentResults?: SimResultRow[];
  /**
   * Küçük çeşitlilik tohumu. Aynı seed → aynı gürültü.
   * startRace / reset'te Date.now() veya sayaç geçilebilir.
   * Skorun kendisi seed'siz deterministiktir; seed yalnızca hız/animasyon gürültüsüne gider.
   */
  chaosSeed?: number;
}

export interface ScoreComponents {
  condition: number;
  form: number;
  agf: number;
  odds: number;
  weight: number;
  jockey: number;
  weather: number;
  calibration: number;
}

export interface HorseSimScore {
  horseId: string;
  horseName: string;
  rawScore: number;
  /** Gösterim %'si (0–100, 0.1 hassasiyet, koşan atlarda toplam tam 100.0) */
  winPercent: number;
  /** Yuvarlanmamış kazanma olasılığı (0–1, alan toplamı 1). Hesaplarda bunu kullanın. */
  winProb: number;
  /** Koşmaz — alandan çıkarıldı (winProb 0) */
  scratched?: boolean;
  components: ScoreComponents;
}

/** Deterministik mulberry32 PRNG — dokümante edilmiş çeşitlilik */
export function createSeededRng(seed: number): () => number {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** String → kararlı 32-bit seed */
export function hashSeed(...parts: (string | number | undefined | null)[]): number {
  const s = parts.map((p) => String(p ?? '')).join('|');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * TJK Son6 (ör. "123451" veya "1-2-3-4-5-1") → form puanı ~0–25.
 * Düşük sıra = daha iyi form.
 */
export function formFromLastSix(lastSix?: string): number {
  if (!lastSix || !String(lastSix).trim()) return 8; // nötr varsayılan
  const digits = String(lastSix)
    .replace(/[^0-9]/g, '')
    .slice(0, 6)
    .split('')
    .map((d) => parseInt(d, 10))
    .filter((n) => n >= 1 && n <= 9);
  if (!digits.length) return 8;
  // Ağırlık: en son koşu daha önemli
  let wSum = 0;
  let wTot = 0;
  digits.forEach((pos, i) => {
    // TJK Son6: her iki uç da hafif ödüllendirilir (yeni/eski belirsizliği)
    const edge = Math.max(1, Math.min(i + 1, digits.length - i));
    wSum += Math.max(0, 10 - pos) * edge;
    wTot += edge;
  });
  const avg = wTot > 0 ? wSum / wTot : 5;
  return Math.max(0, Math.min(25, avg * 2.2));
}

function formFromHistory(
  history?: { position: number }[],
): number {
  if (!history || history.length === 0) return 0;
  const recent = history.slice(0, 4);
  let pts = 0;
  recent.forEach((r, i) => {
    const w = 4 - i;
    if (r.position === 1) pts += 5 * w;
    else if (r.position === 2) pts += 3.5 * w;
    else if (r.position === 3) pts += 2 * w;
    else if (r.position > 0 && r.position <= 5) pts += 1 * w;
    else pts -= 0.5 * w;
  });
  return Math.max(-5, Math.min(20, pts));
}

function oddsSignal(horse: SimHorseInput): number {
  const odds =
    horse.liveOdds ||
    horse.bettingHistory?.closingOdds ||
    horse.bettingHistory?.openingOdds;
  if (!odds || odds <= 1) return 5;
  // Düşük oran = piyasa favorisi → yüksek sinyal (max ~20)
  // 1.5 → ~18, 5 → ~10, 15 → ~4
  const signal = 22 / Math.sqrt(odds);
  return Math.max(0, Math.min(22, signal));
}

function weightSignal(weight?: number): number {
  if (weight == null || !Number.isFinite(weight)) return 0;
  // ~57 kg referans; daha hafif hafif bonus, daha ağır ceza (max ±6)
  const delta = 57 - weight;
  return Math.max(-6, Math.min(6, delta * 0.9));
}

function jockeySignal(
  jockeyName: string | undefined,
  jockeys?: Pick<Jockey, 'name' | 'winRate'>[],
): number {
  if (!jockeyName) return 0;
  if (jockeys?.length) {
    const match = jockeys.find(
      (j) =>
        j.name === jockeyName ||
        j.name.includes(jockeyName) ||
        jockeyName.includes(j.name.split(' ').pop() || '___'),
    );
    if (match && typeof match.winRate === 'number') {
      // winRate % → 0–15 katkı
      return Math.max(0, Math.min(15, (match.winRate / 100) * 15));
    }
  }
  // Bilinen TR isimleri için küçük sabit bonus (MVP)
  const known = ['H. Karataş', 'G. Kocakaya', 'Ö. Yıldırım', 'A. Sözen', 'M. Çelik', 'V. Abiş'];
  if (known.some((k) => jockeyName.includes(k) || k.includes(jockeyName))) return 6;
  return 2;
}

function weatherSignal(
  horse: SimHorseInput,
  ctx: SimContext,
): number {
  let score = 0;
  const p = ctx.precipitation ?? 0;
  const pref = horse.preferredTrack;
  if (pref) {
    const isHeavy = p > 2;
    const isWet = p > 0 && p <= 2;
    if (isHeavy && pref === 'heavy') score += 12;
    else if (isHeavy && pref === 'firm') score -= 12;
    if (isWet && pref === 'soft') score += 8;
    else if (isWet && pref === 'firm') score -= 8;
    if (p === 0 && pref === 'firm') score += 10;
  }
  if (horse.preferredTrackType && ctx.trackType) {
    if (horse.preferredTrackType === ctx.trackType) score += 8;
    else score -= 6;
  }
  return score;
}

function calibrationSignal(
  horse: SimHorseInput,
  recentResults?: SimResultRow[],
): number {
  if (!recentResults || recentResults.length === 0) return 0;
  const name = (horse.name || '').toLocaleLowerCase('tr-TR').trim();
  if (!name) return 0;
  let bonus = 0;
  let hits = 0;
  for (const row of recentResults) {
    const rn = (row.horseName || '').toLocaleLowerCase('tr-TR').trim();
    if (!rn || rn !== name) continue;
    hits++;
    const f = row.finish;
    if (f === 1) bonus += 8;
    else if (f === 2) bonus += 5;
    else if (f === 3) bonus += 3;
    else if (f != null && f > 5) bonus -= 2;
  }
  if (hits === 0 && horse.jockey) {
    // Jokey bazlı çok hafif kalibrasyon
    const jn = horse.jockey.toLocaleLowerCase('tr-TR');
    const jWins = recentResults.filter(
      (r) =>
        (r.jockey || '').toLocaleLowerCase('tr-TR').includes(jn) &&
        r.finish === 1,
    ).length;
    bonus += Math.min(4, jWins * 1.5);
  }
  return Math.max(-6, Math.min(12, bonus));
}

/**
 * Tek at için ham skor (deterministik — chaosSeed etkilemez).
 */
export function computeRawScore(
  horse: SimHorseInput,
  ctx: SimContext = {},
): { rawScore: number; components: ScoreComponents } {
  const fitness = finiteOr(horse.condition?.fitness, 75);
  const stamina = finiteOr(horse.condition?.stamina, 75);
  const injury = finiteOr(horse.condition?.injuryRisk, 10);
  const gallopRating = finiteOr(horse.gallops?.[0]?.rating, 5);

  // Kondisyon bloğu (~0–70): fitness/stamina ağırlıklı, sakatlık cezası
  const condition =
    fitness * 0.35 +
    stamina * 0.3 +
    gallopRating * 2.5 -
    injury * 0.15;

  const form =
    formFromLastSix((horse as Horse).lastSix ?? (horse as SimHorseInput).lastSix) +
    formFromHistory(horse.history);

  const agf = horse.agf != null && Number.isFinite(horse.agf)
    ? Math.max(0, Math.min(25, horse.agf * 0.45)) // AGF % → katkı
    : 0;

  const odds = oddsSignal(horse);
  const weight = weightSignal(horse.weight);
  const jockey = jockeySignal(horse.jockey, ctx.jockeys);
  const weather = weatherSignal(horse, ctx);
  const calibration = calibrationSignal(horse, ctx.recentResults);

  const components: ScoreComponents = {
    condition,
    form,
    agf,
    odds,
    weight,
    jockey,
    weather,
    calibration,
  };

  // Tek bir bozuk bileşen (NaN) tüm alanı NaN yapmasın
  (Object.keys(components) as (keyof ScoreComponents)[]).forEach((k) => {
    components[k] = finiteOr(components[k], 0);
  });
  const c = components;
  const rawScore =
    c.condition + c.form + c.agf + c.odds + c.weight + c.jockey + c.weather + c.calibration;

  return { rawScore, components };
}

/** Sonlu sayı değilse fallback (NaN/Infinity girdileri motoru zehirlemesin). */
function finiteOr(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** Koşmaz (scratched) at mı? — TJK programı `scratched: true` işaretler. */
export function isScratched(h: SimHorseInput): boolean {
  return Boolean((h as { scratched?: boolean }).scratched);
}

/**
 * 0.1 hassasiyetle yuvarla ve toplamı tam 100.0 yap (en büyük kalan yöntemi).
 * Negatif değer üretmez; eski "farkı favoriye ekle" düzeltmesinin yerine geçer.
 */
export function roundPercentsTo100(probs: number[]): number[] {
  const total = probs.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return probs.map(() => 0);
  const tenths = probs.map((p) => (p / total) * 1000);
  const floors = tenths.map(Math.floor);
  let remainder = 1000 - floors.reduce((a, b) => a + b, 0);
  const order = tenths
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < order.length && remainder > 0; k++, remainder--) floors[order[k].i] += 1;
  return floors.map((f) => f / 10);
}

/**
 * Alan skorları + kazanma olasılıkları.
 *
 * - Koşmaz atlar alandan çıkarılır (winProb 0).
 * - Heuristik softmax (sıcaklık 18) her zaman hesaplanır.
 * - AGF alanın en az yarısında doluysa: AGF dağılımı (AGF'si eksik atlar softmax
 *   paylarıyla doldurulur, AGF'li atların görece oranı korunur) × 0.7 + softmax × 0.3.
 * - `winProb` yuvarlanmamış olasılıktır (alan toplamı tam 1); hesaplar bunu kullanır.
 *   `winPercent` yalnız gösterim içindir (0.1 hassasiyet, toplam tam 100.0).
 *
 * Gemini açıklama katmanıdır; win% her zaman bu deterministik motordan gelir.
 */
/** Piyasa (AGF/ganyan) ağırlığı — backtest ile seçildi (bkz. qa/backtest-20261013). */
export const MARKET_WEIGHT = 1;

export function scoreField(
  horses: SimHorseInput[],
  ctx: SimContext = {},
): HorseSimScore[] {
  if (!horses.length) return [];

  const scored: HorseSimScore[] = horses.map((h) => {
    const { rawScore, components } = computeRawScore(h, ctx);
    return {
      horseId: h.id,
      horseName: h.name,
      rawScore: finiteOr(rawScore, 0),
      winPercent: 0,
      winProb: 0,
      scratched: isScratched(h),
      components,
    };
  });

  const active = scored
    .map((s, i) => ({ s, h: horses[i] }))
    .filter(({ s }) => !s.scratched);

  if (active.length > 0) {
    // Softmax (heuristik) — yalnız koşan atlar
    const TEMP = 18;
    const maxRaw = Math.max(...active.map(({ s }) => s.rawScore));
    const exps = active.map(({ s }) => Math.exp((s.rawScore - maxRaw) / TEMP));
    const softSum = exps.reduce((a, b) => a + b, 0);
    const soft = exps.map((e) => (softSum > 0 ? e / softSum : 1 / active.length));

    const agf = active.map(({ h }) => {
      const v = h.agf;
      return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
    });
    const agfCount = agf.filter((v) => v != null).length;
    const useAgf = agfCount >= Math.max(1, Math.ceil(active.length / 2));

    let probs = soft;
    if (useAgf) {
      // AGF'si eksik atların payı = kendi softmax payları; kalan kütle AGF oranında dağıtılır.
      const missingMass = soft.reduce((acc, p, i) => (agf[i] == null ? acc + p : acc), 0);
      const knownSum = agf.reduce<number>((acc, v) => acc + (v ?? 0), 0);
      const agfDist = agf.map((v, i) =>
        v == null ? soft[i] : (1 - missingMass) * (v / knownSum),
      );
      // Backtest 2026-10-13 (qa/backtest-20261013, kronolojik holdout): piyasa (AGF + ganyan) payı
      // heuristik softmax ile karıştırılmadan kullanıldığında test log-loss 1.970→1.836, top-1 %28.9→%34.9.
      // AGF ve ganyan oranı varsa ikisinin ortalaması; heuristik yalnız eksik atların payını doldurur.
      const oddsInv = active.map(({ h }) => {
        const o = h.liveOdds;
        return typeof o === 'number' && Number.isFinite(o) && o > 1 ? 1 / o : null;
      });
      const oddsCount = oddsInv.filter((v) => v != null).length;
      let market = agfDist;
      if (oddsCount === active.length) {
        const oSum = oddsInv.reduce<number>((acc, v) => acc + (v ?? 0), 0);
        market = agfDist.map((p, i) => 0.5 * p + 0.5 * ((oddsInv[i] as number) / oSum));
      }
      probs = market.map((p, i) => MARKET_WEIGHT * p + (1 - MARKET_WEIGHT) * soft[i]);
    }
    const total = probs.reduce((a, b) => a + b, 0);
    probs = probs.map((p) => Math.min(1, Math.max(0, total > 0 ? p / total : 1 / probs.length)));
    const rounded = roundPercentsTo100(probs);
    active.forEach(({ s }, i) => {
      s.winProb = probs[i];
      s.winPercent = rounded[i];
    });
  }

  scored.sort((a, b) => (a.scratched === b.scratched ? b.rawScore - a.rawScore : a.scratched ? 1 : -1));
  return scored;
}

/**
 * Ham skordan animasyon taban hızı (0.35–1.55) + seeded küçük gürültü.
 * Gürültü oranı ~±8%; seed yoksa 0 gürültü (tam deterministik).
 */
export function speedFromScores(
  rawScore: number,
  minScore: number,
  maxScore: number,
  chaosSeed?: number,
  horseId?: string,
): number {
  const range = Math.max(0.1, maxScore - minScore);
  const normalized = (rawScore - minScore) / range;
  let speed = 0.4 + normalized * 1.15;
  if (chaosSeed != null) {
    const rng = createSeededRng(hashSeed(chaosSeed, horseId));
    speed += (rng() - 0.5) * 0.16; // ±0.08
  }
  return Math.max(0.32, speed);
}

/**
 * Tek bacak isabet %: seçilen (benzersiz, koşan) atların yuvarlanmamış olasılık toplamı.
 * Aynı bacaktaki seçimler "bunlardan biri kazanır" → toplanır, [0,100] aralığına kıstırılır.
 */
export function legWinPercent(
  selectedIds: string[],
  fieldScores: HorseSimScore[],
): number {
  if (!selectedIds.length || !fieldScores.length) return 0;
  const byId = new Map(fieldScores.map((f) => [f.horseId, f]));
  const sum = [...new Set(selectedIds)].reduce((acc, id) => {
    const f = byId.get(id);
    if (!f || f.scratched) return acc;
    return acc + finiteOr(f.winProb ?? f.winPercent / 100, 0);
  }, 0);
  return Math.min(100, Math.max(0, sum * 100));
}

/**
 * Çok bacaklı kupon (çifte, 3'lü…6'lı ganyan) birleşik kazanma %.
 * Bacaklar AYRI koşulardır (bağımsızlık varsayımı): ticket% = ∏(leg%/100) × 100.
 * %0'lık bir bacak kuponu %0 yapar (eskiden yok sayılıp kupon şişiyordu).
 * Sonuç yuvarlanmaz; gösterim formatWinPercent ile yapılır.
 */
export function ticketWinPercent(legPercents: number[]): number {
  if (!legPercents.length) return 0;
  const product = legPercents.reduce(
    (acc, p) => acc * (Math.min(100, Math.max(0, finiteOr(p, 0))) / 100),
    1,
  );
  return Math.min(100, Math.max(0, product * 100));
}

/** UI için kazanma % metni (% işareti olmadan). Çok küçük değerler '<0.01'. */
export function formatWinPercent(p: number): string {
  if (!Number.isFinite(p) || p <= 0) return '0';
  if (p >= 100) return '100';
  if (p >= 1) return p.toFixed(1);
  if (p >= 0.01) return p.toFixed(2);
  return '<0.01';
}

/**
 * Harville: sıralı bitiş olasılığı (sıralı ikili / üçlü / tabela).
 * P(a,b,c) = p_a × p_b/(1−p_a) × p_c/(1−p_a−p_b). Sonuç % olarak.
 */
export function harvilleOrderedPercent(orderIds: string[], fieldScores: HorseSimScore[]): number {
  if (!orderIds.length || new Set(orderIds).size !== orderIds.length) return 0;
  const byId = new Map(fieldScores.filter((f) => !f.scratched).map((f) => [f.horseId, finiteOr(f.winProb, 0)]));
  let prob = 1;
  let used = 0;
  for (const id of orderIds) {
    const p = byId.get(id);
    if (p == null || p <= 0) return 0;
    const rest = 1 - used;
    if (rest <= 1e-12) return 0;
    prob *= Math.min(1, p / rest);
    used += p;
  }
  return Math.min(100, Math.max(0, prob * 100));
}

/** Sırasız ilk-N (ör. TJK "ikili": iki at herhangi bir sırada ilk iki) — Harville permütasyon toplamı. */
export function harvilleUnorderedPercent(ids: string[], fieldScores: HorseSimScore[]): number {
  const uniq = [...new Set(ids)];
  if (uniq.length !== ids.length || !uniq.length) return 0;
  const perms = (arr: string[]): string[][] =>
    arr.length <= 1 ? [arr] : arr.flatMap((x, i) => perms([...arr.slice(0, i), ...arr.slice(i + 1)]).map((r) => [x, ...r]));
  const sum = perms(uniq).reduce((acc, order) => acc + harvilleOrderedPercent(order, fieldScores), 0);
  return Math.min(100, Math.max(0, sum));
}

export interface CouponLegInput {
  /** Bu bacakta seçilen at id'leri */
  selectedIds: string[];
  /** Bu bacağın koşusundaki tüm atlar (her bacak AYRI koşu) */
  horses: SimHorseInput[];
  ctx?: SimContext;
}

export interface CouponWinEstimate {
  /** Birleşik kupon kazanma % (tek bacak = o seçim; çok bacak = bacakların çarpımı) */
  winPercent: number;
  legPercents: number[];
  fieldScores: HorseSimScore[][];
}

/**
 * Kupon simülasyonu için tek giriş. Her bacak kendi koşusunun alanıyla skorlanır.
 * Boş bacaklar atlanır; alanda olmayan/koşmaz seçimler 0 katkı verir.
 */
export function estimateCouponWinPercent(legs: CouponLegInput[]): CouponWinEstimate {
  const used = legs.filter((l) => l.selectedIds.length > 0);
  if (!used.length) return { winPercent: 0, legPercents: [], fieldScores: [] };
  const fieldScores = used.map((l) => scoreField(l.horses, l.ctx));
  const legPercents = used.map((l, i) => legWinPercent(l.selectedIds, fieldScores[i]));
  return { winPercent: ticketWinPercent(legPercents), legPercents, fieldScores };
}

/**
 * Gemini yok/hata: deterministik heuristik açıklama (saf rastgele skor YOK).
 */
export function geminiFallbackAnalysis(
  horse: SimHorseInput,
  race?: Partial<Race> | { name?: string; trackType?: string },
  weather?: { condition?: string; temp?: number; moisture?: string; precipitation?: number },
  lang: string = 'tr',
): { score: number; analysisText: string; recommendation: string; source: 'heuristic' } {
  const en = lang !== 'tr';
  const ctx: SimContext = {
    trackType: (race as Race)?.trackType,
    precipitation: weather?.precipitation,
  };
  const { rawScore, components } = computeRawScore(horse, ctx);
  // 0–100 ölçeğine sıkıştır (tipik ham ~40–120)
  const score = Math.max(
    15,
    Math.min(95, Math.round(20 + (rawScore / 140) * 75)),
  );

  const bits: string[] = [];
  if (components.form >= 15) bits.push(en ? 'recent form is positive' : 'son formu olumlu');
  else if (components.form <= 6) bits.push(en ? 'recent form looks weak' : 'son formu zayıf görünüyor');
  if (components.agf >= 8) bits.push(en ? 'there is AGF support' : 'AGF desteği var');
  if (components.odds >= 12) bits.push(en ? 'market odds signal a favourite' : 'piyasa oranı favori sinyali veriyor');
  if (components.weather >= 6) bits.push(en ? 'good ground/weather fit' : 'zemin/hava uyumu iyi');
  else if (components.weather <= -6) bits.push(en ? 'ground fit is risky' : 'zemin uyumu riskli');
  if (components.jockey >= 5) bits.push(en ? 'jockey contribution is positive' : 'jokey katkısı pozitif');
  if (components.calibration > 0) bits.push(en ? 'recent-result calibration supports it' : 'yakın sonuç kalibrasyonu destekliyor');

  const summary =
    bits.length > 0
      ? bits.join('; ')
      : en ? 'a neutral profile with the available programme fields' : 'mevcut program alanlarıyla nötr bir profil';

  const analysisText = en
    ? `Virtual heuristic (Gemini off/error): score ${score}% for ${horse.name}. ` + `${summary}. This is a virtual simulation analysis; it is not a real TPD sensor or a bet.`
    : `Sanal heuristik (Gemini kapalı/hata): ${horse.name} için skor %${score}. ` +
    `${summary}. Bu bir sanal simülasyon analizidir; gerçek TPD sensörü veya bahis değildir.`;

  let recommendation = en ? '🟡 Standard fit' : '🟡 Standart Uyum';
  if (score >= 75) recommendation = en ? '🟢 Strong fit (virtual)' : '🟢 Güçlü Uyum (sanal)';
  else if (score <= 40) recommendation = en ? '🔴 Weak fit (virtual)' : '🔴 Zayıf Uyum (sanal)';

  return { score, analysisText, recommendation, source: 'heuristic' };
}

/**
 * Sonuç scrape satırlarını düz listeye çevir (soft-fail).
 */
export function flattenResults(results: unknown): SimResultRow[] {
  if (!results) return [];
  try {
    const rows: SimResultRow[] = [];
    const arr = Array.isArray(results) ? results : [];
    for (const block of arr) {
      if (!block) continue;
      if (Array.isArray((block as any).horses)) {
        for (const h of (block as any).horses) {
          rows.push({
            horseName: h.horseName || h.name,
            finish: h.finish ?? h.position ?? null,
            jockey: h.jockey,
          });
        }
      } else if ((block as any).horseName || (block as any).name) {
        rows.push({
          horseName: (block as any).horseName || (block as any).name,
          finish: (block as any).finish ?? (block as any).position ?? null,
          jockey: (block as any).jockey,
        });
      }
    }
    return rows;
  } catch {
    return [];
  }
}
