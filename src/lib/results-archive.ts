/**
 * TUR 13: gün bazlı TJK sonuç arşivi (GunlukYarisSonuclari) + arşivden at geçmişi.
 * - Ayrıştırıcı: bir hipodromun günlük sonuç sayfasından tüm koşu sonuç tablosunu çıkarır
 *   (tarih, hipodrom, koşu no, mesafe, pist, tüm koşanlar, ilk üç).
 * - Arşiv: <RESULTS_ARCHIVE_DIR>/YYYY-MM-DD/<hippodromeId>.json. Bitmiş gün değişmez: var olan dosya
 *   yalnızca açıkça force verilirse yeniden yazılır.
 * - At geçmişi: son 5 koşu (yeniden eskiye). history/runs.json ile aynı at+tarih varsa arşiv esastır, çelişki loglanır.
 * Bu modül TJK'ya kendiliğinden istek atmaz; çekim yalnızca results-archive-night.ts ile gece yapılır.
 */
import fs from 'fs';
import path from 'path';
import * as cheerio from 'cheerio';

const R = 'gunluk-GunlukYarisSonuclari';

export interface ArchiveRunner {
  /** TJK program numarası (at adının yanındaki "(n)"); yoksa null */
  programNo: number | null;
  name: string;
  /** TJK AtId (at linkinden); yoksa null */
  atId: string | null;
  /** bitiriş sırası; koşmadı / derece yoksa null */
  finish: number | null;
  jockey?: string;
  scratched?: boolean;
}
export interface ArchiveTop3 { position: number; name: string; programNo: number | null }
export interface ArchiveRace {
  date: string; // YYYY-MM-DD
  hippodrome: string;
  hippodromeId: string;
  raceNo: number | null;
  distance: number | null;
  trackType?: string;
  top3: ArchiveTop3[];
  runners: ArchiveRunner[];
}
export interface ArchiveDayFile {
  v: 1;
  date: string;
  hippodrome: string;
  hippodromeId: string;
  archivedAt: string;
  complete: boolean;
  races: ArchiveRace[];
}

