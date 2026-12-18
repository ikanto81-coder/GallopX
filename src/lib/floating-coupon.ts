/**
 * TUR 12: seyyar (yüzen) kupon penceresi deposu — yalnızca istemci, localStorage.
 * Ayaklar = hipodromun gün içindeki koşuları (koşu kimliğiyle). Bir ayağa yalnızca o koşunun atları eklenir
 * (kupon simülatöründe her ayak ayrı bir koşudur), ayak başına birden fazla at olabilir, aynı at aynı ayakta tekrarlanmaz.
 */
import { betTypeForLegs, saveCoupon, navigateTab, requestWatch, type StoredCoupon } from './coupon-store';

export interface FloatingHorse { id: string; name: string; programNo?: number }
export interface FloatingLeg { raceId: string; horses: FloatingHorse[] }
export interface FloatingState {
  v: 1;
  /** hipodrom kimliği → o hipodromun ayakları */
  byHip: Record<string, FloatingLeg[]>;
  /** pencere küçültülmüş mü (seçimler bundan etkilenmez) */
  minimized: boolean;
  /** kullanıcının seçtiği hedef ayak (koşu kimliği); null → bakılan koşu */
  activeRaceId: string | null;
}
export const FLOAT_KEY = 'gx_floating_coupon_v1';
export const FLOAT_EVENT = 'gx-floating-coupon';
export const MAX_FLOAT_LEGS = 7;

type RaceLike = { id: string; hippodromeId?: string; datetime?: string; name?: string; horseIds?: string[]; locked?: boolean };
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export const emptyFloating = (): FloatingState => ({ v: 1, byHip: {}, minimized: true, activeRaceId: null });

