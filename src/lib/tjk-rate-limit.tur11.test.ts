/**
 * TUR 11: TJK 429 simulation.
 * axios is mocked, so the real scraper (retry policy, tab loop, results loop) runs against fake TJK responses.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';

const axiosGet = vi.fn();
vi.mock('axios', () => ({ default: { create: () => ({ get: (...a: any[]) => axiosGet(...a) }) } }));

const fx = (f: string) => fs.readFileSync(path.join(__dirname, '__fixtures__', f), 'utf8');
const MAIN = fx('tjk-main-20261013.html');
const CITY = fx('tjk-adana-r1.html');

const err = (status: number, headers: Record<string, string> = {}) => Object.assign(new Error(`Request failed with status code ${status}`), { response: { status, headers } });
const isProgramMain = (u: string) => u.includes('/Page/GunlukYarisProgrami');
const isProgramCity = (u: string) => u.includes('/Sehir/GunlukYarisProgrami');
const isResults = (u: string) => u.includes('GunlukYarisSonuclari');
const settle = (ms = 4500) => new Promise((r) => setTimeout(r, ms));
const calls = () => axiosGet.mock.calls.map((c) => String(c[0]));

async function loadAll() {
  vi.resetModules();
  const scraper = await import('./tjk-scraper.js');
  const dp = await import('./daily-program.js');
  const cd = await import('./tjk-cooldown.js');
  const agf = await import('./agf-snapshot.js');
  return { scraper, dp, cd, agf };
}

let warn: any, error: any, log: any;
beforeEach(() => {
  axiosGet.mockReset();
  delete process.env.TJK_AUTH_KEY; delete process.env.AGF_SNAPSHOT_DIR; delete process.env.PROGRAM_LAST_GOOD_FILE; delete process.env.PROGRAM_PREWARM_NIGHT_MINUTES;
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  error = vi.spyOn(console, 'error').mockImplementation(() => {});
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); warn.mockRestore(); error.mockRestore(); log.mockRestore(); });

describe('TUR 11 retry policy', () => {
  it('429 and 403 are never retried; 5xx / network error retried at most once (2 attempts)', async () => {
    const { scraper } = await loadAll();
    const sleep = async () => {};
    for (const st of [429, 403]) {
      let n = 0;
      await expect(scraper.withRetry(async () => { n++; throw err(st); }, { sleep })).rejects.toBeTruthy();
      expect(n, `status ${st}`).toBe(1);
      expect(scraper.isTransientError(err(st))).toBe(false);
    }
    let n5 = 0;
    await expect(scraper.withRetry(async () => { n5++; throw err(503); }, { sleep })).rejects.toBeTruthy();
    expect(n5).toBe(2);
    let nn = 0;
    await expect(scraper.withRetry(async () => { nn++; throw { code: 'ETIMEDOUT' }; }, { sleep })).rejects.toBeTruthy();
    expect(nn).toBe(2);
    let n404 = 0;
    await expect(scraper.withRetry(async () => { n404++; throw err(404); }, { sleep })).rejects.toBeTruthy();
    expect(n404).toBe(1);
  });

  it('parses Retry-After seconds and HTTP-date', async () => {
    const { cd } = await loadAll();
    const now = Date.parse('2026-12-18T10:00:00Z');
    expect(cd.parseRetryAfterMs('120', now)).toBe(120_000);
    expect(cd.parseRetryAfterMs('Fri, 18 Dec 2026 10:20:00 GMT', now)).toBe(20 * 60_000);
    expect(cd.parseRetryAfterMs('garbage', now)).toBeUndefined();
    expect(cd.parseRetryAfterMs(undefined, now)).toBeUndefined();
  });
});

describe('TUR 11 scraper: 429 stops the round', () => {
  it('429 on program main page → 1 request, no retry, typed error with Retry-After', async () => {
    const { scraper, cd } = await loadAll();
    axiosGet.mockRejectedValue(err(429, { 'retry-after': '120' }));
    await expect(scraper.scrapeDailyProgram()).rejects.toSatisfy((e: any) => cd.isTjkRateLimitError(e) && e.retryAfterMs === 120_000);
    expect(axiosGet).toHaveBeenCalledTimes(1);
  });

  it('429 mid-loop on tab #2 → remaining tabs not fetched, no retry', async () => {
    const { scraper, cd } = await loadAll();
    let city = 0;
    axiosGet.mockImplementation(async (url: string) => {
      if (isProgramMain(url)) return { data: MAIN };
      if (isProgramCity(url)) { city++; if (city === 2) throw err(429); return { data: CITY }; }
      throw new Error('unexpected ' + url);
    });
    await expect(scraper.scrapeDailyProgram()).rejects.toSatisfy((e: any) => cd.isTjkRateLimitError(e));
    const c = calls();
    expect(c.filter(isProgramCity).length).toBe(2); // tab #1 ok, tab #2 → 429 once, tab #3.. not requested
    expect(c.filter(isResults).length).toBe(0);
  });

  it('403 on a tab is not retried (tab skipped, round continues as before)', async () => {
    const { scraper } = await loadAll();
    let city = 0;
    axiosGet.mockImplementation(async (url: string) => {
      if (isProgramMain(url)) return { data: MAIN };
      if (isProgramCity(url)) { city++; if (city === 1) throw err(403); return { data: CITY }; }
      return { data: '' };
    });
    const r = await scraper.scrapeDailyProgram();
    expect(axiosGet.mock.calls.filter((c) => isProgramCity(String(c[0]))).length).toBe(city);
    expect(city).toBeGreaterThan(2);
    expect(r.warning || '').toMatch(/403/);
  });

  it('429 in results → results round stops, typed error', async () => {
    const { scraper, cd } = await loadAll();
    axiosGet.mockImplementation(async (url: string) => {
      if (url.includes('/Page/GunlukYarisSonuclari')) return { data: MAIN };
      if (url.includes('/Sehir/GunlukYarisSonuclari')) throw err(429);
      throw new Error('unexpected ' + url);
    });
    await expect(scraper.scrapeResults()).rejects.toSatisfy((e: any) => cd.isTjkRateLimitError(e));
    expect(calls().filter((u) => u.includes('/Sehir/GunlukYarisSonuclari')).length).toBe(1);
  });
});

describe('TUR 11 backoff', () => {
  it('5 → 15 → 30 → 60 → 60 min, Retry-After honoured, reset after success', async () => {
    const { cd } = await loadAll();
    const t0 = Date.parse('2026-12-18T10:00:00Z');
    const seq = [1, 2, 3, 4, 5].map((i) => cd.noteTjkRateLimit(undefined, t0) / 60_000);
    expect(seq).toEqual([5, 15, 30, 60, 60]);
    expect(cd.isTjkCoolingDown(t0 + 59 * 60_000)).toBe(true);
    expect(cd.isTjkCoolingDown(t0 + 60 * 60_000)).toBe(false);
    cd.noteTjkSuccess();
    expect(cd.tjkBackoffLevel()).toBe(0);
    // Retry-After 20 min on first 429 → max(5, 20) = 20 min
    expect(cd.noteTjkRateLimit(20 * 60_000, t0) / 60_000).toBe(20);
    // next step 15, Retry-After 2 min → stays 15
    expect(cd.noteTjkRateLimit(2 * 60_000, t0) / 60_000).toBe(15);
    // next step 30, Retry-After 10 h → capped at 6 h
    expect(cd.noteTjkRateLimit(10 * 3600_000, t0) / 3600_000).toBe(6);
  });
});

describe('TUR 11 daily program: cooldown, cache, results interval', { timeout: 90_000 }, () => {
  const okRoute = async (url: string) => {
    if (isProgramMain(url) || url.includes('/Page/GunlukYarisSonuclari')) return { data: MAIN };
    return { data: CITY };
  };

  it('429 → last-good stale served; during cooldown user requests do NOT hit TJK; TTL = cooldown; success resets', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
    const { dp, cd } = await loadAll();
    axiosGet.mockImplementation(okRoute);
    const live = await dp.resolveDailyProgram();
    expect(live.status).toBe('live');
    expect(live.data.races.length).toBeGreaterThan(0);

    // 6 min later cache expired+? within stale window → background refresh; force expiry beyond stale window instead
    vi.setSystemTime(new Date('2026-12-18T16:30:00Z'));
    axiosGet.mockReset();
    axiosGet.mockRejectedValue(err(429));
    const p = await dp.resolveDailyProgram();
    expect(p.status).toBe('stale');
    expect(p.source).toBe('tjk-html');
    expect(p.data.races.length).toBe(live.data.races.length);
    expect(axiosGet).toHaveBeenCalledTimes(1); // main page 429 once, no retry, no tabs, no results
    expect(cd.isTjkCoolingDown()).toBe(true);
    expect(cd.tjkCooldownRemainingMs()).toBe(5 * 60_000);

    // user requests during the 5 min cooldown: 0 upstream calls
    axiosGet.mockReset();
    for (const min of [1, 2, 4]) {
      vi.setSystemTime(new Date(Date.parse('2026-12-18T16:30:00Z') + min * 60_000));
      for (let i = 0; i < 5; i++) {
        const q = await dp.resolveDailyProgram();
        expect(q.status).toBe('stale');
        expect(q.source).not.toBe('demo');
      }
    }
    expect(axiosGet).toHaveBeenCalledTimes(0);

    // cooldown over, TJK healthy → live again, backoff reset
    vi.setSystemTime(new Date('2026-12-18T16:36:00Z'));
    axiosGet.mockImplementation(okRoute);
    const again = await dp.resolveDailyProgram(); // SWR: returns cached stale, refreshes in background
    await settle();
    const again2 = await dp.resolveDailyProgram();
    console.log('recover →', again.status, again2.status, axiosGet.mock.calls.length);
    expect(again2.status).toBe('live');
    expect(axiosGet.mock.calls.length).toBeGreaterThan(0);
    expect(cd.tjkBackoffLevel()).toBe(0);
  });

  it('429 with no previous data → unavailable (never demo), and second 429 → 15 min cooldown', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
    const { dp, cd } = await loadAll();
    axiosGet.mockRejectedValue(err(429));
    const p = await dp.resolveDailyProgram();
    expect(p.source).toBe('unavailable');
    expect(JSON.stringify(p)).not.toMatch(/demo/i);
    expect(axiosGet).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date('2026-12-18T10:06:00Z'));
    axiosGet.mockReset();
    axiosGet.mockRejectedValue(err(429));
    const q = await dp.resolveDailyProgram();
    await settle(500);
    console.log('second →', q.status, axiosGet.mock.calls.length, cd.tjkCooldownRemainingMs(), cd.tjkBackoffLevel());
    expect(axiosGet).toHaveBeenCalledTimes(1);
    expect(cd.tjkCooldownRemainingMs()).toBe(15 * 60_000);
    // fallback entry TTL equals cooldown: 10 min later still cached, no TJK
    axiosGet.mockReset();
    vi.setSystemTime(new Date('2026-12-18T10:16:00Z'));
    await dp.resolveDailyProgram();
    expect(axiosGet).toHaveBeenCalledTimes(0);
  });

  it('results are fetched at most every 20 min, not on every 5-min program refresh', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const base = Date.parse('2026-12-18T10:00:00Z');
    vi.setSystemTime(new Date(base));
    const { dp } = await loadAll();
    axiosGet.mockImplementation(okRoute);
    const resultsCalls: number[] = [];
    for (let i = 0; i < 9; i++) { // 0..40 min, every 5 min
      vi.setSystemTime(new Date(base + i * 5 * 60_000 + (i ? 1000 : 0)));
      const before = calls().filter(isResults).length;
      const p = await dp.resolveDailyProgram();
      await settle(); // let any SWR background refresh finish
      expect(p.status).toBe('live');
      resultsCalls.push(calls().filter(isResults).length - before);
    }
    const programRounds = calls().filter(isProgramMain).length;
    expect(programRounds).toBe(9);
    // results main page fetched at minute 0, 20, 40 → 3 rounds
    expect(resultsCalls.filter((n) => n > 0).length).toBe(3);
  });
});

describe('TUR 11 prewarm schedule + morning AGF snapshot', () => {
  const trt = (hhmm: string) => new Date(`2026-12-18T${hhmm}:00+03:00`);
  it('5 min in race hours (10:00–23:30 TRT) and 09:15–10:00; 45 min at night / early morning', async () => {
    const { dp } = await loadAll();
    for (const t of ['10:00', '12:30', '18:00', '23:30', '09:15', '09:30', '09:59']) expect(dp.prewarmIntervalMs(trt(t)), t).toBe(5 * 60_000);
    for (const t of ['23:31', '23:59', '00:30', '03:00', '06:00', '08:59', '09:00', '09:14']) expect(dp.prewarmIntervalMs(trt(t)), t).toBe(45 * 60_000);
    process.env.PROGRAM_PREWARM_NIGHT_MINUTES = '30';
    expect(dp.prewarmIntervalMs(trt('03:00'))).toBe(30 * 60_000);
    process.env.PROGRAM_PREWARM_NIGHT_MINUTES = '90';
    expect(dp.prewarmIntervalMs(trt('03:00'))).toBe(60 * 60_000);
  });

  it('09:30 TRT morning AGF snapshot is written from live data (fresh fetch allowed in the morning window)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gallopx-tur11-agf-'));
    try {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(trt('08:40'));
      const { dp, agf } = await loadAll();
      process.env.AGF_SNAPSHOT_DIR = dir;
      axiosGet.mockImplementation(async (url: string) => {
        if (isProgramMain(url) || url.includes('/Page/GunlukYarisSonuclari')) return { data: MAIN };
        return { data: CITY };
      });
      expect(await agf.maybeTakeSnapshot(dp.resolveDailyProgram, trt('09:00'))).toBe('early');
      // simulate the prewarm refresh at 09:2x inside the 5-min morning window
      vi.setSystemTime(trt('09:25'));
      expect((await dp.resolveDailyProgram()).status).toBe('live');
      vi.setSystemTime(trt('09:30'));
      const r = await agf.maybeTakeSnapshot(dp.resolveDailyProgram, trt('09:30'));
      expect(r).toBe('written');
      expect(fs.existsSync(path.join(dir, 'agf-2026-12-18.json'))).toBe(true);
      expect(agf.SNAPSHOT_HOUR).toBe(9);
      expect(agf.SNAPSHOT_MINUTE).toBe(30);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('TUR 11 Karma (MIXED) tab skip', () => {
  const run = async (env: Record<string, string | undefined>) => {
    const { scraper } = await loadAll();
    const saved: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(env)) { saved[k] = process.env[k]; if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    try {
      axiosGet.mockImplementation(async (url: string) => {
        if (isProgramMain(url)) return { data: MAIN };
        if (isProgramCity(url)) return { data: CITY };
        throw new Error('unexpected ' + url);
      });
      const r = await scraper.scrapeDailyProgram();
      const cityCalls = axiosGet.mock.calls.filter((c) => isProgramCity(String(c[0])));
      return { names: cityCalls.map((c) => String(c[1]?.params?.SehirAdi)), tracks: r.tracks.map((t) => t.name) };
    } finally {
      for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    }
  };
  const foreign = ['Longchamp Fransa', 'Leicester Birleşik Krallık', 'Finger Lakes ABD', 'Les Sables Fransa'];

  it('Karma disabled (live ENABLED_COUNTRIES=TR,US,FR,GB,IE) → Karma tab never requested; foreign tabs still fetched', async () => {
    const { names } = await run({ ENABLED_COUNTRIES: 'TR,US,FR,GB,IE', ENABLED_TRACKS: undefined });
    expect(names.some((n) => /^Karma$/i.test(n))).toBe(false);
    for (const f of foreign) expect(names).toContain(f);
    expect(names).toContain('Adana');
  });

  it('default / ALL → Karma tab not requested', async () => {
    for (const v of [undefined, 'ALL']) {
      const { names } = await run({ ENABLED_COUNTRIES: v, ENABLED_TRACKS: undefined });
      expect(names.some((n) => /^Karma$/i.test(n))).toBe(false);
      for (const f of foreign) expect(names).toContain(f);
    }
  });

  it('Karma enabled (MIXED listed) → Karma tab is fetched as before', async () => {
    const { names } = await run({ ENABLED_COUNTRIES: 'TR,GB,US,MIXED', ENABLED_TRACKS: undefined });
    expect(names.some((n) => /^Karma$/i.test(n))).toBe(true);
  });
});
