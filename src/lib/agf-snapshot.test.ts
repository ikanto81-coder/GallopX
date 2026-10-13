import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { maybeTakeSnapshot, readSnapshot, listSnapshots } from './agf-snapshot';

const payload: any = {
  success: true, source: 'tjk-html',
  data: { races: [{ id: 'r1', hippodromeId: 'tr_ada', datetime: 'x', name: '1. Koşu', horseIds: ['a', 'b'] }],
    horses: [{ id: 'a', name: 'A', programNo: 1, gateNumber: 4, agf: 30, liveOdds: 2.5 }, { id: 'b', name: 'B', programNo: 2, gateNumber: 1, agf: 10, liveOdds: 8 }] },
};
describe('agf snapshot', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agf-')); process.env.AGF_SNAPSHOT_DIR = dir; });
  it('disabled without dir', async () => { delete process.env.AGF_SNAPSHOT_DIR; expect(await maybeTakeSnapshot(async () => payload)).toBe('disabled'); });
  it('waits until 09:30 Istanbul, writes once/day', async () => {
    expect(await maybeTakeSnapshot(async () => payload, new Date('2026-10-13T06:00:00Z'))).toBe('early'); // 09:00 TR
    expect(await maybeTakeSnapshot(async () => payload, new Date('2026-10-13T06:45:00Z'))).toBe('written');
    expect(await maybeTakeSnapshot(async () => payload, new Date('2026-10-13T08:00:00Z'))).toBe('exists');
    const s = readSnapshot('2026-10-13')!;
    expect(s.races[0].horses[0]).toMatchObject({ gateNumber: 4, agf: 30, ganyan: 2.5 });
    expect(listSnapshots()).toEqual(['2026-10-13']);
  });
  it('skips demo data', async () => {
    expect(await maybeTakeSnapshot(async () => ({ ...payload, source: 'demo' }), new Date('2026-10-13T08:00:00Z'))).toBe('no-live-data');
  });
});
