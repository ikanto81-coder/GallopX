/**
 * Coupon ticket state helpers. Only the legs that belong to the current bet type
 * (and format) may count in odds, combinations, win % and the simulation; legs left
 * over from an earlier coupon must never be multiplied into a new one.
 */
export function visibleLegCount(betFormat: 'pari-mutuel' | 'fixed-odds', specLegs: number): number {
  return betFormat === 'fixed-odds' ? 1 : (specLegs > 1 ? specLegs : 1);
}
/** Copy of the ticket where every leg beyond the visible ones is emptied. */
export function effectiveTicket(sel: string[][], betFormat: 'pari-mutuel' | 'fixed-odds', specLegs: number): string[][] {
  const n = visibleLegCount(betFormat, specLegs);
  return sel.map((leg, i) => (i < n ? leg.slice() : []));
}
