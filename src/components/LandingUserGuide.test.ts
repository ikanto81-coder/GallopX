import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const src = fs.readFileSync(path.join(process.cwd(), 'src/context/LanguageContext.tsx'), 'utf8');
const landing = fs.readFileSync(path.join(process.cwd(), 'src/components/LandingPage.tsx'), 'utf8');

const KEYS = [
  'landing.guide.title', 'landing.guide.subtitle', 'landing.guide.stepLabel',
  'landing.guide.s1.title', 'landing.guide.s1.desc',
  'landing.guide.s2.title', 'landing.guide.s2.desc',
  'landing.guide.s3.title', 'landing.guide.s3.desc',
  'landing.guide.s4.title', 'landing.guide.s4.desc',
  'landing.guide.s5.title', 'landing.guide.s5.desc',
  'landing.guide.noteLabel', 'landing.guide.note',
];

// Split LanguageContext into its tr / en / es blocks by the top-level language markers.
function langBlock(lang: 'tr' | 'en' | 'es'): string {
  const starts = { tr: /\n  tr: \{/, en: /\n  en: \{/, es: /\n  es: \{/ } as const;
  const order: Array<'tr' | 'en' | 'es'> = ['tr', 'en', 'es'];
  const idx = order.map((l) => { const m = starts[l].exec(src); return m ? m.index : -1; });
  const i = order.indexOf(lang);
  const from = idx[i];
  const to = i + 1 < idx.length ? idx[i + 1] : src.indexOf('\n};', from);
  return src.slice(from, to);
}

function value(block: string, key: string): string | undefined {
  const re = new RegExp(`'\\${key.replace(/\./g, '\\.')}': '((?:[^'\\\\]|\\\\.)*)'`);
  const m = re.exec(block);
  return m ? m[1].replace(/\\'/g, "'") : undefined;
}

const FORBIDDEN = [
  /nokta atışı/i, /milyonlarca/i, /makine öğrenmesi/i, /derin öğrenme/i, /en popüler/i, /garanti(li|dir)\b/i, /kesin kazan/i, /%100/,
  /bullseye/i, /spot[- ]on/i, /millions of/i, /machine learning/i, /deep learning/i, /most popular/i, /guaranteed/i, /100%/,
  /millones de/i, /aprendizaje automático/i, /aprendizaje profundo/i, /más popular/i, /garantizad[oa]/i,
];

const APPROVED_TR: Record<string, string> = {
  'landing.guide.title': 'GallopX Nasıl Kullanılır?',
  'landing.guide.subtitle': 'Çok ülkeli at yarışı bültenlerini incelemek, olasılıkları karşılaştırmak ve sanal kupon senaryolarını test etmek için 5 kısa adım.',
  'landing.guide.s1.title': 'Dilinizi Seçin ve Uygulamaya Girin',
  'landing.guide.s1.desc': 'Üst menüden Türkçe, İngilizce veya İspanyolca dilini seçebilirsiniz. Misafir olarak bülten ve temel ekranları hemen inceleyebilir; sanal kuponlarınızı kaydetmek ve kişisel ayarlarınızı korumak için hesabınızla giriş yapabilirsiniz.',
  'landing.guide.s2.title': 'Ülke, Hipodrom ve Koşu Seçin',
  'landing.guide.s2.desc': 'Yarış Programı ekranında günün farklı ülkelerdeki hipodromlarını ve koşularını listeleyin. İncelemek istediğiniz koşuyu seçtiğinizde mesafe, pist türü ve koşuya katılan atlar tek ekranda açılır.',
  'landing.guide.s3.title': 'At, Jokey ve Olasılık Verilerini İnceleyin',
  'landing.guide.s3.desc': 'Her at için son koşu formu, kilo, başlangıç kulvarı, jokey bilgisi ve mevcut oran/favori dağılımını yan yana görebilirsiniz. Olasılık ve Değer Analizi sekmesi, mevcut program verilerine göre her atın görece şansını ve risk düzeyini karşılaştırmanıza yardımcı olur.',
  'landing.guide.s4.title': 'Sanal Kupon Oluşturun ve Koşu Simülatörünü Çalıştırın',
  'landing.guide.s4.desc': 'Kupon Simülatörü bölümünde farklı oyun türleri için kendi kombinasyonlarınızı kurun. Koşu Simülatörü ile seçtiğiniz koşuyu pist ve form verilerine dayalı görsel bir canlandırma olarak izleyip senaryonuzu test edin.',
  'landing.guide.s5.title': 'Kuponlarınızı Kaydedin ve Karşılaştırın',
  'landing.guide.s5.desc': 'Oluşturduğunuz sanal kuponları Kuponlarım bölümünde saklayabilir, farklı kombinasyonların risk ve maliyet dağılımını karşılaştırabilirsiniz.',
  'landing.guide.note': 'GallopX yalnızca analiz, eğitim ve sanal simülasyon amaçlı bir araçtır. Gerçek bahis oynatmaz, para yatırma işlemi içermez ve gösterilen olasılıklar ile simülasyon sonuçları kesin tahmin veya kazanma garantisi değildir.',
};

describe('landing user guide i18n', () => {
  for (const lang of ['tr', 'en', 'es'] as const) {
    it(`${lang}: all guide keys exist and are non-empty`, () => {
      const block = langBlock(lang);
      expect(block.length).toBeGreaterThan(100);
      for (const k of KEYS) {
        const v = value(block, k);
        expect(v, `${lang} ${k}`).toBeTypeOf('string');
        expect((v ?? '').trim().length, `${lang} ${k} empty`).toBeGreaterThan(0);
      }
    });
    it(`${lang}: no exaggerated / unverified claims`, () => {
      const block = langBlock(lang);
      const text = KEYS.map((k) => value(block, k) ?? '').join('\n');
      for (const bad of FORBIDDEN) expect(text, `${lang} ${bad}`).not.toMatch(bad);
    });
  }

  it('TR copy matches the approved text exactly', () => {
    const block = langBlock('tr');
    for (const [k, v] of Object.entries(APPROVED_TR)) expect(value(block, k), k).toBe(v);
  });

  it('landing page renders the guide section', () => {
    expect(landing).toContain('<LandingUserGuide />');
    const guide = fs.readFileSync(path.join(process.cwd(), 'src/components/LandingUserGuide.tsx'), 'utf8');
    for (const k of KEYS) expect(guide).toContain(`'${k}'`);
  });
});
