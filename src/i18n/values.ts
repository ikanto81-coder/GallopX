/**
 * Language helpers for DATA values (bet-type names, track / weather values, race names, horse age-sex-colour).
 * TR text stays exactly as the source data; EN (and ES → EN) are mapped from it.
 */
import type { BetType } from '../lib/coupon-prob';

export const BET_NAME: Record<string, { tr: string; en: string }> = {
  ganyan: { tr: 'Ganyan', en: 'Win' },
  plase: { tr: 'Plase', en: 'Place' },
  ikili: { tr: 'İkili', en: 'Quinella' },
  sirali_ikili: { tr: 'Sıralı İkili', en: 'Exacta' },
  plase_ikili: { tr: 'Plase İkili', en: 'Place Quinella' },
  uclu: { tr: 'Sıralı Üçlü', en: 'Trifecta' },
  tabela: { tr: 'Tabela (Dörtlü)', en: 'Superfecta (Tabela)' },
  sirali_besli: { tr: 'Sıralı Beşli', en: 'Super High Five' },
  cifte: { tr: 'Çifte', en: 'Daily Double' },
  g3: { tr: "3'lü Ganyan", en: 'Pick 3' },
  g4: { tr: "4'lü Ganyan", en: 'Pick 4' },
  g5: { tr: "5'li Ganyan", en: 'Pick 5' },
  g6: { tr: "6'lı Ganyan (Altılı)", en: 'Pick 6 (Altılı)' },
  g7: { tr: "7'li Ganyan", en: 'Pick 7' },
};
export const BET_DESC_EN: Record<string, string> = {
  ganyan: 'One of the chosen horses wins',
  plase: 'Chosen horse finishes top 2 (≤7 runners) / top 3 (≥8 runners)',
  ikili: 'Two chosen horses finish first and second, in any order',
  sirali_ikili: 'Pick 1st and 2nd in the right order',
  plase_ikili: 'Both chosen horses finish in the top 3, in any order',
  uclu: 'Pick the top three in the right order',
  tabela: 'Pick the top four in the right order',
  sirali_besli: 'Pick the top five in the right order',
  cifte: 'Winners of 2 consecutive races',
  g3: 'Winners of 3 races',
  g4: 'Winners of 4 races',
  g5: 'Winners of 5 races',
  g6: 'Winners of 6 races',
  g7: 'Winners of 7 races',
};
const isTr = (lang?: string) => !lang || lang === 'tr';
export const betName = (id: string, lang?: string, fallback?: string): string => {
  const r = BET_NAME[id];
  if (!r) return fallback || id;
  return isTr(lang) ? r.tr : r.en;
};
export const betDesc = (id: string, lang: string | undefined, trDesc: string): string => (isTr(lang) ? trDesc : BET_DESC_EN[id] || trDesc);

/** Exact TR data value → EN (track surface, ground condition, weather, wind direction ...). */
const VAL_EN: Record<string, string> = {
  'Çim': 'Turf', 'Kum': 'Dirt', 'Sentetik': 'Synthetic',
  'Çim Normal': 'Turf – Normal', 'Kum Normal': 'Dirt – Normal', 'Islak': 'Wet', 'Ağır': 'Heavy',
  'Güneşli': 'Sunny', 'Parçalı Bulutlu': 'Partly cloudy', 'Çok Bulutlu': 'Cloudy', 'Hafif Yağmurlu': 'Light rain', 'Rüzgarlı': 'Windy',
  'Normal (Nem: %15)': 'Normal (Moisture: 15%)', 'Normal (3.3)': 'Normal (3.3)',
  'Ağır (Islak)': 'Heavy (Wet)', 'Yumuşak (4.5)': 'Soft (4.5)', 'Kuru (%5)': 'Dry (5%)', 'Sert (2.8)': 'Firm (2.8)',
  'Kuzeybatı': 'Northwest', 'Güney': 'South', 'Kuzey': 'North', 'Doğu': 'East', 'Batı': 'West', 'Güneydoğu': 'Southeast', 'Güneybatı': 'Southwest', 'Kuzeydoğu': 'Northeast',
  'Düşük': 'Low', 'Orta': 'Medium', 'Yüksek': 'High', 'Sabit': 'Stable', 'İyi': 'Good',
};
export function tvalue(s: unknown, lang?: string): string {
  const v = String(s ?? '');
  if (isTr(lang) || !v) return v;
  const m = v.match(/^(\d+(?:[.,]\d+)?)\s*km\/s\s*(.*)$/);
  if (m) return `${m[1]} km/h${m[2] ? ' ' + (VAL_EN[m[2]] || m[2]) : ''}`;
  return VAL_EN[v] ?? v;
}

