/**
 * TUR 13: gece sonuç arşivi çekimi.
 * - Yalnızca 01:00–06:00 TRT arasında çalışır.
 * - Tek tek istek, istekler arasında bekleme (varsayılan 8 sn).
 * - TUR 11 ortak 429 beklemesi etkinse tur hemen atlanır; tur sırasında 429 gelirse TUR 11 beklemesi güncellenir ve tur hemen durur.
 * - RESULTS_ARCHIVE_NIGHT=1 değilse zamanlayıcı hiç kurulmaz (varsayılan kapalı).
 * - Zaten arşivlenmiş gün+hipodrom yeniden çekilmez.
 */
import axios from 'axios';
import { isTjkCoolingDown, isTjkRateLimitError, noteTjkRateLimit, noteTjkSuccess, parseRetryAfterMs, TjkRateLimitError } from './tjk-cooldown.js';
import { discoverTracks, isDomesticTrack } from './tjk-scraper.js';
import { hasArchivedDay, hipIdFor, parseResultsHtml, saveArchiveDay, archiveDir } from './results-archive.js';

export const NIGHT_START_HOUR_TRT = 1;
export const NIGHT_END_HOUR_TRT = 6;
export const DEFAULT_DELAY_MS = 8000;
export const DEFAULT_BACKFILL_DAYS = 60;

export function trtHour(now: Date = new Date()): number {
  const s = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', hourCycle: 'h23' }).format(now);
  return parseInt(s, 10);
}
export function isNightWindowTRT(now: Date = new Date()): boolean {
  const h = trtHour(now);
  return h >= NIGHT_START_HOUR_TRT && h < NIGHT_END_HOUR_TRT;
}
/** TRT takvim günü YYYY-MM-DD */
export function trtDateKey(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
const ddmmyyyy = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
export function addDaysIso(iso: string, n: number): string {
  const t = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) + n * 864e5;
  return new Date(t).toISOString().slice(0, 10);
}

export interface NightFetchDeps {
  /** GET; 429 durumunda TjkRateLimitError fırlatmalı */
  get: (url: string, params: Record<string, string>) => Promise<string>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => Date;
  dir?: string;
  log?: (m: string) => void;
}
export interface NightRoundResult {
  status: 'disabled' | 'outside_night' | 'cooldown' | 'done' | 'stopped_429' | 'stopped_day_change';
  requests: number;
  saved: number;
  skippedExisting: number;
  incomplete: number;
  errors: number;
}

