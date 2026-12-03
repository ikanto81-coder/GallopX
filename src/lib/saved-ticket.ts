import type { StoredCoupon } from './coupon-store';
import { betTypeForLegs, navigateTab, saveCoupon } from './coupon-store';
import { BET_SPECS, type BetType } from './coupon-prob';

/** A ticket the user saved (Firestore and/or local). */
export interface SavedTicket {
  id?: string;
  betType?: string;
  raceIds?: string[];
  selections?: string[][];
  /** Legacy field: may be string[][] of horse ids, or display objects. */
  legs?: unknown;
  raceLabel?: string;
  raceDatetime?: string;
  cost?: number | string;
  potentialReturn?: number | string;
  odds?: number | string;
  amount?: number;
  createdAt?: unknown;
}

export type OpenSavedOk = {
  ok: true;
  betType: string;
  raceIds: string[];
  selections: string[][];
  raceId: string;
  /** Race is still in the program but its start time has passed. */
  finished: boolean;
  message?: string;
};
export type OpenSavedErr = { ok: false; message: string };
export type OpenSavedResult = OpenSavedOk | OpenSavedErr;

const LOCAL_KEY = 'gx_saved_tickets';
const OPEN_KEY = 'gx_saved_open';

export function selectionsOf(ticket: SavedTicket): string[][] | null {
  const raw = ticket.selections ?? ticket.legs;
  if (!Array.isArray(raw) || !raw.length) return null;
  if (!Array.isArray(raw[0])) return null;
  const sel = (raw as unknown[][]).map((x) => (Array.isArray(x) ? x.map(String).filter(Boolean) : []));
  return sel.some((x) => x.length) ? sel : null;
}

export function betTypeOf(ticket: SavedTicket): string | null {
  const bt = String(ticket.betType || '');
  if (bt && (BET_SPECS as Record<string, unknown>)[bt]) return bt;
  const sel = selectionsOf(ticket);
  if (!sel) return null;
  return betTypeForLegs(sel.filter((x) => x.length).length);
}

/** True if the race's advertised start is at or before `now` (already ran). */
export function raceHasFinished(datetime?: string | null, now = Date.now()): boolean {
  if (!datetime) return false;
  const t = new Date(datetime).getTime();
  return Number.isFinite(t) && t <= now;
}

export function openSavedCoupon(
  ticket: SavedTicket,
  races: { id: string; datetime?: string; name?: string }[],
  now = Date.now(),
): OpenSavedResult {
  const sel = selectionsOf(ticket);
  const betType = betTypeOf(ticket);
  if (!sel || !betType) {
    return { ok: false, message: 'Bu kayıtlı kuponun bahis türü veya seçimleri eksik; simülasyon açılamıyor.' };
  }
  const raceIds = Array.isArray(ticket.raceIds) ? ticket.raceIds.filter(Boolean).map(String) : [];
  const raceId = raceIds[0];
  if (!raceId) {
    return { ok: false, message: 'Bu kayıtlı kuponun koşusu kayıtlı değil; simülasyon açılamıyor.' };
  }
  const race = races.find((r) => r.id === raceId);
  if (!race) {
    return { ok: false, message: 'Bu kuponun yarışı artık programda yok veya koşuldu; simülasyon açılamıyor.' };
  }
  const finished = raceHasFinished(race.datetime, now);
  return {
    ok: true,
    betType,
    raceIds: raceIds.length ? raceIds : [race.id],
    selections: sel,
    raceId: race.id,
    finished,
    message: finished
      ? 'Bu yarış koşuldu. Kupon seçimleri gösterilir; yeni bir simülasyon çalıştırılmaz.'
      : undefined,
  };
}

export function listLocalTickets(): SavedTicket[] {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export function saveTicketLocal(ticket: Omit<SavedTicket, 'id'> & { id?: string }): SavedTicket {
  const row: SavedTicket = { ...ticket, id: ticket.id || `local-${Date.now()}` };
  try {
    const all = [row, ...listLocalTickets().filter((t) => t.id !== row.id)].slice(0, 40);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(all));
    window.dispatchEvent(new Event('gx-saved-tickets'));
  } catch { /* ignore */ }
  return row;
}

export function deleteLocalTicket(id: string) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(listLocalTickets().filter((t) => t.id !== id)));
    window.dispatchEvent(new Event('gx-saved-tickets'));
  } catch { /* ignore */ }
}

/** Hand this saved coupon to the simulator (same race-select + tab pattern as collider transfer). */
export function requestOpenSaved(opened: OpenSavedOk) {
  const c: Omit<StoredCoupon, 'savedAt'> = { betType: opened.betType, raceIds: opened.raceIds, selections: opened.selections };
  saveCoupon(c);
  try {
    sessionStorage.setItem(OPEN_KEY, JSON.stringify({ ...c, finished: opened.finished, message: opened.message || '' }));
  } catch { /* ignore */ }
  try { window.dispatchEvent(new CustomEvent('gx-select-race', { detail: opened.raceId })); } catch { /* */ }
  navigateTab('tickets');
  try { window.dispatchEvent(new Event('gx-open-saved')); } catch { /* */ }
}

export function takeSavedOpen(raceId?: string | null): (StoredCoupon & { finished: boolean; message: string }) | null {
  try {
    const raw = sessionStorage.getItem(OPEN_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw);
    if (raceId && c?.raceIds?.[0] !== raceId) return null;
    sessionStorage.removeItem(OPEN_KEY);
    return { betType: c.betType, raceIds: c.raceIds, selections: c.selections, savedAt: Date.now(), finished: !!c.finished, message: c.message || '' };
  } catch {
    return null;
  }
}

/** How many later races exist but are tier-locked (so multi-leg types look "stuck"). */
export function lockedFollowingCount(
  selectedId: string | undefined | null,
  races: { id: string; hippodromeId?: string; datetime?: string; locked?: boolean; horseIds?: string[] }[],
): { openLegs: number; lockedFollowing: number; calendarFollowing: number } {
  const sel = races.find((r) => r.id === selectedId);
  if (!sel) return { openLegs: 0, lockedFollowing: 0, calendarFollowing: 0 };
  const next = races
    .filter((r) => r.hippodromeId === sel.hippodromeId && r.id !== sel.id && new Date(r.datetime || 0).getTime() > new Date(sel.datetime || 0).getTime())
    .sort((a, b) => new Date(a.datetime || 0).getTime() - new Date(b.datetime || 0).getTime());
  let openLegs = (sel.horseIds || []).length || !sel.locked ? 1 : 0;
  if ((sel.horseIds || []).length) openLegs = 1;
  else openLegs = sel.locked ? 0 : 1;
  let lockedFollowing = 0;
  let calendarFollowing = next.length;
  for (const r of next) {
    const has = (r.horseIds || []).length > 0 && !r.locked;
    if (has) openLegs += 1;
    else if (r.locked) lockedFollowing += 1;
  }
  return { openLegs, lockedFollowing, calendarFollowing };
}

export function multiLegLockReason(legsNeeded: number, openLegs: number, lockedFollowing: number): string | null {
  if (legsNeeded <= 1) return null;
  if (openLegs >= legsNeeded) return null;
  if (openLegs + lockedFollowing >= legsNeeded) {
    return `Bu bahis için ${legsNeeded} ardışık koşu gerekir. Sonraki koşuların at listesi ücretsiz planda kilitli — Standart veya Premium ile tüm bahis türleri açılır.`;
  }
  return null;
}
