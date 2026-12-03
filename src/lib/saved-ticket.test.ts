import { describe, it, expect } from 'vitest';
import { openSavedCoupon, selectionsOf, betTypeOf, raceHasFinished, lockedFollowingCount, multiLegLockReason } from './saved-ticket';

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
    expect(openSavedCoupon({ betType: 'ganyan', selections: [['a']] }, races).ok).toBe(false);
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