function storage(s?: Store | null): Store | null {
  if (s) return s;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

export function loadFloating(s?: Store | null): FloatingState {
  try {
    const raw = storage(s)?.getItem(FLOAT_KEY);
    if (!raw) return emptyFloating();
    const j = JSON.parse(raw);
    if (!j || typeof j !== 'object' || !j.byHip || typeof j.byHip !== 'object') return emptyFloating();
    const byHip: Record<string, FloatingLeg[]> = {};
    for (const [hip, legs] of Object.entries<any>(j.byHip)) {
      if (!Array.isArray(legs)) continue;
      byHip[hip] = legs
        .filter((l: any) => l && typeof l.raceId === 'string' && Array.isArray(l.horses))
        .map((l: any) => ({ raceId: l.raceId, horses: l.horses.filter((h: any) => h && typeof h.id === 'string').map((h: any) => ({ id: h.id, name: String(h.name || ''), ...(typeof h.programNo === 'number' ? { programNo: h.programNo } : {}) })) }))
        .filter((l: FloatingLeg) => l.horses.length > 0);
    }
    return { v: 1, byHip, minimized: j.minimized !== false, activeRaceId: typeof j.activeRaceId === 'string' ? j.activeRaceId : null };
  } catch { return emptyFloating(); }
}

export function saveFloating(st: FloatingState, s?: Store | null) {
  try { storage(s)?.setItem(FLOAT_KEY, JSON.stringify(st)); } catch { /* depolama kapalıysa seçimler yalnızca bellekte kalır */ }
  try { if (typeof window !== 'undefined') window.dispatchEvent(new Event(FLOAT_EVENT)); } catch { /* */ }
}

export function legsOf(st: FloatingState, hip: string | undefined | null): FloatingLeg[] {
  return (hip && st.byHip[hip]) || [];
}

export function countHorses(st: FloatingState, hip?: string | null): number {
  const legs = hip ? legsOf(st, hip) : Object.values(st.byHip).flat();
  return legs.reduce((a, l) => a + l.horses.length, 0);
}

export type AddResult = 'added' | 'duplicate' | 'wrong_race' | 'scratched' | 'no_race';

/** Atı hedef ayağa (koşuya) ekler. At o koşuda değilse eklenmez. */
export function addHorse(st: FloatingState, hip: string, legRace: RaceLike | null | undefined, horse: FloatingHorse & { scratched?: boolean }): { state: FloatingState; result: AddResult } {
  if (!legRace || !hip) return { state: st, result: 'no_race' };
  if (horse.scratched) return { state: st, result: 'scratched' };
  if (Array.isArray(legRace.horseIds) && legRace.horseIds.length && !legRace.horseIds.includes(horse.id)) return { state: st, result: 'wrong_race' };
  const legs = legsOf(st, hip);
  const leg = legs.find((l) => l.raceId === legRace.id);
  if (leg?.horses.some((h) => h.id === horse.id)) return { state: st, result: 'duplicate' };
  const entry: FloatingHorse = { id: horse.id, name: horse.name, ...(typeof horse.programNo === 'number' ? { programNo: horse.programNo } : {}) };
  const nextLegs = leg ? legs.map((l) => (l.raceId === legRace.id ? { ...l, horses: [...l.horses, entry] } : l)) : [...legs, { raceId: legRace.id, horses: [entry] }];
  return { state: { ...st, byHip: { ...st.byHip, [hip]: nextLegs }, minimized: false }, result: 'added' };
}

export function removeHorse(st: FloatingState, hip: string, raceId: string, horseId: string): FloatingState {
  const next = legsOf(st, hip).map((l) => (l.raceId === raceId ? { ...l, horses: l.horses.filter((h) => h.id !== horseId) } : l)).filter((l) => l.horses.length > 0);
  return { ...st, byHip: { ...st.byHip, [hip]: next } };
}

export function clearLeg(st: FloatingState, hip: string, raceId: string): FloatingState {
  return { ...st, byHip: { ...st.byHip, [hip]: legsOf(st, hip).filter((l) => l.raceId !== raceId) } };
}

export function clearHip(st: FloatingState, hip: string): FloatingState {
  const byHip = { ...st.byHip }; delete byHip[hip];
  return { ...st, byHip };
}

export interface FloatingCoupon { betType: string; raceIds: string[]; selections: string[][]; gaps: boolean }

/**
 * Seyyar seçimleri kupon simülatörü biçimine çevirir: ilk dolu koşudan son dolu koşuya kadar ardışık koşular
 * (hipodrom sırası, saate göre). Aradaki boş koşu boş ayak olarak kalır (gaps=true).
 */
export function buildFloatingCoupon(st: FloatingState, hip: string, races: RaceLike[]): FloatingCoupon | null {
  const legs = legsOf(st, hip).filter((l) => l.horses.length);
  if (!legs.length) return null;
  const order = races.filter((r) => r.hippodromeId === hip).slice().sort((a, b) => new Date(a.datetime || 0).getTime() - new Date(b.datetime || 0).getTime());
  const idx = legs.map((l) => order.findIndex((r) => r.id === l.raceId)).filter((i) => i >= 0).sort((a, b) => a - b);
  if (!idx.length) return null;
  const from = idx[0], to = idx[idx.length - 1];
  const span = order.slice(from, to + 1);
  if (span.length > MAX_FLOAT_LEGS) return null;
  const selections = span.map((r) => (legs.find((l) => l.raceId === r.id)?.horses || []).map((h) => h.id));
  return { betType: betTypeForLegs(span.length) || 'ganyan', raceIds: span.map((r) => r.id), selections, gaps: selections.some((s) => !s.length) };
}

/** "Kupon Simülatörüne Gönder": seçimler simülatöre yazılır, ilk koşu seçilir, simülatör sekmesi açılır (otomatik simülasyon yok). */
export function sendFloatingToSimulator(c: FloatingCoupon) {
  const coupon: Omit<StoredCoupon, 'savedAt'> = { betType: c.betType, raceIds: c.raceIds, selections: c.selections };
  saveCoupon(coupon);
  try { sessionStorage.setItem('gx_transfer', 'manual'); sessionStorage.setItem('gx_transfer_from', 'floating'); } catch { /* */ }
  try { window.dispatchEvent(new CustomEvent('gx-select-race', { detail: c.raceIds[0] })); } catch { /* */ }
  navigateTab('tickets');
}

/** Çarpıştırıcı tek koşu yarıştırır: yalnızca tek koşuda seçim varsa o koşuya aktarılır. */
export function floatingColliderRace(c: FloatingCoupon | null): string | null {
  if (!c || c.raceIds.length !== 1) return null;
  return c.raceIds[0];
}
export function sendFloatingToCollider(c: FloatingCoupon) {
  const rid = floatingColliderRace(c);
  if (!rid) return false;
  requestWatch({ betType: 'ganyan', raceIds: [rid], selections: [c.selections[0] || []] });
  try { window.dispatchEvent(new CustomEvent('gx-select-race', { detail: rid })); } catch { /* */ }
  return true;
}
