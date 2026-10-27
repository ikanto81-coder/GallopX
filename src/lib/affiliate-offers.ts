/**
 * Affiliate & House-Ad offers for GallopX ad slots — product/service & own-brand cross-promo only, NEVER betting/gambling.
 * Categories: binicilik (giyim/teçhizat), durbun, otel, ulasim, ekosistem (Ismail's own projects).
 * REAL ID in use: Amazon Associates tag 'cairakuzey-20' — shown worldwide incl. TR alongside Ismail's own projects (House Ads).
 * Partners from /workspace/gallopx/AFFILIATE-PARTNERS.md are PLACEHOLDERS: env AFF_<KEY>_URL (full tracked link from the
 * partner dashboard) — empty = hidden. Never invent IDs. Served to the client by /api/affiliate-config.
 */
import type { AffiliateOffer, Network } from './affiliate-geo';
export const AMAZON_US_TAG = 'cairakuzey-20';
export type Category = 'binicilik' | 'durbun' | 'otel' | 'ulasim' | 'ekosistem';
export type Offer = AffiliateOffer & {
  category: Category;
  subtitle?: string;
  badge?: string;
  cta?: string;
  brand?: string;
  isHouseAd?: boolean;
};

const az = (q: string) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}&tag=${AMAZON_US_TAG}`;
const azTr = (q: string) => `https://www.amazon.com.tr/s?k=${encodeURIComponent(q)}&tag=${AMAZON_US_TAG}`;

export const AMAZON_OFFERS: Offer[] = [
  {
    id: 'az-riding-apparel',
    category: 'binicilik',
    network: 'amazon',
    countries: ['*'],
    url: az('equestrian riding apparel'),
    label: 'Binicilik giyimi · Riding apparel (Amazon)',
    subtitle: 'Profesyonel binicilik kıyafetleri, kask, eldiven ve ekipman fırsatları',
    badge: 'Reklam / Affiliate',
    cta: 'Amazon’da İncele →',
    brand: 'Amazon Associates',
    active: true,
    weight: 2,
  },
  {
    id: 'az-tack',
    category: 'binicilik',
    network: 'amazon',
    countries: ['*'],
    url: az('horse tack equipment'),
    label: 'Binicilik teçhizatı · Horse tack (Amazon)',
    subtitle: 'Eyer, bakım setleri ve binicilik aksesuarlarında seçilmiş ürünler',
    badge: 'Reklam / Affiliate',
    cta: 'Amazon’da İncele →',
    brand: 'Amazon Associates',
    active: true,
    weight: 2,
  },
  {
    id: 'az-binoculars',
    category: 'durbun',
    network: 'amazon',
    countries: ['*'],
    url: az('binoculars'),
    label: 'Dürbünler · Binoculars (Amazon)',
    subtitle: 'Hipodrom, yarış izleme ve doğa gözlemi için yüksek netlikli dürbünler',
    badge: 'Reklam / Affiliate',
    cta: 'Fırsatları Gör →',
    brand: 'Amazon Associates',
    active: true,
    weight: 2,
  },
  {
    id: 'az-travel-hotel',
    category: 'otel',
    network: 'amazon',
    countries: ['*'],
    url: az('travel luggage carry on'),
    label: 'Otel/seyahat için bavul & aksesuar · Travel gear (Amazon)',
    subtitle: 'Kabin boy valiz, seyahat düzenleyici ve konaklama aksesuarları',
    badge: 'Reklam / Affiliate',
    cta: 'Amazon’da İncele →',
    brand: 'Amazon Associates',
    active: true,
    weight: 2,
  },
  {
    id: 'az-transport',
    category: 'ulasim',
    network: 'amazon',
    countries: ['*'],
    url: az('travel adapter neck pillow'),
    label: 'Yolculuk aksesuarları · Travel accessories (Amazon)',
    subtitle: 'Boyun yastığı, hızlı şarj adaptörü, powerbank ve seyahat konfor ürünleri',
    badge: 'Reklam / Affiliate',
    cta: 'Amazon’da İncele →',
    brand: 'Amazon Associates',
    active: true,
    weight: 2,
  },
  {
    id: 'az-tr-optics-watch',
    category: 'durbun',
    network: 'amazon',
    countries: ['TR'],
    url: azTr('profesyonel dürbün kronometre akıllı saat'),
    label: 'Hipodrom Dürbünleri & Akıllı Saatler · Amazon.com.tr',
    subtitle: 'Yarış takibi için HD dürbünler, kronometreli spor saatleri ve outdoor ekipmanlar',
    badge: 'Reklam / Affiliate',
    cta: 'Amazon TR’de Gör →',
    brand: 'Amazon.com.tr',
    active: true,
    weight: 3,
  },
  {
    id: 'az-tr-outdoor-travel',
    category: 'ulasim',
    network: 'amazon',
    countries: ['TR'],
    url: azTr('seyahat sırt çantası termos powerbank'),
    label: 'Seyahat & Outdoor Ekipmanları · Amazon.com.tr',
    subtitle: 'Termos, su geçirmez çanta, taşınabilir şarj ve hipodrom günü aksesuarları',
    badge: 'Reklam / Affiliate',
    cta: 'Amazon TR’de Gör →',
    brand: 'Amazon.com.tr',
    active: true,
    weight: 2,
  },
];

