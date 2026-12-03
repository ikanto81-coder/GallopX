import { describe, it, expect } from 'vitest';
import { openSavedCoupon, selectionsOf, betTypeOf, raceHasFinished, lockedFollowingCount, multiLegLockReason, parseBetTypeFromText, horseNameGroupsFromTicket, matchHorseIds, normHorseName } from './saved-ticket';

const races = [
  { id: 'r1', datetime: '2026-12-03T12:00:00.000Z', name: '1. Koşu', hippodromeId: 'h', horseIds: ['a'] },
  { id: 'r2', datetime: '2026-12-03T12:30:00.000Z', name: '2. Koşu', hippodromeId: 'h', locked: true, horseIds: [] },
  { id: 'r3', datetime: '2026-12-03T13:00:00.000Z', name: '3. Koşu', hippodromeId: 'h', locked: true, horseIds: [] },
];

describe('openSavedCoupon', () => {
  it('loads a saved coupon onto the matching upcoming race', () => {
    const r = openSavedCoupon(
      { betType: 'ganyan', raceIds: ['r1'], selections: [['h1', 'h2']] },
      races,
      Date.parse('2026-12-03T11:00:00.000Z'),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.betType).toBe('ganyan');
      expect(r.selections).toEqual([['h1', 'h2']]);
      expect(r.finished).toBe(false);
      expect(r.message).toBeUndefined();
    }
  });

  it('infers ganyan/çifte from leg count when betType is missing', () => {
    expect(betTypeOf({ legs: [['a'], ['b']] })).toBe('cifte');
    expect(betTypeOf({ legs: [['a']] })).toBe('ganyan');
  });

  it('rejects a ticket whose race is no longer in the program', () => {
    const r = openSavedCoupon({ betType: 'ganyan', raceIds: ['gone'], selections: [['a']] }, races);
    expect(r).toEqual({ ok: false, message: 'Bu kuponun yarışı artık programda yok veya koşuldu; simülasyon açılamıyor.' });
  });

  it('rejects a ticket with no race or no selections', () => {
    expect(openSavedCoupon({ betType: 'ganyan', selections: [['gone-horse']] }, races).ok).toBe(false);
    expect(openSavedCoupon({ raceIds: ['r1'] }, races).ok).toBe(false);
  });

  it('marks a still-listed race as finished and does not pretend it is upcoming', () => {
    const r = openSavedCoupon(
      { betType: 'ikili', raceIds: ['r1'], legs: [['a', 'b']] },
      races,
      Date.parse('2026-12-03T12:05:00.000Z'),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.finished).toBe(true);
      expect(r.message).toMatch(/koşuldu/i);
    }
  });
});

describe('selectionsOf / raceHasFinished', () => {
  it('ignores display-only leg objects', () => {
    expect(selectionsOf({ legs: [{ leg: 1, horseName: 'A' }] as any })).toBeNull();
    expect(selectionsOf({ selections: [['x']] })).toEqual([['x']]);
  });
  it('detects a finished race by datetime', () => {
    expect(raceHasFinished('2026-12-03T10:00:00.000Z', Date.parse('2026-12-03T11:00:00.000Z'))).toBe(true);
    expect(raceHasFinished('2026-12-03T12:00:00.000Z', Date.parse('2026-12-03T11:00:00.000Z'))).toBe(false);
  });
});

describe('locked following races (guest/free program)', () => {
  it('counts later locked races so multi-leg types can explain the lock', () => {
    const s = lockedFollowingCount('r1', races);
    expect(s).toEqual({ openLegs: 1, lockedFollowing: 2, calendarFollowing: 2 });
    expect(multiLegLockReason(2, s.openLegs, s.lockedFollowing)).toMatch(/kilitli/i);
    expect(multiLegLockReason(1, s.openLegs, s.lockedFollowing)).toBeNull();
    expect(multiLegLockReason(6, 1, 2)).toBeNull(); // not enough even if unlocked
  });
});

