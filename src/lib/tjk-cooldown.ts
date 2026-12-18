/**
 * TUR 11: TJK 429 circuit breaker (shared by the program scraper, results scraper and daily-program cache).
 *
 * - Any HTTP 429 from TJK raises TjkRateLimitError (optionally carrying Retry-After) and the current scrape
 *   round stops immediately.
 * - Backoff steps: 5 → 15 → 30 → 60 minutes (capped at 60).
 * - Retry-After formula: cooldownMs = min(max(stepMs, retryAfterMs), 6 h) when Retry-After is valid (> 0),
 *   otherwise stepMs. Retry-After never shortens the step; it is capped at 6 hours.
 * - While cooling down, callers must not contact TJK.
 * - The first successful live TJK program fetch resets the step counter to 0.
 */

export const TJK_BACKOFF_STEPS_MS = [5 * 60_000, 15 * 60_000, 30 * 60_000, 60 * 60_000] as const;
export const TJK_COOLDOWN_MAX_MS = 6 * 3600_000;

export class TjkRateLimitError extends Error {
  readonly status = 429;
  readonly retryAfterMs?: number;
  constructor(message = 'TJK HTTP 429', retryAfterMs?: number) {
    super(message);
    this.name = 'TjkRateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}

export function isTjkRateLimitError(e: unknown): e is TjkRateLimitError {
  return e instanceof TjkRateLimitError || (typeof e === 'object' && e !== null && (e as any).name === 'TjkRateLimitError');
}

/** Retry-After: delta-seconds or HTTP-date. Returns ms (>0) or undefined when absent/invalid. */
export function parseRetryAfterMs(value: unknown, now = Date.now()): number | undefined {
  if (value == null) return undefined;
  const s = String(Array.isArray(value) ? value[0] : value).trim();
  if (!s) return undefined;
  if (/^\d+$/.test(s)) {
    const ms = parseInt(s, 10) * 1000;
    return ms > 0 ? ms : undefined;
  }
  const t = Date.parse(s);
  if (!Number.isFinite(t)) return undefined;
  const ms = t - now;
  return ms > 0 ? ms : undefined;
}

let level = 0; // number of consecutive 429 rounds (index into steps for the NEXT 429)
let cooldownUntil = 0;
let lastCooldownMs = 0;

export function noteTjkRateLimit(retryAfterMs?: number, now = Date.now()): number {
  const step = TJK_BACKOFF_STEPS_MS[Math.min(level, TJK_BACKOFF_STEPS_MS.length - 1)];
  let ms: number = step;
  if (typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
    ms = Math.min(Math.max(step, retryAfterMs), TJK_COOLDOWN_MAX_MS);
  }
  level = Math.min(level + 1, TJK_BACKOFF_STEPS_MS.length - 1);
  cooldownUntil = now + ms;
  lastCooldownMs = ms;
  console.warn(`[tjk-cooldown] TJK 429: tur durduruldu, ${Math.round(ms / 60_000)} dk bekleniyor (adım ${level}/${TJK_BACKOFF_STEPS_MS.length}).`);
  return ms;
}

export function isTjkCoolingDown(now = Date.now()): boolean {
  return now < cooldownUntil;
}

export function tjkCooldownRemainingMs(now = Date.now()): number {
  return Math.max(0, cooldownUntil - now);
}

export function tjkBackoffLevel(): number {
  return level;
}

export function lastTjkCooldownMs(): number {
  return lastCooldownMs;
}

/** First successful live TJK fetch → reset backoff counter. */
export function noteTjkSuccess(): void {
  if (level !== 0) console.warn('[tjk-cooldown] TJK yeniden erişilebilir, bekleme sayacı sıfırlandı.');
  level = 0;
  cooldownUntil = 0;
}

export function __resetTjkCooldownForTests(): void {
  level = 0;
  cooldownUntil = 0;
  lastCooldownMs = 0;
}
