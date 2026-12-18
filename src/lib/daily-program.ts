/**
 * Unified daily race program: tjk-api → tjk-html → last successful data (stale) → unavailable.
 * Never generates demo/fake races when TJK data cannot be obtained.
 */
import fs from 'fs';
import path from 'path';
import { TjkApi } from 'tjk-api';
import {
  scrapeDailyProgram,
  scrapeResults,
  agfFromProgram,
  trackEnabled,
  hasUsableProgram,
  type DailyProgramResult,
  type ScrapedTrack,
} from './tjk-scraper.js';
import type { HIPPODROMES } from '../data/internationalData.js';
import { SwrCache } from './swr-cache.js';
import { istanbulParts } from './agf-snapshot.js';
import { isTjkRateLimitError, isTjkCoolingDown, tjkCooldownRemainingMs, noteTjkRateLimit, noteTjkSuccess } from './tjk-cooldown.js';

/**
 * 'unavailable' = TJK data could not be obtained and no last successful data exists.
 * 'demo' is kept in the type only for backwards compatibility with older clients; it is never produced.
 */
export type DataSource = 'tjk-api' | 'tjk-html' | 'unavailable' | 'demo';

/** Machine-readable status for the UI (no internal error details). */
export type ProgramStatus = 'live' | 'stale' | 'unavailable';

export interface NormalizedHorse {
  id: string;
  name: string;
  age: number;
  jockey: string;
  trainer: string;
  weight: number;
  preferredTrack: 'firm' | 'good' | 'soft' | 'heavy';
  preferredTrackType: 'Çim' | 'Kum' | 'Sentetik';
  history: any[];
  imageUrl: string;
  gallops: any[];
  condition: {
    fitness: number;
    stamina: number;
    injuryRisk: number;
    muscleTone: 'Mükemmel' | 'İyi' | 'Orta' | 'Zayıf';
  };
  bettingHistory: {
    openingOdds: number;
    closingOdds: number;
    volume: 'Yüksek' | 'Orta' | 'Düşük';
    trend: 'Düşüyor' | 'Yükseliyor' | 'Sabit';
  };
  agf?: number;
  liveOdds?: number;
  lastSix?: string;
  owner?: string;
  /** TJK age / sex / colour cell, e.g. "2y k a" */
  ageStr?: string;
  scratched?: boolean;
  /** TJK program number (No) */
  programNo?: number;
  /** TJK start/gate (St) */
  gateNumber?: number;
  preferredStart?: boolean;
}

export interface NormalizedRace {
  id: string;
  hippodromeId: string;
  datetime: string;
  name: string;
  condition: string;
  distance: number;
  trackType: 'Çim' | 'Kum' | 'Sentetik';
  prize: number;
  horseIds: string[];
  country?: string;
}

export interface DailyProgramPayload {
  success: boolean;
  source: DataSource;
  warning?: string;
  date?: string;
  /** live = fresh TJK data; stale = last successful data served because TJK failed; unavailable = no data */
  status?: ProgramStatus;
  /** ISO time when the served data was last successfully fetched from TJK */
  fetchedAt?: string;
  /** true when serving last successful data because the latest TJK fetch failed/was empty */
  stale?: boolean;
  data: {
    program: ScrapedTrack[] | any;
    races: NormalizedRace[];
    horses: NormalizedHorse[];
    tracks: typeof HIPPODROMES;
    agf?: any;
    results?: any;
    hippodromes?: any;
  };
}

const DEFAULT_IMG =
  'https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?auto=format&fit=crop&q=80&w=1000';

