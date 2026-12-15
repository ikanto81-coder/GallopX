import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { PreorderStore, salesEnabled, normalizePlan } from './preorder';

describe('preorder', () => {
  it('sales closed by default', () => {
    expect(salesEnabled({})).toBe(false);
    expect(salesEnabled({ SALES_ENABLED: 'false' })).toBe(false);
    expect(salesEnabled({ SALES_ENABLED: 'true' })).toBe(true);
    expect(salesEnabled({ SALES_ENABLED: '1' })).toBe(true);
  });
  it('normalizes plan', () => {
    expect(normalizePlan('premium')).toBe('premium');
    expect(normalizePlan('hack')).toBe('unspecified');
  });
  it('register is idempotent per uid and keeps createdAt', () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'po-')), 'p.json');
    const s = new PreorderStore(f);
    const a = s.register({ uid: 'u1', email: 'A@x.com', name: 'Ali', plan: 'standard' }, new Date('2026-11-04T10:00:00Z'));
    expect(a.created).toBe(true);
    const b = s.register({ uid: 'u1', email: 'a@x.com', name: 'Ali V', plan: 'premium' }, new Date('2026-11-05T10:00:00Z'));
    expect(b.created).toBe(false);
    expect(s.list()).toHaveLength(1);
    expect(s.find('u1')).toMatchObject({ email: 'a@x.com', name: 'Ali V', plan: 'premium', createdAt: '2026-11-04T10:00:00.000Z' });
    s.register({ uid: 'u2', name: '<b>x</b>' });
    expect(s.list()).toHaveLength(2);
    expect(s.find('u2')!.name).toBe('bx/b');
    expect(() => s.register({ uid: '' })).toThrow();
  });
});

describe('preorder copy', () => {
  it('TR and EN strings exist', () => {
    const src = fs.readFileSync(path.join(__dirname, '../context/LanguageContext.tsx'), 'utf8');
    expect(src).toContain('Ön talep ve erken erişim için kayıt olun');
    expect(src).toContain('Register for pre-order and early access');
    expect(src).toContain("'preorder.button': 'Ön kayıt'");
    expect(src).toContain("'preorder.button': 'Pre-register'");
  });
  it('server gates every checkout endpoint', () => {
    const s = fs.readFileSync(path.join(__dirname, '../../server.ts'), 'utf8');
    for (const ep of ['/billing/checkout', '/billing/polar/checkout', '/billing/iyzico/checkout', '/billing/paytr/token']) {
      expect(s).toContain(`"${ep}"`);
    }
    expect(s.indexOf('salesGate);')).toBeLessThan(s.indexOf('apiRouter.post("/billing/checkout"'));
  });
});
