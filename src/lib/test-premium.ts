/**
 * Server-side "Test Premium" switch (Play closed testing). Stored on the data volume next to preorders.json.
 * While active every verified logged-in user resolves to the premium tier (see tier-access.resolveTier).
 * Guests and the admin tier are unaffected. No payment flow is touched.
 */
import fs from 'node:fs';
import path from 'node:path';

export const TEST_PREMIUM_DEFAULT_DAYS = 30;
export const TEST_PREMIUM_MAX_DAYS = 90;

export interface TestPremiumState { enabled: boolean; endsAt: string | null; updatedAt?: string; updatedBy?: string }
const OFF: TestPremiumState = { enabled: false, endsAt: null };

export function testPremiumFile(env: Record<string, string | undefined> = process.env): string {
  if (env.TEST_PREMIUM_FILE) return env.TEST_PREMIUM_FILE;
  if (env.AGF_SNAPSHOT_DIR) return path.join(path.dirname(env.AGF_SNAPSHOT_DIR), 'test-premium.json');
  if (fs.existsSync('/data')) return '/data/test-premium.json';
  return path.join(process.cwd(), '.data', 'test-premium.json');
}

/** Pure: active only while enabled AND endsAt is in the future (expiry = automatically off). */
export function isTestPremiumActive(s: TestPremiumState | null | undefined, now: number = Date.now()): boolean {
  if (!s?.enabled || !s.endsAt) return false;
  const end = Date.parse(s.endsAt);
  return Number.isFinite(end) && end > now;
}

/** Pure: next state for an admin request. enabled without endsAt → now + 30 days. */
export function nextTestPremiumState(
  prev: TestPremiumState,
  req: { enabled?: unknown; endsAt?: unknown },
  now: number = Date.now(),
  by = 'admin',
): { ok: true; state: TestPremiumState } | { ok: false; error: string } {
  const enabled = req.enabled === true || req.enabled === 'true';
  const at = new Date(now).toISOString();
  if (!enabled) return { ok: true, state: { enabled: false, endsAt: prev.endsAt, updatedAt: at, updatedBy: by } };
  let end: number;
  if (req.endsAt == null || req.endsAt === '') end = now + TEST_PREMIUM_DEFAULT_DAYS * 86400000;
  else {
    end = Date.parse(String(req.endsAt));
    if (!Number.isFinite(end)) return { ok: false, error: 'bad_endsAt' };
    if (end <= now) return { ok: false, error: 'endsAt_in_past' };
    if (end > now + TEST_PREMIUM_MAX_DAYS * 86400000) return { ok: false, error: 'endsAt_too_far' };
  }
  return { ok: true, state: { enabled: true, endsAt: new Date(end).toISOString(), updatedAt: at, updatedBy: by } };
}

export class TestPremiumStore {
  private cache: TestPremiumState | null = null;
  constructor(private file: string = testPremiumFile()) {}
  get(): TestPremiumState {
    if (this.cache) return this.cache;
    try {
      const j = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.cache = { enabled: j.enabled === true, endsAt: typeof j.endsAt === 'string' ? j.endsAt : null, updatedAt: j.updatedAt, updatedBy: j.updatedBy };
    } catch { this.cache = { ...OFF }; }
    return this.cache!;
  }
  set(s: TestPremiumState): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(s, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
    this.cache = s;
  }
  active(now: number = Date.now()): boolean { return isTestPremiumActive(this.get(), now); }
}

/** Shared instance used by the server. */
export const testPremium = new TestPremiumStore();
