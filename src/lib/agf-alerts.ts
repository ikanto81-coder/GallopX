/**
 * Premium "AGF drop" alert — a MARKET SIGNAL, not a prediction or guarantee.
 *
 * Definition (documented, deliberately conservative to avoid noise):
 *   morning = AGF % in the day's morning snapshot (taken ≥09:30 TR, see agf-snapshot.ts)
 *   current = latest AGF % from the live TJK program
 *   alert when, before the race starts and the horse is not scratched:
 *     morning ≥ ALERT_MIN_MORNING_AGF (3 %)              — ignore long shots where tiny moves are noise
 *     morning − current ≥ ALERT_MIN_ABS_DROP (2.0 pts)    — absolute floor
 *     (morning − current) / morning ≥ ALERT_MIN_REL_DROP (30 %)
 *   One alert per (user, race, horse) per day. Scratched horses produce a separate "scratched" notice.
 */
export const ALERT_MIN_MORNING_AGF = 3;
export const ALERT_MIN_ABS_DROP = 2;
export const ALERT_MIN_REL_DROP = 0.3;
export const MAX_FAVORITES = 30;
export const MAX_ALERTS_STORED = 50;

export type Favorite = { horseId: string; raceId: string; horseName?: string; date: string; addedAt: string };
export type AgfAlert = {
  id: string; kind: 'agf_drop' | 'scratched'; horseId: string; raceId: string; horseName: string; raceName?: string;
  morningAgf: number | null; currentAgf: number | null; relDrop: number | null; at: string; read: boolean; date: string;
};
export type AlertDoc = { favorites: Favorite[]; alerts: AgfAlert[] };

export function isSignificantDrop(morning: number | null | undefined, current: number | null | undefined) {
  if (!(typeof morning === 'number' && typeof current === 'number')) return null;
  if (!(morning >= ALERT_MIN_MORNING_AGF)) return null;
  const abs = morning - current;
  const rel = abs / morning;
  if (abs >= ALERT_MIN_ABS_DROP && rel >= ALERT_MIN_REL_DROP) return { abs, rel };
  return null;
}

/** Pure evaluation: returns NEW alerts for today's favourites. */
export function evaluateAlerts(
  doc: AlertDoc,
  snapshot: { date: string; races: { raceId: string; name?: string; horses: { id: string; name: string; agf?: number | null }[] }[] } | null,
  current: { races: any[]; horses: any[] },
  now = new Date(),
): AgfAlert[] {
  if (!snapshot) return [];
  const seen = new Set(doc.alerts.map((a) => `${a.date}|${a.kind}|${a.raceId}|${a.horseId}`));
  const horses = new Map(current.horses.map((h: any) => [h.id, h]));
  const races = new Map(current.races.map((r: any) => [r.id, r]));
  const out: AgfAlert[] = [];
  for (const f of doc.favorites) {
    if (f.date !== snapshot.date) continue;
    const race = races.get(f.raceId);
    if (!race || new Date(race.datetime).getTime() <= now.getTime()) continue; // started / unknown
    const sr = snapshot.races.find((r) => r.raceId === f.raceId);
    const sh = sr?.horses.find((h) => h.id === f.horseId);
    const ch: any = horses.get(f.horseId);
    if (!sh || !ch) continue;
    const base = { horseId: f.horseId, raceId: f.raceId, horseName: ch.name || sh.name, raceName: race.name, at: now.toISOString(), read: false, date: snapshot.date };
    if (ch.scratched) {
      const key = `${snapshot.date}|scratched|${f.raceId}|${f.horseId}`;
      if (!seen.has(key)) { out.push({ ...base, id: key, kind: 'scratched', morningAgf: sh.agf ?? null, currentAgf: null, relDrop: null }); seen.add(key); }
      continue;
    }
    const d = isSignificantDrop(sh.agf, ch.agf);
    const key = `${snapshot.date}|agf_drop|${f.raceId}|${f.horseId}`;
    if (d && !seen.has(key)) { out.push({ ...base, id: key, kind: 'agf_drop', morningAgf: sh.agf!, currentAgf: ch.agf, relDrop: Math.round(d.rel * 1000) / 1000 }); seen.add(key); }
  }
  return out;
}

export function addFavorite(doc: AlertDoc, f: Favorite, max: number = MAX_FAVORITES): AlertDoc | 'limit' {
  const favorites = doc.favorites.filter((x) => x.date === f.date); // keep only today's
  if (favorites.some((x) => x.horseId === f.horseId && x.raceId === f.raceId)) return { ...doc, favorites };
  if (favorites.length >= max) return 'limit';
  return { ...doc, favorites: [...favorites, f] };
}

export function mergeAlerts(doc: AlertDoc, fresh: AgfAlert[]): AlertDoc {
  return { ...doc, alerts: [...fresh, ...doc.alerts].slice(0, MAX_ALERTS_STORED) };
}

export const ALERT_DISCLAIMER_TR = 'Piyasa sinyalidir: AGF (oynanma oranı) sabahtan bu yana belirgin düştü. Tahmin veya garanti değildir.';
export function alertMessageTr(a: AgfAlert): string {
  if (a.kind === 'scratched') return `${a.horseName} koşmayacak (koşmaz). ${a.raceName || ''}`.trim();
  return `${a.horseName}: AGF %${a.morningAgf?.toFixed(2)} → %${a.currentAgf?.toFixed(2)} (−%${Math.round((a.relDrop || 0) * 100)} göreli). ${ALERT_DISCLAIMER_TR}`;
}
