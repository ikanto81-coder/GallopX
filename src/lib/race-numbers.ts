/**
 * TUR 12: koşu ve at numarası gösterimi. Numara veride yoksa UYDURULMAZ (null döner, arayüz numarayı yazmaz).
 * - Koşu numarası: TJK koşu adı "N. Koşu ..." (veya "Race N") ile başlıyorsa N. Sıra/dizin kullanılmaz.
 * - At numarası: yalnızca TJK program numarası (programNo, TJK "No"/SiraId sütunu). Start (St) numarası at numarası değildir.
 */
export function raceNumberOf(race?: { name?: string | null } | null): number | null {
  const name = String(race?.name || '').trim();
  const m = name.match(/^(\d{1,2})\.\s*Koşu\b/i) || name.match(/^Race\s+(\d{1,2})\b/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** "3. Koşu" / "Race 3"; numara yoksa null. */
export function raceNumberLabel(race: { name?: string | null } | null | undefined, lang: string): string | null {
  const n = raceNumberOf(race);
  if (n == null) return null;
  return lang === 'tr' ? `${n}. Koşu` : `Race ${n}`;
}

export function horseNumberOf(h?: { programNo?: number | null } | null): number | null {
  const n = h?.programNo;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.trunc(n) : null;
}

/** "3 - At Adı"; numara yoksa yalnızca "At Adı". */
export function horseNumberLabel(h: { name?: string | null; programNo?: number | null } | null | undefined, fallback = ''): string {
  const name = String(h?.name || fallback || '');
  const n = horseNumberOf(h);
  return n == null ? name : `${n} - ${name}`;
}

/** Kupon özeti için: "3. Koşu · 2 - AT, 5 - AT" (numarası olmayan parça atlanır). */
export function legSummaryLabel(race: { name?: string | null } | null | undefined, horses: ({ name?: string | null; programNo?: number | null } | undefined)[], lang: string, unknown = ''): string {
  const rn = raceNumberLabel(race, lang);
  const names = horses.map((h) => horseNumberLabel(h, unknown)).join(', ');
  return rn ? `${rn} · ${names}` : names;
}
