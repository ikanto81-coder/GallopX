/**
 * Unified daily race program: tjk-api → tjk-html → demo
 */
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
import {
  INTERNATIONAL_HORSES,
  HIPPODROMES,
  RACES,
  TURKEY_HIPPODROMES,
  TURKEY_HORSES,
  TURKEY_RACES,
} from '../data/internationalData.js';
import { MVP_TURKEY_ONLY } from './features.js';
import { SwrCache } from './swr-cache.js';

/** Active static datasets — Turkey-only when MVP flag is on */
const ACTIVE_HIPPODROMES = MVP_TURKEY_ONLY ? TURKEY_HIPPODROMES : HIPPODROMES;
const ACTIVE_HORSES = MVP_TURKEY_ONLY ? TURKEY_HORSES : INTERNATIONAL_HORSES;
const ACTIVE_RACES = MVP_TURKEY_ONLY ? TURKEY_RACES : RACES;

export type DataSource = 'tjk-api' | 'tjk-html' | 'demo';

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
      const hid =
        ACTIVE_HIPPODROMES.find(
          (h) =>
            h.city.toLowerCase() === String(name).toLowerCase() ||
            h.name.toLowerCase().includes(String(name).toLowerCase()),
        )?.id || 'tr_ist';
      const list = c.races || c.kosular || c.yarislar || [];
      if (Array.isArray(list)) walkRaces(list, hid, name);
    }
  }

  return { races, horses, program };
}

function buildDemoPayload(warning?: string): DailyProgramPayload {
  const races: NormalizedRace[] = [...ACTIVE_RACES];
  ACTIVE_HIPPODROMES.forEach((track, i) => {
    if (!races.some((r) => r.hippodromeId === track.id)) {
      races.push({
        id: `r_demo_${track.id}_1`,
        hippodromeId: track.id,
        datetime: new Date(Date.now() + (i + 1) * 3600000).toISOString(),
        name: `Şartlı 4 — ${track.city} (Demo)`,
        condition: 'Demo koşu — gerçek TJK verisi yok',
        distance: 1400,
        trackType: Math.random() > 0.5 ? 'Kum' : 'Çim',
        prize: 150000,
        horseIds: ACTIVE_HORSES.slice(0, 8).map((h) => h.id),
      });
    }
  });

  const horses: NormalizedHorse[] = ACTIVE_HORSES.map((h, i) =>
    horseDefaults({
      ...h,
      agf: 15 + i,
      liveOdds: 2.5 + i,
    }),
  );

  return {
    success: true,
    source: 'demo',
    warning:
      warning ||
      'TJK canlı veri alınamadı. Demo/üretilmiş program gösteriliyor.',
    data: {
      program: [],
      races,
      horses,
      tracks: ACTIVE_HIPPODROMES,
      agf: null,
      results: null,
      hippodromes: ACTIVE_HIPPODROMES,
    },
  };
}

/**
 * Resolve daily program with priority:
 * 1) tjk-api if TJK_AUTH_KEY set and returns usable data
 * 2) free TJK HTML scraper
 * 3) demo fallback (always labeled)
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

/** Live program/AGF: fresh 60s; demo fallback 15s so TJK recovery shows quickly. Stale window 10 min. */
export const PROGRAM_TTL_MS = 60_000;
export const PROGRAM_DEMO_TTL_MS = 15_000;
export const PROGRAM_STALE_MS = 10 * 60_000;

const programCache = new SwrCache<DailyProgramPayload>({
  ttlMs: (p) => (p.source === 'demo' ? PROGRAM_DEMO_TTL_MS : PROGRAM_TTL_MS),
  staleMs: PROGRAM_STALE_MS,
  maxEntries: 4,
});

export async function resolveDailyProgram(): Promise<DailyProgramPayload> {
  return programCache.get(programDateKey(), resolveDailyProgramUncached);
}

let prewarmTimer: ReturnType<typeof setInterval> | null = null;
/** Background prewarm of today's program so user requests hit warm cache. */
export function startDailyProgramPrewarm(intervalMs = PROGRAM_TTL_MS - 5_000): void {
  if (prewarmTimer) return;
  const tick = () => {
    const key = programDateKey();
    const age = programCache.peekAge(key);
    if (age === null || age >= intervalMs) void programCache.refresh(key, resolveDailyProgramUncached);
  };
  tick();
  prewarmTimer = setInterval(tick, Math.max(5_000, Math.floor(intervalMs / 2)));
  (prewarmTimer as any).unref?.();
}

async function resolveDailyProgramUncached(): Promise<DailyProgramPayload> {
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
      if (normalized.races.length > 0 || normalized.horses.length > 0) {
        const calibratedHorses = softCalibrateFromResults(
          normalized.horses,
          apiBundle.results,
        );
        return {
          success: true,
          source: 'tjk-api',
          warning: warnings.length ? warnings.join('; ') : undefined,
          data: {
            program: apiBundle.program,
            races: normalized.races,
            horses: calibratedHorses,
            tracks: ACTIVE_HIPPODROMES,
            agf: apiBundle.agf,
            results: apiBundle.results,
            hippodromes: apiBundle.hippodromes,
          },
        };
      }
      warnings.push('tjk-api returned empty program; falling back to HTML scraper');
    } catch (e: any) {
      warnings.push(`tjk-api failed: ${e?.message || e}`);
    }
  }

  // (2) Free HTML scraper
  try {
    const [htmlProgram, results] = await Promise.all([
      scrapeDailyProgram(),
      scrapeResults().catch(() => []),
    ]);

    if (hasUsableProgram(htmlProgram)) {
      const normalized = normalizeFromHtml(htmlProgram);
      const calibratedHorses = softCalibrateFromResults(normalized.horses, results);
      const agf = agfFromProgram({ ...htmlProgram, tracks: normalized.tracks });
      return {
        success: true,
        source: 'tjk-html',
        date: htmlProgram.date,
        warning: [htmlProgram.warning, ...warnings].filter(Boolean).join('; ') || undefined,
        data: {
          program: normalized.tracks,
          races: normalized.races,
          horses: calibratedHorses,
          tracks: ACTIVE_HIPPODROMES,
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
    }
    warnings.push(htmlProgram.warning || 'HTML scraper returned empty program');
  } catch (e: any) {
    warnings.push(`HTML scraper failed: ${e?.message || e}`);
  }

  // (3) Demo fallback
  return buildDemoPayload(warnings.join('; ') || undefined);
}
