/**
 * Drop winnings-type headlines (jackpot stories, "X TL kazandı", "kupon tuttu", ikramiye…)
 * from the news feed. GallopX is analysis/simulation; it must not surface payout/winnings bait.
 */
const fold = (s: string) =>
  (s || '')
    .replace(/İ/g, 'i').replace(/I/g, 'ı')
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ');

export const WINNINGS_PATTERNS: RegExp[] = [
  /\b\d[\d.,]*\s*(bin|milyon|milyar)?\s*(tl|lira|₺)\b[^.]{0,40}\b(kazan|vurdu|tuttu|ikramiye)/,
  /\b(kazan(dı|dılar|an|ç)|vurgun|vurdu)\b[^.]{0,40}\b\d[\d.,]*\s*(bin|milyon|milyar)?\s*(tl|lira|₺)/,
  /\b(milyon|milyar)\s*(tl|lira)\b/,
  /\bkupon(u|la|lar)?\b[^.]{0,30}\b(tuttu|tutturdu|tutan|patlattı|kazandı)/,
  /\b(tuttu|tutturdu|patlattı)\b[^.]{0,30}\bkupon/,
  /\bikramiye(si|yi|ler|sini)?\b/,
  /\b(devir|devreden)\b[^.]{0,30}\b(ikramiye|altılı|altili)/,
  /altılı\S*[^.]{0,30}(tuttu|kazandı|patladı|ne verdi|ne kadar verdi)/,
  /\bşanslı (kişi|kupon|talihli)|\btalihli\b/,
  /\b\d[\d.,]*\s*(tl|lira)['’]?l[ıi]k kupon/,
  /\bbanko\b|\bgarantili\b|\bkesin kazan/,
  /\b(won|wins|winning ticket|jackpot|payout)\b[^.]{0,30}\$?\d/,
];

export function isWinningsHeadline(title: string, snippet = ''): boolean {
  const t = fold(`${title} ${snippet}`);
  return WINNINGS_PATTERNS.some((re) => re.test(t));
}

export function filterNewsItems<T extends { title?: string; content?: string }>(items: T[]): T[] {
  return items.filter((i) => !isWinningsHeadline(i.title || '', i.content || ''));
}
