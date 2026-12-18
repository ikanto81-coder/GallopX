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
export function transferToSimulator(c: Omit<StoredCoupon, 'savedAt'>, opts: { auto?: boolean; from?: 'collider' | 'value' | 'floating' } = {}) {
  saveCoupon(c); try { sessionStorage.setItem('gx_transfer', opts.auto === false ? 'manual' : '1'); sessionStorage.setItem('gx_transfer_from', opts.from || 'value'); } catch { /* */ }
  // select the coupon's first race in the app so the simulator's legs match, then open the tab
  try { window.dispatchEvent(new CustomEvent('gx-select-race', { detail: c.raceIds[0] })); } catch { /* */ }
  navigateTab('tickets');
}
/** Consume a pending collider→simulator transfer only when it is for this race (else keep it for the next render). */
export function takeTransfer(raceId?: string | null): (StoredCoupon & { auto: boolean; from: string }) | null {
  try { const flag = sessionStorage.getItem('gx_transfer'); if (flag) { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!raceId || !c || c.raceIds?.[0] !== raceId) return null; sessionStorage.removeItem('gx_transfer'); const from = sessionStorage.getItem('gx_transfer_from') || 'value'; sessionStorage.removeItem('gx_transfer_from'); return { ...c, auto: flag !== 'manual', from }; } } catch { /* */ }
  return null;
}
/** Last collider (virtual race) finishing order per race, for the simulator's suggestion card. */
const OKEY = 'gx_last_order';
export function saveColliderOrder(raceId: string | undefined | null, order: string[]) {
  if (!raceId || order.length < 2) return;
  try { localStorage.setItem(OKEY, JSON.stringify({ raceId, order, at: Date.now() })); localStorage.removeItem(OKEY + '_dismiss'); window.dispatchEvent(new Event('gx-order')); } catch { /* */ }
}
export function colliderOrderFor(raceId?: string | null): { raceId: string; order: string[]; at: number } | null {
  if (!raceId) return null;
  try { const o = JSON.parse(localStorage.getItem(OKEY) || 'null'); if (!o || o.raceId !== raceId || !Array.isArray(o.order)) return null; if (localStorage.getItem(OKEY + '_dismiss') === String(o.at)) return null; return o; } catch { return null; }
}
export function dismissColliderOrder(at: number) { try { localStorage.setItem(OKEY + '_dismiss', String(at)); window.dispatchEvent(new Event('gx-order')); } catch { /* */ } }
