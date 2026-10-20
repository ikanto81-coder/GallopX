/**
 * Env-based admin session helpers (server-side only).
 * Cookie: gallopx_admin = base64url(payload).hmacHex
 * Payload: { email, exp } — HMAC-SHA256 with ADMIN_SESSION_SECRET.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response } from 'express';

export const ADMIN_COOKIE = 'gallopx_admin';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days
const SECRET_FILE = path.join(process.cwd(), '.gallopx_admin_session_secret');

export type AdminSessionPayload = {
  email: string;
  exp: number; // unix seconds
};

function envTrim(name: string): string {
  return (process.env[name] || '').trim();
}

export function getAdminEmail(): string {
  return envTrim('ADMIN_EMAIL') || envTrim('GALLOPX_ADMIN_EMAIL');
}

/** Google accounts treated as admin (comma-separated env ADMIN_GOOGLE_EMAILS). */
/** Owner account: always admin + Premium (Ismail). Env lists are added on top. */
export const OWNER_ADMIN_EMAILS = ['ikanto81@gmail.com'];

export function getAdminGoogleEmails(env: Record<string, string | undefined> = process.env): string[] {
  const raw = [env.ADMIN_GOOGLE_EMAILS, env.GALLOPX_ADMIN_GOOGLE_EMAILS, env.ADMIN_EMAILS, env.PREMIUM_EMAILS]
    .filter(Boolean)
    .join(',');
  const list = [...OWNER_ADMIN_EMAILS, ...raw.split(',')]
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(list)];
}

/** Allowlisted Google admin. Requires a VERIFIED email from a verified Firebase ID token
 * (emailVerified must be exactly true; undefined/false → not admin). */
export function isAdminGoogleEmail(
  email?: string | null,
  emailVerified?: boolean,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!email || emailVerified !== true) return false;
  return getAdminGoogleEmails(env).includes(email.trim().toLowerCase());
}

/** Header carrying the admin token (cross-site SPA cannot rely on cookies). */
export const ADMIN_HEADER = 'x-gallopx-admin';

export function getAdminPassword(): string {
  return envTrim('ADMIN_PASSWORD') || envTrim('GALLOPX_ADMIN_PASSWORD');
}

