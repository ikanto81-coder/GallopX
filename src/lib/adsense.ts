import { apiUrl } from './api';
/**
 * AdSense config — free-tier passive revenue only (no Google Ads campaigns).
 * Prefer build-time VITE_* ; fall back to runtime /api/adsense-config so Docker -e works without rebuild.
 * Publisher id (ca-pub-…) and ad unit slot ids are semi-public (appear in page HTML).
 */

export type AdSenseVariant = 'banner' | 'inline';

export interface AdSenseConfig {
  clientId: string;
  slotBanner: string;
  slotInline: string;
}

let cached: AdSenseConfig | null | undefined;
let inflight: Promise<AdSenseConfig | null> | null = null;
let scriptLoading: Promise<void> | null = null;

function fromBuildEnv(): AdSenseConfig | null {
  try {
    const env = ((import.meta as ImportMeta).env ?? {}) as ImportMetaEnv;
    const clientId = (
      env.VITE_ADSENSE_CLIENT_ID ||
      env.VITE_ADSENSE_CLIENT ||
      ''
    ).trim();
    const slotBanner = (env.VITE_ADSENSE_SLOT_BANNER || '').trim();
    const slotInline = (env.VITE_ADSENSE_SLOT_INLINE || '').trim();
    if (!clientId) return null;
    return { clientId, slotBanner, slotInline };
  } catch {
    return null;
  }
}

function normalize(raw: unknown): AdSenseConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const clientId = String(o.clientId ?? o.client ?? '').trim();
  if (!clientId) return null;
  return {
    clientId,
    slotBanner: String(o.slotBanner ?? '').trim(),
    slotInline: String(o.slotInline ?? '').trim(),
  };
}

/** Resolve config once (build-time first, then runtime API). */
export async function getAdSenseConfig(): Promise<AdSenseConfig | null> {
  if (cached !== undefined) return cached;
  if (inflight) return inflight;

  inflight = (async () => {
    const built = fromBuildEnv();
    if (built?.clientId) {
      cached = built;
      return built;
    }
    if (typeof window === 'undefined') {
      cached = null;
      return null;
    }
    try {
      const res = await fetch(apiUrl('/api/adsense-config'), { credentials: 'same-origin' });
      if (!res.ok) {
        cached = null;
        return null;
      }
      const json = await res.json();
      const cfg = normalize(json);
      cached = cfg;
      return cfg;
    } catch {
      cached = null;
      return null;
    }
  })();

  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

export function slotForVariant(cfg: AdSenseConfig, variant: AdSenseVariant): string {
  return variant === 'inline' ? cfg.slotInline : cfg.slotBanner;
}

/** True when real AdSense unit can render (client + slot for this variant). */
export function canRenderAdSense(cfg: AdSenseConfig | null, variant: AdSenseVariant): boolean {
  if (!cfg?.clientId) return false;
  return Boolean(slotForVariant(cfg, variant));
}

const AD_CONSENT_KEY = 'gallopx_cookie_consent';

/** Stored ad-cookie consent: true (accepted), false (necessary only), null (not asked yet). */
export function getAdConsent(): boolean | null {
  try {
    const v = window.localStorage.getItem(AD_CONSENT_KEY);
    if (v === 'accepted') return true;
    if (v === 'necessary') return false;
  } catch {
    /* storage blocked */
  }
  return null;
}

export function setAdConsent(accepted: boolean): void {
  try {
    window.localStorage.setItem(AD_CONSENT_KEY, accepted ? 'accepted' : 'necessary');
  } catch {
    /* ignore */
  }
}

/** Load adsbygoogle.js once (async). Safe to call repeatedly. Requires ad-cookie consent. */
export function ensureAdSenseScript(clientId: string): Promise<void> {
  if (typeof window === 'undefined' || !clientId) return Promise.resolve();
  // Non-essential cookies: never load the ad script without explicit consent (see CookieConsent).
  if (getAdConsent() !== true) return Promise.resolve();
  const existing = document.querySelector('script[data-gallopx-adsense]');
  if (existing) {
    // @ts-expect-error adsbygoogle injected
    if (window.adsbygoogle) return Promise.resolve();
    return scriptLoading || Promise.resolve();
  }
  if (scriptLoading) return scriptLoading;

  scriptLoading = new Promise<void>((resolve) => {
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
    s.crossOrigin = 'anonymous';
    s.dataset.gallopxAdsense = '1';
    s.onload = () => resolve();
    s.onerror = () => resolve(); // fall back to placeholder in UI
    document.head.appendChild(s);
  });
  return scriptLoading;
}

/** Push one ad unit after script is ready. */
export async function pushAdSense(clientId: string): Promise<void> {
  await ensureAdSenseScript(clientId);
  try {
    // @ts-expect-error adsbygoogle injected
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch {
    /* ignore */
  }
}
