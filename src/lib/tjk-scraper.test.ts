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
    // TUR 11: at most 1 retry → succeeds on the 2nd attempt
    const r = await withRetry(async () => { n++; if (n < 2) throw { response: { status: 502 } }; return 'ok'; }, { sleep });
    expect(r).toBe('ok'); expect(n).toBe(2);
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

import { countryForTrack, trackEnabled } from './tjk-scraper';
describe('country config filter', () => {
  const tabs = discoverTracks(fx('tjk-main-20261013.html'));
  const withCc = tabs.map((t) => ({ ...t, country: countryForTrack(t.name) }));
  it('assigns countries to all real 13.10 tabs (scraping keeps foreign tracks)', () => {
    const cc = Object.fromEntries(withCc.map((t) => [t.sehirId, t.country]));
    expect(cc).toMatchObject({ '1': 'TR', '9': 'TR', '107': 'CL', '104': 'FR', '45': 'GB', '74': 'US', '17': 'MIXED' });
    expect(withCc.length).toBeGreaterThan(2);
  });
  it('default TR,GB,US → TR + UK/US YD tabs (no FR/CL/Karma); TR-only → Adana + Kocaeli', () => {
    const d = withCc.filter((t) => trackEnabled(t, {}));
    expect(new Set(d.map((t) => t.country))).toEqual(new Set(['TR', 'GB', 'US']));
    expect(d.some((t) => t.sehirId === '104' || t.sehirId === '107' || t.sehirId === '17')).toBe(false);
    expect(withCc.filter((t) => trackEnabled(t, { ENABLED_COUNTRIES: 'TR' })).map((t) => t.sehirId).sort()).toEqual(['1', '9']);
  });
  it('ALL → every country except MIXED/Karma', () => {
    const on = withCc.filter((t) => trackEnabled(t, { ENABLED_COUNTRIES: 'ALL' }));
    expect(on.length).toBe(withCc.length - 1);
    expect(on.some((t) => t.country === 'MIXED')).toBe(false);
    expect(on.some((t) => t.sehirId === '107')).toBe(true);
  });
  it('TR,CL list and ENABLED_TRACKS override', () => {
    expect(withCc.filter((t) => trackEnabled(t, { ENABLED_COUNTRIES: 'tr, cl' })).map((t) => t.country).sort()).toEqual(['CL', 'TR', 'TR']);
    expect(withCc.filter((t) => trackEnabled(t, { ENABLED_COUNTRIES: 'TR', ENABLED_TRACKS: '104' })).map((t) => t.sehirId).sort()).toEqual(['1', '104', '9']);
  });
});

describe('horse name: equipment tooltip anchors are not names', () => {
  it('uses the AtId link and strips "… ifade eder." text', async () => {
    const { parseCityHtml } = await import('./tjk-scraper');
    const html = fx('tjk-adana-r1.html');
    const base = parseCityHtml(html, 'Adana', '1');
    const first = base[0].horses[0].horseName;
    const injected = html.replace(/(<td[^>]*-AtAdi[^>]*>)/, '$1<a title="Kulaklık takılacağını ifade eder." class="x"><img/></a>Dilinin bağlanacağını ifade eder.');
    const out = parseCityHtml(injected, 'Adana', '1');
    expect(out[0].horses[0].horseName).toBe(first);
    expect(out.flatMap((r) => r.horses).some((h) => /ifade eder/.test(h.horseName))).toBe(false);
  });
});