export const CITY_TO_HIP: Record<string, string> = {
  'İstanbul': 'tr_ist', Istanbul: 'tr_ist', Ankara: 'tr_ank', 'İzmir': 'tr_izm', Izmir: 'tr_izm', Adana: 'tr_ada',
  Bursa: 'tr_bur', 'Şanlıurfa': 'tr_san', Sanliurfa: 'tr_san', 'Elazığ': 'tr_ela', Elazig: 'tr_ela',
  'Diyarbakır': 'tr_diy', Diyarbakir: 'tr_diy', Kocaeli: 'tr_koc', Antalya: 'tr_ant',
};
export const hipIdFor = (name: string) => CITY_TO_HIP[String(name || '').replace(/\s*\(.*$/, '').trim()] || String(name || '').trim().toLocaleLowerCase('tr-TR').replace(/[^a-z0-9]+/g, '_');

/** Mevcut depo ile aynı ad eşleştirme: tr-TR küçük harf + boşluk kırpma (softCalibrateFromResults ile aynı). */
export const horseNameKey = (name: string) => String(name || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr-TR');

const txt = (s: string) => s.replace(/\s+/g, ' ').trim();

/** GunlukYarisSonuclari şehir sayfası → koşu sonuçları. Hiçbir değer uydurulmaz; okunamayan alan null. */
export function parseResultsHtml(html: string, opts: { date: string; hippodrome: string; hippodromeId?: string }): ArchiveRace[] {
  const $ = cheerio.load(html || '');
  const hippodromeId = opts.hippodromeId || hipIdFor(opts.hippodrome);
  const out: ArchiveRace[] = [];
  let panes = $('div.races-panes > div').toArray();
  if (!panes.length) panes = $('div.race-details').toArray().map((d) => $(d).parent().get(0)).filter(Boolean) as any[];
  for (const pane of panes) {
    const $pane = $(pane);
    const $detail = $pane.find('div.race-details').first().length ? $pane.find('div.race-details').first() : $pane;
    const raceNoText = txt($detail.find('h3.race-no').first().text()) || txt($detail.text());
    const detailText = txt($detail.text());
    const rm = raceNoText.match(/(\d+)\.\s*Koşu/) || detailText.match(/(\d+)\.\s*Koşu/);
    const raceNo = rm ? parseInt(rm[1], 10) : null;
    const dm = detailText.match(/(\d{3,4})\s*(Çim|Kum|Sentetik)/);
    const distance = dm ? parseInt(dm[1], 10) : null;
    const trackType = dm ? dm[2] : undefined;
    const runners: ArchiveRunner[] = [];
    $pane.find('table tbody tr').each((_, tr) => {
      const $tr = $(tr);
      const cell = $tr.find('td.' + R + '-AtAdi3').first();
      if (!cell.length) return;
      const a = cell.find('a').first();
      const raw = txt(a.length ? a.text() : cell.text());
      const noM = raw.match(/\((\d+)\)/);
      const name = raw.replace(/\(\d+\).*$/, '').replace(/\s+/g, ' ').trim();
      if (!name) return;
      const atId = ((a.attr('href') || '') + ' ' + (cell.html() || '')).match(/QueryParameter_AtId=(\d+)/)?.[1] || null;
      const finText = txt($tr.find('td.' + R + '-SONUCNO').first().text());
      const finish = /^\d+$/.test(finText) && parseInt(finText, 10) > 0 ? parseInt(finText, 10) : null;
      const scratched = /Koşmaz|Kosmaz/i.test($tr.text()) || undefined;
      const jockey = txt($tr.find('td.' + R + '-JokeAdi').first().text()).replace(/\s*AP\b.*$/, '') || undefined;
      runners.push({ programNo: noM ? parseInt(noM[1], 10) : null, name, atId, finish: scratched ? null : finish, ...(jockey ? { jockey } : {}), ...(scratched ? { scratched } : {}) });
    });
    if (!runners.length) continue;
    const top3: ArchiveTop3[] = runners
      .filter((r) => r.finish != null && r.finish >= 1 && r.finish <= 3)
      .sort((a, b) => (a.finish! - b.finish!))
      .map((r) => ({ position: r.finish!, name: r.name, programNo: r.programNo }));
    out.push({ date: opts.date, hippodrome: opts.hippodrome, hippodromeId, raceNo, distance, ...(trackType ? { trackType } : {}), top3, runners });
  }
  return out;
}

/** Bir gün tamamlanmış sayılır: en az bir koşu var ve her koşuda en az bir bitiriş derecesi var. */
export function isCompleteDay(races: ArchiveRace[]): boolean {
  return races.length > 0 && races.every((r) => r.runners.some((x) => x.finish != null));
}

// ---------------- disk arşivi ----------------
export function archiveDir(): string {
  if (process.env.RESULTS_ARCHIVE_DIR) return process.env.RESULTS_ARCHIVE_DIR;
  if (process.env.AGF_SNAPSHOT_DIR) return path.join(path.dirname(process.env.AGF_SNAPSHOT_DIR), 'results-archive');
  if (process.env.HISTORY_FILE) return path.join(path.dirname(path.dirname(process.env.HISTORY_FILE)), 'results-archive');
  return path.join(process.cwd(), '.results-archive');
}
const safeHip = (id: string) => String(id).replace(/[^A-Za-z0-9_-]/g, '_');
export const archiveFile = (date: string, hippodromeId: string, dir = archiveDir()) => path.join(dir, date, safeHip(hippodromeId) + '.json');

export function hasArchivedDay(date: string, hippodromeId: string, dir = archiveDir()): boolean {
  try { return fs.existsSync(archiveFile(date, hippodromeId, dir)); } catch { return false; }
}

/** Bitmiş gün+hipodrom yazılır. Zaten varsa ve force değilse DOKUNULMAZ. Tamamlanmamış gün yazılmaz. */
export function saveArchiveDay(date: string, hippodrome: string, hippodromeId: string, races: ArchiveRace[], opts: { force?: boolean; dir?: string; now?: Date } = {}): 'saved' | 'exists' | 'incomplete' {
  const dir = opts.dir || archiveDir();
  const file = archiveFile(date, hippodromeId, dir);
  if (!opts.force && fs.existsSync(file)) return 'exists';
  const complete = isCompleteDay(races);
  if (!complete) return 'incomplete';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const body: ArchiveDayFile = { v: 1, date, hippodrome, hippodromeId, archivedAt: (opts.now || new Date()).toISOString(), complete, races };
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(body));
  fs.renameSync(tmp, file);
  return 'saved';
}

export function readArchiveDay(date: string, hippodromeId: string, dir = archiveDir()): ArchiveDayFile | null {
  try { return JSON.parse(fs.readFileSync(archiveFile(date, hippodromeId, dir), 'utf8')); } catch { return null; }
}

export function loadArchive(dir = archiveDir()): ArchiveRace[] {
  const out: ArchiveRace[] = [];
  let days: string[] = [];
  try { days = fs.readdirSync(dir).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)); } catch { return out; }
  for (const d of days) {
    let files: string[] = [];
    try { files = fs.readdirSync(path.join(dir, d)).filter((f) => f.endsWith('.json')); } catch { continue; }
    for (const f of files) {
      try { const j = JSON.parse(fs.readFileSync(path.join(dir, d, f), 'utf8')); if (Array.isArray(j?.races)) out.push(...j.races); } catch { /* bozuk dosya atlanır */ }
    }
  }
  return out;
}

