
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { spawn, execSync, type ChildProcess } from 'child_process';

// ---- Firestore + auth mocks (tier cache reads users/{uid}; grants write users/{uid}) ----
const fsState = {
  users: new Map<string, any>(),
  reads: 0,
  writes: 0,
};
vi.mock('./test-premium.js', async () => {
  const real = await vi.importActual<typeof import('./test-premium')>('./test-premium.js');
  return { ...real, testPremium: { active: () => false } };
});
vi.mock('./adminAuth.js', () => ({ readAdminSession: () => null, isAdminGoogleEmail: () => false }));
vi.mock('./stripe-billing.js', async () => {
  const real = await vi.importActual<typeof import('./stripe-billing')>('./stripe-billing.js');
  return {
    ...real,
    verifyFirebaseIdToken: async (t: string) => (t.startsWith('user-') ? { uid: t, email: t + '@example.com', emailVerified: true } : null),
    getFirebaseAdmin: async () => ({}),
    loadFirebaseAdmin: async () => ({}),
    resolveFirestore: () => ({
      collection: (name: string) => ({
        doc: (id: string) => ({
          get: async () => {
            fsState.reads++;
            const d = name === 'users' ? fsState.users.get(id) : undefined;
            return { exists: !!d, data: () => d || {} };
          },
        }),
      }),
    }),
    updateUserPlanInFirestore: async (uid: string, plan: string) => {
      fsState.writes++;
      const days = plan.endsWith('_annual') ? 365 : 30;
      fsState.users.set(uid, { subscriptionPlan: plan, subscriptionExpiresAt: new Date(Date.now() + days * 86400_000).toISOString() });
      return 'updated';
    },
  };
});

import { resolveTier, invalidateTierPlanCache } from './tier-access';
import { updateUserPlanInFirestore } from './stripe-billing';
import {
  PaytrOrderStore,
  generateMerchantOid,
  processPaytrNotification,
  MERCHANT_OID_RE,
} from './paytr-orders';
import { verifyPaytrNotifyHash, encodeMerchantOid, amountKurusForPlan } from './paytr-billing';

const KEY = 'testkey123';
const SALT = 'testsalt456';
const sign = (oid: string, status: string, amount: string) =>
  crypto.createHmac('sha256', KEY).update(oid + SALT + status + amount).digest('base64');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gx-tur7-'));
const ordersFile = path.join(tmp, 'paytr-orders.json');
let store: PaytrOrderStore;
const grants: Array<{ uid: string; plan: string }> = [];
const deps = () => ({
  grant: async (uid: string, plan: string) => { grants.push({ uid, plan }); return updateUserPlanInFirestore(uid, plan as any); },
  invalidatePlanCache: (uid: string) => invalidateTierPlanCache(uid),
  log: { log: () => {}, warn: (m: string) => warnings.push(m), error: () => {} },
});
let warnings: string[] = [];

beforeAll(() => { store = new PaytrOrderStore(ordersFile); });

describe('TUR 7 a) merchant_oid alphanumeric + 1:1 lookup', () => {
  it('generated oid is strictly [A-Za-z0-9], unique, and found exactly', () => {
    const set = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const oid = generateMerchantOid();
      expect(oid).toMatch(/^[A-Za-z0-9]+$/);
      expect(oid).not.toMatch(/[_-]/);
      expect(oid.length).toBeLessThanOrEqual(64);
      expect(MERCHANT_OID_RE.test(oid)).toBe(true);
      set.add(oid);
    }
    expect(set.size).toBe(500);
    const oid = generateMerchantOid();
    store.create({ merchantOid: oid, uid: 'user-a1', plan: 'premium', amountKurus: 59900 });
    expect(store.get(oid)?.uid).toBe('user-a1');
    // no fuzzy matching: altered / stripped variants are not found
    expect(store.get(oid + '_')).toBeNull();
    expect(store.get(oid.toLowerCase() === oid ? oid.toUpperCase() + 'X' : oid.toLowerCase())).toBeNull();
  });
  it('legacy encode kept alphanumeric too (uid with symbols stripped), order store rejects non-alphanumeric', () => {
    expect(encodeMerchantOid('admin:a_b@c.d', 'premium')).toMatch(/^[A-Za-z0-9]+$/);
    expect(() => store.create({ merchantOid: 'abc_def', uid: 'u', plan: 'premium', amountKurus: 1 })).toThrow();
  });
  it('webhook with unknown oid grants nothing', async () => {
    grants.length = 0;
    const r = await processPaytrNotification(store, { merchantOid: 'GXUNKNOWN123', status: 'success', totalAmount: '59900' }, deps());
    expect(r).toBe('order_not_found');
    expect(grants).toHaveLength(0);
  });
});

