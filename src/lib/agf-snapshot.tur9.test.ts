import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { updatePreRaceSnapshots, readPreRaceSnapshots, lastPreRaceSnapshot, maybeTakeSnapshot, readSnapshot } from './agf-snapshot';

const mk = (agfA: number, extra: any = {}) => ({
  success: true, source: 'tjk-html', fetchedAt: '2026-10-13T10:00:00.000Z', ...extra,
  data: {
    races: [
      { id: 'r1', hippodromeId: 'tr_ada', datetime: '2026-10-13T11:00:00.000Z', name: '1. Koşu 14.00', horseIds: ['a', 'b'] },
      { id: 'r2', hippodromeId: 'tr_ada', datetime: '2026-10-13T13:00:00.000Z', name: '4. Koşu 16.00', horseIds: ['a', 'b'] },
    ],
    horses: [
      { id: 'a', name: 'A', programNo: 1, gateNumber: 4, agf: agfA, liveOdds: 2.5 },
      { id: 'b', name: 'B', programNo: 2, gateNumber: 1, agf: 10, liveOdds: 8 },
    ],
  },
});

describe('TUR 9 pre-race AGF snapshot (per race, last before start)', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agf-pre-')); process.env.AGF_SNAPSHOT_DIR = dir; });

  it('disabled without dir', async () => {
    delete process.env.AGF_SNAPSHOT_DIR;
    expect(await updatePreRaceSnapshots(async () => mk(30) as any)).toBe('disabled');
  });

  it('keeps updating upcoming races and freezes each race once it has started', async () => {
    expect(await updatePreRaceSnapshots(async () => mk(30) as any, new Date('2026-10-13T09:00:00Z'))).toBe('updated');
    expect(await updatePreRaceSnapshots(async () => mk(35) as any, new Date('2026-10-13T10:50:00Z'))).toBe('updated');
    let r1 = lastPreRaceSnapshot('2026-10-13', 'r1')!;
    expect(r1.takenAt).toBe('2026-10-13T10:50:00.000Z');
    expect(r1.minutesBeforeStart).toBe(10);
    expect(r1.horses[0].agf).toBe(35);

    // r1 started at 11:00Z → later ticks must not overwrite it; r2 is still upcoming and gets updated.
    expect(await updatePreRaceSnapshots(async () => mk(50) as any, new Date('2026-10-13T11:05:00Z'))).toBe('updated');
    r1 = lastPreRaceSnapshot('2026-10-13', 'r1')!;
    expect(r1.takenAt).toBe('2026-10-13T10:50:00.000Z');
    expect(r1.horses[0].agf).toBe(35);
    const r2 = lastPreRaceSnapshot('2026-10-13', 'r2')!;
    expect(r2.takenAt).toBe('2026-10-13T11:05:00.000Z');
    expect(r2.horses[0].agf).toBe(50);
    expect(Date.parse(r1.takenAt)).toBeLessThan(Date.parse(r1.startAt));
  });

  it('never records a snapshot at or after the start, and writes nothing when all races started', async () => {
    expect(await updatePreRaceSnapshots(async () => mk(30) as any, new Date('2026-10-13T13:00:00Z'))).toBe('nothing-upcoming');
    expect(readPreRaceSnapshots('2026-10-13')).toBeNull();
  });

  it('skips demo and stale data', async () => {
    expect(await updatePreRaceSnapshots(async () => mk(30, { source: 'demo' }) as any, new Date('2026-10-13T09:00:00Z'))).toBe('no-live-data');
    expect(await updatePreRaceSnapshots(async () => mk(30, { stale: true }) as any, new Date('2026-10-13T09:00:00Z'))).toBe('stale');
    expect(readPreRaceSnapshots('2026-10-13')).toBeNull();
  });

  it('does not change the morning snapshot file or its listing', async () => {
    expect(await maybeTakeSnapshot(async () => mk(30) as any, new Date('2026-10-13T06:45:00Z'))).toBe('written');
    await updatePreRaceSnapshots(async () => mk(40) as any, new Date('2026-10-13T10:00:00Z'));
    expect(readSnapshot('2026-10-13')!.races[0].horses[0].agf).toBe(30);
    expect(fs.existsSync(path.join(dir, 'prerace', 'prerace-2026-10-13.json'))).toBe(true);
  });
});
