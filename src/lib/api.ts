/**
 * API origin for split hosting (Firebase Hosting SPA → VPS API).
 * Empty = same-origin relative paths (local/dev or monolith Docker).
 */
function readApiBase(): string {
  try {
    const v = (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ?.VITE_API_BASE;
    if (typeof v === 'string' && v.trim()) {
      return v.trim().replace(/\/+$/, '');
    }
  } catch {
    /* ignore */
  }
  return '';
}

export const API_BASE = readApiBase();

/** Prefix path with VITE_API_BASE when set. Paths should start with `/`. */
export function apiUrl(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return API_BASE ? `${API_BASE}${p}` : p;
}

/** Admin token (cross-site SPA → API: third-party cookies are not reliable). */
const ADMIN_TOKEN_KEY = 'gallopx_admin_token';

export function getAdminToken(): string | null {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAdminToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token);
    else localStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

function isApiRequest(url: string): boolean {
  if (url.startsWith('/api/')) return true;
  return !!API_BASE && url.startsWith(`${API_BASE}/api/`);
}

// Attach X-GallopX-Admin to every API call when an admin token is stored.
(() => {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  const w = window as Window & { __gallopxAdminFetch?: boolean };
  if (w.__gallopxAdminFetch) return;
  w.__gallopxAdminFetch = true;
  const orig = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const token = getAdminToken();
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!token || !isApiRequest(url)) return orig(input, init);
    const headers = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined),
    );
    if (!headers.has('X-GallopX-Admin')) headers.set('X-GallopX-Admin', token);
    return orig(input, { ...init, headers });
  };
})();
