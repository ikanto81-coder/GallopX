import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
const files = ['src/context/LanguageContext.tsx', 'src/lib/seo/headlines.ts', 'src/components/LandingPage.tsx', 'index.html', 'src/lib/seo/pages.ts', 'src/components/seo/AnalizPage.tsx', 'src/components/seo/SanalKuponPage.tsx', 'src/components/seo/AgfAnaliziPage.tsx', 'src/components/HowItWorks.tsx'].map((f) => fs.readFileSync(path.join(process.cwd(), f), 'utf8')).join('\n');
describe('risky copy removed', () => {
  it('old 29.6 / 365 claim removed in TR/EN/ES', () => {
    expect(files).not.toMatch(/29[.,]6/);
    expect(files).not.toMatch(/365[- ](koşuluk|race|carreras)/);
  });
  for (const bad of [/%14 art/i, /by 14%/i, /en un 14%/i, /en doğru tahmin/i, /most accurate/i, /%87/, /10,000+/, /más precisas/i, /Multiply your winning/i, /Multiplica tus probabilidades/i, /maximize winning/i, /maximiza la probabilidad/i, /Kazanmanın Yeni Formülü/i, /Hipodromda Kazanmanın/i, /New Formula for Winning/i, /Fórmula para Ganar/i, /isabet oranına göz/i, /reasonably predictable/i, /razonablemente predecibles/i, /en doğru yüzdelik/i, /kazanmanın yeni formülü/i, /yeni formül/i, /new formula/i, /nueva fórmula/i, /kazanma yüzdesini ölçün/i, /winning percentage/i, /porcentaje de ganancias/i, /winning limits/i, /límites de victoria/i, /Maksimum Kazanç/, /Maximum Win/, /Potential Win/, /Ganancia (potencial|máxima)/, /başarı oranı %\d+ art/i, /oran[ıi] %?\d+ ?(kat|artır)/i, /increase[sd]? (your|their) (success|win)/i, /kazancınızı/i, /boost your/i])
    it(`no ${bad}`, () => expect(files).not.toMatch(bad));
  it('accuracy claim carries held-out figure + closing-odds note', () => {
    expect(files).toMatch(/Ayrılmış test setinde \(117 koşu, 01\.10–12\.10\.2026; eğitim günleri hariç\) 1\. tercih isabeti %27,4 \(rastgele seçim %11\)\. Ölçüm kapanış oranlarıyla yapıldı/);
  });
});

describe('package texts: no undelivered promises / no Lifetime', () => {
  it('LanguageContext + SubscriptionPanel + legal contain none of the removed promises', () => {
    const { readFileSync } = require('fs');
    const files = ['src/context/LanguageContext.tsx', 'src/components/SubscriptionPanel.tsx', 'src/components/SettingsPanel.tsx', 'src/components/PremiumUpsellBanner.tsx', 'src/App.tsx', 'src/lib/legal/content.ts', 'index.html'];
    const banned = [/Derin Öğrenme V2 Motoru/, /Deep Learning V2 Engine/, /varyans düşüşü uyar/i, /variance drop alert/i, /yorgunluk endeksi/i, /fatigue index/i,
      /B2B Analitik API Erişimi/, /B2B Analytics API Access/, /Hızlı analiz modu/, /Fast analysis mode/i, /\+1 Ay Hediye/, /6 Ay Hediye/, /Months? Free!/i,
      /Ömür Boyu/, /Lifetime Premium/i, /de por vida/i, /sub\.lifetime/, /Derin Öğrenme Algoritmaları/, /Deep Learning Algorithms/, /kas tonusu/,
      /Varyans Düşüşü/i, /notifFavor/, /daha derin analiz/i, /deeper analysis/i, /análisis más profundo/i, /[Dd]erin öğrenme motoru/, /Deep-learning engine/i, /deep learning/i, /gelişmiş uyarılar/i, /advanced alerts/i, /alertas avanzadas/i];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const b of banned) expect({ f, hit: b.test(src) ? String(b) : null }).toEqual({ f, hit: null });
    }
  });
});

describe('ads: Auto ads script not loaded from app code', () => {
  it('App.tsx does not call ensureAdSenseScript', () => {
    const { readFileSync } = require('fs');
    expect(readFileSync('src/App.tsx', 'utf8')).not.toMatch(/ensureAdSenseScript/);
    expect(readFileSync('src/components/legal/CookieConsent.tsx', 'utf8')).not.toMatch(/ensureAdSenseScript/);
  });
});
