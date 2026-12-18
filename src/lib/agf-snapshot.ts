/**
 * Daily morning AGF/ganyan snapshot.
 * Storage: JSON files in AGF_SNAPSHOT_DIR (a mounted VPS volume). Disabled when unset,
 * so only containers explicitly configured (staging) write anything.
 * Purpose: a pre-race (morning) market record, so future backtests are not limited to
 * closing AGF/ganyan from result pages.
 */
import fs from 'fs';
import path from 'path';
import type { DailyProgramPayload } from './daily-program.js';

export interface SnapshotHorse {
  id: string;
  name: string;
  programNo?: number;
  gateNumber?: number;
  agf?: number;
  ganyan?: number;
  scratched?: boolean;
}
export interface SnapshotRace {
  raceId: string;
  hippodromeId: string;
  datetime: string;
  name: string;
  horses: SnapshotHorse[];
}
export interface AgfSnapshot {
  date: string; // YYYY-MM-DD (Europe/Istanbul)
  takenAt: string; // ISO
  source: string;
  races: SnapshotRace[];
}

export function snapshotDir(): string | null {
  const d = (process.env.AGF_SNAPSHOT_DIR || '').trim();
  return d || null;
}

export function buildSnapshot(date: string, payload: DailyProgramPayload, now = new Date()): AgfSnapshot {
  const byId = new Map(payload.data.horses.map((h: any) => [h.id, h]));
  return {
    date,
    takenAt: now.toISOString(),
    source: payload.source,
    races: payload.data.races.map((r) => ({
      raceId: r.id,
      hippodromeId: r.hippodromeId,
      datetime: r.datetime,
      name: r.name,
      horses: r.horseIds.map((id) => {
        const h: any = byId.get(id) || {};
        return {
          id,
          name: h.name,
          programNo: h.programNo,
          gateNumber: h.gateNumber,
          agf: h.agf,
          ganyan: h.liveOdds,
          scratched: h.scratched,
        };
      }),
    })),
  };
}

/** Istanbul hour/min + date key */
export function istanbulParts(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d);
  const g = (t: string) => f.find((p) => p.type === t)?.value || '';
  return { date: `${g('year')}-${g('month')}-${g('day')}`, hour: parseInt(g('hour'), 10) % 24, minute: parseInt(g('minute'), 10) };
}

export function snapshotPath(dir: string, date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('bad date');
  return path.join(dir, `agf-${date}.json`);
}

// TUR 6: snapshots are written once per day and never change afterwards, but every /api/alerts poll
// (each logged-in user, every 3 min) and each snapshot endpoint re-read and re-parsed the file.
// Found snapshots are kept in memory for 60 s; "not found" is never cached, so the morning snapshot
// is visible as soon as it is written.
export const SNAPSHOT_CACHE_TTL_MS = 60_000;
const snapshotCache = new Map<string, { at: number; snap: AgfSnapshot }>();
let listCache: { at: number; dir: string; dates: string[] } | null = null;
const fresh = (at: number, now: number) => now >= at && now - at < SNAPSHOT_CACHE_TTL_MS;

export function readSnapshot(date: string): AgfSnapshot | null {
  const dir = snapshotDir();
  if (!dir) return null;
  const key = dir + '|' + date;
  const now = Date.now();
  const hit = snapshotCache.get(key);
  if (hit && fresh(hit.at, now)) return hit.snap;
  try {
    const snap = JSON.parse(fs.readFileSync(snapshotPath(dir, date), 'utf8')) as AgfSnapshot;
    snapshotCache.delete(key);
    snapshotCache.set(key, { at: now, snap });
    while (snapshotCache.size > 60) snapshotCache.delete(snapshotCache.keys().next().value as string);
    return snap;
  } catch {
    snapshotCache.delete(key);
    return null;
  }
}

export function listSnapshots(): string[] {
  const dir = snapshotDir();
  if (!dir) return [];
  const now = Date.now();
  if (listCache && listCache.dir === dir && fresh(listCache.at, now)) return [...listCache.dates];
  try {
    const dates = fs.readdirSync(dir).map((f) => f.match(/^agf-(\d{4}-\d{2}-\d{2})\.json$/)?.[1]).filter(Boolean).sort() as string[];
    listCache = { at: now, dir, dates };
    return [...dates];
  } catch {
    return [];
  }
}

/** Test helper. */
export function __clearSnapshotCacheForTests(): void { snapshotCache.clear(); listCache = null; }

/** Snapshot window: from 09:30 Istanbul until first race; we take one per day, first eligible tick. */
export const SNAPSHOT_HOUR = 9;
export const SNAPSHOT_MINUTE = 30;

export async function maybeTakeSnapshot(
  resolve: () => Promise<DailyProgramPayload>,
  now = new Date(),
): Promise<'disabled' | 'early' | 'exists' | 'no-live-data' | 'written'> {
  const dir = snapshotDir();
  if (!dir) return 'disabled';
  const p = istanbulParts(now);
  if (p.hour * 60 + p.minute < SNAPSHOT_HOUR * 60 + SNAPSHOT_MINUTE) return 'early';
  const file = snapshotPath(dir, p.date);
  if (fs.existsSync(file)) return 'exists';
  const payload = await resolve();
  if (payload.source === 'demo' || !payload.data.races.length) return 'no-live-data';
  const snap = buildSnapshot(p.date, payload, now);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(snap));
  fs.renameSync(tmp, file);
  return 'written';
}