function horseDefaults(partial: Partial<NormalizedHorse> & { id: string; name: string }): NormalizedHorse {
  return {
    age: partial.age ?? 4,
    jockey: partial.jockey || 'Belirsiz',
    trainer: partial.trainer || 'Belirsiz',
    weight: partial.weight ?? 57,
    preferredTrack: partial.preferredTrack || 'good',
    preferredTrackType: partial.preferredTrackType || 'Çim',
    history: partial.history || [],
    imageUrl: partial.imageUrl || DEFAULT_IMG,
    gallops: partial.gallops || [],
    condition: partial.condition || {
      fitness: 80,
      stamina: 80,
      injuryRisk: 5,
      muscleTone: 'İyi',
    },
    bettingHistory: partial.bettingHistory || {
      openingOdds: partial.liveOdds || 5,
      closingOdds: partial.liveOdds || 5,
      volume: 'Orta',
      trend: 'Sabit',
    },
    agf: partial.agf,
    liveOdds: partial.liveOdds,
    lastSix: partial.lastSix,
    owner: partial.owner,
    ageStr: partial.ageStr,
    scratched: partial.scratched,
    programNo: partial.programNo,
    gateNumber: partial.gateNumber,
    preferredStart: partial.preferredStart,
    id: partial.id,
    name: partial.name,
  };
}

function datetimeForRace(dateStr: string | undefined, time?: string): string {
  // dateStr is DD/MM/YYYY
  let y = new Date().getFullYear();
  let m = new Date().getMonth();
  let d = new Date().getDate();
  if (dateStr && /^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
    const [dd, mm, yyyy] = dateStr.split('/').map(Number);
    y = yyyy;
    m = mm - 1;
    d = dd;
  }
  let hh = 14;
  let min = 0;
  if (time) {
    const tm = time.match(/(\d{1,2})[.:](\d{2})/);
    if (tm) {
      hh = parseInt(tm[1], 10);
      min = parseInt(tm[2], 10);
    }
  }
  // TJK times are Türkiye local time (UTC+3, no DST since 2016) — incl. foreign tracks shown on TJK.
  return new Date(Date.UTC(y, m, d, hh - 3, min, 0)).toISOString();
}

export function normalizeFromHtml(program: DailyProgramResult): {
  races: NormalizedRace[];
  horses: NormalizedHorse[];
  tracks: ScrapedTrack[];
} {
  const races: NormalizedRace[] = [];
  const horses: NormalizedHorse[] = [];

  // Country/track filter at API layer (ENABLED_COUNTRIES default 'TR,GB,US'; ENABLED_TRACKS override)
  program = { ...program, tracks: program.tracks.filter((t) => trackEnabled(t)) };
  for (const track of program.tracks) {
    for (const race of track.races) {
      const raceId = race.raceCode
        ? `tjk_${race.raceCode}`
        : `tjk_${track.sehirId}_r${race.raceNumber}`;
      const horseIds: string[] = [];
      for (const h of race.horses) {
        const id = h.atId ? `tjk_h_${h.atId}` : `${raceId}_n${h.horseNo || horseIds.length + 1}`;
        horseIds.push(id);
        // TJK HP (handicap puanı) varsa kondisyon varsayılanını ondan türet — scoreField daha gerçekçi
        const hp = typeof h.hp === 'number' && h.hp > 0 ? h.hp : undefined;
        const condFromHp = hp
          ? {
              fitness: Math.max(40, Math.min(98, Math.round(hp))),
              stamina: Math.max(40, Math.min(98, Math.round(hp * 0.95))),
              injuryRisk: Math.max(3, Math.min(40, Math.round(100 - hp))),
              muscleTone: (hp >= 85 ? 'Mükemmel' : hp >= 70 ? 'İyi' : hp >= 55 ? 'Orta' : 'Zayıf') as
                | 'Mükemmel'
                | 'İyi'
                | 'Orta'
                | 'Zayıf',
            }
          : undefined;
        horses.push(
          horseDefaults({
            id,
            name: h.horseName,
            age: h.age,
            ageStr: h.ageStr,
            jockey: h.jockey,
            trainer: h.trainer,
            weight: h.weight,
            preferredTrackType: race.trackType || 'Çim',
            agf: h.agf,
            liveOdds: h.liveOdds,
            lastSix: h.lastSix,
            owner: h.owner,
            scratched: h.scratched,
            programNo: h.horseNo ? parseInt(h.horseNo, 10) || undefined : undefined,
            gateNumber: h.gateNumber,
            preferredStart: h.preferredStart,
            condition: condFromHp,
          }),
        );
      }
      races.push({
        id: raceId,
        hippodromeId: track.hippodromeId,
        datetime: datetimeForRace(program.date, race.time),
        name: race.raceName || `${race.raceNumber}. Koşu`,
        condition: race.condition || '',
        distance: race.distance || 1400,
        trackType: race.trackType || 'Çim',
        prize: 0,
        horseIds,
        country: track.country,
      });
    }
  }

  return { races, horses, tracks: program.tracks };
}

