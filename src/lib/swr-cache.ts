/**
 * Tiny in-memory TTL cache with stale-while-revalidate + request coalescing.
 * - fresh (< ttlMs): served from memory
 * - stale (< ttlMs + staleMs): served immediately, one background refresh
 * - expired / missing: callers await ONE shared in-flight load
 */
export interface SwrOptions<T> {
  ttlMs: number | ((v: T) => number);
  staleMs: number;
  maxEntries?: number;
  now?: () => number;
}

interface Entry<T> { value: T; at: number; ttl: number }

export class SwrCache<T> {
  private entries = new Map<string, Entry<T>>();
  private inflight = new Map<string, Promise<T>>();
  constructor(private opts: SwrOptions<T>) {}

  private now() { return (this.opts.now || Date.now)(); }

  private load(key: string, loader: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key);
    if (existing) return existing;
    const p = (async () => {
      try {
        const value = await loader();
        const ttl = typeof this.opts.ttlMs === 'function' ? this.opts.ttlMs(value) : this.opts.ttlMs;
        this.entries.delete(key);
        this.entries.set(key, { value, at: this.now(), ttl });
        const max = this.opts.maxEntries ?? 50;
        while (this.entries.size > max) this.entries.delete(this.entries.keys().next().value as string);
        return value;
      } finally {
        this.inflight.delete(key);
      }
    })();
    this.inflight.set(key, p);
    return p;
  }

  async get(key: string, loader: () => Promise<T>): Promise<T> {
    const e = this.entries.get(key);
    if (e) {
      const age = this.now() - e.at;
      if (age < e.ttl) return e.value;
      if (age < e.ttl + this.opts.staleMs) {
        this.load(key, loader).catch(() => { /* keep stale on refresh failure */ });
        return e.value;
      }
    }
    return this.load(key, loader);
  }

  /** Force a refresh (prewarm); never throws. */
  refresh(key: string, loader: () => Promise<T>): Promise<void> {
    return this.load(key, loader).then(() => undefined, () => undefined);
  }

  peekAge(key: string): number | null {
    const e = this.entries.get(key);
    return e ? this.now() - e.at : null;
  }
}
