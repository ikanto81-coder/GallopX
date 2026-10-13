import { apiUrl } from './api';
/**
 * AdSense config — free-tier passive revenue only (no Google Ads campaigns).
 * Prefer build-time VITE_* ; fall back to runtime /api/adsense-config so Docker -e works without rebuild.
 * Publisher id (ca-pub-…) and ad unit slot ids are semi-public (appear in page HTML).
 */

export type AdSenseVariant = 'banner' | 'inline' | 'top' | 'bottom';

export interface AdSenseConfig {
  clientId: string;
  slotBanner: string;
  slotInline: string;
  /** Optional dedicated slots; fall back to slotBanner when empty. */
  slotTop?: string;
  slotBottom?: string;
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
    const slotTop = (env.VITE_ADSENSE_SLOT_TOP || '').trim();
    const slotBottom = (env.VITE_ADSENSE_SLOT_BOTTOM || '').trim();
    if (!clientId) return null;
    return { clientId, slotBanner, slotInline, slotTop, slotBottom };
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
    slotTop: String(o.slotTop ?? '').trim(),
    slotBottom: String(o.slotBottom ?? '').trim(),
  };
}

/** Resolve config once (build-time first, then runtime API). */
let cachedFor: string | undefined;
export async function getAdSenseConfig(): Promise<AdSenseConfig | null> {
  let uid = '';
  let tok = '';
  try {
    const { auth } = await import('./firebase');
    uid = auth.currentUser?.uid || '';
    tok = (await auth.currentUser?.getIdToken()) || '';
  } catch { /* guest */ }
  if (cachedFor !== uid) { cached = undefined; cachedFor = uid; }
  if (cached !== undefined) return cached;
  if (inflight) return inflight;

  inflight = (async () => {
    const built = fromBuildEnv();
    // Server decides ad eligibility for signed-in users (paid tiers → no slots).
    if (built?.clientId && !tok) {
      cached = built;
      return built;
    }
    if (typeof window === 'undefined') {
      cached = null;
      return null;
    }
    try {
      const res = await fetch(apiUrl('/api/adsense-config'), {
        credentials: 'same-origin',
        headers: tok ? { Authorization: `Bearer ${tok}` } : {},
      });
      if (!res.ok) {
        cached = null;
        return null;
      }
      const json = await res.json();
      if (json?.adsDisabled) {
        cached = null;
        return null;
      }
      const cfg = normalize(json) || (built?.clientId ? built : null);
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
  if (variant === 'inline') return cfg.slotInline;
  if (variant === 'top') return cfg.slotTop || cfg.slotBanner;
  if (variant === 'bottom') return cfg.slotBottom || cfg.slotBanner;
  return cfg.slotBanner;
}

/** Staging-only visual preview of configured slots (never set in production). */
export function isAdPreviewMode(): boolean {
  try {
    const env = ((import.meta as ImportMeta).env ?? {}) as ImportMetaEnv;
    return String(env.VITE_ADS_PREVIEW || '') === '1';
  } catch {
    return false;
  }
}

export type AdRenderMode = 'none' | 'real' | 'preview';

/**
 * Single decision point: ads only for non-admin free/guest users AND a configured client+slot.
 * Anything else renders nothing (no reserved space).
 */
export function resolveAdRender(input: {
  plan: string | null | undefined;
  isAdmin?: boolean;
  cfg: AdSenseConfig | null;
  variant: AdSenseVariant;
  preview?: boolean;
}): AdRenderMode {
  if (input.isAdmin) return 'none';
  if ((input.plan ?? 'free') !== 'free') return 'none';
  if (!canRenderAdSense(input.cfg, input.variant)) return 'none';
  return input.preview ? 'preview' : 'real';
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
