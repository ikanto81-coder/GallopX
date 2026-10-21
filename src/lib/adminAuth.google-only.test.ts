import { describe, it, expect } from 'vitest';
import * as A from './adminAuth';
const req = (tok?: string) => ({ headers: tok ? { [A.ADMIN_HEADER]: tok } : {} } as any);
describe('admin is Google-only (owner)', () => {
  it('no password admin helpers exported', () => {
    expect((A as any).getAdminPassword).toBeUndefined();
    expect((A as any).adminCredentialsConfigured).toBeUndefined();
    expect((A as any).checkAdminLoginRateLimit).toBeUndefined();
  });
  it('session token honoured only for owner email', () => {
    process.env.ADMIN_SESSION_SECRET = 'test-secret-only';
    expect(A.readAdminSession(req(A.createAdminToken(A.OWNER_ADMIN_EMAILS[0])))?.email).toBe(A.OWNER_ADMIN_EMAILS[0]);
    expect(A.readAdminSession(req(A.createAdminToken('old-password-admin@x.com')))).toBeNull();
    expect(A.readAdminSession(req())).toBeNull();
  });
});
