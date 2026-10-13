import { describe, it, expect } from 'vitest';
import {
  scoreField,
  legWinPercent,
  ticketWinPercent,
  formatWinPercent,
  estimateCouponWinPercent,
  harvilleOrderedPercent,
  harvilleUnorderedPercent,
  roundPercentsTo100,
  type SimHorseInput,
} from './simulationEngine';
import fx from './__fixtures__/daily-program-2026-10-13.json';

const H = new Map<string, SimHorseInput>((fx as any).horses.map((h: any) => [h.id, h]));
const race = (i: number): SimHorseInput[] => (fx as any).races[i].horseIds.map((id: string) => H.get(id)!);
const sumProb = (f: ReturnType<typeof scoreField>) => f.reduce((a, s) => a + s.winProb, 0);
const sumPct = (f: ReturnType<typeof scoreField>) => Math.round(f.reduce((a, s) => a + s.winPercent, 0) * 10) / 10;

describe('scoreField normalizasyon (gerçek 13.10.2026 TJK programı)', () => {
  it('her koşuda olasılık toplamı 1, gösterim toplamı tam 100.0, değerler [0,100]', () => {
    (fx as any).races.forEach((_: unknown, i: number) => {
      const f = scoreField(race(i));
      expect(sumProb(f)).toBeCloseTo(1, 9);
      expect(sumPct(f)).toBe(100);
      f.forEach((s) => {
        expect(Number.isFinite(s.winPercent)).toBe(true);
        expect(s.winPercent).toBeGreaterThanOrEqual(0);
        expect(s.winPercent).toBeLessThanOrEqual(100);
      });
    });
  });

  it('AGF ile tutarlı: AGF sıralamasında favori en yüksek olasılığı alır', () => {
    const r = race(0);
    const f = scoreField(r);
    const agfFav = [...r].sort((a, b) => (b.agf ?? 0) - (a.agf ?? 0))[0];
    expect(f[0].horseId).toBe(agfFav.id);
  });

  it('BUG: AGF bazı atlarda eksikse AGF favorisi şişmez, eksik at çökmez', () => {
    const r = race(0).map((h, i) => (i < 5 ? { ...h, agf: undefined } : h));
    const f = scoreField(r);
    const byName = new Map(f.map((s) => [s.horseName, s.winPercent]));
    // Eski motor: KOCAEFE 61.4, KAYALARIN ŞAHI 4.5 (AGF %19 at)
    expect(byName.get('KOCAEFE')!).toBeLessThan(50);
    expect(byName.get('KAYALARIN ŞAHI')!).toBeGreaterThan(8);
    expect(sumPct(f)).toBe(100);
  });

  it('koşmaz atlar alandan çıkar ve kalanlar yeniden 100e normalize olur', () => {
    const r = race(0).map((h, i) => (i === 0 ? { ...h, scratched: true } : h));
    const f = scoreField(r);
    const s = f.find((x) => x.horseId === r[0].id)!;
    expect(s.scratched).toBe(true);
    expect(s.winProb).toBe(0);
    expect(s.winPercent).toBe(0);
    expect(sumProb(f)).toBeCloseTo(1, 9);
  });

  it('NaN girdiler alanı zehirlemez', () => {
    const r = race(0).map((h, i) =>
      i === 0 ? { ...h, agf: NaN, weight: NaN, liveOdds: NaN, condition: { fitness: NaN } } : h,
    );
    const f = scoreField(r);
    f.forEach((s) => expect(Number.isFinite(s.winPercent)).toBe(true));
    expect(sumPct(f)).toBe(100);
  });

  it('kenar durumlar: boş alan, tek at, tümü koşmaz, AGF yok', () => {
    expect(scoreField([])).toEqual([]);
    expect(scoreField([race(0)[0]])[0].winPercent).toBe(100);
    expect(scoreField(race(0).map((h) => ({ ...h, scratched: true }))).every((s) => s.winPercent === 0)).toBe(true);
    const noAgf = scoreField(race(0).map((h) => ({ ...h, agf: undefined })));
    expect(sumPct(noAgf)).toBe(100);
  });
});

