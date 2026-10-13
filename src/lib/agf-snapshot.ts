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

export function readSnapshot(date: string): AgfSnapshot | null {
  const dir = snapshotDir();
  if (!dir) return null;
  try {
    return JSON.parse(fs.readFileSync(snapshotPath(dir, date), 'utf8'));
  } catch {
    return null;
  }
}

export function listSnapshots(): string[] {
  const dir = snapshotDir();
  if (!dir) return [];
  try {
    return fs.readdirSync(dir).map((f) => f.match(/^agf-(\d{4}-\d{2}-\d{2})\.json$/)?.[1]).filter(Boolean).sort() as string[];
  } catch {
    return [];
  }
}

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
  };
  setTimeout(tick, 30_000);
  timer = setInterval(tick, everyMs);
  (timer as any).unref?.();
}
