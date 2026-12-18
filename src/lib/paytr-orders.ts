
/**
 * PayTR payment orders (TUR 7).
 *
 * Each checkout request gets a random alphanumeric merchant_oid (no "_" / "-") and is stored
 * as an order record {merchantOid, uid, plan, amountKurus, status}. The PayTR notification
 * looks the record up 1:1 by the exact merchant_oid it receives, instead of decoding the uid
 * out of the oid string.
 *
 * Storage: JSON file on the data volume (same pattern as preorders.json), atomic writes.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type PaytrOrderStatus = 'pending' | 'activated' | 'amount_mismatch' | 'failed';

export interface PaytrOrder {
  merchantOid: string;
  uid: string;
  email?: string | null;
  plan: string;
  amountKurus: number;
  status: PaytrOrderStatus;
  createdAt: string;
  activatedAt?: string;
  notifiedAmount?: string;
  failedAt?: string;
}

export const MERCHANT_OID_RE = /^[A-Za-z0-9]{1,64}$/;

/** Random, unique, alphanumeric only (PayTR requires merchant_oid to be alphanumeric). */
export function generateMerchantOid(): string {
  return ('GX' + Date.now().toString(36) + crypto.randomBytes(12).toString('hex')).toUpperCase().slice(0, 64);
}

export function paytrOrdersFile(env: Record<string, string | undefined> = process.env): string {
  if (env.PAYTR_ORDERS_FILE) return env.PAYTR_ORDERS_FILE;
  if (env.AGF_SNAPSHOT_DIR) return path.join(path.dirname(env.AGF_SNAPSHOT_DIR), 'paytr-orders.json');
  if (fs.existsSync('/data')) return '/data/paytr-orders.json';
  return path.join(process.cwd(), '.data', 'paytr-orders.json');
}

export class PaytrOrderStore {
  constructor(private file: string) {}

  private load(): Record<string, PaytrOrder> {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch {
      return {};
    }
  }

  private save(all: Record<string, PaytrOrder>) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(all, null, 1), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }

  /** Exact 1:1 lookup by merchant_oid (no normalisation, no stripping). */
  get(merchantOid: string): PaytrOrder | null {
    if (!merchantOid || typeof merchantOid !== 'string') return null;
    const all = this.load();
    return Object.prototype.hasOwnProperty.call(all, merchantOid) ? { ...all[merchantOid] } : null;
  }

  create(input: { merchantOid: string; uid: string; email?: string | null; plan: string; amountKurus: number }, now = new Date()): PaytrOrder {
    if (!MERCHANT_OID_RE.test(input.merchantOid)) throw new Error('merchant_oid must be alphanumeric');
    if (!input.uid) throw new Error('uid required');
    const all = this.load();
    if (all[input.merchantOid]) throw new Error('merchant_oid already exists');
    const order: PaytrOrder = {
      merchantOid: input.merchantOid,
      uid: input.uid,
      email: input.email ?? null,
      plan: input.plan,
      amountKurus: input.amountKurus,
      status: 'pending',
      createdAt: now.toISOString(),
    };
    all[input.merchantOid] = order;
    this.save(all);
    return { ...order };
  }

  update(merchantOid: string, patch: Partial<PaytrOrder>): PaytrOrder | null {
    const all = this.load();
    if (!Object.prototype.hasOwnProperty.call(all, merchantOid)) return null;
    all[merchantOid] = { ...all[merchantOid], ...patch, merchantOid };
    this.save(all);
    return { ...all[merchantOid] };
  }
}

/** PayTR sends total_amount in kuruş as an integer string. Returns null when not a plain integer. */
export function parseKurus(v: unknown): number | null {
  const s = String(v ?? '').trim();
  if (!/^\d{1,12}$/.test(s)) return null;
  return Number(s);
}

export type PaytrNotifyOutcome =
  | 'activated'
  | 'already_activated'
  | 'amount_mismatch'
  | 'order_not_found'
  | 'not_success'
  | 'grant_failed';

/**
 * Decide what a signature-verified PayTR notification does to the stored order.
 * - order looked up 1:1 by merchant_oid
 * - already activated → no second grant
 * - amount must equal the stored amount → otherwise no Premium, warning logged
 * - grant failure → order stays pending (not activated)
 */
// Serialize notifications per merchant_oid within this process so two simultaneous deliveries of the
// same webhook cannot both pass the already_activated check.
const oidLocks = new Map<string, Promise<unknown>>();

export async function processPaytrNotification(
  store: PaytrOrderStore,
  n: { merchantOid: string; status: string; totalAmount: string },
  deps: Parameters<typeof processPaytrNotificationUnlocked>[2],
): Promise<PaytrNotifyOutcome> {
  const key = n.merchantOid;
  const prev = oidLocks.get(key) || Promise.resolve();
  const run = prev.catch(() => undefined).then(() => processPaytrNotificationUnlocked(store, n, deps));
  oidLocks.set(key, run);
  try {
    return await run;
  } finally {
    if (oidLocks.get(key) === run) oidLocks.delete(key);
  }
}

async function processPaytrNotificationUnlocked(
  store: PaytrOrderStore,
  n: { merchantOid: string; status: string; totalAmount: string },
  deps: {
    grant: (uid: string, plan: string) => Promise<string>;
    invalidatePlanCache: (uid: string) => void;
    log?: Pick<Console, 'log' | 'warn' | 'error'>;
    now?: () => Date;
  },
): Promise<PaytrNotifyOutcome> {
  const log = deps.log || console;
  const now = deps.now || (() => new Date());
  const oid = n.merchantOid;
  if (n.status !== 'success') {
    const order = store.get(oid);
    if (order && order.status === 'pending') store.update(oid, { status: 'failed', failedAt: now().toISOString(), notifiedAmount: n.totalAmount });
    log.log('[billing/paytr/notify] non-success status=' + n.status + ' oid=' + oid);
    return 'not_success';
  }
  const order = store.get(oid);
  if (!order) {
    log.warn('[billing/paytr/notify] order not found for merchant_oid=' + oid + ' — no plan granted');
    return 'order_not_found';
  }
  if (order.status === 'activated') {
    log.log('[billing/paytr/notify] already_activated oid=' + oid + ' — OK without re-upgrade');
    return 'already_activated';
  }
  const paid = parseKurus(n.totalAmount);
  if (paid === null || paid !== order.amountKurus) {
    store.update(oid, { status: 'amount_mismatch', notifiedAmount: n.totalAmount });
    log.warn('[billing/paytr/notify] AMOUNT MISMATCH oid=' + oid + ' expected=' + order.amountKurus + ' received=' + n.totalAmount + ' — no plan granted');
    return 'amount_mismatch';
  }
  let result: string;
  try {
    result = await deps.grant(order.uid, order.plan);
  } catch (e) {
    log.error('[billing/paytr/notify] plan grant failed oid=' + oid + ': ' + (e as Error).message);
    return 'grant_failed';
  }
  if (result !== 'updated') {
    log.error('[billing/paytr/notify] plan grant not persisted oid=' + oid + ' result=' + result + ' — order left pending');
    return 'grant_failed';
  }
  store.update(oid, { status: 'activated', activatedAt: now().toISOString(), notifiedAmount: n.totalAmount });
  deps.invalidatePlanCache(order.uid);
  log.log('[billing/paytr/notify] success oid=' + oid + ' uid=' + order.uid + ' plan=' + order.plan + ' amount=' + n.totalAmount);
  return 'activated';
}

