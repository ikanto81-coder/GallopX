// Coupon Monte Carlo simulation guard: deterministic result cache (TTL + bounded LRU),
// in-flight deduplication (singleflight), simulation count cap, concurrency limiter,
// and event-loop yielding. Pure wrapper: never alters model weights, RNG seeds, or math.

import { createHash } from 'node:crypto';
import type { Leg } from './coupon-prob.js';

export const MIN_COUPON_SIMS = 1000;
export const MAX_COUPON_SIMS = 50000;
export const DEFAULT_COUPON_SIM_TTL_MS = 120_000;
export const DEFAULT_COUPON_SIM_MAX_ENTRIES = 200;
export const DEFAULT_COUPON_SIM_MAX_CONCURRENT = 2;
export const DEFAULT_COUPON_SIM_MAX_QUEUE = 20;

export function clampCouponSims(sims: number, max = MAX_COUPON_SIMS): number {
  const n = Number.isFinite(sims) ? Math.floor(sims) : MIN_COUPON_SIMS;
  return Math.max(MIN_COUPON_SIMS, Math.min(max, n));
}

export class CouponSimBusyError extends Error {
  readonly status = 503;
  readonly code = 'simulation_busy';
  constructor(message = 'Simülasyon kuyruğu dolu, lütfen birkaç saniye sonra tekrar deneyin.') {
    super(message);
    this.name = 'CouponSimBusyError';
  }
}

export function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/** Deterministic cache key over simulation inputs including exact leg horse IDs & probabilities. */
export function buildCouponSimKey(kind: string, payload: unknown): string {
  const raw = JSON.stringify({ kind, payload });
  return `${kind}:${createHash('sha256').update(raw).digest('hex').slice(0, 32)}`;
}

/** Compact canonical form of legs so any probability or runner change produces a fresh cache key. */
export function legsFingerprint(legs: Leg[]): { ids: string[]; probs: number[] }[] {
  return legs.map((l) => ({
    ids: l.ids,
    probs: l.probs.map((p) => (Number.isFinite(p) ? +p.toFixed(8) : 0)),
  }));
}

export interface CouponSimGuardOptions {
  ttlMs?: number;
  maxEntries?: number;
  maxConcurrent?: number;
  maxQueue?: number;
  now?: () => number;
}

export interface CouponSimGuardStats {
  hits: number;
  misses: number;
  deduped: number;
  rejected: number;
  active: number;
  queued: number;
  cacheSize: number;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export function createCouponSimGuard(opts: CouponSimGuardOptions = {}) {
  const ttlMs = opts.ttlMs ?? DEFAULT_COUPON_SIM_TTL_MS;
  const maxEntries = opts.maxEntries ?? DEFAULT_COUPON_SIM_MAX_ENTRIES;
  const maxConcurrent = Math.max(1, opts.maxConcurrent ?? DEFAULT_COUPON_SIM_MAX_CONCURRENT);
  const maxQueue = Math.max(0, opts.maxQueue ?? DEFAULT_COUPON_SIM_MAX_QUEUE);
  const now = opts.now ?? (() => Date.now());

  const cache = new Map<string, CacheEntry<unknown>>();
  const inFlight = new Map<string, Promise<unknown>>();
  const queue: Array<() => void> = [];
  let active = 0;

  let hits = 0;
  let misses = 0;
  let deduped = 0;
  let rejected = 0;

  function pruneExpired(t: number) {
    for (const [k, entry] of cache) {
      if (entry.expiresAt <= t) cache.delete(k);
    }
  }

  function getCached<T>(key: string): T | undefined {
    const entry = cache.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now()) {
      cache.delete(key);
      return undefined;
    }
    // Refresh LRU order
    cache.delete(key);
    cache.set(key, entry);
    return entry.value as T;
  }

  function setCached<T>(key: string, value: T) {
    const t = now();
    if (cache.size >= maxEntries) {
      pruneExpired(t);
    }
    while (cache.size >= maxEntries) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
    cache.set(key, { value, expiresAt: t + ttlMs });
  }

  async function acquireSlot(): Promise<void> {
    if (active < maxConcurrent) {
      active++;
      return;
    }
    if (queue.length >= maxQueue) {
      rejected++;
      throw new CouponSimBusyError();
    }
    await new Promise<void>((resolve) => {
      queue.push(resolve);
    });
    active++;
    await yieldToEventLoop();
  }

  function releaseSlot() {
    active = Math.max(0, active - 1);
    const next = queue.shift();
    if (next) next();
  }

  function run<T>(key: string, compute: () => Promise<T> | T): Promise<T> {
    const cached = getCached<T>(key);
    if (cached !== undefined) {
      hits++;
      return Promise.resolve(cached);
    }

    const pending = inFlight.get(key);
    if (pending) {
      deduped++;
      return pending as Promise<T>;
    }

    misses++;
    const p = (async () => {
      await acquireSlot();
      try {
        // Yield once before heavy synchronous work so queued/other HTTP requests are not starved
        await yieldToEventLoop();
        const result = await compute();
        setCached(key, result);
        return result;
      } finally {
        releaseSlot();
      }
    })();

    inFlight.set(key, p);
    p.finally(() => {
      if (inFlight.get(key) === p) inFlight.delete(key);
    }).catch(() => {});

    return p;
  }

  function getStats(): CouponSimGuardStats {
    return {
      hits,
      misses,
      deduped,
      rejected,
      active,
      queued: queue.length,
      cacheSize: cache.size,
    };
  }

  function clear() {
    cache.clear();
    inFlight.clear();
    hits = 0;
    misses = 0;
    deduped = 0;
    rejected = 0;
  }

  return { run, getStats, clear };
}
