/** User-facing hint when Hesapla is disabled because one or more slots have no horse. */
export type SelSlotUnit = 'ayak' | 'sıra';

export function joinTrList(items: string[]): string {
  if (!items.length) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} ve ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} ve ${items[items.length - 1]}`;
}

/** 1-based slot numbers that have no horse selected. */
export function missingSlotNumbers(sel: string[][] | undefined | null, slots: number): number[] {
  const n = Math.max(0, slots | 0);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!sel?.[i]?.length) out.push(i + 1);
  }
  return out;
}

/**
 * "2. ayakta at seçin" / "2. ve 4. sırada at seçin".
 * Single unordered slot (Ganyan, Plase, İkili) → "At seçin".
 * Null when every slot is filled (or slots is 0).
 */
export function missingSelectionMessage(
  sel: string[][] | undefined | null,
  slots: number,
  unit: SelSlotUnit,
): string | null {
  const missing = missingSlotNumbers(sel, slots);
  if (!missing.length) return null;
  if (slots <= 1 && unit === 'ayak') return 'At seçin';
  const loc = unit === 'sıra' ? 'sırada' : 'ayakta';
  return `${joinTrList(missing.map((n) => `${n}.`))} ${loc} at seçin`;
}
