// Last coupon the user evaluated/simulated (client only), so the race simulation can analyse it.
export interface StoredCoupon { betType: string; raceIds: string[]; selections: string[][]; savedAt: number }
const KEY = 'gx_last_coupon';
export function saveCoupon(c: Omit<StoredCoupon, 'savedAt'>) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...c, savedAt: Date.now() })); window.dispatchEvent(new Event('gx-coupon')); } catch { /* ignore */ }
}
export function couponForRace(raceId?: string | null): StoredCoupon | null {
  if (!raceId) return null;
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); return c && Array.isArray(c.raceIds) && c.raceIds[0] === raceId ? c : null; } catch { return null; }
}
/** TJK bet type for the simple multi-leg ticket (legs must be contiguous from the first race). */
export function betTypeForLegs(n: number): string | null {
  return n === 1 ? 'ganyan' : n === 2 ? 'cifte' : n >= 3 && n <= 7 ? `g${n}` : null;
}
