import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const scrapeDailyProgram = vi.fn();
const scrapeResults = vi.fn(async () => []);
vi.mock('./tjk-scraper.js', async (orig) => {
  const actual: any = await orig();
  return { ...actual, scrapeDailyProgram: (...a: any[]) => scrapeDailyProgram(...a), scrapeResults: (...a: any[]) => scrapeResults(...(a as [])) };
});

const program = (name = 'TEST AT 1') => ({
  date: '18/12/2026',
  scrapedAt: new Date().toISOString(),
  tracks: [{
    id: 'tjk_city_3', sehirId: '3', name: 'İstanbul', hippodromeId: 'tr_ist', country: 'TR',
    races: [{ raceNumber: 1, time: '14.00', raceName: 'Şartlı 4', distance: 1400, trackType: 'Çim', horses: [
      { horseNo: '1', horseName: name, jockey: 'J1', trainer: 'T1' },
      { horseNo: '2', horseName: name + ' B', jockey: 'J2', trainer: 'T2' },
    ] }],
  }],
});
const empty = (warning = 'Failed to scrape TJK program: connect ECONNREFUSED') => ({ date: '18/12/2026', tracks: [], scrapedAt: new Date().toISOString(), warning });

async function fresh() {
  vi.resetModules();
  return await import('./daily-program.js');
}

describe('TUR5 daily program fallback', () => {
  let warn: any, err: any;
  beforeEach(() => {
    scrapeDailyProgram.mockReset();
    delete process.env.TJK_AUTH_KEY; delete process.env.AGF_SNAPSHOT_DIR; delete process.env.PROGRAM_LAST_GOOD_FILE;
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    err = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
  });
  afterEach(() => { vi.useRealTimers(); warn.mockRestore(); err.mockRestore(); });

  it('a1) TJK unreachable, no previous data → unavailable, no demo races, clean message', async () => {
    const m = await fresh();
    scrapeDailyProgram.mockResolvedValue(empty());
    const p = await m.resolveDailyProgram();
    console.log('a1 →', JSON.stringify({ success: p.success, source: p.source, status: p.status, warning: p.warning, races: p.data.races.length, horses: p.data.horses.length }));
    expect(p.source).toBe('unavailable');
    expect(p.status).toBe('unavailable');
    expect(p.warning).toBe('Veri şu an alınamıyor.');
    expect(p.data.races).toEqual([]);
    expect(p.data.horses).toEqual([]);
    expect(JSON.stringify(p)).not.toMatch(/demo|Demo|ECONNREFUSED/);
  });

  it('a2) TJK unreachable, previous successful data → last successful data with date + time, marked stale', async () => {
    const m = await fresh();
    scrapeDailyProgram.mockResolvedValueOnce(program('GERCEK AT'));
    const ok = await m.resolveDailyProgram();
    expect(ok.source).toBe('tjk-html');
    const fetchedAt = ok.fetchedAt;
    vi.setSystemTime(new Date('2026-12-18T16:30:00Z')); // TUR 11: beyond 5 min TTL + 6 h stale window
    scrapeDailyProgram.mockResolvedValue(empty());
    const p = await m.resolveDailyProgram();
    console.log('a2 →', JSON.stringify({ source: p.source, status: p.status, stale: p.stale, date: p.date, fetchedAt: p.fetchedAt, warning: p.warning, races: p.data.races.length, firstHorse: p.data.horses[0]?.name }));
    expect(p.stale).toBe(true);
    expect(p.status).toBe('stale');
    expect(p.source).toBe('tjk-html');
    expect(p.fetchedAt).toBe(fetchedAt);
    expect(p.date).toBe('18/12/2026');
    expect(p.data.horses[0].name).toBe('GERCEK AT');
    expect(p.warning).toMatch(/^Veri şu an alınamıyor\. Son başarılı veri gösteriliyor \(18\/12\/2026\), son güncelleme: 18\.12\.2026 13:00 \(TSİ\)\.$/);
  });

  it('b) empty parse does not overwrite stored populated data, and logs', async () => {
    const m = await fresh();
    scrapeDailyProgram.mockResolvedValueOnce(program('KORUNAN AT'));
    await m.resolveDailyProgram();
    vi.setSystemTime(new Date('2026-12-18T16:30:00Z')); // TUR 11: beyond 5 min TTL + 6 h stale window
    scrapeDailyProgram.mockResolvedValue({ date: '18/12/2026', scrapedAt: '', tracks: [{ id: 'x', sehirId: '3', name: 'İstanbul', hippodromeId: 'tr_ist', races: [] }], warning: 'TJK HTML: tracks found but no races/horses parsed' });
    const p = await m.resolveDailyProgram();
    const logs = [...warn.mock.calls, ...err.mock.calls].map((c: any[]) => c.join(' '));
    console.log('b →', JSON.stringify({ source: p.source, stale: p.stale, horses: p.data.horses.map((h: any) => h.name) }));
    console.log('b logs →', logs.filter((l: string) => /daily-program|tjk/.test(l)).join(' | '));
    expect(p.data.horses[0].name).toBe('KORUNAN AT');
    expect(logs.some((l: string) => /boş döndü/.test(l))).toBe(true);
    expect(logs.some((l: string) => /üstüne yazılmadı/.test(l))).toBe(true);
    // next call within fallback TTL still serves the preserved data; recovery returns live
    vi.setSystemTime(new Date('2026-12-18T23:00:00Z')); // TUR 11: past fallback TTL + 6 h stale window (02:00 TRT next day) → blocking reload
    scrapeDailyProgram.mockResolvedValue(program('YENI AT'));
    const p2 = await m.resolveDailyProgram();
    console.log('b recovery →', JSON.stringify({ source: p2.source, status: p2.status, horse: p2.data.horses[0].name }));
    expect(p2.status).toBe('live');
    expect(p2.data.horses[0].name).toBe('YENI AT');
  });

  it('c) 10 concurrent requests → exactly 1 scrape', async () => {
    const m = await fresh();
    let calls = 0;
    scrapeDailyProgram.mockImplementation(() => { calls++; return new Promise((r) => setTimeout(() => r(program()), 50)); });
    const res = await Promise.all(Array.from({ length: 10 }, () => m.resolveDailyProgram()));
    console.log(`c → 10 concurrent resolveDailyProgram calls, scrapeDailyProgram invocations = ${calls}, sources = ${[...new Set(res.map((r) => r.source))].join(',')}`);
    expect(calls).toBe(1);
    // within fresh TTL: more calls, still no new scrape
    await Promise.all(Array.from({ length: 10 }, () => m.resolveDailyProgram()));
    expect(calls).toBe(1);
  });

  it('c2) 10 concurrent requests while TJK failing → 1 scrape, all unavailable', async () => {
    const m = await fresh();
    let calls = 0;
    scrapeDailyProgram.mockImplementation(() => { calls++; return new Promise((r) => setTimeout(() => r(empty()), 50)); });
    const res = await Promise.all(Array.from({ length: 10 }, () => m.resolveDailyProgram()));
    console.log(`c2 → failing TJK, 10 concurrent calls, scrape invocations = ${calls}`);
    expect(calls).toBe(1);
    expect(res.every((r) => r.source === 'unavailable')).toBe(true);
  });
});
