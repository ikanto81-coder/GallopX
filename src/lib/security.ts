/**
 * HTTP hardening helpers (server-side only, no extra deps).
 * - Security headers (HSTS, nosniff, frame, referrer, permissions, COOP)
 * - CSP in *Report-Only* mode (Firebase / Google / AdSense / PayTR / Polar / iyzico friendly)
 * - Tiny in-memory fixed-window rate limiter (per client IP)
 * - Block server bundle / source maps from the static dir
 */
import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { getClientIp } from './adminAuth.js';

const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "form-action 'self' https://www.paytr.com https://*.polar.sh https://*.iyzipay.com",
  "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://*.firebaseapp.com https://pagead2.googlesyndication.com https://*.googlesyndication.com https://*.google.com https://*.doubleclick.net https://www.googletagmanager.com https://*.adtrafficquality.google https://*.iyzipay.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https://72-62-165-94.sslip.io https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://*.cloudfunctions.net https://*.google.com https://*.googlesyndication.com https://*.doubleclick.net https://*.adtrafficquality.google https://api.open-meteo.com https://*.polar.sh https://*.iyzipay.com wss://*.firebaseio.com",
  "frame-src 'self' https://www.paytr.com https://*.firebaseapp.com https://accounts.google.com https://*.google.com https://*.googlesyndication.com https://*.doubleclick.net https://*.iyzipay.com https://*.polar.sh https://www.youtube.com https://www.youtube-nocookie.com",
  "worker-src 'self' blob:",
  'upgrade-insecure-requests',
].join('; ');

function isHttps(req: Request): boolean {
  if (req.secure) return true;
  const xf = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return xf === 'https';
}

export function securityHeaders(): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    res.removeHeader('X-Powered-By');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), interest-cohort=()',
    );
    // allow-popups: Firebase signInWithPopup / PayTR / Polar need window.opener handshakes
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    if (isHttps(req)) {
      // 180 days, no includeSubDomains/preload (host is a shared sslip.io name)
      res.setHeader('Strict-Transport-Security', 'max-age=15552000');
    }
    if ((process.env.CSP_DISABLE || '').trim() !== '1') {
      res.setHeader('Content-Security-Policy-Report-Only', CSP_REPORT_ONLY);
    }
    next();
  };
}

/** Never serve the bundled server (and its source map with full sourcesContent). */
export function blockServerArtifacts(): RequestHandler {
  const blocked = /^\/(server\.cjs(\.map)?|server\.js(\.map)?|.*\.map)$/i;
  return (req: Request, res: Response, next: NextFunction) => {
    if (blocked.test(req.path) || req.path.split('/').some((seg) => seg.startsWith('.') && seg.length > 1)) {
      return res.status(404).type('text/plain').send('Not found');
    }
    next();
  };
}

type Bucket = { count: number; start: number };

/**
 * Fixed-window limiter. Keyed by name + client IP (getClientIp honours TRUST_PROXY
 * and prefers nginx X-Real-IP). Memory bounded by periodic sweep.
 */
export function rateLimit(opts: {
  name: string;
  windowMs: number;
  max: number;
  plain?: boolean;
}): RequestHandler {
  const buckets = new Map<string, Bucket>();
  let lastSweep = Date.now();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (now - lastSweep > opts.windowMs || buckets.size > 50_000) {
      for (const [k, b] of buckets) if (now - b.start >= opts.windowMs) buckets.delete(k);
      lastSweep = now;
    }
    const ip = getClientIp(req);
    let b = buckets.get(ip);
    if (!b || now - b.start >= opts.windowMs) {
      b = { count: 0, start: now };
      buckets.set(ip, b);
    }
    b.count += 1;
    if (b.count > opts.max) {
      const retry = Math.max(1, Math.ceil((b.start + opts.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retry));
      if (opts.plain) return res.status(429).type('text/plain').send('Too Many Requests');
      return res.status(429).json({ ok: false, error: 'rate_limited', message: 'Çok fazla istek. Lütfen biraz sonra tekrar deneyin.' });
    }
    next();
  };
}

/** Bound a Map used as an in-process cache (drop oldest insertion). */
export function capMap<K, V>(m: Map<K, V>, max: number): void {
  while (m.size > max) {
    const first = m.keys().next();
    if (first.done) break;
    m.delete(first.value);
  }
}
