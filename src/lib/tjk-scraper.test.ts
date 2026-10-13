import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { isDomesticTrack, discoverTracks, parseCityHtml, withRetry, isTransientError } from './tjk-scraper';

const fx = (f: string) => fs.readFileSync(path.join(__dirname, '__fixtures__', f), 'utf8');

describe('isDomesticTrack (allowlist)', () => {
  it('accepts Turkish hippodromes with Y.G. suffix', () => {
    for (const n of ['Adana  (17. Y.G.)', 'Kocaeli  (40. Y.G.)', 'İstanbul', 'Istanbul (5. Y.G.)', 'Şanlıurfa', 'Elazığ', 'Diyarbakır', 'İzmir', 'Bursa', 'Ankara', 'Antalya'])
      expect(isDomesticTrack(n), n).toBe(true);
  });
  it('rejects Chile and other foreign/Karma tabs', () => {
    for (const n of ['Club Hipico de Concepcion Şili (YD 7)', 'Longchamp Fransa (YD 2)', 'Leicester Birleşik Krallık (YD 3)', 'Finger Lakes ABD (YD 4)', 'Horseshoe Indianapolis ABD (YD 6)', 'Karma', 'Les Sables Fransa (YD 1)', 'Hipodromo Chile', 'Some Unknown Track'])
      expect(isDomesticTrack(n), n).toBe(false);
  });
  it('real TJK 13.10.2026 tab list → only Adana + Kocaeli', () => {
    const tracks = discoverTracks(fx('tjk-main-20261013.html')).filter((t) => isDomesticTrack(t.name));
    expect(tracks.map((t) => t.sehirId).sort()).toEqual(['1', '9']);
    expect(tracks.some((t) => t.sehirId === '107')).toBe(false);
  });
});

describe('start (gate) number parsing', () => {
  it('reads St column, distinct from program no, with DS flag', () => {
    const races = parseCityHtml(fx('tjk-adana-r1.html'), 'Adana', '1');
    const h = races[0].horses;
    expect(h[0]).toMatchObject({ horseNo: '1', gateNumber: 4 });
    expect(h[1]).toMatchObject({ horseNo: '2', gateNumber: 3 });
    expect(h[3]).toMatchObject({ horseNo: '4', gateNumber: 11, preferredStart: true });
    const gates = h.map((x) => x.gateNumber);
    expect(new Set(gates).size).toBe(gates.length);
  });
});

describe('withRetry', () => {
  const sleep = async () => {};
  it('retries transient errors then succeeds', async () => {
    let n = 0;
    const r = await withRetry(async () => { n++; if (n < 3) throw { response: { status: 502 } }; return 'ok'; }, { sleep });
    expect(r).toBe('ok'); expect(n).toBe(3);
  });
  it('retries timeouts', () => expect(isTransientError({ code: 'ECONNABORTED', message: 'timeout of 20000ms exceeded' })).toBe(true));
  it('does not retry 404', async () => {
    let n = 0;
    await expect(withRetry(async () => { n++; throw { response: { status: 404 } }; }, { sleep })).rejects.toBeTruthy();
    expect(n).toBe(1);
  });
  it('gives up after attempts', async () => {
    let n = 0;
    await expect(withRetry(async () => { n++; throw { code: 'ETIMEDOUT' }; }, { sleep, attempts: 3 })).rejects.toBeTruthy();
    expect(n).toBe(3);
  });
});