/** Race names carry TJK terms (ŞARTLI 3, Handikap 16, Maiden/Satış/DHÖW ...). Map only the known words. */
const RACE_WORDS: [RegExp, string][] = [
  [/ŞARTLI/g, 'CONDITIONS'], [/Sat[ıi]ş/gi, 'Claiming'], [/Handikap/gi, 'Handicap'], [/Dişi/g, 'Fillies & Mares'], [/Maiden/g, 'Maiden'], [/İngiliz/g, 'English'],
];
export function raceNameL(name: string, lang?: string): string {
  if (isTr(lang) || !name) return name;
  let out = name;
  for (const [re, to] of RACE_WORDS) out = out.replace(re, to);
  return out.replace(/(\d+)\.\s*Koşu/g, 'Race $1').replace(/Hipodromu/g, 'Racecourse');
}
/** "1. Koşu 14.30 — ŞARTLI 3 (Şirinyer Hipodromu)" → "Race 1 14.30 — CONDITIONS 3 (Şirinyer Racecourse)". */
export function raceLabelL(label: string, lang?: string): string {
  if (isTr(lang) || !label) return label;
  return raceNameL(label, lang).replace(/(\d+)\.\s*Koşu/g, 'Race $1').replace(/Hipodromu/g, 'Racecourse');
}

/**
 * TJK age / sex / colour cell, e.g. "2y k a" = 2 years, kısrak (female), alazan (chestnut).
 * TR keeps the TJK source text unchanged. EN uses racing abbreviations: "2yo f ch".
 * Sex: a=aygır → h (horse), e=erkek → c (colt, ≤3yo) / h, k|d=kısrak/dişi → f (filly, ≤4yo) / m (mare).
 * Colour: a=alazan ch, b=bay b, d=doru dk b, e=esmer br, k=kır gr, y=yağız bl.
 */
const COLOUR_EN: Record<string, string> = { a: 'ch', b: 'b', d: 'dk b', e: 'br', k: 'gr', y: 'bl' };
export function ageSexColourL(raw: unknown, lang?: string): string {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!s || isTr(lang)) return s;
  const m = s.match(/^(\d+)\s*y?\s*([a-zçğıöşü])?\s*([a-zçğıöşü])?$/i);
  if (!m) return s;
  const age = parseInt(m[1], 10);
  const sx = (m[2] || '').toLowerCase(); const col = (m[3] || '').toLowerCase();
  const sex = sx === 'a' ? 'h' : sx === 'e' ? (age <= 3 ? 'c' : 'h') : sx === 'k' || sx === 'd' ? (age <= 4 ? 'f' : 'm') : sx;
  return [`${age}yo`, sex, col ? COLOUR_EN[col] || col : ''].filter(Boolean).join(' ');
}
export type { BetType };

