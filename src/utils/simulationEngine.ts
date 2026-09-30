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
  /** Alandaki diğer atlara göre tahmini kazanma yüzdesi (0–100, toplam ≈ 100) */
  winPercent: number;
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
  const fitness = horse.condition?.fitness ?? 75;
  const stamina = horse.condition?.stamina ?? 75;
  const injury = horse.condition?.injuryRisk ?? 10;
  const gallopRating = horse.gallops?.[0]?.rating ?? 5;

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

  const rawScore =
    condition + form + agf + odds + weight + jockey + weather + calibration;

  return { rawScore, components };
}

/**
 * Alan skorları + kazanma yüzdeleri (toplam ≈ 100).
 *
 * Kaynak önceliği (en doğru tahmine yakın):
 * 1) AGF varsa (≥ yarısı dolu): AGF normalize % ile heuristik softmax karışımı
 *    (AGF TJK ağırlıklı form/piyasa yüzdesidir; softmax aynı motorun ham skorundan).
 * 2) AGF yoksa: yalnızca heuristik softmax (sıcaklık ≈ 18 — aşırı favori şişirmesini azaltır).
 *
 * Gemini açıklama katmanıdır; win% her zaman bu deterministik motordan gelir.
 */
export function scoreField(
  horses: SimHorseInput[],
  ctx: SimContext = {},
): HorseSimScore[] {
  if (!horses.length) return [];

  const scored = horses.map((h) => {
    const { rawScore, components } = computeRawScore(h, ctx);
    return {
      horseId: h.id,
      horseName: h.name,
      rawScore,
      winPercent: 0,
      components,
    };
  });

  // Softmax (heuristik)
  const TEMP = 18; // daha yumuşak → gerçekçi alan dağılımı
  const maxRaw = Math.max(...scored.map((s) => s.rawScore));
  const exps = scored.map((s) => Math.exp((s.rawScore - maxRaw) / TEMP));
  const softSum = exps.reduce((a, b) => a + b, 0) || 1;
  const softPct = exps.map((e) => (e / softSum) * 100);

  // AGF normalize (geçerli AGF'li atlar ≥ alanın yarısıysa karıştır)
  const agfValues = horses.map((h) =>
    h.agf != null && Number.isFinite(h.agf) && h.agf > 0 ? h.agf : null,
  );
  const agfCount = agfValues.filter((v) => v != null).length;
  const useAgf = agfCount >= Math.max(1, Math.ceil(horses.length / 2));
  let agfPct: number[] | null = null;
  if (useAgf) {
    const filled = agfValues.map((v, i) => v ?? Math.max(0.5, softPct[i] * 0.1));
    const agfSum = filled.reduce((a, b) => a + b, 0) || 1;
    agfPct = filled.map((v) => (v / agfSum) * 100);
  }

  scored.forEach((s, i) => {
    // AGF ağırlıklı: en doğru piyasa/form tahmini + heuristik ince ayar
    const blended = agfPct
      ? 0.7 * agfPct[i] + 0.3 * softPct[i]
      : softPct[i];
    s.winPercent = Math.round(blended * 10) / 10;
  });

  // Yuvarlama kayması düzeltmesi (en yüksek skora ekle)
  scored.sort((a, b) => b.rawScore - a.rawScore);
  const total = scored.reduce((a, s) => a + s.winPercent, 0);
  if (scored.length && Math.abs(total - 100) > 0.05) {
    scored[0].winPercent = Math.round((scored[0].winPercent + (100 - total)) * 10) / 10;
  }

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
 * Tek bacak isabet %: seçilen atların alan win% toplamı (banko/çoklu seçim).
 * Aynı bacaktaki seçimler "bunlardan biri kazanır" → toplanır (tavan 100).
 */
export function legWinPercent(
  selectedIds: string[],
  fieldScores: HorseSimScore[],
): number {
  if (!selectedIds.length || !fieldScores.length) return 0;
  const byId = new Map(fieldScores.map((f) => [f.horseId, f.winPercent]));
  const sum = selectedIds.reduce((acc, id) => acc + (byId.get(id) ?? 0), 0);
  return Math.min(100, Math.round(sum * 10) / 10);
}

/**
 * Çok bacaklı kupon birleşik kazanma %.
 * Bağımsız bacak varsayımı (ayrı koşular): ticket% = ∏(leg%/100) × 100
 * Tek bacak: doğrudan o bacak %.
 * Not: çok küçük ürünler 3 ondalığa kadar korunur (eski yuvarlama %0.0'a düşürüyordu).
 */
export function ticketWinPercent(legPercents: number[]): number {
  const valid = legPercents.filter((p) => p > 0);
  if (!valid.length) return 0;
  if (valid.length === 1) return Math.round(valid[0] * 10) / 10;
  const product = valid.reduce((acc, p) => acc * (p / 100), 1) * 100;
  // Çok bacaklı 6'lı gibi ürünler çok küçük olabilir — 0.0'a ezme
  if (product >= 1) return Math.round(product * 10) / 10;
  if (product >= 0.01) return Math.round(product * 100) / 100;
  if (product >= 0.0001) return Math.round(product * 10000) / 10000;
  if (product > 0) return 0.0001;
  return 0;
}

/** UI için tahmini kazanma % metni */
export function formatWinPercent(p: number): string {
  if (!Number.isFinite(p) || p <= 0) return '0.0';
  if (p >= 1) return p.toFixed(1);
  if (p >= 0.01) return p.toFixed(2);
  if (p >= 0.0001) return p.toFixed(4);
  if (p > 0) return '<0.0001';
  return '0.0';
}

export interface CouponWinEstimate {
  /** Birleşik kupon kazanma % (tek bacak = o seçim; çok bacak = çarpım) */
  winPercent: number;
  legPercents: number[];
  fieldScores: HorseSimScore[];
}

/**
 * Kupon simülasyonu için tek giriş: alanı scoreField ile (yeniden) hesapla,
 * seçili at eksikse bile saçma % gösterme — her zaman motor çıktısı kullan.
 *
 * legs: her eleman bir bacakta seçilen at id listesi (boş bacaklar atlanır).
 */
export function estimateCouponWinPercent(
  legs: string[][],
  horses: SimHorseInput[],
  ctx: SimContext = {},
): CouponWinEstimate {
  const fieldScores = scoreField(horses, ctx);
  if (!fieldScores.length) {
    return { winPercent: 0, legPercents: [], fieldScores: [] };
  }
  const scoredIds = new Set(fieldScores.map((s) => s.horseId));
  // Seçimde alana dahil olmayan id varsa — alan zaten yeniden skorlandı;
  // eşleşmeyen id'ler legWinPercent'te 0 katkı verir (saçma stub yok).
  const legPercents = legs
    .filter((leg) => leg.length > 0)
    .map((leg) => {
      const known = leg.filter((id) => scoredIds.has(id));
      // Hiçbiri alanda yoksa 0 (analiz yok / yanlış id) — rastgele % uydurma
      return known.length ? legWinPercent(known, fieldScores) : 0;
    });
  return {
    winPercent: ticketWinPercent(legPercents),
    legPercents,
    fieldScores,
  };
}

/**
 * Gemini yok/hata: deterministik heuristik açıklama (saf rastgele skor YOK).
 */
export function geminiFallbackAnalysis(
  horse: SimHorseInput,
  race?: Partial<Race> | { name?: string; trackType?: string },
  weather?: { condition?: string; temp?: number; moisture?: string; precipitation?: number },
): { score: number; analysisText: string; recommendation: string; source: 'heuristic' } {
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
  if (components.form >= 15) bits.push('son formu olumlu');
  else if (components.form <= 6) bits.push('son formu zayıf görünüyor');
  if (components.agf >= 8) bits.push('AGF desteği var');
  if (components.odds >= 12) bits.push('piyasa oranı favori sinyali veriyor');
  if (components.weather >= 6) bits.push('zemin/hava uyumu iyi');
  else if (components.weather <= -6) bits.push('zemin uyumu riskli');
  if (components.jockey >= 5) bits.push('jokey katkısı pozitif');
  if (components.calibration > 0) bits.push('yakın sonuç kalibrasyonu destekliyor');

  const summary =
    bits.length > 0
      ? bits.join('; ')
      : 'mevcut program alanlarıyla nötr bir profil';

  const analysisText =
    `Sanal heuristik (Gemini kapalı/hata): ${horse.name} için skor %${score}. ` +
    `${summary}. Bu bir sanal simülasyon analizidir; gerçek TPD sensörü veya bahis değildir.`;

  let recommendation = '🟡 Standart Uyum';
  if (score >= 75) recommendation = '🟢 Güçlü Uyum (sanal)';
  else if (score <= 40) recommendation = '🔴 Zayıf Uyum (sanal)';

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