describe('TUR 7 b) amount check', () => {
  it('wrong total_amount does not grant Premium and logs a warning', async () => {
    grants.length = 0; warnings = [];
    const oid = generateMerchantOid();
    store.create({ merchantOid: oid, uid: 'user-b1', plan: 'premium', amountKurus: amountKurusForPlan('premium') });
    const r = await processPaytrNotification(store, { merchantOid: oid, status: 'success', totalAmount: '100' }, deps());
    expect(r).toBe('amount_mismatch');
    expect(grants).toHaveLength(0);
    expect(store.get(oid)?.status).toBe('amount_mismatch');
    expect(warnings.some((w) => w.includes('AMOUNT MISMATCH'))).toBe(true);
    const r2 = await processPaytrNotification(store, { merchantOid: oid, status: 'success', totalAmount: '' }, deps());
    expect(r2).toBe('amount_mismatch');
    expect(grants).toHaveLength(0);
  });
  it('correct amount grants once', async () => {
    grants.length = 0;
    const oid = generateMerchantOid();
    store.create({ merchantOid: oid, uid: 'user-b2', plan: 'premium', amountKurus: 59900 });
    const r = await processPaytrNotification(store, { merchantOid: oid, status: 'success', totalAmount: '59900' }, deps());
    expect(r).toBe('activated');
    expect(grants).toEqual([{ uid: 'user-b2', plan: 'premium' }]);
    expect(store.get(oid)?.status).toBe('activated');
  });
});

describe('TUR 7 c) duplicate webhook', () => {
  it('second (and parallel) delivery does not grant or extend again', async () => {
    grants.length = 0;
    const oid = generateMerchantOid();
    store.create({ merchantOid: oid, uid: 'user-c1', plan: 'premium', amountKurus: 59900 });
    const n = { merchantOid: oid, status: 'success', totalAmount: '59900' };
    const [r1, r2] = await Promise.all([processPaytrNotification(store, n, deps()), processPaytrNotification(store, n, deps())]);
    expect([r1, r2].sort()).toEqual(['activated', 'already_activated']);
    const exp1 = fsState.users.get('user-c1').subscriptionExpiresAt;
    const r3 = await processPaytrNotification(store, n, deps());
    expect(r3).toBe('already_activated');
    expect(grants).toHaveLength(1);
    expect(fsState.users.get('user-c1').subscriptionExpiresAt).toBe(exp1);
    // persisted: a fresh store instance (restart) still sees activated
    expect(new PaytrOrderStore(ordersFile).get(oid)?.status).toBe('activated');
  });
  it('grant failure leaves order pending (not activated)', async () => {
    const oid = generateMerchantOid();
    store.create({ merchantOid: oid, uid: 'user-c2', plan: 'premium', amountKurus: 59900 });
    const r = await processPaytrNotification(store, { merchantOid: oid, status: 'success', totalAmount: '59900' }, { ...deps(), grant: async () => 'stub' });
    expect(r).toBe('grant_failed');
    expect(store.get(oid)?.status).toBe('pending');
  });
});

describe('TUR 7 e) plan cache invalidation', () => {
  it('Premium visible immediately after webhook activation without waiting 60 s', async () => {
    invalidateTierPlanCache();
    const uid = 'user-e1';
    fsState.users.set(uid, { subscriptionPlan: 'free', subscriptionExpiresAt: null });
    const req = { headers: { authorization: 'Bearer ' + uid } } as any;
    expect((await resolveTier(req)).tier).toBe('free');
    const readsBefore = fsState.reads;
    expect((await resolveTier(req)).tier).toBe('free'); // cached
    expect(fsState.reads).toBe(readsBefore);

    const oid = generateMerchantOid();
    store.create({ merchantOid: oid, uid, plan: 'premium', amountKurus: 59900 });
    const r = await processPaytrNotification(store, { merchantOid: oid, status: 'success', totalAmount: '59900' }, deps());
    expect(r).toBe('activated');
    const after = await resolveTier(req); // no clock advance
    expect(after.tier).toBe('premium');
    expect(fsState.reads).toBe(readsBefore + 1);
  });
});