/** Analysis mode / engine labels (ids and server behaviour unchanged). */
export const MODE_EN: Record<string, { label: string; desc: string }> = {
  basit: { label: 'Simple', desc: 'Statistical engine (Harville), 5,000 simulations.' },
  dengeli: { label: 'Balanced', desc: 'Blend: Statistics + AGF + Form average, 20,000 simulations.' },
  derin: { label: 'Deep research', desc: 'Blend engine + rest/load info (for information only) + 50,000 simulations + AI commentary.' },
};
export const MOTOR_EN: Record<string, string> = { harville: 'Statistics', agf: 'AGF', form: 'Form', karma: 'Blend' };
export const modeLabel = (id: string, trLabel: string, lang?: string) => (isTr(lang) ? trLabel : MODE_EN[id]?.label || trLabel);
export const modeDesc = (id: string, trDesc: string, lang?: string) => (isTr(lang) ? trDesc : MODE_EN[id]?.desc || trDesc);
export const motorLabel = (id: string, trLabel: string, lang?: string) => (isTr(lang) ? trLabel : MOTOR_EN[id] || trLabel);

/** Sponsored / affiliate card copy (exact TR text → EN). Brand names stay as they are. */
const AD_EN: Record<string, string> = {
  'Reklam / Affiliate': 'Ad / Affiliate',
  'Önerilen Proje · Sponsorlu': 'Recommended project · Sponsored',
  'Amazon’da İncele →': 'View on Amazon →', 'Fırsatları Gör →': 'See deals →', 'Amazon TR’de Gör →': 'View on Amazon TR →',
  'Mağazayı Keşfet →': 'Explore the store →', 'Rotaları İncele →': 'Explore routes →', 'A8’i Dene →': 'Try A8 →', 'Uygulamayı Aç →': 'Open the app →', 'Keşfet →': 'Discover →',
  'Binicilik giyimi · Riding apparel (Amazon)': 'Riding apparel (Amazon)',
  'Profesyonel binicilik kıyafetleri, kask, eldiven ve ekipman fırsatları': 'Professional riding clothing, helmets, gloves and equipment deals',
  'Binicilik teçhizatı · Horse tack (Amazon)': 'Horse tack (Amazon)',
  'Eyer, bakım setleri ve binicilik aksesuarlarında seçilmiş ürünler': 'Selected saddles, grooming sets and riding accessories',
  'Dürbünler · Binoculars (Amazon)': 'Binoculars (Amazon)',
  'Hipodrom, yarış izleme ve doğa gözlemi için yüksek netlikli dürbünler': 'High-clarity binoculars for racecourse, race watching and nature observation',
  'Otel/seyahat için bavul & aksesuar · Travel gear (Amazon)': 'Travel gear (Amazon)',
  'Kabin boy valiz, seyahat düzenleyici ve konaklama aksesuarları': 'Cabin-size luggage, travel organisers and accommodation accessories',
  'Yolculuk aksesuarları · Travel accessories (Amazon)': 'Travel accessories (Amazon)',
  'Boyun yastığı, hızlı şarj adaptörü, powerbank ve seyahat konfor ürünleri': 'Neck pillows, fast-charge adapters, power banks and travel comfort items',
  'Hipodrom Dürbünleri & Akıllı Saatler · Amazon.com.tr': 'Racecourse binoculars & smart watches · Amazon.com.tr',
  'Yarış takibi için HD dürbünler, kronometreli spor saatleri ve outdoor ekipmanlar': 'HD binoculars, stopwatch sports watches and outdoor gear for following races',
  'Seyahat & Outdoor Ekipmanları · Amazon.com.tr': 'Travel & outdoor gear · Amazon.com.tr',
  'Termos, su geçirmez çanta, taşınabilir şarj ve hipodrom günü aksesuarları': 'Thermos, waterproof bags, portable chargers and race-day accessories',
  'Caira Store · El Yapımı Örgü & Özel Tasarım Koleksiyonu': 'Caira Store · Handmade Knitwear & Custom Design Collection',
  'Seçilmiş el emeği örgü ürünler, butik aksesuarlar ve özel tasarım hediyelikler — cairastore.com': 'Selected handmade knitwear, boutique accessories and custom-design gifts — cairastore.com',
  'Campora · Kamp, Karavan & Akıllı Rota Planlayıcı': 'Campora · Camping, Caravan & Smart Route Planner',
  'Türkiye ve Avrupa’da doğa kamp alanları, karavan rotaları ve ekipman rehberi': 'Nature camping sites, caravan routes and gear guide across Türkiye and Europe',
  'AffilieightX (A8) · Yapay Zekâ Affiliate & Sosyal Medya Otomasyonu': 'AffilieightX (A8) · AI Affiliate & Social Media Automation',
  '11 mağazalı ürün radarı, sesli video üretimi ve otomatik sosyal medya paylaşım platformu': 'An 11-store product radar, voiced video creation and automatic social media posting platform',
  'SleepyBaby · Bebek Uyku Sesleri & Akıllı Rutin Asistanı': 'SleepyBaby · Baby Sleep Sounds & Smart Routine Assistant',
  'Ebeveynler için lisanslı sakinleştirici beyaz gürültü, ninniler ve uyku takibi': 'Licensed soothing white noise, lullabies and sleep tracking for parents',
};
export const adL = (s: string | undefined, lang?: string): string => (!s || isTr(lang) ? s || '' : AD_EN[s] ?? s);

