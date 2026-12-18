/**
 * Free TJK HTML scraper (Ganyan-inspired selectors/endpoints).
 * Soft-fails with empty arrays rather than throwing when possible.
 * No API keys required.
 */
import axios from 'axios';
import * as cheerio from 'cheerio';
import { TjkRateLimitError, isTjkRateLimitError, parseRetryAfterMs } from './tjk-cooldown.js';
export { TjkRateLimitError, isTjkRateLimitError } from './tjk-cooldown.js';
const BASE_URL = 'https://www.tjk.org';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const PROGRAM_PAGE = '/TR/YarisSever/Info/Page/GunlukYarisProgrami';
const PROGRAM_CITY = '/TR/YarisSever/Info/Sehir/GunlukYarisProgrami';
const RESULTS_PAGE = '/TR/YarisSever/Info/Page/GunlukYarisSonuclari';
const RESULTS_CITY = '/TR/YarisSever/Info/Sehir/GunlukYarisSonuclari';
const AGF_PAGE = '/TR/YarisSever/Info/Page/Agf';

const P = 'gunluk-GunlukYarisProgrami';
const R = 'gunluk-GunlukYarisSonuclari';

/** Known Turkish city name → app hippodrome id (internationalData.ts) */
const CITY_TO_HIP: Record<string, string> = {
  İstanbul: 'tr_ist',
  Istanbul: 'tr_ist',
  Ankara: 'tr_ank',
  İzmir: 'tr_izm',
  Izmir: 'tr_izm',
  Adana: 'tr_ada',
  Bursa: 'tr_bur',
  Şanlıurfa: 'tr_san',
  Sanliurfa: 'tr_san',
  Elazığ: 'tr_ela',
  Elazig: 'tr_ela',
  Diyarbakır: 'tr_diy',
  Diyarbakir: 'tr_diy',
  Kocaeli: 'tr_koc',
  Antalya: 'tr_ant',
};

const FOREIGN_MARKERS =
  /ABD|Fransa|Kanada|Birleşik\s*Krallık|İngiltere|Almanya|İtalya|İrlanda|Avustralya|BAE|Katar|Suudi|Hindistan|Çin|Japonya|Hong\s*Kong|Windsor|Saint\s*Cloud|Woodbine|Saratoga|Kentucky|Del\s*Mar|Ascot|Newmarket/i;

export interface ScrapedHorse {
  horseNo: string;
  horseName: string;
  atId?: string;
  age?: number;
  ageStr?: string;
  weight?: number;
  jockey?: string;
  trainer?: string;
  owner?: string;
  agf?: number;
  liveOdds?: number;
  lastSix?: string;
  hp?: number;
  scratched?: boolean;
  /** TJK 'St' (start/gate) column — distinct from program number (horseNo) */
  gateNumber?: number;
  /** 'DS Tercihli Start' marker in St column */
  preferredStart?: boolean;
}

export interface ScrapedRace {
  raceCode?: string;
  raceNumber: number;
  time?: string;
  raceName: string;
  condition?: string;
  distance?: number;
  trackType?: 'Çim' | 'Kum' | 'Sentetik';
  horses: ScrapedHorse[];
}

export interface ScrapedTrack {
  id: string;
  sehirId: string;
  name: string;
  hippodromeId: string;
  /** ISO-3166 alpha-2 (TR, CL, FR, US, GB…), 'MIXED' for TJK 'Karma', 'XX' unknown */
  country?: string;
  races: ScrapedRace[];
}

export interface DailyProgramResult {
  date: string;
  tracks: ScrapedTrack[];
  scrapedAt: string;
  warning?: string;
}

function rawHttp() {
  return axios.create({
    baseURL: BASE_URL,
    timeout: 20000,
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
    // TJK sometimes has incomplete cert chains in Node
    validateStatus: (s: number) => s >= 200 && s < 400,
    maxRedirects: 5,
  });
}

