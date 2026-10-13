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
/** Navigate between app tabs (App listens). */
export function navigateTab(tab: string) { try { window.dispatchEvent(new CustomEvent('gx-nav', { detail: tab })); } catch { /* */ } }
/** Simulator → collider: race this coupon (raceId of leg 1). */
export function requestWatch(c: Omit<StoredCoupon, 'savedAt'>) { saveCoupon(c); try { sessionStorage.setItem('gx_watch', c.raceIds[0]); } catch { /* */ } navigateTab('live'); }
export function takeWatch(raceId?: string | null): boolean { try { if (raceId && sessionStorage.getItem('gx_watch') === raceId) { sessionStorage.removeItem('gx_watch'); return true; } } catch { /* */ } return false; }
/** Collider → simulator: load this coupon into the simulator panel. */
export function transferToSimulator(c: Omit<StoredCoupon, 'savedAt'>) { saveCoupon(c); try { sessionStorage.setItem('gx_transfer', '1'); } catch { /* */ } navigateTab('tickets'); }
export function takeTransfer(): StoredCoupon | null { try { if (sessionStorage.getItem('gx_transfer')) { sessionStorage.removeItem('gx_transfer'); return JSON.parse(localStorage.getItem(KEY) || 'null'); } } catch { /* */ } return null; }