function normalizeFromTjkApi(apiData: any): {
  races: NormalizedRace[];
  horses: NormalizedHorse[];
  program: any;
} {
  const races: NormalizedRace[] = [];
  const horses: NormalizedHorse[] = [];
  const program = apiData?.program ?? apiData;

  // tjk-api shapes vary; best-effort walk
  const days = Array.isArray(program)
    ? program
    : program?.races
      ? [program]
      : program?.hippodromes || program?.key || [];

  const containers = Array.isArray(days) ? days : [];
  let raceIdx = 0;

  const walkRaces = (list: any[], hippodromeId: string, trackName: string) => {
    for (const r of list) {
      raceIdx += 1;
      const raceId = `api_${r.KEY || r.key || r.kosuKodu || r.id || raceIdx}`;
      const entries = r.horses || r.ats || r.runners || r.yariscilar || [];
      const horseIds: string[] = [];
      (Array.isArray(entries) ? entries : []).forEach((h: any, i: number) => {
        const id = `api_h_${h.KEY || h.key || h.atId || h.id || `${raceId}_${i}`}`;
        horseIds.push(id);
        horses.push(
          horseDefaults({
            id,
            name: h.ad || h.name || h.AtAdi || h.horseName || `At ${i + 1}`,
            age: Number(h.yas || h.age) || 4,
            jockey: h.jokey || h.jockey || h.JokeAdi || 'Belirsiz',
            trainer: h.antrenor || h.trainer || 'Belirsiz',
            weight: Number(h.kilo || h.weight) || 57,
            agf: Number(h.agf) || undefined,
            liveOdds: Number(h.gny || h.odds) || undefined,
          }),
        );
      });
      races.push({
        id: raceId,
        hippodromeId,
        datetime: r.tarih || r.datetime || new Date().toISOString(),
        name: r.ad || r.name || r.kosuAdi || `${trackName} ${raceIdx}. Koşu`,
        condition: r.kosuBilgi || r.condition || '',
        distance: Number(r.mesafe || r.distance) || 1400,
        trackType: (r.pist || r.trackType || 'Çim') as any,
        prize: Number(r.ikramiye || r.prize) || 0,
        horseIds,
      });
    }
  };

  if (Array.isArray(program?.races)) {
    walkRaces(program.races, 'tr_ist', 'TJK');
  } else if (containers.length) {
    for (const c of containers) {
      const name = c.ad || c.name || c.hipodrom || 'TJK';
      const hid = 'tr_ist';
      const list = c.races || c.kosular || c.yarislar || [];
      if (Array.isArray(list)) walkRaces(list, hid, name);
    }
  }

  return { races, horses, program };
}

/** User-safe messages (no provider/system details). */
export const MSG_UNAVAILABLE = 'Veri şu an alınamıyor.';
export function staleMessage(fetchedAt: string, date?: string): string {
  const when = formatTrTimestamp(fetchedAt);
  return `Veri şu an alınamıyor. Son başarılı veri gösteriliyor${date ? ` (${date})` : ''}, son güncelleme: ${when}.`;
}

function formatTrTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(new Date(iso)) + ' (TSİ)';
  } catch {
    return iso;
  }
}

function isPopulated(p: DailyProgramPayload | null | undefined): boolean {
  return !!p && p.source !== 'unavailable' && Array.isArray(p.data?.races) && p.data.races.length > 0;
}

