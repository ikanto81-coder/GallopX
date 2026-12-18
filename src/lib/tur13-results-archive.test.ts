import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  parseResultsHtml, saveArchiveDay, hasArchivedDay, readArchiveDay, loadArchive, buildArchiveIndex, horsePastRaces, attachPastRaces, isCompleteDay,
} from './results-archive';
import { runNightArchiveRound, isNightWindowTRT, trtHour } from './results-archive-night';
import { softCalibrateFromResults } from './daily-program';
import { formRuns } from '../utils/riskCalculator';
import { realPastRaces } from '../components/HorsePastRaces';
import { noteTjkRateLimit, isTjkCoolingDown, tjkBackoffLevel, __resetTjkCooldownForTests, TjkRateLimitError } from './tjk-cooldown';

const fx = (f: string) => fs.readFileSync(path.join(__dirname, '__fixtures__', f), 'utf8');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gx-arch-'));

describe('TUR 13 sonuç arşivi çıkarımı (örnek TJK sonuç sayfası)', () => {
  const races = parseResultsHtml(fx('tjk-results-20261010-8.html'), { date: '2026-10-10', hippodrome: 'Diyarbakır' });
  it('tüm koşular: tarih, hipodrom, koşu no, mesafe', () => {
    expect(races.length).toBeGreaterThanOrEqual(4);
    expect(races.map((r) => r.raceNo)).toEqual(races.map((_, i) => i + 1));
    for (const r of races) {
      expect(r.date).toBe('2026-10-10');
      expect(r.hippodrome).toBe('Diyarbakır');
      expect(r.hippodromeId).toBe('tr_diy');
      expect(r.distance).toBe(1200);
    }
  });
  it('koşanlar (rakipler), program no, AtId, jokey ve ilk üç', () => {
    const r1 = races[0];
    expect(r1.runners.length).toBeGreaterThan(3);
    const winner = r1.runners.find((h) => h.finish === 1)!;
    expect(winner.name).toBe('UMUDUM DENİZ');
    expect(winner.programNo).toBe(3);
    expect(winner.atId).toBe('106591');
    expect(winner.jockey).toBeTruthy();
    expect(r1.top3.map((t) => t.position)).toEqual([1, 2, 3]);
    expect(r1.top3[0]).toMatchObject({ name: 'UMUDUM DENİZ', programNo: 3 });
  });
  it('koşmayan at derece almaz', () => {
    const scr = races.flatMap((r) => r.runners).filter((h) => h.scratched);
    expect(scr.length).toBeGreaterThan(0);
    expect(scr.every((h) => h.finish == null)).toBe(true);
  });
  it('ikinci örnek sayfa da ayrıştırılır', () => {
    const r = parseResultsHtml(fx('tjk-results-20261007-3.html'), { date: '2026-10-07', hippodrome: 'İstanbul' });
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].top3.length).toBe(3);
    expect(r[0].distance).toBeGreaterThan(800);
  });
});

describe('TUR 13 kalıcı arşiv', () => {
  it('bitmiş gün yazılır, ikinci kez üzerine yazılmaz, yeniden okunur', () => {
    const dir = tmp();
    const races = parseResultsHtml(fx('tjk-results-20261010-8.html'), { date: '2026-10-10', hippodrome: 'Diyarbakır' });
    expect(saveArchiveDay('2026-10-10', 'Diyarbakır', 'tr_diy', races, { dir })).toBe('saved');
    const before = fs.readFileSync(path.join(dir, '2026-10-10', 'tr_diy.json'), 'utf8');
    expect(saveArchiveDay('2026-10-10', 'Diyarbakır', 'tr_diy', races.slice(0, 1), { dir })).toBe('exists');
    expect(fs.readFileSync(path.join(dir, '2026-10-10', 'tr_diy.json'), 'utf8')).toBe(before);
    expect(hasArchivedDay('2026-10-10', 'tr_diy', dir)).toBe(true);
    expect(readArchiveDay('2026-10-10', 'tr_diy', dir)!.races.length).toBe(races.length);
    expect(loadArchive(dir).length).toBe(races.length);
  });
  it('tamamlanmamış gün (derece yok) yazılmaz', () => {
    const dir = tmp();
    expect(isCompleteDay([])).toBe(false);
    expect(saveArchiveDay('2026-10-11', 'Adana', 'tr_ada', [{ date: '2026-10-11', hippodrome: 'Adana', hippodromeId: 'tr_ada', raceNo: 1, distance: 1200, top3: [], runners: [{ programNo: 1, name: 'A', atId: null, finish: null }] }], { dir })).toBe('incomplete');
    expect(hasArchivedDay('2026-10-11', 'tr_ada', dir)).toBe(false);
  });
});