/** Resolve session secret from env, or persist a generated one to a local file. */
export function getSessionSecret(): string {
  const fromEnv = envTrim('ADMIN_SESSION_SECRET') || envTrim('GALLOPX_ADMIN_SESSION_SECRET');
  if (fromEnv) return fromEnv;

  try {
    if (fs.existsSync(SECRET_FILE)) {
      const existing = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (existing) return existing;
    }
  } catch {
    /* fall through to generate */
  }

  const generated = crypto.randomBytes(32).toString('hex');
  try {
    fs.writeFileSync(SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
  } catch (e) {
    console.warn('[adminAuth] could not persist session secret to file; using in-memory only', e);
  }
  return generated;
}

/** Timing-safe string compare via SHA-256 digests (handles unequal lengths). */
export function timingSafeEqualStr(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function adminCredentialsConfigured(): boolean {
  return Boolean(getAdminEmail() && getAdminPassword());
}

function b64urlEncode(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function b64urlDecode(str: string): Buffer {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64');
}

function signPayload(payloadB64: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payloadB64).digest('hex');
}

export function createAdminToken(email: string, secret?: string): string {
  const sec = secret ?? getSessionSecret();
  const payload: AdminSessionPayload = {
    email,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC,
  };
  const payloadB64 = b64urlEncode(Buffer.from(JSON.stringify(payload), 'utf8'));
  const sig = signPayload(payloadB64, sec);
  return `${payloadB64}.${sig}`;
}

export function verifyAdminToken(
  token: string,
  secret?: string,
): AdminSessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;

  const sec = secret ?? getSessionSecret();
  const expected = signPayload(payloadB64, sec);
  // timing-safe sig compare (both hex strings of fixed hmac length when valid)
  try {
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }

  try {
    const raw = b64urlDecode(payloadB64).toString('utf8');
    const payload = JSON.parse(raw) as AdminSessionPayload;
    if (!payload?.email || typeof payload.exp !== 'number') return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie || '';
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (!k) continue;
    let v = part.slice(idx + 1).trim();
    try {
      v = decodeURIComponent(v);
    } catch {
      /* keep raw */
    }
    out[k] = v;
  }
  return out;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const xf = req.headers['x-forwarded-proto'];
  if (typeof xf === 'string') return xf.split(',')[0].trim().toLowerCase() === 'https';
  if (Array.isArray(xf) && xf[0]) {
    return String(xf[0]).split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

/** SameSite for the admin cookie. Site and API are same-origin (gallopxapp.com), so Strict is the default.
 * ADMIN_COOKIE_SAMESITE=lax|none reverts (none requires HTTPS). */
export function adminCookieSameSite(env: Record<string, string | undefined> = process.env): 'Strict' | 'Lax' | 'None' {
  const v = (env.ADMIN_COOKIE_SAMESITE || '').trim().toLowerCase();
  return v === 'lax' ? 'Lax' : v === 'none' ? 'None' : 'Strict';
}
export function cookieAttrs(req: Request, env: Record<string, string | undefined> = process.env): string[] {
  const https = isHttpsRequest(req); let ss = adminCookieSameSite(env);
  if (ss === 'None' && !https) ss = 'Lax';
  return https ? [`SameSite=${ss}`, 'Secure'] : [`SameSite=${ss}`];
}

export function setAdminCookie(res: Response, token: string, req: Request): void {
  const parts = [
    `${ADMIN_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
  ];
  parts.push(...cookieAttrs(req));
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearAdminCookie(res: Response, req: Request): void {
  const parts = [
    `${ADMIN_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  parts.push(...cookieAttrs(req));
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function readAdminSession(req: Request): AdminSessionPayload | null {
  const hdr = req.headers[ADMIN_HEADER];
  const headerToken = (Array.isArray(hdr) ? hdr[0] : hdr || '').trim();
  if (headerToken) {
    const viaHeader = verifyAdminToken(headerToken);
    if (viaHeader) return viaHeader;
  }
  const cookies = parseCookies(req);
  const token = cookies[ADMIN_COOKIE];
  if (!token) return null;
  return verifyAdminToken(token);
}

export { SESSION_MAX_AGE_SEC };


/** In-memory admin-login rate limit: 5 attempts / 15 min per IP. */
const ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_LOGIN_MAX_ATTEMPTS = 5;

type RateBucket = { count: number; windowStart: number };
const adminLoginAttempts = new Map<string, RateBucket>();

export function getClientIp(req: Request): string {
  // Prefer the TCP peer — X-Forwarded-For is spoofable when the app is
  // published directly (no trusted reverse proxy). Only honor XFF when
  // TRUST_PROXY=1|true is set in env.
  const trust =
    (process.env.TRUST_PROXY || '').trim().toLowerCase() === '1' ||
    (process.env.TRUST_PROXY || '').trim().toLowerCase() === 'true';
  if (trust) {
    // nginx sets X-Real-IP = $remote_addr (not client-controllable).
    const real = req.headers['x-real-ip'];
    if (typeof real === 'string' && real.trim()) return real.trim();
    // $proxy_add_x_forwarded_for APPENDS the peer → the LAST entry is the one our proxy saw;
    // the first entries are client-supplied and spoofable.
    const xf = req.headers['x-forwarded-for'];
    const xfs = Array.isArray(xf) ? xf.join(',') : typeof xf === 'string' ? xf : '';
    const parts = xfs.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return req.socket?.remoteAddress || (req as any).ip || 'unknown';
}

/**
 * Returns null if allowed; otherwise { retryAfterSec } when over limit.
 * Call before credential checks. Failed attempts should call recordAdminLoginFailure.
 */
export function checkAdminLoginRateLimit(ip: string): { retryAfterSec: number } | null {
  const now = Date.now();
  const bucket = adminLoginAttempts.get(ip);
  if (!bucket || now - bucket.windowStart >= ADMIN_LOGIN_WINDOW_MS) {
    return null;
  }
  if (bucket.count >= ADMIN_LOGIN_MAX_ATTEMPTS) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((bucket.windowStart + ADMIN_LOGIN_WINDOW_MS - now) / 1000),
    );
    return { retryAfterSec };
  }
  return null;
}

export function recordAdminLoginFailure(ip: string): void {
  const now = Date.now();
  const bucket = adminLoginAttempts.get(ip);
  if (!bucket || now - bucket.windowStart >= ADMIN_LOGIN_WINDOW_MS) {
    adminLoginAttempts.set(ip, { count: 1, windowStart: now });
    return;
  }
  bucket.count += 1;
}

export function clearAdminLoginRateLimit(ip: string): void {
  adminLoginAttempts.delete(ip);
}

export const ADMIN_LOGIN_GENERIC_401 = 'Invalid credentials.';
export { ADMIN_LOGIN_WINDOW_MS, ADMIN_LOGIN_MAX_ATTEMPTS };