// ---------------- at geçmişi ----------------
export interface PastRaceTop3 { position: number; name: string; programNo: number | null }
export interface PastRace {
  date: string; // YYYY-MM-DD
  hippodrome: string | null;
  raceNo: number | null;
  distance: number | null;
  position: number | null;
  top3: PastRaceTop3[];
  fieldSize: number | null;
  source: 'archive' | 'runs';
}
export interface ArchiveIndex {
  byAtId: Map<string, PastRace[]>;
  byName: Map<string, PastRace[]>;
}

export function buildArchiveIndex(races: ArchiveRace[]): ArchiveIndex {
  const byAtId = new Map<string, PastRace[]>(), byName = new Map<string, PastRace[]>();
  for (const r of races) {
    const field = r.runners.filter((x) => !x.scratched).length;
    for (const h of r.runners) {
      if (h.scratched) continue;
      const pr: PastRace = { date: r.date, hippodrome: r.hippodrome || null, raceNo: r.raceNo, distance: r.distance, position: h.finish, top3: r.top3, fieldSize: field, source: 'archive' };
      if (h.atId) { const a = byAtId.get(h.atId) || []; a.push(pr); byAtId.set(h.atId, a); }
      const k = horseNameKey(h.name); const b = byName.get(k) || []; b.push(pr); byName.set(k, b);
    }
  }
  return { byAtId, byName };
}

export interface RunsJsonRun { date: string; finish: number | null; distance: number | null; field?: number }
const isoFromCompact = (d: string) => (/^\d{8}$/.test(d) ? d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8) : d);

/**
 * Arşiv + runs.json birleşimi, son limit koşu, yeniden eskiye.
 * Aynı tarih iki kaynakta varsa arşiv kaydı kullanılır; değerler farklıysa çelişki loglanır.
 */
export function horsePastRaces(
  horse: { id?: string; name?: string },
  idx: ArchiveIndex,
  runs: RunsJsonRun[] = [],
  opts: { limit?: number; log?: (msg: string) => void; before?: string } = {},
): PastRace[] {
  const limit = opts.limit ?? 5;
  const log = opts.log || ((m: string) => console.warn(m));
  const atId = String(horse.id || '').match(/^tjk_h_(\d+)$/)?.[1];
  let arch: PastRace[] = (atId && idx.byAtId.get(atId)) || [];
  if (!arch.length && horse.name) arch = idx.byName.get(horseNameKey(horse.name)) || [];
  const byDate = new Map<string, PastRace>();
  for (const p of arch) {
    if (opts.before && p.date >= opts.before) continue;
    if (!byDate.has(p.date)) byDate.set(p.date, p);
  }
  for (const r of runs || []) {
    const date = isoFromCompact(String(r.date || ''));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (opts.before && date >= opts.before) continue;
    const a = byDate.get(date);
    if (a) {
      const posDiff = (r.finish ?? null) !== (a.position ?? null);
      const distDiff = r.distance != null && a.distance != null && r.distance !== a.distance;
      if (posDiff || distDiff) {
        log('[results-archive] çelişki: ' + (horse.name || horse.id) + ' ' + date + ' — arşiv esas alındı (arşiv: derece ' + (a.position ?? '-') + ', mesafe ' + (a.distance ?? '-') + '; runs.json: derece ' + (r.finish ?? '-') + ', mesafe ' + (r.distance ?? '-') + ')');
      }
      continue; // arşiv esas
    }
    byDate.set(date, { date, hippodrome: null, raceNo: null, distance: r.distance ?? null, position: r.finish ?? null, top3: [], fieldSize: r.field ?? null, source: 'runs' });
  }
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}

/** softCalibrateFromResults tarafından eklenen yapay kayıt mı? */
export function isSyntheticHistory(h: any): boolean {
  return !!h && h.synthetic === true;
}

/** /data/horses: her ata arşivden türetilmiş pastRaces ekler; yapay kayıtlar gerçek geçmiş olarak sunulmaz. */
export function attachPastRaces(horses: any[], idx: ArchiveIndex, runsFor: (id: string) => RunsJsonRun[], opts: { before?: string; log?: (m: string) => void } = {}): any[] {
  if (!Array.isArray(horses)) return horses;
  return horses.map((h) => {
    if (!h) return h;
    const pastRaces = horsePastRaces(h, idx, runsFor(String(h.id || '')), opts);
    const history = Array.isArray(h.history) ? h.history.filter((x: any) => !isSyntheticHistory(x)) : h.history;
    return { ...h, history, pastRaces };
  });
}