describe('TUR 13 at geçmişi', () => {
  const mk = (date: string, raceNo: number, finish: number) => ({
    date, hippodrome: 'Adana', hippodromeId: 'tr_ada', raceNo, distance: 1400,
    top3: [{ position: 1, name: 'X', programNo: 1 }, { position: 2, name: 'Y', programNo: 2 }, { position: 3, name: 'Z', programNo: 3 }],
    runners: [{ programNo: 4, name: 'HEDEF AT', atId: '555', finish }, { programNo: 1, name: 'X', atId: '1', finish: 1 }],
  });
  const idx = buildArchiveIndex([mk('2026-10-01', 2, 4), mk('2026-10-03', 5, 2), mk('2026-09-20', 1, 7), mk('2026-09-25', 3, 1), mk('2026-09-10', 4, 3), mk('2026-09-01', 6, 5), mk('2026-10-05', 7, 6)]);
  it('son 5 koşu, yeniden eskiye, tüm alanlarla', () => {
    const h = horsePastRaces({ id: 'tjk_h_555', name: 'Hedef At' }, idx, []);
    expect(h.length).toBe(5);
    expect(h.map((x) => x.date)).toEqual(['2026-10-05', '2026-10-03', '2026-10-01', '2026-09-25', '2026-09-20']);
    expect(h[1]).toMatchObject({ hippodrome: 'Adana', raceNo: 5, distance: 1400, position: 2, source: 'archive' });
    expect(h[1].top3.map((t) => t.name)).toEqual(['X', 'Y', 'Z']);
  });
  it('ad eşleştirme tr-TR küçük harf ile (AtId yoksa)', () => {
    expect(horsePastRaces({ id: 'api_h_x', name: 'hedef at' }, idx, []).length).toBe(5);
  });
  it('aynı at+tarih: arşiv esas, çelişki loglanır', () => {
    const logs: string[] = [];
    const h = horsePastRaces({ id: 'tjk_h_555', name: 'HEDEF AT' }, idx, [
      { date: '20261003', finish: 5, distance: 1400, field: 8 }, // çelişki: derece
      { date: '20260815', finish: 2, distance: 1600, field: 9 }, // yalnızca runs.json
    ], { log: (m) => logs.push(m), limit: 10 });
    const d = h.find((x) => x.date === '2026-10-03')!;
    expect(d.position).toBe(2);
    expect(d.source).toBe('archive');
    expect(logs.length).toBe(1);
    expect(logs[0]).toContain('çelişki');
    expect(logs[0]).toContain('HEDEF AT');
    const old = h.find((x) => x.date === '2026-08-15')!;
    expect(old).toMatchObject({ source: 'runs', position: 2, hippodrome: null, raceNo: null });
  });
  it('aynı değerlerde çelişki loglanmaz', () => {
    const logs: string[] = [];
    horsePastRaces({ id: 'tjk_h_555', name: 'HEDEF AT' }, idx, [{ date: '20261003', finish: 2, distance: 1400 }], { log: (m) => logs.push(m) });
    expect(logs.length).toBe(0);
  });
});