/** House Ads: Ismail's own live projects — cross-promotion alongside Amazon affiliate links. */
export const HOUSE_ADS: Offer[] = [
  {
    id: 'house-cairastore',
    category: 'ekosistem',
    network: 'partnerstack',
    countries: ['*'],
    url: 'https://cairastore.com?utm_source=gallopx&utm_medium=banner&utm_campaign=house_ads',
    label: 'Caira Store · El Yapımı Örgü & Özel Tasarım Koleksiyonu',
    subtitle: 'Seçilmiş el emeği örgü ürünler, butik aksesuarlar ve özel tasarım hediyelikler — cairastore.com',
    badge: 'Önerilen Proje · Sponsorlu',
    cta: 'Mağazayı Keşfet →',
    brand: 'Caira Store',
    isHouseAd: true,
    active: true,
    weight: 3,
  },
  {
    id: 'house-campora',
    category: 'otel',
    network: 'partnerstack',
    countries: ['*'],
    url: 'https://campora.cairakuzey.cloud?utm_source=gallopx&utm_medium=banner&utm_campaign=house_ads',
    label: 'Campora · Kamp, Karavan & Akıllı Rota Planlayıcı',
    subtitle: 'Türkiye ve Avrupa’da doğa kamp alanları, karavan rotaları ve ekipman rehberi',
    badge: 'Önerilen Proje · Sponsorlu',
    cta: 'Rotaları İncele →',
    brand: 'Campora',
    isHouseAd: true,
    active: true,
    weight: 3,
  },
  {
    id: 'house-affilieightx',
    category: 'ekosistem',
    network: 'partnerstack',
    countries: ['*'],
    url: 'https://affilieightx.com?utm_source=gallopx&utm_medium=banner&utm_campaign=house_ads',
    label: 'AffilieightX (A8) · Yapay Zekâ Affiliate & Sosyal Medya Otomasyonu',
    subtitle: '11 mağazalı ürün radarı, sesli video üretimi ve otomatik sosyal medya paylaşım platformu',
    badge: 'Önerilen Proje · Sponsorlu',
    cta: 'A8’i Dene →',
    brand: 'AffilieightX · A8',
    isHouseAd: true,
    active: true,
    weight: 3,
  },
  {
    id: 'house-sleepybaby',
    category: 'ekosistem',
    network: 'partnerstack',
    countries: ['*'],
    url: 'https://sleepybaby.cairakuzey.cloud?utm_source=gallopx&utm_medium=banner&utm_campaign=house_ads',
    label: 'SleepyBaby · Bebek Uyku Sesleri & Akıllı Rutin Asistanı',
    subtitle: 'Ebeveynler için lisanslı sakinleştirici beyaz gürültü, ninniler ve uyku takibi',
    badge: 'Önerilen Proje · Sponsorlu',
    cta: 'Uygulamayı Aç →',
    brand: 'SleepyBaby',
    isHouseAd: true,
    active: true,
    weight: 3,
  },
  {
    id: 'house-aetheria',
    category: 'ulasim',
    network: 'partnerstack',
    countries: ['*'],
    url: 'https://aetheria.cairakuzey.cloud?utm_source=gallopx&utm_medium=banner&utm_campaign=house_ads',
    label: 'Aetheria · Ege VIP Seyahat, Yat & Özel Transfer Deneyimleri',
    subtitle: 'Özel yat kiralama, VIP havalimanı transferi ve kişiye özel Ege tatil rotaları',
    badge: 'Önerilen Proje · Sponsorlu',
    cta: 'Deneyimleri Gör →',
    brand: 'Aetheria',
    isHouseAd: true,
    active: true,
    weight: 3,
  },
];