describe('roundPercentsTo100', () => {
  it('toplam tam 100, negatif yok', () => {
    const r = roundPercentsTo100([1, 1, 1]);
    expect(r.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 9);
    expect(r.every((x) => x >= 0)).toBe(true);
    expect(roundPercentsTo100([0, 0])).toEqual([0, 0]);
  });
});

describe('kombinasyonlar', () => {
  it('bacak: seçilenlerin olasılık toplamı, tekrar eden id bir kez sayılır, tavan 100', () => {
    const f = scoreField(race(0));
    const p = legWinPercent([f[0].horseId, f[1].horseId], f);
    expect(p).toBeCloseTo((f[0].winProb + f[1].winProb) * 100, 9);
    expect(legWinPercent([f[0].horseId, f[0].horseId], f)).toBeCloseTo(f[0].winProb * 100, 9);
    expect(legWinPercent(f.map((s) => s.horseId), f)).toBeCloseTo(100, 6);
    expect(legWinPercent(['yok'], f)).toBe(0);
  });

  it('çok bacak = çarpım; %0 bacak kuponu %0 yapar (eskiden yok sayılıyordu)', () => {
    expect(ticketWinPercent([50, 50])).toBeCloseTo(25, 9);
    expect(ticketWinPercent([50, 0])).toBe(0);
    expect(ticketWinPercent([NaN, 50])).toBe(0);
    expect(ticketWinPercent([150])).toBe(100);
    expect(ticketWinPercent([])).toBe(0);
  });

  it('BUG: 6 bacağın her biri AYRI koşu; AI favorileriyle 6lı makul ve >0', () => {
    const legs = [0, 1, 2, 3, 4, 5].map((i) => {
      const f = scoreField(race(i));
      return { selectedIds: [f[0].horseId], horses: race(i) };
    });
    const est = estimateCouponWinPercent(legs);
    const expected = est.fieldScores.reduce((a, f) => a * f[0].winProb, 1) * 100;
    expect(est.winPercent).toBeCloseTo(expected, 9);
    expect(est.winPercent).toBeGreaterThan(0.01);
    expect(est.winPercent).toBeLessThan(5);
  });

  it('çifte: iki ayrı koşu', () => {
    const est = estimateCouponWinPercent([
      { selectedIds: [race(0)[0].id], horses: race(0) },
      { selectedIds: [race(1)[0].id], horses: race(1) },
    ]);
    expect(est.legPercents).toHaveLength(2);
    expect(est.winPercent).toBeCloseTo((est.legPercents[0] * est.legPercents[1]) / 100, 9);
  });

  it('Harville sıralı: P(a,b)=pa*pb/(1-pa); tüm sıralı ikililer toplamı 100', () => {
    const f = scoreField(race(2));
    const [a, b] = f;
    expect(harvilleOrderedPercent([a.horseId, b.horseId], f)).toBeCloseTo(a.winProb * (b.winProb / (1 - a.winProb)) * 100, 9);
    let tot = 0;
    for (const x of f) for (const y of f) if (x !== y) tot += harvilleOrderedPercent([x.horseId, y.horseId], f);
    expect(tot).toBeCloseTo(100, 6);
    expect(harvilleOrderedPercent([a.horseId, a.horseId], f)).toBe(0);
    expect(harvilleUnorderedPercent([a.horseId, b.horseId], f)).toBeCloseTo(
      harvilleOrderedPercent([a.horseId, b.horseId], f) + harvilleOrderedPercent([b.horseId, a.horseId], f), 9);
    const tri = harvilleOrderedPercent(f.slice(0, 3).map((s) => s.horseId), f);
    expect(tri).toBeGreaterThan(0);
    expect(tri).toBeLessThan(harvilleOrderedPercent(f.slice(0, 2).map((s) => s.horseId), f));
  });
});

describe('formatWinPercent', () => {
  it('tutarlı gösterim', () => {
    expect(formatWinPercent(38.123)).toBe('38.1');
    expect(formatWinPercent(0.5)).toBe('0.50');
    expect(formatWinPercent(0.00003)).toBe('<0.01');
    expect(formatWinPercent(NaN)).toBe('0');
    expect(formatWinPercent(-3)).toBe('0');
    expect(formatWinPercent(250)).toBe('100');
  });
});