describe('TUR 13 yapay softCalibrate geçmişi gösterilmez', () => {
  const horse: any = { id: 'tjk_h_9', name: 'YAPAY AT', history: [], preferredTrackType: 'Kum', condition: { fitness: 80 } };
  const calibrated = softCalibrateFromResults([horse], [{ horses: [{ horseName: 'YAPAY AT', finish: 1 }] }])[0] as any;
  it('softCalibrate kayıtları synthetic işaretli ve kalibrasyon hesabı korunur', () => {
    expect(calibrated.history.length).toBe(1);
    expect(calibrated.history[0].synthetic).toBe(true);
    expect(calibrated.condition.fitness).toBe(84);
  });
  it('form hesabı yapay kaydı kullanmaz', () => {
    expect(formRuns({ history: calibrated.history, lastSix: undefined } as any).source).toBe('none');
  });
  it('/data/horses: yapay kayıt history’den çıkar, gerçek kayıt yoksa pastRaces boş → "Geçmiş kaydı yok"', () => {
    const out = attachPastRaces([calibrated], buildArchiveIndex([]), () => [])[0];
    expect(out.history.length).toBe(0);
    expect(out.pastRaces).toEqual([]);
    expect(realPastRaces(out)).toEqual([]);
  });
});

describe('TUR 13 gece çekimi + TUR 11 429', () => {
  beforeEach(() => __resetTjkCooldownForTests());
  const night = () => new Date('2026-12-18T23:30:00Z'); // 02:30 TRT
  const day = () => new Date('2026-12-18T11:00:00Z'); // 14:00 TRT
  const mainHtml = fx('tjk-main-20261013.html');
  const cityHtml = fx('tjk-results-20261010-8.html');

  it('gece penceresi 01:00–06:00 TRT', () => {
    expect(trtHour(night())).toBe(2);
    expect(isNightWindowTRT(night())).toBe(true);
    expect(isNightWindowTRT(day())).toBe(false);
    expect(isNightWindowTRT(new Date('2026-12-18T21:59:00Z'))).toBe(false); // 00:59 TRT
    expect(isNightWindowTRT(new Date('2026-12-18T22:00:00Z'))).toBe(true); // 01:00 TRT
    expect(isNightWindowTRT(new Date('2026-12-19T03:00:00Z'))).toBe(false); // 06:00 TRT
  });
  it('kapalıysa, gündüzse veya 429 beklemesi varsa hiç istek atmaz', async () => {
    let calls = 0;
    const deps = { get: async () => { calls++; return ''; }, sleep: async () => {}, dir: tmp() };
    expect((await runNightArchiveRound({ enabled: false }, { ...deps, now: night })).status).toBe('disabled');
    expect((await runNightArchiveRound({ enabled: true }, { ...deps, now: day })).status).toBe('outside_night');
    noteTjkRateLimit(undefined, night().getTime());
    expect((await runNightArchiveRound({ enabled: true }, { ...deps, now: night })).status).toBe('cooldown');
    expect(calls).toBe(0);
  });
  it('gece tek tek, beklemeli çeker; arşivlenmiş gün yeniden çekilmez', async () => {
    const dir = tmp();
    const urls: string[] = []; const sleeps: number[] = [];
    const deps = { dir, now: night, sleep: async (ms: number) => { sleeps.push(ms); }, get: async (u: string) => { urls.push(u); return u.includes('/Sehir/') ? cityHtml : mainHtml; } };
    const r = await runNightArchiveRound({ enabled: true, backfillDays: 1, delayMs: 8000 }, deps);
    expect(r.status).toBe('done');
    expect(r.saved).toBeGreaterThan(0);
    expect(sleeps.every((s) => s >= 5000)).toBe(true);
    expect(sleeps.length).toBe(urls.length - 1);
    const n1 = urls.length;
    const r2 = await runNightArchiveRound({ enabled: true, backfillDays: 1 }, deps);
    expect(r2.saved).toBe(0);
    expect(r2.skippedExisting).toBe(r.saved);
    expect(urls.length - n1).toBe(1); // yalnızca günün hipodrom listesi
  });
  it('tur sırasında 429 gelirse tur hemen durur ve TUR 11 beklemesi başlar', async () => {
    let calls = 0;
    const deps = { dir: tmp(), now: night, sleep: async () => {}, get: async (u: string) => { calls++; if (calls >= 2) throw new TjkRateLimitError('429'); return mainHtml; } };
    const r = await runNightArchiveRound({ enabled: true, backfillDays: 5 }, deps);
    expect(r.status).toBe('stopped_429');
    expect(calls).toBe(2);
    expect(isTjkCoolingDown(night().getTime())).toBe(true);
    expect(tjkBackoffLevel()).toBe(1);
  });
});
