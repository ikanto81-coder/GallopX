import { describe, it, expect } from 'vitest';
import {
  createCouponSimGuard,
  buildCouponSimKey,
  legsFingerprint,
  clampCouponSims,
  yieldToEventLoop,
  CouponSimBusyError,
  MIN_COUPON_SIMS,
  MAX_COUPON_SIMS,
} from './coupon-sim-guard';
import {
  simulateCoupon,
  optimizeForTarget,
  topVirtualCoupons,
  SINGLE_RACE_BETS,
  type Leg,
} from './coupon-prob';
import { raceInsights } from '../utils/premiumInsights';

function makeLeg(n = 10, shift = 0): Leg {
  const raw = Array.from({ length: n }, (_, i) => 1 / (i + 1.5 + shift * 0.1));
  const sum = raw.reduce((a, b) => a + b, 0);
  return {
    ids: Array.from({ length: n }, (_, i) => `h${i + 1}`),
    probs: raw.map((v) => v / sum),
  };
}

describe('GallopX TUR 8 — determinism & coupon simulation guard', () => {
  it('produces identical predictions on repeated calls for the same race', () => {
    const horses = Array.from({ length: 10 }, (_, i) => ({
      id: `h${i + 1}`,
      name: `AT ${i + 1}`,
      jockey: 'H. Karataş',
      weight: 56 + (i % 4),
      agf: Math.max(1, 24 - i * 2),
      liveOdds: 2.0 + i * 1.5,
      lastSix: '123451',
    }));
    const first = raceInsights(horses, { trackType: 'Çim', distance: 1600 });
    const second = raceInsights(horses, { trackType: 'Çim', distance: 1600 });
    expect(second).toEqual(first);
  });

  it('produces identical coupon simulation outputs with fixed seed', () => {
    const leg = makeLeg(12);
    const sim1 = simulateCoupon({ betType: 'ganyan', sel: [['h1', 'h2']] }, [leg], 5000, 20261013);
    const sim2 = simulateCoupon({ betType: 'ganyan', sel: [['h1', 'h2']] }, [leg], 5000, 20261013);
    expect(sim2).toEqual(sim1);

    const top1 = topVirtualCoupons(leg, 'sirali_ikili', 5, 5000, 20261013);
    const top2 = topVirtualCoupons(leg, 'sirali_ikili', 5, 5000, 20261013);
    expect(top2).toEqual(top1);

    const opt1 = optimizeForTarget('ganyan', [leg], 0.5, { maxCostTL: 20000 });
    const opt2 = optimizeForTarget('ganyan', [leg], 0.5, { maxCostTL: 20000 });
    expect(opt2).toEqual(opt1);
  });

  it('clamps simulation counts safely to [MIN_COUPON_SIMS, MAX_COUPON_SIMS]', () => {
    expect(clampCouponSims(500)).toBe(MIN_COUPON_SIMS);
    expect(clampCouponSims(5000)).toBe(5000);
    expect(clampCouponSims(50000)).toBe(MAX_COUPON_SIMS);
    expect(clampCouponSims(5_000_000)).toBe(MAX_COUPON_SIMS);
    expect(clampCouponSims(Number.NaN)).toBe(MIN_COUPON_SIMS);
  });

  it('caches results within TTL, invalidates on TTL expiry or probability change', async () => {
    let clock = 1000;
    const guard = createCouponSimGuard({ ttlMs: 10_000, maxEntries: 10, now: () => clock });
    const legA = makeLeg(8, 0);
    const legB = makeLeg(8, 1);
    const keyA = buildCouponSimKey('prob', { legs: legsFingerprint([legA]) });
    const keyB = buildCouponSimKey('prob', { legs: legsFingerprint([legB]) });
    expect(keyA).not.toBe(keyB);

    let runs = 0;
    const r1 = await guard.run(keyA, () => {
      runs++;
      return simulateCoupon({ betType: 'ganyan', sel: [['h1']] }, [legA], 2000, 20261013);
    });
    const r2 = await guard.run(keyA, () => {
      runs++;
      return simulateCoupon({ betType: 'ganyan', sel: [['h1']] }, [legA], 2000, 20261013);
    });
    expect(r2).toEqual(r1);
    expect(runs).toBe(1);
    expect(guard.getStats().hits).toBe(1);

    clock += 10_001;
    await guard.run(keyA, () => {
      runs++;
      return simulateCoupon({ betType: 'ganyan', sel: [['h1']] }, [legA], 2000, 20261013);
    });
    expect(runs).toBe(2);
  });

  it('deduplicates 5 concurrent identical requests (singleflight)', async () => {
    const guard = createCouponSimGuard({ maxConcurrent: 2, maxQueue: 10 });
    const leg = makeLeg(12);
    const key = buildCouponSimKey('top', { leg: legsFingerprint([leg]), sims: 5000 });
    let runs = 0;

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        guard.run(key, async () => {
          runs++;
          await yieldToEventLoop();
          return topVirtualCoupons(leg, 'ganyan', 5, 5000, 20261013);
        }),
      ),
    );

    expect(runs).toBe(1);
    expect(guard.getStats().deduped).toBe(4);
    for (const r of results) expect(r).toEqual(results[0]);
  });

  it('limits concurrency and rejects with 503 CouponSimBusyError when queue is full', async () => {
    const guard = createCouponSimGuard({ maxConcurrent: 2, maxQueue: 1 });
    let peak = 0;
    let active = 0;
    const resolvers: Array<() => void> = [];

    const makeJob = (id: string) =>
      guard.run(id, async () => {
        active++;
        if (active > peak) peak = active;
        await new Promise<void>((res) => resolvers.push(res));
        active--;
        return id;
      });

    const p1 = makeJob('k1');
    const p2 = makeJob('k2');
    const p3 = makeJob('k3'); // queued (queue size = 1)
    await expect(makeJob('k4')).rejects.toBeInstanceOf(CouponSimBusyError);
    expect(guard.getStats().rejected).toBe(1);

    // Wait a tick so p1 & p2 enter compute
    await new Promise((r) => setTimeout(r, 10));
    expect(peak).toBeLessThanOrEqual(2);

    while (resolvers.length) resolvers.shift()!();
    await new Promise((r) => setTimeout(r, 10));
    while (resolvers.length) resolvers.shift()!();

    expect(await Promise.all([p1, p2, p3])).toEqual(['k1', 'k2', 'k3']);
    expect(peak).toBe(2);
  });

  it('yielded multi-bet topVirtualCoupons matches synchronous result bit-for-bit', async () => {
    const guard = createCouponSimGuard();
    const leg = makeLeg(12);
    const syncLists = SINGLE_RACE_BETS.map((b) => topVirtualCoupons(leg, b, 5, 5000, 20261013));
    const guardedLists = await guard.run('equiv', async () => {
      const out = [];
      for (let i = 0; i < SINGLE_RACE_BETS.length; i++) {
        if (i > 0) await yieldToEventLoop();
        out.push(topVirtualCoupons(leg, SINGLE_RACE_BETS[i], 5, 5000, 20261013));
      }
      return out;
    });
    expect(guardedLists).toEqual(syncLists);
  });
});
