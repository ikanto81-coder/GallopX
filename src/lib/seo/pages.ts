/** Shared SEO page metadata — used by React pages and server index injection. */

export const SEO_DISCLAIMER =
  "GallopX gerçek bahis/kumar sunmaz; çıktılar eğitim, analiz ve sanal olasılık simülasyonudur.";

export type SeoFaq = { question: string; answer: string };

export type SeoPageMeta = {
  path: string;
  title: string;
  description: string;
  h1: string;
  primaryKeyword: string;
  faqs: SeoFaq[];
};

export const SEO_PAGES: SeoPageMeta[] = [
  {
    path: "/analiz",
    title: "At Yarışı Analiz — Veri, Olasılık ve Simülasyon | GallopX",
    description:
      "At yarışı analiz nedir? TJK programı, form, AGF ve risk verisini nasıl okuyacağınızı öğrenin. GallopX ile eğitim, analiz ve sanal olasılık simülasyonu — gerçek bahis değildir.",
    h1: "At Yarışı Analiz: Veriye Dayalı Okuma Rehberi",
    primaryKeyword: "at yarışı analiz",
    faqs: [
      {
        question: "At yarışı analiz nedir?",
        answer:
          "At yarışı analiz; form, jokey-antrenör istatistikleri, pist ve hava koşulları, AGF gibi göstergeleri birlikte yorumlayarak yarış alanını anlamaktır. GallopX bunu eğitim ve sanal simülasyon çerçevesinde sunar; gerçek bahis veya kumar değildir.",
      },
      {
        question: "GallopX at yarışı analizinde hangi verileri kullanır?",
        answer:
          "TJK programı ve ilgili alan verileri, form özeti, risk skorları ve sanal olasılık modelleri. Amaç karar sürecini şeffaflaştırmaktır — garantili sonuç veya kupon vaadi yoktur.",
      },
      {
        question: "Analiz ile tahmin aynı şey midir?",
        answer:
          "Hayır. Analiz, veriyi yapılandırıp olasılıkları tartışmaktır. Tahmin ise tek bir sonuca kilitlenmek anlamına gelebilir. GallopX analiz ve sanal simülasyonu öne çıkarır; 'banko' veya 'garantili' dilinden uzak durur.",
      },
      {
        question: "GallopX gerçek bahis sunuyor mu?",
        answer:
          "Hayır. GallopX gerçek bahis/kumar sunmaz; çıktılar eğitim, analiz ve sanal olasılık simülasyonudur. Para yatırılmaz; TJK veya bahis sitelerine kupon iletilmez.",
      },
    ],
  },
  {
    path: "/agf-analizi",
    title: "AGF Analizi — AGF Nedir, Tablo Nasıl Okunur? | GallopX",
    description:
      "AGF analizi: AGF nedir, tablo nasıl okunur, TJK AGF ile form ve olasılık nasıl birlikte yorumlanır? GallopX eğitim ve analiz odaklı rehber — gerçek bahis değildir.",
    h1: "AGF Analizi: Tanım, Okuma ve Veri Yorumu",
    primaryKeyword: "AGF analizi",
    faqs: [
      {
        question: "AGF nedir?",
        answer:
          "AGF, at yarışında kamuoyu veya piyasa ağırlığını yansıtan bir göstergedir; tek başına 'kazananı kesinleştirmez'. GallopX AGF'yi form, pist ve risk verisiyle birlikte okumayı öğretir.",
      },
      {
        question: "AGF tablosu nasıl okunur?",
        answer:
          "Önce sıralama ve yüzdeleri not edin, sonra form ve mesafe/pist uyumunu karşılaştırın. Yüksek AGF = yüksek ilgi demektir; düşük AGF = ihmal edilen değer alanı olabilir. Hepsi olasılık çerçevesindedir.",
      },
      {
        question: "TJK AGF ile GallopX analizi farkı nedir?",
        answer:
          "TJK AGF kaynak göstergedir. GallopX bu göstergeyi risk modeli ve sanal simülasyon ile birleştirerek eğitim amaçlı bir katman sunar. Gerçek bahis veya iddaa değildir.",
      },
      {
        question: "AGF analizi garantili sonuç verir mi?",
        answer:
          "Hayır. Hiçbir AGF veya model garantili sonuç vermez. GallopX 'garantili', 'banko' gibi ifadeler kullanmaz; çıktılar eğitim, analiz ve sanal olasılık simülasyonudur.",
      },
    ],
  },
  {
    path: "/sanal-kupon",
    title: "Sanal Kupon Olasılık — Simülasyon ile Senaryo Kurma | GallopX",
    description:
      "Sanal kupon olasılık nedir? Kupon simülasyonu ile senaryoları eğitim amaçlı nasıl kurarsınız? GallopX sanal olasılık modeli — gerçek bahis veya kumar değildir.",
    h1: "Sanal Kupon Olasılık: Simülasyon ve Senaryo Eğitimi",
    primaryKeyword: "sanal kupon olasılık",
    faqs: [
      {
        question: "Sanal kupon nedir?",
        answer:
          "Sanal kupon, gerçek para veya gerçek bahis olmadan kurulan bir senaryo / olasılık egzersizidir. GallopX'te amaç eğitim ve simülasyondur; TJK veya bahis sitelerine kupon gönderilmez.",
      },
      {
        question: "Sanal kupon olasılık nasıl hesaplanır?",
        answer:
          "Seçilen kombinasyonlar, model skorları ve senaryo varsayımlarıyla olasılık dağılımı üretilir. Sonuçlar eğitim içindir; gerçek ödeme veya kazanç vaadi yoktur.",
      },
      {
        question: "Kupon simülasyonu ile gerçek kupon aynı mı?",
        answer:
          "Hayır. Simülasyon sanal bir laboratuvardır. Gerçek bahis/kumar sunulmaz. GallopX çıktıları eğitim, analiz ve sanal olasılık simülasyonudur.",
      },
      {
        question: "Monte Carlo veya çoklu senaryo ne işe yarar?",
        answer:
          "Çoklu senaryo, tek bir 'kesin' sonuca saplanmadan aralıklı düşünmeyi öğretir. Belirsizliği görünür kılar; garantili sonuç üretmez.",
      },
    ],
  },
];

export function getSeoPageByPath(pathname: string): SeoPageMeta | undefined {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  return SEO_PAGES.find((p) => p.path === normalized);
}

export function buildFaqJsonLd(faqs: SeoFaq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer,
      },
    })),
  };
}

export const SEO_NAV_LINKS = [
  { href: "/analiz", label: "At Yarışı Analiz" },
  { href: "/agf-analizi", label: "AGF Analizi" },
  { href: "/sanal-kupon", label: "Sanal Kupon" },
] as const;