/**
 * Resolve daily program with priority:
 * 1) tjk-api if TJK_AUTH_KEY set and returns usable data
 * 2) free TJK HTML scraper
 * 3) last successful data (marked stale, with its date / last update time)
 * 4) unavailable (empty data, "Veri şu an alınamıyor.")
 * Demo/fake races are never generated.
 */

/**
 * Soft calibration from TJK results scrape.
 * Empty/missing results → no-op (soft-fail). Never throws.
 * Lightly seeds horse.history from finish positions when names match.
 */
export function softCalibrateFromResults(
  horses: NormalizedHorse[],
  results: unknown,
): NormalizedHorse[] {
  try {
    if (!results || !horses.length) return horses;
    const blocks = Array.isArray(results) ? results : [];
    if (!blocks.length) return horses;

    const finishes = new Map<string, number[]>();
    for (const block of blocks) {
      const list = (block as any)?.horses;
      if (!Array.isArray(list)) continue;
      for (const h of list) {
        const name = String(h.horseName || h.name || '')
          .toLocaleLowerCase('tr-TR')
          .trim();
        const finish = Number(h.finish ?? h.position);
        if (!name || !Number.isFinite(finish) || finish <= 0) continue;
        const arr = finishes.get(name) || [];
        arr.push(finish);
        finishes.set(name, arr);
      }
    }
    if (!finishes.size) return horses;

    return horses.map((horse) => {
      const key = horse.name.toLocaleLowerCase('tr-TR').trim();
      const posList = finishes.get(key);
      if (!posList?.length) return horse;
      const historyExtra = posList.slice(0, 3).map((position) => ({
        synthetic: true as const, // TUR 13: kalibrasyon kaydı; gerçek geçmiş olarak gösterilmez
        date: new Date().toISOString().slice(0, 10),
        position,
        trackCondition: 'good' as const,
        trackType: horse.preferredTrackType,
        distance: 1400,
      }));
      // Form-inspired fitness nudge (sanal; TPD değil)
      const avg = posList.reduce((a, b) => a + b, 0) / posList.length;
      const fitnessDelta = avg <= 2 ? 4 : avg <= 3.5 ? 2 : avg >= 6 ? -3 : 0;
      return {
        ...horse,
        history: [...historyExtra, ...(horse.history || [])].slice(0, 8),
        condition: {
          ...horse.condition,
          fitness: Math.max(40, Math.min(98, (horse.condition?.fitness ?? 80) + fitnessDelta)),
        },
      };
    });
  } catch {
    return horses;
  }
}

/** Istanbul calendar date — cache key so yesterday's program is never served after midnight. */
export function programDateKey(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(d);
}

/**
 * TUR 11 cache policy:
 * - live program: fresh 5 min (was 60 s)
 * - SWR stale window: 6 h (was 10 min)
 * - stale/unavailable fallback after a non-429 failure: 60 s (was 15 s)
 * - stale/unavailable fallback while the TJK 429 cooldown is active: exactly the remaining cooldown,
 *   so user requests during cooldown are served from cache and never reach TJK.
 */
export const PROGRAM_TTL_MS = 5 * 60_000;
export const PROGRAM_ERROR_TTL_MS = 60_000;
export const PROGRAM_DEMO_TTL_MS = PROGRAM_ERROR_TTL_MS;
export const PROGRAM_FALLBACK_TTL_MS = PROGRAM_ERROR_TTL_MS;
export const PROGRAM_STALE_MS = 6 * 3600_000;

export function programEntryTtlMs(p: DailyProgramPayload, now = Date.now()): number {
  if (p.source === 'unavailable' || p.stale) {
    const cd = tjkCooldownRemainingMs(now);
    return cd > 0 ? cd : PROGRAM_ERROR_TTL_MS;
  }
  return PROGRAM_TTL_MS;
}

const programCache = new SwrCache<DailyProgramPayload>({
  ttlMs: (p) => programEntryTtlMs(p),
  staleMs: PROGRAM_STALE_MS,
  maxEntries: 4,
});