const BASE = 'https://www.tjk.org';
export async function tjkGet(url: string, params: Record<string, string>): Promise<string> {
  try {
    const r = await axios.get(BASE + url, { params, timeout: 20000, headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' } });
    return String(r.data);
  } catch (e: any) {
    if (e?.response?.status === 429) {
      const ra = e.response?.headers?.['retry-after'] ?? e.response?.headers?.['Retry-After'];
      throw new TjkRateLimitError('TJK HTTP 429 (' + url + ')', parseRetryAfterMs(ra));
    }
    throw e;
  }
}

/**
 * Bir gece turu: dünden geriye backfillDays bitmiş gün. Her gün için önce sonuç ana sayfası (hipodrom listesi),
 * sonra eksik hipodromların şehir sayfaları. Arşivli olanlar atlanır.
 */
export async function runNightArchiveRound(opts: { enabled: boolean; backfillDays?: number; delayMs?: number } , deps: NightFetchDeps): Promise<NightRoundResult> {
  const res: NightRoundResult = { status: 'done', requests: 0, saved: 0, skippedExisting: 0, incomplete: 0, errors: 0 };
  const now = deps.now || (() => new Date());
  const sleep = deps.sleep || ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const log = deps.log || ((m: string) => console.log(m));
  const dir = deps.dir || archiveDir();
  const delayMs = Math.max(5000, opts.delayMs ?? DEFAULT_DELAY_MS);
  if (!opts.enabled) { res.status = 'disabled'; return res; }
  if (!isNightWindowTRT(now())) { res.status = 'outside_night'; return res; }
  if (isTjkCoolingDown(now().getTime())) { res.status = 'cooldown'; log('[results-archive] TJK 429 beklemesi etkin, gece turu atlandı.'); return res; }

  let first = true;
  const get = async (url: string, params: Record<string, string>) => {
    if (!first) await sleep(delayMs);
    first = false;
    if (!isNightWindowTRT(now())) throw new Error('__outside_night__');
    if (isTjkCoolingDown(now().getTime())) throw new TjkRateLimitError('TJK 429 beklemesi etkin');
    res.requests++;
    return deps.get(url, params);
  };

  const today = trtDateKey(now());
  const days = Math.max(1, opts.backfillDays ?? DEFAULT_BACKFILL_DAYS);
  try {
    for (let i = 1; i <= days; i++) {
      const date = addDaysIso(today, -i);
      const dStr = ddmmyyyy(date);
      const main = await get('/TR/YarisSever/Info/Page/GunlukYarisSonuclari', { QueryParameter_Tarih: dStr, Era: 'today' });
      const tracks = discoverTracks(main).filter((t) => isDomesticTrack(t.name));
      for (const t of tracks) {
        const hip = hipIdFor(t.name);
        if (hasArchivedDay(date, hip, dir)) { res.skippedExisting++; continue; }
        let html: string;
        try {
          html = await get('/TR/YarisSever/Info/Sehir/GunlukYarisSonuclari', { SehirId: t.sehirId, QueryParameter_Tarih: dStr, SehirAdi: t.name, Era: 'today' });
        } catch (e) {
          if (isTjkRateLimitError(e) || (e instanceof Error && e.message === '__outside_night__')) throw e;
          res.errors++; continue;
        }
        const races = parseResultsHtml(html, { date, hippodrome: t.name, hippodromeId: hip });
        const st = saveArchiveDay(date, t.name, hip, races, { dir, now: now() });
        if (st === 'saved') res.saved++; else if (st === 'exists') res.skippedExisting++; else res.incomplete++;
      }
    }
    if (res.requests > 0) noteTjkSuccess();
  } catch (e: any) {
    if (isTjkRateLimitError(e)) {
      if (!isTjkCoolingDown(now().getTime())) noteTjkRateLimit(e.retryAfterMs, now().getTime());
      res.status = 'stopped_429';
      log('[results-archive] TJK 429: gece turu hemen durduruldu.');
    } else if (e instanceof Error && e.message === '__outside_night__') {
      res.status = 'stopped_day_change';
    } else {
      res.errors++;
      log('[results-archive] gece turu hata: ' + (e?.message || e));
    }
  }
  return res;
}

/** Zamanlayıcı: yalnızca RESULTS_ARCHIVE_NIGHT=1 ise kurulur; 15 dk'da bir gece penceresi + 429 beklemesi kontrol edilir. */
export function startNightArchiveScheduler(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.RESULTS_ARCHIVE_NIGHT !== '1' || env.NODE_ENV === 'test') {
    console.log('[results-archive] gece arşiv çekimi kapalı (RESULTS_ARCHIVE_NIGHT=1 değil).');
    return false;
  }
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const r = await runNightArchiveRound({ enabled: true, backfillDays: Number(env.RESULTS_ARCHIVE_BACKFILL_DAYS) || DEFAULT_BACKFILL_DAYS, delayMs: Number(env.RESULTS_ARCHIVE_DELAY_MS) || DEFAULT_DELAY_MS }, { get: tjkGet });
      if (r.status !== 'outside_night') console.log('[results-archive] gece turu: ' + JSON.stringify(r));
    } catch (e: any) { console.warn('[results-archive] gece turu hata:', e?.message || e); }
    finally { running = false; }
  };
  const iv = setInterval(tick, 15 * 60_000); (iv as any).unref?.();
  setTimeout(tick, 60_000).unref?.();
  console.log('[results-archive] gece arşiv çekimi açık (01:00–06:00 TRT, tek tek, beklemeli, TUR 11 429 beklemesine bağlı).');
  return true;
}
