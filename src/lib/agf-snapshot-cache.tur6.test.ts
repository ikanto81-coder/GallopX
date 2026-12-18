import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { readSnapshot, listSnapshots, __clearSnapshotCacheForTests, SNAPSHOT_CACHE_TTL_MS } from './agf-snapshot';

const snap = (date: string) => JSON.stringify({ date, takenAt: date + 'T06:33:00Z', source: 'tjk-html', races: [] });

describe('TUR 6: AGF snapshot cache', () => {
  let dir: string;
  let reads: number;
  let dirs: number;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agf6-'));
    process.env.AGF_SNAPSHOT_DIR = dir;
    fs.writeFileSync(path.join(dir, 'agf-2026-12-17.json'), snap('2026-12-17'));
    __clearSnapshotCacheForTests();
    reads = 0; dirs = 0;
    const rf = fs.readFileSync.bind(fs); const rd = fs.readdirSync.bind(fs);
    vi.spyOn(fs, 'readFileSync').mockImplementation(((...a: any[]) => { if (String(a[0]).startsWith(dir)) reads++; return (rf as any)(...a); }) as any);
    vi.spyOn(fs, 'readdirSync').mockImplementation(((...a: any[]) => { if (String(a[0]) === dir) dirs++; return (rd as any)(...a); }) as any);
  });
  afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

  it('second read within 60 s does not touch the disk', () => {
    expect(readSnapshot('2026-12-17')?.date).toBe('2026-12-17');
    expect(reads).toBe(1);
    for (let i = 0; i < 5; i++) expect(readSnapshot('2026-12-17')?.date).toBe('2026-12-17');
    expect(reads).toBe(1);
    expect(listSnapshots()).toEqual(['2026-12-17']);
    expect(listSnapshots()).toEqual(['2026-12-17']);
    expect(dirs).toBe(1);
  });

  it('missing snapshot is not cached: the morning file is seen as soon as it is written', () => {
    expect(readSnapshot('2026-12-18')).toBeNull();
    expect(readSnapshot('2026-12-18')).toBeNull();
    expect(reads).toBe(2);
    fs.writeFileSync(path.join(dir, 'agf-2026-12-18.json'), snap('2026-12-18'));
    expect(readSnapshot('2026-12-18')?.date).toBe('2026-12-18');
  });

  it('after 60 s the file is read again', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
    readSnapshot('2026-12-17');
    vi.setSystemTime(new Date(Date.parse('2026-12-18T10:00:00Z') + SNAPSHOT_CACHE_TTL_MS + 1));
    readSnapshot('2026-12-17');
    expect(reads).toBe(2);
  });
});