/**
 * TUR 11 prewarm schedule (Europe/Istanbul):
 * - race hours 10:00–23:30 TRT: every 5 min
 * - morning AGF window 09:15–10:00 TRT: every 5 min, so a fresh fetch can run around the 09:30 morning
 *   AGF snapshot (the long night interval never skips it)
 * - otherwise (night / early morning): every 45 min (PROGRAM_PREWARM_NIGHT_MINUTES, clamped to 30–60)
 */
export const PREWARM_RACE_MS = 5 * 60_000;
export const PREWARM_NIGHT_DEFAULT_MIN = 45;
export const PREWARM_CHECK_MS = 30_000;
export const RACE_HOURS_START_MIN = 10 * 60;
export const RACE_HOURS_END_MIN = 23 * 60 + 30;
export const MORNING_AGF_WINDOW_START_MIN = 9 * 60 + 15;

export function nightPrewarmMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = parseInt(String(env.PROGRAM_PREWARM_NIGHT_MINUTES || ''), 10);
  const min = Number.isFinite(raw) ? Math.min(60, Math.max(30, raw)) : PREWARM_NIGHT_DEFAULT_MIN;
  return min * 60_000;
}

export function prewarmIntervalMs(now = new Date(), env: NodeJS.ProcessEnv = process.env): number {
  const p = istanbulParts(now);
  const m = p.hour * 60 + p.minute;
  if (m >= RACE_HOURS_START_MIN && m <= RACE_HOURS_END_MIN) return PREWARM_RACE_MS;
  if (m >= MORNING_AGF_WINDOW_START_MIN && m < RACE_HOURS_START_MIN) return PREWARM_RACE_MS;
  return nightPrewarmMs(env);
}

// ---------- TUR 11: results on their own interval ----------
/** Results are fetched at most every 20 min (15–30 min range), not on every program refresh. */
export const RESULTS_INTERVAL_MS = 20 * 60_000;
let resultsCache: { at: number; dateKey: string; data: any[] } | null = null;

async function getResultsCached(): Promise<any[]> {
  const key = programDateKey();
  const cached = resultsCache && resultsCache.dateKey === key ? resultsCache.data : [];
  if (isTjkCoolingDown()) return cached;
  if (resultsCache && resultsCache.dateKey === key && Date.now() - resultsCache.at < RESULTS_INTERVAL_MS) return cached;
  try {
    const data = await scrapeResults();
    resultsCache = { at: Date.now(), dateKey: key, data: Array.isArray(data) ? data : [] };
    return resultsCache.data;
  } catch (e: any) {
    if (isTjkRateLimitError(e)) noteTjkRateLimit(e.retryAfterMs);
    // keep previous results; remember the attempt time so failures are not retried every program refresh
    resultsCache = { at: Date.now(), dateKey: key, data: cached };
    return cached;
  }
}

// ---------- Last successful data (memory + optional disk) ----------
interface LastGood { payload: DailyProgramPayload; fetchedAt: string; dateKey: string }
let lastGood: LastGood | null = null;
let lastGoodLoaded = false;

/**
 * Optional persistence so the last successful program survives restarts.
 * File: PROGRAM_LAST_GOOD_FILE, else <dir of AGF_SNAPSHOT_DIR>/program/last-good.json (mounted volume).
 * Disabled when neither is set (memory only).
 */
export function lastGoodFilePath(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = (env.PROGRAM_LAST_GOOD_FILE || '').trim();
  if (explicit) return explicit;
  const dir = (env.AGF_SNAPSHOT_DIR || '').trim();
  if (dir) return path.join(path.dirname(dir), 'program', 'last-good.json');
  return null;
}

function loadLastGoodFromDisk(): void {
  if (lastGoodLoaded) return;
  lastGoodLoaded = true;
  const f = lastGoodFilePath();
  if (!f) return;
  try {
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (j && isPopulated(j.payload) && typeof j.fetchedAt === 'string' && !lastGood) {
      lastGood = { payload: j.payload, fetchedAt: j.fetchedAt, dateKey: String(j.dateKey || '') };
    }
  } catch {
    /* no persisted data */
  }
}