const EU = ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'IE', 'PT', 'SE', 'DK', 'FI', 'PL', 'CZ', 'GR'];
/** Placeholder partner slots (hidden until AFF_<KEY>_URL is set on the server). */
export const PARTNER_PLACEHOLDERS: { key: string; network: Network | 'inhouse'; category: Category; countries: string[]; label: string }[] = [
  { key: 'TRAVELPAYOUTS_HOTEL', network: 'inhouse', category: 'otel', countries: ['*'], label: 'Otel fırsatları · Hotels (Travelpayouts)' },
  { key: 'TRAVELPAYOUTS_FLIGHTS', network: 'inhouse', category: 'ulasim', countries: ['*'], label: 'Uçak bileti · Flights (Travelpayouts)' },
  { key: 'BOOKING', network: 'awin', category: 'otel', countries: ['*'], label: 'Hipodrom yakını oteller · Booking.com' },
  { key: 'EXPEDIA', network: 'inhouse', category: 'otel', countries: ['US', 'GB', ...EU], label: 'Hotels.com / Expedia' },
  { key: 'DISCOVERCARS', network: 'inhouse', category: 'ulasim', countries: ['*'], label: 'Araç kiralama · Discover Cars' },
  { key: 'OMIO', network: 'inhouse', category: 'ulasim', countries: ['GB', ...EU], label: 'Tren & otobüs · Omio' },
  { key: 'HORZE', network: 'inhouse', category: 'binicilik', countries: ['GB', 'US', ...EU, 'NO', 'ZA'], label: 'Binicilik giyim & teçhizat · Horze' },
  { key: 'SMARTPAK', network: 'impact', category: 'binicilik', countries: ['US'], label: 'SmartPak Equine' },
  { key: 'DECATHLON', network: 'awin', category: 'binicilik', countries: ['*'], label: 'Decathlon binicilik' },
  { key: 'OPTICSPLANET', network: 'awin', category: 'durbun', countries: ['US'], label: 'Dürbünler · OpticsPlanet' },
  { key: 'BINOCULARBASE', network: 'inhouse', category: 'durbun', countries: ['GB', ...EU], label: 'Binocular Base' },
  { key: 'AMAZON_TR', network: 'amazon', category: 'binicilik', countries: ['TR'], label: 'Amazon.com.tr' },
  { key: 'TRENDYOL', network: 'trendyol', category: 'binicilik', countries: ['TR'], label: 'Trendyol binicilik & dürbün' },
];

/**
 * Strict Competitor, Horse-Racing Tipster & Betting/Gambling Blocklist:
 * Blocks all betting/casino keywords AND competing horse-racing tipster/bulletin domains.
 */
const BANNED = /\b(bet|betting|casino|bahis|kumar|gambl|poker|slot|roulette|iddaa|ganyan|nesine|misli|bilyoner|tuttur|oley|atvel|taytv|liderform|altili|altılı|tahmin|banko|kupondaş|hipodromx)\b|tjk\.org|ganyan\.com|liderform\.com|atniko|racingpost\.com|timeform\.com|equibase\.com|twinSpires|betfair|bet365|1xbet/i;

export const isSafeOffer = (o: { url: string; label: string; subtitle?: string }) =>
  !BANNED.test(`${o.url} ${o.label} ${o.subtitle || ''}`);

/** Build active partner offers from server-provided URLs; only https, only safe, empty → hidden. */
export function partnerOffers(urls: Record<string, string | null | undefined>): Offer[] {
  return PARTNER_PLACEHOLDERS.flatMap((p) => {
    const u = (urls[p.key] || '').trim();
    if (!/^https:\/\//.test(u)) return [];
    const o: Offer = {
      id: `p-${p.key.toLowerCase()}`,
      category: p.category,
      network: (p.network === 'inhouse' ? 'partnerstack' : p.network) as Network,
      countries: p.countries,
      url: u,
      label: p.label,
      badge: 'Reklam / Affiliate',
      cta: 'Fırsatı Gör →',
      active: true,
      weight: 3,
    };
    return isSafeOffer(o) ? [o] : [];
  });
}

/** Partner offers first (weight 3), Amazon (cairakuzey-20) + House Ads always active and safe. */
export const allOffers = (urls: Record<string, string | null | undefined> = {}): Offer[] =>
  [...partnerOffers(urls), ...AMAZON_OFFERS, ...HOUSE_ADS].filter(isSafeOffer);

export const SAFE_OFFERS = allOffers();
export const AFFILIATE_OFFERS = AMAZON_OFFERS.filter((o) => o.url.startsWith('https://www.amazon.com/'));