let timer: ReturnType<typeof setInterval> | null = null;
export function startAgfSnapshotScheduler(resolve: () => Promise<DailyProgramPayload>, everyMs = 10 * 60_000) {
  if (timer || !snapshotDir()) return;
  const tick = () => {
    maybeTakeSnapshot(resolve)
      .then((r) => { if (r === 'written') console.log('[agf-snapshot] written', istanbulParts().date); })
      .catch((e) => console.warn('[agf-snapshot] failed:', e?.message || e));
    // TUR 9: koşu bazlı yarış öncesi son AGF kaydı (başlamamış koşular güncellenir).
    updatePreRaceSnapshots(resolve)
      .catch((e) => console.warn('[agf-prerace] failed:', e?.message || e));
  };
  setTimeout(tick, 30_000);
  timer = setInterval(tick, everyMs);
  (timer as any).unref?.();
}

// ---------------------------------------------------------------------------
// TUR 9: koşu bazlı "yarış öncesi son AGF" kaydı.
// Sabah kaydı (yukarıda) günde bir kez, 09:30'dan sonraki ilk turda alınır ve bir daha değişmez;
// öğleden sonraki koşular için yarışa yakın AGF'yi temsil etmez. Aşağıdaki kayıt, zamanlayıcının
// her turunda (varsayılan 10 dk) günün programını okur ve henüz BAŞLAMAMIŞ her koşu için o koşunun
// kaydını güncel AGF/ganyan + zaman damgasıyla değiştirir. Koşu başlayınca kayıt dondurulur; böylece
// her koşu için "başlangıçtan önceki son AGF" ve kaç dakika önce alındığı saklanır.
// Dosya: <AGF_SNAPSHOT_DIR>/prerace/prerace-YYYY-MM-DD.json (sabah kaydı dosyalarından ayrı).
// ---------------------------------------------------------------------------

export interface PreRaceHorse extends SnapshotHorse {
  agfRank?: number;
}
export interface PreRaceSnapshot {
  raceId: string;
  hippodromeId: string;
  /** Planlanan başlangıç (ISO, UTC). */
  startAt: string;
  name: string;
  /** Bu kaydın alındığı an (ISO). Her zaman startAt'ten öncedir. */
  takenAt: string;
  /** takenAt ile startAt arasındaki dakika (1 ondalık). */
  minutesBeforeStart: number;
  source: string;
  /** Program verisinin TJK'dan en son başarıyla çekildiği an (varsa). */
  dataFetchedAt?: string;
  horses: PreRaceHorse[];
}
export interface PreRaceDayFile {
  date: string;
  updatedAt: string;
  races: Record<string, PreRaceSnapshot>;
}

export function preRacePath(dir: string, date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('bad date');
  return path.join(dir, 'prerace', `prerace-${date}.json`);
}

export function readPreRaceSnapshots(date: string): PreRaceDayFile | null {
  const dir = snapshotDir();
  if (!dir) return null;
  try {
    return JSON.parse(fs.readFileSync(preRacePath(dir, date), 'utf8')) as PreRaceDayFile;
  } catch {
    return null;
  }
}

function istanbulDateOf(d: Date): string {
  return istanbulParts(d).date;
}

/**
 * Henüz başlamamış koşuların kaydını günceller; başlamış koşuların kaydına dokunmaz.
 * Program demo/boş/eski (stale) ise hiçbir şey yazılmaz.
 */
export async function updatePreRaceSnapshots(
  resolve: () => Promise<DailyProgramPayload>,
  now = new Date(),
): Promise<'disabled' | 'no-live-data' | 'stale' | 'nothing-upcoming' | 'updated'> {
  const dir = snapshotDir();
  if (!dir) return 'disabled';
  const payload = await resolve();
  if (payload.source === 'demo' || payload.source === 'unavailable' || !payload.data.races.length) return 'no-live-data';
  if (payload.stale || payload.status === 'stale') return 'stale';

  const byId = new Map(payload.data.horses.map((h: any) => [h.id, h]));
  const upcoming = payload.data.races
    .map((r) => ({ r, start: Date.parse(r.datetime) }))
    .filter(({ start }) => Number.isFinite(start) && start > now.getTime());
  if (!upcoming.length) return 'nothing-upcoming';

  const byDate = new Map<string, typeof upcoming>();
  for (const u of upcoming) {
    const d = istanbulDateOf(new Date(u.start));
    byDate.set(d, [...(byDate.get(d) || []), u]);
  }
  for (const [date, list] of byDate) {
    const file = preRacePath(dir, date);
    let day: PreRaceDayFile = { date, updatedAt: now.toISOString(), races: {} };
    try { day = JSON.parse(fs.readFileSync(file, 'utf8')) as PreRaceDayFile; } catch { /* yeni gün */ }
    for (const { r, start } of list) {
      day.races[r.id] = {
        raceId: r.id,
        hippodromeId: r.hippodromeId,
        startAt: new Date(start).toISOString(),
        name: r.name,
        takenAt: now.toISOString(),
        minutesBeforeStart: Math.round(((start - now.getTime()) / 60_000) * 10) / 10,
        source: payload.source,
        dataFetchedAt: payload.fetchedAt,
        horses: r.horseIds.map((id) => {
          const h: any = byId.get(id) || {};
          return {
            id,
            name: h.name,
            programNo: h.programNo,
            gateNumber: h.gateNumber,
            agf: h.agf,
            ganyan: h.liveOdds,
            scratched: h.scratched,
          };
        }),
      };
    }
    day.updatedAt = now.toISOString();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(day));
    fs.renameSync(tmp, file);
  }
  return 'updated';
}

/** Backtest için: bir koşunun yarış öncesi son AGF kaydı (yoksa null). */
export function lastPreRaceSnapshot(date: string, raceId: string): PreRaceSnapshot | null {
  return readPreRaceSnapshots(date)?.races?.[raceId] ?? null;
}