function saveLastGood(p: DailyProgramPayload): void {
  const fetchedAt = new Date().toISOString();
  const clean: DailyProgramPayload = { ...p, status: 'live', stale: false, fetchedAt, warning: undefined };
  lastGood = { payload: clean, fetchedAt, dateKey: programDateKey() };
  lastGoodLoaded = true;
  const f = lastGoodFilePath();
  if (!f) return;
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const tmp = `${f}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(lastGood));
    fs.renameSync(tmp, f);
  } catch (e: any) {
    console.warn('[daily-program] son başarılı veri diske yazılamadı:', e?.message || e);
  }
}

/** Test helper: reset in-memory state. */
export function __resetDailyProgramStateForTests(): void {
  lastGood = null;
  lastGoodLoaded = false;
  resultsCache = null;
}

function fallbackPayload(reasons: string[]): DailyProgramPayload {
  loadLastGoodFromDisk();
  // Internal details only in server logs, never in the response.
  console.warn('[daily-program] TJK verisi alınamadı:', reasons.join('; ') || 'bilinmeyen neden');
  if (lastGood && isPopulated(lastGood.payload)) {
    console.warn(
      `[daily-program] son başarılı veri korunuyor (tarih ${lastGood.payload.date || lastGood.dateKey}, alındı ${lastGood.fetchedAt}); boş/başarısız sonuç üstüne yazılmadı.`,
    );
    const lg = lastGood.payload;
    return {
      ...lg,
      success: true,
      status: 'stale',
      stale: true,
      fetchedAt: lastGood.fetchedAt,
      warning: staleMessage(lastGood.fetchedAt, lg.date),
      data: { ...lg.data },
    };
  }
  return {
    success: false,
    source: 'unavailable',
    status: 'unavailable',
    stale: false,
    warning: MSG_UNAVAILABLE,
    date: undefined,
    data: { program: [], races: [], horses: [], tracks: [], agf: null, results: null, hippodromes: [] },
  };
}

export async function resolveDailyProgram(): Promise<DailyProgramPayload> {
  return programCache.get(programDateKey(), resolveDailyProgramUncached);
}

let prewarmTimer: ReturnType<typeof setInterval> | null = null;
/**
 * Background prewarm of today's program so user requests hit warm cache.
 * TUR 11: checks every 30 s; refreshes when the cached entry is at least prewarmIntervalMs(now) old.
 * During a TJK 429 cooldown nothing is refreshed (the loader would not call TJK anyway).
 * Passing intervalMs forces a fixed interval (legacy behaviour).
 */
export function startDailyProgramPrewarm(intervalMs?: number): void {
  if (prewarmTimer) return;
  const tick = () => {
    if (isTjkCoolingDown()) return;
    const interval = intervalMs ?? prewarmIntervalMs();
    const key = programDateKey();
    const age = programCache.peekAge(key);
    if (age === null || age >= interval) void programCache.refresh(key, resolveDailyProgramUncached);
  };
  tick();
  prewarmTimer = setInterval(tick, PREWARM_CHECK_MS);
  (prewarmTimer as any).unref?.();
}

async function resolveDailyProgramUncached(): Promise<DailyProgramPayload> {
  // TUR 11: during 429 cooldown never contact TJK; serve last-good (stale) or unavailable.
  if (isTjkCoolingDown()) {
    return fallbackPayload([`TJK 429 bekleme süresi aktif (${Math.ceil(tjkCooldownRemainingMs() / 60_000)} dk kaldı)`]);
  }
  const tjkApiKey = (process.env.TJK_AUTH_KEY || '').trim();
  const warnings: string[] = [];

  // (1) Official tjk-api — only when key already present
  if (tjkApiKey) {
    try {
      const tjkApi = new TjkApi({ authKey: tjkApiKey });
      const [program, agf, results, hippodromes] = await Promise.all([
        tjkApi.getProgram().catch((e: any) => {
          warnings.push(`tjk-api getProgram: ${e?.message || e}`);
          return { data: null };
        }),
        tjkApi.getAgf().catch(() => ({ data: null })),
        tjkApi.getResults().catch(() => ({ data: null })),
        tjkApi.getHippodromes().catch(() => ({ data: null })),
      ]);

      const apiBundle = {
        program: (program as any)?.data ?? program,
        agf: (agf as any)?.data ?? agf,
        results: (results as any)?.data ?? results,
        hippodromes: (hippodromes as any)?.data ?? hippodromes,
      };

      const normalized = normalizeFromTjkApi(apiBundle);
      if (normalized.races.length > 0 && normalized.horses.length > 0) {
        const calibratedHorses = softCalibrateFromResults(
          normalized.horses,
          apiBundle.results,
        );
        const ok: DailyProgramPayload = {
          success: true,
          source: 'tjk-api',
          status: 'live',
          stale: false,
          fetchedAt: new Date().toISOString(),
          data: {
            program: apiBundle.program,
            races: normalized.races,
            horses: calibratedHorses,
            tracks: [],
            agf: apiBundle.agf,
            results: apiBundle.results,
            hippodromes: apiBundle.hippodromes,
          },
        };
        if (warnings.length) console.warn('[daily-program] tjk-api kısmi uyarı:', warnings.join('; '));
        noteTjkSuccess();
        saveLastGood(ok);
        return ok;
      }
      warnings.push('tjk-api returned empty program; falling back to HTML scraper');
    } catch (e: any) {
      warnings.push(`tjk-api failed: ${e?.message || e}`);
    }
  }

  // (2) Free HTML scraper
  try {
    // TUR 11: program first; results come from their own 20-min cache (never in parallel with the program).
    let htmlProgram: DailyProgramResult;
    try {
      htmlProgram = await scrapeDailyProgram();
    } catch (e: any) {
      if (isTjkRateLimitError(e)) {
        noteTjkRateLimit(e.retryAfterMs);
        return fallbackPayload(['TJK HTTP 429 (program)']);
      }
      throw e;
    }
    const results = isTjkCoolingDown() ? [] : await getResultsCached();

    if (hasUsableProgram(htmlProgram)) {
      const normalized = normalizeFromHtml(htmlProgram);
      if (normalized.races.length > 0 && normalized.horses.length > 0) {
        const calibratedHorses = softCalibrateFromResults(normalized.horses, results);
        const agf = agfFromProgram({ ...htmlProgram, tracks: normalized.tracks });
        const partial = [htmlProgram.warning, ...warnings].filter(Boolean).join('; ');
        if (partial) console.warn('[daily-program] TJK HTML kısmi uyarı:', partial);
        const ok: DailyProgramPayload = {
          success: true,
          source: 'tjk-html',
          status: 'live',
          stale: false,
          fetchedAt: new Date().toISOString(),
          date: htmlProgram.date,
          data: {
            program: normalized.tracks,
            races: normalized.races,
            horses: calibratedHorses,
            tracks: [],
            agf,
            results,
            // same filter as program/races (was: raw htmlProgram.tracks → unfiltered foreign/Karma tabs)
            hippodromes: normalized.tracks.map((t) => ({
              id: t.hippodromeId,
              name: t.name,
              sehirId: t.sehirId,
              country: t.country,
            })),
          },
        };
        noteTjkSuccess();
        saveLastGood(ok);
        return ok;
      }
      console.error('[daily-program] TJK HTML ayrıştırıldı ama normalize sonrası koşu/at listesi boş (HTML yapısı değişmiş olabilir).');
      warnings.push('HTML program normalized to empty races/horses');
    } else {
      console.error(
        '[daily-program] TJK HTML ayrıştırma boş döndü (HTML yapısı değişmiş veya TJK erişilemez olabilir):',
        htmlProgram?.warning || 'no detail',
      );
      warnings.push(htmlProgram.warning || 'HTML scraper returned empty program');
    }
  } catch (e: any) {
    console.error('[daily-program] TJK HTML kazıma hatası:', e?.message || e);
    warnings.push(`HTML scraper failed: ${e?.message || e}`);
  }

  // (3) Last successful data (stale, with date) or (4) unavailable — never demo
  return fallbackPayload(warnings);
}