/**
 * TUR 11: 429 and 403 are NEVER retried. Transient = timeout / network error / 5xx only.
 * 4xx otherwise is final.
 */
export function isTransientError(err: any): boolean {
  const st = err?.response?.status;
  if (typeof st === 'number') return st >= 500;
  if (isTjkRateLimitError(err)) return false;
  const code = String(err?.code || '');
  return /ECONNABORTED|ETIMEDOUT|ECONNRESET|EAI_AGAIN|ENOTFOUND|ECONNREFUSED|ERR_NETWORK|EPIPE/.test(code) || /timeout/i.test(String(err?.message || ''));
}

/**
 * Retry with exponential backoff + jitter. attempts includes the first try.
 * TUR 11: default attempts = 2 (first try + at most 1 retry) for network errors / 5xx.
 */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  opts: { attempts?: number; baseMs?: number; maxMs?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<T> {
  const attempts = opts.attempts ?? 2;
  const base = opts.baseMs ?? 800;
  const max = opts.maxMs ?? 6000;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let last: any;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn(i);
    } catch (e) {
      last = e;
      if (i >= attempts || !isTransientError(e)) throw e;
      const delay = Math.min(max, base * 2 ** (i - 1)) * (0.75 + Math.random() * 0.5);
      await sleep(delay);
    }
  }
  throw last;
}

function http() {
  const c = rawHttp();
  return {
    // TUR 11: a 429 becomes a typed TjkRateLimitError (with Retry-After when present) so callers stop the round.
    get: async (url: string, cfg?: any) => {
      try {
        return await withRetry(() => c.get(url, cfg));
      } catch (e: any) {
        if (e?.response?.status === 429) {
          const ra = e.response?.headers?.['retry-after'] ?? e.response?.headers?.['Retry-After'];
          throw new TjkRateLimitError(`TJK HTTP 429 (${url})`, parseRetryAfterMs(ra));
        }
        throw e;
      }
    },
  };
}

function formatDateTR(d = new Date()): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function safeInt(text?: string | null): number | undefined {
  if (!text) return undefined;
  const m = String(text).trim().match(/(\d+)/);
  return m ? parseInt(m[1], 10) : undefined;
}

function safeFloat(text?: string | null): number | undefined {
  if (!text) return undefined;
  const cleaned = String(text).trim().replace(',', '.');
  // Prefer leading number (kilo cells include "+0.60Fazla Kilo" junk)
  const m = cleaned.match(/-?\d+(?:\.\d+)?/);
  if (!m) return undefined;
  const n = parseFloat(m[0]);
  return Number.isFinite(n) ? n : undefined;
}

function parseAge(text: string): number | undefined {
  const m = text.trim().match(/(\d+)\s*y/i);
  return m ? parseInt(m[1], 10) : undefined;
}

function parseAgf(text: string): number | undefined {
  if (!text || text === '-') return undefined;
  const m = text.match(/%(\d+(?:[.,]\d+)?)/);
  return m ? safeFloat(m[1]) : undefined;
}

