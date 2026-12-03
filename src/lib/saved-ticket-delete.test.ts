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
