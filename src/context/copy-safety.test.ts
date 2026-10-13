import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
const files = ['src/context/LanguageContext.tsx', 'src/lib/seo/headlines.ts', 'src/components/LandingPage.tsx', 'index.html', 'src/lib/seo/pages.ts', 'src/components/seo/AnalizPage.tsx', 'src/components/seo/SanalKuponPage.tsx', 'src/components/seo/AgfAnaliziPage.tsx', 'src/components/HowItWorks.tsx'].map((f) => fs.readFileSync(path.join(process.cwd(), f), 'utf8')).join('\n');
describe('risky copy removed', () => {
  for (const bad of [/%14 art/i, /by 14%/i, /en un 14%/i, /en doğru tahmin/i, /most accurate/i, /%87/, /10,000+/, /más precisas/i, /Multiply your winning/i, /Multiplica tus probabilidades/i, /maximize winning/i, /maximiza la probabilidad/i, /Kazanmanın Yeni Formülü/i, /Hipodromda Kazanmanın/i, /New Formula for Winning/i, /Fórmula para Ganar/i, /isabet oranına göz/i, /reasonably predictable/i, /razonablemente predecibles/i, /en doğru yüzdelik/i, /kazanmanın yeni formülü/i, /yeni formül/i, /new formula/i, /nueva fórmula/i, /kazanma yüzdesini ölçün/i, /winning percentage/i, /porcentaje de ganancias/i, /winning limits/i, /límites de victoria/i, /Maksimum Kazanç/, /Maximum Win/, /Potential Win/, /Ganancia (potencial|máxima)/, /başarı oranı %\d+ art/i, /oran[ıi] %?\d+ ?(kat|artır)/i, /increase[sd]? (your|their) (success|win)/i, /kazancınızı/i, /boost your/i])
    it(`no ${bad}`, () => expect(files).not.toMatch(bad));
  it('accuracy claim carries real figure + disclaimer', () => {
    expect(files).toMatch(/%29,6 kazandı \(rastgele seçim %10\)\. Garanti değildir; geçmiş performans gelecek sonuçların göstergesi değildir/);
  });
});