/** Equipment icons on TJK carry tooltip sentences like "Kulaklık takılacağını ifade eder." */
const EQUIPMENT_TOOLTIP = /[^.]*ifade eder\.?/gi;
function cleanHorseName(raw: string): string {
  return raw
    .replace(EQUIPMENT_TOOLTIP, ' ')
    .replace(/\(\d+\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function trackTypeFrom(text?: string | null): 'Çim' | 'Kum' | 'Sentetik' | undefined {
  if (!text) return undefined;
  if (/Sentetik/i.test(text)) return 'Sentetik';
  if (/Kum/i.test(text)) return 'Kum';
  if (/Çim|Cim/i.test(text)) return 'Çim';
  return undefined;
}

function hippodromeIdFor(cityName: string, sehirId: string): string {
  const cleaned = cityName.replace(/\s*\(\d+\.\s*Y\.G\.\)\s*$/i, '').trim();
  if (CITY_TO_HIP[cleaned]) return CITY_TO_HIP[cleaned];
  const key = Object.keys(CITY_TO_HIP).find(
    (k) => cleaned.toLowerCase().includes(k.toLowerCase()) || k.toLowerCase().includes(cleaned.toLowerCase()),
  );
  if (key) return CITY_TO_HIP[key];
  return `tjk_${sehirId}`;
}

/** Turkish TJK hippodromes (allowlist). Anything else (YD n, foreign, Karma) is excluded. */
export const TURKISH_HIPPODROMES = [
  'adana', 'ankara', 'antalya', 'bursa', 'diyarbakir', 'elazig', 'istanbul', 'izmir', 'kocaeli', 'sanliurfa',
];

function foldTr(s: string): string {
  return s
    .replace(/İ/g, 'i').replace(/I/g, 'i').replace(/ı/g, 'i')
    .toLowerCase()
    .replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Allowlist-based domestic check. Tab names look like "Adana  (17. Y.G.)" (domestic)
 * or "Club Hipico de Concepcion Şili (YD 7)" (foreign, YD = yurt dışı).
 */
export function isDomesticTrack(name: string): boolean {
  const raw = (name || '').replace(/\s+/g, ' ').trim();
  if (!raw || /^Karma$/i.test(raw)) return false;
  if (/\(\s*YD\b/i.test(raw) || FOREIGN_MARKERS.test(raw) || /Şili|Sili\b|Chile|Hipico/i.test(raw)) return false;
  const base = foldTr(raw.replace(/\(.*\)\s*$/, '').trim());
  return TURKISH_HIPPODROMES.includes(base);
}

const COUNTRY_MARKERS: [RegExp, string][] = [
  [/Şili|Sili\b|Chile/i, 'CL'], [/Fransa/i, 'FR'], [/ABD/i, 'US'], [/Birleşik\s*Krallık|İngiltere/i, 'GB'],
  [/İrlanda/i, 'IE'], [/Almanya/i, 'DE'], [/İtalya/i, 'IT'], [/Kanada/i, 'CA'], [/Avustralya/i, 'AU'],
  [/BAE|Birleşik\s*Arap/i, 'AE'], [/Katar/i, 'QA'], [/Suudi/i, 'SA'], [/Hindistan/i, 'IN'], [/Japonya/i, 'JP'],
  [/Hong\s*Kong/i, 'HK'], [/Güney\s*Afrika/i, 'ZA'], [/Arjantin/i, 'AR'], [/Brezilya/i, 'BR'], [/Uruguay/i, 'UY'],
];

/** Country for a TJK program tab name. TR via hippodrome allowlist; Karma → MIXED; else by name marker. */
/** Default enabled countries (TR + TJK 'YD' tabs from GB/US). Override with ENABLED_COUNTRIES. */
export const DEFAULT_COUNTRIES = 'TR,GB,US';
/** Foreign (YD) country → display label. */
export const COUNTRY_LABEL: Record<string, string> = { TR: 'Türkiye', GB: '🇬🇧 Birleşik Krallık', US: '🇺🇸 ABD' };
export function countryForTrack(name: string): string {
  const raw = (name || '').trim();
  if (/^Karma$/i.test(raw)) return 'MIXED';
  if (isDomesticTrack(raw)) return 'TR';
  for (const [re, cc] of COUNTRY_MARKERS) if (re.test(raw)) return cc;
  return 'XX';
}

/**
 * API/display-layer filter. ENABLED_COUNTRIES: comma list (default 'TR,GB,US'), or 'ALL' (every country except
 * MIXED/Karma, which duplicates domestic races — list 'MIXED' explicitly to include it).
 * ENABLED_TRACKS: optional comma list of sehirId / hippodromeId / track name that are ALWAYS included.
 */
export function trackEnabled(
  t: { country?: string; sehirId?: string; hippodromeId?: string; name?: string },
  env: { ENABLED_COUNTRIES?: string; ENABLED_TRACKS?: string } = process.env,
): boolean {
  const country = t.country || countryForTrack(t.name || '');
  const tracks = (env.ENABLED_TRACKS || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (tracks.length && [t.sehirId, t.hippodromeId, t.name].some((v) => v && tracks.includes(String(v).toLowerCase()))) return true;
  const list = (env.ENABLED_COUNTRIES || DEFAULT_COUNTRIES).split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);
  if (list.includes('ALL')) return country !== 'MIXED' || list.includes('MIXED');
  return list.includes(country);
}

function cellText($: cheerio.CheerioAPI, row: any, sel: string, opts?: { preferLink?: boolean }): string {
  const td = row.find(sel).first();
  if (!td.length) return '';
  const preferLink = opts?.preferLink !== false;
  if (preferLink) {
    // Skip tooltip-only anchors (e.g. kilo "+0.60" tooltip)
    const link = td.find('a').filter((_: number, el: any) => {
      const cls = ($(el).attr('class') || '') + ' ' + ($(el).attr('id') || '');
      return !/tooltip/i.test(cls);
    }).first();
    if (link.length) {
      const title = link.attr('title');
      if (title && title.trim() && !/Fazla Kilo|Eksik Kilo/i.test(title)) return title.trim();
      const lt = link.text().replace(/\s+/g, ' ').trim();
      if (lt) return lt;
    }
  }
  return td.text().replace(/\s+/g, ' ').trim();
}

function extractAtId($: cheerio.CheerioAPI, row: any, sel: string): string | undefined {
  const href = row.find(`${sel} a[href]`).attr('href') || '';
  return href.match(/AtId=(\d+)/)?.[1];
}

function parseProgramHorseRow($: cheerio.CheerioAPI, row: any): ScrapedHorse | null {
  const nameSel = `td.${P}-AtAdi`;
  const nameCell = row.find(nameSel).first();
  if (!nameCell.length) {
    // Fallback: positional cells (legacy)
    const tds = row.find('td');
    if (tds.length < 7) return null;
    const horseNo = $(tds[1]).text().replace(/\s+/g, ' ').trim();
    const nameRaw =
      $(tds[2]).find('a').attr('title') ||
      $(tds[2]).find('a').first().text() ||
      $(tds[2]).text();
    const horseName = cleanHorseName(nameRaw.replace(/\s+/g, ' ').trim());
    if (!horseName) return null;
    const ageStr = $(tds[3]).text().replace(/\s+/g, ' ').trim();
    const weight = safeFloat($(tds[5]).text());
    const jockey =
      $(tds[6]).find('a').attr('title') ||
      $(tds[6]).text().replace(/\s+/g, ' ').trim();
    const trainer =
      $(tds[8]).find('a').attr('title') ||
      $(tds[8]).text().replace(/\s+/g, ' ').trim();
    const agf = parseAgf($(tds[16]).text());
    const liveOdds = safeFloat($(tds[15]).text());
    return {
      horseNo,
      horseName,
      atId: ($(tds[2]).find('a').attr('href') || '').match(/AtId=(\d+)/)?.[1],
      age: parseAge(ageStr),
      ageStr,
      weight,
      jockey: jockey?.trim(),
      trainer: trainer?.trim(),
      agf,
      liveOdds,
      scratched: /Koşmaz|Kosmaz/i.test($(tds[2]).html() || ''),
    };
  }

  // Prefer the horse-detail link; equipment-icon anchors carry tooltip titles ("… ifade eder.").
  const anchors = nameCell.find('a');
  const horseLink = anchors.filter((_: number, el: any) => /AtId=|AtKosuBilgileri/i.test($(el).attr('href') || '')).first();
  const link = horseLink.length ? horseLink : anchors.filter((_: number, el: any) => !/ifade eder/i.test($(el).attr('title') || '')).first();
  const linkTitle = link.attr('title') && !/ifade eder/i.test(link.attr('title') || '') ? link.attr('title') : '';
  const rawName = (linkTitle || link.text() || nameCell.text()).replace(/\s+/g, ' ').trim();
  const horseName = cleanHorseName(rawName);
  if (!horseName) return null;

  const ageStr = cellText($, row, `td.${P}-Yas`);
  const weight = safeFloat(cellText($, row, `td.${P}-Kilo`, { preferLink: false }));
  const jockey = cellText($, row, `td.${P}-JokeAdi`);
  const trainer = cellText($, row, `td.${P}-AntronorAdi`);
  const owner = cellText($, row, `td.${P}-SahipAdi`);
  const horseNo =
    cellText($, row, `td.${P}-SiraId`) ||
    row.find('td').eq(1).text().replace(/\s+/g, ' ').trim();
  const agf = parseAgf(cellText($, row, `td.${P}-AGFORAN`));
  const liveOdds = safeFloat(cellText($, row, `td.${P}-Gny`));
  const lastSix = cellText($, row, `td.${P}-Son6Yaris`) || undefined;
  const hp = safeFloat(cellText($, row, `td.${P}-Hc`));
  const scratched = /Koşmaz|Kosmaz/i.test(nameCell.html() || '');

  return {
    horseNo,
    horseName,
    atId: extractAtId($, row, nameSel),
    age: parseAge(ageStr),
    ageStr,
    weight,
    jockey: jockey || undefined,
    trainer: trainer || undefined,
    owner: owner || undefined,
    agf,
    liveOdds,
    lastSix,
    hp,
    scratched,
    gateNumber: safeInt(cellText($, row, `td.${P}-StartId`, { preferLink: false })),
    preferredStart: /Tercihli\s*Start|\bDS\b/i.test(cellText($, row, `td.${P}-StartId`, { preferLink: false })) || undefined,
  };
}

function parseRaceConfig(text: string): {
  condition?: string;
  distance?: number;
  trackType?: 'Çim' | 'Kum' | 'Sentetik';
  raceName?: string;
} {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  const distM = cleaned.match(/(\d{3,4})\s*(Kum|Çim|Sentetik)/i);
  const typeLink = cleaned.split(',')[0]?.trim();
  return {
    condition: cleaned || undefined,
    distance: distM ? parseInt(distM[1], 10) : undefined,
    trackType: trackTypeFrom(cleaned),
    raceName: typeLink || undefined,
  };
}

export function parseCityHtml(
  html: string,
  trackName: string,
  sehirId: string,
): ScrapedRace[] {
  const $ = cheerio.load(html);
  const races: ScrapedRace[] = [];

  const panes = $('div.races-panes > div');
  if (panes.length) {
    panes.each((_, pane) => {
      const $pane = $(pane);
      const detail = $pane.find('div.race-details').first();
      if (!detail.length) return;
      const table = $pane.find('table.tablesorter').first();
      if (!table.length) return;

      const raceNoText =
        detail.find('h3.race-no').text().replace(/\s+/g, ' ').trim() ||
        detail.text().replace(/\s+/g, ' ').trim();
      const raceNumM = raceNoText.match(/(\d+)\.\s*Koşu/);
      const raceNumber = raceNumM ? parseInt(raceNumM[1], 10) : races.length + 1;
      const timeM = raceNoText.match(/(\d{1,2})[.:](\d{2})/);
      const time = timeM ? `${timeM[1].padStart(2, '0')}.${timeM[2]}` : undefined;

      const configText =
        detail.find('h3.race-config').text().replace(/\s+/g, ' ').trim() ||
        detail.text().replace(/\s+/g, ' ').trim().replace(raceNoText, '').trim();
      const config = parseRaceConfig(configText);
      const raceType =
        detail.find('a.aciklamaFancy').first().text().trim() || config.raceName;

      const kosuId =
        $pane.find('[id^=kosubilgisi-]').attr('id')?.replace('kosubilgisi-', '') ||
        table.closest('[id^=kosubilgisi-]').attr('id')?.replace('kosubilgisi-', '');

      // Prefer MESAFE/PISTADI from links when present
      let distance = config.distance;
      let trackType = config.trackType;
      const perf = $pane.find('a[href*="MESAFE="]').attr('href') || '';
      const dm = perf.match(/MESAFE=(\d+)/);
      const pm = perf.match(/PISTADI=([^&]+)/);
      if (dm) distance = parseInt(dm[1], 10);
      if (pm) trackType = trackTypeFrom(decodeURIComponent(pm[1].replace(/\+/g, ' '))) || trackType;

      const horses: ScrapedHorse[] = [];
      table.find('tbody tr').each((__, tr) => {
        const horse = parseProgramHorseRow($, $(tr));
        if (horse) horses.push(horse);
      });

      races.push({
        raceCode: kosuId,
        raceNumber,
        time,
        raceName: `${raceNumber}. Koşu${time ? ` ${time}` : ''}${raceType ? ` — ${raceType}` : ''}`,
        condition: config.condition,
        distance,
        trackType,
        horses,
      });
    });
    return races;
  }

  // Fallback: positional race-details + tablesorter (older layouts)
  const details = $('div.race-details').toArray();
  const tables = $('table.tablesorter').toArray();
  const kosus = $('[id^=kosubilgisi-]').toArray();
  const n = Math.min(details.length || tables.length, tables.length);
  for (let i = 0; i < n; i++) {
    const detail = $(details[i] || details[0]);
    const table = $(tables[i]);
    const text = detail.text().replace(/\s+/g, ' ').trim();
    const raceNumM = text.match(/(\d+)\.\s*Koşu/);
    const raceNumber = raceNumM ? parseInt(raceNumM[1], 10) : i + 1;
    const timeM = text.match(/(\d{1,2})[.:](\d{2})/);
    const time = timeM ? `${timeM[1].padStart(2, '0')}.${timeM[2]}` : undefined;
    const config = parseRaceConfig(text);
    const horses: ScrapedHorse[] = [];
    table.find('tbody tr').each((_, tr) => {
      const horse = parseProgramHorseRow($, $(tr));
      if (horse) horses.push(horse);
    });
    const raceCode = kosus[i]
      ? $(kosus[i]).attr('id')?.replace('kosubilgisi-', '')
      : undefined;
    races.push({
      raceCode,
      raceNumber,
      time,
      raceName: `${raceNumber}. Koşu${time ? ` ${time}` : ''}`,
      condition: config.condition,
      distance: config.distance,
      trackType: config.trackType,
      horses,
    });
  }
  return races;
}

export function discoverTracks(
  html: string,
): { sehirId: string; name: string; href?: string }[] {
  const $ = cheerio.load(html);
  const tracks: { sehirId: string; name: string; href?: string }[] = [];
  $('ul.gunluk-tabs a[data-sehir-id]').each((_, el) => {
    const sehirId = $(el).attr('data-sehir-id') || '';
    const raw =
      $(el).attr('id') ||
      $(el).text().replace(/\s+/g, ' ').trim();
    const name = raw.replace(/\s*\(\d+\.\s*Y\.G\.\)\s*$/i, '').replace(/\s*\(YD\s*\d+\)\s*$/i, '').trim();
    const href = $(el).attr('href') || undefined;
    if (sehirId && name) tracks.push({ sehirId, name, href });
  });
  return tracks;
}

/**
 * Scrape daily racing program from TJK HTML.
 * Returns structured tracks/races/horses; empty arrays on soft failure.
 */
export async function scrapeDailyProgram(date?: Date): Promise<DailyProgramResult> {
  const dateStr = formatDateTR(date || new Date());
  const scrapedAt = new Date().toISOString();
  const client = http();
  const warnings: string[] = [];

  try {
    const mainRes = await client.get(PROGRAM_PAGE, {
      params: { QueryParameter_Tarih: dateStr, Era: 'today' },
    });
    let tracksMeta = discoverTracks(mainRes.data);
    // Prefer the date TJK itself embeds in tab hrefs (timezone-safe)
    const hrefDate = (tracksMeta[0]?.href || '').match(/QueryParameter_Tarih=([^&]+)/);
    let effectiveDate = dateStr;
    if (hrefDate) {
      try {
        effectiveDate = decodeURIComponent(hrefDate[1].replace(/\+/g, ' '));
      } catch {
        effectiveDate = dateStr;
      }
    }

    // If "today" page has no tabs, try without Era / with explicit date only
    if (!tracksMeta.length) {
      const retry = await client.get(PROGRAM_PAGE, {
        params: { QueryParameter_Tarih: dateStr },
      });
      tracksMeta = discoverTracks(retry.data);
      const hrefDate2 = (tracksMeta[0]?.href || '').match(/QueryParameter_Tarih=([^&]+)/);
      if (hrefDate2) {
        try { effectiveDate = decodeURIComponent(hrefDate2[1].replace(/\+/g, ' ')); } catch { /* keep */ }
      }
    }

    if (!tracksMeta.length) {
      console.warn('[tjk-scraper] TJK program sayfasında hipodrom sekmesi bulunamadı (HTML yapısı değişmiş veya boş yanıt olabilir), tarih ' + dateStr);
      return {
        date: dateStr,
        tracks: [],
        scrapedAt,
        warning: 'TJK HTML: no hippodrome tabs found for date ' + dateStr,
      };
    }

    // Scrape ALL tracks (domestic + foreign); country filtering happens at the API layer (ENABLED_COUNTRIES)
    // TUR 11: the Karma (MIXED) tab is not fetched from TJK at all when MIXED is disabled
    // (not in ENABLED_COUNTRIES; 'ALL' also excludes MIXED). Foreign tabs are unaffected.
    const toFetch = tracksMeta.filter(
      (meta) => countryForTrack(meta.name) !== 'MIXED' || trackEnabled({ name: meta.name, sehirId: meta.sehirId, country: 'MIXED' }),
    );

    const tracks: ScrapedTrack[] = [];

    // Sequential with small delay to be polite (Ganyan uses concurrency; we stay conservative)
    for (const meta of toFetch) {
      try {
        const cityRes = await client.get(PROGRAM_CITY, {
          params: {
            SehirId: meta.sehirId,
            QueryParameter_Tarih: effectiveDate,
            SehirAdi: meta.name,
            Era: 'today',
          },
        });
        const races = parseCityHtml(cityRes.data, meta.name, meta.sehirId);
        tracks.push({
          id: `tjk_city_${meta.sehirId}`,
          sehirId: meta.sehirId,
          name: meta.name,
          hippodromeId: hippodromeIdFor(meta.name, meta.sehirId),
          country: countryForTrack(meta.name),
          races,
        });
      } catch (err: any) {
        // TUR 11: 429 → stop the round immediately (remaining tabs are not fetched)
        if (isTjkRateLimitError(err)) throw err;
        warnings.push(`City ${meta.name} scrape failed: ${err?.message || err}`);
      }
      await new Promise((r) => setTimeout(r, 250));
    }

    const totalRaces = tracks.reduce((n, t) => n + t.races.length, 0);
    if (!totalRaces) {
      warnings.push('TJK HTML: tracks found but no races/horses parsed');
      console.warn(`[tjk-scraper] ${tracks.length} hipodrom bulundu ama hiç koşu/at ayrıştırılamadı (HTML yapısı değişmiş olabilir), tarih ${effectiveDate}`);
    } else if (warnings.length) {
      console.warn('[tjk-scraper] bazı hipodromlar alınamadı:', warnings.join('; '));
    }

    return {
      date: effectiveDate,
      tracks,
      scrapedAt,
      warning: warnings.length ? warnings.join('; ') : undefined,
    };
  } catch (error: any) {
    if (isTjkRateLimitError(error)) throw error;
    console.error('Error scraping TJK program:', error?.message || error);
    return {
      date: dateStr,
      tracks: [],
      scrapedAt,
      warning: `Failed to scrape TJK program: ${error?.message || error}`,
    };
  }
}

/**
 * Scrape latest results — best-effort; empty array on soft failure.
 */
export async function scrapeResults(date?: Date): Promise<any[]> {
  const dateStr = formatDateTR(date || new Date());
  const client = http();
  try {
    const mainRes = await client.get(RESULTS_PAGE, {
      params: { QueryParameter_Tarih: dateStr, Era: 'today' },
    });
    const tracksMeta = discoverTracks(mainRes.data).filter((t) => isDomesticTrack(t.name));
    const results: any[] = [];

    for (const meta of tracksMeta.slice(0, 6)) {
      try {
        const cityRes = await client.get(RESULTS_CITY, {
          params: {
            SehirId: meta.sehirId,
            QueryParameter_Tarih: dateStr,
            SehirAdi: meta.name,
            Era: 'today',
          },
        });
        const $ = cheerio.load(cityRes.data);
        $('div.races-panes > div').each((_, pane) => {
          const $pane = $(pane);
          const detail = $pane.find('div.race-details').first().text().replace(/\s+/g, ' ').trim();
          const raceNumM = detail.match(/(\d+)\.\s*Koşu/);
          const horses: any[] = [];
          $pane.find(`table.tablesorter tbody tr`).each((__, tr) => {
            const $tr = $(tr);
            const nameCell = $tr.find(`td.${R}-AtAdi3`).first();
            const name = cleanHorseName(
              (nameCell.find('a').text() || nameCell.text()).replace(/\s+/g, ' ').trim(),
            );
            if (!name) return;
            const finish = safeInt($tr.find(`td.${R}-SONUCNO`).text());
            const jockey = cellText($, $tr, `td.${R}-JokeAdi`);
            horses.push({ horseName: name, finish, jockey });
          });
          if (horses.length) {
            results.push({
              track: meta.name,
              raceNumber: raceNumM ? parseInt(raceNumM[1], 10) : undefined,
              horses,
            });
          }
        });
      } catch (err: any) {
        // TUR 11: 429 → stop results round immediately
        if (isTjkRateLimitError(err)) throw err;
        // soft fail per city
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    return results;
  } catch (error: any) {
    if (isTjkRateLimitError(error)) throw error;
    console.error('Error scraping TJK results:', error?.message || error);
    return [];
  }
}

/**
 * Scrape AGF — soft stub. AGF % is already on program horse rows;
 * callers should prefer values from scrapeDailyProgram. Never throws.
 */
export async function scrapeAGF(_date?: Date): Promise<any[]> {
  try {
    return [];
  } catch (error: any) {
    console.error('Error scraping TJK AGF:', error?.message || error);
    return [];
  }
}

/** Extract AGF rows from an already-scraped daily program */
export function agfFromProgram(program: DailyProgramResult): any[] {
  const agfRows: any[] = [];
  for (const track of program.tracks) {
    for (const race of track.races) {
      for (const h of race.horses) {
        if (h.agf != null) {
          agfRows.push({
            track: track.name,
            raceNumber: race.raceNumber,
            horseName: h.horseName,
            agf: h.agf,
          });
        }
      }
    }
  }
  return agfRows;
}

/** True if scrape produced at least one race with horses */
export function hasUsableProgram(program: DailyProgramResult | null | undefined): boolean {
  if (!program?.tracks?.length) return false;
  return program.tracks.some((t) => t.races.some((r) => r.horses.length > 0));
}
