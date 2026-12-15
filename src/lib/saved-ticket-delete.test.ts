import { describe, expect, it, vi } from 'vitest';
import { deleteSavedTicket, isSameCoupon, type SavedTicket } from './saved-ticket';

const base = (over: Partial<SavedTicket>): SavedTicket => ({ betType: 'plase_ikili', selections: [['a', 'b']], createdAt: '2026-12-03T10:00:00.000Z', ...over });

describe('deleteSavedTicket', () => {
  it('removes a cloud coupon from the cloud and from this device', async () => {
    const cloud = vi.fn(async () => {}); const local = vi.fn();
    const t = base({ id: 'abc123' });
    const r = await deleteSavedTicket(t, [t], { signedIn: true, deleteCloud: cloud, deleteLocal: local });
    expect(r).toEqual({ ok: true, removedIds: ['abc123'] });
    expect(cloud).toHaveBeenCalledWith('abc123');
    expect(local).toHaveBeenCalledWith('abc123');
  });
  it('a local-only coupon never touches the cloud (works for guests)', async () => {
    const cloud = vi.fn(); const local = vi.fn();
    const t = base({ id: 'local-1' });
    const r = await deleteSavedTicket(t, [t], { signedIn: false, deleteCloud: cloud, deleteLocal: local });
    expect(r.ok).toBe(true); expect(cloud).not.toHaveBeenCalled(); expect(local).toHaveBeenCalledWith('local-1');
  });
  it('also removes the duplicate copy (older versions saved local + cloud under different ids)', async () => {
    const cloud = vi.fn(async () => {}); const local = vi.fn();
    const a = base({ id: 'local-1', createdAt: '2026-12-03T10:00:00.000Z' });
    const b = base({ id: 'cloudX', createdAt: { seconds: Date.parse('2026-12-03T10:00:03.000Z') / 1000 } });
    const other = base({ id: 'other', betType: 'ganyan', selections: [['z']] });
    const r = await deleteSavedTicket(a, [a, b, other], { signedIn: true, deleteCloud: cloud, deleteLocal: local });
    expect(r).toEqual({ ok: true, removedIds: ['local-1', 'cloudX'] });
    expect(cloud).toHaveBeenCalledTimes(1); expect(cloud).toHaveBeenCalledWith('cloudX');
    expect(local).not.toHaveBeenCalledWith('other');
  });
  it('does not delete a different coupon with the same horses saved much later', () => {
    expect(isSameCoupon(base({ id: '1' }), base({ id: '2', createdAt: '2026-12-03T12:00:00.000Z' }))).toBe(false);
  });
  it('if the cloud delete fails nothing is removed locally (so it cannot silently come back)', async () => {
    const local = vi.fn();
    const t = base({ id: 'abc123' });
    const r = await deleteSavedTicket(t, [t], { signedIn: true, deleteCloud: async () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }); }, deleteLocal: local });
    expect(r).toEqual({ ok: false, error: 'permission-denied' });
    expect(local).not.toHaveBeenCalled();
  });
  it('a cloud coupon cannot be deleted while signed out', async () => {
    const t = base({ id: 'abc123' });
    const r = await deleteSavedTicket(t, [t], { signedIn: false, deleteCloud: vi.fn(), deleteLocal: vi.fn() });
    expect(r).toEqual({ ok: false, error: 'not_signed_in' });
  });
});

describe('deleted coupon does not come back after a refresh (in-memory cloud + localStorage)', () => {
  // Mirrors MyTickets: after a reload the list is merge(cloud query result, localStorage).
  const merge = (remote: SavedTicket[], local: SavedTicket[]) => {
    const seen = new Set<string>(); const out: SavedTicket[] = [];
    for (const row of [...local, ...remote]) { const k = row.id || JSON.stringify([row.betType, row.raceIds, row.selections, row.createdAt]); if (seen.has(k)) continue; seen.add(k); out.push(row); }
    return out;
  };
  const mk = () => {
    const cloud = new Map<string, SavedTicket>(); let local: SavedTicket[] = [];
    const a = base({ id: 'cloudA', selections: [['a']], betType: 'ganyan' });
    const b = base({ id: 'cloudB', selections: [['b', 'c']] });
    const l = base({ id: 'local-1', selections: [['z']], betType: 'ganyan', createdAt: '2026-11-01T00:00:00.000Z' });
    cloud.set('cloudA', a); cloud.set('cloudB', b); local = [l];
    return { cloud, get local() { return local; }, set local(v) { local = v; }, a, b, l };
  };
  it('cloud coupon: gone from cloud + local after delete and after reload', async () => {
    const s = mk(); s.local = [s.a, s.l]; // a also cached on this device
    const list = merge([...s.cloud.values()], s.local);
    const r = await deleteSavedTicket(s.a, list, { signedIn: true, deleteCloud: async (id) => { s.cloud.delete(id); }, deleteLocal: (id) => { s.local = s.local.filter((x) => x.id !== id); } });
    expect(r.ok).toBe(true);
    const reloaded = merge([...s.cloud.values()], s.local);
    expect(reloaded.map((x) => x.id).sort()).toEqual(['cloudB', 'local-1']);
  });
  it('local-only coupon (guest or signed-in): never in cloud, gone after reload', async () => {
    const s = mk();
    const list = merge([...s.cloud.values()], s.local);
    const r = await deleteSavedTicket(s.l, list, { signedIn: true, deleteCloud: async (id) => { s.cloud.delete(id); }, deleteLocal: (id) => { s.local = s.local.filter((x) => x.id !== id); } });
    expect(r.ok).toBe(true);
    expect(merge([...s.cloud.values()], s.local).map((x) => x.id).sort()).toEqual(['cloudA', 'cloudB']);
  });
  it('cloud failure: coupon stays everywhere (no half-delete) and the user gets an error', async () => {
    const s = mk();
    const list = merge([...s.cloud.values()], s.local);
    const r = await deleteSavedTicket(s.b, list, { signedIn: true, deleteCloud: async () => { throw new Error('offline'); }, deleteLocal: (id) => { s.local = s.local.filter((x) => x.id !== id); } });
    expect(r.ok).toBe(false);
    expect(merge([...s.cloud.values()], s.local).map((x) => x.id).sort()).toEqual(['cloudA', 'cloudB', 'local-1']);
  });
});
