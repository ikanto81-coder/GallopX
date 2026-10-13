import { describe, it, expect } from 'vitest';
import { SwrCache } from './swr-cache';

const tick = () => new Promise((r) => setTimeout(r, 0));
describe('SwrCache', () => {
  it('coalesces concurrent misses into one load', async () => {
    let calls = 0; const c = new SwrCache<number>({ ttlMs: 1000, staleMs: 1000 });
    const loader = async () => { calls++; await tick(); return 7; };
    const r = await Promise.all([c.get('k', loader), c.get('k', loader), c.get('k', loader)]);
    expect(r).toEqual([7, 7, 7]); expect(calls).toBe(1);
  });
  it('serves fresh, then stale with one background refresh, then blocks when expired', async () => {
    let t = 0, n = 0; const c = new SwrCache<number>({ ttlMs: 100, staleMs: 100, now: () => t });
    const loader = async () => ++n;
    expect(await c.get('k', loader)).toBe(1);
    t = 50; expect(await c.get('k', loader)).toBe(1); expect(n).toBe(1);
    t = 150; expect(await c.get('k', loader)).toBe(1); await tick(); expect(n).toBe(2);
    t = 400; expect(await c.get('k', loader)).toBe(3);
  });
  it('keeps stale value when background refresh fails; per-value TTL', async () => {
    let t = 0; const c = new SwrCache<string>({ ttlMs: (v) => (v === 'demo' ? 10 : 100), staleMs: 1000, now: () => t });
    await c.get('k', async () => 'demo');
    t = 20; expect(await c.get('k', async () => { throw new Error('x'); })).toBe('demo');
    await tick(); expect(await c.get('k', async () => 'live')).toBe('demo');
    await tick(); expect(await c.get('k', async () => 'never')).toBe('live');
  });
});
