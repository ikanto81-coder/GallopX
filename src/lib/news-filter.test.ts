import { describe, it, expect } from 'vitest';
import { isWinningsHeadline, filterNewsItems } from './news-filter';
describe('news winnings filter', () => {
  const bad = [
    "240 TL'lik kuponla 8,8 milyon TL kazandı, işte o kupon!",
    'Altılı ganyanda 3 milyon liralık ikramiye',
    'Bursa altılısında kupon tuttu: talihli 1,2 milyon TL kazandı',
    'Ankara’da devreden ikramiye 5 milyona ulaştı',
    'Tek kuponla 450 bin TL vurdu',
    'Altılı ne verdi? 12 Ekim sonuçları',
    'Günün banko atları',
    'Kuponu patlattı, servete kondu',
  ];
  const ok = [
    'At Yarışı Tutkusu Ankara, İzmir ve Diyarbakır’da Yükseliyor!',
    'Adana’da 9 koşuluk program! İşte günün altılı analizi',
    'At yarışları ve hasat festivali: Artavan köyünde zorlu dağ koşuları',
    'Veliefendi’de Gazi Koşusu hazırlıkları başladı',
    'TJK yeni sezon takvimini açıkladı',
  ];
  bad.forEach((t) => it(`drops: ${t}`, () => expect(isWinningsHeadline(t)).toBe(true)));
  ok.forEach((t) => it(`keeps: ${t}`, () => expect(isWinningsHeadline(t)).toBe(false)));
  it('filters list', () => expect(filterNewsItems([...bad, ...ok].map((title) => ({ title }))).length).toBe(ok.length));
});