describe('TUR 7 f) signature verification', () => {
  it('valid hash accepted; missing/wrong hash rejected', () => {
    const oid = generateMerchantOid();
    const good = sign(oid, 'success', '59900');
    const base = { merchantKey: KEY, merchantSalt: SALT, merchantOid: oid, status: 'success', totalAmount: '59900' };
    expect(verifyPaytrNotifyHash({ ...base, hash: good })).toBe(true);
    expect(verifyPaytrNotifyHash({ ...base, hash: '' })).toBe(false);
    expect(verifyPaytrNotifyHash({ ...base, hash: 'AAAA' })).toBe(false);
    expect(verifyPaytrNotifyHash({ ...base, totalAmount: '100', hash: good })).toBe(false);
  });
});

// ---------- HTTP checks against the real server (d, f) ----------
describe('TUR 7 HTTP: login required + webhook signature', () => {
  let proc: ChildProcess | undefined;
  const port = 43917;
  const base = 'http://127.0.0.1:' + port;
  const httpOrders = path.join(tmp, 'http-orders.json');

  beforeAll(async () => {
    const root = path.resolve(__dirname, '../..');
    execSync('npx esbuild server.ts --bundle --platform=node --format=cjs --packages=external --outfile=' + path.join(root, 'node_modules/.cache/gx-tur7-server.cjs'), { cwd: root, stdio: 'ignore' });
    proc = spawn(process.execPath, [path.join(root, 'node_modules/.cache/gx-tur7-server.cjs')], {
      cwd: root,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(port),
        PROGRAM_PREWARM: '0',
        SALES_ENABLED: '',
        PAYTR_MERCHANT_ID: '123456',
        PAYTR_MERCHANT_KEY: KEY,
        PAYTR_MERCHANT_SALT: SALT,
        PAYTR_ORDERS_FILE: httpOrders,
        GOOGLE_APPLICATION_CREDENTIALS: '',
      },
      stdio: 'ignore',
    });
    for (let i = 0; i < 100; i++) {
      try { await fetch(base + '/api/billing/status'); return; } catch { await new Promise((r) => setTimeout(r, 200)); }
    }
    throw new Error('server did not start');
  }, 60_000);
  afterAll(() => { proc?.kill('SIGKILL'); });

  it('d) guest PayTR token request → 401, even with uid in body; no order created (sales closed)', async () => {
    const res = await fetch(base + '/api/billing/paytr/token', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: 'premium', uid: 'user-hacker' }),
    });
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe('login_required');
    const bad = await fetch(base + '/api/billing/paytr/token', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer invalid' }, body: JSON.stringify({ plan: 'premium' }),
    });
    expect(bad.status).toBe(401);
    expect(fs.existsSync(httpOrders)).toBe(false);
  });

  it('sales gate still guards the PayTR token endpoint and sales are closed by default', async () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../server.ts'), 'utf8');
    expect(src).toContain('"/billing/paytr/token"], salesGate);');
    expect(src.indexOf('req.paytrIdentity = identity;')).toBeLessThan(src.indexOf('"/billing/paytr/token"], salesGate);'));
    const { salesEnabled } = await import('./preorder');
    expect(salesEnabled({})).toBe(false);
  });

  it('f) unsigned / wrongly signed webhook → 400 BAD HASH', async () => {
    const oid = generateMerchantOid();
    for (const hash of ['', 'wronghash']) {
      const res = await fetch(base + '/api/billing/paytr/notify', {
        method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ merchant_oid: oid, status: 'success', total_amount: '59900', hash }).toString(),
      });
      expect(res.status).toBe(400);
      expect(await res.text()).toBe('BAD HASH');
    }
    // valid signature but unknown order → OK, nothing granted, no order file written
    const ok = await fetch(base + '/api/billing/paytr/notify', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ merchant_oid: oid, status: 'success', total_amount: '59900', hash: sign(oid, 'success', '59900') }).toString(),
    });
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe('OK');
    expect(fs.existsSync(httpOrders)).toBe(false);
  });
});

