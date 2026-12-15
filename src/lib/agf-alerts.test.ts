import { describe, it, expect } from 'vitest';
import { isSignificantDrop, evaluateAlerts, addFavorite, mergeAlerts, MAX_FAVORITES, alertMessageTr } from './agf-alerts';

const snap = { date: '2026-10-13', races: [{ raceId: 'r1', horses: [{ id: 'h1', name: 'A', agf: 20 }, { id: 'h2', name: 'B', agf: 2 }, { id: 'h3', name: 'C', agf: 10 }, { id: 'h4', name: 'D', agf: 8 }] }] };
const cur = (h1: number, extra: any = {}) => ({
  races: [{ id: 'r1', name: '1. Koşu', datetime: '2026-10-13T12:00:00.000Z' }],
  horses: [{ id: 'h1', name: 'A', agf: h1 }, { id: 'h2', name: 'B', agf: 0.5 }, { id: 'h3', name: 'C', agf: 7.5 }, { id: 'h4', name: 'D', agf: 8, ...extra }],
});
const fav = (horseId: string) => ({ horseId, raceId: 'r1', date: '2026-10-13', addedAt: '' });
const before = new Date('2026-10-13T10:00:00Z');

describe('threshold', () => {
  it('needs morning ≥3, abs ≥2 pts and rel ≥30%', () => {
    expect(isSignificantDrop(20, 14)).toMatchObject({ abs: 6 });   // 30%
    expect(isSignificantDrop(20, 14.5)).toBeNull();                // 27.5%
    expect(isSignificantDrop(2, 0.5)).toBeNull();                  // long shot ignored
    expect(isSignificantDrop(10, 7.5)).toBeNull();                 // 25%
    expect(isSignificantDrop(6, 4.1)).toBeNull();                  // abs 1.9
    expect(isSignificantDrop(20, 25)).toBeNull();                  // rise
    expect(isSignificantDrop(null, 3)).toBeNull();
  });
});

describe('evaluateAlerts', () => {
  it('alerts once per horse/race/day, only before start', () => {
    const doc = { favorites: [fav('h1'), fav('h2'), fav('h3')], alerts: [] };
    const a = evaluateAlerts(doc, snap, cur(12), before);
    expect(a.map((x) => x.horseId)).toEqual(['h1']);
    expect(a[0]).toMatchObject({ kind: 'agf_drop', morningAgf: 20, currentAgf: 12, relDrop: 0.4 });
    expect(alertMessageTr(a[0])).toMatch(/Piyasa sinyalidir.*garanti değildir/);
    const again = evaluateAlerts(mergeAlerts(doc, a), snap, cur(8), before);
    expect(again).toEqual([]);
    expect(evaluateAlerts(doc, snap, cur(12), new Date('2026-10-13T12:01:00Z'))).toEqual([]);
  });
  it('scratched favourite → scratched notice', () => {
    const a = evaluateAlerts({ favorites: [fav('h4')], alerts: [] }, snap, cur(20, { scratched: true }), before);
    expect(a.map((x) => x.kind)).toEqual(['scratched']);
  });
  it('ignores favourites from other days / no snapshot', () => {
    expect(evaluateAlerts({ favorites: [{ ...fav('h1'), date: '2026-10-12' }], alerts: [] }, snap, cur(5), before)).toEqual([]);
    expect(evaluateAlerts({ favorites: [fav('h1')], alerts: [] }, null, cur(5), before)).toEqual([]);
  });
});

describe('favourites', () => {
  it('dedupes, drops old days, caps at MAX_FAVORITES', () => {
    let doc: any = { favorites: [{ ...fav('old'), date: '2026-10-12' }], alerts: [] };
    doc = addFavorite(doc, fav('h1'));
    doc = addFavorite(doc, fav('h1'));
    expect(doc.favorites.map((f: any) => f.horseId)).toEqual(['h1']);
    for (let i = 0; i < MAX_FAVORITES - 1; i++) doc = addFavorite(doc, fav('x' + i));
    expect(addFavorite(doc, fav('one-more'))).toBe('limit');
  });
});
