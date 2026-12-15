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
  title?: string;
  note?: string;
  summary?: string;
  text?: string;
  description?: string;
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

export type ProgramRace = { id: string; datetime?: string; name?: string; hippodromeId?: string; horseIds?: string[] };
export type ProgramHorse = { id: string; name?: string };

export function normHorseName(s: string): string {
  return String(s || '').trim().replace(/\s+/g, ' ').toLocaleUpperCase('tr-TR');
}

export function ticketRecordText(ticket: SavedTicket): string {
  const parts: string[] = [
    String(ticket.betType || ''),
    String(ticket.raceLabel || ''),
    String(ticket.title || ''),
    String(ticket.note || ''),
    String(ticket.summary || ''),
    String(ticket.text || ''),
    String(ticket.description || ''),
  ];
  if (Array.isArray(ticket.legs) && ticket.legs.length && ticket.legs[0] && typeof ticket.legs[0] === 'object' && !Array.isArray(ticket.legs[0])) {
    for (const L of ticket.legs as { label?: string; horseName?: string; name?: string }[]) {
      if (L && typeof L === 'object') parts.push(String(L.label || ''), String(L.horseName || L.name || ''));
    }
  }
  return parts.filter((x) => x && x.trim()).join(' · ');
}

const BET_TEXT: { re: RegExp; id: string }[] = [
  { re: /s[ıi]ral[ıi]\s*be[sş]li|\b5b\b/, id: 'sirali_besli' },
  { re: /tabela|d[oö]rtl[uü](?!\s*ganyan)/, id: 'tabela' },
  { re: /s[ıi]ral[ıi]\s*[uü][cç]l[uü]/, id: 'uclu' },
  { re: /s[ıi]ral[ıi]\s*ikili/, id: 'sirali_ikili' },
  { re: /plase\s*ikili/, id: 'plase_ikili' },
  { re: /7['’]?li/, id: 'g7' },
  { re: /6['’]?l[ıi]/, id: 'g6' },
  { re: /5['’]?li/, id: 'g5' },
  { re: /4['’]?l[uü]/, id: 'g4' },
  { re: /3['’]?l[uü]|[uü][cç]l[uü]\s*ganyan/, id: 'g3' },
  { re: /[cç]ifte/, id: 'cifte' },
  { re: /ikili/, id: 'ikili' },
  { re: /plase/, id: 'plase' },
  { re: /ganyan/, id: 'ganyan' },
];

export function parseBetTypeFromText(text: string): string | null {
  const s = String(text || '').toLocaleLowerCase('tr-TR');
  if (!s.trim()) return null;
  for (const row of BET_TEXT) {
    if (row.re.test(s) && (BET_SPECS as Record<string, unknown>)[row.id]) return row.id;
  }
  return null;
}

/** Split "BOLD VOFİ, RED WHITE" / "A + B" into horse names. */
export function splitHorseNames(raw: string): string[] {
  return String(raw || '').split(/\s*(?:,|\+|\/|\sve\s)\s*/i).map((x) => x.trim()).filter(Boolean);
}

export function legacyLegObjects(ticket: SavedTicket): { leg?: number; label?: string; horseName?: string }[] | null {
  const raw = ticket.legs;
  if (!Array.isArray(raw) || !raw.length) return null;
  if (Array.isArray(raw[0])) return null;
  if (!raw[0] || typeof raw[0] !== 'object') return null;
  return raw as { leg?: number; label?: string; horseName?: string }[];
}

export function horseNameGroupsFromTicket(ticket: SavedTicket): string[][] | null {
  const legs = legacyLegObjects(ticket);
  if (legs) {
    const groups = legs.map((L) => splitHorseNames(String(L.horseName || (L as any).name || ''))).filter((g) => g.length);
    return groups.length ? groups : null;
  }
  const text = ticketRecordText(ticket);
  if (!text) return null;
  const parts = text.split(/\s+[—–]\s+/);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1].trim();
    if (last && !/^\d+\.?\s*ko[sş]u/i.test(last) && !/şartl[ıi]|maiden|handikap|^\d+\.\d{2}$/i.test(last)) {
      const names = splitHorseNames(last);
      if (names.length) return [names];
    }
  }
  return null;
}

function inferTypeFromLegacy(ticket: SavedTicket, groups: string[][] | null): string | null {
  const fromText = parseBetTypeFromText(ticketRecordText(ticket));
  if (fromText) return fromText;
  const legs = legacyLegObjects(ticket);
  if (legs) {
    const labels = legs.map((L) => String(L.label || ''));
    if (labels.some((l) => /s[ıi]ra/i.test(l))) {
      const n = legs.length;
      if (n === 2) return 'sirali_ikili';
      if (n === 3) return 'uclu';
      if (n === 4) return 'tabela';
      if (n === 5) return 'sirali_besli';
    }
    if (labels.some((l) => /ayak|ko[sş]u/i.test(l))) return betTypeForLegs(legs.length);
    if (legs.length === 1 && groups?.[0]) {
      if (groups[0].length === 1) return 'ganyan';
      if (groups[0].length === 2) return 'ikili';
    }
    if (legs.length > 1) return betTypeForLegs(legs.length);
  }
  if (groups) {
    if (groups.length === 1 && groups[0].length === 1) return 'ganyan';
    if (groups.length === 1 && groups[0].length === 2) return 'ikili';
    if (groups.length > 1) return betTypeForLegs(groups.length);
  }
  return null;
}

export function matchHorseIds(names: string[], horses: ProgramHorse[]): string[] {
  const out: string[] = [];
  for (const n of names) {
    const nn = normHorseName(n);
    if (!nn) continue;
    const exact = horses.find((h) => normHorseName(h.name || '') === nn);
    const loose = exact || horses.find((h) => {
      const hn = normHorseName(h.name || '');
      return !!hn && (hn.includes(nn) || nn.includes(hn));
    });
    if (loose) out.push(loose.id);
  }
  return out;
}

function horsesOfRace(race: ProgramRace, horses: ProgramHorse[]): ProgramHorse[] {
  if (!race.horseIds?.length) return horses;
  const set = new Set(race.horseIds);
  const scoped = horses.filter((h) => set.has(h.id));
  return scoped.length ? scoped : horses;
}

function findRaceForNames(races: ProgramRace[], horses: ProgramHorse[], names: string[]): ProgramRace | undefined {
  const want = names.map(normHorseName).filter(Boolean);
  if (!want.length) return undefined;
  return races.find((r) => {
    const pool = horsesOfRace(r, horses);
    const have = new Set(pool.map((h) => normHorseName(h.name || '')));
    return want.every((n) => [...have].some((h) => h === n || h.includes(n) || n.includes(h)));
  });
}

function followingRaceIds(startId: string, count: number, races: ProgramRace[]): string[] {
  const sel = races.find((r) => r.id === startId);
  if (!sel || count <= 1) return [startId];
  const next = races
    .filter((r) => r.hippodromeId === sel.hippodromeId && r.id !== sel.id && new Date(r.datetime || 0).getTime() > new Date(sel.datetime || 0).getTime())
    .sort((a, b) => new Date(a.datetime || 0).getTime() - new Date(b.datetime || 0).getTime());
  return [sel.id, ...next.slice(0, count - 1).map((r) => r.id)];
}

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
  const fromText = parseBetTypeFromText(ticketRecordText(ticket));
  if (fromText) return fromText;
  const sel = selectionsOf(ticket);
  if (sel) return betTypeForLegs(sel.filter((x) => x.length).length);
  return inferTypeFromLegacy(ticket, horseNameGroupsFromTicket(ticket));
}

const MISSING = 'Bu kayıtlı kuponun bahis türü veya seçimleri eksik; simülasyon açılamıyor.';
const RAN = 'Bu kuponun yarışı artık programda yok veya koşuldu; simülasyon açılamıyor.';

/** True if the race's advertised start is at or before `now` (already ran). */
export function raceHasFinished(datetime?: string | null, now = Date.now()): boolean {
  if (!datetime) return false;
  const t = new Date(datetime).getTime();
  return Number.isFinite(t) && t <= now;
}

export function openSavedCoupon(
  ticket: SavedTicket,
  races: ProgramRace[],
  now = Date.now(),
  horses: ProgramHorse[] = [],
): OpenSavedResult {
  const groups = horseNameGroupsFromTicket(ticket);
  const betType = betTypeOf(ticket);
  let sel = selectionsOf(ticket);
  if (!sel && groups && horses.length) {
    const firstRaceHint = Array.isArray(ticket.raceIds) && ticket.raceIds[0]
      ? races.find((r) => r.id === String(ticket.raceIds![0]))
      : findRaceForNames(races, horses, groups[0] || []);
    const pool = firstRaceHint ? horsesOfRace(firstRaceHint, horses) : horses;
    const resolved = groups.map((g) => matchHorseIds(g, firstRaceHint && g === groups[0] ? pool : horses));
    if (resolved.some((x) => x.length)) sel = resolved.map((x, i) => (x.length ? x : []));
    if (sel && !sel.some((x) => x.length)) sel = null;
  }

  if (!betType && !sel && !groups) {
    return { ok: false, message: MISSING };
  }
  if (!betType || (!sel && !groups)) {
    return { ok: false, message: MISSING };
  }

  let raceIds = Array.isArray(ticket.raceIds) ? ticket.raceIds.filter(Boolean).map(String) : [];
  if (!raceIds.length && sel) {
    const hid = sel[0]?.[0];
    const race = races.find((r) => (r.horseIds || []).includes(hid));
    if (race) {
      const spec = (BET_SPECS as Record<string, { legs: number }>)[betType];
      raceIds = followingRaceIds(race.id, spec?.legs || sel.length, races);
    }
  }
  if (!raceIds.length && groups) {
    const race = findRaceForNames(races, horses, groups[0] || []);
    if (race) {
      const spec = (BET_SPECS as Record<string, { legs: number }>)[betType];
      raceIds = followingRaceIds(race.id, spec?.legs || groups.length, races);
    }
  }

  const raceId = raceIds[0];
  if (!raceId) {
    // Parsed type/names exist, but this day's program does not have the race (e.g. 18–27 Kasım kuponu).
    if (betType && (sel || groups)) return { ok: false, message: RAN };
    return { ok: false, message: 'Bu kayıtlı kuponun koşusu kayıtlı değil; simülasyon açılamıyor.' };
  }
  const race = races.find((r) => r.id === raceId);
  if (!race) {
    return { ok: false, message: RAN };
  }
  if (!sel) {
    // Names known but could not be matched on today's card — race may be a different day.
    return { ok: false, message: RAN };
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

export function multiLegLockReason(legsNeeded: number, openLegs: number, lockedFollowing: number, lang: string = 'tr'): string | null {
  if (legsNeeded <= 1) return null;
  if (openLegs >= legsNeeded) return null;
  if (openLegs + lockedFollowing >= legsNeeded) {
    if (lang !== 'tr') return `This bet needs ${legsNeeded} consecutive races. The horse lists of the following races are locked on the free plan — Standard or Premium unlocks all bet types.`;
    return `Bu bahis için ${legsNeeded} ardışık koşu gerekir. Sonraki koşuların at listesi ücretsiz planda kilitli — Standart veya Premium ile tüm bahis türleri açılır.`;
  }
  return null;
}

/** Same coupon stored twice (older versions saved a local copy and a cloud copy under different ids). */
export function isSameCoupon(a: SavedTicket, b: SavedTicket): boolean {
  if (a === b) return true;
  if (!a.betType || a.betType !== b.betType) return false;
  const sa = JSON.stringify(a.selections ?? a.legs ?? null);
  const sb = JSON.stringify(b.selections ?? b.legs ?? null);
  if (sa !== sb || sa === 'null') return false;
  const ms = (c: unknown): number | null => {
    const o = c as any;
    if (!o) return null;
    if (typeof o.toMillis === 'function') return o.toMillis();
    if (typeof o.seconds === 'number') return o.seconds * 1000;
    const v = Date.parse(String(o));
    return Number.isFinite(v) ? v : null;
  };
  const ta = ms(a.createdAt); const tb = ms(b.createdAt);
  return ta != null && tb != null && Math.abs(ta - tb) <= 120_000;
}

export type DeleteSavedOutcome = { ok: true; removedIds: string[] } | { ok: false; error: string };

/**
 * Really removes a saved coupon: from the cloud first (only if it exists there and the user is signed in),
 * then from this device. If the cloud delete fails nothing is removed locally, so it cannot "come back" later.
 * Duplicate copies of the same coupon (local + cloud) go with it.
 */
export async function deleteSavedTicket(
  ticket: SavedTicket,
  all: SavedTicket[],
  deps: { signedIn: boolean; deleteCloud: (id: string) => Promise<void>; deleteLocal?: (id: string) => void },
): Promise<DeleteSavedOutcome> {
  const targets = all.filter((o) => o === ticket || (ticket.id && o.id === ticket.id) || isSameCoupon(ticket, o));
  if (!targets.includes(ticket)) targets.unshift(ticket);
  const ids = [...new Set(targets.map((o) => o.id).filter((x): x is string => !!x))];
  const cloudIds = ids.filter((id) => !id.startsWith('local-'));
  if (cloudIds.length && !deps.signedIn) return { ok: false, error: 'not_signed_in' };
  try {
    for (const id of cloudIds) await deps.deleteCloud(id);
  } catch (e) {
    return { ok: false, error: String((e as any)?.code || (e as any)?.message || e) };
  }
  const delLocal = deps.deleteLocal || deleteLocalTicket;
  for (const id of ids) delLocal(id);
  return { ok: true, removedIds: ids };
}