describe('legacy saved-ticket parser (Nov 18–27 object legs and free text)', () => {
  const horses = [
    { id: 'h-bold', name: 'BOLD VOFİ' },
    { id: 'h-rebel', name: 'REBEL HOOF' },
    { id: 'h-red', name: 'RED WHITE BLACK' },
  ];
  const card = [
    { id: 'r1', datetime: '2026-12-03T12:00:00.000Z', name: '1. Koşu 14.30', hippodromeId: 'h', horseIds: ['h-bold', 'h-rebel', 'h-red'] },
    { id: 'r2', datetime: '2026-12-03T12:30:00.000Z', name: '2. Koşu 15.00', hippodromeId: 'h', horseIds: ['h-red'] },
  ];

  it('parses bet type labels from free text', () => {
    expect(parseBetTypeFromText("Ganyan · 1. Koşu 14.30 — ŞARTLI 3 — BOLD VOFİ")).toBe('ganyan');
    expect(parseBetTypeFromText("Çifte · 1. Koşu")).toBe('cifte');
    expect(parseBetTypeFromText("3'lü Ganyan")).toBe('g3');
    expect(parseBetTypeFromText("6'lı Ganyan (Altılı)")).toBe('g6');
    expect(parseBetTypeFromText('Sıralı İkili')).toBe('sirali_ikili');
    expect(parseBetTypeFromText('')).toBeNull();
  });

  it('reads horse names from legacy {leg,label,horseName} legs', () => {
    expect(horseNameGroupsFromTicket({
      legs: [{ leg: 1, label: '1. Ayak', horseName: 'BOLD VOFİ' }, { leg: 2, label: '2. Ayak', horseName: 'REBEL HOOF' }],
    })).toEqual([['BOLD VOFİ'], ['REBEL HOOF']]);
    expect(horseNameGroupsFromTicket({ raceLabel: "Ganyan · 1. Koşu 14.30 — ŞARTLI 3 — BOLD VOFİ" })).toEqual([['BOLD VOFİ']]);
  });

  it('matches horse names on the day’s program (Turkish case)', () => {
    expect(normHorseName('bold vofi')).toBe('BOLD VOFİ');
    expect(matchHorseIds(['bold vofİ'], horses)).toEqual(['h-bold']);
  });

  it('backfills ganyan + horse id when the race is still on the card', () => {
    const r = openSavedCoupon(
      { legs: [{ leg: 1, label: '1. Ayak', horseName: 'BOLD VOFİ' }] as any },
      card,
      Date.parse('2026-12-03T11:00:00.000Z'),
      horses,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.betType).toBe('ganyan');
      expect(r.selections).toEqual([['h-bold']]);
      expect(r.raceId).toBe('r1');
      expect(r.finished).toBe(false);
    }
  });

  it('backfills çifte from two named legs when both horses are on consecutive races', () => {
    const r = openSavedCoupon(
      { legs: [{ leg: 1, label: '1. Ayak', horseName: 'BOLD VOFİ' }, { leg: 2, label: '2. Ayak', horseName: 'RED WHITE BLACK' }] as any },
      card,
      Date.parse('2026-12-03T11:00:00.000Z'),
      horses,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.betType).toBe('cifte');
      expect(r.selections[0]).toEqual(['h-bold']);
      expect(r.raceIds[0]).toBe('r1');
    }
  });

  it('uses the finished/missing message when names parse but the race is not on today’s card', () => {
    const r = openSavedCoupon(
      { legs: [{ leg: 1, label: '1. Ayak', horseName: 'ESKI AT' }] as any, raceLabel: "Ganyan · 1. Koşu — ESKI AT" },
      card,
      Date.parse('2026-12-03T11:00:00.000Z'),
      horses,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/programda yok veya koşuldu/i);
  });

  it('keeps the missing warning when the record has no type and no names', () => {
    const r = openSavedCoupon({ cost: 2, odds: 3 }, card);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/eksik/i);
  });

  it('parses free-text “Ganyan · 1. Koşu … — AT ADI” and opens when the horse is on the card', () => {
    const r = openSavedCoupon(
      { raceLabel: "Ganyan · 1. Koşu 14.30 — ŞARTLI 3 — BOLD VOFİ" },
      card,
      Date.parse('2026-12-03T11:00:00.000Z'),
      horses,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.betType).toBe('ganyan');
      expect(r.selections).toEqual([['h-bold']]);
    }
  });

  it('marks a backfilled ticket finished when the race start has passed', () => {
    const r = openSavedCoupon(
      { legs: [{ leg: 1, horseName: 'BOLD VOFİ' }] as any },
      card,
      Date.parse('2026-12-03T12:05:00.000Z'),
      horses,
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.finished).toBe(true);
      expect(r.message).toMatch(/koşuldu/i);
    }
  });
});