/** "Şirinyer Hipodromu" → "Şirinyer Racecourse" (names stay, only the generic word is translated). */
export const hippodromeL = (name: string, lang?: string): string => (isTr(lang) || !name ? name : name.replace(/Hipodromu/g, 'Racecourse').replace(/Hipodrom/g, 'Racecourse'));

/** TJK "Şart" (race conditions) text, e.g. "ŞARTLI 3 , 2 Yaşlı İngilizler, 57 kg, 1400 Kum , E.İ.D. : 1.24.15". Known words only. */
export function conditionL(text: string, lang?: string): string {
  if (isTr(lang) || !text) return text;
  return raceNameL(text, lang)
    .replace(/(\d+)\s*Yaşlı(?:lar)?(?:\s*ve\s*yukarı)?/g, (m, n) => `${n}-year-old${/yukarı/.test(m) ? ' and up' : ''}`)
    .replace(/İngilizler/g, 'English-breds').replace(/Araplar/g, 'Arabians')
    .replace(/\bKum\b/g, 'Dirt').replace(/\bÇim\b/g, 'Turf').replace(/\bSentetik\b/g, 'Synthetic')
    .replace(/E\.İ\.D\./g, 'Best time');
}

/** Short TR "why not available" reasons used by the value-analysis panel → EN. Unknown text passes through. */
const WHY_EN: Record<string, string> = {
  'yeterli at yok': 'not enough horses',
  'bu katılımcı sayısı için veri yok': 'no data for this field size',
  'bu tür için gerçek ikramiye verisi yok': 'no real payout data for this bet type',
  'bahis türü yok': 'no bet type',
  'veri yok': 'no data',
  'at listesi yok': 'no horse list',
  "6'lı ganyan çok ayaklı; tek koşu modeliyle hesaplanmıyor": 'Pick 6 is multi-leg; it is not calculated by the single-race model',
  'Ganyan oranı henüz yok; beklenen değer hesaplanamaz.': 'Win odds are not available yet; expected value cannot be calculated.',
  'Bu koşuda model × oran > 1 olan sürpriz at yok.': 'No surprise horse with model × odds > 1 in this race.',
  'Model olasılığı yok': 'No model probability',
  'Gerçek ikramiye verisi yok': 'No real payout data',
  'Yurt dışı · sınırlı veri': 'Abroad · limited data',
  'Bu koşuda oynamayı önermiyoruz — yurt dışı için yeterli backtest yok': 'We do not recommend playing this race — not enough backtest data for abroad',
};
export const whyL = (s: string | undefined, lang?: string): string => (!s || isTr(lang) ? s || '' : WHY_EN[s] ?? s);
